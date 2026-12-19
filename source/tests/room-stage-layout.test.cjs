const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const React=require('react'),{act,create}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
const flatten=style=>Array.isArray(style)?Object.assign({},...style.map(flatten)):(style??{});
const seatModule = ts.transpileModule(fs.readFileSync("src/room/RoomSeat.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 }
}).outputText;
function plusMarks(node) {
  return node.findAllByType("Path").filter(path => path.props.d === "M12 4v16M4 12h16");
}
function runtime(width,fontScale=1,height=800,options={}){
 class Value{interpolate(){return 0;}}
 const rn={View:'View',Image:'SeatArt',Text:'Text',Pressable:'Seat',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width,fontScale,height}),AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:()=>({remove(){}})},Animated:{Value,View:'AnimatedView',timing:()=>({start(){},stop(){}})}};
 const modules={'./RoomReactions':{SeatReaction:()=>null},'./RoomTone':require('./room-tone-harness.cjs'),'react-native-svg':{__esModule:true,default:'Svg',Path:'Path'},'react-native':rn,'expo-linear-gradient':{LinearGradient:'Gradient'},'../components/VoiceIcons':new Proxy({},{get:(_,name)=>String(name)}),'../components/Avatar':{Avatar:'Avatar'},'../components/AvatarFrame':{AnimatedSeatFrame:'Frame',resolveFrameVariant:x=>x},'../services/supabase':{supabase:options.db??{rpc:()=>({abortSignal:async()=>({data:(options.frames??[]).map(row=>({expires_at:null,equipped:true,...row,cosmetics:{active:true,...row.cosmetics}})),error:null})}),channel:()=>({on(){return this;},subscribe(){return this;}}),removeChannel:async()=>{}}},'./LiveRoomProvider':{useRoomVoice:()=>options.voice??{joined:true,network:'good',activeSpeakerUids:[],speakerVolumes:{}}},'./RoomSurface':{ink:{}},'./microphoneLabels':{microphoneLabel:(n,host=false)=>host||n===1?'Host microphone':`Mic ${n-1}`} };
 const seat = {exports:{}};
 new Function("module", "exports", "require", seatModule)(seat, seat.exports, id => {
   if (id.startsWith("../../assets/room-seats/")) {
     assert.ok(fs.existsSync("src/room/" + id), "bundled seat artwork is present");
     return id.split("/").pop();
   }
   return modules[id] ?? require(id);
 });
 modules["./RoomSeat"] = seat.exports;
 const m={exports:{}};new Function('module','exports','require','setInterval','clearInterval','Date','setTimeout','clearTimeout',ts.transpileModule(fs.readFileSync('src/room/RoomStage.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>modules[id]??require(id),()=>1,()=>{},options.clock?.Date??Date,options.clock?.schedule??setTimeout,options.clock?.cancel??clearTimeout);
 return m.exports.MicSeatGrid;
}
for(const [width,count,columns] of [[390,9,4],[320,9,4],[350,16,4],[360,16,5],[390,13,4],[260,7,3]])test(`${count} real microphone seats center the host above guests and fit a ${width}dp screen`,async()=>{
 const MicSeatGrid=runtime(width),selected=[];
 const snapshot={room:{id:'room',created_by:'host',seat_count:count},members:[{user_id:'host',seat_number:1,room_role:'host',mic_muted:true,profiles:{display_name:'Host',public_id:1}}],settings:{},seats:[],requests:[],invites:[]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson:person=>selected.push(person.user_id),onSeat:number=>selected.push(number)}));});
 const seats=tree.root.findAllByType('Seat');assert.equal(seats.length,count);
 const hostPosition=tree.root.findByProps({testID:'room-host-position'});
 assert.equal(hostPosition.findAllByType('Seat').length,1);assert.equal(hostPosition.findByType('Seat').props.testID,'room-mic-seat-1');
 const grid=tree.root.findByProps({testID:'room-guest-seats'});
 assert.equal(grid.findAllByType('Seat').length,count-1);
 assert.equal(flatten(grid.props.style).justifyContent,'center');assert.equal(flatten(grid.props.style).width,'100%');
 for(const seat of grid.findAllByType('Seat'))assert.equal(flatten(seat.props.style).width,`${100/columns}%`);
 const avatar=tree.root.findByType('Avatar');assert.ok(avatar.props.size+28+6<=width-24,'host frame must fit its dedicated centered position');
 for(const seat of grid.findAllByType('Seat')){
   const container=seat.findAllByType('View').find(node=>typeof flatten(node.props.style).height==='number');
   assert.ok(flatten(container.props.style).width+6<=(width-24)/columns+.001,'guest frame and ring must stay inside the actual seat hit area');
 }
 await act(()=>seats[0].props.onPress());await act(()=>seats.at(-1).props.onPress());assert.deepEqual(selected,['host',count]);
 await act(()=>tree.unmount());
});
test('only active, connected and unmuted speakers have a waveform and spoken status', async () => {
  const voice = { joined: true, network: 'good', activeSpeakerUids: [1, 2, 3], speakerVolumes: { 1: 0, 2: 96, 3: 50, 4: 95 } };
  const MicSeatGrid = runtime(390, 1, 844, { voice });
  const snapshot = {
    room: { id: 'room', created_by: 'user1', seat_count: 5 }, settings: {}, requests: [], invites: [],
    seats: [{ seat_number: 3, muted_by_host: true }],
    members: [1, 2, 3, 4].map(n => ({
      user_id: 'user' + n, seat_number: n, room_role: n === 1 ? 'host' : 'listener', mic_muted: n === 2,
      profiles: { display_name: 'Member ' + n, public_id: n },
    })),
  };
  let tree;
  const render = async () => act(async () => {
    const element = React.createElement(MicSeatGrid, { snapshot, onPerson() {}, onSeat() {} });
    if (tree) tree.update(element);
    else tree = create(element);
  });
  await render();
  const host = tree.root.findByProps({ testID: 'room-mic-seat-1' });
  assert.equal(tree.root.findAllByType('AudioLines').length, 1);
  assert.equal(host.findAllByType('AudioLines').length, 1, 'a rounded audio level of zero can still have an active speaker ID');
  assert.match(host.props.accessibilityLabel, /speaking/);
  assert.equal(tree.root.findAllByType('MicOff').length, 2);
  voice.network = 'connecting';
  await render();
  assert.equal(tree.root.findAllByType('AudioLines').length, 0, 'old volume readings are ignored during reconnection');
  assert.doesNotMatch(host.props.accessibilityLabel, /speaking/);
  await act(() => tree.unmount());
});

