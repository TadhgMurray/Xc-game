// node trials/sprints2/balance.mjs : how each way of playing comes out, from ../../js as it is
import { setup } from '../../js/sim/sprint.js';
import { DT, WAYS, runner, rival, runOut, best, speedFor, KINDS, step } from './ways.js';
const EV = { 100: setup({ D: 100, T: 10.5, hurdles: null, bends: [] }, 'hold'), 400: setup({ D: 400, T: 47.5, hurdles: null, bends: [[0, 115], [200, 315]] }, 'hold'), 110: setup({ D: 110, T: 14.2, hurdles: { n: 10, first: 13.72, space: 9.14, H: 1.067 }, bends: [] }, 'hold') };
const go = (f) => (R) => (R.phase === 'set' ? (R.t >= 0.16 ? 3 : 0) : f(R)), mean = (a) => a.reduce((x, y) => x + y) / a.length;
const tap = (at) => go((R) => (R.gear < 3 && R.m >= at[R.gear] && !R.down ? 1 : 0));
for (const [e, S] of Object.entries(EV)) for (const way of Object.keys(WAYS)) {
  if (way === 'phases' && S.hurdles) continue;
  const vm = speedFor(S, way, S.T), T = (h, n = 12, o = {}) => { const L = [], x = []; for (let i = 0; i < n; i++) { const R = runner(S, way, vm, { seed: i * 1.37, ...o }); L.push(runOut(S, R, h(i))); x.push(R.ties + R.clips); } return `${mean(L).toFixed(2)} (${Math.min(...L).toFixed(2)}-${Math.max(...L).toFixed(2)}${mean(x) ? ` ties/clips ${mean(x).toFixed(1)}` : ''})`; };
  const R0 = runner(S, way, vm); runOut(S, R0, rival(S, way, { off: 0 }));
  console.log(`\n${e} ${way} vm ${vm.toFixed(2)}  splits ${R0.splits.map((t, i, a) => (t - (a[i - 1] ?? 0)).toFixed(2)).join(' ')}`);
  for (const off of [0, 0.6, 1.5, 3]) console.log(`  hand off ${off}:`, T(() => rival(S, way, { off })));
  if (way !== 'phases') { console.log('  always held:', T(() => go(() => (way === 'edge' ? 1 : 3)))); console.log('  nothing held:', T(() => go(() => 0))); }
  if (way === 'edge') for (const [a, b] of [[0.2, 0.2], [0.5, 0.5], [1, 0.6], [1.5, 1]]) console.log(`  blind ${a} on ${b} off:`, T(() => go((R) => (R.t % (a + b) < a ? 1 : 0))));
  if (way === 'level') console.log('  mashing left right:', T(() => go((R) => (R.t % 0.24 < 0.12 ? 1 : 2))));
  if (way === 'phases') for (const kind of Object.keys(KINDS)) { const b = best(S, kind); console.log(`  ${kind} best at ${b.map((x) => x.toFixed(0)).join(' ')}: ${T(() => tap(b), 1, { kind })}  same for all: ${T(() => tap(best(S, 'even')), 1, { kind })} early 25%: ${T(() => tap(b.map((x) => x * 0.75)), 1, { kind })} late 25%: ${T(() => tap(b.map((x) => x * 1.25)), 1, { kind })} at once: ${T(() => tap([0, 0, 0]), 1, { kind })} never: ${T(() => tap([999, 999, 999]), 1, { kind })}`); }
}
