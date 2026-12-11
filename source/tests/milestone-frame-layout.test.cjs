const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {milestoneFrameLayout,MILESTONE_FRAME_CELLS,MILESTONE_FRAME_SHEET}=require('../src/components/milestoneFrameLayout');
// Decode the original RGBA asset with built-in Node tools; no snapshot or fake art.
function rgbaPNG(file){
 const png=fs.readFileSync(file);assert.equal(png.readUInt8(24),8);assert.equal(png.readUInt8(25),6);assert.equal(png.readUInt8(28),0);
 const width=png.readUInt32BE(16),height=png.readUInt32BE(20),parts=[];
 for(let i=8;i<png.length;){const length=png.readUInt32BE(i),kind=png.toString('ascii',i+4,i+8);if(kind==='IDAT')parts.push(png.subarray(i+8,i+8+length));i+=12+length;}
 const data=zlib.inflateSync(Buffer.concat(parts)),stride=width*4,rgba=Buffer.alloc(stride*height);
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){const row=y*(stride+1),filter=data[row];for(let x=0;x<stride;x++){
  const at=y*stride+x,a=x>=4?rgba[at-4]:0,b=y?rgba[at-stride]:0,c=y&&x>=4?rgba[at-stride-4]:0;
  const predictor=filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):filter===4?paeth(a,b,c):NaN;
  assert.ok(Number.isFinite(predictor));rgba[at]=(data[row+1+x]+predictor)&255;
 }}
 return {width,height,alpha:(x,y)=>rgba[(y*width+x)*4+3]};
}
const sheet=rgbaPNG(path.join(__dirname,'../assets/badges/snugglee-milestone-frames-v1.png'));
test('milestone geometry matches original sheet and trims only fully transparent outer rows',()=>{
 assert.equal(sheet.width,MILESTONE_FRAME_SHEET.width);assert.equal(sheet.height,MILESTONE_FRAME_SHEET.height);
 for(const cell of MILESTONE_FRAME_CELLS){let first=sheet.height,last=-1;
  for(let y=0;y<sheet.height;y++)for(let x=cell.x;x<cell.x+cell.width;x++)if(sheet.alpha(x,y)>0){first=Math.min(first,y);last=Math.max(last,y);}
  assert.equal(cell.y,first,cell.variant);assert.equal(cell.height,last-first+1,cell.variant);
 }
});
test('source bitmap uses a single scale and its complete crop fits every avatar context',()=>{
 for(const cell of MILESTONE_FRAME_CELLS)for(const size of [68,92,128]){
  const g=milestoneFrameLayout(cell.variant,size);
  assert.ok(Math.abs(g.sheet.width/sheet.width-g.sheet.height/sheet.height)<1e-12,'art cannot stretch an axis independently');
  assert.ok(g.frame.width<=size+1e-9&&g.frame.height<=size+1e-9);
  assert.ok(g.frame.left>=-1e-9&&g.frame.top>=-1e-9);
  assert.equal(g.sheet.left,-cell.x*g.scale);assert.equal(g.sheet.top,-cell.y*g.scale);
  assert.equal(g.portrait.diameter,cell.opening*g.scale);
  assert.ok(Math.abs(g.portrait.left+g.portrait.diameter/2-(g.frame.left+cell.centerX*g.scale))<1e-9);
  assert.ok(Math.abs(g.portrait.top+g.portrait.diameter/2-(g.frame.top+(cell.centerY-cell.y)*g.scale))<1e-9);
 }
 assert.equal(milestoneFrameLayout('unknown',128),null);assert.equal(milestoneFrameLayout('level20',NaN),null);
});
test('circular portrait covers the actual transparent opening in all five original frames',()=>{
 for(const cell of MILESTONE_FRAME_CELLS){
  const width=cell.width,height=sheet.height,visited=new Uint8Array(width*height),queue=new Uint32Array(width*height);
  let head=0,tail=0,count=0,maxRadius=0;
  const start=Math.round(cell.centerY)*width+Math.round(cell.centerX);queue[tail++]=start;visited[start]=1;
  while(head<tail){const index=queue[head++],x=index%width,y=Math.floor(index/width);
   if(sheet.alpha(cell.x+x,y)>=32)continue;
   count++;maxRadius=Math.max(maxRadius,Math.hypot(x-cell.centerX,y-cell.centerY));
   assert.ok(x>0&&x<width-1&&y>0&&y<height-1,'opening is distinct from outer transparency');
   for(const next of [index-1,index+1,index-width,index+width])if(!visited[next]){visited[next]=1;queue[tail++]=next;}
  }
  assert.ok(count>50000,cell.variant);assert.ok(maxRadius<=cell.opening/2,`${cell.variant}: portrait must fill every opening pixel`);
 }
});
