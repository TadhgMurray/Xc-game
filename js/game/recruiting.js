// Recruiting for career mode: college coaches watch your high school results,
// write, offer, host official visits, and you commit and sign. Later, the
// transfer portal between college seasons.

import { RNG, clamp, hashStr, fmtTime, ordinal } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { courseById, eventName } from '../data/courses.js';
import { programsFor, prestigeOf, isLocal, programById, programTeam, conferenceOf, PHILOSOPHY, CULTURE, distanceFromHome, scholLabel, scholFor, programRoster, projectedSpot, seasonStrengths, nationalRank, coachOf } from './programs.js';

export const VISITS = 5;
const SCHOL_RANK = { full: 3, need: 2.5, partial: 2, none: 1 };

// how much slower a course runs than a flat, fast one (measured from simulated fields)
const COURSE_FACTOR = { vcp: 1.025, mtsac: 1.045, franklin: 1.033, holmdel: 1.035, balboa: 1.0, glendoveer: 1.12, lavern: 1.0, zimmer: 1.0 };

export function ensureRecruit(c) {
  const r = (c.recruit && typeof c.recruit === 'object') ? c.recruit : (c.recruit = {});
  for (const k of ['interest', 'offers', 'visits', 'letters']) if (!r[k] || typeof r[k] !== 'object') r[k] = {};
  if (!Array.isArray(r.inbox)) r.inbox = [];
  if (r.visitsLeft == null) r.visitsLeft = VISITS;
  if (r.committed === undefined) r.committed = null;
  if (r.seq == null) r.seq = 0;
  return r;
}

function msg(c, m) {
  const r = ensureRecruit(c);
  const e = { id: ++r.seq, s: c.season, w: c.sched?.[c.wi]?.week ?? 0, read: false, kind: 'letter', pid: null, ...m };
  r.inbox.unshift(e);
  r.inbox = r.inbox.slice(0, 80);
  return e;
}
export const unread = (c) => ensureRecruit(c).inbox.filter((m) => !m.read).length;
export function markRead(c) { for (const m of ensureRecruit(c).inbox) m.read = true; }

// --- what coaches look at ----------------------------------------------------------
// The best course-adjusted 5K from high school races (sophomore year on counts most).
export function best5k(c) {
  let best = null;
  for (const h of c.history) {
    if (h.tier !== 'hs' || !h.time || !h.dist || h.track) continue;
    const t = (h.time * 5000) / h.dist / (COURSE_FACTOR[h.course] ?? 1.03);
    if (!best || t < best.time) best = { time: t, raw: h.time, meet: h.meet, course: h.course, s: h.s };
  }
  return best;
}

const MEET_PTS = {
  nationals: (p) => (p <= 3 ? 8 : p <= 10 ? 5 : p <= 25 ? 3 : 1.5),
  regional: (p) => (p <= 3 ? 5 : p <= 10 ? 3 : p <= 25 ? 1.5 : 0),
  state: (p) => (p <= 3 ? 4 : p <= 10 ? 2 : p <= 25 ? 1 : 0),
  big: (p) => (p <= 5 ? 3 : p <= 15 ? 1.5 : p <= 30 ? 0.5 : 0),
  conf: (p) => (p === 1 ? 1 : 0),
  invite: (p) => (p === 1 ? 0.75 : 0),
};
// the spring track season: each event raced at a meet counts on its own
const TRACK_PTS = {
  tnats: MEET_PTS.nationals,
  tstate: (p) => (p <= 3 ? 3.5 : p <= 8 ? 1.5 : 0.5),
  tsect: (p) => (p <= 2 ? 0.75 : 0),
  trelays: (p) => (p <= 3 ? 2 : p <= 8 ? 1 : 0),
  tarcadia: (p) => (p <= 3 ? 2 : p <= 8 ? 1 : 0),
  tconf: (p) => (p === 1 ? 0.5 : 0),
  // the winter indoor season (see indoor.js)
  inbni: MEET_PTS.nationals,
  istate: (p) => (p <= 3 ? 3 : p <= 8 ? 1.25 : 0.5),
  imillrose: (p) => (p <= 3 ? 2 : p <= 8 ? 1 : 0),
  iconf: (p) => (p === 1 ? 0.5 : 0),
};
const ptsFor = (h) => (h.relay ? null : h.track ? TRACK_PTS[h.key] : MEET_PTS[h.key]);
const YEAR_W = { 1: 0.25, 2: 0.5, 3: 0.85, 4: 1 };

