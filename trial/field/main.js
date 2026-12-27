// The trial: choosing an event, the attempts one after another, what is said between them, and the button.
import * as R from './rules.js';
import { Ground, Stage } from './stage.js';
import { Discus, High, Long } from './events.js';
import { Heights, Series } from './contest.js';
import { Audio } from './audio.js';
import { STILLS } from './stills/list.js';

const $ = (s) => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const f2 = (v) => v.toFixed(2), nth = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
const EV = { long: { C: Long, name: 'Long jump', act: 'Jump', noun: 'jump' }, high: { C: High, name: 'High jump', act: 'Jump', noun: 'jump' }, discus: { C: Discus, name: 'Discus', act: 'Throw', noun: 'throw' } };
const WHAT = ['Slowest, easiest to time. Least distance.', 'A steady one.', 'Quick. A full mark if you time it.', 'Fastest, hardest to time. The most there is.'], WHATH = ['Slowest, easiest to time. Least height.', ...WHAT.slice(1)];
const audio = new Audio(), images = {}, S = new Stage($('#stage')); let G = null; // (the competition being played)
const opts = { ev: 'long', sex: 'M', level: 1 };
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const load = (n) => (images[n] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `img/${n}.png`; }));

const KITS = [{ primary: '#c4361f', secondary: '#fffbef', shorts: '#1a1f30' }];
const LOOK = { M: { skin: '#a86d47', hair: '#20150f', shoe: '#ffd23f', hairStyle: 'short', band: true }, F: { skin: '#c98d62', hair: '#3a2214', shoe: '#ffd23f', hairStyle: 'pony', band: true } };

// ------------------------------------------------------------------ one attempt
/** play one through; what it came to */
function attempt(push, bar, marks) {
  const E = EV[G.ev]; for (const g of Object.values(S.gs)) g.reset();
  const sc = new E.C(G.me, push, R.formOf(G.ev, Math.random), audio, marks, bar); sc.grounds = { far: S.far }; G.sc = sc; G.fast = false; document.body.dataset.state = 'play';
  return new Promise((ok) => { G.done = ok; });
}
let last = 0;
function advance(now) { const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (!G?.sc || G.paused) return; const sc = G.sc; sc.step(dt); S.tick(dt); if (sc.over && G.done) { const d = G.done; G.done = null; d(sc); } }
const FR = [];
function frame(now) {
  requestAnimationFrame(frame); pad(); if (!G || document.hidden) { last = now; return; }
  if (now > last) advance(now); if (!G?.sc) return; const t = performance.now(); S.fit(); G.sc.draw(S); S.end(); overlay(); FR.push(performance.now() - t); if (FR.length > 240) FR.shift();
}
/** what is drawn over the picture: the strip that says when, and the result */
function overlay() {
  const x = S.x, sc = G.sc, L = sc.lane(), W = S.Wu, Hh = S.Hu; x.setTransform(S.u, 0, 0, S.u, 0, 0);
  if (L) {
    const w = Math.min(W - 24, 820), X = (W - w) / 2, Y = S.tall ? 690 + 64 : Hh - 118, h = 58, px = Math.min(440, w * 0.7), now = X + Math.min(150, w * 0.24), at = (t) => now + t * px, clip = (a, b) => [Math.max(X, a), Math.min(X + w, b)];
    x.fillStyle = '#10152a'; x.fillRect(X - 4, Y - 4, w + 8, h + 8); x.fillStyle = '#222a43'; x.fillRect(X, Y, w, h);
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    const box = (a, b, c, y = 0, H2 = h) => { const [p, q] = clip(a, b); if (q > p) { x.fillStyle = c; x.fillRect(Math.round(p), Y + y, Math.max(3, Math.round(q - p)), H2); } };
    if (L.tap !== null && L.tap !== undefined) { box(at(L.tap - L.early), at(L.tap + L.early), '#8a7419'); box(at(L.tap - L.early * 0.45), at(L.tap + L.early * 0.45), '#ffd23f'); }
    const [a, d] = L.hold, e = a + d; box(L.held ? now : at(a), at(e), '#5c6a96', 20, h - 40);
    if (!L.held) { box(at(a - L.early), at(a + (L.both ? L.early : 0.1 * 0.2 * L.early * 10)), '#8a7419'); box(at(a - L.early * 0.45), at(a + (L.both ? L.early * 0.45 : L.early * 0.2)), '#ffd23f'); if (L.red) box(at(a + L.early * 0.5), at(a + L.early * 0.5) + 14, '#d6331f'); }
    box(at(e - L.win * 2), at(e + L.win * 2), '#1f6b2a'); box(at(e - L.win), at(e + L.win), '#5dff6a');
    x.restore(); x.fillStyle = '#fffbef'; x.fillRect(now - 3, Y - 10, 6, h + 20); x.beginPath(); x.moveTo(now - 12, Y - 18); x.lineTo(now + 12, Y - 18); x.lineTo(now, Y - 4); x.fill();
    x.textAlign = 'center'; const lab = (t, X2, c) => { if (X2 > X + 20 && X2 < X + w - 10) S.text(t, X2, Y - 14, 28, c); };
    if (L.tap !== null && L.tap !== undefined && L.tap > 0.1) lab('Tap', at(L.tap), '#ffd23f');
    if (!L.held && a > 0.1) lab(L.tap === undefined || L.tap === null || at(a) - at(L.tap) > 150 ? L.press : 'Hold', at(a), '#ffd23f'); if (L.held ? at(e) - now > 40 : at(e) - at(a) > 90) lab('Let go', at(e), '#8dff96');
    x.textAlign = 'center'; S.text(L.held ? 'Holding…' : `${R.PUSH[sc.push]}`, X + w / 2, Y + h + 36, 26, '#fffbef'); if (S.tall) S.text(sc.lane()?.held ? 'Hold on…' : 'Press anywhere down here', W / 2, Math.min(Hh - 60, 690 + 330), 30, '#8d97bb');
  }
  if (sc.said && sc.blip > 0) { x.textAlign = 'center'; S.text(sc.said, W / 2, (S.tall ? 690 : Hh) * 0.36, 54, sc.said === 'Good' ? '#8dff96' : '#ffb3a3'); }
  sc.inset?.();
  if (sc.result) { const r = sc.result, bad = r.foul || r.clear === false, t = r.foul ?? (r.clear === undefined ? f2(r.mark) : r.clear ? 'Clear' : 'Miss'); x.textAlign = 'center'; S.text(t, W / 2, S.tall ? 235 : 210, 130, bad ? '#ff9b87' : '#fffbef'); }
}

