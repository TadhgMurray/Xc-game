// Count what a graphics card has to do for a frame of the behind view. Nothing is timed: this is for a machine with no GPU.
//
//   node tools/gpucount.cjs [--course vcp,mtsac,crystal] [--size desk,phone,full,odd] [--only start200,bend200,fast200x16]
//                           [--frames 3] [--root .] [--seed 1] [--json out.json] [--shots dir] [--detail 1]
//   node tools/gpucount.cjs --compare dirA dirB
//   node tools/gpucount.cjs --sweep 60 --off hide [--course ...] [--size ...] [--part 0,1]
//
// --sweep N --off NAME: nothing counted; at N places along each race the 3D ground is drawn twice in the same page, as it is and
// with GroundGL's NAME (something that leaves out work) set to null, and the pixels that differ are counted. Unlike two runs
// compared, nothing else can differ. For a phone and a desktop's picture, and with the lens looking a little off each way.
// The places are spread evenly from the start to 3 s past the line. --part 0.25,0.5: only that stretch of the race.
//
// --ways N --query '&onegl=1': at N places along each race, the finished picture drawn the usual way and in one WebGL context
// (js/render/oneGL.js), and the pixels that differ; the usual way is drawn twice as well, to show the frame repeats itself.
// On a page not a whole number of art pixels wide the last column of them is only part covered, and holds something of the frame
// before in the usual way; the palette pass, which looks at a pixel's neighbors, can carry that one column in. Those two are
// counted apart.
// --ways N --off NAME: the same, of the finished picture with GroundGL's NAME set to null (first) and as it is.
//
// --ways N --whole 1 [--speed 2] [--query '&worker']: the same, of the sprites on the atlas as they are (only the box of each that
// has anything in it) against each with the empty pixels around it, drawn from the same frame and from the same place there.
//
// The page is told it has a GPU, so it takes the way players' machines go (as perf.cjs does), and its WebGL calls are
// really made. Every triangle sent for the ground and the sprites is read back from its buffers and drawn again here, in
// the order sent, with the depth test and the culling the page asked for. From that: how many pixels each program shades,
// how many of those are still seen at the end, how many triangles are off the picture, facing away, too small to hold a
// pixel's middle, or wholly behind something. Left out: the holes in near trees' crowns and in sprites (discard), so what
// shows through those counts as hidden; and the rope's lines and the highways' cars, which are counted but not drawn.
// "shaded" is what a card shades if it tests depth before shading, a pixel at a time (cards shade in twos by two, so
// triangles near a pixel in size cost up to four times this).
//
// --shots: the race's canvas after each frame counted, as raw pixels, for --compare to count the pixels that differ.
const http = require('http'), fs = require('fs'), path = require('path');

const cmp = process.argv.indexOf('--compare');
if (cmp > 0) {
  const [a, b] = process.argv.slice(cmp + 1), F = fs.readdirSync(a).filter((f) => f.endsWith('.rgba')).sort();
  let bad = 0, all = 0, miss = 0;
  for (const f of F) {
    if (!fs.existsSync(path.join(b, f))) { console.log(`${f}: not in ${b}`); miss++; continue; }
    const A = fs.readFileSync(path.join(a, f)), B = fs.readFileSync(path.join(b, f));
    if (A.length !== B.length) { console.log(`${f}: another size`); miss++; continue; }
    let n = 0, top = 0;
    for (let i = 0; i < A.length; i += 4) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); if (d) { n++; top = Math.max(top, d); } }
    all += A.length / 4; bad += n; if (n) console.log(`${f}: ${n} of ${A.length / 4} pixels differ, by up to ${top}`);
  }
  console.log(`${F.length} pictures, ${bad} of ${all} pixels differ${miss ? `, ${miss} NOT COMPARED` : ''}`);
  process.exit(bad || miss || !F.length ? 1 : 0);
}

const { chromium } = require('playwright'), { find } = require('./pagekit.cjs');
const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ')]; }));
const opt = (k, d) => (k in A ? A[k] : d);
const root = path.resolve(opt('root', path.join(__dirname, '..'))), seed = +opt('seed', 1), N = +opt('frames', 3), shots = opt('shots', '');
if (shots) fs.mkdirSync(shots, { recursive: true });
const SIZE = { desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  // (a page a whole number of art pixels wide, as phone is and desk is not; and a phone that is not)
  full: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }, odd: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true } };
const only = opt('only', '').split(',').filter(Boolean);
const SCEN = [{ k: 'start200', at: 'start', speed: 1 }, { k: 'fast200x16', at: 100, speed: 16 }, { k: 'bend200', at: 'bend', speed: 2 }].filter((s) => !only.length || only.includes(s.k));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

