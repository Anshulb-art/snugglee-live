const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { decodeRgbaPng } = require('./helpers/png-rgba.cjs');
const { entranceContentRect, sanitizeEntranceContentRect, entranceContentAspectRatio, atlasCropLayout, fitEntranceArtwork } = require('../src/components/entrancePlayback');
global.IS_REACT_ACT_ENVIRONMENT = true;
const vehicles = { hypercar: 'hypercar-v3.png', royal_limo: 'limo-v3.png', thunder_hypercar: 'thunder-v3.png', private_jet: 'jet-v2.png', star_cruiser: 'cruiser-v3.png', royal_yacht: 'royal_yacht-v6.png' };

test('vehicle padding bounds retain all strong original pixels in all sixteen frames', () => {
  for (const [variant, file] of Object.entries(vehicles)) {
    const crop = entranceContentRect(variant), { width, height, pixels } = decodeRgbaPng(fs.readFileSync(path.join(__dirname, '../assets/entrances/atlases', file)));
    const seen = new Set(); let strongestTrimmed = 0;
    for (let y = 0; y < height; y++) {
      const cellY = (y + .5) / (height / 4), localY = cellY % 1;
      for (let x = 0; x < width; x++) {
        const alpha = pixels[(y * width + x) * 4 + 3];
        if (alpha >= 8) seen.add(Math.floor(cellY) * 4 + Math.floor((x + .5) / (width / 4)));
        if (localY < crop.y || localY > crop.y + crop.height) strongestTrimmed = Math.max(strongestTrimmed, alpha);
      }
    }
    assert.equal(seen.size, 16, `${variant}: each authored frame contains a hero`);
    assert.ok(strongestTrimmed <= 2, `${variant}: only alpha <=2/255 residue may be trimmed; got ${strongestTrimmed}`);
    assert.equal(crop.x, 0); assert.equal(crop.width, 1, 'horizontal trails are retained');
  }
});

test('cropped viewport fits small and large stages while preserving source pixel aspect', () => {
  for (const variant of Object.keys(vehicles)) for (const aspect of [.5, 1, 2]) for (const [width, height] of [[112,112], [170,170], [320,182], [691,182]]) {
    const crop = entranceContentRect(variant), ratio = entranceContentAspectRatio(aspect, crop);
    const fit = fitEntranceArtwork(width, height, ratio, width < 200);
    assert.ok(fit.width * fit.maxScale <= width); assert.ok(fit.height * fit.maxScale + 2 * fit.travelY <= height);
    assert.ok(Math.abs(fit.width / fit.height - ratio) < 1e-9);
    for (let index = 0; index < 16; index++) {
      const bitmap = atlasCropLayout(fit.width, fit.height, 4, 4, index, crop);
      assert.ok(Math.abs(bitmap.width / bitmap.height - aspect) < 1e-9, 'source atlas is uniformly scaled');
      assert.ok(Math.abs(-bitmap.left / (bitmap.width / 4) - index % 4 - crop.x) < 1e-9);
      assert.ok(Math.abs(-bitmap.top / (bitmap.height / 4) - Math.floor(index / 4) - crop.y) < 1e-9);
    }
  }
  assert.ok(fitEntranceArtwork(320,182,entranceContentAspectRatio(1,entranceContentRect('hypercar'))).width > 290, 'visible car uses available room width');
});

test('unknown entrances keep full artwork and malformed crop/atlas inputs are safe', () => {
  const full = { x:0, y:0, width:1, height:1 };
  for (const variant of ['storm_titan','dragon_rider','celestial_sovereign','unknown','constructor','__proto__']) assert.deepEqual(entranceContentRect(variant),full);
  for (const rect of [null, undefined, {}, {x:0,y:NaN,width:1,height:1}, {x:-.1,y:0,width:1,height:1}, {x:0,y:0,width:0,height:1}, {x:0,y:.5,width:1,height:.6}]) assert.deepEqual(sanitizeEntranceContentRect(rect),full);
  assert.deepEqual(atlasCropLayout(NaN,Infinity,0,-2,NaN,null),{width:1,height:1,left:-0,top:-0});
  assert.equal(entranceContentAspectRatio(NaN,null),1);
});

test('collection poster uses the same content viewport and source aspect as live playback', async () => {
  const file = path.join(__dirname,'../src/components/CosmeticPreview.tsx'), module = {exports:{}};
  const code = ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  function NativeImage(props) { return React.createElement('Image',props); }
  NativeImage.resolveAssetSource = () => ({width:1254,height:1254});
  const mocks = {'expo-linear-gradient':{LinearGradient:'Scene'},'react-native':{Image:NativeImage,View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:x=>x}},'./AnimatedEntranceSequence':{ENTRANCE_ASSETS:{hypercar:{format:'atlas',source:'original.png',columns:4,rows:4,frameCount:16,fps:24}}},'./entranceCatalog':{resolveEntrance:()=> 'hypercar'},'./entrancePlayback':require('../src/components/entrancePlayback')};
  new Function('module','exports','require',code)(module,module.exports,id=>mocks[id]??(id==='react'||id==='react/jsx-runtime'?require(id):{}));
  let tree;try{
    await act(()=>{tree=create(React.createElement(module.exports.CosmeticPreview,{item:{sku:'entrance_hypercar',name:'Neon Hypercar',type:'entrance'},thumbnail:true,artworkOnly:true}))});
    const image=tree.root.findByType('Image'),clip=image.parent.parent;
    assert.equal(clip.type,'View');assert.equal(clip.props.style.overflow,'hidden');
    assert.equal(tree.root.findAllByType('Scene').length,0,'transparent posters have no painted backdrop');
    assert.equal(clip.props.style.width,112);assert.ok(Math.abs(clip.props.style.height-112*.49)<1e-9);
    assert.ok(Math.abs(image.props.style.width/image.props.style.height-1)<1e-9,'original square atlas stays square');
    assert.deepEqual(image.props.style,{position:'absolute',...atlasCropLayout(clip.props.style.width,clip.props.style.height,4,4,8,entranceContentRect('hypercar'))});
  }finally{if(tree)await act(()=>tree.unmount())}
});

