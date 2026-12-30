// Training screens shared by the career hub and the team manager: the season plan, the week
// of sessions (presets, swaps, mileage), this week's decision, the race-day warm-up, last
// week's workouts and what the training did.

import { words } from '../game/asks.js';
import { esc, clamp, fmtTime, minus } from '../util.js';
import { ATTRS } from '../sim/athlete.js';
import { FOCUS, MILES } from '../game/training.js';
import * as W from '../game/workouts.js';
import { flat5k } from '../game/career.js';
import { evMeters, evShort, isSteeple } from '../data/events.js';
import { hit, or } from './pageKit.js';
export const { aimOf, throughLine } = W;
export const peakLine = W.peakLine; // the race-flash review after the race you peaked for

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('../game/career.js').Plan} Plan */
/** @typedef {import('../game/career.js').Tier} Tier */
/** @typedef {import('../game/workouts.js').Week} Week */
/** @typedef {import('../game/workouts.js').WPlanner} WPlanner */
/** @typedef {import('../game/workouts.js').SessionKey} SessionKey */
/** @typedef {import('../game/workouts.js').Workout} Workout */
/**
 * What the plan editor and its clicks work on: a career's plan, or a training group's.
 * @typedef {object} PlanCtx
 * @property {WPlanner} owner the career or the program
 * @property {Career | null} career the career, when it is one (its weekly decisions)
 * @property {Plan} plan
 * @property {Tier} tier
 * @property {string} part 'xc' or 'track'
 * @property {import('../game/career.js').Athlete | null} ath @property {number | null} est
 * @property {number | null} event for the targets
 * @property {boolean} auto the coach writes the plan
 * @property {(v: boolean) => void} setAuto
 * @property {string | null | undefined} why the coach's reason, shown under the switch
 */
/** @typedef {{ save: () => void }} Saver */

// The workout tables, looked up by key.
const { SESSIONS, PHASES, SLOT_NAME, SLOT_CHOICES, DECISIONS, WARMUPS } = W;
/** @type {Partial<Record<string, import('../game/workouts.js').Preset>>} the week types: their sessions and why */
const PRESETS = W.PRESETS;
/** @type {Partial<Record<string, string>>} */
const LOADS = W.LOADS;
/** @type {Partial<Record<string, string>>} */
const SRC_LABEL = W.SRC_LABEL;
/** @type {Partial<Record<string, { gain: Partial<Record<string, number>> }>>} */
const FOCI = FOCUS;
/** @type {Record<string, string>} */
const ATTR = Object.fromEntries(ATTRS.map((x) => [x.k, x.label]));
/** @type {Partial<Record<number, import('../game/workouts.js').Slot>>} the days whose session can be swapped */
const KEY_DAYS = { 1: 'k1', 3: 'k2', 6: 'long' };
/** @type {Record<string, string>} */
/** @type {Record<string, { label: string, sub: string }>} the warm-ups, by a saved key */
const WARM_BY_KEY = WARMUPS;
/** @type {Record<string, string>} */
const PRESET_SHORT = { base: 'Base', threshold: 'Threshold', intervals: '5K pace', hills: 'Hills', speed: 'Speed', terrain: 'Trails', track: 'Track', recovery: 'Recovery' };
/** @type {Partial<Record<string, number>>} a rep's distance by session */
const REP_D = { vo2: 1000, fast: 400, cruise: W.MI, hills: 300 };
/** the track event a career is training for @param {Career} c @returns {number | null} */
const evOf = (c) => (c.part === 'track' ? (c.track?.season === 'indoor' ? c.track.ievents : c.track?.events)?.[0] ?? null : null);
/** a logged session's name @param {string} k */
const sessionLabel = (k) => (W.isSession(k) ? SESSIONS[k].label : k);
/** @param {SessionKey} s */
const isKey = (s) => !!SESSIONS[s].key || SESSIONS[s].slot === 'long';

