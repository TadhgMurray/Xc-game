// Recruiting for career mode: college coaches watch your high school results,
// write, offer, host official visits, and you commit and sign. Later, the
// transfer portal between college seasons.

import { RNG, clamp, hashStr, fmtTime, ordinal } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { courseById } from '../data/courses.js';
import { PROGRAMS, programById, programTeam, conferenceOf, PHILOSOPHY, CULTURE, distanceFromHome, scholLabel, programRoster, projectedSpot, seasonStrengths, nationalRank } from './programs.js';

export const VISITS = 5;
const SCHOL_RANK = { full: 3, partial: 2, none: 1 };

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
    if (h.tier !== 'hs' || !h.time || !h.dist) continue;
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
const YEAR_W = { 1: 0.25, 2: 0.5, 3: 0.85, 4: 1 };

function resultsBonus(c) {
  let s = 0;
  for (const h of c.history) if (h.tier === 'hs' && h.place && MEET_PTS[h.key]) s += MEET_PTS[h.key](h.place) * (YEAR_W[h.year] ?? 1);
  return Math.min(12, s);
}
function timeBonus(c) {
  const b = best5k(c); if (!b) return 0;
  const k = c.sex === 'F' ? 1.125 : 1;
  const steps = [[905, 4], [930, 3], [955, 2], [985, 1], [1020, 0.5]];
  for (const [t, p] of steps) if (b.time <= t * k) return p;
  return 0;
}

// Your stock as a recruit: ability (what coaches see on film) plus results and times.
export function recruitScore(c) {
  return Math.round(ovr(c.ath.a) + resultsBonus(c) + timeBonus(c));
}
export function recruitStars(s) { return s >= 88 ? 5 : s >= 77 ? 4 : s >= 66 ? 3 : s >= 55 ? 2 : 1; }

// the score a programme needs to see before it recruits you
export const wantScore = (c, p) => p.prestige - 10 - (p.region === c.region ? 2 : 0);
// not every programme has a spot for your class
const hasNeed = (c, p, salt = 'class') => hashStr(`${c.seed}:${p.id}:${salt}`) % 100 < 74;

function interestTarget(c, p, s) {
  const m = s - wantScore(c, p);
  if (m < -4) return 0;
  const t = clamp(38 + m * 5.5, 0, 100);
  return hasNeed(c, p) ? t : Math.min(t, 45);
}

function schol(m) { return m >= 9 ? 'full' : m >= 4 ? 'partial' : 'none'; }

function notable(h) {
  return h && h.place && ((h.key === 'nationals') || (h.key === 'regional' && h.place <= 15) || (h.key === 'state' && h.place <= 10) || (h.key === 'big' && h.place <= 10));
}

function pitch(c, entry) {
  if (notable(entry)) return `We saw your ${ordinal(entry.place)} at the ${entry.meet}. That's the kind of racer we want.`;
  const hs = c.history.filter((h) => h.tier === 'hs' && h.place && MEET_PTS[h.key]);
  const best = hs.sort((a, b) => MEET_PTS[b.key](b.place) - MEET_PTS[a.key](a.place))[0];
  if (best && MEET_PTS[best.key](best.place) >= 1) return `Your ${ordinal(best.place)} at the ${best.meet} caught our eye.`;
  const b = best5k(c);
  if (b) return `We like your ${fmtTime(b.raw, 0)} at ${courseById(b.course).name}. There's more in there.`;
  return 'We think you have a lot of room to grow.';
}

function coachSays(p) { return `Coach ${p.coach.split(' ')[1]}`; }

