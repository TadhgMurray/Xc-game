// The production build: dist/ holds the game bundled and minified (one module for the menu,
// one chunk per mode loaded when it's opened), the CSS minified, and a Brotli (.br) and gzip
// (.gz) copy of every text file so the server never compresses anything itself.
// Usage: npm run build        Serve: STATIC=dist node server/relay.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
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

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'google3e7b9f167371bc58.html']) {
  if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
}
for (const d of ['img', 'fonts']) copyTree(path.join(ROOT, d), path.join(DIST, d));

// the game: js/main.js and everything it imports, with each mode's own code split off
await esbuild.build({
  entryPoints: [path.join(ROOT, 'js/main.js')], outdir: path.join(DIST, 'js'), bundle: true, splitting: true,
  format: 'esm', minify: true, target: ['es2022'], legalComments: 'none', chunkNames: 'c/[hash]', logLevel: 'warning',
});
// the stylesheets, each on its own (the page loads most of them after first paint)
const css = fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css')).map((f) => path.join(ROOT, 'css', f));
await esbuild.build({
  entryPoints: css, outdir: path.join(DIST, 'css'), minify: true, logLevel: 'warning',
});

const t = compressTree(DIST), kb = (/** @type {number} */ n) => (n / 1024).toFixed(1) + ' KB';
console.log(`dist/: ${t.files} text files, ${kb(t.raw)} raw, ${kb(t.gz)} gzip, ${kb(t.br)} brotli`);