/** in the page before anything else */
function patch(seed) {
  let a = seed >>> 0; globalThis.__reseed = (n) => { a = n >>> 0; };
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let clock = 0; performance.now = () => (clock += 0.02); // (whatever is done within a time budget: the same every run)
  try { localStorage.setItem('harrier.steer', JSON.stringify('assist')); } catch { /* */ }
  const G = WebGL2RenderingContext.prototype, o = {};
  for (const k of Object.getOwnPropertyNames(G)) { const d = Object.getOwnPropertyDescriptor(G, k); if (typeof d.value === 'function') o[k] = d.value; }
  const NEAR = 0.35, mem = new Map(), kinds = new WeakMap(), srcOf = new WeakMap(), ctxs = new Map(), els = new Map();
  /** @type {any} */ let R = null;
  const K = (globalThis.__C = { skip: '', kinds, seen: () => Z, tris: () => tris, mem: () => {
    let tex = 0, buf = 0; const L = [];
    for (const [k, v] of mem) { if (v.dead) continue; if (v.tex) { tex += v.b * (v.mip ? 4 / 3 : 1); L.push([v.n, Math.round(v.b * (v.mip ? 4 / 3 : 1))]); } else buf += v.b; void k; }
    return { tex, buf, big: L.sort((x, y) => y[1] - x[1]).slice(0, 8) };
  }, begin() { R = { prog: {}, calls: {}, draws: 0, order: [], c2d: { copies: [], fills: 0, strokes: 0, clips: 0, rects: 0, images: 0, imgPx: 0, saves: 0 }, up: { buf: 0, tex: 0, canvas: 0, n: 0 }, sync: {}, meshes: [] }; Z = null; },
  end() { const r = R; R = null; r.seen = finish(); Z = null; return r; } });
  const id = (gl) => { let n = ctxs.get(gl); if (n == null) { n = ctxs.size; ctxs.set(gl, n); } return n; };
  const use = (n) => { if (R && R.order[R.order.length - 1] !== n) R.order.push(n); };
  const call = (k) => { if (R) R.calls[k] = (R.calls[k] ?? 0) + 1; };

  // ---- the pictures drawn again
  /** the ground's picture: each pixel's depth (one over it: larger is nearer), which triangle is there, how often shaded */
  let Z = null, tris = [];
  const canvasZ = (gl) => { const w = gl.canvas.width, h = gl.canvas.height; if (!Z || Z.w !== w || Z.h !== h) { Z = { w, h, d: new Float32Array(w * h), who: new Int32Array(w * h).fill(-1), n: new Uint16Array(w * h), spr: new Uint16Array(w * h) }; tris = []; } return Z; };
  const finish = () => {
    if (!Z) return null;
    const live = new Set(), by = {}; let cov = 0, sh = 0, hi = 0, sp = 0, spc = 0;
    for (let i = 0; i < Z.d.length; i++) { const t = Z.who[i]; if (t >= 0) { cov++; live.add(t); by[tris[t]] = (by[tris[t]] ?? 0) + 1; } sh += Z.n[i]; hi = Math.max(hi, Z.n[i]); sp += Z.spr[i]; if (Z.spr[i]) spc++; }
    const vis = {}; for (const t of live) vis[tris[t]] = (vis[tris[t]] ?? 0) + 1;
    return { px: Z.d.length, cov, shaded: sh, max: hi, seenPx: by, seenTris: vis, sprPx: sp, sprCov: spc };
  };
  const cache = new WeakMap();
  /** a buffer's numbers (kept, until it is written to again) */
  const read = (gl, buf, target, T) => {
    let c = cache.get(buf);
    const n = o.getBufferParameter.call(gl, target, 0x8764);
    if (!c || c.length * 4 !== n || !(c instanceof T)) { c = new T(n >> 2); o.getBufferSubData.call(gl, target, 0, c); cache.set(buf, c); }
    return c;
  };
  const touch = (gl, target) => { const b = o.getParameter.call(gl, target === 0x8892 ? 0x8894 : 0x8895); if (b) cache.delete(b); };
  const X = new Float64Array(3), Y = new Float64Array(3), I3 = new Float64Array(3);
  /** a triangle on the picture: its pixels tested and, if solid, kept; 0 no pixel, 1 all hidden, 2 some drawn */
  const raster = (S, t, write, plane) => {
    let x0 = Math.min(X[0], X[1], X[2]), x1 = Math.max(X[0], X[1], X[2]), y0 = Math.min(Y[0], Y[1], Y[2]), y1 = Math.max(Y[0], Y[1], Y[2]);
    x0 = Math.max(0, Math.ceil(x0 - 0.5)); y0 = Math.max(0, Math.ceil(y0 - 0.5)); x1 = Math.min(S.w - 1, Math.floor(x1 - 0.5)); y1 = Math.min(S.h - 1, Math.floor(y1 - 0.5));
    if (x0 > x1 || y0 > y1) return 0;
    const ar = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (!ar) return 0;
    let any = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const a = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / ar, b = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / ar, c = 1 - a - b;
      if (a < 0 || b < 0 || c < 0) continue;
      any ||= 1; R.cover++;
      const z = a * I3[0] + b * I3[1] + c * I3[2], q = y * S.w + x;
      if (z < S.d[q] - 1e-7) continue;
      any = 2; plane[q]++; R.shade++;
      if (write) { S.d[q] = z; }
      if (t >= 0) S.who[q] = t;
    }
    return any;
  };
  const labels = new Map();
  /** a draw of the ground's or the sprites' triangles, counted */
  const count = (gl, mode, n, off) => {
    const pr = o.getParameter.call(gl, 0x8b8d), kind = kinds.get(pr) ?? '?';
    const e = (R.prog[kind] ??= { draws: 0, tris: 0, verts: 0, off: 0, away: 0, none: 0, hid: 0, small: 0, shade: 0, cover: 0, lines: 0 });
    e.draws++; R.draws++; 
    if (mode !== 4) { e.lines += n / 2; return; }
    e.tris += n / 3;
    if (kind !== 'solid' && kind !== 'lace' && kind !== 'tree' && kind !== 'sprite') return;
    const S = canvasZ(gl), vb = o.getVertexAttrib.call(gl, 0, 0x889f), stride = o.getVertexAttrib.call(gl, 0, 0x8624) / 4;
    const eb = o.getParameter.call(gl, 0x8895), I = read(gl, eb, 0x8893, Uint32Array), was = o.getParameter.call(gl, 0x8894);
    o.bindBuffer.call(gl, 0x8892, vb); const V = read(gl, vb, 0x8892, Float32Array); o.bindBuffer.call(gl, 0x8892, was);
    const U = (k) => { let L = labels.get(pr); if (!L) labels.set(pr, L = {}); L[k] ??= o.getUniformLocation.call(gl, pr, k); return L[k] ? o.getUniform.call(gl, pr, L[k]) : null; };
    const write = o.getParameter.call(gl, 0x0b72), cull = o.isEnabled.call(gl, 0x0b44), first = off / 4, uniq = new Set();
    R.shade = 0; R.cover = 0;
    let off0 = 0, away = 0, none = 0, hid = 0, small = 0;
    if (kind === 'sprite') {
      // (which attribute is number 0 is the linker's to say: the corners start at 0 of each SPR)
      for (let k = first; k < first + n; k += 3) {
        for (let t = 0; t < 3; t++) { const p = I[k + t] * stride; uniq.add(I[k + t]); X[t] = V[p]; Y[t] = V[p + 1]; I3[t] = V[p + 2]; }
        if (X[0] === X[2] && Y[0] === Y[2] || X[1] === X[2] && Y[1] === Y[2]) { none++; continue; }
        const r = raster(S, -1, false, S.spr); if (!r) none++; else if (r === 1) hid++;
      }
    } else {
      const c = U('uCam'), ro = U('uRot'), l = U('uLens'), sz = U('uSize'), bi = U('uBias') ?? [0, 0], P = [];
      const seen = new Map();
      const at = (i) => { let q = seen.get(i); if (q) return q; const p = i * stride, dx = V[p] - c[0], dy = V[p + 1] - c[1], dz = V[p + 2] - c[2], f = dx * ro[0] + dy * ro[1];
        q = [dx * ro[1] - dy * ro[0], f * ro[3] + dz * ro[2], f * ro[2] - dz * ro[3]]; seen.set(i, q); return q; };
      const put = (t, q) => { X[t] = (l[0] + l[2] * q[0] / q[2]) * l[3]; Y[t] = (l[1] - l[2] * q[1] / q[2]) * l[3]; const cp = Math.max(q[2], NEAR); I3[t] = 1 / Math.max(cp * (1 - bi[0]) - bi[1], NEAR); };
      for (let k = first; k < first + n; k += 3) {
        const q = [at(I[k]), at(I[k + 1]), at(I[k + 2])], id = tris.length; tris.push(kind);
        const out = (f) => q.every(f), W = sz[0] / l[3], H = sz[1] / l[3];
        if (out((v) => v[2] < NEAR) || out((v) => l[0] * v[2] + l[2] * v[0] < 0) || out((v) => (W - l[0]) * v[2] - l[2] * v[0] < 0) || out((v) => l[1] * v[2] - l[2] * v[1] < 0) || out((v) => (H - l[1]) * v[2] + l[2] * v[1] < 0)) { off0++; continue; }
        P.length = 0; // (cut at the near plane)
        for (let t = 0; t < 3; t++) { const a = q[t], b = q[(t + 1) % 3]; if (a[2] >= NEAR) P.push(a); if ((a[2] >= NEAR) !== (b[2] >= NEAR)) { const u = (NEAR - a[2]) / (b[2] - a[2]); P.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, NEAR]); } }
        let res = 0, ar = 0;
        for (let t = 1; t + 1 < P.length; t++) {
          put(0, P[0]); put(1, P[t]); put(2, P[t + 1]);
          const s = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); ar += s;
          if (cull && s >= 0) { res = -1; break; } // (rows run down here: counterclockwise is negative)
          res = Math.max(res, raster(S, id, write, S.n));
        }
        if (Math.abs(ar) < 2) small++;
        if (res === -1) away++; else if (res === 0) none++; else if (res === 1) hid++;
      }
      for (const i of seen.keys()) uniq.add(i);
    }
    e.verts += uniq.size; e.off += off0; e.away += away; e.none += none; e.hid += hid; e.small += small; e.shade += R.shade; e.cover += R.cover;
    R.meshes.push({ kind, tris: n / 3, verts: uniq.size, off: off0, away, none, hid, shade: R.shade, cover: R.cover });
  };

  // ---- the calls
  G.getParameter = function (p) { if (R && p !== 0x9246) { call('getParameter'); R.sync.getParameter = (R.sync.getParameter ?? 0) + 1; } return p === 0x9246 || p === 0x1f01 ? 'A GPU (tools/gpucount.cjs)' : o.getParameter.call(this, p); };
  G.shaderSource = function (s, src) { srcOf.set(s, src); return o.shaderSource.call(this, s, src); };
  G.linkProgram = function (p) {
    const src = (o.getAttachedShaders.call(this, p) ?? []).map((s) => srcOf.get(s) ?? '').join('\n');
    kinds.set(p, /uniform vec4 uGrid;/.test(src) ? 'solid' : /sampler2D tN/.test(src) ? 'lace' : /out vec3 vCol/.test(src) ? 'tree' : /aZF/.test(src) ? 'car' : /aZA/.test(src) ? 'sprite'
      : /sampler2D proxy/.test(src) ? 'fine' : /sampler2D lut/.test(src) ? 'palette' : /gl_PointSize/.test(src) ? 'cells' : 'other');
    return o.linkProgram.call(this, p);
  };
  const skip = (gl) => K.skip && kinds.get(o.getParameter.call(gl, 0x8b8d)) === K.skip;
  G.drawElements = function (m, n, t, f) { if (skip(this)) return; use(id(this)); call('draw'); if (R) count(this, m, n, f); return o.drawElements.call(this, m, n, t, f); };
  G.drawElementsInstanced = function (m, n, t, f, c) { use(id(this)); call('draw'); if (R) { const e = (R.prog.car ??= { draws: 0, tris: 0 }); e.draws++; R.draws++; e.tris += n / 3 * c; } return o.drawElementsInstanced.call(this, m, n, t, f, c); };
  G.drawArrays = function (m, f, n) { use(id(this)); call('draw'); if (R) { const k = kinds.get(o.getParameter.call(this, 0x8b8d)) ?? '?', e = (R.prog[k] ??= { draws: 0, tris: 0, shade: 0 }); e.draws++; R.draws++; if (m === 4) { const v = o.getParameter.call(this, 0x0ba2); e.tris += n / 3; e.shade = (e.shade ?? 0) + v[2] * v[3]; } else e.shade = (e.shade ?? 0) + n; } return o.drawArrays.call(this, m, f, n); };
  G.getExtension = function (n) {
    const e = o.getExtension.call(this, n), gl = this;
    if (n !== 'WEBGL_multi_draw' || !e || e.__c) return e;
    const f = e.multiDrawElementsWEBGL.bind(e);
    return { __c: 1, multiDrawElementsWEBGL: (m, c, co, t, of, oo, k) => { if (skip(gl)) return; use(id(gl)); call('draw'); if (R) { const d = R.draws; for (let i = 0; i < k; i++) count(gl, m, c[co + i], of[oo + i]); R.draws = d + 1; } f(m, c, co, t, of, oo, k); } };
  };
  G.clear = function (b) { use(id(this)); call('clear'); return o.clear.call(this, b); };
  const texAt = (gl) => o.getParameter.call(gl, 0x8069);
  const canvas = (x) => x instanceof HTMLCanvasElement || x instanceof HTMLImageElement || (typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap);
  G.texImage2D = function (...v) { const x = v[v.length - 1], w = v.length === 6 ? x.width : v[3], h = v.length === 6 ? x.height : v[4], t = texAt(this); if (t) mem.set(t, { tex: 1, b: w * h * 4, n: `${w}x${h}` }); sent(this, x, w, h); return o.texImage2D.apply(this, v); };
  G.texSubImage2D = function (...v) { const x = v[6 + (v.length > 7 ? 2 : 0)] ?? v[v.length - 1], can = v.length === 7; sent(this, can ? v[6] : x, can ? v[6].width : v[4], can ? v[6].height : v[5]); return o.texSubImage2D.apply(this, v); };
  const sent = (gl, x, w, h) => { use(id(gl)); call('texUpload'); if (R && x) { R.up.n++; if (canvas(x)) { R.up.canvas += w * h * 4; use(`c${idC(x)}`); use(id(gl)); } else R.up.tex += w * h * 4; } };
  G.generateMipmap = function (t) { const x = mem.get(texAt(this)); if (x) x.mip = 1; return o.generateMipmap.call(this, t); };
  G.deleteTexture = function (t) { const x = mem.get(t); if (x) x.dead = 1; return o.deleteTexture.call(this, t); };
  G.bufferData = function (...v) { const b = o.getParameter.call(this, v[0] === 0x8892 ? 0x8894 : 0x8895), y = v[1], s = typeof y === 'number' ? y : v[4] ? v[4] * y.BYTES_PER_ELEMENT : y.byteLength; if (b) mem.set(b, { b: s }); touch(this, v[0]); call('bufferData'); if (R && typeof y !== 'number') R.up.buf += s; return o.bufferData.apply(this, v); };
  G.bufferSubData = function (...v) { touch(this, v[0]); call('bufferSubData'); if (R) R.up.buf += v[4] ? v[4] * v[2].BYTES_PER_ELEMENT : v[2].byteLength; return o.bufferSubData.apply(this, v); };
  for (const k of ['readPixels', 'getError', 'finish', 'flush', 'fenceSync', 'clientWaitSync', 'getSyncParameter', 'getProgramParameter', 'getShaderParameter', 'getUniformLocation', 'getAttribLocation', 'checkFramebufferStatus']) {
    G[k] = function (...v) { if (R) { call(k); R.sync[k] = (R.sync[k] ?? 0) + 1; } return o[k].apply(this, v); };
  }
  for (const k of Object.keys(o)) if (/^(useProgram|bind|enable$|disable$|uniform|depth|blend|colorMask|viewport|scissor|activeTexture|pixelStorei|clearColor|texParameter)/.test(k) && G[k] === o[k]) G[k] = function (...v) { call(k); return o[k].apply(this, v); };
  // ---- the 2D canvas
  const C = CanvasRenderingContext2D.prototype, di = C.drawImage, gc = HTMLCanvasElement.prototype.getContext, isGL = new WeakSet();
  const idC = (c) => { let n = els.get(c); if (n == null) { n = els.size; els.set(c, n); } return n; };
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (/webgl/.test(t)) isGL.add(this); return gc.call(this, t, ...r); };
  C.drawImage = function (i, ...r) {
    if (R && this.canvas) { const [w, h] = r.length === 8 ? [r[6], r[7]] : r.length === 4 ? [r[2], r[3]] : [i.width, i.height], m = this.getTransform(), px = Math.min(Math.abs(w * h * (m.a * m.d - m.b * m.c)), this.canvas.width * this.canvas.height);
      if (isGL.has(i)) R.c2d.copies.push([idC(i), this.canvas.width, Math.round(w), Math.round(h)]); else { R.c2d.images++; R.c2d.imgPx += px; } use(`c${idC(this.canvas)}`); }
    return di.call(this, i, ...r);
  };
  for (const [k, n] of [['fill', 'fills'], ['stroke', 'strokes'], ['clip', 'clips'], ['fillRect', 'rects'], ['save', 'saves']]) { const f = C[k]; C[k] = function (...v) { if (R) { R.c2d[n]++; if (k !== 'save' && k !== 'clip') use(`c${idC(this.canvas)}`); } return f.apply(this, v); }; }
}