// ------------------------------------------------------------------ the button
let down = false;
function press(at) {
  audio.wake(); if (G?.sc && document.body.dataset.state === 'play') { catchUp(at); if (!G.sc.result) { if (!down) G.sc.press(); down = true; } else if (G.sc.since > 0.35) G.sc.over = true; } else if (G?.skip) G.skip();
}
function release(at) { if (down && G?.sc) { catchUp(at); G.sc.release(); } down = false; }
/** run the picture on to the very moment the button moved, not the next frame */
const catchUp = (at) => { const n = performance.now(); if (at > last && at <= n + 1) advance(at); };
const menuKeys = (k) => { // the panels: up and down choose, the button goes
  const p = $('#panel'), list = [...p.querySelectorAll('[data-pick]')]; if (p.hidden || !list.length) return false; const i = list.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  if (k === 'next' || k === 'back') { list[Math.max(0, Math.min(list.length - 1, i + (k === 'next' ? 1 : -1)))].click(); return true; } return false;
};
const go = () => { const b = $('#panel:not([hidden]) .go'); if (b) { b.click(); return true; } return false; };
const ACT = new Set(['Space', 'Enter', 'NumpadEnter']);
addEventListener('keydown', (e) => {
  if (document.body.dataset.state === 'menu') return; if (e.code === 'Escape') return leave();
  if (ACT.has(e.code)) { e.preventDefault(); if (e.repeat) return; if (document.activeElement?.id === 'mute' || document.activeElement?.id === 'leave') { document.activeElement.click(); return; } if (!go()) press(e.timeStamp); }
  else if (/^(ArrowRight|ArrowUp|KeyD|KeyW)$/.test(e.code)) { if (menuKeys('next')) e.preventDefault(); } else if (/^(ArrowLeft|ArrowDown|KeyA|KeyS)$/.test(e.code)) { if (menuKeys('back')) e.preventDefault(); } else if (e.code === 'KeyP') $('#panel:not([hidden]) .pass')?.click();
});
addEventListener('keyup', (e) => { if (ACT.has(e.code)) { if (G) e.preventDefault(); release(e.timeStamp); } });
addEventListener('blur', () => release(performance.now()));
$('#play').addEventListener('pointerdown', (e) => { if (e.target.closest('button, #panel')) return; e.preventDefault(); press(e.timeStamp); });
addEventListener('pointerup', (e) => release(e.timeStamp)); addEventListener('pointercancel', (e) => release(e.timeStamp)); $('#play').addEventListener('contextmenu', (e) => e.preventDefault());
let was = [];
function pad() {
  let p = null; try { p = [...(navigator.getGamepads?.() ?? [])].find((q) => q?.connected); } catch { return; } if (!p) return; const b = p.buttons.map((q) => q.pressed), y = p.axes[1] ?? 0, x = p.axes[0] ?? 0; b[12] ||= y < -0.6; b[13] ||= y > 0.6; b[14] ||= x < -0.6; b[15] ||= x > 0.6;
  const hit = (i) => b[i] && !was[i], menu = document.body.dataset.state === 'menu';
  if (hit(0)) { if (menu) (document.activeElement?.matches('button') ? document.activeElement : $('#start')).click(); else if (!go()) press(performance.now()); } if (!b[0] && was[0]) release(performance.now());
  if (hit(12) || hit(15)) { if (menu) step(1 * (hit(12) ? -1 : 1)); else menuKeys('next'); } if (hit(13) || hit(14)) { if (menu) step(hit(13) ? 1 : -1); else menuKeys('back'); } if (hit(2)) $('#panel:not([hidden]) .pass')?.click(); if (hit(9)) leave(); was = b;
}
/** the start screen from a controller: along its buttons */
const step = (d) => { const L = [...document.querySelectorAll('#menu button')], i = L.indexOf(document.activeElement); (L[(i + d + L.length) % L.length] ?? L[0]).focus(); };

