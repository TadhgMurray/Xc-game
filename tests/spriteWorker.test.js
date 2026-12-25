// The sprite worker (js/spriteWorker.js): a runner's sprite is the same pixels made there or on the page, so nobody's
// singlet changes at its edges with where it was made; and a browser with no OffscreenCanvas still draws them. In a real
// browser, since it is the browser's canvas that differed: skipped where there is none (Playwright and its Chromium).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const ROOT = new URL('..', import.meta.url);
/** @type {any} */ let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* (none here) */ }

/** a page of the repository's own in a browser, with nothing on it @param {(pg: any) => Promise<void>} use @param {boolean} bare no OffscreenCanvas */
async function onPage(use, bare) {
  const srv = http.createServer(async (q, r) => {
    const p = (q.url ?? '/').split('?')[0];
    if (p === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><body></body>'); return; }
    try {
      const b = await readFile(new URL('.' + p, ROOT));
      r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); r.end(b);
    } catch { r.statusCode = 404; r.end(); }
  });
  await new Promise((r) => { srv.listen(0, '127.0.0.1', () => r(null)); });
  const b = await chromium.launch();
  try {
    const pg = await b.newPage();
    if (bare) await pg.addInitScript(() => { delete (/** @type {any} */ (globalThis)).OffscreenCanvas; });
    await pg.goto(`http://127.0.0.1:${/** @type {any} */ (srv.address()).port}/`);
    await use(pg);
  } finally { await b.close(); srv.close(); }
}

/** (in the page) runners of every singlet, from behind and from the side, at many sizes: made here, and by the worker */
async function compare() {
  const { spritePixels, drawOf } = await import(/** @type {any} */ ('/js/render/spriteBake.js'));
  const kinds = { page: 0, off: 0 }, get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = /** @type {any} */ (function (/** @type {any[]} */ ...a) { kinds.page++; return get.apply(/** @type {any} */ (this), /** @type {any} */ (a)); });
  const O = /** @type {any} */ (globalThis).OffscreenCanvas;
  if (O) { const g = O.prototype.getContext; O.prototype.getContext = function (/** @type {any[]} */ ...a) { kinds.off++; return g.apply(this, a); }; }
  // (two of them, as from 6 cores up: each makes every one)
  const hands = [1, 2].map(() => new Worker('/js/spriteWorker.js', { type: 'module' }));
  const ask = (/** @type {Worker} */ w, /** @type {any} */ m) => new Promise((r, x) => {
    w.onmessage = (e) => (e.data.err ? x(new Error(e.data.err)) : r(e.data)); w.onerror = (e) => x(new Error(e.message)); w.postMessage(m);
  });
  const out = { n: 0, empty: /** @type {string[]} */ ([]), differ: /** @type {string[]} */ ([]), kinds };
  let i = 0;
  for (const style of ['plain', 'sash', 'band', 'stripe', 'yoke']) {
    for (const k of [11, 14, 19, 26, 37, 52, 78]) {
      for (const kind of ['b', 's']) {
        for (const f of [1, 2]) {
          i++;
          const look = { height: 1.65 + (i % 5) * 0.05, skin: ['#f6d7bd', '#8d5a3b', '#c68642'][i % 3], hair: '#2b1b10', hairStyle: ['short', 'long', 'buzz'][i % 3], shoe: '#f2f2f2', sock: '#ffffff', gait: 1, arm: 1 };
          const kit = { primary: ['#232d4b', '#ffffff', '#7a1f2b'][i % 3], secondary: ['#f84c1e', '#b7a57a'][i % 2], style, shorts: '#131929' };
          const kk = k * f, at = (i * 5) % 16, px = 1 / kk;
          const spec = kind === 'b'
            ? { kind, k: kk, at, look, kit, o: { gloves: false, bonk: false, bib: i % 2 === 0, hurdle: 0, turn: (i % 3) - 1, head: 1.1, px, headband: false } }
            : { kind, k: kk, at, look, kit, pose: { height: look.height, gait: 1, arm: 1, intensity: 1, lean: 0.07, bonk: 0, walk: 0 }, o: { gloves: false, phase: at / 16, noBib: k < 14, head: 1.15, px, headband: false } };
          const W = Math.ceil(k * (kind === 'b' ? 0.95 : 1.9)) + 4, H = Math.ceil(k * 2.05) + 4, box = [W, H, Math.ceil(W / 2), H - 2];
          const o = { ss: kk > 24 ? 1 : 2, cover: kk > 24 ? 1 : 2 };
          const a = spritePixels(box, f, drawOf(spec), o, 1), B = await Promise.all(hands.map((w) => ask(w, { id: i, box, f, o, sun: 1, spec })));
          const same = (/** @type {Uint32Array} */ p, /** @type {Uint32Array} */ q) => p.length === q.length && p.every((v, j) => v === q[j]);
          out.n++;
          if (a.px.filter((/** @type {number} */ v) => v >>> 24).length < kk * kk * 0.1) out.empty.push(`${kind} ${style} ${k} f${f}`);
          if (B.some((b) => !same(a.px, b.px) || !same(a.pp, b.pp ?? b.px))) out.differ.push(`${kind} ${style} ${k} f${f}`);
        }
      }
    }
  }
  return out;
}

const skip = chromium ? false : 'no Playwright here';
test("a runner's sprite is the same pixels made on the page or on either worker", { skip }, () => onPage(async (pg) => {
  const r = await pg.evaluate(compare);
  assert.equal(r.n, 140); assert.deepEqual(r.empty, [], 'all of them drawn');
  assert.deepEqual(r.differ, []);
}, false));

test("with no OffscreenCanvas runners are drawn on the page's own canvas, as they were", { skip }, () => onPage(async (pg) => {
  const r = await pg.evaluate(compare);
  assert.deepEqual(r.empty, [], 'all of them drawn');
  assert.ok(r.kinds.page > 0 && r.kinds.off === 0, "on the page's canvas");
  assert.ok(r.differ.length > 0, "(whose clip's edges are smoothed: the difference the test above is there for)");
}, true));
