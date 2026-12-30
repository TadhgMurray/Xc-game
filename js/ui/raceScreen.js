// The race view: canvas scene + broadcast HUD + controls for the player,
// coaching calls for the manager, or a plain broadcast to watch.

import { NEXT_VIEW, VIEW_NAME, cleanView, setView, showView, viewOf } from '../render/viewOpts.js';
import { leaveMeet } from './aheadMeet.js';
import { Lows } from './lows.js';
import { SpeedLog } from './speedLog.js';
import { Pacer } from './pacer.js';
import { copyReport, factsOf, reportText } from './speedReport.js';
import { noted } from '../net/visit.js';
import { esc, clamp, fmtGap, fmtTime, fmtPace, ordinal, store } from '../util.js';
import { Scene } from '../render/scene.js';
import { noteBar, takeView, dropView, dropRested, restView } from './aheadView.js';
import { dropAhead, FarView, viewHand } from './viewHand.js';
import { waitedSince } from '../render/buildPool.js';
import { WarmPump } from './warmPump.js';
import { drawProfile, drawMap } from '../render/overview.js';
import { shortName, wholeReserve } from '../sim/athlete.js';
import { takeDial, DIP_M, GO_M } from '../sim/race.js';
import { distLabel, rehearseResults, showResults } from './results.js';
import { realAt } from '../sim/trackEvents.js';
import { sound } from '../audio.js';
import { music } from '../music/index.js';
import { openReport } from './report.js';
import { $, $opt, $$, $canvas, hit, teamScores } from './screenTypes.js';
import { playerHud, pressed } from './raceStatus.js';
import { setRows, setText } from './patch.js';
import { setBoard, turnBoard } from './raceBoard.js';
import { HudNotes } from './hudNotes.js';
import { MomentCard, offersMoments } from './raceMoment.js';
import { NextChoice } from './nextChoice.js';
import { Preview } from './coursePreview.js';
import { firstRace, ranOne } from './firstRace.js';
import { padsFor } from './padMenu.js';
import { onePad } from './padRace.js';
import { cardOf, loadCard } from './loadCard.js';
import { CoachDesk, coachCtrls, coachHow } from './raceCoach.js';
import { setupCoach } from '../sim/coachSpot.js';
import { Ghost, Recorder, bestRun, ghostLine, ghostSet, keepRun, offersGhost, recordRun, setGhost } from '../game/ghost.js';
import { Tape } from '../game/replay.js';
import { CourseCoach, coachPick, offersCoach, setCoachPick } from '../game/myCoach.js';
import { CoachCall, coachPicker } from './myCoach.js';
import { offersPlan } from '../game/racePlan.js';
import { PlanSheet } from './racePlan.js';
import { hasJumps, jumpCue } from './raceJump.js';
import { hasRolls, letGo, TOP_SPEED } from './raceRoll.js';
import { callPack, hasCalls } from '../sim/packCall.js';
import { Targets, offersTargets } from '../game/targets.js';
import { CutHud, cutBoard, outHtml, stillIn } from './cutHud.js';
import { yours } from '../game/cutBook.js';
import { Rival, offersRival, pickRival } from '../game/raceRival.js';
import { resultsAhead, runOut } from './runOut.js';
import { RunRecorder, stepsIn, TICK, whole } from '../game/runLog.js';
import { raceWarmer } from './raceWarm.js';

/** @type {{ hold?: boolean, screen?: unknown } | null} the frame-by-frame hook for tools/film.cjs (?film in the URL) */
const FILM = typeof location !== 'undefined' && /[?&]film\b/.test(location.search) ? ((/** @type {any} */ (globalThis)).__film = { hold: true }) : null;
import { SPEEDS, raceHtml, teamCtrls, watchCtrls, playerCtrls, keysHelp, doneHtml, pauseHtml, boardHtml, startHtml, briefing, watchBrief, rivalBrief } from './raceSheet.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {Scene & { hideBottom?: number, fixedS?: number | null }} RaceScene */
/** @typedef {'player' | 'watch' | 'coach' | 'manager'} Mode */
/** @typedef {'dir' | 'finish' | 'leader' | 'team' | 'manual' | 'next' | 'prev'} Cam */
/** @typedef {import('../render/viewOpts.js').ViewPick} ViewKind */
/** @typedef {'full' | 'hints' | 'none'} Assist */
/**
 * @typedef {{ cam: Cam | null, camT: number, pickT: number, spectating: boolean, speed: number, paused: boolean, acc: number,
 *   lastEv: number, raf: number, ended: boolean, autoSlowed: boolean, backTo: number, boardT: number, panel: number, wordT: number, pressed: number, tab: string, playerDoneShown: boolean,
 *   userSpeedAt: number, countdown: number, pendingCountdown?: boolean, contact: number, viewBefore?: ViewKind, wxText?: string, ch?: number,
 *   startOver?: boolean, roomT?: number | null, lasting?: Partial<Record<string, number>>, warm?: boolean, drawn?: boolean, raceMade?: boolean, warmMarked?: boolean, doneAt?: number,
 *   turnPaused?: boolean }} State
 * @typedef {{ app: App, race: Race, root: HTMLElement, scene: RaceScene, state: State, overlay: (html: string) => HTMLElement,
 *   closeOverlay: () => void, setSpeed: (s: number, user?: boolean) => void, end: () => void, finishNow: () => void,
 *   spectate: () => void, cleanup: () => void, opts: RaceOpts }} HookApi
 * @typedef {{ attach?: (api: HookApi) => void, consoleHtml?: () => string, keysHtml?: () => string,
 *   onKey?: (e: KeyboardEvent) => boolean, pointer?: (e: PointerEvent) => boolean, onView?: (v: ViewKind) => void, askSpeed?: (v: number) => void,
 *   setGfx?: () => void, hud?: (dt: number, words: boolean) => void, frame?: (dt: number) => void, advance?: (dt: number) => void,
 *   between?: () => void, drawn?: () => void, oneView?: boolean, warmUp?: () => boolean, leave?: () => void, draw?: (dt: number) => void, scenes?: () => Scene[] | undefined, hand?: () => import('./viewHand.js').SplitHand | null, localDone?: () => boolean, doneHtml?: () => string | null,
 *   evText?: (ev: import('../sim/types.js').LogEvent) => string | null | undefined, menu?: () => void, onGo?: () => boolean,
 *   canFinish?: () => boolean, hold?: () => void, ended?: () => void, spectate?: () => void, cleanup?: () => void, resize?: () => void }} Hooks
 * @typedef {{ race: Race, mode?: Mode, myTeam?: string | null, multi?: Hooks | null, speed?: number,
 *   coach?: { id: string, left: () => number, call?: (type: 'push' | 'settle') => void, intro?: string },
 *   again?: { same: (last: LastRun | null) => void } & Pick<import('./results.js').Again, 'fresh' | 'share' | 'note'>, quitLabel?: string, straight?: boolean, last?: LastRun | null,
 *   onDone?: (race: Race) => void, onQuit?: () => void, leave?: () => void, continueLabel?: string,
 *   day?: number | null, same?: string, next?: () => import('./results.js').NextUp, onEnd?: (race: Race) => void, chute?: () => import('./chute.js').Word | null, press?: () => import('./interview.js').Talk | null }} RaceOpts press: a reporter after it, the same way; chute: a word with a rival after it, if there's one to have; next: the race after it, for the results' bar; onEnd: the moment the race is over, before its results (to save it);
 * leave: back from the start sheet, with the race not run;
 * again: the results' Run it again and New field (ui/quick.js), or the race of the day's (ui/daily.js); quitLabel: what leaving the race is called; straight: to the line with no start sheet; last: the ghost is this run
 * @typedef {{ run: import('../game/ghost.js').Run, on: boolean }} LastRun your last run of this very race, and whether its ghost is shown
 */

/** the last race's scene, still to be let go of: in the frame its results open in, that was ten milliseconds more of it
 * @type {{ dispose?: () => void } | null} */
let going = null;
const dropLast = () => { const s = going; going = null; s?.dispose?.(); };
/** @param {App} app @param {RaceOpts} opts */
export function runRace(app, opts) {
  dropLast();
  leaveMeet();
  const v = new RaceView(app, opts);
  dropView(); // (one made for another race)
  const { race, multi } = opts, c = race.course; // (for the stats page's counts)
  noted('race', opts.mode === 'watch' ? 'watch' : /** @type {{ online?: boolean }} */ (race).online ? 'online' : multi ? 'together' : opts.day != null ? 'day' : opts.onEnd ? 'career' : 'quick', c.local ? undefined : c.id);
  return { scene: v.scene, cleanup: v.cleanup };
}

/** How tall the bar below the picture will be in a race you run: laid out once, unseen (aheadView.js). @param {Race} race */
export function barHeight(race) {
  const root = $('#scr-race');
  if (root.classList.contains('on')) return 0;
  root.dataset.assist = store.get('harrier.assist') ?? 'full';
  root.style.visibility = 'hidden';
  root.innerHTML = raceHtml(race, race.course.country === 'USA' ? 'mi' : 'km', MODE_CTRLS.player(/** @type {any} */ ({ race })), true);
  root.classList.add('on');
  const h = $('#console', root).offsetHeight;
  root.classList.remove('on'); root.innerHTML = ''; root.style.visibility = '';
  return h;
}

/** @type {Partial<Record<string, (v: RaceView, down: boolean) => boolean | void>>} */
const KEYS = {
  ArrowUp: (v, down) => { if (down) v.effortBy(0.005); return true; },
  ArrowDown: (v, down) => { if (down) v.effortBy(-0.005); return true; },
  Space: (v, down) => { if (v.ctrl) { v.touch(); v.ctrl.surge = down; if (down) v.tryDip(); } return true; },
  KeyD: (v, down) => { if (down) v.tryDip(); },
  KeyF: (v, down) => { if (down) v.toggle('follow'); },
  KeyA: (v, down) => { if (down) v.toggle('auto'); },
  ArrowLeft: (v, down) => { v.steerKey(-1, down); return true; },
  ArrowRight: (v, down) => { v.steerKey(1, down); return true; },
  KeyQ: (v, down) => { v.look(-1, down); },
  KeyE: (v, down) => { v.look(1, down); },
  KeyP: (v, down) => { if (down) v.togglePause(); },
  KeyC: (v, down) => { if (down) { v.cycleCam(1); if (v.state.spectating) v.setCam('manual', true); } },
  KeyV: (v, down) => { if (down) v.flipView(); },
  KeyM: (_v, down) => { if (down) sound.toggle(); },
  KeyN: (_v, down) => { if (down) music.next(); },
  KeyY: (v, down) => { if (down) v.answer(true); },
  KeyJ: (v, down) => { v.jump(down); },
  KeyT: (v, down) => { if (down) v.callTeam('up'); },
  KeyG: (v, down) => { if (down) v.callTeam('go'); },
  KeyX: (v, down) => { if (down) v.answer(false); },
  KeyB: (v, down) => { if (down && !v.state.paused) v.nextc?.press(); },
};
Object.assign(KEYS, { KeyW: KEYS.ArrowUp, KeyS: KEYS.ArrowDown, Escape: KEYS.KeyP });
/** the keys that run the race: with one of them pressed it doesn't run on by itself any more (nextChoice.js) */
const RUNS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'Space', 'KeyD', 'KeyF', 'KeyA', 'KeyJ', 'KeyT', 'KeyG']);
/** a call to one of your runners @param {string | undefined} o @returns {o is 'push' | 'settle' | 'go'} */
const isOrder = (o) => o === 'push' || o === 'settle' || o === 'go';
/** @type {Partial<Record<Cam, string>>} */
const CAM_TAG = { dir: 'Director', team: 'Your team', leader: 'Leader' };

