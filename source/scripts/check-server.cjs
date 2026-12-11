const fs = require("node:fs"),
  path = require("node:path"),
  { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, ".."),
  directory = path.join(root, "supabase/functions");
const files = fs
  .readdirSync(directory)
  .map((name) => path.join(directory, name, "index.ts"))
  .filter((file) => fs.existsSync(file));
const result = spawnSync(
  "deno",
  ["check", "--node-modules-dir=manual", ...files],
  { cwd: root, stdio: "inherit", shell: false },
);
if (result.error) {
  console.error("Install Deno 2, then run npm ci --prefix supabase/functions.");
  process.exit(1);
}
process.exit(result.status ?? 1);
