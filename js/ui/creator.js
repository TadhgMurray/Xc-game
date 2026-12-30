// The course creator: the player's own courses, and the page a course is made on. A tool at a time on the map (creatorMap.js), what it does and
// what is picked beside it, and always in sight how long the race is, its climbs, and what is wrong with it if it can't be raced yet.

import { RNG, clamp, esc, fmtTime } from '../util.js';
import { raceDistance, xcDist } from '../data/courses.js';
import { BUILDINGS, FENCES, GOING, HIGH, LAND, LIMITS, ROLLS, SURFACES, WIDTHS, blankDoc, cleanDoc, cleanName, fromHouse, fromShore, heightOf, lineOf, nearestOn, placeAt, raceOf } from '../game/ownCourse.js';
import { LOOKS, SEASONS } from '../game/ownLooks.js';
import { canRace, madeLong, troubles } from '../game/ownCheck.js';
import { READY, makeOne } from '../game/ownMake.js';
import { decodeCourse, encodeCourse } from '../game/ownCode.js';
import { MOST, copyOwn, deleteOwn, freeName, lend, ownKept, ownList, renameOwn, saveOwn } from '../game/ownStore.js';
import { forgetTimes, ownBest } from '../game/ownTimes.js';
import { okName, shownName } from '../game/okName.js';
import { pictureOf } from '../render/ownPicture.js';
import { drawMap } from '../render/overview.js';
import { CreatorMap, finishAt, onLine } from './creatorMap.js';
import { ask, bandPage, footBar, hit, onPage, plural, segButtons } from './pageKit.js';
import { $, $$, $opt } from './screenTypes.js';
import { copyLine } from './copyLine.js';
import { gameLink } from './share.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('./creatorMap.js').Sel} Sel */
/** @typedef {import('./creatorMap.js').Spot} Spot */

