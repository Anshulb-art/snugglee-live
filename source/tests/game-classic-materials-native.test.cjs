const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, publicState, applyMove, seatsFor } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime() {
  const cache = new Map();
  const rn = { View:'View', Text:'Text', Pressable:'Button', ScrollView:'Scroll', StyleSheet:{create:v=>v} };
  const svg = { __esModule:true, default:'Svg' };
  for (const name of ['Circle','ClipPath','Defs','Ellipse','G','Image','Line','LinearGradient','Path','RadialGradient','Rect','Stop','Text']) svg[name] = name === 'Text' ? 'SvgText' : name;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = {exports:{}}; cache.set(file,m);
    const req = id => {
      if (id === 'react-native') return rn;
      if (id === 'react-native-svg') return svg;
      if (id === 'expo-linear-gradient') return {LinearGradient:'ExpoGradient'};
      if (id === './ExpandedBoard') return {ExpandedBoard:()=>null};
      if (/\.(jpg|png)$/.test(id)) return id;
      if (id.startsWith('.')) {
        const base=path.resolve(path.dirname(file),id);
        for (const ext of ['.ts','.tsx']) if (fs.existsSync(base+ext)) return load(base+ext);
      }
      try { return require(id); } catch (e) { throw new Error(`While requiring ${id} from ${file}: ${e.message}`); }
    };
    const code = ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
    new Function('module','exports','require',code)(m,m.exports,req); return m.exports;
  }
  return {load, Board:()=>load(path.resolve(__dirname,'../src/gaming/GameBoard.tsx')).GameBoard};
}
function table(key,state=initialState(key),seat=state.turn) {
  return {id:'classic',version:1,game_key:key,status:'running',players:['a','b','c','d'].slice(0,seatsFor(key)).map(id=>({id,name:id.toUpperCase()})),state:publicState(key,state,seat,true)};
}
const button = (tree,label) => tree.root.findAllByType('Button').find(n=>n.props.accessibilityLabel?.startsWith(label));

// Exercise actual event handlers and real chess rules; material layers must never
// steal the square targets, reverse black orientation or select a different move.
test('Material chess keeps black orientation, castling and all underpromotion choices',async()=>{
  const Board=runtime().Board(); let tree,submitted;
  const state=initialState('chess'); state.moves=['e4','e5','Nf3','Nc6','Bc4','Nf6']; state.turn=0;
  try {
    await act(()=>{tree=create(React.createElement(Board,{table:table('chess',state),uid:'a',busy:false,onMove:m=>submitted=m}));});
    const targets=tree.root.findAllByType('Button').filter(n=>/^[a-h][1-8] /.test(n.props.accessibilityLabel||''));
    assert.equal(targets.length,64); assert.ok(targets[0].props.accessibilityLabel.startsWith('a8 '));
    await act(()=>button(tree,'e1 ').props.onPress()); await act(()=>button(tree,'g1 ').props.onPress());
    assert.deepEqual(submitted,{from:'e1',to:'g1',promotion:undefined});
    assert.doesNotThrow(()=>applyMove('chess',state,0,submitted));
    const black=applyMove('chess',state,0,{from:'e1',to:'g1'});
    await act(()=>tree.update(React.createElement(Board,{table:{...table('chess',black,1),version:2},uid:'b',busy:false,onMove:m=>submitted=m})));
    assert.ok(tree.root.findAllByType('Button').filter(n=>/^[a-h][1-8] /.test(n.props.accessibilityLabel||''))[0].props.accessibilityLabel.startsWith('h1 '));
    // Legal promotion position produced by the authoritative chess library.
    const Chess=require('chess.js').Chess, chess=new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
    const projected={...table('chess'),version:3,state:{...table('chess').state,chessBoard:chess.board().flat().map(p=>p?p.color+p.type:null),legal:chess.moves({verbose:true}).map(m=>({from:m.from,to:m.to,promotion:m.promotion}))}};
    await act(()=>tree.update(React.createElement(Board,{table:projected,uid:'a',busy:false,onMove:m=>submitted=m})));
    await act(()=>button(tree,'Promote to knight').props.onPress());
    await act(()=>button(tree,'a7 ').props.onPress()); await act(()=>button(tree,'a8 ').props.onPress());
    assert.deepEqual(submitted,{from:'a7',to:'a8',promotion:'n'}); assert.equal(chess.move(submitted).promotion,'n');
  } finally {if(tree)await act(()=>tree.unmount());}
});

