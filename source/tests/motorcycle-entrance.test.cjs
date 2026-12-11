const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const React=require('react'),Renderer=require('react-test-renderer'),ts=require('typescript');
const {resolveEntrance}=require('../src/components/entranceCatalog');
global.IS_REACT_ACT_ENVIRONMENT=true;
function player(reduced=false){
 const motions=[],events={};let removed=0;
 class Value{constructor(v){this.v=v;}setValue(v){this.v=v;}interpolate(o){return o;}}
 const rn={AppState:{currentState:'active',addEventListener:(_,fn)=>{events.app=fn;return {remove(){delete events.app}}}},View:'View',Image:'Image',StyleSheet:{create:x=>x,absoluteFill:{position:'absolute',top:0,right:0,bottom:0,left:0}},useWindowDimensions:()=>({width:390,height:844}),AccessibilityInfo:{isReduceMotionEnabled:async()=>reduced,addEventListener:()=>({remove(){removed++;}})},Easing:{linear:x=>x},Animated:{Value,View:'AnimatedView',timing:(value,config)=>{const m={config,value,start(cb){m.callback=cb;},stop(){m.stopped=true;}};motions.push(m);return m;},loop:x=>x}};
 const filename=path.resolve(__dirname,'../src/components/MotorcycleEntrance.tsx');
 const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function('require','module','exports',code)(id=>id==='./EntranceAtmosphere'?{EntranceAtmosphere:'Atmosphere'}:id==='react-native'?rn:id.endsWith('.png')?id:id==='./entrancePlayback'?require('../src/components/entrancePlayback'):require(id),m,m.exports);
 return{Component:m.exports.MotorcycleEntrance,motions,events,removed:()=>removed};
}
test('normal and blazing SKUs select their own artwork without stealing infernal or other entrances',()=>{
 assert.equal(resolveEntrance('entrance_motorcycle','Motorcycle'),'motorcycle');
 assert.equal(resolveEntrance('entrance_blazing_motorcycle','Blazing Motorcycle'),'blazing_motorcycle');
 assert.equal(resolveEntrance('entrance_infernal_rider','Infernal Bike'),'infernal_rider');
});
test('motorcycle waits for asset, animates natively, completes once and releases listeners',async()=>{
 const p=player();let completed=0,tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(p.Component,{variant:'blazing_motorcycle',onComplete:()=>completed++}));});
 assert.equal(p.motions.length,0);assert.equal(tree.root.findByType('View').props.pointerEvents,'none');
 await Renderer.act(()=>tree.root.findByType('Image').props.onLoad());
 assert.equal(p.motions.length,1);assert.equal(p.motions[0].config.useNativeDriver,true);assert.equal(p.motions[0].config.duration,2100);
 assert.equal(tree.root.findAllByType('AnimatedView').length,7,'one vehicle and six bounded embers');
 await Renderer.act(()=>{p.motions[0].callback({finished:true});p.motions[0].callback({finished:true});});assert.equal(completed,1);
 await Renderer.act(()=>tree.unmount());assert.equal(p.motions[0].stopped,true);assert.equal(p.removed(),1);
});
test('reduced motion preview is static and broken assets complete once instead of wedging the queue',async()=>{
 const p=player(true);let errors=0,completed=0,tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(p.Component,{variant:'motorcycle',compact:true,onComplete:()=>completed++,onError:()=>errors++}));});
 await Renderer.act(()=>tree.root.findByType('Image').props.onLoad());assert.equal(p.motions.length,0);
 assert.deepEqual(tree.root.findByType('AnimatedView').props.style.transform,[]);
 await Renderer.act(()=>{tree.root.findByType('Image').props.onError();tree.root.findByType('Image').props.onError();});
 assert.equal(errors,1);assert.equal(completed,1);await Renderer.act(()=>tree.unmount());
});

test('backgrounding completes a motorcycle entrance once and suppresses late native callbacks',async()=>{
 const p=player();let completed=0,tree;
 await Renderer.act(async()=>{tree=Renderer.create(React.createElement(p.Component,{variant:'blazing_motorcycle',onComplete:()=>completed++}));});
 await Renderer.act(()=>tree.root.findByType('Image').props.onLoad());
 await Renderer.act(()=>p.events.app('background'));assert.equal(completed,1);assert.equal(p.motions[0].stopped,true);
 await Renderer.act(()=>{p.motions[0].callback({finished:true});p.events.app('active')});assert.equal(completed,1);assert.equal(p.motions.length,1);
 await Renderer.act(()=>tree.unmount());assert.equal(p.events.app,undefined);
});
test('motorcycle reports its first actual start and preserves original source proportions',async()=>{
 const p=player();let starts=0,tree;
 try{
  await Renderer.act(async()=>{tree=Renderer.create(React.createElement(p.Component,{variant:'motorcycle',compact:true,loop:true,onStart:()=>starts++}));});
  assert.equal(starts,0);
  await Renderer.act(()=>tree.root.findByType('Image').props.onLoad({nativeEvent:{source:{width:1200,height:400}}}));
  const hero=tree.root.findByType('AnimatedView').props.style;assert.equal(hero.width/hero.height,3);assert.equal(starts,1);
  await Renderer.act(()=>p.events.app('background'));await Renderer.act(()=>p.events.app('active'));assert.equal(starts,1);
 }finally{if(tree)await Renderer.act(()=>tree.unmount())}
});
