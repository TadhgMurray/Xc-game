// Quick race setup and the course atlas.

import { $, $$, esc, RNG, store, clamp } from '../util.js';
import { COURSES, TRACKS, TRACK_EVENTS, eventName, xcDist, DIVISIONS, courseById, courseStats, raceDistance, TERRAIN } from '../data/courses.js';
import { makeAthlete, TACTICS, ATTRS } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor } from '../game/fields.js';
import { drawMap, drawProfile } from '../render/overview.js';
import { runRace } from './raceScreen.js';
import { factsRow } from './facts.js';
import { RELAYS, RELAY_EVENTS, RELAY_FIELDS, isRelay, relayShort, relayTeamCount, quickRelay, relayEventsFor } from '../sim/relay.js';
import { courseRating, courseParts, secText, REF5K } from '../sim/rating.js';
import { fmtTime } from '../util.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { isSteeple, evShort } from '../data/events.js';
import { ovalOf } from '../data/oval.js';
import { eventFit, specialize } from '../sim/trackEvents.js';
import { playersBlock, onPlayersClick, readNames, localPlayers, localRace, maxLocal } from './quickMulti.js';
import { localHooks } from './multi.js';

// the course rating on a card: seconds per 5 km against a flat track, at the division's distance
const cardRating = (c, divKey) => { try { return courseRating(c, raceDistance(c, divKey)); } catch (e) { console.warn('course rating', e); return null; } };
export function courseCards(sel, divKey = 'hsB') {
  return `<div class="courses">${COURSES.map((c) => {
    const st = courseStats(c), cr = cardRating(c, divKey);
    return `<button class="ccard ${c.id === sel ? 'on' : ''}" data-course="${c.id}">
      <div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}"></canvas></div>
      <div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div>
      <dl class="stats"><div><dt>Climb</dt><dd>${st.perKm} m/km</dd></div><div><dt>Mud</dt><dd>${Math.round(c.mud * 10)}/10</dd></div><div><dt>Race day</dt><dd>${c.temp}°C</dd></div></dl>
      ${cr ? `<div class="stats one"><span class="crate" title="Course rating: how much slower than a flat track, for a 15:00 5K runner"><b>${secText(cr.sec5k)}</b> per 5K against a track</span></div>` : ''}</div>
    </button>`;
  }).join('')}</div>`;
}

export function trackCards(sel) {
  return `<div class="courses">${TRACKS.map((c) => `<button class="ccard ${c.id === sel ? 'on' : ''}" data-track="${c.id}">
      <div class="thumb" style="background:${c.theme.grass}"><canvas data-map="${c.id}"></canvas></div>
      <div class="meta"><h4>${esc(c.name)}</h4><div class="where">${esc(c.place)}</div>
      <dl class="stats"><div><dt>Track</dt><dd><i style="display:inline-block;width:10px;height:10px;vertical-align:-1px;margin-right:5px;background:${c.surface}"></i>${c.indoor ? `${c.lap} m ${c.oval.bank ? 'banked' : 'flat'}, indoors` : '400 m outdoors'}</dd></div><div><dt>Race day</dt><dd>${c.temp}°C</dd></div></dl></div>
    </button>`).join('')}</div>`;
}

export function paintCourseThumbs(root = document) {
  requestAnimationFrame(() => $$('canvas[data-map]', root).forEach((cv) => drawMap(cv, courseById(cv.dataset.map), { casing: 'rgba(255,255,255,0.55)' })));
}

// Quick race is race day only: no training, no form, everyone fit and rested. Who you are
// is a level and a strength; the rest is tactics.
export const STRENGTHS = {
  allround: { label: 'All-rounder', sub: 'No weaknesses, no tricks', mod: {} },
  kicker: { label: 'Kicker', sub: 'Sit in, then fly over the last 400 m', mod: { kck: 12, spd: 6, end: -2, hil: -3 } },
  grinder: { label: 'Grinder', sub: 'Big engine; make it hard from a long way out', mod: { end: 3, con: 4, kck: -8, spd: -5 } },
  climber: { label: 'Climber', sub: 'Attack the hills, hang on elsewhere', mod: { hil: 14, kck: -5, spd: -3 } },
  mudder: { label: 'Mudder', sub: 'The worse the ground, the better', mod: { mud: 15, hil: 3, kck: -5, spd: -4 } },
  steepler: { label: 'Steepler', sub: 'Clean over the barriers and the water jump', mod: { kck: -3, spd: -2 }, hrd: 18, track: true },
};
export const GOAL = { varsity: 0.25, star: 0.08, phenom: 0 };

