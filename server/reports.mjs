// "Report a problem" (js/ui/report.js): what players say went wrong, kept for the owner, who reads them on the stats page.
//
//   POST /api/report { key, text, ctx, trail, errors, screen, ua, build, at, shot }   from the game
//   GET  /api/reports                                       all of them, the newest first   (the stats page's password)
//   POST /api/reports/done { id, done } | { id, gone: true }   dealt with, or taken away     (the same)
//
// In the data directory: reports/<id>.json, one file each, with its picture in it. No account or address is kept. At most KEEP of them: past
// that the oldest one dealt with goes, or the oldest of all.
import fs from 'node:fs';
import path from 'node:path';

const KEEP = 500, A_DAY = 200, AN_HOUR = 12, BIGGEST = 200e3;
const ID = /^[0-9a-z]{8,9}-[a-z0-9]{8,20}$/, KEY = /^[a-z0-9]{8,20}$/, SHOT = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

/** a line of text as far as it goes, with nothing in it that isn't text @param {unknown} v @param {number} n */
// eslint-disable-next-line no-control-regex
const line = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, n).trim() : '');
/** @param {unknown} v @param {number} n @param {number} len */
const lines = (v, n, len) => (Array.isArray(v) ? v.slice(-n).map((x) => line(x, len)).filter(Boolean) : []);

/** @typedef {{ id: string, at: number, text: string, ctx: Record<string, string>, trail: string[], errors: string[], screen: string, ua: string, build: string, shot: string, done: boolean }} Report */

/** What is kept of a report, or null: it says nothing. @param {any} b @param {number} t @returns {Report | null} */
export function okReport(b, t) {
  const text = line(b?.text, 2000);
  if (!text || typeof b.key !== 'string' || !KEY.test(b.key)) return null;
  /** @type {Record<string, string>} */ const ctx = {};
  for (const [k, v] of Object.entries(b.ctx && typeof b.ctx === 'object' ? b.ctx : {}).slice(0, 12)) {
    if (/^[a-z]{1,12}$/i.test(k) && k !== 'constructor' && ['string', 'number', 'boolean'].includes(typeof v)) ctx[k] = line(String(v), 80);
  }
  // (one that waited on the device says when it was written; not in the future, and not more than a year back)
  const said = Date.parse(b.at), at = said > t - 365 * 864e5 && said < t ? said : t;
  return { id: `${t.toString(36)}-${b.key}`, at, text, ctx, trail: lines(b.trail, 12, 80), errors: lines(b.errors, 8, 300), screen: line(b.screen, 40), ua: line(b.ua, 200), build: line(b.build, 80),
    shot: typeof b.shot === 'string' && b.shot.length < 130e3 && SHOT.test(b.shot) ? b.shot : '', done: false };
}

/**
 * @param {{ dir: string, allowed: (req: import('node:http').IncomingMessage) => boolean, ipOf: (req: import('node:http').IncomingMessage) => string,
 *   origins?: string[] | null, log?: (...a: unknown[]) => void, now?: () => number, keep?: number }} o
 */
