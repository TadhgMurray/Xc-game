// The race screen for a sprint, a hurdles race or a 4x100: on your marks, set, the gun, and one button to run with. The page around it is
// the other races' (raceScreen.js: the clock, the lanes on the board, the console, the start sheet and the pause), run at 1x only. The
// running itself is sim/sprintRace.js and the meet it is part of game/sprintMeet.js; the runners' own poses come with render/sprintDraw.js.

import { $, $$, $opt } from './screenTypes.js';
import { clamp, esc, store } from '../util.js';
import { setText } from './patch.js';
import { shortName } from '../sim/athlete.js';
import { runSprintOut } from '../sim/sprintRace.js';
import { Scene } from '../render/scene.js';
import { sprintPictures } from '../render/sprintDraw.js';
import { setView } from '../render/viewOpts.js';
import { sound } from '../audio.js';
import { hit } from './pageKit.js';
import { padsFor, padUsed } from './padMenu.js';
import { gamepads } from './screenFit.js';
import { hintText, nowText, placeText, raceLines, rowsHtml, secs, sheetHtml, sprintHtml, sprintKeys, sprintPause, toldOf, windLine } from './sprintSheet.js';
import { sprintResults } from './sprintResults.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/sprintMeet.js').SprintMeet} SprintMeet */
/** @typedef {import('../sim/sprintRace.js').SprintRace} SprintRace */
/** onDone: back to where it was set up; same: the same meet from its start again; fresh: another @typedef {{ onDone: () => void, same?: () => void, fresh?: () => void, over?: () => void }} SprintOpts over: it's part of something else (a multi), which shows what came of it */
/** sheet: the start sheet is up; load: waiting on the track's picture; told: the results are up
 * @typedef {'sheet' | 'load' | 'marks' | 'set' | 'race' | 'false' | 'told'} State */

/** how long on the marks, and from set to the gun, s */
const MARKS = 2.4, HOLD = [1.5, 0.9];
/** how long after you're home the results come up, and the most the last are waited for, s */
const AFTER = 2.2, LAST = 6;

/** which of the two ways to run: tapping unless you've picked the other @returns {import('../sim/sprint.js').Way} */
export const sprintWay = () => (store.get('harrier.sprintWay') === 'hold' ? 'hold' : 'tap');

/** the one on the screen, for the checks in a browser @type {{ view: SprintView | null }} */
export const live = { view: null };

class SprintView {
  /** @param {App} app @param {SprintMeet} meet @param {SprintOpts} opts */
  constructor(app, meet, opts) {
    sprintPictures(); live.view = this;
    this.app = app; this.meet = meet; this.opts = opts; this.root = $('#scr-race');
    /** @type {State} */ this.state = 'sheet';
    this.paused = false; this.clock = 0; this.gunAt = 0; this.setAt = 0; this.overAt = -1; this.raf = 0; this.was = performance.now(); this.warm = false;
    this.keyDown = false; this.pops = 0; this.popAt = -9; this.words = 0; this.boardT = 0; this.gone = false; this.ch = -1; this.pushed = -1; this.camT = 0;
    /** what the controller had down @type {Record<string, boolean>} */ this.pad = {};
    meet.o.way = sprintWay();
    /** @type {SprintRace} */ this.race = meet.race();
    this.root.innerHTML = sprintHtml(this.race, meet);
    const th = this.race.course.theme;
    this.root.style.setProperty('--load-sky', th?.sky?.[1] ?? '#24334a'); this.root.style.setProperty('--load-grass', th?.grass ?? '#3b5330');
    this.root.classList.remove('drawn'); this.root.classList.add('sp');
    app.show('race');
    this.scene = new Scene(/** @type {HTMLCanvasElement} */ ($('.race-cv', this.root)), { near: 1.55 });
    this.scene.labels = 'none';
    this.dressed();
    this.listen();
    this.raf = requestAnimationFrame(this.frame);
    this.sheet();
  }
  /** a race on the screen: its picture, its sound, its board */
  dressed() {
    const { scene, race } = this, me = race.player ?? race.runners[0];
    scene.setRace(/** @type {any} */ (race)); scene.follow = me;
    this.warm = false; this.showView(store.get('harrier.viewPick') === 'side' ? 'side' : 'chase'); scene.snapCamera();
    sound.begin(race); this.board(); this.pushTo(1);
    if (window.innerWidth < 760 || window.innerHeight < 520) $('#board', this.root).classList.add('hidden-sm');
    setText($('#sp-now', this.root), hintText(race));
  }
  get ready() { return this.state === 'marks' || this.state === 'set' || this.state === 'race'; }