function resultsBonus(c) {
  let s = 0;
  for (const h of c.history) if (h.tier === 'hs' && h.place && ptsFor(h)) s += ptsFor(h)(h.place) * (YEAR_W[h.year] ?? 1);
  return Math.min(12, s);
}
function timeBonus(c) {
  const b = best5k(c); if (!b) return 0;
  const k = c.sex === 'F' ? 1.125 : 1;
  const steps = [[905, 4], [930, 3], [955, 2], [985, 1], [1020, 0.5]];
  for (const [t, p] of steps) if (b.time <= t * k) return p;
  return 0;
}

// High school track PRs: a fast 800, 1600 or 3200 (or mile, two mile, 5000 or 2000 m
// steeple at nationals) counts like a fast cross country 5K.
const TRACK_STEPS = {
  M: { 800: [[112, 4], [115, 3], [118, 2], [122, 1], [127, 0.5]], 1600: [[252, 4], [260, 3], [268, 2], [278, 1], [292, 0.5]], 1609: [[253.5, 4], [261.5, 3], [269.5, 2], [279.5, 1], [293.5, 0.5]], 3200: [[548, 4], [566, 3], [584, 2], [606, 1], [636, 0.5]], 3219: [[551, 4], [569, 3], [587, 2], [610, 1], [640, 0.5]], 5000: [[868, 4], [895, 3], [925, 2], [960, 1], [1000, 0.5]], 2001: [[350, 4], [362, 3], [375, 2], [390, 1], [410, 0.5]] },
  F: { 800: [[128, 4], [132, 3], [136, 2], [141, 1], [147, 0.5]], 1600: [[292, 4], [302, 3], [312, 2], [324, 1], [340, 0.5]], 1609: [[293.5, 4], [303.5, 3], [313.5, 2], [325.5, 1], [341.5, 0.5]], 3200: [[630, 4], [652, 3], [674, 2], [700, 1], [735, 0.5]], 3219: [[634, 4], [656, 3], [678, 2], [704, 1], [739, 0.5]], 5000: [[990, 4], [1025, 3], [1060, 2], [1100, 1], [1150, 0.5]], 2001: [[400, 4], [415, 3], [430, 2], [450, 1], [475, 0.5]] },
};
// indoors: the mile and two mile are a little longer, and a 200 m track a little slower;
// the 1000 is about 1.31 times an 800, and slower again indoors
for (const s of Object.values(TRACK_STEPS)) { s[1609] = s[1600].map(([t, p]) => [Math.round(t * 1.016), p]); s[3219] = s[3200].map(([t, p]) => [Math.round(t * 1.016), p]); s[1000] = s[800].map(([t, p]) => [Math.round(t * 1.33), p]); }
export function trackPRs(c) {
  return Object.entries(c.track?.prs || {}).filter(([, v]) => v && v.tier === 'hs' && v.time).map(([ev, v]) => ({ ev: +ev, ...v })).sort((a, b) => a.ev - b.ev);
}
function trackPts(c, pr) { for (const [t, p] of TRACK_STEPS[c.sex === 'F' ? 'F' : 'M'][pr.ev] || []) if (pr.time <= t) return p; return 0; }
// the track PR coaches like best, with what it's worth to them
export function bestTrack(c) {
  return trackPRs(c).map((pr) => ({ ...pr, pts: trackPts(c, pr) })).sort((a, b) => b.pts - a.pts || a.ev - b.ev)[0] || null;
}
function trackBonus(c) { return bestTrack(c)?.pts || 0; }

// Your stock as a recruit: ability (what coaches see on film) plus results and times.
export function recruitScore(c) {
  return Math.round(ovr(c.ath.a) + resultsBonus(c) + Math.max(timeBonus(c), trackBonus(c)));
}
export function recruitStars(s) { return s >= 88 ? 5 : s >= 77 ? 4 : s >= 66 ? 3 : s >= 55 ? 2 : 1; }

