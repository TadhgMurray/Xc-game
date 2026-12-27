// What each way of running is worth: node trials/sprints/balance.mjs
import { setup, runner, runOut, rival, speedFor, LEVELS, EVENTS } from './sim.js';
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const mean = (f, n = 60) => { const L = Array.from({ length: n }, f), m = L.reduce((a, b) => a + b) / n; return `${m.toFixed(2)}±${Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / n).toFixed(2)}`; };
for (const level of ['hs', 'college', 'pro']) for (const ev of [100, 400, 110]) for (const way of ['tap', 'hold']) {
  const S = setup(ev, way, level), L = LEVELS[level], T = L.T[ev][0], vm = speedFor(S, T), row = [];
  const go = (o) => mean(() => runOut(S, runner(S, { vm }), rival(S, gauss, { react: L.react, off: L.off, plan: 1, nerve: 0.07, ...o })));
  if (way === 'tap') for (const [n, off] of [['sharp', 0.02], ['usual', L.off], ['loose', 0.09], ['poor', 0.16]]) row.push(`${n}: ${[0, 1, 2].map((plan) => go({ plan, off })).join(' ')}`);
  else for (const [n, off] of [['sharp', 0.02], ['usual', L.off], ['poor', 0.16]]) row.push(`${n}: ${[-0.12, 0.03, 0.07, 0.2, 0.4].map((nerve) => go({ nerve, off })).join(' ')}`);
  const idle = runOut(S, runner(S, { vm }), (R) => ({ down: way === 'hold' ? R.t > 0.2 : R.t > 0.2 && R.t < 0.3, push: 1 }));
  console.log(level, ev, way, `T ${T} vm ${vm.toFixed(2)} | ${row.join(' | ')} | left alone ${idle?.toFixed(2)}`);
  if (level === 'pro') { const R = runner(S, { vm }); runOut(S, R, rival(S, () => 0, { react: 0.15, off: 0, plan: 1, nerve: 0.07 })); console.log('   splits', R.splits.map((t, i) => (t - (R.splits[i - 1] ?? 0)).toFixed(2)).join(' '), 'tank', R.tank.toFixed(2), 'ten', R.tenEnd.toFixed(2)); }
}
