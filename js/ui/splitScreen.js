// Split screen for two to four players on one screen: a view of the race each, following their
// own runner, with their console panel along the bottom of it. With three players the fourth
// quarter shows the course map and the standings. localHooks (multi.js) makes one when the
// quick race setup says Split screen, and hands runRace (raceScreen.js) its draw, warmUp,
// onView and resize.
//
// Every view is a Scene (js/render/scene.js) of the one race, so the sim is shared. So are the
// pictures baked for the course (bakeCache.js: sky, tree lines, ground tiles, tree sprites and
// the backdrop are kept by size, and views of one size use the same ones). Each view draws at
// a lower resolution: in the pixel style its art pixels are as big as the whole screen's would
// be, so two views together draw about as many as one full screen; the other styles draw at a
// share of the device's resolution (RES).

import { esc, store, ordinal, fmtGap, fmtTime } from '../util.js';
import { $, $opt, $canvas } from './screenTypes.js';
import { Scene } from '../render/scene.js';
import { NEXT_VIEW, cleanView, showView, viewOf } from '../render/viewOpts.js';
import { drawMap } from '../render/overview.js';
import { shortName } from '../sim/athlete.js';
import { splitHand } from './viewHand.js';

/** each view's own button says what it shows, short */ const SHORT = { chase: 'Behind', side: 'Side', eyes: '1st person' };

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./raceScreen.js').ViewKind} View */

// By the number of views (Scene opts): the share of the device's resolution drawn at (res, not
// the pixel style); how far ahead the behind view draws the course (reach, meters: a quarter
// of the screen shows little of the last stretch, and leaving it out saves a third of the time
// a view takes); and how much closer the side view is (near: fewer meters of course to draw,
// and bigger runners in a small view).
const RES = [1, 1, 0.85, 0.75, 0.75], REACH = [0, 0, 0, 230, 230], NEAR = [0, 0, 0, 1.3, 1.3];

/**
 * Columns and rows for n views in a w x h area: two side by side or one above the other,
 * whichever makes views nearer the shape of a TV picture; three or four in quarters.
 * @param {number} n @param {number} w @param {number} h
 */
export function splitGrid(n, w, h) {
  if (n > 2) return { cols: 2, rows: 2 };
  /** @param {number} a */
  const off = (a) => Math.abs(Math.log(Math.max(1e-3, a) / 1.5));
  return off(w / 2 / h) <= off(w / (h / 2)) ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
}

/**
 * Who a player's view follows: them, and once they've been home a few seconds, whichever of the
 * others still running is furthest on, so they can watch a friend come in.
 * @param {{ t: number }} race @param {Runner[]} locals @param {Runner} P
 */
export function viewTarget(race, locals, P) {
  if (!P.done || race.t - (P.time ?? P.out?.t ?? 0) < 4) return P;
  const run = locals.filter((q) => !q.done);
  return run.length ? run.reduce((a, b) => (b.s > a.s ? b : a)) : P;
}

/**
 * In a guillotine race, the one player left in it once the others have been out a few seconds: they get the whole
 * screen. (Two who raced for the win keep their views.) @param {Race} race @param {Runner[]} locals
 */
export function lastIn(race, locals) {
  if (!race.cuts) return null;
  const on = locals.filter((q) => !q.done);
  return on.length === 1 && locals.every((q) => q === on[0] || (q.out && race.t - q.out.t >= 4)) ? on[0] : null;
}

/** @param {Runner} r */
const nameOf = (r) => r.pname ?? shortName(r.ath);

/** the 4th quarter with three players: the course map and the standings @param {HTMLElement} cell @param {Race} race */
function info(cell, race) {
  const cv = $canvas('.sv-map', cell);
  if (cv.clientWidth > 20 && cv.clientHeight > 20) drawMap(cv, race.course, { race });
  /** @type {Runner[]} */
  const list = race.standings();
  const W0 = race.finishers.length ? race.results()[0].r : null;
  /** @param {Runner} r @param {number} i */
  const row = (r, i) => {
    let g = i === 0 ? fmtTime(race.t, 0) : '+' + race.gapAt(r).toFixed(1);
    if (r.out) g = `Cut ${r.out.cut.k}`;
    else if (r.done) g = i === 0 ? fmtTime(r.time) : '+' + fmtGap((r.time ?? 0) - (W0?.time ?? 0));
    const me = r.isPlayer;
    return `<div class="brow ${me ? 'me' : ''}" style="${me ? `--tag:${r.tag}` : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${me ? r.tag : r.team?.colors[0] ?? '#888'}"></span><span class="nm">${esc(me ? nameOf(r) : shortName(r.ath))}<small>${esc(r.team?.short ?? '')}</small></span><span class="g">${g}</span></div>`;
  };
  $('.sv-rows', cell).innerHTML = list.map((r, i) => (i < 5 || r.isPlayer ? row(r, i) : '')).join('');
}

