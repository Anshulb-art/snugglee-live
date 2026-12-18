const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {honorMotion,honorLayout}=require('../src/components/honorMotion');
const { PNG }=require('pngjs');
const React = require('react');
const {act,create}=require('react-test-renderer');
const ts = require('typescript');
global.IS_REACT_ACT_ENVIRONMENT = true;

for (const [art, spec] of Object.entries(honorLayout)) {
  test(art+' uses a transparent bezel with full coverage of its designated portraits',()=>{
    const {width:w, height:h,data}=PNG.sync.read(readFileSync(__dirname+'/../assets/honors/'+art+'.png'));
    assert.equal(h/w,spec.height);
    assert.equal(spec.faces.length, art==='twin'?2:1);
    for(const [x,y,d] of spec.faces) {
      // Inspect a grid in the inner 56% of the portrait diameter, excluding
      // the jewels that deliberately overlap the bottom of the portrait.
      for(let i=-5;i<=5;i++) for(let j=-5;j<=5;j++) {
        if(i*i+j*j>25) continue;
        const alpha=data[4*(Math.floor((y+j*d*.056)*w)*w+Math.floor((x+i*d*.056)*w))+3];
        assert.ok(alpha<25,'The central face must be clear.');
      }
      for(let a=0;a<Math.PI*2;a+=Math.PI/60){
        let max=0;
        for(let r=d*.22;r<d*.5;r+=.002){
          const p=Math.floor(w*(x+r*Math.cos(a)))+w*Math.floor(w*(y+r*Math.sin(a)));
          max=Math.max(max,data[4*p+3]);
        }
        assert.ok(max>=170,'The portrait must meet the rim in every direction.');
      }
    }
  });
  test(art+' motion returns to rest at both ends and uses finite ordered keyframes',()=>{
    const layers=honorMotion(art);
    assert.ok(layers.length>=6&&layers.length<=16);
    for(const layer of layers){
      let prev=-1;
      for(const row of layer.frames){
        const [t,x,y,size,angle,alpha]=row;
        assert.ok(row.length===6 && row.every(Number.isFinite));
        assert.ok(t>=0&&t<=1&&t>prev);
        assert.ok(x>=0&&x<=1&&y>=0&&y<=spec.height);
        assert.ok(alpha>=0&&alpha<=1&&size>0);
        prev=t;
      }
      assert.equal(layer.frames.at(-1)[5],0);
      assert.equal(layer.frames[0][5],0);
    }
  });
}
test('Rank and duo props select the correct mounting, with static mode disabling the animation clock',()=>{
  const mod={};const clocks=[],arts=[];
  const file=readFileSync(__dirname+'/../src/components/HonorPortrait.tsx','utf8');
  const imports={
    'react-native':{View:'View'},'./Avatar':{Avatar:'Avatar'},
    './AvatarFrame':{useFrameClock:d=>{clocks.push(d);return null}},
    './AvatarDecorationContext':{AvatarDecorationContext:React.createContext(null)},
    './VerificationBadge':{VerificationBadge:'Badge'},'./honorMotion':{honorLayout,honorMotion},
    './SignatureFrame':{useFrameLayers:(w,phase,light,k)=>{arts.push(k);return null}},
  };
  const code=ts.transpileModule(file,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('exports','require',code)(mod, id=>id.endsWith('.png')?id:imports[id]||require(id));
  let tree;
  for(let rank=1;rank<=3;rank++){
    act(()=>{tree=create(React.createElement(mod.HonorPortrait,{rank,size:120,name:'V',still:true,verified:rank===2}))});
    assert.equal(tree.root.findAllByType('Badge').length,rank===2?1:0);
    act(()=>tree.unmount());
  }
  act(()=>{tree=create(React.createElement(mod.DuoPortrait,{left:{name:'A'},right:{name:'B'},size:280}))});
  assert.deepEqual(tree.root.findAllByType('Avatar').map(x=>x.props.name),['A','B']);
  assert.deepEqual(arts,['sol','boreal','dawn','twin']);
  assert.deepEqual(clocks,[0,0,0,5600]);
  act(()=>tree.unmount());
});
