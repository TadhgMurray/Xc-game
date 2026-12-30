// A sprint or a hurdles race at your meet, watched: on your marks, set, the gun and home, heat by heat for the ones yours are in. It has been
// run already (game/tfWatch.js), and everybody comes home in the time they ran.
import { loadCard } from './loadCard.js';
import { setBoard, turnBoard } from './raceBoard.js';
import { $, $$, $opt, hit } from './screenTypes.js';
import { clamp, esc, store } from '../util.js';
import { setText } from './patch.js';
import { shortName } from '../sim/athlete.js';
import { heatsOf, labelOf, peopleIn, raceOf } from '../game/tfWatch.js';
import { Scene } from '../render/scene.js';
import { sprintPictures } from '../render/sprintDraw.js';
import { sound } from '../audio.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../sim/sprintShow.js').SprintShow} SprintShow */
/** @typedef {import('../sim/types.js').Runner} Runner */

/** on the marks, and from set to the gun, s; how long after the last is home the times come up */
const MARKS = 2, HOLD = 1.6, AFTER = 1.6, SPEEDS = [0.5, 1, 2, 4];
const kept = { speed: 1 };
/** the one on the screen, for the checks in a browser @type {{ view: SprintWatch | null }} */
export const live = { view: null };
const secs = (/** @type {number} */ t) => (t < 60 ? t.toFixed(2) : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);
/** how a heat's wind reads @param {number | undefined} w */
const windText = (w) => (w === undefined ? '' : `Wind ${w > 0 ? '+' : ''}${w.toFixed(1)}`);

