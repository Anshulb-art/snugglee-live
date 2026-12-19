const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, mocks) {
  const { outputText } = ts.transpileModule(fs.readFileSync('src/' + file, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  });
  const mod = {exports:{}};
  const resolve = id => id === 'react' || id === 'react/jsx-runtime' ? require(id)
    : mocks[id] ?? new Proxy({}, {get: (_, name) => String(name)});
  new Function('module','exports','require',outputText)(mod, mod.exports, resolve);
  return mod.exports;
}

const rn = { Text:'Text', Pressable:'Button', View:'View', Image:'Image', StatusBar:'Bar', StyleSheet:{create:x=>x} };
const insets = {top:32,left:0,right:0,bottom:48};
const flatten = style => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

test('the room player has a separate row outside the stack viewport, with safe controls and singular attendance', async () => {
  const calls = [];
  const room = {
    visible:false, active:{roomId:'room'}, leave:()=>calls.push('leave'),
    snapshot:{room:{name:'Check'},members:[{seat_number:1}]},
  };
  let focused = true;
  const mocks = {
    'react-native':rn,
    'react-native-safe-area-context':{useSafeAreaInsets:()=>insets,SafeAreaProvider:'StackViewport'},
    '@react-navigation/native':{
      useNavigation:()=>({navigate:(...args)=>calls.push(args)}), useIsFocused:()=>focused,
    },
    '@react-navigation/native-stack':{createNativeStackNavigator:()=>({Navigator:'Stack',Screen:'Route'})},
    './RoomTone':require('./room-tone-harness.cjs'),
    './LiveRoomProvider':{useLiveRoom:()=>room,useRoomVoice:()=>({joined:true,network:'good'})},
    './RoomActionBar':{RoomMicrophone:'Microphone'}, './RoomSurface':{IconButton:'RoomControl',roomStyles:{row:{flexDirection:'row'}}},
    '../context/AuthContext':{useAuth:()=>({session:{user:{id:'me'}},profile:{age_confirmed:true,onboarding_completed:true}})},
    '../hooks/useAccountStatus':{useAccountStatus:()=>({status:'active'})}, '../theme/tokens':{colors:{}},
  };
  mocks['../room/RoomMiniPlayer'] = load('room/RoomMiniPlayer.tsx', mocks);
  const {RootNavigator} = load('navigation/RootNavigator.tsx',mocks);
  const render = () => React.createElement(RootNavigator);
  let tree;
  await act(()=>{tree=create(render());});
  try {
    const viewport = tree.root.findByType('StackViewport');
    assert.equal(viewport.findAllByType('Stack').length,1);
    assert.equal(viewport.findAllByProps({testID:'room-mini-player'}).length,0);
    const dock = tree.root.findByProps({testID:'room-mini-player'});
    const style = flatten(dock.props.style);
    assert.notEqual(style.position,'absolute');
    assert.equal(style.flexShrink,0);
    assert.ok(style.paddingBottom >= insets.bottom);
    const back = dock.findByProps({accessibilityLabel:'Return to live room'});
    assert.match(back.props.accessibilityValue.text,/1 on mic · 1 person$/);
    back.props.onPress();
    dock.findByProps({label:'Leave room'}).props.onPress();
    assert.deepEqual(calls, [['Room',{roomId:'room'}], 'leave']);
    for (const name of ['VIP','Aristocracy','Cosmetics','Badges']) {
      const layout = viewport.findByProps({name}).props.layout;
      const child = () => layout({children:React.createElement('Content')});
      let page;
      focused=true;
      await act(()=>{page=create(child());});
      assert.equal(page.root.findByType('Bar').props.barStyle,'light-content');
      focused=false;
      await act(()=>page.update(child()));
      assert.equal(page.root.findAllByType('Bar').length,0);
      assert.ok(page.root.findByType('Content'));
      await act(()=>page.unmount());
    }
    room.visible=true;
    await act(()=>tree.update(render()));
    assert.equal(tree.root.findAllByProps({testID:'room-mini-player'}).length,0);
  } finally {await act(()=>tree.unmount());}
});

