const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
const source=fs.readFileSync("src/cosmetics/network.ts","utf8");
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
function runtime(native){
  const api={};
  new Function("exports","require",outputText)(api,id=>{
    assert.equal(id,"expo");
    return { requireOptionalNativeModule:name=>{assert.equal(name,"SnuggleeWifi");return native;} };
  });
  return api;
}
const idle=()=>new Promise(done=>setImmediate(done));
test("missing and incompatible native modules never report Wi-Fi",async()=>{
  for(const mod of [null,{}, {isWifi:async()=>{throw Error("unavailable");}}, {isWifi:async()=>1}]){
    const api=runtime(mod);let lost=0;
    assert.equal(await api.isWifi(),false);
    const stop=api.watchWifi(()=>lost++);
    await idle();stop();
    assert.equal(lost,1);
  }
});
test("a route lost during subscription is reported once to each active observer",async()=>{
  const listeners=new Set();
  const api=runtime({isWifi:async()=>true,addListener:(event,listener)=>{
    assert.equal(event,"onWifiLost");listeners.add(listener);return {remove(){listeners.delete(listener)}};
  }});
  assert.equal(await api.isWifi(),true);
  let lost=0;
  const count=()=>lost++;
  api.watchWifi(count);api.watchWifi(count);const stop=api.watchWifi(count);
  stop();stop();
  for(const callback of listeners){callback();callback()}
  await idle();
  assert.equal(lost,2);assert.equal(listeners.size,0);
});
test("Wi-Fi policy native sources and fallback previews are included in build uploads",()=>{
  const ignore=require("ignore")().add(fs.readFileSync(".easignore","utf8"));
  const catalog=require("../src/cosmetics/packs.json");
  for(const entry of Object.values(catalog))for(const f of entry.files){
    assert.ok(ignore.ignores("assets/"+f.path),f.path);
  }
  for(const dir of ["modules/snugglee-wifi","assets/room-previews","src/cosmetics"]){
    for(const file of fs.readdirSync(dir,{recursive:true})){
      const name=dir+"/"+file.replaceAll("\\","/");
      assert.equal(ignore.ignores(name),false,name);
    }
  }
});
test("the Android Wi-Fi library declares the version required by the Expo module plugin",()=>{
  const gradle=fs.readFileSync("modules/snugglee-wifi/droid/build.gradle","utf8");
  const version=gradle.match(/^version\s*=\s*['"]([^'"]+)['"]/m)?.[1];
  const config=gradle.match(/defaultConfig\s*\{([^}]*)\}/)?.[1]??"";
  assert.ok(version);
  assert.equal(config.match(/versionName\s+['"]([^'"]+)['"]/)?.[1],version);
  assert.match(config,/versionCode\s+[1-9]\d*/);
});
