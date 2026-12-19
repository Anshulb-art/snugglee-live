const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function fixture() {
  let now = 100000, tick = 0, rejectInsert = false;
  const timers = new Map(), channels = new Set(), signals = [], rows = [];
  function schedule(fn, duration) {
    timers.set(++tick, { fn, until: now + duration });
    return tick;
  }
  async function advance(ms) {
    await act(async () => {
      now += ms;
      for (const [id, timer] of timers) {
        if (timer.until <= now) { timers.delete(id); timer.fn(); }
      }
    });
  }
  const people = [
    { user_id: "sara", seat_number: 1, profiles: { display_name: "Sara" } },
    { user_id: "ida", seat_number: null, profiles: { display_name: "Ida" } },
  ];
  const PipSticker = {
    PipSticker: "Sticker",
    PIP_MOODS: ["hello", "laugh", "love", "clap", "wow", "shy", "cry", "mischief"].map(id =>
      ({id, label: id[0].toUpperCase()+id.slice(1)})),
  };
  function load(file, mocks) {
    const mod = {exports:{}};
    const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {module: ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop:true}
    }).outputText;
    new Function("module","exports","require","Date","setTimeout","clearTimeout",js)(
      mod,mod.exports,id=>mocks[id] ?? require(id),class extends Date {static now(){return now;}},schedule,id=>timers.delete(id),
    );
    return mod.exports;
  }
  const text = load("src/components/stickerText.ts", {"./PipSticker":PipSticker});
  function client(uid, reduced) {
    const snapshot = {room:{id:"room"}, members:people, settings: { allow_reactions:true }};
    const live = {active:{roomId:"room"}, snapshot,session:{admitted:true,visitId:"visit"}};
    const db = {
      from(table) {
        assert.equal(table, "room_reactions");
        let body, self, room;
        const builder = {
          insert(data){ body = data; return this; },
          select(){return this;},
          eq(key,id){assert.equal(key,"room_id"); room=id;return this;},
          neq(key,id){assert.equal(key,"user_id"); self=id;return this;},
          gte(){return this;},lte(){return this;},order(){return this;},limit(){return this;},
          abortSignal(){return this;},
          async single(){
            assert.equal(body.user_id,uid);
            if (rejectInsert) return { error:{message:"denied"} };
            const data = {...body,id:rows.length+1,created_at:new Date(now).toISOString()};
            rows.unshift(data);
            return {data};
          },
          then(resolve){resolve({data:rows.filter(r=>r.room_id===room && r.user_id!==self)});}
        };
        return builder;
      },
      channel(name){
        assert.equal(name,"pip:room");
        const channel = {
          on(type,filter,receive){ assert.equal(type,"broadcast"); channel.receive=receive;return channel;},
          subscribe(ready){ channels.add(channel); ready("SUBSCRIBED");return channel; },
          async send(signal){
            signals.push(signal);
            for(const other of channels) if(other!==channel)other.receive(signal);
          },
        };
        return channel;
      },
      removeChannel(channel){channels.delete(channel);}
    };
    const mods = {
      "react-native": {
        View:"View",Text:"Text",Pressable:"Button",Keyboard:{dismiss(){}},useWindowDimensions:()=>({width:390,fontScale:1}),
        AccessibilityInfo:{isReduceMotionEnabled:async()=>reduced,addEventListener:()=>({remove(){}})},
        Animated:{Value:class {setValue(){} interpolate(){return 1;}},View:"Pop",timing:()=>({start(){},stop(){}})},
        Easing:{linear:t=>t},Platform:{OS:"android"},
      },
      "../context/AuthContext":{useAuth:()=>({session:{user:{id:uid}}})},
      "../components/PipSticker":PipSticker,"../components/stickerText":text,
      "../services/supabase":{supabase:db},"./LiveRoomProvider":{useLiveRoom:()=>live},
      "./RoomSurface":{Sheet:"Sheet"},"./RoomTone":require("./room-tone-harness.cjs"),
    };
    const component = load("src/room/RoomReactions.tsx", mods);
    let tree;
    const posts = [];
    const el = React.createElement;
    return {
      component, posts, snapshot,
      async render(enabled=true, chat=true, motionEnabled=true) {
        await act(async()=>{
          const node = el(component.RoomReactionsProvider,{enabled,motionEnabled},
            el(component.SeatReaction,{user:"sara",diameter:84,host:true}),
            el(component.ListenerReactions), el(component.ReactionPicker,{canPost:chat,onPost:b=>posts.push(b)}));
          if(tree) tree.update(node);else tree=create(node);
        });
      },
      get root(){return tree.root;},
      find(label){return tree.root.findByProps({accessibilityLabel:label});},
      async tap(label){await act(async()=>this.find(label).props.onPress());},
      async open(){await this.tap("Pip reactions and stickers");},
      async unmount(){await act(async()=>tree.unmount());},
    };
  }
  return {client,rows,signals,advance,timers,channels,deny(){rejectInsert=true;}};
}

