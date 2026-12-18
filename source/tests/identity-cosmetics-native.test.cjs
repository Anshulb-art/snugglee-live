const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
const frame=(id,extra={})=>({id,sku:'frame_'+id,type:'frame',name:id==='frost'?'Crystal Frost':'Royal Orbit',description:'An original frame',rarity:'royal',coin_price:100,crystal_price:null,duration_days:null,vip_required:null,active:true,...extra});
function runtime(options={}){
 const calls=[],alerts=[],cache=new Map(),animations=[],listeners={};
 const cosmetics=options.cosmetics||[frame('royal'),frame('frost',{coin_price:0,crystal_price:9})];
 const ownership=options.ownership||[{cosmetic_id:'royal',equipped:true,expires_at:null,source:'purchase'}];
 const badgeOwnership=[{badge_id:'founder',equipped:true,source:'achievement',acquired_at:'2026-09-01T00:00:00Z'}];
 const badgeCatalog=[{id:'founder',name:'Founder',artwork_key:'founder',rarity:'royal',description:'A founding member'},{id:'champion',name:'Champion',artwork_key:'champion',rarity:'epic',description:'Win a tournament'}];
 const rn={Easing:{linear:x=>x},AppState:{currentState:'active',addEventListener:(_,cb)=>{listeners.state=cb;return{remove:()=>delete listeners.state}}},useWindowDimensions:()=>({width:390,height:844}),View:'View',Text:'Text',Image:'Image',Pressable:'Button',ScrollView:'Scroll',ActivityIndicator:'Spinner',Modal:({visible,children})=>visible?children:null,StyleSheet:{create:x=>x,absoluteFill:{position:'absolute',inset:0}},Alert:{alert:(...args)=>alerts.push(args)},AccessibilityInfo:{isReduceMotionEnabled:async()=>Boolean(options.reducedMotion),addEventListener:(_,cb)=>{listeners.reduce=cb;return{remove:()=>delete listeners.reduce};}},Animated:{View:'AnimatedView',Value:class{constructor(v){this.v=v;}setValue(v){this.v=v;}stopAnimation(){}interpolate(v){return v;}},timing:(v,c)=>({v,c,start(){},stop(){}}),sequence:steps=>({steps}),loop:sequence=>{const a={sequence,started:false,stopped:false,start(){this.started=true;},stop(){this.stopped=true;}};animations.push(a);return a;}}};
 const icon=new Proxy({}, {get:(_,k)=>String(k)});
 const profile={id:'viewer',display_name:'Alex',role:'user',verified:false};
 const auth={profile,wallet:{coins:500,crystals:50},vip:null,aristocracy:null,refreshAccount:async()=>{calls.push(['refresh']);}};
 const supabase={rpc:async(name,params)=>{calls.push([name]);return options.rpc?options.rpc(name,params):{data:{},error:null};},from:table=>{let rows=table==='cosmetics'?cosmetics:table==='user_cosmetics'?ownership:table==='badge_catalog'?badgeCatalog:table==='user_badges'?badgeOwnership:[];const q={};for(const k of ['select','eq','in','order'])q[k]=()=>q;q.then=(a,b)=>Promise.resolve({data:rows.map(v=>({...v})),error:null}).then(a,b);return q;}};
 const customization={setEquippedStyle:async(kind,id,action)=>{calls.push(['equip',kind,id,action]);if(options.equipGate)await options.equipGate.promise;if(options.failEquip)throw new Error('Connection interrupted');const rows=kind==='badge'?badgeOwnership:ownership,key=kind==='badge'?'badge_id':'cosmetic_id';for(const row of rows)row.equipped=action==='equip'&&row[key]===id;},acquireCosmetic:async id=>{calls.push(['acquire',id]);if(!ownership.find(r=>r.cosmetic_id===id))ownership.push({cosmetic_id:id,equipped:false,expires_at:null,source:'purchase'});else ownership.find(r=>r.cosmetic_id===id).expires_at=null;return{ok:true};}};
 function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);let text=fs.readFileSync(file,'utf8');const code=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;const req=id=>{
  if(id==='react-native')return rn;if(id==='react-native-svg')return{__esModule:true,default:'Svg',Path:'Path',Circle:'Circle',G:'Group',RadialGradient:'Radial',Stop:'Stop',Defs:'Defs',LinearGradient:'Gradient'};if(id==='expo-linear-gradient')return{LinearGradient:'Gradient'};if(id==='lucide-react-native')return icon;
  if(id==='@react-navigation/native')return{useIsFocused:()=>options.focused!==false,useFocusEffect:fn=>React.useEffect(fn,[fn])};if(id==='react-native-safe-area-context')return{useSafeAreaInsets:()=>({top:47,bottom:34,left:0,right:0})};
  if(id.endsWith('/AuthContext'))return{useAuth:()=>auth};if(id.endsWith('/supabase'))return{supabase};if(id.endsWith('/customization'))return customization;
  if(id==='./RoomTone')return require('./room-tone-harness.cjs');
  if(id.endsWith('/VoiceIcons'))return icon;
  if(id.endsWith('/RoomEntranceReplay'))return {RoomEntranceReplay:'PrivateReplay'};
  if(id.endsWith('/RoomStyleCard')&&!options.realStyle)return {RoomStyleCard:()=>null,useEquippedStyle:()=>({})};
  if(id.endsWith('/MembershipDecorations'))return{MembershipDecorations:()=>null};if(id.endsWith('/CosmeticPreview'))return{CosmeticPreview:p=>p.thumbnail?null:React.createElement('ModalPreview',p)};if(id.endsWith('/PremiumArt'))return{BadgeArtwork:()=>null};
  if(id==='./PhotoLightbox')return{PhotoLightbox:props=>React.createElement('Lightbox',props)};if(id==='./SovereignArtwork')return{SOVEREIGN_FRAME:'sovereign.png'};if(id==='./PremiumFrameArt')return{PremiumFrameArt:()=>null};if(id.endsWith('.png'))return id;
  if(id.startsWith('.')){let f=path.resolve(path.dirname(file),id);if(!path.extname(f))f=['.tsx','.ts','.js'].map(ext=>f+ext).find(fs.existsSync);if(!f)throw new Error(`Cannot resolve ${id} from ${file}`);return load(f);}return require(id);
 };new Function('require','module','exports',code)(req,m,m.exports);return m.exports;}
 return{load,alerts,calls,ownership,badgeOwnership,animations,listeners};
}
function text(node){return typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node&&node.children?text(node.children):'';}
function button(tree,label){return tree.root.findAllByType('Button').find(b=>b.props.accessibilityLabel===label||text(b)===label);}
const base=path.resolve(__dirname,'../src');

