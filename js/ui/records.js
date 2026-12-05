// The records book: pick a course or stadium and a division, see the record, the all-time
// top 10 from your races, meet records, your PBs, the real-world mark where it's known, and
// your career's championship history.

import { $, esc, store, ordinal, fmtTime } from '../util.js';
import { DIVISIONS, courseById, eventName } from '../data/courses.js';
import * as R from '../game/records.js';

const distText = R.distText;
const when = (e) => [e.d, e.y].filter(Boolean).join(' · ');

export function recordsPage(app) {
  const saved = store.get('harrier.recview', {}) || {};
  const st = { kind: saved.kind === 'track' ? 'track' : 'xc', venue: saved.venue || null, div: DIVISIONS[saved.div] ? saved.div : 'hsB', D: saved.D || null };
  const render = () => {
    const book = R.loadBook();
    const venues = R.venueList(book);
    const trk = st.kind === 'track';
    const list = trk ? venues.track : venues.xc;
    if (!list.find((v) => v.id === st.venue)) st.venue = list[0].id;
    const dists = R.distancesFor(st.venue, st.div, book);
    if (!dists.includes(st.D)) st.D = dists[0];
    store.set('harrier.recview', st);
    const vName = list.find((v) => v.id === st.venue)?.name || '';
    const div = DIVISIONS[st.div];
    const top = R.topList(st.venue, st.div, st.D, book);
    const rec = top[0];
    const real = R.realRecord(st.venue, st.div, st.D);
    const meets = R.meetRecords(st.venue, st.div, st.D, book);
    const pbs = R.pbsFor(st.venue, st.div, st.D, { track: trk, book });
    const rated = R.ratedList(st.div, book);
    const champs = R.championshipHistory();
    const cname = R.careerName();
    const fm = (t) => R.fmtMark(t, trk);
    const what = `${div.short} ${distText(st.D, trk)}`;
    const recLabel = trk ? 'Stadium record' : 'Course record';
    app.page(`
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>Records</h2>
        <p class="lead">Course and stadium records, the all-time top 10 and your personal bests, from every race you finish in any mode. Every finisher counts, not just you. Real-world marks are shown for comparison where they are known.</p>
      </div></div>
      <div class="page"><div class="page-in" style="display:grid;gap:28px">
        <div class="rec-pick">
          <div class="seg" data-k="kind"><button data-v="xc" class="${trk ? '' : 'on'}">Cross country</button><button data-v="track" class="${trk ? 'on' : ''}">Track</button></div>
          <div><label class="label" for="r-venue">${trk ? 'Stadium' : 'Course'}</label><select id="r-venue">${list.map((v) => `<option value="${esc(v.id)}" ${v.id === st.venue ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>
          <div><span class="label">Division</span><div class="seg" data-k="div">${Object.entries(DIVISIONS).map(([k, d]) => `<button data-v="${k}" class="${st.div === k ? 'on' : ''}">${esc(d.short)}</button>`).join('')}</div></div>
          ${dists.length > 1 ? `<div><span class="label">${trk ? 'Event' : 'Distance'}</span><div class="seg" data-k="D">${dists.map((d) => `<button data-v="${d}" class="${st.D === d ? 'on' : ''}">${distText(d, trk)}</button>`).join('')}</div></div>` : ''}
        </div>
        <div class="grid2">
          <div class="rec-card">
            <span class="label">${recLabel} · ${esc(vName)} · ${esc(what)}</span>
            ${rec ? `<div class="rec-time num">${fm(rec.t)}</div>
              <div><b>${esc(rec.n)}</b>${rec.tm ? ` <span class="muted">${esc(rec.tm)}</span>` : ''}${rec.me ? ' <span class="tag">You</span>' : ''}</div>
              <div class="muted" style="font-size:14px">${esc([rec.mt, when(rec), R.modeLabel(rec.m)].filter(Boolean).join(' · '))}</div>`
              : `<p class="muted" style="margin:6px 0 0">No ${esc(what)} races at ${esc(vName)} in your book yet. Finish one, in any mode, and the winner's time goes in.</p>`}
            ${real ? `<div class="rec-real"><span class="label">Real world</span><b class="num">${real.t % 1 ? fm(real.t) : fmtTime(real.t, 0)}</b> ${esc(real.who)}<div class="muted" style="font-size:14px">${esc(real.what)}</div></div>` : ''}
          </div>
          <div>
            <h3 style="font-size:26px;margin-bottom:8px">Your PBs</h3>
            ${pbs.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Runner</th><th class="r">Time</th><th>Where</th><th class="opt">When</th></tr></thead><tbody>
              ${pbs.map((p) => `<tr class="${p.owner.startsWith('c:') && p.name === cname ? 'me' : ''}"><td>${esc(p.name)} <small class="muted">${p.kind === 'career' ? 'Career' : 'Quick race'}</small></td><td class="r">${fm(p.t)}</td><td>${esc([trk ? p.vn : '', p.mt].filter(Boolean).join(', ') || '—')}</td><td class="opt muted when">${esc(when(p) || '—')}</td></tr>`).join('')}
            </tbody></table></div>${trk ? `<p class="muted" style="font-size:14px;margin:6px 0 0">Track PBs count on any track.</p>` : ''}`
              : `<p class="muted">No PBs for the ${esc(what)} ${trk ? '' : `at ${esc(vName)} `}yet. Race it in quick race or your career.</p>`}
          </div>
        </div>
        <div>
          <h3 style="font-size:26px;margin-bottom:8px">All-time top 10</h3>
          ${top.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>#</th><th class="r">Time</th><th class="r" title="Performance rating">Rating</th><th>Athlete</th><th class="opt">Team</th><th>Meet</th><th class="opt">When</th><th class="opt">Mode</th></tr></thead><tbody>
            ${top.map((e, i) => `<tr class="${e.me ? 'me' : ''}"><td class="pl">${i + 1}</td><td class="r">${fm(e.t)}</td><td class="r muted">${e.r ?? '—'}</td><td>${esc(e.n)}${e.pl ? ` <small class="muted">${ordinal(e.pl)}</small>` : ''}</td><td class="opt">${esc(e.tm)}</td><td>${esc(e.mt || '—')}</td><td class="opt muted when">${esc(when(e))}</td><td class="opt muted">${esc(R.modeLabel(e.m))}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="muted">Empty so far.</p>'}
        </div>
        <div>
          <h3 style="font-size:26px;margin-bottom:8px">Best performances by rating · ${esc(div.short)}</h3>
          <p class="muted" style="font-size:14px;margin:0 0 8px">Every course and track together. A rating takes the course and the day out of a time: it is World Athletics points for the flat-track 5000 m the run was worth, so a hilly 5K in the mud and a fast 1600 on the track sit on one list.</p>
          ${rated.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>#</th><th class="r">Rating</th><th>Athlete</th><th class="r">Time</th><th>Where</th><th class="r opt">Worth on a track</th><th class="opt">When</th></tr></thead><tbody>
            ${rated.map((e, i) => `<tr class="${e.me ? 'me' : ''}"><td class="pl">${i + 1}</td><td class="r"><b>${e.r}</b></td><td>${esc(e.n)}${e.tm ? ` <small class="muted">${esc(e.tm)}</small>` : ''}</td><td class="r">${R.fmtMark(e.t, e.trk)}</td><td>${esc(e.vn)} <small class="muted">${esc(distText(e.D, e.trk))}${e.mt ? ` · ${esc(e.mt)}` : ''}</small></td><td class="r opt muted">${e.f ? `${fmtTime(e.f, e.ev < 3000 ? 1 : 0)} <small>${esc(eventName(e.ev))}</small>` : '—'}</td><td class="opt muted when">${esc(when(e) || '—')}</td></tr>`).join('')}
          </tbody></table></div>` : `<p class="muted">No ${esc(div.short)} races in your book yet.</p>`}
        </div>
        ${meets.length ? `<div>
          <h3 style="font-size:26px;margin-bottom:8px">Meet records</h3>
          <div class="tbl-wrap"><table class="res"><thead><tr><th>Meet</th><th class="r">Time</th><th>Athlete</th><th class="opt">When</th></tr></thead><tbody>
            ${meets.map((e) => `<tr class="${e.me ? 'me' : ''}"><td>${esc(e.meet)}</td><td class="r">${fm(e.t)}</td><td>${esc(e.n)} <small class="muted">${esc(e.tm)}</small></td><td class="opt muted when">${esc(when(e))}</td></tr>`).join('')}
          </tbody></table></div></div>` : ''}
        <div>
          <h3 style="font-size:26px;margin-bottom:8px">Championship history${cname ? `: ${esc(cname)}` : ''}</h3>
          ${champs.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Season</th><th>Meet</th><th class="r">Place</th><th class="r">Time</th><th class="opt">Course</th></tr></thead><tbody>
            ${champs.map((h) => `<tr class="${h.place === 1 ? 'me' : ''}"><td class="muted">${h.season} <small>${esc(h.label)}</small></td><td>${esc(h.meet)}${h.track && h.event ? ` <small class="muted">${eventName(h.event)}</small>` : ''}</td><td class="r"><b>${ordinal(h.place)}</b>${h.of ? ` <small class="muted">of ${h.of}</small>` : ''}</td><td class="r">${h.time ? R.fmtMark(h.time, h.track) : '—'}</td><td class="opt">${esc(h.course)}</td></tr>`).join('')}
          </tbody></table></div>`
            : `<p class="muted">${cname ? 'No championship races yet. Conference, state, regional and national meets show up here.' : 'Start a career and its conference, state, regional and national results show up here.'}</p>`}
        </div>
        <div class="btn-row"><button class="btn" data-nav="home">Back to the menu</button>${top.length || pbs.length || meets.length ? '<button class="btn ghost" data-clear>Clear the records book</button>' : ''}</div>
      </div></div>`, 'records');
  };
  render();
  const page = $('#scr-page');
  page.oninput = null;
  page.onchange = (e) => { if (e.target.id === 'r-venue') { st.venue = e.target.value; st.D = null; render(); } };
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.nav === 'home') return app.home();
    if (b.hasAttribute('data-clear')) {
      if (confirm('Clear every record, top 10 and PB in the records book? Career saves are not touched.')) { R.clearBook(); render(); }
      return;
    }
    const grp = b.closest('[data-k]');
    if (grp && b.dataset.v) {
      const k = grp.dataset.k;
      if (k === 'D') st.D = +b.dataset.v;
      else { st[k] = b.dataset.v; if (k === 'kind') st.venue = null; st.D = null; }
      render();
    }
  };
}
