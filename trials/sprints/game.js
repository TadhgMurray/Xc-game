// The playable trial: one race at a time on the game's own track and picture, with the running from sim.js.
import { Race } from '../js/sim/race.js';
import { makeField } from '../js/game/fields.js';
import { courseFor } from '../js/data/courses.js';
import { ovalSections, ovalOf } from '../js/data/oval.js';
import { Scene } from '../js/render/scene.js';
import { RNG } from '../js/util.js';
import { EVENTS, LEVELS, PUSH, DT, OFF, ON, setup, runner, rival, step, speedFor, tiedUp, halfOf } from './sim.js';

const $ = (id) => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** the straight is this much longer for the 100 and the hurdles, as a real one runs on past the bend, m */
const CHUTE = 45;
/** the hips behind the line, in the blocks */
const BACK = 0.62;

/** the track a race is run on */
function trackOf(ev) {
  const base = courseFor('hayward');
  if (ev === 400) return base;
  const oval = { str: 84.39 + CHUTE, lanes: 8, laneW: 1.22, outdoor: true }, lap = 400 + 2 * CHUTE, c = { ...base, oval, lap };
  c.elev = [[0, 130], [lap, 130]]; c.s = ovalSections(ovalOf(c));
  const at = (p, end) => (p < 115.6 || (p === 115.6 && end) ? p : p < 200 || (p === 200 && end) ? 115.6 + (p - 115.6) * (129.39 / 84.4) : p < 315.6 || (p === 315.6 && end) ? p + CHUTE : 315.6 + CHUTE + (p - 315.6) * (129.39 / 84.4));
  c.stands = base.stands.map(([a, b, ...x]) => [at(a), at(b, true), ...x]);
  c.painted = [[lap - 100, 0, '#ffffff', 'line'], [lap - 110, 0, '#ffffff', 'line']];
  return c;
}
/** where a runner's own meters are along the race, by lane: straight on, or around the two bends from a staggered start */
function placesOf(race, ev, laneW, width) {
  if (ev !== 400) return () => (m) => m;
  const N = 1600, tr = race.track, run = (j) => { const G = new Float64Array(N + 1); for (let i = 0; i < N; i++) G[i + 1] = G[i] + 0.25 * tr.lineFactor(i * 0.25, laneW * (j + 0.5) - width / 2); return G; };
  const L = Array.from({ length: 8 }, (_, j) => run(j)), A = L[0][N];
  return (j) => (m) => {
    const G = L[j], want = G[N] - A + (m * A) / 400;
    if (want <= 0) return want; if (m >= 400) return 400 + (m - 400);
    let lo = 0, hi = N; while (hi - lo > 1) { const c = (lo + hi) >> 1; if (G[c] <= want) lo = c; else hi = c; }
    return (lo + (want - G[lo]) / (G[hi] - G[lo])) * 0.25;
  };
}

