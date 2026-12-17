const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

// Exercise the real chat tile, photo and video views with simulated Expo
// players. No microphone, storage credentials or remote files are needed.
const load = name => new Function("exports","require","setTimeout","clearTimeout",
  ts.transpileModule(fs.readFileSync("src/components/"+name+".tsx","utf8"), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
      jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
  }).outputText);
const media = load("MediaPlayer");
const tile = load("ChatAttachment");

function runtime(t, overrides={}) {
  const calls = { activations:0, retries:0, audio:[], video:[], timers:new Set() };
  const host = { focused:true, room:false, game:false, os:"ios", ...overrides };
  const initial = { playing:false,isLoaded:false,currentTime:0,duration:0,didJustFinish:false };
  const schedule = (fn,delay) => {
    const handle = {fn,delay};calls.timers.add(handle);
    return handle;
  };
  function useMockPlayer(uri, options, collection, configure) {
    const player = React.useMemo(()=>{
      const p = {
        uri, options, released:false, plays:0, pauses:0, seeks:[], rates:[], listeners:new Map(),
        audioStatus:{...initial}, status:"readyToPlay",
        play(){
          this.plays++;
          if (host.failStart === "throw") throw Error("private diagnostic");
          if (host.failStart === "event") this.listeners.get("statusChange")?.({status:"error"});
        },
        pause(){this.pauses++;},
        async seekTo(second){this.seeks.push(second);if(this.wait)await this.wait;},
        setPlaybackRate(rate){this.rates.push(rate);},
        addListener(event,callback){
          this.listeners.set(event,callback);
          return {remove:()=>this.listeners.delete(event)};
        },
      };
      configure?.(p);
      collection.push(p);
      return p;
    },[uri]);
    React.useEffect(()=>()=>{player.released=true;},[player]);
    return player;
  }
  const modules = {
    "../theme/appearance":require("./appearance-fixture.cjs"),
    react:React, "react/jsx-runtime":require("react/jsx-runtime"),
    "react-native":{
      Platform:{OS:host.os}, StyleSheet:{create:s=>s}, ActivityIndicator:"ActivityIndicator",
      View:"View",Text:"Text",Modal:"Modal",Pressable:"Pressable",Image:"Image",
    },
    "@react-navigation/native":{useIsFocused:()=>host.focused},
    "./ScreenKit":{Button:"Button",Notice:"Notice"},
    "./VoiceIcons":{Play:"Play",Pause:"Pause",Video:"Video",RefreshCw:"RefreshCw"},
    "./PhotoLightbox":{PhotoLightbox:"PhotoLightbox"},
    "../room/LiveRoomProvider":{useLiveRoom:()=>({active:host.room?{roomId:"room"}:null})},
    "../gaming/useGameVoice":{useGameVoiceAudioActive:()=>host.game},
    "expo-audio":{
      useAudioPlayer:(uri,options)=>useMockPlayer(uri,options,calls.audio),
      useAudioPlayerStatus:p=>p.audioStatus,
    },
    "expo-video":{
      VideoView:"VideoView",
      useVideoPlayer:(uri,configure)=>useMockPlayer(uri,{},calls.video,configure),
    },
  };
  function loadComponent(init) {
    const exports={};
    init(exports,id=>{
      if(!Object.hasOwn(modules,id)) throw Error("Unexpected import "+id);
      return modules[id];
    },schedule,handle=>calls.timers.delete(handle));
    return exports;
  }
  modules["./MediaPlayer"]=loadComponent(media);
  const {ChatAttachment}=loadComponent(tile);
  let tree;
  const props = {
    kind:"audio",name:"Voice note.m4a",active:false,uri:"https://example.invalid/signed-a",
    onActivate:()=>{calls.activations++;},onRetry:()=>{calls.retries++;},
  };
  async function render(changes={},environment={}) {
    Object.assign(props,changes);Object.assign(host,environment);
    const element = React.createElement(ChatAttachment,props);
    await act(async()=>{if(tree)tree.update(element);else tree=create(element);});
  }
  async function close(){
    if(tree)await act(async()=>{tree.unmount();tree=null;});
  }
  t.after(close);
  const all=type=>tree.root.findAllByType(type);
  function control(label){
    const c=all("Pressable").find(n=>n.props.accessibilityLabel===label) ||
      all("Button").find(n=>n.props.title===label);
    assert.ok(c,"Missing control "+label);
    return c.props;
  }
  return {
    ...calls,calls,render,close,all,control,
    async status(changes){
      Object.assign(calls.audio.at(-1).audioStatus,changes);
      await render();
    },
    async tap(label,event){
      const c=control(label); assert.ok(!c.disabled,"Disabled control "+label);
      await act(async()=>{c.onPress(event);});
    },
    text:()=>all("Text").map(n=>n.props.children).flat().join(""),
  };
}

