// The page a course is made on. A tool at a time on the map (creatorMap.js) or on the ground itself (creatorGround.js), what it does and what is
// picked beside it, and always in sight how long the race is, its climbs, how it looks from the ground (creatorLive.js), and what is wrong with it
// if it can't be raced yet. What the tools do to the course is worked out in creatorTools.js.

import { RNG, clamp, esc } from '../util.js';
import { xcDist } from '../data/courses.js';
import { AREAS, BUILDINGS, GOING, HIGH, JUMPS, LIMITS, ROLLS, SURFACES, WIDTHS, alongOf, cleanDoc, cleanName, cutsOf, fromHouse, fromShore, lineOf, nearestOn, placeAt, raceOf } from '../game/ownCourse.js';
import { PLACES, STATES_N } from '../data/places.js';
import { LOOKS, SEASONS } from '../game/ownLooks.js';
import { canRace, madeLong, troubles, without } from '../game/ownCheck.js';
import { saveOwn } from '../game/ownStore.js';
import { creatorHome, full, lapsText, nameOf, newRandom, raceIt, share, styled } from './creator.js';
import { CreatorMap, finishAt, onLine } from './creatorMap.js';
import { EDGE, SETS, calledOf, climbOf, flattened, gapOf, inWay, lapLengths, lapList, lapNames, lapsSaid, listOf, onLand as on, painted, put, raised, reachOf, redrawn, rowAlong, scatter, snap, strokeToPoints, things, wiped, withCut, withLaps } from './creatorTools.js';
import { bandPage, footBar, onPage, segButtons } from './pageKit.js';
import { $, $$, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('./creatorMap.js').Sel} Sel */
/** @typedef {import('./creatorMap.js').Spot} Spot */
/** @typedef {import('./creatorTools.js').ThingList} ThingList */

/** @type {[string, string][]} */
const TOOLS = [['route', 'Route'], ['hills', 'Hills'], ['ground', 'Ground'], ['woods', 'Woods'], ['things', 'Things'], ['look', 'Look']];
const COMMON = [3000, 5000, 8000, 10000];
/** how often a brush held still does more (ms) */ const TICK = 130;
/** the page left: what is on it saved first */ let leave = () => {};
const km = (/** @type {number} */ m) => `${(m / 1000).toFixed(2)} km`;

