// Finding an online race: the list of open races (public lobbies), with a search box, and
// quick join, which puts you in the fullest open race or starts a public one. The lists come
// from js/net/directory.js; lobby.js does the joining and hosting (passed in as `d`).

import { $, esc } from '../util.js';
import { DIVISIONS, courseById, eventName } from '../data/courses.js';
import { pickTransport, openRoom } from '../net/transport.js';
import { DIR_CODE, Browser, bestOpen, isOpen } from '../net/directory.js';
import { CHECKS, onlineFields } from './quickMulti.js';

/** @typedef {import('./screenTypes.js').App} App */
/** A public race as the directory lists it (js/net/directory.js cleanListing). @typedef {import('../net/directory.js').Listing} Listing */
/**
 * What lobby.js lends: its flow guard, and the ways out.
 * @typedef {{ flow(): number, stale(f: number): boolean, back(note?: string): void,
 *   join(code: string, opts?: { quick: string[] }): void, host(opts: { pub: boolean }): void,
 *   connecting(text: string, onCancel: () => void): void }} Deps
 */

// LOOK_MS: how long quick join listens for open races before it decides (listings are refreshed
// every few seconds, and the first list usually comes at once). MIN_MS: it waits at least this
// long, so a fuller race heard a moment later still wins.
const LOOK_MS = 3500, MIN_MS = 1200;
const LOOKING = '<p class="mp-wait-line"><span class="mp-spin"></span>Looking for races…</p>';

/** the words a listing is shown and searched by @param {Listing} x */
function describe(x) {
  const c = courseById(x.place), D = DIVISIONS[x.div], trk = x.kind === 'track';
  const field = onlineFields(D.tier, trk, c).find((f) => f.k === x.field)?.label ?? '';
  return { title: x.nm || `${x.host}'s race`, host: x.host, where: c?.name ?? '', race: `${D.label}${trk ? `, ${eventName(x.ev)}` : ''}`,
    short: D.short, field };
}
/** @param {Listing} x @param {string} q */
function matches(x, q) {
  const d = describe(x);
  const hay = [d.title, d.host, d.where, d.race, d.short, d.field, x.kind === 'track' ? 'track' : 'cross country xc'].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

async function openDir() {
  const tr = await pickTransport();
  if (!tr) return null;
  try { return await openRoom(tr, DIR_CODE); } catch (e) { console.warn(e); return null; }
}

/** @param {Listing} x */
function rowHtml(x) {
  const w = describe(x), open = isOpen(x);
  const state = x.ph === 'race' ? '. Racing now' : '. On the results';
  return `<li><button class="mp-row-btn" data-code="${esc(x.code)}"${open ? '' : ' disabled'}>
        <b>${esc(w.title)}</b><span class="mp-n">${x.n} of ${x.max}</span>
        <small>${esc(w.where)}. ${esc(w.race)}. ${esc(w.field)}.</small>
        <small>Host: ${esc(w.host)}${open ? '' : state}</small></button></li>`;
}

/** @param {App} app @param {Deps} d */
export async function browseRaces(app, d) {
  const f = d.flow();
  /** @type {Browser | null} */
  let B = null;
  let q = '', first = true;
  const stop = () => { B?.stop(); B = null; };
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button></div>
      <h2>Open races</h2>
      <p class="lead">Races anyone can join. Tap one to go in.</p>
    </div></div>
    <div class="page"><div class="page-in mp-lobby">
      <div class="mp-search"><label class="label" for="br-q">Search</label><input type="search" id="br-q" autocomplete="off" placeholder="Course, division, event or host"></div>
      <div id="br-list">${LOOKING}</div>
      <div class="btn-row"><button class="btn go" data-o="quick">Quick join</button><button class="btn" data-o="host">Host a race</button></div>
    </div></div>`, 'mp-browse');
  const page = $('#scr-page');
  page.onchange = page.onkeydown = null;
  const draw = () => {
    const el = $('#br-list'); if (!el || !B) return;
    /** @type {Listing[]} */
    const all = B.list(), shown = all.filter((x) => matches(x, q));
    if (!all.length) {
      el.innerHTML = first ? LOOKING : '<p>No open races right now. Host one, or quick join to start one others can find.</p>';
    } else el.innerHTML = shown.length ? `<ul class="mp-browse">${shown.map(rowHtml).join('')}</ul>` : `<p>No open race matches "${esc(q)}".</p>`;
  };
  page.onclick = (/** @type {MouseEvent} */ e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button'); if (!b) return;
    const o = b.dataset.o, code = b.dataset.code;
    if (o === 'back') { d.flow(); stop(); d.back(); return; }
    if (o === 'quick' || o === 'host' || code) stop();
    if (o === 'quick') void quickJoin(app, d);
    else if (o === 'host') d.host({ pub: true });
    else if (code) d.join(code);
  };
  page.oninput = (/** @type {Event} */ e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (t.id === 'br-q') { q = t.value; draw(); }
  };
  const chan = await openDir();
  if (d.stale(f)) { chan?.leave(); return; }
  if (!chan) {
    const el = $('#br-list');
    if (el) el.innerHTML = '<p>Couldn\'t reach the list of races. Try again in a moment, or join with a code.</p>';
    return;
  }
  B = new Browser(chan, { ok: CHECKS, onChange: () => draw() });
  setTimeout(() => { first = false; draw(); }, LOOK_MS);
}

/**
 * The fullest open race, or a new public one with your last settings.
 * @param {App} _app @param {Deps} d @param {string[]} [skip] codes already tried this time (full, or gone by the time we got there)
 */
export async function quickJoin(_app, d, skip = []) {
  const f = d.flow();
  d.connecting('Looking for an open race…', () => d.back());
  const chan = await openDir();
  if (d.stale(f)) { chan?.leave(); return; }
  /** @type {Listing | null} */
  let best = null;
  if (chan) {
    const B = new Browser(chan, { ok: CHECKS });
    const t0 = Date.now();
    while (Date.now() - t0 < LOOK_MS) {
      await new Promise((r) => setTimeout(r, 300));
      if (d.stale(f)) { B.stop(); return; }
      if (Date.now() - t0 >= MIN_MS && bestOpen(B.list(), skip)) break;
    }
    best = bestOpen(B.list(), skip);
    B.stop();
  }
  if (d.stale(f)) return;
  if (best) d.join(best.code, { quick: [...skip, best.code] });
  else d.host({ pub: true });
}