// --- the season plan -----------------------------------------------------------------------
/** @param {import('../game/workouts.js').WPlanner} c a career or a program */
export function seasonStrip(c) {
  const sp = W.seasonPlan(c);
  if (!sp.target) return '';
  const week = c.sched[c.wi].week, ph = W.phaseAt(c, week, sp.target), wo = sp.target.week - week, nm = esc(sp.target.meet.name);
  let toGo = `after the ${nm}`;
  if (wo > 0) toGo = `${wo} week${wo > 1 ? 's' : ''} to the ${nm}`; else if (wo === 0) toGo = `${nm} this week`;
  return `<div class="splan">
    <div class="splan-h"><span><span class="label">Season plan</span><b title="${esc(PHASES[ph].what)}">${PHASES[ph].label}</b>, ${toGo}</span><button class="btn small ghost" data-tr="target">Peak for…</button></div>
    <div class="splan-row${sp.weeks.length > 14 ? ' dense' : ''}" role="img" aria-label="Season plan by week">${sp.weeks.map((x) => `<span class="sp-w ph-${x.phase} ${x.week === week ? 'now' : ''} ${x.week < week ? 'done' : ''}" title="Week ${minus(x.week)}: ${PHASES[x.phase].label}${x.meet ? `, ${esc(x.meet.name)}` : ''}">${x.target ? '★' : ''}${!x.target && x.meet ? '●' : ''}<i>${minus(x.week)}</i></span>`).join('')}</div>
  </div>`;
}
/** @param {App} app @param {WPlanner} c @param {() => void} done */
function targetPicker(app, c, done) {
  const T = W.targetMeet(c);
  const m = app.modal(`<h3>Peak race</h3>
    <div class="plan-grid">${c.sched.flatMap((e) => (e.type === 'meet' && e.meet.champ ? [e] : [])).map((e) => `<button class="plan ${e === T ? 'on' : ''}" data-tgt="${esc(e.meet.key)}"><b>${esc(e.meet.name)}</b><span>Week ${e.week}${e.meet.needs ? ', if you qualify' : ''}</span></button>`).join('')}</div>`);
  m.onclick = (ev) => {
    if (ev.target === m) app.closeModal();
    const b = hit(ev, '[data-tgt]'); if (!b) return;
    W.setTarget(c, b.dataset.tgt ?? ''); app.closeModal(); done();
  };
}

// --- the week ------------------------------------------------------------------------------
/** The seven days. @param {Week} wk */
export function weekGrid(wk) {
  const cells = wk.days.map((d, i) => {
    const S = SESSIONS[d.s], slot = i === 3 && wk.raceWeek && !wk.through ? null : KEY_DAYS[i] ?? null;
    let cls = isKey(d.s) ? 'key' : '';
    if (d.s === 'race' || d.s === 'rest') cls = d.s;
    const tag = slot ? 'button' : 'div';
    return `<${tag} class="wd ${cls}" ${slot ? `data-tr-slot="${slot}" aria-label="${esc(SLOT_NAME[slot])}: ${esc(S.label)}. Tap to swap."` : ''}><span class="d">${d.day}</span><b>${esc(S.short)}</b><small>${d.mi ? `${d.mi} mi` : '—'}</small></${tag}>`;
  }).join('');
  return `<div class="wgrid">${cells}</div>`;
}
/** The key sessions, with their targets. @param {Week} wk @param {PlanCtx} ctx */
function weekKeys(wk, { ath, est, event }) {
  const keys = wk.days.filter((d) => isKey(d.s)).map((d) => {
    const t = ath && est ? W.targetText(ath, est, d.s, event) : '';
    return `<li><b>${d.day}</b> ${esc(SESSIONS[d.s].label)}: ${esc(W.sessionDetail(d.s, event))}${t ? ` <span class="tgt">${esc(t[0].toUpperCase() + t.slice(1))}</span>` : ''}</li>`;
  }).join('');
  return keys ? `<ul class="wkeys">${keys}</ul>` : '';
}

/**
 * A plan editor: the coach's-plan switch, the week type, the key days and the mileage (the seven days are weekGrid).
 * @param {PlanCtx} ctx @param {Week} wk
 * @param {{ raceWeek: boolean, champ: boolean, injured?: boolean, label?: string }} o
 */
