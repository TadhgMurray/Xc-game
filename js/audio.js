// Race sound, synthesized with the Web Audio API: no audio files, nothing fetched.
// The AudioContext is created on the first user gesture after a race opens, and every
// entry point is a no-op when audio isn't available, so node tests can import this file.
//
// - Ambience beds (filtered noise): the crowd, rain and wind. The crowd follows how many
//   spectators are near the camera and roars on the run-in and when the player kicks.
// - Footsteps: one voice, stepping with the followed runner's stride, voiced by surface.
// - Events: the starting gun, the bell for the last lap, the finish beep.

import { store, clamp } from './util.js';

const PREF = 'harrier.sound';
let prefs = null;
function prefsNow() {
  if (!prefs) {
    const s = store.get(PREF, null) || {};
    prefs = { on: s.on !== false, vol: clamp(Number.isFinite(+s.vol) && s.vol != null ? +s.vol : 0.35, 0, 1) };
  }
  return prefs;
}
const savePrefs = () => store.set(PREF, prefsNow());
const outLevel = () => { const p = prefsNow(); return p.on ? p.vol * p.vol * 1.6 : 0; };

let ac = null, out = null, broken = false;
let white = null, brown = null, crackle = null;
let sess = null; // the race being voiced
let listening = false;

function ctx() {
  if (ac || broken) return ac;
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) { broken = true; return null; }
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    out = ac.createGain(); out.gain.value = outLevel();
    out.connect(comp); comp.connect(ac.destination);
    makeBuffers();
  } catch { broken = true; ac = null; }
  return ac;
}

function makeBuffers() {
  const sr = ac.sampleRate, n = Math.floor(sr * 2);
  white = ac.createBuffer(1, n, sr); brown = ac.createBuffer(1, n, sr);
  const w = white.getChannelData(0), b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5;
  }
  // grit: sparse clicks of random size, for gravel, dirt and leaf litter
  crackle = ac.createBuffer(1, Math.floor(sr * 1), sr);
  const c = crackle.getChannelData(0);
  for (let i = 0; i < c.length; i++) {
    if (Math.random() < 900 / sr) {
      const a = (Math.random() * 2 - 1) * (0.3 + Math.random() * 0.7), len = 4 + Math.floor(Math.random() * 30);
      for (let k = 0; k < len && i + k < c.length; k++) c[i + k] += a * Math.exp(-k / (len / 4)) * (k % 2 ? -1 : 1);
    }
  }
}

// --- small builders ---------------------------------------------------------------------
const filt = (type, f, q = 0.7) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
const gainNode = (v = 0) => { const g = ac.createGain(); g.gain.value = v; return g; };
function loop(buf, dest, offset = 0) {
  const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(dest); s.start(ac.currentTime, offset); return s;
}
// a one-shot noise burst through a filter, with a fast attack and an exponential tail
function burst({ buf = white, type = 'bandpass', f = 1000, q = 0.8, at, attack = 0.003, decay = 0.08, vol = 1, sweep = null, rate = 1, dest = out }) {
  const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  const fl = filt(type, f, q), g = gainNode(0);
  if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, at + decay);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  s.connect(fl); fl.connect(g); g.connect(dest);
  s.start(at, Math.random() * (buf.duration - decay - 0.1), attack + decay + 0.05);
}
function tone({ type = 'sine', f, at, attack = 0.002, decay = 0.2, vol = 0.3, to = null, dest = out }) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  const g = gainNode(0);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  o.connect(g); g.connect(dest); o.start(at); o.stop(at + attack + decay + 0.05);
}

// --- events -------------------------------------------------------------------------------
function gun() {
  const t = ac.currentTime + 0.01;
  burst({ type: 'highpass', f: 700, q: 0.5, at: t, attack: 0.001, decay: 0.16, vol: 1.6 });
  tone({ f: 110, to: 45, at: t, attack: 0.001, decay: 0.16, vol: 0.9 });
  // the crack comes back off the stands and the trees
  burst({ type: 'lowpass', f: 2200, q: 0.5, at: t + 0.22, attack: 0.006, decay: 0.32, vol: 0.45 });
  burst({ type: 'lowpass', f: 1400, q: 0.5, at: t + 0.5, attack: 0.01, decay: 0.5, vol: 0.2 });
}
// a hand bell rung hard for a few seconds: inharmonic partials with a long ring
function bell() {
  const t0 = ac.currentTime + 0.02, f0 = 1580;
  const parts = [[1, 0.32], [2.32, 0.16], [4.25, 0.08], [6.63, 0.04]];
  for (let k = 0; k < 8; k++) {
    const at = t0 + k * 0.16 + Math.random() * 0.02, df = 1 + (k % 2 ? 0.004 : -0.004);
    for (const [m, v] of parts) tone({ f: f0 * m * df, at, attack: 0.002, decay: 0.9 / Math.sqrt(m), vol: v * (k === 7 ? 0.8 : 1) });
  }
}
function finishBeep(big) {
  const t = ac.currentTime + 0.01;
  const lp = filt('lowpass', 3200, 0.7); lp.connect(out);
  for (let k = 0; k < (big ? 2 : 1); k++) tone({ type: 'square', f: 1046, at: t + k * 0.2, attack: 0.004, decay: 0.14, vol: big ? 0.16 : 0.08, dest: lp });
  if (big) tone({ type: 'sawtooth', f: 233, at: t + 0.42, attack: 0.03, decay: 0.7, vol: 0.1, dest: lp });
}