// the score a programme needs to see before it recruits you
// (each programme recruits for its own men's or women's team; schools close to home have a small edge)
export const wantScore = (c, p) => prestigeOf(p, c.sex) - 10 - (isLocal(c.region, p.region) ? 2 : 0);
// not every programme has a spot for your class
const hasNeed = (c, p, salt = 'class') => hashStr(`${c.seed}:${p.id}:${salt}`) % 100 < 55;
// how many offers a recruit collects: the best get more, and from the best programmes first
const offerCap = (s) => Math.round(6 + Math.max(0, s - 60) / 2);

function interestTarget(c, p, s) {
  const m = s - wantScore(c, p);
  if (m < -4) return 0;
  const t = clamp(38 + m * 5.5, 0, 100);
  return hasNeed(c, p) ? t : Math.min(t, 45);
}

function schol(m) { return m >= 9 ? 'full' : m >= 4 ? 'partial' : 'none'; }

function notable(h) {
  if (h?.track) return !!h.place && (h.key === 'tnats' || h.key === 'inbni' || ((h.key === 'tstate' || h.key === 'istate') && h.place <= 6) || ((h.key === 'trelays' || h.key === 'tarcadia' || h.key === 'imillrose') && h.place <= 5));
  return h && h.place && ((h.key === 'nationals') || (h.key === 'regional' && h.place <= 15) || (h.key === 'state' && h.place <= 10) || (h.key === 'big' && h.place <= 10));
}

function pitch(c, entry) {
  if (notable(entry)) return entry.track ? `We saw your ${fmtTime(entry.time, 2)} ${eventName(entry.event)} at the ${entry.meet} (${ordinal(entry.place)}). That's the kind of racer we want.` : `We saw your ${ordinal(entry.place)} at the ${entry.meet}. That's the kind of racer we want.`;
  const hs = c.history.filter((h) => h.tier === 'hs' && h.place && ptsFor(h));
  const best = hs.sort((a, b) => ptsFor(b)(b.place) - ptsFor(a)(a.place))[0];
  if (best && ptsFor(best)(best.place) >= 1) return best.track ? `Your ${ordinal(best.place)} in the ${eventName(best.event)} at the ${best.meet} caught our eye.` : `Your ${ordinal(best.place)} at the ${best.meet} caught our eye.`;
  const tr = bestTrack(c);
  if (tr && tr.pts >= Math.max(1, timeBonus(c))) return `That ${fmtTime(tr.time, 2)} ${eventName(tr.ev)} caught our eye. There's more in there.`;
  const b = best5k(c);
  if (b) return `We like your ${fmtTime(b.raw, 0)} at ${courseById(b.course).name}. There's more in there.`;
  return 'We think you have a lot of room to grow.';
}

function coachSays(c, p) { return `Coach ${coachOf(c, p).split(' ').slice(1).join(' ')}`; }

// Called once a week in high school (sophomore year on). Returns news lines.
export function recruitWeek(c, entry = null) {
  if (c.tier !== 'hs' || c.year < 2) return [];
  const r = ensureRecruit(c);
  if (r.signed) return [];
  const s = recruitScore(c);
  const news = [];
  const rate = (c.year === 2 ? 0.1 : c.year === 3 ? 0.22 : 0.32) * (notable(entry) ? 2 : 1);
  const fresh = [];
  for (const p of programsFor(c.sex)) {
    const tgt = interestTarget(c, p, s);
    // sophomores only hear from programmes that are well below their level
    if (c.year === 2 && s - wantScore(c, p) < 5) continue;
    const cur = r.interest[p.id] || 0;
    r.interest[p.id] = clamp(cur + (tgt - cur) * Math.min(1, rate), 0, 100);
    if (!r.letters[p.id] && r.interest[p.id] >= 25 && !r.committed) { r.letters[p.id] = true; fresh.push(p); }
  }
  fresh.sort((a, b) => prestigeOf(b, c.sex) - prestigeOf(a, c.sex));
  const say = pitch(c, entry);
  for (const p of fresh.slice(0, 3)) {
    msg(c, { kind: 'letter', pid: p.id, title: `${p.name} is interested`, text: `${coachSays(c, p)} sent a recruiting questionnaire: "${say}"` });
    news.push(`${p.name} sent you a recruiting letter.`);
  }
  if (fresh.length > 3) {
    const rest = fresh.slice(3).map((p) => p.name);
    msg(c, { kind: 'letter', title: `${rest.length} more programmes wrote`, text: `Letters from ${rest.join(', ')}.` });
    news.push(`${rest.length} more programmes sent letters.`);
  }
  // a phone call before a big meet: someone is coming to watch
  const e = c.sched[c.wi + 1];
  if (c.year >= 3 && e?.type === 'meet' && (e.meet.champ || e.meet.big) && !r.committed) {
    const watching = programsFor(c.sex).filter((p) => (r.interest[p.id] || 0) >= 45 && !r.offers[p.id]).sort((a, b) => prestigeOf(b, c.sex) - prestigeOf(a, c.sex));
    if (watching.length) {
      const p = watching[0];
      msg(c, { kind: 'call', pid: p.id, title: `${p.name} will be watching`, text: `${coachSays(c, p)} called. They'll be at the ${e.meet.name} next week to see you race.` });
      news.push(`The ${p.name} coach will be watching at the ${e.meet.name}.`);
    }
  }
  if (c.year === 4 && !r.committed) news.push(...makeOffers(c, s, 62));
  if (c.year === 4 && c.sched[c.wi]?.week === 6) news.push(...rivalCommits(c));
  return news;
}