export function planEditor(ctx, wk, { raceWeek, champ, injured = false, label = 'This week' }) {
  const p = ctx.plan, M = MILES[ctx.tier], auto = ctx.auto, swapped = Object.keys(p.swaps ?? {}).length > 0;
  /** @param {string} k */
  const presetOn = (k) => { if (p.focus !== k) return ''; return swapped ? 'half' : 'on'; };
  return `<div class="tp-h"><span class="label">${esc(label)}${injured ? ' (starts when you\'re back running)' : ''}</span>
      <button class="chip auto ${auto ? 'on' : ''}" data-tr="auto" aria-pressed="${auto}">${auto ? '✓ ' : ''}Coach's plan</button></div>
    ${auto && ctx.why ? `<p class="muted tp-why">${esc(ctx.why)}</p>` : ''}
    <div class="presets" role="group" aria-label="Week type">${Object.keys(PRESETS).filter((k) => k !== 'track' || ctx.part === 'track').map((k) => `<button class="chip ${presetOn(k)}" data-tr-preset="${k}" title="${esc(PRESETS[k]?.why)}">${PRESET_SHORT[k]}</button>`).join('')}</div>
    ${weekKeys(wk, ctx)}
    <div class="tp-miles">
      <label class="label" for="miles">Weekly mileage: <b id="mi-v">${p.miles} mi</b></label>
      <input type="range" id="miles" min="${M.min}" max="${M.max}" step="5" value="${p.miles}">
    </div>
    <div class="tp-opts">
      ${p.miles >= M.ref * 0.9 && p.focus !== 'recovery' ? `<label class="tog"><input type="checkbox" data-tr-tog="doubles" ${p.doubles ? 'checked' : ''}> Doubles <small class="muted">easier on shins</small></label>` : ''}
      ${raceWeek && !champ ? `<label class="tog"><input type="checkbox" data-tr-tog="through" ${p.through ? 'checked' : ''}> Train through this meet</label>` : ''}
    </div>`;
}
/**
 * The career's context for the editor and the clicks.
 * @param {Career} c @param {{ collegeCoach?: { why: string } | null, autoFn?: (() => void) | null }} [o]
 * @returns {PlanCtx}
 */
export function careerCtx(c, { collegeCoach = null, autoFn = null } = {}) {
  const est = W.ensureWk(c).est, what = PHASES[W.phaseAt(c, c.sched[c.wi]?.week ?? 0)].what;
  const cw = collegeCoach ? null : W.coachWeek(c);
  let why = collegeCoach?.why ?? null;
  if (cw && cw.why !== what) why = cw.why; // only when it says more than the phase does
  return {
    owner: c, career: c, plan: c.plan, tier: c.tier, part: c.part, ath: c.ath, est, event: evOf(c),
    get auto() { return !!c.plan.auto; }, setAuto: (v) => { c.plan.auto = v; if (v) autoFn?.(); },
    why,
  };
}
/**
 * The training block of the career hub's week card.
 * @param {Career} c @param {Week} wk
 * @param {{ raceWeek: boolean, champ: boolean, injured: boolean, collegeCoach?: { why: string } | null }} o
 */
export function planCard(c, wk, { raceWeek, champ, injured, collegeCoach = null }) {
  return `<div class="tplan">${seasonStrip(c)}${planEditor(careerCtx(c, { collegeCoach }), wk, { raceWeek, champ, injured })}</div>`;
}

