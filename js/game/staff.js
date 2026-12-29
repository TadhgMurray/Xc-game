// The coach's staff (coach mode): an assistant, a trainer and a recruiter, each with two strengths, hired from a short
// list of three and paid once a year out of the same money as everything else (upgrades.js funds). A high school's are
// people who help out for a stipend: an assistant, a trainer, and someone who coaches the middle school. A pro club has an
// assistant, a physical therapist and an agent who finds runners. Each strength does what its line says, in the training, the injuries
// and the recruiting. The stipends are about what schools pay (a few thousand at a high school, up to about 12,000 for a
// college's graduate assistant, more for someone full time); the rest is the game's own.

import { RNG, clamp, hashStr } from '../util.js';
import { coachName } from '../sim/naming.js';
import { forJob, nameOf } from './alumni.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member */
/** @typedef {'assistant' | 'trainer' | 'recruiter'} Role */
/** @typedef {keyof typeof STRENGTHS} Strength */
/** @typedef {{ name: string, role: Role, lvl: number, str: Strength[], wage: number, yrs: number, ran?: string }} Hire wage: a year, in thousands; ran: they ran for you (alumni.js) */
/** @typedef {Partial<Record<Role, Hire>>} Staff */
/** @typedef {{ dev: number, risk: number, rest: number, mood: number }} Mods */

export const ROLES = /** @type {const} */ (['assistant', 'trainer', 'recruiter']);
/** @type {Record<Role, { hs: string, college: string, pro: string }>} */
const ROLE = { assistant: { hs: 'Assistant', college: 'Assistant', pro: 'Assistant' }, trainer: { hs: 'Trainer', college: 'Trainer', pro: 'Physical therapist' },
  recruiter: { hs: 'Middle school coach', college: 'Recruiter', pro: 'Agent' } };
/** @param {{ tier: import('./manager.js').DTier }} d @param {Role} r */
export const roleName = (d, r) => ROLE[r][d.tier];

/** What each can be good at. `n`: how much of it a level is worth, `at`: the levels of play it's for. */
export const STRENGTHS = {
  work: { role: 'assistant', say: 'Writes good workouts', does: 'Everyone gains more from training', n: 0.012 },
  young: { role: 'assistant', say: 'Good with the young ones', does: 'First and second years gain more', n: 0.024 },
  top: { role: 'assistant', say: 'Gets a lot out of the best', does: 'The racing seven gain more', n: 0.02 },
  ear: { role: 'assistant', say: 'People talk to them', does: 'Happier runners each week', n: 0.0012 },
  watch: { role: 'assistant', say: 'Notices tired legs', does: 'Less tired each week', n: 0.008 },
  fit: { role: 'trainer', say: 'Keeps people healthy', does: 'Fewer injuries', n: 0.06 },
  back: { role: 'trainer', say: 'Gets people back early', does: 'Injuries end sooner', n: 0.13 },
  sore: { role: 'trainer', say: 'Good hands', does: 'Sore spots settle faster', n: 0.18 },
  fresh: { role: 'trainer', say: 'Strict about sleep', does: 'Less tired each week', n: 0.01 },
  eye: { role: 'recruiter', say: 'Knows a runner when they see one', does: 'Better guesses about new runners', n: 0.8 },
  phone: { role: 'recruiter', at: 'college', say: 'Always on the phone', does: 'Another recruiting point a week', n: 1 },
  home: { role: 'recruiter', at: 'college pro', say: 'Families like them', does: 'New runners keener on you', n: 0.025 },
  trips: { role: 'recruiter', at: 'college', say: 'Runs a good visit', does: 'More official visits', n: 0.6 },
  crowd: { role: 'recruiter', at: 'hs', say: 'Every kid knows them', does: 'More freshmen turn out', n: 1.5 },
  gym: { role: 'recruiter', at: 'hs', say: 'Coaches them early', does: 'Freshmen arrive faster', n: 0.6 },
  deals: { role: 'recruiter', at: 'pro', say: 'Good at contracts', does: 'New runners ask for less', n: 0.05 },
};
/** a year's pay by level, thousands @type {Record<import('./manager.js').DTier, Record<Role, number[]>>} */
const PAY = {
  hs: { assistant: [1.5, 2.5, 4], trainer: [1, 2, 3], recruiter: [0.5, 1, 2] },
  college: { assistant: [9, 16, 28], trainer: [10, 18, 28], recruiter: [8, 14, 22] },
  pro: { assistant: [25, 40, 60], trainer: [30, 48, 70], recruiter: [15, 28, 45] },
};
export const LEVEL = ['', 'New to it', 'Knows the job', 'One of the best'];

