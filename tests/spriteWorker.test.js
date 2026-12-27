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
  const { PixelImage } = await import(/** @type {any} */ ('/js/render/pixelImage.js'));
  const { openLot } = await import(/** @type {any} */ ('/js/render/spriteLot.js'));
  const kinds = { page: 0, off: 0 }, get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = /** @type {any} */ (function (/** @type {any[]} */ ...a) { kinds.page++; return get.apply(/** @type {any} */ (this), /** @type {any} */ (a)); });
  const O = /** @type {any} */ (globalThis).OffscreenCanvas;
  if (O) { const g = O.prototype.getContext; O.prototype.getContext = function (/** @type {any[]} */ ...a) { kinds.off++; return g.apply(this, a); }; }
  // (two of them, as with ?twocrew=1: each makes every one)
  const hands = [1, 2].map(() => new Worker('/js/spriteWorker.js', { type: 'module' }));
  const ask = (/** @type {Worker} */ w, /** @type {any} */ m) => new Promise((r, x) => {
    w.onmessage = ({ data: { buf, pics } }) => openLot(buf, (/** @type {number} */ i, /** @type {number} */ _id, /** @type {any} */ a) => (a ? r({ ...a, pic: pics?.[i] }) : x(new Error('not made')))); w.onerror = (e) => x(new Error(e.message)); w.postMessage([m]);
  });
  const canvas = (/** @type {number} */ w, /** @type {number} */ h) => /** @type {CanvasRenderingContext2D} */ (Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true }));
  const pictureOf = (/** @type {any} */ a, /** @type {number} */ W, /** @type {number} */ H) => {
    const x = canvas(W, H), c = a.cut ?? [0, 0, W, H], f = a.px === a.pp ? 1 : 0; // (f 1: only the box cut)
    x.putImageData(new ImageData(new Uint8ClampedArray(a.pp.buffer, a.pp.byteOffset, a.pp.length * 4), f ? c[2] - c[0] : W), f ? c[0] : 0, f ? c[1] : 0);
    return x.canvas;
  };
  /** over grass, as it is and at a stand-in's size @param {any} pic @param {number} W @param {number} H */
  const drawn = (pic, W, H) => {
    const x = canvas(W * 2, H * 3); x.imageSmoothingEnabled = false; x.fillStyle = '#5b8a3c'; x.fillRect(0, 0, W * 2, H * 3); x.drawImage(pic, 0, 0); x.drawImage(pic, 0, H, W * 1.12, H * 1.12);
    return new Uint32Array(x.getImageData(0, 0, W * 2, H * 3).data.buffer);
  };
  const out = { n: 0, pics: 0, empty: /** @type {string[]} */ ([]), differ: /** @type {string[]} */ ([]), kinds };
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
            ? { kind, k: kk, at, look, kit, o: { wear: null, bonk: false, bib: i % 2 === 0, hurdle: 0, turn: (i % 3) - 1, head: 1.1, px, headband: false } }
            : { kind, k: kk, at, look, kit, pose: { height: look.height, gait: 1, arm: 1, intensity: [1, 1.22, 1.45][i % 3], lean: ((i % 7) - 1) * 0.07, bonk: i % 8 === 1, walk: i % 9 === 2 }, o: { wear: i % 3 === 1 ? { under: '#24262d', tights: null, sleeves: null, gloves: true, eyes: 'sun', oil: false, code: 'x' } : null, baton: i % 4 === 1 ? '#e2231a' : undefined, phase: at / 16, noBib: k < 14, head: 1.15, px, headband: i % 6 === 1 } };
          const W = Math.ceil(k * (kind === 'b' ? 0.95 : 1.9)) + 4, H = Math.ceil(k * 2.05) + 4, box = [W, H, Math.ceil(W / 2), H - 2];
          const o = { ss: kk > 24 ? 1 : 2, cover: kk > 24 ? 1 : 2 };
          const a = spritePixels(box, f, drawOf(spec), o, 1), B = await Promise.all(hands.map((w) => ask(w, { id: i, box, f, o, sun: 1, spec })));
          const same = (/** @type {Uint32Array} */ p, /** @type {Uint32Array} */ q) => p.length === q.length && p.every((v, j) => v === q[j]);
          out.n++;
          if (a.px.filter((/** @type {number} */ v) => v >>> 24).length < kk * kk * 0.1) out.empty.push(`${kind} ${style} ${k} f${f}`);
          if (B.some((b) => !same(a.px, b.px) || !same(a.pp, b.pp ?? b.px))) out.differ.push(`${kind} ${style} ${k} f${f}`);
          // (the side view's come with a picture of them to draw: the same on a canvas as one made of the pixels here)
          if (kind === 's' && B.every((b) => b.pic)) {
            out.pics++;
            const mine = drawn(pictureOf(a, W, H), W, H);
            if (B.some((b) => !same(drawn(b.pic, W, H), mine))) out.differ.push(`picture ${style} ${k} f${f}`);
            // (and their colors: the ones the page would find in it, in the box of what is drawn, first seen first; and the outline)
            const im = new PixelImage(W, H, a.pp, a.cut), /** @type {Set<number>} */ cols = new Set();
            for (let y = im.by0; y < im.by1; y++) for (let x = im.bx0; x < im.bx1; x++) { const v = a.pp[im.at(x, y)]; if (v >>> 24) cols.add(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255)); }
            if (B.some((b) => String([...b.cols]) !== String([...cols]))) out.differ.push(`colors ${style} ${k} f${f}`);
            if (B.some((b) => String([...b.prof]) !== String([...im.prof]))) out.differ.push(`outline ${style} ${k} f${f}`);
          }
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
  assert.equal(r.pics, 70, 'and the side view\'s pictures');
}, false));