// ---------------------------------------------------------------- sound
let ac = null, crowd = null, noise = null;
function wake() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new AudioContext(); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); crowd = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.5;
    crowd.gain.value = 0.015; s.connect(f).connect(crowd).connect(ac.destination); s.start();
  } catch { ac = null; }
}
const roar = (g, s = 0.4) => { if (ac) crowd.gain.setTargetAtTime(g, ac.currentTime, s); };
function hit(freq, dur, vol, q = 1) {
  if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(freq, dur, vol, type = 'square') {
  if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}

// ---------------------------------------------------------------- a race
const pick = { ev: 100, way: 'tap', level: 'college', view: 'chase' };
try { Object.assign(pick, JSON.parse(localStorage.getItem('sprint-trial') ?? '{}')); } catch { /* none kept */ }
/** @type {any} */ let G = null;
const scenes = {};
let seedNo = (Date.now() % 1e6) | 0;

/** eight in their lanes; round 0 a heat, 1 the final (kept: who came through, the best in the middle lanes) */
function makeRace(o, round = 0, kept = null, seed = ++seedNo) {
  const rng = new RNG(seed), S = setup(o.ev, o.way, o.level), L = LEVELS[o.level], course = trackOf(o.ev), D = EVENTS[o.ev].D, laneW = 1.22, width = 9.76;
  const div = o.level === 'hs' ? 'hsB' : o.level === 'pro' ? 'proM' : 'colM', f = makeField(new RNG(seed + 7), { divKey: div, nTeams: 9, level: 70, include: [] }), seen = new Set();
  let ents = f.entrants.filter((e) => !seen.has(e.teamId) && seen.add(e.teamId)).slice(0, 8);
  if (kept) ents = kept.map((k) => k.e);
  const race = new Race({ course, divKey: div, distance: D, entrants: ents, teams: kept ? kept[0].teams : f.teams, playerIds: [ents[0].ath.id], seed, hour: 'day', meetName: 'Trial' });
  const gauss = () => Math.sqrt(-2 * Math.log(rng.next() + 1e-9)) * Math.cos(2 * Math.PI * rng.next()), [T, sd] = L.T[o.ev];
  // the lanes: drawn in a heat, by the heat's times in a final (the quickest in 4, 5, 3, 6)
  const order = kept ? kept.map((k, i) => [k.best, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]) : rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7]);
  const lanes = [3, 4, 2, 5, 6, 7, 1, 0], place = placesOf(race, o.ev, laneW, width);
  const E = EVENTS[o.ev], hurdles = E.n ? Array.from({ length: E.n }, (_, i) => E.first + i * E.space) : null;
  const R = race.runners.map((r, i) => {
    r.lane = lanes[order.indexOf(i)]; r.l = r.lt = r.vl = laneW * (r.lane + 0.5); r.phase = 0.5 * Math.PI;
    const t = kept?.[i].t ?? (i === 0 ? T - sd * 0.35 : T + clamp(gauss(), -1.6, 1.6) * sd - (round ? sd * 0.3 : 0));
    const q = runner(S, { vm: speedFor(S, t), lane: r.lane }); q.t0 = t; q.r = r; q.knock = {};
    q.think = i ? rival(S, gauss, { react: L.react, off: L.off, plan: o.way === 'tap' && !E.long && !E.n ? (rng.next() < 0.45 ? 2 : 1) : 1, nerve: 0.03 + rng.next() * 0.09 }) : null;
    return q;
  });
  const g = { o, S, race, R, me: R[0], round, place, E, L, ents, teams: race.teams, state: 'marks', t: -99, clock: 0, setAt: 0, gunAt: 0, btn: false, push: 1, evs: [], pops: 0, best: kept?.map((k) => k.best) };
  race.trial = { laneW, width, H: L.H, hurdles, place, patches: () => patchesOf(g), closing: () => closingOf(g), downAt: (r, i) => { const k = R[r.idx].knock[i]; return k === undefined ? 0 : clamp((g.t - k) / 0.22, 0.001, 1); } };
  dress(g, 0);
  return g;
}
/** the patches in your lane: the one due and the next two, and the last one as it was hit */
function patchesOf(g) {
  const { S, me } = g, L = [];
  if (g.state !== 'race' && g.state !== 'set' && g.state !== 'marks') return L;
  for (let i = Math.max(0, me.next - 1); i < Math.min(S.marks.length, me.next + 3); i++) {
    const M = S.marks[i], gone = i < me.next; if (S.way === 'hold' && M.k === 'line' && me.m < S.marks[i].at - 45) continue;
    const v = Math.max(me.v, M.k === 'rise' ? me.vm * 0.9 : M.k === 'jump' && i === 0 ? me.vm * 0.85 : me.vm * 0.93), w = halfOf(S, { ...me, push: g.push }, M) * v;
    L.push({ lane: me.r.lane, a: M.at - w, b: M.k === 'line' ? M.at + 0.72 : M.at + w, k: M.k, hit: gone ? me.last?.g ?? 0 : undefined });
  }
  return L;
}

/** the ring closing on your feet: how long until the button is wanted, and whether it is now */
function closingOf(g) {
  const { S, me } = g, M = S.marks[me.next];
  if (!M || g.state !== 'race' || me.phase === 'set' || me.phase === 'done' || me.air) return null;
  const left = (M.at - me.m) / Math.max(me.v, 4);
  return left > 0.85 || left < -0.2 ? null : { lane: me.r.lane, m: me.m, left, on: Math.abs(left) <= halfOf(S, { ...me, push: g.push }, M) };
}