test('inviting seat labels retain seat numbers, moderation states and profile versus seat actions',async()=>{
 const MicSeatGrid=runtime(390),selected=[];
 const snapshot={room:{id:'room',created_by:'host',seat_count:6},members:[
  {user_id:'host',seat_number:1,room_role:'host',mic_muted:false,profiles:{display_name:'Ayrin',public_id:1}},
  {user_id:'admin',seat_number:2,room_role:'moderator',mic_muted:false,moderation_muted:true,profiles:{display_name:'Sia',public_id:2,level:30}}
 ],settings:{},seats:[{seat_number:3,locked:true}],requests:[{preferred_seat:5}],invites:[{seat_number:3},{seat_number:4}]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson:person=>selected.push(person.user_id),onSeat:number=>selected.push(number)}));});
 const seats=tree.root.findAllByType('Seat');
 assert.match(seats[0].props.accessibilityLabel,/Ayrin, Host microphone, microphone on/);
 assert.match(seats[1].props.accessibilityLabel,/Sia, admin, muted/);
 assert.equal(seats[2].props.accessibilityLabel,'Mic 2, locked');
 assert.equal(seats[3].props.accessibilityLabel,'Mic 3, invited');
 assert.equal(seats[4].props.accessibilityLabel,'Mic 4, requested');
 assert.equal(seats[5].props.accessibilityLabel,'Mic 5, empty');
 const labels=seat=>seat.findAllByType('Text').map(node=>node.props.children);
 assert.ok(labels(seats[2]).includes('Locked · 2'),'locked state takes precedence over a pending invitation');
 assert.ok(labels(seats[3]).includes('Invited · 3'));assert.ok(labels(seats[4]).includes('Requested · 4'));assert.ok(!labels(seats[5]).includes('Join'),'the seat number is the only empty-seat label');assert.ok(labels(seats[5]).includes(5),'the open chair numbers guests separately from the host');
 assert.equal(seats[2].findAllByType('LockKeyhole').length,1);assert.equal(seats[3].findAllByType('Hourglass').length,1);assert.equal(seats[4].findAllByType('Hand').length,1,'pending state markers remain separate from the plus action');
 await act(()=>{seats[0].props.onPress();seats[1].props.onLongPress();seats[2].props.onPress();seats[5].props.onPress();});
 assert.deepEqual(selected,['host',2,3,6]);
 await act(()=>tree.unmount());
});

test('a host seated at an arbitrary server seat remains one real microphone with its original controls',async()=>{
 const MicSeatGrid=runtime(390),selected=[];
 const snapshot={room:{id:'room',created_by:'host',seat_count:9},members:[
  {user_id:'guest',seat_number:1,room_role:'cohost',mic_muted:false,profiles:{display_name:'Guest admin',public_id:2}},
  {user_id:'host',seat_number:7,room_role:'host',mic_muted:false,profiles:{display_name:'Room owner',public_id:1}}
 ],settings:{mute_all:true},seats:[{seat_number:7,muted_by_host:true}],requests:[],invites:[]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson:p=>selected.push(p.user_id),onSeat:n=>selected.push(n)}));});
 const all=tree.root.findAllByType('Seat');assert.equal(all.length,8);
 assert.equal(new Set(all.map(n=>n.props.testID)).size,8,'actual guest server microphones appear once; reserved server seat1 stays off the guest grid');
 const host=tree.root.findByProps({testID:'room-host-position'}).findByType('Seat');
 assert.equal(host.props.testID,'room-mic-seat-7');assert.match(host.props.accessibilityLabel,/Room owner, Host microphone, muted/);
 const guests=tree.root.findByProps({testID:'room-guest-seats'}).findAllByType('Seat');
 assert.deepEqual(guests.map(n=>n.props.testID),[2,3,4,5,6,8,9].map(n=>`room-mic-seat-${n}`));
 assert.equal(all.some(n=>n.props.testID==='room-mic-seat-1'),false,'reserved host seat cannot become a guest join target');
 await act(()=>{host.props.onLongPress();host.props.onPress();guests[0].props.onPress();guests.at(-1).props.onPress();});
 assert.deepEqual(selected,[7,'host',2,9]);await act(()=>tree.unmount());
});
test('unseated, absent or invalid owner seats never fabricate a host microphone or remove real guest positions',async()=>{
 const MicSeatGrid=runtime(320);
 for(const ownerSeat of [null,undefined,0,10]){
  const members=ownerSeat===undefined?[]:[{user_id:'host',seat_number:ownerSeat,room_role:'host',mic_muted:true,profiles:{display_name:'Host',public_id:1}}];
  const snapshot={room:{id:'room',created_by:'host',seat_count:9},members,settings:{},seats:[],requests:[],invites:[]};
  let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson(){},onSeat(){}}));});
  assert.equal(tree.root.findAllByProps({testID:'room-host-position'}).length,0);
  const guests=tree.root.findByProps({testID:'room-guest-seats'}).findAllByType('Seat');assert.equal(guests.length,8);
  assert.deepEqual(guests.map(n=>n.props.testID),Array.from({length:8},(_,i)=>`room-mic-seat-${i+2}`));
  await act(()=>tree.unmount());
 }
});
test('large text reduces guest columns without changing microphone identities',async()=>{
 const MicSeatGrid=runtime(320,1.8),snapshot={room:{id:'room',created_by:'host',seat_count:9},members:[],settings:{},seats:[],requests:[],invites:[]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson(){},onSeat(){}}));});
 const seats=tree.root.findByProps({testID:'room-guest-seats'}).findAllByType('Seat');assert.equal(seats.length,8);
 for(const seat of seats)assert.equal(flatten(seat.props.style).width,`${100/3}%`);
 await act(()=>tree.unmount());
});

test('short phones compact the portrait stage while preserving all nine seat targets',async()=>{
 const snapshot={room:{id:'room',created_by:'host',seat_count:9},members:[{user_id:'host',seat_number:1,room_role:'host',mic_muted:false,profiles:{display_name:'Host',public_id:1}}],settings:{},seats:[],requests:[],invites:[]};
 const dimensions=[];
 for(const height of [800,640]){
  const MicSeatGrid=runtime(320,1,height);let tree;
  await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson(){},onSeat(){}}));});
  const guests=tree.root.findByProps({testID:'room-guest-seats'}).findAllByType('Seat');assert.equal(guests.length,8);
  const guest=flatten(guests[0].props.style),host=tree.root.findByType('Avatar');
  assert.ok(guest.minHeight>=44);dimensions.push({guestHeight:guest.minHeight,hostPortrait:host.props.size});
  await act(()=>tree.unmount());
 }
 assert.ok(dimensions[1].guestHeight<dimensions[0].guestHeight,'short phone leaves more room for chat below the same two guest rows');
 assert.ok(dimensions[1].hostPortrait<dimensions[0].hostPortrait);
});