// Called once a week in high school (sophomore year on). Returns news lines.
export function recruitWeek(c, entry = null) {
  if (c.tier !== 'hs' || c.year < 2) return [];
  const r = ensureRecruit(c);
  if (r.signed) return [];
  const s = recruitScore(c);
  const news = [];
  const rate = (c.year === 2 ? 0.1 : c.year === 3 ? 0.22 : 0.32) * (notable(entry) ? 2 : 1);
  const fresh = [];
  for (const p of PROGRAMS) {
    const tgt = interestTarget(c, p, s);
    // sophomores only hear from programmes that are well below their level
    if (c.year === 2 && s - wantScore(c, p) < 5) continue;
    const cur = r.interest[p.id] || 0;
    r.interest[p.id] = clamp(cur + (tgt - cur) * Math.min(1, rate), 0, 100);
    if (!r.letters[p.id] && r.interest[p.id] >= 25 && !r.committed) { r.letters[p.id] = true; fresh.push(p); }
  }
  fresh.sort((a, b) => b.prestige - a.prestige);
  const say = pitch(c, entry);
  for (const p of fresh.slice(0, 3)) {
    msg(c, { kind: 'letter', pid: p.id, title: `${p.name} is interested`, text: `${coachSays(p)} sent a recruiting questionnaire: "${say}"` });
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
    const watching = PROGRAMS.filter((p) => (r.interest[p.id] || 0) >= 45 && !r.offers[p.id]).sort((a, b) => b.prestige - a.prestige);
    if (watching.length) {
      const p = watching[0];
      msg(c, { kind: 'call', pid: p.id, title: `${p.name} will be watching`, text: `${coachSays(p)} called. They'll be at the ${e.meet.name} next week to see you race.` });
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
  for (const p of [...PROGRAMS].sort((a, b) => b.prestige - a.prestige)) {
    if (r.offers[p.id] || !hasNeed(c, p)) continue;
    if ((r.interest[p.id] || 0) < threshold) continue;
    const kind = schol(s - wantScore(c, p));
    r.offers[p.id] = { schol: kind, s: c.season, year: c.year, late };
    msg(c, { kind: 'offer', pid: p.id, title: `Offer: ${p.name}`, text: `${coachSays(p)} offered you a place: ${scholLabel(kind).toLowerCase()}. ${PHILOSOPHY[p.phil].label} programme in the ${conferenceOf(p).name}.` });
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
  for (const p of PROGRAMS) r.interest[p.id] = Math.max(r.interest[p.id] || 0, interestTarget(c, p, s));
  const news = r.committed ? [] : makeOffers(c, s, 48, { late: true });
  if (r.committed && !r.offers[r.committed]) r.offers[r.committed] = { schol: schol(s - wantScore(c, programById(r.committed))), s: c.season, year: c.year };
  rivalCommits(c);
  return news;
}

export function rivalCommits(c) {
  const r = ensureRecruit(c);
  const out = [];
  for (const rv of c.rivals || []) {
    if (rv.commit) continue;
    const sc = ovr(rv.ath.a) + 8;
    const ok = PROGRAMS.filter((p) => p.prestige - 10 <= sc && p.id !== r.committed);
    const rng = new RNG(hashStr(rv.ath.id + ':' + c.seed));
    const pool = ok.sort((a, b) => b.prestige - a.prestige).slice(0, 4);
    const p = pool.length ? rng.pick(pool) : PROGRAMS[rng.int(0, PROGRAMS.length - 1)];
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
  if (o && o.schol !== 'full' && m + rng.range(0, 5) >= (o.schol === 'none' ? 4 : 10)) { o.schol = o.schol === 'none' ? 'partial' : 'full'; rep.upgraded = true; }
  else if (!o && m >= 0 && hasNeed(c, p, 'visit')) { r.offers[pid] = { schol: schol(m), s: c.season, year: c.year }; rep.offered = true; }
  r.visits[pid] = rep;
  const ph = PHILOSOPHY[p.phil], cu = CULTURE[p.culture];
  const lines = [
    `${coachSays(p)} walked you through a week of training: ${ph.label.toLowerCase()}.`,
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
  msg(c, { kind: 'commit', pid, title: `Committed to ${p.name}`, text: `You gave ${coachSays(p)} your verbal commitment. Other coaches will back off. You can still change your mind before signing day, but it burns a bridge.`, read: true });
  return true;
}

export function decommit(c) {
  const r = ensureRecruit(c);
  const pid = r.committed; if (!pid || r.signed) return false;
  const p = programById(pid);
  r.committed = null;
  delete r.offers[pid];
  r.interest[pid] = Math.max(0, (r.interest[pid] || 0) - 40);
  msg(c, { kind: 'news', pid, title: `Decommitted from ${p.name}`, text: `${coachSays(p)} was not happy. The offer is off the table.`, read: true });
  return true;
}

// Everything you could sign on signing day, best first. Walk-on tryouts at the
// smallest programmes are always there for anyone short of offers.
export function signingOptions(c) {
  const r = ensureRecruit(c);
  const opts = Object.entries(r.offers).map(([pid, o]) => ({ pid, schol: o.schol, walkOn: false })).filter((o) => programById(o.pid));
  if (opts.length < 3) {
    const small = [...PROGRAMS].sort((a, b) => a.prestige - b.prestige).filter((p) => !r.offers[p.id]).slice(0, 3 - opts.length);
    for (const p of small) opts.push({ pid: p.id, schol: 'none', walkOn: true });
  }
  return opts.sort((a, b) => (b.pid === r.committed) - (a.pid === r.committed) || a.walkOn - b.walkOn || SCHOL_RANK[b.schol] - SCHOL_RANK[a.schol] || programById(b.pid).prestige - programById(a.pid).prestige);
}

// The card the UI shows for a programme: what you know and what a visit reveals.
export function programCard(c, pid, { season = c.season + 1, visited = null } = {}) {
  const p = programById(pid);
  const r = ensureRecruit(c);
  const v = visited ?? r.visits[pid] ?? null;
  const str = seasonStrengths(c.seed, c.season);
  const roster = programRoster(c.seed, p, c.sex, season);
  const spot = projectedSpot(c.ath, roster);
  return {
    p, team: programTeam(p), conf: conferenceOf(p), rank: nationalRank(str, pid),
    dist: distanceFromHome(c.region, p), phil: PHILOSOPHY[p.phil], culture: CULTURE[p.culture],
    offer: r.offers[pid] || null, interest: Math.round(r.interest[pid] || 0), visit: v,
    spot, of: roster.length + 1, roster: v ? roster : null, home: courseById(p.home),
    depth: spot <= 5 ? 'Likely a top-five scorer' : spot <= 7 ? 'In the mix for the top seven' : spot <= 10 ? 'Probably outside the top seven at first' : 'A deep roster: a redshirt year is likely',
  };
}

// --- the transfer portal -------------------------------------------------------------
function collegeBonus(c) {
  let s = 0;
  const pts = {
    nationals: (p) => (p <= 10 ? 6 : p <= 40 ? 3.5 : 2), regional: (p) => (p <= 10 ? 2.5 : p <= 25 ? 1 : 0),
    conf: (p) => (p <= 3 ? 2 : p <= 10 ? 0.8 : 0), invite: (p) => (p <= 20 ? 1.5 : 0), prenats: (p) => (p <= 20 ? 1.5 : 0),
  };
  for (const h of c.history) if (h.tier === 'college' && h.place && pts[h.key] && h.s >= c.season - 2) s += pts[h.key](h.place);
  return Math.min(10, s);
}
export const transferScore = (c) => Math.round(ovr(c.ath.a) + collegeBonus(c));
const transferWant = (p) => 69 + (p.prestige - 75) * 0.3 - 3;

export function portalOffers(c) {
  const s = transferScore(c);
  const out = [];
  for (const p of [...PROGRAMS].sort((a, b) => b.prestige - a.prestige)) {
    if (p.id === c.prog || !hasNeed(c, p, 'portal' + c.season)) continue;
    const m = s - transferWant(p);
    if (m < 0) continue;
    out.push({ pid: p.id, schol: m >= 6 ? 'full' : m >= 2 ? 'partial' : 'none' });
  }
  return out.slice(0, 6);
}
