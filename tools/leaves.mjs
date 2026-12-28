// The leaves' pictures painted into data/leaves.bin.gz (js/render/brushAhead.js): run after any change to js/render/brushArt.js.
// node tools/leaves.mjs
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { drive } from '../js/render/ground.js';
import { artSteps } from '../js/render/undergrowth.js';

const { art } = drive(artSteps()), /** @type {Map<number, number>} */ at = new Map(), ix = [];
for (const a of art) for (const c of new Uint32Array(a.buffer, a.byteOffset, a.length / 4)) { let k = at.get(c); if (k === undefined) at.set(c, k = at.size); ix.push(k); }
if (at.size > 255) throw new Error(`${at.size} colors: more than a byte tells apart`);
const z = gzipSync(Buffer.concat([Buffer.from([at.size]), Buffer.from(new Uint32Array(at.keys()).buffer), Buffer.from(ix)]), { level: 9 });
writeFileSync(new URL('../data/leaves.bin.gz', import.meta.url), z);
console.log(`${at.size} colors, ${(z.length / 1024).toFixed(0)} KB`);