const BACK = '<button class="btn ghost small" data-nav="home">← Menu</button>';
/** the page's own style, once */
const styled = () => { if (!document.querySelector('link[href$="creator.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/creator.css'; document.head.append(l); } };
/** a course in a line @param {OwnDoc} doc */
function lineAbout(doc) {
  const r = raceOf(doc);
  if (!r) return 'Nothing drawn yet';
  const laps = doc.loop && r.laps > 1.02 ? `, ${lapsText(r.laps)}` : '';
  return `${xcDist(r.D)}${laps}, ${climbOf(doc).up} m of climb`;
}
/** @param {number} n */
const lapsText = (n) => (Math.abs(n - Math.round(n)) < 0.02 ? plural(Math.round(n), 'lap') : `${n.toFixed(1)} laps`);
/** how high the line is all the way of a lap, every 10 m or so, and how much it goes up in the whole race @param {OwnDoc} doc */
function climbOf(doc) {
  const l = lineOf(doc), r = raceOf(doc);
  if (!l || !r) return { Z: /** @type {number[]} */ ([]), up: 0 };
  const z = heightOf(doc), n = clamp(Math.round(l.len / 10), 20, 600), Z = Array.from({ length: n + 1 }, (_, i) => { const [x, y] = placeAt(l, l.loop && i === n ? 0 : (i / n) * l.len); return z(x, y); });
  let up = 0; for (let i = 1; i <= n; i++) up += Math.max(0, Z[i] - Z[i - 1]);
  return { Z, up: Math.round(up * r.laps) };
}

// ---------------------------------------------------------------- the player's courses
/** @param {App} app */
export function creatorHome(app) {
  styled();
  const list = ownList();
  const card = (/** @type {import('../game/ownStore.js').Kept} */ { key, doc }) => {
    const bad = troubles(doc).find((t) => t.stop), best = bad ? null : ownBest(lend(doc).id);
    return `<div class="cr-own" data-key="${key}"><button class="thumb" data-do="edit" aria-label="Edit ${esc(doc.name)}"><canvas data-own="${key}"></canvas></button><div><b>${esc(doc.name)}</b><small>${esc(LOOKS[doc.look].label)}, ${SEASONS[doc.season].label.toLowerCase()}<br>${bad ? `<b class="cr-no">Not ready yet.</b> ${esc(bad.t)}` : `${lineAbout(doc)}${best ? `<br>Your best ${fmtTime(best.t)}` : ''}`}</small>
      <div class="cr-links"><button class="lk-a" data-do="${bad ? 'edit' : 'race'}">${bad ? 'Finish it' : 'Race it'}</button>${bad ? '' : '<button class="lk-a" data-do="edit">Edit</button>'}<button class="lk-a" data-do="more">More</button></div></div></div>`;
  };
  bandPage(app, { look: { k: 'trail', scene: 'xc-4' }, crumbs: BACK, title: 'Course creator', screen: 'creator', pageCls: 'cr-home',
    body: `<div><div class="pl"><button class="pl-row" data-new="random"><span><b>Make me one</b><small>A new course, ready to change</small></span></button><button class="pl-row" data-new="blank"><b>Start with empty land</b></button><button class="pl-row" data-new="code"><b>Open a friend's</b></button><button class="pl-row" data-new="all"><span><b>Everyone's courses</b><small>Race what other players have made</small></span></button></div>
      <div class="pl"><h3 class="pl-h">Your courses</h3>${list.map(card).join('') || '<div class="pl-row"><b>Nothing saved yet</b></div>'}</div></div>
      <div class="cr-ready">${READY.map((r) => `<button class="pl" data-ready="${r.k}" aria-label="Start from ${esc(r.wish.name ?? '')}"><span class="thumb"><canvas data-ready-map="${r.k}"></canvas></span><span class="pl-row"><span><b>${esc(r.wish.name ?? '')}</b><small>${esc(r.t)}</small></span></span></button>`).join('')}</div>` });
  // (a card at a time: each land is drawn the first time)
  const jobs = $$('.cr-home canvas').map((cv) => () => {
    const { own, readyMap } = cv.dataset, doc = own ? ownKept(own)?.doc : readyDoc(String(readyMap));
    if (doc) miniMap(/** @type {HTMLCanvasElement} */ (cv), doc);
  });
  const next = () => { const j = jobs.shift(); if (!j || !$opt('.cr-home')) return; j(); setTimeout(next, 0); };
  requestAnimationFrame(next);
  onPage({ click: (b) => {
    const { nav, ready } = b.dataset, key = /** @type {HTMLElement | null} */ (b.closest('[data-key]'))?.dataset.key ?? '', what = b.dataset.do, start = b.dataset.new;
    if (nav === 'home') app.home();
    else if (start === 'random') newRandom(app);
    else if (start === 'blank') edit(app, { ...blankDoc(), name: freeName('My course'), seed: 1 + Math.floor(Math.random() * 65000) });
    else if (start === 'code') askCode(app);
    else if (start === 'all') community(app, (m) => m.everyones(app));
    else if (ready) { const d = readyDoc(ready); if (d) edit(app, { ...d, name: freeName(d.name) }); }
    else if (what === 'race') raceIt(app, /** @type {OwnDoc} */ (ownKept(key)?.doc));
    else if (what === 'edit') { const k = ownKept(key); if (k) edit(app, k.doc, key); }
    else if (what === 'more') more(app, key, () => creatorHome(app));
  } });
}
/** @type {Map<string, OwnDoc>} */ const readies = new Map();
/** @param {string} k */
const readyDoc = (k) => { let d = readies.get(k); const r = READY.find((x) => x.k === k); if (!d && r) readies.set(k, (d = makeOne(r.seed, r.wish))); return d ?? null; };
/** a course on a card, raced or not yet @param {HTMLCanvasElement} cv @param {OwnDoc} doc */
function miniMap(cv, doc) {
  if (canRace(doc)) { drawMap(cv, lend(doc), { casing: 'rgba(255,255,255,0.55)' }); return; }
  const r = cv.getBoundingClientRect(), x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), l = lineOf(doc), S = Math.min(r.width, r.height) / LAND;
  cv.width = r.width * 2; cv.height = r.height * 2; x.scale(2, 2); x.imageSmoothingEnabled = false;
  const X = (r.width - LAND * S) / 2; x.fillStyle = LOOKS[doc.look].theme.grass; x.fillRect(0, 0, r.width, r.height); x.drawImage(pictureOf(doc, `draft ${JSON.stringify(doc)}`), X, 0, LAND * S, LAND * S);
  if (l) { x.beginPath(); for (let i = 0; i < l.n; i += 4) x.lineTo(X + l.X[i] * S, l.Y[i] * S); if (l.loop) x.closePath(); x.lineWidth = 3; x.strokeStyle = '#fffbef'; x.stroke(); }
}
/** @param {App} app @param {string | null} [key] in place of this one */
function newRandom(app, key = null) {
  const d = makeOne(Math.floor(Math.random() * 2 ** 31)), doc = { ...d, name: freeName(d.name) }, kept = saveOwn(doc, key);
  if (!kept) full(app);
  edit(app, kept ? /** @type {OwnDoc} */ (ownKept(kept)?.doc) : doc, kept, true);
}
/** @param {App} app */
const full = (app) => app.toast(ownList().length >= MOST ? `You have ${MOST} courses, as many as there is room for. Delete one to keep another.` : 'The course couldn\'t be saved in this browser.', 6000);
/** @param {App} app @param {(m: typeof import('./community.js')) => unknown} go */
const community = (app, go) => void import('./community.js').then(go).catch((e) => app.loadFailed(e));
/** the race's own page, with this course picked @param {App} app @param {OwnDoc} doc */
function raceIt(app, doc) {
  const c = lend(doc);
  void import('./quick.js').then((m) => m.quickRace(app, { course: c.id })).catch((e) => { console.error(e); app.toast('The race couldn\'t be opened. Check your connection.'); });
}
/** rename, copy, share, delete @param {App} app @param {string} key @param {() => void} done */
function more(app, key, done) {
  const k = ownKept(key); if (!k) return;
  const m = app.modal(`<h3>${esc(k.doc.name)}</h3><label class="label" for="cr-name2">Name</label><input type="text" id="cr-name2" maxlength="24" autocomplete="off" value="${esc(k.doc.name)}">
    <div class="btn-row" style="margin-top:16px"><button class="btn go" data-m="name">Save the name</button><button class="btn" data-m="copy">Make a copy</button><button class="btn" data-m="share">Share</button><button class="btn" data-m="del">Delete</button></div>`);
  m.onclick = (e) => {
    const w = /** @type {HTMLElement | null} */ (hit(e, '[data-m]'))?.dataset.m;
    if (e.target === m) app.closeModal();
    if (w === 'name') { const n = nameOf(/** @type {HTMLInputElement} */ ($('#cr-name2')), app); if (n) { renameOwn(key, n); app.closeModal(); done(); } }
    if (w === 'copy') { app.closeModal(); if (!copyOwn(key)) full(app); done(); }
    if (w === 'share') { app.closeModal(); share(app, k.doc); }
    if (w === 'del') { app.closeModal(); ask(app, `<h3>Delete ${esc(k.doc.name)}?</h3><p>The course and your times on it will be gone.</p>`, ['Delete it', 'Keep it'], () => { const c = raceOf(k.doc) && canRace(k.doc) ? lend(k.doc) : null; deleteOwn(key); if (c && !ownList().some((x) => canRace(x.doc) && lend(x.doc).id.split('_')[1] === c.id.split('_')[1])) forgetTimes(c.id); done(); }); }
  };
}
/** a name typed, or '' where it won't do @param {HTMLInputElement} box @param {App} app */
function nameOf(box, app) {
  const n = shownName(box.value);
  if (n && okName(n)) return n;
  app.toast(n ? 'Pick another name.' : 'Give it a name.');
  return '';
}