/** what the picture is told: where everyone is, and in what pose */
function dress(g, dt) {
  const { S, race } = g, E = g.E;
  race.t = Math.max(0, g.t);
  for (const q of g.R) {
    const r = q.r, m = q.m, was = q.seen ?? 0, d = m - was; q.seen = m;
    r.s = g.place(r.lane)(m - BACK * (1 - clamp(m / 2.5, 0, 1))); r.v = q.v; r.vEq = q.v; r.done = q.phase === 'done'; r.time = q.time;
    if (q.phase === 'set') { r.tp = { k: 'marks', up: g.state === 'marks' ? 0 : clamp((g.clock - g.setAt) / 0.35, 0, 1) }; q.v = 0; continue; }
    const tied = q.phase === 'done' ? 0 : tiedUp(S, q);
    let low = 0;
    if (E.n) low = clamp(1 - m / 8.5, 0, 1);
    else if (q.phase === 'drive') low = 1 - 0.55 * clamp(m / E.rise, 0, 1); else { q.lowAt ??= [q.t, 1 - 0.55 * clamp(m / E.rise, 0, 1)]; low = q.lowAt[1] * (1 - clamp((q.t - q.lowAt[0]) / 0.75, 0, 1)); }
    // their stride: longer as they rise; between hurdles, three steps
    if (E.n && q.phase !== 'done' && q.next < E.n + 1) {
      if (q.air) r.phase = Math.PI * (0.5 + 0.5 * clamp((m - q.air.m0) / (q.air.m1 - q.air.m0), 0, 1));
      else { const i = q.next, to = i < E.n ? E.first + i * E.space - OFF : null, from = i ? E.first + (i - 1) * E.space + ON : 0;
        if (to === null) r.phase += (Math.PI * d) / 2.25; else { const u = clamp((m - from) / (to - from), 0, 1.05); r.phase = i ? Math.PI * (1 + 3.5 * u) : Math.PI * (0.5 + 8 * u ** 0.72); } }
    } else r.phase += (Math.PI * d) / (q.phase === 'done' ? clamp(q.v * 0.22 + 0.35, 0.7, 2.2) : 1.05 + 1.25 * clamp(m / 38, 0, 1) - 0.25 * tied);
    if (q.air) r.tp = { k: 'hurdle', u: clamp((m - q.air.m0) / (q.air.m1 - q.air.m0), 0, 1), H: g.L.H };
    else r.tp = { k: 'run', low, tied, out: m < 1.6 ? 0.02 + 0.97 * (m / 1.6) : undefined, lean: q.lean ? q.lean * clamp((q.t - q.leanAt) / 0.07, 0, 1) * clamp(1 - (q.t - q.leanAt - 0.3) / 0.35, 0, 1) : 0, walk: q.phase === 'done' && q.v < 4 ? 1 : 0 };
  }
  race.order.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || g.R[b.idx].m - g.R[a.idx].m);
}

/** the race on by dt seconds of real time */
function advance(g, dt, now) {
  g.clock += dt;
  if (g.state === 'set' && g.clock >= g.gunAt) { g.state = 'race'; g.t = -0; g.bang = now; bang(g); }
  if (g.state === 'set' || g.state === 'marks') {
    for (const e of g.evs) { g.btn = e.down; if (e.down && g.state === 'set') { falseStart(g); break; } }
    g.evs.length = 0; return;
  }
  if (g.state !== 'race' && g.state !== 'over') return;
  const T0 = now - dt * 1000; let left = dt + (g.left ?? 0), at = T0;
  while (left >= DT) {
    left -= DT; at += DT * 1000; g.t += DT;
    if (g.evs.length && g.evs[0].at <= at) g.btn = g.evs.shift().down; // (one a step: a quick tap is never lost)
    for (const q of g.R) {
      const was = q.hits.length;
      step(g.S, q, q.think ? q.think(q) : { down: g.btn, push: g.push });
      if (q.hits.length > was) { q.knock[q.hits[was]] = g.t; if (q === g.me) hit(500, 0.16, 0.5); }
    }
    if (g.me.falseStart && g.state === 'race') { falseStart(g); return; }
  }
  g.left = left;
}

