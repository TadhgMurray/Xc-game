// What a coach leaves behind when the save goes: every meet, small (about 3 KB a season), the honors and the records.
import { hashStr } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { keep } from './pastCareers.js';
import { keepCareer } from './pastRunners.js';
import { honorText, recordList } from './managerTrack.js';
import { isJob } from './tfCoach.js';
import { eventName } from '../data/courses.js';
import { markText } from '../data/marks.js';

/** @typedef {import('./manager.js').Dynasty} Dynasty @typedef {import('./manager.js').Result} Result */
/** @typedef {import('./pastCareers.js').PastCoach} PastCoach @typedef {import('./pastCareers.js').MeetRow} MeetRow */
const PARTS = ['xc', 'indoor', 'outdoor'];
/** @param {{ track?: boolean, part?: string }} h */
const partNo = (h) => (h.track ? Math.max(1, PARTS.indexOf(h.part ?? 'outdoor')) : 0);
const cut2 = (/** @type {number} */ t) => Math.round(t * 100) / 100;

/** @param {Dynasty} d @param {number} [now] @returns {PastCoach | null} null: nothing run yet */
export function pastCoach(d, now = Date.now()) {
  if (!d.history.length) return null;
  const meets = [...new Set(d.history.map((h) => h.meet))], team = (d.trophies ?? []).filter((t) => !t.indiv);
  const hist = (d.hist ?? []).map((h) => ({ s: h.s, team: h.team ?? d.team.name, goal: h.goal, met: h.met, rank: h.rank, ...(h.trk ? { trk: true } : {}) }));
  return {
    v: 1, kind: 'coach', id: `d${hashStr(`${d.seed}:${d.coach}`).toString(36)}`, at: now, name: d.coach, path: [...new Set([...(d.career ?? []).map((s) => s.name), d.team.name])], color: d.team.colors[0],
    seasons: new Set(d.history.map((h) => h.s)).size, wins: d.history.filter((h) => h.teamPlace === 1).length, titles: team.filter((t) => t.place === 1).length, hist,
    honors: (d.honours ?? []).map((h) => [h.s, Math.max(0, PARTS.indexOf(h.part)), honorText(h)]), trophies: (d.trophies ?? []).map((t) => [t.label, t.place, t.s]),
    recs: isJob(d) ? [...jobRecords(d), ...(d.xc ? xcRecords(d.xc) : [])] : recordRows(d), people: [], meets, res: d.history.map((h) => meetRow(h, meets)),
  };
}
/** @param {Dynasty} d @returns {PastCoach['recs']} */
const recordRows = (d) => recordList(d).map((r) => [r.label, cut2(r.time), r.name, r.s, r.meet, r.part === 'xc' ? 1 : 2]);
/** @param {Dynasty} d */
const xcRecords = (d) => recordRows(d).filter((r) => r[5] === 1);
/** The records of a team in every event (tfCoach.js): the running ones have a time, the others go by their mark. @param {import('./tfCoach.js').TfTeam} d @returns {PastCoach['recs']} */
const jobRecords = (d) => Object.entries(d.recs).flatMap(([ev, r]) => (r ? [/** @type {PastCoach['recs'][number]} */ ([isNaN(Number(ev)) ? ev.replace('x', '×') : eventName(Number(ev)), r.time != null ? cut2(r.time) : markText(Number(ev), r.mark ?? 0, { tier: d.tier }), r.name, r.s, r.meet, 2])] : []));
/** @param {Result} h @param {string[]} meets @returns {MeetRow} */
function meetRow(h, meets) {
  const best = h.relay && (!h.top || h.relay.place < h.top.place) ? /** @type {const} */ (['', h.relay.place, h.relay.key]) : /** @type {const} */ ([h.top?.name ?? '', h.top?.place ?? 0, h.top?.ev ?? 0]);
  return [h.s, partNo(h), meets.indexOf(h.meet), h.teamPlace ?? null, h.of, h.score ?? null, ...best];
}
/** The meets of a season's part, as the coach's pages have them. @param {PastCoach} p @param {number} s @param {number} part */
export const coachMeets = (p, s, part) => p.res.filter((r) => r[0] === s && r[1] === part).map(([, , m, teamPlace, of, score, who, place, ev]) => /** @type {Result} */ ({
  s, week: 0, meet: p.meets[m] ?? '', key: '', course: '', teamPlace, of, score, top: who ? { name: who, place, ...(ev ? { ev: Number(ev) } : {}) } : null, ...(!who && place ? { relay: { key: String(ev), place } } : {}),
}));
/** The older coach save, a few runners of their own: a page for each of them, and who they were. @param {import('./coach.js').Coach} g @param {number} [now] @returns {PastCoach} */
export function pastPersonal(g, now = Date.now()) {
  const own = g.squad.map((e) => /** @type {PastCoach['people'][number]} */ ([fullName(e.c.ath), e.c.team.name, g.year - e.since + 1, e.c.trophies.length, '']));
  return { v: 1, kind: 'coach', id: `g${hashStr(`${g.seed}:${g.name}`).toString(36)}`, at: now, name: g.name, path: [g.region], seasons: g.year, wins: 0, titles: 0, hist: [], honors: [], trophies: [], recs: [],
    people: [...own, ...g.alumni.map((a) => /** @type {PastCoach['people'][number]} */ ([a.name, a.team, a.years, a.trophies, a.best ?? '']))], meets: [], res: [] };
}

/** @param {Dynasty} d */
export const keepCoach = (d) => keep(pastCoach(d));
/** @param {import('./coach.js').Coach} g */
export function keepPersonal(g) { const p = pastPersonal(g); for (const e of g.squad) keepCareer(e.c); return p.people.length > 0 && keep(p); }
