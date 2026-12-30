// The race screen for a sprint, a hurdles race or a 4x100: on your marks, set, the gun, and two buttons to run with and one to time. The page around it is
// the other races' (raceScreen.js: the clock, the lanes on the board, the console, the start sheet and the pause), run at 1x only. The
// running itself is sim/sprintRace.js and the meet it is part of game/sprintMeet.js; the runners' own poses come with render/sprintDraw.js.

import { fullName } from '../sim/athlete.js';
import { loadCard } from './loadCard.js';
import { setBoard, turnBoard } from './raceBoard.js';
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
import { GO, LEFT, RIGHT } from '../sim/sprintMash.js';
import { gauge, hintText, placeText, raceLines, rowsHtml, secs, sheetHtml, sprintHtml, sprintPause, toldOf, windLine } from './sprintSheet.js';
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

/** the keys, and a controller's buttons, for each of the three @type {Record<string, number>} */
const KEYS = { KeyQ: LEFT, KeyA: LEFT, ArrowLeft: LEFT, KeyE: RIGHT, KeyD: RIGHT, ArrowRight: RIGHT, Space: GO, Enter: GO, ArrowUp: GO, KeyW: GO };
const PAD = /** @type {[number, number[]][]} */ ([[LEFT, [4, 6, 14]], [RIGHT, [5, 7, 15]], [GO, [0, 1]]]);

/** the one on the screen, for the checks in a browser @type {{ view: SprintView | null }} */
export const live = { view: null };