/** @type {Record<Mode, (v: RaceView) => string>} */
const MODE_CTRLS = {
  player: (v) => v.mp?.consoleHtml?.() ?? playerCtrls(hasJumps(v.race) || hasRolls(v.race), !!v.race.player && hasCalls(v.race, v.race.player), offersMoments(v.race, v.mode, v.mp)),
  coach: () => teamCtrls('Call from the side: <b id="calls-left"></b>'),
  manager: (v) => (v.race.onCourse ? coachCtrls(v.race) : teamCtrls('Your runners')),
  watch: (v) => watchCtrls(v.race, v.myTeam),
};

/** @type {Record<Mode, (v: RaceView) => string>} */
const MODE_HOW = {
  player: (v) => v.controlsSec(),
  manager: (v) => v.race.onCourse ? coachHow(v.race) : '<div class="st-sec"><h4>Your runners</h4><p style="margin:0 0 8px">Tap a name to follow them. You can tell a runner to <b>Push</b> for 75 s, or to <b>Settle</b>. In the last 1200 m Push becomes <b>Go</b>, and they kick for the line with whatever reserve (the bar) they have left.</p></div>',
  coach: (v) => `<div class="st-sec"><h4>From the side</h4><p style="margin:0 0 8px">${esc(v.opts.coach?.intro ?? '')}</p></div>`,
  watch: () => '',
};

/** The steering setting: manual unless the assist was picked. @returns {'manual' | 'assist'} */
export const steerPref = () => (store.get('harrier.steer') === 'assist' ? 'assist' : 'manual');

