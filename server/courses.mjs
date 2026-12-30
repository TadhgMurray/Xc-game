// Everyone's courses: those players have made and put up for all to race, and the game's own beside them (js/data/starterCourses.js). A course goes up
// only with a run on it by whoever made it, run again first (server/marks.mjs), so there is none here that can't be finished. Everything of
// it is worked out from its code here: nobody's word is taken for how long it is or how much it climbs. Its times are a board like any other.
//
// In the data directory:
//   courses/<id>.json   { id, code, race, name, by, copy, at, D, laps, up, owner, state, plays, likes: [player], reports: [{ by, why }], looked }
//   courses/week.json   { week, id, was: [id] }   the course of the week, and those before it
// A player is known as the boards know them (server/numbers.mjs): a hash, never given out. No address is kept. state: '' up, 'hidden' by reports or
// by the owner of the game, 'removed' for good (its race is remembered, so that it can't go up again; nothing else of it is).
//
//   GET  /api/courses?sort=popular|new|liked&len=3|5|8|10&q=&page=   { rows, of, week }
//   POST /api/courses        { key, name, code, by, copy, agree, list, o, l }   put up, with its maker's run   { id: player, s: 'wait', course }
//   POST /api/courses/see    { key, id }          one of them, and whether it is yours, or liked by you
//   POST /api/courses/mine   { key }              those you put up
//   POST /api/courses/down   { key, id }          yours taken down, its times with it
//   POST /api/courses/like   { key, id, on }      one a player
//   POST /api/courses/report { key, id, why }     one a player; HIDE of them and it isn't shown until the owner has looked
//   POST /api/courses/play   { key, id }          raced to the line
//   GET  /api/courses/all                         all of them, those reported first   (the stats page's password)
//   POST /api/courses/mark   { id, act: 'hide' | 'back' | 'remove' }                  (the same)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STARTERS } from '../js/data/starterCourses.js';
import { boardKey, raceIn } from '../js/game/boards.js';
import { okSent } from '../js/game/markCheck.js';
import { okName, shownName } from '../js/game/okName.js';
import { canRace } from '../js/game/ownCheck.js';
import { LONGEST, decodeCourse, encodeCourse } from '../js/game/ownCode.js';
import { cleanDoc } from '../js/game/ownCourse.js';
import { SORTS, WRONGS, factsOf, ofLength } from '../js/game/ownFacts.js';
import { ENGINE } from '../js/sim/engine.js';
import { accountId, deviceId } from './numbers.mjs';

const EACH = 20, MOST = 5000, PAGE = 12, HIDE = 3, DAY = 864e5, HOUR = 36e5;
const ID = /^[a-z0-9-]{3,24}$/, ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
/** the year and week a moment is in, Monday to Sunday, UTC (2026-W53) @param {number} t */
export function weekOf(t) {
  const d = new Date(t), day = (d.getUTCDay() + 6) % 7, thu = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3)), y = thu.getUTCFullYear();
  return `${y}-W${String(1 + Math.floor((thu.getTime() - Date.UTC(y, 0, 1)) / (7 * DAY))).padStart(2, '0')}`;
}

/**
 * @typedef {{ id: string, code: string, race: string, name: string, by: string, copy: boolean, at: number, D: number, laps: number, up: number, owner: string, state: '' | 'hidden' | 'removed',
 *   plays: number, likes: string[], reports: { by: string, why: number }[], looked: boolean, ours?: true }} Rec ours: one of the game's own
 * @typedef {{ id: string, code: string, by: string, copy: boolean, owner: string, race: string, list: boolean }} Up a course waiting for its run to be checked
 * @typedef {[number, Record<string, unknown>]} Said
 */
