// Developer-only entry point for the original sixteen-bar Snugglee scores.
// Requires Python 3 + numpy + scipy and FFmpeg. App builds use bundled assets.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const candidates = process.env.SNUGGLEE_PYTHON
  ? [[process.env.SNUGGLEE_PYTHON, []]]
  : process.platform === 'win32' ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
let chosen;
for (const [command, args] of candidates) {
  const probe = spawnSync(command, [...args, '-c', 'import numpy, scipy'], { stdio: 'ignore' });
  if (probe.status === 0) { chosen = [command, args]; break; }
}
if (!chosen) {
  console.error('Music composition requires Python 3 with numpy and scipy. Install those development dependencies, or set SNUGGLEE_PYTHON. App builds do not need this script.');
  process.exit(1);
}
const result = spawnSync(chosen[0], [...chosen[1], path.join(__dirname, 'compose-game-music.py'), ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
