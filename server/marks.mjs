// All players' records on the game's own server (part of server/accounts.mjs). A run is sent with its race and all the
// player did in it; it waits its turn, is run again here (markWorker.mjs), and is listed only if it comes out the same.
//
// In the data directory:
//   marks/boards/<hash>.json   { key, rows: [{ id, n, rn, r, t, d, e }] }   the best, in order
//   marks/by/<id>.json         { n, boards: [key] }                      a player's name and where they're listed
//   marks/queue/<n>-<id>.json  runs still to be checked (they outlive a restart); gone once they are
// A run on a course somebody made (server/courses.mjs) goes the same way, with the course as this server holds it; one that is to be
// shared goes up only once its maker's own run on it has come out right.
// A player is known by a key their game makes up (only its hash is kept), or by their account when signed in.
//
//   GET  /api/marks?b=<board>&me=<id>     a board: rows, how many, your place
//   POST /api/marks   { key, name, b, o | day | same, l }   a run      { id, s: 'wait' | 'slow' | 'own' }
//   GET  /api/marks/run?me=<id>&b=<board>            how it went  { s: 'wait' | 'ok' | 'no' | '', no: your number }
//   POST /api/marks/name { key, name }    listed under another name
//   POST /api/marks/clear { key }         all your marks taken down
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { DIVISIONS } from '../js/data/courses.js';
import { dayOf as today } from '../js/game/daily.js';
import { anyRoute, boardKey, dayKey, faster, keeps, okKey, plainKey, raceIn, wxKey } from '../js/game/boards.js';
import { ENGINE } from '../js/sim/engine.js';
import { okSent } from '../js/game/markCheck.js';
import { wxAt } from '../js/sim/forecast.js';
import { accountId, deviceId } from './numbers.mjs';
import { okName, shownName } from '../js/game/okName.js';

const QUEUE = 300, EACH = 3, BOARDS = 20000, SHOWN = 100;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const isId = (s) => typeof s === 'string' && /^[ad][0-9a-f]{16}$/.test(s);

