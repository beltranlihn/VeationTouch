// Draws build/icon.png and build/icon.ico from the two SVGs in ui/brand/. Run it after changing them:
//   npx electron scripts/make-icon.cjs
// Up to 32 px the .ico uses the small drawing (thicker ring, bigger dots), as VEATION's icon does.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const svg = (name) => fs.readFileSync(path.join(ROOT, 'ui', 'brand', name), 'utf8');
const LARGE = svg('veation-touch-icono.svg'), SMALL = svg('veation-touch-marca-pequena.svg');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-icon-'));
app.setPath('userData', tmp);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<title>icon</title>');
  const png = async (source, size) => {
    const sized = source.replace('<svg ', `<svg width="${size}" height="${size}" `);
    const b64 = await win.webContents.executeJavaScript(`(async () => {
      const img = new Image();
      img.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(sized)});
      await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = ${size};
      c.getContext('2d').drawImage(img, 0, 0, ${size}, ${size});
      return c.toDataURL('image/png').split(',')[1];
    })()`);
    return Buffer.from(b64, 'base64');
  };
  fs.writeFileSync(path.join(ROOT, 'build', 'icon.png'), await png(LARGE, 1024));

  const images = [];
  for (const s of SIZES) images.push(await png(s <= 32 ? SMALL : LARGE, s));
  const head = Buffer.alloc(6 + 16 * SIZES.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(SIZES.length, 4);
  let offset = head.length;
  SIZES.forEach((s, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(s % 256, e); head.writeUInt8(s % 256, e + 1); // 256 is written as 0
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(images[i].length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += images[i].length;
  });
  fs.writeFileSync(path.join(ROOT, 'build', 'icon.ico'), Buffer.concat([head, ...images]));
  console.log('build/icon.png, build/icon.ico');
  app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