for(const [width,fontScale,height,columns] of [[390,1,844,4],[320,1,800,4],[260,1,800,3],[320,1.8,800,3],[320,1,640,4]])test(`equipped portraits and frames remain square inside the ${width}dp/${fontScale} text/${height}dp premium seat`,async()=>{
 const frames=['host','guest'].map(user_id=>({user_id,cosmetics:{type:'frame',sku:'frame_amethyst'}}));
 const MicSeatGrid=runtime(width,fontScale,height,{frames}),snapshot={room:{id:'room',created_by:'host',seat_count:9},members:[
  {user_id:'host',seat_number:1,room_role:'host',mic_muted:false,profiles:{display_name:'Host',public_id:1}},
  {user_id:'guest',seat_number:2,room_role:'listener',mic_muted:false,profiles:{display_name:'Guest',public_id:2}}
 ],settings:{},seats:[],requests:[],invites:[]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson(){},onSeat(){}}));});
 for(const n of [1,2]){
  const seat=tree.root.findByProps({testID:`room-mic-seat-${n}`}),art=flatten(seat.findByProps({testID:`room-seat-art-${n}`}).props.style);
  const frame=seat.findByType('Frame'),portrait=seat.findByType('Avatar');
  if(n===1)assert.equal(flatten(seat.props.style).flexDirection,"column");
  assert.equal(art.width,art.height,'frame rendering viewport must stay square');
  assert.equal(frame.props.size+24,art.width,'authored frame diameter remains unchanged');
  assert.equal(portrait.props.size,frame.props.size+4,'the frame size preserves the compact +20dp square around the requested portrait' );
  assert.equal(seat.findAllByType('Gradient').length,0,'equipped frames remain the only full decorative rim around real people');
  assert.equal(seat.findAllByProps({testID:`room-seat-portrait-rim-${n}`}).length,0,'an equipped frame never receives a second portrait rim');
  if(n===2)assert.ok(art.width+6<=(width-24)/columns+.001,'frame and padding fit the actual guest column');
 }
 const host=tree.root.findByProps({testID:'room-mic-seat-1'}).findByType('Avatar');
 assert.equal(host.props.size,height<720?50:64,'host has the intended larger portrait');
 const empty=tree.root.findByProps({testID:'room-mic-seat-3'});
 assert.equal(plusMarks(empty).length,1,'normal microphones always use a centered plus');
 assert.equal(empty.findAllByType('SeatArt').length,0,'a theme never grants a paid chair');
 const target=flatten(empty.findByType('Gradient').props.style);
 assert.ok(target.width<=(width-24)/columns-6,'the plus stays within the microphone hit target');
 assert.ok(empty.findAllByType('Text').some(n=>n.props.children===2),'the guest number excludes the reserved host seat');
 await act(()=>tree.unmount());
});

for(const [width,height,budget] of [[390,844,296],[320,690,260]])test(`all nine seat identities fit the ${budget}dp stage budget at ${width}x${height} with compact portraits and unboxed names`,async()=>{
 const MicSeatGrid=runtime(width,1,height),snapshot={room:{id:'room',created_by:'host',seat_count:9},members:Array.from({length:9},(_,i)=>({user_id:i?'member-'+i:'host',seat_number:i+1,room_role:i?'listener':'host',mic_muted:false,profiles:{display_name:i?'A guest with a longer display name':'Room host',public_id:i+1,level:30}})),settings:{},seats:[],requests:[],invites:[]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson(){},onSeat(){}}));});
 const stage=flatten(tree.root.findByProps({testID:'room-mic-stage'}).props.style),hostPosition=flatten(tree.root.findByProps({testID:'room-host-position'}).props.style);
 function seatHeight(n){
  const seat=tree.root.findByProps({testID:`room-mic-seat-${n}`}),seatStyle=flatten(seat.props.style);
  const art=flatten(seat.findByProps({testID:`room-seat-art-${n}`}).props.style),identity=seat.findByProps({testID:`room-seat-identity-${n}`}),identityStyle=flatten(identity.props.style);
  const textHeight=Math.max(...identity.findAllByType('Text').map(text=>flatten(text.props.style).lineHeight??0));
  const renderedHeight=seatStyle.flexDirection==="row"?Math.max(art.height,textHeight+32):art.height+(identityStyle.marginTop??0)+Math.max(identityStyle.minHeight,textHeight+2*(identityStyle.paddingVertical??0))+(seatStyle.paddingBottom??0);
  assert.equal(seat.children.filter(child=>child.type==='Text').length,0,'role and level do not create another vertical row below the identity');
  return Math.max(seatStyle.minHeight,renderedHeight);
 }
 const host=tree.root.findByProps({testID:'room-mic-seat-1'}).findByType('Avatar'),guest=tree.root.findByProps({testID:'room-mic-seat-2'}).findByType('Avatar');
 assert.equal(host.props.size,height<720?50:64);assert.equal(guest.props.size,height<720?38:49);
 for(let n=1;n<=9;n++){
  const seat=tree.root.findByProps({testID:`room-mic-seat-${n}`}),portrait=seat.findByType('Avatar'),rim=flatten(seat.findByProps({testID:`room-seat-portrait-rim-${n}`}).props.style);
  assert.equal(rim.width,portrait.props.size+6);assert.equal(rim.height,rim.width);assert.equal(rim.borderRadius,rim.width/2,'unframed people receive one circular rim');
  assert.equal(seat.findAllByType('Gradient').length,0,'occupied people are shown without an empty-seat surface');
 }
 const guestHeights=Array.from({length:8},(_,i)=>seatHeight(i+2));
 const occupiedHeight=stage.paddingTop+stage.paddingBottom+hostPosition.marginBottom+seatHeight(1)+Math.max(...guestHeights.slice(0,4))+Math.max(...guestHeights.slice(4));
 assert.ok(occupiedHeight<=budget,`all names and actual levels fit: ${occupiedHeight}dp <= ${budget}dp`);
 await act(()=>tree.unmount());
});