// --- footsteps ------------------------------------------------------------------------------
const SURF = {
  grass: { f: 380, type: 'lowpass', q: 0.9, decay: 0.07, vol: 0.9, thump: 70 },
  woods: { buf: 'crackle', f: 1300, q: 0.7, decay: 0.08, vol: 0.9, thump: 75 },
  dirt: { buf: 'crackle', f: 1800, q: 0.8, decay: 0.075, vol: 1.0, thump: 85 },
  gravel: { buf: 'crackle', f: 3000, q: 0.6, decay: 0.1, vol: 1.1 },
  mud: { f: 950, q: 3.5, decay: 0.15, vol: 0.9, sweep: 240, thump: 55 },
  paved: { f: 2100, q: 1.1, decay: 0.045, vol: 0.9, thump: 110 },
  track: { f: 2800, type: 'highpass', q: 0.7, decay: 0.03, vol: 0.6 },
  sand: { f: 900, type: 'lowpass', q: 0.5, decay: 0.12, vol: 0.6 },
  water: { f: 1400, q: 1.2, decay: 0.24, vol: 1.0, sweep: 600 },
};
function surfaceAt(race, s) {
  const tr = race.track, i = tr.idx(clamp(s, 0, race.D));
  const terr = tr.terr[i] || 'grass';
  const ob = tr.obst?.[i] ?? 1;
  if (ob > 1.15 && ob < 1.3) return 'water';
  if (terr !== 'paved' && terr !== 'track' && terr !== 'sand' && (terr === 'mud' || (tr.mudness?.[i] ?? 0) > 0.6)) return 'mud';
  return SURF[terr] ? terr : 'grass';
}
function footstep(kind, vol) {
  const p = SURF[kind], t = ac.currentTime + 0.005, r = 0.9 + Math.random() * 0.2;
  burst({ buf: p.buf === 'crackle' ? crackle : white, type: p.type || 'bandpass', f: p.f * r, q: p.q, at: t, attack: 0.003, decay: p.decay, vol: p.vol * vol, sweep: p.sweep, rate: r, dest: sess.steps });
  if (p.thump) tone({ f: p.thump * r, to: p.thump * 0.6, at: t, attack: 0.002, decay: 0.06, vol: 0.5 * vol, dest: sess.steps });
}

// --- the ambience beds -----------------------------------------------------------------------
function buildBeds() {
  const bus = gainNode(0); bus.connect(out);
  const crowd = gainNode(0); crowd.connect(bus);
  const srcOut = gainNode(1);
  const src = loop(white, srcOut, 0);
  const bands = [[420, 1.1], [1000, 1.3], [2400, 1.7]].map(([f, q]) => { const bp = filt('bandpass', f, q), g = gainNode(1); srcOut.connect(bp); bp.connect(g); g.connect(crowd); return { bp, g, f }; });
  const rainG = gainNode(0); rainG.connect(bus);
  const hp = filt('highpass', 2600, 0.5), lp = filt('lowpass', 9000, 0.5);
  hp.connect(lp); lp.connect(rainG);
  const src2 = loop(white, hp, 0.73);
  const windG = gainNode(0); windG.connect(bus);
  const wl = filt('lowpass', 420, 0.9); wl.connect(windG);
  const src3 = loop(brown, wl, 0.31);
  const steps = gainNode(0.8); steps.connect(out);
  return { bus, crowd, bands, rainG, windG, wl, steps, srcs: [src, src2, src3] };
}
const glide = (param, v, tc = 0.3) => { try { param.setTargetAtTime(v, ac.currentTime, tc); } catch { /* ignore */ } };

