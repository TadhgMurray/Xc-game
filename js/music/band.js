// Harrier's new music (data/sound/, made by tools/sound/music/band.py from single notes of real instruments, all public domain). Each song
// has a menu's part, a race's, the last 400's and an ending for the line. The race's is put together as it goes, eight bars at a time, from
// backings and the tunes that fit over any of them, so a long race has its quiet stretches and its big ones and never the same few again
// and again; each is fetched as it's needed. In a race it comes in just after the gun and every change falls on a bar; past the line the ending plays, a rest, and then the menu's part, low. It stands in for soundtrack.js.
import { decode } from '../raceReal.js';

/** whether it's on (off, soundtrack.js plays), and the songs in the order they come: Chase first and every other time */
export const BAND = { on: true, songs: ['chase', 'drumline', 'chase', 'backroads', 'chase', 'night', 'chase', 'bus', 'chase', 'light'] };
/** @type {Record<string, string>} */ export const NAMES = { chase: 'Chase', drumline: 'Drumline', night: 'Night Run', backroads: 'Back Roads', bus: 'School Bus', light: 'First Light' };
/** @typedef {'menu' | 'race' | 'last' | 'end'} Part */
/** @typedef {{ back: string, tune: string }} Eight eight bars of a race: what's under, and the tune over it ('' for none) */
/** how full the eights are, one after another, and round again: q quiet, m middling, f full, x a change of chords, in two halves */
const WAVE = ['m', 'm', 'f', 'q', 'm', 'f', 'f', 'q', 'm', 'x1', 'x2', 'f', 'm', 'q', 'f'], TUNES = ['t1', 't2', 't3', 't4', 't5', 't6'], EIGHT = 8;
/** what comes next: the other of the two backings that full, and the tune that has gone longest without it, never the one just heard; now
 * and then none @param {Eight[]} had this race's so far @returns {Eight} */
export function nextEight(had) {
  const n = had.length, w = WAVE[n % WAVE.length]; if (w[0] === 'x') return { back: w, tune: '' };
  const of = had.filter((e) => e.back[0] === w), back = !of.length ? w + (Math.random() < 0.5 ? 1 : 2) : w + (of[of.length - 1].back[1] === '1' ? 2 : 1); if (n % 5 === 0) return { back, tune: '' };
  const late = had.slice(-2).map((e) => e.tune), when = (/** @type {string} */ t) => had.findLastIndex((e) => e.back === back && e.tune === t), since = (/** @type {string} */ t) => had.findLastIndex((e) => e.tune === t);
  const T = TUNES.filter((t) => !late.includes(t)).map((t) => ({ t, k: when(t) * 100 + since(t) + Math.random() })); T.sort((a, b) => a.k - b.k); return { back, tune: n === 1 ? 't1' : T[0].t };
}
/** how loud it is with the race's own sound over it, and by itself */
export const BESIDE = { race: 0.32, fast: 0.46, alone: 0.62 };

/** @type {Promise<Record<string, Record<string, number>>> | null} how long a bar is */ let bars = null;
/** @type {Map<string, AudioBuffer | null>} */ const parts = new Map();
/** an eight as it was fetched, small: unpacked again each time it comes back @type {Map<string, ArrayBuffer>} */ const packed = new Map();
const at = (/** @type {string} */ f) => new URL(`data/sound/${f}`, document.baseURI).href;