function makeOffers(c, s, threshold, { late = false } = {}) {
  const r = ensureRecruit(c);
  const out = [];
  for (const p of programsFor(c.sex).sort((a, b) => prestigeOf(b, c.sex) - prestigeOf(a, c.sex))) {
    if (r.offers[p.id] || !hasNeed(c, p)) continue;
    if ((r.interest[p.id] || 0) < threshold) continue;
    // once a recruit has plenty of offers, only programmes better than all of them still offer
    const have = Object.keys(r.offers).map((id) => programById(id)).filter(Boolean);
    if (have.length >= offerCap(s) && have.some((q) => prestigeOf(q, c.sex) >= prestigeOf(p, c.sex))) continue;
    const kind = scholFor(p, schol(s - wantScore(c, p)));
    r.offers[p.id] = { schol: kind, s: c.season, year: c.year, late };
    const tr = bestTrack(c);
    const tl = tr && tr.pts >= 1 ? ` "We want that ${fmtTime(tr.time, 2)} ${eventName(tr.ev)} on our track team too."` : '';
    msg(c, { kind: 'offer', pid: p.id, title: `Offer: ${p.name}`, text: `${coachSays(c, p)} offered you a place: ${scholLabel(kind).toLowerCase()}. ${PHILOSOPHY[p.phil].label} programme in the ${conferenceOf(p).name}.${tl}` });
    out.push(`${p.name} offered you: ${scholLabel(kind).toLowerCase()}.`);
  }
  return out;
}

// End of junior year: the first offers, for runners who are clearly good enough.
export function earlyOffers(c) {
  if (c.tier !== 'hs') return [];
  const r = ensureRecruit(c);
  if (r.committed) return [];
  const news = makeOffers(c, recruitScore(c), 70);
  if (!news.length && Object.keys(r.letters).length) news.push('No offers yet. Coaches want to see your senior season.');
  return news;
}

// Signing day (end of senior year): late offers, and walk-on spots for everyone.
export function signingDay(c) {
  const r = ensureRecruit(c);
  if (r.signingDone) return [];
  r.signingDone = true;
  const s = recruitScore(c);
  // saves from before recruiting existed have no interest yet: coaches catch up at once
  for (const p of programsFor(c.sex)) r.interest[p.id] = Math.max(r.interest[p.id] || 0, interestTarget(c, p, s));
  const news = r.committed ? [] : makeOffers(c, s, 48, { late: true });
  if (r.committed && !r.offers[r.committed]) { const q = programById(r.committed); r.offers[r.committed] = { schol: scholFor(q, schol(s - wantScore(c, q))), s: c.season, year: c.year }; }
  rivalCommits(c);
  return news;
}

