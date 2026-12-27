// Shared results: a small record of a race for whoever has the link, its page, and the picture the link shows where it is sent.
//
//   POST /api/share { s, note?, col? }   kept: { id }        s: js/game/shareCard.js Shared; note: the race, to run it again (js/game/runLog.js)
//   GET  /api/share/<id>                 { s, note, col }    for the game: ?race=<id> puts you in that race
//   GET  /api/r/<id>                         the page a link opens
//   GET  /api/r/<id>.png                     its picture, drawn here (sharePic.mjs)
//
// In the data directory: share/<day>/<id>, one file each, some 0.3 to 6 KB. An id starts with the day it was made, so nothing has to be looked
// up, and a day's directory goes whole after 90 days. Nothing about who made it is kept: no account, no address. What is sent is never shown as
// it came: numbers are checked, lines are cleaned (okShared), and a picture is never taken.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { KEPT_DAYS, WIDE, cardOf, okShared, wordsOf } from '../js/game/shareCard.js';
import { dayOf } from '../js/game/daily.js';
import { okRace } from '../js/game/runLog.js';
import { okName } from '../js/game/okName.js';
import { courseFor } from '../js/data/courses.js';
import { esc } from '../js/util.js';
import { NOTE, TITLE, page } from '../scripts/sitePage.mjs';
import { drawShared, readPng } from './sharePic.mjs';