// ---------------------------------------------------------------- on the screen
const TOLD = { rise: ['Up too soon', 'Up well', 'Perfect rise'], stride: ['Off', 'Good', 'Spot on'], jump: ['Off', 'Clean', 'Perfect'], line: ['Lean', 'Good lean', 'Great lean'] };
function popOf(n) {
  if (n.g === -1) return [n.k === 'jump' ? 'No takeoff' : 'Missed', '#ff8a6b'];
  if (n.k === 'jump' && !n.g) return [n.x > 0 ? 'Hit it!' : 'Too early', '#ff8a6b'];
  if (n.k === 'rise' && !n.g) return [n.x > 0 ? 'Up too late' : 'Up too soon', '#ff8a6b'];
  if (n.k === 'stride' && !n.g) return [n.x > 0 ? 'Late' : 'Early', '#ff8a6b'];
  return [TOLD[n.k][n.g], n.g === 2 ? '#ffffff' : '#ffd23f'];
}
const say = (big, small = '') => { $('say').innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`; };
function hint(g) {
  const h = g.o.way === 'hold';
  if (g.state === 'marks') return h ? 'Get ready to press and hold' : 'Get ready to tap';
  if (g.E.n) return h ? 'Hold. Let go on each patch, then hold again' : 'Tap on each patch to take off';
  return h ? 'Keep holding. Let go on the patch' : 'Tap on each patch in your lane';
}
function bang(g) { hit(900, 0.35, 0.9, 0.4); hit(180, 0.3, 0.8, 0.6); roar(0.09, 0.15); say('Go!', hint(g)); setTimeout(() => { if (G === g && g.state === 'race' && g.t < 3) say('', ''); }, 1500); }
function falseStart(g) { g.state = 'out'; hit(900, 0.3, 0.8, 0.4); setTimeout(() => hit(900, 0.3, 0.8, 0.4), 220); say('False start'); roar(0.02); setTimeout(() => G === g && results(g), 1200); }
function hudStart(g) {
  $('hud').hidden = false; $('card').hidden = true; $('clock').textContent = '0.00'; $('pop').textContent = '';
  $('who').innerHTML = `${esc(EVENTS[g.o.ev].name)}<small>${g.round ? 'Final' : 'Heat: first four go to the final'}</small>`;
  $('lanes').hidden = false;
  $('lanes').innerHTML = `<li><b></b><span>Lane draw</span><span>${g.round ? 'Heat' : 'Best'}</span></li>` + [...g.R].sort((a, b) => a.r.lane - b.r.lane).map((q) => `<li class="${q === g.me ? 'me' : ''}"><b>${q.r.lane + 1}</b><span>${q === g.me ? 'You' : esc(`${q.r.ath.first?.[0] ?? ''}. ${q.r.ath.last}`)}</span><span>${(g.best?.[q.r.idx] ?? q.t0 + 0.02).toFixed(2)}</span></li>`).join('');
  $('push').hidden = g.o.way !== 'tap'; $('ride').hidden = true; pushTo(g, 1);
  $('form').hidden = g.o.way === 'hold' && !g.E.long;
  $('form').querySelector('span').textContent = g.E.long ? 'Left in your legs' : 'Staying loose';
}
function pushTo(g, p) { g.push = clamp(p, 0, 2); $('push').innerHTML = PUSH.map((n, i) => `<button data-p="${i}" class="${i === g.push ? 'on' : ''}">${n}</button>`).join(''); }
function hud(g) {
  const me = g.me, sc = scenes[g.o.ev];
  if (g.state === 'race') $('clock').textContent = Math.max(0, me.time ?? g.t).toFixed(2);
  if (me.notes.length > g.pops) { const n = me.notes[me.notes.length - 1]; g.pops = me.notes.length; const [t, c] = popOf(n); $('pop').textContent = t; $('pop').style.color = c; g.popAt = g.clock; if (n.g > 0) tone(n.g === 2 ? 880 : 660, 0.08, 0.05); else tone(150, 0.12, 0.06); }
  const x = clamp(me.r._sx ?? 0, 60, sc.W - 60), y = clamp((me.r._sy ?? 100) - 8, 90, sc.H);
  // your tag, over your head: it says how the last press was, then who you are again
  const pop = $('pop'), told = g.clock - (g.popAt ?? -9) < 0.7; if (!told && pop.textContent !== 'You') { pop.textContent = 'You'; pop.style.color = '#ffffff'; } pop.classList.toggle('told', told);
  pop.hidden = g.o.view !== 'side' && !told; pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 4 + (me.phase === 'set' && g.o.view === 'side' ? 0.8 * sc.ppm : 0))}px) translate(-50%, -100%)`;
  // the words before the gun: over the highest head in the picture, clear of everyone
  if (g.state !== 'race' || g.t < 0.05) { let top = sc.H; for (const q of g.R) if (q.r._sy != null && q.r._sx > -20 && q.r._sx < sc.W + 20) top = Math.min(top, q.r._sy); const low = sc.W < 600, at = low ? sc.H - Math.max(...g.R.map((q) => (q.r._sy ?? 0) + 2.1 * (sc.view === 'side' ? sc.ppm : 0))) - (sc.view === 'side' ? 78 : 252) : sc.H - top + (g.o.view === 'side' ? 40 : 18); $('say').style.bottom = `${Math.round(clamp(at, 76, sc.H - 66))}px`; }
  const f = $('form').querySelector('b'), v = g.E.long ? me.tank : 1 - clamp(me.ten, 0, 1); f.style.width = `${v * 100}%`; f.style.background = v > 0.5 ? '#7de08a' : v > 0.25 ? '#ffd23f' : '#e2482f';
  const ride = $('ride'), on = g.o.way === 'hold' && me.phase === 'run' && !g.E.n; ride.hidden = !on;
  if (on) { ride.style.left = `${clamp(x + (g.o.view === 'side' ? 150 : 70), 10, sc.W - 40)}px`; ride.style.top = `${clamp(y + 10, 90, sc.H - 260)}px`; ride.querySelector('.r').style.height = `${(1 - me.line / 1.12) * 100}%`; ride.querySelector('.f').style.height = `${(me.ten / 1.12) * 100}%`; ride.querySelector('.f').style.background = me.over ? '#e2482f' : me.line - me.ten < 0.14 ? '#ffffff' : '#7de08a'; ride.querySelector('.n').style.bottom = `${(me.ten / 1.12) * 100}%`; }
  // your feet
  const p = Math.floor(me.r.phase / Math.PI); if (p !== g.foot && g.state === 'race' && !me.air) { g.foot = p; hit(240 + (p & 1) * 40, 0.05, 0.16, 1.5); }
  if (g.state === 'race' && me.m > g.E.D * 0.55) roar(0.15, 0.6);
  if (g.state === 'race' && g.t > 1.5 && me.m > 6) $('lanes').hidden = true;
}
function results(g) {
  const me = g.me; g.state = 'told'; roar(0.03, 1);
  const L = [...g.R].sort((a, b) => (a.time ?? 99) - (b.time ?? 99)), place = L.indexOf(me) + 1, through = !g.round && place <= 4 && !me.falseStart;
  const c = $('card'); c.hidden = false; $('hud').hidden = true;
  if (me.falseStart || me.time === null) { c.innerHTML = '<h1>False start</h1><p>You went before the gun, or less than a tenth of a second after it. By the real rule you are out, with no second chance.</p><div class="two"><button class="go" id="again">Try again</button><button class="go alt" id="other">Change event</button></div>'; }
  else {
    const n = me.notes, st = n.filter((x) => x.k === 'stride'), ju = n.filter((x) => x.k === 'jump'), rise = n.find((x) => x.k === 'rise'), line = n.find((x) => x.k === 'line'), good = (a) => a.filter((x) => x.g > 0).length, tell = [];
    tell.push(`Off the blocks in ${me.react.toFixed(3)} s${me.react < 0.16 ? ', quick' : me.react > 0.24 ? ', slow' : ''}.`);
    if (rise) tell.push(rise.g === 2 ? 'You rose at the right moment.' : `You rose ${Math.abs(rise.x) < 0.02 ? 'a touch' : `${Math.abs(rise.x).toFixed(2)} s`} too ${rise.x > 0 ? 'late' : 'early'}${me.top < 0.99 ? `, which cost ${((1 - me.top) * 100).toFixed(1)}% of your top speed` : ''}.`);
    if (st.length) tell.push(`${good(st)} of ${st.length} strides on the patch.`);
    if (ju.length) tell.push(`${good(ju)} of ${ju.length} hurdles taken cleanly${me.hits.length ? `, ${me.hits.length} hit` : ''}.`);
    if (g.E.long) tell.push(`First 200 in ${me.splits[1].toFixed(2)}, second in ${(me.time - me.splits[1]).toFixed(2)}.`);
    if (me.tenEnd > 0.62 && g.o.way === 'tap') tell.push('You tied up before the line.'); if (g.o.way === 'hold' && me.top < 0.975 && rise?.g) tell.push('Too long in the red cost you speed.');
    tell.push(line?.g ? 'You leaned at the line.' : 'No lean at the line, or not on time.');
    c.innerHTML = `<h1>${['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'][place - 1]} in ${me.time.toFixed(2)}${through ? '. You are in the final' : ''}</h1><table><tbody>${L.map((q, i) => `<tr class="${q === me ? 'me' : ''} ${!g.round && i === 3 ? 'cut' : ''}"><td>${i + 1}</td><td>${q === me ? 'You' : esc(`${q.r.ath.first ?? ''} ${q.r.ath.last}`)}</td><td>Lane ${q.r.lane + 1}</td><td>${q.time === null ? 'running' : q.time.toFixed(2)}</td></tr>`).join('')}</tbody></table><ul class="notes">${tell.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><div class="two">${through ? '<button class="go" id="final">Run the final</button>' : '<button class="go" id="again">Run it again</button>'}<button class="go alt" id="other">Change event</button></div>`;
  }
  $('other').onclick = menu; if ($('again')) $('again').onclick = () => begin(pick); if ($('final')) $('final').onclick = () => begin(pick, g);
  (($('final') ?? $('again'))).focus({ preventScroll: true });
}

