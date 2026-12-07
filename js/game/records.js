// The records book: course records, the all-time top 10 per course (or track venue),
// division and distance, meet records and personal bests, built from every race you
// finish in any mode. Championship history is read from the career save, not copied.
// Kept in localStorage through `store`; no DOM access, so the tests can import it.

import { store, fmtTime } from '../util.js';
import { DIVISIONS, COURSES, TRACKS, TRACK_EVENTS, courseById, eventName, raceDistance, xcDist } from '../data/courses.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { fullName } from '../sim/athlete.js';
import { rateRace, rate, usualDay } from '../sim/rating.js';

const KEY = 'harrier.records';
const TOP = 10;
const TOP_RATED = 25; // the all-time list by rating, across every course and track
const MODE_LABEL = { quick: 'Quick race', career: 'Career', manager: 'Team manager', coach: 'Coach' };
export const modeLabel = (m) => MODE_LABEL[m] || '';
const TIER_LABEL = { hs: 'High school', college: 'College', pro: 'Pro' };
// career meets that are championships (cross country and track)
const CHAMP_KEYS = new Set(['conf', 'state', 'regional', 'nationals', 'trials', 'worlds', 'tconf', 'tsect', 'tstate', 'tnats', 'tregional', 'tncaa', 'tusa', 'tzurich']);

