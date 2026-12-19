// Operator check. Only invoke with a public CDN origin. No credentials are sent.
const { createHash } = require("node:crypto");
const packs = require("../src/cosmetics/packs.json");
const root = new URL(process.env.EXPO_PUBLIC_COSMETIC_BASE_URL);
if (root.protocol !== "https:" || root.username || root.password || root.search || root.hash) {
  throw Error("Provide an HTTPS asset prefix without credentials or a query string.");
}
root.pathname = root.pathname.replace(/\/+$/, "") + "/";
async function verify() {
  let total=0,count=0;
  for (const pack of Object.values(packs)) for(const file of pack.files) {
    const r=await fetch(new URL(file.path,root),{signal:AbortSignal.timeout(25000),redirect:"error"});
    if(!r.ok||!r.body) throw Error(file.path+" HTTP "+r.status);
    const digest=createHash("sha256");
    let bytes=0;
    for await(const chunk of r.body) {
      bytes+=chunk.length;
      if(bytes>file.bytes) throw Error("Excess bytes for "+file.path);
      digest.update(chunk);
    }
    if(bytes!==file.bytes||digest.digest("hex")!==file.sha256)throw Error("Integrity mismatch for "+file.path);
    count++; total+=bytes;
  }
  console.log(count, "verified files,",total,"bytes.");
}
verify().catch(e=>{console.error(e.message);process.exitCode=1;});