/** the most a day is given: links, and bytes of races to run again; what one address makes in an hour; pictures kept ready */
const A_DAY = 3000, BYTES = 12e6, AN_HOUR = 30, READY = 60;
const ABC = 'abcdefghijkmnpqrstuvwxyz23456789';
const FINISH = new URL('../img/finish/', import.meta.url);
const idOf = (day) => day.toString(36).padStart(4, '0') + [...crypto.randomBytes(8)].map((b) => ABC[b & 31]).join('');
/** a name in a race as the game makes them */ const PLAIN = /^[\p{L}\p{M}\p{N} .,'’&()/:–-]{0,80}$/u;
const HEX = /^#[0-9a-f]{6}$/i;
const dayIn = (id) => (/^[0-9a-z]{4}[a-z2-9]{8}$/.test(id) ? parseInt(id.slice(0, 4), 36) : null);

/** the race as it was sent, or null: one the game could have made, with nobody in it whose name isn't fit to be seen @param {any} b */
function raceOf(b) {
  const o = b.note, col = b.col;
  if (!okRace(o) || !Array.isArray(col) || col.length !== o.tm.length || !col.every((c) => Array.isArray(c) && c.length === 2 && c.every((x) => HEX.test(x)))) return null;
  // (first and last names are what they are in runLog.js ATH's order, after the team, the two numbers and ENT's five)
  if (![o.mn, ...o.tn, ...o.R.map((r) => `${r[9]} ${r[10]}`)].every((t) => PLAIN.test(t) && okName(t))) return null;
  const { c, temp, div, D, seed, rd, sc, mn, fc, wd, me, tm, tn, R } = o;
  return { note: { c, temp, div, D, seed, rd, sc, mn, ...(fc ? { fc } : {}), ...(wd ? { wd } : {}), me, tm, tn, R }, col };
}

export function shareApi({ dir, now = () => Date.now(), limited, log = () => {}, home = '', trustProxy = false }) {
  const root = path.join(dir, 'share'), at = (day) => path.join(root, String(day)), file = (id) => path.join(at(dayIn(id)), id);
  fs.mkdirSync(root, { recursive: true });
  /** today so far */ let today = { day: -1, n: 0, bytes: 0 };
  function sweep(day) {
    for (const d of fs.readdirSync(root)) if (/^\d+$/.test(d) && Number(d) < day - KEPT_DAYS) fs.rmSync(path.join(root, d), { recursive: true, force: true });
    fs.mkdirSync(at(day), { recursive: true });
    today = { day, n: 0, bytes: 0 };
    for (const f of fs.readdirSync(at(day))) { today.n++; today.bytes += fs.statSync(path.join(at(day), f)).size; }
  }
  sweep(dayOf(now()));
  /** what a link is of, or null: never was, or its time is over @param {string} id @returns {{ s: import('../js/game/shareCard.js').Shared, note?: any, col?: any } | null} */
  function read(id) {
    const day = dayIn(id), t = dayOf(now());
    if (day === null || day > t || day < t - KEPT_DAYS) return null;
    try { return JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(file(id))).toString('utf8')); } catch { return null; }
  }
  function keep(b, ip) {
    const t = now(), s = okShared(b.s, t);
    if (!s) return [400, { error: "That result can't be shared." }];
    if (limited('sh:' + ip, AN_HOUR, 36e5)) return [429, { error: 'Too many links at once. Try again later.' }];
    const day = dayOf(t); if (day !== today.day) sweep(day);
    if (today.n >= A_DAY) return [503, { error: 'Too many links today. Try again tomorrow.' }];
    const race = s.k === 'run' && s.day === null && today.bytes < BYTES ? raceOf(b) : null;
    if (race && race.note.c !== s.c) return [400, { error: "That result can't be shared." }];
    const z = zlib.brotliCompressSync(Buffer.from(JSON.stringify({ s, ...race })), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }), id = idOf(day), f = file(id);
    fs.writeFileSync(f + '.tmp', z); fs.renameSync(f + '.tmp', f);
    today.n++; today.bytes += z.length;
    return [200, { id }];
  }

  // --- the picture
  /** @type {Map<string, Promise<Buffer>>} */ const ready = new Map();
  let arches = null;
  const finishes = new Map();
  function finish(id) {
    let f = finishes.get(id);
    if (!f) {
      try { f = readPng(fs.readFileSync(new URL(`${id}.png`, FINISH))); } catch { if (id === 'any') throw new Error('img/finish/any.png is missing'); return finish('any'); }
      if (finishes.size > 24) finishes.delete(finishes.keys().next().value);
      finishes.set(id, f);
      f.arch = (arches ??= JSON.parse(fs.readFileSync(new URL('arch.json', FINISH), 'utf8')))[id] ?? null;
    }
    return f;
  }
  /** drawn one after another, whoever asks: the last ones are kept */ let line = Promise.resolve();
  function picture(id, c) {
    const key = `${id}${c.hide}`, was = ready.get(key);
    if (was) return was;
    const f = finish(c.hide ? 'any' : c.c), p = line.then(() => drawShared(c, f, f.arch));
    line = p.then(() => {}, () => {});
    ready.set(key, p); p.catch(() => ready.delete(key));
    if (ready.size > READY) ready.delete(ready.keys().next().value);
    return p;
  }

  // --- the page
  /** @param {string} at the site's address, a / at its end */
  function pageOf(at, id, x) {
    const { s } = x, c = cardOf(s, now()), url = `${at}api/r/${id}`, title = wordsOf(c), course = courseFor(s.c), where = c.hide ? '' : `${course.name}, ${course.place.startsWith(course.name) ? course.place.slice(course.name.length).replace(/^, /, '') : course.place}`;
    const day = s.day !== null, can = day || !!x.note, line = c.hide ? `Race of the day, ${c.race}. The course is a surprise until you open it.` : `${where}. ${c.race}.`;
    const go = can ? `Beat ${c.big}` : 'Race this course', hint = day ? 'Same course, field, weather and runner.' : 'You get the same field, weather and runner.';
    return page({
      title, about: line, url, img: `${url}.png${day && !c.hide ? '?d=1' : ''}`, alt: `${title}. ${c.course}`, robots: 'noindex', nav: `<a href="/">${TITLE}</a>`, h1: c.name, sub: `${title.slice(c.name.length + 2)}. ${c.course}`, foot: `<p><a href="/?race=${id}&amp;report=1">Report this page</a></p><p>This link works for ${KEPT_DAYS} days.</p><p>${NOTE}</p>`,
      main: `<img class="pic" src="/api/r/${id}.png${day && !c.hide ? '?d=1' : ''}" width="${WIDE.w}" height="${WIDE.h}" alt="${esc(`${title}. ${c.course}, ${c.race}`)}">
<a class="go" href="/?race=${id}">${esc(go)}</a>
<p>${can ? hint : ''}</p>
<p><a href="/">See the rest of the game</a></p>`,
    });
  }
  const goneHtml = (at) => page({ title: TITLE, about: 'This shared race is gone.', url: at, img: `${at}img/og-2.png`, alt: 'A cross country race in Harrier', robots: 'noindex', nav: `<a href="/">${TITLE}</a>`, h1: 'This race is gone', sub: `A shared race is kept for ${KEPT_DAYS} days.`, foot: `<p>${NOTE}</p>`,
    main: '<p>You can still run one of your own.</p>\n<a class="go" href="/">Play Harrier</a>' });

  return {
    keep, read,
    /** @returns {[number, object] | null} */
    route(p, M, b, ip) {
      if (p === '/api/share' && M === 'POST') return keep(b, ip);
      const id = /^\/api\/share\/([0-9a-z]{12})$/.exec(p)?.[1];
      if (!id || M !== 'GET') return null;
      const x = read(id);
      return x ? [200, x] : [404, { error: 'This race is gone.' }];
    },
    /** the pages: /api/r/... (under /api/, which every web server in front of this sends on already) @returns {boolean} whether it was one */
    page(req, res) {
      const { pathname } = new URL(req.url, 'http://x'), m = /^\/api\/r\/([^/]{0,40}?)(\.png)?\/?$/.exec(pathname);
      if (!m && !pathname.startsWith('/api/r/')) return false;
      const head = (code, type, age, n) => res.writeHead(code, { 'content-type': type, 'cache-control': age, 'x-content-type-options': 'nosniff', 'content-length': n });
      const send = (code, type, age, body) => { const b = Buffer.from(body); head(code, type, age, b.length); res.end(req.method === 'HEAD' ? undefined : b); };
      if (req.method !== 'GET' && req.method !== 'HEAD') { send(405, 'text/plain; charset=utf-8', 'no-store', 'No.'); return true; }
      const x = m && read(m[1]), site = `${(home || `http://${/^[\w.:-]{1,80}$/.exec(req.headers.host ?? '')?.[0] ?? 'localhost'}`).replace(/\/$/, '')}/`;
      if (!m || !x) { send(404, 'text/html; charset=utf-8', 'no-store', goneHtml(site)); return true; }
      if (!m[2]) { send(200, 'text/html; charset=utf-8', 'public, max-age=300', pageOf(site, m[1], x)); return true; }
      const ip = (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?', c = cardOf(x.s, now());
      if (!ready.has(`${m[1]}${c.hide}`) && limited('sp:' + ip, 60, 60e3)) { send(429, 'text/plain; charset=utf-8', 'no-store', 'Try again in a minute.'); return true; }
      picture(m[1], c).then((b) => send(200, 'image/png', c.hide ? 'public, max-age=300' : 'public, max-age=604800', b), (e) => { log('share picture', e.message); send(500, 'text/plain; charset=utf-8', 'no-store', 'No picture.'); });
      return true;
    },
  };
}
