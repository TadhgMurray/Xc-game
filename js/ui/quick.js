// Quick race setup and the course atlas.

import { $, $$, esc, RNG, store, clamp } from '../util.js';
import { COURSES, DIVISIONS, courseById, courseStats, raceDistance, TERRAIN } from '../data/courses.js';
import { makeAthlete, TACTICS, ATTRS } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor } from '../game/fields.js';
import { drawMap, drawProfile } from '../render/overview.js';
import { runRace } from './raceScreen.js';

export function courseCards(sel) {
  return `<div class="courses">${COURSES.map((c) => {
    const st = courseStats(c);
    return `<button class="ccard ${c.id === sel ? 'on' : ''}" data-course="${c.id}">
      <div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}"></canvas></div>
      <div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div>
      <div class="stats"><span><b>${st.perKm}</b> m climb/km</span><span><b>${Math.round(c.mud * 10)}</b>/10 mud</span><span><b>${c.temp}°</b>C</span></div></div>
    </button>`;
  }).join('')}</div>`;
}

export function paintCourseThumbs(root = document) {
  requestAnimationFrame(() => $$('canvas[data-map]', root).forEach((cv) => drawMap(cv, courseById(cv.dataset.map), { casing: 'rgba(255,255,255,0.55)' })));
}

// Quick race is race day only: no training, no form, everyone fit and rested. Who you are
// is a level and a strength; the rest is tactics.
const STRENGTHS = {
  allround: { label: 'All-rounder', sub: 'No weaknesses, no tricks', mod: {} },
  kicker: { label: 'Kicker', sub: 'Sit in, then fly over the last 400 m', mod: { kck: 12, spd: 6, end: -2, hil: -3 } },
  grinder: { label: 'Grinder', sub: 'Big engine; make it hard from a long way out', mod: { end: 3, con: 4, kck: -8, spd: -5 } },
  climber: { label: 'Climber', sub: 'Attack the hills, hang on elsewhere', mod: { hil: 14, kck: -5, spd: -3 } },
  mudder: { label: 'Mudder', sub: 'The worse the ground, the better', mod: { mud: 15, hil: 3, kck: -5, spd: -4 } },
};
const GOAL = { varsity: 0.25, star: 0.08, phenom: 0 };

const LEVELS = [
  { k: 'varsity', label: 'Varsity', off: 0, sub: 'A solid scorer' },
  { k: 'star', label: 'Star', off: 9, sub: 'Top-ten material' },
  { k: 'phenom', label: 'Phenom', off: 18, sub: 'Expected to win' },
];
const FIELDS = {
  hs: [{ k: 'dual', label: 'Dual meet', n: 2 }, { k: 'inv', label: 'Invitational', n: 12 }, { k: 'champ', label: 'Championship', n: 22 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 2 }, { k: 'inv', label: 'Invitational', n: 14 }, { k: 'champ', label: 'Nationals', n: 30 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 4 }, { k: 'inv', label: 'Area champs', n: 8 }, { k: 'champ', label: 'World champs', n: 14 }],
};