// ------------------------------------------------------------------ between attempts
const panel = $('#panel');
function show(...kids) { panel.replaceChildren(...kids.filter(Boolean)); panel.hidden = false; document.body.dataset.state = 'between'; }
/** the table: the first ones, and you wherever you are */
function board(rows, n = 8) {
  const t = el('ol', 'board'), me = rows.findIndex((r) => r.you), top = rows.slice(0, me >= n ? n - 1 : n); if (me >= n) top.push(rows[me]);
  for (const r of top) { const li = el('li', `${r.you ? 'you' : ''}${r.now ? ' now' : ''}${r.cut ? ' cut' : ''}`); li.append(el('b', '', String(r.place)), el('span', '', r.name), el('i', '', r.log ?? ''), el('em', '', r.mark)); t.append(li); } return t;
}
const rowsOf = (now) => { const C = G.C, high = G.ev === 'high'; return C.table().map((p, i) => ({ you: p.you, name: p.name, place: p.best ? (high ? C.place(p) : i + 1) : '–', mark: p.best ? f2(p.best) : '–', now: p === now, log: high ? C.marks(p).toUpperCase() : '', cut: !high && i === 7 && !C.final })); };
/** what you need now, in a line or two */
function need() {
  const C = G.C, me = C.me;
  if (G.ev === 'high') { const T = C.table(), l = T[0].you ? T[1] : T[0], k = C.marks(me).length; return [`The bar is at ${f2(C.bar)}. ${k ? `${3 - k} ${3 - k === 1 ? 'try' : 'tries'} left.` : 'Three tries.'}`, l.best ? (T[0].you && me.best ? `You lead. ${l.name} has ${f2(l.best)}.` : ((n) => (n > 1 ? `${n} are level on ${f2(T[0].best)}.` : `${T[0].name} leads with ${f2(T[0].best)}.`))(T.filter((q) => C.place(q) === 1).length)) : `Your best is about ${f2(me.M)}.`]; }
  const T = C.table(), i = T.indexOf(me), up = T[i - 1], left = (C.final ? 6 : 3) - C.round, tries = `${left === 1 ? 'Last' : left} ${EV[G.ev].noun}${left === 1 ? '' : 's'}${C.final ? '' : left === 1 ? ' before the cut' : ' to make the last eight'}.`;
  if (!T[0].best) return [tries, `Your best is about ${f2(me.M)}.`];
  if (!me.best) return [tries, C.round ? 'Nothing measured yet: a safe one counts.' : `${T[0].name} leads with ${f2(T[0].best)}.`];
  if (!i) return [tries, `You lead with ${f2(me.best)}. ${T[1].name} has ${f2(T[1].best)}.`];
  const a = [`${nth(i + 1)} with ${f2(me.best)}. ${nth(i)} is ${f2(up.best)}.`]; if (!C.final) a.push(i > 7 ? `8th goes through: ${f2(T[7].best)}.` : i < 7 ? '' : 'You hold the last place in the final.'); return [tries, a.filter(Boolean).join(' ')];
}
/** choose how hard, and go. The push, or 'pass' */
function choose({ title, lines, act, pass, warm, said }) {
  return new Promise((ok) => {
    const pick = el('div', 'push'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'How hard to push'); const what = el('p', 'what'), set = (i) => { G.push = i; [...pick.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); what.textContent = (G.ev === 'high' ? WHATH : WHAT)[i]; };
    R.PUSH.forEach((n, i) => { const b = el('button', 'pick', n); b.type = 'button'; b.dataset.pick = i; b.style.setProperty('--win', `${[100, 72, 50, 32][i]}%`); b.append(el('i')); b.onclick = () => { audio.wake(); audio.tick(); set(i); }; pick.append(b); }); set(G.push);
    const g = el('button', 'go', act); g.type = 'button'; const done = (v) => { panel.hidden = true; ok(v); }; g.onclick = () => { audio.wake(); done(G.push); };
    const row = el('div', 'row'); row.append(g); if (pass) { const p = el('button', 'pass', pass); p.type = 'button'; p.onclick = () => done('pass'); row.append(p); }
    const l = el('div', 'left'); if (said) l.append(el('p', 'said', said)); l.append(el('h2', '', title), ...lines.map((t) => el('p', '', t)), el('h3', '', 'How hard?'), pick, what, row); show(l, warm ? null : board(rowsOf(), 8));
  });
}
/** the others, one after another, quickly; a press goes straight past them */
async function others() {
  const C = G.C, g = G; let p, fast = false, said = null; const top = el('p', 'news', ' '), list = el('div'); g.skip = () => { fast = true; }; const l = el('div', 'left'); l.append(el('h2', '', G.ev === 'high' ? 'The others' : C.final ? 'The final' : `Round ${C.round + 1}`), top, el('p', 'hint', 'Press to skip'));
  while ((p = C.up()) && !p.you) {
    const high = G.ev === 'high', bar = high ? C.bar : 0, r = C.auto(p); if (G !== g) return null; if (fast) continue;
    top.textContent = high ? `${p.name} ${r.clear ? 'clears' : p.out ? 'goes out at' : 'misses'} ${f2(bar)}` : r.foul ? `${p.name}: ${r.foul.toLowerCase()}` : `${p.name} ${f2(r.mark)}${r.better ? `, ${nth(C.place(p))}` : ''}`; top.className = `news ${r.foul || r.clear === false ? 'bad' : r.better ? 'good' : ''}`;
    list.replaceChildren(board(rowsOf(p), 8)); if (panel.hidden || !panel.contains(top)) show(l, list); if (r.better) audio.tick(); for (let i = 0; i < 9 && !fast; i++) await wait(high ? 50 : 55); if (G !== g) return null;
  }
  g.skip = null; return p;
}

