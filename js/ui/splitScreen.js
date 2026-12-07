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

import { $, $$, esc, store, ordinal, fmtTime } from '../util.js';
import { Scene } from '../render/scene.js';
import { drawMap } from '../render/overview.js';
import { shortName } from '../sim/athlete.js';

// By the number of views (Scene opts): the share of the device's resolution drawn at (res, not
// the pixel style); how far ahead the behind view draws the course (reach, metres: a quarter
// of the screen shows little of the last stretch, and leaving it out saves a third of the time
// a view takes); and how much closer the side view is (near: fewer metres of course to draw,
// and bigger runners in a small view).
const RES = [1, 1, 0.85, 0.75, 0.75], REACH = [0, 0, 0, 230, 230], NEAR = [0, 0, 0, 1.3, 1.3];
const LABEL = { chase: 'Behind', side: 'Side' };

// The screens split screen is the first choice on: a laptop, a TV, a tablet held sideways.
// On a phone, even held sideways, the shared view is.
export const splitFits = (w, h) => w >= 900 && h >= 480;

// Columns and rows for n views in a w x h area: two side by side or one above the other,
// whichever makes views nearer the shape of a TV picture; three or four in quarters.
export function splitGrid(n, w, h) {
  if (n > 2) return { cols: 2, rows: 2 };
  const off = (a) => Math.abs(Math.log(Math.max(1e-3, a) / 1.5));
  return off(w / 2 / h) <= off(w / (h / 2)) ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
}

// Who a player's view follows: them, and once they've been home a few seconds, whichever of the
// others still running is furthest on, so they can watch a friend come in
export function viewTarget(race, locals, P) {
  if (!P.done || race.t - P.time < 4) return P;
  const run = locals.filter((q) => !q.done);
  return run.length ? run.reduce((a, b) => (b.s > a.s ? b : a)) : P;
}