(async () => {
  await new Promise((r) => (srv.listening ? r() : srv.once('listening', r)));
  // (--canvas gpu, under xvfb-run: 2D canvases drawn the way a GPU draws them, by a software one; headless, the processor draws them)
  const b = await chromium.launch(opt('canvas', '') === 'gpu' ? { headless: false, channel: 'chromium', args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader'] } : {}), all = [];
  for (const course of opt('course', 'vcp,mtsac,crystal').split(',')) for (const size of opt('size', 'desk,phone').split(',')) {
    const cx = await b.newContext(SIZE[size]), pg = await cx.newPage(), errs = [];
    pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.addInitScript(patch, seed);
    await pg.addInitScript((q) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, { kind: 'xc', course, div: 'colM', field: 'champ' });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/?film${opt('query', '')}`);
    await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300);
    const click = (sel) => pg.evaluate(([sel, n]) => { globalThis.__reseed(n); document.querySelector(sel).click(); }, [sel, seed]);
    await click('[data-go=quick]'); await find(pg, course); await pg.waitForSelector(`[data-course=${course}]`, { timeout: 20000 }); await click(`[data-course=${course}]`); await pg.waitForTimeout(300);
    await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await pg.waitForTimeout(300); await click('[data-o=go]');
    await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
    await pg.evaluate(async (seed) => {
      const S = globalThis.__film.screen, f = S.filmStep.bind(S), nap = () => new Promise((r) => setTimeout(r, 0));
      let k = 0; S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); };
      S.hud(0); for (let i = 0; i < 6000 && !S.state.warm; i++) { S.draw(0); S.hud(1 / 60); await nap(); }
      if (!S.state.warm) throw new Error('never warm');
      k = 0; for (let i = 0; i < 40; i++) { S.filmStep(0); await nap(); }
    }, seed);
    if (+opt('ways', 0)) {
      const r = await pg.evaluate(async ({ N, part, whole, speed, off }) => {
        const S = globalThis.__film.screen, sc = S.scene, race = S.race, D = race.track.D, nap = () => new Promise((r) => setTimeout(r, 0));
        const v = sc.chase, g = v.glv, part0 = off ? g[off] : null; if (off && !part0) throw new Error(`GroundGL has no ${off}`);
        const f = () => sc.follow ?? race.player, out = { n: 0, px: 0, worst: 0, frames: 0, control: 0, edge: 0, at: [], ways: {}, copies: [0, 0], faded: 0, top: 0 };
        const rc = document.createElement('canvas'), rx = rc.getContext('2d', { willReadFrequently: true }), go = sc.oneGo;
        // (a sprite see-through is where two ways of laying it over the ground could round apart: how many there were)
        const push = v.glv.push; v.glv.push = function (...a) { if (a[3] < 1) out.faded++; return push.apply(this, a); };
        // (--whole: the sprites on the atlas as they are, against each on it with all the empty pixels around it, no box to keep to)
        const en = g.spriteEntry, full = new WeakMap(); let trimmed = 0;
        const entryWhole = (c) => {
          let w = full.get(c); if (!w) { w = c; if (!c.px) { w = document.createElement('canvas'); w.width = c.width; w.height = c.height; w.getContext('2d').drawImage(c, 0, 0); }
            if (c.px) { const q = new Uint32Array(c.width * c.height); for (let y = c.by0; y < c.by1; y++) for (let x = c.bx0; x < c.bx1; x++) q[y * c.width + x] = c.px[c.at(x, y)];
              w = new c.constructor(c.width, c.height, q); w.bx0 = 0; w.by0 = 0; w.bx1 = c.width; w.by1 = c.height; trimmed++; }
            full.set(c, w); }
          const e = en.call(g, w); e.b0 = 0x80008000; e.b1 = 0x7fff7fff; if (c.px && !e.t) here.set(c, e); return e; };
        // each where it is, whole, but kept to its box, and all around the box and a pixel more spoiled (bright pink)
        const here = new Map(), at = (e) => [Math.round(e.u0 * g.atlasSz), Math.round(e.v0 * g.atlasH)], two = (x, y) => ((x & 0xffff) | (y << 16)) >>> 0;
        const spoil = () => { const gl = g.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.atlasTex); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
          for (const [c, e] of here) { if (!e.live) { here.delete(c); continue; } const [x, y] = at(e), q = new Uint32Array(c.width * c.height).fill(0xffff00ff), w = full.get(c);
            for (let j = Math.max(0, c.by0 - 1); j < Math.min(c.height, c.by1 + 1); j++) for (let i = Math.max(0, c.bx0 - 1); i < Math.min(c.width, c.bx1 + 1); i++) q[j * c.width + i] = w.px[j * c.width + i];
            if (c.bx1 > c.bx0) gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(q.buffer)); } };
        const entryHere = (c) => { const e = here.get(c); if (!e?.live || c.bx1 <= c.bx0) return entryWhole(c); const [x, y] = at(e); out.boxed = (out.boxed ?? 0) + 1; return { ...e, b0: two(x + c.bx0, y + c.by0), b1: two(x + c.bx1, y + c.by1) }; };
        // (and whole again, elsewhere on the atlas: where a pixel's middle falls right between two of a sprite's, which it takes goes
        // by the place the sprite has there, so the usual way isn't sure of itself either)
        const move = () => { for (const o of g.shelves) for (const e of o.on) e.live = false; for (let i = (Math.random() * 7) | 0; i >= 0; i--) { g.sn = 0; g.atlasRoom(2000, 400); g.ax += 2000; } if (g.atlasRoom(700, 3)) g.ax += (Math.random() * 700) | 0; };
        let cam = null, ord = []; const shot = (one, same = false) => {
          if (whole) { if (same) { spoil(); g.spriteEntry = entryHere; } else if (one) delete g.spriteEntry; else g.spriteEntry = entryWhole; }
          else if (off) g[off] = one ? part0 : null; else if (one) delete sc.oneGo; else sc.oneGo = () => { sc.oneWay = 'off'; return false; };
          Object.assign(v, cam); race.runners.forEach((r, i) => { r._ord = ord[i]; }); globalThis.__reseed(7); const c0 = v.glv.copies; S.draw(0); out.copies[+one] += v.glv.copies - c0; if (one) out.ways[sc.oneWay] = (out.ways[sc.oneWay] ?? 0) + 1;
          rc.width = sc.cv.width; rc.height = sc.cv.height; rx.drawImage(sc.cv, 0, 0); return new Uint32Array(rx.getImageData(0, 0, rc.width, rc.height).data.buffer);
        };
        const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { n++; if (i % rc.width >= rc.width - 2 * sc.artPx - 1) out.edge++; for (const s of [0, 8, 16]) out.top = Math.max(out.top, Math.abs(((a[i] >> s) & 255) - ((b[i] >> s) & 255))); } return n; };
        for (let k = 0; k < N; k++) {
          const to = (part[0] + ((k + 0.5) / N) * (part[1] - part[0])) * D; let n = 0; S.state.speed = 1; while (f().s < to && !race.done && !f().done && n++ < 40000) S.filmStep(0.1, true);
          if (race.done) break;
          S.state.speed = speed; for (let i = 0; i < 12; i++) { S.filmStep(1 / 30); if (whole) await nap(); }
          cam = { yaw: v.yaw, pitch: v.pitch, lat: v.lat, roll: v.roll }; ord = race.runners.map((r) => r._ord); for (let i = 0; i < 40; i++) shot(false); // (a shadow eases onto its slope a step a draw: at rest)
          if (whole) { let p = shot(false), still = 0, t = 0; for (; still < 8 && t < 200; t++) { await nap(); const q = shot(false); still = q.every((x, i) => x === p[i]) ? still + 1 : 0; p = q; } if (still < 8) { out.never = (out.never ?? 0) + 1; continue; } } // (and the sprites still on their way from the workers here)
          const a = shot(false), b = shot(true, whole), t1 = whole && shot(true); if (whole) move(); const c = shot(false), d = shot(true, whole), top = out.top;
          if (whole) { out.moved = (out.moved ?? 0) + diff(a, t1); move(); } // (and none of the pink left for the next place)
          out.control += diff(a, c); out.top = top;
          for (const [x, y] of [[a, b], [c, d]]) { const e0 = out.edge, m = diff(x, y); out.inEdge = (out.inEdge ?? 0) + out.edge - e0; out.frames++; out.px += x.length; out.n += m; out.worst = Math.max(out.worst, m); if (m) out.at.push([Math.round(f().s), m]); }
          await nap();
        }
        delete sc.oneGo; delete g.push; delete g.spriteEntry; if (off) g[off] = part0; out.trimmed = trimmed; return out;
      }, { N: +opt('ways', 0), off: opt('off', ''), whole: !!opt('whole', ''), speed: +opt('speed', 1), part: opt('part', '0,1').split(',').map(Number) });
      console.log(`${course} ${size}: ${r.frames} pictures ${opt('whole', '') ? `(${r.trimmed} sprites, ${opt('speed', 1)}x) with whole sprites on the atlas and trimmed ones` : opt('off', '') ? `without ${opt('off', '')} and with it` : 'the usual way and in one context'}: ${r.n} of ${r.px} pixels differ${r.n ? ` (by up to ${r.top}; ${r.inEdge} of them in the last two columns of art pixels), most ${r.worst} in one: ${JSON.stringify(r.at.slice(0, 12))}` : ''}${opt('whole', '') ? `; ${r.boxed} drawn by their boxes with pink around them; trimmed as the game does it, so elsewhere on the atlas, ${r.moved} in ${r.frames / 2}; whole ones moved elsewhere` : '; the usual way twice'}: ${r.control}${r.never ? `; LEFT OUT, never at rest: ${r.never}` : ''}; went ${JSON.stringify(r.ways)}; copies ${r.copies.join(' and ')}; see-through shapes ${r.faded}`);
      if (errs.length) console.log(`PAGE ERRORS (${course}): ${[...new Set(errs)].slice(0, 5).join(' | ')}`);
      await cx.close(); continue;
    }
    if (+opt('sweep', 0)) {
      const r = await pg.evaluate(async ({ N, off, part }) => {
        const S = globalThis.__film.screen, sc = S.scene, race = S.race, D = race.track.D, nap = () => new Promise((r) => setTimeout(r, 0));
        const g = sc.chase.glv, gl = g.gl, o0 = g.draw, f = () => sc.follow ?? race.player, out = { n: 0, px: 0, worst: 0, frames: 0, at: [], skip: 0 };
        if (!(off in g)) return { missing: 1 };
        const grab = () => { const W = g.cv.width, H = g.cv.height, d = new Uint32Array(W * H); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); return d; };
        g.draw = function (ctx, o) {
          const v = this.v, was = [v.cy_, v.sy_], keep = this[off];
          for (const t of [0, 0.35, -0.35]) { // (the lens turned as far as a bend does it, too)
            v.cy_ = was[0] * Math.cos(t) - was[1] * Math.sin(t); v.sy_ = was[1] * Math.cos(t) + was[0] * Math.sin(t);
            o0.call(this, ctx, o, true); const a = grab(); this[off] = null; o0.call(this, ctx, o, true); this[off] = keep; const b = grab();
            let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
            out.frames++; out.px += a.length; if (n) { out.n += n; out.worst = Math.max(out.worst, n); out.at.push([Math.round(f().s), t, n]); }
          }
          [v.cy_, v.sy_] = was; o0.call(this, ctx, o);
        };
        for (let k = 0; k < N; k++) {
          const to = (part[0] + ((k + 1) / N) * (part[1] - part[0])) * D; let n = 0; S.state.speed = 1; while (f().s < to && !race.done && !f().done && n++ < 40000) S.filmStep(0.1, true);
          if (race.done) break;
          const d = g.draw; g.draw = o0; for (let i = 0; i < 12; i++) S.filmStep(1 / 30); g.draw = d;
          S.filmStep(1 / 60); out.to = Math.round(f().s); await nap();
        }
        if (part[1] === 1) { // over the line and on
          const d = g.draw; for (let i = 0; i < 6 && !race.done && sc.view === 'chase'; i++) { g.draw = o0; for (let j = 0; j < 15; j++) S.filmStep(1 / 30); g.draw = d; S.filmStep(1 / 60); out.past = (out.past ?? 0) + 1; await nap(); }
        }
        delete g.draw; return { ...out, D: Math.round(D), lap: race.course?.lap ?? sc.course?.lap };
      }, { N: +opt('sweep', 0), off: opt('off', 'hide'), part: opt('part', '0,1').split(',').map(Number) });
      console.log(`${course} ${size}: ${r.missing ? 'NO SUCH THING' : `${r.frames} pictures with and without ${opt('off', 'hide')}: ${r.n} of ${r.px} pixels differ (to ${r.to} m of ${r.D}, lap ${r.lap}, ${r.past ?? 0} past the line)${r.n ? `, most ${r.worst} in one: ${JSON.stringify(r.at.slice(0, 12))}` : ''}`}`);
      if (errs.length) console.log(`PAGE ERRORS (${course}): ${[...new Set(errs)].slice(0, 5).join(' | ')}`);
      await cx.close(); continue;
    }
    for (const s of SCEN) {
      const r = await pg.evaluate(async ({ at, speed, N, shots, check }) => {
        const S = globalThis.__film.screen, C = globalThis.__C, sc = S.scene, race = S.race, tr = race.track, nap = () => new Promise((r) => setTimeout(r, 0));
        const f = () => sc.follow ?? race.player, seek = (ok) => { S.state.speed = 1; let n = 0; while (!ok() && !race.done && n++ < 40000) S.filmStep(0.1, true); };
        if (at === 'bend') {
          const v = sc.chase; let best = 0, bs = 0; const hd = (s) => { const a = v.at(s); return Math.atan2(a.ty, a.tx); };
          for (let s = Math.max(500, f().s + 60); s < tr.D - 500; s += 5) { let t = 0; for (let k = 0; k < 40; k += 5) { let d = hd(s + k + 5) - hd(s + k); d = Math.atan2(Math.sin(d), Math.cos(d)); t += d; } if (Math.abs(t) > best) { best = Math.abs(t); bs = s; } }
          seek(() => f().s >= bs - 15);
        } else if (at !== 'start') seek(() => race.t >= at);
        S.state.speed = speed; S.state.autoSlowed = true;
        if (at !== 'start') for (let i = 0; i < 45; i++) { S.filmStep(1 / 60); await nap(); }
        const F = [], P = [];
        for (let i = 0; i < N; i++) {
          C.begin(); S.filmStep(1 / 60); const r = C.end(); r.mem = C.mem(); r.art = [sc.art.width, sc.art.height]; r.out = [sc.cv.width, sc.cv.height]; r.s = Math.round(f().s); r.t = race.t; r.who = race.runners.reduce((t, q) => t + q.s, 0); F.push(r);
          if (shots) { const c = document.createElement('canvas'); c.width = sc.cv.width; c.height = sc.cv.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(sc.cv, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let t = ''; for (let k = 0; k < d.length; k += 32768) t += String.fromCharCode(...d.subarray(k, k + 32768)); P.push(btoa(t)); }
          for (let k = 0; k < 9; k++) S.filmStep(1 / 60);
          await nap();
        }
        // --check 1: the ground drawn for real with one program's triangles and without: the pixels that differ, against
        // those this says are its (who is there at the end)
        const chk = {};
        if (check) {
          const g = sc.chase.glv, gl = g.gl, W = g.cv.width, H = g.cv.height, o0 = g.draw, grab = () => { const d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
          g.draw = function (ctx, o) {
            o0.call(this, ctx, o, true); const all = grab(); C.begin(); o0.call(this, ctx, o, true); const Z = C.seen(), T = C.tris().slice(), who = Z.who.slice(); C.end();
            let cov = 0, mine = 0; for (let q = 0; q < W * H; q++) { if (all[q * 4 + 3]) cov++; if (who[q] >= 0) mine++; }
            chk.covered = [cov, mine];
            for (const k of ['solid', 'lace', 'tree']) {
              C.skip = k; o0.call(this, ctx, o, true); C.skip = ''; const b = grab(); let real = 0, ours = 0, both = 0;
              for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = ((H - 1 - y) * W + x) * 4, r = all[q] !== b[q] || all[q + 1] !== b[q + 1] || all[q + 2] !== b[q + 2] || all[q + 3] !== b[q + 3], w = who[y * W + x], m = w >= 0 && T[w] === k; if (r) real++; if (m) ours++; if (r && m) both++; }
              chk[k] = [real, ours, both];
            }
            o0.call(this, ctx, o);
          };
          S.filmStep(1 / 60); delete g.draw;
        }
        return { F, P, chk };
      }, { at: s.at, speed: s.speed, N, shots: !!shots, check: !!opt('check', '') });
      r.P.forEach((p, i) => fs.writeFileSync(path.join(shots, `${course}-${size}-${s.k}-${i}.rgba`), Buffer.from(p, 'base64')));
      all.push({ course, size, k: s.k, F: r.F });
      print(course, size, s.k, r.F);
      if (opt('check', '')) console.log(`   check [pixels it really changes, pixels counted as its, both]: ${JSON.stringify(r.chk)}`);
    }
    if (errs.length) console.log(`PAGE ERRORS (${course}): ${[...new Set(errs)].slice(0, 5).join(' | ')}`);
    await cx.close();
  }
  if (opt('json', '')) fs.writeFileSync(opt('json', ''), JSON.stringify(all));
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });

function print(course, size, k, F) {
  const m = (f) => F.reduce((t, x) => t + (f(x) ?? 0), 0) / F.length, n = (x, d = 0) => x.toFixed(d), kn = (x) => (x / 1000).toFixed(1);
  const kinds = [...new Set(F.flatMap((f) => Object.keys(f.prog)))], f0 = F[0];
  console.log(`\n== ${course} ${size} ${k}: art ${f0.art.join('x')} (${kn(f0.art[0] * f0.art[1])}k px), screen ${f0.out.join('x')}, at ${f0.s} m, ${F.length} frames, race ${f0.t.toFixed(3)} ${f0.who.toFixed(3)}`);
  console.log('   program  draws  tris k  verts k | off   away  no px  hidden  seen (k) | shaded k  seen k  drawn over');
  for (const p of kinds) {
    const g = (q) => m((f) => f.prog[p]?.[q]), sp = m((f) => f.seen?.seenPx[p]), st = m((f) => f.seen?.seenTris[p]);
    console.log(`   ${p.padEnd(8)} ${n(g('draws')).padStart(5)} ${kn(g('tris')).padStart(7)} ${kn(g('verts')).padStart(7)}  | ${kn(g('off')).padStart(5)} ${kn(g('away')).padStart(5)} ${kn(g('none')).padStart(6)} ${kn(g('hid')).padStart(6)} ${kn(st).padStart(6)}    | ${kn(g('shade')).padStart(7)} ${kn(sp).padStart(7)}  ${sp ? n(g('shade') / sp, 2) : ''}`);
  }
  const cp = {}; for (const f of F) for (const [a, w, x, y] of f.c2d.copies) { const q = `GL${a} to 2D ${w} wide`; (cp[q] ??= [0, 0])[0]++; cp[q][1] += x * y; }
  console.log(`   ground: ${n(m((f) => f.seen?.shaded / f.seen?.cov), 2)} shadings a pixel covered (most ${Math.max(...F.map((f) => f.seen?.max ?? 0))}); sprites ${kn(m((f) => f.seen?.sprPx))}k px over ${kn(m((f) => f.seen?.sprCov))}k`);
  console.log(`   draws ${n(m((f) => f.draws))}; GL calls ${n(m((f) => Object.values(f.calls).reduce((a, b) => a + b, 0)))}; asked of the GPU: ${JSON.stringify(f0.sync)}`);
  console.log(`   copies: ${Object.entries(cp).map(([q, [c, a]]) => `${q} ${n(c / F.length, 1)}x ${kn(a / F.length)}k px`).join('; ')}; canvas sent up ${kn(m((f) => f.up.canvas))} KB, textures ${kn(m((f) => f.up.tex))} KB, buffers ${kn(m((f) => f.up.buf))} KB`);
  console.log(`   2D: ${n(m((f) => f.c2d.fills))} fills, ${n(m((f) => f.c2d.strokes))} strokes, ${n(m((f) => f.c2d.rects))} rects, ${n(m((f) => f.c2d.images))} images (${kn(m((f) => f.c2d.imgPx))}k px), ${n(m((f) => f.c2d.clips))} clips; changes of context ${n(m((f) => f.order.length))}: ${f0.order.slice(0, 14).join(' ')}`);
  console.log(`   memory: textures ${n(m((f) => f.mem.tex) / 1048576, 1)} MB, buffers ${n(m((f) => f.mem.buf) / 1048576, 1)} MB; largest ${f0.mem.big.map(([a, b]) => `${a} ${n(b / 1048576, 1)}`).join(', ')}`);
  if (opt('detail', '')) for (const q of f0.meshes) console.log(`      ${JSON.stringify(q)}`);
}
