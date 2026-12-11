const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, publicState, applyMove } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime() {
  const cache = new Map();
  const rn = { View: 'View', Text: 'Text', Pressable: 'Button', ScrollView: 'Scroll', StyleSheet: { create: x => x } };
  const svg = { __esModule: true, default: 'Svg' };
  for (const n of ['Circle','ClipPath','Defs','Ellipse','G','Image','Line','LinearGradient','Path','RadialGradient','Rect','Stop','Text']) svg[n] = n === 'Text' ? 'SvgText' : n;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} }; cache.set(file, m);
    const req = id => {
      if (id === 'react-native') return rn;
      if (id === 'react-native-svg') return svg;
      if (id === 'expo-linear-gradient') return { LinearGradient: 'NativeGradient' };
      if (/\.(png|jpg)$/.test(id)) return path.resolve(path.dirname(file), id);
      if (id.startsWith('.')) {
        const base = path.resolve(path.dirname(file), id);
        for (const ext of ['.ts','.tsx']) if (fs.existsSync(base + ext)) return load(base + ext);
      }
      return require(id);
    };
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function('module', 'exports', 'require', code)(m, m.exports, req);
    return m.exports;
  }
  return { load };
}
function fixture(key, state, seat = 0) {
  return { id: 'table-one', game_key: key, version: 1, status: state.result ? 'finished' : 'running', players: ['a','b','c','d'].map((id,i) => ({ id, name: `Player ${i + 1}` })), state: publicState(key, state, seat, true) };
}
const propsFor = (key, state, extra = {}) => ({ table: fixture(key,state), uid:'a', busy:false, onMove() {}, ...extra });
const click = async (tree,label) => {
  const button = tree.root.findAllByType('Button').find(n => n.props.accessibilityLabel === label);
  assert.ok(button,label); assert.notEqual(button.props.disabled,true,label);
  await act(() => button.props.onPress());
};

test('Wooden checkers retains legal square selection, server payload and version reset', async () => {
  const { TableBoards } = runtime().load(path.resolve(__dirname,'../src/gaming/TableBoards.tsx'));
  const state = initialState('checkers'), table = fixture('checkers',state), move = table.state.legal[0], moves = [];
  let tree;
  const props = { table, uid:'a', busy:false, onMove:m => moves.push(m) };
  const square = i => tree.root.findAllByType('Button').find(n => n.props.accessibilityLabel?.startsWith(`Checkers square ${Number(i) + 1},`) || n.props.accessibilityLabel === `Checkers square ${Number(i) + 1} empty`);
  try {
    await act(() => { tree = create(React.createElement(TableBoards,props)); });
    await act(() => square(move.from).props.onPress());
    await act(() => tree.update(React.createElement(TableBoards,{...props,table:{...table,version:2}})));
    await act(() => square(move.to).props.onPress());
    assert.equal(moves.length,0,'A stale selection cannot submit after an authoritative version changes');
    await act(() => square(move.from).props.onPress());
    await act(() => square(move.to).props.onPress());
    assert.deepEqual(moves,[move]);
    assert.doesNotThrow(() => applyMove('checkers',state,0,moves[0]));
    await act(() => tree.update(React.createElement(TableBoards,{...props,uid:'observer'})));
    assert.ok(tree.root.findAllByType('Button').every(n => n.props.disabled));
  } finally { if(tree) await act(() => tree.unmount()); }
});