// Real-world marks for context. Only ones with a known source; anything uncertain is left out.
export const REAL_RECORDS = [
  { venue: 'lavern', div: 'colM', D: 10000, t: 28 * 60 + 27.7, who: 'Elsingi Kipruto (Louisville)', what: 'Course record, 2026 NCAA Championships. The old record was Sam Chelanga (Liberty), 28:41.3 in 2009.' },
  { venue: 'lavern', div: 'colW', D: 6000, t: 18 * 60 + 44.3, who: 'Hannah Gapes (NC State)', what: 'Course record, 2026 NCAA Championships' },
  { venue: 'mtsac', div: 'hsB', D: 4715, t: 14 * 60 + 23, who: 'Austin Tamagno (Brea Olinda)', what: 'Course record on the traditional layout, 2014. The course changed in 2024.' },
  { venue: 'moesgaard', div: 'proM', D: 10240, t: 31 * 60 + 40, who: 'Joshua Cheptegei (Uganda)', what: 'Winning time, 2019 World Cross Country Championships' },
  { venue: 'moesgaard', div: 'proW', D: 10240, t: 36 * 60 + 14, who: 'Hellen Obiri (Kenya)', what: 'Winning time, 2019 World Cross Country Championships' },
  { venue: 'bathurst', div: 'proM', D: 10000, t: 29 * 60 + 17, who: 'Jacob Kiplimo (Uganda)', what: 'Winning time, 2023 World Cross Country Championships' },
  { venue: 'bathurst', div: 'proW', D: 10000, t: 33 * 60 + 48, who: 'Beatrice Chebet (Kenya)', what: 'Winning time, 2023 World Cross Country Championships' },
  { venue: 'belgrade', div: 'proM', D: 10000, t: 28 * 60 + 9, who: 'Jacob Kiplimo (Uganda)', what: 'Winning time, 2024 World Cross Country Championships' },
  { venue: 'belgrade', div: 'proW', D: 10000, t: 31 * 60 + 5, who: 'Beatrice Chebet (Kenya)', what: 'Winning time, 2024 World Cross Country Championships' },
  { venue: 'apalachee', div: 'colM', D: 10000, t: 28 * 60 + 33.1, who: 'Conner Mantz (BYU)', what: 'Winning time, 2021 NCAA Championships' },
  { venue: 'apalachee', div: 'colW', D: 6000, t: 19 * 60 + 25.4, who: 'Whittni Orton (BYU)', what: 'Winning time, 2021 NCAA Championships' },
  { venue: 'osu', div: 'colM', D: 10000, t: 28 * 60 + 43.6, who: 'Charles Hicks (Stanford)', what: 'Course record, 2022 NCAA Championships' },
  { venue: 'osu', div: 'colW', D: 6000, t: 19 * 60 + 27.7, who: 'Katelyn Tuohy (NC State)', what: 'Winning time, 2022 NCAA Championships' },
  { venue: 'hayward', div: 'proW', D: 1500, t: 3 * 60 + 48.68, who: 'Faith Kipyegon (Kenya)', what: 'World record, Prefontaine Classic 2025' },
  { venue: 'hayward', div: 'proW', D: 5000, t: 13 * 60 + 58.06, who: 'Beatrice Chebet (Kenya)', what: 'World record, Prefontaine Classic 2025' },
  { venue: 'hayward', div: 'proW', D: 10000, t: 28 * 60 + 54.14, who: 'Beatrice Chebet (Kenya)', what: 'World record, Prefontaine Classic 2024' },
  { venue: 'stanford', div: 'proM', D: 10000, t: 26 * 60 + 59.6, who: 'Chris Solinsky (USA)', what: 'American record in his 10,000 debut, Payton Jordan Invitational 2010; the first non-African under 27 minutes' },
  { venue: 'stanford', div: 'proW', D: 10000, t: 30 * 60 + 19.38, who: 'Werknesh Kidane (Ethiopia)', what: 'Payton Jordan 2005, then a US all-comers record' },
  { venue: 'stanford', div: 'colW', D: 10000, t: 31 * 60 + 18.07, who: 'Lisa Koll (Iowa State)', what: 'Collegiate record, Stanford Invitational 2010' },
  { venue: 'louis2', div: 'proM', D: 1500, t: 3 * 60 + 26.69, who: 'Asbel Kiprop (Kenya)', what: 'Herculis 2015. Jakob Ingebrigtsen came within 0.04 s of it here in 2024 (3:26.73).' },
  { venue: 'louis2', div: 'proW', D: 1500, t: 3 * 60 + 50.07, who: 'Genzebe Dibaba (Ethiopia)', what: 'World record, Herculis 2015' },
  { venue: 'louis2', div: 'proW', D: 3001, t: 8 * 60 + 44.32, who: 'Beatrice Chepkoech (Kenya)', what: 'World record, Herculis 2018 (20 July), more than eight seconds under the old record' },
  { venue: 'louis2', div: 'proM', D: 5000, t: 12 * 60 + 35.36, who: 'Joshua Cheptegei (Uganda)', what: 'World record, Herculis 2020' },
  { venue: 'bislett', div: 'proM', D: 1500, t: 3 * 60 + 27.95, who: 'Jakob Ingebrigtsen (Norway)', what: 'European record, Bislett Games 2023. The Dream Mile record is Hicham El Guerrouj\'s 3:44.90 (1997).' },
  { venue: 'bislett', div: 'proW', D: 5000, t: 14 * 60 + 11.15, who: 'Tirunesh Dibaba (Ethiopia)', what: 'World record, Bislett Games 2008' },
  { venue: 'letzigrund', div: 'proM', D: 5000, t: 12 * 60 + 41.86, who: 'Haile Gebrselassie (Ethiopia)', what: 'World record, Weltklasse Zürich 1997, in the old Letzigrund (rebuilt in 2007)' },
  // indoors (1609 is the mile, 3219 the two mile)
  { venue: 'armory', div: 'proM', D: 1609, t: 3 * 60 + 46.63, who: 'Yared Nuguse (USA)', what: 'World indoor record, Wanamaker Mile, Millrose Games 2025' },
  { venue: 'armory', div: 'proM', D: 3000, t: 7 * 60 + 22.91, who: 'Grant Fisher (USA)', what: 'World indoor record, Millrose Games 2025' },
  { venue: 'armory', div: 'proM', D: 3219, t: 8 * 60 + 0.67, who: 'Josh Kerr (Great Britain)', what: 'World best, Millrose Games 2024' },
  { venue: 'armory', div: 'proW', D: 1609, t: 4 * 60 + 16.41, who: 'Elle St. Pierre (USA)', what: 'Wanamaker Mile record, Millrose Games 2024' },
  { venue: 'bu', div: 'proM', D: 5000, t: 12 * 60 + 44.09, who: 'Grant Fisher (USA)', what: 'World indoor record, David Hemery Valentine Invitational 2025' },
  { venue: 'bu', div: 'hsB', D: 1609, t: 3 * 60 + 56.66, who: 'Owen Powell', what: 'National high school indoor record, Terrier DMR Challenge' },
  { venue: 'tyson', div: 'colM', D: 1609, t: 3 * 60 + 58.94, who: 'Carter Cutting (BYU)', what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'tyson', div: 'colW', D: 1609, t: 4 * 60 + 40.06, who: 'Wilma Nielsen (Oregon)', what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'tyson', div: 'colM', D: 5000, t: 13 * 60 + 36.58, who: 'Habtom Samuel (New Mexico)', what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'tyson', div: 'colW', D: 5000, t: 15 * 60 + 0.12, who: 'Jane Hedengren (BYU)', what: 'Winning time, 2026 NCAA Indoor Championships' },
  { venue: 'abq', div: 'proM', D: 3000, t: 7 * 60 + 55.76, who: 'Yared Nuguse (USA)', what: 'Winning time, 2024 US Indoor Championships' },
  { venue: 'abq', div: 'proW', D: 3000, t: 8 * 60 + 54.4, who: 'Elle St. Pierre (USA)', what: 'Winning time, 2024 US Indoor Championships' },
  { venue: 'ganscreek', div: 'colM', D: 10000, t: 28 * 60 + 33.9, who: 'Habtom Samuel (New Mexico)', what: 'Winning time, 2025 NCAA Championships' },
  { venue: 'ganscreek', div: 'colW', D: 6000, t: 18 * 60 + 25.4, who: 'Doris Lemngole (Alabama)', what: 'Winning time, 2025 NCAA Championships, reported as a course record' },
  { venue: 'lehigh', div: 'colM', D: 8000, t: 23 * 60 + 2.4, who: 'Parker Wolfe (North Carolina)', what: 'Course record, Paul Short Run 2022' },
  { venue: 'lehigh', div: 'colW', D: 6000, t: 19 * 60 + 23.8, who: 'Chloe Thomas (UConn)', what: 'Paul Short Run record, 2024' },
  { venue: 'abbotstown', div: 'proM', D: 10000, t: 30 * 60 + 15, who: 'Jakob Ingebrigtsen (Norway)', what: 'Winning time, 2021 European Championships' },
  { venue: 'abbotstown', div: 'proW', D: 8000, t: 26 * 60 + 34, who: 'Karoline Bjerkeli Grøvdal (Norway)', what: 'Winning time, 2021 European Championships' },
  { venue: 'italica', div: 'proM', D: 9550, t: 27 * 60 + 36, who: 'Rodrigue Kwizera (Burundi)', what: 'Winning time, Cross de Itálica 2026, his third win there' },
  { venue: 'elgoibar', div: 'proM', D: 9707, t: 29 * 60 + 33, who: 'Berihu Aregawi (Ethiopia)', what: 'Winning time, Cross de Elgoibar 2026' },
  { venue: 'elgoibar', div: 'proW', D: 7620, t: 25 * 60 + 23, who: 'Winfred Yavi (Bahrain)', what: 'Winning time, Cross de Elgoibar 2026' },
  { venue: 'panorama', div: 'colM', D: 10000, t: 28 * 60 + 37.7, who: 'Graham Blanks (Harvard)', what: 'Winning time, 2023 NCAA Championships' },
  { venue: 'panorama', div: 'colW', D: 6000, t: 18 * 60 + 55.2, who: 'Parker Valby (Florida)', what: 'Winning time, 2023 NCAA Championships' },
  { venue: 'tomsawyer', div: 'colM', D: 10000, t: 28 * 60 + 31.3, who: 'Kennedy Kithuka (Texas Tech)', what: 'Winning time, 2012 NCAA Championships' },
  { venue: 'tomsawyer', div: 'colW', D: 6000, t: 19 * 60 + 27.9, who: 'Betsy Saina (Iowa State)', what: 'Winning time, 2012 NCAA Championships' },
  { venue: 'woodward', div: 'hsB', D: 5000, t: 14 * 60 + 24.0, who: 'German Fernandez (Riverbank)', what: 'CIF state meet record, 2007' },
  { venue: 'woodward', div: 'hsG', D: 5000, t: 16 * 60 + 20, who: 'Summer Wilson', what: 'Winning time, 2025 CIF State Championships' },
  { venue: 'detweiller', div: 'hsB', D: 4828, t: 13 * 60 + 49.86, who: 'Josh Methner (Edwardsville)', what: 'IHSA state meet record, 2019. Craig Virgin ran 13:50.6 here in 1972.' },
  { venue: 'kololo', div: 'proM', D: 9858, t: 28 * 60 + 24, who: 'Geoffrey Kamworor (Kenya)', what: 'Winning time, 2017 World Cross Country Championships' },
  { venue: 'kololo', div: 'proW', D: 9858, t: 31 * 60 + 57, who: 'Irene Cheptai (Kenya)', what: 'Winning time, 2017 World Cross Country Championships' },
  { venue: 'fukuoka', div: 'proM', D: 12000, t: 35 * 60 + 40, who: 'Kenenisa Bekele (Ethiopia)', what: 'Winning time, 2006 World Cross Country Championships' },
  { venue: 'fukuoka', div: 'proW', D: 8000, t: 25 * 60 + 21, who: 'Tirunesh Dibaba (Ethiopia)', what: 'Winning time, 2006 World Cross Country Championships' },
  { venue: 'bydgoszcz', div: 'proM', D: 11148, t: 32 * 60 + 45, who: 'Japheth Korir (Kenya)', what: 'Winning time, 2013 World Cross Country Championships, in snow' },
  { venue: 'bydgoszcz', div: 'proW', D: 7488, t: 24 * 60 + 24, who: 'Emily Chebet (Kenya)', what: 'Winning time, 2013 World Cross Country Championships, in snow' },
  { venue: 'mandria', div: 'proM', D: 9672, t: 29 * 60 + 33, who: 'Jakob Ingebrigtsen (Norway)', what: 'Winning time, 2022 European Championships' },
  { venue: 'mandria', div: 'proW', D: 7662, t: 26 * 60 + 25, who: 'Karoline Bjerkeli Grøvdal (Norway)', what: 'Winning time, 2022 European Championships' },
];
export const realRecord =(venue, div, D) => REAL_RECORDS.find((r) => r.venue === venue && r.div === div && r.D === D) || null;

