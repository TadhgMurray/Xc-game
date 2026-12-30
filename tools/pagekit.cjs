// What tools/load.cjs and tools/side.cjs share: a server of a checkout (or of its build, dist/, sent compressed as the
// real one sends it, over a link as slow as asked), and the page told it has a GPU whose drawing is counted, not made
// (why: tools/perf.cjs).
const http = require('http'), fs = require('fs'), path = require('path');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ')]; }));
exports.opt = (k, d) => (k in A ? A[k] : d);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
/** a server of root: every file sent is put in S.log ({ t, p, n: bytes on the wire }); mbps, rtt: the link's speed and
 * the wait before each answer (ms), 0: none */
exports.serve = async (root, { mbps = 0, rtt = 0 } = {}) => {
  const S = { root: path.resolve(root), log: [], url: '' };
  let free = 0; // when the link is next free
  const srv = http.createServer((q, s) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = path.join(S.root, p);
    if (!f.startsWith(S.root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
    const br = fs.existsSync(f + '.br'), body = fs.readFileSync(br ? f + '.br' : f);
    const h = { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'content-length': body.length, 'cache-control': 'max-age=600', ...(br ? { 'content-encoding': 'br' } : {}) };
    S.log.push({ t: Date.now(), p, n: body.length });
    if (!mbps) { s.writeHead(200, h); return s.end(body); }
    const bpms = mbps * 125; let o = 0;
    setTimeout(() => {
      s.writeHead(200, h);
      const next = () => { // (the link shared: 16 KB from each file in turn)
        if (o >= body.length) return s.end();
        const n = Math.min(16384, body.length - o), now = Date.now(); free = Math.max(free, now) + n / bpms;
        const c = body.subarray(o, o += n); setTimeout(() => { s.write(c); next(); }, free - now);
      };
      next();
    }, rtt);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  S.url = `http://127.0.0.1:${srv.address().port}/`; S.close = () => srv.close();
  return S;
};

/** in the page before anything else: Math.random seeded, a GPU claimed, its drawing not made once __K.stub */
exports.patch = ([seed, stub]) => {
  let a = seed >>> 0; globalThis.__reseed = (n) => { a = n >>> 0; };
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const K = (globalThis.__K = { stub, draws: 0 }), G = WebGL2RenderingContext.prototype, gp = G.getParameter;
  G.getParameter = function (p) { return p === 0x9246 || p === 0x1f01 ? 'A GPU (tools/pagekit.cjs)' : gp.call(this, p); };
  const skip = (o, k, ok) => { const f = o[k]; o[k] = function (...v) { if (ok && !ok(v)) return f.apply(this, v); K.draws++; if (!K.stub) return f.apply(this, v); }; };
  for (const k of ['drawElements', 'drawElementsInstanced', 'drawArrays', 'clear']) skip(G, k);
  const ge = G.getExtension;
  G.getExtension = function (n) {
    const e = ge.call(this, n); if (n !== 'WEBGL_multi_draw' || !e || e.__c) return e;
    return { __c: 1, multiDrawElementsWEBGL: (...v) => { K.draws++; if (!K.stub) e.multiDrawElementsWEBGL(...v); } };
  };
  const cv = (v) => v[v.length - 1] instanceof HTMLCanvasElement;
  skip(G, 'texImage2D', cv); skip(G, 'texSubImage2D', cv);
  const C = CanvasRenderingContext2D.prototype, di = C.drawImage, gl = new WeakSet(), gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (/webgl/.test(t)) gl.add(this); return gc.call(this, t, ...r); };
  C.drawImage = function (i, ...r) { if (K.stub && gl.has(i)) return; di.call(this, i, ...r); };
};
exports.q = (v, p) => { const s = [...v].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };

/** a profile's samples summed: { self, tot } of ms by function, over the samples keep(stack names) says yes to */
exports.sums = (P, keep = () => true) => {
  const by = new Map(P.nodes.map((x) => [x.id, x])), up = new Map(); for (const x of P.nodes) for (const c of x.children ?? []) up.set(c, x.id);
  const nm = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop().split('?')[0]}:${x.callFrame.lineNumber + 1}`;
  const st = new Map(), self = new Map(), tot = new Map();
  P.samples.forEach((id, i) => {
    let s = st.get(id); if (!s) { s = []; for (let k = id; k != null; k = up.get(k)) s.push(nm(by.get(k))); st.set(id, s); }
    if (!keep(s)) return; const d = (P.timeDeltas[i + 1] ?? 0) / 1000;
    self.set(s[0], (self.get(s[0]) ?? 0) + d); for (const k of new Set(s)) tot.set(k, (tot.get(k) ?? 0) + d);
  });
  return { self, tot };
};

/** quick race: the course looked for by its id, so its card is on the page (they're folded by region), and the race's code in
 * (code: false: not waited for). A Start pressed before that draws up the field later, when others have used Math.random: another race. */
exports.find = async (pg, course, { code = true } = {}) => { if (code) await pg.evaluate(async () => { await (await import(new URL('js/ui/quick.js', location.href).href)).raceCode?.(); }); await pg.waitForSelector('[data-pick], #c-find'); await pg.evaluate(() => document.querySelector('[data-pick]')?.click()); await pg.waitForSelector('#c-find'); await pg.evaluate((c) => { const f = document.querySelector('#c-find'); if (f) { f.value = c; f.dispatchEvent(new Event('input', { bubbles: true })); } }, course); };