/** @param {{ dir: string, now: () => number, limited: (key: string, max: number, span?: number) => boolean, log?: (...a: unknown[]) => void, changed?: () => void, each?: number, most?: number }} o */
export function coursesApi({ dir, now, limited, log = () => {}, changed = () => {}, each = EACH, most = MOST }) {
  const root = path.join(dir, 'courses'), file = (/** @type {string} */ id) => path.join(root, `${id}.json`);
  fs.mkdirSync(root, { recursive: true });
  const read = (/** @type {string} */ f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const write = (/** @type {string} */ f, /** @type {unknown} */ x) => { const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(x)); fs.renameSync(tmp, f); };
  /** @type {ReturnType<typeof import('./marks.mjs').marksApi> | null} */ let marks = null;
  /** @type {Map<string, Rec> | null} */ let all = null;
  /** by what their times are kept under @type {Map<string, Rec>} */ const races = new Map();
  /** those whose runs are waiting, by the same @type {Set<string>} */ const waiting = new Set();

  /** every course, read the first time it's asked for */
  function recs() {
    if (all) return all;
    all = new Map();
    for (const f of fs.readdirSync(root)) { const id = f.slice(0, -5), r = f.endsWith('.json') && f !== 'week.json' && ID.test(id) ? read(file(id)) : null; if (r?.id === id && typeof r.race === 'string') all.set(id, r); }
    const own = new Set(STARTERS.map((s) => s.id));
    for (const [id, r] of all) if (r.ours && !own.has(id)) all.delete(id); // (one the game no longer has)
    for (const s of STARTERS) {
      const doc = s.code ? /** @type {{ doc?: import('../js/game/ownCourse.js').OwnDoc }} */ (decodeCourse(s.code)).doc : cleanDoc(s.doc);
      if (!doc || !canRace(doc)) { log('starter course', s.id, 'can\'t be raced'); continue; }
      const was = all.get(s.id);
      all.set(s.id, { ...{ state: /** @type {const} */ (''), plays: 0, likes: [], reports: [], looked: false }, ...was, id: s.id, ...factsOf(doc), code: encodeCourse(doc), by: s.maker, copy: true, at: 0, owner: '', ours: true });
    }
    for (const r of all.values()) races.set(r.race, r);
    return all;
  }
  /** @param {Rec} r */
  const save = (r) => { recs().set(r.id, r); races.set(r.race, r); write(file(r.id), r); changed(); };
  /** @param {Rec} r */
  const gone = (r) => { recs().delete(r.id); races.delete(r.race); fs.rmSync(file(r.id), { force: true }); marks?.drop(r.race); changed(); };
  const shown = () => [...recs().values()].filter((r) => !r.state);
  /** as the game is told of one @param {Rec} r */
  const told = (r) => ({ id: r.id, code: r.code, race: r.race, name: r.name, by: r.by, D: r.D, laps: r.laps, up: r.up, plays: r.plays, likes: r.likes.length, copy: r.copy, at: r.at, ...(r.ours ? { ours: true } : {}) });
  /** and its fastest time, none: 0 @param {Rec} r */
  const fast = (r) => { const t = marks?.best(r.race, r.D) ?? Infinity; return { ...told(r), best: Number.isFinite(t) ? t : 0 }; };

  // --- the course of the week ---------------------------------------------------------------------
  function week() {
    const w = weekOf(now()), kept = read(path.join(root, 'week.json')) ?? { was: [] }, on = kept.week === w ? recs().get(kept.id) : null;
    if (on && !on.state) return on;
    // the most raced and liked of the last two months that hasn't been one lately; with none, the game's own in turn
    const was = [...kept.was ?? [], ...(kept.id ? [kept.id] : [])].slice(-26), up = shown(), fresh = up.filter((r) => !r.ours && now() - r.at < 60 * DAY && r.plays + r.likes.length > 0 && !was.includes(r.id)).sort(SORTS.popular);
    const ours = up.filter((r) => r.ours), pick = fresh[0] ?? ours.find((r) => !was.includes(r.id)) ?? ours.sort((a, b) => was.indexOf(a.id) - was.indexOf(b.id))[0] ?? up.sort(SORTS.popular)[0];
    if (!pick) return null;
    write(path.join(root, 'week.json'), { week: w, id: pick.id, was }); changed();
    return pick;
  }

  // --- the calls ----------------------------------------------------------------------------------
  /** @param {URLSearchParams} q @returns {Said} */
  function list(q) {
    const find = String(q.get('q') ?? '').toLowerCase().trim().slice(0, 40), sort = String(q.get('sort')), len = String(q.get('len') ?? ''), page = Math.max(0, Math.min(1e4, Math.floor(Number(q.get('page'))) || 0));
    const out = shown().filter((r) => ofLength(r.D, len) && (!find || r.name.toLowerCase().includes(find) || r.by.toLowerCase().includes(find))).sort(Object.hasOwn(SORTS, sort) ? SORTS[sort] : SORTS.popular), w = week();
    return [200, { rows: out.slice(page * PAGE, (page + 1) * PAGE).map(told), of: out.length, week: w && fast(w) }];
  }
  /** @param {any} b @param {string[]} ids @param {string} ip @returns {Said} */
  function share(b, ids, ip) {
    if (b.agree !== true) return [400, { error: 'Check the box first.' }];
    const by = shownName(b.by);
    if (!by || !okName(by)) return [400, { error: 'Pick another name.' }];
    const got = typeof b.code === 'string' && b.code.length <= LONGEST ? decodeCourse(b.code) : { bad: 'That isn\'t a course code.' };
    if (!('doc' in got)) return [400, { error: got.bad }];
    if (!canRace(got.doc)) return [400, { error: 'That course can\'t be raced as it is.' }];
    const F = factsOf(got.doc), had = recs().size && races.get(F.race), s = { o: b.o, l: b.l };
    if (had) return [409, had.state === 'removed' ? { error: 'That course was taken down.' } : { error: 'That course is already up.', ...(had.state ? {} : { course: had.id }) }];
    if (waiting.has(F.race)) return [409, { error: 'That course is being checked.' }];
    if (!okSent(s, (c) => raceIn(c) === F.race) || s.o.D !== F.D) return [400, { error: 'Race it to the finish first.' }];
    if (s.l.e !== ENGINE) return [409, { error: 'Reload the page for the newest version, and race it again.' }];
    const mine = [...recs().values()].filter((r) => ids.includes(r.owner) && r.state !== 'removed').length;
    if (mine >= each) return [400, { error: `You have ${each} courses up, the most there can be. Take one down first.` }];
    if (recs().size >= most) return [503, { error: 'There is no room for more courses right now.' }];
    if (limited(`cu:${ip}`, 20, HOUR)) return [429, { error: 'Too many courses at once. Try again later.' }];
    let id; do { id = Array.from(crypto.randomBytes(8), (x) => ABC[x % ABC.length]).join(''); } while (recs().has(id));
    /** @type {Up} */ const up = { id, code: encodeCourse(got.doc), by, copy: b.copy !== false, owner: ids[0], race: F.race, list: b.list === true };
    const name = shownName(b.name), out = /** @type {Said} */ (/** @type {NonNullable<typeof marks>} */ (marks).queued({ id: ids[0], name: name && okName(name) ? name : by, key: boardKey(s.o.c, s.o.div, s.o.D), s, up }, ip));
    if (out[0] === 202) { waiting.add(F.race); out[1].course = id; }
    return out;
  }
  /** Its maker's run has been run again: up it goes, or not. @param {Up} up @param {boolean} ok */
  function landed(up, ok) {
    waiting.delete(up.race);
    const got = ok ? decodeCourse(up.code) : null;
    if (!got || !('doc' in got) || (recs().size && races.has(up.race))) return;
    save({ id: up.id, ...factsOf(got.doc), code: up.code, by: up.by, copy: up.copy, at: now(), owner: up.owner, state: '', plays: 0, likes: [], reports: [], looked: false });
    log('course up', up.id);
  }
  /** @param {Rec} r @param {string[]} ids @param {any} b @param {string} ip @param {string} what @returns {Said | null} */
  function touch(r, ids, b, ip, what) {
    const mine = ids.includes(r.owner), liked = r.likes.some((x) => ids.includes(x));
    if (what === 'see') return [200, { ...fast(r), divs: marks?.divs(r.race, r.D) ?? [], mine, liked, ...(r.state ? { hidden: true } : {}) }];
    if (what === 'down') {
      if (!mine) return [403, { error: 'That course isn\'t yours.' }];
      // (one with reports against it can't be put up afresh to be rid of them)
      if (r.reports.length || r.state) remove(r); else gone(r);
      log('course down', r.id);
      return [200, { ok: true }];
    }
    if (r.state) return null;
    if (what === 'like') {
      if (mine) return [400, { error: 'That one is yours.' }];
      if (b.on === false) { if (liked) save({ ...r, likes: r.likes.filter((x) => !ids.includes(x)) }); } else if (!liked) {
        if (limited(`cl:${ip}`, 60, HOUR) || limited(`cl:${ip} ${r.id}`, 8, HOUR)) return [429, { error: 'Try again later.' }];
        save({ ...r, likes: [...r.likes, ids[0]] });
      }
      const at = /** @type {Rec} */ (recs().get(r.id));
      return [200, { likes: at.likes.length, liked: b.on !== false }];
    }
    if (what === 'report') {
      if (mine || r.reports.some((x) => ids.includes(x.by))) return [200, { ok: true }];
      if (limited(`cr:${ip}`, 12, HOUR)) return [429, { error: 'Try again later.' }];
      if (limited(`cr:${ip} ${r.id}`, 1, HOUR)) return [200, { ok: true }]; // (one place can't hide a course by itself)
      const reports = [...r.reports, { by: ids[0], why: Number.isInteger(b.why) && b.why >= 0 && b.why < WRONGS.length ? b.why : WRONGS.length - 1 }];
      save({ ...r, reports, ...(reports.length >= HIDE && !r.looked && !r.ours ? { state: /** @type {const} */ ('hidden') } : {}) });
      return [200, { ok: true }];
    }
    if (what !== 'play') return null;
    // (a race takes longer than a minute)
    if (!limited(`cp:${ids[0]} ${r.id}`, 1, 60e3) && !limited(`cp:${ip}`, 120, HOUR)) save({ ...r, plays: r.plays + 1 });
    return [200, { ok: true }];
  }
  /** Gone for good, but for what tells it again. @param {Rec} r */
  function remove(r) {
    marks?.drop(r.race);
    save({ ...r, state: 'removed', name: '', by: '', code: '', owner: '', likes: [], reports: [] });
  }

  // --- the owner's ---------------------------------------------------------------------------------
  const waits = (/** @type {Rec} */ r) => r.reports.length > 0 && !r.looked;
  /** @param {any} b @returns {Said} */
  function mark(b) {
    const r = typeof b?.id === 'string' ? recs().get(b.id) : null;
    if (!r || r.state === 'removed') return [404, { error: 'That course is gone.' }];
    if (b.act === 'remove') { if (r.ours) save({ ...r, state: 'hidden', looked: true }); else remove(r); } else if (b.act === 'hide') save({ ...r, state: 'hidden', looked: true }); else if (b.act === 'back') save({ ...r, state: '', looked: true }); else return [400, {}];
    return [200, { ok: true }];
  }

  return {
    /** the course whose times are kept under this, if it is up @param {string} race */
    up(race) { const r = race && recs().size ? races.get(race) : null; return r && r.state !== 'removed' ? { code: r.code, D: r.D } : null; },
    landed,
    /** @param {ReturnType<typeof import('./marks.mjs').marksApi>} m */
    join(m) { marks = m; },
    /** how many the owner has to look at */
    open: () => (all ? [...all.values()].filter(waits).length : [...recs().values()].filter(waits).length),
    /** @param {string} p @param {string | undefined} M @param {URL} url @param {any} b @param {string} ip @param {string | null} uid @returns {Said | null} */
    route(p, M, url, b, ip, uid) {
      if (p === '/api/courses' && M === 'GET') return list(url.searchParams);
      const what = /^\/api\/courses(?:\/(see|mine|down|like|report|play))?$/.exec(p);
      if (!what || M !== 'POST') return null;
      // (someone signed in has what they did before that, too)
      const ids = /** @type {string[]} */ ([uid && accountId(uid), deviceId(b.key)].filter(Boolean));
      if (what[1] === 'see') { const r = recs().get(String(b.id)); return r && r.state !== 'removed' && (!r.state || ids.includes(r.owner)) ? touch(r, ids, b, ip, 'see') : [404, { error: 'That course isn\'t here any more.' }]; }
      if (!ids.length) return [400, { error: 'No player.' }];
      if (!what[1]) return share(b, ids, ip);
      if (what[1] === 'mine') return [200, { rows: [...recs().values()].filter((r) => r.owner && ids.includes(r.owner)).sort(SORTS.new).map((r) => ({ ...told(r), ...(r.state ? { hidden: true } : {}) })) }];
      const r = recs().get(String(b.id));
      return (r && r.state !== 'removed' && touch(r, ids, b, ip, what[1])) || [404, { error: 'That course isn\'t here any more.' }];
    },
    /** the stats page's calls (stats.mjs has its password) @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @param {(req: import('node:http').IncomingMessage) => boolean} allowed */
    desk(req, res, allowed) {
      const url = (req.url ?? '').split('?')[0];
      if (url !== '/api/courses/all' && url !== '/api/courses/mark') return false;
      const say = (/** @type {number} */ code, /** @type {object} */ o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(o)); return true; };
      if (!allowed(req)) return say(401, {});
      if (url === '/api/courses/all') {
        if (req.method !== 'GET') return say(405, {});
        const L = [...recs().values()].filter((r) => r.state !== 'removed').sort((a, b) => Number(waits(b)) - Number(waits(a)) || b.reports.length - a.reports.length || b.at - a.at);
        return say(200, { courses: L.map((r) => ({ ...told(r), code: undefined, race: undefined, state: r.state, looked: r.looked, reports: WRONGS.map((t, i) => [t, r.reports.filter((x) => x.why === i).length]).filter((x) => x[1]) })) });
      }
      if (req.method !== 'POST') return say(405, {});
      let body = '';
      req.on('data', (d) => { if (body.length < 500) body += d; });
      req.on('end', () => { let b = null; try { b = JSON.parse(body); } catch { /* not ours */ } try { say(...mark(b)); } catch (e) { log('courses', /** @type {Error} */ (e).message); say(500, {}); } });
      return true;
    },
  };
}
