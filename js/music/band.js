// Harrier's new music (data/sound/, made by tools/sound/music/band.py from single notes of real instruments, all public domain). Each song
// is one tune in four parts: the menu's, the race's, the last 400's and an ending for the line. In a race it comes in just after the gun
// and every change falls on a bar; past the line the ending plays, a rest, and then the menu's part, low. It stands in for soundtrack.js.
import { decode } from '../raceReal.js';

/** whether it's on (off, soundtrack.js plays), and the songs in the order they come: Chase first and every other time */
export const BAND = { on: true, songs: ['chase', 'drumline', 'chase', 'night'] };
/** @type {Record<string, string>} */ export const NAMES = { chase: 'Chase', drumline: 'Drumline', night: 'Night Run' };
/** @typedef {'menu' | 'race' | 'last' | 'end'} Part */
/** how loud it is with the race's own sound over it, and by itself */
export const BESIDE = { race: 0.32, alone: 0.62 };

/** @type {Promise<Record<string, Record<string, number>>> | null} how long a bar is */ let bars = null;
/** @type {Map<string, AudioBuffer | null>} */ const parts = new Map();
const at = (/** @type {string} */ f) => new URL(`data/sound/${f}`, document.baseURI).href;

export class Band {
  /** @param {AudioContext} ac @param {AudioNode} dest */
  constructor(ac, dest) {
    this.ac = ac; this.out = ac.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    /** @type {import('./soundtrack.js').Scene} */ this.scene = 'menu'; this.n = 0; this.song = BAND.songs[0]; this.vol = 0.5; this.playing = false; this.level = 0; this.beside = false; this.low = 1;
    /** @type {(() => void) | null} */ this.onSong = null; /** @type {Record<string, number> | null} */ this.bar = null;
    /** what's playing, and what rings on after it @type {{ part: Part, s: AudioBufferSourceNode, g: GainNode, begun: number, due: number } | null} */ this.now = null;
    /** the one song that's been picked, over and over; none: all of them in turn */ this.pick = ''; this.raced = false; this.rest = 0; this.held = 0; this.rounds = 0; /** @type {ReturnType<typeof setInterval> | null} */ this.timer = null;
  }
  get name() { return NAMES[this.song] ?? this.song; }
  /** a part of this song, if it's in; asked for if not @param {Part} k */
  part(k) {
    const n = `${this.song}-${k}`, b = parts.get(n); if (b) return b;
    if (b === undefined) {
      parts.set(n, null); bars ??= fetch(at('bars.json')).then((r) => r.json()); const song = this.song;
      Promise.all([bars, fetch(at(`${n}.mp3`)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((x) => decode(x, 2))])
        .then(([B, x]) => { if (this.song === song) this.bar = B[song]; parts.set(n, x); }, () => { bars = null; setTimeout(() => parts.delete(n), 15000); }); // (tried again after a while)
    }
    return null;
  }
  /** what isn't wanted any more: a song is some 30 megabytes once it's unpacked */
  tidy() { for (const k of [...parts.keys()]) if (parts.get(k) && (!k.startsWith(`${this.song}-`) || (this.scene === 'race' ? k.endsWith('-menu') : this.scene === 'menu' && !k.endsWith('-menu')))) parts.delete(k); }
  loud() { const v = this.vol * 2 * (this.beside ? BESIDE.race : BESIDE.alone) * this.low; this.out.gain.setTargetAtTime(this.playing ? v : 0, this.ac.currentTime, this.playing ? 0.12 : 0.15); }
  /** @param {number} v 0..1 */
  setVolume(v) { this.vol = v; this.loud(); }
  play() { if (this.playing) return; this.playing = true; this.loud(); this.timer = setInterval(() => this.pump(), 200); this.pump(); }
  pause() { if (!this.playing) return; this.playing = false; this.loud(); if (this.timer) clearInterval(this.timer); this.timer = null; this.stop(); }
  stop(tc = 0.12) { const o = this.now; this.now = null; if (!o) return; const t = this.ac.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, tc); try { o.s.stop(t + tc * 8); } catch { /* ignore */ } }
  /** the next song @param {import('./soundtrack.js').Scene} [scene] */
  newSong(scene = this.scene) { this.scene = scene; this.turn(); this.stop(); this.tidy(); this.onSong?.(); this.pump(); }
  /** on to the next, or to the one picked */
  turn() { if (this.pick) this.song = this.pick; else { this.n = (this.n + 1) % BAND.songs.length; this.song = BAND.songs[this.n]; } this.bar = null; this.rounds = 0; void bars?.then((B) => { this.bar = B[this.song]; }); }
  /** one song, or all of them in turn ('') @param {string} id */
  choose(id) { this.pick = NAMES[id] ? id : ''; if (!this.pick) { if (BAND.songs[this.n] !== this.song) this.n = Math.max(0, BAND.songs.indexOf(this.song)); } else if (this.pick !== this.song) this.newSong(); this.onSong?.(); }
  /** @param {import('./soundtrack.js').Scene} scene @param {number} _level */
  setScene(scene, _level) {
    if (scene === this.scene) return; const was = this.scene; this.scene = scene; this.rounds = 0;
    if (scene === 'race') { this.stop(0.35); this.held = 0; if (this.raced && !this.pick) { this.turn(); this.onSong?.(); } this.raced = true; } // (each race its own song)
     else if (was === 'race' || (was === 'results' && this.now?.part === 'end')) { if (this.now?.part !== 'end') this.stop(0.25); this.rest = this.ac.currentTime + 1.2; }
    this.low = 1; if (scene === 'menu') this.beside = false; this.loud(); this.tidy(); this.pump();
  }
  /** (the race itself says what plays: race) @param {number} _v */
  intensity(_v) {}
  /** (it leaves room for the gun, and has its own ending for the line) @param {number} [_s] */
  duck(_s) {}
  /** a part from a bar of it, at a time @param {Part} k @param {number} t @param {number} [bar] @param {boolean} [ring] the one before rings on: it's the same again */
  start(k, t, bar = 0, ring = false) {
    const b = this.part(k); if (!b || !this.bar) return false; const L = this.bar[k === 'end' ? 'last' : k], s = this.ac.createBufferSource(), g = this.ac.createGain(), o = this.now; s.buffer = b; s.connect(g); g.connect(this.out); s.onended = () => g.disconnect();
    t = Math.max(t, this.ac.currentTime + 0.01); if (bar) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02); }
    if (o && !ring) { o.g.gain.setTargetAtTime(0, t, 0.05); try { o.s.stop(t + 0.5); } catch { /* ignore */ } }
    s.start(t, bar * L); this.now = { part: k, s, g, begun: t - bar * L, due: t + (Math.round((b.duration - 4) / L) - bar) * L }; return true;
  }
  /** keep it going: looked at a few times a second, a second and a half ahead, as a tab put away is looked at but once a second */
  pump() {
    const t = this.ac.currentTime, o = this.now; if (!this.playing) return;
    if (this.ac.state !== 'running' || document.readyState === 'loading' || document.readyState === 'interactive') return; // (nothing's fetched for a page that hasn't been pressed, or isn't all there yet)
    if (this.scene === 'race') { if (o && (o.part === 'race' || o.part === 'last') && o.due < t + 1.5) { if (o.due < t - 0.05) this.now = null; else this.start(o.part, o.due, 8, true); } return; }
    if (o?.part === 'end') { if (t < o.due + 7) return; this.now = null; }
    if (t < this.rest) return;
    if (!o || o.part !== 'menu') { this.start('menu', t + 0.05); return; }
    // the menu's part twice, then the next song's, after its last notes
    if (o.due < t + 1.5) { if (o.due < t - 0.05) this.now = null; else if (++this.rounds % 2 === 0 && !this.pick) { const was = o; this.now = null; this.rest = was.due + 3; this.turn(); this.tidy(); this.part('menu'); this.onSong?.(); } else this.start('menu', o.due, 0, true); }
  }
  /** a race's frame @param {import('../sim/race.js').Race} race @param {import('../sim/race.js').Race['runners'][number]} r who it follows @param {{ paused: boolean, speed: number, beside: boolean }} o beside: the race's own sound is heard too */
  race(race, r, { paused, speed, beside }) {
    const low = paused ? 0.3 : 1; if (beside !== this.beside || low !== this.low) { this.beside = beside; this.low = low; this.loud(); }
    if (!this.playing || ++this.held < 30) return; // (its files wait till the race is drawing)
    const a = this.part('race'), b = a && this.part('last'), t = this.ac.currentTime, toGo = race.D - r.s, o = this.now; if (b) this.part('end');
    if (this.ac.state !== 'running' || race.t <= 0 || paused || !this.bar) return;
    if (r.done) { if (this.scene === 'results') return; const q = this.bar.last / 4; if (!o || this.start('end', o.begun + Math.ceil((t + 0.02 - o.begun) / q) * q)) this.scene = 'results'; if (!o && !this.start('end', t + 0.05)) this.stop(); return; }
    if (this.scene !== 'race') { this.scene = 'race'; this.stop(); }
    const near = toGo < 400 && speed < 8; // (sped up, the last 400 is over before a bar is)
    if (!this.now) { if (near && b) this.start('last', t + 0.05, Math.min(12, Math.floor((400 - toGo) / 6.2 / this.bar.last))); else if (a && race.t > 0.9) this.start('race', t + 0.02, race.t > 20 ? 8 : 0); return; }
    if (near && this.now.part === 'race' && b) { const L = this.bar.race; this.start('last', this.now.begun + Math.ceil((t + 0.11 - this.now.begun) / L) * L); }
  }
}
