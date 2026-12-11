const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, applyMove, publicState } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const clock = Date.now();
function runtime() {
  const cache = new Map(), intervals = new Set(); let interval = 0;
  const rn = { View:'View', Text:'Text', TextInput:'TextInput', Pressable:'Button', StyleSheet:{create:s=>s} };
  const svg = { __esModule:true, default:'Svg' };
  for (const n of ['Circle','Defs','G','LinearGradient','Line','Path','RadialGradient','Rect','Stop','Polyline']) svg[n]=n;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m={exports:{}}; cache.set(file,m);
    const req=id=>{
      if(id==='react-native')return rn;
      if(id==='react-native-svg')return svg;
      if(id.startsWith('.')) {
        const base=path.resolve(path.dirname(file),id);
        for(const ext of ['.ts','.tsx']) if(fs.existsSync(base+ext))return load(base+ext);
      }
      return require(id);
    };
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
    new Function('module','exports','require','setInterval','clearInterval','Date',code)(m,m.exports,req,
      ()=>{intervals.add(++interval);return interval;},id=>intervals.delete(id),class extends Date {static now(){return clock;}});
    return m.exports;
  }
  return { SocialBoards:load(path.resolve(__dirname,'../src/gaming/SocialBoards.tsx')).SocialBoards, intervals };
}
const players=[{id:'a',name:'Alice'},{id:'b',name:'Bob'},{id:'c',name:'Cara'},{id:'d',name:'Dan'}];
function tableFor(key,state,viewer=0) {return {id:'social',game_key:key,status:state.result?'finished':'running',version:1,players,state:publicState(key,state,viewer,true)};}
const label=(tree,name)=>tree.root.findAllByProps({accessibilityLabel:name}).find(n=>typeof n.type==='string');
const text=tree=>tree.root.findAllByType('Text').map(n=>n.children.filter(c=>typeof c==='string'||typeof c==='number').join('')).join('\n');
const flatten=style=>Object.assign({},...(Array.isArray(style)?style.flat(Infinity):[style]).filter(Boolean));

test('Drawing premium canvas preserves measured normalized coordinates, brush settings, 64-point budget and pending lock', async()=>{
  const r=runtime(),state=initialState('draw');state.extra.deadline=clock+120000;
  const moves=[];let tree;
  try {
    await act(()=>{tree=create(React.createElement(r.SocialBoards,{table:tableFor('draw',state),uid:'a',busy:false,onMove:m=>moves.push(m)}));});
    assert.equal(tree.root.findAllByType('RadialGradient').length,1,'Parchment is a static SVG material');
    const canvas=()=>label(tree,'Drawing canvas');
    await act(()=>canvas().props.onLayout({nativeEvent:{layout:{width:250}}}));
    await act(()=>label(tree,'Blue brush').props.onPress());
    await act(()=>label(tree,'Broad brush').props.onPress());
    for(const n of tree.root.findAllByType('Button').filter(n=>/ brush$/.test(n.props.accessibilityLabel||''))) {
      const style=flatten(n.props.style);assert.ok(style.width>=44&&style.height>=44,'Brush targets fit touch accessibility');
    }
    await act(()=>canvas().props.onResponderGrant({nativeEvent:{locationX:-5,locationY:0}}));
    for(let i=1;i<=90;i++) await act(()=>canvas().props.onResponderMove({nativeEvent:{locationX:250*i/90,locationY:250*i/90}}));
    await act(()=>canvas().props.onResponderRelease());
    assert.equal(moves.length,1);const move=moves[0];
    assert.equal(move.action,'stroke');assert.equal(move.colour,'#3A73A5');assert.equal(move.width,14);
    assert.equal(move.points.length,64);assert.deepEqual(move.points[0],[0,0]);assert.deepEqual(move.points.at(-1),[1000,1000]);
    assert.doesNotThrow(()=>applyMove('draw',state,0,move));
    assert.equal(canvas().props.onStartShouldSetResponder(),false,'Pending stroke cannot double submit');
    assert.equal(label(tree,'Blue brush').props.disabled,true);
    const accepted=applyMove('draw',state,0,move);
    await act(()=>tree.update(React.createElement(r.SocialBoards,{table:tableFor('draw',accepted),uid:'a',busy:false,onMove:m=>moves.push(m)})));
    assert.equal(canvas().props.onStartShouldSetResponder(),true,'Server acknowledgement unlocks the gesture');
  } finally {if(tree)await act(()=>tree.unmount());}
  assert.equal(r.intervals.size,0);
});