export function rivalCommits(c) {
  const r = ensureRecruit(c);
  const out = [];
  for (const rv of c.rivals || []) {
    if (rv.commit) continue;
    const sc = ovr(rv.ath.a) + 8;
    const all = programsFor(c.sex);
    const ok = all.filter((p) => prestigeOf(p, c.sex) - 10 <= sc && p.id !== r.committed);
    const rng = new RNG(hashStr(rv.ath.id + ':' + c.seed));
    const pool = ok.sort((a, b) => prestigeOf(b, c.sex) - prestigeOf(a, c.sex)).slice(0, 4);
    const p = pool.length ? rng.pick(pool) : all[rng.int(0, all.length - 1)];
    rv.commit = p.id;
    msg(c, { kind: 'news', pid: p.id, title: 'Rival commits', text: `Your rival ${fullName(rv.ath)} has committed to ${p.name}.` });
    out.push(`Your rival ${fullName(rv.ath)} committed to ${p.name}.`);
  }
  return out;
}

// --- visits, commitment ------------------------------------------------------------
export function canVisit(c, pid) {
  const r = ensureRecruit(c);
  if (c.tier !== 'hs' || r.signed || r.visitsLeft <= 0 || r.visits[pid]) return false;
  if (c.year < 4) return false;
  return !!r.offers[pid] || (r.interest[pid] || 0) >= 50;
}

export function takeVisit(c, pid) {
  const r = ensureRecruit(c);
  const p = programById(pid);
  if (!p || !canVisit(c, pid)) return null;
  r.visitsLeft--;
  const rng = new RNG(hashStr(`${c.seed}:visit:${pid}`));
  const s = recruitScore(c);
  const m = s - wantScore(c, p);
  const roster = programRoster(c.seed, p, c.sex, c.season + 1);
  const rep = { s: c.season, spot: projectedSpot(c.ath, roster), of: roster.length + 1, upgraded: false, offered: false };
  r.interest[pid] = clamp((r.interest[pid] || 0) + 12, 0, 100);
  c.ath.morale = clamp((c.ath.morale ?? 0.6) + 0.03, 0, 1);
  const o = r.offers[pid];
  if (o && o.schol !== 'full' && o.schol !== 'need' && m + rng.range(0, 5) >= (o.schol === 'none' ? 4 : 10)) { o.schol = o.schol === 'none' ? 'partial' : 'full'; rep.upgraded = true; }
  else if (!o && m >= 0 && hasNeed(c, p, 'visit')) { r.offers[pid] = { schol: scholFor(programById(pid), schol(m)), s: c.season, year: c.year }; rep.offered = true; }
  r.visits[pid] = rep;
  const ph = PHILOSOPHY[p.phil], cu = CULTURE[p.culture];
  const lines = [
    `${coachSays(c, p)} walked you through a week of training: ${ph.label.toLowerCase()}.`,
    `The team felt ${cu.label.toLowerCase()}. ${cu.sub}`,
    `You'd be about #${rep.spot} of ${rep.of} on the roster next year.`,
  ];
  if (rep.upgraded) lines.push(`Before you left, the coach improved the offer: ${scholLabel(r.offers[pid].schol).toLowerCase()}.`);
  if (rep.offered) lines.push(`They offered you on the spot: ${scholLabel(r.offers[pid].schol).toLowerCase()}.`);
  msg(c, { kind: 'visit', pid, title: `Official visit: ${p.name}`, text: lines.join(' '), read: true });
  rep.lines = lines;
  return rep;
}

export function commit(c, pid) {
  const r = ensureRecruit(c);
  if (!r.offers[pid] || r.signed) return false;
  r.committed = pid;
  const p = programById(pid);
  msg(c, { kind: 'commit', pid, title: `Committed to ${p.name}`, text: `You gave ${coachSays(c, p)} your verbal commitment. Other coaches will back off. You can still change your mind before signing day, but it burns a bridge.`, read: true });
  return true;
}

export function decommit(c) {
  const r = ensureRecruit(c);
  const pid = r.committed; if (!pid || r.signed) return false;
  const p = programById(pid);
  r.committed = null;
  delete r.offers[pid];
  r.interest[pid] = Math.max(0, (r.interest[pid] || 0) - 40);
  msg(c, { kind: 'news', pid, title: `Decommitted from ${p.name}`, text: `${coachSays(c, p)} wasn't happy. The offer is off the table.`, read: true });
  return true;
}

