// Builds the home screen web app into dist-web/.   Run: npm run build:web
// Icons are made from assets/icon.png each time, so a new logo needs no other change.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { generateImageAsync } = require('@expo/image-utils');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-web');
const ICONS = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

(async () => {
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist-web'], {
    cwd: root, stdio: 'inherit', shell: process.platform === 'win32',
  });

  fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
  for (const [name, size] of Object.entries(ICONS)) {
    // iPhones paint see-through icon areas black, so fill them with the app background.
    const { source } = await generateImageAsync(
      { projectRoot: root, cacheType: 'web-icons' },
      { src: path.join(root, 'assets/icon.png'), width: size, height: size, resizeMode: 'cover', backgroundColor: '#0C0C0B' },
    );
    fs.writeFileSync(path.join(out, 'icons', name), source);
  }
  console.log('Web app built in dist-web/');
})().catch((e) => { console.error(e); process.exit(1); });
