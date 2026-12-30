// The records book: pick a course or stadium and a division, see the record, the all-time
// top 10 from your races, meet records, your PRs, the real-world mark where it's known, and
// your career's championship history.

import { esc, store, ordinal, fmtTime } from '../util.js';
import { DIVISIONS, courseById, eventName } from '../data/courses.js';
import * as R from '../game/records.js';
import { cutBook } from '../game/cutBook.js';
import { RULES as CUT_RULES } from '../sim/guillotine.js';
import { board, boardBox, boardLists, choiceChange, choiceClick, choiceHtml, hasBoards, keyOf } from './allRecords.js';
import { IN_WX, cleanWx, wxAt, wxChoices } from '../sim/forecast.js';
import { onPage, segButtons, bandPage, cutList, part, partTabs, pressRow, setRow } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {keyof typeof DIVISIONS} DivKey */
/** @typedef {{ kind: 'xc' | 'track', venue: string | null, div: DivKey, D: number | null, all: '' | 'all' | 'same', indoor: boolean, wx: import('../data/climate.js').WxKind | '' }} View wx: runs in this weather only; all: all players' marks, or theirs with the same runner; indoor: their track events indoors */

/** @param {string | undefined} d 2026-12-29, or as it was written */
const dayOf = (d) => (d && /^\d{4}-\d\d-\d\d$/.test(d) ? new Date(`${d}T00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }) : d);
/** @param {{ d?: string, y?: number | string }} e */
const when = (e) => [dayOf(e.d), e.y].filter(Boolean).join(', ');
/** a line of a list @param {boolean} me @param {string} name @param {string} small @param {string} end @param {string} [more] what the list says once it's all open @param {number} [no] its place */
const line = (me, name, small, end, more = '', no = 0) => `<div class="pl-row${me ? ' me' : ''}">${no ? `<em>${no}</em>` : ''}<span><b>${name}</b>${small && `<small>${small}</small>`}${more && `<small class="more">${more}</small>`}</span><i>${end}</i></div>`;
/** what there is to say, with commas between @param {(string | undefined | null | false)[]} xs */
const said = (xs) => esc(xs.filter(Boolean).join(', '));

/** the row of settings that is open, and the part a phone shows */
let row = '', tab = 'here';
/** @returns {View} */
function savedView() {
  const s = store.get('harrier.recview') ?? {};
  return { kind: s.kind === 'track' ? 'track' : 'xc', venue: s.venue ?? null, div: s.div in DIVISIONS ? s.div : 'hsB', D: s.D ?? null, all: hasBoards() && (s.all === 'all' || s.all === 'same') ? s.all : '', indoor: s.indoor === true, wx: cleanWx(s.wx) ?? '' };
}

/** The view as it can be shown (a venue and distance there are races for), kept for next time @param {View} st */
function resolve(st) {
  const book = R.loadBook(), trk = st.kind === 'track', list = R.venueList(book)[st.kind];
  const places = st.all && trk ? list.filter((v) => !!courseById(v.id)?.indoor === st.indoor) : list;
  const venue = places.find((v) => v.id === st.venue) ?? places[0];
  const more = st.all === 'all' && !trk ? theirs.get(`${venue.id}|${st.div}`) ?? [] : [];
  const dists = [...new Set([...R.distancesFor(venue.id, st.div, st.all ? undefined : book), ...more])].sort((a, b) => a - b);
  const D = st.D != null && dists.includes(st.D) ? st.D : dists[0];
  Object.assign(st, { venue: venue.id, D });
  /** @type {View['wx']} */ const wx = trk || st.all === 'same' ? '' : wxAt(venue, st.wx) ?? ''; // (the one picked is kept for the next course where it comes)
  store.set('harrier.recview', st);
  return { book, trk, list, venue, dists, D, wx, at: /** @type {const} */ ([venue.id, st.div, D]) };
}

/** Whose, where, which division and how far. @param {View} st @param {Omit<ReturnType<typeof resolve>, 'book' | 'at'>} x */
function pickHtml(st, { trk, list, venue, dists, D, wx }) {
  /** @param {string} k @param {string} label @param {ReadonlyArray<readonly [string | number, string]>} opts @param {string | number} on @param {string} [note] */
  const set = (k, label, opts, on, note = '') => setRow(k, label, opts.find((o) => o[0] === on)?.[1] ?? '', `<div class="seg" data-k="${k}">${segButtons(opts, on)}</div>${note}`, row);
  const place = `<label class="pl-row sel"><b>${trk ? 'Stadium' : 'Course'}</b><select id="r-venue">${list.map((v) => `<option value="${esc(v.id)}" ${v.id === venue.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>`;
  return `<div class="pl r-set">
      ${hasBoards() ? set('who', 'Whose', [['mine', 'Yours'], ['all', 'All players'], ['same', 'Same runner']], st.all || 'mine') : ''}
      ${st.all && trk ? set('oval', 'Track', [['out', 'Outdoors'], ['in', 'Indoors']], st.indoor ? 'in' : 'out') : place}
      ${set('div', 'Division', Object.entries(DIVISIONS).map(([k, d]) => [k, esc(d.short)]), st.div)}
      ${dists.length > 1 ? set('D', trk ? 'Event' : 'Distance', dists.map((d) => [d, R.distText(d, trk)]), D) : ''}
      ${trk || st.all === 'same' ? '' : set('wx', 'Weather', [['all', 'All'], ...wxChoices(venue)], wx || 'all', wx ? '<p class="q-note">The weather at the gun counts. Older runs are only under All.</p>' : '')}
    </div>`;
}
const kinds = (/** @type {View} */ st) => `<div class="tabs3" data-k="kind">${segButtons([['xc', 'Cross country'], ['track', 'Track']], st.kind)}</div>`;
/** boards already seen, shown at once while they're asked for again @type {Map<string, import('../game/boards.js').Board>} */
const seen = new Map();
/** distances others have run here @type {Map<string, number[]>} */
const theirs = new Map();
/** All players' side. @param {View} st @param {boolean} off there was no connection */
function allBody(st, off) {
  const x = resolve(st), v = { venue: x.venue, div: st.div, D: x.D, trk: x.trk, indoor: st.indoor, same: st.all === 'same', wx: x.wx }, b = seen.get(keyOf(v));
  return `${kinds(st)}<div class="r-l">${b ? boardBox(b, v) : `<div class="rec-card"><p class="muted" id="r-wait">${off ? '' : 'Loading…'}</p></div>`}${pickHtml(st, x)}<div class="r-champs">${choiceHtml()}</div></div><div class="r-board">${b ? boardLists(b, v) : ''}</div>`;
}

/** @param {View} st */
function body(st) {
  const { book, trk, list, venue, dists, D, wx, at } = resolve(st);
  const div = DIVISIONS[st.div], what = `${div.short} ${R.distText(D, trk)}`, inWx = wx ? ` ${IN_WX[wx]}` : '';
  const top = R.topList(...at, book, wx), rec = top.at(0), real = wx ? undefined : R.realRecord(...at), pbs = R.pbsFor(...at, { track: trk, book, wx }), was = !wx && R.hasOld(venue.id, D);
  const old = wx ? [] : R.oldList(...at, book), oldPbs = new Set(was ? R.pbsFor(...at, { book, old: true }) : []);
  const meets = R.meetRecords(...at, book), cname = R.careerName();
  /** @param {number} t */
  const fm = (t) => R.fmtRow(t, trk, D, st.div), rated = wx ? [] : R.ratedList(st.div, book);
  /** @param {string} title @param {string[]} rows */
  const more = (title, rows) => (rows.length ? `<details><summary class="pl-row"><b>${title}</b></summary><div class="pl-sub">${rows.join('')}</div></details>` : '');
  const none = (/** @type {string} */ t) => `<div class="pl-row"><b>${t}</b></div>`;
  const champs = wx ? '' : more('Meet records', meets.map((e) => line(!!e.me, `${esc(e.meet)}`, said([e.n, e.tm, when(e), /** @type {{ old?: boolean }} */ (e).old && 'old route']), fm(e.t))))
    + more(cname ? `${esc(cname)}'s championships` : 'Championships', R.championshipHistory().map((h) => line(h.place === 1, esc(h.meet), said([h.track && h.event ? eventName(h.event) : '', h.course, `${h.season} ${h.label}`]), ordinal(h.place) + (h.of ? ` of ${h.of}` : ''), h.time ? esc(R.fmtMark(h.time, h.track)) : '')))
    + more('On the old route', old.map((e, i) => line(!!e.me, esc(e.n), said([e.mt, when(e)]), fm(e.t), '', i + 1)))
    + more('Guillotine races', Object.entries(cutBook()).map(([k, t]) => (t ? line(false, CUT_RULES[/** @type {import('../sim/guillotine.js').CutRule} */ (k)].label, `${t.n} ${t.n === 1 ? 'race' : 'races'}, ${t.wins} ${t.wins === 1 ? 'win' : 'wins'}, ${t.cuts} of ${t.all} cuts survived`, `Best ${ordinal(t.best)} of ${t.of}`) : '')));
  return `${kinds(st)}
    <div class="r-l"><div class="rec-card">
        <span class="label">${wx ? 'Best' : trk ? 'Stadium record' : 'Course record'}, ${esc(what)}${inWx && `,${inWx}`}</span>
        ${rec ? `<div class="rec-time num">${fm(rec.t)}</div>
          <div><b>${esc(rec.n)}</b>${rec.tm ? `, ${esc(rec.tm)}` : ''}${rec.me ? ' <span class="tag">You</span>' : ''}</div>
          <div class="muted">${said([rec.mt, dayOf(rec.d) ?? (rec.y && String(rec.y))])}</div>`
          : `<p>No ${esc(what)} races here${inWx} yet.</p>`}
        ${real ? `<div class="rec-real"><span class="label">Real world</span><div><b class="num">${real.t % 1 ? fm(real.t) : fmtTime(real.t, 0)}</b> ${esc(real.who)}</div><div class="muted">${esc(real.what)}</div></div>` : ''}
      </div>
      ${pickHtml(st, { trk, list, venue, dists, D, wx })}
      ${champs ? `<div ${part('meets', tab, 'r-champs')}><div class="pl"><h3 class="pl-h">Championships</h3>${champs}</div></div>` : ''}
      <div ${part('here', tab, 'r-pbs')}>${cutList(wx ? 'Your bests' : 'Your PRs', pbs.length + oldPbs.size ? [...pbs, ...oldPbs].map((p) => line(p.owner.startsWith('c:') && p.name === cname, esc(p.name), said([p.kind === 'career' ? 'Career' : 'Quick race', trk ? p.vn : '', p.mt, oldPbs.has(p) && 'old route', when(p)]), fm(p.t))) : [none('None yet')], { n: 5 })}</div></div>
    ${partTabs([['here', 'Fastest here'], ...(wx ? [] : /** @type {[string, string][]} */ ([['best', 'Best anywhere'], ...(champs ? /** @type {[string, string][]} */ ([['meets', 'Meets']]) : [])]))], tab)}
    <div ${part('here', tab, 'r-top')}>${cutList('Fastest here', top.length ? top.map((e, i) => line(!!e.me, esc(e.n), '', fm(e.t), said([e.pl ? ordinal(e.pl) : '', e.tm, e.mt, when(e), R.modeLabel(e.m), e.r ? `rating ${e.r}` : '']), i + 1)) : [none('None yet')], { n: 10, more: !!top.length })}</div>
    ${wx ? '' : `<div ${part('best', tab, 'r-best')}>${cutList('Best anywhere', rated.length ? rated.map((e) => line(!!e.me, esc(e.n), said([`${e.vn} ${R.distText(e.D, e.trk)}`, R.fmtMark(e.t, e.trk)]), String(e.r), said([e.tm, e.mt, when(e), !!e.f && `worth ${fmtTime(e.f, e.ev < 3000 ? 1 : 0)} for ${eventName(e.ev)} on a track`]))) : [none('None yet')], { n: 7, more: !!rated.length, note: `<p class="pl-note">On any course, by rating<span class="more">: World Athletics points for what the run was worth on a flat track</span></p>` })}</div>`}
    ${top.length || old.length || oldPbs.size || pbs.length || meets.length ? '<div class="r-end"><button class="lk-a" data-clear>Clear records</button></div>' : ''}`;
}

/** @param {App} app */
export function recordsPage(app) {
  const st = savedView(); row = ''; tab = 'here';
  /** no connection: your own, and a line that says so */ let off = false;
  /** all players' board asked for, and drawn if it's still the one looked at */
  const load = async () => {
    const x = resolve(st), key = keyOf({ venue: x.venue, div: st.div, D: x.D, trk: x.trk, indoor: st.indoor, same: st.all === 'same', wx: x.wx }), was = JSON.stringify(st), b = await board(key);
    if (!st.all || JSON.stringify(st) !== was || !document.querySelector('#scr-page .r-set')) return;
    if (!b && x.wx) { st.wx = ''; render(); return; } // (a server from before there were boards by weather)
    const old = JSON.stringify(seen.get(key) ?? null);
    if (b) { seen.set(key, b); if (!x.trk && st.all === 'all') theirs.set(`${x.venue.id}|${st.div}`, b.Ds); } else { off = true; st.all = ''; }
    if (!b || JSON.stringify(b) !== old) draw();
  };
  const render = () => { off = false; draw(); if (st.all) void load(); };
  const draw = () => bandPage(app, {
    look: { k: 'plain' }, screen: 'records', pageCls: 'r3',
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>',
    title: 'Records',
    body: (off ? '<p class="mp-note">No connection, so here are your own.</p>' : '') + (st.all ? allBody(st, off) : body(st)),
  });
  render();
  onPage({
    change: (t) => { if (choiceChange(t, render)) return; if (t.id === 'r-venue') { st.venue = t.value; st.D = null; render(); } },
    click: (b) => {
      if (b.dataset.nav === 'home') return app.home();
      if (b.dataset.pt) { tab = b.dataset.pt; return; }
      if (b.dataset.row) { row = pressRow(b); return; }
      if (b.hasAttribute('data-clear')) {
        if (window.confirm('Clear all records? Your careers won\'t be touched.')) { R.clearBook(); render(); }
        return;
      }
      if (choiceClick(b, render)) return;
      if (b.hasAttribute('data-run')) {
        const x = resolve(st), key = keyOf({ venue: x.venue, div: st.div, D: x.D, trk: x.trk, indoor: st.indoor, same: true });
        /** @type {HTMLButtonElement} */ (b).disabled = true;
        import('./sameRunner.js').then((m) => m.runSame(app, key, () => recordsPage(app)), (e) => app.loadFailed(e));
        return;
      }
      const k = b.closest('[data-k]')?.getAttribute('data-k'), v = b.dataset.v;
      if (!k || !v) return;
      if (k === 'who') { st.all = v === 'mine' ? '' : /** @type {'all' | 'same'} */ (v); } else if (k === 'oval') { st.indoor = v === 'in'; st.venue = null; } else if (k === 'D') st.D = +v; else if (k === 'wx') st.wx = cleanWx(v) ?? '';
      else {
        if (k === 'kind') { st.kind = v === 'track' ? 'track' : 'xc'; st.venue = null; } else st.div = /** @type {DivKey} */ (v);
        st.D = null;
      }
      render();
    },
  });
}
