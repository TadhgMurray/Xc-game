// The playable trial: three ways to run the same sprint against the same rivals, on the game's own track and picture (ways.js is the running).
import { courseFor } from '../../js/data/courses.js';
import { SprintMeet } from '../../js/game/sprintMeet.js';
import { sprintPictures } from '../../js/render/sprintDraw.js';
import { Scene } from '../../js/render/scene.js';
import { DT, WAYS, KINDS, clamp, best, kindOf, pull, rival, runner, speedFor, step } from './ways.js';

const $ = (id) => document.getElementById(id), nap = (ms) => new Promise((r) => setTimeout(r, ms)), esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const touch = matchMedia('(pointer: coarse)').matches;
const NAMES = {
  edge: ['Push and float', 'Hold to push. Let go to loosen.'],
  phases: ['Pick your moment', 'Tap to change gear. Four gears, three taps.'],
  level: ['Stay level', touch ? 'Left thumb, right thumb. Both to push.' : 'Left and right keys. Both to push.'],
};
/** under the lane draw: what to do, in one line */
const HOW = {
  edge: { 100: 'The nearer the red, the faster. Touch it and you tie up.', 400: 'Every push brings the red closer. Save some.', 111: 'Be under the white line at each hurdle.' },
  phases: { 100: 'Each gear pulls hard, then fades. Go up when it fades.', 400: 'Drive, float, press, kick. Kick too soon and you die.' },
  level: { 100: 'Off balance is slow. Level, then push.', 400: 'The bends pull you left. Pushing empties your legs.', 111: 'Be in the green at each hurdle.' },
};
const EVENTS = [[100, '100 m'], [400, '400 m'], [111, '110 hurdles']];
const pick = { way: 'edge', ev: 100, view: 'chase' };
try { Object.assign(pick, JSON.parse(localStorage.getItem('sprint-trial-2') ?? '{}')); } catch { /* none kept */ }
const keep = () => { try { localStorage.setItem('sprint-trial-2', JSON.stringify(pick)); } catch { /* not kept */ } };
const bests = (() => { try { return JSON.parse(localStorage.getItem('sprint-trial-2-best') ?? '{}'); } catch { return {}; } })();

// ---------------------------------------------------------------- sound
let ac = null, crowd = null, noise = null;
function wake() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new AudioContext(); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); crowd = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.5; crowd.gain.value = 0.015; s.connect(f).connect(crowd).connect(ac.destination); s.start();
  } catch { ac = null; }
}
const roar = (g, s = 0.4) => { if (ac) crowd.gain.setTargetAtTime(g, ac.currentTime, s); };
function hit(freq, dur, vol, q = 1) {
  if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random()); s.stop(t + dur);
}

// ---------------------------------------------------------------- a race
sprintPictures();
/** @type {any} */ let G = null, scene = null, seed = 1 + ((Date.now() / 1000) % 1e6 | 0), making = 0;
/** eight in lanes. The same seed is the same people with the same day, whichever way they run */
function makeRace(o, no = seed) {
  const meet = new SprintMeet({ course: courseFor('hayward'), ev: o.ev, divKey: 'colM', way: 'hold', heats: 0, field: 78, seed: no, meetName: 'Trial', hour: 'day', me: { first: 'You', last: 'Trial', up: 2, team: { id: 'you', name: 'You', short: 'YOU', colors: ['#d8232a', '#ffffff'] } } });
  const race = meet.race(), S = race.S, kinds = Object.keys(KINDS), way = o.way;
  let n = no * 7 + 11; const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647); rnd(); rnd();
  race.R = race.runners.map((r, i) => {
    const kind = kinds[Math.floor(rnd() * 3)], worth = meet.who[race.ids[i]].worth;
    return runner(S, way, speedFor(S, way, worth, way === 'phases' ? kind : 'even'), { lane: r.lane, kind, seed: rnd() * 6.28 });
  });
  race.minds = race.runners.map((r) => (r.isPlayer ? null : rival(S, way, { react: 0.165, off: 0.25 + rnd() * 0.9, rnd })));
  race.patches = () => []; race.closing = () => null;
  const g = { o, meet, race, S, me: race.R[race.meIdx], state: 'marks', clock: 0, setAt: 0, gunAt: 0, evs: [], bits: 0, trace: [], pops: 0 };
  race.tick = () => {
    race.t += DT; if (g.evs.length) g.bits = g.evs.shift(); // (one a step: a quick tap is never lost)
    race.R.forEach((R, i) => {
      const n0 = R.hits.length; R.t = race.t - DT; step(S, R, race.minds[i] ? race.minds[i](R) : way === 'level' ? g.bits : g.bits ? 1 : 0);
      if (R.hits.length > n0) race.knocks[i][R.hits[n0]] = race.t;
      if (R.time !== null && !race.runners[i].done) race.home(race.runners[i], R);
    });
    const { me } = g; if (me.phase !== 'set' && me.time === null && Math.round(race.t / DT) % 12 === 0) g.trace.push({ m: me.m, v: me.v / me.vm, ten: me.ten, red: me.red, x: me.x, tie: me.tie, tank: me.tank });
    if (race.R.every((R) => R.time !== null)) race.finish();
  };
  race.dress(0); return g;
}

