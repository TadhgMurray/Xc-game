// A word with one of yours in the week, about how it's going: once a week, and it's your pick who. There's something behind it (tired,
// nerves, school, home, bored, their place on the team, or nothing), and what you know beforehand hints at it. The right thing for that
// and for who they are lifts them; the wrong one costs. It goes into what training and races already read: morale, buy-in, fatigue,
// and who gets on with whom. For a distance coach's runners and for everybody else's.

import { RNG, clamp, hashStr, ordinal } from '../util.js';
import { fullName, shortName } from '../sim/athlete.js';
import { eventIn } from '../data/courses.js';
import { TALKS, SIGNS, PLAIN, TOLD, AFTER } from '../data/runnerTalks.js';
import { nudge } from './chemistry.js';
import { clubSay } from '../data/clubWords.js';

/** @typedef {import('../data/runnerTalks.js').Cause} Cause @typedef {import('../data/runnerTalks.js').Say} Say */
/** @typedef {{ mo?: number, buy?: number }} Fx */
/** One of either coach's. @typedef {{ id: string, first: string, last: string, sex: 'M' | 'F', yr: number, morale: number, fatigue: number, fitness: number, injury: number, buy?: number, pers?: string, sore?: string | null, g?: string, ev?: number, wks?: number,
 *   th?: { s: number, week: number, place: number, of: number, pr?: boolean, meet: string }[], est?: number, est1?: number, prs?: object }} One */
/** @typedef {{ v?: number, tier: string, seed: number, season: number, wi: number, part?: string, roster: any[], lineup?: string[], sched: any[], chem?: any, rt?: Talks, job?: string, history?: any[], tw?: any }} Team */
/** @typedef {{ key: string, k: string, id: string, o?: string, c: Cause, q: number, asked?: boolean, p?: string }} Now */
/** @typedef {{ now?: Now | null, done?: string, was?: { key: string, t: string, k: string } | null, used?: string[], who?: Record<string, number> }} Talks now: this week's; done: the week of the last one; used: the last ones, runner and all; who: when each was last talked to */

const PERS = ['leader', 'racer', 'grinder', 'worrier', 'free', 'steady'];
/** Who they are: a distance coach's have it, the others' comes from their name. @param {{ id: string, pers?: string }} a */
export const persOf = (a) => a.pers ?? PERS[hashStr(`${a.id}:pers`) % PERS.length];
/** @param {{ buy?: number }} a */
const buyOf = (a) => a.buy ?? 0.6;