  // --- the cards --------------------------------------------------------------------------
  /** @param {string} html */
  card(html) {
    let ov = $opt('.overlay', this.root);
    if (!ov) { ov = document.createElement('div'); ov.className = 'overlay'; this.root.appendChild(ov); }
    ov.innerHTML = html;
    const out = $opt('[data-o=quit]', ov); if (out && this.opts.over) out.textContent = 'Decide it for me';
    // (Enter or the space bar still held from the race isn't a press on the card)
    ov.onkeydown = (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); };
    return ov;
  }
  uncard() { $opt('.overlay', this.root)?.remove(); }
  sheet() {
    this.state = 'sheet';
    const ov = this.card(sheetHtml(this.race, this.meet, this.meet.o.way));
    ov.onclick = (e) => {
      const b = hit(e, 'button'), o = b?.dataset.o;
      if (b?.dataset.way) this.runBy(b.dataset.way === 'hold' ? 'hold' : 'tap', ov);
      else if (o === 'go') this.toBlocks();
      else if (o === 'quit') this.quit();
      else if (b) this.setting(b);
    };
    $opt('[data-o=go]', ov)?.focus({ preventScroll: true });
  }
  /** tap, or hold and let go: the same race, run the other way @param {import('../sim/sprint.js').Way} way @param {HTMLElement} ov */
  runBy(way, ov) {
    if (way === this.meet.o.way) return;
    store.set('harrier.sprintWay', way); this.meet.o.way = way;
    this.newRace();
    for (const x of $$('[data-way]', ov)) x.classList.toggle('on', x.dataset.way === way);
    $('#sp-keys', ov).innerHTML = sprintKeys(this.race);
  }
  newRace() {
    const ov = $opt('.overlay', this.root), cv = $('.race-cv', this.root);
    this.race = this.meet.race();
    this.root.innerHTML = sprintHtml(this.race, this.meet); $('.race-cv', this.root).replaceWith(cv);
    if (ov) this.root.append(ov);
    this.ch = -1; this.pops = 0; this.popAt = -9; this.overAt = -1; this.clock = 0;
    this.dressed();
  }
  /** the settings the sheets have @param {HTMLElement} b */
  setting(b) {
    const { front, camheight } = b.dataset;
    if (!front && !camheight) return;
    if (front) setView('front', front); else setView('camHeight', String(camheight));
    for (const x of $$(front ? '[data-front]' : '[data-camheight]', this.root)) x.classList.toggle('on', x === b);
  }
  toBlocks() {
    this.uncard(); /** @type {HTMLElement | null} */ (document.activeElement)?.blur();
    if (!this.warm) { this.state = 'load'; $('#race-load', this.root).hidden = false; return; }
    this.state = 'marks'; this.clock = 0; this.race.up = 0; this.race.presses.length = 0;
    this.say('On your marks', hintText(this.race));
  }
  /** @param {string} big @param {string} [small] */
  say(big, small = '') { $('#sp-say', this.root).innerHTML = big ? `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}` : ''; }
  pause = () => {
    if (this.state === 'sheet' || this.state === 'told' || this.state === 'false') return;
    this.paused = !this.paused;
    $('#h-pause', this.root).textContent = this.paused ? 'Play' : 'Pause';
    if (!this.paused) {
      this.uncard(); this.was = performance.now(); this.keyDown = false;
      if (this.state === 'set') this.toBlocks(); // (nobody waits on set for you: back to the marks)
      return;
    }
    const ov = this.card(sprintPause(this.race, this.meet));
    ov.onclick = (e) => {
      const b = hit(e, 'button'), o = b?.dataset.o;
      if (o === 'resume') this.pause();
      else if (o === 'sim') { this.paused = false; this.uncard(); this.simOut(); }
      else if (o === 'quit') this.quit();
      else if (b) this.setting(b);
    };
    $opt('[data-o=resume]', ov)?.focus({ preventScroll: true });
  };
  /** the rest of it run at once, your own part as a rival would */
  simOut() { this.race.auto(); runSprintOut(this.race); this.results(); }

  // --- the button -------------------------------------------------------------------------
  /** @param {boolean} down @param {number} at when it was, as events are stamped, ms */
  press(down, at) {
    const { race } = this;
    if (this.paused || !race.me) return;
    if (this.state === 'set' && down) { this.falseStart(); return; }
    if (this.state !== 'race') return;
    race.press(down, race.t + race.left + (at - this.was) / 1000);
  }
  /** @param {number} p how hard: 0 to 2 */
  pushTo(p) {
    const { race } = this;
    race.push = clamp(p, 0, 2);
    if (this.pushed === race.push && $opt('#sp-push .on', this.root)) return;
    this.pushed = race.push;
    for (const b of $$('#sp-push [data-push]', this.root)) b.classList.toggle('on', Number(b.dataset.push) === race.push);
  }
  falseStart() {
    this.state = 'false'; this.race.outAtGun();
    sound.shot(); setTimeout(() => sound.shot(), 230);
    this.say('False start'); setText($('#sp-now', this.root), 'You are out');
    setTimeout(() => { if (!this.gone && this.state === 'false') { runSprintOut(this.race); this.results(); } }, 1700);
  }
  listen() {
    const { root } = this;
    padsFor(() => this.ready && !this.paused && !!this.race.me);
    window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey); window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur); document.addEventListener('visibilitychange', this.onHide);
    root.onpointerdown = (e) => {
      const t = /** @type {Element} */ (e.target), b = /** @type {HTMLElement | null} */ (t.closest('[data-push]'));
      if (b) { this.pushTo(Number(b.dataset.push)); e.preventDefault(); return; } // (as it goes down: there isn't time for a click)
      if (t.closest('button, .overlay, .board, a, input') || e.button > 0) return;
      e.preventDefault(); this.press(true, e.timeStamp);
    };
    root.onpointerup = root.onpointercancel = (e) => { if (!(/** @type {Element} */ (e.target)).closest('button, .overlay')) this.press(false, e.timeStamp); };
    root.oncontextmenu = (e) => { if (this.ready) e.preventDefault(); };
    root.onclick = (e) => {
      const b = hit(e, 'button');
      if (b?.id === 'h-view') this.flipView(); else if (b?.id === 'h-pause') this.pause(); else if (b?.id === 'h-board') $('#board', root).classList.toggle('hidden-sm');
      b?.blur(); // (or the space bar would press it again)
    };
  }
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const down = e.type === 'keydown', { code } = e;
    if ($opt('.overlay', this.root)) { if (down && !e.repeat && code === 'KeyP' && this.paused) this.pause(); return; }
    if (code === 'Space' || code === 'Enter' || code === 'KeyJ') {
      e.preventDefault();
      if (down === this.keyDown) return;
      this.keyDown = down; this.press(down, e.timeStamp);
    } else if (!down) { /* only the button is let go of */ }
    else if (code === 'ArrowUp' || code === 'KeyW') { e.preventDefault(); this.pushTo(this.race.push + 1); }
    else if (code === 'ArrowDown' || code === 'KeyS') { e.preventDefault(); this.pushTo(this.race.push - 1); }
    else if (code === 'KeyV' && !e.repeat) this.flipView();
    else if ((code === 'KeyP' || code === 'Escape') && !e.repeat) this.pause();
  };
  onBlur = () => { if (this.keyDown) { this.keyDown = false; this.press(false, performance.now()); } };
  onHide = () => { if (document.hidden && this.ready && !this.paused) this.pause(); };
  onResize = () => { this.scene.resize(); this.ch = -1; };
  pads() {
    const L = gamepads().filter((p) => p !== null);
    if (!L.length) return;
    const b = (/** @type {number} */ k) => L.some((p) => p.buttons.at(k)?.pressed), y = (/** @type {number} */ way) => L.some((p) => (p.axes.at(1) ?? 0) * way > 0.6);
    const now = { a: b(0) || b(1) || b(7), up: b(12) || y(-1), down: b(13) || y(1), view: b(8) }, { pad } = this;
    this.pad = now;
    if (now.a || now.up || now.down || now.view) padUsed();
    if ($opt('.overlay', this.root)) return;
    if (now.a !== !!pad.a) this.press(now.a, performance.now());
    if (now.up && !pad.up) this.pushTo(this.race.push + 1);
    if (now.down && !pad.down) this.pushTo(this.race.push - 1);
    if (now.view && !pad.view) this.flipView();
  }

  // --- the picture ------------------------------------------------------------------------
  /** @param {'side' | 'chase'} v @param {boolean} [pick] */
  showView(v, pick = false) {
    const { scene } = this;
    if (pick) { scene.turnTo(v); store.set('harrier.viewPick', v); } else { scene.turning = 0; scene.view = v; }
    const b = $('#h-view', this.root); b.textContent = v === 'chase' ? 'Side view' : 'Behind'; b.classList.toggle('on', v === 'chase');
  }
  flipView() { this.showView(this.scene.viewNext === 'chase' ? 'side' : 'chase', true); }
  /** @param {number} now */
  frame = (now) => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.frame);
    this.pads();
    const { race, scene } = this, dt = clamp((now - this.was) / 1000, 0, 0.05);
    if (!this.paused) { this.clock += dt; this.move(dt); }
    this.was = now;
    if (!this.warm) {
      const t0 = performance.now(), lim = this.state === 'sheet' ? 24 : 20;
      while (!(this.warm = scene.warmUp()) && performance.now() - t0 < lim);
      if (!this.warm) return;
      $('#race-load', this.root).hidden = true;
      if (this.state === 'load') this.toBlocks();
    }
    this.fit();
    if (!race.me) this.watch(dt);
    scene.frame(this.paused ? 0 : dt);
    this.root.classList.add('drawn');
    sound.update({ race, focus: scene.follow, P: race.player, paused: this.paused, view: scene.view, dt });
    this.hud();
  };
  /** @param {number} dt */
  move(dt) {
    const { race } = this;
    if (this.state === 'marks' && this.clock > MARKS) { this.state = 'set'; this.setAt = this.clock; this.gunAt = this.clock + HOLD[0] + Math.random() * HOLD[1]; this.say('Set'); }
    if (this.state === 'marks' || this.state === 'set' || this.state === 'false') { race.up = this.state === 'marks' ? 0 : clamp((this.clock - this.setAt) / 0.35, 0, 1); race.dress(0); }
    if (this.state === 'set' && this.clock >= this.gunAt) { this.state = 'race'; this.goAt = this.clock; this.say('Go!'); }
    if (this.state !== 'race') return;
    race.step(dt);
    const { me } = race;
    if (this.clock > (this.goAt ?? 0) + 0.9 && $('#sp-say', this.root).textContent) this.say('');
    if (me?.falseStart) { this.falseStart(); return; }
    if (this.overAt < 0 && (me ? me.time !== null || me.out : race.done)) this.overAt = this.clock;
    if (this.overAt >= 0 && this.clock > this.overAt + AFTER && (race.done || this.clock > this.overAt + LAST)) { runSprintOut(race); this.results(); }
  }
  /** nobody of yours in it: the one in front, for a while at a time @param {number} dt */
  watch(dt) { this.camT -= dt; if (this.camT > 0 || this.state !== 'race') return; this.camT = 2; const [a] = this.race.order; if (!a.done) this.scene.follow = a; }
  /** what lies over the foot of the picture */
  fit() {
    const el = $('#console', this.root);
    if (this.ch >= 0) return;
    this.ch = el.offsetHeight; this.scene.insetBottom = this.ch; this.scene.hideBottom = el.offsetWidth >= this.root.clientWidth - 1 ? this.ch : 0;
    document.documentElement.style.setProperty('--console-h', `${this.ch}px`);
  }

  // --- the words --------------------------------------------------------------------------
  hud() {
    const { race, root, scene } = this, { me } = race, t = this.clock;
    if (this.state === 'race') setText($('#h-clock', root), Math.max(0, me?.time ?? race.t).toFixed(2));
    this.tag();
    if (t - this.words < 0.1 && t >= this.words) return; // (the rest ten times a second)
    this.words = t;
    const f = scene.follow, of = f ? race.R[/** @type {any} */ (f).idx] : null;
    setText($('#h-rem', root), String(Math.max(0, Math.ceil(race.spec.D - (of?.m ?? 0)))));
    setText($('#c-place', root), this.state === 'race' && of && !of.out ? String(/** @type {any} */ (f).curPlace) : '–');
    if (me) {
      const long = race.S.long, v = clamp(long ? me.tank : (1 - me.ten) / 0.88, 0, 1), bar = $('#sp-tank i', root);
      bar.style.width = `${(v * 100).toFixed(1)}%`; $('#sp-tank', root).className = `tank${v < 0.5 ? ' low' : ''}${v < 0.25 ? ' empty' : ''}`;
      setText($('#sp-left', root), `${Math.round(v * 100)}%`);
      if (this.state === 'race') setText($('#sp-now', root), nowText(race) || (me.time === null ? '' : 'Home'));
    } else if (this.state === 'race' && f) setText($('#sp-now', root), shortName(/** @type {any} */ (f).ath));
    if ((this.boardT -= 0.1) <= 0 && this.state === 'race') { this.boardT = 0.3; this.board(); }
  }
  /** your tag, over your head: how the last press was; and, held, how near the red you are */
  tag() {
    const { race, root, scene } = this, { me } = race, r = race.player, pop = $('#sp-pop', root), ride = $('#sp-ride', root);
    if (!me || !r) return;
    if (me.notes.length > this.pops) { this.pops = me.notes.length; const [w, c] = toldOf(me.notes[this.pops - 1]); pop.textContent = w; pop.style.color = c; this.popAt = this.clock; sound.tick(me.notes[this.pops - 1].g); }
    const told = this.clock - this.popAt < 0.7, side = scene.view === 'side', on = this.state !== 'told' && this.state !== 'sheet' && (told || (side && this.state !== 'race'));
    if (pop.hidden === on) pop.hidden = !on;
    const x = clamp(r._sx ?? 0, 60, scene.W - 60), y = clamp((r._sy ?? 100) - 8, 96, scene.H);
    if (on) { if (!told) { setText(pop, 'You'); pop.style.color = '#fff'; } pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 4)}px) translate(-50%, -100%)`; }
    const held = race.S.way === 'hold' && me.phase === 'run' && !(race.S.hurdles && !race.S.long) && this.state === 'race';
    if (ride.hidden === held) ride.hidden = !held;
    if (!held) return;
    ride.style.transform = `translate(${Math.round(clamp(x + (side ? 120 : 70), 10, scene.W - 40))}px, ${Math.round(clamp(y + 10, 90, scene.H - this.ch - 210))}px)`;
    const [red, fill, need] = /** @type {HTMLElement[]} */ ([...ride.children]);
    red.style.height = `${(1 - me.line / 1.12) * 100}%`; fill.style.height = `${(me.ten / 1.12) * 100}%`; fill.style.background = me.ten > me.line ? '#ff8a6b' : '#7de08a'; need.style.bottom = `${(me.line / 1.12) * 100}%`;
  }
  /** the lanes before the gun, then the race as it stands */
  board() {
    const { race, meet } = this, on = this.state === 'race', L = on ? race.order : [...race.runners].sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0));
    $('#board-rows', this.root).innerHTML = L.map((r, k) => {
      const i = race.ids[r.idx], e = meet.who[i], q = race.R[r.idx]; let g = secs(meet.best[i] ?? e.mark);
      if (on) { if (q.out) g = 'Out'; else g = q.time === null ? `Lane ${(r.lane ?? 0) + 1}` : secs(Math.ceil(q.time * 100 - 1e-6) / 100); }
      return `<div class="brow ${i === meet.me ? 'me' : ''}"><span class="p">${on ? k + 1 : (r.lane ?? 0) + 1}</span><span class="sw" style="background:${e.team.colors[0]}"></span><span class="nm">${esc(meet.relay ? e.team.name : shortName(r.ath))}<small>${esc(meet.relay ? '' : e.team.short)}</small></span><span class="g">${g}</span></div>`;
    }).join('');
  }

  // --- the end of it ----------------------------------------------------------------------
  results() {
    if (this.state === 'told') return;
    this.state = 'told'; this.say('');
    const { meet, race } = this, final = meet.final, told = raceLines(race), { rows, on } = meet.close(race), R = meet.rounds.at(-1), mine = rows.find((r) => r.i === meet.me);
    if (final || (meet.me !== null && !on)) { this.page(told, final ? null : { rows, name: 'Your heat' }); return; }
    // through to the final, or a heat watched
    const w = R?.groups.find((g) => g.rows === rows)?.wind, head = meet.me === null ? 'Heat over' : placeText(mine);
    const ov = this.card(`<div class="card sheetc sp-card"><div class="st-head"><h3>${esc(head)}</h3><p class="st-line">${meet.me === null ? '' : 'You are in the final. '}${windLine(w)}</p></div>
      <div class="st-body"><div>${rowsHtml(meet, rows, { through: R?.through })}</div><div>${told.length ? `<div class="st-sec"><h4>Your race</h4>${told.map((x) => `<p class="st-note">${esc(x)}</p>`).join('')}</div>` : ''}</div></div>
      <div class="st-foot"><button class="btn go" data-o="final">To the final</button><button class="btn ghost" data-o="leave">Leave the meet</button></div></div>`);
    ov.onclick = (e) => { const o = hit(e, '[data-o]')?.dataset.o; if (o === 'final') { this.uncard(); this.newRace(); this.sheet(); } else if (o === 'leave') this.page(told, { rows, name: 'Your heat' }); };
    $opt('[data-o=final]', ov)?.focus({ preventScroll: true });
  }
  /** the event over: its page @param {string[]} told @param {{ rows: import('../sim/meetEvent.js').Row[], name: string } | null} heat */
  page(told, heat) {
    const { app, meet, opts } = this;
    this.cleanup();
    if (opts.over) { opts.over(); return; }
    sprintResults(app, meet, { ...opts, told, heat });
  }
  quit() { const { meet } = this; if (meet.rounds.length && !meet.finished) { this.page([], null); return; } this.cleanup(); this.opts.onDone(); }
  cleanup() {
    const { root } = this;
    this.gone = true; live.view = null; cancelAnimationFrame(this.raf); sound.end(); padsFor(() => false);
    window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey); window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur); document.removeEventListener('visibilitychange', this.onHide);
    root.onpointerdown = root.onpointerup = root.onpointercancel = root.onclick = root.oncontextmenu = null;
    root.classList.remove('sp');
    const { scene } = this; setTimeout(() => scene.dispose(), 60);
  }
}
/** A meet's sprint on the screen. @param {App} app @param {SprintMeet} meet @param {SprintOpts} opts */
export const runSprint = (app, meet, opts) => new SprintView(app, meet, opts);