// api: what runRace hands the hooks (race, root, scene); panel(P, i): a player's console panel
// (multi.js); touch: the panels are on the sides of the screen, so a view only has a name bar
export function splitScreen(api, locals, { panel, touch = false }) {
  const { race, root, scene: main } = api, n = locals.length;
  const nameOf = (r) => r.pname || shortName(r.ath);
  const shared = { tick: 0 };
  const picks = store.get('harrier.splitViews') || [];
  const box = document.createElement('div');
  box.className = `split n${n}`;
  box.innerHTML = locals.map((P, i) => `<div class="sv" data-pi="${i}" style="--tag:${P.tag}"><canvas class="sv-cv"></canvas>
      <div class="sv-foot">${touch ? `<div class="sv-who"><b class="mp-tag">P${i + 1}</b><span class="sv-place num"></span></div>` : panel(P, i)}
      <button class="cbtn sv-view" data-sview="${i}" title="This view: from behind or from the side"></button></div></div>`).join('')
    + (n === 3 ? '<div class="sv sv-info"><canvas class="sv-map"></canvas><div class="sv-rows"></div></div>' : '');
  root.insertBefore(box, $('.hud', root));
  root.classList.add('mp-split');
  $('#board', root)?.classList.add('hidden-sm'); // over a view: the Board button brings it up
  // the clock and the race's name are a bar across the top; with keys and a mouse the console
  // goes, and its speed buttons join the bar (on a touch screen the console stays between the
  // players' buttons, as it is with the shared view)
  const top = $('.hud-top', root), speed = $('#speed', root), speedHome = speed?.parentElement;
  if (!touch && speed) top.insertBefore(speed, $('#h-board', root));
  const artW = () => root.clientWidth || window.innerWidth;
  const views = locals.map((P, i) => {
    const cell = $(`.sv[data-pi="${i}"]`, box);
    return { P, i, cell, foot: $('.sv-foot', cell), btn: $('.sv-view', cell), sc: null };
  });
  let t = 0, on = true;

  // the grid for the space there is, then each view's size and what its panel covers
  function layout() {
    const th = top.offsetHeight + 'px';
    if (box.style.top !== th) { box.style.top = th; root.style.setProperty('--split-top', th); }
    const g = splitGrid(n, box.clientWidth || window.innerWidth, box.clientHeight || window.innerHeight);
    box.classList.toggle('c2', g.cols === 2); box.classList.toggle('r2', g.rows === 2);
    for (const v of views) {
      if (!v.sc) {
        v.sc = new Scene($('canvas', v.cell), { shared, artW, res: RES[n], reach: REACH[n] || undefined, near: NEAR[n] || undefined });
        v.sc.setRace(race);
        v.sc.view = picks[v.i] === 'side' || picks[v.i] === 'chase' ? picks[v.i] : main.view;
        v.sc.follow = v.P;
        v.sc.zoom = v.sc.zoomTarget = main.zoomTarget;
      } else v.sc.resize();
      const fh = touch ? 0 : v.foot.offsetHeight; // (on a touch screen it's a small tag in the corner)
      v.sc.insetBottom = fh; v.sc.hideBottom = fh; // the panel is opaque: no need to draw under it
    }
  }
  layout();
  const label = () => { for (const v of views) { const k = LABEL[v.sc.view] || 'Behind'; if (v.btn.textContent !== k) v.btn.textContent = k; } };
  label();
  const remember = () => store.set('harrier.splitViews', views.map((v) => v.sc.view));
  const setView = (v, view) => { v.sc.view = view; }; // what a view needs is made when it's first drawn

  // the 4th quarter with three players: the course map and the standings
  function info() {
    const cell = $('.sv-info', box); if (!cell) return;
    const cv = $('.sv-map', cell);
    if (cv.clientWidth > 20 && cv.clientHeight > 20) drawMap(cv, race.course, { race });
    const list = race.standings(), W0 = race.finishers.length ? race.results()[0].r : null, rows = [];
    const row = (r, i) => {
      const g = r.done ? (i === 0 ? fmtTime(r.time) : '+' + fmtTime(r.time - W0.time)) : i === 0 ? fmtTime(race.t, 0) : '+' + race.gapAt(r).toFixed(1);
      rows.push(`<div class="brow ${r.isPlayer ? 'me' : ''}" style="${r.isPlayer ? `--tag:${r.tag}` : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${r.isPlayer ? r.tag : r.team?.colors[0] || '#888'}"></span><span class="nm">${esc(r.isPlayer ? nameOf(r) : shortName(r.ath))}<small>${esc(r.team?.short || '')}</small></span><span class="g">${g}</span></div>`);
    };
    const top = Math.min(5, list.length);
    for (let i = 0; i < top; i++) row(list[i], i);
    list.forEach((r, i) => { if (i >= top && r.isPlayer) row(r, i); });
    $('.sv-rows', cell).innerHTML = rows.join('');
  }

  return {
    views,
    // the race, a view at a time; with the split gone (watching the rest), the one picture
    draw(dt) {
      if (!on) return main.frame(dt);
      shared.tick++;
      for (const v of views) {
        const sc = v.sc;
        if (sc.style !== main.style) { sc.useStyle(main.style); sc.resize(true); sc.chase = null; }
        sc.zoomTarget = main.zoomTarget; sc.timeScale = main.timeScale;
        sc.follow = viewTarget(race, locals, v.P);
        sc.frame(dt);
      }
    },
    // the first frame's pictures, a piece a call, view by view
    warmUp() {
      if (!on) return main.warmUp();
      for (const v of views) if (!v.sc.warmUp()) return false;
      return true;
    },
    hud(dt) {
      if (!on) return;
      t -= dt;
      if (t > 0) return;
      t = 0.25;
      layout(); // a panel that grew, a turned tablet
      label();
      if (touch) for (const v of views) { const e = $('.sv-place', v.cell), P = v.P, s = ordinal(P.done ? P.place : P.curPlace); if (e.textContent !== s) e.textContent = s; }
      for (const v of views) {
        const f = v.sc.follow, away = f && f !== v.P;
        v.cell.classList.toggle('watching', !!away);
        v.cell.dataset.watch = away ? `Watching ${nameOf(f)}` : '';
      }
      info();
    },
    toggle(i) {
      const v = views[i]; if (!v) return;
      setView(v, v.sc.view === 'chase' ? 'side' : 'chase');
      remember(); label();
    },
    // V (or the camera button): every view
    setAll(view) { if (!on) return; for (const v of views) setView(v, view); remember(); label(); },
    resize() { if (on) layout(); },
    remove() {
      if (!on) return;
      on = false;
      box.remove();
      if (speed && speedHome && speed.parentElement !== speedHome) speedHome.appendChild(speed);
      root.classList.remove('mp-split');
      main.resize(true);
    },
  };
}
