const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const hypercarDuration = 8000, watchdogDeadline = hypercarDuration + 250;
function runtime(reduced=false,sovereign=false){
 let clock=0,id=0,tree;const timers=new Map(),frames=new Map(),motions=[],listeners={},values=[];
 class Value{constructor(value){this.value=value;values.push(this)}setValue(value){this.value=value}interpolate(config){return config}}
 const rn={AccessibilityInfo:{isReduceMotionEnabled:async()=>reduced,addEventListener:(_,fn)=>{listeners.motion=fn;return {remove(){delete listeners.motion}}}},AppState:{currentState:'active',addEventListener:(_,fn)=>{listeners.app=fn;return {remove(){delete listeners.app}}}},Animated:{Value,View:'AnimatedView',timing:(value,config)=>{const animation={value,config,start(fn){animation.callback=fn},stop(){animation.stopped=true}};motions.push(animation);return animation},loop:x=>x},Easing:{linear:x=>x},Image:'Image',View:'View',StyleSheet:{create:x=>x,absoluteFill:{position:'absolute',inset:0}},useWindowDimensions:()=>({width:390,height:844})};
 const file=path.join(__dirname,sovereign?'../src/components/SovereignEntrance.tsx':'../src/components/AnimatedEntranceSequence.tsx'),m={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const req=id=>id==='./VehicleEntrance'?{VehicleEntrance:'VehicleEntrance'}:id==='./vehicleEntranceTextures'?{VEHICLE_ART:{}}:id==='./vehicleEntranceMotion'?require('../src/components/vehicleEntranceMotion'):id==='./EntranceAtmosphere'?{EntranceAtmosphere:'Atmosphere'}:id==='./SovereignArtwork'?{SovereignCrest:'Crest',sovereign:{gold:'#fc0',amethyst:'#daf',ivory:'#ffe'}}:id==='react-native'?rn:id==='./SovereignEntrance'?{SovereignEntrance:'Sovereign'}:id==='./MotorcycleEntrance'?{MotorcycleEntrance:'Motorcycle'}:id==='./entrancePlayback'?require('../src/components/entrancePlayback'):id.endsWith('.png')?id:require(id);
 new Function('module','exports','require','setTimeout','clearTimeout','requestAnimationFrame','cancelAnimationFrame','Date',code)(m,m.exports,req,(fn,ms)=>{const key=++id;timers.set(key,{fn,time:clock+ms});return key},key=>timers.delete(key),fn=>{const key=++id;frames.set(key,fn);return key},key=>frames.delete(key),{now:()=>clock});
 const api={motions,frames,timers,listeners,values,get tree(){return tree},async mount(props={}){await act(async()=>{tree=create(React.createElement((sovereign?m.exports.SovereignEntrance:m.exports.AnimatedEntranceSequence),{variant:'hypercar',...props}))})},async update(props){await act(async()=>tree.update(React.createElement((sovereign?m.exports.SovereignEntrance:m.exports.AnimatedEntranceSequence),{variant:'hypercar',...props})))},async load(){await act(()=>tree.root.findByType(sovereign?'Crest':'Image').props.onLoad())},async frame(at){clock=at;const next=frames.entries().next().value;if(next){frames.delete(next[0]);await act(()=>next[1](clock))}},async time(at){clock=at;const due=[...timers.entries()].filter(([,v])=>v.time<=clock);for(const [key,timer]of due){if(timers.delete(key))await act(()=>timer.fn())}},async close(){await act(()=>tree.unmount())}};
 return api;
}
test('atlas waits for load, updates locally, and watchdog completes once if animation frames stop',async()=>{
 const h=runtime();let completed=0;try{await h.mount({onComplete:()=>completed++});assert.equal(h.frames.size,0);await h.load();assert.equal(h.motions.length,1);assert.equal(h.motions[0].config.useNativeDriver,true);assert.equal(h.motions[0].config.isInteraction,false);await h.frame(0);await h.frame(1000);assert.equal(h.frames.size,1);await h.time(watchdogDeadline-1);assert.equal(completed,0);await h.time(watchdogDeadline);assert.equal(completed,1);assert.equal(h.frames.size,0);assert.equal(h.motions[0].stopped,true);await h.time(10000);assert.equal(completed,1)}finally{await h.close()}
});
test('repeated artwork errors cannot advance the entrance queue more than once',async()=>{
 const h=runtime();let errors=0,completed=0;try{await h.mount({onComplete:()=>completed++,onError:()=>errors++});const fail=h.tree.root.findByType('Image').props.onError;await act(()=>{fail();fail()});await h.time(12000);assert.equal(errors,1);assert.equal(completed,1);assert.equal(h.frames.size,0)}finally{await h.close()}
});
test('reduced-motion previews are static with no animation frame loop',async()=>{
 const h=runtime(true);try{await h.mount({compact:true,loop:true});await h.load();assert.equal(h.frames.size,0);assert.equal(h.motions.length,0);assert.equal(h.values[0].value,.5);assert.equal(h.timers.size,0);const image=h.tree.root.findByType('Image');assert.equal(Math.abs(image.props.style.left),0);assert.ok(Math.abs(image.props.style.top+(2+require('../src/components/entrancePlayback').entranceContentRect('hypercar').y)*image.props.style.height/4)<1e-9,'static atlas preview uses the middle frame and retains its content crop')}finally{await h.close()}
});
test('reduced-motion room entrance completes on its deadline without frame rendering',async()=>{
 const h=runtime(true);let completed=0;try{await h.mount({onComplete:()=>completed++});await h.load();await h.time(hypercarDuration-1);assert.equal(completed,0);await h.time(hypercarDuration);assert.equal(completed,1);assert.equal(h.frames.size,0)}finally{await h.close()}
});
test('minimizing ends an ephemeral room entrance and never replays it on return',async()=>{
 const h=runtime();let completed=0;try{await h.mount({onComplete:()=>completed++});await h.load();await act(()=>h.listeners.app('background'));assert.equal(completed,1);assert.equal(h.frames.size,0);await act(()=>h.listeners.app('active'));assert.equal(h.motions.length,1);assert.equal(completed,1)}finally{await h.close()}
 assert.equal(h.listeners.app,undefined);assert.equal(h.listeners.motion,undefined);
});
test('store preview pauses in background and resumes only while visible',async()=>{
 const h=runtime();let completed=0;try{await h.mount({compact:true,loop:true,onComplete:()=>completed++});await h.load();await act(()=>h.listeners.app('background'));assert.equal(h.frames.size,0);assert.equal(completed,0);await act(()=>h.listeners.app('active'));assert.equal(h.frames.size,1);assert.equal(h.motions.length,2)}finally{await h.close()}
 assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test('changing layout preserves the original deadline and latest completion callback',async()=>{
 const h=runtime();let first=0,last=0;try{await h.mount({onComplete:()=>first++});await h.load();await h.frame(1000);await h.update({onComplete:()=>last++});await act(()=>h.tree.root.findAllByType('View').find(v=>v.props.onLayout).props.onLayout({nativeEvent:{layout:{width:320}}}));assert.equal(h.motions.at(-1).config.duration,hypercarDuration-1000);await h.time(watchdogDeadline);assert.equal(first,0);assert.equal(last,1)}finally{await h.close()}
});

test('sovereign native completion fallback is bounded and background never replays it',async()=>{
 const h=runtime(false,true);let completed=0;try{await h.mount({onComplete:()=>completed++});await h.load();assert.equal(h.motions[0].config.useNativeDriver,true);await h.time(4350);assert.equal(completed,1);await act(()=>h.motions[0].callback({finished:true}));assert.equal(completed,1);await act(()=>h.listeners.app('background'));await act(()=>h.listeners.app('active'));assert.equal(h.motions.length,1)}finally{await h.close()}
});
for(const sovereign of [false,true])test(`${sovereign?'sovereign':'atlas'} reports playback start once after loading, never on preview resume`,async()=>{
 const h=runtime(false,sovereign);let starts=0;
 try{
  await h.mount({compact:true,loop:true,onStart:()=>starts++});assert.equal(starts,0);
  await h.load();assert.equal(starts,1);
  await h.update({compact:true,loop:true,onStart:()=>starts++});
  await act(()=>h.listeners.app('background'));await act(()=>h.listeners.app('active'));assert.equal(starts,1);
 }finally{await h.close()}
});
test('an unavailable atlas fails without reporting that the arrival began',async()=>{
 const h=runtime();let starts=0,ends=0;
 try{await h.mount({onStart:()=>starts++,onComplete:()=>ends++});await h.time(10000);assert.equal(starts,0);assert.equal(ends,1)}finally{await h.close()}
});

test('cinematic hero shares one native camera clock with faster atlas frames and no legacy atmosphere', async () => {
  const h = runtime();
  let starts = 0, ends = 0;
  try {
    await h.mount({ variant: 'phoenix_rebirth', cinematic: true, onStart: () => starts++, onComplete: () => ends++ });
    assert.equal(starts, 0);
    await h.load();
    assert.equal(starts, 1);
    assert.equal(h.tree.root.findAllByType('Atmosphere').length, 0);
    assert.equal(h.motions[0].config.duration, 8000);
    const hero = () => h.tree.root.findByType('AnimatedView').props.style;
    const track = hero().transform;
    await h.frame(0);
    await h.frame(100);
    assert.ok(h.tree.root.findByType('Image').props.style.transform[0].translateX < 0);
    await h.frame(4000);
    assert.equal(track, hero().transform);
    assert.equal(h.motions.length, 1);
    await act(() => h.listeners.motion(true));
    assert.equal(h.frames.size, 0);
    assert.deepEqual(hero().transform, []);
    await h.time(7999);
    assert.equal(ends, 0);
    await h.time(8000);
    assert.equal(ends, 1);
    assert.equal(starts, 1);
  } finally { await h.close(); }
});

test('cinematic loading failures still emit exactly one error and advance the queue only once', async () => {
  const h = runtime();
  let errors = 0, starts = 0, ends = 0;
  try {
    await h.mount({ variant: 'galaxy_portal', cinematic: true, onStart: () => starts++,
      onComplete: () => ends++, onError: () => errors++ });
    const fail = h.tree.root.findByType('Image').props.onError;
    await act(() => { fail(); fail(); });
    await h.time(12000);
    assert.deepEqual([errors, starts, ends], [1, 0, 1]);
  } finally { await h.close(); }
});

test('private jet contains the tip crossing the first cell seam without displacing its neighbour', async () => {
  const h = runtime();
  try {
    await h.mount({ variant: 'private_jet', cinematic: true });
    await h.load();
    const clip = () => h.tree.root.findByType('Image').parent.props.style;
    const width = h.tree.root.findByType('AnimatedView').props.style.width;
    await h.frame(0);
    const extension = clip().width - width;
    assert.ok(extension > 0);
    await h.frame(85);
    assert.ok(Math.abs(clip().left - extension) < 1e-6);
    assert.ok(Math.abs(clip().left + h.tree.root.findByType('Image').props.style.transform[0].translateX + width) < 1e-6);
    await h.frame(160);
    assert.equal(clip().left, 0);
    assert.equal(clip().width, width);
  } finally { await h.close(); }
});