test('Drawing guesser gets only the server mask and busy/deadline/spectator protections remain active',async()=>{
  const r=runtime(),state=initialState('draw');state.extra.deadline=clock+120000;
  const moves=[];let tree;
  const render=(viewer=1,busy=false)=>React.createElement(r.SocialBoards,{table:tableFor('draw',state,viewer),uid:viewer<0?'watcher':players[viewer].id,busy,onMove:m=>moves.push(m)});
  try {
    await act(()=>{tree=create(render());});
    assert.ok(!text(tree).includes(state.extra.secret.word),'Non-drawer never renders the secret word');
    assert.equal(label(tree,'Drawing canvas').props.onStartShouldSetResponder(),false);
    await act(()=>label(tree,'Drawing guess').props.onChangeText('  mountain  '));
    await act(()=>label(tree,'Send guess').props.onPress());
    assert.deepEqual(moves,[{action:'guess',text:'  mountain  '}]);
    await act(()=>tree.update(render(1,true)));
    assert.equal(label(tree,'Drawing guess').props.editable,false);
    await act(()=>label(tree,'Drawing guess').props.onChangeText('another'));
    await act(()=>label(tree,'Drawing guess').props.onSubmitEditing());
    assert.equal(moves.length,1,'Busy guard also protects keyboard submit');
    await act(()=>tree.update(render(-1)));
    assert.equal(label(tree,'Drawing guess'),undefined,'Spectator has no input');
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Spy private card reveals only the requesting player view and hides it again before discussion',async()=>{
  const r=runtime(),state=initialState('spy');state.extra.deadline=clock+140000;
  const viewer=(state.extra.secret.spy+1)%4,moves=[];let tree;
  const render=(v=viewer)=>React.createElement(r.SocialBoards,{table:tableFor('spy',state,v),uid:v<0?'watcher':players[v].id,busy:false,onMove:m=>moves.push(m)});
  try {
    await act(()=>{tree=create(render());});
    assert.ok(!text(tree).includes(state.extra.secret.word));
    await act(()=>label(tree,'Reveal my role').props.onPress());
    assert.ok(text(tree).includes(state.extra.secret.word));
    assert.ok(!text(tree).includes(`Spy: ${players[state.extra.secret.spy].name}`));
    await act(()=>label(tree,'Hide role').props.onPress());
    assert.ok(!text(tree).includes(state.extra.secret.word));
    const target=(viewer+1)%4;
    await act(()=>label(tree,`Vote ${players[target].name}`).props.onPress());
    assert.deepEqual(moves,[{action:'vote',target}]);
    assert.doesNotThrow(()=>applyMove('spy',state,viewer,moves[0]));
    await act(()=>tree.update(render(-1)));
    assert.equal(label(tree,'Reveal my role'),undefined);
    assert.ok(!text(tree).includes(state.extra.secret.word));
  } finally {if(tree)await act(()=>tree.unmount());}
  assert.equal(r.intervals.size,0);
});

test('Spy one location guess uses the private server role while vote buttons respect busy state',async()=>{
  const r=runtime(),state=initialState('spy');state.extra.deadline=clock+140000;
  const viewer=state.extra.secret.spy,moves=[];let tree;
  const render=busy=>React.createElement(r.SocialBoards,{table:tableFor('spy',state,viewer),uid:players[viewer].id,busy,onMove:m=>moves.push(m)});
  try {
    await act(()=>{tree=create(render(false));});
    assert.ok(!text(tree).includes(state.extra.secret.word),'Spy never receives the location');
    assert.equal(label(tree,'Spy location guess'),undefined,'Hidden card must not expose spy-only controls');
    await act(()=>label(tree,'Reveal my role').props.onPress());
    await act(()=>label(tree,'Spy location guess').props.onChangeText('Airport'));
    await act(()=>label(tree,'Guess location · final answer').props.onPress());
    assert.deepEqual(moves,[{action:'guess',text:'Airport'}]);
    await act(()=>tree.update(render(true)));
    assert.ok(tree.root.findAllByType('Button').filter(n=>/^Vote /.test(n.props.accessibilityLabel||'')).every(n=>n.props.disabled));
    assert.equal(label(tree,'Spy location guess').props.editable,false);
    await act(()=>label(tree,'Hide role').props.onPress());
    assert.equal(label(tree,'Spy location guess'),undefined,'Hiding the role also hides its distinctive private form');
  } finally {if(tree)await act(()=>tree.unmount());}
});
