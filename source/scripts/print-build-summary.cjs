const fs = require('node:fs');
const path = require('node:path');

try {
  const root = path.resolve(__dirname, '..');
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (!app.version || app.version !== pkg.version) {
    throw new Error('App and package versions differ. Extract the complete release ZIP into a new folder.');
  }
  const icon = app.android?.icon || app.icon;
  if (!icon || !fs.existsSync(path.join(root, icon))) {
    throw new Error('The Android app icon is missing. Extract the complete release ZIP into a new folder.');
  }
  console.log(`${app.name} ${app.version} - build a standalone Android app`);
  console.log(`App icon: ${icon}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
