// A jump or a throw that has been taken already (sim/meetEvent.js), seen again: the run-up, the takeoff and the landing where they were. The
// button is pressed for it here, at the right moments, and what comes of it is what came of it then.

import { AIR, Runup } from './runway.js';
import { High, Vault } from './over.js';
import { Ring } from './ring.js';
import { ANGLE, spearAngle } from './rules.js';

/** @typedef {import('./act.js').Act} Act */
/** @typedef {import('./rules.js').Result} Result */
/** good: it counted, or the bar stayed up; mark: how far, m @typedef {{ good: boolean, mark: number }} Was */
/** gap: from the toe to the line, m; angle: let go at, degrees; dir: a throw's, degrees from the middle @typedef {{ fix: (r: Result) => Result, gap: number, angle: number, dir: number }} Plan */

const RAD = Math.PI / 180, FINE = 1 / 240;
/** How it's going to go, for one that came to this. @param {import('./base.js').FieldKey} ev @param {Was} was @param {{ M: number, wind?: number, rnd: () => number }} o M: a good mark for them @returns {Plan} */
export function planOf(ev, { good, mark }, { M, wind = 0, rnd }) {
  const a = rnd(), b = rnd(), c = rnd() - 0.5, way = c < 0 ? -1 : 1;
  if (ev === 'high' || ev === 'vault') {
    const by = (good ? 0.01 + a * a * (ev === 'vault' ? 0.3 : 0.1) : -0.02 - a * (ev === 'vault' ? 0.28 : 0.1));
    return { gap: c * 0.12, angle: 0, dir: 0, fix: (r) => ({ ...r, foul: null, clear: good, over: by, mark: good ? r.mark || mark : 0, rattle: good && by < 0.022, lost: { plant: 0, kick: 0 } }) };
  }
  const line = ev === 'long' || ev === 'triple' || ev === 'javelin', gap = line ? (good ? 0.02 + a * a * 0.2 : -0.02 - a * 0.1) : 0, far = good ? mark : M * (0.92 + b * 0.07);
  const dir = good ? c * 18 : way * (19 + a * 7), foul = good ? null : line ? 'Foul' : 'Out of the sector';
  const angle = (ev === 'javelin' ? spearAngle(wind) : ANGLE) + c * 3;
  return { gap, angle, dir, fix: (r) => ({ ...r, foul, mark: good ? mark : 0, full: far + Math.max(0, gap), ...(line ? { gap } : { dir, cage: false }) }) };
}
/** An attempt on by dt, the button pressed as it wants it. @param {Act} act @param {Plan} plan @param {number} dt */
export function runOn(act, plan, dt) {
  const n = Math.max(1, Math.ceil(dt / FINE));
  for (let i = 0; i < n && !act.over; i++) { press(act, plan); act.step(dt / n); }
}
/** @param {Act} act @param {Plan} plan */
function press(act, plan) {
  if (act instanceof Ring) {
    const next = act.T.beats[act.q.length];
    if (act.held ? act.a >= -plan.dir * RAD : act.a >= next) { if (act.held) act.release(); else act.press(); }
    return;
  }
  if (!(act instanceof Runup)) return;
  if (act.phase === 'run') { if (act.gap <= plan.gap && act.press()) act.at = plan.gap; return; }
  if (act instanceof High || act instanceof Vault) { if (act.phase === 'fly' && act.let === null && act.air >= act.want) act.release(); return; }
  if (act.phase === 'hold') { if (act.angle >= plan.angle) act.release(); return; }
  // (the hop and the step of a triple jump: down as the foot is)
  if ('leg' in act && act.phase === 'air') { const t = /** @type {import('./runway.js').Triple} */ (act); if (t.q.length <= t.leg && t.air >= AIR[t.leg]) t.press(); }
}
