// The player's console in a race (raceScreen.js): the effort gauge, the reserve tank, and the
// status line under them, which says what matters now (the start, the kick, the hill ahead,
// the wind, the rivals around you).

import { esc, clamp, fmtTime, ordinal, effPct } from '../util.js';
import { shortName, wholeReserve, kickWord, kindWord } from '../sim/athlete.js';
import { DIP_M } from '../sim/race.js';
import { statusHtml } from './facts.js';
import { helpWith } from './firstRace.js';
import { barsOf } from './bars.js';
import { setHtml, setText } from './patch.js';
import { steepleCue } from '../sim/trackEvents.js';
import { mudCue } from '../sim/mudLines.js';
import { jumpCue, tapSaid } from './raceJump.js';
import { groundButton, rollSaid } from './raceRoll.js';
import { callButtons, callSaid } from './raceCall.js';
import { reserveLasts, steady } from './steady.js';
import { targetSpan } from './raceTarget.js';
import { cutStatus } from './cutHud.js';
import { $, $$, ctrlOf } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./raceScreen.js').Assist} Assist */
/**
 * What the status line remembers between frames.
 * @typedef {{ contact: number, startOver?: boolean, roomT?: number | null, lasting?: Partial<Record<string, number>>, speed?: number }} Memo
 */
/** @typedef {{ race: Race, state: Memo, assist: Assist, first?: boolean, ghost?: import('../game/ghost.js').Ghost | null,
 *   rival?: import('../game/raceRival.js').Rival | null, targets?: import('../game/targets.js').Targets | null }} Ctx */

/** what is happening to you, and after it what that does or what to do @param {string} cls @param {string} what @param {string} how */
const say = (cls, what, how) => `<span class="${cls}">${what}${how ? ` <small>${how}</small>` : ''}</span>`;

// The climb or descent you're on: how steep, and how far to the top or bottom.
/** @param {Race['track']} tr @param {number} s */
function hillAhead(tr, s) {
  if (tr.D < 1 || s > tr.D - 15) return null;
  const e = (/** @type {number} */ x) => tr.elevAt(Math.min(tr.D, Math.max(0, x)));
  const g = (e(s + 25) - e(s - 5)) / 30;
  if (Math.abs(g) < 0.03) return null;
  const up = g > 0;
  let end = s + 25;
  while (end < tr.D && end - s < 2000 && ((e(end + 20) - e(end)) / 20) * (up ? 1 : -1) > 0.012) end += 10;
  const dist = Math.round((end - s) / 10) * 10, pct = Math.round(Math.abs(g) * 100);
  return { up, what: `${up ? 'Uphill' : 'Downhill'} ${pct}%`, how: up ? `${dist} m to the top` : `${dist} m` };
}

/** the speed the dial asks for @param {Runner} P @param {number} ref */
function dialSpeed(P, ref) {
  const c = ctrlOf(P);
  if (c.surge || c.kick) return P.ph.vmax;
  return c.auto || c.follow || P.cover || (!c.touched && P.s < 150) ? P.target : ref * c.effort;
}