/** what a session builds: its top three ratings @param {SessionKey} k */
function builds(k) {
  /** @type {Record<string, number>} */
  const g = {};
  for (const q of SESSIONS[k].parts) for (const [a, v = 0] of Object.entries(FOCI[q.focus]?.gain ?? {})) g[a] = (g[a] ?? 0) + v * q.w;
  return Object.entries(g).sort((x, y) => y[1] - x[1]).filter(([, v]) => v >= 0.04).slice(0, 3).map(([a]) => ATTR[a]).join(', ');
}
/** @param {App} app @param {PlanCtx} ctx @param {import('../game/workouts.js').Slot} slot @param {() => void} done */
function swapSheet(app, ctx, slot, done) {
  const p = ctx.plan, cur = p.swaps?.[slot] ?? PRESETS[p.focus]?.[slot], ev = ctx.event;
  /** @param {SessionKey} k */
  const opt = (k) => {
    const S = SESSIONS[k], t = ctx.ath && ctx.est ? W.targetText(ctx.ath, ctx.est, k, ev) : '', d = builds(k), L = LOADS[k];
    const meta = d || L ? `<span class="sw-meta">${d ? `Builds: ${esc(d)}.` : 'Easy mileage.'}${L ? ` Loads: ${esc(L)}.` : ''}${S.k >= 1.5 ? ' Hard, more fatigue.' : ''}</span>` : '';
    return `<button class="plan ${k === cur ? 'on' : ''}" data-sw="${k}"><b>${esc(S.label)}</b><span>${esc(W.sessionDetail(k, ev))}${t ? ` Target: ${esc(t)}.` : ''}</span>${meta}</button>`;
  };
  const m = app.modal(`<h3>${esc(SLOT_NAME[slot])}</h3>
    <div class="swap-list">${SLOT_CHOICES[slot].filter((k) => k !== 'racepace' || ctx.part === 'track').map(opt).join('')}</div>`);
  m.onclick = (e) => {
    if (e.target === m) app.closeModal();
    const b = hit(e, '[data-sw]'); if (!b) return;
    const swaps = { ...p.swaps }, k = b.dataset.sw ?? '';
    if (k === PRESETS[p.focus]?.[slot]) delete swaps[slot]; else swaps[slot] = k;
    p.swaps = swaps; ctx.setAuto(false); app.closeModal(); done();
  };
}

// --- this week's decision and the warm-up ----------------------------------------------------
/** The week in a line: "Threshold, 35 miles." @param {Plan} p */
export const planLine = (p) => `${PRESET_SHORT[p.focus]}, ${p.miles} miles.`;
/** "{him}" as this team says it @param {Career} c @param {string} s */
const fill = (c, s) => { const w = words(c); return s.replace(/\{(\w+)\}/g, (m, k) => w[/** @type {keyof typeof w} */ (k)] ?? m); };
/** @param {Career} c @param {Week} wk */
export function decisionCard(c, wk) {
  if (c.ath.injury > 0) return '';
  const ev = W.weekDecision(c, wk);
  if (!ev?.id) return '';
  const D = DECISIONS[ev.id], ch = W.decisionChoice(ev);
  return `<div class="decide" id="ask"><span class="label">This week</span><p>${esc(D.text(c, wk.asked ?? wk, ev.who))}</p>
    <div class="dopts">${Object.entries(D.opts).map(([k, o]) => `<button class="plan ${ch === k ? 'on' : ''}" data-tr-choose="${k}"><b>${esc(o.label)}${!ev.choice && k === ch ? ' <small class="muted">(default)</small>' : ''}</b><span>${esc(fill(c, o.sub))}</span></button>`).join('')}</div></div>`;
}
/** The warm-up picked, for the row it's behind @param {Career} c */
export const warmupPeek = (c) => esc(WARM_BY_KEY[W.ensureWk(c).warm].label);
/** @param {Career} c @param {number} temp */
export function warmupCard(c, temp) {
  const w = W.ensureWk(c);
  return `<div class="decide warm"><span class="label">Warm-up, ${Math.round(temp)}°C</span>
    <div class="dopts three">${Object.entries(WARMUPS).map(([k, o]) => `<button class="plan ${w.warm === k ? 'on' : ''}" data-tr-warm="${k}"><b>${esc(o.label)}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
}
/**
 * After the race: what the warm-up did.
 * @param {Career} c @param {number} dist @param {(eff: number, dist: number) => number} secOf
 * @returns {Line | null}
 */
export function warmLine(c, dist, secOf) {
  const r = c.raceWarm; if (!r?.eff) return null;
  const s = Math.abs(secOf(r.eff, dist));
  if (!s) return null;
  const L = WARM_BY_KEY[r.k].label.toLowerCase();
  return r.eff > 0 ? { t: `The ${L} warm-up suited ${r.temp}°C and was worth ${s} s.`, k: 'good' } : { t: `The ${L} warm-up was wrong for ${r.temp}°C and cost you ${s} s.`, k: 'bad' };
}

