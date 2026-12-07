// Production build & pre-compression script: builds minified/code-split assets into dist/
// and pre-compresses every text asset with Brotli (.br) and Gzip (.gz) for zero-CPU serving.
// Usage: npm run build
// Serve: STATIC=dist node server/relay.mjs

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const COMPRESS_EXT = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.xml', '.txt', '.svg']);

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s*([{}:;,>~+])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/\s+/g, ' ')
    .trim();
}

function copyTree(srcDir, dstDir, transform) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, ent.name), d = path.join(dstDir, ent.name);
    if (ent.isDirectory()) copyTree(s, d, transform);
    else if (transform) {
      const buf = fs.readFileSync(s);
      fs.writeFileSync(d, transform(s, buf));
    } else fs.copyFileSync(s, d);
  }
}

async function tryEsbuild() {
  try {
    const esbuild = await import('esbuild');
    const jsFiles = [];
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p);
        else if (ent.name.endsWith('.js')) jsFiles.push(p);
      }
    };
    walk(path.join(ROOT, 'js'));
    await esbuild.build({
      entryPoints: jsFiles,
      outdir: path.join(DIST, 'js'),
      format: 'esm',
      minify: true,
      target: ['es2022'],
      legalComments: 'none',
    });
    return true;
  } catch {
    return false;
  }
}

function compressTree(dir) {
  let rawTotal = 0, brTotal = 0, gzTotal = 0, count = 0;
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) { walk(p); continue; }
      const ext = path.extname(ent.name);
      if (!COMPRESS_EXT.has(ext)) continue;
      const raw = fs.readFileSync(p);
      if (raw.length < 256) continue;
      const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
      const gz = zlib.gzipSync(raw, { level: 9 });
      fs.writeFileSync(p + '.br', br);
      fs.writeFileSync(p + '.gz', gz);
      rawTotal += raw.length; brTotal += br.length; gzTotal += gz.length; count++;
    }
  };
  walk(dir);
  return { count, rawTotal, brTotal, gzTotal };
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const f of ['index.html', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml']) {
  if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
}
copyTree(path.join(ROOT, 'img'), path.join(DIST, 'img'));
copyTree(path.join(ROOT, 'css'), path.join(DIST, 'css'), (f, buf) =>
  f.endsWith('.css') ? Buffer.from(minifyCss(buf.toString('utf8'))) : buf);

const usedEsbuild = await tryEsbuild();
if (!usedEsbuild) copyTree(path.join(ROOT, 'js'), path.join(DIST, 'js'));

const stats = compressTree(DIST);
console.log(`Built dist/ (${usedEsbuild ? 'esbuild minified' : 'raw JS + minified CSS'}, ${stats.count} compressed assets):`);
console.log(`  Raw:    ${(stats.rawTotal / 1024).toFixed(1)} KB`);
console.log(`  Gzip:   ${(stats.gzTotal / 1024).toFixed(1)} KB (${(stats.rawTotal / stats.gzTotal).toFixed(1)}x smaller)`);
console.log(`  Brotli: ${(stats.brTotal / 1024).toFixed(1)} KB (${(stats.rawTotal / stats.brTotal).toFixed(1)}x smaller)`);