export function quickRace(app, preset = {}) {
  const saved = store.get('harrier.quick', {});
  const st = { course: preset.course || saved.course || 'vcp', div: saved.div || 'hsB', field: saved.field || 'inv', role: saved.role || 'race', level: saved.level || 'star', str: STRENGTHS[saved.str] ? saved.str : 'allround', name: saved.name || 'Jordan Reyes' };
  const render = () => {
    const tier = DIVISIONS[st.div].tier;
    const fields = FIELDS[tier];
    if (!fields.find((f) => f.k === st.field)) st.field = 'inv';
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Quick race</h2>
        <p class="lead">Race day only: no training, no form. Everyone toes the line fit and rested, so it comes down to tactics: when you move, who you follow, where you hide from the wind, and whether you have anything left for the last 400 m.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:30px">
        <div><span class="label">Course</span>${courseCards(st.course)}</div>
        <div class="grid2">
          <div style="display:grid;gap:18px;align-content:start">
            <div><span class="label">Division</span><div class="seg" data-k="div">${Object.entries(DIVISIONS).map(([k, d]) => `<button data-v="${k}" class="${st.div === k ? 'on' : ''}">${esc(d.short)}</button>`).join('')}</div></div>
            <div><span class="label">Field</span><div class="seg" data-k="field">${fields.map((f) => `<button data-v="${f.k}" class="${st.field === f.k ? 'on' : ''}">${esc(f.label)}</button>`).join('')}</div></div>
            <div><span class="label">You</span><div class="seg" data-k="role"><button data-v="race" class="${st.role === 'race' ? 'on' : ''}">Race it</button><button data-v="watch" class="${st.role === 'watch' ? 'on' : ''}">Watch it</button></div></div>
          </div>
          <div style="display:grid;gap:18px;align-content:start;${st.role === 'watch' ? 'opacity:.4;pointer-events:none' : ''}">
            <div><label class="label" for="q-name">Runner name</label><input type="text" id="q-name" value="${esc(st.name)}" maxlength="28" autocomplete="off"></div>
            <div><span class="label">Level</span><div class="seg" data-k="level">${LEVELS.map((l) => `<button data-v="${l.k}" class="${st.level === l.k ? 'on' : ''}">${l.label}</button>`).join('')}</div></div>
            <div><span class="label">Your strength</span><div class="chips" data-k="str">${Object.entries(STRENGTHS).map(([k, t]) => `<button class="chip ${st.str === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div><div class="muted" style="font-size:14px;margin-top:6px">${esc(STRENGTHS[st.str].sub)}</div></div>
          </div>
        </div>
        <div class="btn-row"><button class="btn go" id="q-go" style="font-size:22px;min-height:54px;padding:10px 30px">To the start line</button><span class="muted" id="q-sum"></span></div>
      </div></div>`, 'quick');
    paintCourseThumbs();
    const c = courseById(st.course), D = raceDistance(c, st.div);
    $('#q-sum').textContent = `${c.name} · ${DIVISIONS[st.div].label} · ${(D / 1000).toFixed(D % 1000 ? 2 : 0)}K · ${fields.find((f) => f.k === st.field).n} teams`;
  };
  render();
  const page = $('#scr-page');
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.course) { st.course = b.dataset.course; render(); return; }
    const grp = b.closest('[data-k]');
    if (grp && b.dataset.v) { st.name = $('#q-name')?.value || st.name; st[grp.dataset.k] = b.dataset.v; render(); return; }
    if (b.id === 'q-go') { st.name = $('#q-name')?.value.trim() || 'Jordan Reyes'; store.set('harrier.quick', st); start(); }
  };
  function start() {
    const rng = new RNG();
    const div = DIVISIONS[st.div], tier = div.tier;
    const course = courseById(st.course);
    const f = FIELDS[tier].find((x) => x.k === st.field);
    const base = BASE_LEVEL[tier];
    const include = [];
    const playerIds = [];
    if (st.role === 'race') {
      const lv = LEVELS.find((l) => l.k === st.level);
      const [first, ...rest] = st.name.split(' ');
      const me = makeAthlete(rng, { sex: div.sex, level: base + lv.off, tactic: 'pack', first, last: rest.join(' ') || 'Runner', nation: tier === 'pro' ? 'USA' : null });
      // a fair runner for the level: ratings set, not rolled, then the chosen strength
      const L = base + lv.off;
      Object.assign(me.a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
      for (const [k, d] of Object.entries(STRENGTHS[st.str].mod)) me.a[k] += d;
      for (const k of Object.keys(me.a)) me.a[k] = Math.round(clamp(me.a[k], 20, 99));
      const team = { id: 'tYOU', name: tier === 'pro' ? 'Harrier International' : 'Harrier Track Club', short: 'HTC', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' };
      const mates = [];
      for (let k = 0; k < (tier === 'pro' ? 5 : 6); k++) mates.push(makeAthlete(rng, { sex: div.sex, level: base + 1 - k * 1.5, nation: tier === 'pro' ? 'USA' : null }));
      include.push({ team, athletes: [me, ...mates] });
      playerIds.push(me.id);
    }
    const field = makeField(rng, { divKey: st.div, nTeams: f.n - include.length, include });
    const n = field.entrants.length;
    const goal = st.role === 'race' ? Math.max(1, Math.ceil(n * GOAL[st.level])) : null;
    const race = new Race({ course, divKey: st.div, distance: raceDistance(course, st.div), entrants: field.entrants, teams: field.teams, playerIds, scoring: scoringFor(tier), meetName: `${course.name} ${f.label}`, raceDay: true, goal });
    runRace(app, { race, mode: st.role === 'race' ? 'player' : 'watch', onDone: () => quickRace(app, { course: st.course }), continueLabel: 'Back to setup', onQuit: () => quickRace(app, { course: st.course }) });
  }
}

export function atlas(app, sel = 'vcp') {
  const render = () => {
    const c = courseById(sel), st = courseStats(c);
    const surf = {};
    for (const s of c.s) surf[s[3]] = (surf[s[3]] || 0) + (s[1] - s[0]);
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Course atlas</h2>
        <p class="lead">Thirteen courses, from New York's Flats to the mills of Lombardy. Nine are traced from OpenStreetMap paths with real terrain heights; the race routes on them are reconstructions. The other four are drawn from descriptions.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:30px">
        <div class="grid2" style="align-items:start">
          <div style="background:${c.theme.grass};border-radius:10px;position:relative;aspect-ratio:1/0.86"><canvas id="a-map" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
          <div>
            <span class="tag">${esc(c.region)}</span>
            <h3 style="font-size:clamp(36px,4.6vw,52px);font-weight:800;margin:8px 0 2px">${esc(c.name)}</h3>
            <div class="muted" style="font-size:18px">${esc(c.place)}</div>
            <p style="font-size:17px">${esc(c.blurb)}</p>
            <p class="muted" style="font-size:15px">Known for: ${esc(c.meets)}</p>
            <p class="muted" style="font-size:13px">${c.source ? `Map: © ${esc(c.source.map)} contributors · Elevation: ${esc(c.source.elev)} via OpenTopoData · Route reconstructed` : 'Layout approximated from race descriptions'}</p>
            <div class="meters" style="grid-template-columns:repeat(4,minmax(0,1fr))">
              <div class="meter"><span class="label">Lap</span><div class="v">${(c.lap / 1000).toFixed(2)} km</div></div>
              <div class="meter"><span class="label">Climb</span><div class="v">${st.gain} m</div></div>
              <div class="meter"><span class="label">Toughness</span><div class="v">${st.difficulty}/10</div></div>
              <div class="meter"><span class="label">Race day</span><div class="v">${c.temp}°C</div></div>
            </div>
            <span class="label">Surface</span>
            <div style="display:flex;height:14px;border-radius:7px;overflow:hidden;margin-bottom:6px">${Object.entries(surf).map(([k, v]) => `<i style="flex:${v};background:${{ grass: '#6f9a45', dirt: '#b38a5c', woods: '#556b3a', mud: '#5b4330', paved: '#8a8a8a', gravel: '#a39a8a', sand: '#d8c39a' }[k]}"></i>`).join('')}</div>
            <div class="muted" style="font-size:14px">${Object.entries(surf).map(([k, v]) => `${TERRAIN[k].label} ${Math.round((v / c.lap) * 100)}%`).join(' · ')}</div>
            <div class="btn-row" style="margin-top:18px"><button class="btn go" data-race="${c.id}">Race here</button></div>
          </div>
        </div>
        <div><span class="label">Elevation, one lap</span><div style="background:var(--turf);border-radius:10px;height:190px;position:relative;padding:0"><canvas id="a-prof" style="position:absolute;inset:8px 12px;width:calc(100% - 24px);height:calc(100% - 16px)"></canvas></div></div>
        <div><span class="label">All courses</span>${courseCards(sel)}</div>
      </div></div>`, 'atlas');
    requestAnimationFrame(() => {
      drawMap($('#a-map'), c, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' });
      drawProfile($('#a-prof'), { course: c, labels: true, axis: true, surface: true, bg: '#0f3d2e' });
    });
    paintCourseThumbs();
  };
  render();
  $('#scr-page').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.race) return quickRace(app, { course: b.dataset.race });
    if (b.dataset.course) { sel = b.dataset.course; render(); window.scrollTo(0, 0); $('#scr-page').scrollTop = 0; }
  };
}
