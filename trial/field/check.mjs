// What the rules come to over many attempts: node trial/field/check.mjs
import * as R from './rules.js';
const rnd = R.seeded(7), N = 20000;
for (const hand of [0.018, 0.026, 0.045]) {
  console.log(`\na finger ${hand * 1000} ms off (state final, boys: long 7.00, high 2.03, discus 54)`);
  for (const ev of ['long', 'discus']) for (let p = 0; p < 4; p++) {
    const M = R.LEVELS[1].M[ev], X = Array.from({ length: N }, () => R.auto(ev, M, p, rnd, 0, hand)), ok = X.filter((x) => !x.foul).map((x) => x.mark).sort((a, b) => a - b);
    let six = 0; for (let i = 0; i < N; i += 6) six += Math.max(...X.slice(i, i + 6).map((x) => x.mark));
    console.log(ev.padEnd(7), R.PUSH[p].padEnd(8), 'fouls', `${Math.round((1 - ok.length / N) * 100)}%`.padStart(4), ' median', ok[ok.length >> 1].toFixed(2), ' 90th', ok[Math.floor(ok.length * 0.9)].toFixed(2), ' best of six', (six / (N / 6)).toFixed(2));
  }
  for (let p = 0; p < 4; p++) console.log('high    ' + R.PUSH[p].padEnd(8), [1.88, 1.93, 1.98, 2.01, 2.03, 2.05, 2.08].map((bar) => `${bar} ${Math.round(Array.from({ length: 4000 }, () => R.auto('high', 2.03, p, rnd, bar, hand)).filter((x) => x.clear).length / 40)}%`).join('  '));
}