// --- clicks ----------------------------------------------------------------------------------
/**
 * Returns true when it handled the click; `done` re-renders.
 * @param {App} app @param {PlanCtx} ctx @param {HTMLElement} b @param {() => void} done @param {Saver} s
 */
export function onClick(app, ctx, b, done, { save }) {
  const p = ctx.plan, d = b.dataset, fin = () => { save(); done(); };
  if (W.isSlot(d.trSlot)) { swapSheet(app, ctx, d.trSlot, fin); return true; }
  if (d.tr === 'target') { targetPicker(app, ctx.owner, () => { if (ctx.auto) ctx.setAuto(true); fin(); }); return true; }
  if (d.trPreset) {
    // (the one the coach picked: the plan stays the coach's)
    if (!ctx.auto || p.focus !== d.trPreset) { p.focus = d.trPreset; p.swaps = {}; ctx.setAuto(false); }
  } else if (d.trChoose) { if (ctx.career) W.choose(ctx.career, d.trChoose); }
  else if (d.trWarm) W.ensureWk(ctx.owner).warm = d.trWarm;
  else if (d.tr === 'auto') ctx.setAuto(!ctx.auto);
  else return false;
  fin();
  return true;
}
/** @param {PlanCtx} ctx @param {HTMLInputElement} t @param {Saver} s */
export function onChange(ctx, t, { save }) {
  const k = t.dataset.trTog;
  if (k !== 'doubles' && k !== 'through') return false;
  ctx.plan[k] = t.checked;
  ctx.setAuto(false);
  save();
  return true;
}

