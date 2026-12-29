// Recruiting for career mode: college coaches watch your high school results, write, offer and host
// official visits, and you commit and sign. Later, the transfer portal between college seasons.

import { RNG, clamp, hashStr, fmtTime, ordinal, stop } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { courseById, eventIn, eventName } from '../data/courses.js';
import { programsFor, prestigeOf, isLocal, programById, programTeam, conferenceOf, PHILOSOPHY, CULTURE,
  distanceFromHome,
  scholLabel, scholFor, programRoster, projectedSpot, seasonStrengths, coachOf, DIVISIONS, divOf, climateOf,
  facilitiesLabel, gradeLabel, adjusted, isFirst, isJuco, hasTeam } from './programs.js';
import { isIndoor } from './indoor.js';
import { lookup } from './f2types.js';
import { tfScore, groupSpot, groupCard } from './tfCareer.js';

/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {import('./f2types.js').HistoryEntry} HistoryEntry */
/** @typedef {import('./programs.js').Program} Program */
/** @typedef {'letter' | 'call' | 'offer' | 'visit' | 'commit' | 'news'} MsgKind */
/**
 * @typedef {{ id: number, s: number, w: number, read: boolean, kind: MsgKind, pid: string | null, title: string,
 *   text: string, in?: 'indoor' | 'track' }} Msg   `in`: whose weeks `w` counts, if not cross country's (0: after the season)
 * @typedef {{ schol: import('./career.js').Schol, s: number, year: number, late?: boolean }} Offer
 * @typedef {{ s: number, spot: number, of: number, upgraded: boolean, offered: boolean, lines?: string[],
 *   know?: import('../data/visitScenes.js').Know[], liked?: number, cut?: boolean }} Visit   know: what you found out (visit.js; a visit without it told you everything)
 * @typedef {{ interest: Record<string, number>, offers: Record<string, Offer>, visits: Record<string, Visit>,
 *   letters: Record<string, boolean>, inbox: Msg[], visitsLeft: number, committed: string | null, seq: number,
 *   signed?: string | null, signingDone?: boolean, w?: 2, wrote?: Partial<Record<string, number>>,
 *   came?: { k: string, ids: string[] }, eyes?: { pid: string, key: string, s: number }, liked?: Partial<Record<string, number>>,
 *   trip?: import('./visit.js').Trip, away?: string, scenes?: string[] }} Recruit   w: begun since every college
 *   was in the game (radar); wrote: the colleges you wrote to, and in which season; eyes: whose coach is at your next race, and which
 *   (coachSaw.js); came: who has come this part of the season; liked: what a coach thinks of you besides your running, from what they saw and from your visit;
 *   trip: the visit you're on; away: the last weekend you were on one; scenes: what has come up on them (visit.js)
 */

export const VISITS = 5;
/** what visit.js adds @type {{ week?: (c: Career) => unknown }} */
export const hooks = {};
/** @type {Record<string, number>} */
const SCHOL_RANK = { full: 3, need: 2.5, partial: 2, none: 1 };
/** Best program first, for your sex. @param {Career} c @returns {(a: Program, b: Program) => number} */
const byPrestige = (c) => (a, b) => prestigeOf(b, c.sex) - prestigeOf(a, c.sex);

// how much slower a course runs than a flat, fast one (measured from simulated fields)
/** @type {Record<string, number>} */
const COURSE_FACTOR = { vcp: 1.025, mtsac: 1.045, franklin: 1.033, holmdel: 1.035, balboa: 1.0, glendoveer: 1.12,
  lavern: 1.0, zimmer: 1.0 };

/** A new runner's recruiting: nobody has written yet. @returns {Recruit} */
export const newRecruit = () => ({ interest: {}, offers: {}, visits: {}, letters: {}, inbox: [], visitsLeft: VISITS,
  committed: null, seq: 0, w: 2 });

/** The recruiting state, filled in for an older or mangled save. @param {Career} c @returns {Recruit} */
export function ensureRecruit(c) {
  const old = /** @type {{ recruit?: Partial<Recruit> | null }} */ (c);
  const r = old.recruit && typeof old.recruit === 'object' ? old.recruit : (old.recruit = {});
  for (const k of /** @type {const} */ (['interest', 'offers', 'visits', 'letters'])) {
    if (!r[k] || typeof r[k] !== 'object') r[k] = {};
  }
  if (!Array.isArray(r.inbox)) r.inbox = [];
  r.visitsLeft ??= VISITS;
  if (r.committed === undefined) r.committed = null;
  r.seq ??= 0;
  if (!r.w && c.year < 2 && !Object.keys(r.interest ?? {}).length) r.w = 2; // nobody has looked yet: everyone may
  return c.recruit;
}

/**
 * Recruiting as saved once high school is over: where you committed and signed, your offers and
 * official visits (the transfer portal's cards still show them); not the coaches' letters, their
 * interest or the inbox. ensureRecruit fills those back in, empty.
 * @param {Recruit} r @returns {Recruit}
 */
export function packRecruit(r) {
  /** @type {Record<string, Visit>} */
  const visits = {};
  for (const [pid, v] of Object.entries(r.visits)) {
    const { lines, ...rest } = v;
    void lines;
    visits[pid] = rest;
  }
  return /** @type {Recruit} */ ({ committed: r.committed ?? null, signed: r.signed ?? null,
    ...(r.signingDone ? { signingDone: true } : {}), offers: r.offers, visits, visitsLeft: r.visitsLeft, seq: r.seq });
}

