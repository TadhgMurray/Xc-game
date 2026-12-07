// Multiplayer quick races: a race with several people in it, on one screen or online.
// buildMpRace() makes the same race from the same settings on every machine: the field, the
// names and the runners' ratings all come from the seed, so the host only has to send the
// settings and the player list, not the field.

import { $$, esc, RNG, clamp, hashStr } from '../util.js';
import { DIVISIONS, TRACK_EVENTS, courseById, raceDistance } from '../data/courses.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { makeAthlete } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor } from '../game/fields.js';
import { KITS, kitTeam, tagColor } from '../game/multi.js';
import { gameChecks } from '../net/session.js';
import { STRENGTHS, LEVELS, fieldsFor, trackN, trackField } from './quick.js';
import { gamepads } from './multi.js';
import { splitFits } from './splitScreen.js';
import { loadProfiles, activeProfile, profileByName, publicId } from '../game/profiles.js';

export const eventsFor = (tier, c) => (c?.indoor ? INDOOR_QUICK[tier] : TRACK_EVENTS[tier]);
// the online race's extra field choice: the people in the lobby and nobody else
export const PEOPLE_FIELD = { k: 'people', label: 'Only people' };
export const onlineFields = (tier, trk, c) => [...fieldsFor(tier, trk, c), PEOPLE_FIELD];
export const CHECKS = gameChecks({ courseById, DIVISIONS, eventsFor });

// a fair runner for the level: ratings set, not rolled, then the chosen strength (as quick.js)
function humanAthlete(rng, h, { div, tier, L, trk }) {
  const [first, ...rest] = h.name.split(' ');
  const me = makeAthlete(rng, { sex: div.sex, level: L, tactic: 'pack', first, last: rest.join(' ') || first, nation: tier === 'pro' ? 'USA' : null });
  if (!rest.length) me.mono = true;
  Object.assign(me.a, { end: L, spd: L - 3, hil: L - 3, mud: L - 4, kck: L - 3, iq: L - 2, con: L });
  const S = STRENGTHS[h.str] && (trk || !STRENGTHS[h.str].track) ? STRENGTHS[h.str] : STRENGTHS.allround;
  for (const [k, d] of Object.entries(S.mod)) me.a[k] += d;
  for (const k of Object.keys(me.a)) me.a[k] = Math.round(clamp(me.a[k], 20, 99));
  me.hrd = Math.round(clamp(L - 22 + (S.hrd || 0), 25, 95));
  return me;
}

