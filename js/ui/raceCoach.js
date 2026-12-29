// On the course (sim/coachSpot.js), on the race screen of a team you coach: where you stand (a row
// of the course's spots; tap one to jog there, which takes real race time), and when your runners
// come past, a card with a row for each: their place, their reserve, how they look, and the calls
// (Move up or Go, Tuck in, Hold). One tap a runner. A call picked while they're still coming up is
// given as they reach you. As they come into earshot the race slows to 1x (or stops, or keeps going:
// the "At a pass" setting), and goes back to its speed once they've gone by.

import { esc, clamp, store } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { nearCoach, shout, shoutsFor, moveCoach, walkTime, readRunner, SHOUTS, EAR_BEFORE } from '../sim/coachSpot.js';
import { hears, shoutAll, SHOUTS_ALL } from '../sim/teamPlan.js';
import { PLANS } from '../game/tactics.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('../sim/coachSpot.js').Coach} Coach */
/** @typedef {import('../sim/coachSpot.js').ShoutKind} ShoutKind */
/** @typedef {'slow' | 'pause' | 'keep'} PassMode */
/**
 * What the desk needs of the race screen (raceScreen.js RaceView).
 * @typedef {{ race: Race, root: HTMLElement, state: { speed: number, userSpeedAt: number, paused: boolean },
 *   setSpeed: (s: number, user?: boolean) => void }} View
 */

/** @type {Record<PassMode, { label: string, next: PassMode, title: string }>} */
const PASS = {
  slow: { label: 'Slow to 1×', next: 'pause', title: 'As your runners reach you the race slows to 1×, then goes back' },
  pause: { label: 'Stop', next: 'keep', title: 'The race stops as your runners reach you, until you call or tap Go on' },
  keep: { label: 'Keep speed', next: 'slow', title: 'The race keeps its speed: call what you can' },
};
const PASS_KEY = 'harrier.coachPass';
/** @returns {PassMode} */
const passMode = () => { const v = /** @type {string} */ (store.get(PASS_KEY, 'slow')); return v === 'pause' || v === 'keep' ? v : 'slow'; };

/** The spots to stand at, as buttons: where you are, and how long a jog it is to each other. @param {Race} race */
export function spotChips(race) {
  const c = race.onCourse;
  if (!c) return '';
  return c.spots.map((s, i) => {
    const here = c.at === i && !c.move, to = c.move?.to === i;
    let sub = race.t > 0 ? `${Math.round(walkTime(race, i))} s` : 'pick'; // (before the gun you're simply there)
    if (here) sub = 'here';
    else if (to && c.move) sub = `${Math.max(0, Math.ceil(c.move.t1 - race.t))} s`;
    return `<button class="spot${here ? ' on' : ''}${to ? ' to' : ''}" data-spot="${i}" title="${esc(s.name)}"><b>${esc(s.label)}</b><small>${sub}</small></button>`;
  }).join('');
}
/** The console of a coach on the course. @param {Race} race */
export const coachCtrls = (race) => `<div class="ctrls coach-ctrls"><div class="label cc-top"><span>Stand at</span><button class="pass" data-pass="1" title="${PASS[passMode()].title}">At a pass: <b>${PASS[passMode()].label}</b></button></div>
  <div class="spots" id="spots">${spotChips(race)}</div>${race.teamPlan ? `<div class="tshout" id="tshout">${teamShout(race)}</div>` : ''}<div class="team-list" id="team-list"></div></div>`;