// Everything you could sign on signing day, best first. Walk-on tryouts at the
// smallest programmes are always there for anyone short of offers.
export function signingOptions(c) {
  const r = ensureRecruit(c);
  const opts = Object.entries(r.offers).map(([pid, o]) => ({ pid, schol: o.schol, walkOn: false })).filter((o) => programById(o.pid));
  if (opts.length < 3) {
    const small = programsFor(c.sex).sort((a, b) => prestigeOf(a, c.sex) - prestigeOf(b, c.sex)).filter((p) => !r.offers[p.id]).slice(0, 3 - opts.length);
    for (const p of small) opts.push({ pid: p.id, schol: 'none', walkOn: true });
  }
  return opts.sort((a, b) => (b.pid === r.committed) - (a.pid === r.committed) || a.walkOn - b.walkOn || SCHOL_RANK[b.schol] - SCHOL_RANK[a.schol] || prestigeOf(programById(b.pid), c.sex) - prestigeOf(programById(a.pid), c.sex));
}

// The card the UI shows for a programme: what you know and what a visit reveals.
export function programCard(c, pid, { season = c.season + 1, visited = null } = {}) {
  const p = programById(pid);
  const r = ensureRecruit(c);
  const v = visited ?? r.visits[pid] ?? null;
  const str = seasonStrengths(c.seed, c.season, c.sex);
  const roster = programRoster(c.seed, p, c.sex, season);
  const spot = projectedSpot(c.ath, roster);
  return {
    p, team: programTeam(p, c.sex), prestige: prestigeOf(p, c.sex), conf: conferenceOf(p), rank: nationalRank(str, pid),
    dist: distanceFromHome(c.region, p), phil: PHILOSOPHY[p.phil], culture: CULTURE[p.culture],
    offer: r.offers[pid] || null, interest: Math.round(r.interest[pid] || 0), visit: v,
    spot, of: roster.length + 1, roster: v ? roster : null, home: courseById(p.home),
    depth: spot <= 5 ? 'Likely a top-five scorer' : spot <= 7 ? 'In the mix for the top seven' : spot <= 10 ? 'Probably outside the top seven at first' : 'A deep roster. A redshirt year is likely',
  };
}

// --- the transfer portal -------------------------------------------------------------
function collegeBonus(c) {
  let s = 0;
  const pts = {
    nationals: (p) => (p <= 10 ? 6 : p <= 40 ? 3.5 : 2), regional: (p) => (p <= 10 ? 2.5 : p <= 25 ? 1 : 0),
    conf: (p) => (p <= 3 ? 2 : p <= 10 ? 0.8 : 0), invite: (p) => (p <= 20 ? 1.5 : 0), prenats: (p) => (p <= 20 ? 1.5 : 0),
  };
  // track: an NCAA final (top eight is All-American), the First Round, a conference title
  const tpts = { tncaa: (p) => (p <= 8 ? 4 : 2), tregional: (p) => (p <= 12 ? 1 : 0), tconf: (p) => (p <= 3 ? 1 : 0), incaa: (p) => (p <= 8 ? 3 : 1.5), iconf: (p) => (p <= 3 ? 0.75 : 0) };
  for (const h of c.history) {
    const f = h.relay ? null : h.track ? tpts[h.key] : pts[h.key];
    if (h.tier === 'college' && h.place && f && h.s >= c.season - 2) s += f(h.place);
  }
  return Math.min(10, s);
}
export const transferScore = (c) => Math.round(ovr(c.ath.a) + collegeBonus(c));
const transferWant = (p, sex) => 69 + (prestigeOf(p, sex) - 75) * 0.3 - 3;

export function portalOffers(c) {
  const s = transferScore(c);
  const out = [];
  for (const p of programsFor(c.sex).sort((a, b) => prestigeOf(b, c.sex) - prestigeOf(a, c.sex))) {
    if (p.id === c.prog || !hasNeed(c, p, 'portal' + c.season)) continue;
    const m = s - transferWant(p, c.sex);
    if (m < 0) continue;
    out.push({ pid: p.id, schol: scholFor(p, m >= 6 ? 'full' : m >= 2 ? 'partial' : 'none') });
  }
  return out.slice(0, 6);
}
