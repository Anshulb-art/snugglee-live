const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, applyMove, publicState } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime() {
  const cache = new Map();
  const rn = { View:'View', Text:'Text', Pressable:'Button', ScrollView:'Scroll', StyleSheet:{create:x=>x} };
  const svg = { __esModule:true, default:'Svg' };
  for (const name of ['Circle','Ellipse','Defs','G','Line','LinearGradient','Path','RadialGradient','Rect','Stop','Text']) svg[name] = name === 'Text' ? 'SvgText' : name;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports:{} }; cache.set(file,mod);
    const req = id => {
      if (id === 'react-native') return rn;
      if (id === 'react-native-svg') return svg;
      if (id === 'expo-linear-gradient') return { LinearGradient:'NativeGradient' };
      if (id.startsWith('.')) {
        const base = path.resolve(path.dirname(file),id);
        for (const ext of ['.ts','.tsx']) if (fs.existsSync(base+ext)) return load(base+ext);
      }
      return require(id);
    };
    new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports,req);
    return mod.exports;
  }
  return { Dice:load(path.resolve(__dirname,'../src/gaming/ArcadeBoards.tsx')).ArcadeBoards, Ludo:load(path.resolve(__dirname,'../src/gaming/TableBoards.tsx')).RaceBoard };
}
function table(key,state,version=1,seat=0) { return {id:key+'-play', game_key:key, status:state.result?'finished':'running',version,players:['a','b',...(key==='ludo'?['c','d']:[])].map((id,i)=>({id,name:['Noor','Leo','Hana','Sia'][i]})),state:publicState(key,state,seat,true)}; }
const button=(tree,label)=>tree.root.findAllByType('Button').find(n=>n.props.accessibilityLabel===label);
async function click(tree,label) {const b=button(tree,label);assert.ok(b,`Missing ${label}`);assert.notEqual(b.props.disabled,true);await act(()=>b.props.onPress());}

test('Dice category selection requires explicit confirmation and submits the original server move',async()=>{
  const { Dice }=runtime(), moves=[];let tree;
  const state=applyMove('dice',initialState('dice'),0,{action:'roll',held:[]},()=>.5);
  const props={table:table('dice',state),uid:'a',busy:false,onMove:m=>moves.push(m)};
  try {
    await act(()=>{tree=create(React.createElement(Dice,props));});
    assert.equal(button(tree,'Lock selected score').props.disabled,true);
    await click(tree,'Score Fours');assert.equal(moves.length,0,'Selecting must not lock a score');
    assert.equal(button(tree,'Score Fours').props.accessibilityState.selected,true);
    await click(tree,'Lock selected score');assert.deepEqual(moves,[{action:'score',choice:3}]);
    const next=applyMove('dice',state,0,moves[0]);assert.equal(next.extra.choices[3],20);
    await act(()=>tree.update(React.createElement(Dice,{...props,table:table('dice',next,2)})));
    assert.equal(button(tree,'Lock selected score').props.disabled,true);
    assert.equal(button(tree,'Score Fours').props.disabled,true);
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Dice loses stale category selections on a new roll, account switch, or new table',async()=>{
  const { Dice }=runtime(), moves=[];let tree;
  let state=applyMove('dice',initialState('dice'),0,{action:'roll',held:[]},()=>.5), props={table:table('dice',state),uid:'a',busy:false,onMove:m=>moves.push(m)};
  try {
    await act(()=>{tree=create(React.createElement(Dice,props));});
    await click(tree,'Score Chance');
    state=applyMove('dice',state,0,{action:'roll',held:[]},()=>.1);props={...props,table:table('dice',state,2)};
    await act(()=>tree.update(React.createElement(Dice,props)));
    assert.equal(button(tree,'Lock selected score').props.disabled,true);
    await click(tree,'Score Chance');
    await act(()=>tree.update(React.createElement(Dice,{...props,uid:'observer'})));
    assert.ok(tree.root.findAllByType('Button').every(b=>b.props.disabled));
    await act(()=>tree.update(React.createElement(Dice,props)));await click(tree,'Score Chance');
    await act(()=>tree.update(React.createElement(Dice,{...props,table:{...props.table,id:'next-table'}})));
    assert.equal(button(tree,'Lock selected score').props.disabled,true);assert.equal(moves.length,0);
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Dice displays named score columns, truthful roll/hold state and locked upper bonus',async()=>{
  const { Dice }=runtime();let tree;
  const state=applyMove('dice',initialState('dice'),0,{action:'roll',held:[]},()=>.5);
  state.extra.choices.splice(0,6,3,6,9,12,15,18);
  const props={table:table('dice',state),uid:'a',busy:false,onMove(){}};
  try {
    await act(()=>{tree=create(React.createElement(Dice,props));});
    assert.equal(tree.root.findAllByProps({accessibilityLabel:'1 of 3 rolls used'}).length,1);
    assert.equal(tree.root.findAllByProps({accessibilityLabel:'Noor upper section 63 of 63, bonus earned'}).length,1);
    await click(tree,'Die 1: 4');assert.equal(button(tree,'Die 1: 4, held').props.accessibilityState.selected,true);
    assert.ok(tree.root.findAllByType('Text').some(n=>n.props.children==='HELD'));
    assert.ok(tree.root.findAllByType('Text').some(n=>n.props.children==='You'));
    assert.ok(tree.root.findAllByType('Text').some(n=>n.props.children==='Leo'));
    await act(()=>tree.update(React.createElement(Dice,{...props,busy:true})));
    assert.ok(tree.root.findAllByType('Button').every(b=>b.props.disabled));
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Ludo identifies the active player and exact home progress without inventing playable tokens',async()=>{
  const { Ludo }=runtime(), moves=[];let tree;
  const state=applyMove('ludo',initialState('ludo'),0,{action:'roll'},()=>.99);
  state.extra.positions[3]=56;
  const props={table:table('ludo',state),uid:'a',busy:false,onMove:m=>moves.push(m)};
  try {
    await act(()=>{tree=create(React.createElement(Ludo,props));});
    assert.equal(tree.root.findAllByProps({accessibilityLabel:'Noor, you: 1 of 4 tokens home, current turn'}).length,1);
    const tokens=tree.root.findAllByType('Button').filter(n=>/^Move token .* on board$/.test(n.props.accessibilityLabel||''));
    assert.equal(tokens.length,3);await act(()=>tokens[0].props.onPress());
    assert.doesNotThrow(()=>applyMove('ludo',state,0,moves[0]));
    await act(()=>tree.update(React.createElement(Ludo,{...props,uid:'observer'})));
    assert.equal(tree.root.findAllByType('Button').filter(n=>/^Move token .* on board$/.test(n.props.accessibilityLabel||'')).length,0);
    assert.ok(tree.root.findAllByType('Button').every(n=>n.props.disabled));
  } finally {if(tree)await act(()=>tree.unmount());}
});