// setup: { kind, place, div, ev, field, weather, seed }; humans: [{ pid, name, kit, level, str }]
// in the host's order. Player i is runner 'h' + i; everyone else is 'n' + their entry number.
export function buildMpRace(setup, humans) {
  const rng = new RNG(setup.seed);
  const div = DIVISIONS[setup.div], tier = div.tier, trk = setup.kind === 'track';
  const course = courseById(setup.place);
  // "Only people": no computer runners at all, at the level of an invitational
  const people = setup.field === 'people';
  const fields = fieldsFor(tier, trk, course), f = (!people && fields.find((x) => x.k === setup.field)) || fields[1];
  const D = trk ? setup.ev : raceDistance(course, setup.div);
  const base = BASE_LEVEL[tier], bump = f.lvl || 0;
  const byKit = new Map();
  humans.forEach((h, i) => {
    const L = base + bump + (LEVELS.find((l) => l.k === h.level) || LEVELS[1]).off;
    const ath = humanAthlete(rng, h, { div, tier, L, trk });
    ath.id = 'h' + i;
    if (!byKit.has(h.kit)) byKit.set(h.kit, []);
    byKit.get(h.kit).push(ath);
  });
  // players in one kit are one team; on the country the team is made up to a full seven
  // (six for the pros) with runners near the players' level
  const include = [];
  for (const [kit, aths] of byKit) {
    const per = trk || people ? aths.length : Math.max(aths.length, tier === 'pro' ? 6 : 7), mates = [];
    for (let k = 0; k < per - aths.length; k++) mates.push(makeAthlete(rng, { sex: div.sex, level: base + bump + 1 - k * 1.5, nation: tier === 'pro' ? 'USA' : null }));
    include.push({ team: kitTeam(kit, tier), athletes: [...aths, ...mates] });
  }
  const field = trk ? trackField(rng, D, tier, { divKey: setup.div, nTeams: people ? 0 : Math.max(0, trackN(f, D, course) - humans.length), perTeam: 1, level: base + bump, include })
    : makeField(rng, { divKey: setup.div, nTeams: people ? 0 : Math.max(1, f.n - include.length), level: base + bump, include });
  field.entrants.forEach((e, i) => { if (!/^h\d+$/.test(e.ath.id)) e.ath.id = 'n' + i; });
  const race = new Race({ course, divKey: setup.div, distance: D, entrants: field.entrants, teams: field.teams, playerIds: humans.map((_, i) => 'h' + i), scoring: scoringFor(tier), meetName: people ? course.name : `${course.name} ${f.label}`, raceDay: true, seed: setup.seed, ...(setup.weather === 'settled' ? { weather: false } : {}) });
  for (const r of race.runners) if (r.isPlayer) { const h = humans[+r.ath.id.slice(1)]; r.tag = tagColor(h.kit); r.pid = h.pid; r.pname = h.name; if (h.prof) r.prof = h.prof; }
  race.multi = true;
  return race;
}
// a fingerprint of a built race, so a guest can tell they built the same one as the host
export const raceCheck = (race) => hashStr(race.runners.map((r) => `${r.ath.first}${r.ath.last}${r.teamId}${r.ath.a.end}`).join('|')) % 1e9;

