// College programmes for career mode: conferences, coaches and their training
// philosophies, team culture, facilities, rosters, and the season's national poll.
// Every school, coach and conference here is invented.

import { RNG, clamp, hashStr } from '../util.js';
import { COLLEGES, FIRST_M, FIRST_F, LAST } from '../data/names.js';
import { makeAthlete, ovr } from '../sim/athlete.js';
import { BASE_LEVEL } from './fields.js';
import { ensureTrainingState, MILES } from './training.js';

// How a coach trains you. `bias` multiplies your weekly gains in each rating,
// `miles` shifts the coach's prescribed mileage, `risk` scales injury risk.
export const PHILOSOPHY = {
  mileage: { label: 'High mileage', sub: 'Volume first. Strength that lasts.', miles: 12, focus: 'base', bias: { end: 1.22, con: 1.15, spd: 0.85, kck: 0.85 }, risk: 1.12,
    detail: 'Big weeks, a long run every Sunday and doubles most days. Endurance and consistency grow fast; speed and kick come along slowly. Injury risk is a little higher.' },
  speed: { label: 'Speed first', sub: 'Lower volume, sharp sessions, a real kick.', miles: -10, focus: 'intervals', bias: { spd: 1.25, kck: 1.3, end: 0.9 }, risk: 0.92,
    detail: 'Track-style sessions all autumn: 1000s, 400s, hard strides. Speed and kick develop fastest; the aerobic engine grows a little slower.' },
  strength: { label: 'Strength & hills', sub: 'Hill circuits and rough ground.', miles: 2, focus: 'hills', bias: { hil: 1.3, mud: 1.25, end: 1.02, spd: 0.95 }, risk: 1.0,
    detail: 'Hill repeats, trail long runs and circuits in the weight room. You will climb and handle mud better than almost anyone.' },
  balanced: { label: 'Balanced', sub: 'A bit of everything, done well.', miles: 0, focus: 'threshold', bias: { end: 1.06, spd: 1.06, hil: 1.06, kck: 1.06, iq: 1.1, mud: 1.06, con: 1.06 }, risk: 0.96,
    detail: 'Threshold work, a hill day and a speed day every week. Steady gains across the board and sharp racecraft.' },
  development: { label: 'Patient developer', sub: 'Brings runners along slowly. Few injuries.', miles: -4, focus: 'threshold', bias: { end: 1.08, con: 1.1, iq: 1.08 }, risk: 0.8,
    detail: 'Careful progressions and plenty of recovery. Fewer injuries than anywhere else, and steady gains for runners with room to grow.' },
};

export const CULTURE = {
  tight: { label: 'Tight-knit', sub: 'Everyone runs for each other.', morale: 0.012, dev: 1 },
  competitive: { label: 'Cutthroat', sub: 'Every workout is a fight for a spot.', morale: -0.006, dev: 1.06 },
  relaxed: { label: 'Easygoing', sub: 'Low pressure, good vibes.', morale: 0.008, dev: 0.97 },
  driven: { label: 'Driven', sub: 'Quietly obsessed with nationals.', morale: 0.004, dev: 1.03 },
};

export const CONFERENCES = {
  cascadia: { name: 'Cascadia Conference', short: 'Cascadia', members: ['CSU', 'PTU', 'WSU', 'SND', 'PAL', 'CBU'] },
  desert: { name: 'High Desert Conference', short: 'High Desert', members: ['MAU', 'FRU', 'HPU', 'RGU', 'OZK'] },
  lakes: { name: 'Prairie Lakes Conference', short: 'Prairie Lakes', members: ['BRU', 'GLU', 'LST', 'DRF', 'BGA', 'CMB'] },
  seaboard: { name: 'Seaboard Conference', short: 'Seaboard', members: ['OCU', 'SCU', 'ICU', 'BSU', 'TWU', 'AVU', 'SHN'] },
};
const CONF_OF = {};
for (const [k, c] of Object.entries(CONFERENCES)) for (const m of c.members) CONF_OF[m] = k;

const HOME_COURSES = { Northeast: ['vcp', 'franklin'], West: ['balboa', 'mtsac'], Northwest: ['glendoveer'], Midwest: ['zimmer', 'lavern'], South: ['holmdel', 'franklin'] };
const ALTITUDE = ['MAU', 'FRU', 'WSU', 'HPU'];
const NEAR = { Northeast: ['Midwest', 'South'], West: ['Northwest'], Northwest: ['West'], Midwest: ['Northeast', 'South'], South: ['Northeast', 'Midwest'] };

function build(t, i) {
  const [name, short, c1, c2, prestige, region] = t;
  const rng = new RNG(hashStr('programme:' + short));
  const philKeys = Object.keys(PHILOSOPHY);
  // the very best programmes lean to volume or balance; small ones are more varied
  const phil = prestige >= 86 ? rng.pick(['mileage', 'balanced', 'mileage', 'strength', 'speed']) : rng.pick(philKeys);
  const coachSex = rng.chance(0.35) ? 'F' : 'M';
  const coach = `${rng.pick(coachSex === 'F' ? FIRST_F : FIRST_M)} ${rng.pick(LAST)}`;
  const homes = HOME_COURSES[region] || ['franklin'];
  const facilities = clamp(Math.round((prestige - 58) / 13 + rng.range(-0.6, 0.6)), 1, 3);
  return {
    id: 'c' + short, name, short, colors: [c1, c2], prestige, region,
    conf: CONF_OF[short] || 'seaboard', coach, phil,
    culture: rng.pick(Object.keys(CULTURE)), facilities, altitude: ALTITUDE.includes(short),
    home: homes[i % homes.length],
  };
}