/** (in the page) sixty asked for in one message, their buffers sent back to be filled again, one of them nonsense: each back once, as it would be alone, in how many messages */
async function lots() {
  const { openLot } = await import(/** @type {any} */ ('/js/render/spriteLot.js'));
  const ask = (/** @type {number} */ k) => ({ box: [k + 4, k * 2 + 8, (k + 4) >> 1, k * 2 + 6], f: 1, o: { ss: 1, cover: 1 }, sun: 1, spec: { kind: 'b', k, at: k % 16,
    look: { height: 1.7, skin: '#c68642', hair: '#2b1b10', hairStyle: 'short', shoe: '#f2f2f2', sock: '#ffffff' }, kit: { primary: '#232d4b', secondary: '#f84c1e', style: 'plain', shorts: '#131929' },
    o: { wear: null, bonk: false, bib: true, hurdle: 0, turn: 0, head: 1.1, px: 1 / k, headband: false } } });
  const w = new Worker('/js/spriteWorker.js', { type: 'module' }), sum = (/** @type {any} */ a) => (!a ? 'bad' : a.px.reduce((/** @type {number} */ s, /** @type {number} */ v) => (Math.imul(s, 31) + v) | 0, a.px.length));
  const go = (/** @type {any[]} */ Q) => new Promise((r, x) => {
    const got = /** @type {any[]} */ ([]); let msgs = 0;
    w.onerror = (e) => x(new Error(e.message));
    w.onmessage = ({ data: { buf } }) => {
      msgs++; openLot(buf, (/** @type {number} */ _i, /** @type {number} */ id, /** @type {any} */ a) => got.push([id, sum(a)]));
      w.postMessage([{ back: [buf] }], [buf]); // (to be filled again: whatever was in it is written over)
      if (got.length >= Q.length) r({ msgs, got });
    };
    w.postMessage(Q);
  });
  const Q = Array.from({ length: 60 }, (_, i) => (i === 30 ? { id: i, box: [8, 8, 4, 6], f: 1, o: {}, sun: 1, spec: null } : { id: i, ...ask(14 + i) }));
  const all = /** @type {any} */ (await go(Q)), one = [];
  for (const q of Q) one.push(.../** @type {any} */ (await go([q])).got);
  return { all, one };
}
test('many asked for at once come back each once, the same as alone, in far fewer messages', { skip }, () => onPage(async (pg) => {
  const { all, one } = await pg.evaluate(lots);
  assert.deepEqual(all.got, one); assert.equal(one[30][1], 'bad'); assert.equal(new Set(one.map((/** @type {any} */ a) => a[1])).size, 60);
  assert.ok(all.msgs < 45, `${all.msgs} messages`);
}, false));

test("the crowd's voices made on their worker are the ones made on the page", { skip }, () => onPage(async (pg) => {
  const r = await pg.evaluate(async () => {
    const { crowdSamples } = await import(/** @type {any} */ ('/js/voices.js')), V = crowdSamples();
    let a = V.next(); while (!a.done) a = V.next();
    const w = new Worker('/js/voiceWorker.js', { type: 'module' });
    const b = await new Promise((r, x) => { w.onmessage = (e) => r(e.data); w.onerror = (e) => x(new Error(e.message)); });
    return { n: b.map((/** @type {any} */ s) => s.length), same: a.value.every((/** @type {any} */ s, /** @type {number} */ i) => s.every((/** @type {number} */ v, /** @type {number} */ j) => v === b[i][j])), loud: a.value.map((/** @type {any} */ s) => Math.max(...s.map(Math.abs))) };
  });
  assert.deepEqual(r.n, [88200, 88200]); assert.ok(r.same);
  assert.ok(Math.abs(r.loud[0] - 0.8) < 1e-3 && Math.abs(r.loud[1] - 0.9) < 1e-3, String(r.loud));
}, false));

test("with no OffscreenCanvas runners are drawn on the page's own canvas, as they were", { skip }, () => onPage(async (pg) => {
  const r = await pg.evaluate(compare);
  assert.deepEqual(r.empty, [], 'all of them drawn');
  assert.ok(r.kinds.page > 0 && r.kinds.off === 0, "on the page's canvas");
  assert.ok(r.differ.length > 0, "(whose clip's edges are smoothed: the difference the test above is there for)");
}, true));
