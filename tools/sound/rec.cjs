// Record a race's sound without hearing it: the race run headless, js/audio.js played into an OfflineAudioContext a
// sixtieth of a second at a time, saved as a WAV. The same seed gives the same race and the same sound.
//
//   node tools/sound/rec.cjs --out x.wav [--course mtsac] [--div colM] [--field champ] [--track 1500] [--seed 3]
//        [--from 60 | --togo 300] [--secs 20] [--lead 2] [--speed 1] [--view chase] [--who player|N] [--kick M]
//        [--solo feet,pack] [--mute crowd] [--root .] [--lab name] [--wx rain] [--wind 7] [--hour morning] [--vol 0.35]
//        [--bell 8] [--horn 20] [--real 1] [--band chase] [--only hard,cheer] [--less hard]
//
// --real 1: from the recordings, as the game plays it (js/raceReal.js; without it, what's made in audio.js); --band: that song too; --only, --less: some parts of its MIX,
// or all but those. --bell, --horn: someone with a cowbell or a bullhorn, passed so many seconds in, and nobody else has one. --lead: silence of the start line before the gun; --who N: follow the runner in place N (iN: number N in the field, whatever their place); --kick M: the player kicks with
// M to go; --solo, --mute: groups of the mixer (LEVELS in js/audio.js); --lab name: an idea not in the game yet, from
// tools/sound/labs.js. require() it for record(opts), many to a browser.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');

/** in the page: one recording, as 16-bit stereo in base64 */
const inPage = async (o) => {
  let a = o.seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  localStorage.setItem('harrier.sound', JSON.stringify({ on: true, vol: o.vol }));
  const SR = 48000, live = o.real || o.band, FR = SR / 60, secs = o.secs, off = new OfflineAudioContext(2, Math.ceil(secs * SR), SR);
  if (live) Object.defineProperty(off, 'state', { get: () => 'running' }); // (it says it's stopped whenever it's asked)
  globalThis.AudioContext = /** @type {any} */ (function () { return off; });
  const { RNG } = await import('/js/util.js'), { soloRace } = await import('/js/ui/quick.js'), { sound } = await import('/js/audio.js');
  const tier = o.div.startsWith('hs') ? 'hs' : o.div.startsWith('col') ? 'college' : 'pro';
  const race = soloRace(new RNG(o.seed), { kind: o.track ? 'track' : 'xc', track: o.oval, course: o.course, ev: { [tier]: +o.track }, div: o.div, field: o.field, role: 'race', level: 'star', str: 'allround', name: 'Riley Shaw', players: 1, mp: [] });
  const P = race.player, TAU = Math.PI * 2, dt = 1 / 60;
  if (P.ctrl) P.ctrl.auto = true;
  const who = () => (o.who === 'player' ? P : String(o.who)[0] === 'i' ? race.runners[+o.who.slice(1)] : race.order[Math.min(race.order.length, +o.who) - 1]);
  const step = (k) => {
    if (o.kick && P.ctrl && race.D - P.s < o.kick) P.ctrl.surge = true;
    race.step(dt);
    if (k) for (const r of race.runners) if (r.v > 0.05) r.phase += dt * (r.done && r.v < 2.6 ? 0.9 : 0.55 + r.v * 0.18) * TAU * Math.min(o.speed, 2.5) / o.speed;
  };
  if (o.wx) { race.course = { ...race.course, weather: o.wx }; race.weather = null; } if (o.hour) race.hour = o.hour; if (o.wind) race.wind = { ...race.wind, speed: +o.wind }; // (a day of our choosing: how it sounds, not a forecast)
  let lead = 0;
  if (o.togo != null) while (race.D - who().s > o.togo && race.t < 4000) step(0);
  else if (o.from > 0) while (race.t < o.from) step(0);
  else lead = o.lead;
  let ready = () => true, pump = () => {};
  {
    const [{ REAL, settled, MIX }, { BAND }, { music }] = await Promise.all([import('/js/raceReal.js'), import('/js/music/band.js'), import('/js/music/index.js')]);
    ready = settled; BAND.on = false; pump = () => music._debug().st?.pump(); REAL.on = !!o.real; if (o.only) for (const k in MIX) if (!['all', 'wet', ...o.only.split(',')].includes(k)) MIX[k] = 0; if (o.less) for (const k of o.less.split(',')) MIX[k] = 0; if (o.band) { BAND.on = true; BAND.songs = [o.band]; await music.init(); for (let k = 0; k < 100 && !music._debug().started; k++) await new Promise((r) => setTimeout(r, 20)); }
  }
  const lab = o.lab ? (await import('/tools/sound/labs.js')).labs[o.lab] : null;
  sound.begin(race); sound.unlock();
  const up = () => ({ race, focus: who(), P, speed: o.speed, paused: false, view: o.view, dt });
  if (race.t === 0) sound.update(up()); else { sound.update({ ...up(), dt: 0.0001 }); }
  const D = sound._debug(), B = D.sess.beds, groups = Object.keys(B.mix ?? {});
  for (let k = 0; k < 600 && B.srcs.length < 10; k++) await new Promise((r) => setTimeout(r, 50)); // (the crowd's voices)
  if (o.real) for (let k = 0; k < 400 && !D.sess.real?.ready; k++) { sound.update({ ...up(), dt: 0.0001 }); await new Promise((r) => setTimeout(r, 25)); }
  if (o.bell || o.horn) { const R = D.sess.real, F = R.F, put = (sec, horn) => { const m = Math.round(P.s + P.v * sec), n = [0, 0]; for (let j = m - 8; j < m + 8; j++) for (const [s] of F?.[j] ?? []) n[s > 0 ? 1 : 0]++; return { m, sd: n[1] > n[0] ? 1 : -1, horn, next: 0 }; }; R.noises = [...(o.bell ? [put(+o.bell, false)] : []), ...(o.horn ? [put(+o.horn, true)] : [])]; }
  if (o.real || o.band) for (let k = 0; k < 120; k++) { sound.update({ ...up(), dt: 0.0001 }); await new Promise((r) => setTimeout(r, 25)); } // (its feet, and the music's parts)
  const L = lab ? await lab({ race, ac: off, sound, B, D, opts: o, P }) : null;
  const drop = (g) => { if (g === 'events') D.ev?.disconnect(); else B.mix[g]?.disconnect(); };
  if (o.solo) for (const g of [...groups, 'events']) if (!o.solo.includes(g)) drop(g);
  for (const g of o.mute ?? []) drop(g);
  const log = [], n = Math.floor(secs * 60);
  let cost = 0, worst = 0;
  const go = (k) => {
    if (live && lead && k === Math.max(1, Math.round((lead - 1.95) * 60))) document.body.insertAdjacentHTML('beforeend', '<div class="countdown">3</div>'); // (as the race screen counts)
    if (k === Math.round(lead * 60)) document.querySelector('.countdown')?.remove();
    if (k / 60 >= lead) for (let j = 0; j < o.speed; j++) step(1);
    const t0 = performance.now(); sound.update(up()); pump(); L?.(up(), k / 60); const c = performance.now() - t0;
    cost += c; worst = Math.max(worst, c);
    if (k % 60 === 0) { const f = who(); log.push({ calm: D?.sess?.real?.calm?.toFixed(2), loud: D?.sess?.real?.loud?.toFixed(3), tired: D?.sess?.real?.tired?.toFixed(2), t: +race.t.toFixed(1), s: Math.round(f.s), v: +f.v.toFixed(2), left: +(f.w / f.ph.dprime).toFixed(2), place: race.order.indexOf(f) + 1, near: race.runners.filter((r) => r !== f && !r.done && Math.abs(r.s - f.s) < 6).length, terr: race.track.terr[race.track.idx(Math.min(f.s, race.D))] }); }
  };
  for (let k = 1; k < n; k++) off.suspend((k * FR) / SR).then(async () => { for (let q = 0; q < 400 && !ready(); q++) await new Promise((r) => setTimeout(r, 10)); try { go(k); } catch (e) { console.error(e); } off.resume(); });
  const out = await off.startRendering(), [l, r] = [out.getChannelData(0), out.getChannelData(1)], pcm = new Int16Array(l.length * 2);
  let clip = 0;
  for (let i = 0; i < l.length; i++) for (const [c, d] of [[0, l], [1, r]]) { const v = d[i]; if (Math.abs(v) > 1) clip++; pcm[i * 2 + c] = Math.max(-32768, Math.min(32767, Math.round(v * 32767))); }
  const u = new Uint8Array(pcm.buffer); let b = '';
  for (let i = 0; i < u.length; i += 32768) b += String.fromCharCode(...u.subarray(i, i + 32768));
  return { b64: btoa(b), sr: SR, clip, log, ms: cost / n, worst };
};

