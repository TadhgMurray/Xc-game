// The production build: dist/ holds the game bundled and minified (one module for the menu,
// one chunk per mode loaded when it's opened), the CSS minified, and a Brotli (.br) and gzip
// (.gz) copy of every text file so the server never compresses anything itself.
// Usage: npm run build        Serve: STATIC=dist node server/relay.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { ratingsFile } from './ratings.mjs';
import { KEPT, pages } from './site.mjs';

const ROOT = process.cwd(), DIST = path.join(ROOT, 'dist');
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.xml', '.txt', '.svg']);

/** @param {string} from @param {string} to */
function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, e.name), d = path.join(to, e.name);
    if (e.isDirectory()) copyTree(s, d); else fs.copyFileSync(s, d);
  }
}

// Compressing is most of the build's time, so each file's .br and .gz are kept in .cache/compress/ by a
// hash of its contents: a rebuild only compresses what changed (the chunks and pictures mostly haven't),
// and does that on several threads at once (zlib's async calls run on libuv's thread pool).
const CACHE = path.join(ROOT, '.cache', 'compress');
const brotli = (/** @type {Buffer} */ raw) => new Promise((res, rej) => zlib.brotliCompress(raw,
  { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } },
  (e, b) => (e ? rej(e) : res(b))));
const gzip = (/** @type {Buffer} */ raw) => new Promise((res, rej) => zlib.gzip(raw, { level: 9 }, (e, b) => (e ? rej(e) : res(b))));

/** @param {string} dir */
async function compressTree(dir) {
  const t = { files: 0, raw: 0, br: 0, gz: 0, fresh: 0 };
  /** @type {string[]} */
  const files = [];
  const walk = (/** @type {string} */ d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (COMPRESS.has(path.extname(e.name))) files.push(p);
    }
  };
  walk(dir);
  fs.mkdirSync(CACHE, { recursive: true });
  const one = async (/** @type {string} */ p) => {
    const raw = fs.readFileSync(p), h = crypto.createHash('sha256').update(raw).digest('hex');
    const cb = path.join(CACHE, h + '.br'), cg = path.join(CACHE, h + '.gz');
    let br, gz;
    if (fs.existsSync(cb) && fs.existsSync(cg)) { br = fs.readFileSync(cb); gz = fs.readFileSync(cg); } else {
      [br, gz] = /** @type {[Buffer, Buffer]} */ (await Promise.all([brotli(raw), gzip(raw)]));
      fs.writeFileSync(cb, br); fs.writeFileSync(cg, gz); t.fresh++;
      const now = new Date(); fs.utimesSync(cb, now, now);
    }
    fs.writeFileSync(p + '.br', br); fs.writeFileSync(p + '.gz', gz);
    t.files++; t.raw += raw.length; t.br += br.length; t.gz += gz.length;
    return h;
  };
  // biggest first, so one large file doesn't start last and hold everything up
  files.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
  const used = new Set(), N = 8;
  let i = 0;
  await Promise.all(Array.from({ length: N }, async () => { while (i < files.length) used.add(await one(files[i++])); }));
  // forget what no file has used for 30 days
  for (const f of fs.readdirSync(CACHE)) {
    const q = path.join(CACHE, f);
    if (!used.has(f.slice(0, 64)) && Date.now() - fs.statSync(q).mtimeMs > 30 * 864e5) fs.rmSync(q, { force: true });
  }
  for (const h of used) for (const x of ['.br', '.gz']) { const q = path.join(CACHE, h + x); const now = new Date(); try { fs.utimesSync(q, now, now); } catch { /* gone */ } }
  return t;
}

// the last builds' chunks are kept a while: a page still open from before a deploy (or a browser
// holding an old main.js) asks for them by name, and would get nothing. Counted from when a build last made
// them (OWN: what the last one made), however often it is built since
const CHUNKS = path.join(DIST, 'js', 'c'), KEEP_MS = 14 * 864e5, OWN = path.join(ROOT, '.cache', 'chunks.json');
/** @type {Set<string>} */
const own = new Set(fs.existsSync(OWN) ? JSON.parse(fs.readFileSync(OWN, 'utf8')) : []);
/** @type {Map<string, { b: Buffer, at: Date }>} */
const old = new Map();
if (fs.existsSync(CHUNKS)) for (const f of fs.readdirSync(CHUNKS)) {
  const p = path.join(CHUNKS, f);
  if (f.endsWith('.br') || f.endsWith('.gz')) continue;
  const at = own.has(f) ? new Date() : fs.statSync(p).mtime;
  if (Date.now() - +at < KEEP_MS) old.set(f, { b: fs.readFileSync(p), at });
}
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'robots.txt']) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
// the head and the manifest as today's courses have them, the course pages and the sitemap (scripts/site.mjs)
for (const [f, make] of KEPT) { const p = path.join(DIST, f); if (fs.existsSync(p)) fs.writeFileSync(p, make(fs.readFileSync(p, 'utf8'))); }
for (const [f, s] of pages()) { fs.mkdirSync(path.dirname(path.join(DIST, f)), { recursive: true }); fs.writeFileSync(path.join(DIST, f), s); }
for (const d of ['img', 'fonts', 'stats', 'data']) if (fs.existsSync(path.join(ROOT, d))) copyTree(path.join(ROOT, d), path.join(DIST, d));