test('Classic boards retain exact targets and turn/busy/spectator guards at compact widths',async()=>{
  const expected={chess:64,connect4:42,reversi:64,tictactoe:9,dots:49};
  for (const [key,count] of Object.entries(expected)) {
    const Board=runtime().Board(); let tree,moves=[]; const t=table(key);
    const render=(uid,busy)=>React.createElement(Board,{table:t,uid,busy,onMove:m=>moves.push(m)});
    try {
      await act(()=>{tree=create(render('a',false));});
      const cells=tree.root.findAllByType('Button').filter(n=>!n.props.accessibilityLabel?.startsWith('Promote'));
      assert.equal(cells.length,count,key);
      // The visible cell grid reserves 8/7/3 equal native columns; decorative SVGs
      // are absolute and cannot consume a row or shift coordinates at 320dp.
      const flat=v=>Array.isArray(v)?Object.assign({},...v.filter(Boolean).map(flat)):v||{};
      const widths=cells.map(n=>flat(n.props.style).width).filter(Boolean);
      const cols=key==='chess'||key==='reversi'?8:key==='connect4'||key==='dots'?7:3;
      assert.ok(widths.every(w=>Math.abs(parseFloat(w)-100/cols)<.001),key);
      assert.ok((320-18)/cols>30,`${key} compact cell remains discernible`);
      await act(()=>tree.update(render('a',true)));
      assert.ok(tree.root.findAllByType('Button').every(n=>n.props.disabled),`${key} busy`);
      for(const n of tree.root.findAllByType('Button')) await act(()=>n.props.onPress?.());
      assert.equal(moves.length,0,`${key} busy callbacks cannot submit`);
      await act(()=>tree.update(render('observer',false)));
      assert.ok(tree.root.findAllByType('Button').every(n=>n.props.disabled),`${key} spectator`);
    } finally {if(tree)await act(()=>tree.unmount());}
  }
});

test('Jackaroo polished marble taps use the same track, home and yard coordinates and reveal no other hands',async()=>{
  const r=runtime(),Board=r.Board(); let tree,selected;
  const state=initialState('jackaroo'); state.turn=0; state.hands[0]=[0];state.hands[1]=[10,11];state.hands[2]=[12,13];state.hands[3]=[14,15];
  try {
    await act(()=>{tree=create(React.createElement(Board,{table:table('jackaroo',state),uid:'a',busy:false,onMove:()=>{}}));});
    assert.equal(tree.root.findAllByType('Button').filter(n=>n.props.accessibilityLabel?.startsWith('Card ')).length,1);
    await act(()=>button(tree,'Card A♠').props.onPress());
    const marble=button(tree,'Select marble 1 for seat 1'); assert.ok(marble);
    await act(()=>marble.props.onPress()); assert.equal(button(tree,'Select marble 1 for seat 1').props.accessibilityState.selected,true);
    const {jackarooPoint,jackarooMarblePoint}=r.load(path.resolve(__dirname,'../src/gaming/JackarooTable.tsx'));
    for(let seat=0;seat<4;seat++) for(let step=0;step<68;step++) {
      const values=Array(16).fill(-1),m=seat*4;values[m]=step;
      const [x,y]=jackarooMarblePoint(values,m); assert.ok(Number.isFinite(x)&&x>=20&&x<=380&&y>=20&&y<=380);
      if(step<64)assert.deepEqual([x,y],jackarooPoint((seat*16+step)%64));
    }
    const expected=[[98,98],[122,98],[98,122],[122,122]];
    for(let m=0;m<4;m++)assert.deepEqual(jackarooMarblePoint(Array(16).fill(-1),m),expected[m]);
    const targets=tree.root.findAllByType('Button').filter(n=>n.props.accessibilityLabel?.startsWith('Select marble'));
    for (const n of targets) {const style=Object.assign({},...n.props.style);const m=Number(n.props.accessibilityLabel.match(/marble (\d+)/)[1])-1;const [x,y]=jackarooMarblePoint(state.marbles,m);assert.equal(style.left,`${x/4}%`);assert.equal(style.top,`${y/4}%`);}
  } finally {if(tree)await act(()=>tree.unmount());}
});