/** @param {Team} d @returns {Staff} */
export const staffOf = (d) => (d.staff && typeof d.staff === 'object' ? d.staff : {});
/** Those who can be hired now: three for a job, the same all year. @param {Team} d @param {Role} role @returns {Hire[]} */
export function shortList(d, role) {
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.team.id}:staff:${role}`)), had = new Set(d.staffOff?.s === d.season ? d.staffOff.names : []);
  const can = /** @type {Strength[]} */ (Object.keys(STRENGTHS)).filter((k) => { const S = STRENGTHS[k]; return S.role === role && (!('at' in S) || S.at.split(' ').includes(d.tier)); });
  // one new to it, one who knows it, and a third by how much of a name the program has
  const third = rng.chance(clamp((d.prestige - 45) / 70, 0.15, 0.8)) ? 3 : rng.int(1, 2);
  const L = [1, 2, third].map((lvl, i) => {
    const name = coachName(rng, rng.chance(0.5) ? 'F' : 'M', { region: d.region }), [a, b] = rng.shuffle([...can]), base = PAY[d.tier][role][lvl - 1];
    const wage = Math.max(0.5, Math.round(base * rng.range(0.9, 1.12) * (d.tier === 'hs' ? 2 : 1)) / (d.tier === 'hs' ? 2 : 1));
    return { name, role, lvl, str: b ? [a, b] : [a], wage, yrs: 0, i };
  }).map(({ i: _, ...h }) => /** @type {Hire} */ (h));
  const own = role === 'trainer' ? null : forJob(d, role), back = own && ranHere(d, role, own, rng.shuffle([...can])); // (one of your own, now and then)
  return [...L, ...(back ? [back] : [])].filter((h) => !had.has(h.name));
}
/** One of your own who wants the job: they know it a little from the start, and ask for less. @param {Team} d @param {Role} role @param {import('./alumni.js').Alum} x @param {Strength[]} S @returns {Hire} */
function ranHere(d, role, x, S) {
  const lvl = x.n >= 7 || x.pers === 'leader' ? 2 : 1;
  return { name: nameOf(x), role, lvl, str: S.slice(0, 2), wage: Math.max(0.5, Math.round(PAY[d.tier][role][lvl - 1] * 0.7 * 2) / 2), yrs: 0, ran: x.id };
}
/** Hire one: a year's pay now, and again each year. @param {Team} d @param {Role} role @param {number} i @param {{ cash: number }} f the money @returns {Hire | null} */
export function hire(d, role, i, f) {
  const h = shortList(d, role).at(i);
  if (!h || f.cash < h.wage || staffOf(d)[role]) return null;
  f.cash = tidy(f.cash - h.wage);
  d.staff = { ...staffOf(d), [role]: h };
  if (h.ran) for (const x of d.alum ?? []) if (x.id === h.ran) x.hired = true;
  d.staffOff = { s: d.season, names: [...(d.staffOff?.s === d.season ? d.staffOff.names : []), h.name] }; // (nobody comes back the year they go)
  return h;
}
/** @param {Team} d @param {Role} role */
export function letGo(d, role) {
  const h = staffOf(d)[role];
  if (!h) return null;
  const rest = { ...staffOf(d) };
  delete rest[role];
  d.staff = rest;
  return h;
}
/** @param {number} x */
export const tidy = (x) => Math.round(x * 10) / 10;
/** @param {Team} d @returns {Hire[]} */
const all = (d) => ROLES.flatMap((r) => staffOf(d)[r] ?? []);
/** All their pay for a year. @param {Team} d */
export const wages = (d) => tidy(ROLES.reduce((s, r) => s + (staffOf(d)[r]?.wage ?? 0), 0));
/**
 * The year turns: they're paid for the next one, the dearest going first if there isn't the money, and someone two years in the
 * job is better at it, for a bit more. @param {Team} d @param {{ cash: number }} f @returns {{ t: string, k?: string }[]}
 */
export function newYear(d, f) {
  /** @type {{ t: string, k?: string }[]} */
  const out = [];
  for (const h of all(d)) {
    h.yrs++;
    if (h.yrs % 2 === 0 && h.lvl < 3) {
      const P = PAY[d.tier][h.role]; h.lvl++; h.wage = tidy(h.wage + (P[h.lvl - 1] - P[h.lvl - 2]) * 0.6);
      out.push({ t: `${h.name} is getting better at the job, and costs a little more.`, k: 'good' });
    }
  }
  while (wages(d) > f.cash) {
    const h = all(d).sort((a, b) => b.wage - a.wage).at(0);
    if (!h) break;
    letGo(d, h.role);
    out.push({ t: `There's no money to keep ${h.name}. ${roleName(d, h.role)} is open.`, k: 'bad' });
  }
  f.cash = tidy(f.cash - wages(d));
  return out;
}

