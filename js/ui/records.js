// The records book: pick a course or stadium and a division, see the record, the all-time
// top 10 from your races, meet records, your PRs, the real-world mark where it's known, and
// your career's championship history.

import { esc, store, ordinal, fmtTime } from '../util.js';
import { DIVISIONS, courseById, eventName } from '../data/courses.js';
import * as R from '../game/records.js';
import { cutBook } from '../game/cutBook.js';
import { RULES as CUT_RULES } from '../sim/guillotine.js';
import { board, boardHtml, choiceChange, choiceClick, choiceHtml, hasBoards, keyOf } from './allRecords.js';
import { biggerWins } from '../data/events.js';
import { IN_WX, cleanWx, wxAt, wxChoices } from '../sim/forecast.js';
import { onPage, segButtons, bandPage, tableHtml } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {keyof typeof DIVISIONS} DivKey */
/** @typedef {{ kind: 'xc' | 'track', venue: string | null, div: DivKey, D: number | null, all: '' | 'all' | 'same', indoor: boolean, wx: import('../data/climate.js').WxKind | '' }} View wx: runs in this weather only; all: all players' marks, or theirs with the same runner; indoor: their track events indoors */

/** @param {{ d?: string, y?: number | string }} e */
const when = (e) => [e.d, e.y].filter(Boolean).join(', ');
/** @param {string} title @param {string} [more] */
const h3 = (title, more = '') => `<h3 style="font-size:26px;margin-bottom:8px">${title}</h3>${more}`;
/** @param {string} t */
const muted = (t) => `<p class="muted">${t}</p>`;
/** @param {(string | readonly [string, string])[]} cols @param {string[]} rows @param {string} empty */
const table = (cols, rows, empty) => (rows.length ? tableHtml(cols, rows.join(''), 'res') : empty);
/** @param {boolean} on */
const me = (on) => `class="${on ? 'me' : ''}"`;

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
  const place = `<div><label class="label" for="r-venue">${trk ? 'Stadium' : 'Course'}</label><select id="r-venue">${list.map((v) => `<option value="${esc(v.id)}" ${v.id === venue.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>`;
  const oval = `<div><span class="label">Track</span><div class="seg" data-k="oval">${segButtons([['out', 'Outdoors'], ['in', 'Indoors']], st.indoor ? 'in' : 'out')}</div></div>`;
  return `<div class="rec-pick">
      ${hasBoards() ? `<div class="seg" data-k="who">${segButtons([['mine', 'Yours'], ['all', 'All players'], ['same', 'Same runner']], st.all || 'mine')}</div>` : ''}
      <div class="seg" data-k="kind">${segButtons([['xc', 'Cross country'], ['track', 'Track']], st.kind)}</div>
      ${st.all && trk ? oval : place}
      <div><span class="label">Division</span><div class="seg" data-k="div">${segButtons(Object.entries(DIVISIONS).map(([k, d]) => [k, esc(d.short)]), st.div)}</div></div>
      ${dists.length > 1 ? `<div><span class="label">${trk ? 'Event' : 'Distance'}</span><div class="seg" data-k="D">${segButtons(dists.map((d) => [d, R.distText(d, trk)]), D)}</div></div>` : ''}
      ${trk || st.all === 'same' ? '' : `<div><span class="label">Weather</span><div class="seg" data-k="wx">${segButtons([['all', 'All'], ...wxChoices(venue)], wx || 'all')}</div>${wx ? '<p class="muted" style="font-size:14px;margin:6px 0 0">The weather at the gun counts. Older runs are only under All.</p>' : ''}</div>`}
    </div>`;
}
/** boards already seen, shown at once while they're asked for again @type {Map<string, import('../game/boards.js').Board>} */
const seen = new Map();
/** distances others have run here @type {Map<string, number[]>} */
const theirs = new Map();
/** All players' side. @param {View} st @param {boolean} off there was no connection */
function allBody(st, off) {
  const x = resolve(st), v = { venue: x.venue, div: st.div, D: x.D, trk: x.trk, indoor: st.indoor, same: st.all === 'same', wx: x.wx }, b = seen.get(keyOf(v));
  return `${pickHtml(st, x)}${b ? boardHtml(b, v) : `<p class="muted" id="r-wait">${off ? '' : 'Loading…'}</p>`}${choiceHtml()}<div class="btn-row"><button class="btn" data-nav="home">Menu</button></div>`;
}

/** @param {View} st */
function body(st) {
  const { book, trk, list, venue, dists, D, wx, at } = resolve(st);
  const div = DIVISIONS[st.div], what = `${div.short} ${R.distText(D, trk)}`, inWx = wx ? ` ${IN_WX[wx]}` : '';
  const top = R.topList(...at, book, wx), rec = top.at(0), real = wx ? undefined : R.realRecord(...at), pbs = R.pbsFor(...at, { track: trk, book, wx }), was = !wx && R.hasOld(venue.id, D);
  const old = wx ? [] : R.oldList(...at, book), oldPbs = new Set(was ? R.pbsFor(...at, { book, old: true }) : []);
  const meets = R.meetRecords(...at, book), cname = R.careerName();
  /** @param {number} t */
  const fm = (t) => R.fmtRow(t, trk, D, st.div), far = trk && biggerWins(D), Time = far ? 'Mark' : 'Time';
  return `
    ${pickHtml(st, { trk, list, venue, dists, D, wx })}
    <div class="grid2">
      <div class="rec-card">
        <span class="label">${wx ? 'Best' : trk ? 'Stadium record' : 'Course record'}, ${esc(venue.name)}, ${esc(what)}${inWx && `,${inWx}`}</span>
        ${rec ? `<div class="rec-time num">${fm(rec.t)}</div>
          <div><b>${esc(rec.n)}</b>${rec.tm ? ` <span class="muted">${esc(rec.tm)}</span>` : ''}${rec.me ? ' <span class="tag">You</span>' : ''}</div>
          <div class="muted" style="font-size:14px">${esc([rec.mt, when(rec), R.modeLabel(rec.m)].filter(Boolean).join(', '))}</div>`
          : `<p class="muted" style="margin:6px 0 0">${far ? `No marks in the ${esc(what)} here yet.` : `No ${esc(what)} races here${inWx} yet.`}</p>`}
        ${real ? `<div class="rec-real"><span class="label">Real world</span><b class="num">${real.t % 1 ? fm(real.t) : fmtTime(real.t, 0)}</b> ${esc(real.who)}<div class="muted" style="font-size:14px">${esc(real.what)}</div></div>` : ''}
      </div>
      <div>${h3(wx ? 'Your bests' : 'Your PRs', table([far ? 'Athlete' : 'Runner', [Time, 'class="r"'], 'Where', ['When', 'class="opt"']],
        [...pbs, ...oldPbs].map((p) => `<tr ${me(p.owner.startsWith('c:') && p.name === cname)}><td>${esc(p.name)} <small class="muted">${p.kind === 'career' ? 'Career' : 'Quick race'}</small></td><td class="r">${fm(p.t)}</td><td>${esc([trk ? p.vn : '', p.mt, oldPbs.has(p) ? 'old route' : ''].filter(Boolean).join(', ') || '—')}</td><td class="opt muted when">${esc(when(p) || '—')}</td></tr>`),
        muted(wx ? 'None yet.' : 'No PRs yet.')))}</div>
    </div>
    ${wx ? topHtml(top, fm) : lists(div.short, { top, old, meets, cname, fm, Time, rated: R.ratedList(st.div, book) })}
    <div class="btn-row"><button class="btn" data-nav="home">Menu</button>${top.length || old.length || oldPbs.size || pbs.length || meets.length ? '<button class="btn ghost" data-clear>Clear records</button>' : ''}</div>`;
}

/** The top 10. @param {R.Mark[]} top @param {(t: number) => string} fm @param {string} [Time] what a mark is called */
const topHtml = (top, fm, Time = 'Time') => `<div>${h3('All-time top 10', table(['#', [Time, 'class="r"'], ['Rating', 'class="r" title="Performance rating"'], 'Athlete', ['Team', 'class="opt"'], 'Meet', ['When', 'class="opt"'], ['Mode', 'class="opt"']],
      top.map((e, i) => `<tr ${me(!!e.me)}><td class="pl">${i + 1}</td><td class="r">${fm(e.t)}</td><td class="r muted">${e.r ?? '—'}</td><td>${esc(e.n)}${e.pl ? ` <small class="muted">${ordinal(e.pl)}</small>` : ''}</td><td class="opt">${esc(e.tm)}</td><td>${e.mt ? esc(e.mt) : '—'}</td><td class="opt muted when">${esc(when(e))}</td><td class="opt muted">${esc(R.modeLabel(e.m))}</td></tr>`),
      muted('Empty so far.')))}</div>`;
/**
 * The lists under the record: the top 10, by rating, meet records and championships.
 * @param {string} dv the division's short name
 * @param {{ top: R.Mark[], old: R.Mark[], meets: R.MeetMark[], rated: R.RatedMark[], cname: string | null, fm: (t: number) => string, Time: string }} o
 */
function lists(dv, { top, old, meets, rated, cname, fm, Time }) {
  return `${topHtml(top, fm, Time)}
    ${old.length ? `<div>${h3('On the old route', `${table(['#', ['Time', 'class="r"'], 'Athlete', 'Meet', ['When', 'class="opt"']],
      old.map((e, i) => `<tr ${me(!!e.me)}><td class="pl">${i + 1}</td><td class="r">${fm(e.t)}</td><td>${esc(e.n)}</td><td>${e.mt ? esc(e.mt) : '—'}</td><td class="opt muted when">${esc(when(e))}</td></tr>`), '')}`)}</div>` : ''}
    <div>${h3(`Best performances by rating: ${esc(dv)}`, '<p class="muted" style="font-size:14px;margin:0 0 8px">In World Athletics points, for what the run was worth on a flat track.</p>')}
      ${table(['#', ['Rating', 'class="r"'], 'Athlete', ['Time', 'class="r"'], 'Where', ['Worth on a track', 'class="r opt"'], ['When', 'class="opt"']],
        rated.map((e, i) => `<tr ${me(!!e.me)}><td class="pl">${i + 1}</td><td class="r"><b>${e.r}</b></td><td>${esc(e.n)}${e.tm ? ` <small class="muted">${esc(e.tm)}</small>` : ''}</td><td class="r">${R.fmtMark(e.t, e.trk)}</td><td>${esc(e.vn)} <small class="muted">${esc(R.distText(e.D, e.trk))}${e.mt ? `, ${esc(e.mt)}` : ''}</small></td><td class="r opt muted">${e.f ? `${fmtTime(e.f, e.ev < 3000 ? 1 : 0)} <small>${esc(eventName(e.ev))}</small>` : '—'}</td><td class="opt muted when">${esc(when(e) || '—')}</td></tr>`),
        muted(`No ${esc(dv)} races in your book yet.`))}</div>
    ${meets.length ? `<div>${h3('Meet records', table(['Meet', [Time, 'class="r"'], 'Athlete', ['When', 'class="opt"']],
      meets.map((e) => `<tr ${me(!!e.me)}><td>${esc(e.meet)}${/** @type {{ old?: boolean }} */ (e).old ? ' <small class="muted">old route</small>' : ''}</td><td class="r">${fm(e.t)}</td><td>${esc(e.n)} <small class="muted">${esc(e.tm)}</small></td><td class="opt muted when">${esc(when(e))}</td></tr>`), ''))}</div>` : ''}
    <div>${h3(`Championship history${cname ? `: ${esc(cname)}` : ''}`, table(['Season', 'Meet', ['Place', 'class="r"'], ['Time', 'class="r"'], ['Course', 'class="opt"']],
      R.championshipHistory().map((h) => `<tr ${me(h.place === 1)}><td class="muted">${h.season} <small>${esc(h.label)}</small></td><td>${esc(h.meet)}${h.track && h.event ? ` <small class="muted">${eventName(h.event)}</small>` : ''}</td><td class="r"><b>${ordinal(h.place)}</b>${h.of ? ` <small class="muted">of ${h.of}</small>` : ''}</td><td class="r">${h.time ? R.fmtMark(h.time, h.track) : '—'}</td><td class="opt">${esc(h.course)}</td></tr>`),
      muted('No championship races yet.')))}</div>${cutList()}`;
}

/** Guillotine races, a list of their own: nothing here until you've run one. */
function cutList() {
  const b = Object.entries(cutBook());
  return b.length ? `<div>${h3('Guillotine races', table(['Rules', ['Races', 'class="r"'], ['Wins', 'class="r"'], ['Best place', 'class="r"'], ['Cuts survived', 'class="r"']],
    b.map(([k, t]) => (t ? `<tr><td>${CUT_RULES[/** @type {import('../sim/guillotine.js').CutRule} */ (k)].label}</td><td class="r">${t.n}</td><td class="r">${t.wins}</td><td class="r"><b>${ordinal(t.best)}</b> <small class="muted">of ${t.of}</small></td><td class="r">${t.cuts} of ${t.all}</td></tr>` : '')), ''))}</div>` : '';
}

/** @param {App} app */
export function recordsPage(app) {
  const st = savedView();
  /** no connection: your own, and a line that says so */ let off = false;
  /** all players' board asked for, and drawn if it's still the one looked at */
  const load = async () => {
    const x = resolve(st), key = keyOf({ venue: x.venue, div: st.div, D: x.D, trk: x.trk, indoor: st.indoor, same: st.all === 'same', wx: x.wx }), was = JSON.stringify(st), b = await board(key);
    if (!st.all || JSON.stringify(st) !== was || !document.querySelector('#scr-page .rec-pick')) return;
    if (!b && x.wx) { st.wx = ''; render(); return; } // (a server from before there were boards by weather)
    const old = JSON.stringify(seen.get(key) ?? null);
    if (b) { seen.set(key, b); if (!x.trk && st.all === 'all') theirs.set(`${x.venue.id}|${st.div}`, b.Ds); } else { off = true; st.all = ''; }
    if (!b || JSON.stringify(b) !== old) draw();
  };
  const render = () => { off = false; draw(); if (st.all) void load(); };
  const draw = () => bandPage(app, {
    screen: 'records', style: 'display:grid;gap:28px',
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>',
    title: 'Records',
    body: (off ? '<p class="muted">No connection, so here are your own.</p>' : '') + (st.all ? allBody(st, off) : body(st)),
  });
  render();
  onPage({
    change: (t) => { if (choiceChange(t, render)) return; if (t.id === 'r-venue') { st.venue = t.value; st.D = null; render(); } },
    click: (b) => {
      if (b.dataset.nav === 'home') return app.home();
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
