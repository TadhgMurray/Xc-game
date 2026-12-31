// A runner's say in the meets. In high school and college Coach decides, and once before the season you may suggest one
// (`c.ask`). A pro picks their own (proLife.js), and pays for the trips. Only in a career of your own: shared, team and
// coached ones go on as they were.
import { RNG, clamp, hashStr, ordinal } from '../util.js';
import { ovr } from '../sim/athlete.js';
import { clubState, courseSt, homeSt, meetsFor, teamsOf } from './meetBook.js';
import { ownFall } from './hsFall.js';
import { programById } from './programs.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Meet} Meet */
/** @typedef {ReturnType<typeof meetsFor>[number]} Near @typedef {{ s: number, n: string, yes: boolean, why: string, w: number }} Asked */

/** @param {Career} c */
const homeOf = (c) => (c.tier === 'college' ? programById(c.team.id)?.state ?? 'NY' : c.tier === 'pro' ? clubState(c.team.id) : c.state ?? homeSt(/** @type {any} */ (c)));
/** Where you stand on your team. @param {Career} c */
const spot = (c) => 1 + (c.mates ?? []).filter((m) => ovr(m.a) > ovr(c.ath.a)).length;

// --- suggesting one to Coach ---------------------------------------------------------------
/** The race it would take the place of: the first invitational. @param {Career} c */
const target = (c) => {
  const at = (/** @type {(m: Meet) => boolean} */ f) => c.sched.findIndex((e) => e.type === 'meet' && !e.meet.champ && !e.meet.guest && f(e.meet)), i = at((m) => m.key === 'invite');
  return i >= 0 ? i : at((m) => m.key === 'big' || m.key === 'prenats');
};
/** What Coach said this season. @param {Career} c @returns {Asked | null} */
export const said = (c) => (c.ask?.s === c.season && c.part !== 'track' ? c.ask : null);
/** The meets you could suggest, before the season's first week. @param {Career} c @returns {{ w: number, now: Meet, list: Near[] } | null} */
export function suggestions(c) {
  if ((c.tier !== 'hs' && c.tier !== 'college') || !ownFall(c) || c.mp || c.grp || c.phase || c.part === 'track' || c.wi !== 0 || said(c)) return null;
  const e = c.sched[target(c)];
  if (e?.type !== 'meet') return null;
  const skip = c.sched.flatMap((x) => (x.type === 'meet' ? [x.meet.course] : []));
  const list = meetsFor({ seed: c.seed, season: c.season, tier: c.tier, sex: c.sex, id: c.team.id, st: homeOf(c), w: e.week, n: 4, skip });
  return list.length ? { w: e.week, now: e.meet, list } : null;
}
/** How likely Coach is to say yes: how good you are on the team, and how far it is. @param {Career} c @param {Near} m */
export function yesOdds(c, m) {
  const at = spot(c), near = m.mi <= 150 ? 0.2 : m.mi <= 400 ? 0 : m.mi <= 900 ? -0.2 : -0.35;
  return clamp(0.4 + (at === 1 ? 0.25 : at <= 3 ? 0.15 : at <= 7 ? 0.05 : -0.15) + near - (m.stars === 5 ? 0.1 : 0), 0.05, 0.9);
}
/** Suggest one, by its place on the list: Coach's answer stands for the season. @param {Career} c @param {number} k @returns {Asked | null} */
export function suggest(c, k) {
  const S = suggestions(c), m = S?.list[k];
  if (!S || !m) return null;
  const yes = new RNG(hashStr(`${c.seed}:${c.season}:suggest:${m.n}`)).chance(yesOdds(c, m)), at = spot(c);
  const why = yes ? `You're ${ordinal(at)} on the team, and Coach listened.` : m.mi > 400 ? `It's about ${Math.round(m.mi / 10) * 10} miles away, and Coach won't pay for that.` : at > 7 ? 'Coach wants to hear it from the top seven.' : `Coach wants ${S.now.name}.`;
  c.ask = { s: c.season, n: m.n, yes, why, w: S.w };
  if (yes) {
    const i = target(c), e = c.sched[i];
    // (the key stays: rivals, followers and goals know the week's meet by it)
    /** @type {Meet} */
    const meet = { key: S.now.key, name: m.n, course: m.c, nTeams: teamsOf(m.p, c.tier), lvl: lvlOf(c, m.p), ...(S.now.st && c.tier === 'hs' ? { st: S.now.st } : {}), ...(m.p >= 76 ? { big: true } : {}), stars: m.stars };
    c.sched[i] = { ...e, type: 'meet', meet };
  }
  return c.ask;
}
/** How strong its field is, in the schedule's own terms: an ordinary one is a 1 in high school, and a big one a 5. @param {Career} c @param {number} p */
const lvlOf = (c, p) => +(c.tier === 'hs' ? -1 + p * 0.066 : (programById(c.team.id)?.div === 'D1' ? -1 : -4.5) + p * 0.064).toFixed(1);

// --- a pro's own ---------------------------------------------------------------------------
/** A trip on your own: the entry, and the drive or the flight. @param {number} mi */
export const soloTrip = (mi) => Math.round((50 + (mi > 650 ? 300 + mi * 0.1 : 30 + mi * 0.3 + (mi > 250 ? 120 : 0))) / 10) * 10;
/** the flight to a smaller race in Europe, and its entry */ export const EUROPE = 1100;
/** The club races of a week, for a pro. @param {Career} c @param {number} w @param {number} n @returns {{ meet: Meet, cost: number, mi: number, st: string }[]} */
export function clubRaces(c, w, n) {
  return meetsFor({ seed: c.seed, season: c.season, tier: 'pro', sex: c.sex, id: c.team.id, st: homeOf(c), w, n }).map((m, i) => ({
    meet: { key: `open${w}${'abc'[i]}`, name: m.n, course: m.c, nTeams: Math.min(9, m.teams), lvl: -9 + m.stars, clubs: true, purse: /** @type {const} */ ('open'), stars: m.stars }, cost: soloTrip(m.mi), mi: m.mi, st: courseSt(m.c) }));
}