// --- who has you on their list ------------------------------------------------------------------
/** How many schools of each division look at a runner. No runner is watched by some 1,500 coaches, and most of them are nearby. */
const LOOKING = /** @type {Partial<Record<import('./programs.js').Div, number>>} */ ({ D1: 66, D2: 28, D3: 28, NAIA: 14 });
const EVERYWHERE = 84; // a program this good recruits the whole country
/** @type {{ k: string, list: Program[] } | null} the last list worked out: it is asked for every week */
let LIST = null;
/**
 * The programs that might recruit you, whatever you run: in every division the best, and of the rest more from your state and
 * near it than far away. A career whose coaches were already writing keeps the schools it had.
 * @param {Career} c @param {string} [when] another time they look than high school (the transfer portal): other schools do
 * @returns {Program[]}
 */
export function radar(c, when = '') {
  const list = lookers(c, when);
  // (and the ones you wrote to)
  if (!when) for (const id of wroteTo(c)) { const p = programById(id); if (p && !list.includes(p)) list.push(p); }
  return list;
}
/** @param {Career} c @param {string} when @returns {Program[]} */
function lookers(c, when) {
  const r = ensureRecruit(c), all = programsFor(c.sex, null);
  if (!r.w && !when) return all.filter((p) => isFirst(p.id));
  const k = `${c.seed}:${c.sex}:${c.region}:${c.state}${when}`;
  if (LIST?.k === k) return [...LIST.list];
  /** @param {Program} p */
  const far = (p) => { if (c.state && p.state === c.state) return 8; return { close: 4, drive: 2, far: 1 }[distanceFromHome(c.region, p).k] ?? 1; };
  const list = Object.entries(LOOKING).flatMap(([div, n]) => all.filter((p) => p.div === div)
    .map((p) => ({ p, w: prestigeOf(p, c.sex) >= EVERYWHERE ? 2 : ((hashStr(`${c.seed}${when}:list:${p.id}`) % 9973 + 1) / 9974) ** (1 / far(p)) }))
    .sort((a, b) => b.w - a.w || byPrestige(c)(a.p, b.p)).slice(0, n).map((x) => x.p));
  LIST = { k, list };
  return [...list];
}

/** Something new in the inbox. @param {Career} c @param {Partial<Msg> & { title: string, text: string }} m */
export function post(c, m) {
  const r = ensureRecruit(c);
  const w = c.sched.at(c.wi)?.week ?? 0;
  r.inbox.unshift({ id: ++r.seq, s: c.season, w, ...(w && c.part === 'track' ? { in: isIndoor(c) ? 'indoor' : 'track' } : {}), read: false,
    kind: 'letter', pid: null, ...m });
  r.inbox = r.inbox.slice(0, 80);
}
/** @param {Career} c */
export const unread = (c) => ensureRecruit(c).inbox.filter((m) => !m.read).length;
/** @param {Career} c */
export function markRead(c) { for (const m of ensureRecruit(c).inbox) m.read = true; }

// --- what coaches look at ----------------------------------------------------------
/**
 * The best course-adjusted 5K from high school races (sophomore year on counts most).
 * @param {Career} c
 * @returns {{ time: number, raw: number, meet: string, course: string, s: number } | null}
 */
export function best5k(c) {
  /** @type {ReturnType<typeof best5k>} */
  let best = null;
  for (const h of c.history) {
    if (h.tier !== 'hs' || !h.time || !h.dist || h.track) continue;
    const t = (h.time * 5000) / h.dist / (lookup(COURSE_FACTOR, h.course) ?? 1.03);
    if (!best || t < best.time) best = { time: t, raw: h.time, meet: h.meet, course: h.course, s: h.s };
  }
  return best;
}

/** @typedef {(x: number) => number} Scale */
/** Points for the first threshold `x` is at or under. @param {[number, number][]} s @returns {Scale} */
const steps = (s) => (x) => s.find(([max]) => x <= max)?.[1] ?? 0;
const ALL = Infinity;
/** @type {Record<string, Scale>} */
const MEET_PTS = {
  nationals: steps([[3, 8], [10, 5], [25, 3], [ALL, 1.5]]), regional: steps([[3, 5], [10, 3], [25, 1.5]]),
  brooks: steps([[3, 8], [10, 5], [25, 3], [ALL, 1.5]]), breg: steps([[3, 5], [10, 3], [25, 1.5]]),
  state: steps([[3, 4], [10, 2], [25, 1]]), big: steps([[5, 3], [15, 1.5], [30, 0.5]]), conf: steps([[1, 1]]),
  invite: steps([[1, 0.75]]),
};
// the spring track and winter indoor seasons: each event raced at a meet counts on its own
/** @type {Record<string, Scale>} */
const TRACK_PTS = {
  tnats: MEET_PTS.nationals, tstate: steps([[3, 3.5], [8, 1.5], [ALL, 0.5]]), tsect: steps([[2, 0.75]]),
  trelays: steps([[3, 2], [8, 1]]), tarcadia: steps([[3, 2], [8, 1]]), tconf: steps([[1, 0.5]]),
  inbni: MEET_PTS.nationals, istate: steps([[3, 3], [8, 1.25], [ALL, 0.5]]), imillrose: steps([[3, 2], [8, 1]]),
  iconf: steps([[1, 0.5]]),
};
/** What a high school result is worth to a coach. @param {HistoryEntry} h */
const ptsOf = (h) => {
  const f = h.relay || !h.place ? undefined : lookup(h.track ? TRACK_PTS : MEET_PTS, h.key);
  return f && h.place ? f(h.place) : null;
};
/** @type {Record<number, number>} */
const YEAR_W = { 1: 0.25, 2: 0.5, 3: 0.85, 4: 1 };