test('My Bag defaults to actual ownership, shop currency labels reflect the charged currency, and previews do not equip',async()=>{
 const r=runtime();let tree;const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;await act(async()=>{tree=create(React.createElement(C,{navigation:{goBack(){},navigate(){}}}));});
 assert.ok(button(tree,'Unequip Royal Orbit'));assert.equal(button(tree,'Get item Crystal Frost'),undefined);
 await act(()=>button(tree,'Style shop').props.onPress());await act(()=>button(tree,'Crystals').props.onPress());
 assert.ok(button(tree,'Get item Crystal Frost'));assert.match(text(tree.toJSON()),/9 crystals/);assert.equal(button(tree,'Unequip Royal Orbit'),undefined);
 await act(()=>button(tree,'Preview Crystal Frost').props.onPress());assert.ok(button(tree,'Close preview'));assert.equal(r.calls.filter(c=>c[0]==='equip').length,0);
 await act(()=>button(tree,'Close preview').props.onPress());await act(()=>tree.unmount());
});

test('equip waits for server acknowledgement and blocks duplicate mutations',async()=>{
 const gate=deferred(),r=runtime({equipGate:gate});let tree;const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;await act(async()=>{tree=create(React.createElement(C,{navigation:{goBack(){},navigate(){}}}));});
 const b=button(tree,'Unequip Royal Orbit');await act(async()=>{b.props.onPress();b.props.onPress();});assert.equal(r.calls.filter(c=>c[0]==='equip').length,1);assert.equal(r.ownership[0].equipped,true);
 await act(async()=>{gate.resolve();});assert.equal(r.ownership[0].equipped,false);assert.ok(button(tree,'Equip Royal Orbit'));await act(()=>tree.unmount());
});