class SprintView {
  /** @param {App} app @param {SprintMeet} meet @param {SprintOpts} opts */
  constructor(app, meet, opts) {
    sprintPictures(); live.view = this;
    this.app = app; this.meet = meet; this.opts = opts; this.root = $('#scr-race');
    /** @type {State} */ this.state = 'sheet';
    this.paused = false; this.clock = 0; this.gunAt = 0; this.setAt = 0; this.overAt = -1; this.raf = 0; this.was = performance.now(); this.warm = false;
    this.pops = 0; this.popAt = -9; this.words = 0; this.boardT = 0; this.gone = false; this.ch = -1; this.camT = 0; this.warned = false;
    /** what holds each of the three down @type {Map<string, number>} */ this.held = new Map();
    /** what the controller had down @type {Record<string, boolean>} */ this.pad = {};
    meet.o.way = 'mash';
    /** @type {SprintRace} */ this.race = meet.race();
    this.root.innerHTML = sprintHtml(this.race, meet);
    const th = this.race.course.theme;
    this.root.style.setProperty('--load-sky', th?.sky?.[1] ?? '#24334a'); this.root.style.setProperty('--load-grass', th?.grass ?? '#3b5330');
    this.root.classList.remove('drawn'); this.root.classList.add('sp');
    const { me, course, div, spec } = this.race, who = me ? meet.who[meet.me ?? -1] : null;
    loadCard($('#race-load', this.root), { title: course.name, line: `${div.label}, ${spec.name}`, name: who && !meet.relay ? fullName(who.ath) : '', team: who?.team.name ?? '', track: course.id, out: '#h-pause' }, this.root);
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
    sound.begin(race); this.board(); gauge(this.root, race, false, 0);
    setBoard(this.root);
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
    const ov = this.card(sheetHtml(this.race, this.meet));
    ov.onclick = (e) => {
      const b = hit(e, 'button'), o = b?.dataset.o;
      if (o === 'go') this.toBlocks();
      else if (o === 'quit') this.quit();
      else if (b) this.setting(b);
    };
    $opt('[data-o=go]', ov)?.focus({ preventScroll: true });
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
    this.state = 'marks'; this.clock = 0; this.race.up = 0; this.race.presses.length = 0; this.held.clear();
    this.say('On your marks', hintText(this.race));
  }
  /** @param {string} big @param {string} [small] */
  say(big, small = '') { $('#sp-say', this.root).innerHTML = big ? `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}` : ''; }
  pause = () => {
    if (this.state === 'sheet' || this.state === 'told' || this.state === 'false') return;
    this.paused = !this.paused;
    $('#h-pause', this.root).textContent = this.paused ? 'Play' : 'Pause';
    if (!this.paused) {
      this.uncard(); this.was = performance.now(); this.held.clear();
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
  /** one of the three down or up @param {string} by what holds it @param {number} bit 0: let go of @param {number} at when it was, as events are stamped, ms */
  press(by, bit, at) {
    const { race, held } = this, was = this.bits;
    if (bit) held.set(by, bit); else if (!held.delete(by)) return;
    if (this.paused || !race.me) return;
    if (this.state === 'set' && bit) { this.falseStart(); return; }
    if (this.state !== 'race' || this.bits === was) return;
    race.press(this.bits, race.t + race.left + (at - this.was) / 1000);
  }
  /** all that is down */
  get bits() { let b = 0; for (const v of this.held.values()) b |= v; return b; }
  falseStart() {
    this.state = 'false';
    sound.shot(); setTimeout(() => sound.shot(), 230);
    // (the first is called back, once: with two buttons to tap it's easily done)
    if (!this.warned) { this.warned = true; this.say('False start', 'Everyone back. One more and you are out'); setTimeout(() => { if (!this.gone && this.state === 'false') { this.newRace(); this.toBlocks(); } }, 1700); return; }
    this.race.outAtGun(); this.say('False start', 'You are out');
    setTimeout(() => { if (!this.gone && this.state === 'false') { runSprintOut(this.race); this.results(); } }, 1700);
  }
  listen() {
    const { root } = this;
    padsFor(() => this.ready && !this.paused && !!this.race.me);
    window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.onKey); window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur); document.addEventListener('visibilitychange', this.onHide);
    root.onpointerdown = (e) => {
      if (/** @type {Element} */ (e.target).closest('button, .overlay, .board, a, input') || e.button > 0) return;
      const b = root.getBoundingClientRect(), side = e.clientX - b.left < b.width / 2 ? LEFT : RIGHT;
      e.preventDefault(); this.press(`p${e.pointerId}`, e.clientY - b.top < b.height / 2 ? GO : side, e.timeStamp);
    };
    root.onpointerup = root.onpointercancel = (e) => this.press(`p${e.pointerId}`, 0, e.timeStamp);
    root.oncontextmenu = (e) => { if (this.ready) e.preventDefault(); };
    root.onclick = (e) => {
      const b = hit(e, 'button');
      if (b?.id === 'h-view') this.flipView(); else if (b?.id === 'h-pause') this.pause(); else if (b?.id === 'h-board') turnBoard(root);
      b?.blur(); // (or the space bar would press it again)
    };
  }
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const down = e.type === 'keydown', { code } = e;
    if (!down && this.held.has(code)) { this.press(code, 0, e.timeStamp); return; }
    if ($opt('.overlay', this.root)) { if (down && !e.repeat && code === 'KeyP' && this.paused) this.pause(); return; }
    if (KEYS[code]) { e.preventDefault(); if (down && !e.repeat) this.press(code, KEYS[code], e.timeStamp); }
    else if (down && code === 'KeyV' && !e.repeat) this.flipView();
    else if (down && (code === 'KeyP' || code === 'Escape') && !e.repeat) this.pause();
  };
  onBlur = () => { for (const k of [...this.held.keys()]) this.press(k, 0, performance.now()); };
  onHide = () => { if (document.hidden && this.ready && !this.paused) this.pause(); };
  onResize = () => { this.scene.resize(); this.ch = -1; };
  pads() {
    const L = gamepads().filter((p) => p !== null);
    if (!L.length) return;
    const b = (/** @type {number} */ k) => L.some((p) => p.buttons.at(k)?.pressed), x = Math.sign(Math.round((L[0]?.axes.at(0) ?? 0) * 0.8)), { pad } = this;
    /** @type {Record<string, boolean>} */ const now = { view: b(8) };
    for (const [bit, all] of PAD) now[bit] = all.some(b) || (bit === LEFT && x < 0) || (bit === RIGHT && x > 0);
    this.pad = now;
    if (Object.values(now).some(Boolean)) padUsed();
    if ($opt('.overlay', this.root)) return;
    for (const [bit] of PAD) if (now[bit] !== !!pad[bit]) this.press(`g${bit}`, now[bit] ? bit : 0, performance.now());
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
    this.tag(); gauge(root, race, this.state === 'race', this.bits);
    if (t - this.words < 0.1 && t >= this.words) return; // (the rest ten times a second)
    this.words = t;
    const f = scene.follow, of = f ? race.R[/** @type {any} */ (f).idx] : null;
    setText($('#h-rem', root), String(Math.max(0, Math.ceil(race.spec.D - (of?.m ?? 0)))));
    setText($('#c-place', root), this.state === 'race' && of && !of.out ? String(/** @type {any} */ (f).curPlace) : '–');
    if ((this.boardT -= 0.1) <= 0 && this.state === 'race') { this.boardT = 0.3; this.board(); }
  }
  /** your tag, over your head: how the last press was */
  tag() {
    const { race, root, scene } = this, { me } = race, r = race.player, pop = $('#sp-pop', root);
    if (!me || !r) return;
    if (me.notes.length > this.pops) { this.pops = me.notes.length; const [w, c] = toldOf(me.notes[this.pops - 1]); pop.textContent = w; pop.style.color = c; this.popAt = this.clock; sound.tick(me.notes[this.pops - 1].g); }
    const told = this.clock - this.popAt < 0.7, side = scene.view === 'side', on = this.state !== 'told' && this.state !== 'sheet' && (told || (side && this.state !== 'race'));
    if (pop.hidden === on) pop.hidden = !on;
    const x = clamp(r._sx ?? 0, 60, scene.W - 60), y = clamp((r._sy ?? 100) - 8, 96, scene.H);
    if (on) { if (!told) { setText(pop, 'You'); pop.style.color = '#fff'; } pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 34)}px) translate(-50%, -100%)`; }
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