/** @type {WeakMap<HTMLElement, Record<string, string>>} what playerHud last wrote, by the console's status line (made again with the console) */
const memo = new WeakMap();
/** what a press changes, and what can't wait to be said, as a number: another one, and the words are written at once @param {Runner} P */
export function pressed(P) {
  const k = ctrlOf(P);
  return (k.follow ? 1 : 0) + (k.auto ? 2 : 0) + (k.surge ? 4 : 0) + (k.kick ? 8 : 0) + (k.touched ? 16 : 0) + (k.letgo ? 32 : 0) + (P.done ? 64 : 0)
    + (P.fall ? 128 : 0) + (P.cover ? 256 : 0) + (P.dipAt != null ? 512 : 0) + (P.calls?.length ?? 0) * 1024;
}
/** the kick on the end of the reserve bar: how much of it could be used now, and how much there was, in % of the bar @param {Runner} P */
export const kickMark = (P) => { const all = wholeReserve(P); return P.ph.kick && !P.kickOpen ? `${Math.round((P.kickLeft / all) * 100)} ${Math.round((P.ph.kick / all) * 100)}` : ''; };
/** is the kick in the bar with the rest: green, and called so @param {Runner} P */
export const kickOn = (P) => P.kickOpen && !P.done && !P.bonk && P.kickLeft > 0.15 * P.ph.kick;
/** @param {HTMLElement} tank @param {string} v */
export function showKick(tank, v) {
  if (tank.dataset.kick === v) return;
  tank.dataset.kick = v;
  const b = /** @type {HTMLElement | null} */ (tank.querySelector('b')), [has, had] = v.split(' ');
  if (!b) return;
  b.hidden = !v;
  if (v) { b.style.width = `${had}%`; b.style.setProperty('--has', `${(Number(has) / Math.max(1, Number(had))) * 100}%`); }
}
/** The gauge, the tank, the status line and the buttons. @param {Ctx} c @param {Runner} P @param {HTMLElement} root
 * @param {boolean} [words] false: only what moves, and a jump to time (raceScreen.js hudTurn) */
export function playerHud(c, P, root, words = true) {
  const { race } = c, cs = race.csNow(P);
  const ref = race.effortRef(P); // a relay's 400 or 800 leg: % of the leg's even pace
  const sus = race.sustainable(P) / ref, eff = dialSpeed(P, ref) / ref;
  const pos = (/** @type {number} */ e) => clamp((e - 0.7) / 0.7, 0, 1);
  // (each written only when it changes: the status line's html set afresh every frame was its nodes made again and the
  // console laid out again, sixty times a second, for the same words)
  const st = $('#c-status', root), m = memo.get(st) ?? /** @type {Record<string, string>} */ (memo.set(st, {}).get(st)), put = (/** @type {string} */ k, /** @type {string} */ v, /** @type {(v: string) => void} */ f) => {
    if (m[k] !== v) { m[k] = v; f(v); } };
  // (the number is the white of the bar: as the kick comes in both gain just what the green was)
  const all = wholeReserve(P), g = P.w / all, bars = barsOf($('#console', root)), { tank } = bars;
  bars.set(pos(eff), pos(sus), clamp(P.w / all, 0, 1));
  const mark = kickMark(P), joined = !!m.kick && !mark; // (the number in the same frame as the bar)
  put('kick', mark, (v) => { showKick(tank, v); });
  c.state.contact = c.state.contact * 0.85 + (P.contact ?? 0) * 0.15;
  const cue = jumpCue(race, P, c.state.speed);
  if (!words && !cue && !m.cue && !joined) return;
  m.cue = cue ? '1' : ''; // (and once more when it has gone)
  put('eff', effPct(eff), (v) => { setText($('#c-eff', root), v); });
  tank.classList.toggle('low', g < 0.35); tank.classList.toggle('empty', g < 0.08);
  put('name', kickOn(P) ? 'Kick' : 'Reserve', (v) => { tank.classList.toggle('kick', v === 'Kick'); setText($('#c-res', root), v); });
  put('gas', Math.round(g * 100) + '%', (v) => { setText($('#c-gas', root), v); });
  groundButton(root, cue, race, P, c.state.speed);
  callButtons(root, race, P);
  put('status', statusHtml(status(c, P, cs)), (v) => { setHtml(st, v); });
  const k = ctrlOf(P), dipNow = !P.done && race.D - P.s < DIP_M && P.dipAt == null;
  for (const b of $$('[data-act=follow]', root)) b.classList.toggle('on', !!k.follow);
  for (const b of $$('[data-act=auto]', root)) b.classList.toggle('on', !!k.auto);
  for (const b of $$('[data-act=surge]', root)) {
    b.classList.toggle('on', !!(k.surge || k.kick));
    if (b.dataset.dip === String(dipNow)) continue;
    b.dataset.dip = String(dipNow);
    // (as wide as it was: the shorter word let the buttons back onto one row at the line, and the whole picture moved)
    b.style.minWidth = dipNow ? `${b.getBoundingClientRect().width}px` : '';
    if (b.firstChild) b.firstChild.textContent = dipNow ? 'Dip' : 'Surge';
  }
}