// --- last week's workouts --------------------------------------------------------------------
/** @param {Workout} r */
function splitBars(r) {
  const T = r.target;
  if (!r.reps.length || !T) return '';
  const lo = Math.min(...r.reps, T * 0.97), hi = Math.max(...r.reps, T * 1.04);
  /** @param {number} t */
  const y = (t) => clamp((t - lo) / (hi - lo), 0, 1);
  /** @param {number} t */
  const pace = (t) => { if (t > T * 1.006) return 'slow'; return t < T * 0.994 ? 'quick' : ''; };
  return `<div class="splits" aria-hidden="true"><i class="tline" style="bottom:${(1 - y(T)) * 100}%"></i>${r.reps.map((t) => `<span class="${pace(t)}" style="height:${(1 - y(t)) * 88 + 12}%" title="${fmtTime(t, r.d !== undefined && r.d < 1000 ? 1 : 0)}"></span>`).join('')}</div>`;
}
/** @param {Workout[]} list @param {import('../game/career.js').Athlete} ath @param {number | null} event */
function workoutRows(list, ath, event) {
  return list.map((r) => `<div class="wo ${r.tone ?? ''}">
    <div class="wo-h"><b>${esc(r.day ?? '')}</b> ${esc(W.workoutLine(r))}</div>
    ${splitBars(r)}
    <p class="wo-feel">${esc(r.feel ?? '')}${r.trend != null && Math.abs(r.trend) >= 0.3 && r.key === 'hills' ? ` ${Math.abs(r.trend).toFixed(1)} s a rep ${r.trend > 0 ? 'quicker' : 'slower'} than last time.` : ''}</p>
    ${r.shape ? `<p class="wo-shape">${esc(W.shapeLine(r, ath, event))}${r.trend ? ` <span class="${r.trend > 0 ? 'up' : 'dn'}">${r.trend > 0 ? '▲' : '▼'} ${Math.abs(r.trend)} s</span>` : ''}</p>` : ''}
    ${r.mate ? `<p class="muted wo-mate">${esc(r.mate)}</p>` : ''}
  </div>`).join('');
}
/** @param {Career} c */
export function workoutPanel(c) {
  const w = W.ensureWk(c), ev = evOf(c), part = or(c.part, 'xc');
  // The newest week of this season's part with workouts in it (a race week, an injured week or one
  // from last season has none: they used to leave "Week 14" over "Nothing yet this season").
  // (the newest lw.n of a week, or all for a save without it: indoor and outdoor track are one part whose weeks both count from 1)
  const lw = w.last?.n && w.last.s === c.season && w.last.part === part ? w.last : null;
  const i0 = lw ? -1 : w.log.findIndex((x) => x.s === c.season && x.part === part);
  const run = i0 < 0 ? [] : w.log.slice(i0);
  const n = run.findIndex((x) => x.s !== run[0].s || x.part !== run[0].part || x.w !== run[0].w);
  const last = (lw ? w.log.filter((x) => x.s === lw.s && x.part === lw.part && x.w === lw.w).slice(0, lw.n) : run.slice(0, n < 0 ? undefined : n)).reverse();
  const wkNo = lw?.w ?? run[0]?.w;
  const shapes = w.log.flatMap((x) => (x.shape && x.s === c.season && x.part === part ? [x.shape] : [])).reverse();
  const pred = c.coached ? W.shape5k(c.ath) : flat5k(c.ath); // (a runner's own 5K is the one on every other page)
  let evs = c.tier === 'hs' ? [1600, 3200] : [1500, 10000];
  // (a track season's flat events only: a steeple or a relay has no flat-out equivalent)
  if (c.part === 'track') evs = (c.track?.events ?? []).filter((ev) => typeof ev === 'number' && !isSteeple(ev));
  const body = last.length ? workoutRows(last.map((x) => ({ ...x, label: sessionLabel(x.key), n: x.reps.length, d: x.key === 'racepace' ? W.racepaceSpec(ev).d : REP_D[x.key] ?? 0 })), c.ath, ev)
    : `<p class="muted">Nothing yet this season.</p>`;
  return `<div class="panel wopanel"><div class="fc-h"><h3>Workouts</h3>${last.length ? `<span class="muted" style="font-size:14px">Week ${wkNo}</span>` : ''}</div>
    ${body}
    <div class="shape"><span class="label">Rested, you'd run</span><p><b class="num">${fmtTime(c.coached ? Math.round(pred) : pred, 0)}</b> 5K${evs.map((/** @type {number} */ d) => `, <b class="num">${fmtTime(W.equiv(c.ath, pred, evMeters(d)), d < 3000 ? 1 : 0)}</b> ${esc(evShort(d))}`).join('')}</p>
    ${shapes.length >= 2 ? `${spark(shapes)}<p class="muted" style="font-size:13px;margin:4px 0 0">${fmtTime(shapes[0], 0)} → ${fmtTime(shapes[shapes.length - 1], 0)}</p>` : ''}</div>
  </div>`;
}
/** @param {number[]} vals */
function spark(vals) {
  const Wd = 300, H = 48, lo = Math.min(...vals), hi = Math.max(...vals), n = vals.length;
  /** @param {number} i */
  const x = (i) => 4 + (i * (Wd - 8)) / Math.max(1, n - 1);
  /** @param {number} v */
  const y = (v) => 6 + ((v - lo) / Math.max(1, hi - lo)) * (H - 12);
  return `<svg class="spark" viewBox="0 0 ${Wd} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}"/></svg>`;
}