const wav = (pcm, sr) => { const h = Buffer.alloc(44); h.write('RIFF'); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); };
const DEF = { course: 'mtsac', div: 'colM', field: 'champ', track: 0, oval: 'hayward', seed: 3, from: 0, secs: 20, lead: 2, speed: 1, view: 'chase', who: 'player', vol: 0.35 };
let br = null;
/** @param {any} opts @returns {Promise<any>} what was recorded, less the sound, which is in opts.out */
exports.record = async (opts) => {
  const o = { ...DEF, ...opts }, { serve } = require('../pagekit.cjs');
  for (const k of ['track', 'seed', 'from', 'secs', 'lead', 'speed', 'vol', 'kick', 'togo']) if (o[k] != null) o[k] = +o[k];
  for (const k of ['solo', 'mute']) if (typeof o[k] === 'string') o[k] = o[k].split(',');
  const S = await serve(o.root ?? path.join(__dirname, '../..'));
  br ??= chromium.launch(); // (the promise: two recordings begun together share one)
  const pg = await (await br).newPage();
  pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('page:', m.text()); });
  await pg.route('**/rec.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>rec</title>' }));
  await pg.goto(`${S.url}rec.html`);
  try {
    const { b64, sr, ...rest } = await pg.evaluate(inPage, o);
    fs.writeFileSync(o.out, wav(Buffer.from(b64, 'base64'), sr));
    return rest;
  } finally { await pg.close(); S.close(); }
};
exports.close = async () => { await (await br)?.close(); br = null; };

if (require.main === module) (async () => {
  const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ')]; }));
  if (!A.out) throw new Error('--out file.wav');
  const r = await exports.record(A);
  console.log(`${A.out}: ${r.clip} samples clipped; ${r.ms.toFixed(3)} ms a frame, ${r.worst.toFixed(1)} at worst`);
  for (const l of r.log) console.log(JSON.stringify(l));
  await exports.close();
})();
