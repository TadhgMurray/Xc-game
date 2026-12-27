// Whether the menu music starts at the first press, in a real browser with its usual rule (no sound until the page is pressed):
//   node tools/music.cjs [--root dir]
// A first visit and a return, by mouse, key and touch, on the title and the pages after it, a press before the game has loaded,
// music left off or paused, another tab and back, and a browser that lets it play at once.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const A = process.argv.slice(2), root = path.resolve(A.includes('--root') ? A[A.indexOf('--root') + 1] : path.join(__dirname, '..'));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
let slow = 0; // ms each script waits, for a press before the game is there
const server = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  setTimeout(() => fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream' }); r.end(e ? '' : b); }), f.endsWith('main.js') ? slow : 0);
});
// the page tells of itself through the console: asking it (evaluate) would count as a press
const tell = () => { let m; addEventListener('load', async () => { m = (await import('/js/music/index.js')).music; }); setInterval(() => { if (!m) return; const d = m._debug(); console.debug('music:' + JSON.stringify({ on: d.playing && d.ac?.state === 'running', state: d.ac?.state ?? 'none', label: document.querySelector('.mus-fab-l')?.textContent, bars: !!document.querySelector('.mus-eq.on') })); }, 60); };
const watch = async (p) => { p.on('console', (m) => { const t = m.text(); if (t.startsWith('music:')) p.last = JSON.parse(t.slice(6)); }); await p.addInitScript(tell); return p; };
const look = async (p) => p.last ?? {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const say = (name, ok, d) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, JSON.stringify(d)); };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const go = async (/** @type {string[]} */ args, f) => { const b = await chromium.launch({ args }); try { await f(b); } finally { await b.close(); } };
  const open = async (b, o = {}, store = null) => {
    const c = await b.newContext(o); if (store) await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); }, store);
    const p = await watch(await c.newPage()); await p.goto(url, { waitUntil: 'load' }); await wait(2200); return p;
  };
  const TOUCH = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, RULE = ['--autoplay-policy=document-user-activation-required'];
  const PRESS = {
    mouse: [{}, (p) => p.mouse.click(5, 300)],
    key: [{}, (p) => p.keyboard.press('ArrowDown')],
    tap: [TOUCH, (p) => p.touchscreen.tap(5, 300)],
    'escape, then a key': [{}, async (p) => { await p.keyboard.press('Escape'); await wait(200); await p.keyboard.press('ArrowDown'); }],
  };
  await go(RULE, async (b) => {
    for (const [n, [o, press]] of Object.entries(PRESS)) {
      const p = await open(b, o), was = await look(p); say(`${n}: quiet before it, and says so`, !was.on && !was.bars && /press/i.test(was.label ?? ''), was);
      await press(p); await wait(700); const d = await look(p); say(`${n}: music`, d.on && d.bars, d);
      await p.reload({ waitUntil: 'load' }); await wait(2000); await press(p); await wait(700); const e = await look(p); say(`${n}: music, on a return`, e.on, e);
      await p.context().close();
    }
    { // a link of the title: the press opens another page
      let at; { const q = await open(b, TOUCH); at = await q.locator('[data-go=quick]').boundingBox(); await q.context().close(); } // (found on another page)
      const p = await open(b, TOUCH); await p.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); await wait(1200); const d = await look(p); say('tap on a title button: music', d.on, d); await p.context().close();
    }
    { slow = 1500; const c = await b.newContext(), p = await watch(await c.newPage()); await p.goto(url, { waitUntil: 'commit' }); await wait(700); await p.mouse.click(5, 300); await wait(4500); slow = 0;
      const d = await look(p); say('a press before the game has loaded: music', d.on, d); await c.close(); }
    for (const [n, s] of [['off', { src: 'off' }], ['paused', { src: 'game', paused: true }]]) {
      const p = await open(b, {}, { 'harrier.music2': JSON.stringify(s) }); await p.mouse.click(5, 300); await wait(600); const d = await look(p); say(`left ${n}: stays quiet`, !d.on, d); await p.context().close();
    }
    { // the browser stops it (a call, another app), and the player comes back
      const p = await open(b); await p.mouse.click(5, 300); await wait(500); await p.evaluate(async () => { const { music } = await import('/js/music/index.js'); await music._debug().ac.suspend(); }); await wait(200);
      await p.mouse.click(5, 300); await wait(500); const d = await look(p); say('stopped by the browser, then a press: music', d.on, d);
      await p.evaluate(async () => { const { music } = await import('/js/music/index.js'); await music._debug().ac.suspend(); document.dispatchEvent(new Event('visibilitychange')); }); await wait(600); const e = await look(p); say('stopped, then the tab shown again: music', e.on, e); await p.context().close();
    }
  });
  await go(['--autoplay-policy=no-user-gesture-required'], async (b) => { const p = await open(b); await wait(800); const d = await look(p); say('a browser that lets it: music at once', d.on, d); });
  server.close(); console.log(bad ? `${bad} bad` : 'all ok'); process.exit(bad ? 1 : 0);
})();
