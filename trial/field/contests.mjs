// Whole competitions with nobody playing: node trial/field/contests.mjs. What wins, who fouls, what a middling player comes to.
import * as R from './rules.js'; import { Series, Heights } from './contest.js';
const rnd = R.seeded(3), med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const L of R.LEVELS) for (const sex of ['M', 'F']) {
  const row = [L.id.padEnd(8), sex];
  for (const ev of ['long', 'high', 'discus']) { const win = [], last = [], pl = [], non = []; for (let n = 0; n < 300; n++) { const M = L[sex][ev], P = [...R.fieldOf(sex, M, rnd, ev), { name: 'You', M, you: true }], C = ev === 'high' ? new Heights(P, R.barsFor(M), rnd) : new Series(ev, P, rnd); let p; C.me.from = R.barsFor(M).find((b) => b >= M * 0.92); while ((p = C.up())) C.auto(p); const T = C.table(); win.push(T[0].best); last.push(T[7].best); pl.push(C.place()); non.push(P.length - T.filter((q) => q.best).length); } row.push(`${ev} (${L[sex][ev]}): won ${med(win).toFixed(2)}, 8th ${med(last).toFixed(2)}, you ${med(pl)}, no mark ${(non.reduce((a, b) => a + b) / 300).toFixed(2)}`); }
  console.log(row.join(' | '));
}
