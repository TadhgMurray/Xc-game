// The race view: canvas scene + broadcast HUD + controls for the player,
// coaching calls for the manager, or a plain broadcast to watch.

import { esc, clamp, fmtTime, fmtPace, ordinal, store } from '../util.js';
import { Scene } from '../render/scene.js';
import { nextStyle } from '../render/pixel.js';
import { drawProfile, drawMap } from '../render/overview.js';
import { shortName } from '../sim/athlete.js';
import { takeDial, DIP_M } from '../sim/race.js';
import { showResults } from './results.js';
import { realAt } from '../sim/trackEvents.js';
import { sound } from '../audio.js';
import { openReport } from './report.js';
import { $, $opt, $$, $canvas, hit, teamScores } from './screenTypes.js';
import { playerHud } from './raceStatus.js';
import { SPEEDS, raceHtml, teamCtrls, watchCtrls, playerCtrls, keysHelp, doneHtml, pauseHtml, boardHtml, startHtml, briefing, watchBrief } from './raceSheet.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {Scene & { hideBottom?: number, fixedS?: number | null }} RaceScene */
/** @typedef {'player' | 'watch' | 'coach' | 'manager'} Mode */
/** @typedef {'dir' | 'finish' | 'leader' | 'team' | 'manual' | 'next' | 'prev'} Cam */
/** @typedef {'chase' | 'side'} ViewKind */
/** @typedef {'full' | 'hints' | 'none'} Assist */
/**
 * What the screen keeps between frames; the multi hooks read and set some of it.
 * @typedef {{ cam: Cam | null, camT: number, pickT: number, spectating: boolean, speed: number, paused: boolean, acc: number,
 *   lastEv: number, raf: number, ended: boolean, autoSlowed: boolean, boardT: number, tab: string, playerDoneShown: boolean,
 *   userSpeedAt: number, countdown: number, contact: number, viewBefore?: string, wxText?: string, ch?: number,
 *   startOver?: boolean, roomT?: number | null, lasting?: Partial<Record<string, number>>, warm?: boolean, doneAt?: number,
 *   turnPaused?: boolean }} State
 */
/**
 * What the multi hooks get to work with.
 * @typedef {{ app: App, race: Race, root: HTMLElement, scene: RaceScene, state: State, overlay: (html: string) => HTMLElement,
 *   closeOverlay: () => void, setSpeed: (s: number, user?: boolean) => void, end: () => void, finishNow: () => void,
 *   spectate: () => void, cleanup: () => void, opts: RaceOpts }} HookApi
 */
/**
 * Several people in one race, on this screen or online: the hooks in js/ui/multi.js.
 * @typedef {{ attach?: (api: HookApi) => void, consoleHtml?: () => string, keysHtml?: () => string,
 *   onKey?: (e: KeyboardEvent) => boolean, pointer?: (e: PointerEvent) => boolean, onView?: (v: ViewKind) => void,
 *   setGfx?: () => void, hud?: (dt: number) => void, frame?: (dt: number) => void, advance?: (dt: number) => void,
 *   warmUp?: () => boolean, draw?: (dt: number) => void, localDone?: () => boolean, doneHtml?: () => string | null,
 *   evText?: (ev: import('../sim/types.js').LogEvent) => string | null | undefined, menu?: () => void, onGo?: () => boolean,
 *   canFinish?: () => boolean, ended?: () => void, spectate?: () => void, cleanup?: () => void, resize?: () => void }} Hooks
 */
/**
 * @typedef {{ race: Race, mode?: Mode, myTeam?: string | null, multi?: Hooks | null, speed?: number,
 *   coach?: { id: string, left: () => number, call?: (type: 'push' | 'settle') => void, intro?: string },
 *   onDone?: (race: Race) => void, onQuit?: () => void, continueLabel?: string }} RaceOpts
 */

/** @param {App} app @param {RaceOpts} opts */
export function runRace(app, opts) {
  const v = new RaceView(app, opts);
  return { scene: v.scene, cleanup: v.cleanup };
}

/**
 * The race keys: each returns true to keep the key from scrolling the page.
 * @type {Partial<Record<string, (v: RaceView, down: boolean) => boolean | void>>}
 */
const KEYS = {
  ArrowUp: (v, down) => { if (down) v.effortBy(0.005); return true; },
  ArrowDown: (v, down) => { if (down) v.effortBy(-0.005); return true; },
  Space: (v, down) => { if (v.ctrl) { v.touch(); v.ctrl.surge = down; if (down) v.tryDip(); } return true; },
  KeyD: (v, down) => { if (down) v.tryDip(); },
  KeyF: (v, down) => { if (down) v.toggle('follow'); },
  KeyA: (v, down) => { if (down) v.toggle('auto'); },
  ArrowLeft: (v, down) => { v.steerKey(-1, down); return true; },
  ArrowRight: (v, down) => { v.steerKey(1, down); return true; },
  KeyP: (v, down) => { if (down) v.togglePause(); },
  KeyC: (v, down) => { if (down) { v.cycleCam(1); if (v.state.spectating) v.setCam('manual', true); } },
  KeyV: (v, down) => { if (down) v.flipView(); },
  KeyG: (v, down) => { if (down) v.setGfx(nextStyle(v.scene.style)); },
  KeyM: (_v, down) => { if (down) sound.toggle(); },
};
Object.assign(KEYS, { KeyW: KEYS.ArrowUp, KeyS: KEYS.ArrowDown, Escape: KEYS.KeyP });
/** @type {Partial<Record<Cam, string>>} */
const CAM_TAG = { dir: 'Director', team: 'Your team', leader: 'Leader' };

