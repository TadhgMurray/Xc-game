// A jump or a throw at your meet, watched from the infield try by try: your own athletes, or everybody. It has been worked out already
// (game/tfWatch.js), and the pictures (js/field) show each try as it was.
import { esc, ordinal } from '../util.js';
import { sound } from '../audio.js';
import { fullName, shortName } from '../sim/athlete.js';
import { RNG } from '../util.js';
import { markOf } from '../data/marks.js';
import { againOf, groundOf, labelOf, peopleIn } from '../game/tfWatch.js';
import { bake } from '../field/bake.js';
import { Ground, Stage } from '../field/stage.js';
import { boardTo, dress } from '../field/dress.js';
import { High, Vault } from '../field/over.js';
import { landsIn, madeIn, Ring, Spear } from '../field/ring.js';
import { Long, Triple } from '../field/runway.js';
import { Noise } from '../field/noise.js';
import { planOf, runOn } from '../field/again.js';
import { keyOf, say } from '../field/base.js';
import { kitFor } from '../render/runner.js';
import { $, $$, $opt, hit } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../field/act.js').Act} Act */
/** @typedef {import('../field/base.js').FieldKey} FieldKey */
/** @typedef {import('../field/bake.js').View} View */
/** @typedef {import('../game/tfWatch.js').Seen} Seen */
/** @typedef {import('../sim/meetEvent.js').Finished} Finished */
/** @typedef {NonNullable<ReturnType<import('../sim/meetEvent.js').FieldEvent['work']>>} Taken */

/** @type {Record<FieldKey, new (o: import('../field/act.js').Try) => Act>} */
const ACTS = { long: Long, triple: Triple, high: High, vault: Vault, shot: Ring, discus: Ring, hammer: Ring, weight: Ring, javelin: Spear };
const SPEEDS = [1, 2, 4];
/** which pictures an event needs @param {FieldKey} ev @param {number} M @returns {View[]} */
function viewsFor(ev, M) {
  if (ev === 'long' || ev === 'triple') return ['side'];
  if (ev === 'high' || ev === 'vault') return [ev];
  const from = madeIn(ev);
  return from === 'put' ? ['put'] : [from, landsIn(M)];
}
/** a color as the figure takes it, from one that may be rgb() @param {string} c */
const hex = (c) => (c.startsWith('#') ? c : `#${(c.match(/\d+/g)?.slice(0, 3) ?? ['26', '31', '48']).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`);
/** speed and whose tries, kept for the next event */
const kept = { speed: 1, all: false };
/** the one on the screen, for the checks in a browser @type {{ view: FieldWatch | null }} */
export const live = { view: null };

