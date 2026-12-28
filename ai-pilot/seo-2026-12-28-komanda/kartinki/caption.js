// Готовые к заливке картинки: img/<key>.png -> out/<key>.png с подписью внизу; левый инструмент — зеркало правого.
// Запуск: node caption.js [key…]
const fs = require('fs'), path = require('path');
const sharp = require('../../../backend/node_modules/sharp');
const SIZE = 1024, STRIP = 76, dir = (d) => path.join(__dirname, d);
const strip = Buffer.from(`<svg width="${SIZE}" height="${STRIP}"><rect width="100%" height="100%" fill="#fff"/>
<rect x="36" width="${SIZE - 72}" height="2" fill="#d9dde2"/>
<g font-family="DejaVu Sans, Liberation Sans, Noto Sans, sans-serif" font-size="29"><text x="36" y="48" fill="#5f6b78">Изображение иллюстративное</text>
<text x="${SIZE - 36}" y="48" text-anchor="end" font-weight="bold" fill="#1f2933">gost.by</text></g></svg>`);
(async () => {
  fs.mkdirSync(dir('out'), { recursive: true });
  const only = process.argv.slice(2);
  let n = 0;
  for (const { key, mirror } of JSON.parse(fs.readFileSync(dir('types.json'), 'utf8'))) {
    const src = dir(`img/${mirror || key}.png`);
    if ((only.length && !only.includes(key)) || !fs.existsSync(src)) continue;
    const h = SIZE - STRIP;
    const art = await sharp(src).flop(!!mirror).flatten({ background: '#fff' }).resize(SIZE, h, { fit: 'contain', background: '#fff' }).toBuffer();
    await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#fff' } })
      .composite([{ input: art, left: 0, top: 0 }, { input: strip, left: 0, top: h }]).png().toFile(dir(`out/${key}.png`));
    n++;
  }
  console.log('готово', n);
})();