/** What each answer does by itself, by who hears it. @type {Record<Say, Record<string, Fx> & { t: string }>} */
const DOES = /** @type {any} */ ({
  lift: { t: 'Lifts most of them. Racers shrug', worrier: { mo: 0.05 }, racer: { mo: -0.01 }, steady: { mo: 0.03 } },
  push: { t: 'Racers and grinders like it. Worriers don\'t', worrier: { mo: -0.05 }, racer: { mo: 0.02, buy: 0.04 }, grinder: { buy: 0.04 }, free: { mo: -0.03, buy: -0.02 }, steady: { buy: 0.01 } },
  ask: { t: 'You find out. Then you still get to say something', steady: { buy: 0.01 } },
  rest: { t: 'Fresher, a little fitness gone', grinder: { buy: -0.03 }, steady: {} },
  time: { t: 'Misses a day of work', grinder: { buy: -0.02 }, free: { buy: 0.03 }, steady: { mo: 0.02 } },
  mate: { t: 'The two of them get closer', free: { buy: -0.01 }, worrier: { mo: 0.03 }, steady: { mo: 0.02 } },
  fun: { t: 'Good for a bad mood. Grinders hate it', grinder: { buy: -0.03 }, free: { mo: 0.05 }, steady: { mo: 0.03 } },
  spot: { t: 'Takes a worry away. The others notice', worrier: { mo: 0.06, buy: 0.03 }, racer: { mo: 0.02, buy: -0.02 }, steady: { mo: 0.03, buy: 0.02 } },
  plain: { t: 'Straight. Some want it that way', worrier: { mo: -0.02 }, racer: { buy: 0.04 }, leader: { buy: 0.03 }, grinder: { buy: 0.03 }, free: { buy: -0.02 }, steady: { buy: 0.02 } },
  plan: { t: 'More of a say, a bit more tired', free: { mo: 0.02, buy: 0.05 }, grinder: { buy: 0.04 }, steady: { buy: 0.02 } },
  wait: { t: 'Costs nothing. Might be enough', worrier: { mo: 0.01 }, free: { mo: 0.03 }, steady: { mo: 0.01 } },
});
/** and what's right and wrong for what's behind it @type {Record<Cause, { good: Say[], bad: Say[] }>} */
export const RIGHT = {
  tired: { good: ['rest', 'time'], bad: ['push', 'plan'] }, nerves: { good: ['lift', 'fun', 'mate', 'spot'], bad: ['push', 'plain'] }, school: { good: ['time', 'rest'], bad: ['push', 'plan'] },
  home: { good: ['time', 'mate', 'wait'], bad: ['push', 'plain'] }, bored: { good: ['fun', 'plan'], bad: ['wait', 'plain', 'rest'] }, place: { good: ['spot', 'plain', 'lift'], bad: ['wait', 'fun'] }, none: { good: ['push', 'plain', 'lift', 'plan'], bad: ['rest', 'time'] },
};
const GOOD = { mo: 0.06, buy: 0.03 }, BAD = { mo: -0.06, buy: -0.03 };
/** nobody gets another before this many weeks, and nothing comes up again before this many others have */
const AGAIN = 3, USED = 16;

/** @param {Team} d */
const T = (d) => { if (!d.rt || typeof d.rt !== 'object') d.rt = {}; return d.rt; };
/** @param {Team} d */
const keyOf = (d) => `${d.season}:${d.part ?? 'xc'}:${d.wi}`;
/** weeks since the start, about @param {Team} d */
const nowWk = (d) => d.season * 60 + ({ xc: 0, fall: 0, indoor: 22, outdoor: 34 }[d.part ?? 'xc'] ?? 0) + d.wi;
/** @param {Team} d @param {string | undefined} id @returns {One | undefined} */
const byId = (d, id) => d.roster.find((a) => a.id === id);
/** @param {Team} d */
const meetAhead = (d) => d.sched.slice(d.wi, d.wi + 2).find((e) => e.type === 'meet')?.meet ?? null;
/** Their last races, the latest first. @param {Team} d @param {One} a @returns {{ place: number, of: number, pr: boolean, noMark?: boolean, wk: number }[]} */
function lastOf(d, a) {
  if (a.th) return a.th.filter((h) => h.s === d.season).slice(-4).reverse().map((h) => ({ place: h.place, of: h.of, pr: !!h.pr, wk: h.week }));
  return (d.history ?? []).filter((h) => h.s === d.season).slice(-4).reverse().flatMap((h) => (h.rows ?? []).filter((/** @type {any} */ r) => r.id === a.id).map((/** @type {any} */ r) => ({ place: r.place, of: r.of, pr: !!r.pr, wk: h.week })));
}

