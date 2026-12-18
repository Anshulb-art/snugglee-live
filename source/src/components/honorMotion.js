// Coordinates, including y and height, are fractions of the print WIDTH.
// A little overlap behind the bezel avoids antialiasing gaps on small screens.
const honorLayout = {
  sol:    { duration: 4200, height: 1, faces: [[.498, .531, .547]] },
  boreal: { duration: 4800, height: 1, faces: [[.499, .528, .550]] },
  dawn:   { duration: 5200, height: 1, faces: [[.499, .495, .566]] },
  twin:   { duration: 5600, height: 401/627, faces: [[.277, .357, .373], [.721, .357, .373]] },
};

// Small pools of light travel along the cast metal. The primary art and
// portraits are stationary. Match the SignatureFrame timeline convention.
function honorMotion(art) {
  const layers = [];
  if (!Object.hasOwn(honorLayout,art)) return layers;
  const path = (sprite, from, to, fn, steps = 18) => {
    const frames = Array.from({length: steps+1}, (_,i) => {
      const t = i/steps;
      const [x,y,size,angle,alpha] = fn(t);
      return [from+(to-from)*t,x,y,size,angle,i===0 || i===steps ? 0 : alpha];
    });
    layers.push({sprite,frames});
  };
  function sparkle(x,y,at,size,span=.078) {
    path('twinkle',at-span,at+span,t=>{
      const k = Math.sin(Math.PI*t);
      return [x,y,size*(.07+.93*k*k*k),83*t-42,Math.min(1,k*1.35)];
    },10);
  }
  function flash(x,y,at,span,size) {
    path('light',at-span,at+span,t=>{
      const k=Math.pow(Math.sin(Math.PI*t),2);
      return [x,y,size*(.55+.45*k),0,k*.95];
    },10);
  }
  function arc(x,y,r,start,end,from,to,size) {
    path('light',from,to,t=>{
      const a=start+(end-start)*t*t*(3-2*t);
      return [x+r*Math.cos(a),y+r*Math.sin(a),size,0,.92*Math.min(1,t*6,(1-t)*6)];
    },24);
  }
  for(const s of [-1,1]) {
    const delay = s===1 ? .075 : 0;
    if(art==='twin') {
      arc(.5+s*.221,.357,.191,-Math.PI/2,-Math.PI/2+s*Math.PI*1.95,.095+delay,.675+delay,.155);
      sparkle(.5+s*.207,.11,.13+delay,.141);
      sparkle(.5+s*.219,.554,.408+delay,.135);
      path('petal',.12+delay,.884+delay,t=>[
        .50+s*(.388+.058*Math.sin(t*5)), .117+.409*t, .052-.008*t, 220*t*s, .87*Math.sin(t*Math.PI)
      ]);
      continue;
    }
    const fire=art==='sol', ice=art==='boreal';
    // Trace an S-curve up each wing to the outermost feather.
    path('light',.025+delay,.436+delay,t=>{
      const d=(.144+.2*t+.13*Math.sin(Math.PI*t*1.22));
      return [.5+s*d,.808-.627*t,.274-.084*t,0,.94*Math.min(1,t*5,(1-t)*6)];
    });
    sparkle(.5+s*.39,.48,.204+delay,.153);
    sparkle(.5+s*.301,.213,.377+delay,.154);
    arc(.50,fire?.531:ice?.528:.495,ice?.283:.279,-1.57,-1.57+s*2.83,.47+delay,.851+delay,.176);
    path(fire?'cinder':ice?'flake':'petal',.168+delay,.852+delay,t=>[
      .5+s*(.378+.051*Math.sin(t*7.7)),fire?.762-.654*t:.117+.689*t,ice?.066:.057,t*s*(fire?50:178),.94*Math.sin(Math.PI*t)
    ]);
  }
  if(art==='twin') {
    flash(.5,.36,.778,.099,.206);
    flash(.5,.36,.898,.089,.171);
    sparkle(.487,.34,.81,.132);
  } else {
    const y=art==='dawn'?.084:.113;
    flash(.5,y,.47,.13,.245);
    sparkle(.49,y-.01,.463,.233);
    flash(.5,.838,.868,.113,.246);
    sparkle(.498,.821,.889,.194);
  }
  return layers;
}
exports.honorLayout=honorLayout;
exports.honorMotion=honorMotion;