// the courses' ratings, worked out afresh: the file in js/data may be behind a course changed since
const ratings = { name: 'ratings', setup: (/** @type {esbuild.PluginBuild} */ b) => { b.onLoad({ filter: /js[\\/]data[\\/]ratings\.js$/ }, async () => ({ contents: await ratingsFile(), loader: 'js' })); } };
// the game: js/main.js and everything it imports, with each mode's own code split off
const { metafile } = await esbuild.build({
  // (and the workers the behind view is made on, its sprites made ahead on, the crowd's voices made on and, a trial, the view itself drawn on, each
  // its own entry: render/buildPool.js, render/spriteCrew.js, audio.js and ui/viewHand.js find them by the page's links to them)
  entryPoints: [path.join(ROOT, 'js/main.js'), path.join(ROOT, 'js/buildWorker.js'), path.join(ROOT, 'js/spriteWorker.js'), path.join(ROOT, 'js/voiceWorker.js'), path.join(ROOT, 'js/viewWorker.js')], outdir: path.join(DIST, 'js'), bundle: true, splitting: true,
  plugins: [ratings], format: 'esm', minify: true, target: ['es2022'], legalComments: 'none', entryNames: 'c/[name]-[hash]', chunkNames: 'c/[hash]', logLevel: 'warning', metafile: true,
});
// the chunks main.js imports before it can run (not those it loads later, when a mode is opened): named in the page, so
// the browser fetches them alongside main.js rather than only once it has main.js and has read what it imports
/** @type {string[]} */
const first = [];
const outRel = (/** @type {string} */ f) => path.relative(DIST, path.resolve(ROOT, f)).split(path.sep).join('/');
/** @param {string} f an output's path as the metafile has it */
const walkStatic = (f) => {
  for (const im of metafile.outputs[f]?.imports ?? []) {
    if (im.kind !== 'import-statement' || im.external || first.includes(outRel(im.path))) continue;
    first.push(outRel(im.path)); walkStatic(im.path);
  }
};
// (main.js and the workers have their contents in their names too: a page open from before a deploy starts the worker it was built with)
/** @type {Map<string, string>} */
const entries = new Map(Object.entries(metafile.outputs).flatMap(([f, o]) => (o.entryPoint ? [[outRel(o.entryPoint).replace(/^(\.\.\/)+/, ''), f]] : [])));
walkStatic(entries.get('js/main.js') ?? '');
// the stylesheets, each on its own (the page loads most of them after first paint)
const css = fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css')).map((f) => path.join(ROOT, 'css', f));
await esbuild.build({
  entryPoints: css, outdir: path.join(DIST, 'css'), minify: true, logLevel: 'warning',
});

fs.mkdirSync(path.dirname(OWN), { recursive: true });
fs.writeFileSync(OWN, JSON.stringify(fs.readdirSync(CHUNKS)));
for (const [f, { b, at }] of old) { const p = path.join(CHUNKS, f); if (!fs.existsSync(p)) { fs.writeFileSync(p, b); fs.utimesSync(p, at, at); } }
// the page names its script and stylesheets with a hash of what's in them, so a browser never pairs
// a new page with an old cached script, or the other way around
const hash = (/** @type {string} */ rel) =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(DIST, rel))).digest('hex').slice(0, 10);
const page = path.join(DIST, 'index.html');
fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/(href|src)="((?:css|js)\/[\w-]+\.(?:css|js))"/g,
    (m, a, rel) => (entries.has(rel) ? `${a}="${outRel(entries.get(rel) ?? '')}"` : fs.existsSync(path.join(DIST, rel)) ? `${a}="${rel}?v=${hash(rel)}"` : m))
  // (each chunk's name is its contents' hash already: no ?v= wanted, and none put, so the page's link and main.js's
  // import are the one address)
  .replace(/(<script type="module" src="js\/c\/main-[^"]*"><\/script>)/, (m) => first.map((f) => `<link rel="modulepreload" href="${f}">`).join('\n') + (first.length ? '\n' : '') + m));

const t = await compressTree(DIST), kb = (/** @type {number} */ n) => (n / 1024).toFixed(1) + ' KB';
console.log(`dist/: ${t.files} text files (${t.fresh} compressed, the rest unchanged), ${kb(t.raw)} raw, ${kb(t.gz)} gzip, ${kb(t.br)} brotli`);