/** what only a student has */
const SCHOOL = ['homesick', 'last', 'exams'];
/** What there is to talk about with one of them, and how much it wants talking about. @param {Team} d @param {One} a @returns {[string, number][]} */
export function about(d, a) {
  /** @type {[string, number][]} */
  const out = [], L = lastOf(d, a), wk = d.sched.at(d.wi)?.week ?? 0, meet = meetAhead(d), xc = !!d.lineup && (d.part ?? 'xc') === 'xc' && !d.sched.at(d.wi)?.summer;
  const lately = L[0] && wk - L[0].wk <= 3 ? L[0] : null, poor = (/** @type {{ place: number, of: number } | undefined} */ r) => !!r && r.of > 5 && r.place / r.of > 0.72;
  const add = (/** @type {string} */ k, /** @type {number} */ w) => { out.push([k, w]); };
  if (a.sore) add('sore', 7);
  if (a.injury) return [];
  if (lately && poor(L[0]) && poor(L[1])) add('twobad', 7); else if (lately && poor(L[0])) add('bad', 5);
  if (lately?.place === 1) add('won', 5); else if (lately?.pr) add('bigpr', 4);
  if (a.fatigue > 0.75) add('tired', 6);
  if (a.morale < 0.45 || buyOf(a) < 0.3) add('fedup', 7); else if (buyOf(a) < 0.45) add('doubt', 4);
  if (xc && meet && a.pers) { const i = d.lineup?.indexOf(a.id) ?? -1; if (i < 0 && buyOf(a) > 0.45) add('leftout', 3); if (i === (d.lineup?.length ?? 0) - 1) add('justin', 4); }
  const e = d.sched.at(d.wi);
  if (e?.type === 'meet' && e.meet.needs && lately && !(d.lineup && xc ? /** @type {any} */ (d).qual?.[e.meet.needs] : Object.keys(/** @type {any} */ (d).qual ?? {}).some((x) => x.startsWith(e.meet.needs) && (x.endsWith(a.id) || d.lineup)))) add('missed', 4);
  if (d.chem?.cap === a.id) add('captain', 3);
  if (meet?.champ && (persOf(a) === 'worrier' || meet.key === 'nationals')) add('nervous', 6);
  if (d.tier === 'college' && a.yr === 1 && (a.wks ?? d.wi) < 14) add('homesick', 3);
  if (a.yr === 4) add('last', 2);
  if (persOf(a) === 'free' || persOf(a) === 'racer') add('tooeasy', a.g && a.g !== 'dist' ? 0 : 2);
  if (persOf(a) === 'grinder' && a.fatigue < 0.6) add('more', 3);
  if (L.length > 2 && !L.some((r) => r.pr)) add('stuck', 3);
  if (L.length > 1 && !poor(L[0])) add('beat', 1.5);
  if (a.fatigue > 0.5 || a.morale < 0.55) add('flatwork', 3);
  if ([4, 5, 13, 14].includes(((wk % 15) + 15) % 15)) add('exams', 3);
  if (a.g && a.g !== 'dist' && a.ev) {
    const run = a.g === 'spr';
    add('event', 1.2);
    if (['jmp', 'thr', 'mul'].includes(a.g) && lately) add('nomark', poor(L[0]) ? 6 : 1);
    if (run) { add('last3', 2); if (lately && poor(L[0])) add('baton', 2); }
  }
  if (a.morale < 0.62) add('quiet', 3);
  add('fine', a.morale > 0.6 ? 1.2 : 0.3);
  return out.filter(([k, w]) => w > 0 && !(d.tier === 'pro' && SCHOOL.includes(k)));
}
/** Is anyone up for a word this week? @param {Team} d */
export const canTalk = (d) => T(d).done !== keyOf(d);
/** @param {Team} d @param {One} a */
export const rested = (d, a) => nowWk(d) - (T(d).who?.[a.id] ?? -99) >= AGAIN;