/** The one shout to all of them (sim/teamPlan.js), or what came of it. @param {Race} race */
function teamShout(race) {
  const st = race.teamPlan;
  if (!st) return '';
  if (st.done) return `<span class="label">You shouted "${esc(SHOUTS_ALL[st.done.k].label)}"</span><small>${st.done.yes.length} of ${st.done.yes.length + st.done.no.length} listened</small>`;
  const n = hears(race).length;
  return `<span class="label">All of them, once</span>${Object.entries(SHOUTS_ALL).map(([k, x]) => `<button class="cbtn" data-tshout="${k}" title="${esc(x.sub)}" ${n ? '' : 'disabled'}>${esc(x.label)}</button>`).join('')}<small>${n ? `${n} would hear it` : 'Too early or too late'}</small>`;
}
/** The start sheet: how it works, and where to stand at the gun. @param {Race} race */
export const coachHow = (race) => `${race.teamPlan ? `<div class="st-sec"><h4>The plan</h4><p style="margin:0"><b>${esc(PLANS.find((p) => p.k === race.teamPlan?.plan.k)?.label ?? '')}.</b>${race.teamPlan.plan.shout ? ` If it goes wrong: ${esc(SHOUTS_ALL[race.teamPlan.plan.shout.k].label.toLowerCase())}, at ${(race.teamPlan.plan.shout.at / 1000).toFixed(1)} km.` : ''} You also have one shout to all of them.</p></div>` : ''}<div class="st-sec"><h4>On the course</h4><p style="margin:0 0 8px">Shout one thing to each runner as they come past your spot: <b>Move up</b>, <b>Tuck in</b> behind the runner ahead or <b>Hold</b> (save it), and in the last 1200 m <b>Go</b>. Personality and buy-in decide who listens, and a call that fits how they're running gives them a lift. Jogging to another spot takes race time.</p>
  <div class="spots st-spots">${spotChips(race)}</div><p class="muted" style="margin:6px 0 0;font-size:13px">${esc(race.onCourse?.spots[race.onCourse.at ?? 0]?.name ?? '')}</p></div>`;

/** ms: the longest a press holds the pass card as it is */
const PRESS = 1200;

export class CoachDesk {
  /** @param {View} v */
  constructor(v) {
    this.v = v;
    /** @type {HTMLElement | null} */ this.el = null;
    this.html = '';
    /** speed before a pass slowed it, and when */
    this.prev = 0; this.slowAt = -1;
    /** pause mode: holding the race at a pass; the passes already stopped for */
    this.hold = false; /** @type {Set<string>} */ this.stopped = new Set();
    this.chips = ''; this.all = '';
    /** a press on the card: until when it stays as it is, so the button is still there on release */
    this.pressTo = 0;
  }
  get race() { return this.v.race; }
  /** A click on the race screen: a spot, a call, the pass setting, Go on. True if it was ours. @param {HTMLElement} b */
  click(b) {
    const d = b.dataset, race = this.race;
    if (d.spot != null) { moveCoach(race, Number(d.spot)); this.refreshSpots(true); return true; }
    if (d.shout && d.rid) {
      const r = race.runners.find((x) => x.ath.id === d.rid);
      if (r) shout(race, r, /** @type {ShoutKind} */ (d.shout));
      this.html = ''; this.pressTo = 0; this.update(0);
      return true;
    }
    if (d.tshout) { shoutAll(race, /** @type {import('../sim/teamPlan.js').ShoutKey} */ (d.tshout)); this.refreshAll(); return true; }
    if (d.pass) {
      store.set(PASS_KEY, PASS[passMode()].next);
      b.innerHTML = `At a pass: <b>${PASS[passMode()].label}</b>`; b.title = PASS[passMode()].title;
      if (passMode() !== 'pause') this.hold = false;
      return true;
    }
    if (d.goon) { this.hold = false; return true; }
    return false;
  }
  /** pause mode: the race waits for you @returns {boolean} */
  held() { return this.hold; }
  /** @param {boolean} [now] */
  refreshSpots(now = false) {
    const html = spotChips(this.race);
    if (!now && html === this.chips) return;
    this.chips = html;
    for (const el of this.v.root.querySelectorAll('.spots')) el.innerHTML = html;
    const nm = $opt('.st-spots + p', this.v.root), c = this.race.onCourse;
    if (nm && c) nm.textContent = c.spots[c.move?.to ?? c.at ?? 0]?.name ?? '';
  }
  /** the shout to all of them */
  refreshAll() {
    const el = $opt('#tshout', this.v.root), html = el ? teamShout(this.race) : '';
    if (el && html !== this.all) { this.all = html; el.innerHTML = html; }
  }
  /** Each frame (the HUD): the spots, the pass card, and the race's speed at a pass. @param {number} _dt */
  update(_dt) {
    const race = this.race, c = race.onCourse;
    if (!c) return;
    this.refreshSpots(); this.refreshAll();
    const near = race.done ? [] : nearCoach(race);
    this.pace(near);
    const recent = c.shouts.filter((x) => race.t - x.t < 4).slice(-3);
    if (!near.length && !recent.length) { this.clear(); return; }
    const html = cardHtml(race, c, near, recent, this.hold);
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'moment mo-coach';
      // The card is written afresh most frames; a click needs the button it began on
      this.el.addEventListener('pointerdown', () => { this.pressTo = performance.now() + PRESS; });
      for (const up of ['pointerup', 'pointercancel']) this.el.addEventListener(up, () => { this.pressTo = Math.min(this.pressTo, performance.now() + 150); });
      $('.hud', this.v.root).appendChild(this.el);
    }
    if (html !== this.html && performance.now() >= this.pressTo) { this.html = html; this.el.innerHTML = html; }
  }
  clear() { this.el?.remove(); this.el = null; this.html = ''; this.pressTo = 0; }
  /**
   * The race's speed at a pass: slowed to 1x while one of yours is in earshot and not yet called
   * to, then back to the speed it was (unless you've changed it meanwhile); or stopped (pause).
   * @param {ReturnType<typeof nearCoach>} near
   */
  pace(near) {
    const { v, race } = this, st = v.state, mode = passMode(), c = race.onCourse;
    const queued = (/** @type {Runner} */ r) => !!c?.queue.has(r.ath.id);
    const due = near.filter((x) => !queued(x.r) && (x.k === 'ear' || x.d > -EAR_BEFORE - 25));
    if (mode === 'pause') {
      const fresh = due.filter((x) => !this.stopped.has(x.key));
      if (fresh.length) { for (const x of fresh) this.stopped.add(x.key); this.hold = true; }
      if (this.hold && !near.some((x) => !queued(x.r))) this.hold = false; // everyone's been called to
    } else this.hold = false;
    if (mode !== 'slow') { this.slowAt = -1; return; }
    if (due.length && this.slowAt < 0 && st.speed > 1) {
      this.prev = st.speed; this.slowAt = race.t; v.setSpeed(1, false);
    } else if (!due.length && this.slowAt >= 0) {
      if (st.userSpeedAt <= this.slowAt && st.speed === 1) v.setSpeed(this.prev, false);
      this.slowAt = -1;
    }
  }
}