// --- what training did ------------------------------------------------------------------
/** @param {Career} c */
export function progressPanel(c) {
  const w = W.ensureWk(c), by = /** @type {Record<string, Gain>} */ (W.seasonGains(c)), part = or(c.part, 'xc');
  /** @typedef {{ total: number, src: { src: string, v: number, n: number }[] }} Gain */
  const rows = ATTRS.map((x) => ({ k: x.k, label: x.label, .../** @type {Gain} */ (by[x.k] ?? { total: 0, src: [] }) })).filter((r) => r.total >= 0.05).sort((a, b) => b.total - a.total);
  /** @typedef {{ s: number, part: string, w: number, mi: number, x: number, ph: string, i?: number }} Hist */
  // (indoor and outdoor are both the track part: only the one under way now)
  const ind = part === 'track' && /** @type {any} */ (c).track?.season === 'indoor';
  const hist = w.hist.filter((/** @type {Hist} */ h) => h.s === c.season && h.part === part && !!h.i === ind);
  const max = Math.max(MILES[c.tier].max * 0.7, ...hist.map((/** @type {Hist} */ h) => h.mi + h.x));
  /** @param {Hist} h */
  const bar = (h) => `<span class="ph-${h.ph}" title="Week ${h.w}: ${h.mi} mi${h.x ? ` (+${h.x} cross-training)` : ''}"><i style="height:${(h.mi / max) * 100}%"></i>${h.x ? `<i class="x" style="height:${(h.x / max) * 100}%"></i>` : ''}<small>${h.mi || (h.x ? 'X' : '0')}</small></span>`;
  return `<div class="panel"><h3>What training did</h3>
    ${rows.length ? `<ul class="gains">${rows.map((r) => `<li><b>${esc(r.label)} +${r.total.toFixed(1)}</b><span>${r.src.filter((s) => s.v >= 0.05).slice(0, 3).map((s) => `${esc(SRC_LABEL[s.src] ?? s.src)} +${s.v.toFixed(1)}${s.n > 1 ? ` (${s.n} wk)` : ''}`).join(', ')}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing yet this season.</p>'}
    ${hist.length ? `<span class="label" style="margin-top:12px">Weekly mileage</span><div class="mibars ${Math.max(hist.length, c.sched.length) > 12 ? 'dense' : ''}" style="grid-template-columns:repeat(${Math.max(hist.length, c.sched.length)}, minmax(0, 1fr))">${hist.map(bar).join('')}</div>
      <p class="muted" style="font-size:13px;margin:6px 0 0"><span class="ph-key ph-base">base</span> <span class="ph-key ph-build">build</span> <span class="ph-key ph-sharpen">sharpen</span> <span class="ph-key ph-taper">taper</span> <span class="ph-key ph-hold">champs</span></p>` : ''}
  </div>`;
}

// --- the week's report ---------------------------------------------------------------------
/** @param {Career} c @param {{ workouts?: Workout[], rival?: string }} rep @returns {Line[]} */
export function reportLines(c, rep) {
  const ev = evOf(c);
  /** @type {Line[]} */
  const L = [];
  for (const r of rep.workouts ?? []) {
    const up = r.shape && (r.trend ?? 0) > 0 ? 'good' : '';
    L.push({ t: [`${r.day}, ${W.workoutLine(r)} ${r.feel}`, W.shapeLine(r, c.ath, ev)].filter(Boolean).join(' '), k: r.tone === 'bad' ? 'bad' : up, w: 0 });
  }
  if (rep.rival) L.push({ t: rep.rival, w: 0 });
  return L;
}
/**
 * The same in short, with the shape a workout showed: "Endurance +0.7, Hills +0.4. In 16:58 5K shape, 6 s quicker."
 * @param {{ gains?: Record<string, number>, workouts?: Workout[] }} rep
 */
export function gainBrief(rep) {
  const g = Object.entries(rep.gains ?? {}).filter(([, v]) => v >= 0.05).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const r = rep.workouts?.find((x) => x.shape), d = Math.round(r?.trend ?? 0);
  const by = d ? `, ${Math.abs(d)} s ${d > 0 ? 'quicker' : 'slower'}` : '';
  return [g.length ? `${g.map(([k, v]) => `${ATTR[k]} +${v.toFixed(1)}`).join(', ')}.` : '', r?.shape ? `In ${fmtTime(r.shape, 0)} 5K shape${by}.` : ''].filter(Boolean).join(' ');
}
/**
 * "Training gains: Endurance +0.7 (long run, mileage), Hills +0.4 (hill repeats)."
 * @param {{ gains?: Record<string, number>, src?: Record<string, Partial<Record<string, number>>> }} rep
 */
export function gainText(rep) {
  const g = Object.entries(rep.gains ?? {}).filter(([, v]) => v >= 0.05).sort((x, y) => y[1] - x[1]);
  if (!g.length) return null;
  /** @param {string} k */
  const from = (k) => Object.entries(rep.src ?? {}).map(([s, o]) => /** @type {const} */ ([s, o[k] ?? 0])).filter(([, v]) => v >= 0.03).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([s]) => SRC_LABEL[s] ?? s);
  return 'Training gains: ' + g.map(([k, v]) => { const f = rep.src ? from(k) : []; return `${ATTR[k]} +${v.toFixed(1)}${f.length ? ` (${f.join(', ')})` : ''}`; }).join(', ') + '.';
}
