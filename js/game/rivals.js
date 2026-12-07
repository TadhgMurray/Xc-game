// Career mode: rivals and head-to-head records.
//
// A small cast of named runners (five, sometimes six) grows up alongside you: one in your own
// league, two more from your region and two from elsewhere in the country. Each has a style
// (kicker, grinder, climber, mudder or all-rounder, with the racing tactic to match) and a
// level near yours: they train every week as you do, and each summer they are pulled part of
// the way back towards you, so they stay rivals. They turn up where they would really race:
// the league rival at the league meet, the region's runners at state and regionals, everyone
// at the big invitationals now and then, and at a qualifiers-only meet only if they made it
// through the round before (or, when you didn't see that round, if they are good enough).
// When you move on they do too: a high school rival may sign with a school in your
// conference, some stop running, and as a pro you meet runners from abroad. A rival who stops
// is kept as a former rival, with the record.
//
// Head-to-head records (c.h2h, by athlete id) are kept for every runner you race more than
// once: the rivals and your own team-mates (everyone else in a field is new each meet).

import { RNG, clamp, hashStr, ordinal, fmtTime } from '../util.js';
import { makeAthlete, ovr, fullName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { HS_TEAMS, PRO_CLUBS, NATIONS } from '../data/names.js';
import { teamFromTuple, makeField, BASE_LEVEL } from './fields.js';
import { programsFor, programById, programTeam, confMembers, conferenceOf } from './programs.js';
import { ensureTrainingState } from './training.js';
import { ratingOf } from './bests.js';
import { eventName } from '../data/courses.js';
import * as K from './career.js';
import * as T from './track.js';

export const CAST = 5;

// a rival's style: the ratings of one of the career's runner types, and the tactic that goes with it
export const STYLES = {
  kicker: { label: 'Kicker', tactic: 'kick' },
  grinder: { label: 'Grinder', tactic: 'front' },
  climber: { label: 'Climber', tactic: 'pack' },
  mudder: { label: 'Mudder', tactic: 'pack' },
  balanced: { label: 'All-rounder', tactic: 'even' },
};
const HOW = { front: 'likes to lead', pack: 'runs in the pack', even: 'runs even splits', kick: 'waits and kicks' };
export const styleText = (rv) => `${STYLES[rv.style]?.label || 'All-rounder'}, ${HOW[rv.ath.tactic] || 'runs their own race'}`;
export const pronoun = (c) => (c.sex === 'F' ? 'her' : 'him');

// the cast you want at each level, by where the rival races (see scopeOf)
const WANT = { hs: ['league', 'region', 'region', 'national', 'national'], college: ['conf', 'conf', 'region', 'national', 'national'], pro: ['usa', 'usa', 'usa', 'intl', 'intl'] };
const INTL = ['KEN', 'ETH', 'UGA', 'ERI', 'ESP', 'FRA', 'NOR', 'JPN', 'GBR', 'AUS', 'CAN', 'IRL'];

// Where a rival races, relative to you: your league (high school), your conference (college),
// your region, elsewhere in the country; as a pro, an American (club) or a runner from abroad.
export function scopeOf(c, rv) {
  if (c.tier === 'pro') return rv.ath.nation && rv.ath.nation !== 'USA' ? 'intl' : 'usa';
  if (c.tier === 'college') return rv.team.conf && rv.team.conf === c.team.conf ? 'conf' : rv.team.region === c.team.region ? 'region' : 'national';
  return rv.team.region !== c.region ? 'national' : rv.league ? 'league' : 'region';
}
export const SCOPE_LABEL = { league: 'your league', region: 'your region', national: 'out of region', conf: 'your conference', usa: 'US club', intl: 'abroad' };

const hash01 = (...k) => (hashStr(k.join(':')) % 10000) / 10000;
export const active = (c) => (Array.isArray(c.rivals) ? c.rivals : []);

// --- making rivals -------------------------------------------------------------------
function inferStyle(a) {
  const d = { kicker: a.kck - a.end + 5, climber: a.hil - a.end + 3, mudder: a.mud - a.end + 6, grinder: a.end - a.kck - 10 };
  const [k, v] = Object.entries(d).sort((x, y) => y[1] - x[1])[0];
  return v > 3 ? k : 'balanced';
}

function teamFor(c, scope, rng) {
  const taken = new Set([c.team?.id, ...active(c).map((rv) => rv.team?.id)]);
  const free = (list) => { const l = list.filter((t) => !taken.has(t.id)); return l.length ? l : list; };
  if (c.tier === 'hs') {
    const regs = Object.keys(HS_TEAMS);
    const reg = scope === 'national' ? rng.pick(regs.filter((r) => r !== c.region)) : c.region;
    return { ...rng.pick(free(HS_TEAMS[reg].map((t) => ({ ...teamFromTuple(t, 'h'), region: reg })).filter((t) => t.name !== c.team.name))) };
  }
  if (c.tier === 'college') {
    const me = programById(c.prog) || programById(c.team.id);
    const all = programsFor(c.sex).filter((p) => p.id !== c.team.id);
    const conf = me ? confMembers(me, c.sex) : [];
    let pool = scope === 'conf' ? all.filter((p) => conf.includes(p.id)) : scope === 'region' ? all.filter((p) => p.region === c.team.region && !conf.includes(p.id)) : all.filter((p) => p.region !== c.team.region && !conf.includes(p.id));
    if (!pool.length) pool = all;
    return rng.pick(free(pool.map((p) => programTeam(p, c.sex))));
  }
  if (scope === 'intl') {
    const k = rng.pick(INTL);
    const n = NATIONS[k];
    return { id: 'n' + k, name: n.name, short: k, colors: [n.colors[0], n.colors[1]], nation: k };
  }
  const clubs = PRO_CLUBS.map((t) => ({ ...teamFromTuple(t, 'p'), nation: 'USA' })).filter((t) => t.id !== c.team.id);
  return rng.pick(free(clubs));
}

// A new rival at your level, in the place `scope` says.
export function makeRival(c, rng, scope) {
  const style = rng.pick(Object.keys(STYLES));
  const team = teamFor(c, scope, rng);
  const nation = c.tier === 'pro' ? team.nation || 'USA' : null;
  const off = +rng.range(-3, 4).toFixed(1);
  const book = new NameBook([c.ath, ...(c.mates || []), ...active(c).map((rv) => rv.ath)]); // a name of their own
  const ath = makeAthlete(rng, { sex: c.sex, level: c.ath.a.end + off, age: c.ath.age, nation: nation === 'USA' ? null : nation, tactic: STYLES[style].tactic, region: team.region, tier: c.tier, book });
  for (const [k, d] of Object.entries(K.ARCHETYPES[style].mod)) ath.a[k] = clamp(ath.a[k] + d, 15, 99);
  ath.a.end = clamp(c.ath.a.end + off, 20, 99);
  ath.pot = Math.round(clamp((c.ath.pot || 85) + rng.range(-5, 4), 70, 98));
  ath.rival = true;
  if (nation) ath.nation = nation;
  ensureTrainingState(ath, c.tier);
  return { ath, team, style, league: scope === 'league', off, since: c.season, prs: {}, res: {} };
}

// Keep the cast full: add rivals for the places nobody fills (up to `max` active).
export function fillCast(c, rng, max = CAST) {
  const out = [];
  const want = [...WANT[c.tier]];
  for (const rv of active(c)) { const i = want.indexOf(scopeOf(c, rv)); if (i >= 0) want.splice(i, 1); }
  while (active(c).length < max && want.length) {
    const rv = makeRival(c, rng, want.shift());
    c.rivals.push(rv);
    out.push(rv);
  }
  return out;
}

// A rival stops racing: kept as a former rival, with the record.
function retire(c, rv, why) {
  c.rivals = c.rivals.filter((x) => x !== rv);
  rv.gone = { s: c.season, why };
  (c.exRivals ||= []).push(rv);
  const h = c.h2h[rv.ath.id];
  if (h) h.k = 'former';
}

// Saves from before the cast: fill in what's missing. Never throws.
export function ensureRivals(c) {
  try {
    if (!Array.isArray(c.rivals)) c.rivals = [];
    if (!Array.isArray(c.exRivals)) c.exRivals = [];
    if (!c.h2h || typeof c.h2h !== 'object') c.h2h = {};
    c.rivals = c.rivals.filter((rv) => rv && rv.ath && rv.ath.a && rv.team);
    const myEnd = c.ath?.a?.end ?? 50;
    for (const rv of c.rivals) {
      if (!STYLES[rv.style]) rv.style = inferStyle(rv.ath.a);
      if (typeof rv.off !== 'number') rv.off = +clamp(rv.ath.a.end - myEnd, -4, 5).toFixed(1);
      if (!rv.prs || typeof rv.prs !== 'object') rv.prs = {};
      if (!rv.res || typeof rv.res !== 'object') rv.res = {};
      if (rv.since == null) rv.since = 1;
      if (!rv.ath.id) rv.ath.id = 'rv' + hashStr(fullName(rv.ath) + c.seed).toString(36);
      if (!rv.team.colors) rv.team.colors = ['#555555', '#dddddd'];
      // pros from before the cast: an American rival ran for the US team (yours); now for a club
      if (c.tier === 'pro' && scopeOf(c, rv) === 'usa' && !(rv.team.id?.startsWith('p') && rv.team.id !== c.team?.id)) rv.team = teamFor(c, 'usa', new RNG(hashStr(rv.ath.id)));
    }
    // the first rival from your own region is in your league
    if (c.tier === 'hs' && !c.rivals.some((rv) => rv.league)) { const l = c.rivals.find((rv) => rv.team.region === c.region); if (l) l.league = true; }
    for (const [id, h] of Object.entries(c.h2h)) {
      if (!h || typeof h !== 'object') { delete c.h2h[id]; continue; }
      h.w = +h.w || 0; h.l = +h.l || 0;
      const rv = [...c.rivals, ...c.exRivals].find((x) => x.ath.id === id);
      if (rv && !h.nm) { h.nm = fullName(rv.ath); h.tm = rv.team.name; }
      if (!h.k) h.k = rv ? (c.exRivals.includes(rv) ? 'former' : 'rival') : 'mate';
    }
    if (c.rivals.length < CAST && c.ath) fillCast(c, new RNG(hashStr(c.seed + ':cast:' + c.season)));
  } catch (e) { console.error('rivals migration', e); }
  return c;
}

// --- the summer, and moving on ----------------------------------------------------------
// Each year: rivals are pulled part of the way back to their level against yours, a few stop
// racing (older pros retire), and new ones fill the cast. Returns news lines.
export function yearEnd(c, rng) {
  const news = [];
  const me = c.ath.a.end;
  for (const rv of [...active(c)]) {
    const d = (me + (rv.off || 0) - rv.ath.a.end) * 0.35;
    for (const k of Object.keys(rv.ath.a)) rv.ath.a[k] = clamp(rv.ath.a[k] + d, 15, 99);
    const quit = c.tier === 'pro' ? Math.max(0, (rv.ath.age - 30) * 0.12) : c.tier === 'college' ? 0.05 : 0.03;
    if (rng.chance(quit)) {
      const why = c.tier === 'pro' ? 'retired' : 'stopped running';
      retire(c, rv, why);
      news.push(`Your rival ${fullName(rv.ath)} has ${why === 'retired' ? 'retired from racing' : 'stopped running'}.`);
    }
  }
  return news;
}
export function fillNews(c, added) {
  return added.map((rv) => `A new rival: ${fullName(rv.ath)} of ${rv.team.name} (${STYLES[rv.style].label.toLowerCase()}, ${SCOPE_LABEL[scopeOf(c, rv)]}).`);
}

// Off to college. Some high school rivals stop running; the rest go where they signed, and
// one of them may well sign with a school in your conference. New rivals fill the cast,
// at least one of them in your conference. Returns news lines.
export function toCollege(c, p) {
  const rng = new RNG(hashStr(c.seed + ':rvcol:' + c.season));
  const news = [];
  for (const rv of [...active(c)]) if (rng.chance(0.15)) { retire(c, rv, 'stopped running'); news.push(`${fullName(rv.ath)} won't run in college.`); }
  const conf = confMembers(p, c.sex).filter((id) => id !== p.id);
  for (const rv of active(c)) {
    let rp = programById(rv.commit);
    if (!rp || rp.id === p.id) rp = rng.pick(programsFor(c.sex).filter((x) => x.id !== p.id));
    rv.commit = rp.id;
    rv.team = programTeam(rp, c.sex);
    rv.league = false;
  }
  // a rival who signs with a school in your conference: the one closest to you, more often than not
  if (conf.length && !active(c).some((rv) => conf.includes(rv.team.id))) {
    const near = [...active(c)].sort((x, y) => Math.abs(x.ath.a.end - c.ath.a.end) - Math.abs(y.ath.a.end - c.ath.a.end))[0];
    if (near && rng.chance(0.65)) {
      const q = programById(rng.pick(conf));
      news.push(`Your rival ${fullName(near.ath)} signed with ${q.name}, in your conference${programById(near.commit) && near.commit !== q.id ? ` (not ${programById(near.commit).name} after all)` : ''}.`);
      near.commit = q.id; near.team = programTeam(q, c.sex);
    }
  }
  const added = [];
  if (!active(c).some((rv) => scopeOf(c, rv) === 'conf')) { const rv = makeRival(c, rng, 'conf'); c.rivals.push(rv); added.push(rv); }
  added.push(...fillCast(c, rng));
  news.push(...fillNews(c, added));
  return news;
}

// Turning pro. Many college rivals stop (work, graduate school); the rest race for US clubs,
// and runners from abroad join the cast. Returns news lines.
export function toPro(c) {
  const rng = new RNG(hashStr(c.seed + ':rvpro:' + c.season));
  const news = [];
  const keep = [...active(c)].sort((x, y) => meetings(c, y) - meetings(c, x));
  keep.forEach((rv, i) => {
    if (i >= 3 || rng.chance(0.3)) { retire(c, rv, 'stopped running'); news.push(`${fullName(rv.ath)} has retired.`); return; }
    rv.ath.nation = 'USA';
    rv.team = teamFor(c, 'usa', rng);
  });
  const added = [];
  for (let i = 0; i < 2; i++) { const rv = makeRival(c, rng, 'intl'); c.rivals.push(rv); added.push(rv); }
  added.push(...fillCast(c, rng));
  news.push(...fillNews(c, added));
  return news;
}
const meetings = (c, rv) => { const h = c.h2h[rv.ath.id]; return h ? h.w + h.l : 0; };

// --- who races where -------------------------------------------------------------------
// By meet key: the chance each kind of rival races it (1: always). `need`: qualifiers only
// (a rival must have made it through the round before). `same`: only rivals from your region
// (or, for the NCAA First Round, your half of the country).
const A = (p) => ({ league: p, region: p, national: p, conf: p, usa: p, intl: p });
const RULES = {
  hs: {
    invite: { league: 1, region: 0.6 }, big: { league: 0.8, region: 0.8, national: 0.5 }, conf: { league: 1 },
    state: { league: 1, region: 1 }, regional: { league: 1, region: 1, need: 1 }, nationals: { ...A(1), need: 1 },
    tinvite: { league: 1, region: 0.5 }, tarcadia: A(0.6), trelays: { league: 0.8, region: 0.8, national: 0.3 }, tconf: { league: 1 },
    tsect: { league: 1, region: 1 }, tstate: { league: 1, region: 1, need: 1 }, tnats: { ...A(1), need: 1 },
    iinvite: { league: 1, region: 0.5 }, imillrose: { ...A(0.7), need: 1 }, iconf: { league: 1 }, istate: { league: 1, region: 1 }, inbni: { ...A(1), need: 1 },
  },
  college: {
    early: { conf: 0.5, region: 0.6 }, invite: A(0.6), prenats: A(0.6), conf: { conf: 1 }, regional: { ...A(1), same: 'region' }, nationals: { ...A(1), need: 1 },
    trelays: A(0.4), tpenn: A(0.4), tdrake: A(0.4), tpj: A(0.6), tconf: { conf: 1 }, tregional: { ...A(1), same: 'half', need: 1 }, tncaa: { ...A(1), need: 1 },
    ityson: A(0.5), ivalentine: A(0.6), iconf: { conf: 1 }, incaa: { ...A(1), need: 1 },
  },
  pro: {
    cinque: { intl: 0.7, usa: 0.5 }, italica: { intl: 0.7, usa: 0.5 }, elgoibar: { intl: 0.7, usa: 0.5 }, edinburgh: { intl: 0.7, usa: 0.5 }, parliament: { intl: 0.6, usa: 0.4 }, euro: { intl: 0.6 },
    trials: { usa: 1 }, worlds: { ...A(1), need: 1 },
    tpj: { usa: 0.6 }, tpre: { usa: 0.5, intl: 0.7 }, tbislett: { usa: 0.5, intl: 0.7 }, tnyc: { usa: 0.6, intl: 0.5 }, tmonaco: { usa: 0.5, intl: 0.7 }, tusa: { usa: 1 }, tzurich: { ...A(1), need: 1 },
    inbgp: { usa: 0.5, intl: 0.6 }, imillrose: { usa: 0.6, intl: 0.5 }, ivalentine: { usa: 0.6 }, iusa: { usa: 1 },
  },
};

// Did a rival make it to a qualifiers-only meet? By their result in the round before when
// you were there to see it, otherwise by their level against the meet's.
export function qualified(c, rv, meet) {
  const prev = meet.needs && c.sched.find((x) => x.type === 'meet' && x.meet.key === meet.needs)?.meet;
  const r = prev && rv.res?.[`${c.season}:${prev.key}`];
  const q = prev?.qualify;
  if (r && q) {
    if (prev.track) { const top = (typeof q.top === 'object' ? q.top[r.ev] : q.top) ?? 3; return r.place <= top; }
    if (q.teams && r.tp && r.tp <= q.teams) return true;
    if (q.atLarge && r.tp && K.pollRank(c, rv.team.id) <= q.atLarge) return true;
    return r.place <= (q.indiv || 0) * (q.atLarge ? 3 : 1);
  }
  const lvl = BASE_LEVEL[c.tier] + (meet.lvl || 0);
  return rv.ath.a.end + (hash01(rv.ath.id, c.season, meet.key, 'q') - 0.5) * 8 >= lvl - 2;
}
// whether a rival's whole team is at a qualifiers-only meet (otherwise they run as an individual)
function teamIn(c, rv, meet) {
  if (!meet.needs || c.tier === 'pro') return true; // national teams come whole
  const prev = c.sched.find((x) => x.type === 'meet' && x.meet.key === meet.needs)?.meet;
  const r = rv.res?.[`${c.season}:${meet.needs}`];
  return !!(prev?.qualify?.teams && r?.tp && r.tp <= prev.qualify.teams);
}

// The rivals who race this meet (deterministic: the hub's preview and race day agree).
export function attending(c, meet) {
  const rule = RULES[c.tier]?.[meet.key];
  if (!rule || meet.relay) return [];
  return active(c).filter((rv) => {
    if (!rv.team || rv.team.id === c.team.id) return false;
    const p = rule[scopeOf(c, rv)] || 0;
    if (p <= 0) return false;
    if (rule.same === 'region' && rv.team.region !== c.team.region) return false;
    if (rule.same === 'half' && T.ncaaRegion(rv.team.region) !== T.ncaaRegion(c.team.region)) return false;
    if (p < 1 && hash01(rv.ath.id, c.season, meet.key) >= p) return false;
    if (rule.need && !qualified(c, rv, meet)) return false;
    return true;
  });
}

// Cross country: each rival comes with their team (their team-mates made for the day, as
// strong as the programme), or alone if only they qualified. US rivals at an international
// meet run for the US team, as you do. Adds to `include` (see career.js buildMeet).
// `skip`: team ids whose rivals stay away (in a shared career, another player's school).
export function includeXC(c, meet, include, rng, { divKey, level, strength = null, myTeam, skip = null, seen = null }) {
  for (const rv of attending(c, meet)) {
    if (skip?.includes(rv.team?.id) || seen?.has(rv.ath.id)) continue;
    seen?.add(rv.ath.id);
    if (c.tier === 'pro' && !meet.clubs && scopeOf(c, rv) === 'usa') { const mine = include.find((x) => x.team.id === myTeam.id); if (mine) mine.athletes.push(rv.ath); continue; }
    const tid = rv.team.id;
    const ex = include.find((x) => x.team.id === tid);
    if (ex) { ex.athletes.push(rv.ath); continue; }
    if (!teamIn(c, rv, meet)) { include.push({ team: rv.team, athletes: [rv.ath], indiv: true }); continue; }
    const n = (c.tier === 'pro' ? 6 : 7) - 1;
    let mates = [];
    const avoid = [rv.ath, ...include.flatMap((x) => x.athletes)];
    try {
      const f = makeField(rng, { divKey, nTeams: 1, perTeam: n, level, only: [tid], clubs: !!meet.clubs || (c.tier === 'pro' && scopeOf(c, rv) === 'usa'), strength, avoid });
      mates = f.entrants.map((e) => e.ath);
    } catch { mates = []; }
    const book = new NameBook([...avoid, ...mates]);
    if (mates.length < n) for (let k = mates.length; k < n; k++) mates.push(makeAthlete(rng, { sex: c.sex, level: level - 1 - k * 1.5, age: rv.ath.age, nation: rv.ath.nation && rv.ath.nation !== 'USA' ? rv.ath.nation : null, region: rv.team.region, tier: c.tier, book }));
    include.push({ team: rv.team, athletes: [rv.ath, ...mates] });
  }
  return include;
}

// The rivals at a cross country meet as a team career sends them with the runner: each with
// whether they run for the US team (`usa`, as you do at a pro meet that isn't for clubs) or on
// their own, without their team (`ind`).
export function xcRivals(c, meet) {
  return attending(c, meet).map((rv) => ({ ath: rv.ath, team: rv.team, usa: c.tier === 'pro' && !meet.clubs && scopeOf(c, rv) === 'usa', ind: !teamIn(c, rv, meet) }));
}

// The race-preview list: the rivals in this race with your record against each.
export function tagRace(c, race) {
  const ids = new Map(active(c).map((rv) => [rv.ath.id, rv]));
  race.watch = race.runners.filter((r) => ids.has(r.ath.id)).map((r) => {
    const rv = ids.get(r.ath.id), h = c.h2h[r.ath.id];
    return { id: r.ath.id, nm: fullName(r.ath), sex: c.sex, style: styleText(rv), w: h?.w || 0, l: h?.l || 0, last: h?.last ? lastText(c, h, { short: true }) : null };
  });
  return race;
}

// A head-to-head result in a line: "You beat J. Reyes for the first time, by 2.1 s. 1–3 against her now."
// `w`/`l`: the record after this race.
export function h2hLine({ nm, sex, won, d, place, w, l, track = false }) {
  const pr = sex === 'F' ? 'her' : 'him', rec = `${w}–${l} against ${pr} now.`;
  if (w + l === 1) return won ? `You beat your rival ${nm} by ${gap(d, track)} the first time you met (${pr === 'her' ? 'she' : 'he'} was ${ordinal(place)}).` : `Your rival ${nm} beat you by ${gap(d, track)} the first time you met, finishing ${ordinal(place)}.`;
  if (won && w === 1) return `You beat ${nm} for the first time, by ${gap(d, track)}. ${rec}`;
  if (won) return `You beat your rival ${nm} (${ordinal(place)}) by ${gap(d, track)}. ${rec}`;
  return `${nm} beat you by ${gap(d, track)}, finishing ${ordinal(place)}. ${rec}`;
}
// The same lines for a race just run, before it's recorded (the results screen)
export function watchLines(race) {
  const P = race.runners?.find((r) => r.ath.id === 'me');
  if (!P || !P.time || !race.watch?.length) return [];
  const track = !!race.course?.track;
  return race.watch.map((x) => {
    const R = race.runners.find((r) => r.ath.id === x.id);
    if (!R || !R.time) return null;
    const won = P.place < R.place;
    return { won, t: h2hLine({ nm: x.nm, sex: x.sex, won, d: Math.abs(R.time - P.time), place: R.place, w: x.w + (won ? 1 : 0), l: x.l + (won ? 0 : 1), track }) };
  }).filter(Boolean);
}

// --- after the race -----------------------------------------------------------------------
const gap = (d, track) => (d >= 60 ? fmtTime(d, 0) : `${d.toFixed(track && d < 10 ? 2 : 1)} s`);
export function lastText(c, h, { short = false } = {}) {
  const L = h.last; if (!L) return '';
  const who = short ? (L.won ? `You won by ${gap(L.d, L.t)}` : `Lost by ${gap(L.d, L.t)}`) : L.won ? `You beat ${pronoun(c)} by ${gap(L.d, L.t)}` : `Lost by ${gap(L.d, L.t)}`;
  return `${who}, ${L.m}${L.ev ? ` ${eventName(L.ev)}` : ''} (S${L.s})`;
}
export const bestText = (h) => (h.best ? `${gap(h.best.d, h.best.t)} at the ${h.best.m} (S${h.best.s})` : '');

function recordOf(c, ath, kind, team) {
  const h = (c.h2h[ath.id] ||= { w: 0, l: 0 });
  h.nm = fullName(ath); h.tm = team?.name || h.tm || ''; if (h.k !== 'former') h.k = kind;
  return h;
}

// After any race in your career: rivals' places (for qualifying), their PRs and best ratings,
// and the head-to-head with every rival and team-mate in it. Returns result lines.
export function afterRace(c, race, meet, ev = null) {
  const lines = [];
  const track = ev != null;
  const byId = new Map(active(c).map((rv) => [rv.ath.id, rv]));
  const teams = track ? null : race.teamScores();
  for (const R of race.runners) {
    const rv = byId.get(R.ath.id);
    if (!rv || !R.time) continue;
    rv.prs ||= {};
    rv.res = Object.fromEntries(Object.entries(rv.res || {}).filter(([k]) => k.startsWith(c.season + ':'))); // this season's rounds only
    rv.res[`${c.season}:${meet.key}`] = { place: R.place, ev, tp: teams?.find((t) => t.teamId === R.teamId)?.place ?? null };
    if (track && (!rv.prs[ev] || R.time < rv.prs[ev].time)) rv.prs[ev] = { time: +R.time.toFixed(2), s: c.season, meet: meet.name };
    const rt = ratingOf(race, R);
    if (rt && (!rv.best || rt.pts > rv.best.pts)) rv.best = { pts: rt.pts, s: c.season, meet: meet.name };
  }
  const P = race.runners.find((r) => r.ath.id === 'me');
  if (!P || !P.time) return lines;
  const mates = new Set((c.mates || []).map((m) => m.id));
  for (const R of race.runners) {
    if (R === P || !R.time) continue;
    const rv = byId.get(R.ath.id);
    if (!rv && !mates.has(R.ath.id)) continue;
    const h = recordOf(c, R.ath, rv ? 'rival' : 'mate', rv ? rv.team : c.team);
    const won = P.place < R.place, d = Math.abs(R.time - P.time);
    if (won) h.w++; else h.l++;
    h.last = { s: c.season, m: meet.name, won, d: +d.toFixed(2), me: P.place, th: R.place, ...(track ? { ev, t: 1 } : {}) };
    if (won && (!h.best || d > h.best.d)) h.best = { d: +d.toFixed(2), s: c.season, m: meet.name, ...(track ? { t: 1 } : {}) };
    if (rv) lines.push(h2hLine({ nm: fullName(R.ath), sex: c.sex, won, d, place: R.place, w: h.w, l: h.l, track }));
  }
  return lines;
}

// End of a season part: what rivals ran in races you weren't in (an outing in their best
// event, from their ratings), so their PRs are there on the rivals panel.
export function endPart(c) {
  if (c.part !== 'track') return;
  for (const rv of active(c)) {
    try {
      const ev = T.rivalEvent(c, rv.ath, T.isIndoorSeason(c));
      const t = T.estimate(c, ev, rv.ath);
      if (!t) continue;
      const mark = +(t * (1 + 0.004 + hash01(rv.ath.id, c.season, ev) * 0.012)).toFixed(2);
      rv.prs ||= {};
      if (!rv.prs[ev] || mark < rv.prs[ev].time) rv.prs[ev] = { time: mark, s: c.season, meet: 'season best' };
    } catch (e) { console.warn('rival PR', e); }
  }
}

// --- for the screens ---------------------------------------------------------------------------
// Every runner you've raced more than once, rivals first, then by meetings.
export function h2hRows(c, min = 2) {
  const order = { rival: 0, former: 1, mate: 2 };
  return Object.entries(c.h2h || {}).map(([id, h]) => ({ id, ...h, n: (h.w || 0) + (h.l || 0) })).filter((h) => h.n >= min && h.nm)
    .sort((a, b) => (order[a.k] ?? 3) - (order[b.k] ?? 3) || b.n - a.n || b.w - a.w);
}
// A rival's PRs, for the panel: track events (fastest first by distance) and best rating.
export function prList(rv) {
  return Object.entries(rv.prs || {}).map(([ev, p]) => ({ ev: +ev, time: p.time })).sort((a, b) => a.ev - b.ev);
}
export const rivalOvr = (rv) => ovr(Object.fromEntries(Object.entries(rv.ath.a).map(([k, v]) => [k, Math.round(v)])));
export const confName = (c) => (c.tier === 'college' ? conferenceOf(programById(c.prog))?.short : null);