// --- public API -------------------------------------------------------------------------------
export const sound = {
  get on() { return prefsNow().on; },
  get volume() { return prefsNow().vol; },
  available() { return !broken && !!(globalThis.AudioContext || globalThis.webkitAudioContext); },
  // Create or wake the AudioContext. Call from a user gesture.
  unlock() {
    const a = ctx(); if (!a) return;
    if (a.state === 'suspended' && !(sess && sess.paused)) a.resume().catch(() => {});
  },
  // Start listening for the first gesture (and for the sound controls) on the page.
  listen() {
    if (listening || typeof window === 'undefined') return;
    listening = true;
    const wake = () => this.unlock();
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);
    document.addEventListener('input', (e) => { const v = e.target?.dataset?.sndVol; if (v != null) this.setVolume(+e.target.value / 100); });
    document.addEventListener('change', (e) => { if (e.target?.dataset?.sndVol != null) this.preview(); });
    document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-snd-toggle]'); if (b) this.toggle(); });
  },
  setOn(on) { prefsNow().on = !!on; savePrefs(); this.apply(); },
  toggle() { this.unlock(); this.setOn(!prefsNow().on); },
  setVolume(v) { const p = prefsNow(); p.vol = clamp(v, 0, 1); if (p.vol > 0) p.on = true; savePrefs(); this.apply(); },
  apply() {
    if (out) glide(out.gain, outLevel(), 0.05);
    if (typeof document !== 'undefined') {
      for (const b of document.querySelectorAll('[data-snd-toggle]')) {
        b.classList.toggle('muted', !prefsNow().on);
        b.setAttribute('aria-pressed', String(prefsNow().on));
        if (b.classList.contains('chip')) b.textContent = prefsNow().on ? 'Mute' : 'Unmute';
        b.title = prefsNow().on ? 'Sound on: click or press M to mute' : 'Muted: click or press M for sound';
      }
      for (const r of document.querySelectorAll('[data-snd-vol]')) if (+r.value !== Math.round(prefsNow().vol * 100)) r.value = Math.round(prefsNow().vol * 100);
    }
  },
  preview() { if (ac && sess?.steps && ac.state === 'running') footstep('grass', 1); },
  // the race screen's speaker button and volume row
  button() { return `<button class="iconbtn snd ${prefsNow().on ? '' : 'muted'}" id="h-snd" data-snd-toggle aria-label="Sound" aria-pressed="${prefsNow().on}" title="Sound (M)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="w" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="x" d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`; },
  panel() { return `<div class="snd-row"><span class="lbl">Sound</span><button class="chip" data-snd-toggle>${prefsNow().on ? 'Mute' : 'Unmute'}</button><input type="range" min="0" max="100" step="1" value="${Math.round(prefsNow().vol * 100)}" data-snd-vol aria-label="Volume"><small>M mutes</small></div>`; },

  // A race opens: remember it and wait for update() calls.
  begin(race) {
    this.end(true);
    this.listen();
    sess = { race, beds: null, gun: false, bell: !!race.bellRung, pDone: !!race.player?.done, wDone: race.finishers.length > 0, paused: false, focus: null, half: 0, lastPh: 0, stale: 0, clock: 0, lastStep: 0, tick: 1, cheer: 0, dens: 0, gust: 1 };
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  },
  // Every frame. paused: the user paused the race; speed: the sim speed multiplier.
  update({ race, focus, P, speed = 1, paused = false, view = 'side', dt = 0.016 }) {
    if (!sess || sess.race !== race || !ac || !focus) return;
    if (paused !== sess.paused) {
      sess.paused = paused;
      try { (paused ? ac.suspend() : ac.resume()).catch(() => {}); } catch { /* ignore */ }
    }
    if (paused) return;
    try { this.frame(race, focus, P, speed, view, dt); } catch (e) { console.warn('sound', e); sess = null; }
  },
  frame(race, focus, P, speed, view, dt) {
    if (!sess.beds) { sess.beds = buildBeds(); sess.steps = sess.beds.steps; glide(sess.beds.bus.gain, 1, 0.8); }
    const B = sess.beds, trk = !!race.course.track, D = race.D;
    // events, at any speed
    if (!sess.gun && race.t > 0) { sess.gun = true; if (race.t < 3) gun(); }
    if (trk && !sess.bell && race.bellRung) { sess.bell = true; bell(); }
    if (P && !sess.pDone && P.done) { sess.pDone = true; finishBeep(true); sess.cheer = 1; }
    if (!sess.wDone && race.finishers.length) { sess.wDone = true; if (!P || P !== race.finishers[0]) { finishBeep(false); sess.cheer = Math.max(sess.cheer, 0.6); } }
    sess.cheer = Math.max(0, sess.cheer - dt * 0.35);

    // footsteps follow the camera's runner, stepping on each half-turn of their stride
    const s = clamp(focus.s, 0, D);
    let step = false;
    const ph = focus.phase || 0, half = Math.floor(ph / Math.PI);
    if (sess.focus !== focus) { sess.focus = focus; sess.half = half; sess.lastPh = ph; sess.stale = 0; }
    else if (ph !== sess.lastPh) { sess.stale = 0; if (half !== sess.half) step = true; sess.half = half; sess.lastPh = ph; }
    else if ((sess.stale += dt) > 0.3 && focus.v > 0.5) { // nobody is animating this runner: keep our own cadence
      sess.clock += dt * speed * 2 * (0.55 + focus.v * 0.18);
      if (sess.clock >= 1) { sess.clock %= 1; step = true; }
    }
    const now = ac.currentTime;
    if (step && speed < 8 && race.t > 0 && focus.v > 0.5 && now - sess.lastStep > 0.07) {
      sess.lastStep = now;
      const v = (view === 'chase' ? 1 : 0.6) * (speed >= 4 ? 0.5 : 1) * (focus.done ? 0.5 : 1);
      footstep(surfaceAt(race, s), v);
    }

    // the beds move ten times a second
    sess.tick += dt; if (sess.tick < 0.1) return; sess.tick = 0;
    const th = race.course.theme || {}, crowd = th.crowd ?? 0.8, tr = race.track, i = tr.idx(s);
    // spectators near the camera, the way the scene places them
    const dens = trk ? clamp(crowd / 2.2, 0.3, 1) * 0.7 + (D - s < 400 ? 0.2 : 0)
      : clamp(crowd * (s < 150 || D - s < 350 ? 3 : 1) * (tr.grade[i] > 0.04 ? 2.2 : 1) * (tr.terr[i] === 'woods' ? 0.35 : 1) / 2.6, 0.04, 1);
    const toGo = D - s, zone = trk ? 140 : 320;
    let roar = !focus.done && toGo < zone ? 0.45 + 0.55 * (1 - toGo / zone) : 0;
    if (P && P.ctrl?.surge && !P.done && D - P.s < (trk ? 450 : 900)) roar = Math.max(roar, 0.75);
    roar = Math.max(roar, sess.cheer) * clamp(crowd, 0.5, 1);
    const duck = speed >= 8 ? 0.25 : speed >= 4 ? 0.7 : 1;
    glide(B.bus.gain, duck, 0.4);
    glide(B.crowd.gain, 0.05 + 0.55 * dens + 0.9 * roar, roar > 0.3 ? 0.25 : 0.8);
    for (const [k, b] of B.bands.entries()) {
      // a murmur: each band drifts on its own, brighter as it turns into a roar
      if (Math.random() < 0.35) glide(b.g.gain, (0.45 + Math.random() * 0.55) * (k === 2 ? 0.6 + roar : 1), 0.25);
      glide(b.bp.frequency, b.f * (1 + roar * 0.35), 0.5);
    }
    const w = race.course.weather, wx = race.weather?.state();
    glide(B.rainG.gain, wx ? (wx.snowing && wx.kind === 'snow' ? 0 : clamp(wx.rain * 0.9, 0, 0.6)) : w === 'rain' ? 0.5 : w === 'drizzle' ? 0.25 : 0, 1);
    const ws = race.wind?.speed || 0, wl = clamp((ws - 3) / 4, 0, 1);
    if (Math.random() < 0.08) sess.gust = 0.55 + Math.random() * 0.75;
    glide(B.windG.gain, wl * 0.9 * sess.gust * (1 + clamp(tr.head?.[i] ?? 0, 0, 4) * 0.1), 0.7);
    glide(B.wl.frequency, 260 + 420 * sess.gust * wl, 0.7);
  },
  // The race screen closes: fade the beds out and let them go.
  end(now = false) {
    const s = sess; sess = null;
    if (!s || !s.beds || !ac) return;
    const B = s.beds;
    try {
      if (ac.state === 'suspended' || now) { for (const x of B.srcs) x.stop(); B.bus.disconnect(); B.steps.disconnect(); return; }
      glide(B.bus.gain, 0, 0.25);
      const t = ac.currentTime + 1.5;
      for (const x of B.srcs) x.stop(t);
      setTimeout(() => { try { B.bus.disconnect(); B.steps.disconnect(); } catch { /* ignore */ } }, 1700);
    } catch { /* ignore */ }
  },
  // for checks in the browser: the context, the output node and what's playing
  _debug() { return { ac, out, sess }; },
};