class SprintWatch {
  /** @param {App} app @param {import('../game/tfCoach.js').TfTeam} d @param {import('../game/career.js').Meet} meet @param {import('../game/tfMeets.js').Kept} k @param {() => void} onDone */
  constructor(app, d, meet, k, onDone) {
    sprintPictures(); live.view = this;
    this.d = d; this.meet = meet; this.k = k; this.onDone = onDone; this.root = $('#scr-race'); this.who = peopleIn(d, k); this.heats = heatsOf(k, this.who); this.no = 0;
    /** @type {'load' | 'marks' | 'set' | 'race' | 'told'} */ this.state = 'load';
    this.paused = false; this.clock = 0; this.homeAt = -1; this.was = performance.now(); this.warm = false; this.gone = false; this.words = 0; this.ch = -1; /** the board as it is drawn */ this.drawn = ''; this.off = new AbortController();
    app.show('race');
    this.race = this.make();
    this.root.classList.add('sp');
    this.scene = new Scene(/** @type {HTMLCanvasElement} */ ($('.race-cv', this.root)), { near: 1.55 });
    // (nobody is first before the gun)
    const { scene } = this, tags = scene.drawLabels; scene.drawLabels = (...a) => { if (this.state === 'race') tags.apply(scene, a); };
    this.listen(); this.dressed();
    this.raf = requestAnimationFrame(this.frame);
  }
  /** who a row is about: a runner, or a relay's team @param {import('../game/tfWatch.js').Seen} w */
  called(w) { return this.k.ev === '4x100' ? w.team.name : shortName(w.ath); }
  get heat() { return this.heats[this.no]; }
  /** the heat, and the page about it @returns {SprintShow} */
  make() {
    const race = raceOf(this.d, this.meet, this.k, this.who, this.heat), th = race.course.theme, old = $opt('.race-cv', this.root), keep = this.scene ? old : null;
    this.root.style.setProperty('--load-sky', th?.sky?.[1] ?? '#24334a'); this.root.style.setProperty('--load-grass', th?.grass ?? '#3b5330'); this.root.classList.remove('drawn');
    this.drawn = '';
    this.root.innerHTML = `<canvas class="race-cv"></canvas><div class="hud">
      <div class="hud-top"><div class="hud-where"><div class="c"><b>${esc(this.meet.name)}</b>&ensp;${esc(labelOf(this.k.ev))}</div><div class="s">${esc(this.heat.name)}</div><div class="n">${windText(this.heat.wind)}</div></div>
        <div class="timer"><div class="clock num" id="h-clock">0.00</div><div class="dist"><b id="h-rem">${race.spec.D}</b><span>m to go</span></div></div>
        <button class="iconbtn" id="h-view" title="Switch camera (V)">Side view</button><button class="iconbtn" id="h-board" title="Lanes">Lanes</button><button class="iconbtn" id="h-pause" title="Pause (P)">Pause</button>${sound.button()}</div>
      <div class="board" id="board"><div class="rows" id="board-rows"></div></div><div class="sp-say" id="sp-say" aria-live="polite"></div>
      <div class="console sp-console" id="console"><div class="pl-place"><b id="c-place">–</b><span>of ${race.runners.length}</span></div><div class="status"><div class="now" id="sp-now"></div></div>
        <div class="ctrls"><span class="speed">${SPEEDS.map((s) => `<button class="cbtn" data-sp="${s}">${s}×</button>`).join('')}</span></div></div>
      </div><div class="race-load" id="race-load"></div>`;
    if (!this.warm) loadCard($('#race-load', this.root), { title: race.course.name, line: `${this.meet.name}, ${labelOf(this.k.ev)}`, track: race.course.id, out: '#h-pause' }, this.root);
    if (keep) $('.race-cv', this.root).replaceWith(keep);
    setBoard(this.root);
    return race;
  }
  /** a heat on the screen */
  dressed() {
    const { scene, race } = this;
    scene.setRace(/** @type {any} */ (race)); scene.highlightTeam = this.d.team.id; scene.follow = this.ours();
    this.state = 'load'; this.warm = false; this.homeAt = -1; this.ch = -1; this.clock = 0; this.showView(store.get('harrier.viewPick') === 'side' ? 'side' : 'chase'); scene.snapCamera();
    sound.begin(race); this.board(); this.speeds();
  }
  /** the best of yours in it */
  ours() { const { race } = this, r = this.heat.rows.find((x) => this.who[x.i].own && race.ids.includes(x.i)); return race.runners[r ? race.ids.indexOf(r.i) : 0]; }
  speeds() { for (const b of $$('[data-sp]', this.root)) b.classList.toggle('on', Number(b.dataset.sp) === kept.speed); }
  /** @param {string} t */
  say(t) { setText($('#sp-say', this.root), t); }
  listen() {
    const { signal } = this.off;
    this.root.addEventListener('click', (e) => {
      const b = hit(e, 'button'), row = hit(e, '[data-run]'); sound.unlock();
      if (row) { this.scene.follow = this.race.runners[Number(row.dataset.run)]; this.board(); return; }
      if (b?.id === 'h-view') this.flip(); else if (b?.id === 'h-pause') this.pause(); else if (b?.id === 'h-board') turnBoard(this.root);
      else if (b?.dataset.sp) { kept.speed = Number(b.dataset.sp); this.speeds(); } else if (b?.dataset.o === 'next') this.nextHeat(); else if (b?.dataset.o === 'done') { this.close(); this.onDone(); } else if (b?.dataset.o === 'again') this.again();
    }, { signal });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyV') this.flip(); else if (e.code === 'KeyP' || e.code === 'Escape') this.pause(); else if (e.code === 'KeyM') sound.toggle();
    }, { signal });
    window.addEventListener('resize', () => { this.scene.resize(); this.ch = -1; }, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.paused) this.pause(); }, { signal });
  }
  pause() { if (this.state === 'told') return; this.paused = !this.paused; this.was = performance.now(); setText($('#h-pause', this.root), this.paused ? 'Play' : 'Pause'); }
  /** @param {'side' | 'chase'} v @param {boolean} [pick] */
  showView(v, pick = false) {
    const { scene } = this;
    if (pick) { scene.turnTo(v); store.set('harrier.viewPick', v); } else { scene.turning = 0; scene.view = v; }
    setText($('#h-view', this.root), v === 'chase' ? 'Side view' : 'Behind');
  }
  flip() { this.showView(this.scene.viewNext === 'chase' ? 'side' : 'chase', true); }
  /** @param {number} now */
  frame = (now) => {
    if (this.gone) return;
    this.raf = requestAnimationFrame(this.frame);
    const { race, scene } = this, dt = clamp((now - this.was) / 1000, 0, 0.05) * (this.state === 'race' ? kept.speed : 1); this.was = now;
    if (!this.warm) {
      const t0 = performance.now();
      while (!(this.warm = scene.warmUp()) && performance.now() - t0 < 20);
      if (!this.warm) return;
      $('#race-load', this.root).hidden = true; this.state = 'marks'; this.clock = 0; this.say('On your marks');
    }
    if (!this.paused) this.move(dt);
    this.fit(); scene.frame(this.paused ? 0 : dt); this.root.classList.add('drawn');
    sound.update({ race, focus: scene.follow, P: null, paused: this.paused, view: scene.view, dt }); this.hud();
  };
  /** @param {number} dt */
  move(dt) {
    const { race } = this; this.clock += dt;
    if (this.state === 'marks' && this.clock > MARKS) { this.state = 'set'; this.clock = 0; this.say('Set'); }
    if (this.state === 'marks' || this.state === 'set') { race.up = this.state === 'marks' ? 0 : clamp(this.clock / 0.35, 0, 1); race.dress(0); }
    if (this.state === 'set' && this.clock >= HOLD) { this.state = 'race'; this.clock = 0; this.say(''); }
    if (this.state !== 'race') return;
    race.step(dt);
    if (this.homeAt < 0 && race.done) this.homeAt = this.clock;
    if (this.homeAt >= 0) race.dress(dt);
    if (this.homeAt >= 0 && this.clock > this.homeAt + AFTER) this.tell();
  }
  /** what lies over the foot of the picture */
  fit() {
    if (this.ch >= 0) return;
    const el = $('#console', this.root); this.ch = el.offsetHeight; this.scene.insetBottom = this.ch; this.scene.hideBottom = el.offsetWidth >= this.root.clientWidth - 1 ? this.ch : 0;
    document.documentElement.style.setProperty('--console-h', `${this.ch}px`);
  }
  hud() {
    const { race, root, scene } = this, f = /** @type {Runner | null} */ (scene.follow), q = f ? race.R[f.idx] : null, now = performance.now();
    if (this.state === 'race') setText($('#h-clock', root), Math.max(0, race.finishers[0]?.time ?? race.t).toFixed(2));
    if (now - this.words < 100) return;
    this.words = now;
    setText($('#h-rem', root), String(Math.max(0, Math.ceil(race.spec.D - (q?.m ?? 0))))); setText($('#c-place', root), this.state === 'race' && f ? String(f.curPlace) : '–');
    if (f) setText($('#sp-now', root), `${shortName(f.ath)}${f.done ? `, ${secs(Number(f.time))}` : ''}`);
    if (this.state === 'race') this.board();
  }
  /** the lanes before the gun, then the race as it stands: press one to follow them */
  board() {
    const { race } = this, on = this.state === 'race', L = on ? race.order : [...race.runners].sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0));
    const html = L.map((r, i) => { const w = this.who[race.ids[r.idx]]; return `<button class="brow ${w.own ? 'me' : ''}${r === this.scene?.follow ? ' eye' : ''}" data-run="${r.idx}"><span class="p">${on ? i + 1 : (r.lane ?? 0) + 1}</span><span class="sw" style="background:${esc(w.team.colors[0])}"></span><span class="nm">${esc(this.called(w))}<small>${esc(w.team.short)}</small></span><span class="g">${r.done ? secs(Number(r.time)) : ''}</span></button>`; }).join('');
    const el = $('#board-rows', this.root); if (this.drawn !== html) { el.innerHTML = html; this.drawn = html; }
  }
  /** the times */
  tell() {
    this.state = 'told';
    const { heat, k } = this, more = this.no + 1 < this.heats.length, on = k.f.rounds.find((R) => R.groups.some((g) => g.rows === heat.rows))?.through ?? [], ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="card sheetc sp-card"><div class="st-head"><h3>${esc(labelOf(k.ev))}, ${esc(heat.name.toLowerCase())}</h3><p class="st-line">${windText(heat.wind)}</p></div>
      <div class="st-body" style="display:block"><table class="res sp-lanes"><tbody>${heat.rows.map((r) => { const w = this.who[r.i]; return `<tr class="${w.own ? 'me' : ''}"><td class="num">${r.place && r.time != null ? r.place : ''}</td><td>${esc(this.called(w))} <small class="muted">${esc(w.team.short)}</small></td><td class="r num">${r.time == null ? 'Out' : secs(r.time)}${on.includes(r.i) ? ' <span class="tag green">Through</span>' : ''}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="st-foot">${more ? `<button class="btn go" data-o="next">${esc(this.heats[this.no + 1].name)}</button>` : '<button class="btn go" data-o="done">Back to the meet</button>'}<button class="btn ghost" data-o="again">Watch it again</button>${more ? '<button class="btn ghost" data-o="done">Back to the meet</button>' : ''}</div></div>`;
    this.root.append(ov); $opt('.btn.go', ov)?.focus({ preventScroll: true });
  }
  nextHeat() { this.no++; this.again(); }
  again() { $opt('.overlay', this.root)?.remove(); this.drawn = ''; this.race = this.make(); this.dressed(); }
  close() {
    this.gone = true; live.view = null; cancelAnimationFrame(this.raf ?? 0); this.off.abort(); sound.end(); this.root.classList.remove('sp'); const { scene } = this; setTimeout(() => scene.dispose(), 60);
  }
}
/** @param {App} app @param {import('../game/tfCoach.js').TfTeam} d @param {import('../game/career.js').Meet} meet @param {import('../game/tfMeets.js').Kept} k @param {() => void} onDone */
export const watchSprint = (app, d, meet, k, onDone) => new SprintWatch(app, d, meet, k, onDone);