// --- the book -------------------------------------------------------------------------
const empty = () => ({ v: 1, rv: 1, marks: {}, meets: {}, pbs: {}, venues: {}, rated: {} });
export function loadBook() {
  const b = store.get(KEY, null);
  if (!b || typeof b !== 'object' || b.v !== 1) return empty();
  for (const k of ['marks', 'meets', 'pbs', 'venues', 'rated']) if (!b[k] || typeof b[k] !== 'object') b[k] = {};
  if (!b.rv) { rateBook(b); saveBook(b); } // books from before performance ratings
  return b;
}
const saveBook = (b) => store.set(KEY, b);

// the course a venue stands for (a career's local track runs on a standard oval)
const venueCourse = (venue, book) => courseById(venue) || (book.venues[venue]?.track ? courseById('drake') : null);
// Rate the marks in a book from before ratings, on each course's usual day (the wind and
// temperature of those races weren't kept), and build the all-time list by rating.
function rateBook(b) {
  b.rv = 1;
  for (const [k, list] of Object.entries(b.marks)) {
    const [venue, div, D] = k.split('|');
    const course = venueCourse(venue, b);
    if (!course || !DIVISIONS[div] || !Array.isArray(list)) continue;
    for (const e of list) {
      if (e.r != null || !(e.t > 0)) continue;
      try {
        const rt = rate(e.t, { course, D: +D, sex: DIVISIONS[div].sex, day: usualDay(course), div });
        if (!rt) continue;
        e.r = rt.pts;
        addRated(b, div, { ...e, venue, vn: venueName(venue, b), D: +D, trk: !!course.track, f: rt.flat, ev: rt.ev, est: 1 });
      } catch (err) { console.warn('rating book', err); }
    }
  }
}
const venueName = (venue, b) => courseById(venue)?.name || b.venues[venue]?.name || venue;
// keep the best TOP_RATED by rating for a division (one row per race and runner)
function addRated(b, div, row) {
  const list = Array.isArray(b.rated[div]) ? b.rated[div] : [];
  if (list.some((x) => x.t === row.t && x.n === row.n && x.d === row.d && x.venue === row.venue)) return list;
  list.push(row);
  list.sort((a, c) => c.r - a.r || a.t - c.t);
  return (b.rated[div] = list.slice(0, TOP_RATED));
}
export function clearBook() { store.del(KEY); }

