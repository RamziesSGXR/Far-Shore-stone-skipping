// Copies the game from the repo root into desktop/app/, which is what the Windows app shows.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'three.min.js']) fs.copyFileSync(path.join(root, f), path.join(out, f));
console.log('Copied game to desktop/app/');