// ---------------------------------------------------------------- the menu, and from it to the gun
function menu() {
  if (G) G.state = 'told';
  $('hud').hidden = true; const c = $('card'); c.hidden = false;
  const row = (k, L, cls = '') => `<div class="row ${cls}">${L.map(([v, b, s]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${String(pick[k]) === String(v)}"><b>${b}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  c.innerHTML = `<h1>Sprints and hurdles trial</h1>${row('ev', [[100, '100 m', '10 seconds'], [400, '400 m', 'pace it'], [110, '110 hurdles', 'ten of them']])}<span class="lab">How you run</span>${row('way', [['tap', 'Tap', 'tap on each patch'], ['hold', 'Hold and let go', 'let go on the patch']], 'w2')}<span class="lab">Level and view</span>${row('level', [['hs', 'High school'], ['college', 'College'], ['pro', 'Pro']])}${row('view', [['chase', 'Behind'], ['side', 'Side']], 'w2')}<button class="go" id="start">To the blocks</button>`;
  c.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { const v = b.dataset.v; pick[b.dataset.k] = b.dataset.k === 'ev' ? +v : v; try { localStorage.setItem('sprint-trial', JSON.stringify(pick)); } catch { /* not kept */ } c.querySelectorAll(`[data-k=${b.dataset.k}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; });
  $('start').onclick = () => begin(pick);
}
/** what the buttons cover at the foot, px: the side view keeps its track above them, on a phone with the words as well */
const insetOf = (o) => (o.view !== 'side' ? 0 : innerWidth < 600 ? 150 : 66);
/** the picture for an event, made once @param {any} g */
async function sceneFor(g) {
  let sc = scenes[g.o.ev];
  if (!sc) sc = scenes[g.o.ev] = new Scene($('cv'), { near: 1.55 });
  sc.view = g.o.view; sc.setRace(g.race); sc.labels = 'none'; sc.follow = g.me.r; sc.insetBottom = insetOf(g.o);
  for (let i = 0; i < 4000 && !sc.warmUp(12); i++) if (i % 2) await nap(0);
  sc.snapCamera(); return sc;
}
async function begin(o, from = null) {
  wake(); $('card').hidden = false; $('card').innerHTML = '<h1>To the blocks…</h1>'; await nap(20);
  let g;
  if (from) {
    const L = [...from.R].sort((a, b) => a.time - b.time).slice(0, 4), fresh = makeRace(o, 1);
    const kept = [from.me, ...L.filter((q) => q !== from.me)].map((q) => ({ e: from.ents[q.r.idx], t: q.t0, best: q.time, teams: { ...from.teams, ...fresh.teams } }));
    const names = new Set(kept.map((k) => k.e.ath.id)); let i = 1;
    while (kept.length < 8) { const q = fresh.R[i++]; if (!names.has(q.r.ath.id)) kept.push({ e: fresh.ents[q.r.idx], t: q.t0, best: q.t0 + 0.04 }); }
    g = makeRace(o, 1, kept);
  } else g = makeRace(o);
  const sc = await sceneFor(g); G = g; hudStart(g); $('stage').scrollIntoView({ block: 'start' }); $('stage').focus({ preventScroll: true });
  say('On your marks', hint(g)); hit(500, 0.05, 0.05); roar(0.012, 0.3);
  g.clock = 0; g.toSet = 2.6;
  return sc;
}
function frame(now) {
  requestAnimationFrame(frame);
  const g = G, dt = Math.min(0.05, (now - (frame.was ?? now)) / 1000); frame.was = now;
  if (!g || g.state === 'told') return;
  pad(g);
  if (g.state === 'marks' && g.clock > g.toSet) { g.state = 'set'; g.setAt = g.clock; g.gunAt = g.clock + 1.5 + Math.random() * 0.9; say('Set'); tone(330, 0.12, 0.05, 'triangle'); roar(0.004, 0.15); }
  advance(g, dt, now); dress(g, dt);
  const sc = scenes[g.o.ev]; sc.view = g.o.view; sc.follow = g.me.r; sc.frame(dt); hud(g);
  if (g.state === 'race' && g.me.time !== null && !g.overAt) g.overAt = g.clock;
  if (g.state === 'race' && g.overAt && g.clock > g.overAt + 2.4 && (g.R.every((q) => q.time !== null) || g.clock > g.overAt + 7)) results(g);
}

