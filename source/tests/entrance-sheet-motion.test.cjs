const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const {act, create} = require('react-test-renderer');
const playback = require('../src/components/entrancePlayback');
const {cinematicFrameAt, cinematicMotion, entranceDurationMs, entranceContentRect} = playback;
const source = fs.readFileSync(path.join(__dirname, '../src/components/AnimatedEntranceSequence.tsx'), 'utf8');
const sprites = [...source.matchAll(/(\w+): \{ format: 'atlas'/g)].map(m => m[1]);
global.IS_REACT_ACT_ENVIRONMENT = true;

// Native and web interpolation both choose the first matching interval.
function at(track, phase) {
  const {inputRange, outputRange} = track;
  let i = 1;
  while (i < inputRange.length - 1 && inputRange[i] < phase) i++;
  const f = (phase - inputRange[i-1]) / (inputRange[i] - inputRange[i-1]);
  return outputRange[i-1] + f * (outputRange[i] - outputRange[i-1]);
}

test('each sheet stays on whole drawings at 60 and 120 Hz, including wingbeat wraps and one-way reveals', () => {
  assert.ok(sprites.length >= 16);
  for (const key of sprites) {
    const {sheet} = cinematicMotion(key, 335, 170, 1);
    const track = {inputRange: sheet.inputRange, outputRange: sheet.frames};
    const duration = entranceDurationMs(key);
    for (let i=1; i<sheet.inputRange.length; i++) {
      const dt = sheet.inputRange[i] - sheet.inputRange[i-1];
      assert.ok(dt >= 0);
      if (dt) assert.equal(sheet.frames[i], sheet.frames[i-1], key);
    }
    for (let frame=0; frame<=duration*120/1000; frame++) {
      const ms = frame*1000/120;
      const actual = at(track, ms/duration);
      assert.equal(actual, cinematicFrameAt(key, ms+1e-6, duration, 16), key);
    }
    assert.equal(at(track,1), 15);
  }
});

test('the lens eases through the approach, pose and departure on both banner and room aspect ratios', () => {
  for (const key of sprites) {
    for (const [width,height] of [[115,68], [390,234], [612,124], [300,410]]) {
      const ratio = 1 / entranceContentRect(key).height;
      const {scale,inputRange} = cinematicMotion(key,width,height,ratio);
      for (let i=1; i<scale.length; i++) {
        const t = inputRange[i];
        if (t < .16 || t > .84) continue;
        const ms = (t - inputRange[i-1])*entranceDurationMs(key);
        const zoomPerRefresh = Math.abs(scale[i]-scale[i-1]) * (1000/60) / ms;
        assert.ok(zoomPerRefresh < .008, key + ' at ' + t);
      }
    }
  }
});

const js = ts.transpileModule(source, {compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
}}).outputText;

async function mount(t, variant) {
  let tree, done = 0, started = 0, change;
  const animations = [];
  class Value {
    setValue() {}
    interpolate(config) {return {...config, clock:this};}
  }
  const rn = {
    AppState:{currentState:'active',addEventListener:()=>({remove(){}})},
    AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:(_,fn)=>{change=fn;return {remove(){}};}},
    Animated:{Value, View:'Camera', Image:'Sheet',
      timing(value,config) {
        const motion = {value, config, start(callback){this.complete=callback;}, stop(){}};
        animations.push(motion);
        return motion;
      }},
    StyleSheet:{create:x=>x}, View:'View', Image:'Image', Easing:{linear:x=>x},
    useWindowDimensions:()=>({width:390,height:844}),
  };
  const out = {};
  const deps = {
    'react-native':rn, './entrancePlayback':playback,
    './vehicleEntranceTextures':{VEHICLE_ART:{}},
    './vehicleEntranceMotion':require('../src/components/vehicleEntranceMotion'),
    './EntranceAtmosphere':{PalaceVignette:'Palace'},
  };
  const req = id => deps[id] ?? (id.startsWith('react') ? require(id) : {});
  new Function('exports','require','requestAnimationFrame','cancelAnimationFrame',js)(
    out, req, ()=>assert.fail('native sheet must not poll JS for frames'), ()=>{});
  await act(async () => {tree = create(React.createElement(out.AnimatedEntranceSequence, {
    variant, cinematic:true, onStart:()=>{started++;}, onComplete:()=>{done++;},
  }));});
  t.after(async()=>{await act(()=>tree.unmount());});
  await act(()=>tree.root.findByType('Sheet').props.onLoad());
  assert.equal(animations.length,1);
  assert.equal(animations[0].config.useNativeDriver,true);
  assert.equal(animations[0].config.isInteraction,false);
  assert.equal(started,1);
  return {tree, motion:animations[0], done:()=>done, reduce:()=>change(true)};
}

