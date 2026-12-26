// The records book: pick a course or stadium and a division, see the record, the all-time
// top 10 from your races, meet records, your PRs, the real-world mark where it's known, and
// your career's championship history.

import { esc, store, ordinal, fmtTime } from '../util.js';
import { DIVISIONS, eventName } from '../data/courses.js';
import * as R from '../game/records.js';
import { cutBook } from '../game/cutBook.js';
import { RULES as CUT_RULES } from '../sim/guillotine.js';
import { onPage, segButtons, bandPage, tableHtml } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {keyof typeof DIVISIONS} DivKey */
/** @typedef {{ kind: 'xc' | 'track', venue: string | null, div: DivKey, D: number | null }} View */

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
  return { kind: s.kind === 'track' ? 'track' : 'xc', venue: s.venue ?? null, div: s.div in DIVISIONS ? s.div : 'hsB', D: s.D ?? null };
}

/** The view as it can be shown (a venue and distance there are races for), kept for next time @param {View} st */
function resolve(st) {
  const book = R.loadBook(), trk = st.kind === 'track', list = R.venueList(book)[st.kind];
  const venue = list.find((v) => v.id === st.venue) ?? list[0];
  const dists = R.distancesFor(venue.id, st.div, book);
  const D = st.D != null && dists.includes(st.D) ? st.D : dists[0];
  Object.assign(st, { venue: venue.id, D });
  store.set('harrier.recview', st);
  return { book, trk, list, venue, dists, D, at: /** @type {const} */ ([venue.id, st.div, D]) };
}