// --- the quick race screen: more than one player on this screen ----------------------------
export const DEFAULT_NAMES = ['Jordan Reyes', 'Casey Morgan', 'Riley Shaw', 'Jamie Park'];
const DEFAULT_KITS = ['red', 'blue', 'gold', 'green'];
export const touchDevice = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
// players 3 and 4 need a game controller each
export const maxLocal = () => 2 + Math.min(2, gamepads().length);
export function localPlayers(saved) {
  const out = [];
  for (let i = 0; i < 4; i++) { const p = saved?.[i] || {}; out.push({ name: p.name || DEFAULT_NAMES[i], kit: KITS.some((k) => k.k === p.kit) ? p.kit : DEFAULT_KITS[i], level: p.level || 'star', str: p.str || 'allround' }); }
  return out;
}
const HOW = ['Arrow keys, Space to surge', 'W A S D, left Shift to surge', 'Controller 1', 'Controller 2'];
const HOW_TOUCH = ['Left side of the screen', 'Right side of the screen', 'Controller 1', 'Controller 2'];
// Split screen (a view each, splitScreen.js) or the shared view (one picture). Until you pick,
// split on a screen wide enough for it, shared on a phone.
export const splitOn = (st) => (st.screen === 'split' || st.screen === 'shared' ? st.screen === 'split' : splitFits(window.innerWidth, window.innerHeight));
// the "Players" choice and a row for each extra player (player 1 uses the usual name and level)
export function playersBlock(st, trk) {
  const n = st.players || 1, max = Math.max(n, maxLocal()), how = touchDevice() ? HOW_TOUCH : HOW;
  const strs = Object.entries(STRENGTHS).filter(([, t]) => trk || !t.track), split = splitOn(st);
  const note = n === 1 ? (max < 3 ? 'Two can share a keyboard. Three or four need a controller each: plug one in and press a button.' : 'Two can share a keyboard; players 3 and 4 use controllers.')
    : split ? `A view each, following your own runner.${touchDevice() ? ' Hold the phone sideways, though the views are small on a phone.' : ''}`
    : touchDevice() ? 'One picture, following whoever of you is in front. Two on one screen works with the phone held sideways.' : 'You share one picture, and the camera follows whoever of you is in front.';
  return `<div><span class="label">Players</span><div class="seg" data-k="players">${[1, 2, 3, 4].map((k) => `<button data-v="${k}" class="${n === k ? 'on' : ''}" ${k > max ? 'disabled title="Plug in a controller and press a button on it"' : ''}>${k}</button>`).join('')}</div>
    ${n > 1 ? `<span class="label" style="margin-top:12px">Screen</span><div class="seg" data-k="screen"><button data-v="shared" class="${split ? '' : 'on'}">Shared view</button><button data-v="split" class="${split ? 'on' : ''}">Split screen</button></div>` : ''}
    <div class="muted" style="font-size:14px;margin-top:6px">${note}</div></div>
    ${n > 1 ? `<div class="mp-rows">${st.mp.slice(0, n).map((p, i) => `<div class="mp-row" data-pi="${i}">
      <div class="mp-who"><b style="background:${tagColor(p.kit)}">P${i + 1}</b><small>${esc(how[i])}</small></div>
      ${i ? `<input type="text" class="mp-name" data-pi="${i}" value="${esc(p.name)}" maxlength="24" autocomplete="off" aria-label="Player ${i + 1} name">` : `<span class="mp-name">${esc(st.name)}</span>`}
      <div class="kits" data-pk="kit" data-pi="${i}">${KITS.map((k) => `<button class="kit ${p.kit === k.k ? 'on' : ''}" data-v="${k.k}" title="${k.label}" aria-label="${k.label} kit" style="--k1:${k.colors[0]};--k2:${k.colors[1]}"></button>`).join('')}</div>
      ${i ? `<div class="seg small" data-pk="level" data-pi="${i}">${LEVELS.map((l) => `<button data-v="${l.k}" class="${p.level === l.k ? 'on' : ''}">${l.label}</button>`).join('')}</div>
      <div class="chips small" data-pk="str" data-pi="${i}">${strs.map(([k, t]) => `<button class="chip ${p.str === k ? 'on' : ''}" data-v="${k}" title="${esc(t.sub)}">${t.label}</button>`).join('')}</div>` : ''}
    </div>`).join('')}<div class="muted" style="font-size:14px">Runners in the same kit race as one team.</div></div>` : ''}`;
}
// read the typed names back before a re-render
export function readNames(st, root) { for (const inp of $$('.mp-name[data-pi]', root)) st.mp[+inp.dataset.pi].name = inp.value; }
export function onPlayersClick(st, b) {
  const g = b.closest('[data-pk]'); if (!g || !b.dataset.v) return false;
  st.mp[+g.dataset.pi][g.dataset.pk] = b.dataset.v;
  return true;
}
// the race for the quick race screen when two or more share it
export function localRace(st) {
  // player 1 is whoever is playing; anyone else whose name is a profile on this device races as it
  const pst = loadProfiles(), used = new Set();
  const humans = st.mp.slice(0, st.players).map((p, i) => {
    const name = i ? cleanLocal(p.name, DEFAULT_NAMES[i]) : st.name;
    const pr = i ? profileByName(name, pst) : activeProfile(pst);
    const prof = pr && !used.has(pr.id) ? (used.add(pr.id), publicId(pr)) : null;
    return { pid: 'local' + i, name, kit: p.kit, level: i ? p.level : st.level, str: i ? p.str : st.str, ...(prof ? { prof } : {}) };
  });
  const trk = st.kind === 'track', tier = DIVISIONS[st.div].tier;
  const setup = { kind: st.kind, place: trk ? st.track : st.course, div: st.div, ev: trk ? +st.ev[tier] : 0, field: st.field, weather: 'live', seed: (Math.random() * 2 ** 31) | 0 };
  return { race: buildMpRace(setup, humans), humans };
}
const cleanLocal = (s, d) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 24) || d;