test("Attachments distinguish loading, unavailable, retryable and ready states without autoplay",async t=>{
  const h=runtime(t);
  await h.render({uri:undefined});
  assert.equal(h.all("ActivityIndicator").length,1);
  assert.equal(h.all("Pressable").length,0);
  await h.render({uri:""});
  await h.tap("Reload attachment");
  assert.equal(h.calls.retries,1);
  await h.render({onRetry:undefined});
  assert.equal(h.control("Reload attachment").disabled,true);
  await h.render({uri:"new",bytes:1024});
  assert.match(h.text(),/1 KB/);
  await h.tap("Play voice note");
  assert.equal(h.calls.activations,1);
  await h.render({name:"Audio.m4a",bytes:1572864});
  assert.match(h.text(),/1.5 MB/);
  await h.tap("Play audio");
  await h.render({kind:"video"});
  await h.tap("Play video");
  assert.equal(h.calls.activations,3);
  assert.equal(h.audio.length+h.video.length,0);
});

test("A note can show real peaks and duration without opening the microphone or loading audio",async t=>{
  const h=runtime(t);
  await h.render({uri:"signed",durationMs:64500,peaks:"0af".repeat(8),bytes:2048});
  assert.match(h.text(),/1:04.*Voice note/);
  assert.equal(h.control("Play voice note").accessibilityHint,"64 seconds");
  assert.equal(h.all("View").filter(v=>v.props.importantForAccessibility==="no-hide-descendants")[0].children.length,24);
  await h.render({peaks:"xxxx",durationMs:130000});
  assert.match(h.text(),/2 KB/);
  assert.equal(h.audio.length,0);
});

test("Voice starts once on load, keeps shared audio active, pauses on blur and never resumes by itself",async t=>{
  const h=runtime(t);
  await h.render({active:true});
  const [p]=h.audio;
  assert.equal(p.options.keepAudioSessionActive,true);
  assert.equal(h.control("Play audio").disabled,true);
  assert.equal(p.plays,0);
  await h.status({isLoaded:true,duration:70,currentTime:3});
  await h.status({playing:true});
  assert.equal(p.plays,1);
  assert.equal(h.timers.size,0);
  assert.match(h.text(),/0:03 \/ 1:10/);
  await h.tap("Pause audio");
  assert.equal(p.pauses,1);
  await h.status({playing:false});
  await h.tap("Play audio");
  assert.equal(p.plays,2);
  await h.render({},{focused:false});
  assert.equal(p.pauses,2);
  await h.render({},{focused:true});
  assert.equal(p.plays,2);
  await h.render({active:false});
  assert.equal(p.released,true);
});

test("Playback controls cycle rates, seek by touch, clamp accessible jumps and rewind after completion",async t=>{
  const h=runtime(t);
  await h.render({active:true});
  const [p]=h.audio;
  await h.status({isLoaded:true,duration:40,currentTime:10});
  for (const rate of [1,1.5,2]) await h.tap("Playback speed "+rate+" times");
  assert.deepEqual(p.rates,[1.5,2,1]);
  const track=()=>h.control("Playback position");
  assert.equal(track().accessibilityRole,"adjustable");
  assert.deepEqual(track().accessibilityValue,{min:0,max:100,now:25});
  await act(async()=>track().onLayout({nativeEvent:{layout:{width:160}}}));
  await h.tap("Playback position",{nativeEvent:{locationX:120}});
  await h.tap("Playback position",{nativeEvent:{locationX:240}});
  await h.status({currentTime:39});
  await act(async()=>track().onAccessibilityAction({nativeEvent:{actionName:"increment"}}));
  await h.status({currentTime:2});
  await act(async()=>track().onAccessibilityAction({nativeEvent:{actionName:"decrement"}}));
  await h.status({currentTime:40,didJustFinish:true});
  await h.tap("Play audio");
  assert.deepEqual(p.seeks,[30,40,40,0,0]);
  assert.equal(p.plays,2);
});

test("A timed-out voice note can retry with a fresh URL and releases timers and players on unmount",async t=>{
  const h=runtime(t);
  await h.render({active:true});
  const [timeout]=h.timers;
  assert.equal(timeout.delay,15000);
  await act(async()=>timeout.fn());
  await h.tap("Reload attachment");
  assert.equal(h.calls.retries,1);
  await h.render({uri:"https://example.invalid/signed-b"});
  assert.equal(h.audio.length,2);
  assert.equal(h.audio[0].released,true);
  assert.equal(h.timers.size,1);
  await h.status({error:"private network diagnostic"});
  assert.doesNotMatch(h.text(),/private/);
  await h.tap("Reload attachment");
  await h.close();
  assert.equal(h.timers.size,0);
  assert.equal(h.audio[1].released,true);
});