export const LEVELS = [
  { k: 'varsity', label: 'Varsity', off: 0, sub: 'A solid scorer' },
  { k: 'star', label: 'Star', off: 9, sub: 'Top-ten material' },
  { k: 'phenom', label: 'Phenom', off: 18, sub: 'Expected to win' },
];
// On the track it is one runner per school or club, and no team score.
export const TRACK_FIELDS = {
  hs: [{ k: 'dual', label: 'Dual meet', n: 8, lvl: 2 }, { k: 'inv', label: 'Invitational', n: 12, lvl: 8 }, { k: 'champ', label: 'State final', n: 14, lvl: 17 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 8, lvl: 2 }, { k: 'inv', label: 'Invitational', n: 14, lvl: 7 }, { k: 'champ', label: 'NCAA final', n: 16, lvl: 13 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 10, lvl: 0 }, { k: 'inv', label: 'Diamond League', n: 14, lvl: 2 }, { k: 'champ', label: 'World final', n: 16, lvl: 3 }],
};
// an 800 is run in lanes, eight at most (six indoors); a 1000 is ten at most; a steeple
// field stays small enough to see the barriers
export const trackN = (f, D, c) => (D === 800 ? Math.min(f.n, c?.oval ? ovalOf(c).lanes : 8) : D === 1000 ? Math.min(f.n, 10) : isSteeple(D) ? Math.min(f.n, 14) : D >= 10000 ? Math.round(f.n * 1.5) : f.n);
// indoor championships have their own names
const INDOOR_CHAMP = { hs: 'Indoor nationals', college: 'NCAA Indoors', pro: 'US Indoors' }, INDOOR_INV = { hs: 'Invitational', college: 'Invitational', pro: 'Indoor Tour' };
export const fieldsFor = (tier, trk, course) => (trk ? TRACK_FIELDS[tier].map((f) => (!course?.indoor || f.k === 'dual' ? f : { ...f, label: (f.k === 'champ' ? INDOOR_CHAMP : INDOOR_INV)[tier] })) : FIELDS[tier]);
export const FIELDS = {
  // lvl: how much stronger than an ordinary field; a championship draws the best
  hs: [{ k: 'dual', label: 'Dual meet', n: 2, lvl: 0 }, { k: 'inv', label: 'Invitational', n: 12, lvl: 4 }, { k: 'champ', label: 'Championship', n: 22, lvl: 13 }],
  college: [{ k: 'dual', label: 'Dual meet', n: 2, lvl: 0 }, { k: 'inv', label: 'Invitational', n: 14, lvl: 3 }, { k: 'champ', label: 'Nationals', n: 30, lvl: 10 }],
  pro: [{ k: 'dual', label: 'Grand prix', n: 4, lvl: 0 }, { k: 'inv', label: 'Area champs', n: 8, lvl: 1 }, { k: 'champ', label: 'World champs', n: 14, lvl: 4 }],
};