test('Glossy Ludo pawns keep original touch centers and only expose authoritative legal tokens', async () => {
  const { RaceBoard } = runtime().load(path.resolve(__dirname,'../src/gaming/TableBoards.tsx'));
  const state = applyMove('ludo',initialState('ludo'),0,{action:'roll'},()=>.99), moves=[];
  const props = propsFor('ludo',state,{onMove:m=>moves.push(m)}); let tree;
  try {
    await act(()=>{tree=create(React.createElement(RaceBoard,props));});
    const tokens=tree.root.findAllByType('Button').filter(n=>/^Move token .* on board$/.test(n.props.accessibilityLabel||''));
    assert.equal(tokens.length,4);
    assert.equal(tokens[0].props.style.left,`${75/4.5}%`);
    assert.equal(tokens[0].props.style.top,`${75/4.5}%`);
    assert.equal(tokens[0].props.style.width,44);
    await act(()=>tokens[0].props.onPress());
    assert.equal(applyMove('ludo',state,0,moves[0]).extra.positions[0],0);
    const ids=tree.root.findAll(n=>n.props.id).map(n=>n.props.id);
    assert.equal(new Set(ids).size,ids.length,'Every pawn has an independent SVG material reference');
    await act(()=>tree.update(React.createElement(RaceBoard,{...props,busy:true})));
    assert.equal(tree.root.findAllByType('Button').filter(n=>/^Move token /.test(n.props.accessibilityLabel||'')).length,0);
  }finally{if(tree)await act(()=>tree.unmount());}
});

test('Card material never introduces opponent cards and keeps all hands private to observers', async () => {
  const { TableBoards } = runtime().load(path.resolve(__dirname,'../src/gaming/TableBoards.tsx'));
  for(const key of ['crazy8','hearts','spades']) {
    const state=initialState(key),props=propsFor(key,state);let tree;
    try{
      await act(()=>{tree=create(React.createElement(TableBoards,props));});
      const cards=()=>tree.root.findAllByType('Button').filter(n=>n.props.accessibilityLabel?.startsWith('Play '));
      assert.equal(cards().length,props.table.state.hand.length);
      await act(()=>tree.update(React.createElement(TableBoards,{...props,uid:'observer',table:fixture(key,state,-1)})));
      assert.equal(cards().length,0);
      assert.match(JSON.stringify(tree.toJSON()),/Hands stay private/);
    }finally{if(tree)await act(()=>tree.unmount());}
  }
});

test('Mancala physical stone cap preserves real pit counts and every legal server move', async()=>{
  const { TableBoards }=runtime().load(path.resolve(__dirname,'../src/gaming/TableBoards.tsx'));
  const state=initialState('mancala'),moves=[];state.board[0]=14;
  let tree;const props=propsFor('mancala',state,{onMove:m=>moves.push(m)});
  try{
    await act(()=>{tree=create(React.createElement(TableBoards,props));});
    const pit=tree.root.findByProps({accessibilityLabel:'Pit 1, 14 stones'});
    assert.ok(pit.findAllByType('Text').some(n=>n.props.children===14),'The count stays exact when the stone display reaches its visual cap');
    assert.equal(pit.findAllByType('Ellipse').length,18,'Nine physical stones are displayed without hiding the exact count');
    await click(tree,'Pit 3, 4 stones');
    assert.deepEqual(moves,[{cell:2}]);
    assert.doesNotThrow(()=>applyMove('mancala',state,0,moves[0]));
  }finally{if(tree)await act(()=>tree.unmount());}
});

test('Sea Battle still requires a complete non-overlapping fleet and hides setup from spectators', async()=>{
  const { SeaBoard }=runtime().load(path.resolve(__dirname,'../src/gaming/TableBoards.tsx'));
  const state=initialState('seabattle'),moves=[],props=propsFor('seabattle',state,{onMove:m=>moves.push(m)});let tree;
  try{
    await act(()=>{tree=create(React.createElement(SeaBoard,props));});
    await click(tree,'Place ship A1');
    await click(tree,'Place ship A1');
    assert.match(JSON.stringify(tree.toJSON()),/clear space/);
    for(const row of [3,5,7])await click(tree,`Place ship A${row}`);
    await click(tree,'Lock fleet');
    assert.equal(moves.length,1);assert.equal(moves[0].path.length,11);assert.equal(new Set(moves[0].path).size,11);
    assert.doesNotThrow(()=>applyMove('seabattle',state,0,moves[0]));
    await act(()=>tree.update(React.createElement(SeaBoard,{...props,uid:'observer',table:fixture('seabattle',state,-1)})));
    assert.ok(tree.root.findAllByType('Button').every(n=>n.props.disabled));
    assert.equal(tree.root.findAllByProps({accessibilityLabel:'Lock fleet'}).length,0);
  }finally{if(tree)await act(()=>tree.unmount());}
});
module.exports={runtime,fixture};
