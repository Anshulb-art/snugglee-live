const {test}=require('node:test'),assert=require('node:assert/strict');
const {entranceTravel,entrancePalette}=require('../src/components/entrancePlayback');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;

test('arrivals settle at centre for over half their four-second duration',()=>{
 for(const width of [170,320,691])for(const compact of [true,false]){
  const route=entranceTravel(width,compact);
  const holds=route.outputRange.flatMap((v,i)=>v===0&&route.outputRange[i+1]===0?[route.inputRange[i+1]-route.inputRange[i]]:[]);
  assert.ok(holds.some(hold=>hold>=.55),'the hero must remain recognisable rather than sliding constantly');
  assert.ok(route.inputRange.every((v,i)=>i===0||v>route.inputRange[i-1]));
  assert.ok(route.outputRange.every(value=>Number.isFinite(value)&&Math.abs(value)<=width));
  if(compact)assert.ok(route.outputRange.every(value=>Math.abs(value)<=14),'small previews keep the hero visible throughout');
 }
 assert.ok(entranceTravel(320,false,true).outputRange.every(value=>value===0),'portrait arrivals stay centred');
 assert.ok(entranceTravel(NaN).outputRange.every(Number.isFinite));
});
test('light colours follow the artwork family and unknown variants use the royal fallback',()=>{
 assert.deepEqual(entrancePalette('storm_titan'),entrancePalette('hypercar'));
 assert.notDeepEqual(entrancePalette('blazing_motorcycle'),entrancePalette('storm_titan'));
 assert.deepEqual(entrancePalette('unlisted'),entrancePalette('sovereign_gate'));
});
test('shared light planes are transparent, static for reduced motion and reuse their animation graph',async()=>{
 const module={exports:{}};let interpolations=0;
 const phase={interpolate:config=>{interpolations++;return config}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/EntranceAtmosphere.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const mocks={'react-native':{Animated:{View:'AnimatedView'},StyleSheet:{absoluteFill:{position:'absolute',inset:0}}},'react-native-svg':{__esModule:true,default:'Svg',Defs:'Defs',LinearGradient:'Gradient',Path:'Path',Stop:'Stop'},'./entrancePlayback':require('../src/components/entrancePlayback')};
 new Function('module','exports','require',code)(module,module.exports,id=>mocks[id]??require(id));
 let tree;
 try{
  await act(()=>{tree=create(React.createElement(module.exports.EntranceAtmosphere,{phase,variant:'storm_titan',visible:false,reducedMotion:false}))});
  assert.equal(tree.root.findByType('AnimatedView').props.style[1].opacity,0);
  await act(()=>tree.update(React.createElement(module.exports.EntranceAtmosphere,{phase,variant:'storm_titan',visible:true,reducedMotion:true})));
  const root=tree.root.findByType('AnimatedView');assert.deepEqual(root.props.style[1].transform,[]);assert.equal(root.props.pointerEvents,'none');assert.equal(interpolations,2);
  assert.equal(tree.root.findAllByType('Path').length,2,'a bounded light scene without an emitter');
  assert.equal(tree.root.findAllByType('Circle').length,0);assert.equal(tree.root.findAllByType('Ellipse').length,0);
 }finally{if(tree)await act(()=>tree.unmount())}
});