// ---------------------------------------------------------------- on the screen
const say = (big, small = '') => { $('say').innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`; };
const nameOf = (g, i) => (i === g.race.meIdx ? 'You' : `${g.race.runners[i].ath.first[0]}. ${g.race.runners[i].ath.last}`);
/** what you watch and work: one thing for each way */
const GAUGE = {
  edge: (g) => `<div class="g-word" id="g-word"></div><div class="g-bar"><i class="fill" id="g-fill"></i><i class="red" id="g-red"></i>${g.S.hurdles ? `<i class="line" style="left:${WAYS.edge.hurdles.clean * 100}%"></i>` : ''}</div><div class="g-ends"><span>Loose</span><span>Tight</span></div>`,
  phases: (g) => `<div class="g-gears">${WAYS.phases[kindOf(g.S)].names.map((n, i) => `<div id="g${i}"><i></i><b>${n}</b></div>`).join('')}</div>${g.S.long ? '<div class="g-legs"><span>Legs</span><i><b id="g-legs"></b></i></div>' : ''}`,
  level: (g) => `<div class="g-word" id="g-word"></div><div class="g-hands"><div id="g-l">${touch ? '' : '<kbd>&larr;</kbd>'}Long</div><div class="g-beam"><i class="ok" style="--w:${(g.S.hurdles ? WAYS.level.hurdles.clean : 0.3) * 100}%"></i><i class="needle" id="g-n"></i></div><div id="g-r">Quick${touch ? '' : '<kbd>&rarr;</kbd>'}</div></div>${g.S.long ? '<div class="g-legs"><span>Legs</span><i><b id="g-legs"></b></i></div>' : ''}`,
};
function gauge(g) {
  const { me, o, S } = g, word = $('g-word');
  if (o.way === 'edge') {
    $('g-fill').style.width = `${clamp(me.ten, 0, 1) * 100}%`; $('g-red').style.left = `${me.red * 100}%`;
    const near = me.ten / me.red; $('g-fill').style.background = me.tie ? '#e2482f' : near > 0.8 ? '#fff' : near > 0.55 ? '#ffd23f' : '#7de08a';
    const w = g.state !== 'race' ? 'Hold at the gun' : me.tie ? 'Tied up' : g.bits ? near > 0.8 ? 'On the edge' : 'Push' : 'Float'; if (word.textContent !== w) { word.textContent = w; word.className = `g-word${me.tie ? ' bad' : near > 0.8 ? ' hot' : ''}`; }
  } else if (o.way === 'phases') {
    for (let i = 0; i < 4; i++) { const e = $(`g${i}`), c = i === me.gear ? 'on' : i < me.gear ? 'done' : ''; if (e.className !== c) e.className = c; if (i === me.gear) { const p = S.long && i ? 1 : pull(S, me); e.firstChild.style.height = `${p * 100}%`; } }
  } else {
    $('g-n').style.left = `${50 + clamp(me.x, -1, 1) * 48}%`; $('g-n').style.background = me.tie ? '#e2482f' : Math.abs(me.x) < 0.3 ? '#fff' : '#ffd23f';
    $('g-l').className = g.bits & 1 ? 'on' : ''; $('g-r').className = g.bits & 2 ? 'on' : '';
    const w = g.state !== 'race' ? 'Both at the gun' : me.tie ? 'Stumble' : g.bits === 3 ? 'Push' : Math.abs(me.x) < 0.3 ? 'Level' : me.x < 0 ? 'Overstriding' : 'Too choppy'; if (word.textContent !== w) { word.textContent = w; word.className = `g-word${me.tie ? ' bad' : w === 'Push' ? ' hot' : ''}`; }
  }
  if ($('g-legs')) { $('g-legs').style.width = `${me.tank * 100}%`; $('g-legs').style.background = me.tank > 0.4 ? '#7de08a' : me.tank > 0.15 ? '#ffd23f' : '#e2482f'; }
}
function hudStart(g) {
  $('hud').hidden = false; $('card').hidden = true; $('clock').textContent = '0.00'; $('gauge').innerHTML = GAUGE[g.o.way](g); $('gauge').className = g.o.way;
  const b = bests[`${g.o.way}${g.o.ev}`]; $('who').innerHTML = `${NAMES[g.o.way][0]}<small>${b ? `Your best ${b.toFixed(2)}` : EVENTS.find((e) => e[0] === g.o.ev)[1]}</small>`;
  $('lanes').hidden = false; lanes(g);
}
function lanes(g) {
  const { race } = g, run = g.state === 'race', L = run ? race.order.map((r) => r.idx) : race.R.map((_, i) => i).sort((a, b) => race.R[a].lane - race.R[b].lane);
  $('lanes').innerHTML = L.map((i, k) => `<li class="${i === race.meIdx ? 'me' : ''}"><b>${run ? k + 1 : race.R[i].lane + 1}</b><span>${esc(nameOf(g, i))}</span><span>${run ? race.R[i].time?.toFixed(2) ?? '' : g.meet.who[race.ids[i]].mark.toFixed(2)}</span></li>`).join('');
}
function hud(g) {
  const { me, race } = g, r = race.player;
  if (g.state === 'race') $('clock').textContent = Math.max(0, me.time ?? race.t).toFixed(2);
  gauge(g);
  while (me.notes.length > g.pops) { const n = me.notes[g.pops++]; let w = '', c = '#fff';
    if (n.k === 'tie') { w = g.o.way === 'edge' ? 'Tied up!' : 'Stumble!'; c = '#ffd23f'; hit(140, 0.3, 0.6, 0.7); } else if (n.k === 'jump') { w = n.g ? '' : 'Hit it!'; if (!n.g) hit(500, 0.16, 0.5); } else { w = WAYS.phases[kindOf(g.S)].names[n.i]; hit(300 + n.i * 90, 0.14, 0.4, 2); }
    if (w) { $('pop').textContent = w; $('pop').style.color = c; g.popAt = g.clock; } }
  const told = g.clock - (g.popAt ?? -9) < 0.8, side = scene.view === 'side'; $('pop').hidden = !told && !(side && g.state !== 'race'); if (!told) { $('pop').textContent = 'You'; $('pop').style.color = '#fff'; }
  $('pop').style.transform = `translate(${Math.round(clamp(r._sx ?? 0, 50, scene.W - 50))}px,${Math.round(clamp((r._sy ?? 100) - 8, 80, scene.H))}px) translate(-50%,-100%)`;
  const p = Math.floor(r.phase / Math.PI); if (p !== g.foot && g.state === 'race' && !me.air) { g.foot = p; hit(240 + (p & 1) * 40, 0.05, 0.15, 1.5); }
  if (g.state === 'race' && me.m > race.D * 0.55) roar(0.15, 0.6);
  if (g.state === 'race' && g.clock - (g.boardAt ?? 0) > 0.3) { g.boardAt = g.clock; lanes(g); $('hud').classList.toggle('run', g.clock - g.goAt > 1.5); const p = r.curPlace; $('who').lastChild.textContent = `${p}${['th', 'st', 'nd', 'rd'][p] ?? 'th'} of 8`; }
}
/** your race as a line: where it was won and lost */
function strip(g) {
  const c = $('strip'), W = c.width = c.clientWidth * 2, H = c.height = c.clientHeight * 2, x = c.getContext('2d'), X = (m) => (m / g.race.D) * W, { S, o, me, trace: T } = g;
  x.fillStyle = '#151b2e'; x.fillRect(0, 0, W, H); x.lineWidth = 4; x.lineJoin = 'round'; x.font = '26px "Jersey 15"';
  const line = (f, col, w = 4) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); T.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](X(p.m), f(p))); x.stroke(); };
  if (S.hurdles) { x.fillStyle = '#ffffff2e'; for (const [i, h] of g.race.hurdlesAt.entries()) { x.fillStyle = me.hits.includes(i) ? '#e2482f' : '#ffffff40'; x.fillRect(X(h) - 2, 0, 4, H); } }
  if (o.way === 'edge') {
    const Y = (v) => H - 6 - v * (H - 12); x.fillStyle = '#7d2519'; x.beginPath(); x.moveTo(0, 0); T.forEach((p) => x.lineTo(X(p.m), Y(p.red))); x.lineTo(W, 0); x.fill(); line((p) => Y(p.ten), '#ffd23f', 5);
  } else if (o.way === 'phases') {
    const Y = (p) => H - 4 - clamp((p.v - 0.45) / 0.6, 0, 1) * (H - 40); line(Y, '#ffd23f', 5);
    best(S, me.kind).forEach((m) => { x.fillStyle = '#7de08a'; x.fillRect(X(m) - 3, 0, 6, H); }); me.shifts.forEach((m) => { x.fillStyle = '#fff'; x.fillRect(X(m) - 3, H * 0.4, 6, H); });
  } else {
    const Y = (v) => H / 2 + v * (H / 2 - 6), z = (S.hurdles ? WAYS.level.hurdles.clean : 0.3); x.fillStyle = '#2c5a35'; x.fillRect(0, Y(-z), W, Y(z) - Y(-z)); line((p) => Y(clamp(p.x, -1, 1)), '#ffd23f', 5);
  }
}
const KEY = { edge: 'How tight you were. Dark red is where you tie up.', phases: 'Your speed. White: where you changed. Green: the best places for this runner.', level: 'Your balance. Green is level; up is overstriding, down is choppy.' };
const tabs = () => `<div class="tabs">${Object.entries(NAMES).map(([k, [n]], i) => `<button data-way="${k}" aria-pressed="${pick.way === k}"><b>${i + 1}. ${n}</b></button>`).join('')}</div>`;
const evs = () => `<div class="seg">${EVENTS.map(([k, n]) => `<button data-ev="${k}" aria-pressed="${pick.ev === k}" ${k === 111 && pick.way === 'phases' ? 'disabled' : ''}>${n}</button>`).join('')}<button data-view aria-pressed="false">${pick.view === 'side' ? 'Side view' : 'From behind'}</button></div>`;
function card(html) {
  const c = $('card'); c.hidden = false; $('hud').hidden = true; c.innerHTML = html;
  c.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.way) { pick.way = d.way; if (pick.way === 'phases' && pick.ev === 111) pick.ev = 100; keep(); menu(); } else if (d.ev) { pick.ev = +d.ev; keep(); menu(); } else if ('view' in d) { pick.view = pick.view === 'side' ? 'chase' : 'side'; keep(); b.textContent = pick.view === 'side' ? 'Side view' : 'From behind'; } else if (d.go) { if (d.go === 'new') seed++; begin(); }
  };
  c.querySelector('.go')?.focus({ preventScroll: true });
}
const drill = (w) => `<div class="how ${w}">${w === 'edge' ? '<i class="fill"></i><i class="red"></i>' : w === 'phases' ? '<i></i><i></i><i></i><i></i>' : '<i class="ok"></i><i class="needle"></i>'}</div>`;
function menu() {
  if (G) G.state = 'told';
  const hur = pick.way === 'phases' ? '<p class="fine">Hurdles aren’t built for this one. The gears would be the run to the first, the rhythm between, and the run in.</p>' : '';
  card(`<h1>Three ways to sprint</h1>${tabs()}<div class="what">${drill(pick.way)}<p><b>${NAMES[pick.way][1]}</b><br>${HOW[pick.way][pick.ev]}</p></div>${evs()}${hur}<button class="go" data-go="run">To the blocks</button>`);
}
function results(g) {
  g.state = 'told'; roar(0.03, 1); const { race, me } = g, rows = race.rows(), my = rows.find((r) => r.i === race.meIdx), k = `${g.o.way}${g.o.ev}`, was = bests[k], pb = !was || my.time < was;
  if (pb) { bests[k] = my.time; try { localStorage.setItem('sprint-trial-2-best', JSON.stringify(bests)); } catch { /* not kept */ } }
  const say1 = g.o.way === 'edge' ? (me.ties ? `Tied up ${me.ties === 1 ? 'once' : `${me.ties} times`}.` : 'Never tied up.') : g.o.way === 'phases' ? `${KINDS[me.kind].name}.` : (me.ties ? `${me.ties} stumble${me.ties > 1 ? 's' : ''}.` : 'No stumbles.');
  card(`<h1>${['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'][my.place - 1]} in ${my.time.toFixed(2)}${pb && was ? ' <em>Your best</em>' : ''}</h1><canvas id="strip"></canvas><p class="fine">${KEY[g.o.way]} ${say1}${g.S.hurdles ? ` ${me.hits.length ? `${me.hits.length} of 10 hurdles hit.` : 'No hurdles hit.'}` : ''}</p>
  <div class="two"><button class="go" data-go="run">Again</button><button class="go alt" data-go="new">New rivals</button></div>${tabs()}<ol class="res">${rows.map((r) => `<li class="${r.i === race.meIdx ? 'me' : ''}"><b>${r.place}</b><span>${esc(nameOf(g, r.i))}</span><span>${r.time.toFixed(2)}</span></li>`).join('')}</ol>`);
  strip(g);
}

// ---------------------------------------------------------------- from the menu to the gun
const inset = () => ($('gauge').offsetHeight || 90) + 18;
/** what of the picture the gauge covers, where that matters */
const over = () => (pick.view === 'side' || innerHeight < 520 ? inset() : 0);
async function begin() {
  wake(); const no = ++making; $('card').hidden = false; $('hud').hidden = true; $('card').innerHTML = '<h1>To the blocks</h1>'; await nap(20);
  const g = makeRace({ ...pick }); scene ??= new Scene($('cv'), { near: 1.55 });
  hudStart(g); $('hud').hidden = true; $('card').hidden = false;
  scene.view = pick.view; scene.setRace(g.race); scene.labels = 'none'; scene.follow = g.race.player; $('hud').hidden = false; scene.insetBottom = over(); $('hud').hidden = true;
  for (let i = 0; i < 4000 && !scene.warmUp(12); i++) if (i % 2) await nap(0);
  if (no !== making) return;
  scene.snapCamera(); G = g; held.clear(); rack(g); $('stage').focus({ preventScroll: true }); $('stage').scrollIntoView({ block: 'start' });
}
function rack(g) {
  $('hud').classList.remove('run');
  $('hud').hidden = false; $('card').hidden = true; g.state = 'marks'; g.clock = 0; g.evs.length = 0; g.bits = 0;
  say(g.o.way === 'phases' ? KINDS[g.me.kind].name : 'On your marks', g.o.way === 'phases' && !g.S.long ? { starter: 'Strong early gears. Flat out is short', even: 'No weak gear', finisher: 'Slow to rise. Flat out is long' }[g.me.kind] : g.o.way === 'phases' ? { starter: 'Less in the legs', even: 'On your marks', finisher: 'More in the legs' }[g.me.kind] : HOW[g.o.way][g.o.ev]);
  roar(0.012, 0.3);
}
function falseStart(g) { g.state = 'false'; g.falseAt = g.clock; hit(900, 0.3, 0.8, 0.4); setTimeout(() => hit(900, 0.3, 0.8, 0.4), 220); say('False start', 'Everyone back'); }
function advance(g, dt) {
  g.clock += dt; const { race } = g, S0 = g.state;
  if (S0 === 'marks' && g.clock > (g.runs ? 1.4 : 2.7)) { g.state = 'set'; g.setAt = g.clock; g.gunAt = g.clock + 1.2 + Math.random() * 0.8; say('Set'); roar(0.004, 0.15); }
  if (S0 === 'false' && g.clock > g.falseAt + 1.5) { const f = G = makeRace(g.o); f.runs = 1; scene.setRace(f.race); scene.follow = f.race.player; scene.labels = 'none'; hudStart(f); rack(f); return; }
  if (g.state === 'marks' || g.state === 'set' || g.state === 'false') {
    if (g.state === 'set' && g.evs.some((b) => b)) { falseStart(g); }
    if (g.state !== 'race') g.evs.length = 0;
    race.up = g.state === 'marks' ? 0 : clamp((g.clock - g.setAt) / 0.35, 0, 1); race.dress(0);
    if (g.state === 'set' && g.clock >= g.gunAt) { g.state = 'race'; g.goAt = g.clock; hit(900, 0.35, 0.9, 0.4); hit(180, 0.3, 0.8, 0.6); roar(0.09, 0.15); say('Go!'); }
    return;
  }
  race.step(dt); if (g.clock > g.goAt + 0.8) $('say').textContent = '';
  if (g.me.falseStart) { falseStart(g); return; }
  if (g.me.time !== null) { g.overAt ??= g.clock; if (g.clock > g.overAt + 1.5 && (race.done || g.clock > g.overAt + 5)) { for (let i = 0; i < 240 * 60 && !race.done; i++) race.tick(); results(g); } }
}
function frame(now) {
  requestAnimationFrame(frame); const g = G, dt = Math.min(0.05, (now - (frame.was ?? now)) / 1000); frame.was = now;
  pads(); if (!g || g.state === 'told') return;
  advance(g, dt); if (G !== g || g.state === 'told') return; scene.frame(dt); hud(g);
}

// ---------------------------------------------------------------- keys, thumbs, a controller: which hands are down
/** what holds each @type {Map<string, number>} */ const held = new Map();
const change = (k, bit) => { const g = G; if (bit) held.set(k, bit); else held.delete(k); if (!g || g.state === 'told') return; let b = 0; for (const v of held.values()) b |= v; g.last ??= 0; if (b !== g.last || bit) { g.last = b; g.evs.push(b); } };
const KEYS = { Space: 3, Enter: 3, ArrowUp: 3, ArrowLeft: 1, KeyA: 1, ArrowRight: 2, KeyD: 2 };
const live = () => G && G.state !== 'told';
addEventListener('keydown', (e) => {
  if (!live()) return; const b = KEYS[e.code];
  if (b) { e.preventDefault(); if (!e.repeat) change(e.code, b); } else if (e.code === 'KeyV' && !e.repeat) { pick.view = scene.view = scene.view === 'side' ? 'chase' : 'side'; keep(); scene.insetBottom = over(); scene.snapCamera(); } else if (e.code === 'Escape') menu();
});
addEventListener('keyup', (e) => { if (held.has(e.code)) change(e.code, 0); });
$('stage').addEventListener('pointerdown', (e) => { if (!live() || e.target.closest('.card, #quit')) return; e.preventDefault(); const r = $('stage').getBoundingClientRect(); change(`p${e.pointerId}`, e.clientX - r.left < r.width / 2 ? 1 : 2); });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => { if (held.has(`p${e.pointerId}`)) change(`p${e.pointerId}`, 0); });
addEventListener('blur', () => { for (const k of [...held.keys()]) change(k, 0); });
addEventListener('resize', () => scene?.resize());
$('stage').addEventListener('contextmenu', (e) => e.preventDefault()); $('quit').onclick = menu;
let padA = false;
function pads() {
  let p; try { p = [...navigator.getGamepads()].find(Boolean); } catch { return; } if (!p) return; const d = (i) => !!p.buttons[i]?.pressed, x = p.axes[0] ?? 0;
  const want = { a: d(0) || d(1) ? 3 : 0, l: d(4) || d(6) || d(14) || x < -0.5 ? 1 : 0, r: d(5) || d(7) || d(15) || x > 0.5 ? 2 : 0 };
  if (!live()) { if (want.a && !padA && !$('card').hidden) $('card').querySelector('.go')?.click(); padA = !!want.a; return; }
  padA = !!want.a; for (const [k, b] of Object.entries(want)) if ((held.get(`g${k}`) ?? 0) !== b) change(`g${k}`, b);
}
/** for the tests */
window.trial = { makeRace, best, rival, pick, begin, change, get G() { return G; }, get scene() { return scene; } };
menu(); requestAnimationFrame(frame);
