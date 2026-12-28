const { chromium } = require('/workspace/is-ta/frontend/node_modules/playwright-core'), http = require('http'), fs = require('fs'), path = require('path');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(__dirname, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end('<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><body style="margin:0"></body>'); } if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ executablePath: '/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 } }); p.on('pageerror', (e) => console.log('ОШИБКА', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 200)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); const [file, ...only] = process.argv.slice(2);
  const keys = only.length ? only : await p.evaluate(async (f) => Object.keys((await import(f)).A), `/${file}`);
  for (const k of keys) { const t = Date.now(); await p.evaluate(async ([f, k]) => { const { A, V } = await import(f), { render } = await import('/lib.js'); await render(A[k](), (V || {})[k]); }, [`/${file}`, k]); await p.screenshot({ path: `${__dirname}/png/${k}.png` }); console.log(k, Date.now() - t); }
  await b.close(); srv.close();
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