test('expired cosmetics require renewal and successful acquisition survives a later equip failure',async()=>{
 const r=runtime({failEquip:true,ownership:[{cosmetic_id:'royal',equipped:true,expires_at:'2020-01-01T00:00:00Z',source:'purchase'}]});let tree;const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;await act(async()=>{tree=create(React.createElement(C,{navigation:{goBack(){},navigate(){}}}));});
 assert.ok(button(tree,'Renew Royal Orbit'));await act(()=>button(tree,'Renew Royal Orbit').props.onPress());assert.equal(r.calls.filter(c=>c[0]==='equip').length,0);
 const confirm=r.alerts.find(a=>a[0]==='Get Royal Orbit?');assert.match(confirm[1],/100 coins/);
 await act(async()=>confirm[2].find(b=>b.text==='Buy & equip').onPress());assert.ok(r.alerts.find(a=>a[0]==='Item added to your bag'));assert.equal(r.ownership[0].expires_at,null);assert.ok(r.calls.find(c=>c[0]==='refresh'));
 await act(()=>tree.unmount());
});

test('badge controls use ownership and serialize equipment requests',async()=>{
 const gate=deferred(),r=runtime({equipGate:gate});let tree;const C=r.load(base+'/screens/BadgesScreen.tsx').BadgesScreen;await act(async()=>{tree=create(React.createElement(C,{navigation:{goBack(){}}}));});
 assert.ok(button(tree,'Unequip Founder'));assert.doesNotMatch(text(tree.toJSON()),/Champion/);await act(()=>button(tree,'All achievements').props.onPress());assert.match(text(tree.toJSON()),/Champion/);assert.equal(button(tree,'Equip Champion'),undefined);
 const b=button(tree,'Unequip Founder');await act(async()=>{b.props.onPress();b.props.onPress();});assert.equal(r.calls.filter(c=>c[0]==='equip').length,1);await act(async()=>gate.resolve());assert.ok(button(tree,'Equip Founder'));await act(()=>tree.unmount());
});

test('avatar falls back after image failure, accepts a replacement image, and opens the real lightbox',async()=>{
 const r=runtime();let tree;const C=r.load(base+'/components/Avatar.tsx').Avatar;await act(()=>{tree=create(React.createElement(C,{name:'Alex Morgan',uri:'bad.jpg',zoomable:true}));});
 await act(()=>tree.root.findByType('Image').props.onError());assert.equal(tree.root.findAllByType('Image').length,0);assert.match(text(tree.toJSON()),/AM/);assert.equal(button(tree,'View Alex Morgan profile photo'),undefined);
 await act(()=>tree.update(React.createElement(C,{name:'Alex Morgan',uri:'good.jpg',zoomable:true})));await act(()=>button(tree,'View Alex Morgan profile photo').props.onPress());assert.equal(tree.root.findByType('Lightbox').props.uri,'good.jpg');await act(()=>tree.unmount());
});

