const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, applyMove, publicState } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime({ reduced = false } = {}) {
  const cache = new Map(), animations = [];
  const rn = { View:'View', Text:'Text', Pressable:'Button', StyleSheet:{ create:s=>s },
    AccessibilityInfo:{ isReduceMotionEnabled:async()=>reduced, addEventListener:()=>({remove(){}}) },
    Animated:{ View:'AnimatedView', Value:class { constructor(v){this.v=v;} setValue(v){this.v=v;} stopAnimation(fn){fn?.(this.v);} interpolate(c){return {value:this.v,...c};} },
      timing:(v,c)=>({start:fn=>animations.push(()=>{v.setValue(c.toValue);fn?.({finished:true});})}) },
    Easing:{ out:fn=>fn, cubic:n=>n**3 } };
  const svg = { __esModule:true, default:'Svg' };
  for(const name of ['Circle','Ellipse','Defs','G','Line','LinearGradient','Path','RadialGradient','Rect','Stop','Text']) svg[name]=name==='Text'?'SvgText':name;
  function load(file) {
    if(cache.has(file))return cache.get(file).exports;
    const m={exports:{}};cache.set(file,m);
    const req=id=>{
      if(id==='react-native')return rn;
      if(id==='react-native-svg')return svg;
      if(id.startsWith('.')) {
        const base=path.resolve(path.dirname(file),id);
        for(const ext of ['.ts','.tsx'])if(fs.existsSync(base+ext))return load(base+ext);
      }
      return require(id);
    };
    new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,req);
    return m.exports;
  }
  return { load, animations, Board:load(path.resolve(__dirname,'../src/gaming/ArcadeBoards.tsx')).ArcadeBoards };
}
const fixture=(key,state,player=0)=>({id:`${key}-test`,game_key:key,status:state.result?'finished':'running',version:state.extra.shot+state.extra.revealed.length+1,players:[{id:'a',name:'Alex'},{id:'b',name:'Sam'}],state:publicState(key,state,player,true)});
const byLabel=(tree,label)=>tree.root.findAllByType('Button').find(b=>b.props.accessibilityLabel===label);
const click=async(tree,label)=>{const button=byLabel(tree,label);assert.ok(button,`Missing ${label}`);assert.equal(button.props.disabled,false,`${label} should be enabled`);await act(()=>button.props.onPress());};