/** @param {Career} c */
function resultsBonus(c) {
  const s = c.history.reduce((n, h) => n + (h.tier === 'hs'
    ? (ptsOf(h) ?? 0) * (lookup(YEAR_W, h.year) ?? 1) : 0), 0);
  return Math.min(12, s);
}
/** @param {Career} c */
function timeBonus(c) {
  const b = best5k(c);
  const k = c.sex === 'F' ? 1.125 : 1;
  return b ? steps([[905 * k, 4], [930 * k, 3], [955 * k, 2], [985 * k, 1], [1020 * k, 0.5]])(b.time) : 0;
}

// High school track PRs: a fast 800, 1600 or 3200 (or mile, two mile, 5000 or 2000 m steeple at
// nationals) counts like a fast cross country 5K.
/** @type {Record<'M' | 'F', Record<number, [number, number][]>>} */
const TRACK_STEPS = {
  M: { 800: [[112, 4], [115, 3], [118, 2], [122, 1], [127, 0.5]],
    1600: [[252, 4], [260, 3], [268, 2], [278, 1], [292, 0.5]],
    3200: [[548, 4], [566, 3], [584, 2], [606, 1], [636, 0.5]],
    5000: [[868, 4], [895, 3], [925, 2], [960, 1], [1000, 0.5]],
    2001: [[350, 4], [362, 3], [375, 2], [390, 1], [410, 0.5]] },
  F: { 800: [[128, 4], [132, 3], [136, 2], [141, 1], [147, 0.5]],
    1600: [[292, 4], [302, 3], [312, 2], [324, 1], [340, 0.5]],
    3200: [[630, 4], [652, 3], [674, 2], [700, 1], [735, 0.5]],
    5000: [[990, 4], [1025, 3], [1060, 2], [1100, 1], [1150, 0.5]],
    2001: [[400, 4], [415, 3], [430, 2], [450, 1], [475, 0.5]] },
};
// indoors: the mile and two mile are a little longer, and a 200 m track a little slower; the 1000
// is about 1.31 times an 800, and slower again indoors
for (const s of Object.values(TRACK_STEPS)) {
  /** @param {number} ev @param {number} k */
  const scaled = (ev, k) => s[ev].map(([t, p]) => /** @type {[number, number]} */ ([Math.round(t * k), p]));
  Object.assign(s, { 1609: scaled(1600, 1.016), 3219: scaled(3200, 1.016), 1000: scaled(800, 1.33) });
}
/** @param {Career} c */
export function trackPRs(c) {
  return Object.entries(c.track?.prs ?? {}).flatMap(([ev, v]) => (v?.tier === 'hs' && v.time ? [{ ev: +ev, ...v }]
    : [])).sort((a, b) => a.ev - b.ev);
}
/**
 * The track PR coaches like best, with what it's worth to them.
 * @param {Career} c
 */
export function bestTrack(c) {
  const table = TRACK_STEPS[c.sex === 'F' ? 'F' : 'M'];
  return trackPRs(c).map((pr) => ({ ...pr, pts: steps(lookup(table, pr.ev) ?? [])(pr.time) }))
    .sort((a, b) => b.pts - a.pts || a.ev - b.ev).at(0) ?? null;
}

/**
 * Your stock as a recruit: ability (what coaches see on film) plus results and times.
 * @param {Career} c
 */
export function recruitScore(c) {
  if (c.grp) return tfScore(c);
  return Math.round(ovr(c.ath.a) + resultsBonus(c) + Math.max(timeBonus(c), bestTrack(c)?.pts ?? 0));
}
/** @param {number} s */
export const recruitStars = (s) => 1 + [55, 66, 77, 88].filter((x) => s >= x).length;

// The score a program needs to see before it recruits you (each recruits for its own men's or
// women's team; schools close to home have a small edge).
/** @param {Career} c @param {Program} p */
export const wantScore = (c, p) => prestigeOf(p, c.sex) - 10 - (isLocal(c.region, p.region) ? 2 : 0);
// not every program has a spot for your class
/** @param {Career} c @param {Program} p */
const hasNeed = (c, p, salt = 'class') => hashStr(`${c.seed}:${p.id}:${salt}`) % 100 < 55;
// how many offers a recruit collects: the best get more, and from the best programs first
/** @param {number} s */
const offerCap = (s) => Math.round(6 + Math.max(0, s - 60) / 2);

/** @param {Career} c @param {Program} p @param {number} s */
function interestTarget(c, p, s) {
  const m = s - wantScore(c, p);
  if (m < -4) return 0;
  // Division II, III and NAIA coaches recruit the runners Division I passes over, and don't waste
  // letters on the ones they know they can't get
  if (p.div !== 'D1' && m > 22) return Math.max(0, 100 - (m - 22) * 12);
  const t = clamp(38 + m * 5.5 + (ensureRecruit(c).liked?.[p.id] ?? 0), 0, 100);
  return hasNeed(c, p) ? t : Math.min(t, 45);
}