/**
 * The pass card: a row for each runner near you, nearest first (four at most), and the last calls
 * and whether they were taken.
 * @param {Race} race @param {Coach} c @param {ReturnType<typeof nearCoach>} near @param {import('../sim/coachSpot.js').Shout[]} recent
 * @param {boolean} hold
 */
function cardHtml(race, c, near, recent, hold) {
  const sp = c.at != null ? c.spots[c.at] : null;
  const rows = near.slice(0, 4).map((x) => rowHtml(race, c, x)).join('');
  const done = recent.map((x) => {
    const r = race.runners.find((q) => q.ath.id === x.id);
    return r ? `<div class="cs-said ${x.took ? 'good' : 'bad'}">${esc(shortName(r.ath))}: "${esc(SHOUTS[x.kind].say)}" ${x.took ? 'Taken.' : `<small>${esc(x.why)}</small>`}</div>` : '';
  }).join('');
  return `<p class="cs-h"><b>${esc(sp?.label ?? '')}</b> <small>${esc(sp?.name ?? '')}</small>${hold ? '<button class="cbtn cs-on" data-goon="1">Go on ▶</button>' : ''}</p>${rows}${done}`;
}
/** @param {Race} race @param {Coach} c @param {ReturnType<typeof nearCoach>[number]} x */
function rowHtml(race, c, { r, k, d }) {
  const rd = readRunner(race, r), q = c.queue.get(r.ath.id);
  const where = k === 'ear' ? 'in earshot' : `${Math.round(-d - EAR_BEFORE)} m away`;
  let look = rd.word;
  if (rd.sheltered) look += ', sheltered';
  else if (rd.ahead) look += ', in the wind';
  const btn = (/** @type {ShoutKind} */ kind) => `<button class="cbtn${q === kind ? ' on' : ''}${kind === 'go' ? ' go' : ''}" data-shout="${kind}" data-rid="${r.ath.id}">${SHOUTS[kind].label}</button>`;
  return `<div class="cs-row ${k}"><div class="cs-l"><div class="cs-who"><span class="p">${r.curPlace}</span><b>${esc(shortName(r.ath))}</b><span class="tk"><i style="width:${clamp(rd.f, 0, 1) * 100}%"></i></span></div>
    <div class="cs-look">${esc(look)}<br><small>${esc(where)}${q ? `: will hear "${esc(SHOUTS[q].label)}"` : ''}</small></div></div><div class="mo-b">${shoutsFor(race, r).map(btn).join('')}</div></div>`;
}