/** Begin one with somebody: what comes of it is the same however often the page is opened. @param {Team} d @param {One} a @param {RNG} rng @returns {Now | null} */
function open(d, a, rng) {
  const t = T(d), used = t.used ?? [], L = about(d, a).map(([k, w]) => /** @type {[string, number]} */ ([k, used.includes(k) ? w * 0.12 : w])), tot = L.reduce((s, [, w]) => s + w, 0);
  if (!L.length) return null;
  let x = rng.next() * tot, k = L[0][0];
  for (const [y, w] of L) { x -= w; if (x <= 0) { k = y; break; } }
  const S = TALKS[k], mates = d.roster.filter((m) => m.id !== a.id && !m.injury && (!a.g || m.g === a.g));
  const near = a.pers && d.lineup?.length ? mates.filter((m) => d.lineup?.includes(m.id)) : mates, o = near.length ? rng.pick(near) : mates[0];
  /** @type {Cause} */
  let c = rng.pick(d.tier === 'pro' ? S.why.filter((y) => y !== 'school') : S.why);
  if (S.why.includes('tired') && a.fatigue > 0.7 && rng.chance(0.7)) c = 'tired';
  else if (c === 'tired' && a.fatigue < 0.3) c = S.why.find((y) => y !== 'tired') ?? c;
  if (S.why.includes('nerves') && persOf(a) === 'worrier' && rng.chance(0.5)) c = 'nerves';
  const r = lastOf(d, a)[0];
  return { key: keyOf(d), k, id: a.id, ...(o ? { o: o.id } : {}), c, q: rng.int(0, S.q.length - 1), ...(r ? { p: `${ordinal(r.place)} of ${r.of}` } : {}) };
}
/** The one who most wants a word this week, and what about; null if you've had this week's. @param {Team} d @returns {Now | null} */
export function thisWeek(d) {
  const t = T(d);
  if (!canTalk(d) || d.roster.length < 3) return null;
  if (t.now?.key === keyOf(d) && byId(d, t.now.id)) return t.now;
  const rng = new RNG(hashStr(`${d.seed}:${keyOf(d)}:talk`));
  const L = d.roster.filter((a) => !a.injury && rested(d, a)).map((a) => ({ a, w: Math.max(0, ...about(d, a).map(([k, w]) => ((t.used ?? []).includes(k) ? w * 0.3 : w))) + rng.next() * 2.5 })).sort((x, y) => y.w - x.w);
  return t.now = L.length ? open(d, L[0].a, rng) : null;
}
/** Somebody else instead. @param {Team} d @param {string} id @returns {boolean} */
export function talkTo(d, id) {
  const a = byId(d, id), t = T(d);
  if (!a || a.injury || !canTalk(d) || !rested(d, a)) return false;
  if (t.now?.key === keyOf(d) && (t.now.id === id || t.now.asked)) return t.now.id === id;
  const n = open(d, a, new RNG(hashStr(`${d.seed}:${keyOf(d)}:${id}`)));
  if (n) t.now = n;
  return !!n;
}
/** @param {Team} d @param {Now} n @param {string} t */
function fill(d, n, t) {
  const a = byId(d, n.id), o = byId(d, n.o), F = a?.sex === 'F', m = meetAhead(d);
  /** @type {Record<string, string>} */
  const W = { n: a ? fullName(/** @type {any} */ (a)) : '', f: a?.first ?? '', he: F ? 'she' : 'he', his: F ? 'her' : 'his', him: F ? 'her' : 'him', o: o?.first ?? 'a teammate', m: m ? `the ${String(m.name).replace(/^the /i, '')}` : 'the next one', p: n.p ?? 'Way back', e: a?.ev ? `the ${eventIn(a.ev)}` : 'your event' };
  return (d.tier === 'pro' ? clubSay(t) : t).replace(/\{(\w+)\}/g, (_, k) => W[k] ?? '').replace(/(^|[.?!] )([a-z])/g, (_, x, y) => x + y.toUpperCase());
}
/** The page. @param {Team} d @returns {{ a: One, title: string, lead: string, q: string, facts: [string, string][], says: { i: number, say: string, sub: string }[], told: string | null } | null} */
export function talkPage(d) {
  const n = thisWeek(d), a = n && byId(d, n.id), S = n && TALKS[n.k];
  if (!n || !a || !S) return null;
  const h = hashStr(`${n.key}:${n.id}`), at = (/** @type {string[]} */ L, /** @type {number} */ x) => L[(h >>> x) % L.length], G = SIGNS[n.c];
  const row = (/** @type {'work' | 'life' | 'mood'} */ k, /** @type {number} */ x) => fill(d, n, at(G.at === k ? G.t : k === 'life' && d.tier === 'pro' ? PLAIN.club : PLAIN[k], x));
  return { a, title: fill(d, n, S.title), lead: fill(d, n, S.lead), q: fill(d, n, S.q[n.q] ?? S.q[0]), facts: [['Workouts', n.k === 'flatwork' && G.at !== 'work' ? 'Fine until the last one.' : row('work', 2)], [d.tier === 'pro' ? 'Sleep and home' : 'Sleep and school', row('life', 5)], ['Mood', row('mood', 8)]],
    says: S.says.flatMap(([k, say], i) => (k === 'ask' && n.asked ? [] : [{ i, say: say[0] === '*' ? fill(d, n, say.slice(1)) : `"${fill(d, n, say)}"`, sub: DOES[k].t }])), told: n.asked ? fill(d, n, at(TOLD[n.c], 3)) : null };
}
/** Was it right? @param {Cause} c @param {Say} k */
const rightOf = (c, k) => (RIGHT[c].good.includes(k) ? 1 : RIGHT[c].bad.includes(k) ? -1 : 0);
/** What you said. Asking leaves the talk open. @param {Team} d @param {number} i @returns {{ t: string, k: 'good' | 'bad' | '', open?: boolean } | null} */
export function answer(d, i) {
  const n = thisWeek(d), a = n && byId(d, n.id), S = n && TALKS[n.k], s = S?.says[i], t = T(d);
  if (!n || !a || !s) return null;
  const [k] = s, E = DOES[k], own = E[persOf(a)] ?? E.steady, r = rightOf(n.c, k), more = r > 0 ? GOOD : r < 0 ? BAD : { mo: 0, buy: 0 };
  if (k === 'ask' && n.asked) return null;
  a.morale = +clamp(a.morale + (own.mo ?? 0) + (k === 'ask' ? 0 : more.mo), 0.1, 1).toFixed(3);
  a.buy = +clamp(buyOf(a) + (own.buy ?? 0) + (k === 'ask' ? 0 : more.buy), 0.05, 1).toFixed(3);
  if (k === 'ask') { n.asked = true; return { t: fill(d, n, TOLD[n.c][(hashStr(`${n.key}:${n.id}`) >>> 3) % TOLD[n.c].length]), k: '', open: true }; }
  if (k === 'rest' || k === 'time') { a.fatigue = clamp(a.fatigue - (k === 'rest' ? 0.14 : 0.08), 0, 1.6); a.fitness = clamp(a.fitness - (k === 'rest' ? 0.014 : 0.008), 0, 1.3); }
  if (k === 'plan') a.fatigue = clamp(a.fatigue + 0.05, 0, 1.6);
  if (k === 'mate' && n.o && a.pers) nudge(/** @type {any} */ (d), a.id, n.o, 0.12);
  if (k === 'spot') for (const m of d.roster) if (m.id !== a.id && persOf(m) === 'racer') m.buy = +clamp(buyOf(m) - 0.01, 0.05, 1).toFixed(3);
  const L = r > 0 ? AFTER.good : r < 0 ? AFTER.bad : AFTER.ok, who = shortName(/** @type {any} */ (a)), line = { t: `${s[1][0] === '*' ? `A word with ${who}. ${fill(d, n, s[1].slice(1))}.` : `You told ${who}: "${fill(d, n, s[1])}."`} ${fill(d, n, L[hashStr(`${n.key}:${i}`) % L.length])}`, k: /** @type {'good' | 'bad' | ''} */ (r > 0 ? 'good' : r < 0 ? 'bad' : '') };
  t.done = n.key; t.now = null; t.was = { key: n.key, ...line };
  t.used = [...(t.used ?? []), n.k].slice(-USED);
  t.who = Object.fromEntries([...Object.entries(t.who ?? {}).filter(([id]) => byId(d, id)), [n.id, nowWk(d)]]);
  return line;
}
