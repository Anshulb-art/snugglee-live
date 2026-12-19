/** Build deterministic content metadata. Deliberately keep Metro away from source media. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'assets');
const index = path.join(root, 'src/cosmetics/packs.json');
const digest = data => crypto.createHash('sha256').update(data).digest('hex');
const packs = {};
function add(id, paths) {
  const files = paths.map(relative => {
    const data = fs.readFileSync(path.join(assets, relative));
    return {path:relative, bytes:data.byteLength, sha256:digest(data)};
  });
  const revision = digest(JSON.stringify(files)).slice(0,20);
  packs[id] = {revision, files};
}
for(const [id, prefix, count, ext] of [
  ['blazing_motorcycle','bike',16,'png'], ['red_sports_car','car',16,'png'],
  ['kings_arrival','king',23,'jpg'], ['queens_arrival','queen',23,'jpg']
]) {
  add('film/'+id, Array.from({length:count}, (_,i) =>
    'entrances/films/'+prefix+'-'+String(i).padStart(2,'0')+'.'+ext));
}
for(const [key, dir, ext] of [['music','game-music','.m4a'],['scene','room-scenes','.png']]){
  for (const file of fs.readdirSync(path.join(assets,dir)).sort()) {
    if(file.endsWith(ext)) add(key+'/'+path.basename(file,ext),[dir+'/'+file]);
  }
}
const encoded = JSON.stringify(packs,null,2)+'\n';
if(process.argv.includes('--write')) fs.writeFileSync(index,encoded);
if(fs.readFileSync(index,'utf8')!==encoded) throw Error('Media changed. Regenerate packs and publish matching files before release.');
const files=Object.values(packs).flatMap(item=>item.files);
console.log(Object.keys(packs).length,'packs,',files.length,'files,',files.reduce((s,f)=>s+f.bytes,0),'bytes.');
const output = process.argv.indexOf('--stage');
if (output>=0) {
  // Stage only catalogued, already public media. Use a fresh, versioned directory.
  const dest = path.resolve(process.argv[output+1]);
  fs.mkdirSync(dest,{recursive:false});
  for (const file of files) {
    const out=path.join(dest,file.path);
    fs.mkdirSync(path.dirname(out),{recursive:true});
    fs.copyFileSync(path.join(assets,file.path),out,fs.constants.COPYFILE_EXCL);
  }
}
