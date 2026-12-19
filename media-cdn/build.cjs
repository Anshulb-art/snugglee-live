// Publish only the hash-checked public artwork and audio listed in the app.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const manifest = require('node:fs').existsSync('packs.json')
  ? require('./packs.json') : require('../source/src/cosmetics/packs.json');
const revision = '25b534ef5681da7b16d6234acb50a6217997d689';
const origin = 'https://raw.githubusercontent.com/Anshulb-art/snugglee-live/' + revision + '/source/assets/';
const files = Object.values(manifest).flatMap(pack => pack.files);
const queue = [...files];
const release = 'v1';
const dest = path.resolve('dist', release, 'assets');
const allowed = /^(entrances\/films\/[a-z0-9_-]+\.(?:png|jpg)|game-music\/[a-z0-9_-]+\.m4a|room-scenes\/[a-z0-9_-]+\.png)$/;
async function copy(file) {
  const name = file.path;
  if (!allowed.test(name) || !Number.isSafeInteger(file.bytes) || file.bytes < 1 || file.bytes > 10000000) {
    throw Error('Unexpected public media entry ' + name);
  }
  const out = path.join(dest, name);
  await fs.mkdir(path.dirname(out), {recursive:true});
  for (let attempt=0; ; attempt++) {
    try {
      const r = await fetch(origin+name, {redirect:'error',signal:AbortSignal.timeout(30000)});
      if (r.status !== 200 || !r.body) throw Error(name+' HTTP '+r.status);
      const data = Buffer.from(await r.arrayBuffer());
      if(data.length!==file.bytes || createHash('sha256').update(data).digest('hex')!==file.sha256) {
        throw Error('Wrong content for '+name);
      }
      await fs.writeFile(out,data);
      return;
    } catch (e) {
      if (attempt>=3) throw e;
      await delay(800 * 2**attempt);
    }
  }
}
async function run() {
  if (new Set(files.map(f=>f.path)).size!==files.length || files.length!==116) throw Error('Unexpected v1 manifest');
  await Promise.all(Array.from({length:5},async()=>{while(queue.length) await copy(queue.shift())}));
  const status = {revision,release,files:files.length,bytes:files.reduce((s,f)=>s+f.bytes,0)};
  await fs.writeFile(path.resolve('dist',release,'status.json'),JSON.stringify(status)+'\n');
  await fs.mkdir('dist/privacy', {recursive:true});
  await fs.copyFile('2026-12-17.1.html', 'dist/privacy/2026-12-17.1.html');
  console.log('Verified public media',status);
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