export const PROGRAMS = COLLEGES.map(build);
const BY_ID = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));
export const programById = (id) => BY_ID[id] || null;
export const conferenceOf = (p) => CONFERENCES[p.conf];
export const confMembers = (p) => conferenceOf(p).members.map((s) => 'c' + s);

// the object a race and the UI use for a team
export function programTeam(p) {
  return { id: p.id, name: p.name, short: p.short, colors: [...p.colors], prestige: p.prestige, region: p.region, conf: p.conf };
}

export function distanceFromHome(homeRegion, p) {
  if (homeRegion === p.region) return { k: 'close', label: 'Close to home', morale: 0.004 };
  if ((NEAR[homeRegion] || []).includes(p.region)) return { k: 'drive', label: "A day's drive", morale: 0 };
  return { k: 'far', label: 'Across the country', morale: -0.004 };
}

// risk and gain modifiers for training under this programme
export function trainingMods(p, { redshirt = false } = {}) {
  const ph = PHILOSOPHY[p.phil], cu = CULTURE[p.culture];
  const bias = { ...ph.bias };
  if (p.altitude) bias.end = (bias.end || 1) * 1.08;
  const riskMul = ph.risk * (p.facilities === 3 ? 0.85 : p.facilities === 2 ? 0.93 : 1);
  return { bias, riskMul, devMul: cu.dev * (redshirt ? 1.12 : 1) };
}

// What the coach wants from you this week.
export function coachPlan(p, sex, e, nextChamp) {
  const ph = PHILOSOPHY[p.phil];
  const M = MILES.college;
  let miles = clamp(Math.round((M.def + ph.miles - (sex === 'F' ? 5 : 0)) / 5) * 5, M.min, M.max);
  let focus = e.week <= 3 ? 'base' : ph.focus;
  if (e.type === 'meet' && e.meet.champ) { focus = 'recovery'; miles = Math.round(miles * 0.75 / 5) * 5; }
  else if (nextChamp) { focus = ph.focus === 'base' ? 'threshold' : ph.focus; miles = Math.round(miles * 0.9 / 5) * 5; }
  return { focus, miles };
}

const SCHOL = { full: 'Full scholarship', partial: 'Partial scholarship', none: 'No scholarship' };
export const scholLabel = (k) => SCHOL[k] || SCHOL.none;

// A programme's roster as it would be in a given season. Deterministic, so the
// roster you saw on your visit is the one you join.
export function programRoster(seed, p, sex, season, n = 13) {
  const rng = new RNG((seed ^ hashStr(p.id + ':' + season)) >>> 0);
  const base = programLevel(p);
  const out = [];
  for (let i = 0; i < n; i++) {
    const yr = (i % 4) + 1;
    // seniors are a few points better than freshmen: everyone grows about that much a year
    const m = makeAthlete(rng, { sex, level: base - i * 0.6 + (yr - 2.5) * 2.2 + rng.normal(0, 2.4), age: 17 + yr });
    m.yr = yr;
    ensureTrainingState(m, 'college');
    out.push(m);
  }
  return out;
}

export const programLevel = (p) => BASE_LEVEL.college - 1 + (p.prestige - 75) * 0.25;

// incoming freshmen for a programme, after its seniors graduate
export function programFreshmen(rng, p, sex, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const m = makeAthlete(rng, { sex, level: programLevel(p) - 3.6 + rng.normal(0, 2.6), age: 18 });
    m.yr = 1;
    ensureTrainingState(m, 'college');
    out.push(m);
  }
  return out;
}

// where you'd sit on a depth chart today
export function projectedSpot(ath, roster) {
  const me = ovr(ath.a);
  return 1 + roster.filter((m) => ovr(m.a) > me).length;
}

// Season strength for every programme (fixed for the season, so results line up
// with the poll) and the national poll built from it.
export function seasonStrengths(seed, season) {
  const rng = new RNG((seed + season * 313) >>> 0);
  const out = {};
  for (const p of PROGRAMS) out[p.id] = (p.prestige - 75) * 0.25 + rng.normal(0, 1.6);
  return out;
}

// strength of a real roster on the same scale (mean of the top five, adjusted for depth)
export function rosterStrength(athletes) {
  const top = athletes.map((a) => a.a.end).sort((x, y) => y - x).slice(0, 5);
  if (top.length < 5) return -8;
  return top.reduce((s, x) => s + x, 0) / 5 - BASE_LEVEL.college + 3.2;
}

export function nationalRank(strengths, id) {
  const ids = Object.keys(strengths).sort((a, b) => strengths[b] - strengths[a]);
  return ids.indexOf(id) + 1;
}