/** (exported for tests/stuck.test.js) */
export class RaceView {
  /** @param {App} app @param {RaceOpts} opts */
  constructor(app, opts) {
    const race = opts.race, mode = opts.mode ?? 'player';
    this.app = app; this.opts = opts; this.race = race; this.mode = mode;
    this.myTeam = opts.myTeam ?? null;
    this.root = $('#scr-race');
    /** @type {'mi' | 'km'} */
    this.unit = race.course.country === 'USA' ? 'mi' : 'km';
    /** @type {Runner | null} */
    this.P = yours(race); // (nobody, in an online race you only watch)
    this.mp = opts.multi ?? null;
    // a team you coach: you're out on the course, at one spot (sim/coachSpot.js); a track meet keeps the calls from the side
    if (mode === 'manager' && this.myTeam && !race.onCourse && race.t === 0) setupCoach(race, this.myTeam, store.get(`harrier.coachSpot.${race.course.id}`) ?? undefined);
    /** @type {CoachDesk | null} */
    this.desk = mode === 'manager' && race.onCourse ? new CoachDesk(this) : null;
    this.root.innerHTML = raceHtml(race, this.unit, MODE_CTRLS[mode](this), mode === 'player' && !this.mp?.consoleHtml)
      + '<div class="race-load" id="race-load" hidden></div>';
    const who = this.P ?? race.runners.find((r) => this.myTeam && r.teamId === this.myTeam), day = opts.day !== undefined; // (the race of the day's course is a surprise)
    this.root.classList.remove('drawn');
    loadCard($('#race-load', this.root), cardOf(race, who, day ? 'Race of the day' : race.course.name, `${race.div.label}, ${distLabel(race)}`), this.root);
    const th = race.course.theme;
    this.root.style.setProperty('--load-sky', th?.sky?.[1] ?? '#24334a');
    this.root.style.setProperty('--load-grass', th?.grass ?? '#3b5330');
    this.root.classList.remove('drawn');
    this.notesUp = new HudNotes(this.root);
    app.show('race');
    // (the view made while the page before was up, if it is this race's: aheadView.js)
    const alone = mode === 'player' && (!this.mp || !!this.mp.oneView);
    if (!alone && this.mp) dropRested();
    const made = !alone && this.mp ? null : takeView(race, alone), cv = $canvas('.race-cv', this.root);
    const far = made instanceof FarView ? made : null, ahead = made instanceof FarView ? null : made; // (on the worker that draws it, or here)
    if (ahead) cv.replaceWith(ahead.cv);
    this.scene = /** @type {RaceScene} */ (ahead ?? new Scene(cv));
    if (ahead) ahead.resize(); else this.scene.setRace(race);
    sound.begin(race);
    this.setView(cleanView(store.get('harrier.viewPick')));
    this.coachR = this.followMine();
    this.state = initState(mode, opts.speed);
    this.lastFrame = performance.now();
    this.setSpeed(this.state.speed, false);
    this.scene.zoom = this.scene.zoomTarget;
    this.ctrl = this.P?.ctrl;
    this.assist = /** @type {Assist | null} */ (store.get('harrier.assist')) ?? 'full';
    this.applyAssist();
    /** steering: 'manual' (the default: your runner holds its line until you steer) or 'assist' (the AI picks the line
     * once you've let go for a few seconds) */
    this.steerMode = steerPref();
    this.applySteer();
    this.showFps = store.get('harrier.fps') === 'on';
    this._fpsN = 0; this._fpsT = this.lastFrame; this.lows = new Lows();
    this.applyFps();
    this.warmRace = raceWarmer(this.race); this.speedLog = new SpeedLog(); this.pacer = new Pacer(); this.speedLog.listen(); // (the speed report's frames)
    this.oneScene = [this.scene];
    /** the picture drawn on a worker @type {import('./viewHand.js').ViewHand | import('./viewHand.js').SplitHand | null} */ this.hand = ahead ? null : viewHand(this.scene, alone, far);
    if (ahead) dropAhead();
    /** the picture of one that failed @type {HTMLCanvasElement | null} */ this.stood = null;
    if (this.hand) this.hand.late = () => {
      const { mp } = this;
      if (!mp) { this.catchUp(); return; }
      mp.between?.(); return () => { mp.drawn?.(); }; // (online: where they are between two ticks, for the picture only)
    };
    this.setupGhost();
    /** your first race: what it says names the button that helps (firstRace.js) */ this.first = mode === 'player' && !!this.P && !this.mp && firstRace();
    this.tape = new Tape(race, (r) => this.isMine(r)); // (js/game/replay.js)
    /** you may have a coach out there (js/game/myCoach.js) */ this.coachable = mode === 'player' && !this.mp && race.t === 0 && offersCoach(race);
    /** @type {CourseCoach | null} */ this.myCoach = null;
    this.coachCall = new CoachCall(this.root);
    this.setCoach();
    /** planning it on the start sheet (js/game/racePlan.js) */ this.planner = mode === 'player' && !this.mp && race.t === 0 && offersPlan(race) ? new PlanSheet(race, this.root) : null;
    /** @type {import('../game/racePlan.js').RacePlan | null} the plan, once there's one and the race is on */ this.plan = null;
    this.planCall = new CoachCall(this.root, 'Plan');
    const rv = mode === 'player' && !this.mp && offersRival(race) ? pickRival(race) : null;
    this.rival = rv && new Rival(race, rv); // (js/game/raceRival.js)
    this.scene.rival = rv;
    this.targets = mode === 'player' && !this.mp && offersTargets(race) ? new Targets(race, { rival: rv }) : null; // (js/game/targets.js)
    /** @type {number | undefined} */
    this.holdTimer = undefined;
    /** @type {number | undefined} */
    this._cdTimer = undefined;
    race.moments = offersMoments(race, mode, this.mp); // the race's questions (sim/moments.js)
    this.nextc = race.moments ? new NextChoice(this) : null; // (run on to the next of them)
    /** your run written down, for all players' records (js/game/runLog.js) */ this.ran = mode === 'player' && !this.mp && race.player && race.humans.length === 1 ? new RunRecorder(race) : null;
    this.over = { over: 0 };
    this.card = new MomentCard(this.root);
    this.cutHud = race.cuts ? new CutHud(race, this.root) : null; // (a guillotine race)
    this.mineId = this.myTeam ?? this.P?.teamId ?? null;
    this.hasMine = !!this.mineId && race.runners.filter((r) => r.teamId === this.mineId).length > 1;
    /** @type {ResizeObserver | null} */
    this.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { this.fitted = false; }) : null;
    this.fitted = false;
    this.roOn = false;
    /** @type {Record<string, string>} */
    this._hud = {};
    this.boardHeld = -Infinity;
    /** @type {Runner | null} whom the HUD's words were last about */ this.wordsOf = null;
    this.showMe = false; // (your row on the board to be put in sight: board, hud)
    this.el = this.bindElements();
    this.listen();
    if (mode === 'watch') queueMicrotask(() => { this.setView('side'); this.setCam('dir'); });
    this.attachMulti();
    this.state.raf = requestAnimationFrame(this.frame);
    this.startSequence();
  }
  bindElements() {
    const el = (/** @type {string} */ id) => $(`#${id}`, this.root);
    return { sec: el('h-sec'), next: el('h-next'), clock: el('h-clock'), rem: el('h-rem'), place: el('c-place'),
      pace: el('c-pace'), rows: el('board-rows'), tick: el('ticker'), prof: el('prof'), mini: el('mini'),
      console: el('console'), wx: $opt('#h-wx', this.root) };
  }
  /** whose race the replay is @param {Runner} r */
  isMine(r) { return this.mode === 'player' ? r.isPlayer : r === this.coachR || (this.mode === 'manager' && r.teamId === this.myTeam); }
  attachMulti() {
    const { app, race, root, scene, state, overlay, closeOverlay, setSpeed, end, finishNow, spectate, cleanup, opts } = this;
    this.mp?.attach?.({ app, race, root, scene, state, overlay, closeOverlay, setSpeed, end, finishNow, spectate, cleanup, opts });
    this.hand ??= this.mp?.hand?.() ?? null; // (a split screen's views, drawn there)
  }
  followMine() {
    const { race, scene, myTeam, opts } = this;
    if (this.mode === 'manager' && myTeam) {
      scene.highlightTeam = myTeam;
      scene.follow = race.runners.filter((r) => r.teamId === myTeam).sort((a, b) => b.ath.a.end - a.ath.a.end)[0] ?? null;
    }
    if (this.mode !== 'coach') return null;
    const r = race.runners.find((x) => x.ath.id === opts.coach?.id) ?? null;
    if (r) { scene.follow = r; scene.highlightTeam = r.teamId; }
    return r;
  }
  listen() {
    const { root } = this;
    padsFor(() => !this.state.ended && (this.mp?.localDone ? !this.mp.localDone() : !!this.ctrl && !!this.P && !this.P.done && !this.P.out));
    window.addEventListener('keydown', this.onKey);
    document.addEventListener('visibilitychange', this.onHide);
    window.addEventListener('keyup', this.onKey); window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    root.onpointerdown = (e) => this.onPointerDown(e);
    root.onpointerup = this.onPointerUp;
    root.onpointercancel = this.onPointerUp;
    root.onclick = (e) => this.onClick(e);
    for (const k of ['touchmove', 'wheel']) $('#board', root).addEventListener(k, this.onBoard, { passive: true });
    setBoard(root);
  }
  /** @param {ViewKind} v @param {boolean} [pick] */
  setView(v, pick = false) {
    showView(this.scene, v, pick && !FILM);
    if (pick) store.set('harrier.viewPick', v);
    const b = $('#h-view', this.root);
    b.textContent = window.innerWidth <= 760 && NEXT_VIEW[v] === 'side' ? 'Side' : VIEW_NAME[NEXT_VIEW[v]]; // (what a press brings)
    b.classList.toggle('on', v !== 'side');
    this.mp?.onView?.(v);
  }
  flipView() { this.setView(NEXT_VIEW[viewOf(this.scene, true)], true); }
  /** @param {number} s @param {boolean} [user] */
  setSpeed = (s, user = true) => {
    this.state.speed = s;
    if (s > TOP_SPEED && this.ctrl?.letgo) this.ctrl.letgo = false;
    if (user) { this.state.userSpeedAt = this.race.t; this.nextc?.stop(true); this.state.speed = s; }
    for (const b of $$('#speed [data-sp]', this.root)) b.classList.toggle('on', Number(b.dataset.sp) === s);
    this.scene.zoomTarget = clamp(1 - Math.log2(Math.max(1, s)) * 0.03, 0.85, 1);
  };

  // --- input -------------------------------------------------------------
  touch() { if (this.ctrl) this.ctrl.touched = true; }
  /** @param {number} d */
  effortBy(d) {
    if (!this.ctrl) return;
    takeDial(this.race, this.P);
    this.ctrl.effort = clamp(this.ctrl.effort + d, 0.7, 1.4);
  }
  /** @param {'follow' | 'auto'} k */
  toggle(k) {
    const { ctrl } = this;
    if (!ctrl || (k === 'auto' && this.assist !== 'full')) return;
    this.touch(); ctrl[k] = !ctrl[k]; ctrl[k === 'auto' ? 'follow' : 'auto'] = false;
    ctrl.kick = false; if (this.P) { this.P.cover = null; this.P.hillAtk = null; } // a move you went with, a climb attacked, or the kick: over
  }
  /** @param {number} dir */
  steer(dir) { if (!this.ctrl) return; this.ctrl.steer = dir; if (dir && this.ctrl.auto) { this.touch(); this.ctrl.auto = false; } if (!dir && this.P) this.P.lt = this.P.l; }
  /** @param {number} dir @param {boolean} down */
  steerKey(dir, down) { if (down) this.steer(dir); else if (this.ctrl?.steer === dir) this.steer(0); }
  applyAssist() { this.root.dataset.assist = this.assist; if (this.ctrl && this.assist !== 'full') this.ctrl.auto = false; }
  /** @param {() => void} fn */
  hold(fn) { fn(); this.release(); this.holdTimer = window.setInterval(fn, 90); }
  release() { window.clearInterval(this.holdTimer); this.holdTimer = undefined; }
  /** a tap to time the jump ahead (sim/jumpTiming.js), while its button is up; else held, letting go down a hill (sim/downhill.js) */
  jump(down = true) {
    const P = this.race.player;
    if (!this.ctrl || !P) return;
    if (down && !this.state.paused && jumpCue(this.race, P, this.state.speed)) this.ctrl.jump = true;
    else letGo(this.race, P, down && !this.state.paused, this.state.speed);
  }
  /** call your teammates (sim/packCall.js) @param {'up' | 'go'} kind */
  callTeam(kind) { const P = this.race.player; if (this.ctrl && P && !this.state.paused) this.did(kind, () => callPack(this.race, P, kind)); }
  /** @template T @param {import('../game/runLog.js').Act} what @param {() => T} make @returns {T} */
  did(what, make) { return this.ran ? this.ran.act(what, make) : make(); }
  tryDip() {
    const P = this.race.player;
    if (this.ctrl && P && !P.done && this.race.D - P.s < DIP_M && P.dipAt == null) this.ctrl.dip = true;
  }
  /** a controller, for one player (players 3 and 4 on one screen: multi.js) */
  pad = onePad({
    effort: (d) => { this.nextc?.stop(); this.effortBy(d); }, steer: (dir) => { if (dir) this.nextc?.stop(); this.steer(dir); }, follow: () => { this.toggle('follow'); }, auto: () => { this.toggle('auto'); },
    surge: (on) => { if (!this.ctrl) return; if (on) this.touch(); this.ctrl.surge = on; if (on) this.tryDip(); },
    jump: (down) => { this.jump(down); }, call: (kind) => { this.callTeam(kind); }, view: () => { this.flipView(); },
    look: (far) => { this.scene.gaze = far; },
    answer: (yes) => { if (!this.card.settled) return false; this.answer(yes); return true; },
  });
  /** the head turned to a side bit by bit while a key is held (the behind view); the other key then stops it there, and starts it again
   * @param {number} side @param {boolean} down */
  look(side, down) {
    const s = this.scene; if (!s) return;
    const g = s.gaze, held = Math.abs(g) > 1 ? Math.sign(g) : 0;
    if (!down) { if (held === side) s.gaze = 0; } else if (held === -side) s.gaze = held * (Math.abs(g) === 2 ? 3 : 2); else s.gaze = side * 2;
  }
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    // a focused slider, box or menu keeps its own keys
    const t = /** @type {HTMLElement | null} */ (e.target);
    if (t && t !== document.body && t.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    if (this.mp?.onKey?.(e)) return;
    if (e.repeat && !['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) return;
    const down = e.type === 'keydown', k = KEYS[e.code];
    if (down && RUNS.has(e.code)) this.nextc?.stop();
    if (k) { if (k(this, down)) e.preventDefault(); }
    else if (down && /^Digit[1-6]$/.test(e.code)) this.setSpeed(SPEEDS[Number(e.code.slice(5)) - 1]);
  };
  /** @param {PointerEvent} e */
  onPointerDown(e) {
    if (this.mp?.pointer?.(e)) return;
    const b = hit(e, '[data-act]');
    if (!b) { if (e.pointerType === 'touch' && /** @type {Element} */ (e.target).matches('.race-cv')) this.dragLook(e); return; }
    const a = b.dataset.act;
    this.nextc?.stop();
    if (a === 'up' || a === 'down') this.hold(() => this.effortBy(a === 'up' ? 0.005 : -0.005));
    else if (a === 'surge' && this.ctrl) { this.touch(); this.ctrl.surge = true; this.tryDip(); capture(b, e); }
    else if (a === 'jump') { this.jump(); capture(b, e); }
    else if (a === 'callup' || a === 'callgo') this.callTeam(a === 'callup' ? 'up' : 'go');
    else if (a === 'left' || a === 'right') { this.steer(a === 'left' ? -1 : 1); capture(b, e); }
  }
  /** a finger drawn across the picture turns the head that way, as far as it is drawn, till it is lifted @param {PointerEvent} e */
  dragLook(e) {
    const el = /** @type {HTMLElement} */ (e.target), x = e.clientX, all = Math.min(160, el.clientWidth / 4); // (all the way: a quarter of a phone's width)
    el.onpointermove = (m) => { if (m.pointerId !== e.pointerId) return; const d = m.clientX - x; this.scene.gaze = Math.sign(d) * clamp((Math.abs(d) - 12) / all, 0, 1); };
    const end = (/** @type {PointerEvent} */ u) => { if (u.pointerId !== e.pointerId) return; el.onpointermove = el.onpointerup = el.onpointercancel = null; this.scene.gaze = 0; };
    el.onpointerup = el.onpointercancel = end;
  }
  /** @param {PointerEvent} e */
  onPointerUp = (e) => {
    if (this.mp?.pointer?.(e)) return;
    this.release();
    if (e.type === 'pointerleave') return;
    if (this.ctrl?.surge) this.ctrl.surge = false;
    if (this.ctrl?.letgo) this.jump(false);
    if (this.ctrl?.steer) this.steer(0);
  };
  /** @param {MouseEvent} e */
  onClick(e) {
    const b = hit(e); if (!b) { this.followRow(e); return; }
    const d = b.dataset;
    if (this.planner?.click(b, e)) return;
    if (this.desk?.click(b)) { if (d.spot != null && this.race.t === 0) store.set(`harrier.coachSpot.${this.race.course.id}`, Number(d.spot)); return; }
    if (d.sp) { if (this.mp?.askSpeed) this.mp.askSpeed(Number(d.sp)); else this.setSpeed(Number(d.sp)); }
    if (d.nextc && !this.state.paused) this.nextc?.press();
    if (d.act === 'follow' || d.act === 'auto') this.toggle(d.act);
    if (d.assist) this.pickAssist(b, d.assist);
    if (d.steermode) this.pickSteer(d.steermode);
    if (d.fps) this.pickFps(d.fps);
    if (d.front || d.camheight) this.pickView(b, d.front ? 'front' : 'camHeight', d.front ?? d.camheight ?? '');
    if (d.speedrep) copyReport(b, reportText(factsOf(this), this.speedLog));
    if (d.ghost) this.pickGhost(d.ghost);
    if (d.mycoach != null) this.pickCoach(b, d.mycoach);
    if (d.mo) this.answer(d.mo === 'yes');
    if (d.cam) this.setCam(/** @type {Cam} */ (d.cam));
    if (b.id === 'h-pause') this.togglePause();
    if (d.o2 === 'res') this.finishNow();
    if (b.id === 'h-view') this.flipView();
    if (b.id === 'h-board') turnBoard(this.root);
    if (d.t) this.pickTab(b, d.t);
    this.boardClick(e, b);
  }
  /** @param {HTMLElement} b @param {string} a */
  pickAssist(b, a) {
    this.assist = /** @type {Assist} */ (a); store.set('harrier.assist', a); this.applyAssist();
    for (const x of $$('[data-assist]', this.root)) x.classList.toggle('on', x === b);
  }
  /** @param {HTMLElement} b @param {string} at */
  pickCoach(b, at) {
    setCoachPick(at); this.setCoach();
    for (const x of $$('[data-mycoach]', this.root)) x.classList.toggle('on', x === b);
  }
  /** @param {string} m */
  pickSteer(m) {
    this.steerMode = m === 'assist' ? 'assist' : 'manual'; store.set('harrier.steer', this.steerMode); this.applySteer();
    for (const x of $$('[data-steermode]', this.root)) x.classList.toggle('on', x.dataset.steermode === this.steerMode);
  }
  /** how the behind view looks (render/viewOpts.js) @param {HTMLElement} b @param {'front' | 'camHeight'} k @param {string} v */
  pickView(b, k, v) {
    setView(k, v);
    for (const x of $$('.chip', b.parentElement ?? b)) x.classList.toggle('on', x === b);
  }
  /** @param {string} v */
  pickFps(v) {
    this.showFps = v === 'on'; store.set('harrier.fps', this.showFps ? 'on' : 'off'); this.applyFps();
    for (const x of $$('[data-fps]', this.root)) x.classList.toggle('on', x.dataset.fps === (this.showFps ? 'on' : 'off'));
  }
  /** your own best run here, to race (js/game/ghost.js): a picture on the scene, not a runner in the race */
  setupGhost() {
    const { race } = this, on = this.mode === 'player' && !this.mp && offersGhost(race);
    this.rec = on ? new Recorder(race) : null;
    /** @type {LastRun | null} run again: your last run is the ghost */ this.last = on ? this.opts.last ?? null : null;
    this.best = this.last?.run ?? (on ? bestRun(race) : null);
    /** the course's record, where one is published */ this.record = on ? recordRun(race) : null;
    this.applyGhost();
  }
  /** your coach put where you picked, or nobody there */
  setCoach() {
    this.myCoach?.leave();
    const at = this.coachable ? coachPick() : '';
    this.myCoach = at ? new CourseCoach(this.race, at) : null;
  }
  applyGhost() {
    const w = this.ghostWanted(), run = w === 'record' ? this.record : w === 'on' ? this.best : null;
    this.ghost = this.rec && run ? new Ghost(this.race, run, this.last && w === 'on' ? 'LAST RUN' : undefined) : null;
    this.scene.ghost = this.ghost?.to(this.race.t) ?? null;
  }
  /** (run again: on till you turn it off for these runs, whatever the setting)
   * @returns {import('../game/ghost.js').GhostKind} */
  ghostWanted() { const v = ghostSet(); return v === 'record' && this.record ? v : (this.last ? this.last.on : v !== 'off') ? 'on' : 'off'; }
  /** @param {string} v */
  pickGhost(v) {
    if (this.last) this.last = { ...this.last, on: v === 'on' };
    if (!this.last || v === 'record' || ghostSet() === 'record') setGhost(v === 'record' || v === 'on' ? v : 'off');
    this.applyGhost();
    for (const x of $$('[data-ghost]', this.root)) x.classList.toggle('on', x.dataset.ghost === v);
  }
  ghostPick() { return this.rec ? { on: this.ghostWanted(), best: this.best?.T ?? null, last: !!this.last, record: this.record?.of ?? null } : null; }
  applyFps() {
    const n = $opt('#h-fps', this.root);
    if (n) { n.hidden = !this.showFps; if (!this.showFps) n.textContent = ''; }
    this._fpsN = 0; this._fpsT = performance.now(); this.lows = new Lows();
  }
  /** The steering setting on the runners this screen moves (each human in a race on one screen; online, your own:
   * the others' come with their inputs). The sim reads it from the runner's ctrl. */
  applySteer() {
    if (this.mode !== 'player') return;
    const { race } = this, on = this.steerMode === 'assist';
    for (const r of race.humans) if (r.ctrl && (!race.online || r.ath.id === race.localId)) r.ctrl.steerAssist = on;
  }
  /** @param {HTMLElement} b @param {string} t */
  pickTab(b, t) {
    this.state.tab = t;
    for (const x of $$('.board .tabs button', this.root)) x.classList.toggle('on', x === b);
    this.state.boardT = 0;
  }
  /** @param {MouseEvent} e @param {HTMLElement} b */
  boardClick(e, b) {
    const { race, state, scene } = this, order = b.dataset.order;
    const byId = (/** @type {string | undefined} */ id) => race.runners.find((x) => x.ath.id === id) ?? null;
    if (isOrder(order)) {
      const r = byId(b.dataset.rid);
      if (this.mode === 'coach' && order !== 'go') this.opts.coach?.call?.(order);
      else if (r) race.call(r, order);
      state.boardT = 0;
    }
    const fr = hit(e, '[data-frid]');
    if (!fr || !state.spectating) return;
    const r = byId(fr.dataset.frid);
    if (r && !r.done) { scene.follow = r; this.setCam('manual', true); }
  }
  /** A runner's row in a coach's team list (not its buttons): the camera goes with them. @param {MouseEvent} e */
  followRow(e) {
    const id = hit(e, '.trow')?.dataset.rid, r = id && this.race.runners.find((x) => x.ath.id === id);
    if (!r || r.done) return;
    this.scene.follow = r;
    if (this.state.spectating) this.setCam('manual', true);
  }
  /** @param {number} dir */
  cycleCam(dir) {
    const { race, scene } = this, list = race.order;
    scene.follow = list[clamp(list.indexOf(scene.follow ?? race.player ?? list[0]) + dir, 0, list.length - 1)];
  }

  // --- spectating ---------------------------------------------------------
  /** @param {Cam} c @param {boolean} [keep] */
  setCam(c, keep = false) {
    const { race, scene, state } = this;
    if (c === 'next' || c === 'prev') { this.cycleCam(c === 'prev' ? -1 : 1); c = 'manual'; keep = true; }
    else if (c === 'team') {
      const mine = race.order.filter((r) => r.teamId === this.mineId && !r.done);
      if (mine.length) scene.follow = mine[((scene.follow ? mine.indexOf(scene.follow) : -1) + 1) % mine.length];
      keep = true;
    } else if (c === 'leader') {
      scene.follow = race.order.find((r) => !r.done) ?? race.order[0]; keep = true;
    }
    const wasFinish = state.cam === 'finish';
    state.cam = c; state.camT = race.t; state.pickT = 0;
    this.finishCam(c === 'finish', wasFinish);
    if (c === 'dir' && !keep) this.directorTick(true);
    for (const b of $$('[data-cam]', this.root)) b.classList.toggle('on', b.dataset.cam === c);
    state.boardT = 0;
  }
  /** @param {boolean} on @param {boolean} wasOn */
  finishCam(on, wasOn) {
    const { scene, state } = this;
    if (on) {
      if (!wasOn) state.viewBefore = viewOf(scene);
      if (scene.view === 'chase') this.setView('side');
      scene.fixedS = this.race.D - 4;
    } else {
      scene.fixedS = null;
      if (wasOn && state.viewBefore && state.viewBefore !== 'side') this.setView(state.viewBefore);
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
    race.order.forEach((r, i) => {
      if (r.done) return;
      const g = this.battleGap(r), toGo = race.D - r.s;
      let sc = (g < 4 ? (4 - g) * 1.2 : 0) - toGo / 1500;
      if (toGo < 300) sc += 4; else if (toGo < 800) sc += 1.5;
      if (this.hasMine && r.teamId === this.mineId) sc += 2.5;
      if (i < 3) sc += 1.5;
      if (this.cutHud) sc += this.cutHud.heat(r);
      if (r === scene.follow) sc += 1.5;
      if (sc > bs) { bs = sc; pick = r; }
    });
    return pick;
  }
  directorTick(force = false) {
    const { race, scene, state } = this, f = scene.follow;
    const finished = f?.done && race.t - (f.time ?? 0) > 2.5;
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
  /** @param {Runner} r */
  why(r) {
    if (r.out) return `out at cut ${r.out.cut.k}, ${ordinal(r.place)}`;
    if (r.done) return `finished ${ordinal(r.place)}, ${fmtTime(r.time)}`;
    if (this.battleGap(r) < 3) return `fighting for ${ordinal(r.curPlace)}`;
    if (this.race.D - r.s < 300) return `${ordinal(r.curPlace)}, closing on the line`;
    return r.curPlace === 1 ? 'leading' : ordinal(r.curPlace);
  }
  spectateHud() {
    const { race, state, scene, root } = this;
    if (state.cam === 'finish') {
      const next = race.order.find((r) => !r.done);
      if (next) scene.follow = next;
    }
    const now = $opt('#w-now', root), feed = $opt('#w-feed', root), tm = $opt('#w-teams', root);
    if (now) now.innerHTML = this.camReason(scene.follow);
    if (feed) feed.innerHTML = this.feedHtml();
    if (tm) tm.innerHTML = this.teamsLine();
  }
  feedHtml() {
    const { race } = this, last = race.finishers.slice(-4).reverse(), W0 = race.finishers[0];
    if (!last.length && race.cuts) return outFeed(race);
    if (!last.length) return `<div class="fr gap">No finishers yet</div>`;
    return last.map((r) => {
      let cls = '';
      if (r.isPlayer) cls = 'me';
      else if (this.hasMine && r.teamId === this.mineId) cls = 'mine';
      return `<div class="fr ${cls}"><span class="p">${r.place}</span><span class="sw" style="background:${r.team?.colors[0] ?? '#888'}"></span><span class="nm">${esc(shortName(r.ath))} <small>${esc(r.team?.short ?? '')}</small></span><span class="t">${r === W0 ? fmtTime(r.time) : '+' + fmtGap((r.time ?? 0) - (W0.time ?? 0))}</span></div>`;
    }).join('');
  }
  teamsLine() {
    const { race, mineId } = this, sc = race.course.track ? [] : teamScores(race, true);
    const live = race.order.filter((r) => !r.done).length, k = sc.findIndex((x) => x.teamId === mineId);
    return sc.slice(0, 3).map((x, i) => `<span class="${x.teamId === mineId ? 'me' : ''}"><b>${i + 1}</b> ${esc(race.teams[x.teamId].short)} ${x.score}</span>`).join('')
      + (k > 2 ? `<span class="me"><b>${k + 1}</b> ${esc(race.teams[sc[k].teamId].short)} ${sc[k].score}</span>` : '')
      + `<span class="muted">${race.cuts && !race.finishers.length ? `${stillIn(race)} still in it` : `${race.finishers.length} in, ${live} out`}</span>`;
  }
  spectate = () => {
    this.mp?.spectate?.(); this.state.spectating = true;
    this.card.clear();
    const c = $opt('.console .ctrls', this.root);
    if (c) c.outerHTML = watchCtrls(this.race, this.myTeam ?? this.P?.teamId);
    // (the gauges go with the race you ran, and the pace, with a name now, to its place by the speeds)
    $('.console', this.root).classList.remove('run'); $opt('.gauges', this.root)?.remove(); $('.prof-box .lbl', this.root).prepend(this.el.pace);
    this.setSpeed(4); this.setView('side'); this.setCam('dir');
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
  controlsSec() { return `<div class="st-sec"><h4>Controls</h4>${this.mp?.keysHtml?.() ?? keysHelp({ jumps: hasJumps(this.race), rolls: hasRolls(this.race) }, !!this.race.player && hasCalls(this.race, this.race.player))}</div>`; }
  togglePause() {
    const { state, root } = this;
    if (state.ended || state.countdown || $opt('.overlay [data-o=go]', root)) return;
    if (this.mp?.menu) { this.mp.menu(); return; }
    state.paused = !state.paused;
    $('#h-pause', root).textContent = state.paused ? 'Play' : 'Pause';
    // (the pause sheet took the place of the finished card, See results and Watch the rest: back it comes)
    if (!state.paused) { this.closeOverlay(); if (state.playerDoneShown && !state.spectating) this.playerDone(); return; }
    const { race, mode, scene } = this;
    const ov = this.overlay(pauseHtml(race, mode === 'player' ? this.controlsSec() : '', mode === 'player' ? this.steerMode : null, this.showFps, this.ghostPick()));
    if (this.opts.quitLabel) $('[data-o=quit]', ov).textContent = this.opts.quitLabel;
    ov.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o;
      if (o === 'resume') this.togglePause();
      else if (o === 'report') openReport({ screen: 'race', mode, course: race.course.id, div: race.div.short, t: Math.round(race.t), view: viewOf(scene), style: scene.style });
      else if (o === 'sim') { this.closeOverlay(); this.finishNow(); }
      else if (o === 'quit') { this.cleanup(); autoRest(race); if (this.opts.onQuit) this.opts.onQuit(); else this.app.home(); }
    };
  }
  brief() {
    const { race } = this;
    if (this.mode !== 'player') return '';
    const rv = this.rival?.r ?? null;
    if (race.cfg.raceDay) return briefing(race, rv);
    if (race.watch && race.player) return watchBrief(race, race.player, rv);
    return rv ? rivalBrief(race, rv) : '';
  }
  startSequence() {
    if (this.opts.straight) { if (!this.mp?.onGo?.()) this.countdown(); return; } // (run again: you've read the sheet)
    const player = this.mode === 'player';
    const intro = this.overlay(startHtml(this.race, { brief: this.brief(), how: MODE_HOW[this.mode](this), coach: this.coachable ? coachPicker(this.race) : '', plan: this.planner?.html() ?? '', assist: player ? this.assist : null,
      steer: player ? this.steerMode : null, showFps: this.showFps, ghost: this.ghostPick(), sim: !player, look: this.canLook(), map: this.opts.day == null, out: this.wayOut() }));
    const lay = () => this.drawLay(intro);
    requestAnimationFrame(lay); new ResizeObserver(lay).observe(intro);
    intro.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o; if (!o) return;
      if (o === 'sim') { this.closeOverlay(); this.finishNow(); return; }
      if (o === 'look') { this.lookOver(); return; }
      if (o === 'leave') { this.leaveSheet(); return; }
      if (!this.mp?.onGo?.()) this.countdown();
    };
    // (Enter starts it; one still held from the page before doesn't)
    intro.onkeydown = (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); };
    $opt('[data-o=go]', intro)?.focus({ preventScroll: true });
  }
  /** what the start sheet's way out is called: back to where you were with nothing run, or out of a room; else the race is run without you
   * (watching has a button for that already) @returns {string} */
  wayOut() { return this.opts.leave ? '← Back' : this.mp?.leave ? 'Leave race' : this.mode === 'player' ? this.opts.quitLabel ?? 'Sim result' : ''; }
  leaveSheet() {
    if (!this.opts.leave && this.mp?.leave) { this.mp.leave(); return; }
    this.cleanup();
    if (!this.opts.leave) autoRest(this.race);
    (this.opts.leave ?? this.opts.onQuit ?? (() => { this.app.home(); }))();
  }
  /** the course on the start sheet: its map and its hills @param {HTMLElement} intro */
  drawLay(intro) {
    const { race } = this, map = $canvas('.st-map', intro), prof = $canvas('.st-prof', intro);
    if (map?.offsetParent) drawMap(map, race.course, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' });
    if (prof?.offsetParent) drawProfile(prof, { track: race.track, labels: true, axis: true, surface: true, bg: '#0c0d0c' });
  }
  /** a course of your own to look over first (coursePreview.js): not one others are waiting at, nor a track, nor the race of the day while it counts (its course is a surprise) */
  canLook() { return !this.mp && this.opts.day == null && !this.race.course.track && this.race.t === 0; }
  lookOver() {
    if (this.flight || !this.canLook()) return;
    const { scene, root } = this, was = viewOf(scene, true), sheet = $opt('.overlay', root);
    if (sheet) sheet.hidden = true;
    root.classList.add('flying');
    if (was !== 'chase') this.setView('chase');
    this.flight = new Preview({ race: this.race, root, back: 'Back', fly: (s) => { scene.fly = s; }, closed: () => {
      this.flight = null; root.classList.remove('flying'); this.fitted = false;
      if (sheet) sheet.hidden = false;
      if (was !== 'chase' && !this.state.ended) this.setView(was);
    } });
  }
  countdown() {
    const { state, root } = this;
    if (this.planner && !this.plan) this.plan = this.planner.made(!!this.opts.straight);
    clearInterval(this._cdTimer);
    if (FILM) { this.closeOverlay(); state.pendingCountdown = false; state.countdown = 0; state.paused = false; return; } // a film runs on its own clock: no 3, 2, 1 over it
    if (!state.warm || !state.drawn) { // (the loading screen till the race itself is up)
      this.closeOverlay();
      state.pendingCountdown = true;
      state.countdown = 0;
      const ld = $opt('#race-load', root);
      if (ld) ld.hidden = false;
      return;
    }
    state.pendingCountdown = false;
    state.countdown = 3;
    const ov = this.overlay(`<div class="countdown">3</div>`); ov.style.background = 'transparent';
    const t = window.setInterval(() => {
      state.countdown--;
      const cd = $opt('.countdown', root);
      if (!cd) { clearInterval(t); if (this._cdTimer === t) this._cdTimer = undefined; state.countdown = 0; return; }
      if (state.countdown > 0) { cd.textContent = String(state.countdown); return; }
      clearInterval(t); if (this._cdTimer === t) this._cdTimer = undefined;
      this.closeOverlay(); state.countdown = 0; state.paused = false;
      const hp = $opt('#h-pause', root); if (hp) hp.textContent = 'Pause';
    }, 650);
    this._cdTimer = t;
  }
  finishNow = () => {
    if (this.running || (this.mp?.canFinish && !this.mp.canFinish())) return;
    this.state.pendingCountdown = false;
    this.state.paused = true; autoRest(this.race);
    this.mp?.hold?.(); // (online: the others are told of it as it stands until the results are in)
    this.running = true; this.skipped = !this.P?.done;
    cancelAnimationFrame(this.state.raf); // (the picture stays: drawing it over and over took most of the time)
    const { tape } = this;
    // (then the move that decided it, and the page's parts, before the card goes: all in the frame the results opened in, they stopped it)
    let told = false;
    const ready = () => { if (told) return this.rehearse(); told = true; (this.sheet ??= resultsAhead(this.race, tape))(Infinity); return true; };
    void runOut(this.app, this.race, 0.25, () => { tape.note(); }, ready).then(this.end); // (the tape run on too: replay.js)
  };
  /** its results made ahead (runOut.js) @type {ReturnType<typeof resultsAhead> | undefined} */ sheet;
  /** its page's parts laid out unseen, one a frame (results.js) @type {ReturnType<typeof rehearseResults> | undefined} */ trial; tried = false;
  /** one more of them: false once they all are */
  rehearse() { return (this.trial ??= rehearseResults(this.race, { mode: this.mode, myTeam: this.myTeam, focusId: this.coachR?.ath.id }))(); }
  /** the course being looked over, before the race @type {Preview | null} */ flight = null;
  /** the race is being run to its end (finishNow) */ running = false; /** and you weren't home yet: nobody asks about a race you didn't run */ skipped = false;
  /** it made ready between the frames */ pump = new WarmPump();
  end = () => {
    if (this.state.ended) return;
    this.state.ended = true; this.cleanup(); this.mp?.ended?.();
    const { app, race, mode, myTeam, opts } = this;
    if (race.done) this.sheet?.(Infinity); // (what is left of it: slow frames may not have got through)
    if (mode === 'player' && this.P?.done) ranOne();
    if (race.done) noted('done');
    opts.onEnd?.(race);
    showResults(app, race, { mode, myTeam, focusId: this.coachR?.ath.id, notes: this.notes(), ran: this.sent(), note: this.ran?.note ?? null, tape: this.tape, chute: opts.chute?.(), press: this.skipped ? null : opts.press?.(), next: opts.next, onContinue: opts.onDone, continueLabel: opts.continueLabel, again: opts.again && againButtons(opts.again, this.lastRun()) });
  };
  /** your run of this race for Run it again's ghost (the one before, when this wasn't run to the line) @returns {LastRun | null} */
  lastRun() { const run = this.rec?.run ?? this.last?.run; return run ? { run, on: this.last?.on ?? true } : null; }
  /** your run, to be put up for all players (markOffer.js); the race of the day's only the first time @returns {import('./markOffer.js').Ran | null} */
  sent() { const { ran, race, opts } = this; return ran?.log && ran.note && opts.day !== null ? { race, o: ran.note, l: ran.log, day: opts.day, same: opts.same } : null; }
  /** lines of this screen's own for the results */
  notes() {
    const run = this.rec?.run;
    return [...(this.plan?.lines() ?? []), ...(this.rival?.lines() ?? []), ...(this.targets?.lines() ?? []), ...(run && this.ghost ? [ghostLine(this.ghost.run, run.T, !!this.last && !this.ghost.run.of)] : [])];
  }
  /** the board scrolled by hand */
  onBoard = () => { this.boardHeld = performance.now(); };
  cleanup = () => {
    const { root } = this;
    this.pump.off(); this.trial?.(true);
    clearInterval(this._cdTimer); this._cdTimer = undefined; this.state.pendingCountdown = false; this.state.countdown = 0;
    cancelAnimationFrame(this.state.raf); sound.end();
    window.removeEventListener('keydown', this.onKey);
    document.removeEventListener('visibilitychange', this.onHide);
    window.removeEventListener('keyup', this.onKey); window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    this.ro?.disconnect(); this.speedLog.dispose();
    root.onpointerdown = root.onpointerup = root.onpointercancel = root.onclick = null;
    this.release(); this.mp?.cleanup?.(); this.flight?.close();
    const far = this.hand?.leave() ?? null, view = far ?? this.scene;
    // (left on, it held this view and all its runners' pictures, some 30 MB, in the hidden page until the next race)
    for (const k of ['touchmove', 'wheel']) $opt('#board', root)?.removeEventListener(k, this.onBoard);
    dropLast(); // (one before it, if it is still to go)
    // (kept for the next race over that land, if there is one: aheadView.js)
    const rests = !this.mp && restView(view);
    if (!rests) far?.dispose();
    if (far || !rests) going = this.scene; // (its WebGL contexts let go of a moment on, and before another race is made: a browser allows only so many)
    setTimeout(dropLast, 80);
    // the pause sheet's handler held this view, and through it the scene, in the hidden page until the next race
    for (const o of root.querySelectorAll('.overlay')) /** @type {HTMLElement} */ (o).onclick = null;
  };
  onResize = () => { this.scene.resize(); this.mp?.resize?.(); };
  /** the keys let go of while elsewhere aren't heard: the head swings back */
  onBlur = () => { if (this.scene) this.scene.gaze = 0; };
  /** the tab put away mid-race: paused, so it's where it was on coming back (an online race can't wait, so not that) */
  onHide = () => { if (document.hidden && !this.mp && !this.state.paused && !this.state.ended && !this.race.done) this.togglePause(); };

  // --- HUD updates -------------------------------------------------------
  /** @param {HTMLElement} wx */
  wxChip(wx) {
    const { state } = this, c = this.race.weather?.chip();
    if (!c) return;
    const sky = (/** @type {string} */ t) => t.split(' · ')[0];
    this.notesUp.weather(wx, this.race.t > 0 ? sky(c.text) : '', performance.now());
    if (c.text === state.wxText) return;
    const changed = state.wxText != null && sky(c.text) !== sky(state.wxText);
    state.wxText = c.text;
    wx.textContent = c.text.replace(/ · /g, ', ');
    wx.className = `wx${c.wet ? ' wet' : ''}${c.cold ? ' cold' : ''}`;
    if (changed) { wx.classList.remove('flash'); void wx.offsetWidth; wx.classList.add('flash'); }
  }
  /** @param {string} k @param {HTMLElement} node @param {string} v */
  setTxt(k, node, v) { if (this._hud[k] !== v) { this._hud[k] = v; setText(node, v); } }
  /** @param {number} dt */
  hud(dt) {
    const { race, el, state, P } = this, focus = this.scene.follow ?? P ?? race.order[0];
    // what is read of the page's layout first, then what is written: a read after a write had the page laid out again
    // there and then (a millisecond or two, each quarter second the board and the course's profile were redrawn)
    if (this.showMe) { this.showMe = false; this.boardShowMe(); }
    this.fitConsole();
    const words = this.hudTurn(dt, focus);
    if (words) {
      this.where(focus);
      this.setTxt('clock', el.clock, fmtTime(race.t, 0));
      const pf = state.spectating && P ? P : focus;
      const at = String(pf.done ? pf.place : pf.curPlace), mine = this.mode === 'player' && !state.spectating && !this.mp?.consoleHtml;
      if (el.place.dataset.n !== String(at.length)) el.place.dataset.n = String(at.length); // (raceday.css: as big as its place on the bib has room for)
      this.setTxt('place', el.place, at);
      if (mine) this.setTxt('pace', el.pace, focus.done ? fmtTime(focus.time) : this.pace(focus.v));
      else this.setTxt('pace', el.pace, focus.done ? `${shortName(focus.ath)}, ${focus.out ? 'out' : fmtTime(focus.time)}` : `${focus.isPlayer ? 'Pace' : shortName(focus.ath)} ${this.pace(focus.v)}`);
    }
    if (this.mode === 'player' && P && !state.spectating) {
      if (this.mp?.hud) this.mp.hud(dt, words); else this.playerHud(P, words);
    }
    this.desk?.update(dt);
    this.cutHud?.update(P, focus, state.spectating);
    const quiet = !!P?.done || state.spectating, mine = this.plan && !quiet ? this.plan.text : '';
    if (this.plan) this.planCall.show(mine);
    if (this.myCoach) this.coachCall.show(quiet || mine ? '' : this.myCoach.text);
    this.ticker();
  }
  /**
   * Whose turn it is. One word changed has the browser lay out and paint all that lies over the picture again, several times
   * what writing it takes, and at speed some word changed every frame. So the words are written together, ten times a second,
   * or at once when something is pressed or somebody finishes; and each panel is drawn in a frame of its own, without them.
   * @param {number} dt @param {Runner} focus @returns {boolean} the words' turn
   */
  hudTurn(dt, focus) {
    const { state } = this;
    state.boardT -= dt; state.wordT -= dt;
    if (state.boardT <= 0) { state.boardT = 0.25; state.panel = 0; }
    const panel = state.panel < PANELS;
    if (panel) this.panels(focus, state.panel++);
    const now = (this.P?.ctrl ? pressed(this.P) : 0) * 2 + (focus.done ? 1 : 0), news = now !== state.pressed || focus !== this.wordsOf;
    if (!news && state.wordT > (panel ? -WORDS : 0)) return false;
    state.pressed = now; state.wordT = WORDS; this.wordsOf = focus;
    return true;
  }
  /** @param {Runner} focus */
  where(focus) {
    const { race, el } = this, s = clamp(focus.s, 0, race.D), sec = race.track.sectionAt(s);
    let fin = null;
    if (focus.out) fin = `Out at cut ${focus.out.cut.k}`;
    else if (focus.done) fin = focus.isPlayer ? 'Finished' : `${shortName(focus.ath)} finished ${ordinal(focus.place)}`;
    if (race.course.track) { this.lapHud(focus, s, sec.name, fin); return; }
    this.setTxt('sec', el.sec, sec.name);
    const nx = /** @type {{ name: string, start: number } | null} */ (race.track.nextSection(s));
    this.setTxt('next', el.next, fin ?? (nx ? `${nx.name} in ${Math.round(nx.start - s)} m` : `Finish in ${Math.round(race.D - s)} m`));
    this.setTxt('rem', el.rem, ((race.D - s) / (this.unit === 'mi' ? 1609.344 : 1000)).toFixed(2));
  }
  /** @param {Runner} focus @param {number} s @param {string} secName @param {string | null} fin */
  lapHud(focus, s, secName, fin) {
    const { race, el } = this, N = race.splitAt.length;
    let done = 0;
    for (let i = 0; i < N; i++) if (race.splitAt[i] <= s + 0.01) done++;
    const left = N - done;
    let secTxt = left <= 1 ? 'Bell lap' : `Lap ${done + 1} of ${N}`;
    if (focus.done) secTxt = focus.out ? 'Out' : 'Finished';
    const sp = focus.splits, last = sp.length ? sp[sp.length - 1] - (sp.length > 1 ? sp[sp.length - 2] : 0) : null;
    const part = sp.length === 1 && race.splitAt[0] < race.course.lap - 1 ? `first ${Math.round(realAt(race, race.splitAt[0]))} m` : 'last lap';
    let nextTxt = fin === 'Finished' ? '' : fin ?? `${secName}${last != null ? `, ${part} ${last.toFixed(1)}` : ''}`;
    const rh = race.relayHud?.(focus);
    if (rh) { secTxt = rh.sec; nextTxt = rh.next; }
    this.setTxt('sec', el.sec, secTxt); this.setTxt('next', el.next, nextTxt);
    this.setTxt('rem', el.rem, focus.done ? '0' : String(left));
  }
  /** @param {number} v */
  pace(v) {
    if (v < 0.5) return '–';
    const { race } = this;
    return race.course.track ? `${((race.lapReal ?? race.course.lap) / Math.max(0.5, v)).toFixed(1)} /lap` : fmtPace(v, this.unit);
  }
  fitConsole() {
    if (this.fitted && this.ro) return;
    if (this.ro && !this.roOn) { this.roOn = true; this.ro.observe(this.el.console); this.ro.observe(this.root); }
    this.fitted = true;
    const { el, state, scene } = this, ch = el.console.offsetHeight;
    if (ch !== state.ch) { state.ch = ch; document.documentElement.style.setProperty('--console-h', ch + 'px'); }
    scene.insetBottom = ch;
    if (!this.mp) noteBar(this.mode, ch);
    scene.hideBottom = el.console.offsetWidth >= this.root.clientWidth - 1 ? ch : 0;
  }
  /** what lies over the picture, for the name tags to keep clear of (scene.js clearOf) */
  tagRoom() {
    const o = this.root.getBoundingClientRect();
    this.scene.covers = $$('.hud-top > *, .board', this.root).map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0)
      .map((q) => [q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]);
  }
  /** @param {Runner} focus @param {number} k which: one of PANELS */
  panels(focus, k) {
    const { el, mode, race, myTeam } = this, coach = race.onCourse ?? undefined;
    if (k === 0) { this.tagRoom(); this.board(); }
    // (the two drawings each read their size off the page, still laid out from the last frame)
    if (k === 1) drawProfile(el.prof, { track: race.track, race, focus, highlightTeam: myTeam, labels: el.prof.clientWidth > 420, coach, plan: this.plan?.flags });
    if (k === 2 && el.mini.offsetParent) drawMap(el.mini, race.course, { race, highlightTeam: myTeam, coach, plan: this.plan?.flags });
    if (k < 3) return;
    if (el.wx) this.wxChip(el.wx);
    this.notesUp.music(performance.now());
    if (mode === 'manager' || mode === 'coach') this.teamList();
    if (this.state.spectating) this.spectateHud();
  }
  ticker() {
    const { race, state, el } = this;
    while (state.lastEv < race.events.length) {
      const ev = race.events[state.lastEv++];
      if (ev.type === 'info' && race.t > 1) continue;
      const text = this.mp?.evText ? this.mp.evText(ev) : ev.text;
      if (text == null) continue;
      const d = document.createElement('div'); d.className = `ev-${ev.type}`; d.textContent = text; // prefixed: a 'split' line took the split-screen layout's class
      el.tick.appendChild(d);
      while (el.tick.children.length > 3) el.tick.firstElementChild?.remove();
      setTimeout(() => d.remove(), 9000);
    }
  }
  /** @param {Runner} P @param {boolean} words */
  playerHud(P, words) { playerHud(this, P, this.root, words); if (words) this.nextc?.hud(); this.card.update(this.race, P, this.assist, !this.state.spectating);
  }
  /** the answer to the race's question: a tap on its card, or Y / X @param {boolean} yes */
  answer(yes) {
    if (!this.P || this.state.paused) return;
    const P = this.P, one = this.did(yes ? 'y' : 'n', () => this.card.answer(this.race, P, yes));
    if (one && this.rival) { this.rival = new Rival(this.race, one); this.scene.rival = one; } // (one runner to beat at a time, and now it's them)
  }
  board() {
    const html = this.cutHud ? cutBoard(this.race, this.state.spectating || !this.P || this.cutHud.many ? this.scene.follow : this.P) : boardHtml(this.race, this.state.tab === 'team', this.myTeam ?? this.P?.teamId, this.myTeam, this.rival?.r);
    // (your row put in sight at the start of the next frame, before anything is written: read now, just after the rows
    // were, the page was laid out again there and then, a millisecond or two every quarter second)
    if (this._hud.board !== html) { setRows(this.el.rows, html, this._hud.board); this._hud.board = html; this.showMe = true; }
  }
  /** On a phone the board scrolls: keep your own row in sight (those rows are there to show where you are). */
  boardShowMe() {
    if (performance.now() - this.boardHeld < BOARD_HOLD) return; // (you've just scrolled it yourself: left where you put it)
    const bd = this.el.rows.closest('.board'), me = this.el.rows.querySelector('.brow.me');
    if (!(bd instanceof HTMLElement) || !(me instanceof HTMLElement) || bd.scrollHeight <= bd.clientHeight + 1) return;
    const b = bd.getBoundingClientRect(), m = me.getBoundingClientRect();
    if (m.bottom > b.bottom) bd.scrollTop += m.bottom - b.bottom + 4;
    else if (m.top < b.top + 40) bd.scrollTop -= b.top + 40 - m.top;
  }
  teamList() {
    const tl = $opt('#team-list', this.root); if (!tl) return;
    const { race, coachR } = this;
    const mine = coachR ? [coachR] : race.order.filter((r) => r.teamId === this.myTeam);
    const left = coachR ? this.opts.coach?.left() ?? 0 : 1;
    const cl = coachR ? $opt('#calls-left', this.root) : null;
    if (cl) cl.textContent = left ? `${left} call${left > 1 ? 's' : ''} left` : 'no calls left';
    const rows = /** @type {HTMLElement[]} */ ([...tl.children]);
    if (rows.length === mine.length && mine.every((r, k) => rows[k].dataset.rid === r.ath.id && !!$opt('small', rows[k]) === r.done
        && rows[k].dataset.go === String(this.goNow(r)))) {
      mine.forEach((r, k) => this.teamRowUpdate(rows[k], r, left));
      return;
    }
    tl.innerHTML = mine.map((r) => this.teamRow(r, left)).join('');
  }
  /** @param {Runner} r */
  orderOf(r) { return r.order && this.race.t < r.order.until ? r.order.type : ''; }
  /** In the last GO_M a manager's Push becomes Go: the kick, from here. @param {Runner} r */
  goNow(r) { return this.mode === 'manager' && !r.done && this.race.legEnd(r) - r.s < GO_M; }
  /** @param {HTMLElement} row @param {Runner} r @param {number} left */
  teamRowUpdate(row, r, left) {
    const o = this.orderOf(r);
    row.classList.toggle('on', this.scene.follow === r);
    $('.p', row).textContent = String(r.done ? r.place : this.race.order.indexOf(r) + 1);
    $('.tk i', row).style.width = `${(r.w / wholeReserve(r)) * 100}%`;
    for (const bt of /** @type {HTMLButtonElement[]} */ ($$('[data-order]', row))) { bt.classList.toggle('on', o === bt.dataset.order); bt.disabled = !left; }
  }
  /** @param {Runner} r @param {number} left */
  teamRow(r, left) {
    const i = this.race.order.indexOf(r), o = this.orderOf(r), dis = left ? '' : ' disabled';
    const go = this.goNow(r), push = go ? ['go', 'Go'] : ['push', 'Push'];
    if (this.race.onCourse) return `<div class="trow ${this.scene.follow === r ? 'on' : ''}" data-rid="${r.ath.id}" data-go="${go}"><span class="p">${r.done ? r.place : i + 1}</span><span class="nm">${esc(shortName(r.ath))}</span><span class="tk"><i style="width:${(r.w / wholeReserve(r)) * 100}%"></i></span><span class="ob">${r.done ? `<small>${fmtTime(r.time)}</small>` : ''}</span></div>`;
    return `<div class="trow ${this.scene.follow === r ? 'on' : ''}" data-rid="${r.ath.id}" data-go="${go}"><span class="p">${r.done ? r.place : i + 1}</span><span class="nm">${esc(shortName(r.ath))}</span><span class="tk"><i style="width:${(r.w / wholeReserve(r)) * 100}%"></i></span>
        <span class="ob">${r.done ? `<small>${fmtTime(r.time)}</small>` : `<button data-order="${push[0]}" data-rid="${r.ath.id}" class="${o === push[0] ? 'on' : ''}${go ? ' go' : ''}"${dis} title="${go ? 'Kick for the line from here' : 'Push for 75 s'}">${push[1]}</button><button data-order="settle" data-rid="${r.ath.id}" class="${o === 'settle' ? 'on' : ''}"${dis}>Settle</button>`}</span></div>`;
  }

  // --- loop --------------------------------------------------------------
  /** @param {number} now */
  frame = (now) => { this.tick(now); };
  /** @param {number} now */
  tick(now) {
    const { state, race, scene, mp, P } = this;
    // ?film (tools/film.cjs): the page is driven a frame at a time by filmStep, never by the clock
    if (FILM) { FILM.screen = this; if (FILM.hold) { this.lastFrame = now; state.raf = requestAnimationFrame(this.frame); return; } }
    // (on a screen faster than 100 a second, maybe only every second or third refresh: pacer.js)
    if (!this.pacer.due(now)) { state.raf = requestAnimationFrame(this.frame); return; }
    const t0 = performance.now(), dt = Math.min(0.1, Math.max(0, now - this.lastFrame) / 1000); // (less than none: catchUp was later)
    // what the picture moves on by: as much as the race does, or its cameras ran ahead of it in a long frame and fell
    // behind in the ones that made it up
    let seen = dt;
    this.lastFrame = Math.max(now, this.lastFrame);
    // (time for its results: with no more of the race drawn first, never to be seen, in the frame they open in)
    if (!mp && this.timeUp(now)) { this.end(); return; }
    // one bad frame (a view squeezed to nothing mid-rotation, a HUD line that threw) mustn't end the loop: with it went the
    // race's end, and with that the way on to the results (a race left frozen, with no button to go on)
    try {
      this.logStart(now);
      if (mp?.advance) { mp.advance(dt); this.tape.note(); }
      else if (!state.paused && !race.done && state.warm) { seen = paced(state, dt, this.hand?.room()); if (seen > 0) this.advance(seen); } // (held at the gun until the view is ready)
      else state.acc = 0;
      mp?.frame?.(dt);
      if (!mp?.localDone) this.pad(dt);
      this.speedLog.mark(this.speedLog.sim);
    } catch (e) { console.error(e); }
    scene.timeScale = state.paused ? 0 : state.speed;
    try { mp?.between?.(); this.draw(seen); this.logDrawn(); } catch (e) { console.error(e); } finally { mp?.drawn?.(); } // (online: between.js)
    try { this.hud(dt); } catch (e) { console.error(e); }
    if (this.showFps) {
      this._fpsN++;
      this.lows.add(now);
      const el = now - this._fpsT;
      if (el >= 350) {
        const fps = Math.round((this._fpsN * 1000) / el), ms = Math.round(el / this._fpsN);
        const node = $opt('#h-fps', this.root);
        if (node) node.textContent = `${fps} FPS · ${ms} ms${this.lows.text()}`;
        this._fpsN = 0; this._fpsT = now;
      }
    }
    try { sound.update({ race, focus: scene.follow ?? P ?? race.order[0], P, speed: state.speed, paused: state.paused && race.t > 0, view: scene.view, dt }); this.speedLog.mark(this.speedLog.hud); } catch (e) { console.error(e); }
    this.pacer.done(performance.now() - t0);
    if (this.afterFrame(now)) state.raf = requestAnimationFrame(this.frame);
  }
  /**
   * One frame of exactly dt seconds at the race's speed (tools/film.cjs); seek runs the race on
   * without drawing. @param {number} dt @param {boolean} [seek]
   */
  filmStep(dt, seek = false) {
    const { state, race, scene } = this;
    state.paused = false; // (a headless page counts as hidden, and pauses)
    if (!seek) this.logStart(performance.now());
    if (!race.done) this.advance(dt);
    if (seek) return;
    this.speedLog.mark(this.speedLog.sim);
    scene.timeScale = state.speed;
    this.draw(dt); this.logDrawn(); this.hud(dt);
    this.speedLog.mark(this.speedLog.hud);
  }
  /** every view on the screen: one, or a split screen's */
  scenes() { return this.mp?.scenes?.() ?? this.oneScene; }
  /** the speed report's frame begun, while the race runs (speedLog.js); the GPU timed only with the FPS counter on
   * @param {number} now */
  logStart(now) {
    const { state, race, speedLog: L } = this;
    if (state.paused || !state.warm || race.done) { L.stop(); return; }
    L.start(now, this.scenes());
  }
  /** ...and drawn */
  logDrawn() {
    const L = this.speedLog, r = this.scene.follow ?? this.P;
    L.mark(L.draw); L.note(this.race.t, r?.s ?? 0, this.state.speed, this.scenes());
  }
  /** the race has been over long enough for its results @param {number} now */
  timeUp(now) { const { doneAt, ended } = this.state; return doneAt != null && !ended && now - doneAt > 1800; }
  /** @param {number} now */
  afterFrame(now) {
    const { state, race, mp, P } = this;
    if ((mp?.localDone ? mp.localDone() : P?.done) && !state.playerDoneShown) this.playerDone();
    if (race.done && !state.ended) {
      state.doneAt ??= now;
      if (this.timeUp(now)) { this.end(); return false; }
      if (!(this.sheet ??= resultsAhead(race, this.tape))(4)) return true;
      if (!this.tried) this.tried = !this.rehearse(); // (its page's parts, one a frame)
    }
    return true;
  }
  /** The race brought up to this moment, for the picture a worker draws next (viewHand.js): where one takes it longer than a refresh
   * of the screen, the last frame's was up to a whole one old by then, and a press waited that much longer to be seen. Not at 8x and up: so much race takes
   * many steps, which the worker would wait for */
  catchUp() {
    const { state, race, hand } = this, now = performance.now();
    if (!hand || FILM?.hold || state.speed > 4 || state.paused || race.done || !state.warm || now <= this.lastFrame) return;
    const seen = paced(state, Math.min(0.1, (now - this.lastFrame) / 1000), hand.room());
    this.lastFrame = now;
    if (seen > 0) { this.advance(seen); this.ghost?.to(race.t); hand.moved(seen); }
  }
  /** of several of you on one screen, the one still running who is furthest on */
  nearest() { return this.race.humans.reduce((/** @type {Runner | null} */ a, r) => (r.done || r.out || (a && a.s >= r.s) ? a : r), null); }
  /** @param {number} dt */
  advance(dt) {
    const { state, race } = this;
    if (this.desk?.held()) return; // stopped at a pass: the race waits for your call
    if (state.spectating && state.cam === 'dir') { state.pickT -= dt; if (state.pickT <= 0) { state.pickT = 0.5; this.directorTick(); } }
    const focus = this.mp && race.humans.length > 1 ? this.nearest() : this.scene.follow ?? this.P;
    const userSped = state.userSpeedAt > 0 && race.t - state.userSpeedAt < 20;
    if (focus && !state.spectating && !state.autoSlowed && !focus.done && race.D - focus.s < 320 && state.speed > 2 && !userSped) {
      state.autoSlowed = true; state.backTo = state.speed; this.setSpeed(2, false);
    } else if (state.backTo && focus && this.mp && !focus.done && race.D - focus.s >= 320) { // (one of you is in, the next a way off yet)
      if (state.speed === 2) this.setSpeed(state.backTo, false);
      state.autoSlowed = false; state.backTo = 0;
    }
    // (in whole ticks, so that a run can be written down and run again: what is over goes to the next frame)
    const ticks = whole(dt * state.speed, this.over), n = stepsIn(ticks), step = ticks / TICK / n;
    this.ran?.before(ticks);
    for (let i = 0; i < n && !race.done; i++) {
      race.step(step);
      this.tape.note(); this.myCoach?.note(state.speed); this.plan?.note(); this.rival?.note();
      this.targets?.note(this.assist !== 'none');
      this.nextc?.note();
      if (this.rec?.note() && this.rec.run) keepRun(race, this.rec.run);
    }
    this.ran?.after();
  }
  /** @param {number} dt */
  draw(dt) {
    const { state, mp, scene } = this;
    const warmUp = () => (mp?.warmUp ? mp.warmUp() : scene.warmUp());
    // Warm aggressively while the start sheet is up (24 ms/frame) so the course is usually ready
    // before the player clicks "To the line"; stop immediately when waiting on a worker/GPU.
    const sheet = !!$opt('.sheetc', this.root) && !this.flight;
    if (this.flight && state.warm) { this.flight.step(dt); this.scene.insetBottom = this.scene.hideBottom = this.flight.foot(); }
    const hand = this.hand?.on ? this.hand : null, ready = this.hand?.ready() ?? false; // (asked in the side view too: it is how the worker hears of the bar)
    if (hand) state.warm = ready;
    else if (this.hand?.gone) this.dropHand();
    if (!state.warm) {
      if (sheet && !state.raceMade) { state.raceMade = true; this.warmRace(0); } // (making it is one long piece: here, where frames are full)
      const t0 = performance.now(), lim = FILM ? 20000 : (sheet || state.paused ? 24 : 20);
      if (hand) { /* (it makes it ready itself) */ } else if (!FILM && this.pump.on(warmUp)) state.warm = this.pump.done; // (made between the frames: warmPump.js)
      else while (!(state.warm = warmUp()) && performance.now() - t0 < lim && !waitedSince(t0));
    }
    const ld = $opt('#race-load', this.root);
    if (!state.warm) {
      if (ld) ld.hidden = sheet;
      return;
    }
    if ((state.paused || FILM) && !this.race.t) { // (the race's own code, before the gun: raceWarm.js)
      const ms = state.countdown ? 3 : 8;
      this.warmRace(FILM ? 20000 : ms);
    }
    if (!state.warmMarked) { state.warmMarked = true; globalThis.performance?.mark?.('harrier-warm'); } // (for tools timing the way in)
    this.ghost?.to(this.race.t);
    const timed = this.showFps && this.speedLog.open && this.scenes() === this.oneScene;
    if (timed) this.speedLog.timer.begin(scene);
    // (before the gun nothing is paused but the clock: the rain falls and people stir behind the start sheet and as the course is looked over)
    const by = state.paused && this.race.t ? 0 : dt;
    try { if (mp?.draw) mp.draw(by); else if (!this.hand?.draw(by)) scene.frame(by); } finally { if (timed) this.speedLog.timer.end(); }
    if (this.stood) { this.stood.remove(); this.stood = null; }
    // (the loading colors under it, and the word on them, put away: once the worker's third picture is drawn, not once its first is
    // asked for, or there was nothing to see for as long as that took to be up, half a second at worst: it says so before the GPU is done)
    if (!state.drawn && !(this.hand?.on && this.hand.n < 3)) { state.drawn = true; this.root.classList.add('drawn'); }
    if (ld) { const h = state.drawn || sheet; if (ld.hidden !== h) ld.hidden = h; }
    if (state.pendingCountdown && state.drawn) this.countdown();
  }
  /** the worker let go of mid-race: the page's own view made, the last picture left standing meanwhile (and the race, but for one online) */
  dropHand() { if (this.hand?.made) { this.hand = null; return; } this.stood = this.hand?.cv ?? null; this.hand = null; this.state.warm = false; this.pump.done = false; }
  playerDone() {
    const { state, race, P, mp } = this;
    if (P?.done) ranOne();
    state.playerDoneShown = true;
    const ov = this.overlay(mp?.doneHtml?.() ?? (P?.out ? outHtml(P) : doneHtml(race, /** @type {Runner} */ (P))));
    ov.style.background = 'rgba(6,7,6,.25)';
    ov.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o;
      if (o === 'res') this.finishNow();
      else if (o === 'watch') { this.closeOverlay(); this.spectate(); }
    };
  }
}