test("Switching tiles during an outstanding replay seek never calls play on the released player",async t=>{
  const h=runtime(t);
  await h.render({active:true});
  const [p]=h.audio;
  await h.status({isLoaded:true,duration:4,currentTime:4,didJustFinish:true});
  let finish;
  p.wait=new Promise(resolve=>{finish=resolve;});
  await h.tap("Play audio");
  assert.deepEqual(p.seeks,[0]);
  const before=p.plays;
  await h.render({active:false});
  await act(async()=>finish());
  assert.equal(p.released,true);
  assert.equal(p.plays,before);
});

test("Photo errors request renewal and the lightbox uses the latest signed URI",async t=>{
  const h=runtime(t);
  await h.render({kind:"image"});
  await act(async()=>h.all("Image")[0].props.onError());
  await h.tap("Reload photo");
  assert.equal(h.calls.retries,1);
  await h.render({uri:"https://example.invalid/photo-b"});
  await h.tap("Open photo");
  const box=()=>h.all("PhotoLightbox")[0].props;
  assert.equal(box().uri,"https://example.invalid/photo-b");
  await act(async()=>box().onClose());
  assert.equal(box().uri,null);
});

test("A deliberate video tap starts playback, allows retry and unsubscribes stale players",async t=>{
  const h=runtime(t);
  await h.render({kind:"video"});
  await h.tap("Play video");
  await h.render({active:true});
  const [p]=h.video;
  assert.equal(p.plays,1);
  assert.equal(p.loop,false);
  assert.equal(h.all("VideoView")[0].props.nativeControls,true);
  await act(async()=>p.listeners.get("statusChange")({status:"error",error:"private diagnostic"}));
  await h.tap("Reload video");
  assert.equal(h.calls.retries,1);
  await h.render({uri:"new-signed-uri"});
  assert.equal(p.released,true);
  assert.equal(p.listeners.size,0);
  assert.equal(h.video[1].plays,1);
  await h.close();
  assert.equal(h.video[1].released,true);
  assert.equal(h.video[1].listeners.size,0);
});

test("An active chat tile respects iOS voice and focus gates before constructing video",async t=>{
  const h=runtime(t,{room:true});
  await h.render({kind:"video",active:true});
  assert.equal(h.video.length,0);
  await h.render({},{room:false});
  assert.equal(h.video.length,0);
  await h.tap("Play video");
  assert.equal(h.video[0].plays,1);
  await h.render({},{focused:false});
  assert.equal(h.video[0].released,true);
  await h.render({},{focused:true});
  assert.equal(h.video.length,1);
  await h.tap("Play video");
  assert.equal(h.video.length,2);
});

test("Blur during replay invalidates pending seeks, even if the screen regains focus",async t=>{
  const h=runtime(t);
  await h.render({active:true});
  await h.status({isLoaded:true,duration:20,currentTime:20,didJustFinish:true});
  const [p]=h.audio;
  let finish;
  p.wait=new Promise(resolve=>{finish=resolve;});
  await h.tap("Play audio");
  await h.tap("Play audio");
  assert.deepEqual(p.seeks,[0]);
  const before=p.plays;
  await h.render({},{focused:false});
  await h.render({},{focused:true});
  await act(async()=>finish());
  assert.equal(p.plays,before);
});

test("An audio load arriving after timeout never starts behind the reload control",async t=>{
  const h=runtime(t);
  await h.render({active:true});
  const [timeout]=h.timers;
  await act(async()=>timeout.fn());
  await h.status({isLoaded:true,duration:15});
  assert.equal(h.audio[0].plays,0);
  assert.equal(h.timers.size,0);
  await h.tap("Reload attachment");
  assert.equal(h.calls.retries,1);
});

test("Video never autoplays when a signed URL refreshes on a blurred Android screen",async t=>{
  const h=runtime(t,{os:"android",focused:false});
  await h.render({kind:"video",active:true});
  await h.render({uri:"refreshed-url"});
  await h.render({},{focused:true});
  assert.ok(h.video.every(player=>player.plays===0));
});

test("Video startup exceptions and immediate error events both produce a working retry",async t=>{
  for (const failStart of ["event","throw"]) {
    const h=runtime(t,{os:"android",failStart});
    await h.render({kind:"video",active:true});
    await h.tap("Reload video");
    assert.equal(h.calls.retries,1);
    assert.doesNotMatch(h.text(),/private diagnostic/);
    await h.close();
    assert.equal(h.video[0].listeners.size,0);
  }
});