test('a milestone shares one light clock with speaking and honors reduced motion',async()=>{
 const r=runtime();let tree;const C=r.load(base+'/components/AvatarFrame.tsx').AnimatedSeatFrame;await act(async()=>{tree=create(React.createElement(C,{variant:'level80',speaking:false},React.createElement('Portrait')));});
 assert.equal(r.animations.length,1);assert.equal(tree.root.findAllByProps({testID:'frame-reflection'}).length,2);await act(()=>tree.update(React.createElement(C,{variant:'level80',speaking:true},React.createElement('Portrait'))));assert.equal(r.animations.length,1);assert.equal(r.animations[0].started,true);
 await act(()=>r.listeners.reduce(true));assert.equal(r.animations[0].stopped,true);assert.equal(r.animations.length,1);await act(()=>tree.unmount());assert.equal(r.listeners.reduce,undefined);
 const reduced=runtime({reducedMotion:true});const D=reduced.load(base+'/components/AvatarFrame.tsx').AnimatedSeatFrame;await act(async()=>{tree=create(React.createElement(D,{speaking:true}));});assert.equal(reduced.animations.length,0);await act(()=>tree.unmount());
});

test('room shortcut lists featured entrances immediately without granting, buying or equipping one', async () => {
 const cosmetics=['aurora','dragon_crown','blazing_motorcycle','phoenix_pursuit','eclipse_run','classic_rosso_wings','phoenix_rebirth','classic_flight_supercar']
   .map(id=>frame(id,{type:'entrance',name:id,sku:'entrance_'+id}));
 const r=runtime({cosmetics,ownership:[]});
 const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;
 let tree;
 await act(async()=>{tree=create(React.createElement(C,{navigation:{},route:{params:{showEntrances:true}}}));});
 try {
   const previews=tree.root.findAllByType('Button').map(n=>n.props.accessibilityLabel).filter(s=>s?.startsWith('Preview '));
   assert.deepEqual(previews,['Preview blazing_motorcycle','Preview classic_rosso_wings','Preview phoenix_rebirth',
     'Preview classic_flight_supercar','Preview dragon_crown','Preview phoenix_pursuit','Preview eclipse_run','Preview aurora']);
   await act(()=>button(tree,previews[0]).props.onPress());
   assert.ok(button(tree,'Close preview'));
   assert.deepEqual(r.calls,[['get_room_entrance_style']]);
 } finally {await act(()=>tree.unmount());}
});

test('A bag replay yields to the modal and never restarts after blur or background',async()=>{
 const options={realStyle:true,focused:true,cosmetics:[frame('flight',{type:'entrance',name:'Flight',sku:'entrance_private_jet'})],
  ownership:[{cosmetic_id:'flight',equipped:true,expires_at:null,source:'purchase'}]};
 const r=runtime(options),C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;
 const render=()=>React.createElement(C,{navigation:{}});
 let tree;await act(async()=>{tree=create(render());});
 const press=label=>act(async()=>{const btn=button(tree,label);assert.ok(btn,'missing '+label);btn.props.onPress();});
 const count=()=>[tree.root.findAllByType('PrivateReplay').length,tree.root.findAllByType('ModalPreview').length];
 try{
  await press('Entrances');await press('Preview entrance');assert.deepEqual(count(),[1,0]);
  const stale=tree.root.findByType('PrivateReplay').props;
  await press('Preview Flight');assert.deepEqual(count(),[0,1]);
  const oldClose=button(tree,'Close preview').props.onPress;
  await press('Close preview');assert.deepEqual(count(),[0,0]);
  await press('Preview entrance');await act(async()=>{stale.onComplete();stale.onError('old');});
  assert.deepEqual(count(),[1,0]);assert.doesNotMatch(text(tree.root),/couldn’t load/);
  await press('Preview Flight');await act(async()=>oldClose());
  assert.deepEqual(count(),[0,1]);
  options.focused=false;await act(async()=>tree.update(render()));assert.deepEqual(count(),[0,0]);
  options.focused=true;await act(async()=>tree.update(render()));assert.deepEqual(count(),[0,0]);
  await press('Preview entrance');await act(async()=>r.listeners.state('background'));
  assert.deepEqual(count(),[0,0]);await act(async()=>r.listeners.state('active'));
  assert.deepEqual(count(),[0,0]);
 }finally{await act(()=>tree.unmount());}
});