class FieldWatch {
  /** @param {App} app @param {import('../game/tfCoach.js').TfTeam} d @param {import('../game/career.js').Meet} meet @param {import('../game/tfMeets.js').Kept} k @param {() => void} onDone */
  constructor(app, d, meet, k, onDone) {
    live.view = this; this.onDone = onDone; this.tier = d.tier; this.k = k; this.key = /** @type {FieldKey} */ (keyOf(k.ev)); this.who = peopleIn(d, k); this.F = againOf(k); this.course = groundOf(meet); this.rnd = new RNG(k.setup.seed >>> 0);
    this.noise = new Noise(); this.noise.beat = this.noise.miss = () => {};
    /** @type {Act | null} */ this.act = null; /** @type {import('../field/again.js').Plan | null} */ this.plan = null; /** @type {(() => void) | null} */ this.next = null;
    this.wait = 0; this.paused = false; this.gone = false; this.last = performance.now(); this.told = false;
    const usual = this.F.can.map((c) => c.normal / 1000).sort((a, b) => a - b); /** about what this field does, m */ this.M = usual[usual.length >> 1];
    app.show('race'); this.root = $('#scr-race');
    this.root.innerHTML = `<div class="fld"><canvas id="f-stage"></canvas><div class="fld-bar"><b>${esc(labelOf(k.ev))}</b><span class="speed">${SPEEDS.map((s) => `<button class="cbtn" data-sp="${s}">${s}×</button>`).join('')}</span><button class="cbtn" id="f-all" title="Whose tries are shown"></button>${sound.button()}<button class="cbtn" id="f-pause" title="Pause (P)">Pause</button></div>
      <div class="fld-now" id="f-now" hidden></div><div class="fld-over" id="f-card" hidden></div></div>`;
    this.S = new Stage(/** @type {HTMLCanvasElement} */ ($('#f-stage'))); this.card = $('#f-card'); this.now = $('#f-now'); this.off = new AbortController(); this.buttons(); this.listen();
    const go = (/** @type {number} */ t) => { if (this.gone) return; this.raf = requestAnimationFrame(go); this.frame(t); };
    this.raf = requestAnimationFrame(go);
    void this.start();
  }
  buttons() {
    for (const b of $$('[data-sp]', this.root)) b.classList.toggle('on', Number(b.dataset.sp) === kept.speed);
    $('#f-all').textContent = kept.all ? 'Everybody' : 'Ours only'; $('#f-all').classList.toggle('on', kept.all); $('#f-pause').textContent = this.paused ? 'Play' : 'Pause';
  }
  listen() {
    const { signal } = this.off;
    this.root.addEventListener('click', (e) => {
      const b = hit(e, 'button'); sound.unlock(); this.noise.wake();
      if (b?.dataset.sp) kept.speed = Number(b.dataset.sp); else if (b?.id === 'f-all') kept.all = !kept.all; else if (b?.id === 'f-pause') this.pause();
      else if (b?.dataset.o === 'next') this.onward(); else if (b?.dataset.o === 'end') this.toEnd(); else if (b?.dataset.o === 'done') { this.close(); this.onDone(); return; } else return;
      this.buttons();
    }, { signal });
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyP' || e.code === 'Escape') { this.pause(); this.buttons(); }
      else if (e.code === 'KeyM') sound.toggle();
      else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (this.next) this.onward(); }
    }, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.paused) { this.pause(); this.buttons(); } }, { signal });
  }
  pause() { this.paused = !this.paused; this.last = performance.now(); }
  async start() {
    this.say('Getting the field ready…');
    /** @type {Partial<Record<View, Ground>>} */ const gs = {};
    for (const v of viewsFor(this.key, this.M)) { const g = new Ground(v, await bake(v, this.course)); dress(g, this.key, { far: this.M, board: this.key === 'triple' ? boardTo(this.M) : 2 }); gs[v] = g; }
    if (this.gone) return;
    this.S.gs = gs; this.last = performance.now(); this.go();
  }
  /** @param {string} html */
  say(html) { this.now.innerHTML = html; this.now.hidden = !html; }
  /** on to the next try there is to see: the others are taken on the way */
  go() {
    const { F } = this; this.next = null;
    for (let n = 0; n < 4000; n++) {
      const before = F.result(), t = F.work();
      if (!t) { this.end(); return; }
      const word = typeof t.outcome === 'string' ? t.outcome : t.outcome.k;
      if ((this.who[t.i].own || kept.all) && (word === 'o' || word === 'x')) { this.show(t, before); return; }
    }
  }
  /** @param {Taken} t @param {Finished} before how it stood */
  show(t, before) {
    const { F, key, k } = this, p = this.who[t.i], good = (typeof t.outcome === 'string' ? t.outcome : t.outcome.k) === 'o', mm = typeof t.outcome === 'string' ? t.height ?? 0 : t.outcome.mark ?? 0, M = Math.max(0.5, F.can[t.i].normal / 1000), throws = key !== 'long' && key !== 'triple' && !F.vertical;
    const had = before.rows.find((r) => r.i === t.i), lead = before.rows.find((r) => r.place === 1), kit = kitFor(p.team), { look } = p.ath, tall = Number(/** @type {{ height?: number }} */ (look).height);
    const me = /** @type {import('../field/act.js').Doer} */ (/** @type {unknown} */ ({ look: { skin: look.skin, hair: look.hair, hairStyle: look.hairStyle, shoe: look.shoe }, kit: { primary: kit.primary, secondary: kit.secondary, shorts: hex(kit.shorts) }, h: tall > 1.4 && tall < 2.3 ? tall : p.ath.sex === 'F' ? 1.74 : 1.84, M: throws ? this.M : M }));
    const wind = t.wind ?? 0, best = (/** @type {typeof had} */ r) => (r?.mark ?? 0) / 1000;
    const marks = F.vertical ? [] : [...(lead?.mark && lead.i !== t.i ? [{ v: best(lead), col: '#4d8cff', text: `1st ${say(k.ev, lead.mark, this.tier)}` }] : []), ...(had?.mark ? [{ v: best(had), col: '#ffd23f', text: `Best ${say(k.ev, had.mark, this.tier)}` }] : [])];
    this.plan = planOf(key, { good, mark: mm / 1000 }, { M, wind, rnd: () => this.rnd.next() });
    for (const g of Object.values(this.S.gs)) g?.reset();
    this.act = new ACTS[key]({ ev: key, me, push: 1, form: 1, noise: this.noise, marks, wind, tier: this.tier, again: this.plan, board: key === 'triple' ? boardTo(this.M) : undefined, ...(F.vertical ? { bar: (t.height ?? 0) / 1000 } : {}) });
    if (this.act instanceof Spear) this.act.dir = this.plan.dir;
    this.card.hidden = true; this.told = false; this.taken = t;
    const last = had?.mark ? `Best ${esc(say(k.ev, had.mark, this.tier))}` : '', ord = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][t.try] ?? '';
    this.say(`<b>${esc(fullName(p.ath))}</b><span>${esc(p.team.name)}</span><span>${F.vertical ? `${ord} try at ${esc(say(k.ev, t.height, this.tier))}` : `${ord} try`}</span>${last ? `<span>${last}</span>` : ''}`);
  }
  /** @param {number} t */
  frame(t) {
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000)) * kept.speed, { act, plan } = this; this.last = t;
    if (!act || !plan) return;
    if (!this.paused) this.move(act, plan, dt);
    this.S.fit(); act.draw(this.S); this.S.end(); this.big(act);
  }
  /** @param {Act} act @param {import('../field/again.js').Plan} plan @param {number} dt */
  move(act, plan, dt) {
    if (!act.over) { runOn(act, plan, dt); this.S.tick(dt); if (act.over) this.after(); return; }
    if (this.next && (this.wait -= dt) <= 0) this.onward();
  }
  /** what it came to, over the picture @param {Act} act */
  big(act) {
    const r = act.result, { S } = this; if (act.over || (r === null && act.inset === null)) return;
    S.x.setTransform(S.u, 0, 0, S.u, 0, 0); act.inset?.(S); if (!r) return;
    const bad = r.foul !== null || r.clear === false; let t = r.foul ?? say(this.k.ev, Math.round(r.mark * 1000), this.tier); if (r.clear !== undefined) t = r.clear ? 'Clear' : 'Miss';
    S.x.textAlign = 'center'; S.text(t, S.Wu / 2, S.tall ? 235 : 210, t.length > 12 ? 90 : 130, bad ? '#ff9b87' : '#fffbef');
  }
  onward() { if (this.next) { const f = this.next; this.next = null; this.paused = false; f(); this.buttons(); } }
  /** between tries: how it stands */
  after() {
    const f = this.F.result(), t = /** @type {Taken} */ (this.taken), p = this.who[t.i], r = f.rows.find((x) => x.i === t.i), at = r?.place && r.mark ? `${ordinal(r.place)} with ${esc(say(this.k.ev, r.mark, this.tier))}` : 'No mark yet';
    this.say(''); this.table(`<h2>${esc(shortName(p.ath))}</h2><p>${at}</p>`, f, '<button class="btn go" data-o="next">Next try</button><button class="btn dark" data-o="end">To the end</button>', t.i);
    this.wait = 3.2 * kept.speed; this.next = () => this.go();
  }
  toEnd() { while (this.F.work()); this.end(); }
  end() {
    this.next = null; const f = this.F.result(), won = f.rows[0];
    this.say(''); this.table(`<h2>Final</h2><p>${won?.mark ? `${esc(fullName(this.who[won.i].ath))} wins with ${esc(say(this.k.ev, won.mark, this.tier))}.` : ''}</p>`, f, '<button class="btn go" data-o="done">Back to the meet</button>');
    if (!this.act) this.now.hidden = true;
  }
  /** @param {string} head @param {Finished} f @param {string} btns @param {number} [who] */
  table(head, f, btns, who = -1) {
    const L = f.rows.filter((r, i) => i < 6 || this.who[r.i].own).slice(0, 10);
    this.card.innerHTML = `<div class="fld-card"><div class="fld-l">${head}<div class="btn-row">${btns}</div></div><ol class="fld-board">${L.map((r) => { const w = this.who[r.i]; return `<li class="${w.own ? 'you' : ''}${r.i === who ? ' cur' : ''}"><b>${r.place ?? ''}</b><span>${esc(shortName(w.ath))}</span><i>${esc(w.team.short)}</i><em>${esc(say(f.ev, markOf(f.ev, r), this.tier) || '–')}</em></li>`; }).join('')}</ol></div>`;
    this.card.hidden = false; $opt('.btn.go', this.card)?.focus({ preventScroll: true });
  }
  close() { this.gone = true; live.view = null; cancelAnimationFrame(this.raf ?? 0); this.off.abort(); this.noise.end(); this.S.gs = {}; }
}
/** @param {App} app @param {import('../game/tfCoach.js').TfTeam} d @param {import('../game/career.js').Meet} meet @param {import('../game/tfMeets.js').Kept} k @param {() => void} onDone */
export const watchField = (app, d, meet, k, onDone) => new FieldWatch(app, d, meet, k, onDone);
