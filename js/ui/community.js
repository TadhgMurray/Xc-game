// Everyone's courses: the list, a course's own page with its fastest times, and the page one of yours is shared from (net/courses.js has the calls).

import { whereIs } from '../game/ownLooks.js';
import { esc, fmtTime } from '../util.js';
import { xcDist } from '../data/courses.js';
import { lend, freeName, saveOwn } from '../game/ownStore.js';
import { LENGTHS, WRONGS, factsOf, ofLength } from '../game/ownFacts.js';
import { ownBest } from '../game/ownTimes.js';
import { drawMap, drawProfile } from '../render/overview.js';
import '../render/ownPicture.js'; // (the land its maps are drawn on)
import { Track } from '../sim/track.js';
import { board, keepMine, mine } from '../net/marks.js';
import { course, courses, like, putUp, report, runOn, takeDown, yours } from '../net/courses.js';
import { ask, bandPage, hit, onPage, plural } from './pageKit.js';
import { JUMPS } from '../game/ownCourse.js';
import { $, $$, $opt } from './screenTypes.js';
import { copyLine } from './copyLine.js';
import { nameIn } from './markOffer.js';
import { gameLink } from './share.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('../net/courses.js').Up} Up */
/** where a page goes back to @typedef {{ label: string, go: () => void }} Back */

