const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(relative, req = require) {
 const m = { exports: {} };
 const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, relative), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
 }).outputText;
 new Function('module', 'exports', 'require', code)(m, m.exports, req);
 return m.exports;
}
const native = { View: 'View', Image: 'Image' };
const svg = { __esModule: true, default: 'Svg', ...Object.fromEntries(['Circle','Ellipse','G','Line','Path','Rect'].map(x=>[x,x])) };
const artworkDirectory=path.join(__dirname,'../src/gaming');
const { GameArtwork } = load('../src/gaming/GameArtwork.tsx', id=>{
 if(id==='react')return React;
 if(id==='react-native')return native;
 if(id==='react-native-svg')return svg;
 if(/\.(jpg|png)$/.test(id))return {uri:path.resolve(artworkDirectory,id)};
 return require(id);
});
const { games } = load('../src/gaming/catalog.ts');
function descendants(node) { return typeof node === 'object' && node ? [node, ...(node.children||[]).flatMap(descendants)] : []; }
test('all 25 games display their own original bundled cover without changing card height', async()=>{
 const seen=new Set(), hashes=new Set();
 const {createHash}=require('node:crypto');
 for(const {key} of games) {
  let tree;
  await act(()=>{tree=create(React.createElement(GameArtwork,{game:key,height:64}));});
  const cover=tree.root.findByType('Image');
  const expected=path.join(__dirname,'../assets/games',key==='pool'?'pool-cover-v1.png':`covers/${key}.jpg`);
  assert.equal(cover.props.source.uri,expected,`${key} must use its own recovered artwork`);
  assert.ok(fs.existsSync(expected),`${key} original artwork is missing`);
  assert.equal(cover.props.resizeMode,'cover');
  assert.equal(cover.props.resizeMethod,'resize');
  assert.equal(tree.toJSON().props.style.height,64);
  seen.add(expected);
  hashes.add(createHash('sha256').update(fs.readFileSync(expected)).digest('hex'));
  await act(()=>cover.props.onLoad());
  assert.equal(tree.root.findAllByType('Svg').length,0,'loaded covers release the vector fallback');
  assert.equal(tree.root.findAllByType('Image').length,1);
  assert.equal(tree.toJSON().props.style.height,64,'loading must not shift the card');
  await act(()=>tree.unmount());
 }
 assert.equal(seen.size,25);
 assert.equal(hashes.size,25,'every original cover must be distinct');
});
test('each failed cover retains its own bounded, sharp board fallback',async()=>{
 const seen=new Set();
 for(const {key} of games) {
  let tree;
  await act(()=>{tree=create(React.createElement(GameArtwork,{game:key,height:64}));});
  await act(()=>tree.root.findByType('Image').props.onError());
  const json=tree.toJSON(),all=descendants(json);
  const vector=all.find(x=>x.type==='Svg');
  assert.ok(vector,`${key} missing fallback`);
  assert.equal(vector.props.viewBox,'0 0 320 220');
  assert.equal(vector.props.preserveAspectRatio,'xMidYMid meet');
  assert.equal(json.props.style.height,64);
  assert.ok(all.length<200,`${key} fallback must remain a bounded static drawing`);
  assert.ok(!all.some(x=>x.type==='Image'||x.type==='Text'),`${key} fallback must not need another image or emoji glyph`);
  const artwork=JSON.stringify(vector.children);
  assert.ok(!seen.has(artwork),`${key} reused another game's fallback`);
  seen.add(artwork);
  await act(()=>tree.unmount());
 }
 assert.equal(seen.size,25);
});
test('cover failure is isolated to that card and changing games resets image state',async()=>{
 let tree;
 await act(()=>{tree=create(React.createElement('Cards',null,
  React.createElement(GameArtwork,{game:'fruit',height:120}),
  React.createElement(GameArtwork,{game:'ludo',height:132}),
 ));});
 const [fruit,ludo]=tree.root.findAllByType('Image');
 await act(()=>fruit.props.onError());
 assert.equal(tree.root.findAllByType('Image').length,1);
 assert.equal(tree.root.findByType('Image').props.source.uri,ludo.props.source.uri);
 await act(()=>ludo.props.onLoad());
 assert.equal(tree.root.findAllByType('Svg').length,1,'only the failed card keeps its fallback');
 await act(()=>tree.update(React.createElement(GameArtwork,{game:'fruit',height:120})));
 assert.equal(tree.root.findAllByType('Image').length,1,'a newly mounted card can retry its artwork');
 await act(()=>tree.root.findByType('Image').props.onError());
 await act(()=>tree.update(React.createElement(GameArtwork,{game:'greedy',height:185})));
 assert.match(tree.root.findByType('Image').props.source.uri,/greedy\.jpg$/);
 assert.equal(tree.toJSON().props.style.height,185);
 await act(()=>tree.root.findByType('Image').props.onLoad());
 await act(()=>tree.update(React.createElement(GameArtwork,{game:'fruit',height:132})));
 assert.match(tree.root.findByType('Image').props.source.uri,/fruit\.jpg$/);
 assert.equal(tree.root.findAllByType('Svg').length,1,'a changed game starts with its own loading fallback');
 await act(()=>tree.unmount());
});
test('home Moments action is a labelled photo-library button',async()=>{
 const lucide=new Proxy({}, {get:(_,key)=>key==='__esModule'?false:props=>React.createElement(String(key),props)});
 const { HomeQuickActions }=load('../src/components/HomeQuickActions.tsx',id=>id==='react'?React:id==='react-native'?{View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x}}:id==='lucide-react-native'?lucide:id==='../theme/appearance'?require('./appearance-fixture.cjs'):id==='./SafeRNChild'?{safeRNChild:x=>x}:require(id));
 let tree,selected;
 await act(()=>{tree=create(React.createElement(HomeQuickActions,{onPress:key=>{selected=key}}));});
 const button=tree.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel==='Moments');
 assert.equal(button.props.accessibilityRole,'button');
 assert.equal(button.findAllByType('Images').length,1);
 await act(()=>button.props.onPress());assert.equal(selected,'Moments');
 const byLabel=label=>tree.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel===label);
 assert.equal(byLabel('Recharge wallet'),undefined,'secondary tools stay out of the main discovery area');
 await act(()=>byLabel('Show more shortcuts').props.onPress());
 for(const [label,key] of [['Rankings','Rankings'],['Recharge wallet','Wallet'],['VIP','VIP'],['Royal','Aristocracy'],['Rewards','CrystalCenter']]) {
  assert.ok(byLabel(label),`${label} remains reachable`);
  await act(()=>byLabel(label).props.onPress());assert.equal(selected,key);
 }
 await act(()=>byLabel('Show fewer shortcuts').props.onPress());
 assert.equal(byLabel('Recharge wallet'),undefined);
 assert.ok(byLabel('Moments'));
 await act(()=>tree.unmount());
});
