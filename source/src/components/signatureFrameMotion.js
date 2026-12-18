// Timeline keys: loop fraction, x, y, diameter, angle in degrees, opacity.
// Positions and widths are in fractions of the outer square. Each layer
// animates around its centre. No key affects the size or pose of the face.
function signatureFrameMotion(key) {
  const layers = [];
  const layer = (sprite, frames) => layers.push({sprite, frames});
  function glint(x,y,t,d=.16,rate=.1) {
    layer('twinkle', [
      [t-rate,x,y,d*.12,-25,0],[t-rate*.3,x,y,d*.56,-8,.85],
      [t,x,y,d,4,1],[t+rate*.4,x,y,d*.57,13,.83],[t+rate,x,y,d*.14,25,0],
    ]);
  }
  function trail(start,end,a,b,r,d,offset=0) {
    const keys=[];
    for (let i=0;i<=28;i++) {
      const t=i/28, f=t*t*(3-2*t), rad=(a+(b-a)*f)*Math.PI/180;
      keys.push([start+(end-start)*t,.5+r*Math.cos(rad),.5+r*Math.sin(rad)+offset,d,0,Math.min(1,t*8,(1-t)*8)*.90]);
    }
    layer('light',keys);
  }
  const drift = (sprite,t,x,y,dx,dy,d,span,swing,turn=150) => {
    const keys=[];
    for(let i=0;i<=12;i++) {
      const u=i/12, wave=Math.sin(u*Math.PI*2);
      keys.push([t+span*u,x+dx*u+swing*wave,y+dy*u,d*(.86+.14*Math.cos(u*4*Math.PI)),u*turn-25,Math.min(1,u*5,(1-u)*5)*.94]);
    }
    layer(sprite,keys);
  };
  function pulse(x,y,t,d,span=.18) {
    layer('light',[[t-span,x,y,d*.5,0,0],[t-.024,x,y,d*.94,0,.79],[t,x,y,d,0,.94],[t+span,x,y,d*.4,0,0]]);
  }
  if(key==='victory_laurel'){
    trail(.025,.55,168,383,.326,.214);
    glint(.265,.249,.19,.175);glint(.544,.182,.276,.185);glint(.826,.796,.52,.139);
    for(const sign of [-1,1])trail(.48,.84,90-63*sign,90-8*sign,.365,.155);
    pulse(.5,.856,.82,.22,.155);glint(.5,.826,.85,.235);
  }else if(key==='frost_regalia'){
    for(const s of [-1,1]){
      trail(.03,.41,-90+s*116,-90+s*16,.356,.24);
      glint(.5+s*.378,.463,.17,.164);glint(.5+s*.14,.192,.33,.13);
      drift('flake',s<0?.29:.46,.5+s*.37,.153,s*.036,.48,.071,.48,.023,-121*s);
    }
    pulse(.5,.127,.425,.24);glint(.5,.116,.44,.227);pulse(.5,.903,.759,.191);glint(.496,.905,.78,.206);
  }else if(key==='sakura_blush'){
    pulse(.269,.237,.21,.23);glint(.262,.232,.22,.18);
    for (let i=0;i<5;i++){
      const left=i%2===0;
      drift('petal',.013+i*.123,left?.197:.812,left?.264:.221,left?-.076:.068,.467,.060+i*.004,.42,left?-.052:.047,left?232:-192)
    }
    pulse(.767,.68,.58,.25);glint(.761,.663,.59,.19);glint(.492,.9,.827,.208);
  }else if(key==='jade_guardian'){
    trail(.015,.738,-73,252,.328,.169);trail(.064,.775,-73,252,.328,.106);
    glint(.845,.496,.251,.133);glint(.504,.796,.39,.2);pulse(.5,.812,.43,.224);
    glint(.188,.363,.6,.132);pulse(.465,.158,.77,.15,.133);
    glint(.463,.158,.775,.122);glint(.367,.11,.867,.13);
  }else if(key==='amethyst_orbit'){
    trail(.02,.91,-166,185,.286,.162);
    glint(.283,.304,.144,.158);pulse(.699,.269,.342,.221);
    glint(.7,.271,.35,.226);glint(.66,.841,.55,.151);glint(.5,.898,.668,.172);
    glint(.334,.845,.76,.14);
    for(let i=0;i<4;i++)drift('diamond',i*.171+.018,i%2?.824:.169,.59+i*.013,i%2?-.01:.033,-.31,.048,.396,.026,59);
  }else if(key==='ruby_phoenix'){
    for(const sign of [-1,1]){
      trail(.02,.43,-90+sign*116,-90+sign*25,.353,.229);
      glint(.5+.359*sign,.348,.206,.148);
      for(let j=0;j<3;j++)drift('cinder',.044+j*.187,.5+sign*(.33+j*.013),.666-j*.063,.040*sign,-.433,.064-j*.006,.51,.041*sign,sign*38);
    }
    pulse(.5,.148,.428,.21);glint(.5,.122,.45,.2);
    pulse(.5,.806,.724,.218,.14);pulse(.5,.804,.861,.193,.122);glint(.47,.788,.754,.16);
  }
  return layers;
}
exports.signatureFrameMotion=signatureFrameMotion;
