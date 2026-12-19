const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const {act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;

test('Illuminated scenes run one clock and never paint over a custom photo or reduced motion',async()=>{
  let reduced=false, duration;
  const phase={ interpolate({inputRange,outputRange}) {
    assert.equal(inputRange.length,outputRange.length);
    assert.ok(inputRange.every((x,i)=>x>=0&&x<=1&&(!i||inputRange[i-1]<x)));
    return 0;
  }};
  const mocks={
    'react-native':{Animated:{View:'Light'},StyleSheet:{absoluteFill:{}},View:'Background'},
    'react-native-svg':{__esModule:true,default:'Svg',Path:'Path'},
    '../components/AvatarFrame':{useFrameClock(ms){duration=ms;return ms&&!reduced?phase:null}},
    './roomThemes':{getRoomThemeKey:k=>k,getBuiltinThemeFromUrl:()=>null}
  };
  const compiled=ts.transpileModule(fs.readFileSync('src/room/RoomAmbience.tsx','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const out={};
  new Function('require','exports',compiled)(name=>mocks[name]||require(name),out);
  const scene=(themeKey,backgroundUrl,dense)=>React.createElement(out.RoomAmbience,{themeKey,backgroundUrl,dense});
  let tree;
  await act(()=>{tree=create(scene('lantern'))});
  assert.equal(duration,15000);
  assert.equal(tree.root.findAllByType('Light').length,7);
  assert.equal(tree.root.findByType('Background').props.pointerEvents,'none');
  for (const key of ["pavilion", "peachfm", "slipstream"]) {
    await act(() => tree.update(scene(key, null, false)));
    assert.equal(tree.root.findAllByType("Light").length, 7);
    await act(() => tree.update(scene(key, null, true)));
    assert.equal(tree.root.findAllByType("Light").length, 10);
    assert.equal(duration, 15000);
  }
  await act(()=>tree.update(scene('lantern','https://example.test/portrait')));
  assert.equal(tree.toJSON(),null);
  assert.equal(duration,0);
  await act(()=>tree.update(scene('midnight')));
  assert.equal(duration,0);
  reduced=true;
  await act(()=>tree.update(scene('skyloft')));
  assert.equal(tree.toJSON(),null);
  await act(()=>tree.unmount());
});