test('reconnection, role and level remain accessible within one compact identity row',async()=>{
 const MicSeatGrid=runtime(320),snapshot={room:{id:'room',created_by:'host',seat_count:9},members:[{user_id:'host',seat_number:1,room_role:'host',mic_muted:true,last_seen_at:new Date(Date.now()-60000).toISOString(),profiles:{display_name:'Ayrin',public_id:1,level:40}},{user_id:'admin',seat_number:2,room_role:'moderator',mic_muted:false,profiles:{display_name:'Sia',public_id:2,level:30}}],settings:{},seats:[],requests:[],invites:[]};
 let tree;await act(async()=>{tree=create(React.createElement(MicSeatGrid,{snapshot,onPerson(){},onSeat(){}}));});
 const host=tree.root.findByProps({testID:'room-mic-seat-1'}),admin=tree.root.findByProps({testID:'room-mic-seat-2'});
 assert.match(host.props.accessibilityLabel,/Ayrin, Host microphone, muted, level 40, reconnecting/);
 const identity=host.findByProps({testID:'room-seat-identity-1'});assert.equal(identity.findAllByType('Crown').length,1);assert.equal(identity.findAllByType('Hourglass').length,1);
 assert.match(admin.props.accessibilityLabel,/Sia, admin, microphone on, level 30/);
 assert.equal(admin.findByProps({testID:'room-seat-identity-2'}).findAllByType('Shield').length,1);
 await act(()=>tree.unmount());
});

test('compact frame props keep actual standard, sovereign and milestone portrait openings square and fitted',async()=>{
 const path=require('node:path'),cache=new Map();
 const rn={AppState:{currentState:'active',addEventListener:()=>({remove(){}})},View:'View',Text:'Text',Image:'Image',Pressable:'PortraitButton',StyleSheet:{create:x=>x,absoluteFill:{position:'absolute'}},AccessibilityInfo:{isReduceMotionEnabled:async()=>true,addEventListener:()=>({remove(){}})},Animated:{View:'AnimatedView',Value:class{setValue(){}stopAnimation(){}interpolate(){return 0;}},timing:()=>({start(){},stop(){}})}};
 const mocks={'react-native':rn,'react-native-svg':new Proxy({},{get:(_,name)=>String(name)}),'expo-linear-gradient':{LinearGradient:'Gradient'},'lucide-react-native':new Proxy({},{get:(_,name)=>String(name)}),'./SovereignArtwork':{SOVEREIGN_FRAME:'sovereign.png'},'./JewelFrameArt':{jewelFrame:()=>undefined},'./PremiumFrameArt':{PremiumFrameArt:'FrameArt'},'./VerificationBadge':{VerificationBadge:'Verification'},'./PhotoLightbox':{PhotoLightbox:'Lightbox'}};
 function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
  const m={exports:{}};cache.set(file,m);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('module','exports','require',code)(m,m.exports,id=>{
   if(Object.hasOwn(mocks,id))return mocks[id];if(id.endsWith('.png'))return id;
   if(id.startsWith('.')){const candidate=path.resolve(path.dirname(file),id);for(const extension of ['.ts','.tsx','.js'])if(fs.existsSync(candidate+extension))return load(candidate+extension);}
   return require(id);
  });return m.exports;
 }
 const {AnimatedSeatFrame}=load('src/components/AvatarFrame.tsx'),{Avatar}=load('src/components/Avatar.tsx'),{milestoneFrameLayout}=load('src/components/milestoneFrameLayout.js');
 for(const portraitSize of [38,42,44,48])for(const variant of ['amethyst','sovereign','level20','level40','level60','level80','level100']){
  let tree;await act(async()=>{tree=create(React.createElement(AnimatedSeatFrame,{size:portraitSize-4,variant},React.createElement(Avatar,{size:portraitSize,name:'Member',uri:'https://photos.example/member.jpg'})));});
  const diameter=portraitSize+20,outer=flatten(tree.root.findAllByType('View')[0].props.style);
  assert.equal(outer.width,diameter);assert.equal(outer.height,diameter);assert.equal(outer.aspectRatio,1,'the original frame always gets one square scale');
  const image=tree.root.findAllByType('Image').find(node=>node.props.source?.uri==='https://photos.example/member.jpg');assert.ok(image);
  const portrait=flatten(image.parent.props.style),milestone=variant.startsWith('level')?milestoneFrameLayout(variant,diameter):null;
  const opening=milestone?.portrait.diameter??diameter*(variant==='sovereign'?.645:.755);
  assert.equal(portrait.width,opening,`${variant}: shared frame context selects its authored opening`);
  assert.equal(portrait.height,opening);assert.equal(portrait.borderRadius,opening/2);
  assert.equal(image.props.resizeMode,'cover','the member photo keeps its proportions inside the authored circular opening');
  await act(()=>tree.unmount());
 }
});


test("The host row stays clear as microphones fill and each seat keeps its own status", async () => {
  const Stage = runtime(390);
  const snapshot = {
    room: { id: "room", created_by: "host", seat_count: 7 },
    settings: {},
    members: [{ user_id: "host", seat_number: 1, profiles: { display_name: "Mira" } }],
    invites: [{ seat_number: 5 }],
    requests: [{ preferred_seat: 6 }],
    seats: [{ seat_number: 7, locked: true }],
  };
  let tree;
  for (const occupied of [0, 2, 3]) {
    const members = snapshot.members.concat(Array.from({ length: occupied }, (_, i) => ({
      user_id: "guest-" + i, seat_number: i + 2, profiles: { display_name: "Guest " + i },
    })));
    const view = React.createElement(Stage, { snapshot: { ...snapshot, members } });
    await act(async () => {
      if (tree) tree.update(view);
      else tree = create(view);
    });
    const row = tree.root.findByProps({ testID: "room-host-position" });
    assert.deepEqual(row.findAllByType("Text").map(node => node.props.children), ["Host", "Mira"]);
    assert.equal(tree.root.findAllByProps({ testID: "room-open-count" }).length, 0);
    for (const [seat, state] of [[5, "invited"], [6, "requested"], [7, "locked"]]) {
      const mic = tree.root.findByProps({ testID: "room-mic-seat-" + seat });
      assert.equal(mic.props.accessibilityLabel, "Mic " + (seat - 1) + ", " + state);
    }
  }
  await act(() => tree.unmount());
});

test("Stage invitations are separate from mic taps and keep the real host in the middle",async()=>{
 const Stage=runtime(395);
 const snapshot={room:{id:"room",created_by:"host",seat_count:9},settings:{}, members:[{user_id:"host",seat_number:1,profiles:{display_name:"Mira"}}],invites:[],requests:[],seats:[]};
 const calls=[]; let tree;
 await act(async()=>{tree=create(React.createElement(Stage,{snapshot,onInvite:()=>calls.push("invite"),onPerson:()=>calls.push("profile")}));});
 const invite=tree.root.findByProps({testID:"room-invite"});
 const host=tree.root.findByProps({testID:"room-mic-seat-1"});
 const row=tree.root.findByProps({testID:"room-host-position"});
 const anchor=flatten(invite.props.style({pressed:false}));
 assert.equal(flatten(row.props.style).alignItems,"center");
 assert.equal(anchor.position,"absolute");
 assert.equal(anchor.right,0);
 assert.deepEqual(row.findAllByType("Text").map(node=>node.props.children),["Host","Mira","1 on mic","Invite"]);
 assert.equal(host.findAllByProps({testID:"room-invite"}).length,0);
 assert.equal(host.findAllByType('Svg').length,1);
 await act(()=>{invite.props.onPress();host.props.onPress();});
 assert.deepEqual(calls,["invite","profile"]);
 await act(()=>tree.unmount());
});

