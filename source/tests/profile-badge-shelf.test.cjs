const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const {act,create} = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function fixture(options={}) {
  const starts=[], stops=[], storage=new Map(), listeners={};
  const event=(name,fn)=>{listeners[name]=fn;return{remove:()=>delete listeners[name]}};
  const modules={
    react:React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native':{
      View:'View', Pressable:'Button', Text:'Text', ScrollView:'Scroll', ActivityIndicator:'Spinner',
      StyleSheet:{create:x=>x}, AccessibilityInfo:{isReduceMotionEnabled:async()=>!!options.reduced, addEventListener:event},
      AppState:{currentState:'active',addEventListener:event},
      Animated:{View:'AnimatedView', Value:class {stopAnimation(){stops.push(1)}setValue(){}interpolate(obj){return obj}},
        timing:(value,conf)=>({start(){starts.push(conf)}})}
    },
    'react-native-svg':new Proxy({__esModule:true,default:'Svg'}, {get:(x,k)=>x[k]??String(k)}),
    './GifterMedal':require('./support/gifter-runtime.cjs')({reduced:options.reduced}),
    './VerificationBadge':{VerificationBadge:'VerificationBadge'},
    'lucide-react-native':{ChevronLeft:'Left',ChevronRight:'Right'},
    '@react-native-async-storage/async-storage':{
      getItem:async k=>storage.get(k)||null,
      setItem:async(k,v)=>{if(options.fail)throw new Error('device full');storage.set(k,v)}
    },
    './ProfilePresentation':{
      ProfileSection:({accessory,children})=>React.createElement('Section',{},accessory,children),
      ProfileSheet:'Sheet',ProfileTheme:React.createContext({})
    },
    '../theme/appearance':require('./appearance-fixture.cjs'),
    '../theme/tokens':{spacing:{md:16}},
    '../components/PremiumHeader':{PremiumHeader:'Header'},
    'expo-linear-gradient':{LinearGradient:'Gradient'},
    '@react-navigation/native':{useFocusEffect:fn=>React.useEffect(fn,[fn])},
    '../context/AuthContext':{useAuth:()=>({profile:{id:'viewer'}})},
    '../services/supabase':{supabase:{from:table=>{
      const q = {select:()=>q,eq:()=>q,order:()=>q,then:(resolve,reject)=>Promise.resolve({
        data:table==='achievement_catalog'?options.inventory:options.earned,error:options.queryFailed
      }).then(resolve,reject)};
      return q;
    }}},
  };
  function load(file) {
    const code=ts.transpileModule(fs.readFileSync('src/'+file+'.tsx','utf8'),{
      compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
    }).outputText;
    const out={}; new Function('require','exports',code)(id=>modules[id]??require(id),out);
    return out;
  }
  const crest=modules['./BadgeCrest']=modules['../components/BadgeCrest']=load('components/BadgeCrest');
  modules['../components/ProfilePresentation']=modules['./ProfilePresentation'];
  return {starts,stops,storage,listeners,...crest,...load('components/ProfileBadgeShelf'),...load('screens/AchievementsScreen')};
}
const badges=['mic','gifter','founder','spark'].map(id=>({id,name:id,artwork_key:id,equipped:id==='gifter'}));
const press=(tree,label)=>act(async()=>{
  const b=tree.root.findByProps({accessibilityLabel:label});
  assert.ok(!b.props.disabled);
  await b.props.onPress();
});
const titles=tree=>tree.root.findAllByType('Button').map(n=>n.props.accessibilityLabel);
const content=tree=>tree.root.findAllByType('Text').map(n=>n.children.join('')).join(' ');