/** the last to go out, newest first (a guillotine race, before anyone is home) @param {Race} race */
const outFeed = (race) => race.standings().filter((r) => r.out).slice(0, 4).map((r) => `<div class="fr ${r.isPlayer ? 'me' : ''}"><span class="p">${r.place}</span><span class="sw" style="background:${r.team?.colors[0] ?? '#888'}"></span><span class="nm">${esc(shortName(r.ath))} <small>${esc(r.team?.short ?? '')}</small></span><span class="t">Cut ${r.out?.cut.k}</span></div>`).join('') || '<div class="fr gap">Nobody out yet</div>';

/** the results' buttons (made here, so they don't hold on to the race's screen)
 * @param {NonNullable<RaceOpts['again']>} again @param {LastRun | null} last */
const againButtons = (again, last) => ({ ...again, same: () => again.same(last), ghost: !!last?.on });

/** how long (ms) the board stays where you scrolled it before it goes back to your row */
const BOARD_HOLD = 6000;
/** the HUD's turns (hudTurn): how long between two writings of its words (s), and how many panels there are, a frame for each */
const WORDS = 0.1, PANELS = 4;
/** the most real time (s) of the race a frame moves on, and the most owed to later frames (paced) */
const SIM_FRAME = 0.05, SIM_OWED = 0.25;
/** and how many times its own time a frame moves it on, at most, making that up */
const CATCH = 1.5;
/**
 * How much of the race a frame moves on: its own time, but no more than SIM_FRAME of it, the rest owed and made up
 * over the next frames (never more than SIM_OWED owed). At 32x a frame the page took long over (a hitch, a camera
 * cut's new sprites) moved the race on three seconds at once, a jump on screen and more new sprites again the next
 * frame; now it catches up over a few, no more than CATCH as fast as it runs (at three times as fast the field shot
 * forward for a moment after each long frame). @param {{ acc: number }} state @param {number} dt
 * @param {number} [room] the most the picture being drawn elsewhere leaves it (viewHand.js)
 */
export function paced(state, dt, room = SIM_FRAME) {
  const want = state.acc + dt, take = Math.min(want, SIM_FRAME, dt * CATCH, room);
  state.acc = Math.min(want - take, SIM_OWED);
  return take;
}
/** @param {Mode} mode @param {number} [speed] @returns {State} */
const initState = (mode, speed) => ({ cam: mode === 'watch' ? 'dir' : null, camT: 0, pickT: 0, spectating: mode === 'watch',
  speed: speed ?? (mode === 'player' ? 2 : 4), paused: true, acc: 0, lastEv: 0, raf: 0, ended: false, autoSlowed: false, backTo: 0,
  boardT: 0, panel: 0, wordT: 0, pressed: -1, tab: 'ind', playerDoneShown: false, userSpeedAt: 0, countdown: 0, pendingCountdown: false, contact: 0 });
/** @param {HTMLElement} b @param {PointerEvent} e */
const capture = (b, e) => { if ('setPointerCapture' in b) b.setPointerCapture(e.pointerId); };

/** @param {Race} race */
export function autoRest(race) {
  for (const r of race.humans) if (r.ctrl && !r.done) Object.assign(r.ctrl, { auto: true, follow: false, surge: false, dip: false, steer: 0, touched: true });
}