/** the most a coach's opinion of you moves their interest */
const LIKED = 15;
/** A coach thinks more of you, or less: their interest moves now, and stays moved. @param {Career} c @param {string} pid @param {number} d */
export function moved(c, pid, d) {
  const r = ensureRecruit(c), was = r.liked?.[pid] ?? 0;
  (r.liked ??= {})[pid] = +clamp(was + d, -LIKED, LIKED).toFixed(1);
  r.interest[pid] = +clamp((r.interest[pid] || 0) + d, 0, 100).toFixed(2);
}

/** The scholarship a margin over what a program wants earns. @param {number} m @returns {'full'|'partial'|'none'} */
const schol = (m, full = 9, partial = 4) => {
  if (m >= full) return 'full';
  return m >= partial ? 'partial' : 'none';
};

// the results that get a coach on the phone: the best place that still counts at each meet
/** @type {Record<string, number>} */
const NOTABLE_XC = { nationals: ALL, regional: 15, brooks: ALL, breg: 15, state: 10, big: 10 };
/** @type {Record<string, number>} */
const NOTABLE_TRACK = { tnats: ALL, inbni: ALL, tstate: 6, istate: 6, trelays: 5, tarcadia: 5, imillrose: 5 };
/** @typedef {import('./career.js').MeetResult} MeetResult */
/** A result that gets a coach on the phone (a meet you didn't race never does). @param {MeetResult | null} h
 * @returns {h is Exclude<MeetResult, import('./career.js').TrackMiss>} */
const notable = (h) => !!h?.place && h.place <= (lookup(h.track ? NOTABLE_TRACK : NOTABLE_XC, h.key) ?? 0);

/** @param {Career} c @param {MeetResult | null} entry */
function pitch(c, entry) {
  if (entry && notable(entry)) {
    return entry.track ? `Saw your ${fmtTime(entry.time, 2)} ${eventName(entry.event)} at the ${entry.meet}.`
      : `Saw your ${ordinal(entry.place ?? 0)} at the ${entry.meet}.`;
  }
  const best = c.history.filter((h) => h.tier === 'hs' && ptsOf(h) != null)
    .sort((a, b) => (ptsOf(b) ?? 0) - (ptsOf(a) ?? 0)).at(0);
  if (best && (ptsOf(best) ?? 0) >= 1) {
    const ev = best.track ? ` in the ${eventIn(best.event)}` : '';
    return `Saw your ${ordinal(best.place ?? 0)}${ev} at the ${best.meet}.`;
  }
  const tr = bestTrack(c);
  if (tr && tr.pts >= Math.max(1, timeBonus(c))) return `Saw your ${fmtTime(tr.time, 2)} ${eventName(tr.ev)}.`;
  const b = best5k(c);
  return b ? `Saw your ${fmtTime(b.raw, 0)} at ${courseById(b.course)?.name}.` : 'We\'re interested.';
}

/** @param {Career} c @param {Program} p */
export const coachSays = (c, p) => `Coach ${coachOf(c, p).split(' ').slice(1).join(' ')}`;

/**
 * Called once a week in high school (sophomore year on). Returns news lines.
 * @param {Career} c
 * @param {MeetResult | null} [entry] this week's result
 */
export function recruitWeek(c, entry = null) {
  if (c.tier !== 'hs' || c.year < 2) return [];
  const r = ensureRecruit(c);
  if (r.signed) return [];
  hooks.week?.(c); // (a visit you never finished is over)
  const s = recruitScore(c);
  const news = letters(c, r, s, entry);
  if (c.year >= 3 && !r.committed) news.push(...watchCall(c, r));
  if (c.year === 4 && !r.committed) news.push(...makeOffers(c, s, 62));
  if (c.year === 4 && c.sched.at(c.wi)?.week === 6) news.push(...rivalCommits(c));
  return news;
}
/**
 * A phone call before a big meet: someone is coming to watch.
 * @param {Career} c @param {Recruit} r
 */
function watchCall(c, r) {
  const e = c.sched.at(c.wi + 1);
  if (e?.type !== 'meet' || !(e.meet.champ || e.meet.big)) return [];
  if (e.meet.needs && !c.qual[e.meet.needs]) return []; // (they said they'd watch you at a Nationals you'd missed)
  // (your own career: a coach comes once in a part of the season, and two of them at most)
  const own = !c.mp && !c.coached, now = `${c.season}:${c.part ?? 'xc'}${isIndoor(c) ? ':in' : ''}`, came = r.came?.k === now ? r.came.ids : [];
  if (own && came.length >= (isIndoor(c) ? 1 : 2)) return [];
  const p = radar(c).filter((q) => (r.interest[q.id] || 0) >= 45 && !lookup(r.offers, q.id) && !(own && came.includes(q.id)))
    .sort(byPrestige(c)).at(0);
  if (!p) return [];
  r.eyes = { pid: p.id, key: e.meet.key, s: c.season };
  if (own) r.came = { k: now, ids: [...came, p.id] };
  post(c, { kind: 'call', pid: p.id, title: `${p.name} will be watching`,
    text: `${coachSays(c, p)} will be at the ${e.meet.name}.` });
  return [`${p.name} will watch you at the ${e.meet.name}.`];
}
/**
 * Interest grows toward what each program thinks of you; new letters from the ones that pass 25.
 * @param {Career} c @param {Recruit} r @param {number} s @param {MeetResult | null} entry
 */