test('mounted atlas player clips padding, keeps a full-scale source and refits both room widths', async () => {
  const file = path.join(__dirname,'../src/components/AnimatedEntranceSequence.tsx'), module = {exports:{}};
  const code = ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  class Value { setValue() {} interpolate(config) { return config; } }
  const rn = { View:'View', Image:'Image', StyleSheet:{create:x=>x,absoluteFill:{}}, Animated:{Value,View:'AnimatedView'},
    AccessibilityInfo:{isReduceMotionEnabled:async()=>true,addEventListener:()=>({remove(){}})}, AppState:{currentState:'active',addEventListener:()=>({remove(){}})},
    useWindowDimensions:()=>({width:390,height:844}), Easing:{linear:x=>x} };
  const mocks = {'react-native':rn,'./EntranceAtmosphere':{EntranceAtmosphere:'Atmosphere'},'./SovereignEntrance':{SovereignEntrance:'Sovereign'},'./MotorcycleEntrance':{MotorcycleEntrance:'Motorcycle'},'./VehicleEntrance':{VehicleEntrance:'VehicleEntrance'},'./vehicleEntranceTextures':{VEHICLE_ART:{}},'./vehicleEntranceMotion':require('../src/components/vehicleEntranceMotion'),'./entrancePlayback':require('../src/components/entrancePlayback')};
  new Function('module','exports','require',code)(module,module.exports,id=>mocks[id]??(id.endsWith('.png')?id:require(id)));
  for (const variant of ['hypercar','storm_titan']) {
    let tree;try{
      await act(async()=>{tree=create(React.createElement(module.exports.AnimatedEntranceSequence,{variant,loop:true}))});
      await act(()=>tree.root.findByType('Image').props.onLoad({nativeEvent:{source:{width:1254,height:1254}}}));
      const root=tree.root.findAllByType('View').find(node=>node.props.onLayout);
      for(const width of [320,691]) {
        await act(()=>root.props.onLayout({nativeEvent:{layout:{width,height:182}}}));
        const hero=tree.root.findByType('AnimatedView').props.style,image=tree.root.findByType('Image').props.style;
        const crop=entranceContentRect(variant),fit=fitEntranceArtwork(width,182,entranceContentAspectRatio(1,crop));
        assert.equal(hero.width,fit.width);assert.equal(hero.height,fit.height);
        assert.deepEqual(image,{position:'absolute',...atlasCropLayout(fit.width,fit.height,4,4,8,crop)});
        assert.ok(Math.abs(image.width/image.height-1)<1e-9);
      }
    }finally{if(tree)await act(()=>tree.unmount())}
  }
});

test('each special edition shows only its lead in the thumbnail without starting playback',async()=>{
  const file=path.join(__dirname,'../src/components/CosmeticPreview.tsx'), module={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const atlas=source=>({format:'atlas',source,columns:4,rows:4,frameCount:16});
  const mocks={
    'react-native':{Image:'Image',View:'View',Text:'Text',StyleSheet:{create:x=>x}},'expo-linear-gradient':{LinearGradient:'Scene'},
    './MotorcycleEntrance':{MOTORCYCLE_ART:{blazing_motorcycle:'bike-shot'}},
    get './arrivalFilmAssets'(){throw new Error('Thumbnails must never load film assets')},
    '../../assets/entrances/classic/flight-formation.png':'jets',
    './AnimatedEntranceSequence':{RoyalArrivalPoster:({variant,name})=>React.createElement('Image',{accessibilityLabel:name,source:variant}),ENTRANCE_ASSETS:{red_sports_car:{format:'cinematic',poster:'car-shot'},blazing_motorcycle:{format:'motorcycle',variant:'blazing_motorcycle'},
      phoenix_rebirth:atlas('bird'),galaxy_portal:atlas('portal'),dragon_rider:atlas('dragon'),thunder_hypercar:atlas('car')}},
    './entranceCatalog':require('../src/components/entranceCatalog'),'./entrancePlayback':require('../src/components/entrancePlayback')
  };
  new Function('module','exports','require',code)(module,module.exports,id=>mocks[id]??(id==='react'||id==='react/jsx-runtime'?require(id):{}));
  for (const [sku,art,clock='8s'] of [['kings_arrival',['kings_arrival'],'9s'],['queens_arrival',['queens_arrival'],'9s'],['classic_red_sports_car',['car-shot'],'7s'],['phoenix_pursuit',['bike-shot']],['dragon_crown',['dragon']],['eclipse_run',['car']]]) {
    let tree;
    try {
      await act(()=>{tree=create(React.createElement(module.exports.CosmeticPreview,{thumbnail:true,item:{name:'Translated',type:'entrance',sku:'entrance_'+sku}}));});
      assert.deepEqual(tree.root.findAllByType('Image').map(im=>im.props.source),art);
      assert.equal(tree.root.findByType('Text').children.join(''),clock);
    } finally {if(tree) await act(()=>tree.unmount());}
  }
});