/** @param {{ made?: { up(race: string): { code: string, D: number } | null, landed(up: any, ok: boolean): void } }} o made: the courses made and shared */
export function marksApi({ dir, numbers, made = { up: () => null, landed() {} }, now, limited, log, changed, slow = 90e3, perHour = 30 }) {
  const at = (...p) => path.join(dir, 'marks', ...p);
  for (const d of ['boards', 'by', 'queue']) fs.mkdirSync(at(d), { recursive: true });
  const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const write = (f, x) => { const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(x)); fs.renameSync(tmp, f); };
  const gone = (f) => { try { fs.unlinkSync(f); } catch { /* already */ } };

  /** every board, in memory; and which there are for a race, over all of its course's routes */
  const boards = new Map(), kin = new Map();
  const add = (B) => { boards.set(B.key, B); const k = anyRoute(B.key); kin.set(k, [...(kin.get(k) ?? []), B.key]); return B; };
  for (const f of fs.readdirSync(at('boards'))) if (f.endsWith('.json')) { const B = read(at('boards', f), null); if (okKey(B?.key) && Array.isArray(B.rows)) add(B); }
  const save = (B) => { write(at('boards', sha(B.key).slice(0, 32) + '.json'), B); changed(); };
  const byFile = (id) => at('by', id + '.json');
  const who = (id) => read(byFile(id), { n: '', boards: [] });

  // --- the queue -------------------------------------------------------------------------------------
  const queue = fs.readdirSync(at('queue')).filter((f) => f.endsWith('.json')).sort();
  const waits = queue.map((f) => { const x = read(at('queue', f), {}); return { f, id: x.id, key: x.key, up: !!x.up }; });
  let seq = Number(queue.at(-1)?.split('-')[0] ?? 0), worker = null, busy = false, idle = null, closed = false;
  const said = new Map(); // how the last ones went, by player and board
  const say = (id, key, s) => { changed(); said.delete(id + key); said.set(id + key, s); if (said.size > 2000) said.delete(said.keys().next().value); };
  const stop = () => { const w = worker; worker = null; void w?.terminate(); };

  /** one run checked: what it was, or null @returns {Promise<object | null>} */
  const check = (s, code) => new Promise((res) => {
    clearTimeout(idle);
    worker ??= new Worker(new URL('./markWorker.mjs', import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 512 } });
    const w = worker;
    const end = (x, bad) => { clearTimeout(t); for (const k of ['message', 'error', 'exit']) w.removeAllListeners(k); if (bad) stop(); else { w.unref(); idle = setTimeout(stop, 60e3).unref(); } res(x); };
    const t = setTimeout(() => end(null, true), slow);
    w.once('message', (x) => end(x, false)); w.once('error', () => end(null, true)); w.once('exit', () => end(null, true)); w.ref();
    w.postMessage({ s, code });
  });
  async function work() {
    if (busy) return;
    busy = true;
    for (let q; !closed && (q = waits[0]);) {
      const x = read(at('queue', q.f), null), t0 = now();
      const c = x ? await check(x.s, x.up?.code ?? made.up(raceOn(x.key))?.code) : null;
      if (closed) break;
      // (taken off by the player meanwhile: it isn't the first any more)
      if (waits[0] === q) { waits.shift(); gone(at('queue', q.f)); settle(x, c); log('mark', q.key, c ? c.t : 'no', now() - t0, 'ms'); }
    }
    busy = false;
  }
  /** the made course a board is of, or '' @param {string} key */
  const raceOn = (key) => (key[0] === 'o' ? key.split('|')[1] : '');
  function settle(x, c) {
    const ok = !!x && !!c && c.key === x.key && x.s.l.e === ENGINE;
    if (x?.up) made.landed(x.up, ok);
    if (!ok) { if (x) say(x.id, x.key, 'no'); return; }
    if (x.up ? !x.up.list : raceOn(x.key) && !made.up(raceOn(x.key))) { say(x.id, x.key, 'ok'); return; } // (its maker's times aren't put up; or the course was taken down meanwhile)
    const row = { id: x.id, n: x.name, rn: okName(c.rn) ? shownName(c.rn) : '', r: c.r, t: c.t, d: x.d, e: x.s.l.e, ...(c.wx ? { w: c.wx } : {}) };
    place(x.key, row);
    if (c.wx) place(wxKey(x.key, c.wx), row); // (and on the board of its weather)
    say(x.id, x.key, 'ok');
  }
  /** would this time be listed? '' or why not */
  function no(key, id, t) {
    const B = boards.get(key), mine = B?.rows.find((r) => r.id === id);
    if (!B) return boards.size >= BOARDS ? 'slow' : '';
    if (mine && (key[0] === 'd' || mine.t <= Math.round(t * 100) / 100)) return 'own'; // (the race of the day: the first try is the one that counts)
    return B.rows.length >= keeps(key) && t >= B.rows[B.rows.length - 1].t ? 'slow' : '';
  }
  function place(key, row) {
    if (no(key, row.id, row.t)) return;
    const B = boards.get(key) ?? add({ key, rows: [] });
    const out = [...B.rows.filter((r) => r.id !== row.id), row].sort(faster), cut = out.splice(keeps(key));
    B.rows = out; save(B);
    const P = who(row.id);
    numbers.give(row.id);
    write(byFile(row.id), { n: row.n, boards: [...new Set([...P.boards, key])] });
    for (const r of cut) { const p = who(r.id); write(byFile(r.id), { ...p, boards: p.boards.filter((k) => k !== key) }); }
  }
  /** a player's marks, each given to f; what it gives back stays */
  function each(id, f) {
    const P = who(id);
    for (const k of P.boards) { const B = boards.get(k); if (B) { B.rows = B.rows.flatMap((r) => (r.id === id ? f(r) : [r])); save(B); } }
    return P;
  }
  function clear(id) {
    each(id, () => []); gone(byFile(id));
    for (let i = waits.length - 1; i >= 0; i--) if (waits[i].id === id && !waits[i].up) { gone(at('queue', waits[i].f)); waits.splice(i, 1); }
  }

  // --- the calls ------------------------------------------------------------------------------------
  /** the best on a course somebody made, in any division @param {string} race @param {number} D */
  const best = (race, D) => Object.keys(DIVISIONS).reduce((t, d) => Math.min(t, boards.get(`o|${race}|${d}|${D}`)?.rows[0]?.t ?? Infinity), Infinity);
  /** the divisions with times on it @param {string} race @param {number} D */
  const divs = (race, D) => Object.keys(DIVISIONS).filter((d) => boards.get(`o|${race}|${d}|${D}`)?.rows.length);
  /** and all of its boards taken away @param {string} race */
  function drop(race) {
    for (const B of [...boards.values()]) if (raceOn(B.key) === race) { boards.delete(B.key); kin.delete(anyRoute(B.key)); gone(at('boards', sha(B.key).slice(0, 32) + '.json')); }
    changed();
  }
  function board(key, me) {
    const B = boards.get(key), rows = B?.rows ?? [], i = rows.findIndex((r) => r.id === me), mine = kin.get(anyRoute(key)) ?? [];
    const shown = rows.slice(0, SHOWN);
    if (i >= SHOWN) shown.push(rows[i]);
    const stem = plainKey(key)[0] === 'x' ? plainKey(key).split('|') : null;
    const Ds = stem ? [...new Set([...boards.values()].flatMap((b) => { const p = b.key.split('|'); return b.rows.length && p[0] === 'x' && p[1] === stem[1] && p[3] === stem[3] ? [+p[4]] : []; }))] : [];
    const told = (l) => l.map((r) => ({ ...r, no: numbers.of(r.id) }));
    return { rows: told(shown), of: rows.length, me: i < 0 ? null : i + 1, old: mine.filter((k) => k !== key).map((k) => told(boards.get(k).rows.slice(0, 10))).filter((r) => r.length), Ds };
  }
  function send(b, id, ip) {
    let s = Number.isInteger(b.day) ? { day: b.day, l: b.l } : { o: b.o, l: b.l };
    if (typeof b.same === 'string') s = { same: b.same, l: b.l };
    const name = shownName(b.name);
    if (!name || !okName(name)) return [400, { error: 'Pick another name.' }];
    if (!okSent(s, (c) => made.up(raceIn(c))?.D === s.o.D)) return [400, { error: "That run can't be read." }];
    if (s.l.e !== ENGINE) return [409, { error: 'Reload the page for the newest version.' }];
    const key = s.same ?? (s.day != null ? dayKey(s.day) : boardKey(s.o.c, s.o.div, s.o.D));
    if (key !== b.b || !okKey(key)) return [400, { error: "That run isn't for that board." }];
    if (s.day != null && s.day !== today(now()) && s.day !== today(now() - 36e5)) return [400, { error: 'That day is over.' }];
    // (one that isn't your best there may still be your best in its weather; whether it was that weather is seen when it's run again)
    const wx = s.o && key[0] === 'x' ? wxAt({ id: s.o.c }, s.o.fc?.type) : null, all = no(key, id, s.l.t), why = all && wx ? no(wxKey(key, wx), id, s.l.t) : all;
    if (why) return [200, { id, s: why }];
    return queued({ id, name, key, s }, ip);
  }
  /** a run to be checked @param {{ id: string, name: string, key: string, s: any, up?: any }} x @param {string} ip @returns {[number, object]} */
  function queued({ id, name, key, s, up }, ip) {
    if (waits.length >= QUEUE) return [503, { error: 'Too many runs are waiting. Try again later.' }];
    if (waits.filter((q) => q.id === id).length >= EACH || limited('mk:' + id, perHour, 36e5) || limited('mi:' + ip, perHour * 4, 36e5)) return [429, { error: 'Too many runs at once. Try again later.' }];
    const f = `${String(++seq).padStart(9, '0')}-${id}.json`;
    write(at('queue', f), { id, name, key, d: new Date(now()).toISOString().slice(0, 10), s, ...(up ? { up } : {}) });
    waits.push({ f, id, key, up: !!up }); say(id, key, 'wait'); void work();
    return [202, { id, s: 'wait' }];
  }
  /** who is asking: their account, or the key their game holds */
  function idOf(b, uid) {
    const own = deviceId(b.key);
    if (!uid) return own;
    const id = accountId(uid);
    // signed in since: what they had set comes along
    if (own && fs.existsSync(byFile(own))) {
      const P = who(own), rows = P.boards.flatMap((k) => (boards.get(k)?.rows ?? []).filter((r) => r.id === own).map((r) => [k, r]));
      clear(own);
      for (const [k, r] of rows) place(k, { ...r, id });
    }
    return id;
  }
  void work();
  return {
    queued, best, divs, drop,
    /** @returns {[number, object] | null} */
    route(p, M, url, b, ip, uid) {
      const q = (k) => url.searchParams.get(k);
      if (M === 'GET') {
        const key = q('b'), me = q('me');
        if (!okKey(key) || (p === '/api/marks' && raceOn(key) && !made.up(raceOn(key)))) return [400, { error: 'No such board.' }];
        if (p === '/api/marks') return [200, board(key, me)];
        if (p === '/api/marks/run') return [200, isId(me) ? { s: said.get(me + key) ?? '', no: numbers.of(me) } : { s: '' }];
        return null;
      }
      if (M !== 'POST' || !/^\/api\/marks(\/name|\/clear)?$/.test(p)) return null;
      const id = idOf(b, uid);
      if (!id) return [400, { error: 'No player.' }];
      if (p === '/api/marks') return send(b, id, ip);
      if (limited('mn:' + ip, 20, 36e5)) return [429, { error: 'Try again later.' }];
      if (p === '/api/marks/clear') { clear(id); log('marks cleared'); return [200, { id }]; }
      const n = shownName(b.name);
      if (!n || !okName(n)) return [400, { error: 'Pick another name.' }];
      const P = each(id, (r) => [{ ...r, n }]);
      if (P.boards.length) write(byFile(id), { ...P, n });
      return [200, { id }];
    },
    close() { closed = true; clearTimeout(idle); stop(); },
  };
}