function letters(c, r, s, entry) {
  const rate = ({ 2: 0.1, 3: 0.22 }[c.year] ?? 0.32) * (notable(entry) ? 2 : 1);
  /** @type {Program[]} */
  const fresh = [];
  for (const p of radar(c)) {
    const tgt = interestTarget(c, p, s);
    // sophomores only hear from programs that are well below their level
    if (c.year === 2 && s - wantScore(c, p) < 5) continue;
    const cur = r.interest[p.id] || 0;
    if (!tgt && cur < 0.5) { delete r.interest[p.id]; continue; } // (not saved: nothing to say)
    r.interest[p.id] = +clamp(cur + (tgt - cur) * Math.min(1, rate), 0, 100).toFixed(2);
    if (!r.letters[p.id] && r.interest[p.id] >= 25 && !r.committed) { r.letters[p.id] = true; fresh.push(p); }
  }
  fresh.sort(byPrestige(c));
  const say = pitch(c, entry);
  const news = fresh.slice(0, 3).map((p) => {
    post(c, { kind: 'letter', pid: p.id, title: `${p.name} is interested`,
      text: `${coachSays(c, p)} sent a recruiting questionnaire: "${say}"` });
    return `${p.name} sent you a recruiting letter.`;
  });
  const rest = fresh.slice(3).map((p) => p.name);
  if (rest.length) {
    const more = rest.length === 1 ? 'one more program' : `${rest.length} more programs`;
    post(c, { kind: 'letter', title: `${more[0].toUpperCase()}${more.slice(1)} wrote`, text: `${rest.length === 1 ? 'A letter' : 'Letters'} from ${stop(rest.join(', '))}` });
    news.push(`${rest.length === 1 ? 'A letter' : 'Letters'} from ${more}.`);
  }
  return news;
}

/** @param {Career} c @param {number} s @param {number} threshold @param {boolean} [late] */
function makeOffers(c, s, threshold, late = false) {
  const r = ensureRecruit(c);
  /** @type {string[]} */
  const out = [];
  for (const p of radar(c).sort(byPrestige(c))) {
    if (lookup(r.offers, p.id) || !hasNeed(c, p) || (r.interest[p.id] || 0) < threshold) continue;
    // once a recruit has plenty of offers, only programs better than all of them still offer
    const have = Object.keys(r.offers).flatMap((id) => programById(id) ?? []);
    if (have.length >= offerCap(s) && have.some((q) => prestigeOf(q, c.sex) >= prestigeOf(p, c.sex))) continue;
    const kind = scholFor(p, schol(s - wantScore(c, p) + (r.liked?.[p.id] ?? 0) / 4));
    r.offers[p.id] = { schol: kind, s: c.season, year: c.year, late };
    post(c, { kind: 'offer', pid: p.id, title: `Offer: ${p.name}`,
      text: `${scholLabel(kind)}. ${c.grp ? '' : `${PHILOSOPHY[p.phil].label}, `}${conferenceOf(p).name}${p.div !== 'D1' ? ` (${DIVISIONS[p.div].label})` : ''}.` });
    out.push(`${p.name} offered you a spot, ${scholLabel(kind).toLowerCase()}.`);
  }
  return out;
}

/**
 * End of junior year: the first offers, for runners who are clearly good enough.
 * @param {Career} c
 */
export function earlyOffers(c) {
  if (c.tier !== 'hs') return [];
  const r = ensureRecruit(c);
  if (r.committed) return [];
  const news = makeOffers(c, recruitScore(c), 70);
  if (!news.length && Object.keys(r.letters).length) news.push('No offers yet.');
  return news;
}

/**
 * Signing day (end of senior year): late offers, and walk-on spots for everyone.
 * @param {Career} c @param {boolean} [again] a pro who skipped college asks around: new offers (early.js)
 */
export function signingDay(c, again = false) {
  const r = ensureRecruit(c);
  if (again) Object.assign(r, { signingDone: false, committed: null, signed: null, offers: {} });
  if (r.signingDone) return [];
  r.signingDone = true;
  const s = recruitScore(c);
  // saves from before recruiting existed have no interest yet: coaches catch up at once
  for (const p of radar(c)) { const v = Math.max(r.interest[p.id] || 0, interestTarget(c, p, s)); if (v) r.interest[p.id] = v; }
  const news = r.committed ? [] : makeOffers(c, s, 48, true);
  const q = programById(r.committed);
  if (r.committed && q && !lookup(r.offers, r.committed)) {
    r.offers[r.committed] = { schol: scholFor(q, schol(s - wantScore(c, q))), s: c.season, year: c.year };
  }
  if (!again) rivalCommits(c);
  return news;
}

/** @param {Career} c */
function rivalCommits(c) {
  const r = ensureRecruit(c);
  const all = programsFor(c.sex, null);
  return c.rivals.filter((rv) => !rv.commit).map((rv) => {
    const sc = ovr(rv.ath.a) + 8;
    const rng = new RNG(hashStr(rv.ath.id + ':' + c.seed));
    const pool = all.filter((p) => prestigeOf(p, c.sex) - 10 <= sc && p.id !== r.committed)
      .sort(byPrestige(c)).slice(0, 4);
    const p = pool.length ? rng.pick(pool) : all[rng.int(0, all.length - 1)];
    rv.commit = p.id;
    post(c, { kind: 'news', pid: p.id, title: 'Rival commits',
      text: `Your rival ${fullName(rv.ath)} has committed to ${stop(p.name)}` });
    return `Your rival ${fullName(rv.ath)} committed to ${stop(p.name)}`;
  });
}