test('a single loaded bitmap, shared camera clock, and one completion even if playback reports twice',async t=>{
  const h=await mount(t,'phoenix_rebirth');
  const img=h.tree.root.findByType('Sheet');
  assert.equal(img.props.style.transform[0].translateX.clock,h.motion.value);
  const camera=h.tree.root.findAllByType('Camera')[0];
  assert.equal(camera.props.style.transform[0].translateX.clock,h.motion.value);
  await act(()=>{h.motion.complete({finished:true});h.motion.complete({finished:true});});
  assert.equal(h.done(),1);
});

test('the private jet clips a six-pixel nose overhang without moving the plane or showing the adjacent drawing',async t=>{
  const h=await mount(t,'private_jet');
  const img=h.tree.root.findByType('Sheet');
  const [camera,left,right]=h.tree.root.findAllByType('Camera').map(v=>v.props.style);
  const width=camera.width;
  const seam=width*.022;
  for(let i=0;i<96;i++){
    const phase=(i+.5)/96, col=i%4;
    const x=at(left.transform[0].translateX,phase);
    const y=x+at(right.transform[0].translateX,phase);
    const imageLeft=y+at(img.props.style.transform[0].translateX,phase);
    assert.ok(Math.abs(imageLeft+col*width)<1e-6);
    assert.ok(Math.abs(Math.max(x,y)-(col===1?seam:0))<1e-6);
    assert.ok(Math.abs(Math.min(x+left.width,y+right.width)-width-(col===0?seam:0))<1e-6);
  }
  await act(()=>h.reduce());
  const still=h.tree.root.findByType('Sheet').props.style;
  assert.equal(Math.abs(still.transform[0].translateX),0);
  assert.equal(h.tree.root.findAllByType('Camera').length,3);
  assert.deepEqual(h.tree.root.findAllByType('Camera')[0].props.style.transform,[]);
  assert.equal(h.done(),0);
});

test('the clipped native drawings keep their registered features fixed when a row changes', async t => {
  // Deltas measured on the original 1254 px sheets. The pin is applied
  // *after* clipping so a flying subject can never drag a neighbour with it.
  for (const [variant,cycles,dx,dy] of [
    ['infernal_rider',6,-15.5,-24.5], ['private_jet',6,-17.5,-18.5],
    ['dragon_rider',8,-3.5,-16.5], ['heavenly_pegasus',6,.5,-33.5],
    ['phoenix_rebirth',6,-6.5,-18.5], ['storm_titan',5,-1.5,-6.5],
    ['thunder_hypercar',6,3.5,3.5], ['star_cruiser',6,-3.5,-.5], ['hypercar',5,.5,-.5],
  ]) {
    const h = await mount(t,variant);
    const {transform,width} = h.tree.root.findAllByType('Camera')[0].props.style;
    const px = width / 313.5;
    const x = transform[4].translateX, y = transform[5].translateY;
    assert.equal(x.clock,h.motion.value);
    assert.equal(y.clock,h.motion.value);
    const before = 15.5 / (16*cycles), after = 16.5 / (16*cycles);
    assert.ok(Math.abs((at(x,after)-at(x,before))/px-dx) < 1e-5, variant);
    assert.ok(Math.abs((at(y,after)-at(y,before))/px-dy) < 1e-5, variant);
  }
});

test('the new throne emerges once, unfolds its wings, and holds its crown for the finish', () => {
  const ms = entranceDurationMs('celestial_sovereign');
  const cell = t => cinematicFrameAt('celestial_sovereign',t*ms,ms,16);
  assert.deepEqual([.0,.13,.30,.50,.75,.93].map(cell),[0,3,7,11,15,15]);
});