/** @param {App} app @param {OwnDoc} start @param {string | null} [key] the one kept that it is @param {boolean} [dice] made at random just now, so another can be asked for */
export function edit(app, start, key = null, dice = false) {
  styled(); leave();
  let doc = /** @type {OwnDoc} */ (cleanDoc(start)), tool = 'route', changed = false, bad = troubles(doc), saving = 0;
  /** @type {OwnDoc[]} */ const undo = [];
  /** @type {OwnDoc[]} */ let redo = [];
  /** @type {OwnDoc | null} as it was when a finger or a slider took hold */ let before = null;
  /** @type {Sel | null} */ let sel = null;
  /** the finger is on it, to be moved */ let held = false;
  /** just put down, not picked: the next tap puts down another @type {Sel | null} */ let fresh = null;
  /** a short lap or a name being put down @type {'' | 'cut' | 'name'} */ let mode = '';
  /** the way being drawn: a stroke, or a short lap's points so far @type {number[][]} */ let draft = [];
  /** what the drag under way draws @type {'' | 'stroke' | 'row'} */ let drawing = '';
  const pick = { draw: doc.pts.length ? 'points' : 'stroke', surf: 1, width: 1, brush: 45, wipe: false, r: 170, h: 14, hill: 'one', hillR: 110, on: 'line', area: 0, areaR: 40, areaWipe: false, set: 'jump', thing: 'j0', how: 'one', thingR: 30 };
  const mine = () => !!$opt('#cr-map');
  /** @type {import('./creatorLive.js').LiveLand | null} */ let live = null;
  /** @type {import('./creatorGround.js').OnFoot | null} */ let foot = null;

  bandPage(app, { look: { k: 'trail' }, crumbs: '<button class="btn ghost small" data-nav="list">← Your courses</button>', title: '<span id="cr-title"></span>', screen: 'creator-edit', pageCls: 'cr-page',
    body: `<div class="cr"><div class="cr-map"><canvas id="cr-map" tabindex="0" aria-label="Map of your course"></canvas>
        <div class="cr-do"><button data-a="undo" aria-label="Undo" title="Undo">↶</button><button data-a="redo" aria-label="Redo" title="Redo">↷</button></div><div class="cr-zoom"><button data-a="in" aria-label="Zoom in">+</button><button data-a="out" aria-label="Zoom out">−</button><button data-a="fit" aria-label="Show all of it">⤢</button></div><p class="cr-hint" id="cr-hint"></p></div>
      <div class="cr-right"><button class="cr-live" data-walk="1" aria-label="Look around on the ground"><span class="cr-live-in" id="cr-live"></span><span class="cr-cap" id="cr-cap"></span></button>
        <div class="cr-side" id="cr-side"><div class="cr-tools" role="tablist">${TOOLS.map(([k, t]) => `<button role="tab" data-tool="${k}">${t}</button>`).join('')}</div><div class="pl"><div class="cr-panel" id="cr-panel"></div><div id="cr-bad" role="status"></div></div></div></div>
      <div class="cr-low"><div class="cr-prof"><canvas id="cr-prof" aria-label="Climb of the course"></canvas></div></div></div>`,
    foot: footBar('<span id="cr-far"></span>', '<span id="cr-line"></span>', '<button class="btn go" id="cr-go">Race it</button>') });

  const hands = {
    doc: () => doc, tool: () => tool, sel: () => sel, brush: ring, draft: () => draft, stroke: () => pick.draw === 'stroke', bad: () => bad.flatMap((t) => (t.at ? [t.at] : [])),
    grab, drag, tap, drop: letGo, undoLive,
  };
  const map = new CreatorMap(/** @type {HTMLCanvasElement} */ ($('#cr-map')), hands);
  map.size();
  void import('./creatorLive.js').then(({ LiveLand }) => {
    if (!mine() || over) return;
    live = new LiveLand({ doc: () => doc, marks: () => ({ sel, tool, ring: foot?.ring() ?? null, bare: !foot }), ready: () => { say(); foot?.made(); } });
    live.put($('#cr-live')); aim(); live.want(30);
  }).catch((e) => console.warn(e));

  /** a change while a finger or a slider is still on it: drawn, not yet looked over @param {Partial<OwnDoc>} d */
  function now(d) { before ??= doc; doc = { ...doc, ...d }; tell(); live?.draw(); }
  /** let go of: put down as one step, looked over, saved */
  function settle() {
    if (before && before !== doc) { undo.push(before); if (undo.length > 120) undo.shift(); redo = []; changed = true; dice = false; doc = /** @type {OwnDoc} */ (cleanDoc(doc)); }
    before = null; after();
  }
  /** a change at once @param {Partial<OwnDoc>} d */
  function set(d) { before ??= doc; doc = /** @type {OwnDoc} */ ({ ...doc, ...d }); settle(); }
  function after() {
    bad = troubles(doc); if (sel && sel.k !== 'fin' && !doc[sel.k][sel.i]) sel = null;
    if (!doc.loop && mode === 'cut') { mode = ''; draft = []; }
    tell(); panel(); live?.want();
    if (undo.length + redo.length && document.activeElement === document.body) (foot ? foot.pic : $opt('#cr-map'))?.focus({ preventScroll: true }); // (the button pressed is gone: the keys still work)
    clearTimeout(saving); if (changed) saving = window.setTimeout(save, 500);
  }
  function save() { clearTimeout(saving); if (!changed || doc.pts.length < 2) return true; const k = saveOwn(doc, key); if (k) { key = k; changed = false; return true; } full(app); return false; }
  /** @param {OwnDoc[]} from @param {OwnDoc[]} to */
  function step(from, to) { const d = from.pop(); if (!d) return; to.push(doc); doc = d; sel = null; draft = []; changed = true; before = null; after(); }

  // --- hands on the map
  /** a brush's size (m), if the tool in hand has one */
  function ring() { return tool === 'woods' ? pick.brush : tool === 'hills' && pick.hill !== 'one' ? pick.hillR : tool === 'ground' && pick.on === 'land' ? pick.areaR : tool === 'things' && pick.how === 'bunch' && many() && !sel ? pick.thingR : 0; }
  /** whether the thing in hand goes down in rows and bunches */
  const many = () => ['trees', 'props', 'blds'].includes(listOf(pick.thing).k);
  /** the drag itself draws something @returns {boolean} */
  const draws = () => (tool === 'route' ? pick.draw === 'stroke' && mode !== 'name' : tool === 'things' && !sel && (pick.thing[0] === 'f' || (pick.how === 'row' && many())));
  /** @param {'pts' | 'hills' | 'trees' | 'ponds' | 'blds' | 'jumps' | 'props' | 'names'} k @param {Spot} s @param {(o: number[]) => number} [reach] */
  function nearest(k, s, reach = () => s.near) { let i = -1, best = Infinity; doc[k].forEach((o, q) => { const d = Math.hypot(o[0] - s.x, o[1] - s.y); if (d < Math.max(reach(/** @type {number[]} */ (o)), s.near) && d < best) { best = d; i = q; } }); return i; }
  /** a point of one of the short laps, or the way itself (no end) @param {Spot} s @returns {Sel | null} */
  function cutAt(s) {
    for (let i = 0; i < doc.cuts.length; i++) { const c = doc.cuts[i]; for (let q = 2; q < c.length; q += 2) if (Math.hypot(c[q] - s.x, c[q + 1] - s.y) < s.near) return { k: 'cuts', i, end: (q - 2) / 2 }; }
    const C = cutsOf(doc), i = C.findIndex((c) => !!c && c.X.some((x, q) => Math.hypot(x - s.x, c.Y[q] - s.y) < Math.max(s.near * 0.7, c.w / 2)));
    return i < 0 || onLine(doc, s) ? null : { k: 'cuts', i };
  }
  /** @param {Spot} s @returns {boolean} held or painting: the drag isn't the map's */
  function grab(s) {
    held = false; before = null; drawing = ''; last = s; from0 = [s.x, s.y];
    if (tool === 'route') {
      if (mode) return (held = mode === 'cut' && pick.draw === 'stroke');
      const i = nearest('pts', s), f = finishAt(doc), nearF = f ? Math.hypot(f[0] - s.x, f[1] - s.y) < s.near : false, n = nearest('names', s), c = cutAt(s);
      if (sel?.k === 'cuts' && c?.i === sel.i && c.end != null) { sel = c; held = true; } else if (i >= 0 && !(nearF && sel?.k === 'fin')) { sel = { k: 'pts', i }; held = true; } else if (nearF) { sel = { k: 'fin', i: 0 }; held = true; }
      else if (n >= 0) { sel = { k: 'names', i: n }; held = true; } else if (c?.end != null) { sel = c; held = true; } else if (pick.draw === 'stroke') held = true;
    } else if (tool === 'hills' && pick.hill !== 'one') { held = true; tickOn(); }
    else if (tool === 'hills') {
      const h = sel?.k === 'hills' ? doc.hills[sel.i] : null, i = nearest('hills', s, (o) => Math.min(o[2] * 0.5, 60));
      if (h && sel && Math.hypot(h[0] + h[2] - s.x, h[1] - s.y) < s.near) { sel = { ...sel, end: 1 }; held = true; } else if (i >= 0) { sel = { k: 'hills', i }; held = true; }
    } else if (tool === 'ground') held = pick.on === 'land' || !!onLine(doc, s);
    else if (tool === 'woods') held = true;
    else if (tool === 'things') {
      const q = pick.how !== 'one' && many() && !sel ? null : thingAt(s);
      if (q) { sel = q; held = true; } else if (pick.thing[0] === 'f') { sel = null; held = true; } else if (pick.how !== 'one' && many()) { sel = null; held = true; }
    }
    if (held) { panel(); aim(); }
    return held;
  }
  /** taken hold of from the ground (creatorGround.js) @param {Sel} q */
  function take(q) { before = null; drawing = ''; sel = q; held = true; panel(); aim(); live?.draw(); }
  /** @param {Spot} s @returns {Sel | null} */
  function thingAt(s) {
    for (let i = 0; i < doc.fences.length; i++) { const f = doc.fences[i]; for (const e of [0, 2]) if (Math.hypot(f[e] - s.x, f[e + 1] - s.y) < s.near) return { k: 'fences', i, end: e }; }
    const b = doc.blds.findIndex((o) => fromHouse(o, s.x, s.y) < s.near * 0.6), r = nearest('props', s, (o) => reachOf('props', o[2])), t = nearest('trees', s), p = doc.ponds.findIndex((o) => fromShore(o, s.x, s.y) < 0), j = nearest('jumps', s, () => 6);
    if (j >= 0) return { k: 'jumps', i: j }; if (r >= 0) return { k: 'props', i: r }; if (b >= 0) return { k: 'blds', i: b }; if (t >= 0) return { k: 'trees', i: t }; if (p >= 0) return { k: 'ponds', i: p };
    for (let i = 0; i < doc.fences.length; i++) { const f = doc.fences[i], L = Math.hypot(f[2] - f[0], f[3] - f[1]) || 1, t2 = clamp(((s.x - f[0]) * (f[2] - f[0]) + (s.y - f[1]) * (f[3] - f[1])) / (L * L), 0, 1); if (Math.hypot(f[0] + (f[2] - f[0]) * t2 - s.x, f[1] + (f[3] - f[1]) * t2 - s.y) < s.near * 0.6) return { k: 'fences', i }; }
    return null;
  }
  /** @type {number[] | null} what is moved, as it was */ let was = null;
  /** @type {Spot} where the finger is */ let last = { x: 0, y: 0, near: 0 };
  /** and where it went down @type {number[]} */ let from0 = [0, 0];
  /** the brush's: its timer, and whether it has done anything yet */ let ticker = 0, ticked = false;
  /** as many as there can be: said once, and the brush lifted @param {string} t */
  function most(t) { if (held) app.toast(t); held = false; clearInterval(ticker); }
  function tickOn() { ticked = false; clearInterval(ticker); ticker = window.setInterval(() => { if (held && mine()) shape(last); else clearInterval(ticker); }, TICK); }
  /** the land under the brush a little higher, lower or flatter @param {Spot} s */
  function shape(s) {
    ticked = true;
    const hills = pick.hill === 'flat' ? flattened(doc.hills, s.x, s.y, pick.hillR) : raised(doc.hills, on(s.x), on(s.y), pick.hillR, pick.hill === 'up' ? 1 : -1);
    if (!hills) { most(`${LIMITS.hills} hills are the most.`); return; }
    if (hills !== doc.hills && String(hills) !== String(doc.hills)) { map.fine = false; now({ hills }); }
  }
  /** @param {Spot} s @param {Spot} from */
  function drag(s, from) {
    last = s;
    if (!held) return;
    if (tool === 'route' && !sel) { // (one long stroke)
      if (!drawing) { drawing = 'stroke'; draft = [from0]; }
      const p = draft[draft.length - 1]; if (Math.hypot(p[0] - s.x, p[1] - s.y) > 3 && draft.length < 4000) { draft.push([on(s.x, EDGE), on(s.y, EDGE)]); map.draw(); live?.draw(); }
      return;
    }
    if (!before) was = sel && sel.k !== 'fin' ? /** @type {number[] | undefined} */ (doc[sel.k][sel.i])?.slice() ?? null : null;
    if (tool === 'hills' && pick.hill !== 'one') return; // (the timer's)
    if (tool === 'ground') { paintAt(s); return; }
    if (tool === 'woods') { plant(s); return; }
    if (tool === 'things' && !sel) { lay(s, from); return; }
    if (!sel) return;
    if (sel.k === 'fin') { const l = lineOf(doc); if (l) now({ fin: Math.min(doc.pts.length - 0.01, l.u[nearestOn(l, s.x, s.y).i]) }); return; }
    if (!was) return;
    const dx = s.x - from.x, dy = s.y - from.y, m = sel.k === 'pts' ? EDGE : 0;
    if (sel.k === 'names') { const p = snap(doc, s.x, s.y, 400), n = doc.names[sel.i]; if (p) now({ names: put(doc.names, sel.i, [p[0], p[1], n[2]]) }); return; }
    if (sel.k === 'cuts') { dragCut(s, dx, dy); return; }
    if (sel.k === 'jumps') { const p = snap(doc, was[0] + dx, was[1] + dy, 400); if (p) now({ jumps: put(doc.jumps, sel.i, [p[0], p[1], was[2]]) }); return; }
    if (sel.k === 'hills' && sel.end) { now({ hills: put(doc.hills, sel.i, sized([was[0], was[1], Math.hypot(s.x - was[0], s.y - was[1]), was[3]])) }); return; }
    if (sel.k === 'fences') {
      const e = sel.end;
      now({ fences: put(doc.fences, sel.i, e == null ? [on(was[0] + dx), on(was[1] + dy), on(was[2] + dx), on(was[3] + dy), was[4]] : e ? [was[0], was[1], on(s.x), on(s.y), was[4]] : [on(s.x), on(s.y), was[2], was[3], was[4]]) }); return;
    }
    const o = [on(was[0] + dx, m), on(was[1] + dy, m), ...was.slice(2)];
    if (sel.k !== 'pts' && sel.k !== 'hills' && inWay(doc, sel.k, o)) return; // (it stops at the line's edge)
    now({ [sel.k]: put(doc[sel.k], sel.i, o) });
  }
  /** a short lap's point moved, its ends along the line @param {Spot} s @param {number} dx @param {number} dy */
  function dragCut(s, dx, dy) {
    if (!sel || !was || sel.end == null) return;
    const q = 2 + 2 * sel.end, end = !sel.end || q === was.length - 2, p = end ? snap(doc, s.x, s.y, 400) : [on(was[q] + dx, EDGE), on(was[q + 1] + dy, EDGE)], c = was.slice();
    if (p) { [c[q], c[q + 1]] = p; now({ cuts: put(doc.cuts, sel.i, c) }); }
  }
  /** a fence from one end to the other, a row along the way dragged, or a bunch wherever the brush goes @param {Spot} s @param {Spot} from */
  function lay(s, from) {
    const base = before ?? doc, { k, n } = listOf(pick.thing);
    if (k === 'fences') {
      if (base.fences.length >= LIMITS.fences) { most(`${LIMITS.fences} fences are the most.`); return; }
      now({ fences: [...base.fences, [on(from.x), on(from.y), on(s.x), on(s.y), n]] }); return;
    }
    if (base[k].length >= LIMITS[k]) { most(`${LIMITS[k]} are the most.`); return; }
    if (pick.how === 'bunch') { bunch(s); return; }
    if (drawing !== 'row') { drawing = 'row'; draft = [from0]; }
    draft.push([s.x, s.y]);
    now({ [k]: [...base[k], ...things(base, pick.thing, rowAlong(draft, gapOf(k, n)))] });
  }
  /** @param {Spot} s */
  function bunch(s) {
    const { k, n } = listOf(pick.thing);
    if (before && Math.hypot(stamp[0] - s.x, stamp[1] - s.y) < pick.thingR * 0.9) return;
    stamp = [s.x, s.y];
    const L = things(doc, pick.thing, scatter(s.x, s.y, pick.thingR, gapOf(k, n) * (k === 'trees' ? 0.8 : 1), /** @type {number[][]} */ (doc[k]), Math.random));
    if (L.length) now({ [k]: [...doc[k], ...L] });
  }
  /** where the last bunch went down */ let stamp = [0, 0];
  function letGo() {
    clearInterval(ticker); held = false; map.fine = true;
    const D = drawing, P = draft; drawing = ''; if (D) draft = [];
    if (D === 'stroke') { drawn(P); return; }
    settle();
  }
  function undoLive() { clearInterval(ticker); if (before) { doc = before; before = null; } if (drawing) draft = []; drawing = ''; }
  /** a stroke is done: the line, or a short lap @param {number[][]} P */
  function drawn(P) {
    if (mode === 'cut') { endCut(P); return; }
    const d = redrawn(doc, P, Math.max(26, last.near * 1.4));
    if (!d) { app.toast('Too short. Drag the whole way around.'); map.draw(); return; }
    const fresh = !doc.pts.length; sel = null; set(d); if (fresh) map.fit();
  }
  /** a short lap drawn, from the line back to the line @param {number[][]} P */
  function endCut(P) {
    const near = Math.max(30, last.near * 1.6), a = snap(doc, P[0][0], P[0][1], near), b = snap(doc, P[P.length - 1][0], P[P.length - 1][1], near), mid = P.length > 40 || pick.draw === 'stroke' ? strokeToPoints(P, LIMITS.via)?.pts.slice(1, -1) : P.slice(1, -1), d = a && b && mid && withCut(doc, [a, ...mid, b]);
    draft = [];
    if (!d) { app.toast(a && b ? 'It has to leave the line and come back further on, clear of the finish.' : 'It has to start on the line and end on it.', 5000); map.draw(); panel(); return; }
    mode = ''; sel = { k: 'cuts', i: doc.cuts.length }; set(d);
  }
  /** a hill no steeper than there is @param {number[]} h */
  function sized([x, y, r, h]) { const R = clamp(r, 40, 450), top = Math.round(R * HIGH); return [x, y, R, clamp(h, -top, top)]; }
  /** @param {Spot} s */
  function paintAt(s) {
    if (pick.on === 'land') {
      const areas = pick.areaWipe ? wiped(doc.areas, s.x, s.y, pick.areaR) : painted(doc.areas, on(s.x), on(s.y), pick.areaR, pick.area);
      if (!areas) most('That is as much as there can be. A bigger brush covers more.'); else if (areas !== doc.areas) now({ areas });
      return;
    }
    const q = onLine(doc, s); if (!q) return;
    const i = Math.floor(q.u) % doc.pts.length, p = doc.pts[i];
    if (p[2] !== pick.surf || p[3] !== pick.width) now({ pts: put(doc.pts, i, [p[0], p[1], pick.surf, pick.width]) });
  }
  /** @param {Spot} s */
  function plant(s) {
    if (pick.wipe) { const woods = wiped(doc.woods, s.x, s.y, pick.brush), trees = doc.trees.filter((t) => Math.hypot(t[0] - s.x, t[1] - s.y) > pick.brush); if (woods !== doc.woods || trees.length < doc.trees.length) now({ woods, trees }); return; }
    if (doc.woods.some((w) => Math.hypot(w[0] - s.x, w[1] - s.y) < Math.max(12, Math.min(w[2], pick.brush) * 0.55) && w[2] >= pick.brush * 0.8)) return;
    if (doc.woods.length >= LIMITS.woods) { most('That is as much woods as there can be. A bigger brush covers more.'); return; }
    now({ woods: [...doc.woods, [on(s.x), on(s.y), pick.brush]] });
  }
  /** @param {Spot} s */
  function tap(s) {
    clearInterval(ticker);
    if (tool === 'route') { tapRoute(s); return; }
    if (tool === 'ground') { paintAt(s); settle(); return; }
    if (tool === 'woods') { plant(s); settle(); return; }
    if (tool === 'hills' && pick.hill !== 'one') { if (!ticked) for (let i = 0; i < 2; i++) shape(s); letGo(); return; }
    if (held && !sel && tool === 'things' && pick.how === 'bunch' && many()) { lay(s, s); settle(); return; }
    if (held && sel) { settle(); return; } // (picked: grab)
    if (tool === 'hills') {
      if (sel) { sel = null; after(); return; }
      if (doc.hills.length >= LIMITS.hills) { app.toast(`${LIMITS.hills} hills are the most.`); return; }
      sel = { k: 'hills', i: doc.hills.length }; set({ hills: [...doc.hills, sized([on(s.x), on(s.y), pick.r, pick.h])] }); return;
    }
    if (tool !== 'things') return;
    if (sel && sel !== fresh) { sel = null; after(); return; }
    putDown(s);
  }
  /** the thing in hand put down there @param {Spot} s */
  function putDown(s) {
    const { k, n } = listOf(pick.thing);
    if (k === 'fences') { app.toast('Drag from one end of the fence to the other.'); return; }
    if (k === 'trees' || k === 'props' || k === 'blds' || k === 'ponds' || k === 'jumps') {
      if (doc[k].length >= LIMITS[k]) { app.toast(`${LIMITS[k]} are the most.`); return; }
      const p = k === 'jumps' ? snap(doc, s.x, s.y, Math.max(30, s.near * 1.6)) : null, o = k === 'jumps' ? p && [p[0], p[1], n] : k === 'ponds' ? [on(s.x), on(s.y), 40, 1.4, 20] : things(doc, pick.thing, [[s.x, s.y, 0]])[0];
      if (!o && k === 'jumps') { app.toast('A jump goes on the line.'); return; }
      if (!o || inWay(doc, k, o)) { app.toast('Not on the running line.'); return; }
      sel = fresh = k === 'trees' ? null : { k, i: doc[k].length };
      set({ [k]: [...doc[k], o] });
    }
  }
  /** @param {Spot} s */
  function tapRoute(s) {
    const n = doc.pts.length, near = Math.max(20, s.near * 1.5);
    if (mode === 'cut') {
      const p = snap(doc, s.x, s.y, near);
      if (!draft.length) { if (p) draft = [p]; else app.toast('Start on the line.'); panel(); map.draw(); return; }
      if (p && Math.hypot(p[0] - draft[0][0], p[1] - draft[0][1]) > 40) { endCut([...draft, p]); return; }
      if (draft.length >= LIMITS.via - 1) { app.toast(`${LIMITS.via} points are the most.`); return; }
      draft = [...draft, [on(s.x, EDGE), on(s.y, EDGE)]]; map.draw(); return;
    }
    if (mode === 'name') {
      const p = snap(doc, s.x, s.y, near); if (!p) { app.toast('Tap a spot on the line.'); return; }
      mode = ''; sel = { k: 'names', i: doc.names.length }; set({ names: [...doc.names, [p[0], p[1], `Spot ${doc.names.length + 1}`]] });
      const box = /** @type {HTMLInputElement | null} */ ($opt('#cr-spot')); box?.focus({ preventScroll: true }); box?.select(); return;
    }
    if (held && sel?.k === 'pts' && !sel.i && !doc.loop && n > 2) { sel = null; set({ loop: true, fin: 0, laps: 1 }); return; } // (the first point: the line comes back to it)
    if (held && sel) { settle(); return; }
    const c = cutAt(s);
    if (c) { if (sel?.k === 'cuts' && sel.i === c.i) addVia(c.i, s); else { sel = c; after(); } return; }
    if (sel?.k === 'cuts' || sel?.k === 'names') { sel = null; after(); return; }
    if (n >= LIMITS.pts) { app.toast(`${LIMITS.pts} points are the most.`); return; }
    const p = [on(s.x, EDGE), on(s.y, EDGE)], q = onLine(doc, s);
    let i = n;
    if (q) i = Math.min(n, Math.floor(q.u) + 1);
    else if (doc.loop) { let best = Infinity; doc.pts.forEach((a, k) => { const b = doc.pts[(k + 1) % n], d = Math.hypot(a[0] - p[0], a[1] - p[1]) + Math.hypot(b[0] - p[0], b[1] - p[1]) - Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < best) { best = d; i = k + 1; } }); }
    const from = doc.pts[Math.max(0, i - 1)], pts = [...doc.pts.slice(0, i), [...p, from?.[2] ?? 0, from?.[3] ?? 1], ...doc.pts.slice(i)];
    sel = { k: 'pts', i }; set({ pts, fin: doc.fin >= i ? doc.fin + 1 : doc.fin });
  }
  /** one more point in a short lap, where it is pressed @param {number} i @param {Spot} s */
  function addVia(i, s) {
    const c = doc.cuts[i], n = (c.length - 2) / 2; if (n >= LIMITS.via) { app.toast(`${LIMITS.via} points are the most.`); return; }
    let best = Infinity, at = 1; for (let k = 1; k < n; k++) { const [a, b] = [[c[2 * k], c[2 * k + 1]], [c[2 * k + 2], c[2 * k + 3]]], d = Math.hypot(a[0] - s.x, a[1] - s.y) + Math.hypot(b[0] - s.x, b[1] - s.y) - Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < best) { best = d; at = k; } }
    sel = { k: 'cuts', i, end: at }; set({ cuts: put(doc.cuts, i, [...c.slice(0, 2 + 2 * at), on(s.x, EDGE), on(s.y, EDGE), ...c.slice(2 + 2 * at)]) });
  }
  function drop() {
    if (!sel || sel.k === 'fin') return;
    const { k, i, end } = sel;
    if (k === 'cuts') {
      const c = doc.cuts[i], q = 2 + 2 * (end ?? 0), via = end && q < c.length - 2 && c.length > 8; sel = via ? { k, i } : null;
      set(via ? { cuts: put(doc.cuts, i, c.filter((_, j) => j !== q && j !== q + 1)) } : without(doc, i)); return;
    }
    const rest = /** @type {any[]} */ (doc[k]).filter((_, q) => q !== i); sel = null;
    if (k !== 'pts') { set({ [k]: rest }); return; }
    set({ pts: rest, ...(rest.length < 3 ? { loop: false, laps: 1, dist: 0, fin: 0 } : { fin: doc.fin >= i + 1 ? doc.fin - 1 : doc.fin }) });
  }
  /** another of the picked one, beside it */
  function copy() {
    if (!sel || !(sel.k === 'props' || sel.k === 'blds' || sel.k === 'trees' || sel.k === 'ponds' || sel.k === 'jumps')) return;
    const { k } = sel, o = doc[k][sel.i], r = k === 'ponds' ? o[2] * Math.sqrt(o[3]) : reachOf(k, o[2]);
    if (doc[k].length >= LIMITS[k]) { app.toast(`${LIMITS[k]} are the most.`); return; }
    for (let far = r * 2 + 2; far < r * 2 + 200; far += 8) for (let a = 0; a < 8; a++) {
      let p = [Math.round(o[0] + Math.cos((a * Math.PI) / 4) * far), Math.round(o[1] + Math.sin((a * Math.PI) / 4) * far)];
      if (k === 'jumps') { const q = snap(doc, p[0], p[1], 30); if (!q || Math.hypot(q[0] - o[0], q[1] - o[1]) < 10) continue; p = q; }
      const c = [...p, ...o.slice(2)];
      if (p.some((v) => v < 0 || v > 1600) || inWay(doc, k, c) || /** @type {number[][]} */ (doc[k]).some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < r * 1.6)) continue;
      sel = { k, i: doc[k].length }; set({ [k]: [...doc[k], c] }); return;
    }
    app.toast('No room beside it.');
  }
  /** run the other way @returns {Partial<OwnDoc>} */
  function turned() {
    const n = doc.pts.length, pts = doc.pts.map((_, i) => { const p = doc.pts[n - 1 - i], g = doc.pts[doc.loop ? (2 * n - 2 - i) % n : Math.max(0, n - 2 - i)]; return [p[0], p[1], g[2], g[3]]; });
    return { pts, fin: doc.loop ? (((n - 1 - doc.fin) % n) + n) % n : 0 };
  }

  // --- the picture beside it
  /** the lens where the hand is: at the point held, looking at the thing picked, at the place on the profile, or at the start */
  function aim() {
    if (!live || foot) return;
    const l = lineOf(doc), r = raceOf(doc); if (!l || !r) { say(); return; }
    const ahead = (/** @type {number} */ d) => { const D = l.loop ? d : Math.min(d, l.len - 20), [x, y] = placeAt(l, D), [tx, ty] = placeAt(l, D + 26); return { x, y, tx, ty }; };
    const o = sel && sel.k !== 'fin' && sel.k !== 'pts' && sel.k !== 'names' && sel.k !== 'cuts' ? doc[sel.k][sel.i] : null;
    if (map.mark != null) live.place = { ...ahead(map.mark), up: 2.8 };
    else if (sel?.k === 'pts') live.place = { ...ahead(alongOf(l, sel.i)), up: 2.8 };
    else if (sel?.k === 'fin') live.place = { ...ahead(r.finish - 25), up: 2.8 };
    else if (sel?.k === 'names') live.place = { ...ahead(l.d[nearestOn(l, doc.names[sel.i][0], doc.names[sel.i][1]).i]), up: 2.8 };
    else if (sel?.k === 'cuts') { const c = doc.cuts[sel.i], q = Math.min(2 + 2 * (sel.end ?? 0), c.length - 4); live.place = { x: c[q], y: c[q + 1], tx: c[q + 2], ty: c[q + 3], up: 2.8 }; } else if (o && sel) {
      const [x, y] = sel.k === 'fences' ? [(o[0] + o[2]) / 2, (o[1] + o[3]) / 2] : o, { i, off } = nearestOn(l, x, y), big = sel.k === 'hills' ? Math.min(o[2] * 1.3, 240) : sel.k === 'ponds' ? o[2] * 1.7 + 12 : sel.k === 'fences' ? 26 : Math.max(16, reachOf(sel.k, o[2]) * 3.4), k = Math.max(0, i - 4);
      const [vx, vy] = off > 12 ? [l.X[i] - x, l.Y[i] - y] : [l.X[k] - l.X[Math.min(l.n - 1, k + 5)], l.Y[k] - l.Y[Math.min(l.n - 1, k + 5)]], L = Math.hypot(vx, vy) || 1;
      live.place = { x: clamp(x + (vx / L) * big, 5, 1595), y: clamp(y + (vy / L) * big, 5, 1595), tx: x, ty: y, up: sel.k === 'hills' ? 5 : 3.2, tip: 0.06 };
    } else live.place = { ...ahead(r.start + 4), up: 2.8 };
    live.draw(); say();
  }
  /** what the picture shows */
  function say() {
    const el = $opt('#cr-cap'); if (!el) return;
    const l = lineOf(doc), r = raceOf(doc), at = map.mark != null && l && r ? (((map.mark - (doc.loop ? r.finish : 0)) % l.len) + l.len) % l.len : 0;
    el.textContent = !live?.now ? (!canRace(doc) ? 'The view from the ground comes with the line' : 'Loading the view') : map.mark != null ? `${Math.round(at / 10) * 10} m into the ${doc.loop ? 'lap' : 'race'}` : sel?.k === 'pts' ? 'At the point you\'re holding' : sel?.k === 'fin' ? 'At the finish' : sel?.k === 'cuts' ? 'On the short lap' : sel ? calledOf(doc, sel.k, sel.i) : 'At the start';
  }

  // --- what is said
  function tell() {
    if (!mine()) return;
    const r = raceOf(doc), c = climbOf(doc), stop = bad.some((t) => t.stop);
    $('#cr-title').textContent = doc.name;
    $('#cr-far').textContent = r ? xcDist(r.D) : 'Course creator';
    $('#cr-line').textContent = r ? [doc.order.length ? lapsSaid(doc) : doc.loop ? `${lapsText(r.laps)} of ${km(r.lap)}` : 'Start to finish', `${c.up} m climb`].join(', ') : 'Draw a line to race on';
    /** @type {HTMLButtonElement} */ ($('#cr-go')).disabled = stop;
    const lap = $opt('#cr-laps'); if (lap && r) lap.textContent = doc.order.length ? lapsSaid(doc) : lapsText(r.laps);
    for (const [k, L] of /** @type {[string, OwnDoc[]][]} */ ([['undo', undo], ['redo', redo]])) for (const b of $$(`[data-a=${k}]`)) b.toggleAttribute('disabled', !L.length);
    const h = hint(); for (const el of $$('.cr-hint')) el.textContent = h;
    if (!before) {
      const box = $('#cr-bad'), empty = doc.pts.length < 2;
      box.innerHTML = empty ? '' : bad.length ? bad.slice(0, 3).map((t, i) => `<div class="cr-trouble${t.stop ? '' : ' tip'}"><p>${esc(t.t)}</p>${t.at ? `<button class="lk-a" data-show="${i}">Show</button>` : ''}${t.fix ? `<button class="lk-a" data-fix="${i}">${esc(t.fix.t)}</button>` : ''}</div>`).join('') : '';
      if (!empty && !stop) box.insertAdjacentHTML('beforeend', '<button class="pl-row" id="cr-fly" data-walk="1"><b>Look around</b><i class="cr-good">Ready to race</i></button>');
    }
    profile(c.Z); map.draw(); aim(); foot?.told();
  }
  function hint() {
    const n = doc.pts.length, stroke = pick.draw === 'stroke';
    if (mode === 'cut') return stroke ? 'Drag from the line back to the line.' : draft.length ? 'Tap where it goes, then the line where it comes back.' : 'Tap the line where the short lap leaves it.';
    if (mode === 'name') return 'Tap the spot on the line.';
    if (tool === 'things') {
      if (sel && sel !== fresh) return 'Drag it to move it.';
      const { k } = listOf(pick.thing);
      if (k === 'fences') return 'Drag to draw it. It opens where the line goes through.';
      return k === 'jumps' ? 'Tap the line where it goes.' : pick.how !== 'one' && many() ? (pick.how === 'row' ? 'Drag where the row goes.' : 'Drag, or tap, where they go.') : 'Tap where it goes.';
    }
    if (tool === 'hills') return pick.hill === 'one' ? 'Tap the land for a hill. Drag it to move it.' : 'Hold and drag over the land.';
    if (tool === 'ground') return pick.on === 'land' ? 'Drag over the land.' : 'Tap a stretch of the line or drag along it.';
    if (tool === 'woods') return 'Drag to plant woods. The line runs through them.';
    if (tool !== 'route') return '';
    if (sel?.k === 'cuts') return 'Drag its points. Tap it to add one.';
    if (!n) return stroke ? 'Drag the whole way around in one stroke.' : 'Tap to put down the first point of your course.';
    if (stroke) return 'Drag to draw it again, all of it or a stretch.';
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
    x.fillStyle = '#b8bfd4'; const t = doc.loop ? (doc.cuts.length ? 'the long lap' : 'one lap') : 'the race'; x.fillText(t, W - x.measureText(t).width - 8, 15);
    if (map.mark != null) { const g = (((map.mark - start) % l.len) + l.len) % l.len; x.fillStyle = '#ffd23f'; x.fillRect((g / l.len) * W - 1, top, 3, floor - top); }
  }
  const slider = (/** @type {string} */ k, /** @type {string} */ label, /** @type {number} */ v, /** @type {[number, number, number?]} */ [a, b, by = 1], unit = 'm') => `<div class="cr-g cr-slide"><label class="label" for="cr-${k}">${label} <b data-val="${k}">${v}${unit && ` ${unit}`}</b></label><input type="range" id="cr-${k}" data-s="${k}" data-unit="${unit}" min="${a}" max="${b}" step="${by}" value="${v}"></div>`;
  const seg = (/** @type {string} */ k, /** @type {string} */ label, /** @type {[string | number, string][]} */ opts, /** @type {string | number} */ v) => `<div class="cr-g">${label ? `<span class="label">${label}</span>` : ''}<div class="seg" data-k="${k}">${segButtons(opts, v)}</div></div>`;
  const chips = (/** @type {string} */ k, /** @type {string} */ label, /** @type {[string | number, string, string?][]} */ opts, /** @type {string | number} */ v) => `<div class="cr-g">${label ? `<span class="label">${label}</span>` : ''}<div class="seg" data-k="${k}">${opts.map(([o, t, col]) => `<button class="${o === v ? 'on' : ''}" data-v="${o}">${col ? `<i style="background:${col}"></i>` : ''}${t}</button>`).join('')}</div></div>`;
  const line = (/** @type {string} */ a, /** @type {string} */ t) => `<button class="pl-row" data-a="${a}"><b>${t}</b></button>`, title = (/** @type {string} */ t) => `<div class="cr-g cr-what">${esc(t)}</div>`, DEL = line('del', 'Delete it') + line('done', 'Done');
  const idx = (/** @type {{ label: string }[]} */ l) => /** @type {[number, string][]} */ (l.map((x, i) => [i, x.label])), ground = (/** @type {{ label: string, col: string }[]} */ l) => /** @type {[number, string, string][]} */ (l.map((q, i) => [i, q.label, q.col]));
  const places = (/** @type {number} */ a, /** @type {number} */ b = PLACES.length) => PLACES.slice(a, b).map(([k, n]) => `<option value="${k}"${doc.loc === k ? ' selected' : ''}>${n}</option>`).join('');
  function panel() {
    const el = $opt('#cr-panel'); if (!el) return;
    for (const b of $$('.cr-tools button')) { const is = b.dataset.tool === tool; b.classList.toggle('on', is); b.setAttribute('aria-selected', String(is)); }
    const o = sel && sel.k !== 'fin' ? /** @type {number[]} */ (doc[sel.k][sel.i]) : null;
    el.innerHTML = (tool === 'route' ? routePanel(o) : tool === 'hills' ? hillsPanel(o) : tool === 'ground' ? groundPanel() : tool === 'woods' ? [seg('wipe', '', [[0, 'Plant'], [1, 'Clear']], Number(pick.wipe)), slider('brush', 'Brush', pick.brush, [20, 120, 5]), doc.woods.length ? line('bare', 'Clear all woods') : ''] : tool === 'things' ? thingsPanel(o)
      : [`<div class="cr-g"><label class="label" for="cr-name">Name</label><input type="text" id="cr-name" maxlength="24" autocomplete="off" value="${esc(doc.name)}"></div>`,
        `<div class="cr-g"><label class="label" for="cr-loc">Where</label><select id="cr-loc"><option value="">Anywhere it looks like</option><optgroup label="States">${places(0, STATES_N)}</optgroup><optgroup label="Countries">${places(STATES_N)}</optgroup></select></div>`,
        chips('look', 'Look', Object.entries(LOOKS).map(([k, l]) => [k, l.label]), doc.look), seg('season', 'Season', Object.entries(SEASONS).map(([k, l]) => [k, l.label]), doc.season), seg('mud', 'Going', idx(GOING), doc.mud), line('share', 'Share it')]).join('');
  }
  /** @param {number[] | null} o @returns {string[]} */
  function routePanel(o) {
    const r = raceOf(doc), by = seg('draw', mode === 'cut' ? 'Draw the short lap by' : 'Draw it by', [['points', 'Points'], ['stroke', 'One long stroke']], pick.draw), names = lapNames(doc), long = lapLengths(doc);
    if (mode) return [mode === 'cut' ? by : '', line('stop', 'Never mind')];
    if (sel?.k === 'names' && o) return [`<div class="cr-g"><label class="label" for="cr-spot">What this spot is called</label><input type="text" id="cr-spot" maxlength="20" autocomplete="off" value="${esc(String(o[2]))}"></div>`, DEL];
    if (sel?.k === 'cuts' && o) return [title(`${names[sel.i + 1]} lap, ${km(long[sel.i + 1])}`), chips('cutsurf', 'Ground', ground(SURFACES), o[0]), seg('cutwidth', 'Width', idx(WIDTHS), o[1]), sel.end && 2 * sel.end + 2 < o.length - 2 && o.length > 8 ? line('del', 'Delete the point') : '', line('delcut', `Delete the ${names[sel.i + 1].toLowerCase()} lap`), line('done', 'Done')];
    const out = [by];
    if (r) {
      out.push(`<div class="cr-g"><span class="label">Distance</span><div class="seg">${COMMON.map((D) => `<button class="${r.D === D ? 'on' : ''}" data-long="${D}">${D / 1000}K</button>`).join('')}</div></div>`);
      if (doc.loop) {
        const n = doc.order.length || r.laps;
        out.push(`<div class="pl-row"><b>Laps</b><div class="cr-step"><button data-a="less" aria-label="Fewer laps" ${n <= 1 ? 'disabled' : ''}>−</button><b id="cr-laps">${doc.order.length ? lapsSaid(doc) : lapsText(r.laps)}</b><button data-a="more" aria-label="More laps" ${n >= LIMITS.laps ? 'disabled' : ''}>+</button></div></div>`);
        if (doc.cuts.length) out.push(`<div class="cr-g"><span class="label">Press a lap to change it</span><div class="cr-laps">${lapList(doc).map((k, i) => `<button class="lk-a" data-lap="${i}" aria-label="Lap ${i + 1}: ${names[k]}"><b>${i + 1}</b> ${names[k]}</button>`).join('')}</div><p class="q-note">${names.map((t, k) => `${t} ${km(long[k])}`).join(', ')}</p></div>`);
        doc.cuts.forEach((_, i) => out.push(`<button class="pl-row" data-cut="${i}"><b>Change the ${names[i + 1].toLowerCase()} lap</b></button>`));
        if (doc.cuts.length < LIMITS.cuts) out.push(line('cut', doc.cuts.length ? 'Add another short lap' : 'Add a short lap'));
      }
    }
    if (o) out.push(line('del', 'Delete the point'));
    if (r) out.push(line('turn', 'Run it the other way'), doc.pts.length > 2 ? line('loop', doc.loop ? 'Open the loop' : 'Make it a loop') : '', doc.names.length < LIMITS.names ? line('name', 'Name a spot') : '');
    if (dice) out.push(line('dice', 'Another random one'));
    if (doc.loop) out.push('<p class="q-note">Drag the finish along the line to move it.</p>');
    return out;
  }
  /** @param {number[] | null} o @returns {string[]} */
  function hillsPanel(o) {
    if (o) return [slider('hz', o[3] < 0 ? 'Depth' : 'Height', o[3], [-Math.round(o[2] * HIGH), Math.round(o[2] * HIGH)]), slider('hr', 'How far out', o[2], [40, 450, 5]), DEL];
    return [seg('hill', 'Shape the land', [['one', 'One hill'], ['up', 'Raise'], ['down', 'Lower'], ['flat', 'Flatten']], pick.hill), pick.hill === 'one' ? '' : slider('hillR', 'Brush', pick.hillR, [40, 300, 10]),
      seg('roll', 'The land by itself', ROLLS.map((t, i) => [i, t]), doc.roll), line('reseed', 'Other bumps'), doc.hills.length ? line('flat', 'Take all hills away') : ''];
  }
  /** @returns {string[]} */
  function groundPanel() {
    const what = seg('on', '', [['line', 'The line'], ['land', 'The land']], pick.on);
    return pick.on === 'line' ? [what, chips('surf', 'Ground', ground(SURFACES), pick.surf), seg('width', 'Width', idx(WIDTHS), pick.width), line('all', 'All of the course')]
      : [what, seg('areaWipe', '', [[0, 'Paint'], [1, 'Wipe']], Number(pick.areaWipe)), pick.areaWipe ? '' : chips('area', 'Ground', ground(AREAS), pick.area), slider('areaR', 'Brush', pick.areaR, [8, 160, 4]), doc.areas.length ? line('unpaint', 'Wipe all of it') : ''];
  }
  /** @param {number[] | null} o @returns {string[]} */
  function thingsPanel(o) {
    const S = SETS.find((x) => x[0] === pick.set) ?? SETS[0], a = o && sel ? pickedPanel(o, sel) : [];
    if (o && sel !== fresh) return a;
    return [seg('set', '', SETS.map(([k, t]) => [k, t]), pick.set), chips('thing', '', S[2], pick.thing), many() ? seg('how', 'Put down', [['one', 'One at a time'], ['row', 'A row'], ['bunch', 'A bunch']], pick.how) : '', many() && pick.how === 'bunch' ? slider('thingR', 'Brush', pick.thingR, [8, 120, 2]) : '', ...a.filter((t) => t.includes('cr-slide')), o ? line('del', 'Delete it') : ''];
  }
  /** @param {number[]} o @param {Sel} q @returns {string[]} */
  function pickedPanel(o, q) {
    const COPY = q.k === 'fences' ? '' : line('copy', 'Copy it'), t = title(calledOf(doc, q.k, q.i));
    if (q.k === 'ponds') return [t, slider('pr', 'Size', o[2], [12, 160]), slider('pl', 'How long', o[3], [1, 3, 0.1], ''), slider('pa', 'Turned', o[4], [0, 179], '°'), COPY, DEL];
    if (q.k === 'blds') return [seg('bk', '', idx(BUILDINGS), o[2]), slider('ba', 'Turned', o[3], [0, 179], '°'), COPY, DEL];
    if (q.k === 'jumps') return [seg('jk', '', idx(JUMPS), o[2]), COPY, DEL];
    return [t, q.k === 'props' ? slider('pt', 'Turned', o[3], [0, 359], '°') : '', COPY, DEL];
  }
  /** a slider moved @param {HTMLInputElement} t */
  function slid(t) {
    const k = String(t.dataset.s), v = Number(t.value), o = sel && sel.k !== 'fin' ? /** @type {number[]} */ (doc[sel.k][sel.i]) : null, b = $opt(`[data-val="${k}"]`);
    if (k === 'brush' || k === 'hillR' || k === 'areaR' || k === 'thingR') { pick[k] = v; map.draw(); }
    if (o && sel) {
      map.fine = false;
      if (sel.k === 'hills') { const h = sized(k === 'hr' ? [o[0], o[1], v, o[3]] : [o[0], o[1], o[2], v]); pick.r = h[2]; pick.h = h[3]; now({ hills: put(doc.hills, sel.i, h) }); }
      if (sel.k === 'ponds') { const p = o.slice(); p[k === 'pr' ? 2 : k === 'pl' ? 3 : 4] = v; if (!inWay(doc, 'ponds', p)) now({ ponds: put(doc.ponds, sel.i, p) }); }
      if (sel.k === 'blds' || sel.k === 'props') { const p = [o[0], o[1], o[2], v]; if (!inWay(doc, sel.k, p)) now({ [sel.k]: put(doc[sel.k], sel.i, p) }); }
    }
    if (b) b.textContent = `${v}${t.dataset.unit && ` ${t.dataset.unit}`}`;
  }
  /** one lap more or fewer @param {1 | -1} by */
  function lapsBy(by) {
    if (doc.order.length) { const L = lapList(doc); set(withLaps(by > 0 ? [...L, 0] : L.slice(0, -1))); return; }
    const f = raceOf(doc)?.laps ?? 1; set({ laps: clamp(by > 0 ? Math.floor(f + 1.001) : Math.ceil(f - 1.001), 1, LIMITS.laps), dist: 0 });
  }
  /** @param {string} a */
  function act(a) {
    const n = Math.max(1, Math.round(raceOf(doc)?.laps ?? 1));
    if (a === 'undo') step(undo, redo); else if (a === 'redo') step(redo, undo);
    else if (a === 'in' || a === 'out') map.zoom(a === 'in' ? 1.5 : 1 / 1.5); else if (a === 'fit') map.fit();
    else if (a === 'del') drop();
    else if (a === 'delcut') { if (sel) { const { i } = sel; sel = null; set(without(doc, i)); } }
    else if (a === 'copy') copy();
    else if (a === 'done') { sel = null; after(); }
    else if (a === 'less' || a === 'more') lapsBy(a === 'more' ? 1 : -1);
    else if (a === 'cut' || a === 'name') { mode = a; sel = null; draft = []; tell(); panel(); }
    else if (a === 'stop') { mode = ''; draft = []; tell(); panel(); }
    else if (a === 'turn') { sel = null; set(turned()); }
    else if (a === 'loop') { sel = null; set(doc.loop ? { loop: false, laps: 1, dist: 0, fin: 0 } : { loop: true, laps: n, fin: 0 }); }
    else if (a === 'dice') { undo.length = 0; changed = false; newRandom(app); }
    else if (a === 'reseed') set({ seed: 1 + Math.floor(new RNG().next() * 65000) });
    else if (a === 'flat') set({ hills: [] });
    else if (a === 'bare') set({ woods: [] });
    else if (a === 'unpaint') set({ areas: [] });
    else if (a === 'all') set({ pts: doc.pts.map((p) => [p[0], p[1], pick.surf, pick.width]) });
    else if (a === 'share') { if (doc.pts.length < 2) app.toast('Draw a line first.'); else share(app, doc); }
  }
  /** @param {string} k @param {string} v */
  function choose(k, v) {
    const o = sel && sel.k !== 'fin' ? /** @type {number[]} */ (doc[sel.k][sel.i]) : null;
    if (k === 'surf' || k === 'width' || k === 'area') pick[k] = Number(v); else if (k === 'wipe' || k === 'areaWipe') pick[k] = v === '1'; else if (k === 'thing' || k === 'hill' || k === 'on' || k === 'how') { pick[k] = v; if (tool === 'things') sel = null; }
    else if (k === 'draw') { pick.draw = v; draft = []; } else if (k === 'set') { pick.set = v; pick.thing = (SETS.find((x) => x[0] === v) ?? SETS[0])[2][0][0]; sel = null; }
    else if (o && sel && k === 'bk') { set({ blds: put(doc.blds, sel.i, [o[0], o[1], Number(v), o[3]]) }); return; }
    else if (o && sel && k === 'jk') { set({ jumps: put(doc.jumps, sel.i, [o[0], o[1], Number(v)]) }); return; }
    else if (o && sel && (k === 'cutsurf' || k === 'cutwidth')) { set({ cuts: put(doc.cuts, sel.i, put(o, k === 'cutsurf' ? 0 : 1, Number(v))) }); return; }
    else if (k === 'look' || k === 'season') { set({ [k]: v }); return; } else { set({ [k]: Number(v) }); return; }
    tell(); panel();
  }
  /** the page put on the ground (creatorGround.js), and back on the map */
  async function walk() {
    const l = live, { OnFoot } = await import('./creatorGround.js');
    if (!mine() || !l || foot) return;
    if (!canRace(doc)) { app.toast(bad.find((t) => t.stop)?.t ?? 'Draw a line first.'); return; }
    mode = ''; draft = []; if (tool === 'route' || tool === 'look') { tool = 'things'; sel = null; }
    foot = new OnFoot({ live: l, hands: { ...hands, take, draws, brush: ring }, side: $('#cr-side'), closed: () => { foot = null; l.put($('#cr-live')); map.size(); after(); } });
    tell(); panel();
  }
  onPage({ click: (b) => {
    const { nav, tool: t, a, v, long, show, fix, lap, cut } = b.dataset, k = /** @type {HTMLElement | null} */ (b.closest('[data-k]'))?.dataset.k;
    if (nav === 'list') { bye(); creatorHome(app); return; }
    if (b.id === 'cr-go') { if (canRace(doc)) { changed ||= !key; if (save()) bye(); raceIt(app, doc); } return; }
    if (b.dataset.walk) { void walk().catch((e) => { console.error(e); app.toast('The view couldn\'t be opened.'); }); return; }
    if (t) { tool = t; sel = null; mode = ''; draft = []; tell(); panel(); }
    else if (a) act(a);
    else if (lap) { const L = lapList(doc).slice(), i = Number(lap); L[i] = (L[i] + 1) % (doc.cuts.length + 1); set(withLaps(L)); }
    else if (cut) { sel = { k: 'cuts', i: Number(cut) }; const [, , x, y] = doc.cuts[sel.i]; if (!foot) map.see(x, y); after(); }
    else if (long) { const d = madeLong(doc, Number(long)); if (d) set(d); else app.toast(`This line is too far from ${Number(long) / 1000}K. Make it ${Number(long) > (raceOf(doc)?.lap ?? 0) ? 'longer' : 'shorter'} first.`, 4000); map.fit(); }
    else if (show) { const at = bad[Number(show)]?.at; if (at) { if (foot) foot.go(at[0], at[1]); else map.show(at[0], at[1]); } }
    else if (fix) { const f = bad[Number(fix)]?.fix; if (f) { sel = null; set(f.to(doc)); } }
    else if (k && v != null) choose(k, v);
  }, input: (t) => { if (t.dataset.s) slid(t); },
  change: (t) => {
    if (t.dataset.s) { map.fine = true; settle(); }
    if (t.id === 'cr-name') { const n = nameOf(t, app); if (n && n !== doc.name) set({ name: cleanName(n) }); else t.value = doc.name; }
    if (t.id === 'cr-loc') { const to = String(/** @type {{ value?: string }} */ (/** @type {unknown} */ (t)).value ?? ''); if ((doc.loc ?? '') !== to) set({ loc: to || undefined }); }
    if (t.id === 'cr-spot' && sel?.k === 'names') { const was2 = doc.names[sel.i], n = nameOf(t, app); if (n && n !== was2[2]) set({ names: put(doc.names, sel.i, [was2[0], was2[1], n]) }); else t.value = was2[2]; }
  },
  key: (e, t) => {
    if (t.matches?.('input, textarea')) { if (e.key === 'Enter' && (t.id === 'cr-name' || t.id === 'cr-spot')) t.blur(); return; }
    const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z';
    if (z || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y')) { e.preventDefault(); act(z && !e.shiftKey ? 'undo' : 'redo'); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { if (sel) { e.preventDefault(); drop(); } else if (mode === 'cut' && draft.length) { e.preventDefault(); draft = draft.slice(0, -1); tell(); } }
    else if (e.key === 'Escape' && !foot && (mode || sel)) { mode = ''; draft = []; sel = null; after(); }
    else if (t.id === 'cr-map' && /^Arrow/.test(e.key)) {
      e.preventDefault();
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (sel?.k === 'pts') { const p = doc.pts[sel.i]; set({ pts: put(doc.pts, sel.i, [on(p[0] + dx * 5, EDGE), on(p[1] + dy * 5, EDGE), p[2], p[3]]) }); } else { map.x += (dx * 60) / map.k; map.y += (dy * 60) / map.k; map.hold(); map.draw(); }
    }
  } });
  const prof = $('#cr-prof'), look = (/** @type {PointerEvent} */ e) => { const l = lineOf(doc), r = prof.getBoundingClientRect(); if (!l) return; map.mark = ((doc.loop ? Number(raceOf(doc)?.finish) : 0) + clamp((e.clientX - r.left) / r.width, 0, 1) * l.len * 0.9999) % l.len; tell(); };
  prof.onpointermove = look; prof.onpointerdown = look; prof.onpointerleave = () => { map.mark = null; tell(); };
  const away = () => { if (changed) save(); };
  window.addEventListener('pagehide', away);
  let over = false;
  /** (another page put up in this one's place by the menu or a link: what was changed is saved all the same) */
  function bye() { over = true; away(); clearInterval(ticker); foot?.gone(); foot = null; live?.gone(); live = null; map.gone(); window.removeEventListener('pagehide', away); leave = () => {}; }
  leave = bye;
  after();
}