// ------------------------------------------------------------------ a whole competition
async function play() {
  const { ev, sex, level } = opts, E = EV[ev], M = R.LEVELS[level][sex][ev], names = { long: ['long'], high: ['high'], discus: ['ring', M < 48 ? 'near' : 'far'] }[ev]; audio.wake();
  const me = { name: 'You', M, you: true, look: LOOK[sex], kit: KITS[0], h: { M: { long: 1.84, high: 1.92, discus: 1.93 }, F: { long: 1.74, high: 1.8, discus: 1.8 } }[sex][ev] };
  const g = (G = { ev, me, push: 1 }); $('#menu').hidden = true; $('#play').hidden = false; panel.hidden = true; document.body.dataset.state = 'between'; S.gs = {}; for (const n of names) { const gr = new Ground(n, await load(n)); E.C.dress(gr, M); S.gs[n] = gr; } S.far = S.gs.near ?? S.gs.far; S.zoom = { long: 1.35, high: 1.35, discus: 1 }[ev]; S.low = ev === 'long' ? 0.95 : 0.55; if (G !== g) return;
  try { await document.fonts.load('30px "Jersey 15"'); } catch { /* it draws in another font */ }
  G.C = ev === 'high' ? new Heights([...R.fieldOf(sex, M, Math.random, ev), me], R.barsFor(M), Math.random) : new Series(ev, [...R.fieldOf(sex, M, Math.random, ev), me], Math.random);
  $('#where').textContent = `${E.name} · ${R.LEVELS[level].name}`; const idle = () => { const s = new E.C(me, g.push, 1, audio, [], G.C.bar); s.wait = 9; s.step = () => {}; for (const q of Object.values(S.gs)) q.reset(); G.sc = s; }; idle();
  // a go that doesn't count, for as long as they want one
  let said = null; for (;;) { const c = await choose({ title: 'Warm-up', lines: [E.C.how, 'This one doesn’t count.'], act: said ? 'Again' : `Try one`, pass: 'Start the competition', warm: true, said }); if (G !== g) return; if (c === 'pass') break; const s = await attempt(c, ev === 'high' ? G.C.bars[1] : 0, []); if (G !== g) return; said = tell(s); }
  said = null; const C = G.C;
  for (;;) {
    const p = await others(); if (G !== g) return; if (!p) break; const high = ev === 'high', [a, b] = need(), T = C.table(), marks = [];
    if (T[0].best && !T[0].you) marks.push({ v: T[0].best, col: '#ffd23f', dir: T[0].dir }); if (C.me.best) marks.push({ v: C.me.best, col: '#ff6a4d', dir: C.me.dir });
    const c = await choose({ title: a, lines: [b], act: E.act, pass: high ? 'Pass' : null, said }); if (G !== g) return; said = null; if (c === 'pass') { C.pass(); continue; }
    const s = await attempt(c, high ? C.bar : 0, marks); if (G !== g) return; const was = C.place(), better = C.put(s.result), now = C.place(); said = tell(s) + (better && !high ? ` ${now === 1 ? 'You lead!' : `That put you ${nth(now)}.`}` : ''); audio.tick();
    if (high && C.me.out) { said += ' That is three misses.'; }
    if (high && C.me.out || !high && C.round === 2 && 0) await wait(10);
  }
  end(said);
}
const tell = (s) => { const r = s.result; return `${r.foul ?? (r.clear === undefined ? f2(r.mark) : r.clear ? 'Clear.' : 'Miss.')}${r.foul || r.clear === undefined ? '.' : ''} ${s.words()}`; };
function end(said) {
  const C = G.C, me = C.me, n = C.place(), l = el('div', 'left'); l.append(el('h2', '', me.best ? `${nth(n)} with ${f2(me.best)}` : 'No mark today')); if (said) l.append(el('p', '', said)); const T = C.table(); if (n > 1) l.append(el('p', '', `${T[0].name} won with ${f2(T[0].best)}.`));
  if (G.ev !== 'high') l.append(el('p', '', `Yours: ${me.tries.map((t) => (t.foul ? 'foul' : f2(t.mark))).join(', ')}.`));
  const row = el('div', 'row'), a = el('button', 'go', 'Again'), b = el('button', 'pass', 'Another event'); a.type = b.type = 'button'; a.onclick = play; b.onclick = leave; row.append(a, b); l.append(row); if (n === 1) audio.cheer(1); show(l, board(rowsOf(), 8));
}
function leave() { G = null; down = false; $('#play').hidden = true; $('#menu').hidden = false; document.body.dataset.state = 'menu'; $('#start').focus({ preventScroll: true }); }

// ------------------------------------------------------------------ the start screen
for (const b of document.querySelectorAll('[data-set]')) b.onclick = () => { const [k, v] = b.dataset.set.split(':'); opts[k] = k === 'level' ? +v : v; mark(); };
function mark() { for (const b of document.querySelectorAll('[data-set]')) { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(String(opts[k]) === v)); } $('#about').textContent = `Your best is about ${f2(R.LEVELS[opts.level][opts.sex][opts.ev])} m.`; }
$('#start').onclick = play; $('#leave').onclick = leave; $('#mute').onclick = () => { audio.mute(audio.on); $('#mute').textContent = audio.on ? 'Sound on' : 'Sound off'; };
for (const [n, t] of STILLS) { const f = el('figure'), i = el('img'); i.src = `stills/${n}.png`; i.alt = t; i.loading = 'lazy'; i.width = 1200; i.height = 690; i.style.height = 'auto'; f.append(i, el('figcaption', '', t)); $('#stills').append(f); }
mark(); requestAnimationFrame(frame); window.trial = { get G() { return G; }, S, FR, opts };
