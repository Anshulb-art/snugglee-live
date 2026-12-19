const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const packs = require("../src/cosmetics/packs.json");
const originals = new Set(Object.values(packs).flatMap(p=>p.files.map(f=>f.sha256)));
const root = path.resolve(process.argv[2] || "dist");
const {fileMetadata} = JSON.parse(fs.readFileSync(path.join(root,"metadata.json"), "utf8"));
const digest = data => crypto.createHash("sha256").update(data).digest("hex");

// Keep each signature scene and its actual controls available on first launch,
// even if media downloads are disabled or the CDN is unreachable.
const required = ["pavilion", "peachfm", "slipstream"].flatMap(key => [
  "room-scenes/" + key + ".jpg",
  ...["mic", "games", "gift"].map(control => "room-controls/" + key + "-" + control + ".png"),
]).map(name => ({
  name,
  hash: digest(fs.readFileSync(path.join(__dirname, "..", "assets", name))),
}));

for (const os of ["android","ios"]) {
  const {assets, bundle} = fileMetadata[os];
  const files = new Set(assets.map(entry=>entry.path));
  const bundled = new Set();
  let total=0;
  for (const file of files) {
    const data = fs.readFileSync(path.join(root,file));
    const hash = digest(data);
    if(originals.has(hash)) {
      throw Error("Unexpected original media in "+os+" export at "+file);
    }
    bundled.add(hash);
    total+=data.length;
  }
  for (const {name, hash} of required) {
    if (!bundled.has(hash)) throw Error("Missing built-in room asset in "+os+" export at "+name);
  }
  console.log(os,files.size,"assets,",total,"bytes of media,",fs.statSync(path.join(root,bundle)).size,"bytes of compiled JS, all three room themes included");
}