// --- visits, commitment ------------------------------------------------------------
/** @param {Career} c @param {string} pid */
export function canVisit(c, pid) {
  const r = ensureRecruit(c);
  if (c.tier !== 'hs' || c.year < 4 || r.signed || r.visitsLeft <= 0 || lookup(r.visits, pid)) return false;
  return !!lookup(r.offers, pid) || (r.interest[pid] || 0) >= 50;
}

/** @param {Career} c @param {string} pid @returns {Visit | null} */
export function takeVisit(c, pid) {
  const r = ensureRecruit(c);
  const p0 = programById(pid), p = p0 && adjusted(p0, c.schools, c.sex); // as it is in this save
  if (!p || !canVisit(c, pid)) return null;
  r.visitsLeft--;
  const rng = new RNG(hashStr(`${c.seed}:visit:${pid}`));
  const m = recruitScore(c) - wantScore(c, p);
  const roster = programRoster(c.seed, p, c.sex, c.season + 1);
  /** @type {Visit} */
  const rep = { s: c.season, ...(c.grp ? groupSpot(c, p) : { spot: projectedSpot(c.ath, roster), of: roster.length + 1 }), upgraded: false,
    offered: false };
  r.interest[pid] = clamp((r.interest[pid] || 0) + 12, 0, 100);
  c.ath.morale = clamp(c.ath.morale + 0.03, 0, 1);
  visitOffer(c, p, m, rng, rep);
  r.visits[pid] = rep;
  const lines = [c.grp ? `${groupCard(c, p)?.line ?? ''}.` : `${PHILOSOPHY[p.phil].label} training.`, `${/^[AEIOU]/.test(CULTURE[p.culture].label) ? 'An' : 'A'} ${CULTURE[p.culture].label.toLowerCase()} team.`,
    `You'd be #${rep.spot} of ${rep.of}.`];
  const now = scholLabel(lookup(r.offers, pid)?.schol).toLowerCase();
  if (rep.upgraded) lines.push(`They improved the offer to ${now}.`);
  if (rep.offered) lines.push(`They offered ${now}.`);
  post(c, { kind: 'visit', pid, title: `Official visit: ${p.name}`, text: lines.join(' '), read: true });
  rep.lines = lines;
  return rep;
}

/**
 * A visit can improve an offer, or bring one.
 * @param {Career} c @param {Program} p @param {number} m how far you are over what they want @param {RNG} rng
 *   @param {Visit} rep
 */
export function visitOffer(c, p, m, rng, rep) {
  const r = c.recruit, o = lookup(r.offers, p.id);
  if (o && o.schol !== 'full' && o.schol !== 'need' && m + rng.range(0, 5) >= (o.schol === 'none' ? 4 : 10)) {
    o.schol = o.schol === 'none' ? 'partial' : 'full';
    rep.upgraded = true;
  } else if (!o && m >= 0 && hasNeed(c, p, 'visit')) {
    r.offers[p.id] = { schol: scholFor(p, schol(m)), s: c.season, year: c.year };
    rep.offered = true;
  }
}

/** @param {Career} c @param {string} pid */
export function commit(c, pid) {
  const r = ensureRecruit(c), p = programById(pid);
  if (!p || !lookup(r.offers, pid) || r.signed) return false;
  r.committed = pid;
  post(c, { kind: 'commit', pid, title: `Committed to ${p.name}`, text: 'Verbal commitment given.', read: true });
  return true;
}

/** @param {Career} c */
export function decommit(c) {
  const r = ensureRecruit(c);
  const pid = r.committed;
  if (!pid || r.signed) return false;
  r.committed = null;
  delete r.offers[pid];
  r.interest[pid] = Math.max(0, (r.interest[pid] || 0) - 40);
  post(c, { kind: 'news', pid, title: `Decommitted from ${programById(pid)?.name}`, text: 'The offer is gone.',
    read: true });
  return true;
}

/**
 * Everything you could sign on signing day, best first. Walk-on tryouts at the smallest programs
 * are always there for anyone short of offers.
 * @param {Career} c
 */
export function signingOptions(c) {
  const r = ensureRecruit(c);
  /** @type {{ pid: string, schol: import('./career.js').Schol, walkOn: boolean }[]} */
  const opts = Object.entries(r.offers).filter(([pid]) => programById(pid))
    .map(([pid, o]) => ({ pid, schol: o.schol, walkOn: false }));
  if (opts.length < 3) {
    const small = radar(c).sort((a, b) => prestigeOf(a, c.sex) - prestigeOf(b, c.sex))
      .filter((p) => !lookup(r.offers, p.id));
    for (const p of small.slice(0, 3 - opts.length)) opts.push({ pid: p.id, schol: 'none', walkOn: true });
  }
  /** @param {string} pid */
  const pres = (pid) => { const p = programById(pid); return p ? prestigeOf(p, c.sex) : 0; };
  return opts.sort((a, b) => +(b.pid === r.committed) - +(a.pid === r.committed) || +a.walkOn - +b.walkOn
    || SCHOL_RANK[b.schol] - SCHOL_RANK[a.schol] || pres(b.pid) - pres(a.pid));
}

const DEPTH = ['Top five', 'Top seven', 'Outside the seven', 'Deep roster'];
/** @param {number} spot */
const depthWord = (spot) => DEPTH[[5, 7, 10].filter((x) => spot > x).length];
/**
 * The card the UI shows for a program: what you know and what a visit reveals.
 * @param {Career} c
 * @param {string} pid
 * @param {{ season?: number, visited?: Visit | null }} [o]
 */