test('Style selection previews a single effect, persists only after explicit save and does not buy anything',async()=>{
 const saved=[];
 const cosmetics=[frame('blazing_motorcycle',{type:'entrance',name:'Blazing Motorcycle',sku:'entrance_blazing_motorcycle'})];
 const rpc=async(name,args)=>{
   if(name==='get_room_entrance_style')return {data:'banner',error:null};
   if(name==='set_room_entrance_style') {saved.push(args.p_style);return{data:args.p_style,error:null};}
   throw Error(name);
 };
 const r=runtime({cosmetics,rpc,ownership:[]});
 const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;
 let tree;
 await act(async()=>{tree=create(React.createElement(C,{navigation:{},route:{params:{showEntrances:true}}}));});
 const press=label=>act(async()=>button(tree,label).props.onPress());
 try{
  assert.equal(button(tree,'Banner entrance').props.accessibilityState.checked,true);
  await press('Full screen entrance');await press('Preview Blazing Motorcycle');
  assert.equal(tree.root.findByType('ModalPreview').props.mode,'cinematic');
  assert.equal(saved.length,0);
  await press('Close preview');await press('Use Full screen for my entrances');
  assert.deepEqual(saved,['cinematic']);
  assert.deepEqual(r.calls,[['get_room_entrance_style'],['set_room_entrance_style']]);
 } finally {await act(()=>tree.unmount());}
});

test('Both variants can be tried in a single frame preview without changing inventory', async()=>{
 const cosmetics=['motion','still'].map(kind=>frame(kind,{sku:'frame_luna_moth_'+kind,name:'Luna '+kind}));
 const r=runtime({cosmetics,ownership:[]});
 const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;
 let tree;
 await act(async()=>{tree=create(React.createElement(C,{navigation:{},route:{params:{}}}));});
 const press=label=>act(async()=>button(tree,label).props.onPress());
 try{
   await press('Style shop');await press('Preview Luna motion');
   assert.equal(button(tree,'Motion frame').props.accessibilityState.checked,true);
   await press('Static frame');
   assert.equal(tree.root.findByType("ModalPreview").props.item.sku,'frame_luna_moth_still');
   await press('Motion frame');
   assert.equal(tree.root.findByType("ModalPreview").props.item.sku,'frame_luna_moth_motion');
   assert.deepEqual(r.calls.filter(([name])=>name!=='mark_bag_seen'),[]);
 } finally {await act(()=>tree.unmount());}
});

test('The new coin design and five crystal designs can all switch versions without purchasing',async()=>{
 const styles=['victory_laurel','frost_regalia','sakura_blush','jade_guardian','amethyst_orbit','ruby_phoenix'];
 const cosmetics=styles.flatMap((name,i)=>['motion','still'].map(kind=>{
   const sku='frame_'+name+'_'+kind;
   return frame(sku,{sku,name:name+' '+kind,coin_price:i?null:100,crystal_price:i?20:null});
 }));
 const r=runtime({cosmetics,ownership:[]});
 const C=r.load(base+'/screens/CosmeticsScreen.tsx').CosmeticsScreen;
 let tree;
 await act(async()=>{tree=create(React.createElement(C,{navigation:{},route:{params:{}}}));});
 const press=label=>act(async()=>button(tree,label).props.onPress());
 try{
  await press('Style shop');
  for(const [i,name] of styles.entries()){
   await press(i?'Crystals':'Coins');
   await press('Preview '+name+' still');
   const shown=()=>tree.root.findByType('ModalPreview').props.item.sku;
   assert.equal(shown(),'frame_'+name+'_still');
   await press('Motion frame');assert.equal(shown(),'frame_'+name+'_motion');
   await press('Static frame');assert.equal(shown(),'frame_'+name+'_still');
   await press('Close preview');
  }
  assert.deepEqual(r.calls.filter(([name])=>name!=='mark_bag_seen'),[]);
 }finally{await act(()=>tree.unmount());}
});