const { RoomToneProvider, getRoomTone, themes } = require("./room-tone-harness.cjs");

for (const [width, height] of [[360, 690], [390, 844], [430, 932]]) {
  test(`Six microphones surround a seated owner without crossing any hit targets at ${width}dp`, async t => {
    const Stage = runtime(width, 1, height);
    const snapshot = stageSample();
    snapshot.room.seat_count = 7;
    snapshot.seats = [{ seat_number: 7, locked: true }];
    const calls = [];
    const render = value => React.createElement(Stage, {
      snapshot: value,
      onSeat: seat => calls.push(seat), onPerson: member => calls.push(member.user_id),
      onInvite: () => calls.push("invite"),
    });
    let tree;
    await act(async () => { tree = create(render(snapshot)); });
    t.after(() => act(() => tree.unmount()));
    const node = testID => tree.root.findByProps({ testID });
    const stage = flatten(node("room-mic-stage").props.style);
    const ring = flatten(node("room-guest-seats").props.style);
    const w = width - 2 * stage.paddingHorizontal;
    assert.ok(stage.paddingTop + stage.paddingBottom + ring.height <= (height < 720 ? 260 : 296));
    const hostHeight = node("room-mic-seat-1").findByType("Avatar").props.size + 43;
    const boxes = [
      { x: 0.3 * w, y: (ring.height - hostHeight) / 2, w: 0.4 * w, h: hostHeight },
      { x: 0.77 * w, y: 10, w: 0.23 * w, h: 44 },
    ];
    for (let i = 2; i <= 7; i++) {
      const wrapper = flatten(node("room-orbit-seat-" + i).props.style);
      const art = flatten(node("room-seat-art-" + i).props.style);
      const box = {
        x: parseFloat(wrapper.left) / 100 * w, y: wrapper.top,
        w: parseFloat(wrapper.width) / 100 * w, h: art.height + 18,
      };
      assert.ok(box.w >= art.width + 6 && box.y + box.h <= ring.height);
      for (const other of boxes) {
        const xOverlap = Math.min(box.x + box.w, other.x + other.w) - Math.max(box.x, other.x);
        const yOverlap = Math.min(box.y + box.h, other.y + other.h) - Math.max(box.y, other.y);
        assert.ok(xOverlap < 0.01 || yOverlap < 0.01, "no competing tap targets");
      }
      boxes.push(box);
      await act(() => node("room-mic-seat-" + i).props.onPress());
    }
    await act(() => { node("room-mic-seat-1").props.onPress(); node("room-invite").props.onPress(); });
    assert.deepEqual(calls, ["guest", "muted", "restricted", 5, 6, 7, "host", "invite"]);
    await act(async () => tree.update(render({ ...snapshot, members: snapshot.members.slice(1) })));
    assert.equal(tree.root.findAllByProps({ testID: "room-orbit" }).length, 0);
    assert.equal(node("room-guest-seats").findAllByType("Seat").length, 6);
  });
}

test("Five and ten guests fill complete rows, with larger text switching back to wider cells", async () => {
  for (const count of [6, 11]) for (const fontScale of [1, 1.4, 1.8]) {
    const Stage = runtime(360, fontScale, 820);
    const snapshot = stageSample();
    snapshot.room.seat_count = count;
    let tree;
    await act(async () => { tree = create(React.createElement(Stage, { snapshot })); });
    try {
      const grid = tree.root.findByProps({ testID: "room-guest-seats" });
      const cells = grid.findAllByType("Seat");
      assert.equal(cells.length, count - 1);
      const columns = fontScale === 1 ? 5 : fontScale === 1.4 ? 4 : 3;
      for (const [index, cell] of cells.entries()) {
        assert.equal(cell.props.testID, "room-mic-seat-" + (index + 2));
        assert.equal(flatten(cell.props.style).width, 100 / columns + "%");
        const art = flatten(cell.findByProps({ testID: "room-seat-art-" + (index + 2) }).props.style);
        assert.ok(art.width + 6 <= (360 - 24) / columns + 0.001);
      }
      if (fontScale === 1) {
        const host = flatten(tree.root.findByProps({ testID: "room-seat-art-1" }).props.style);
        const guest = flatten(tree.root.findByProps({ testID: "room-seat-art-2" }).props.style);
        assert.ok(15 + host.height + 23 + (guest.height + 18) * cells.length / columns <= 296);
      }
    } finally { await act(() => tree.unmount()); }
  }
});

test("Free room motifs change with the selected style, preserve paid seats and yield to Quiet view", async t => {
  const Stage = runtime(390);
  const snapshot = stageSample();
  snapshot.room.seat_count = 9;
  snapshot.seats = [{ seat_number: 8, locked: true }];
  let tree;
  const render = async (tone, seat_style, quiet = false) => {
    const value = React.createElement(RoomToneProvider, { value: tone }, React.createElement(Stage, {
      snapshot: { ...snapshot, room: { ...snapshot.room, seat_style } }, quiet, onInvite() {},
    }));
    await act(async () => { if (tree) tree.update(value); else tree = create(value); });
  };
  t.after(() => act(() => tree?.unmount()));
  const byId = testID => tree.root.findByProps({ testID });
  for (const [style, scene] of [["radio", "peachfm"], ["moon", "pavilion"], ["drift", "slipstream"]]) {
    // Modern servers can mix the controls with a different scene. Older
    // servers only carry the background, which must still get its own art.
    for (const tone of [getRoomTone("rose", null, false, style), getRoomTone(scene)]) {
      await render(tone);
      assert.equal(byId("room-host-crest-" + scene).props.pointerEvents, "none");
      assert.equal(tree.root.findAllByProps({testID: "room-mic-motif-" + scene}).length, 5);
      assert.equal(tree.root.findAllByProps({testID: "room-studio-dial"}).length, style === "radio" ? 1 : 0);
      assert.equal(tree.root.findAllByType("SeatArt").length, 0);
      assert.equal(plusMarks(tree.root).length, 4);
      assert.equal(plusMarks(byId("room-mic-seat-8")).length, 0);
      assert.equal(byId("room-mic-seat-8").findAllByType("LockKeyhole").length, 1);
      await render(tone, "lotus");
      assert.equal(tree.root.findAllByProps({testID: "room-mic-motif-" + scene}).length, 0);
      assert.equal(tree.root.findAllByType("SeatArt").filter(a => a.props.source === "lotus.png").length, 5);
      await render(tone, "lotus", true);
      assert.equal(tree.root.findAllByType("SeatArt").length, 0);
      assert.equal(tree.root.findAllByProps({testID: "room-mic-motif-" + scene}).length, 0);
      assert.equal(tree.root.findAllByProps({testID: "room-host-crest-" + scene}).length, 0);
      assert.equal(plusMarks(tree.root).length, 4);
    }
  }
});