// ---------------------------------------------------------------- the button
const press = (down, at = performance.now()) => { const g = G; if (g && g.state !== 'told') g.evs.push({ down, at }); };
let keyDown = false, padWas = {};
addEventListener('keydown', (e) => {
  if (!G || G.state === 'told') return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat && !keyDown) { keyDown = true; press(true, e.timeStamp); } }
  if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); pushTo(G, G.push + 1); } if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); pushTo(G, G.push - 1); }
  if (e.code === 'KeyV') { G.o.view = G.o.view === 'side' ? 'chase' : 'side'; scenes[G.o.ev].view = G.o.view; scenes[G.o.ev].insetBottom = insetOf(G.o); scenes[G.o.ev].snapCamera(); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') { if (keyDown) press(false, e.timeStamp); keyDown = false; } });
$('stage').addEventListener('pointerdown', (e) => {
  const b = e.target.closest?.('#push button'); if (b && G) { pushTo(G, +b.dataset.p); e.preventDefault(); return; }
  if (e.target.closest?.('.card')) return; e.preventDefault(); press(true, e.timeStamp);
});
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => { if (!e.target.closest?.('.card,#push')) press(false, e.timeStamp); });
addEventListener('blur', () => { keyDown = false; press(false); });
$('stage').addEventListener('contextmenu', (e) => e.preventDefault());
function pad(g) {
  let p; try { p = [...navigator.getGamepads()].find(Boolean); } catch { return; } if (!p) return;
  const b = { a: p.buttons[0]?.pressed, u: p.buttons[12]?.pressed || p.axes[1] < -0.6, d: p.buttons[13]?.pressed || p.axes[1] > 0.6 };
  if (!!b.a !== !!padWas.a) press(!!b.a); if (b.u && !padWas.u) pushTo(g, g.push + 1); if (b.d && !padWas.d) pushTo(g, g.push - 1); padWas = b;
}

const PICS = [['set-chase', 'Set, from behind'], ['set-side', 'Set, from the side'], ['drive-chase', 'The drive, from behind'], ['drive-side', 'The drive, from the side'], ['top-chase', 'Top speed, from behind'], ['top-side', 'Top speed, from the side'],
  ['tied-side', 'Tying up near the line'], ['line-side', 'The lean at the line'], ['hurdle-chase', 'Over a hurdle, from behind'], ['hurdle-side', 'Over a hurdle, from the side']];
$('pics').innerHTML = PICS.map(([f, t]) => `<figure><img src="pics/${f}.png" alt="${t}" loading="lazy" width="960" height="540"><figcaption>${t}</figcaption></figure>`).join('');
/** for the pictures and the tests: a race of its own, moved by hand */
window.trial = { makeRace, sceneFor, dress, advance, scenes, step, DT, rival, begin, pick, get G() { return G; } };
menu(); requestAnimationFrame(frame);