test("two simulated participants see one confirmed sticker at the real seat or listener name",async()=>{
  const f=fixture(), speaker=f.client("sara",false), listener=f.client("ida",true);
  await speaker.render(); await listener.render(); await f.advance(530);
  await speaker.open();
  assert.equal(speaker.root.findByType("Sheet").findAllByType("Sticker").length,8);
  await speaker.tap("Laugh reaction");
  assert.deepEqual(f.rows.map(row=>row.user_id),["sara"]);
  assert.deepEqual(f.signals,[{type:"broadcast",event:"refresh",payload:{}}]);
  for(const client of [speaker,listener]) {
    const art=client.root.findByProps({testID:"pip-seat"}).findByType("Sticker");
    assert.equal(art.props.mood,"laugh");
    assert.equal(art.props.animate,client===speaker);
    assert.equal(client.posts.length,0);
  }
  await speaker.open();await speaker.tap("Love reaction");
  assert.equal(f.rows.length,1,"rapid second tap cannot write");
  await f.advance(700);await listener.open();await listener.tap("Clap reaction");
  for(const client of [speaker,listener]) {
    const strip=client.root.findByProps({testID:"pip-listeners"});
    assert.equal(strip.findByType("Sticker").props.mood,"clap");
    assert.equal(strip.findByType("Text").children[0],"Ida");
  }
  await f.advance(1510);
  assert.equal(listener.root.findAllByProps({testID:"pip-seat"}).length,0,"wakes cannot restart a finished reaction");
  await f.advance(700);
  assert.equal(speaker.root.findAllByProps({testID:"pip-listeners"}).length,0);
  await speaker.unmount();await listener.unmount();
  assert.equal(f.channels.size,0); assert.equal(f.timers.size,0);
});

test("quiet and host controls stop playback. Forged notifications and denied inserts cannot create a reaction",async()=>{
  const f=fixture(), s=f.client("sara",false);
  await s.render(); await f.advance(550);
  await act(async()=>[...f.channels][0].receive({payload:{user_id:"sara",emoji:"😂"}}));
  assert.equal(s.root.findAllByProps({testID:"pip-seat"}).length,0);
  await s.open();await s.tap("Wow reaction");
  assert.equal(s.root.findAllByProps({testID:"pip-seat"}).length,1);
  await s.render(false);
  assert.equal(s.root.findAllByProps({testID:"pip-seat"}).length,0);
  assert.equal(f.channels.size,0);assert.equal(f.timers.size,0);
  s.snapshot.settings.allow_reactions=false;await s.render();
  assert.equal(s.root.findAllByProps({testID:"pip-picker"}).length,0);
  s.snapshot.settings.allow_reactions=true;await f.advance(2500);await s.render();
  f.deny();await s.open();await s.tap("Wow reaction");
  assert.equal(s.root.findAllByProps({testID:"pip-seat"}).length,0);
  assert.equal(s.root.findAllByProps({accessibilityRole:"alert"}).length,1);
  assert.equal(f.signals.length,1); await s.unmount();
});

test("a chat sticker uses a portable, exact message and follows chat permissions", async()=>{
  const f=fixture(), s=f.client("sara",false);
  await s.render(true,false); await s.open();
  assert.equal(s.find("Chat sticker").props.disabled,true);
  await s.render();await s.tap("Chat sticker");await s.tap("Love sticker");
  assert.deepEqual(s.posts,["[Pip sticker · love]"]);assert.equal(f.rows.length,0);
  const art=s.component.pipStickerFor(s.posts[0]);
  assert.equal(art.props.animate,false);assert.equal(art.props.mood,"love");
  assert.equal(s.component.pipStickerFor(s.posts[0]+" visit a URL"),null);
  await s.unmount();
});

test("the playback window drops stale, repeated, out-of-room, unknown, and malformed events",()=>{
  const accept=fixture().client("sara",false).component.reactionWindow("room",90000);
  const people=new Set(["sara","ida"]);
  const row={id:1,room_id:"room",user_id:"sara",emoji:"👋",created_at:new Date(100000).toISOString()};
  const bad=[{room_id:"other"},{user_id:"absent"},{emoji:"fake"},{created_at:"invalid"},
    {created_at:new Date(80000).toISOString()},{created_at:new Date(101500).toISOString()},{created_at:new Date(91000).toISOString()}];
  assert.deepEqual(accept(bad.map((item,i)=>({...row,...item,id:10+i})),people,100000),[]);
  assert.equal(accept([row,row],people,100000).length,1);
  assert.equal(accept([row,{...row,id:2}],people,100000).length,0);
});

test("an offset phone clock keeps local playback length and rejects stale server rows",()=>{
  const accept=fixture().client("sara",true).component.reactionWindow("room",100000);
  const ahead=70_000, now=108000;
  const row={id:1,room_id:"room",user_id:"sara",emoji:"😂",created_at:new Date(now+ahead).toISOString()};
  const old={...row,id:2,created_at:new Date(now+ahead-6000).toISOString()};
  const active=accept([old,row],new Set(["sara"]),now,ahead);
  assert.equal(active.length,1); assert.equal(active[0].until,now+2200);
});

test("room motion off still sends and shows confirmed seat reactions as static stickers", async () => {
  const f = fixture(), s = f.client("sara", false);
  await s.render(true, true, false);
  try {
    await s.open();
    await s.tap("Clap reaction");
    assert.equal(f.rows.length, 1);
    assert.equal(s.root.findByProps({testID:"pip-seat"}).findByType("Sticker").props.animate, false);
    await f.advance(2300);
    assert.equal(s.root.findAllByProps({testID:"pip-seat"}).length, 0);
  } finally { await s.unmount(); }
});
