const { spawnSync } = require('node:child_process');
const path = require('node:path');
const platform = process.env.EAS_BUILD_PLATFORM;
if (platform === 'android' || platform === 'ios') {
  const result = spawnSync(process.execPath, [path.join(__dirname, `check-${platform}-build.cjs`), ...process.argv.slice(2)], { stdio: 'inherit', env: process.env });
  if (result.error) { console.error(result.error.message); process.exitCode = 1; }
  else process.exitCode = result.status ?? 1;
}