const styled = () => { if (!document.querySelector('link[href$="community.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/community.css'; document.head.append(l); } };
const LOOK = /** @type {const} */ ({ k: 'trail', scene: 'xc-4' });
const crumb = (/** @type {string} */ to) => `<button class="btn ghost small" data-nav="back">← ${esc(to)}</button>`;
/** @param {[string, string][]} L @param {string} on @param {string} k */
const words = (L, on, k) => L.map(([v, t]) => `<button class="w${v === on ? ' on' : ''}" data-k="${k}" data-v="${v}" aria-pressed="${v === on}">${t}</button>`).join('');
const many = (/** @type {number} */ n) => n.toLocaleString('en-US');
/** what there is on it, in a few words: its jumps, or its hills' names @param {Up['doc']} doc */
const whatOn = (doc) => {
  const n = JUMPS.map((_, k) => doc.jumps.filter((j) => j[2] === k).length), t = n.flatMap((c, k) => (!c ? [] : [k === 0 ? 'hay bales' : c === 1 ? (k === 1 ? 'a log' : `a ${JUMPS[k].label.toLowerCase()}`) : `${c} ${JUMPS[k].label.toLowerCase()}s`])), L = t.length ? t : doc.names.map((x) => esc(String(x[2]))), s = L.length > 1 ? `${L.slice(0, -1).join(', ')} and ${L.at(-1)}` : L[0] ?? '';
  return s && s[0].toUpperCase() + s.slice(1);
};
/** @param {number | null} n */
const times = (n) => (!n ? '' : n === 1 ? 'Raced once' : `Raced ${many(n)} times`);
/** @param {{ D: number, laps: number, up: number }} x @param {boolean} [laps] */
const far = (x, laps = false) => `${xcDist(x.D)}${laps && x.laps > 1 ? `, ${Number.isInteger(x.laps) ? plural(x.laps, 'lap') : `${x.laps} laps`}` : ''}, ${x.up} m of climb`;
/** each map drawn when its card comes near, one at a time @param {Map<string, OwnDoc>} docs */
function paint(docs) {
  const jobs = $$('.cx canvas[data-c]:not([data-done])').map((cv) => () => { const d = docs.get(String(cv.dataset.c)); cv.dataset.done = '1'; if (d) drawMap(cv, lend(d), { casing: 'rgba(255,255,255,0.55)' }); });
  const next = () => { const j = jobs.shift(); if (!j || !$opt('.cx')) return; j(); setTimeout(next, 0); };
  requestAnimationFrame(next);
}
const picture = (/** @type {string} */ id) => `<span class="mp"><canvas data-c="${id}"></canvas></span>`;
/** @param {App} app @param {OwnDoc} doc */
const raceIt = (app, doc) => void import('./quick.js').then((m) => m.quickRace(app, { course: lend(doc).id })).catch((e) => app.loadFailed(e));
const creator = (/** @type {App} */ app) => void import('./creator.js').then((m) => m.creatorHome(app)).catch((e) => app.loadFailed(e));

// ---------------------------------------------------------------- the list
/** what was asked for last, so that coming back from a course finds it as it was */
const asked = { sort: 'popular', len: '', q: '', page: 0 };
/** @type {Back | null} */ let from = null;
/** @param {App} app @param {Back} [back] with none: where it went back to before, or the course creator */
export function everyones(app, back) {
  styled();
  if (back) from = back;
  const to = from ?? { label: 'Course creator', go: () => creator(app) };
  bandPage(app, { look: LOOK, crumbs: crumb(to.label), title: 'Everyone’s courses', screen: 'everyone', pageCls: 'cx', body: `<div class="pl wk" id="cx-wk" hidden></div>
    <div class="pl bar"><div class="set" id="cx-show"></div><div class="set" id="cx-len"></div><input type="search" id="cx-q" placeholder="Search by name" aria-label="Search by name" maxlength="40" autocomplete="off" value="${esc(asked.q)}"></div>
    <div class="pl" id="cx-say" role="status"><div class="pl-row"><b>Getting the courses…</b></div></div><div class="grid" id="cx-grid"></div><div class="pl" id="cx-more" hidden><button class="pl-row" data-more="1"><b>Show more</b></button></div>` });
  /** @type {Map<string, OwnDoc>} */ const docs = new Map();
  /** @type {Map<string, Up>} */ const seen = new Map();
  /** @type {Up[]} */ let own = [];
  let turn = 0, wait = 0;
  const mines = () => own.filter((x) => ofLength(x.D, asked.len) && x.name.toLowerCase().includes(asked.q.toLowerCase().trim()));
  const bar = () => {
    $('#cx-show').innerHTML = `<span>Show</span>${words([['popular', 'Popular'], ['new', 'New'], ['liked', 'Liked'], .../** @type {[string, string][]} */ (own.length ? [['yours', 'Yours']] : [])], asked.sort, 'sort')}`;
    $('#cx-len').innerHTML = `<span>Length</span>${words([['', 'Any'], .../** @type {[string, string][]} */ (LENGTHS.map((l) => [l.k, l.t]))], asked.len, 'len')}`;
  };
  const card = (/** @type {Up} */ x) => `<button class="pl card" data-id="${x.id}">${picture(x.id)}<span class="tx"><b>${esc(x.name)}</b><small>${esc(whereIs(x.doc))}, ${far(x)}<br>By ${esc(x.by)}${x.hidden ? '. Hidden' : x.plays ? `. ${times(x.plays)}` : ''}${whatOn(x.doc) ? `<br>${whatOn(x.doc)}` : ''}</small></span></button>`;
  const say = (/** @type {string} */ t) => { $('#cx-say').hidden = !t; $('#cx-say').innerHTML = `<div class="pl-row"><b>${t}</b></div>`; };
  const show = async (more = false) => {
    const n = ++turn;
    asked.page = more ? asked.page + 1 : 0;
    const mineOnly = asked.sort === 'yours', r = mineOnly ? { rows: mines(), of: mines().length, week: undefined, here: true } : await courses(asked);
    if (n !== turn || !$opt('#cx-grid')) return;
    for (const x of [...r.rows, ...(r.week ? [r.week] : [])]) { docs.set(x.id, x.doc); seen.set(x.id, x); }
    if (more) $('#cx-grid').insertAdjacentHTML('beforeend', r.rows.map(card).join('')); else $('#cx-grid').innerHTML = r.rows.map(card).join('');
    say(!r.here ? 'No connection, so only the game’s own courses are here.' : !r.of ? 'No courses like that.' : '');
    $('#cx-more').hidden = mineOnly || !r.rows.length || $$('#cx-grid .card').length >= r.of;
    if (r.week && $('#cx-wk').hidden) {
      const w = r.week;
      $('#cx-wk').innerHTML = `${picture(w.id)}<div class="tx"><span class="wkt">Course of the week</span><h3>${esc(w.name)}</h3><span class="sm">${esc(whereIs(w.doc))}, ${far(w)}. By ${esc(w.by)}${whatOn(w.doc) ? `<br>${whatOn(w.doc)}` : ''}${w.plays ? `<br>${times(w.plays)}` : ''}${w.best ? `. Fastest ${fmtTime(w.best)}` : ''}</span><div class="acts"><button class="btn go" data-race="${w.id}">Race it</button><button class="lk-a" data-id="${w.id}">See it</button></div></div>`;
      $('#cx-wk').hidden = false;
    }
    paint(docs);
  };
  if (asked.sort === 'yours') asked.sort = 'popular';
  bar(); void show();
  void yours().then((L) => { own = L; if (L.length && $opt('#cx-show')) bar(); });
  onPage({
    click: (b) => {
      const { nav, k, v = '', id, race } = b.dataset, x = seen.get(id ?? race ?? '');
      if (nav === 'back') to.go();
      else if (k === 'sort' || k === 'len') { asked[k] = v; bar(); void show(); }
      else if (b.dataset.more) void show(true);
      else if (race && x) raceIt(app, x.doc);
      else if (x) void coursePage(app, x.id, { x });
    },
    input: (t) => { if (t.id !== 'cx-q') return; asked.q = t.value; clearTimeout(wait); wait = window.setTimeout(() => { if ($opt('#cx-grid')) void show(); }, 250); },
  });
}

// ---------------------------------------------------------------- one of them
/** @type {Record<string, string>} */ const WHO = { hsB: 'Boys', hsG: 'Girls', colM: 'College men', colW: 'College women', proM: 'Men', proW: 'Women' };
const TOP = 5;
/** A course's page, from the list or from a link. @param {App} app @param {string} id @param {{ x?: Up }} [o] x: as the list had it */
export async function coursePage(app, id, { x: had } = {}) {
  styled();
  const frame = (/** @type {string} */ title, /** @type {string} */ body) => bandPage(app, { look: LOOK, crumbs: crumb('Everyone’s courses'), title: esc(title), titleCls: title.length > 20 ? 'long' : '', screen: 'everyone-course', pageCls: 'cx', body });
  const back = (/** @type {HTMLElement} */ b) => b.dataset.nav === 'back' && (everyones(app), true);
  let x = had ?? null;
  const draw = () => {
    if (!x) return;
    const c = lend(x.doc);
    frame(x.name, `<div class="two"><div class="pl mpb">${picture(x.id)}<div class="hill"><canvas id="cx-hill"></canvas></div></div><div><div class="pl pad" id="cx-about"></div><div class="pl"><h3 class="pl-h">Fastest</h3><div class="pad"><div class="set out" id="cx-who"></div><div id="cx-times"></div></div></div></div></div>`);
    about(); paint(new Map([[x.id, x.doc]]));
    requestAnimationFrame(() => { const h = $opt('#cx-hill'); if (h && x) drawProfile(h, { track: new Track(c, x.D), bg: '#141a2c' }); });
    onPage({ click: press });
  };
  const about = () => {
    if (!x || !$opt('#cx-about')) return;
    const links = [x.mine ? '' : `<button class="lk-a" data-do="like">${x.liked ? 'Liked. Take it back' : 'Like it'}</button>`, x.copy || x.mine ? '<button class="lk-a" data-do="copy">Keep a copy</button>' : '', '<button class="lk-a" data-do="friends">Race friends on it</button>',
      '<button class="lk-a" data-do="link">Copy the link</button>', x.mine ? '<button class="lk-a" data-do="down">Take it down</button>' : '<button class="lk-a" data-do="report">Report it</button>'];
    $('#cx-about').innerHTML = `<p class="cx-far">${esc(whereIs(x.doc))}, ${far(x, true)}</p><p>By ${esc(x.by)}${x.plays ? `. ${times(x.plays)}` : ''}${x.likes ? `. Liked by ${many(x.likes)}` : ''}.</p>${whatOn(x.doc) ? `<p>${whatOn(x.doc)}.</p>` : ''}${x.hidden ? '<p class="no">Players reported it, so nobody else sees it until it has been looked at.</p>' : ''}<div class="acts"><button class="btn go" data-do="race">Race it</button>${links.join('')}</div>`;
  };
  let who = 'hsB', turn = 0;
  const fastest = async () => {
    if (!x || !$opt('#cx-times')) return;
    const at = x, n = ++turn, all = Object.keys(WHO).filter((d) => d === 'hsB' || d === 'hsG' || at.divs.includes(d));
    $('#cx-who').innerHTML = words(all.map((d) => [d, WHO[d]]), who, 'who');
    const b = await board(`o|${at.race}|${who}|${at.D}`);
    if (n !== turn || !$opt('#cx-times')) return;
    const me = mine().id, rows = b?.rows ?? [], line = (/** @type {import('../game/boards.js').Row} */ r, /** @type {number} */ i) => `<tr${me && r.id === me ? ' class="me"' : ''}><td>${i}</td><td>${me && r.id === me ? 'You' : esc(r.n)}</td><td>${fmtTime(r.t)}</td></tr>`;
    const own = b?.me && b.me > TOP ? rows.find((r) => r.id === me) : null;
    $('#cx-times').innerHTML = !b ? '<p>No connection, so no times.</p>' : !rows.length ? '<p>No times yet. The first one here is the record.</p>' : `<table>${rows.slice(0, TOP).map((r, i) => line(r, i + 1)).join('')}${own ? line(own, Number(b.me)) : ''}</table>`;
  };
  const press = (/** @type {HTMLElement} */ b) => {
    const what = b.dataset.do;
    if (back(b) || !x) return;
    const at = x, bad = (/** @type {any} */ e) => app.toast(e?.message || 'That didn\'t go through.');
    if (b.dataset.k === 'who') { who = b.dataset.v ?? who; void fastest(); }
    else if (what === 'race') raceIt(app, at.doc);
    else if (what === 'friends') void import('./lobby.js').then((m) => m.hostOn(app, lend(at.doc).id)).catch((e) => app.loadFailed(e));
    else if (what === 'link') void copyLine(b, `${gameLink()}#course=${at.id}`, 'The link, to copy');
    else if (what === 'copy') { const key = saveOwn({ ...at.doc, name: freeName(at.name) }); app.toast(key ? 'It\'s in your courses, to race or change.' : 'There is no room for another course. Delete one first.'); }
    else if (what === 'like') void like(at.id, !at.liked).then((r) => { x = { ...at, liked: r.liked, likes: r.likes }; about(); }, bad);
    else if (what === 'down') ask(app, `<h3>Take ${esc(at.name)} down?</h3><p>Nobody else will be able to race it, and the times on it will be gone. You keep the course.</p>`, ['Take it down', 'Leave it up'], () => { void takeDown(at.id).then(() => { app.toast('It has been taken down.'); everyones(app); }, bad); });
    else if (what === 'report') {
      let why = 0;
      const m = app.modal(`<h3>Report ${esc(at.name)}</h3><p>What is wrong with it?</p><div class="cx-ask"></div><div class="btn-row"><button class="btn go" data-s="yes">Report it</button><button class="btn" data-s="no">Cancel</button></div>`), list = () => { $('.cx-ask', m).innerHTML = words(WRONGS.map((t, i) => [String(i), esc(t)]), String(why), 'why'); };
      list();
      m.onclick = (e) => {
        const p = hit(e);
        if (p?.dataset.k === 'why') { why = Number(p.dataset.v); list(); }
        else if (p?.dataset.s === 'yes') { app.closeModal(); void report(at.id, why).then(() => app.toast('Thank you. It will be looked at.'), bad); }
        else if (e.target === m || p) app.closeModal();
      };
    }
  };
  if (x) { draw(); void fastest(); } else { frame('A shared course', '<div class="pl"><div class="pl-row"><b>Getting the course…</b></div></div>'); onPage({ click: back }); }
  const page = $opt('#scr-page .cx'), got = await course(id);
  if (!page?.isConnected) return; // (they have gone elsewhere)
  if (!got.x) {
    if (x && !got.here) return;
    frame(x?.name ?? 'A shared course', `<div class="pl"><div class="pl-row"><b>${got.here ? 'This course isn’t here any more.' : 'No connection. Try the link again later.'}</b></div></div>`); onPage({ click: back });
    return;
  }
  const first = !x; x = got.x;
  if (first) draw(); else about();
  if (first && !x.divs.includes(who)) who = x.divs[0] ?? who;
  void fastest();
}

// ---------------------------------------------------------------- one of yours, for everyone
/** @param {App} app @param {OwnDoc} doc one that can be raced */
export function sharePage(app, doc) {
  styled();
  const F = factsOf(doc), run = runOn(doc), best = ownBest(lend(doc).id);
  let copy = true, busy = false;
  const page = (/** @type {string} */ side) => bandPage(app, { look: LOOK, crumbs: crumb('Your courses'), title: 'Share with everyone', screen: 'everyone-share', pageCls: 'cx',
    body: `<div class="two"><div class="pl mpb">${picture('own')}<div class="tx"><b>${esc(doc.name)}</b><small>${far(F)}${best ? `<br>You raced it in ${fmtTime(best.t)}` : ''}</small></div></div><div class="pl">${side}</div></div>` });
  if (!run) page('<h3 class="pl-h">Race it first</h3><div class="pad"><p>A course goes up once you have raced it to the finish yourself.</p><div class="acts"><button class="btn go" data-do="race">Race it</button></div></div>');
  else page(`<h3 class="pl-h">What people see</h3><div class="pad"><p>The course, its name, and the name you put here. Nothing else about you.</p><p><label class="sm" for="cx-by">Made by</label><input class="in" id="cx-by" maxlength="24" autocomplete="off" value="${esc(mine().name)}"></p><div class="set"><span>Others can keep a copy and change it</span></div><div class="set out" id="cx-copy">${words([['1', 'Yes'], ['', 'No']], '1', 'copy')}</div>
    <label class="ag"><input type="checkbox" id="cx-ok"> I made this course and I’m happy for anyone to race it.</label><p class="no" id="cx-no" role="alert"></p><button class="btn go" data-do="share">Share with everyone</button><p class="sm" style="margin:14px 0 0">You can take it down at any time.</p></div>`);
  paint(new Map([['own', doc]]));
  // (up already: its page, where it can be taken down)
  void yours().then((L) => { const up = L.find((x) => x.race === F.race); if (up && $opt('#scr-page .mpb [data-c="own"]') && !busy) { app.toast('This course is up already.'); void coursePage(app, up.id, { x: up }); } });
  onPage({ click: (b) => {
    const what = b.dataset.do, no = $opt('#cx-no');
    if (b.dataset.nav === 'back') creator(app);
    else if (b.dataset.k === 'copy') { copy = !!b.dataset.v; $('#cx-copy').innerHTML = words([['1', 'Yes'], ['', 'No']], copy ? '1' : '', 'copy'); }
    else if (what === 'race') raceIt(app, doc);
    else if (what === 'share' && run && no && !busy) {
      const by = nameIn(/** @type {HTMLInputElement} */ ($('#cx-by')));
      if (!by) return;
      if (!(/** @type {HTMLInputElement} */ ($('#cx-ok'))).checked) { no.textContent = 'Check the box first.'; return; }
      busy = true; no.textContent = ''; b.textContent = 'Checking your run…'; b.setAttribute('disabled', '');
      if (!mine().name) keepMine({ name: by });
      void putUp(doc, { by, copy, run }).then((r) => {
        busy = false;
        if (!no.isConnected) { app.toast('bad' in r ? r.bad : `${doc.name} is up for everyone.`); return; }
        if ('bad' in r) { no.textContent = r.bad; b.textContent = 'Share with everyone'; b.removeAttribute('disabled'); return; }
        app.toast('It\'s up for everyone to race.'); void coursePage(app, r.id);
      });
    }
  }, input: (t) => { if (t.id === 'cx-by') t.setCustomValidity(''); }, change: (t) => { const no = $opt('#cx-no'); if (t.id === 'cx-ok' && no) no.textContent = ''; } });
}
