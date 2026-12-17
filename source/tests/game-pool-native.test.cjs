const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, applyMove, publicState } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime() {
  const cache = new Map(), raf = new Map(); let next = 0, clock = 0;
  const rn = { View:'View', Text:'Text', Pressable:'Button', StyleSheet:{ create:s=>s },
    AccessibilityInfo:{ isReduceMotionEnabled:async()=>false, addEventListener:()=>({remove(){}}) } };
  const svg = { __esModule:true, default:'Svg' };
  for(const name of ['Circle','ClipPath','Defs','G','Line','LinearGradient','Path','RadialGradient','Rect','Stop','Text']) svg[name]=name==='Text'?'SvgText':name;
  function load(file) {
    if(cache.has(file)) return cache.get(file).exports;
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
    new Function('module','exports','require','requestAnimationFrame','cancelAnimationFrame','Date',code)(m,m.exports,req,
      fn=>{raf.set(++next,fn);return next;},id=>raf.delete(id),class extends Date{static now(){return clock;}});
    return m.exports;
  }
  return {load,raf,setClock(value){clock=value;},async frame(){const [id,fn]=raf.entries().next().value;raf.delete(id);await act(()=>fn(clock));}};
}
const tableFor=s=>({id:'pool-test',game_key:'pool',status:s.result?'finished':'running',version:1,players:[{id:'a',name:'Alex'},{id:'b',name:'Sam'}],state:publicState('pool',s,0,true)});
const byLabel=(tree,label)=>tree.root.findByProps({accessibilityLabel:label});

test('Pool native controls submit actual aim/power and replay authoritative frames without enabling the next shot',async()=>{
  const r=runtime(),{PoolBoard}=r.load(path.resolve(__dirname,'../src/gaming/PoolBoard.tsx'));
  let state=initialState('pool'),tree,submitted;
  const render=()=>React.createElement(PoolBoard,{table:tableFor(state),uid:'a',busy:false,onMove:m=>{submitted=m;}});
  try {
    await act(async()=>{tree=create(render());});
    const board=tree.root.findAllByType('View').find(n=>n.props.onResponderGrant && n.props.style.aspectRatio);
    await act(()=>board.props.onLayout({nativeEvent:{layout:{width:320}}}));
    await act(()=>board.props.onResponderGrant({nativeEvent:{locationX:160,locationY:150}}));
    await act(()=>byLabel(tree,'Shot power').props.onLayout({nativeEvent:{layout:{width:200}}}));
    await act(()=>byLabel(tree,'Shot power').props.onResponderGrant({nativeEvent:{locationX:200}}));
    await act(()=>byLabel(tree,'Shoot cue ball').props.onPress());
    assert.equal(submitted.action,'shoot'); assert.equal(submitted.angle,-90); assert.equal(submitted.power,1);
    state=applyMove('pool',state,0,submitted);
    await act(()=>tree.update(render()));
    assert.equal(byLabel(tree,'Shoot cue ball').props.disabled,true);
    assert.equal(r.raf.size,1);
    const before=JSON.stringify(tree.toJSON());
    r.setClock(600);await r.frame();
    assert.notEqual(JSON.stringify(tree.toJSON()),before,'Server snapshots move displayed balls');
    r.setClock(11000);await r.frame();
    assert.equal(r.raf.size,0);
    assert.equal(byLabel(tree,'Shoot cue ball').props.disabled,true,'Seat one waits for seat two');
  } finally {if(tree)await act(()=>tree.unmount());}
  assert.equal(r.raf.size,0);
});

test('Pool native ball in hand and called-pocket controls each reach the engine',async()=>{
  const r=runtime(),{PoolBoard}=r.load(path.resolve(__dirname,'../src/gaming/PoolBoard.tsx'));
  let state=applyMove('pool',initialState('pool'),0,{action:'shoot',angle:0,power:0.02}),tree,submitted;
  let uid='b';
  const render=()=>React.createElement(PoolBoard,{table:tableFor(state),uid,busy:false,onMove:m=>submitted=m});
  try {
    await act(async()=>{tree=create(render());});
    await act(()=>byLabel(tree,'Confirm cue ball placement').props.onPress());
    assert.equal(submitted.action,'place');
    state=applyMove('pool',state,1,submitted);
    assert.equal(state.extra.pool.ballInHand,false);
    // A cleared group is a genuine engine state, not an artificial UI switch.
    state.extra.pool.groups=[0,1];state.turn=0;uid='a';
    state.extra.pieces.forEach(d=>{if(d.id>=1&&d.id<=7)d.pocketed=true;});
    await act(()=>tree.update(render()));
    assert.equal(byLabel(tree,'Shoot cue ball').props.disabled,true,'A pocket must be called first');
    await act(()=>byLabel(tree,'Call Middle right pocket').props.onPress());
    assert.equal(byLabel(tree,'Shoot cue ball').props.disabled,false);
    await act(()=>byLabel(tree,'Shoot cue ball').props.onPress());
    assert.equal(submitted.pocket,3);
    assert.doesNotThrow(()=>applyMove('pool',state,0,submitted));
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Pool opens with a playable break before any manual power adjustment', async () => {
  const r = runtime(), {PoolBoard} = r.load(path.resolve(__dirname,'../src/gaming/PoolBoard.tsx'));
  const state = initialState('pool');
  let submitted, tree;
  try {
    await act(() => { tree = create(React.createElement(PoolBoard, {
      table: tableFor(state), uid:'a', busy:false, availableHeight:812, onMove:m=>{submitted=m;},
    })); });
    await act(() => byLabel(tree,'Shoot cue ball').props.onPress());
    const next = applyMove('pool',state,0,submitted);
    assert.equal(next.extra.pool.foul,null);
    assert.equal(next.extra.pool.breakShot,false);
    assert.equal(next.extra.pool.ballInHand,false);
  } finally { if(tree) await act(()=>tree.unmount()); }
});
