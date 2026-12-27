// The sounds, made here: nothing to load. Quiet until the first press.
export class Audio {
  constructor() { this.on = true; this.c = null; }
  wake() { if (!this.c) { const A = window.AudioContext ?? window.webkitAudioContext; if (!A) return; try { this.c = new A(); } catch { return; } this.out = this.c.createGain(); this.out.gain.value = this.on ? 0.5 : 0; this.out.connect(this.c.destination); const n = this.c.sampleRate * 2, b = this.c.createBuffer(1, n, this.c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noise = b; } if (this.c.state === 'suspended') this.c.resume().catch(() => {}); }
  mute(m) { this.on = !m; if (this.out) this.out.gain.value = m ? 0 : 0.5; }
  hiss(len, freq, q, vol, { to = freq, type = 'bandpass', rise = 0.004, at = 0 } = {}) { if (!this.c) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len + 0.05); }
  tone(f, len, vol, { to = f, type = 'sine', at = 0 } = {}) { if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  step(near, last) { this.tone(120 + near * 50, 0.07, 0.35 + near * 0.3, { to: 60 }); this.hiss(0.05, 900, 0.7, 0.12 + near * 0.12); if (last) this.hiss(0.09, 1700, 0.8, 0.22); }
  plant() { this.tone(190, 0.16, 0.8, { to: 60 }); this.hiss(0.08, 1200, 0.6, 0.4); }
  whoosh() { this.hiss(0.6, 400, 1.2, 0.35, { to: 1500, rise: 0.15 }); }
  sand() { this.hiss(0.5, 2600, 0.5, 0.7, { to: 500 }); this.tone(90, 0.2, 0.7, { to: 45 }); }
  thud() { this.tone(110, 0.25, 0.8, { to: 45 }); this.hiss(0.2, 400, 0.6, 0.35); }
  clang(v = 1) { for (const f of [523, 1290, 2210]) this.tone(f, 0.5, 0.16 * v, { type: 'triangle' }); }
  net() { this.hiss(0.5, 900, 2, 0.6, { to: 300 }); for (const f of [180, 402]) this.tone(f, 0.6, 0.25, { type: 'triangle', to: f * 0.9 }); }
  beat(i, q) { this.tone(q > 0.8 ? [440, 587, 784][i] ?? 784 : 233, 0.14, 0.35, { type: 'triangle' }); this.tone(130, 0.08, 0.5, { to: 60 }); }
  miss() { this.tone(180, 0.18, 0.25, { type: 'triangle', to: 130 }); }
  tick() { this.tone(660, 0.05, 0.12, { type: 'triangle' }); }
  cheer(v) { this.hiss(2.2, 900, 0.5, 0.32 * v + 0.12, { to: 1300, rise: 0.25 }); for (let i = 0; i < 26 * v + 8; i++) this.hiss(0.03, 1500 + Math.random() * 1200, 1, 0.12, { at: 0.2 + Math.random() * 1.6 }); }
  boo() { this.hiss(1.1, 500, 0.7, 0.2, { to: 260, rise: 0.2 }); }
}