test('Fruit jewel pieces keep legal selection and swap actions; busy, other turn and spectators cannot play',async()=>{
  const { Board }=runtime(), state=initialState('fruit'), moves=[];let tree;
  const label=c=>`Fruit ${state.board[c]+1} row ${Math.floor(c/6)+1} column ${c%6+1}`;
  const render=(uid='a',busy=false)=>React.createElement(Board,{table:fixture('fruit',state),uid,busy,onMove:m=>moves.push(m)});
  try {
    await act(async()=>{tree=create(render());});
    const move=fixture('fruit',state).state.legal[0];
    await click(tree,label(move.cell));
    assert.equal(moves.length,0,'Selecting a gem must not submit a move');
    assert.equal(byLabel(tree,label(move.cell)).props.accessibilityState.selected,true);
    await click(tree,label(move.target));
    assert.deepEqual(moves,[{cell:move.cell,target:move.target}]);
    assert.doesNotThrow(()=>applyMove('fruit',state,0,moves[0]));
    for(const [uid,busy] of [['a',true],['b',false],['observer',false]]) {
      await act(()=>tree.update(render(uid,busy)));
      assert.ok(tree.root.findAllByType('Button').every(b=>b.props.disabled),'All fruit actions remain blocked');
    }
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Memory gem cards show only server-revealed identities and submit continue after a real mismatch',async()=>{
  const r=runtime(),{ Board }=r,{ GemCard }=r.load(path.resolve(__dirname,'../src/gaming/ArcadeGameArt.tsx'));
  let state=initialState('memory'),tree;const moves=[];
  const render=()=>React.createElement(Board,{table:fixture('memory',state),uid:'a',busy:false,onMove:m=>moves.push(m)});
  try {
    await act(async()=>{tree=create(render());});
    const hidden=tree.root.findAllByType(GemCard);
    assert.equal(hidden.length,24);assert.ok(hidden.every(c=>!c.props.faceUp&&c.props.kind===0),'Hidden card art must not receive secret layout values');
    await click(tree,'Memory card 1, face down');
    state=applyMove('memory',state,0,moves.pop());
    await act(()=>tree.update(render()));
    assert.equal(tree.root.findAllByType(GemCard).filter(c=>c.props.faceUp).length,1);
    assert.equal(byLabel(tree,`Memory card 1, gem ${state.extra.secret.layout[0][0]+1}`).props.disabled,true);
    const other=state.extra.secret.layout[0].findIndex(n=>n!==state.extra.secret.layout[0][0]);
    await click(tree,`Memory card ${other+1}, face down`);
    state=applyMove('memory',state,0,moves.pop());
    assert.equal(state.extra.phase,'miss');
    await act(()=>tree.update(render()));
    assert.equal(tree.root.findAllByType(GemCard).filter(c=>c.props.faceUp).length,2);
    assert.ok(tree.root.findAllByType('Button').filter(b=>/^Memory card/.test(b.props.accessibilityLabel||'')).every(b=>b.props.disabled));
    await click(tree,'Continue · turn cards over');
    assert.deepEqual(moves.pop(),{action:'continue'});
    assert.equal(applyMove('memory',state,0,{action:'continue'}).turn,1);
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Roulette preserves explicit red/black/number predictions and locks the server-projected choice',async()=>{
  const { Board }=runtime(),moves=[];let state=initialState('roulette'),tree;
  const render=()=>React.createElement(Board,{table:fixture('roulette',state),uid:'a',busy:false,onMove:m=>moves.push(m)});
  try {
    await act(async()=>{tree=create(render());});
    await click(tree,'Choose a number · 36 points');
    await click(tree,'Predict 17');
    assert.equal(moves.length,0);
    await click(tree,'Lock prediction');
    assert.deepEqual(moves,[{choice:17}]);
    state=applyMove('roulette',state,0,moves[0]);
    await act(()=>tree.update(render()));
    assert.equal(byLabel(tree,'Prediction locked · waiting').props.disabled,true);
    assert.equal(byLabel(tree,'Red · 2 points').props.disabled,true);
    assert.equal(byLabel(tree,'Black · 2 points').props.disabled,true);
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Reduced-motion ornate wheel lands directly on the server result with no animation',async()=>{
  const { Board, animations }=runtime({reduced:true});let state=initialState('greedy'),tree;
  const render=()=>React.createElement(Board,{table:fixture('greedy',state),uid:'a',busy:false,onMove(){}});
  try {
    await act(async()=>{tree=create(render());});
    state=applyMove('greedy',state,0,{action:'spin'},()=>.2);
    await act(()=>tree.update(render()));
    assert.equal(animations.length,0);
    assert.equal(tree.root.findAllByProps({accessibilityLabel:'Wheel result: 10'}).length,1);
    assert.equal(byLabel(tree,'Spin wheel').props.disabled,false);
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Mines tiles and held ivory dice submit unchanged authoritative moves',async()=>{
  const r=runtime(),{ Board }=r,{ MineTile }=r.load(path.resolve(__dirname,'../src/gaming/ArcadeGameArt.tsx'));let tree,state=initialState('mines'),moves=[];
  const render=(key,busy=false)=>React.createElement(Board,{table:fixture(key,state),uid:'a',busy,onMove:m=>moves.push(m)});
  try {
    await act(async()=>{tree=create(render('mines'));});
    assert.ok(tree.root.findAllByType(MineTile).every(t=>t.props.value===-1));
    await click(tree,'Mine square 1, hidden');assert.deepEqual(moves.pop(),{cell:0});
    state=applyMove('mines',state,0,{cell:0});await act(()=>tree.update(render('mines')));
    assert.equal(tree.root.findAllByType(MineTile).filter(t=>t.props.value>=0).length,1);
    assert.ok(tree.root.findAllByType('Button').every(b=>b.props.disabled),'Turn changes remain enforced');
    state=applyMove('dice',initialState('dice'),0,{action:'roll',held:[]},()=>.5);
    await act(()=>tree.update(render('dice')));
    await click(tree,`Die 1: ${state.extra.dice[0]}`);
    await click(tree,'Roll dice');assert.deepEqual(moves.pop(),{action:'roll',held:[0]});
    await act(()=>tree.update(render('dice',true)));
    assert.equal(byLabel(tree,'Roll dice').props.disabled,true);
  } finally {if(tree)await act(()=>tree.unmount());}
});