// ---------------------------------------------------------------- sent to a friend, and from one
/** @param {App} app @param {OwnDoc} doc */
function share(app, doc) {
  const code = encodeCourse(doc), url = `${gameLink()}#own=${code}`;
  const m = app.modal(`<h3>Share ${esc(doc.name)}</h3><p>The link holds the whole course. Whoever opens it can race it and keep a copy.${canRace(doc) ? ' To have it listed for all to race, share it with everyone.' : ''}</p><textarea class="cr-code" readonly rows="4" aria-label="The link">${esc(url)}</textarea><div class="btn-row"><button class="btn go" data-s="link">Copy the link</button>${typeof navigator.share === 'function' ? '<button class="btn" data-s="send">Send</button>' : ''}${canRace(doc) ? '<button class="btn" data-s="all">Share with everyone</button>' : ''}<button class="btn" data-s="no">Close</button></div>`);
  m.onclick = (e) => {
    const b = hit(e, '[data-s]'), w = b?.dataset.s;
    if (e.target === m || w === 'no') app.closeModal();
    else if (b && w === 'link') void copyLine(b, url, 'The link, to copy');
    else if (w === 'all') { app.closeModal(); community(app, (c) => c.sharePage(app, doc)); }
    else if (w === 'send') navigator.share({ title: doc.name, text: `${doc.name}, a cross country course I made in Harrier`, url }).catch(() => {});
  };
}
/** @param {App} app */
function askCode(app) {
  const m = app.modal('<h3>Open a friend\'s course</h3><label class="label" for="cr-in">Paste the link or code</label><textarea id="cr-in" class="cr-code" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><p class="cr-no" id="cr-in-no" role="alert"></p><div class="btn-row"><button class="btn go" data-s="open">Open it</button><button class="btn" data-s="no">Cancel</button></div>');
  m.onclick = (e) => {
    const w = hit(e, '[data-s]')?.dataset.s;
    if (e.target === m || w === 'no') app.closeModal();
    if (w !== 'open') return;
    const r = decodeCourse(/** @type {HTMLTextAreaElement} */ ($('#cr-in')).value);
    if ('bad' in r) { $('#cr-in-no').textContent = r.bad; return; }
    app.closeModal(); sent(app, r.doc);
  };
}
/** A course from a link. @param {App} app @param {string} text */
export function openShared(app, text) {
  const r = decodeCourse(text);
  if ('bad' in r) { creatorHome(app); app.toast(`That course couldn't be opened. ${r.bad}`, 7000); return; }
  sent(app, r.doc);
}
/** a friend's course, before it is kept @param {App} app @param {OwnDoc} doc */
function sent(app, doc) {
  styled();
  const ok = canRace(doc), had = ownList().find((k) => JSON.stringify(k.doc) === JSON.stringify(doc)), keep = () => { const k = had?.key ?? saveOwn(doc); if (!k) full(app); return k; };
  bandPage(app, { look: { k: 'trail', scene: 'xc-4' }, crumbs: BACK, title: esc(doc.name), screen: 'creator-sent', head: '<p class="lead">A course made by another player</p>',
    body: `<div class="cr-sent"><div class="pl"><div class="cr-pic"><canvas id="cr-pic"></canvas></div></div><div class="pl cr-sent-t"><p class="cr-big">${esc(lineAbout(doc))}</p><p>${esc(LOOKS[doc.look].label)}, ${SEASONS[doc.season].label.toLowerCase()}. ${esc(GOING[doc.mud].label)} ground.</p>${ok ? '' : `<p class="cr-no">It can't be raced as it is. ${esc(troubles(doc)[0].t)}</p>`}
      <div class="btn-row">${ok ? '<button class="btn go" data-s="race">Keep it and race</button>' : ''}<button class="lk-a" data-s="edit">Keep it and change it</button><button class="lk-a" data-s="no">No thanks</button></div></div></div>` });
  requestAnimationFrame(() => { const c = $opt('#cr-pic'); if (c) miniMap(/** @type {HTMLCanvasElement} */ (c), doc); });
  onPage({ click: (b) => {
    const { nav, s } = b.dataset;
    if (nav === 'home') app.home();
    else if (s === 'no') creatorHome(app);
    else if (s === 'race') { keep(); raceIt(app, doc); }
    else if (s === 'edit') { const k = keep(); edit(app, doc, k); }
  } });
}

// ---------------------------------------------------------------- a course being made
/** @type {[string, string][]} */
const TOOLS = [['route', 'Route'], ['hills', 'Hills'], ['ground', 'Ground'], ['woods', 'Woods'], ['things', 'Things'], ['look', 'Look']];
const THINGS = [['tree', 'Tree'], ['pond', 'Pond'], ...BUILDINGS.map((b, i) => [`b${i}`, b.label]), ...FENCES.map((f, i) => [`f${i}`, f.label])];
const COMMON = [3000, 5000, 8000, 10000];
/** what each tool says until it is used @type {Record<string, string>} */
const HINTS = { hills: 'Tap the land for a hill. Drag it to move it.', ground: 'Pick a ground, then tap a stretch of the line or drag along it.', woods: 'Drag to plant woods. The line runs through them.', things: 'Pick a thing, then tap where it goes.', look: '' };
/** the page left: what is on it saved first */ let leave = () => {};

/** @param {App} app @param {OwnDoc} start @param {string | null} [key] the one kept that it is @param {boolean} [dice] made at random just now, so another can be asked for */
export function edit(app, start, key = null, dice = false) {
  styled(); leave();
  let doc = /** @type {OwnDoc} */ (cleanDoc(start)), tool = 'route', changed = false, bad = troubles(doc), saving = 0;
  /** @type {OwnDoc[]} */ const undo = [];
  /** @type {OwnDoc[]} */ let redo = [];
  /** @type {OwnDoc | null} as it was when a finger or a slider took hold */ let before = null;
  /** @type {Sel | null} */ let sel = null;
  /** the finger is on it, to be moved */ let held = false;
  const pick = { surf: 1, width: 1, brush: 45, wipe: false, thing: 'tree', r: 170, h: 14 };
  const mine = () => !!$opt('#cr-map');

  bandPage(app, { look: { k: 'trail' }, crumbs: '<button class="btn ghost small" data-nav="list">← Your courses</button>', title: '<span id="cr-title"></span>', screen: 'creator-edit', pageCls: 'cr-page',
    body: `<div class="cr"><div class="cr-map"><canvas id="cr-map" tabindex="0" aria-label="Map of your course"></canvas>
        <div class="cr-do"><button data-a="undo" aria-label="Undo" title="Undo">↶</button><button data-a="redo" aria-label="Redo" title="Redo">↷</button></div><div class="cr-zoom"><button data-a="in" aria-label="Zoom in">+</button><button data-a="out" aria-label="Zoom out">−</button><button data-a="fit" aria-label="Show all of it">⤢</button></div><p class="cr-hint" id="cr-hint"></p></div>
      <div class="cr-side"><div class="cr-tools" role="tablist">${TOOLS.map(([k, t]) => `<button role="tab" data-tool="${k}">${t}</button>`).join('')}</div><div class="pl"><div class="cr-panel" id="cr-panel"></div><div id="cr-bad" role="status"></div></div></div>
      <div class="cr-low"><div class="cr-prof"><canvas id="cr-prof" aria-label="Climb of the course"></canvas></div></div></div>`,
    foot: footBar('<span id="cr-far"></span>', '<span id="cr-line"></span>', '<button class="btn go" id="cr-go">Race it</button>') });

  const map = new CreatorMap(/** @type {HTMLCanvasElement} */ ($('#cr-map')), {
    doc: () => doc, tool: () => tool, sel: () => sel, brush: () => pick.brush, bad: () => bad.flatMap((t) => (t.at ? [t.at] : [])),
    grab, drag, tap,
    drop: () => { held = false; settle(); }, undoLive: () => { if (before) { doc = before; before = null; } },
  });
  map.size();

  /** a change while a finger or a slider is still on it: drawn, not yet looked over @param {Partial<OwnDoc>} d */
  function live(d) { before ??= doc; doc = { ...doc, ...d }; tell(); }
  /** let go of: put down as one step, looked over, saved */
  function settle() {
    if (before && before !== doc) { undo.push(before); if (undo.length > 120) undo.shift(); redo = []; changed = true; dice = false; doc = /** @type {OwnDoc} */ (cleanDoc(doc)); }
    before = null; after();
  }
  /** a change at once @param {Partial<OwnDoc>} d */
  function set(d) { before ??= doc; doc = /** @type {OwnDoc} */ ({ ...doc, ...d }); settle(); }
  function after() {
    bad = troubles(doc); if (sel && sel.k !== 'fin' && !doc[sel.k][sel.i]) sel = null;
    tell(); panel();
    if (document.activeElement === document.body) $opt('#cr-map')?.focus({ preventScroll: true }); // (the button pressed is gone: the keys still work)
    clearTimeout(saving); if (changed) saving = window.setTimeout(save, 500);
  }
  function save() { clearTimeout(saving); if (!changed || doc.pts.length < 2) return true; const k = saveOwn(doc, key); if (k) { key = k; changed = false; return true; } full(app); return false; }
  /** @param {OwnDoc[]} from @param {OwnDoc[]} to */
  function step(from, to) { const d = from.pop(); if (!d) return; to.push(doc); doc = d; sel = null; changed = true; before = null; after(); }

  // --- hands on the map
  /** @param {'pts' | 'hills' | 'trees' | 'ponds' | 'blds'} k @param {Spot} s @param {(o: number[]) => number} [reach] */
  function nearest(k, s, reach = () => s.near) { let i = -1, best = Infinity; doc[k].forEach((o, q) => { const d = Math.hypot(o[0] - s.x, o[1] - s.y); if (d < Math.max(reach(o), s.near) && d < best) { best = d; i = q; } }); return i; }
  /** @param {Spot} s @returns {boolean} held or painting: the drag isn't the map's */
  function grab(s) {
    held = false; before = null;
    if (tool === 'route') {
      const i = nearest('pts', s), f = finishAt(doc), nearF = f ? Math.hypot(f[0] - s.x, f[1] - s.y) < s.near : false;
      if (i >= 0 && !(nearF && sel?.k === 'fin')) { sel = { k: 'pts', i }; held = true; } else if (nearF) { sel = { k: 'fin', i: 0 }; held = true; }
    } else if (tool === 'hills') {
      const h = sel?.k === 'hills' ? doc.hills[sel.i] : null, i = nearest('hills', s, (o) => Math.min(o[2] * 0.5, 60));
      if (h && sel && Math.hypot(h[0] + h[2] - s.x, h[1] - s.y) < s.near) { sel = { ...sel, end: 1 }; held = true; } else if (i >= 0) { sel = { k: 'hills', i }; held = true; }
    } else if (tool === 'ground') held = !!onLine(doc, s);
    else if (tool === 'woods') held = true;
    else if (tool === 'things') {
      const q = thingAt(s);
      if (q) { sel = q; held = true; } else if (pick.thing[0] === 'f') { sel = null; held = true; }
    }
    if (held) panel();
    return held;
  }
  /** @param {Spot} s @returns {Sel | null} */
  function thingAt(s) {
    for (let i = 0; i < doc.fences.length; i++) { const f = doc.fences[i]; for (const e of [0, 2]) if (Math.hypot(f[e] - s.x, f[e + 1] - s.y) < s.near) return { k: 'fences', i, end: e }; }
    const b = doc.blds.findIndex((o) => fromHouse(o, s.x, s.y) < s.near * 0.6), t = nearest('trees', s), p = doc.ponds.findIndex((o) => fromShore(o, s.x, s.y) < 0);
    if (b >= 0) return { k: 'blds', i: b }; if (t >= 0) return { k: 'trees', i: t }; if (p >= 0) return { k: 'ponds', i: p };
    for (let i = 0; i < doc.fences.length; i++) { const f = doc.fences[i], L = Math.hypot(f[2] - f[0], f[3] - f[1]) || 1, t2 = clamp(((s.x - f[0]) * (f[2] - f[0]) + (s.y - f[1]) * (f[3] - f[1])) / (L * L), 0, 1); if (Math.hypot(f[0] + (f[2] - f[0]) * t2 - s.x, f[1] + (f[3] - f[1]) * t2 - s.y) < s.near * 0.6) return { k: 'fences', i }; }
    return null;
  }
  const on = (/** @type {number} */ v, m = 0) => clamp(v, m, LAND - m);
  /** @template T @param {T[]} l @param {number} i @param {T} x */
  const put = (l, i, x) => l.map((q, k) => (k === i ? x : q));
  /** @type {number[] | null} what is moved, as it was */ let was = null;
  /** @param {Spot} s @param {Spot} from */
  function drag(s, from) {
    if (!held) return;
    if (!before) was = sel && sel.k !== 'fin' ? doc[sel.k][sel.i]?.slice() ?? null : null;
    if (tool === 'ground') { paintAt(s); return; }
    if (tool === 'woods') { plant(s); return; }
    if (tool === 'things' && !sel) { // (a fence drawn from one end to the other)
      if (doc.fences.length >= LIMITS.fences && !before) { app.toast(`${LIMITS.fences} fences are the most.`); held = false; return; }
      const f = [on(from.x), on(from.y), on(s.x), on(s.y), Number(pick.thing[1])];
      live({ fences: [...(before ?? doc).fences, f] }); return;
    }
    if (!sel) return;
    if (sel.k === 'fin') { const l = lineOf(doc); if (l) live({ fin: Math.min(doc.pts.length - 0.01, l.u[nearestOn(l, s.x, s.y).i]) }); return; }
    if (!was) return;
    const dx = s.x - from.x, dy = s.y - from.y, m = sel.k === 'pts' ? 40 : 0;
    if (sel.k === 'hills' && sel.end) { live({ hills: put(doc.hills, sel.i, sized([was[0], was[1], Math.hypot(s.x - was[0], s.y - was[1]), was[3]])) }); return; }
    if (sel.k === 'fences') {
      const e = sel.end;
      live({ fences: put(doc.fences, sel.i, e == null ? [on(was[0] + dx), on(was[1] + dy), on(was[2] + dx), on(was[3] + dy), was[4]] : e ? [was[0], was[1], on(s.x), on(s.y), was[4]] : [on(s.x), on(s.y), was[2], was[3], was[4]]) }); return;
    }
    const o = [on(was[0] + dx, m), on(was[1] + dy, m), ...was.slice(2)];
    if ((sel.k === 'trees' || sel.k === 'blds' || sel.k === 'ponds') && inWay(sel.k, o)) return; // (it stops at the line's edge)
    live({ [sel.k]: put(doc[sel.k], sel.i, o) });
  }
  /** a hill no steeper than there is @param {number[]} h */
  function sized([x, y, r, h]) { const R = clamp(r, 40, 450), top = Math.round(R * HIGH); return [x, y, R, clamp(h, -top, top)]; }
  /** on the running line, with room to spare @param {'trees' | 'blds' | 'ponds'} k @param {number[]} o */
  function inWay(k, o) {
    const l = lineOf(doc); if (!l) return false;
    if (k === 'trees') { const q = nearestOn(l, o[0], o[1]); return q.off < l.w[q.i] / 2 + 3; }
    for (let i = 0; i < l.n; i += 2) if ((k === 'ponds' ? fromShore(o, l.X[i], l.Y[i]) : fromHouse(o, l.X[i], l.Y[i])) < l.w[i] / 2 + 4) return true;
    return false;
  }
  /** @param {Spot} s */
  function paintAt(s) {
    const q = onLine(doc, s); if (!q) return;
    const i = Math.floor(q.u) % doc.pts.length, p = doc.pts[i];
    if (p[2] !== pick.surf || p[3] !== pick.width) live({ pts: put(doc.pts, i, [p[0], p[1], pick.surf, pick.width]) });
  }
  /** @param {Spot} s */
  function plant(s) {
    if (pick.wipe) { const woods = doc.woods.filter((w) => Math.hypot(w[0] - s.x, w[1] - s.y) > pick.brush + w[2] * 0.3); if (woods.length < doc.woods.length) live({ woods }); return; }
    if (doc.woods.some((w) => Math.hypot(w[0] - s.x, w[1] - s.y) < Math.max(12, Math.min(w[2], pick.brush) * 0.55) && w[2] >= pick.brush * 0.8)) return;
    if (doc.woods.length >= LIMITS.woods) { if (held) app.toast('That is as much woods as there can be. A bigger brush covers more.'); held = false; return; }
    live({ woods: [...doc.woods, [on(s.x), on(s.y), pick.brush]] });
  }
  /** @param {Spot} s */
  function tap(s) {
    if (tool === 'route') { tapRoute(s); return; }
    if (tool === 'ground') { paintAt(s); settle(); return; }
    if (tool === 'woods') { plant(s); settle(); return; }
    if (held) { settle(); return; } // (picked: grab)
    if (tool === 'hills') {
      if (sel) { sel = null; after(); return; }
      if (doc.hills.length >= LIMITS.hills) { app.toast(`${LIMITS.hills} hills are the most.`); return; }
      sel = { k: 'hills', i: doc.hills.length }; set({ hills: [...doc.hills, sized([on(s.x), on(s.y), pick.r, pick.h])] }); return;
    }
    if (tool !== 'things') return;
    if (sel) { sel = null; after(); return; }
    const t = pick.thing, k = t === 'tree' ? 'trees' : t === 'pond' ? 'ponds' : 'blds';
    if (t[0] === 'f') { app.toast('Drag from one end of the fence to the other.'); return; }
    const o = k === 'trees' ? [on(s.x), on(s.y)] : k === 'ponds' ? [on(s.x), on(s.y), 40, 1.4, 20] : [on(s.x), on(s.y), Number(t[1]), 0];
    if (doc[k].length >= LIMITS[k]) { app.toast(`${LIMITS[k]} are the most.`); return; }
    if (inWay(k, o)) { app.toast('Not on the running line.'); return; }
    if (k !== 'trees') sel = { k, i: doc[k].length };
    set({ [k]: [...doc[k], o] });
  }
  /** @param {Spot} s */
  function tapRoute(s) {
    const n = doc.pts.length;
    if (held && sel?.k === 'pts' && !sel.i && !doc.loop && n > 2) { sel = null; set({ loop: true, fin: 0, laps: 1 }); return; } // (the first point: the line comes back to it)
    if (held) { settle(); return; }
    if (n >= LIMITS.pts) { app.toast(`${LIMITS.pts} points are the most.`); return; }
    const p = [on(s.x, 40), on(s.y, 40)], q = onLine(doc, s);
    let i = n;
    if (q) i = Math.min(n, Math.floor(q.u) + 1);
    else if (doc.loop) { let best = Infinity; doc.pts.forEach((a, k) => { const b = doc.pts[(k + 1) % n], d = Math.hypot(a[0] - p[0], a[1] - p[1]) + Math.hypot(b[0] - p[0], b[1] - p[1]) - Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < best) { best = d; i = k + 1; } }); }
    const from = doc.pts[Math.max(0, i - 1)], pts = [...doc.pts.slice(0, i), [...p, from?.[2] ?? 0, from?.[3] ?? 1], ...doc.pts.slice(i)];
    sel = { k: 'pts', i }; set({ pts, fin: doc.fin >= i ? doc.fin + 1 : doc.fin });
  }
  function drop() {
    if (!sel || sel.k === 'fin') return;
    const { k, i } = sel, rest = doc[k].filter((_, q) => q !== i); sel = null;
    if (k !== 'pts') { set({ [k]: rest }); return; }
    set({ pts: rest, ...(rest.length < 3 ? { loop: false, laps: 1, dist: 0, fin: 0 } : { fin: doc.fin >= i + 1 ? doc.fin - 1 : doc.fin }) });
  }
  /** run the other way @returns {Partial<OwnDoc>} */
  function turned() {
    const n = doc.pts.length, pts = doc.pts.map((_, i) => { const p = doc.pts[n - 1 - i], g = doc.pts[doc.loop ? (2 * n - 2 - i) % n : Math.max(0, n - 2 - i)]; return [p[0], p[1], g[2], g[3]]; });
    return { pts, fin: doc.loop ? (((n - 1 - doc.fin) % n) + n) % n : 0 };
  }

  // --- what is said
  function tell() {
    if (!mine()) return;
    const r = raceOf(doc), c = climbOf(doc), stop = bad.some((t) => t.stop);
    $('#cr-title').textContent = doc.name;
    $('#cr-far').textContent = r ? xcDist(r.D) : 'Course creator';
    $('#cr-line').textContent = r ? [doc.loop ? `${lapsText(r.laps)} of ${(r.lap / 1000).toFixed(2)} km` : 'Start to finish', `${c.up} m climb`].join(', ') : 'Draw a line to race on';
    /** @type {HTMLButtonElement} */ ($('#cr-go')).disabled = stop;
    const lap = $opt('#cr-laps'); if (lap && r) lap.textContent = lapsText(r.laps);
    $('.cr-do [data-a=undo]').toggleAttribute('disabled', !undo.length); $('.cr-do [data-a=redo]').toggleAttribute('disabled', !redo.length);
    $('#cr-hint').textContent = hint();
    if (!before) {
      const box = $('#cr-bad'), empty = doc.pts.length < 2;
      box.innerHTML = empty ? '' : bad.length ? bad.slice(0, 3).map((t, i) => `<div class="cr-trouble${t.stop ? '' : ' tip'}"><p>${esc(t.t)}</p>${t.at ? `<button class="lk-a" data-show="${i}">Show</button>` : ''}${t.fix ? `<button class="lk-a" data-fix="${i}">${esc(t.fix.t)}</button>` : ''}</div>`).join('') : '';
      if (!empty && !stop) box.insertAdjacentHTML('beforeend', '<button class="pl-row" id="cr-fly"><b>Look around</b><i class="cr-good">Ready to race</i></button>');
    }
    profile(c.Z); map.draw();
  }
  function hint() {
    if (tool === 'things' && !sel && pick.thing[0] === 'f') return 'Drag to draw it. It opens where the line goes through.';
    if (tool !== 'route') return HINTS[tool];
    const n = doc.pts.length;
    if (!n) return 'Tap to put down the first point of your course.';
    if (doc.loop) return undo.length > 3 ? '' : 'Drag a point to move it. Tap the line to add one.';
    return n < 3 ? 'Tap where it goes next.' : 'Tap where it goes next, or tap the first point to make it a loop.';
  }
  /** the climbs of a lap, the ground under them @param {number[]} Z */
  function profile(Z) {
    const cv = /** @type {HTMLCanvasElement} */ ($('#cr-prof')), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), W = r.width, H = r.height, l = lineOf(doc);
    if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr; x.scale(dpr, dpr);
    if (!l || !Z.length) return;
    const start = doc.loop ? Number(raceOf(doc)?.finish) : 0, n = Z.length - 1, off = doc.loop ? Math.round((start / l.len) * n) : 0, at = (/** @type {number} */ i) => Z[doc.loop ? (i + off) % n : i];
    const lo = Math.min(...Z), hi = Math.max(...Z), span = Math.max(16, hi - lo), top = 20, floor = H - 9, Y = (/** @type {number} */ z) => floor - 4 - ((z - lo) / span) * (floor - top - 6);
    x.beginPath(); x.moveTo(0, floor); for (let i = 0; i <= n; i++) x.lineTo((i / n) * W, Y(at(i))); x.lineTo(W, floor); x.closePath(); x.fillStyle = '#3a4466'; x.fill();
    x.beginPath(); for (let i = 0; i <= n; i++) x.lineTo((i / n) * W, Y(at(i))); x.lineWidth = 2.5; x.strokeStyle = '#fffbef'; x.stroke();
    for (let i = 0; i < W; i += 2) { const d = start + (i / W) * l.len, q = Math.floor((((d / l.len) % 1) + (d < l.len || doc.loop ? 0 : 1)) * (l.n - 1)); x.fillStyle = SURFACES[l.terr[q]].col; x.fillRect(i, floor + 2, 2, 7); }
    x.font = '700 13px Archivo, sans-serif'; x.fillStyle = '#ffd23f'; x.fillText(`${Math.round(hi - lo)} m from lowest to highest`, 8, 15);
    x.fillStyle = '#b8bfd4'; const t = doc.loop ? 'one lap' : 'the race'; x.fillText(t, W - x.measureText(t).width - 8, 15);
    if (map.mark != null) { const g = (((map.mark - start) % l.len) + l.len) % l.len; x.fillStyle = '#ffd23f'; x.fillRect((g / l.len) * W - 1, top, 3, floor - top); }
  }
  const slider = (/** @type {string} */ k, /** @type {string} */ label, /** @type {number} */ v, /** @type {[number, number, number?]} */ [a, b, by = 1], unit = 'm') => `<div class="cr-g cr-slide"><label class="label" for="cr-${k}">${label} <b data-val="${k}">${v}${unit && ` ${unit}`}</b></label><input type="range" id="cr-${k}" data-s="${k}" data-unit="${unit}" min="${a}" max="${b}" step="${by}" value="${v}"></div>`;
  const seg = (/** @type {string} */ k, /** @type {string} */ label, /** @type {[string | number, string][]} */ opts, /** @type {string | number} */ v) => `<div class="cr-g">${label ? `<span class="label">${label}</span>` : ''}<div class="seg" data-k="${k}">${segButtons(opts, v)}</div></div>`;
  const chips = (/** @type {string} */ k, /** @type {string} */ label, /** @type {[string | number, string, string?][]} */ opts, /** @type {string | number} */ v) => `<div class="cr-g">${label ? `<span class="label">${label}</span>` : ''}<div class="seg" data-k="${k}">${opts.map(([o, t, col]) => `<button class="${o === v ? 'on' : ''}" data-v="${o}">${col ? `<i style="background:${col}"></i>` : ''}${t}</button>`).join('')}</div></div>`;
  const line = (/** @type {string} */ a, /** @type {string} */ t) => `<button class="pl-row" data-a="${a}"><b>${t}</b></button>`, DEL = line('del', 'Delete it') + line('done', 'Done');
  function panel() {
    const el = $opt('#cr-panel'); if (!el) return;
    for (const b of $$('.cr-tools button')) { const is = b.dataset.tool === tool; b.classList.toggle('on', is); b.setAttribute('aria-selected', String(is)); }
    const r = raceOf(doc), o = sel && sel.k !== 'fin' ? doc[sel.k][sel.i] : null, idx = (/** @type {{ label: string }[]} */ l) => /** @type {[number, string][]} */ (l.map((x, i) => [i, x.label]));
    /** @type {string[]} */ const out = [];
    if (tool === 'route') {
      if (r) {
        out.push(`<div class="cr-g"><span class="label">Distance</span><div class="seg">${COMMON.map((D) => `<button class="${r.D === D ? 'on' : ''}" data-long="${D}">${D / 1000}K</button>`).join('')}</div></div>`);
        if (doc.loop) out.push(`<div class="pl-row"><b>Laps</b><div class="cr-step"><button data-a="less" aria-label="Fewer laps" ${r.laps <= 1 ? 'disabled' : ''}>−</button><b id="cr-laps">${lapsText(r.laps)}</b><button data-a="more" aria-label="More laps" ${r.laps >= LIMITS.laps ? 'disabled' : ''}>+</button></div></div>`);
      }
      if (o) out.push(line('del', 'Delete the point'));
      if (r) out.push(line('turn', 'Run it the other way'), doc.pts.length > 2 ? line('loop', doc.loop ? 'Open the loop' : 'Make it a loop') : '');
      if (dice) out.push(line('dice', 'Make me another'));
      if (doc.loop) out.push('<p class="q-note">Drag the finish along the line to move it.</p>');
    } else if (tool === 'hills') {
      if (o) out.push(slider('hz', o[3] < 0 ? 'Depth' : 'Height', o[3], [-Math.round(o[2] * HIGH), Math.round(o[2] * HIGH)]), slider('hr', 'How far out', o[2], [40, 450, 5]), DEL);
      else out.push(seg('roll', 'The land by itself', ROLLS.map((t, i) => [i, t]), doc.roll), line('reseed', 'Other bumps'), doc.hills.length ? line('flat', 'Take all hills away') : '');
    } else if (tool === 'ground') {
      out.push(chips('surf', 'Ground', SURFACES.map((q, i) => [i, q.label, q.col]), pick.surf), seg('width', 'Width', idx(WIDTHS), pick.width), line('all', 'All of the course'));
    } else if (tool === 'woods') {
      out.push(seg('wipe', '', [[0, 'Plant'], [1, 'Clear']], Number(pick.wipe)), slider('brush', 'Brush', pick.brush, [20, 120, 5]), doc.woods.length ? line('bare', 'Clear all woods') : '');
    } else if (tool === 'things') {
      if (o && sel?.k === 'ponds') out.push(slider('pr', 'Size', o[2], [12, 160]), slider('pl', 'How long', o[3], [1, 3, 0.1], ''), slider('pa', 'Turned', o[4], [0, 179], '°'), DEL);
      else if (o && sel?.k === 'blds') out.push(seg('bk', '', idx(BUILDINGS), o[2]), slider('ba', 'Turned', o[3], [0, 179], '°'), DEL);
      else if (o) out.push(DEL);
      else out.push(chips('thing', '', /** @type {[string, string][]} */ (THINGS), pick.thing));
    } else {
      out.push(`<div class="cr-g"><label class="label" for="cr-name">Name</label><input type="text" id="cr-name" maxlength="24" autocomplete="off" value="${esc(doc.name)}"></div>`,
        chips('look', 'Where', Object.entries(LOOKS).map(([k, l]) => [k, l.label]), doc.look), seg('season', 'Season', Object.entries(SEASONS).map(([k, l]) => [k, l.label]), doc.season), seg('mud', 'Going', idx(GOING), doc.mud),
        line('share', 'Share it'));
    }
    el.innerHTML = out.join('');
  }
  /** a slider moved @param {HTMLInputElement} t */
  function slid(t) {
    const k = t.dataset.s, v = Number(t.value), o = sel && sel.k !== 'fin' ? doc[sel.k][sel.i] : null, b = $opt(`[data-val="${k}"]`);
    if (k === 'brush') { pick.brush = v; map.draw(); }
    if (o && sel) {
      map.fine = false;
      if (sel.k === 'hills') { const h = sized(k === 'hr' ? [o[0], o[1], v, o[3]] : [o[0], o[1], o[2], v]); pick.r = h[2]; pick.h = h[3]; live({ hills: put(doc.hills, sel.i, h) }); }
      if (sel.k === 'ponds') { const p = o.slice(); p[k === 'pr' ? 2 : k === 'pl' ? 3 : 4] = v; if (!inWay('ponds', p)) live({ ponds: put(doc.ponds, sel.i, p) }); }
      if (sel.k === 'blds') { const p = [o[0], o[1], o[2], v]; if (!inWay('blds', p)) live({ blds: put(doc.blds, sel.i, p) }); }
    }
    if (b) b.textContent = `${v}${t.dataset.unit && ` ${t.dataset.unit}`}`;
  }
  /** @param {string} a */
  function act(a) {
    const n = Math.max(1, Math.round(raceOf(doc)?.laps ?? 1));
    if (a === 'undo') step(undo, redo); else if (a === 'redo') step(redo, undo);
    else if (a === 'in' || a === 'out') map.zoom(a === 'in' ? 1.5 : 1 / 1.5); else if (a === 'fit') map.fit();
    else if (a === 'del') drop();
    else if (a === 'done') { sel = null; after(); }
    else if (a === 'less' || a === 'more') { const f = raceOf(doc)?.laps ?? 1; set({ laps: clamp(a === 'more' ? Math.floor(f + 1.001) : Math.ceil(f - 1.001), 1, LIMITS.laps), dist: 0 }); }
    else if (a === 'turn') { sel = null; set(turned()); }
    else if (a === 'loop') { sel = null; set(doc.loop ? { loop: false, laps: 1, dist: 0, fin: 0 } : { loop: true, laps: n, fin: 0 }); }
    else if (a === 'dice') { undo.length = 0; changed = false; newRandom(app, key); }
    else if (a === 'reseed') set({ seed: 1 + Math.floor(new RNG().next() * 65000) });
    else if (a === 'flat') set({ hills: [] });
    else if (a === 'bare') set({ woods: [] });
    else if (a === 'all') set({ pts: doc.pts.map((p) => [p[0], p[1], pick.surf, pick.width]) });
    else if (a === 'share') { if (doc.pts.length < 2) app.toast('Draw a line first.'); else share(app, doc); }
  }
  /** @param {string} k @param {string} v */
  function choose(k, v) {
    if (k === 'surf' || k === 'width') pick[k] = Number(v); else if (k === 'wipe') pick.wipe = v === '1'; else if (k === 'thing') pick.thing = v;
    else if (k === 'bk' && sel) { const b = doc.blds[sel.i]; set({ blds: put(doc.blds, sel.i, [b[0], b[1], Number(v), b[3]]) }); return; }
    else if (k === 'look' || k === 'season') { set({ [k]: v }); return; } else { set({ [k]: Number(v) }); return; }
    panel(); map.draw();
  }
  async function fly() {
    const { openPreview } = await import('./coursePreview.js'), [{ Race }, { makeField, BASE_LEVEL, scoringFor }] = await Promise.all([import('../sim/race.js'), import('../game/fields.js')]);
    if (!mine() || !canRace(doc)) return;
    const course = lend(doc), D = raceDistance(course, 'hsB'), f = makeField(new RNG(doc.seed), { divKey: 'hsB', nTeams: 6, level: BASE_LEVEL.hs });
    openPreview($('#scr-page'), new Race({ course, divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, playerIds: [], scoring: scoringFor('hs'), meetName: course.name, seed: 1 }), 'Course creator');
  }
  onPage({ click: (b) => {
    const { nav, tool: t, a, v, long, show, fix } = b.dataset, k = /** @type {HTMLElement | null} */ (b.closest('[data-k]'))?.dataset.k;
    if (nav === 'list') { bye(); creatorHome(app); return; }
    if (b.id === 'cr-go') { if (canRace(doc)) { changed ||= !key; if (save()) bye(); raceIt(app, doc); } return; }
    if (b.id === 'cr-fly') { void fly().catch((e) => { console.error(e); app.toast('The view couldn\'t be opened.'); }); return; }
    if (t) { tool = t; sel = null; tell(); panel(); }
    else if (a) act(a);
    else if (long) { const d = madeLong(doc, Number(long)); if (d) set(d); else app.toast(`This line is too far from ${Number(long) / 1000}K. Make it ${Number(long) > (raceOf(doc)?.lap ?? 0) ? 'longer' : 'shorter'} first.`, 4000); map.fit(); }
    else if (show) { const at = bad[Number(show)]?.at; if (at) map.show(at[0], at[1]); }
    else if (fix) { const f = bad[Number(fix)]?.fix; if (f) { sel = null; set(f.to(doc)); } }
    else if (k && v != null) choose(k, v);
  }, input: (t) => { if (t.dataset.s) slid(t); },
  change: (t) => {
    if (t.dataset.s) { map.fine = true; settle(); }
    if (t.id === 'cr-name') { const n = nameOf(t, app); if (n && n !== doc.name) set({ name: cleanName(n) }); else t.value = doc.name; }
  },
  key: (e, t) => {
    if (t.matches?.('input, textarea')) { if (e.key === 'Enter' && t.id === 'cr-name') t.blur(); return; }
    const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z';
    if (z || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y')) { e.preventDefault(); act(z && !e.shiftKey ? 'undo' : 'redo'); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { if (sel) { e.preventDefault(); drop(); } }
    else if (t.id === 'cr-map' && /^Arrow/.test(e.key)) {
      e.preventDefault();
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (sel?.k === 'pts') { const p = doc.pts[sel.i]; set({ pts: put(doc.pts, sel.i, [on(p[0] + dx * 5, 40), on(p[1] + dy * 5, 40), p[2], p[3]]) }); } else { map.x += (dx * 60) / map.k; map.y += (dy * 60) / map.k; map.hold(); map.draw(); }
    }
  } });
  const prof = $('#cr-prof'), look = (/** @type {PointerEvent} */ e) => { const l = lineOf(doc), r = prof.getBoundingClientRect(); if (!l) return; map.mark = ((doc.loop ? Number(raceOf(doc)?.finish) : 0) + clamp((e.clientX - r.left) / r.width, 0, 1) * l.len * 0.9999) % l.len; tell(); };
  prof.onpointermove = look; prof.onpointerdown = look; prof.onpointerleave = () => { map.mark = null; tell(); };
  const away = () => { if (changed) save(); };
  window.addEventListener('pagehide', away);
  /** (another page put up in this one's place by the menu or a link: what was changed is saved all the same) */
  function bye() { away(); map.gone(); window.removeEventListener('pagehide', away); leave = () => {}; }
  leave = bye;
  after();
}
