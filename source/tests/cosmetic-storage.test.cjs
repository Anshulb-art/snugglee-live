const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const ts = require("typescript");
const source = fs.readFileSync("src/cosmetics/storage.ts", "utf8");
const {outputText} = ts.transpileModule(source, {compilerOptions:{
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop:true,
}});
const real = require("../src/cosmetics/packs.json");
const hash = data => crypto.createHash("sha256").update(data).digest("hex");
const key = "music/pool";
const media = p => fs.readFileSync(path.join("assets",p));
const abort = () => new AbortController().signal;
const tick = () => new Promise(resolve=>setImmediate(resolve));

// Run the production cache against temporary disk, actual asset bytes and
// abortable transport doubles. No external service or app credentials.
function boot(t, options = {}) {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),"media-test-"));
  t.after(()=>fs.rmSync(temp,{force:true,recursive:true}));
  const calls=[], watchers=new Set(), states=new Set(), subscriptions=new Set();
  const catalog=options.catalog||real;
  let policy={wifiOnly:true,dataSaver:false};
  const Paths={cache:temp,availableDiskSpace:1e9};
  class Entry {
    constructor(...args){this.uri=path.join(...args.map(a=>a.uri??a))}
    get name(){return path.basename(this.uri)}
    get exists(){return fs.existsSync(this.uri)}
    delete(){fs.rmSync(this.uri,{recursive:true})}
  }
  class Directory extends Entry {
    create(){fs.mkdirSync(this.uri,{recursive:true})}
    moveSync(target){fs.renameSync(this.uri,target.uri);this.uri=target.uri}
    list(){return fs.readdirSync(this.uri).map(name=>new Directory(this,name))}
  }
  class File extends Entry {
    get size(){return this.exists?fs.statSync(this.uri).size:0}
    get modificationTime(){return this.exists?fs.statSync(this.uri).mtimeMs:null}
    write(bytes){fs.writeFileSync(this.uri,bytes)}
    async bytes(){return fs.readFileSync(this.uri)}
    static async downloadFileAsync(url,dest,opts){
      assert.match(url,/^https:\/\//);
      const relative=url.split('/assets/').pop();
      calls.push(relative);
      if(options.download)return options.download(relative,dest,opts);
      dest.write(media(relative));
      return dest;
    }
  }
  const modules={
    "expo-file-system":{File,Directory,Paths},
    "expo-crypto":{CryptoDigestAlgorithm:{SHA256:"SHA-256"},digest:(k,b)=>crypto.webcrypto.subtle.digest(k,b)},
    "react-native":{AppState:{currentState:"active",addEventListener:(_,fn)=>{
      states.add(fn);return { remove:()=>states.delete(fn) };
    }}},
    "./preferences":{readPreferences:async()=>policy,subscribePreferences:fn=>{
      subscriptions.add(fn);return ()=>subscriptions.delete(fn);
    }},
    "./network":{isWifi:async()=>options.wifi!==false, watchWifi:fn=>{
      watchers.add(fn);return ()=>watchers.delete(fn);
    }},
    "./packs.json":catalog,
  };
  const exports={};
  new Function("exports","require","process",outputText)(exports,name=>{
    if(!(name in modules))throw Error(name);
    return modules[name];
  },{env:{}});
  return {...exports,calls,temp,Paths,watchers,states,subscriptions,
    set(next){policy={...policy,...next};for(const fn of subscriptions)fn()}};
}
test("every registered path is under assets and the preview release matches source media",()=>{
  for(const [id,p] of Object.entries(real)){
    assert.match(id,/^(film|scene|music)\/[a-z0-9_-]+$/);
    assert.equal(hash(JSON.stringify(p.files)).slice(0,20),p.revision);
    for(const f of p.files) {
      assert.match(f.path,/^(entrances\/films|room-scenes|game-music)\/[a-z0-9_-]+\.(png|jpg|m4a)$/);
      const data=media(f.path);
      assert.equal(data.length,f.bytes);
      assert.equal(hash(data),f.sha256);
    }
  }
});
test("one request for simultaneous subscribers, cache reuse while offline, usage by category",async t=>{
  const h=boot(t);
  const a=await Promise.all([h.loadPack(key,abort()),h.loadPack(key,abort())]);
  assert.deepEqual(a[0],a[1]);assert.ok(fs.existsSync(a[0][0]));
  assert.equal(h.calls.length,1);
  h.set({dataSaver:true});
  assert.deepEqual(await h.loadPack(key,abort()),a[0]);
  assert.equal(await h.loadPack("scene/coast",abort()),null);
  const usage=await h.getCacheUsage();
  assert.equal(usage.limit,250_000_000);
  assert.equal(usage.bytes,real[key].files[0].bytes);
  assert.equal(usage.groups.music,usage.bytes);
  assert.equal(usage.packs[key],usage.bytes);
  assert.equal(h.calls.length,1);
  await h.clearCosmeticCache();
  assert.equal((await h.getCacheUsage()).bytes,0);
});
test("a missing or truncated cache entry is downloaded again",async t=>{
  const h=boot(t);
  const [uri]=await h.loadPack(key,abort());
  fs.writeFileSync(uri,"broken");
  assert.deepEqual(await h.loadPack(key,abort()),[uri]);
  assert.equal(h.calls.length,2);
  assert.equal(fs.statSync(uri).size,real[key].files[0].bytes);
});
test("Wi-Fi-only, low storage and an unknown pack do not cause any downloads",async t=>{
  const h=boot(t,{wifi:false});
  assert.equal(await h.loadPack(key,abort()),null);
  h.set({wifiOnly:false}); h.Paths.availableDiskSpace=2;
  assert.equal(await h.loadPack(key,abort()),null);
  assert.equal(await h.loadPack("../secret",abort()),null);
  assert.equal(await h.loadPack("__proto__",abort()),null);
  assert.equal(h.calls.length,0);
  h.Paths.availableDiskSpace=1e9;
  assert.equal(await h.downloadPack(key,abort()),true);
  assert.equal(h.watchers.size,0);
});
test("clear retains a playing file until the final playback releases it",async t=>{
  const h=boot(t);
  const [uri]=await h.loadPack(key,abort());
  const release=h.pinPack(key), other=h.pinPack(key);
  await h.clearCosmeticCache();
  assert.ok(fs.existsSync(uri));
  release();release();
  assert.ok(fs.existsSync(uri));
  other();
  assert.equal(fs.existsSync(uri),false);
});
test("an invalid second sheet discards the entire partial film, even with correct byte count",async t=>{
  let i=0;
  const h=boot(t,{download:async (p,d)=>{
    const data=media(p); if(++i===2)data[0]^=1;d.write(data);return d;
  }});
  assert.equal(await h.loadPack("film/kings_arrival",abort()),null);
  assert.equal(i,2);
  assert.equal((await h.getCacheUsage()).bytes,0);
  assert.deepEqual(fs.readdirSync(path.join(h.temp,"snugglee-packs-v1")),[]);
});
for(const event of ["route loss","background","data saver","manual cancellation","clear"]){
  test(event+" stops in-flight work and cleans up",async t=>{
    const controller=new AbortController();
    const h=boot(t,{download:(p,d,opts)=>new Promise((resolve,reject)=>{
      d.write("incomplete");opts.signal.addEventListener("abort",()=>reject(Error("abort")));
    })});
    const result=h.loadPack(key,controller.signal);
    await tick();assert.equal(h.calls.length,1);
    if(event==="route loss")for(const fn of h.watchers)fn();
    if(event==="background")for(const fn of h.states)fn("background");
    if(event==="data saver")h.set({dataSaver:true});
    if(event==="manual cancellation")controller.abort();
    if(event==="clear")await h.clearCosmeticCache();
    assert.equal(await result,null);
    await tick();
    assert.equal((await h.getCacheUsage()).bytes,0);
    assert.equal(h.states.size+h.watchers.size+h.subscriptions.size,0);
    assert.deepEqual(fs.readdirSync(path.join(h.temp,"snugglee-packs-v1")),[]);
  });
}
test("one cancelled consumer leaves the second download consumer intact",async t=>{
  const h=boot(t);const controller=new AbortController();
  const a=h.loadPack(key,controller.signal),b=h.loadPack(key,abort());
  controller.abort();
  assert.equal(await a,null);
  assert.ok((await b)[0]);
  assert.equal(h.calls.length,1);
});
test("least recently used files are evicted first, while pinned files survive pressure",async t=>{
  const h=boot(t);
  const [pinned]=await h.loadPack(key,abort()); const release=h.pinPack(key);
  const [old]=await h.loadPack("music/chess",abort());
  const [recent]=await h.loadPack("music/draw",abort());
  fs.utimesSync(path.join(path.dirname(old),'ready'),new Date(100),new Date(100));
  Object.defineProperty(h.Paths,'availableDiskSpace',{get:()=>fs.existsSync(old)?2:1e9});
  assert.ok(await h.downloadPack("music/dice",abort()));
  assert.equal(fs.existsSync(old),false);assert.ok(fs.existsSync(pinned));assert.ok(fs.existsSync(recent));
  release();
});
test("all 42 packs round-trip through the cache and replay under data saver",async t=>{
  const h=boot(t);
  const items=Object.entries(real);
  for(const [id,p] of items){
    const files=await h.loadPack(id,abort());
    assert.equal(files.length,p.files.length,id);
    for(const [i,f] of files.entries())assert.equal(hash(fs.readFileSync(f)),p.files[i].sha256);
  }
  const bytes=items.flatMap(([,p])=>p.files).reduce((n,f)=>n+f.bytes,0);
  const usage=await h.getCacheUsage();
  assert.equal(usage.bytes,bytes);
  assert.deepEqual(Object.keys(usage.groups).sort(),["film","music","scene"]);
  assert.equal(h.calls.length,116);
  h.set({dataSaver:true});
  for(const [id,p] of items)assert.equal((await h.loadPack(id,abort())).length,p.files.length);
  assert.equal(h.calls.length,116);
  await h.clearCosmeticCache();
  assert.equal((await h.getCacheUsage()).bytes,0);
});
test("no more than two assets are in flight, and temporary files survive inspection",async t=>{
  let active=0,peak=0;
  const h=boot(t,{download:async(p,d)=>{
    peak=Math.max(peak,++active);
    await tick(); await h.getCacheUsage();
    d.write(media(p));active--;return d;
  }});
  const result=await Promise.all(["pool","draw","dice","quiz","chess"].map(k=>h.downloadPack("music/"+k,abort())));
  assert.deepEqual(result,[true,true,true,true,true]);
  assert.equal(peak,2);
});