/** How many levels of a strength the staff have: all of someone's level for the first, one less for the second. @param {Team} d @param {Strength} k */
export function has(d, k) {
  const h = staffOf(d)[/** @type {Role} */ (STRENGTHS[k].role)], i = h ? h.str.indexOf(k) : -1, plus = STRENGTHS[k].role === 'trainer' && d.year?.s === d.season && d.year.picks.includes('physio') ? 1 : 0;
  if (plus && !h) return k === 'fit' || k === 'back' ? 2 : 0; // (the specialist, with nobody to work beside)
  return i < 0 || !h ? 0 : Math.max(1, h.lvl - i) + plus;
}
/** @param {Team} d @param {Strength} k */
export const worth = (d, k) => has(d, k) * STRENGTHS[k].n;
/** A week, for everyone. @param {Team} d @returns {Mods} */
export const teamMods = (d) => ({ dev: worth(d, 'work'), risk: 1 - Math.min(0.4, worth(d, 'fit')), rest: worth(d, 'watch') + worth(d, 'fresh'), mood: worth(d, 'ear') });
/** A week, for one runner. @param {Team} d @param {Member} a @param {number} dev */
export const devFor = (d, a, dev) => dev + (a.yr <= 2 ? worth(d, 'young') : 0) + (d.lineup.includes(a.id) ? worth(d, 'top') : 0);
/** After a week's training: what the trainer has done, with luck of its own. @param {Team} d @returns {{ t: string, k?: string }[]} */
export function trainerWeek(d) {
  const back = worth(d, 'back'), sore = worth(d, 'sore');
  if (!back && !sore) return [];
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.part ?? 'xc'}:${d.wi}:trainer`));
  /** @type {{ t: string, k?: string }[]} */
  const out = [], who = staffOf(d).trainer?.name ?? 'The specialist';
  for (const a of d.roster) {
    if (a.injury > 1 && rng.chance(back)) { a.injury--; out.push({ t: `${who} has ${a.first} ${a.last} a week ahead of plan.`, k: 'good' }); }
    if (a.sore && !a.injury && rng.chance(sore)) { out.push({ t: `${who} worked on ${a.first} ${a.last}'s ${a.sore}. It's fine now.`, k: 'good' }); a.sore = null; }
  }
  return out;
}
/** What someone is good at, in words. @param {Hire} h */
export const goodAt = (h) => h.str.map((k) => STRENGTHS[k].does);