export class Band {
  /** @param {AudioContext} ac @param {AudioNode} dest */
  constructor(ac, dest) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    /** @type {import('./soundtrack.js').Scene} */ this.scene = 'menu'; this.n = 0; this.song = BAND.songs[0]; this.vol = 0.5; this.playing = false; this.level = 0; this.beside = false; this.low = 1; this.fast = false;
    /** @type {(() => void) | null} */ this.onSong = null; /** @type {Record<string, number> | null} */ this.bar = null;
    /** what's playing, and what rings on after it @type {{ part: Part, s: AudioBufferSourceNode, over?: AudioBufferSourceNode, g: GainNode, begun: number, due: number } | null} */ this.now = null;
    /** this race's eights, the last of them the one to come @type {Eight[]} */ this.had = [];
    /** the one song that's been picked, over and over; none: all of them in turn */ this.pick = ''; this.raced = false; this.rest = 0; this.held = 0; this.rounds = 0;  /** @type {ReturnType<typeof setInterval> | null} */ this.timer = null;
  }
  get name() { return NAMES[this.song] ?? this.song; }
  /** a part of this song, or a piece of its race, if it's in; asked for if not @param {string} k */
  part(k) {
    const n = `${this.song}-${k}`, b = parts.get(n); if (b) { if (!this.bar) void bars?.then((B) => { if (this.song === n.split('-')[0]) this.bar = B[this.song]; }); return b; }
    if (b === undefined) {
      parts.set(n, null); bars ??= fetch(at('bars.json')).then((r) => r.json()); const song = this.song;
      const kept = packed.get(n), got = kept ? Promise.resolve(kept) : fetch(at(`${n}.mp3`)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); });
      Promise.all([bars, got.then((x) => { if (k[1] >= '0' && k[1] <= '9') { packed.set(n, x); x = x.slice(0); } return decode(x, k[0] === 't' ? 1 : 2); })])
        .then(([B, x]) => { if (this.song === song) this.bar = B[song]; parts.set(n, x); }, () => { bars = null; setTimeout(() => parts.delete(n), 15000); }); // (tried again after a while)
    }
    return null;
  }
  /** what isn't wanted any more: a minute of it is some 20 megabytes once it's unpacked */
  tidy() { for (const k of [...packed.keys()]) if (!k.startsWith(`${this.song}-`) || this.scene !== 'race') packed.delete(k); for (const k of [...parts.keys()]) if (parts.get(k) && (!k.startsWith(`${this.song}-`) || (this.scene === 'race' ? k.endsWith('-menu') || (/\d$/.test(k) && !this.had.slice(-2).some((e) => k === `${this.song}-${e.back}` || k === `${this.song}-${e.tune}`)) : this.scene === 'menu' && !k.endsWith('-menu')))) parts.delete(k); }
  loud() { const v = this.vol * 2 * (this.beside ? (this.fast ? BESIDE.fast : BESIDE.race) : BESIDE.alone) * this.low; this.out.gain.setTargetAtTime(this.playing ? v : 0, this.ac.currentTime, this.playing ? 0.12 : 0.15); }
  /** @param {number} v 0..1 */
  setVolume(v) { this.vol = v; this.loud(); }
  play() { if (this.playing) return; this.playing = true; this.loud(); this.timer = setInterval(() => this.pump(), 200); this.pump(); }
  pause() { if (!this.playing) return; this.playing = false; this.loud(); if (this.timer) clearInterval(this.timer); this.timer = null; this.stop(); }
  stop(tc = 0.12) { const o = this.now; this.now = null; if (!o) return; const t = this.ac.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, tc); for (const s of [o.s, o.over]) try { s?.stop(t + tc * 8); } catch { /* ignore */ } }
  /** the next song @param {import('./soundtrack.js').Scene} [scene] */
  newSong(scene = this.scene) { this.scene = scene; this.turn(); this.stop(); this.tidy(); this.onSong?.(); this.pump(); }
  /** on to the next, or to the one picked */
  turn() { if (this.pick) this.song = this.pick; else { this.n = (this.n + 1) % BAND.songs.length; this.song = BAND.songs[this.n]; } this.bar = null; this.rounds = 0; this.had = []; void bars?.then((B) => { this.bar = B[this.song]; }); }
  /** one song, or all of them in turn ('') @param {string} id */
  choose(id) { this.pick = NAMES[id] ? id : ''; if (!this.pick) { if (BAND.songs[this.n] !== this.song) this.n = Math.max(0, BAND.songs.indexOf(this.song)); } else if (this.pick !== this.song) this.newSong(); this.onSong?.(); }
  /** @param {import('./soundtrack.js').Scene} scene @param {number} _level */
  setScene(scene, _level) {
    if (scene === this.scene) return; const was = this.scene; this.scene = scene; this.rounds = 0;
    if (scene === 'race') { this.stop(0.35); this.held = 0; this.had = []; if (this.raced && !this.pick) { this.turn(); this.onSong?.(); } this.raced = true; } // (each race its own song)
     else if (was === 'race' || (was === 'results' && this.now?.part === 'end')) { if (this.now?.part !== 'end') this.stop(0.25); this.rest = this.ac.currentTime + 1.2; }
    this.low = 1; this.fast = false; if (scene === 'menu') this.beside = false; this.loud(); this.tidy(); this.pump();
  }
  /** (the race itself says what plays: race) @param {number} _v */
  intensity(_v) {}
  /** (it leaves room for the gun, and has its own ending for the line) @param {number} [_s] */
  duck(_s) {}
  /** a part from a bar of it, at a time @param {Part} k @param {number} t @param {number} [bar] @param {boolean} [ring] the one before rings on: it's the same again */
  start(k, t, bar = 0, ring = false) {
    const b = this.part(k); if (!b || !this.bar) return false; const L = this.bar[k === 'end' ? 'last' : k], s = this.ac.createBufferSource(), g = this.ac.createGain(), o = this.now; s.buffer = b; s.connect(g); g.connect(this.out); s.onended = () => g.disconnect();
    t = Math.max(t, this.ac.currentTime + 0.01); if (bar) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02); }
    if (o && !ring) { o.g.gain.setTargetAtTime(0, t, 0.05); for (const x of [o.s, o.over]) try { x?.stop(t + 0.5); } catch { /* ignore */ } }
    s.start(t, bar * L); this.now = { part: k, s, g, begun: t - bar * L, due: t + (Math.round((b.duration - 4) / L) - bar) * L }; return true;
  }
  /** the next eight bars' files */
  ask() { if (!this.had.length) this.had.push(nextEight(this.had)); const e = this.had[this.had.length - 1]; return { e, b: this.part(e.back), u: e.tune ? this.part(e.tune) : null }; }
  /** the next eight bars of the race, once they're in @param {number} t @param {boolean} [ring] */
  eight(t, ring = false) {
    const { e, b, u } = this.ask(); if (!b || !this.bar || (e.tune && !u)) return false;
    const L = this.bar.race, g = this.ac.createGain(), o = this.now, S = [b, u].flatMap((x) => { if (!x) return []; const s = this.ac.createBufferSource(); s.buffer = x; s.connect(g); return [s]; }); g.connect(this.out); S[0].onended = () => g.disconnect();
    t = Math.max(t, this.ac.currentTime + 0.01); if (o && !ring) o.g.gain.setTargetAtTime(0, t, 0.05); for (const s of S) s.start(t);
    this.now = { part: 'race', s: S[0], over: S[1], g, begun: t, due: t + EIGHT * L }; this.had.push(nextEight(this.had)); this.tidy(); return true;
  }
  /** keep it going: looked at a few times a second, a second and a half ahead, as a tab put away is looked at but once a second */
  pump() {
    const t = this.ac.currentTime, o = this.now; if (!this.playing) return;
    if (this.ac.state !== 'running' || document.readyState === 'loading' || document.readyState === 'interactive') return; // (nothing's fetched for a page that hasn't been pressed, or isn't all there yet)
    if (this.scene === 'race') {
      if (o?.part === 'race') this.ask(); // (what's next, well ahead)
      if (o && o.due < t + 1.5) { if (o.due < t - 0.05) this.now = null; else if (o.part === 'race') this.eight(o.due, true); else if (o.part === 'last') this.start('last', o.due, this.again(), true); }
      return;
    }
    if (o?.part === 'end') { if (t < o.due + 7) return; this.now = null; }
    if (t < this.rest) return;
    if (o?.part !== 'menu') { this.start('menu', t + 0.05); return; }
    // the menu's part twice, then the next song's, after its last notes
    if (o.due < t + 1.5) { if (o.due < t - 0.05) this.now = null; else if (++this.rounds % 2 === 0 && !this.pick) { const was = o; this.now = null; this.rest = was.due + 3; this.turn(); this.tidy(); this.part('menu'); this.onSong?.(); } else this.start('menu', o.due, 0, true); }
  }
  /** the last 400's part taken up again near its top, for whoever is still out there: which bar */
  again() { const b = parts.get(`${this.song}-last`); return b && this.bar ? Math.max(0, Math.round((b.duration - 4) / this.bar.last) - 16) : 0; }
  /** a race's frame @param {import('../sim/race.js').Race} race @param {import('../sim/race.js').Race['runners'][number]} r who it follows @param {{ paused: boolean, speed: number, beside: boolean }} o beside: the race's own sound is heard too */
  race(race, r, { paused, speed, beside }) {
    const low = paused ? 0.3 : 1, fast = speed >= 3; if (beside !== this.beside || low !== this.low || fast !== this.fast) { this.fast = fast; this.beside = beside; this.low = low; this.loud(); }
    if (!this.playing || ++this.held < 30) return; // (its files wait till the race is drawing)
    const t = this.ac.currentTime, toGo = race.D - r.s, o = this.now, b = (o?.part === 'last' || toGo < Math.max(1200, 250 * speed)) && (this.had.length || toGo < 400) ? this.part('last') : null; if (b) this.part('end');
    if (!o) this.ask();
    if (this.ac.state !== 'running' || race.t <= 0 || paused || !this.bar) return;
    if (r.done) { if (this.scene === 'results') return; const q = this.bar.last / 4; if (!o || this.start('end', o.begun + Math.ceil((t + 0.02 - o.begun) / q) * q)) this.scene = 'results'; if (!o && !this.start('end', t + 0.05)) this.stop(); return; }
    if (this.scene !== 'race') { this.scene = 'race'; this.stop(); }
    const near = toGo < 400 && speed < 8; // (sped up, the last 400 is over before a bar is)
    if (!this.now) { if (near && b) this.start('last', t + 0.05, Math.min(this.again(), Math.floor((400 - toGo) / 6.2 / this.bar.last))); else if (race.t > 0.9) this.eight(t + 0.02); return; }
    if (near && this.now.part === 'race' && b) { const L = this.bar.race; this.start('last', this.now.begun + Math.ceil((t + 0.11 - this.now.begun) / L) * L); }
  }
}