/** @param {Ctx} c @param {Runner} P @param {number} cs critical speed now @returns {string[]} */
function status(c, P, cs) {
  const rs = c.race.relayStatus?.(P); // relays: whose leg it is
  if (P.out) return [`<span>Out at cut ${P.out.cut.k}, ${ordinal(P.place)}</span>`];
  if (P.done) return [`<span>Finished ${ordinal(P.place)} in ${fmtTime(P.time)}</span>`];
  if (rs?.teammate) return [`<span class="${rs.cls}">${esc(rs.text)}</span>`];
  const autoStart = !ctrlOf(P).touched && P.s < 150; // the automatic start sprint, until you take over
  const st = trouble(c, P, autoStart);
  if (rs) st.push(`<span class="${rs.cls}">${esc(rs.text)}</span>`);
  const called = callSaid(c.race, P);
  if (called) st.push(`<span class="call${called.news ? ' news' : ''}">${called.text}</span>`);
  if (c.rival && !autoStart) st.push(`<span class="sm rival">${esc(c.rival.text(P))}</span>`);
  if (c.ghost) st.push(`<span class="sm ghost">${c.ghost.text(P.s)}</span>`);
  closing(c, P, st, autoStart, cs);
  ahead(c, P, st);
  // the rivals around you
  for (const [o, gap] of rivalsNear(c.race, P)) {
    if (o === c.rival?.r) continue; // (there already, with the gap)
    const k = c.race.condition(o);
    st.push(`<span class="sm riv ${k.k}">${gap > 0 ? '▲' : '▼'} ${esc(shortName(o.ath))} ${Math.abs(gap).toFixed(0)} m, ${k.label.toLowerCase()}</span>`);
  }
  jumpOrTarget(c, P, st);
  if (c.race.cuts && !autoStart) cutStatus(c.race, P, st);
  if (ctrlOf(P).auto) st.push('<span class="sm">Auto-pace</span>');
  if (ctrlOf(P).follow) st.push('<span class="sm">Following</span>');
  // a moment answered (sim/moments.js): the move you went with, the kick
  if (P.cover && !ctrlOf(P).auto) {
    const nm = esc(shortName(P.cover.who.ath));
    st.unshift(`<span class="kick">${P.cover.from == null ? `With ${nm}'s move` : `Going after ${nm}`}</span>`);
  }
  if (ctrlOf(P).kick) st.unshift('<span class="kick">Kicking for home, Ease to stop</span>');
  kickSaid(c, P, st);
  return st;
}

/** how far before a kick comes in it's counted down to */
const SOON = 200;
/** the kick: how far to it, and that it's in. First of all that's said, for as long as it's news @param {Ctx} c @param {Runner} P @param {string[]} st */
function kickSaid(c, P, st) {
  if (!P.ph.kick || P.bonk) return;
  const left = P.kickLeft / P.ph.kick, to = c.race.legEnd(P) - P.s - P.ph.kickM;
  if (lasting(c, 'kickSaid', P.kickOpen, 8)) st.unshift(`<span class="kick">${kickWord(left, P.ph.kickKind)}</span>`);
  else if (!P.kickOpen && to < SOON && left > 0.15) st.unshift(`<span class="kick">Your ${kindWord(P.ph.kickKind)} in ${Math.max(10, Math.ceil(to / 10) * 10)} m</span>`);
}

/** the jump to time, or how it went; else the small target, unless the race is asking something @param {Ctx} c @param {Runner} P @param {string[]} st */
function jumpOrTarget(c, P, st) {
  const sp = c.state.speed, J = jumpCue(c.race, P, sp), said = J ? '' : tapSaid(c.race, P, sp), roll = rollSaid(c.race, P, sp);
  if (J) st.unshift(`<span class="jump tap">${J.text}</span>`);
  else if (said) st.unshift(`<span class="jump tap ${(P.tap?.dt ?? 0) < 0 ? 'made' : 'missed'}">${said}</span>`);
  else if (roll) st.unshift(`<span class="${roll.bad ? 'warn' : 'jump tap made'}">${roll.text}</span>`);
  else if (!P.moment || P.moment.held) { const t = targetSpan(c.targets); if (t) st.push(t); }
}

/** down, crowded, or the start @param {Ctx} c @param {Runner} P @param {boolean} autoStart */
function trouble(c, P, autoStart) {
  const { state } = c, st = [];
  if (P.fall) st.push('<span class="warn">Down, getting back up</span>');
  else if (steady(P, 'contact', c.assist !== 'none' && state.contact > 0.12, c.race.t, state.speed)) st.push(say('warn', 'Tight in here', c.first ? `find room${helpWith('steer')}` : 'bumping slows you'));
  if (autoStart && !startOver(c, P)) st.push(`<span class="kick">Get out fast${c.first ? helpWith('push') : ''}</span>`);
  return st;
}

// The start scramble is over once you take over, at 150 m (where your own start sprint
// ends), after 15 s, or once you've had a second of clear running after the first 5 s.
/** @param {Ctx} c @param {Runner} P */
function startOver({ state, race }, P) {
  const t = race.t;
  if (state.startOver) return true;
  const crowd = race.runners.some((q) => q !== P && !q.done && Math.abs(q.s - P.s) < 2.5 && Math.abs(q.l - P.l) < 1);
  if (crowd || P.fall || t < 5) state.roomT = null;
  else state.roomT ??= t;
  return (state.startOver = t > 15 || (state.roomT != null && t - state.roomT >= 1));
}

// A status that is still true but has said its piece: shown for `secs` of race time, then
// hidden until it stops being true.
/** @param {Ctx} c @param {string} key @param {boolean} on @param {number} secs */
function lasting({ state, race }, key, on, secs) {
  const L = (state.lasting ??= {});
  if (!on) { delete L[key]; return false; }
  const since = L[key] ?? race.t;
  L[key] = since;
  return race.t - since < secs;
}

/** the kick, the dip, the reserve @param {Ctx} c @param {Runner} P @param {string[]} st @param {boolean} autoStart @param {number} cs */
function closing(c, P, st, autoStart, cs) {
  const { race, assist } = c;
  // (where the race asks the player to kick, its card says so, and once is enough: sim/moments.js; auto pace isn't asked)
  const asked = race.moments && !ctrlOf(P).auto;
  if (assist === 'full' && !asked && race.kickFeasible(P) && race.legEnd(P) - P.s < 900 && !ctrlOf(P).surge && !ctrlOf(P).kick) st.push(say('kick', 'Kick now', c.first ? helpWith('surge') : 'Surge'));
  if (assist !== 'none' && race.D - P.s < 30 && P.dipAt == null && race.runners.some((q) => q !== P && Math.abs(q.s - P.s) < 2.5)) {
    st.push(say('kick', 'It\'s close', 'tap Dip a stride out'));
  }
  if (autoStart) return; // the start sprint eases off by itself at 150 m: no reserve forecast yet
  if (assist !== 'none' && steady(P, 'spending', P.vEq > cs * 1.002, race.t, c.state.speed)) st.push(reserveLine(race, P, cs));
  else if (lasting(c, 'refill', P.w / P.ph.dprime < 0.98 && !P.bonk, 20)) st.push('<span class="sm">Reserve refilling</span>');
}

/** how far the reserve lasts at this effort @param {Race} race @param {Runner} P @param {number} cs */
function reserveLine(race, P, cs) {
  const sec = P.vEq > cs ? P.w / (P.vEq - cs) : 1e5, m = Math.round(sec * P.v), left = race.legEnd(P) - P.s;
  const leg = P.relay?.k, toExchange = !!race.relay && leg !== undefined && leg < race.relay.legs.length - 1;
  if (reserveLasts(P, m, left)) return `<span class="sm">Reserve lasts to the ${toExchange ? 'exchange' : 'finish'}</span>`;
  const n = Math.min(m, left), far = n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${Math.round(n)} m`;
  return say(sec < 40 ? 'warn' : 'spend', 'Reserve', `empty in ${far}`);
}

/** the hill, the barrier, the bend and the wind @param {Ctx} c @param {Runner} P @param {string[]} st */
function ahead(c, P, st) {
  const { race, assist } = c;
  const h = hillAhead(race.track, P.s);
  if (h) st.unshift(say(h.up ? 'hill' : 'hill down', h.what, h.how));
  const j = steepleCue(race, P, assist); // steeplechase: the next barrier (one countdown to it: the jump's, once that's up, and none to one just jumped)
  if (j && !tapSaid(race, P, c.state.speed) && (j.cls === 'warn' || !jumpCue(race, P, c.state.speed))) st.unshift(`<span class="${j.cls}">${esc(j.text)}</span>`);
  if (steady(P, 'draft', P.draft, race.t, c.state.speed)) st.push(say('good', 'Drafting', 'easier behind someone'));
  if (steady(P, 'blocked', P.blocked, race.t, c.state.speed)) st.push(say('warn', 'Boxed in', c.first ? `slowed, move${helpWith('steer')}` : 'slowed, move ◀ ▶'));
  if (P.bonk) st.push(say('warn', 'Blown up', `ease off${c.first ? helpWith('ease') : ''}`));
  // on a track every bend is the same, so the reminder stops after the first two laps
  if (assist !== 'none' && P.s > 200 && !(race.course.track && P.s > 2 * race.course.lap)) bend(race, P, st);
  wind(c, P, st);
}
/** the wind where you are @param {Ctx} c @param {Runner} P @param {string[]} st */
function wind({ race, assist, state, first }, P, st) {
  const draft = steady(P, 'draft', P.draft, race.t, state.speed);
  const w = /** @type {Float32Array} */ (race.track.head)[race.track.idx(P.s)];
  if (w > 1.2 && draft) st.push('<span class="sm">Headwind, tucked in</span>');
  else if (w > 1.2) st.push(say('warn', 'Headwind', assist === 'none' ? 'harder' : `harder, tuck in${first ? helpWith('follow') : ''}`));
  else if (w < -1.2) st.push(say('good', 'Tailwind', 'easier'));
}

/** @param {Race} race @param {Runner} P @param {string[]} st */
function bend(race, P, st) {
  const b = /** @type {Float32Array} */ (race.track.bendAhead)[race.track.idx(P.s)];
  // a muddy bend whose inside the field has cut up: the firmer line is wider (mudLines.js)
  const cue = Math.abs(b) > 0.003 && mudCue(race, P);
  if (cue) st.unshift(cue === 'wide' ? '<span class="sm">Out wide, on firmer ground</span>' : say('hill', 'Mud on the inside', 'go wide'));
  else if (Math.abs(b) > 0.006) st.push(`<span class="sm">${b > 0 ? 'Left' : 'Right'} bend</span>`);
}

// the nearest rival ahead (within 40 m) and behind (within 20 m), not counting teammates
/** @param {Race} race @param {Runner} P @returns {[Runner, number][]} */
function rivalsNear(race, P) {
  const o = race.order, i = o.indexOf(P);
  /** @type {[Runner, number][]} */
  const out = [];
  for (let j = i - 1; j >= 0; j--) {
    const q = o[j], g = q.s - P.s;
    if (g > 40) break;
    if (!q.done && q.teamId !== P.teamId && g > 1) { out.push([q, g]); break; }
  }
  for (let j = i + 1; j < o.length; j++) {
    const q = o[j], g = q.s - P.s;
    if (g < -20) break;
    if (q.teamId !== P.teamId && g < -1) { out.push([q, g]); break; }
  }
  return out;
}
