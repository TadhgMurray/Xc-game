// Two builds' race sound, sample by sample: the same race with the same random numbers, played into an offline context in a real browser,
// a frame at a time. Prints how far apart they are and how many nodes each made. (No speakers and no real time: what it costs the page
// is for viewtime.cjs.)
//
//   node tools/soundsame.cjs --vs DIR [--root .] [--course mtsac] [--from 0] [--secs 40] [--speed 1] [--seed 1]
const path = require('path'), { chromium } = require('playwright'), { serve, opt } = require('./pagekit.cjs');
const roots = [path.resolve(opt('vs', '')), path.resolve(opt('root', path.join(__dirname, '..')))];
const o = { course: opt('course', 'mtsac'), from: +opt('from', 0), secs: +opt('secs', 40), speed: +opt('speed', 1), seed: +opt('seed', 1) };
/** in the page: the race, and its sound a frame at a time; the sound's two channels as text, and the nodes made */
async function PAGE(o) {
  const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = seeded(o.seed + 77);
  const at = (f) => import(`/js/${f}`), { RNG } = await at('util.js'), { soloRace } = await at('ui/quick.js'), track = o.course === 'hayward';
  const race = soloRace(new RNG(o.seed), { kind: track ? 'track' : 'xc', track: 'hayward', course: track ? 'vcp' : o.course, ev: { college: 1500 }, div: 'colM', field: 'champ', role: 'race', level: 'star', str: 'allround', name: 'A', players: 1, mp: [] });
  const dt = 1 / 60, rate = 44100, P = race.player, made = {};
  while (race.t < o.from) race.step(dt);
  for (const k of ['createGain', 'createBiquadFilter', 'createStereoPanner', 'createBufferSource', 'createOscillator']) { const C = BaseAudioContext.prototype, f = C[k]; C[k] = function () { made[k.slice(6)] = (made[k.slice(6)] ?? 0) + 1; return f.call(this); }; }
  const ac = new OfflineAudioContext(2, Math.ceil((o.secs + 2) * rate), rate); ac.resume = async () => {};
  globalThis.AudioContext = function () { return ac; };
  const { sound } = await at('audio.js'), rest = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }), n = Math.floor(o.secs * 60);
  globalThis.localStorage.setItem('harrier.sound', JSON.stringify({ on: true, vol: 0.35 }));
  sound.begin(race); sound.unlock(); Math.random = seeded(o.seed);
  const fr = async (k) => {
    for (let j = 0; j < o.speed; j++) race.step(dt);
    for (const r of race.runners) r.phase += dt * (0.55 + r.v * 0.18) * Math.PI * 2 * Math.min(o.speed, 2.5);
    sound.update({ race, focus: P, P, speed: o.speed, dt, view: 'chase' });
    // (the crowd's voices are made on a worker: both builds wait for them)
    if (k === 1) { const b = sound._debug().sess.beds, has = b.srcs.length; for (let i = 0; i < 600 && b.srcs.length === has; i++) await new Promise((r) => { setTimeout(r, 25); }); if (b.srcs.length === has) throw new Error('no crowd'); }
    await rest();
  };
  for (let k = 1; k <= n; k++) ac.suspend(k * dt).then(() => fr(k)).then(() => OfflineAudioContext.prototype.resume.call(ac));
  const buf = await ac.startRendering();
  const text = (x) => { const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode(...u.subarray(i, i + 32766))); return s; };
  return { ch: [0, 1].map((c) => text(buf.getChannelData(c))), made };
}
(async () => {
  const b = await chromium.launch(), out = [];
  for (const root of roots) {
    const srv = await serve(root), p = await b.newPage(); p.on('pageerror', (e) => console.log('page error', e.message)); p.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log(m.text()); });
    await p.goto(`${srv.url}js/util.js`);
    out.push(await p.evaluate(PAGE, o)); await p.close(); srv.close();
  }
  const [a, c] = out.map((r) => r.ch.map((s) => new Float32Array(Uint8Array.from(Buffer.from(s, 'base64')).buffer)));
  let worst = 0, sum = 0, loud = 0, off = 0, n = 0, top = 0;
  a.forEach((x, i) => x.forEach((v, k) => { const d = Math.abs(v - c[i][k]); worst = Math.max(worst, d); sum += d * d; loud += v * v; top = Math.max(top, Math.abs(v)); if (d) off++; n++; }));
  const db = (v) => (v ? `${(20 * Math.log10(v)).toFixed(1)} dB` : 'none');
  console.log(`${o.course} ${o.speed}x, ${o.secs} s from ${o.from}: loudest sample ${db(top)}, level ${db(Math.sqrt(loud / n))}; differing samples ${off} of ${n}, the largest difference ${db(worst)}, their level ${db(Math.sqrt(sum / n))}`);
  // where they differ, the largest first: stretches with less than a twentieth of a second between them
  const parts = []; let q = null;
  for (let k = 0; k < a[0].length; k++) { const d = Math.max(Math.abs(a[0][k] - c[0][k]), Math.abs(a[1][k] - c[1][k])); if (!d) continue; if (!q || k - q.b > 2205) parts.push(q = { a: k, b: k, d: 0 }); q.b = k; q.d = Math.max(q.d, d); }
  for (const x of parts.sort((x, y) => y.d - x.d).slice(0, 8)) console.log(`  at ${(x.a / 44100).toFixed(3)} s for ${((x.b - x.a) / 44.1).toFixed(1)} ms: ${db(x.d)}`);
  out.forEach((r, i) => console.log(`${i ? 'this' : 'that'} build made`, JSON.stringify(r.made)));
  await b.close(); process.exit(0);
})();