function stageSample() {
  return {
    room: { id: "room", seat_count: 6, created_by: "host" },
    settings: {},
    requests: [],
    invites: [],
    seats: [],
    me: { micMuted: false },
    members: ["host", "guest", "muted", "restricted"].map((id, i) => ({
      user_id: id,
      seat_number: i + 1,
      room_role: i === 0 ? "host" : "listener",
      profiles: { display_name: id, public_id: i + 1 },
      mic_muted: id === "muted",
      moderation_muted: id === "restricted",
    })),
  };
}

function stageContrast(a, b) {
  function luminance(hex) {
    return [1, 3, 5].reduce((sum, i, channel) => {
      const value = parseInt(hex.slice(i, i + 2), 16) / 255;
      const linear = value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      return sum + linear * [0.2126, 0.7152, 0.0722][channel];
    }, 0);
  }
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

test("Every theme and custom photo keeps all occupied microphones visible and legible", async () => {
  const snapshot = stageSample();
  const voice = { joined: true, network: "good", activeSpeakerUids: [2, 3, 4], speakerVolumes: { 2: 56 } };
  const Stage = runtime(390, 1, 844, { voice });
  const props = { snapshot, onPerson() {}, onSeat() {}, onInvite() {} };
  const tones = themes.ROOM_THEME_CHOICES.map(({ key }) => getRoomTone(key));
  tones.push(getRoomTone("royal", "https://example.test/portrait.jpg"), getRoomTone("royal", null, true));
  let tree;
  for (const tone of tones) {
    const element = React.createElement(RoomToneProvider, { value: tone }, React.createElement(Stage, props));
    await act(async () => {
      if (tree) tree.update(element);
      else tree = create(element);
    });
    const byId = (testID) => tree.root.findByProps({ testID });
    const states = [
      [1, "on", "Mic"],
      [2, "speaking", "AudioLines"],
      [3, "muted", "MicOff"],
      [4, "restricted", "MicOff"],
    ];
    for (const [seat, state, icon] of states) {
      const badge = byId(`room-seat-mic-${seat}-${state}`);
      const style = flatten(badge.props.style);
      const glyph = badge.findByType(icon);
      assert.equal(badge.props.pointerEvents, "none");
      assert.equal(style.width, style.height);
      assert.equal(style.width, seat === 1 ? 28 : 23);
      assert.equal(style.borderColor, tone.base);
      assert.ok(glyph.props.size >= 17);
      assert.ok(stageContrast(glyph.props.color, style.backgroundColor) >= 4.5, tone.key + " " + state);
      const identity = byId("room-seat-identity-" + seat);
      const backing = flatten(identity.props.style).backgroundColor;
      const opacity = parseInt(backing.slice(7), 16) / 255;
      // Worst case for light text is a white image behind the translucent label.
      const brightest =
        "#" +
        [1, 3, 5]
          .map((i) =>
            Math.round(parseInt(backing.slice(i, i + 2), 16) * opacity + 255 * (1 - opacity))
              .toString(16)
              .padStart(2, "0"),
          )
          .join("");
      const name = identity.findAllByType("Text").at(-1);
      assert.ok(stageContrast(flatten(name.props.style).color, brightest) >= 4.5, tone.key + " display name");
    }
    assert.equal(flatten(byId("room-seat-mic-1-on").props.style).backgroundColor, tone.accent);
    assert.equal(flatten(byId("room-seat-mic-2-speaking").props.style).backgroundColor, tone.talk);
    const open = byId("room-mic-seat-5");
    const surface = open.findByType("Gradient");
    const upper = tone.key === "peachfm" ? "#FFF6D9" : tone.lift;
    assert.equal(surface.props.colors[0].slice(0, 7), upper);
    const circle = flatten(surface.props.style);
    assert.equal(circle.width, circle.height);
    assert.equal(circle.borderRadius, circle.width / 2);
    assert.equal(open.findAllByType("SeatArt").length, 0);
    const marks = plusMarks(open);
    assert.equal(marks.length, 1);
    assert.equal(marks[0].props.stroke, tone.key === "peachfm" ? "#A43715" : tone.light);
    assert.ok(stageContrast(marks[0].props.stroke, upper) >= 3, tone.key + " plus contrast");
    assert.equal(open.findAllByType("Mic").length, 0);
    assert.equal(tree.root.findAllByType("AnimatedView").length, tone.key === "quiet" ? 0 : 1);
    assert.equal(byId("room-invite").findByType("Send").props.color, tone.accent);
    assert.match(byId("room-mic-seat-4").props.accessibilityLabel, /muted by moderation/);
  }
  await act(() => tree.unmount());
});

test("Actual local mute wins over delayed speaker samples and an unmute never bypasses host controls", async () => {
  const voice = {
    joined: true,
    network: "good",
    isPublisher: true,
    muted: true,
    activeSpeakerUids: [1, 2],
    speakerVolumes: { 1: 81, 2: 33 },
  };
  const Stage = runtime(320, 1, 680, { voice });
  const snapshot = stageSample();
  let tree;
  const render = async (viewerId) => {
    const element = React.createElement(Stage, { viewerId, snapshot, onPerson() {}, onSeat() {} });
    await act(async () => {
      if (tree) tree.update(element);
      else tree = create(element);
    });
  };
  const badge = (seat, status) => tree.root.findByProps({ testID: `room-seat-mic-${seat}-${status}` });
  await render("host");
  assert.equal(flatten(badge(1, "muted").props.style).width, 25);
  assert.equal(flatten(badge(2, "speaking").props.style).width, 21);
  voice.muted = false;
  await render("host");
  assert.equal(badge(1, "speaking").findAllByType("AudioLines").length, 1);
  snapshot.me.micRestricted = true;
  await render("host");
  assert.equal(badge(1, "restricted").findAllByType("MicOff").length, 1);
  snapshot.me.micRestricted = false;
  voice.isPublisher = false;
  await render("guest");
  assert.equal(badge(2, "muted").findAllByType("MicOff").length, 1);
  voice.isPublisher = true;
  snapshot.settings.mute_all = true;
  await render("guest");
  assert.equal(badge(2, "restricted").findAllByType("MicOff").length, 1);
  assert.equal(badge(1, "speaking").findAllByType("AudioLines").length, 1);
  await act(() => tree.unmount());
});

test("Earned frames keep their own animation and Quiet view preserves the static mic state", async () => {
  const voice = { joined: true, network: "good", activeSpeakerUids: [1], speakerVolumes: { 1: 70 } };
  const frames = [{ user_id: "host", cosmetics: { type: "frame", sku: "level40" } }];
  const Stage = runtime(390, 1, 812, { voice, frames }),
    snapshot = stageSample();
  const element = (quiet, visible = true) => React.createElement(Stage, { snapshot, quiet, visible, onPerson() {}, onSeat() {} });
  let tree;
  await act(async () => {
    tree = create(element(false));
  });
  const host = () => tree.root.findByProps({ testID: "room-mic-seat-1" });
  assert.equal(host().findByType("Frame").props.speaking, true);
  assert.equal(host().findAllByType("AnimatedView").length, 0);
  assert.equal(host().findByType("AudioLines").props.size, 22);
  await act(async () => tree.update(element(true)));
  for (const kind of ["AnimatedView", "Frame", "Svg"]) assert.equal(host().findAllByType(kind).length, 0);
  assert.equal(host().findByType("AudioLines").props.size, 22);
  await act(() => tree.unmount());
});


test("Only current equipped frames are displayed, with one expiry deadline and no stale renewal", async () => {
  let now = Date.now(),
    timer = 0,
    tree;
  const timers = new Map(),
    reads = [],
    channels = [];
  const clock = {
    Date: class extends Date {
      static now() {
        return now;
      }
    },
    schedule(fn, ms) {
      timers.set(++timer, { fn, at: now + ms });
      return timer;
    },
    cancel(id) {
      timers.delete(id);
    },
  };
  const db = {
    rpc(name,args) {
      assert.equal(name, "room_member_art");
      assert.equal(args.p_room_id, "room");
      assert.ok(args.p_members.includes("host"));
      return {
        abortSignal(signal) {
          return new Promise((resolve) => reads.push({ resolve, signal }));
        },
      };
    },
    channel(name) {
      const ch = {
        name,
        on(_, filter, notify) {
          this.notify = notify;
          return this;
        },
        subscribe() {
          return this;
        },
      };
      channels.push(ch);
      return ch;
    },
    removeChannel(ch) {
      ch.closed = true;
    },
  };
  const Stage = runtime(390, 1, 820, { db, clock }),
    snapshot = stageSample();
  const element = (quiet, visible = true) => React.createElement(Stage, { snapshot, quiet, visible, onPerson() {}, onSeat() {} });
  const resolve = (i, data) =>
    act(async () => {
      reads[i].resolve({ data, error: null });
    });
  const item = (id, tier, expires_at = null) => ({
    user_id: id,
    expires_at,
    equipped: true,
    cosmetics: { active: true, type: "frame", sku: "membership_vip_" + tier + "_frame" },
  });
  const equipped = () => tree.root.findAllByType("Frame").map((n) => n.props.variant);
  await act(async () => {
    tree = create(element(false));
  });
  const old = channels[0];
  old.notify();
  old.notify();
  old.notify();
  assert.equal(reads.length, 1, "burst events do not start concurrent frame reads");
  await resolve(0, [item("host", 7)]);
  assert.deepEqual(equipped(), [], "a newer change invalidates the first response");
  assert.equal(reads.length, 2);
  await resolve(1, [
    item("host", 6, new Date(now + 700).toISOString()),
    item("guest", 4),
    item("muted", 5, "invalid"),
    item("restricted", 7, new Date(now - 400).toISOString()),
  ]);
  assert.deepEqual(equipped(), ["membership_vip_6_frame", "membership_vip_4_frame"]);
  assert.match(tree.root.findByProps({ testID: "room-mic-seat-1" }).props.accessibilityLabel, /VIP 6 frame/);
  assert.equal(timers.size, 1);
  old.notify();
  assert.equal(reads.length, 3);
  now += 700;
  await act(async () => {
    for (const entry of [...timers.values()]) if (entry.at <= now) entry.fn();
  });
  assert.deepEqual(
    equipped(),
    ["membership_vip_4_frame"],
    "time-limited art expires even while the next read is pending",
  );
  await act(async () => tree.update(element(true)));
  assert.equal(reads[2].signal.aborted, true);
  assert.equal(old.closed, true);
  assert.equal(timers.size, 0);
  await resolve(2, [item("guest", 7)]);
  old.notify();
  assert.deepEqual(equipped(), []);
  assert.equal(reads.length, 3, "quiet view ignores events from the previous subscription");
  await act(async () => tree.update(element(false)));
  assert.equal(reads.length, 4);
  await resolve(3, [
    { ...item("guest", 5), cosmetics: { type: "bubble", sku: "other" } },
    { ...item("host", 2), cosmetics: { type: "frame", sku: "former", active: false } },
  ]);
  assert.deepEqual(equipped(), []);
  await act(async () => tree.update(element(false, false)));
  assert.equal(channels.at(-1).closed, true, "background room stops frame reads");
  await act(async () => tree.update(element(false, true)));
  assert.equal(reads.length, 5, "returning from the collection immediately reads new equipment");
  await resolve(4, [item("host", 3)]);
  assert.deepEqual(equipped(), ["membership_vip_3_frame"]);
  await act(() => tree.unmount());
  assert.equal(timers.size, 0);
});

test("Seat count, active speakers, pending and locked chairs track real state through changes", async () => {
  const snapshot = stageSample();
  snapshot.seats = [{ seat_number: 5, locked: true }];
  snapshot.requests = [{ preferred_seat: 6 }];
  snapshot.members.push({ user_id: "listener", seat_number: null, profiles: { display_name: "Listener" } });
  const voice = { joined: true, network: "good", activeSpeakerUids: [2], speakerVolumes: { 2: 40 } };
  const Stage = runtime(390, 1, 844, { voice });
  let tree;
  const render = async (value, quiet = false) => act(async () => {
    const next = React.createElement(Stage, { snapshot: value, onInvite() {}, quiet });
    if (tree) tree.update(next);
    else tree = create(next);
  });
  await render(snapshot);
  const byId = (testID) => tree.root.findByProps({ testID });
  assert.equal(byId("room-occupied-mics").props.accessibilityLabel, "4 occupied microphones");
  assert.equal(tree.root.findAllByType("Gradient").length, 2);
  assert.equal(plusMarks(byId("room-mic-seat-5")).length, 0);
  assert.equal(plusMarks(byId("room-mic-seat-6")).length, 1);
  assert.equal(byId("room-mic-seat-5").findAllByType("LockKeyhole").length, 1);
  assert.equal(byId("room-mic-seat-6").findAllByType("Hand").length, 1);
  assert.equal(flatten(byId("room-seat-identity-2").findByType("Text").props.style).color, getRoomTone().talk);
  const next = { ...snapshot, members: snapshot.members.filter(member => member.user_id !== "guest") };
  await render(next);
  assert.equal(byId("room-occupied-mics").props.accessibilityLabel, "3 occupied microphones");
  assert.equal(tree.root.findAllByType("Gradient").length, 3);
  assert.equal(tree.root.findAllByType("AudioLines").length, 0);
  await render(next, true);
  assert.equal(tree.root.findAllByType("SeatArt").length, 0);
  assert.equal(plusMarks(tree.root).length, 2);
  assert.equal(tree.root.findAllByProps({ testID: "room-occupied-mics" }).length, 0);
  await act(() => tree.unmount());
});

test("The illustrated chairs resolve all gradients locally and never intercept mic taps", async () => {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync("src/room/LoungeChair.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const shapes = { __esModule: true, default: "Svg", Path: "Path", Defs: "Defs", LinearGradient: "LinearGradient", Stop: "Stop" };
  new Function("module", "exports", "require", code)(mod, mod.exports, id => id === "react-native-svg" ? shapes : require(id));
  let tree;
  await act(async () => {
    tree = create(React.createElement(React.Fragment, null, ...[true, false].map((locked, i) =>
      React.createElement(mod.exports.LoungeChair, { key: i, locked, size: 40, accent: "#FED990" })
    )));
  });
  const seen = new Set();
  for (const svg of tree.root.findAllByType("Svg")) {
    assert.equal(svg.props.pointerEvents, "none");
    assert.equal(svg.props.accessible, false);
    const ids = svg.findAllByType("LinearGradient").map(node => node.props.id);
    for (const id of ids) {
      assert.equal(seen.has(id), false);
      seen.add(id);
    }
    for (const node of svg.findAllByType("Path")) {
      for (const brush of [node.props.fill, node.props.stroke]) {
        if (brush?.startsWith("url(")) assert.ok(ids.includes(brush.slice(5, -1)));
      }
    }
  }
  assert.equal(seen.size, 6);
  await act(() => tree.unmount());
});

test("Host seat cosmetics apply only to empty mics and keep all microphone actions free", async () => {
  const snapshot = stageSample();
  snapshot.room.seat_count = 8;
  snapshot.seats = [{ seat_number: 5, locked: true }];
  snapshot.invites = [{ seat_number: 6 }];
  snapshot.requests = [{ preferred_seat: 7 }];
  const frames = [{ user_id: "guest", cosmetics: { type: "frame", sku: "frame_amethyst" } }];
  const Stage = runtime(320, 1, 640, { frames });
  let tree;
  const taps = [];
  const render = async (seat_style, quiet = false) => act(async () => {
    const next = React.createElement(Stage, {
      snapshot: { ...snapshot, room: { ...snapshot.room, seat_style } },
      quiet, onSeat: n => taps.push(n), onPerson: person => taps.push(person.user_id)
    });
    if (tree) tree.update(next);
    else tree = create(next);
  });
  const mic = n => tree.root.findByProps({testID: "room-mic-seat-" + n});
  for (const kind of ["lotus", "sofa", "race"]) {
    await render(kind);
    assert.equal(mic(2).findByType("Frame").props.variant, "frame_amethyst");
    for (const n of [1, 2, 3, 4]) {
      assert.equal(mic(n).findAllByType("SeatArt").length, 0);
      assert.equal(plusMarks(mic(n)).length, 0);
    }
    for (const n of [5, 6, 7, 8]) {
      const art = mic(n).findByType("SeatArt");
      assert.equal(art.props.source, kind + ".png");
      assert.equal(art.props.accessible, false);
      assert.equal(art.parent.props.pointerEvents, "none");
      assert.equal(plusMarks(mic(n)).length, n === 5 ? 0 : 1);
      const slot = flatten(tree.root.findByProps({testID: "room-seat-art-" + n}).props.style);
      assert.ok(flatten(art.props.style).width + 6 <= slot.width, "badge fits within seat");
    }
    assert.equal(mic(5).findAllByType("LockKeyhole").length, 1);
    assert.equal(mic(6).findAllByType("Hourglass").length, 1);
    assert.equal(mic(7).findAllByType("Hand").length, 1);
    assert.equal(mic(8).props.accessibilityLabel, "Mic 7, empty");
    await act(() => { mic(2).props.onPress(); mic(5).props.onLongPress(); mic(8).props.onPress(); });
    assert.deepEqual(taps.splice(0), ["guest", 5, 8]);
    await render(kind, true);
    assert.equal(tree.root.findAllByType("SeatArt").length, 0);
    assert.equal(plusMarks(tree.root).length, 3);
  }
  for (const kind of ["normal", undefined, null, "future", "__proto__", ["lotus"]]) {
    await render(kind);
    assert.equal(tree.root.findAllByType("SeatArt").length, 0);
    assert.equal(plusMarks(tree.root).length, 3);
    assert.equal(plusMarks(mic(5)).length, 0);
  }
  await act(() => tree.unmount());
});

test("static frames preserve speaking state while standard motion only animates an active speaker", async () => {
  const voice = { joined: true, network: "good", activeSpeakerUids: [1], speakerVolumes: { 1: 70 } };
  const frames = [{ user_id: "host", cosmetics: { type: "frame", sku: "level40" } }];
  const Stage = runtime(390, 1, 812, { voice, frames }), snapshot = stageSample();
  const element = (motionEnabled, animateIdleFrames) => React.createElement(Stage, {
    snapshot, motionEnabled, animateIdleFrames, onPerson() {}, onSeat() {},
  });
  let tree;
  await act(async () => { tree = create(element(false, false)); });
  const frame = () => tree.root.findByType("Frame").props;
  try {
    assert.equal(frame().motionEnabled, false);
    assert.equal(frame().speaking, true);
    await act(async () => tree.update(element(true, false)));
    assert.equal(frame().motionEnabled, true);
    voice.activeSpeakerUids = [];
    await act(async () => tree.update(element(true, false)));
    assert.equal(frame().motionEnabled, false);
    assert.equal(frame().speaking, false);
    await act(async () => tree.update(element(true, true)));
    assert.equal(frame().motionEnabled, true);
    assert.equal(frame().variant, "level40");
  } finally { await act(() => tree.unmount()); }
});