export function programCard(c, pid, { season = c.season + 1, visited = null } = {}) {
  const p = adjusted(/** @type {Program} */ (programById(pid)), c.schools, c.sex); // as it is in this save
  const r = ensureRecruit(c);
  const v = visited ?? lookup(r.visits, pid) ?? null;
  const roster = programRoster(c.seed, p, c.sex, season), tf = groupCard(c, p); // (tf: a career in another event group)
  const spot = tf ? groupSpot(c, p).spot : projectedSpot(c.ath, roster);
  // ranked within its own division, in the season you'd run there
  const str = seasonStrengths(c.seed, season, c.sex, c.schools);
  const mine = str[pid], ahead = programsFor(c.sex, divOf(p)).filter((x) => x.id !== pid && str[x.id] > mine);
  return {
    p, team: programTeam(p, c.sex), prestige: prestigeOf(p, c.sex), conf: conferenceOf(p),
    rank: mine === undefined ? 0 : ahead.length + 1, div: DIVISIONS[divOf(p)], attrs: schoolAttrs(p),
    dist: distanceFromHome(c.region, p), phil: PHILOSOPHY[p.phil], culture: CULTURE[p.culture],
    offer: lookup(r.offers, pid) ?? null, interest: Math.round(r.interest[pid] || 0), visit: v,
    knows: (/** @type {import('../data/visitScenes.js').Know} */ k) => !!v && (!v.know || v.know.includes(k)),
    spot, of: tf ? groupSpot(c, p).of : roster.length + 1, roster: v && (!v.know || v.know.includes('rank')) ? roster : null, tf, home: courseById(p.home), depth: depthWord(spot),
  };
}

/**
 * A school's attributes, in words, for the cards where schools are compared.
 * @param {Program} p
 */
export function schoolAttrs(p) {
  return { academics: `${gradeLabel(p.acad)} (${p.acad})`, life: `${gradeLabel(p.life)} (${p.life})`,
    facilities: facilitiesLabel(p.facilities), climate: climateOf(p), aid: DIVISIONS[divOf(p)].aid };
}

// --- the transfer portal -------------------------------------------------------------
/** @type {Record<string, Scale>} */
const COLLEGE_PTS = {
  nationals: steps([[10, 6], [40, 3.5], [ALL, 2]]), regional: steps([[10, 2.5], [25, 1]]),
  conf: steps([[3, 2], [10, 0.8]]),
  invite: steps([[20, 1.5]]), prenats: steps([[20, 1.5]]),
};
// track: an NCAA final (top eight is All-American), the First Round, a conference title
/** @type {Record<string, Scale>} */
const COLLEGE_TRACK_PTS = {
  tncaa: steps([[8, 4], [ALL, 2]]), tregional: steps([[12, 1]]), tconf: steps([[3, 1]]),
  incaa: steps([[8, 3], [ALL, 1.5]]), iconf: steps([[3, 0.75]]),
};
/** Results from the last three college seasons. @param {Career} c */
function collegeBonus(c) {
  let s = 0;
  for (const h of c.history) {
    const f = h.relay ? undefined : lookup(h.track ? COLLEGE_TRACK_PTS : COLLEGE_PTS, h.key);
    if (h.tier === 'college' && h.place && f && h.s >= c.season - 2 && h.s > (c.juco ?? 0)) s += f(h.place);
  }
  return Math.min(10, s);
}

/**
 * The programs that want you in the transfer portal, best first (six at most; from a junior college, more).
 * @param {Career} c @param {number} [season] the season you'd come for
 * @returns {{ pid: string, schol: import('./career.js').Schol, walkOn?: boolean }[]}
 */
export function portalOffers(c, season = c.season) {
  const juco = isJuco(programById(c.prog)), s = c.grp ? tfScore(c) : Math.round(ovr(c.ath.a) + (juco ? jucoBonus(c) : collegeBonus(c)));
  const all = radar(c, `:portal${season}`).sort(byPrestige(c)).flatMap((p) => {
    const m = s - (69 + (prestigeOf(p, c.sex) - 75) * 0.3 - 3);
    if (p.id === c.prog || !hasNeed(c, p, 'portal' + season) || m < 0) return [];
    return [{ pid: p.id, schol: scholFor(p, schol(m, 6, 2)) }];
  });
  const six = all.slice(0, 6), best = (/** @type {{ pid: string }} */ o) => prestigeOf(/** @type {Program} */ (programById(o.pid)), c.sex) >= BEST_TEAMS;
  if (!juco) return six;
  // the more of them the higher you finished: half the best teams, half the ones that pay most (of
  // the very best, only those any transfer as good would hear from)
  const n = JUCO_CALLS(jucoPlaceAt(c, ['nationals'])), top = all.slice(0, Math.ceil(n / 2));
  const paid = all.slice(top.length).filter((o) => six.includes(o) || !best(o)).sort((a, b) => SCHOL_RANK[b.schol] - SCHOL_RANK[a.schol]).slice(0, n - top.length);
  return all.filter((o) => top.includes(o) || paid.includes(o));
}