/** the views, each with its player's panel @param {Runner[]} locals @param {(P: Runner, i: number) => string} panel @param {boolean} touch */
function splitBox(locals, panel, touch) {
  const box = document.createElement('div'), n = locals.length;
  box.className = `split n${n}`;
  box.innerHTML = locals.map((P, i) => `<div class="sv" data-pi="${i}" style="--tag:${P.tag}"><canvas class="sv-cv"></canvas>
      <div class="sv-foot">${touch ? `<div class="sv-who"><b class="mp-tag">P${i + 1}</b><span class="sv-place num"></span></div>` : panel(P, i)}
      <button class="cbtn sv-view" data-sview="${i}" title="This view: from behind, from the side or first person"></button></div></div>`).join('')
    + (n === 3 ? '<div class="sv sv-info"><canvas class="sv-map"></canvas><div class="sv-rows"></div></div>' : '');
  return box;
}

/**
 * The last one in: the one picture underneath made ready a piece at a time, then shown in place of the views.
 * @template {{ P: Runner, cell: HTMLElement, sc: Scene }} V
 * @param {{ race: Race, locals: Runner[], views: V[], main: Scene, box: HTMLElement, root: HTMLElement }} o @param {number} tick @returns {V | null}
 */
function readySolo({ race, locals, views, main, box, root }, tick) {
  const P = lastIn(race, locals), v = P && views.find((x) => x.P === P);
  if (!v) return null;
  showView(main, viewOf(v.sc)); main.follow = P;
  if (tick % 3 || !main.warmUp()) return null;
  box.classList.add('solo'); root.classList.add('mp-solo'); v.cell.classList.add('on');
  return v;
}

/** a view's place (on a touch screen) and whose race it shows, when that's not its player's @param {{ P: Runner, cell: HTMLElement, sc: Scene }} v @param {boolean} touch */
function placeAndWatch({ P, cell, sc }, touch) {
  const e = $('.sv-place', cell), s = ordinal(P.done ? P.place : P.curPlace), f = sc.follow, away = f && f !== P;
  if (touch && e.textContent !== s) e.textContent = s;
  cell.classList.toggle('watching', !!away);
  cell.dataset.watch = away ? `Watching ${nameOf(f)}` : '';
}

/** the grid for the space there is, under the top bar @param {HTMLElement} box @param {HTMLElement} root @param {string} th @param {number} n */
function gridOn(box, root, th, n) {
  if (box.style.top !== th) { box.style.top = th; root.style.setProperty('--split-top', th); }
  const g = splitGrid(n, box.clientWidth || window.innerWidth, box.clientHeight || window.innerHeight);
  box.classList.toggle('c2', g.cols === 2); box.classList.toggle('r2', g.rows === 2);
}

/**
 * @param {{ race: Race, root: HTMLElement, scene: Scene }} api

 what runRace hands the hooks
 * @param {Runner[]} locals the players on this screen
 * @param {{ panel: (P: Runner, i: number) => string, touch?: boolean }} o panel: a player's console panel (multi.js);
 *   touch: the panels are on the sides of the screen, so a view only has a name bar
 */
