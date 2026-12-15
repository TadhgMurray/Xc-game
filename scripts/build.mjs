// The production build: dist/ holds the game bundled and minified (one module for the menu,
// one chunk per mode loaded when it's opened), the CSS minified, and a Brotli (.br) and gzip
// (.gz) copy of every text file so the server never compresses anything itself.
// Usage: npm run build        Serve: STATIC=dist node server/relay.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import * as esbuild from 'esbuild';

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

/** @param {string} dir */
function compressTree(dir) {
  const t = { files: 0, raw: 0, br: 0, gz: 0 };
  const walk = (/** @type {string} */ d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!COMPRESS.has(path.extname(e.name))) continue;
      const raw = fs.readFileSync(p);
      const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
      const gz = zlib.gzipSync(raw, { level: 9 });
      fs.writeFileSync(p + '.br', br); fs.writeFileSync(p + '.gz', gz);
      t.files++; t.raw += raw.length; t.br += br.length; t.gz += gz.length;
    }
  };
  walk(dir);
  return t;
}

// the last builds' chunks are kept a while: a page still open from before a deploy (or a browser
// holding an old main.js) asks for them by name, and would get nothing
const CHUNKS = path.join(DIST, 'js', 'c'), KEEP_MS = 14 * 864e5;
/** @type {Map<string, Buffer>} */
const old = new Map();
if (fs.existsSync(CHUNKS)) for (const f of fs.readdirSync(CHUNKS)) {
  const p = path.join(CHUNKS, f);
  if (!f.endsWith('.br') && !f.endsWith('.gz') && Date.now() - fs.statSync(p).mtimeMs < KEEP_MS) old.set(f, fs.readFileSync(p));
}
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml']) {
  if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
}
for (const d of ['img', 'fonts', 'stats']) copyTree(path.join(ROOT, d), path.join(DIST, d));

// the game: js/main.js and everything it imports, with each mode's own code split off
const { metafile } = await esbuild.build({
  // (and the worker the behind view is made on, its own entry: render/buildPool.js finds it by the page's link to it)
  entryPoints: [path.join(ROOT, 'js/main.js'), path.join(ROOT, 'js/buildWorker.js')], outdir: path.join(DIST, 'js'), bundle: true, splitting: true,
  format: 'esm', minify: true, target: ['es2022'], legalComments: 'none', chunkNames: 'c/[hash]', logLevel: 'warning', metafile: true,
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
walkStatic(Object.keys(metafile.outputs).find((f) => outRel(f) === 'js/main.js') ?? '');
// the stylesheets, each on its own (the page loads most of them after first paint)
const css = fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css')).map((f) => path.join(ROOT, 'css', f));
await esbuild.build({
  entryPoints: css, outdir: path.join(DIST, 'css'), minify: true, logLevel: 'warning',
});

for (const [f, b] of old) { const p = path.join(CHUNKS, f); if (!fs.existsSync(p)) fs.writeFileSync(p, b); }
// the page names its script and stylesheets with a hash of what's in them, so a browser never pairs
// a new page with an old cached script, or the other way round
const hash = (/** @type {string} */ rel) =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(DIST, rel))).digest('hex').slice(0, 10);
const page = path.join(DIST, 'index.html');
fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/(href|src)="((?:css|js)\/[\w-]+\.(?:css|js))"/g,
    (m, a, rel) => (fs.existsSync(path.join(DIST, rel)) ? `${a}="${rel}?v=${hash(rel)}"` : m))
  // (each chunk's name is its contents' hash already: no ?v= wanted, and none put, so the page's link and main.js's
  // import are the one address)
  .replace(/(<script type="module" src="js\/main\.js[^"]*"><\/script>)/, (m) => first.map((f) => `<link rel="modulepreload" href="${f}">`).join('\n') + (first.length ? '\n' : '') + m));

const t = compressTree(DIST), kb = (/** @type {number} */ n) => (n / 1024).toFixed(1) + ' KB';
console.log(`dist/: ${t.files} text files, ${kb(t.raw)} raw, ${kb(t.gz)} gzip, ${kb(t.br)} brotli`);