export function quickRace(app, preset = {}) {
  const saved = store.get('harrier.quick', {});
  const st = { kind: preset.course ? 'xc' : preset.track ? 'track' : saved.kind || 'xc', track: preset.track || saved.track || 'hayward', ev: saved.ev || {}, course: preset.course || saved.course || 'vcp', div: saved.div || 'hsB', field: saved.field || 'inv', role: saved.role || 'race', level: saved.level || 'star', str: STRENGTHS[saved.str] ? saved.str : 'allround', name: saved.name || 'Jordan Reyes' };
  st.players = clamp(+saved.players || 1, 1, 4); st.mp = localPlayers(saved.mp); // more than one player on this screen (quickMulti.js)
  const render = () => {
    const tier = DIVISIONS[st.div].tier, trk = st.kind === 'track';
    const tc = courseById(st.track), fields = fieldsFor(tier, trk, tc);
    const evs = tc?.indoor ? INDOOR_QUICK[tier] : TRACK_EVENTS[tier], rels = relayEventsFor(tier, tc);
    if (!evs.includes(+st.ev[tier]) && !rels.includes(st.ev[tier])) st.ev[tier] = tc?.indoor && evs.includes(1609) ? 1609 : evs[evs.length > 2 ? 1 : 0];
    const rel = trk && isRelay(st.ev[tier]) ? RELAYS[st.ev[tier]] : null; // a relay: one team per school, you run one leg
    if (rel && !(+st.leg < rel.legs.length)) st.leg = rel.legs.length - 1;
    if (!fields.find((f) => f.k === st.field)) st.field = 'inv';
    if (!trk && STRENGTHS[st.str].track) st.str = 'allround';
    st.players = Math.min(st.players, maxLocal());
    const strs = Object.entries(STRENGTHS).filter(([, t]) => trk || !t.track);
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Quick race</h2>
        <p class="lead">Race day only: no training, no form. Everyone toes the line fit and rested, so it comes down to tactics: when you move, who you follow, where you hide from the wind, and whether you have anything left for the last 400 m.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:30px">
        <div><div class="seg" data-k="kind" style="margin-bottom:14px"><button data-v="xc" class="${trk ? '' : 'on'}">Cross country</button><button data-v="track" class="${trk ? 'on' : ''}">Track</button></div>
          <span class="label">${trk ? 'Stadium' : 'Course'}</span>${trk ? trackCards(st.track) : courseCards(st.course, st.div)}</div>
        <div class="grid2">
          <div style="display:grid;gap:18px;align-content:start">
            <div><span class="label">Division</span><div class="seg" data-k="div">${Object.entries(DIVISIONS).map(([k, d]) => `<button data-v="${k}" class="${st.div === k ? 'on' : ''}">${esc(d.short)}</button>`).join('')}</div></div>
            ${trk ? `<div><span class="label">Event</span><div class="seg" data-k="event">${evs.map((d) => `<button data-v="${d}" class="${+st.ev[tier] === d ? 'on' : ''}" title="${eventName(d)}">${evShort(d)}</button>`).join('')}</div></div>` : ''}
            ${trk ? `<div><span class="label">Relays</span><div class="seg" data-k="event">${rels.map((k) => `<button data-v="${k}" class="${st.ev[tier] === k ? 'on' : ''}">${relayShort(k)}</button>`).join('')}</div></div>` : ''}
            <div><span class="label">Field</span><div class="seg" data-k="field">${fields.map((f) => `<button data-v="${f.k}" class="${st.field === f.k ? 'on' : ''}">${esc(f.label)}</button>`).join('')}</div></div>
            <div><span class="label">You</span><div class="seg" data-k="role"><button data-v="race" class="${st.role === 'race' ? 'on' : ''}">Race it</button><button data-v="watch" class="${st.role === 'watch' ? 'on' : ''}">Watch it</button></div></div>
          </div>
          <div style="display:grid;gap:18px;align-content:start;${st.role === 'watch' ? 'opacity:.4;pointer-events:none' : ''}">
            ${rel ? `<div><span class="label">Your leg</span><div class="seg" data-k="leg">${rel.legs.map((d, k) => `<button data-v="${k}" class="${+st.leg === k ? 'on' : ''}">Leg ${k + 1}, ${d} m</button>`).join('')}</div><div class="muted" style="font-size:14px;margin-top:6px">AI teammates run the other legs.</div></div>` : ''}
            <div><label class="label" for="q-name">Runner name</label><input type="text" id="q-name" value="${esc(st.name)}" maxlength="28" autocomplete="off"></div>
            <div><span class="label">Level</span><div class="seg" data-k="level">${LEVELS.map((l) => `<button data-v="${l.k}" class="${st.level === l.k ? 'on' : ''}">${l.label}</button>`).join('')}</div></div>
            <div><span class="label">Your strength</span><div class="chips" data-k="str">${strs.map(([k, t]) => `<button class="chip ${st.str === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div><div class="muted" style="font-size:14px;margin-top:6px">${esc(STRENGTHS[st.str].sub)}</div></div>
            ${rel ? '' : playersBlock(st, trk)}
          </div>
        </div>
        <div class="q-go"><button class="btn go" id="q-go">To the start line</button><span id="q-sum"></span></div>
      </div></div>`, 'quick');
    paintCourseThumbs();
    const f = fields.find((x) => x.k === st.field);
    if (rel) {
      const c = courseById(st.track);
      $('#q-sum').innerHTML = factsRow([['Stadium', c.name], ['Race', `${DIVISIONS[st.div].label} ${rel.name}`], ['Field', `${relayTeamCount(rel.key, st.field, c)} teams`]]);
    } else if (trk) {
      const c = courseById(st.track), D = +st.ev[tier];
      $('#q-sum').innerHTML = factsRow([['Stadium', c.name], ['Race', `${DIVISIONS[st.div].label} ${eventName(D)}`], ['Field', `${trackN(f, D, c)} runners`]]);
    } else {
      const c = courseById(st.course), D = raceDistance(c, st.div);
      $('#q-sum').innerHTML = factsRow([['Course', c.name], ['Race', `${DIVISIONS[st.div].label}, ${xcDist(D)}`], ['Field', `${f.n} teams`]]);
    }
  };
  render();
  const page = $('#scr-page');
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.course) { st.course = b.dataset.course; render(); return; }
    if (b.dataset.track) { st.track = b.dataset.track; render(); return; }
    readNames(st, page);
    if (onPlayersClick(st, b)) { st.name = $('#q-name')?.value || st.name; render(); return; }
    const grp = b.closest('[data-k]');
    if (grp && b.dataset.v) {
      st.name = $('#q-name')?.value || st.name;
      if (grp.dataset.k === 'players') st.players = +b.dataset.v;
      else if (grp.dataset.k === 'event') st.ev[DIVISIONS[st.div].tier] = isRelay(b.dataset.v) ? b.dataset.v : +b.dataset.v;
      else st[grp.dataset.k] = b.dataset.v;
      render(); return;
    }
    if (b.id === 'q-go') { st.name = $('#q-name')?.value.trim() || 'Jordan Reyes'; store.set('harrier.quick', st); start(); }
  };
  function start() {
    const rng = new RNG();
    const div = DIVISIONS[st.div], tier = div.tier;
    const trk = st.kind === 'track';
    if (trk && isRelay(st.ev[tier])) return startRelay(rng, div, tier);
    if (st.role === 'race' && st.players > 1) { // two to four on this screen
      const { race, humans } = localRace(st);
      const back = () => quickRace(app, trk ? { track: st.track } : { course: st.course });
      return runRace(app, { race, mode: 'player', multi: localHooks(race, humans), onDone: back, continueLabel: 'Back to setup', onQuit: back });
    }
    const course = courseById(trk ? st.track : st.course);
    const f = fieldsFor(tier, trk, course).find((x) => x.k === st.field);
    const D = trk ? +st.ev[tier] : raceDistance(course, st.div);
    const base = BASE_LEVEL[tier];
    // the player's level is relative to the field they're in
    const bump = f.lvl || 0;
    const include = [];
    const playerIds = [];
    if (st.role === 'race') {
      const lv = LEVELS.find((l) => l.k === st.level);
      const [first, ...rest] = st.name.split(' ');
      const me = makeAthlete(rng, { sex: div.sex, level: base + bump + lv.off, tactic: 'pack', first, last: rest.join(' ') || 'Runner', nation: tier === 'pro' ? 'USA' : null });
      // a fair runner for the level: ratings set, not rolled, then the chosen strength
      const L = base + bump + lv.off;
      Object.assign(me.a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
      for (const [k, d] of Object.entries(STRENGTHS[st.str].mod)) me.a[k] += d;
      for (const k of Object.keys(me.a)) me.a[k] = Math.round(clamp(me.a[k], 20, 99));
      me.hrd = Math.round(clamp(L - 22 + (STRENGTHS[st.str].hrd || 0), 25, 95)); // hurdling: a steepler has drilled it
      const team = { id: 'tYOU', name: tier === 'pro' ? 'Harrier International' : 'Harrier Track Club', short: 'HTC', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' };
      const mates = [];
      for (let k = 0; k < (trk ? 0 : tier === 'pro' ? 5 : 6); k++) mates.push(makeAthlete(rng, { sex: div.sex, level: base + bump + 1 - k * 1.5, nation: tier === 'pro' ? 'USA' : null }));
      include.push({ team, athletes: [me, ...mates] });
      playerIds.push(me.id);
    }
    const field = trk ? trackField(rng, D, tier, { divKey: st.div, nTeams: trackN(f, D, course) - include.length, perTeam: 1, level: base + bump, include })
      : makeField(rng, { divKey: st.div, nTeams: f.n - include.length, level: base + bump, include });
    const n = field.entrants.length;
    const goal = st.role === 'race' ? Math.max(1, Math.ceil(n * GOAL[st.level])) : null;
    const race = new Race({ course, divKey: st.div, distance: D, entrants: field.entrants, teams: field.teams, playerIds, scoring: scoringFor(tier), meetName: `${course.name} ${f.label}`, raceDay: true, goal });
    const back = () => quickRace(app, trk ? { track: st.track } : { course: st.course });
    runRace(app, { race, mode: st.role === 'race' ? 'player' : 'watch', onDone: back, continueLabel: 'Back to setup', onQuit: back });
  }
  // a relay: one team per school or club; you run the leg you picked, AI teammates the rest
  function startRelay(rng, div, tier) {
    const course = courseById(st.track), key = st.ev[tier];
    let me = null;
    if (st.role === 'race') {
      const lv = LEVELS.find((l) => l.k === st.level), L = BASE_LEVEL[tier] + RELAY_FIELDS[st.field].lvl + lv.off;
      const [first, ...rest] = st.name.split(' ');
      me = makeAthlete(rng, { sex: div.sex, level: L, tactic: 'pack', first, last: rest.join(' ') || 'Runner', nation: tier === 'pro' ? 'USA' : null });
      Object.assign(me.a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
      for (const [k, d] of Object.entries(STRENGTHS[st.str].mod)) me.a[k] += d;
      for (const k of Object.keys(me.a)) me.a[k] = Math.round(clamp(me.a[k], 20, 99));
    }
    const team = { id: 'tYOU', name: tier === 'pro' ? 'Harrier International' : 'Harrier Track Club', short: 'HTC', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' };
    const race = quickRelay({ course, divKey: st.div, relay: key, field: st.field, me, team, leg: +st.leg || 0, goalBy: st.level, meetName: `${course.name} ${(fieldsFor(tier, true, course).find((x) => x.k === st.field) || {}).label || ''}`.trim() });
    const back = () => quickRace(app, { track: st.track });
    runRace(app, { race, mode: me ? 'player' : 'watch', onDone: back, continueLabel: 'Back to setup', onQuit: back });
  }
}

// A track field: draw half as many again and keep the event's specialists (an 800 runner's
// speed, a steepler's hurdling), so the 800 is not won by a 10,000 m runner.
export function trackField(rng, ev, tier, opts) {
  const need = opts.nTeams, include = opts.include || [];
  const f = makeField(rng, { ...opts, nTeams: Math.ceil(need * 1.5), include: [] });
  const picked = f.entrants.map((e) => ({ e, k: eventFit(e.ath, ev) + rng.normal(0, 1.5) })).sort((a, b) => b.k - a.k).slice(0, need).map((x) => x.e);
  for (const e of picked) specialize(e.ath, ev, rng, tier);
  const teams = {}, entrants = [];
  for (const e of picked) { teams[e.teamId] = f.teams[e.teamId]; entrants.push(e); }
  for (const inc of include) { teams[inc.team.id] = inc.team; for (const ath of inc.athletes) entrants.push({ ath, teamId: inc.team.id }); }
  return { teams, entrants };
}

export function atlas(app, sel = 'vcp') {
  const render = () => {
    const c = courseById(sel), st = courseStats(c);
    // the course rating at each division's distance
    const rates = [['hsB', 'High school'], ['colW', 'College women'], ['colM', 'College men'], ['proM', 'Senior']].map(([k, l]) => ({ l, D: raceDistance(c, k), ...courseRating(c, raceDistance(c, k)) })).filter((x, i, a) => a.findIndex((y) => y.D === x.D) === i);
    const cr = rates[0];
    const surf = {};
    for (const s of c.s) surf[s[3]] = (surf[s[3]] || 0) + (s[1] - s[0]);
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Course atlas</h2>
        <p class="lead">${COURSES.length} courses, from New York's Flats to the mills of Lombardy and the banks of the Danube. ${COURSES.filter((k) => k.source && !k.source.approx).length} are traced from OpenStreetMap paths with real terrain heights; the race routes on them are reconstructions. ${((n) => `${n} more ${n === 1 ? 'is' : 'are'}`)(COURSES.filter((k) => k.source?.approx).length)} laid out by hand on the map of the real venue, with real heights. The other ${COURSES.filter((k) => !k.source).length} are drawn from descriptions.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:30px">
        <div class="grid2" style="align-items:start">
          <div style="background:${c.theme.grass};position:relative;aspect-ratio:1/0.86"><canvas id="a-map" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
          <div>
            <span class="tag">${esc(c.region)}</span>
            <h3 style="font-size:clamp(36px,4.6vw,52px);font-weight:800;margin:8px 0 2px">${esc(c.name)}</h3>
            <div class="muted" style="font-size:18px">${esc(c.place)}</div>
            <p style="font-size:17px">${esc(c.blurb)}</p>
            <p class="muted" style="font-size:15px">Known for: ${esc(c.meets)}</p>
            <p class="muted" style="font-size:13px">${c.source ? `Map © ${esc(c.source.map)} contributors. Elevation: ${esc(c.source.elev)} via OpenTopoData. ${c.source.approx ? 'Loop laid out by hand on the venue, not the exact race route.' : 'Route reconstructed.'}` : 'Layout approximated from race descriptions'}</p>
            <div class="meters" style="grid-template-columns:repeat(4,minmax(0,1fr))">
              <div class="meter"><span class="label">Lap</span><div class="v">${(c.lap / 1000).toFixed(2)} km</div></div>
              <div class="meter"><span class="label">Climb</span><div class="v">${st.gain} m</div></div>
              <div class="meter" title="How much slower than a flat 400 m track, for a 15:00 5K runner"><span class="label">Rating</span><div class="v">${secText(cr.sec5k)}<small style="font-size:14px"> /5K</small></div></div>
              <div class="meter"><span class="label">Race day</span><div class="v">${c.temp}°C</div></div>
            </div>
            <p class="rate-parts"><b>${secText(cr.sec5k)} per 5 km against a flat track</b> (${cr.pct >= 0 ? '+' : '−'}${Math.abs(cr.pct).toFixed(1)}%): a ${fmtTime(REF5K, 0)} 5000 m runner on a track runs about ${fmtTime(REF5K + cr.sec5k, 0)} for 5 km here at the same effort. ${courseParts(cr).length ? `Where it goes: ${esc(courseParts(cr).join(', '))}.` : ''} Heat and wind on the day come on top.</p>
            <p class="rate-parts muted">${rates.map((x) => `${esc(x.l)} ${esc(xcDist(x.D))}: ${secText(x.sec5k)}`).join('; ')}</p>
            <span class="label">Surface</span>
            <div style="display:flex;height:14px;overflow:hidden;margin-bottom:6px">${Object.entries(surf).map(([k, v]) => `<i style="flex:${v};background:${{ grass: '#6f9a45', dirt: '#b38a5c', woods: '#556b3a', mud: '#5b4330', paved: '#8a8a8a', gravel: '#a39a8a', sand: '#d8c39a' }[k]}"></i>`).join('')}</div>
            <div class="muted" style="font-size:14px">${Object.entries(surf).map(([k, v]) => `${TERRAIN[k].label} ${Math.round((v / c.lap) * 100)}%`).join(', ')}</div>
            <div class="btn-row" style="margin-top:18px"><button class="btn go" data-race="${c.id}">Race here</button></div>
          </div>
        </div>
        <div><span class="label">Elevation, one lap</span><div style="background:var(--board);height:190px;position:relative;padding:0"><canvas id="a-prof" style="position:absolute;inset:8px 12px;width:calc(100% - 24px);height:calc(100% - 16px)"></canvas></div></div>
        <div><span class="label">All courses</span>${courseCards(sel)}</div>
      </div></div>`, 'atlas');
    requestAnimationFrame(() => {
      drawMap($('#a-map'), c, { thick: true, labels: true, casing: 'rgba(255,255,255,0.6)', labelHalo: 'rgba(255,255,255,0.9)' });
      drawProfile($('#a-prof'), { course: c, labels: true, axis: true, surface: true, bg: '#0c0d0c' });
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
