// Finding an online race: the list of open races (public lobbies), with a search box, and
// quick join, which puts you in the fullest open race or starts a public one. The lists come
// from js/net/directory.js; lobby.js does the joining and hosting (passed in as `d`).

import { $, esc } from '../util.js';
import { DIVISIONS, courseById, eventName } from '../data/courses.js';
import { pickTransport, openRoom } from '../net/transport.js';
import { DIR_CODE, Browser, bestOpen, isOpen } from '../net/directory.js';
import { CHECKS, onlineFields } from './quickMulti.js';

// QUICK_LOOK_MS: how long quick join listens for open races before it decides (listings are
// refreshed every few seconds, and the first list usually comes at once). QUICK_MIN_MS: it
// waits at least this long, so a fuller race heard a moment later still wins.
export const QUICK_LOOK_MS = 3500, QUICK_MIN_MS = 1200;

// the words a listing is shown and searched by
export function describe(x) {
  const c = courseById(x.place), D = DIVISIONS[x.div], trk = x.kind === 'track';
  const field = onlineFields(D.tier, trk, c).find((f) => f.k === x.field)?.label || '';
  return { title: x.nm || `${x.host}'s race`, host: x.host, where: c.name, race: `${D.label}${trk ? `, ${eventName(x.ev)}` : ''}`, short: D.short, field };
}
export function matches(x, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const d = describe(x), hay = [d.title, d.host, d.where, d.race, d.short, d.field, x.kind === 'track' ? 'track' : 'cross country xc'].join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

async function openDir(d) {
  const tr = await pickTransport();
  if (!tr) return null;
  try { return await openRoom(tr, DIR_CODE); } catch (e) { console.warn(e); return null; }
}

export async function browseRaces(app, d) {
  const f = d.flow();
  let B = null, q = '', first = true;
  const stop = () => { B?.stop(); B = null; };
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button></div>
      <h2>Open races</h2>
      <p class="lead">Races anyone can join. Tap one to go in.</p>
    </div></div>
    <div class="page"><div class="page-in mp-lobby">
      <div class="mp-search"><label class="label" for="br-q">Search</label><input type="search" id="br-q" autocomplete="off" placeholder="Course, division, event or host"></div>
      <div id="br-list"><p class="mp-wait-line"><span class="mp-spin"></span>Looking for races…</p></div>
      <div class="btn-row"><button class="btn go" data-o="quick">Quick join</button><button class="btn" data-o="host">Host a race</button></div>
    </div></div>`, 'mp-browse');
  const page = $('#scr-page');
  page.onchange = page.onkeydown = null;
  const draw = () => {
    const el = $('#br-list'); if (!el || !B) return;
    const all = B.list(), shown = all.filter((x) => matches(x, q));
    if (!all.length) { el.innerHTML = first ? '<p class="mp-wait-line"><span class="mp-spin"></span>Looking for races…</p>' : '<p>No open races right now. Host one, or quick join to start one others can find.</p>'; return; }
    if (!shown.length) { el.innerHTML = `<p>No open race matches "${esc(q)}".</p>`; return; }
    el.innerHTML = `<ul class="mp-browse">${shown.map((x) => {
      const w = describe(x), open = isOpen(x);
      return `<li><button class="mp-row-btn" data-code="${esc(x.code)}"${open ? '' : ' disabled'}>
        <b>${esc(w.title)}</b><span class="mp-n">${x.n} of ${x.max}</span>
        <small>${esc(w.where)}. ${esc(w.race)}. ${esc(w.field)}.</small>
        <small>Host: ${esc(w.host)}${open ? '' : x.ph === 'race' ? '. Racing now' : '. On the results'}</small></button></li>`;
    }).join('')}</ul>`;
  };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'back') { d.flow(); stop(); return d.back(); }
    if (b.dataset.o === 'quick') { stop(); return quickJoin(app, d); }
    if (b.dataset.o === 'host') { stop(); return d.host({ pub: true }); }
    if (b.dataset.code) { stop(); return d.join(b.dataset.code); }
  };
  page.oninput = (e) => { if (e.target.id === 'br-q') { q = e.target.value; draw(); } };
  const chan = await openDir(d);
  if (d.stale(f)) { chan?.leave(); return; }
  if (!chan) { const el = $('#br-list'); if (el) el.innerHTML = '<p>Couldn\'t reach the list of races. Try again in a moment, or join with a code.</p>'; return; }
  B = new Browser(chan, { ok: CHECKS, onChange: () => draw() });
  setTimeout(() => { first = false; draw(); }, QUICK_LOOK_MS);
}

// the fullest open race, or a new public one with your last settings. `skip`: codes already
// tried this time (full, or gone by the time we got there).
export async function quickJoin(app, d, skip = []) {
  const f = d.flow();
  d.connecting('Looking for an open race…', () => d.back());
  const chan = await openDir(d);
  if (d.stale(f)) { chan?.leave(); return; }
  let best = null;
  if (chan) {
    const B = new Browser(chan, { ok: CHECKS });
    const t0 = Date.now();
    while (Date.now() - t0 < QUICK_LOOK_MS) {
      await new Promise((r) => setTimeout(r, 300));
      if (d.stale(f)) { B.stop(); return; }
      if (Date.now() - t0 >= QUICK_MIN_MS && bestOpen(B.list(), skip)) break;
    }
    best = bestOpen(B.list(), skip);
    B.stop();
  }
  if (d.stale(f)) return;
  if (best) d.join(best.code, { quick: [...skip, best.code] });
  else d.host({ pub: true });
}