export function splitScreen({ race, root, scene: main }, locals, { panel, touch = false }) {
  const n = locals.length;
  const shared = { tick: 0 };
  /** @type {unknown[]} */
  const picks = store.get('harrier.splitViews') ?? [];
  const box = splitBox(locals, panel, touch);
  root.insertBefore(box, $('.hud', root));
  root.classList.add('mp-split');
  $opt('#board', root)?.classList.add('hidden-sm'); // over a view: the Board button brings it up
  // the clock and the race's name are a bar across the top; with keys and a mouse the console
  // goes, and its speed buttons join the bar (on a touch screen the console stays between the
  // players' buttons, as it is with the shared view)
  const top = $('.hud-top', root), speed = $opt('#speed', root), speedHome = speed?.parentElement;
  if (!touch && speed) top.insertBefore(speed, $('#h-board', root));
  const artW = () => root.clientWidth || window.innerWidth;
  const grid = () => gridOn(box, root, top.offsetHeight + 'px', n);
  grid(); // before the views are made: they take their size from their cell
  const opts = { shared, artW, res: RES[n], reach: REACH[n] || undefined, near: NEAR[n] || undefined };
  const views = locals.map((P, i) => {
    const cell = $(`.sv[data-pi="${i}"]`, box), pick = picks[i];
    /** @type {Scene & { hideBottom?: number }} */
    const sc = new Scene($canvas('canvas', cell), opts);
    sc.setRace(race);
    showView(sc, pick ? cleanView(pick) : viewOf(main));
    sc.follow = P; sc.zoom = sc.zoomTarget = main.zoomTarget;
    return { P, cell, foot: $('.sv-foot', cell), btn: $('.sv-view', cell), sc };
  });
  const infoCell = $opt('.sv-info', box);
  /** all of them drawn by one worker, where there can be one */ const hand = splitHand(views.map((v) => v.sc), artW);
  let t = 0;
  /** @type {typeof views[number] | null} the one with the whole screen */ let solo = null;
  // the grid again, then each view's size and what its panel covers
  const layout = () => {
    grid();
    if (solo) { main.insetBottom = touch ? 0 : solo.foot.offsetHeight; main.hideBottom = main.insetBottom; return; }
    for (const v of views) {
      v.sc.resize();
      const fh = touch ? 0 : v.foot.offsetHeight; // (on a touch screen it's a small tag in the corner)
      v.sc.insetBottom = fh; v.sc.hideBottom = fh; // the panel is opaque: no need to draw under it
    }
  };
  layout();

  const label = () => views.forEach((v) => { const k = SHORT[viewOf(v.sc)]; if (v.btn.textContent !== k) v.btn.textContent = k; });
  label();

  // what a view needs is made when it's first drawn
  const remember = () => { if (solo) showView(main, viewOf(solo.sc)); store.set('harrier.splitViews', views.map((v) => viewOf(v.sc))); label(); };

  return {
    /** each player's view */ get scenes() { return solo ? [main] : views.map((v) => v.sc); },
    // the views' WebGL contexts let go of with the race (the palette pass they share among them too)
    hand,
    cleanup() { hand?.leave(); for (const v of views) v.sc.dispose(); /** @type {{ gq?: { g?: { dispose(): void } } }} */ (shared).gq?.g?.dispose(); },
    // the race, a view at a time
    /** @param {number} dt */
    draw(dt) {
      shared.tick++;
      if (solo) { main.frame(dt); return; }
      for (const v of views) {
        const sc = v.sc;
        if (sc.style !== main.style) { sc.useStyle(main.style); sc.resize(true); sc.dropChase(); }
        sc.zoomTarget = main.zoomTarget; sc.timeScale = main.timeScale;
        sc.follow = viewTarget(race, locals, v.P);
        if (!hand?.on) sc.frame(dt);
      }
      if (hand?.on) hand.draw(dt); else hand?.clear();
      if (race.cuts && (solo = readySolo({ race, locals, views, main, box, root }, shared.tick))) { layout(); main.frame(0); if (hand) { hand.made = true; hand.leave(); } } // (the whole screen is the page's to draw)
    },
    // the first frame's pictures, a piece a call, view by view
    warmUp: () => (solo ? main.warmUp() : views.every((v) => v.sc.warmUp())),
    /** @param {number} dt */
    hud(dt) {
      t -= dt;
      if (t > 0) return;
      t = 0.25;
      layout(); // a panel that grew, a turned tablet
      label();
      for (const v of views) placeAndWatch(v, touch);
      if (infoCell) info(infoCell, race);
    },
    /** @param {number} i */
    toggle(i) {
      const sc = views.at(i)?.sc; if (!sc) return;
      showView(sc, NEXT_VIEW[viewOf(sc)]);
      remember();
    },
    // V (or the camera button): every view
    /** @param {View} view */
    setAll(view) { for (const v of views) showView(v.sc, view); remember(); },
    resize: layout,
    remove() {
      hand?.leave();
      box.remove();
      if (speed && speedHome && speed.parentElement !== speedHome) speedHome.appendChild(speed);
      root.classList.remove('mp-split', 'mp-solo');
      if (solo) main.insetBottom = main.hideBottom = 0;
      main.resize(true);
    },
  };
}