test('pins obey the current active inventory, survive reordering and stay local to the account',async()=>{
  const f=fixture(); let tree;
  assert.deepEqual(f.validPins(['mic','bad-id','mic',null,'gifter','founder','spark'],badges),['mic','gifter','founder']);
  const screen=(userId,b=badges)=>React.createElement(f.ProfileBadgeShelf,{userId,badges:b});
  await act(async()=>{tree=create(screen('owner'))});
  await press(tree,'Arrange my badges');
  await press(tree,'Pin mic');await press(tree,'Pin gifter');await press(tree,'Pin founder');
  assert.equal(tree.root.findByProps({accessibilityLabel:'Pin spark'}).props.disabled,true);
  await press(tree,'Move gifter earlier'); await press(tree,'Unpin founder');await press(tree,'Pin spark');
  await act(async()=>tree.root.findAllByType('Button').find(b=>b.findAllByType('Text').some(t=>t.children[0]==='Save pins')).props.onPress());
  assert.deepEqual([...f.storage.values()],['["gifter","mic","spark"]']);
  assert.deepEqual(titles(tree),['Arrange my badges','About gifter','About mic','About spark']);
  await press(tree,'About mic');
  assert.equal(f.starts.length,1);
  await act(async()=>tree.update(screen('second')));
  assert.deepEqual(titles(tree),['Arrange my badges']);
  assert.equal(tree.root.findAllByType('Sheet').length,0);
  await act(async()=>tree.update(screen('owner',badges.slice(1))));
  assert.deepEqual(titles(tree),['Arrange my badges','About gifter','About spark']);
  await act(()=>tree.unmount());
});

test('save failure keeps the draft open and makes no permanent changes',async()=>{
  const f=fixture({fail:true}); let tree;
  await act(async()=>{tree=create(React.createElement(f.ProfileBadgeShelf,{userId:'owner',badges}))});
  await press(tree,'Arrange my badges'); await press(tree,'Pin mic');
  await act(async()=>tree.root.findAllByType('Button').find(b=>b.findAllByType('Text').some(t=>t.children[0]==='Save pins')).props.onPress());
  assert.match(content(tree),/Couldn’t save/);
  assert.ok(titles(tree).includes('Unpin mic'));assert.equal(f.storage.size,0);
  await act(()=>tree.unmount());
});

test('Rising Host never shows account verification. Motion is opt-in and stops on background',async()=>{
  const f=fixture(); let tree;
  const medal=(key,name,reveal=false)=>React.createElement(f.BadgeCrest,{artworkKey:key,name,reveal});
  await act(async()=>{tree=create(medal('verified','Verified'))});
  assert.equal(tree.root.findAllByType('VerificationBadge').length,1);
  await act(async()=>tree.update(medal('verified','Rising Host')));
  assert.equal(tree.root.findAllByType('VerificationBadge').length,0);
  assert.match(f.badgeMeaning('verified','Rising Host'),/new host/);
  assert.match(f.badgeMeaning('level_host_70','Host Level 70'),/level 70 on the host/);
  assert.equal(f.starts.length,0);
  await act(async()=>tree.update(medal('level_host_70','Host Level 70',true)));
  assert.match(content(tree),/70/);
  assert.equal(f.starts.length,1);assert.equal(f.starts[0].useNativeDriver,true);
  f.listeners.change('background');assert.equal(f.stops.length,1);
  await act(()=>tree.unmount());assert.deepEqual(f.listeners,{});
});

test('achievement scores ignore inactive IDs, locked items use catalog descriptions, reduced motion stays static',async()=>{
  const inventory=badges.map(b=>({...b,category:'social',description:'How to earn '+b.name,points:100}));
  const earned=[{achievement_id:'mic',unlocked_at:'2026-01-02T00:00:00Z'},{achievement_id:'other',unlocked_at:'2026-01-02T00:00:00Z'}];
  const f=fixture({inventory,earned,reduced:true});let tree;
  await act(async()=>{tree=create(React.createElement(f.AchievementsScreen,{navigation:{}}))});
  assert.match(content(tree),/100 1 of 4 unlocked/);
  await press(tree,'gifter, locked, 100 points');
  assert.match(content(tree),/How to earn gifter Locked$/);
  assert.equal(f.starts.length,0);
  await act(()=>tree.unmount());
});

test('Only precise Gifter catalog keys select their namesake artwork', async()=>{
  const f=fixture();
  const award=(key, name)=>React.createElement(f.BadgeCrest,{artworkKey:key, name, reveal:true});
  let tree;
  for (const tier of [10,20,30,40,50]) {
    const medal=award('level_gifter_'+tier, 'Gifter Level '+tier);
    await act(async()=>{if(tree) tree.update(medal); else tree=create(medal)});
    assert.ok(tree.root.findAllByType('AnimatedView').length > 1, 'Gifter art has independent moving layers');
    assert.equal(f.starts.length,0,'avoid playing the standard Reveal over a Gifter animation');
  }
  await act(async()=>tree.update(award('level_host_10','Gifter Level 50')));
  assert.equal(f.starts.length,1,'display names cannot select a Gifter animation');
  await act(()=>tree.unmount());
});