// --- junior college ------------------------------------------------------------------
/** What a place at nationals (the state meet in California) is worth to a four-year coach. */
const JUCO_NATS = /** @type {[number, number][]} */ ([[1, 8], [5, 6.5], [15, 5], [40, 3], [998, 1.5]]);
/** How many of them call, by that place (the last: never there). */
const JUCO_CALLS = steps([[1, 10], [5, 9], [15, 8], [40, 6], [998, 5], [ALL, 4]]);
/** The best place at any of these meets, 999 if there's none. @param {Career} c @param {string[]} keys */
const jucoPlaceAt = (c, keys) => Math.min(999, ...c.history.filter((h) => h.tier === 'college' && !h.relay && keys.includes(h.key) && h.place).map((h) => Number(h.place)));
/** The very best teams: this prestige and up. */
const BEST_TEAMS = 85;
/** @param {Career} c */
function jucoBonus(c) {
  const at = (/** @type {string[]} */ keys, /** @type {[number, number][]} */ s) => steps([...s, [ALL, 0]])(jucoPlaceAt(c, keys));
  return at(['nationals'], JUCO_NATS) + at(['conf', 'regional'], [[3, 1], [10, 0.5]]) + at(['tncaa', 'incaa'], [[1, 3], [8, 2], [998, 1]]);
}
/** The four-year coaches who write once nationals are run: the ones who'd take you next season. @param {Career} c @returns {string | null} */
export function jucoLetters(c) {
  const list = portalOffers(c, c.season + 1).flatMap((o) => programById(o.pid)?.name ?? []), n = list.length;
  if (!n) return null;
  return n > 3 ? `${n} four-year coaches wrote, ${list.slice(0, 2).join(' and ')} among them.` : `${n === 1 ? 'A four-year coach' : `${['', '', 'Two', 'Three'][n]} four-year coaches`} wrote: ${stop(list.join(', '))}`;
}
/** After two seasons at a junior college: the offers, and somewhere to walk on for a runner short of them. @param {Career} c */
export function moveOn(c) {
  const opts = portalOffers(c);
  if (opts.length < 3) {
    const small = radar(c, `:portal${c.season}`).sort((a, b) => prestigeOf(a, c.sex) - prestigeOf(b, c.sex)).filter((p) => !opts.some((o) => o.pid === p.id));
    for (const p of small.slice(0, 3 - opts.length)) opts.push({ pid: p.id, schol: scholFor(p, 'none'), walkOn: true });
  }
  return opts;
}
/** What a junior college would give you: they take everyone, and the good ones pay for a runner they need. @param {Career} c @param {Program} p
 * @returns {{ pid: string, schol: import('./career.js').Schol, walkOn: boolean, juco: true }} */
export const jucoPlace = (c, p) => ({ pid: p.id, schol: scholFor(p, schol(recruitScore(c) - wantScore(c, p) + 2)), walkOn: false, juco: true });
/**
 * The junior colleges on signing day: the three nearest home, and up to three good ones with money for you. They always have a place.
 * @param {Career} c
 */
export function jucoOptions(c) {
  const all = programsFor(c.sex, 'juco'), draw = (/** @type {Program} */ p) => hashStr(`${c.seed}:juco:${p.id}`);
  const far = (/** @type {Program} */ p) => (c.state && p.state === c.state ? 0 : { close: 1, drive: 2, far: 3 }[distanceFromHome(c.region, p).k] ?? 3);
  const near = [...all].sort((a, b) => far(a) - far(b) || draw(a) - draw(b)).slice(0, 3);
  const pay = [...all].sort(byPrestige(c)).filter((p) => !near.includes(p) && ['full', 'partial'].includes(jucoPlace(c, p).schol) && hasNeed(c, p, 'juco')).slice(0, 3);
  return [...near, ...pay].map((p) => jucoPlace(c, p));
}

// --- writing to colleges ---------------------------------------------------------------
/** How many colleges a runner can write to, as a junior and a senior together. */
export const WRITES = 10;
/** @param {Career} c the colleges written to, in order */
export const wroteTo = (c) => Object.keys(ensureRecruit(c).wrote ?? {});
/** @param {Career} c */
export function canWrite(c) { const r = ensureRecruit(c); return c.tier === 'hs' && c.year >= 3 && !r.signed && !r.committed && wroteTo(c).length < WRITES; }
/**
 * A letter to a college: its coach looks at you from now on, whether or not they would have, and answers. It never makes the offer.
 * @param {Career} c @param {string} pid @returns {string | null} the answer
 */
export function writeTo(c, pid) {
  const r = ensureRecruit(c), p = programById(pid);
  if (!p || isJuco(p) || !hasTeam(p, c.sex) || !canWrite(c) || r.wrote?.[pid]) return null;
  const tgt = interestTarget(c, p, recruitScore(c)), cur = r.interest[pid] || 0, m = recruitScore(c) - wantScore(c, p);
  (r.wrote ??= {})[pid] = c.season;
  if (tgt) r.interest[pid] = +Math.max(cur, Math.min(tgt, cur + 18)).toFixed(2);
  let say = "You'd have to run a good deal faster first. Keep me posted.";
  if (lookup(r.offers, pid)) say = 'The offer stands.';
  else if (tgt && !hasNeed(c, p)) say = "You could run here, but we have few places in your class. We'll keep an eye on you.";
  else if (m >= 4) say = "You're the kind of runner we look for. We'll follow your season.";
  else if (m >= -4) say = "You're close to what we look for. Show us a fast race.";
  if (tgt) r.letters[pid] = true;
  post(c, { kind: 'letter', pid, title: `${p.name} answered`, text: `${coachSays(c, p)}: "${say}"` });
  return say;
}