export function reportsApi({ dir, allowed, ipOf, origins = null, log = () => {}, now = () => Date.now(), keep = KEEP }) {
  const root = path.join(dir, 'reports'), file = (/** @type {string} */ id) => path.join(root, `${id}.json`);
  fs.mkdirSync(root, { recursive: true });
  /** @type {Map<string, Report>} each with its picture left on the disk */ const all = new Map();
  const slim = (/** @type {Report} */ r) => ({ ...r, shot: r.shot ? 'yes' : '' });
  /** @param {string} id @returns {Report | null} */
  const read = (id) => { try { return JSON.parse(fs.readFileSync(file(id), 'utf8')); } catch { return null; } };
  for (const f of fs.readdirSync(root).sort()) { const id = f.replace(/\.json$/, ''), r = ID.test(id) ? read(id) : null; if (r) all.set(id, slim(r)); }
  /** @param {Report} r */
  const write = (r) => { const tmp = `${file(r.id)}.tmp`; fs.writeFileSync(tmp, JSON.stringify(r)); fs.renameSync(tmp, file(r.id)); all.set(r.id, slim(r)); };
  /** @param {string} id */
  const drop = (id) => { all.delete(id); fs.rmSync(file(id), { force: true }); };
  /** when each address sent one in the last hour (in memory only) @type {Map<string, number[]>} */ const sent = new Map();
  let day = 0, today = 0;

  /** @param {any} b @param {string} ip @returns {[number, object]} */
  function take(b, ip) {
    const t = now(), r = okReport(b, t);
    if (!r) return [400, { error: 'Write a line about what went wrong first.' }];
    // (sent again because the answer was lost on the way: it is here already)
    for (const id of all.keys()) if (id.endsWith(`-${b.key}`)) return [200, { ok: true }];
    const mine = (sent.get(ip) ?? []).filter((x) => t - x < 36e5), d = Math.floor(t / 864e5);
    if (d !== day) { day = d; today = 0; sent.clear(); }
    if (mine.length >= AN_HOUR || today >= A_DAY) return [429, { error: 'Too many reports for now.' }];
    sent.set(ip, [...mine, t]); today++;
    while (all.size >= keep) drop(([...all.values()].find((x) => x.done) ?? [...all.values()][0]).id);
    write(r);
    return [200, { ok: true }];
  }
  /** @param {any} b @returns {[number, object]} */
  function mark(b) {
    const r = typeof b?.id === 'string' && all.has(b.id) ? read(b.id) : null;
    if (!r) return [404, { error: 'That report is gone.' }];
    if (b.gone === true) drop(r.id); else write({ ...r, done: b.done === true });
    return [200, { ok: true }];
  }

  return Object.assign(/** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @returns {boolean} */ (req, res) => {
    const url = (req.url ?? '').split('?')[0], M = req.method;
    if (url !== '/api/report' && url !== '/api/reports' && url !== '/api/reports/done') return false;
    /** @type {Record<string, string>} */ const head = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'Origin' };
    const say = (/** @type {number} */ code, /** @type {object} */ o) => { res.writeHead(code, head); res.end(JSON.stringify(o)); return true; };
    const o = req.headers.origin;
    if (o && origins && !origins.includes(String(o))) return say(403, { error: 'Origin not allowed.' });
    if (url === '/api/reports') {
      if (!allowed(req)) return say(401, {});
      if (M !== 'GET') return say(405, {});
      const id = /[?&]shot=([0-9a-z-]+)/.exec(req.url ?? '')?.[1];
      return id ? say(200, { shot: (all.has(id) && read(id)?.shot) || '' }) : say(200, { reports: [...all.values()].reverse() });
    }
    // (the game may be on another address than its server, when it's tried out)
    if (o && url === '/api/report') Object.assign(head, { 'access-control-allow-origin': String(o), 'access-control-allow-headers': 'content-type' });
    if (M === 'OPTIONS') return say(200, {});
    if (M !== 'POST') return say(405, {});
    if (url === '/api/reports/done' && !allowed(req)) return say(401, {});
    /** @type {Buffer[]} */ const parts = []; let size = 0;
    req.on('data', (d) => { size += d.length; if (size <= BIGGEST) parts.push(Buffer.from(d)); });
    req.on('end', () => {
      if (size > BIGGEST) return void say(413, { error: 'Too big.' });
      let b = null; try { b = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { /* not ours */ }
      try { say(...(url === '/api/report' ? take(b, ipOf(req)) : mark(b))); } catch (e) { log('report', /** @type {Error} */ (e).message); say(500, { error: 'Something went wrong.' }); }
    });
    return true;
  }, { open: () => [...all.values()].filter((r) => !r.done).length });
}
