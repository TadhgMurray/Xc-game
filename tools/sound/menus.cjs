// The menus' sounds (make.js ui), which aren't in the game, in the order they'd be heard: a few taps, back, a race started, then its
// results, the places turning over one by one and a personal best.   node tools/sound/menus.cjs --out file.wav
const fs = require('fs'), path = require('path'), out = process.argv[process.argv.indexOf('--out') + 1];
(async () => {
  const { ui, rngOf, RATE } = await import('./make.js'), rnd = rngOf(5), n = RATE * 11, x = new Float32Array(n);
  const at = (t, what, v = 1) => { const y = ui(rnd, what), i0 = Math.round(t * RATE); for (let i = 0; i < y.length && i0 + i < n; i++) x[i0 + i] += y[i] * v; };
  at(0.5, 'tap'); at(1.3, 'tap'); at(2.2, 'back'); at(3, 'tap'); at(4, 'start');
  for (let k = 0; k < 14; k++) at(6 + k * 0.09 + k * k * 0.006, 'place', 0.55 + 0.03 * k); at(9, 'best', 0.8);
  const b = Buffer.alloc(44 + n * 4); b.write('RIFF'); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (const c of [0, 2]) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i] * 0.55)) * 32767), 44 + i * 4 + c);
  fs.writeFileSync(path.resolve(out), b);
})();
