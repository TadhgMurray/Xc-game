// The binary copies the browser loads, from the modules build.py and osmfeat.py write:
//   js/data/lidar/<id>.js -> data/lidar/<id>.bin.gz (LDR2)    js/data/osm/<id>.js -> data/osm/<id>.bin.gz (OSM1)
//   js/data/built/<id>.js -> data/built/<id>.bin.gz (OSM1, with buildings alone)    js/data/brush/<id>.js -> data/brush/<id>.bin.gz (BRS1)
// (js/render/lidar.js decodeLidarBin, decodeOsmBin and decodeBrushBin read them; the module itself is the fallback, and Node's copy.)
//   node tools/lidar/pack.mjs <id>... [--out dir]    --check: compare with the files there now instead of writing
import fs from 'node:fs';
import zlib from 'node:zlib';
const ROOT = new URL('../../', import.meta.url).pathname, args = process.argv.slice(2), check = args.includes('--check');
const oi = args.indexOf('--out'), OUT = oi >= 0 ? args.splice(oi, 2)[1] : `${ROOT}data`;

/** the trees in strips 16 m deep from the south, each from the west: near each other in the file, so it's smaller @param {Int16Array} T */
function byStrip(T) {
  const o = Array.from({ length: T.length / 9 }, (_, k) => k), out = new Int16Array(T.length);
  o.sort((a, b) => Math.floor(T[a * 9 + 1] / 160) - Math.floor(T[b * 9 + 1] / 160) || T[a * 9] - T[b * 9] || a - b);
  o.forEach((q, k) => out.set(T.subarray(q * 9, q * 9 + 9), k * 9));
  return out;
}
/** @param {any} L */
export function packLidar(L) {
  const { id, dem, trees, ...head } = L, js = Buffer.from(JSON.stringify(head)), { nx, ny, nt } = L, n = nx * ny;
  const buf = (/** @type {string} */ s) => { const b = Buffer.from(s, 'base64'); return new Uint8Array(b).buffer; };
  const D = new Uint16Array(buf(dem)), T = byStrip(new Int16Array(buf(trees))), out = Buffer.alloc(8 + js.length + n * 2 + nt * 16);
  out.write('LDR2', 0, 'latin1'); out.writeUInt32LE(js.length, 4); js.copy(out, 8);
  let p = 8 + js.length;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i, pred = i && j ? D[q - 1] + D[q - nx] - D[q - nx - 1] : i ? D[q - 1] : j ? D[q - nx] : 0, r = (D[q] - pred) & 0xffff;
    out[p + q] = r & 255; out[p + n + q] = r >> 8;
  }
  p += n * 2;
  // (column 2, the ground under the tree, isn't kept: nothing reads it)
  const COLS = [0, 1, 3, 4, 5, 6, 7, 8];
  COLS.forEach((col, ci) => {
    for (let k = 0; k < nt; k++) {
      const v = T[k * 9 + col], r = (ci < 2 ? v - (k ? T[(k - 1) * 9 + col] : 0) : ci === 3 || ci >= 5 ? v - T[k * 9 + COLS[ci - 1]] : v) & 0xffff;
      out[p + k] = r & 255; out[p + nt + k] = r >> 8;
    }
    p += nt * 2;
  });
  return out;
}
/** @param {{ roads: any[][], blds: number[][], rails?: number[][], water?: number[][] }} O */
export function packOsm(O) {
  /** @type {number[]} */ const b = [];
  const u16 = (/** @type {number} */ v) => b.push(v & 255, (v >> 8) & 255);
  const vint = (/** @type {number} */ v) => { let z = ((v << 1) ^ (v >> 31)) >>> 0; while (z > 127) { b.push((z & 127) | 128); z >>>= 7; } b.push(z); };
  const line = (/** @type {number[]} */ xy) => {
    let px = 0, py = 0;
    for (let i = 0; i < xy.length; i += 2) { const x = Math.round(xy[i] * 10), y = Math.round(xy[i + 1] * 10); vint(x - px); vint(y - py); px = x; py = y; }
  };
  const rails = O.rails ?? [];
  for (const n of [O.roads.length, O.blds.length, rails.length]) { u16(n & 0xffff); u16(n >>> 16); }
  for (const [kind, w, flags, ...xy] of O.roads) { b.push(kind.charCodeAt(0)); u16(Math.round(w * 10)); b.push(flags); u16(xy.length / 2); line(xy); }
  for (const [h, ...xy] of O.blds) { const look = xy.length % 2 ? /** @type {number} */ (xy.pop()) : 0; u16(Math.round(h * 10) | (look ? 0x8000 : 0)); u16(xy.length / 2); line(xy); if (look) vint(look); } // (looks.py)
  for (const [flags, ...xy] of rails) { b.push(flags); u16(xy.length / 2); line(xy); }
  if (O.water?.length) { // (after all the rest, so a file without any is as it was)
    u16(O.water.length);
    for (const w of O.water) { b.push(w[0]); for (let r = 0, i = 1; r < w[0]; r++) { const n = w[i]; u16(n); line(w.slice(i + 1, i + 1 + 2 * n)); i += 1 + 2 * n; } }
  }
  return Buffer.concat([Buffer.from('OSM1', 'latin1'), Buffer.from(b)]);
}
/** @param {{ x0: number, y0: number, nx: number, ny: number, q: string }} B */
export function packBrush({ x0, y0, nx, ny, q }) {
  const h = Buffer.alloc(12);
  h.write('BRS1', 0, 'latin1'); h.writeInt16LE(x0, 4); h.writeInt16LE(y0, 6); h.writeUInt16LE(nx, 8); h.writeUInt16LE(ny, 10);
  return Buffer.concat([h, Buffer.from(q, 'base64')]);
}
for (const id of args.filter((a) => !a.startsWith('--'))) for (const [dir, key, pack] of /** @type {const} */ ([['brush', 'BRUSH', packBrush], ['lidar', 'LIDAR', packLidar], ['osm', 'OSM', packOsm], ['built', 'BUILT', (/** @type {number[][]} */ blds) => packOsm({ roads: [], blds })]])) {
  const src = `${ROOT}js/data/${dir}/${id}.js`;
  if (!fs.existsSync(src)) continue;
  const raw = pack((await import(src))[key]), f = `${OUT}/${dir}/${id}.bin.gz`;
  if (check) { console.log(id, dir, raw.equals(zlib.gunzipSync(fs.readFileSync(f))) ? 'same' : 'DIFFERS'); continue; }
  fs.mkdirSync(`${OUT}/${dir}`, { recursive: true }); fs.writeFileSync(f, zlib.gzipSync(raw, { level: 9 }));
  console.log(id, dir, raw.length, '->', fs.statSync(f).size);
}