class RaceView {
  /** @param {App} app @param {RaceOpts} opts */
  constructor(app, opts) {
    const race = opts.race, mode = opts.mode ?? 'player';
    this.app = app; this.opts = opts; this.race = race; this.mode = mode;
    this.myTeam = opts.myTeam ?? null;
    this.root = $('#scr-race');
    /** @type {'mi' | 'km'} */
    this.unit = race.course.country === 'USA' ? 'mi' : 'km';
    /** @type {Runner | null} */
    this.P = race.player;
    this.mp = opts.multi ?? null; // several people in the race: on this screen or online (multi.js)
    this.root.innerHTML = raceHtml(race, this.unit, this.consoleCtrls());
    app.show('race');
    this.scene = /** @type {RaceScene} */ (new Scene($canvas('.race-cv', this.root)));
    this.scene.setRace(race);
    sound.begin(race);
    // behind is the default; a view you pick yourself is remembered
    this.setView(store.get('harrier.viewPick') === 'side' ? 'side' : 'chase');
    this.coachR = this.followMine();
    this.state = initState(mode, opts.speed);
    this.lastFrame = performance.now();
    this.setSpeed(this.state.speed, false);
    this.scene.zoom = this.scene.zoomTarget;
    this.ctrl = this.P?.ctrl;
    // assists: full (pacing arrow, hints, auto-pace), hints (no arrow or auto-pace), or none
    this.assist = /** @type {Assist | null} */ (store.get('harrier.assist')) ?? 'full';
    this.applyAssist();
    /** @type {number | undefined} */
    this.holdTimer = undefined;
    this.listen();
    // A director picks who to watch: a fight for places, someone closing on the line, your
    // own team. Or park the camera on the finish line and watch them come in.
    this.mineId = this.myTeam ?? this.P?.teamId ?? null;
    this.hasMine = !!this.mineId && race.runners.filter((/** @type {Runner} */ r) => r.teamId === this.mineId).length > 1;
    if (mode === 'watch') queueMicrotask(() => { this.setView('side'); this.setCam('dir'); });
    window.addEventListener('resize', this.onResize);
    // the console's size is read only after it (or the screen) changes size: reading it each
    // frame makes the browser lay the page out again after every HUD update
    /** @type {ResizeObserver | null} */
    this.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { this.fitted = false; }) : null;
    this.fitted = false;
    /** @type {Record<string, string>} */
    this._hud = {};
    const el = (/** @type {string} */ id) => $(`#${id}`, this.root);
    this.el = { sec: el('h-sec'), next: el('h-next'), clock: el('h-clock'), rem: el('h-rem'), place: el('c-place'),
      pace: el('c-pace'), rows: el('board-rows'), tick: el('ticker'), prof: el('prof'), mini: el('mini'),
      console: el('console'), wx: $opt('#h-wx', this.root) };
    const { scene, state, overlay, closeOverlay, setSpeed, end, finishNow, spectate, cleanup } = this;
    this.mp?.attach?.({ app, race, root: this.root, scene, state, overlay, closeOverlay, setSpeed, end, finishNow, spectate,
      cleanup, opts });
    state.raf = requestAnimationFrame(this.frame);
    this.startSequence();
  }
  consoleCtrls() {
    const { mode } = this;
    if (mode === 'player') return this.mp?.consoleHtml?.() ?? playerCtrls();
    if (mode === 'coach') return teamCtrls('Call from the side: <b id="calls-left"></b>');
    if (mode === 'manager') return teamCtrls('Your runners');
    return watchCtrls(this.race, this.myTeam);
  }
  /** a manager follows their best runner; a coach their athlete, who they can call out to (opts.coach) */
  followMine() {
    const { race, scene, myTeam, opts } = this;
    if (this.mode === 'manager' && myTeam) {
      scene.highlightTeam = myTeam;
      const mine = race.runners.filter((/** @type {Runner} */ r) => r.teamId === myTeam)
        .sort((/** @type {Runner} */ a, /** @type {Runner} */ b) => b.ath.a.end - a.ath.a.end);
      scene.follow = mine[0] ?? null;
    }
    if (this.mode !== 'coach') return null;
    /** @type {Runner | null} */
    const r = race.runners.find((/** @type {Runner} */ x) => x.ath.id === opts.coach?.id) ?? null;
    if (r) { scene.follow = r; scene.highlightTeam = r.teamId; }
    return r;
  }

  listen() {
    const { root } = this;
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    // assigned, not added: #scr-race outlives each race, so listeners must not pile up
    root.onpointerdown = (e) => this.onPointerDown(e);
    root.onpointerup = this.onPointerUp;
    root.onpointercancel = this.onPointerUp;
    root.onclick = (e) => this.onClick(e);
    if (window.innerWidth < 760 || window.innerHeight < 520) $('#board', root).classList.add('hidden-sm');
  }

  /** @param {ViewKind} v @param {boolean} [pick] */
  setView(v, pick = false) {
    this.scene.view = v;
    if (pick) store.set('harrier.viewPick', v);
    const b = $('#h-view', this.root);
    b.textContent = v === 'chase' ? 'Side view' : 'Behind';
    b.classList.toggle('on', v === 'chase');
    this.mp?.onView?.(v); // split screen: every view
  }
  flipView() { this.setView(this.scene.view === 'chase' ? 'side' : 'chase', true); }
  /** @param {number} s @param {boolean} [user] */
  setSpeed = (s, user = true) => {
    this.state.speed = s;
    if (user) this.state.userSpeedAt = this.race.t;
    for (const b of $$('#speed [data-sp]', this.root)) b.classList.toggle('on', Number(b.dataset.sp) === s);
    this.scene.zoomTarget = clamp(1.5 / Math.sqrt(s), 0.32, 1);
  };

  // --- input -------------------------------------------------------------
  touch() { if (this.ctrl) this.ctrl.touched = true; }
  /** @param {number} d */
  effortBy(d) {
    if (!this.ctrl) return;
    takeDial(this.race, this.P);
    this.ctrl.effort = clamp(this.ctrl.effort + d, 0.7, 1.4);
  }
  /** Follow the runner ahead, or auto-pace (full assists only): one or the other. @param {'follow' | 'auto'} k */
  toggle(k) {
    const { ctrl } = this;
    if (!ctrl || (k === 'auto' && this.assist !== 'full')) return;
    this.touch();
    ctrl[k] = !ctrl[k];
    ctrl[k === 'auto' ? 'follow' : 'auto'] = false;
  }
  /** @param {string} g */
  setGfx(g) {
    this.scene.setGfx(g);
    this.mp?.setGfx?.();
    for (const x of $$('[data-gfx]', this.root)) x.classList.toggle('on', x.dataset.gfx === this.scene.style);
  }
  // steering: hold a direction to drift across the course, let go to hold that line
  /** @param {number} dir */
  steer(dir) {
    if (!this.ctrl) return;
    this.ctrl.steer = dir;
    if (!dir && this.P) this.P.lt = this.P.l;
  }
  /** @param {number} dir @param {boolean} down */
  steerKey(dir, down) {
    if (down) this.steer(dir);
    else if (this.ctrl?.steer === dir) this.steer(0);
  }
  applyAssist() {
    this.root.dataset.assist = this.assist;
    if (this.ctrl && this.assist !== 'full') this.ctrl.auto = false;
  }
  /** @param {() => void} fn */
  hold(fn) { fn(); this.release(); this.holdTimer = window.setInterval(fn, 90); }
  release() { window.clearInterval(this.holdTimer); this.holdTimer = undefined; }
  // in the last few metres the surge button is the dip: lean the chest at the line
  tryDip() {
    const P = this.race.player;
    if (this.ctrl && P && !P.done && this.race.D - P.s < DIP_M && P.dipAt == null) this.ctrl.dip = true;
  }
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    if (this.mp?.onKey?.(e)) return;
    if (e.repeat && !['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    const down = e.type === 'keydown', k = KEYS[e.code];
    if (k) { if (k(this, down)) e.preventDefault(); } else if (down && /^Digit[1-6]$/.test(e.code)) this.setSpeed(SPEEDS[Number(e.code.slice(5)) - 1]);
  };
  /** @param {PointerEvent} e */
  onPointerDown(e) {
    if (this.mp?.pointer?.(e)) return;
    const b = hit(e, '[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'up') this.hold(() => this.effortBy(0.005));
    if (a === 'down') this.hold(() => this.effortBy(-0.005));
    if (a === 'surge' && this.ctrl) { this.touch(); this.ctrl.surge = true; this.tryDip(); capture(b, e); }
    if (a === 'left' || a === 'right') { this.steer(a === 'left' ? -1 : 1); capture(b, e); }
  }
  /** @param {PointerEvent} e */
  onPointerUp = (e) => {
    if (this.mp?.pointer?.(e)) return;
    this.release();
    const { ctrl } = this, leave = e.type === 'pointerleave';
    if (ctrl?.surge && !leave) ctrl.surge = false;
    if (ctrl?.steer && !leave) this.steer(0);
  };
  /** @param {MouseEvent} e */
  onClick(e) {
    const b = hit(e); if (!b) return;
    const d = b.dataset;
    if (d.sp) this.setSpeed(Number(d.sp));
    if (d.act === 'follow' || d.act === 'auto') this.toggle(d.act);
    if (d.gfx) this.setGfx(d.gfx);
    if (d.assist) this.pickAssist(b, d.assist);
    if (d.cam) this.setCam(/** @type {Cam} */ (d.cam));
    if (b.id === 'h-pause') this.togglePause();
    if (d.o2 === 'res') this.finishNow();
    if (b.id === 'h-view') this.flipView();
    if (b.id === 'h-board') $('#board', this.root).classList.toggle('hidden-sm');
    if (d.t) this.pickTab(b, d.t);
    this.boardClick(e, b);
  }
  /** @param {HTMLElement} b @param {string} a */
  pickAssist(b, a) {
    this.assist = /** @type {Assist} */ (a);
    store.set('harrier.assist', a);
    this.applyAssist();
    for (const x of $$('[data-assist]', this.root)) x.classList.toggle('on', x === b);
  }
  /** @param {HTMLElement} b @param {string} t */
  pickTab(b, t) {
    this.state.tab = t;
    for (const x of $$('.board .tabs button', this.root)) x.classList.toggle('on', x === b);
    this.state.boardT = 0;
  }
  /** orders from the team list, and a tap on a runner to follow them @param {MouseEvent} e @param {HTMLElement} b */
  boardClick(e, b) {
    const { race, state, scene } = this, order = b.dataset.order;
    const byId = (/** @type {string | undefined} */ id) => race.runners.find((x) => x.ath.id === id) ?? null;
    if (order === 'push' || order === 'settle') { // the only orders on the board
      const r = byId(b.dataset.rid);
      if (this.mode === 'coach') this.opts.coach?.call?.(order); // the coach module decides whether they listen
      else if (r) r.order = { type: order, until: race.t + 75 };
      state.boardT = 0;
    }
    const tr = hit(e, '.trow');
    if (tr && !order) { scene.follow = byId(tr.dataset.rid); if (state.spectating) this.setCam('manual', true); }
    const fr = hit(e, '[data-frid]');
    if (!fr || !state.spectating) return;
    const r = byId(fr.dataset.frid);
    if (r && !r.done) { scene.follow = r; this.setCam('manual', true); }
  }
  /** @param {number} dir */
  cycleCam(dir) {
    const { race, scene } = this, list = race.order;
    const i = list.indexOf(scene.follow ?? race.player ?? list[0]);
    scene.follow = list[clamp(i + dir, 0, list.length - 1)];
  }

  // --- spectating ---------------------------------------------------------
  /** @param {Cam} c @param {boolean} [keep] */
  setCam(c, keep = false) {
    const { race, scene, state } = this;
    if (c === 'next' || c === 'prev') { this.cycleCam(c === 'prev' ? -1 : 1); c = 'manual'; keep = true; }
    if (c === 'team') {
      const mine = race.order.filter((/** @type {Runner} */ r) => r.teamId === this.mineId && !r.done);
      if (mine.length) scene.follow = mine[((scene.follow ? mine.indexOf(scene.follow) : -1) + 1) % mine.length];
      keep = true;
    }
    if (c === 'leader') { scene.follow = race.order.find((/** @type {Runner} */ r) => !r.done) ?? race.order[0]; keep = true; }
    const wasFinish = state.cam === 'finish';
    state.cam = c; state.camT = race.t; state.pickT = 0;
    this.finishCam(c === 'finish', wasFinish);
    if (c === 'dir' && !keep) this.directorTick(true);
    for (const b of $$('[data-cam]', this.root)) b.classList.toggle('on', b.dataset.cam === c);
    state.boardT = 0;
  }
  /** park the camera on the line (from the side), or take it off @param {boolean} on @param {boolean} wasOn */
  finishCam(on, wasOn) {
    const { scene, state } = this;
    if (on) {
      if (!wasOn) state.viewBefore = scene.view;
      if (scene.view === 'chase') this.setView('side');
      scene.fixedS = this.race.D - 4;
    } else {
      scene.fixedS = null;
      if (wasOn && state.viewBefore === 'chase') this.setView('chase');
    }
  }
  /** @param {Runner} r */
  battleGap(r) {
    const o = this.race.order, i = o.indexOf(r);
    const a = i > 0 ? o[i - 1] : null, b = i + 1 < o.length ? o[i + 1] : null;
    return Math.min(a && !a.done ? a.s - r.s : 99, b && !b.done ? r.s - b.s : 99);
  }
  directorPick() {
    const { race, scene } = this;
    /** @type {Runner | null} */
    let pick = null, bs = -1e9;
    race.order.forEach((/** @type {Runner} */ r, /** @type {number} */ i) => {
      if (r.done) return;
      const g = this.battleGap(r), toGo = race.D - r.s;
      let sc = g < 4 ? (4 - g) * 1.2 : 0;
      if (toGo < 300) sc += 4;
      else if (toGo < 800) sc += 1.5;
      if (this.hasMine && r.teamId === this.mineId) sc += 2.5;
      if (i < 3) sc += 1.5;
      if (r === scene.follow) sc += 1.5; // don't flick between near-equals
      sc -= toGo / 1500;
      if (sc > bs) { bs = sc; pick = r; }
    });
    return pick;
  }
  directorTick(force = false) {
    const { race, scene, state } = this, f = scene.follow;
    const finished = f?.done && race.t - (f.time ?? 0) > 2.5; // let them cross the line first
    if (!force && f && !finished && race.t - state.camT < 14 * Math.max(1, state.speed / 2)) return;
    const pick = this.directorPick();
    if (pick && pick !== f) { scene.follow = pick; state.camT = race.t; }
  }
  /** @param {Runner | null | undefined} r */
  camReason(r) {
    if (!r) return '';
    const { race, state } = this;
    if (state.cam === 'finish') {
      return r.done ? 'Finish line' : `Finish line. Next in: <b>${esc(shortName(r.ath))}</b>, ${Math.round(race.D - r.s)} m out`;
    }
    return `<span class="tag">${CAM_TAG[state.cam ?? 'manual'] ?? 'Following'}</span> <b>${esc(shortName(r.ath))}</b> <small>${esc(r.team?.short ?? '')}</small>, ${this.why(r)}`;
  }
  /** why the camera is on them @param {Runner} r */
  why(r) {
    if (r.done) return `finished ${ordinal(r.place)}, ${fmtTime(r.time)}`;
    if (this.battleGap(r) < 3) return `fighting for ${ordinal(r.curPlace)}`;
    if (this.race.D - r.s < 300) return `${ordinal(r.curPlace)}, closing on the line`;
    return r.curPlace === 1 ? 'leading' : ordinal(r.curPlace);
  }
  spectateHud() {
    const { race, state, scene, root } = this;
    if (state.cam === 'finish') {
      const next = race.order.find((/** @type {Runner} */ r) => !r.done);
      if (next) scene.follow = next;
    }
    const now = $opt('#w-now', root), feed = $opt('#w-feed', root), tm = $opt('#w-teams', root);
    if (now) now.innerHTML = this.camReason(scene.follow);
    if (feed) feed.innerHTML = this.feedHtml();
    if (tm) tm.innerHTML = this.teamsLine();
  }
  feedHtml() {
    const { race } = this, last = race.finishers.slice(-4).reverse(), W0 = race.finishers[0];
    if (!last.length) return `<div class="fr gap">No finishers yet</div>`;
    /** @param {Runner} r */
    const cls = (r) => {
      if (r.isPlayer) return 'me';
      return this.hasMine && r.teamId === this.mineId ? 'mine' : '';
    };
    return last.map((/** @type {Runner} */ r) => `<div class="fr ${cls(r)}"><span class="p">${r.place}</span><span class="sw" style="background:${r.team?.colors[0] ?? '#888'}"></span><span class="nm">${esc(shortName(r.ath))} <small>${esc(r.team?.short ?? '')}</small></span><span class="t">${r === W0 ? fmtTime(r.time) : '+' + fmtTime((r.time ?? 0) - (W0.time ?? 0))}</span></div>`).join('');
  }
  teamsLine() {
    const { race, mineId } = this;
    const sc = race.course.track ? [] : teamScores(race, true);
    const live = race.order.filter((/** @type {Runner} */ r) => !r.done).length;
    const k = sc.findIndex((x) => x.teamId === mineId);
    return sc.slice(0, 3).map((x, i) => `<span class="${x.teamId === mineId ? 'me' : ''}"><b>${i + 1}</b> ${esc(race.teams[x.teamId].short)} ${x.score}</span>`).join('')
      + (k > 2 ? `<span class="me"><b>${k + 1}</b> ${esc(race.teams[sc[k].teamId].short)} ${sc[k].score}</span>` : '')
      + `<span class="muted">${race.finishers.length} in, ${live} out</span>`;
  }
  spectate = () => {
    // swap the effort controls for the spectator console
    this.mp?.spectate?.();
    this.state.spectating = true;
    const c = $opt('.console .ctrls', this.root);
    if (c) c.outerHTML = watchCtrls(this.race, this.myTeam ?? this.P?.teamId);
    this.setSpeed(4);
    this.setView('side'); // watching reads better from the side; the next race starts behind again
    this.setCam('dir');
  };

  // --- overlays ----------------------------------------------------------
  /** @param {string} html */
  overlay = (html) => {
    let ov = $opt('.overlay', this.root);
    if (!ov) { ov = document.createElement('div'); ov.className = 'overlay'; this.root.appendChild(ov); }
    ov.innerHTML = html;
    return ov;
  };
  closeOverlay = () => { $opt('.overlay', this.root)?.remove(); };
  controlsSec() { return `<div class="st-sec"><h4>Controls</h4>${this.mp?.keysHtml?.() ?? keysHelp()}</div>`; }
  togglePause() {
    const { state, root } = this;
    if (state.ended || state.countdown) return;
    if ($opt('.overlay [data-o=go]', root)) return; // the start sheet is up: To the line starts the race
    if (this.mp?.menu) { this.mp.menu(); return; } // online: the race can't stop for one person
    state.paused = !state.paused;
    $('#h-pause', root).textContent = state.paused ? 'Play' : 'Pause';
    if (!state.paused) { this.closeOverlay(); return; }
    const { race, mode, scene } = this;
    const ov = this.overlay(pauseHtml(race, mode === 'player' ? this.controlsSec() : '', scene.style));
    ov.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o;
      if (o === 'resume') this.togglePause();
      if (o === 'report') openReport({ screen: 'race', mode, course: race.course.id, div: race.div.short, t: Math.round(race.t), view: scene.view, style: scene.style });
      if (o === 'sim') { this.closeOverlay(); this.finishNow(); }
      if (o === 'quit') { this.cleanup(); autoRest(race); if (this.opts.onQuit) this.opts.onQuit(); else this.app.home(); }
    };
  }
  /** the start sheet's left column: the race-day briefing, or the rivals to watch */
  brief() {
    const { race } = this;
    if (this.mode !== 'player') return '';
    if (race.cfg.raceDay) return briefing(race);
    return race.watch && race.player ? watchBrief(race, race.player) : '';
  }
  howTo() {
    if (this.mode === 'player') return this.controlsSec();
    if (this.mode === 'manager') return '<div class="st-sec"><h4>Your runners</h4><p style="margin:0 0 8px">Tap a name to follow them. You can tell a runner to <b>Push</b> for 75 s, or to <b>Settle</b>.</p></div>';
    if (this.mode === 'coach') return `<div class="st-sec"><h4>From the side</h4><p style="margin:0 0 8px">${esc(this.opts.coach?.intro ?? '')}</p></div>`;
    return '';
  }
  startSequence() {
    const player = this.mode === 'player';
    const intro = this.overlay(startHtml(this.race, { brief: this.brief(), how: this.howTo(), assist: player ? this.assist : null,
      style: this.scene.style, sim: !player }));
    intro.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o; if (!o) return;
      if (o === 'sim') { this.closeOverlay(); this.finishNow(); return; }
      if (this.mp?.onGo?.()) return; // online guests: the host starts the race
      this.countdown();
    };
  }
  countdown() {
    const { state, root } = this;
    state.countdown = 3;
    const ov = this.overlay(`<div class="countdown">3</div>`); ov.style.background = 'transparent';
    const t = window.setInterval(() => {
      state.countdown--;
      const cd = $opt('.countdown', root);
      if (!cd) { clearInterval(t); state.countdown = 0; return; } // the race was ended under the countdown
      if (state.countdown > 0) { cd.textContent = String(state.countdown); return; }
      clearInterval(t); this.closeOverlay(); state.countdown = 0; state.paused = false;
      const hp = $opt('#h-pause', root); if (hp) hp.textContent = 'Pause';
    }, 650);
  }
  finishNow = () => {
    if (this.mp?.canFinish && !this.mp.canFinish()) return;
    this.state.paused = true;
    autoRest(this.race);
    this.race.simulateToEnd(0.25);
    this.end();
  };
  end = () => {
    if (this.state.ended) return;
    this.state.ended = true;
    this.cleanup();
    this.mp?.ended?.();
    const { app, race, mode, myTeam, opts } = this;
    showResults(app, race, { mode, myTeam, focusId: this.coachR?.ath.id, onContinue: opts.onDone, continueLabel: opts.continueLabel });
  };
  cleanup = () => {
    const { root } = this;
    cancelAnimationFrame(this.state.raf);
    sound.end();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('resize', this.onResize);
    this.ro?.disconnect();
    root.onpointerdown = root.onpointerup = root.onpointercancel = root.onclick = null;
    this.release();
    this.mp?.cleanup?.();
  };
  onResize = () => { this.scene.resize(); this.mp?.resize?.(); };

  // --- HUD updates -------------------------------------------------------
  /** the weather chip under the section name: flashes when the weather changes @param {HTMLElement} wx */
  wxChip(wx) {
    const { state } = this, c = this.race.weather?.chip();
    if (!c) return;
    if (c.text === state.wxText) return;
    const sky = (/** @type {string | undefined} */ t) => (t ?? '').split(' · ')[0];
    const changed = state.wxText != null && sky(c.text) !== sky(state.wxText);
    state.wxText = c.text;
    wx.textContent = c.text.replace(/ · /g, ', ');
    wx.className = `wx${c.wet ? ' wet' : ''}${c.cold ? ' cold' : ''}`;
    if (changed) { wx.classList.remove('flash'); void wx.offsetWidth; wx.classList.add('flash'); }
  }
  /** Write textContent only when it changed, avoiding redundant DOM invalidations every frame.
   * @param {string} k @param {HTMLElement} node @param {string} v */
  setTxt(k, node, v) {
    const h = (this._hud ??= {});
    if (h[k] === v) return;
    h[k] = v;
    node.textContent = v;
  }
  /** @param {number} dt */
  hud(dt) {
    const { race, el, state, P } = this;
    const focus = this.scene.follow ?? P ?? race.order[0];
    this.where(focus);
    this.setTxt('clock', el.clock, fmtTime(race.t, 0));
    const pf = state.spectating && P ? P : focus; // once you're home, the big number is yours
    this.setTxt('place', el.place, String(pf.done ? pf.place : pf.curPlace));
    this.setTxt('pace', el.pace, focus.done ? `${shortName(focus.ath)}, ${fmtTime(focus.time)}` : `${focus.isPlayer ? 'Pace' : shortName(focus.ath)} ${this.pace(focus.v)}`);
    this.fitConsole();
    if (this.mode === 'player' && P && !state.spectating) {
      if (this.mp?.hud) this.mp.hud(dt);
      else this.playerHud(P);
    }
    state.boardT -= dt;
    if (state.boardT <= 0) { state.boardT = 0.25; this.panels(focus); }
    this.ticker();
  }
  /** the section (or lap) and what's next, for whoever the camera is on @param {Runner} focus */
  where(focus) {
    const { race, el } = this, s = clamp(focus.s, 0, race.D), sec = race.track.sectionAt(s);
    let fin = null;
    if (focus.done) fin = focus.isPlayer ? 'Finished' : `${shortName(focus.ath)} finished ${ordinal(focus.place)}`;
    if (race.course.track) { this.lapHud(focus, s, sec.name, fin); return; }
    this.setTxt('sec', el.sec, sec.name);
    const nx = /** @type {{ name: string, start: number } | null} */ (race.track.nextSection(s));
    this.setTxt('next', el.next, fin ?? (nx ? `Next: ${nx.name} in ${Math.round(nx.start - s)} m` : `Finish in ${Math.round(race.D - s)} m`));
    this.setTxt('rem', el.rem, ((race.D - s) / (this.unit === 'mi' ? 1609.344 : 1000)).toFixed(2));
  }
  /**
   * Laps, not sections: "Lap 3 of 4", the last lap's split, the bell.
   * @param {Runner} focus @param {number} s @param {string} secName @param {string | null} fin
   */
  lapHud(focus, s, secName, fin) {
    const { race, el } = this;
    const N = race.splitAt.length;
    let done = 0;
    for (let i = 0; i < N; i++) if (race.splitAt[i] <= s + 0.01) done++;
    const left = N - done;
    let secTxt = focus.done ? 'Finished' : (left <= 1 ? 'Bell lap' : `Lap ${done + 1} of ${N}`);
    const sp = focus.splits, last = sp.length ? sp[sp.length - 1] - (sp.length > 1 ? sp[sp.length - 2] : 0) : null;
    const part = sp.length === 1 && race.splitAt[0] < (race.course.lap ?? 400) - 1 ? `first ${Math.round(realAt(race, race.splitAt[0]))} m` : 'last lap';
    let nextTxt = fin ?? `${secName}${last != null ? `, ${part} ${last.toFixed(1)}` : ''}`;
    const rh = race.relayHud?.(focus);
    if (rh) { secTxt = rh.sec; nextTxt = rh.next; }
    this.setTxt('sec', el.sec, secTxt);
    this.setTxt('next', el.next, nextTxt);
    this.setTxt('rem', el.rem, focus.done ? '0' : String(left));
  }
  /** @param {number} v metres a second */
  pace(v) {
    const { race } = this;
    if (v < 0.5) return '–';
    return race.course.track ? `${((race.lapReal ?? race.course.lap ?? 400) / Math.max(0.5, v)).toFixed(1)} /lap` : fmtPace(v, this.unit);
  }
  fitConsole() {
    if (this.fitted && this.ro) return;
    if (this.ro && !this.roOn) { this.roOn = true; this.ro.observe(this.el.console); this.ro.observe(this.root); }
    this.fitted = true;
    const { el, state, scene } = this, ch = el.console.offsetHeight;
    if (ch !== state.ch) { state.ch = ch; document.documentElement.style.setProperty('--console-h', ch + 'px'); }
    scene.insetBottom = ch;
    // the console is opaque: what's under it needn't be drawn (unless it leaves the sides open)
    scene.hideBottom = el.console.offsetWidth >= this.root.clientWidth - 1 ? ch : 0;
  }
  /** what is redrawn four times a second @param {Runner} focus */
  panels(focus) {
    const { el, mode, race, myTeam } = this;
    this.board();
    if (el.wx) this.wxChip(el.wx);
    if (mode === 'manager' || mode === 'coach') this.teamList();
    if (this.state.spectating) this.spectateHud();
    drawProfile(el.prof, { track: race.track, race, focus, highlightTeam: myTeam, labels: el.prof.clientWidth > 420 });
    if (el.mini.offsetParent) drawMap(el.mini, race.course, { race, highlightTeam: myTeam });
  }
  ticker() {
    const { race, state, el } = this;
    while (state.lastEv < race.events.length) {
      const ev = race.events[state.lastEv++];
      if (ev.type === 'info' && race.t > 1) continue;
      const text = this.mp?.evText ? this.mp.evText(ev) : ev.text; // another player's "you" lines
      if (text == null) continue;
      const d = document.createElement('div'); d.className = ev.type; d.textContent = text;
      el.tick.appendChild(d);
      while (el.tick.children.length > 3) el.tick.firstElementChild?.remove();
      setTimeout(() => d.remove(), 9000);
    }
  }
  /** @param {Runner} P */
  playerHud(P) { playerHud(this, P, this.root); }
  board() {
    const { race, myTeam } = this;
    const html = boardHtml(race, this.state.tab === 'team', myTeam ?? this.P?.teamId, myTeam);
    const h = (this._hud ??= {});
    if (h.board === html) return;
    h.board = html;
    this.el.rows.innerHTML = html;
  }
  teamList() {
    const tl = $opt('#team-list', this.root); if (!tl) return;
    const { race, coachR } = this;
    const mine = coachR ? [coachR] : race.order.filter((/** @type {Runner} */ r) => r.teamId === this.myTeam);
    const left = coachR ? this.opts.coach?.left() ?? 0 : 1;
    const cl = coachR ? $opt('#calls-left', this.root) : null;
    if (cl) cl.textContent = left ? `${left} call${left > 1 ? 's' : ''} left` : 'no calls left';
    // update rows in place when the same runners are listed, so a button isn't replaced mid-tap
    const rows = /** @type {HTMLElement[]} */ ([...tl.children]);
    if (rows.length === mine.length && mine.every((/** @type {Runner} */ r, /** @type {number} */ k) => rows[k].dataset.rid === r.ath.id && !r.done && !$opt('small', rows[k]))) {
      mine.forEach((/** @type {Runner} */ r, /** @type {number} */ k) => this.teamRowUpdate(rows[k], r, left));
      return;
    }
    tl.innerHTML = mine.map((/** @type {Runner} */ r) => this.teamRow(r, left)).join('');
  }
  /** @param {Runner} r */
  orderOf(r) { return r.order && this.race.t < r.order.until ? r.order.type : ''; }
  /** @param {HTMLElement} row @param {Runner} r @param {number} left calls left */
  teamRowUpdate(row, r, left) {
    const o = this.orderOf(r);
    row.classList.toggle('on', this.scene.follow === r);
    $('.p', row).textContent = String(this.race.order.indexOf(r) + 1);
    $('.tk i', row).style.width = `${(r.w / r.ph.dprime) * 100}%`;
    for (const bt of /** @type {HTMLButtonElement[]} */ ($$('[data-order]', row))) { bt.classList.toggle('on', o === bt.dataset.order); bt.disabled = !left; }
  }
  /** @param {Runner} r @param {number} left calls left */
  teamRow(r, left) {
    const i = this.race.order.indexOf(r), o = this.orderOf(r), dis = left ? '' : ' disabled';
    return `<div class="trow ${this.scene.follow === r ? 'on' : ''}" data-rid="${r.ath.id}"><span class="p">${r.done ? r.place : i + 1}</span><span class="nm">${esc(shortName(r.ath))}</span><span class="tk"><i style="width:${(r.w / r.ph.dprime) * 100}%"></i></span>
        <span class="ob">${r.done ? `<small>${fmtTime(r.time)}</small>` : `<button data-order="push" data-rid="${r.ath.id}" class="${o === 'push' ? 'on' : ''}"${dis}>Push</button><button data-order="settle" data-rid="${r.ath.id}" class="${o === 'settle' ? 'on' : ''}"${dis}>Settle</button>`}</span></div>`;
  }

  // --- loop --------------------------------------------------------------
  /** @param {number} now */
  frame = (now) => {
    const { state, race, scene, mp, P } = this;
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (mp?.advance) mp.advance(dt); // an online guest: the host's race, as it arrives
    else if (!state.paused && !race.done) this.advance(dt);
    mp?.frame?.(dt);
    scene.timeScale = state.paused ? 0 : state.speed;
    this.draw(dt);
    this.hud(dt);
    sound.update({ race, focus: scene.follow ?? P ?? race.order[0], P, speed: state.speed, paused: state.paused && race.t > 0, view: scene.view, dt });
    if (this.afterFrame(now)) state.raf = requestAnimationFrame(this.frame);
  };
  /** your race is over: the card; the race is over: the results, a moment later. False once it's ended. @param {number} now */
  afterFrame(now) {
    const { state, race, mp, P } = this;
    if ((mp?.localDone ? mp.localDone() : P?.done) && !state.playerDoneShown) this.playerDone();
    if (race.done && !state.ended) {
      state.doneAt ??= now;
      if (now - state.doneAt > 1800) { this.end(); return false; }
    }
    return true;
  }

  /** @param {number} dt */
  advance(dt) {
    const { state, race } = this;
    if (state.spectating && state.cam === 'dir') { state.pickT -= dt; if (state.pickT <= 0) { state.pickT = 0.5; this.directorTick(); } }
    const focus = this.scene.follow ?? this.P;
    const userSped = state.userSpeedAt > 0 && race.t - state.userSpeedAt < 20;
    if (focus && !state.spectating && !state.autoSlowed && !focus.done && race.D - focus.s < 320 && state.speed > 2 && !userSped) {
      state.autoSlowed = true;
      this.setSpeed(2, false);
    }
    // advance exactly the sim time this frame represents, in even sub-steps,
    // so motion is smooth at every speed (fixed 0.1 s steps made it stutter)
    const simDt = dt * state.speed, n = Math.max(1, Math.ceil(simDt / 0.1));
    for (let i = 0; i < n && !race.done; i++) race.step(simDt / n);
  }
  // while the start sheet covers the race, the scene's pictures are made a piece a frame;
  // once it's gone, whatever is left all at once
  // (split screen: a view each, drawn by the multi hooks)
  /** @param {number} dt */
  draw(dt) {
    const { state, mp, scene } = this;
    const warmUp = () => (mp?.warmUp ? mp.warmUp() : scene.warmUp());
    if (!state.warm && $opt('.sheetc', this.root)) state.warm = warmUp();
    else if (!state.warm) { while (!warmUp()); state.warm = true; }
    if (!state.warm) return;
    if (mp?.draw) mp.draw(state.paused ? 0 : dt);
    else scene.frame(state.paused ? 0 : dt);
  }
  playerDone() {
    const { state, race, P, mp } = this;
    state.playerDoneShown = true;
    const ov = this.overlay(mp?.doneHtml?.() ?? doneHtml(race, /** @type {Runner} */ (P)));
    ov.style.background = 'rgba(6,7,6,.25)';
    ov.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o;
      if (o === 'res') this.finishNow();
      if (o === 'watch') { this.closeOverlay(); this.spectate(); }
    };
  }
}

/** @param {Mode} mode @param {number} [speed] @returns {State} */
const initState = (mode, speed) => ({ cam: mode === 'watch' ? 'dir' : null, camT: 0, pickT: 0, spectating: mode === 'watch',
  speed: speed ?? (mode === 'player' ? 2 : 4), paused: true, acc: 0, lastEv: 0, raf: 0, ended: false, autoSlowed: false,
  boardT: 0, tab: 'ind', playerDoneShown: false, userSpeedAt: 0, countdown: 0, contact: 0 });
/** @param {HTMLElement} b @param {PointerEvent} e */
const capture = (b, e) => { if ('setPointerCapture' in b) b.setPointerCapture(e.pointerId); };

// Simming the rest of a race: anyone still running is paced sensibly to the line, not left on
// whatever the dial said (eased right off to recover, or a held surge)
/** @param {Race} race */
export function autoRest(race) {
  for (const r of race.humans) if (r.ctrl && !r.done) Object.assign(r.ctrl, { auto: true, follow: false, surge: false, dip: false, steer: 0, touched: true });
}
