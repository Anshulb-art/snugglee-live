const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
const {fitEntranceArtwork,atlasFrameAspectRatio}=require('../src/components/entrancePlayback');
global.IS_REACT_ACT_ENVIRONMENT=true;

test('complete entrance and its vertical motion fit small mic stages and preview cards',()=>{
 for(const [width,height] of [[320,220],[390,230],[691,230],[150,170],[720,180]])for(const ratio of [.5,1,1.5,2]){
  const fit=fitEntranceArtwork(width,height,ratio,width<200);
  assert.ok(fit.width*fit.maxScale <= width,`${width}x${height}, aspect ${ratio}: horizontal clipping`);
  assert.ok(fit.height*fit.maxScale+fit.travelY*2 <= height,`${width}x${height}, aspect ${ratio}: vertical clipping`);
  assert.ok(Math.abs(fit.width/fit.height-ratio)<1e-9,'authored aspect is preserved');
 }
});
test('non-square atlas cells use their own aspect, with safe metadata fallback',()=>{
 assert.equal(atlasFrameAspectRatio(2048,1024,4,4),2);
 assert.equal(atlasFrameAspectRatio(2048,1024,8,2),.5);
 for(const args of [[undefined,1024,4,4],[1024,0,4,4],[1024,1024,0,4]])assert.equal(atlasFrameAspectRatio(...args),1);
});
function load(file,mocks){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require',code)(module,module.exports,id=>Object.hasOwn(mocks,id)?mocks[id]:require(id));
 return module.exports;
}
test('atlas renderer measures parent height, preserves image aspect, and has no added oval base',async()=>{
 class Value{setValue(){}interpolate(config){return config}}
 const listeners=[];const motion={start(){},stop(){}};
 const rn={View:'View',Image:'Image',StyleSheet:{create:x=>x,absoluteFill:{position:'absolute',inset:0}},Animated:{Value,View:'AnimatedView',timing:()=>motion,loop:x=>x},AccessibilityInfo:{isReduceMotionEnabled:async()=>true,addEventListener:()=>({remove(){}})},AppState:{currentState:'active',addEventListener:(_,fn)=>{listeners.push(fn);return {remove(){}}}},useWindowDimensions:()=>({width:691,height:1536}),Easing:{linear:x=>x}};
 const module=load('AnimatedEntranceSequence.tsx',{'./EntranceAtmosphere':{EntranceAtmosphere:'Atmosphere'},'react-native':rn,'./SovereignEntrance':{SovereignEntrance:'Sovereign'},'./MotorcycleEntrance':{MotorcycleEntrance:'Motorcycle'},'./VehicleEntrance':{VehicleEntrance:'VehicleEntrance'},'./vehicleEntranceTextures':{VEHICLE_ART:{}},'./vehicleEntranceMotion':require('../src/components/vehicleEntranceMotion'),'./entrancePlayback':require('../src/components/entrancePlayback'),...Object.fromEntries([...fs.readFileSync(path.join(__dirname,'../src/components/AnimatedEntranceSequence.tsx'),'utf8').matchAll(/require\('([^']+\.png)'\)/g)].map(x=>[x[1],x[1]]))});
 let tree;
 try{
  await act(async()=>{tree=create(React.createElement(module.AnimatedEntranceSequence,{variant:'storm_titan',loop:true}))});
  const root=tree.root.findAllByType('View').find(x=>x.props.onLayout);
  await act(()=>root.props.onLayout({nativeEvent:{layout:{width:691,height:230}}}));
  await act(()=>tree.root.findByType('Image').props.onLoad({nativeEvent:{source:{width:1024,height:2048}}}));
  const sprite=tree.root.findByType('AnimatedView');
  assert.equal(tree.root.findAllByType('AnimatedView').length,1,'the unrelated double oval must not be painted below the asset');
  assert.ok(sprite.props.style.height*1.06+16<=230);
  assert.equal(sprite.props.style.width/sprite.props.style.height,.5);
  const image=tree.root.findByType('Image');
  assert.equal(image.props.style.width/image.props.style.height,.5,'atlas bitmap must not be stretched to a square');
  await act(()=>root.props.onLayout({nativeEvent:{layout:{width:691,height:150}}}));
  assert.ok(tree.root.findByType('AnimatedView').props.style.height*1.06+12<=150,'height-only layout changes refit the sprite');
 }finally{if(tree)await act(()=>tree.unmount())}
});
test('frame and portrait keep equal axes in profile and compact seat sizes',async()=>{
 const Context=React.createContext(null);
 class Value{stopAnimation(){}setValue(){}interpolate(x){return x}}
 const rn={AppState:{currentState:'active',addEventListener:()=>({remove(){}})},View:'View',Image:'Image',StyleSheet:{absoluteFill:{position:'absolute',inset:0}},Animated:{Value,View:'AnimatedView'},AccessibilityInfo:{isReduceMotionEnabled:async()=>true,addEventListener:()=>({remove(){}})}};
 const module=load('AvatarFrame.tsx',{'react-native':rn,'./AvatarDecorationContext':{AvatarDecorationContext:Context},'./SovereignArtwork':{SOVEREIGN_FRAME:'sovereign'},'./JewelFrameArt':{jewelFrame:()=>undefined},'./PremiumFrameArt':{PremiumFrameArt:'FrameArt'},'./NobilityArt':{NobilityFrame:'NobilityFrame'},'./nobilityRanks':require('../src/components/nobilityRanks'),'./milestoneFrameLayout':require('../src/components/milestoneFrameLayout'),'../../assets/badges/snugglee-milestone-frames-v1.png':'milestones'});
 const Portrait=()=>{const size=React.useContext(Context);return React.createElement('Portrait',{style:{width:size,height:size,borderRadius:size/2}})};
 assert.equal(module.resolveFrameVariant('amethyst_halo'),'amethyst');
 assert.equal(module.resolveFrameVariant('membership_aristocracy_3_frame'),'nobility3');
 assert.equal(module.resolveFrameVariant('membership_vip_3_frame'),'tier3');
 for(const size of [44,68,104])for(const variant of ['amethyst','sovereign','level20','nobility3']){
  let tree;try{
   await act(async()=>{tree=create(React.createElement(module.AnimatedSeatFrame,{size,variant},React.createElement(Portrait)))});
   const frame=tree.root.findAllByType('View')[0].props.style;
   const portrait=tree.root.findByType('Portrait').props.style;
   assert.equal(frame.width,frame.height);assert.equal(frame.aspectRatio,1);assert.equal(frame.flexShrink,0);
   assert.equal(portrait.width,portrait.height);assert.equal(portrait.borderRadius,portrait.width/2);
   assert.ok(portrait.width<frame.width,'portrait fits the transparent opening');
   if(variant==='nobility3'){
    const frameArt=tree.root.findByType('NobilityFrame');
    assert.equal(frameArt.props.tier,3);assert.equal(frameArt.props.size,frame.width);
    assert.ok(Math.abs(portrait.width/frame.width-.738)<.0001);
   }
   if(variant==='level20'){
    const layout=require('../src/components/milestoneFrameLayout').milestoneFrameLayout(variant,size+24);
    const bitmap=tree.root.findByType('Image').props.style;
    let containerNode=tree.root.findByType('Portrait').parent;
    while(containerNode&&!containerNode.props.style)containerNode=containerNode.parent;
    const container=containerNode.props.style;
    assert.equal(bitmap.width,layout.sheet.width);assert.equal(bitmap.height,layout.sheet.height);
    assert.equal(container.left,layout.portrait.left);assert.equal(container.top,layout.portrait.top);
    assert.equal(portrait.width,layout.portrait.diameter);
   }
  }finally{if(tree)await act(()=>tree.unmount())}
 }
});