const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// a venue is the course id, or for a career's local track (a renamed stadium) its own name
export function venueOf(course) {
  const base = courseById(course.id);
  return base && base.name === course.name ? course.id : 'v:' + slug(course.name);
}
export const markKey = (venue, div, D) => `${venue}|${div}|${Math.round(D)}`;
const pbKeyOf = (venue, div, D, track) => (track ? `trk|${div}|${Math.round(D)}` : markKey(venue, div, D));
export const fmtMark = (t, track) => fmtTime(t, track ? 2 : 1);
export const distText = (D, track) => (track ? eventName(D) : xcDist(Math.round(D)));
const isoDate = (d) => { const x = d instanceof Date ? d : new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

// The career whose races are being recorded (the hub sets it): a shared or team career's runner
// keeps their own PBs, not the one-player save's.
let bookCareer = null;
export const setBookCareer = (c) => { bookCareer = c && c.ath ? c : null; };
function contextOf(race, mode, opts) {
  const m = mode === 'manager' ? 'manager' : mode === 'coach' ? 'coach' : race.cfg?.raceDay ? 'quick' : 'career';
  let season = '', career = null;
  if (m === 'career') {
    career = opts.career !== undefined ? opts.career : bookCareer || store.get('harrier.career');
    if (career && career.ath) season = `${TIER_LABEL[career.tier] || ''} year ${career.year || 1}`.trim();
  } else if (m === 'manager') {
    const d = opts.dynasty !== undefined ? opts.dynasty : store.get('harrier.dynasty');
    if (d && d.season) season = `Season ${d.season}`;
  }
  return { m, season, career };
}

// Record a finished race. Returns lines for the results screen: [{ t, k }], k = 'good' | ''.
// Safe to call more than once for the same race.
export function recordRace(race, { mode, myTeam = null, now = new Date(), ...opts } = {}) {
  if (race._records) return race._records;
  const out = { lines: [] };
  race._records = out;
  const res = race.results().filter((x) => x.r.time != null && isFinite(x.r.time));
  if (!res.length) return out;
  const book = loadBook();
  const trk = !!race.course.track, D = trk ? race.ev ?? race.D : race.D, div = race.divKey;
  const venue = venueOf(race.course);
  if (venue.startsWith('v:')) book.venues[venue] = { name: race.course.name, place: race.course.place || '', track: trk };
  const ctx = contextOf(race, mode, opts);
  const date = isoDate(now);
  const mine = (r) => r.isPlayer || (ctx.m === 'manager' && myTeam && r.teamId === myTeam) || (ctx.m === 'coach' && r.ath.id === 'me');
  let rr = null; try { rr = race._ratings || (race._ratings = rateRace(race)); } catch (e) { console.warn('ratings', e); }
  const rtOf = (r) => rr?.by.get(r.ath.id) || null;
  const entry = (r, place) => ({ t: +r.time.toFixed(2), n: fullName(r.ath), tm: r.team?.name || '', d: date, m: ctx.m, mt: race.meetName || '', y: ctx.season, pl: place, me: mine(r) ? 1 : 0, ...(rtOf(r) ? { r: rtOf(r).pts } : {}) });
  const fm = (t) => fmtMark(t, trk);
  const where = race.course.name;
  const dl = distText(D, trk);
  const W = res[0].r, P = race.player;
  const who = (r) => (r.isPlayer ? 'You' : fullName(r.ath));

  // course / venue records and the all-time top 10
  const ck = markKey(venue, div, D);
  const list = Array.isArray(book.marks[ck]) ? book.marks[ck] : [];
  const prev = list[0] || null;
  const fresh = res.slice(0, TOP).map((x) => entry(x.r, x.place));
  const merged = [...list, ...fresh].sort((a, b) => a.t - b.t).slice(0, TOP);
  book.marks[ck] = merged;
  const label = trk ? 'Stadium record' : 'Course record';
  if (prev && W.time < prev.t - 0.005) {
    out.lines.push({ k: 'good', t: `${label}. ${who(W)}, ${fm(W.time)}, ${(prev.t - W.time).toFixed(1)} s under ${prev.n}'s mark.` });
    out.record = true;
  } else if (!prev) {
    out.lines.push({ k: '', t: `${label}. ${who(W)}, ${fm(W.time)}, the first one in the book.` });
    out.record = true;
  }
  if (prev && P && P.time != null) {
    const k = merged.findIndex((e) => e.me && e.t === +P.time.toFixed(2) && e.d === date && e.mt === (race.meetName || ''));
    if (k > 0) out.lines.push({ k: 'good', t: `No. ${k + 1} all-time at ${where}.` });
  }

  // the all-time list by rating, across courses and tracks
  if (rr) {
    const vn = where;
    const before = (book.rated[div] || [])[0] || null;
    for (const x of res.slice(0, TOP_RATED)) {
      const rt = rtOf(x.r);
      if (rt) addRated(book, div, { ...entry(x.r, x.place), venue, vn, D: Math.round(D), trk, f: rt.flat, ev: rt.ev });
    }
    const top = book.rated[div][0];
    if (before && top && top.r > before.r && top.d === date && top.mt === (race.meetName || '') && top.t === +W.time.toFixed(2)) {
      out.lines.push({ k: 'good', t: `Best rating in the book. ${who(W)}, ${top.r}, beating ${before.n}'s ${before.r}.` });
    }
  }

  // meet records
  if (race.meetName) {
    const mk = `${race.meetName}|${venue}|${div}|${Math.round(D)}`;
    const pm = book.meets[mk];
    if (!pm || W.time < pm.t - 0.005) {
      book.meets[mk] = { ...entry(W, 1), venue, div, D: Math.round(D), meet: race.meetName };
      if (pm) { out.lines.push({ k: 'good', t: `Meet record. ${who(W)}, ${fm(W.time)}, beating ${pm.n}'s ${fm(pm.t)}.` }); out.meetRecord = true; }
    }
  }

  // personal bests: the quick-race runner by name, each career athlete by save
  if (P && P.time != null) {
    const name = fullName(P.ath);
    const owner = ctx.m === 'career' ? `c:${ctx.career?.seed ?? 'career'}` : `q:${slug(name)}:${DIVISIONS[div].sex}`;
    const o = (book.pbs[owner] ||= { name, kind: ctx.m === 'career' ? 'career' : 'quick', sex: DIVISIONS[div].sex, rows: {} });
    o.name = name;
    const pk = pbKeyOf(venue, div, D, trk);
    const pp = o.rows[pk];
    const thing = trk ? `the ${eventName(D)}` : `${where} (${dl})`;
    if (!pp || P.time < pp.t - 0.005) {
      o.rows[pk] = { t: +P.time.toFixed(2), d: date, mt: race.meetName || '', y: ctx.season, venue, vn: where, pl: P.place, div, D: Math.round(D) };
      out.pb = true;
      out.lines.push(pp ? { k: 'good', t: `PB. ${fm(P.time)} for ${thing}, by ${(pp.t - P.time).toFixed(1)} s.` }
        : { k: 'good', t: `PB. ${fm(P.time)} for ${thing}, your first.` });
    } else out.lines.push({ k: '', t: `PB still ${fm(pp.t)}.` });
    // best rating, across every course and track (a career's season and career bests are in its save)
    const rt = rtOf(P);
    if (rt && ctx.m !== 'career') {
      const pb = o.best;
      if (!pb || rt.pts > pb.r) {
        o.best = { r: rt.pts, t: +P.time.toFixed(2), d: date, mt: race.meetName || '', venue, vn: where, D: Math.round(D), trk, f: rt.flat, ev: rt.ev };
        out.lines.push(pb ? { k: 'good', t: `Best rating yet, ${rt.pts}.` } : { k: '', t: `Rating ${rt.pts}.` });
      } else out.lines.push({ k: '', t: `Best rating still ${pb.r}.` });
    }
  }
  saveBook(book);
  return out;
}

// --- reading the book for the records page ----------------------------------------------
export const topList = (venue, div, D, book = loadBook()) => book.marks[markKey(venue, div, D)] || [];
// the all-time list by rating for a division, across every course and track
export const ratedList = (div, book = loadBook()) => book.rated[div] || [];

// the distances run at a venue for a division: the default one first, then any others in the book
export function distancesFor(venue, div, book = loadBook()) {
  const c = courseById(venue);
  const set = new Set();
  if (c && !c.track) set.add(raceDistance(c, div));
  if (c?.track) { const tier = DIVISIONS[div].tier; for (const d of (c.indoor ? INDOOR_QUICK : TRACK_EVENTS)[tier]) set.add(d); }
  for (const k of Object.keys(book.marks)) { const [v, d, D] = k.split('|'); if (v === venue && d === div) set.add(+D); }
  return [...set].sort((a, b) => a - b);
}

export function meetRecords(venue, div, D, book = loadBook()) {
  return Object.values(book.meets).filter((m) => m.venue === venue && m.div === div && m.D === Math.round(D)).sort((a, b) => a.t - b.t);
}

// venues for the picker: every course and stadium, plus local tracks a career has raced on
export function venueList(book = loadBook()) {
  return {
    xc: COURSES.map((c) => ({ id: c.id, name: c.name })),
    track: [...TRACKS.map((c) => ({ id: c.id, name: c.name })), ...Object.entries(book.venues).filter(([, v]) => v.track).map(([id, v]) => ({ id, name: v.name }))],
  };
}

// PBs for one venue, division and distance from everyone in the book, with the current
// career's own PRs (kept in the career save) merged in.
export function pbsFor(venue, div, D, { track = false, career = store.get('harrier.career'), book = loadBook() } = {}) {
  const pk = pbKeyOf(venue, div, D, track), sex = DIVISIONS[div].sex;
  const rows = [];
  for (const [owner, o] of Object.entries(book.pbs)) {
    const r = o.rows?.[pk];
    if (r) rows.push({ owner, name: o.name, kind: o.kind, ...r });
  }
  if (career && career.ath && career.sex === sex) {
    const owner = `c:${career.seed ?? 'career'}`;
    const pr = track ? career.track?.prs?.[D] : career.prs?.[`${venue}:${Math.round(D)}`];
    if (pr && pr.time && (!pr.tier || pr.tier === DIVISIONS[div].tier)) {
      const have = rows.find((r) => r.owner === owner);
      const row = { owner, name: fullName(career.ath), kind: 'career', t: pr.time, d: '', mt: pr.meet || '', y: `Season ${pr.s ?? ''}`.trim(), vn: pr.venue || '' };
      if (!have) rows.push(row);
      else if (pr.time < have.t - 0.005) Object.assign(have, row);
    }
  }
  return rows.sort((a, b) => a.t - b.t);
}

// Championship results from the current career's history (cross country and track).
export function championshipHistory(career = store.get('harrier.career')) {
  if (!career || !Array.isArray(career.history)) return [];
  return career.history.filter((h) => h && CHAMP_KEYS.has(h.key) && h.place)
    .map((h) => ({ season: h.s, tier: h.tier, year: h.year, label: `${TIER_LABEL[h.tier] || ''} year ${h.year || 1}`.trim(), meet: h.meet, place: h.place, of: h.of, time: h.time, track: !!h.track, event: h.event, course: h.venue || courseById(h.course)?.name || '', teamPlace: h.teamPlace }))
    .sort((a, b) => b.season - a.season || (a.track ? 1 : 0) - (b.track ? 1 : 0));
}
export const careerName = (career = store.get('harrier.career')) => (career?.ath ? fullName(career.ath) : null);