/** @param {View} st */
function body(st) {
  const { book, trk, list, venue, dists, D, at } = resolve(st);
  const div = DIVISIONS[st.div], what = `${div.short} ${R.distText(D, trk)}`;
  const top = R.topList(...at, book), rec = top.at(0), real = R.realRecord(...at), pbs = R.pbsFor(...at, { track: trk, book }), was = R.hasOld(venue.id, D);
  const old = R.oldList(...at, book), oldPbs = new Set(was ? R.pbsFor(...at, { book, old: true }) : []);
  const meets = R.meetRecords(...at, book), cname = R.careerName();
  /** @param {number} t */
  const fm = (t) => R.fmtMark(t, trk);
  return `
    <div class="rec-pick">
      <div class="seg" data-k="kind">${segButtons([['xc', 'Cross country'], ['track', 'Track']], st.kind)}</div>
      <div><label class="label" for="r-venue">${trk ? 'Stadium' : 'Course'}</label><select id="r-venue">${list.map((v) => `<option value="${esc(v.id)}" ${v.id === venue.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>
      <div><span class="label">Division</span><div class="seg" data-k="div">${segButtons(Object.entries(DIVISIONS).map(([k, d]) => [k, esc(d.short)]), st.div)}</div></div>
      ${dists.length > 1 ? `<div><span class="label">${trk ? 'Event' : 'Distance'}</span><div class="seg" data-k="D">${segButtons(dists.map((d) => [d, R.distText(d, trk)]), D)}</div></div>` : ''}
    </div>
    <div class="grid2">
      <div class="rec-card">
        <span class="label">${trk ? 'Stadium record' : 'Course record'}, ${esc(venue.name)}, ${esc(what)}</span>
        ${rec ? `<div class="rec-time num">${fm(rec.t)}</div>
          <div><b>${esc(rec.n)}</b>${rec.tm ? ` <span class="muted">${esc(rec.tm)}</span>` : ''}${rec.me ? ' <span class="tag">You</span>' : ''}</div>
          <div class="muted" style="font-size:14px">${esc([rec.mt, when(rec), R.modeLabel(rec.m)].filter(Boolean).join(', '))}</div>`
          : `<p class="muted" style="margin:6px 0 0">No ${esc(what)} races here yet.</p>`}
        ${real ? `<div class="rec-real"><span class="label">Real world</span><b class="num">${real.t % 1 ? fm(real.t) : fmtTime(real.t, 0)}</b> ${esc(real.who)}<div class="muted" style="font-size:14px">${esc(real.what)}</div></div>` : ''}
      </div>
      <div>${h3('Your PRs', table(['Runner', ['Time', 'class="r"'], 'Where', ['When', 'class="opt"']],
        [...pbs, ...oldPbs].map((p) => `<tr ${me(p.owner.startsWith('c:') && p.name === cname)}><td>${esc(p.name)} <small class="muted">${p.kind === 'career' ? 'Career' : 'Quick race'}</small></td><td class="r">${fm(p.t)}</td><td>${esc([trk ? p.vn : '', p.mt, oldPbs.has(p) ? 'old route' : ''].filter(Boolean).join(', ') || '—')}</td><td class="opt muted when">${esc(when(p) || '—')}</td></tr>`),
        muted('No PRs yet.')))}</div>
    </div>
    ${lists(div.short, { top, old, meets, cname, fm, rated: R.ratedList(st.div, book) })}
    <div class="btn-row"><button class="btn" data-nav="home">Menu</button>${top.length || old.length || oldPbs.size || pbs.length || meets.length ? '<button class="btn ghost" data-clear>Clear records</button>' : ''}</div>`;
}

/**
 * The lists under the record: the top 10, by rating, meet records and championships.
 * @param {string} dv the division's short name
 * @param {{ top: R.Mark[], old: R.Mark[], meets: R.MeetMark[], rated: R.RatedMark[], cname: string | null, fm: (t: number) => string }} o
 */
function lists(dv, { top, old, meets, rated, cname, fm }) {
  return `<div>${h3('All-time top 10', table(['#', ['Time', 'class="r"'], ['Rating', 'class="r" title="Performance rating"'], 'Athlete', ['Team', 'class="opt"'], 'Meet', ['When', 'class="opt"'], ['Mode', 'class="opt"']],
      top.map((e, i) => `<tr ${me(!!e.me)}><td class="pl">${i + 1}</td><td class="r">${fm(e.t)}</td><td class="r muted">${e.r ?? '—'}</td><td>${esc(e.n)}${e.pl ? ` <small class="muted">${ordinal(e.pl)}</small>` : ''}</td><td class="opt">${esc(e.tm)}</td><td>${e.mt ? esc(e.mt) : '—'}</td><td class="opt muted when">${esc(when(e))}</td><td class="opt muted">${esc(R.modeLabel(e.m))}</td></tr>`),
      muted('Empty so far.')))}</div>
    ${old.length ? `<div>${h3('Before the real route', `<p class="muted" style="font-size:14px;margin:0 0 8px">Run here over the end of the lap, before this distance had its real route. Kept, but not set against today's times.</p>${table(['#', ['Time', 'class="r"'], 'Athlete', 'Meet', ['When', 'class="opt"']],
      old.map((e, i) => `<tr ${me(!!e.me)}><td class="pl">${i + 1}</td><td class="r">${fm(e.t)}</td><td>${esc(e.n)}</td><td>${e.mt ? esc(e.mt) : '—'}</td><td class="opt muted when">${esc(when(e))}</td></tr>`), '')}`)}</div>` : ''}
    <div>${h3(`Best performances by rating: ${esc(dv)}`, '<p class="muted" style="font-size:14px;margin:0 0 8px">Every course and track together. A rating takes the course and the day out of a time: it is World Athletics points for the flat-track 5000 m the run was worth, so a hilly 5K in the mud and a fast 1600 on the track sit on one list.</p>')}
      ${table(['#', ['Rating', 'class="r"'], 'Athlete', ['Time', 'class="r"'], 'Where', ['Worth on a track', 'class="r opt"'], ['When', 'class="opt"']],
        rated.map((e, i) => `<tr ${me(!!e.me)}><td class="pl">${i + 1}</td><td class="r"><b>${e.r}</b></td><td>${esc(e.n)}${e.tm ? ` <small class="muted">${esc(e.tm)}</small>` : ''}</td><td class="r">${R.fmtMark(e.t, e.trk)}</td><td>${esc(e.vn)} <small class="muted">${esc(R.distText(e.D, e.trk))}${e.mt ? `, ${esc(e.mt)}` : ''}</small></td><td class="r opt muted">${e.f ? `${fmtTime(e.f, e.ev < 3000 ? 1 : 0)} <small>${esc(eventName(e.ev))}</small>` : '—'}</td><td class="opt muted when">${esc(when(e) || '—')}</td></tr>`),
        muted(`No ${esc(dv)} races in your book yet.`))}</div>
    ${meets.length ? `<div>${h3('Meet records', table(['Meet', ['Time', 'class="r"'], 'Athlete', ['When', 'class="opt"']],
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
  const render = () => bandPage(app, {
    screen: 'records', style: 'display:grid;gap:28px',
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>',
    title: 'Records',
    head: '<p class="lead">From every race you finish, in any mode. Every finisher counts, not just you. Real-world marks are shown where we have them.</p>',
    body: body(st),
  });
  render();
  onPage({
    change: (t) => { if (t.id === 'r-venue') { st.venue = t.value; st.D = null; render(); } },
    click: (b) => {
      if (b.dataset.nav === 'home') return app.home();
      if (b.hasAttribute('data-clear')) {
        if (window.confirm('Clear all records? Your careers won\'t be touched.')) { R.clearBook(); render(); }
        return;
      }
      const k = b.closest('[data-k]')?.getAttribute('data-k'), v = b.dataset.v;
      if (!k || !v) return;
      if (k === 'D') st.D = +v;
      else {
        if (k === 'kind') { st.kind = v === 'track' ? 'track' : 'xc'; st.venue = null; } else st.div = /** @type {DivKey} */ (v);
        st.D = null;
      }
      render();
    },
  });
}