test('bag portraits honor the frame cutout, cap tall art and leave live seat size untouched', async () => {
  const AvatarDecorationContext = React.createContext(null);
  const mocks = {
    'react-native':rn, './AvatarDecorationContext':{AvatarDecorationContext},
    './JewelFrameArt': {
      jewelFrame:sku=>sku==='frame_amethyst_orbit_still'?{key:sku,colors:{opening:0.48387}}:null,
      JewelFrameArt:'Jewel', MilestoneLights:'Lights',
    },
    './nobilityRanks':require('../src/components/nobilityRanks'), './milestoneFrameLayout':require('../src/components/milestoneFrameLayout'),
    './PremiumFrameArt':{PremiumFrameArt:'Art'},'./SovereignArtwork':{sovereign:{}},
    './Avatar':{Avatar:()=>React.createElement('Portrait',{diameter:React.useContext(AvatarDecorationContext)})},
  };
  mocks['./AvatarFrame'] = load('components/AvatarFrame.tsx', mocks);
  const {CosmeticPreview} = load('components/CosmeticPreview.tsx', mocks);
  for (const sku of ['amethyst','sovereign','frame_amethyst_orbit_still','level20']) {
    const preview = inBag=>React.createElement(CosmeticPreview,{thumbnail:true,inBag,item:{type:'frame',sku,name:'Frame'}});
    let tree;
    await act(()=>{tree=create(preview(true));});
    try {
      const outer = tree.root.findAllByType('View').find(v=>v.props.style.aspectRatio===1);
      const face = tree.root.findByType('Portrait').props.diameter;
      assert.ok(outer.props.style.width<=120);
      assert.ok(face >= (sku==='level20'?46:58) && face <= 62.01);
      await act(()=>tree.update(preview(false)));
      assert.equal(tree.root.findAllByType('View').find(v=>v.props.style.aspectRatio===1).props.style.width,96);
    } finally {await act(()=>tree.unmount());}
  }
});

test('bag controls stay inside phone insets and an expired VIP tier cannot silently buy a frame', async () => {
  const calls=[];
  const item={id:'frame',type:'frame',sku:'frame_amethyst_orbit_still',name:'Orbit',rarity:'Epic',coin_price:200,vip_required:2,active:true};
  let width=320,fontScale=1;
  const { CosmeticsScreen } = load('screens/CosmeticsScreen.tsx',{
    'react-native':{...rn,ScrollView:'Scroll', AppState:{currentState:'active',addEventListener:()=>({remove(){}})},
      useWindowDimensions:()=>({width,fontScale}),Modal:()=>null,ActivityIndicator:'Loading',Alert:{alert:title=>calls.push(title)}},
    'react-native-safe-area-context':{useSafeAreaInsets:()=>insets},
    '@react-navigation/native':{useIsFocused:()=>true,useFocusEffect:fn=>React.useEffect(fn,[fn])},
    '../context/AuthContext':{useAuth:()=>({profile:{id:'viewer'},wallet:{coins:300},vip:{tier:3,expires_at:'2001-01-01'}})},
    '../services/supabase':{supabase:{from:table=>{
      const q = {data:table==='cosmetics'?[item]:[]};
      for (const method of ['select','eq','in','order']) q[method]=()=>q;
      return q;
    },rpc:async()=>({})}},
    '../services/customization':{acquireCosmetic:()=>calls.push('acquired')},
    '../room/RoomStyleCard':{useEquippedStyle:()=>({})}, '../room/EntranceStylePicker':{usePresentation:()=>({})},
  });
  const render=()=>React.createElement(CosmeticsScreen,{navigation:{navigate:name=>calls.push(name)}});
  let tree;
  await act(async()=>{tree=create(render());});
  try {
    const viewport=tree.root.findByProps({testID:'bag-viewport'});
    assert.equal(flatten(viewport.props.style).paddingTop,insets.top);
    assert.equal(flatten(viewport.props.style).paddingBottom,insets.bottom);
    assert.equal(viewport.findByProps({accessibilityRole:'header'}).parent.type,'View');
    await act(()=>tree.root.findAllByType('Button').find(x=>x.findAllByType('Text').some(t=>t.children.join('')==='Style shop')).props.onPress());
    for (const [w,scale,cols] of [[320,1,2],[320,1.8,1],[390,1,2],[760,1,3]]) {
      width=w; fontScale=scale;
      await act(()=>tree.update(render()));
      const card=flatten(tree.root.findByProps({testID:'bag-card'}).props.style);
      assert.ok(card.width*cols + (cols-1)*8 <= w-24);
      assert.ok(card.width >= (w-24-(cols-1)*8)/cols - 1);
    }
    await act(()=>tree.root.findByProps({accessibilityLabel:'Get item Orbit'}).props.onPress());
    tree.root.findByProps({accessibilityLabel:'Badges and achievements'}).props.onPress();
    assert.deepEqual(calls,['Get Orbit?', 'Badges']);
  } finally {await act(()=>tree.unmount());}
});
