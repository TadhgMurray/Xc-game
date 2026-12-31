// The course creator: the player's own courses, sent to a friend and opened from one. The page a course is made on is creatorEdit.js.

import { esc, fmtTime } from '../util.js';
import { xcDist } from '../data/courses.js';
import { GOING, LAND, blankDoc, lineOf, raceOf } from '../game/ownCourse.js';
import { LOOKS, SEASONS, whereIs } from '../game/ownLooks.js';
import { canRace, troubles } from '../game/ownCheck.js';
import { READY, makeOne } from '../game/ownMake.js';
import { decodeCourse, encodeCourse } from '../game/ownCode.js';
import { MOST, copyOwn, deleteOwn, freeName, lend, ownKept, ownList, renameOwn, saveOwn } from '../game/ownStore.js';
import { forgetTimes, ownBest } from '../game/ownTimes.js';
import { okName, shownName } from '../game/okName.js';
import { pictureOf } from '../render/ownPicture.js';
import { drawMap } from '../render/overview.js';
import { edit } from './creatorEdit.js';
import { climbOf, lapsSaid } from './creatorTools.js';
import { ask, bandPage, hit, onPage, plural } from './pageKit.js';
import { $, $$, $opt } from './screenTypes.js';
import { copyLine } from './copyLine.js';
import { gameLink } from './share.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */

const BACK = '<button class="btn ghost small" data-nav="home">← Menu</button>';
/** the page's own style, once */
export const styled = () => { if (!document.querySelector('link[href$="creator.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/creator.css'; document.head.append(l); } };
/** a course in a line @param {OwnDoc} doc */
function lineAbout(doc) {
  const r = raceOf(doc);
  if (!r) return 'Nothing drawn yet';
  const laps = !doc.loop ? '' : doc.order.length ? `, ${lapsSaid(doc)}` : r.laps > 1.02 ? `, ${lapsText(r.laps)}` : '';
  return `${xcDist(r.D)}${laps}, ${climbOf(doc).up} m of climb`;
}
/** @param {number} n */
export const lapsText = (n) => (Math.abs(n - Math.round(n)) < 0.02 ? plural(Math.round(n), 'lap') : `${n.toFixed(1)} laps`);

// ---------------------------------------------------------------- the player's courses
/** who opened it, when that wasn't the menu: what its way out says, and where that goes @type {{ label: string, go: () => void } | null} */ let from = null;
/** The creator, from outside it. @param {App} app @param {{ label: string, go: () => void } | null} [o] */
export function creatorHome(app, o = null) { from = o; creatorList(app); }
/** Its first page, from inside it: the way out stays as it was. @param {App} app */
export function creatorList(app) {
  styled();
  const list = ownList();
  const card = (/** @type {import('../game/ownStore.js').Kept} */ { key, doc }) => {
    const bad = troubles(doc).find((t) => t.stop), best = bad ? null : ownBest(lend(doc).id);
    return `<div class="cr-own" data-key="${key}"><button class="thumb" data-do="edit" aria-label="Edit ${esc(doc.name)}"><canvas data-own="${key}"></canvas></button><div><b>${esc(doc.name)}</b><small>${esc(whereIs(doc))}, ${SEASONS[doc.season].label.toLowerCase()}<br>${bad ? `<b class="cr-no">Not ready yet.</b> ${esc(bad.t)}` : `${lineAbout(doc)}${best ? `<br>Your best ${fmtTime(best.t)}` : ''}`}</small>
      <div class="cr-links"><button class="lk-a" data-do="${bad ? 'edit' : 'race'}">${bad ? 'Finish it' : 'Race it'}</button>${bad ? '' : '<button class="lk-a" data-do="edit">Edit</button>'}<button class="lk-a" data-do="more">More</button></div></div></div>`;
  };
  bandPage(app, { look: { k: 'trail', scene: 'xc-4' }, crumbs: from ? `<button class="btn ghost small" data-nav="home">← ${esc(from.label)}</button>` : BACK, title: 'Course creator', screen: 'creator', pageCls: 'cr-home',
    body: `<div><div class="pl"><button class="pl-row" data-new="blank"><span><b>Start from scratch</b><small>Empty land</small></span></button><button class="pl-row" data-new="random"><span><b>Start from a random course</b><small>A new one each time, yours to change</small></span></button><button class="pl-row" data-new="code"><b>Open a friend's</b></button><button class="pl-row" data-new="all"><span><b>Everyone's courses</b><small>Race what other players have made</small></span></button></div>
      <div class="pl"><h3 class="pl-h">Your courses</h3>${list.map(card).join('') || '<div class="pl-row"><b>Nothing saved yet</b></div>'}</div></div>
      <div class="cr-temps"><h3 class="pl-h">Start from a template</h3><div class="cr-ready">${READY.map((r) => `<button class="pl" data-ready="${r.k}" aria-label="Start from ${esc(r.wish.name ?? '')}"><span class="thumb"><canvas data-ready-map="${r.k}"></canvas></span><span class="pl-row"><span><b>${esc(r.wish.name ?? '')}</b><small>${esc(r.t)}</small></span></span></button>`).join('')}</div></div>` });
  // (a card at a time: each land is drawn the first time)
  const jobs = $$('.cr-home canvas').map((cv) => () => {
    const { own, readyMap } = cv.dataset, doc = own ? ownKept(own)?.doc : readyDoc(String(readyMap));
    if (doc) miniMap(/** @type {HTMLCanvasElement} */ (cv), doc);
  });
  const next = () => { const j = jobs.shift(); if (!j || !$opt('.cr-home')) return; j(); setTimeout(next, 0); };
  requestAnimationFrame(next);
  onPage({ click: (b) => {
    const { nav, ready } = b.dataset, key = /** @type {HTMLElement | null} */ (b.closest('[data-key]'))?.dataset.key ?? '', what = b.dataset.do, start = b.dataset.new;
    if (nav === 'home') { if (from) from.go(); else app.home(); }
    else if (start === 'random') newRandom(app);
    else if (start === 'blank') edit(app, { ...blankDoc(), name: freeName('My course'), seed: 1 + Math.floor(Math.random() * 65000) });
    else if (start === 'code') askCode(app);
    else if (start === 'all') community(app, (m) => m.everyones(app));
    else if (ready) { const d = readyDoc(ready); if (d) edit(app, { ...d, name: freeName(d.name) }); }
    else if (what === 'race') raceIt(app, /** @type {OwnDoc} */ (ownKept(key)?.doc));
    else if (what === 'edit') { const k = ownKept(key); if (k) edit(app, k.doc, key); }
    else if (what === 'more') more(app, key, () => creatorList(app));
  } });
}
/** @type {Map<string, OwnDoc>} */ const readies = new Map();
/** @param {string} k */
const readyDoc = (k) => { let d = readies.get(k); const r = READY.find((x) => x.k === k); if (!d && r) readies.set(k, (d = makeOne(r.seed, r.wish))); return d ?? null; };
/** a course on a card, raced or not yet @param {HTMLCanvasElement} cv @param {OwnDoc} doc */
function miniMap(cv, doc) {
  if (canRace(doc)) { drawMap(cv, lend(doc), { casing: 'rgba(255,255,255,0.55)' }); return; }
  const r = cv.getBoundingClientRect(), x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), l = lineOf(doc), S = Math.min(r.width, r.height) / LAND;
  cv.width = r.width * 2; cv.height = r.height * 2; x.scale(2, 2); x.imageSmoothingEnabled = false;
  const X = (r.width - LAND * S) / 2; x.fillStyle = LOOKS[doc.look].theme.grass; x.fillRect(0, 0, r.width, r.height); x.drawImage(pictureOf(doc, `draft ${JSON.stringify(doc)}`), X, 0, LAND * S, LAND * S);
  if (l) { x.beginPath(); for (let i = 0; i < l.n; i += 4) x.lineTo(X + l.X[i] * S, l.Y[i] * S); if (l.loop) x.closePath(); x.lineWidth = 3; x.strokeStyle = '#fffbef'; x.stroke(); }
}
/** one laid out at random. It isn't kept until something on it is changed, or it is raced (creatorEdit.js) @param {App} app */
export function newRandom(app) {
  const d = makeOne(Math.floor(Math.random() * 2 ** 31)); edit(app, { ...d, name: freeName(d.name) }, null, true);
}
/** @param {App} app */
export const full = (app) => app.toast(ownList().length >= MOST ? `You have ${MOST} courses, as many as there is room for. Delete one to keep another.` : 'The course couldn\'t be saved in this browser.', 6000);
/** @param {App} app @param {(m: typeof import('./community.js')) => unknown} go */
const community = (app, go) => void import('./community.js').then(go).catch((e) => app.loadFailed(e));
/** the race's own page, with this course picked @param {App} app @param {OwnDoc} doc */
export function raceIt(app, doc) {
  from = null; // (a race ends at the menu)
  const c = lend(doc);
  void import('./quick.js').then((m) => m.quickRace(app, { course: c.id })).catch((e) => { console.error(e); app.toast('The race couldn\'t be opened. Check your connection.'); });
}
/** rename, copy, share, delete @param {App} app @param {string} key @param {() => void} done */
function more(app, key, done) {
  const k = ownKept(key); if (!k) return;
  const m = app.modal(`<h3>${esc(k.doc.name)}</h3><label class="label" for="cr-name2">Name</label><input type="text" id="cr-name2" maxlength="24" autocomplete="off" value="${esc(k.doc.name)}">
    <div class="btn-row" style="margin-top:16px"><button class="btn go" data-m="name">Save the name</button><button class="btn" data-m="copy">Make a copy</button><button class="btn" data-m="share">Share</button><button class="btn" data-m="del">Delete</button></div>`);
  m.onclick = (e) => {
    const w = /** @type {HTMLElement | null} */ (hit(e, '[data-m]'))?.dataset.m;
    if (e.target === m) app.closeModal();
    if (w === 'name') { const n = nameOf(/** @type {HTMLInputElement} */ ($('#cr-name2')), app); if (n) { renameOwn(key, n); app.closeModal(); done(); } }
    if (w === 'copy') { app.closeModal(); if (!copyOwn(key)) full(app); done(); }
    if (w === 'share') { app.closeModal(); share(app, k.doc); }
    if (w === 'del') { app.closeModal(); ask(app, `<h3>Delete ${esc(k.doc.name)}?</h3><p>The course and your times on it will be gone.</p>`, ['Delete it', 'Keep it'], () => { const c = raceOf(k.doc) && canRace(k.doc) ? lend(k.doc) : null; deleteOwn(key); if (c && !ownList().some((x) => canRace(x.doc) && lend(x.doc).id.split('_')[1] === c.id.split('_')[1])) forgetTimes(c.id); done(); }); }
  };
}
/** a name typed, or '' where it won't do @param {HTMLInputElement} box @param {App} app */
export function nameOf(box, app) {
  const n = shownName(box.value);
  if (n && okName(n)) return n;
  app.toast(n ? 'Pick another name.' : 'Give it a name.');
  return '';
}

// ---------------------------------------------------------------- sent to a friend, and from one
/** @param {App} app @param {OwnDoc} doc */
export function share(app, doc) {
  const code = encodeCourse(doc), url = `${gameLink()}#own=${code}`;
  const m = app.modal(`<h3>Share ${esc(doc.name)}</h3><p>The link holds the whole course. Whoever opens it can race it and keep a copy.${canRace(doc) ? ' To have it listed for all to race, share it with everyone.' : ''}</p><textarea class="cr-code" readonly rows="4" aria-label="The link">${esc(url)}</textarea><div class="btn-row"><button class="btn go" data-s="link">Copy the link</button>${typeof navigator.share === 'function' ? '<button class="btn" data-s="send">Send</button>' : ''}${canRace(doc) ? '<button class="btn" data-s="all">Share with everyone</button>' : ''}<button class="btn" data-s="no">Close</button></div>`);
  m.onclick = (e) => {
    const b = hit(e, '[data-s]'), w = b?.dataset.s;
    if (e.target === m || w === 'no') app.closeModal();
    else if (b && w === 'link') void copyLine(b, url, 'The link, to copy');
    else if (w === 'all') { app.closeModal(); community(app, (c) => c.sharePage(app, doc)); }
    else if (w === 'send') navigator.share({ title: doc.name, text: `${doc.name}, a cross country course I made in Harrier`, url }).catch(() => {});
  };
}
/** @param {App} app */
function askCode(app) {
  const m = app.modal('<h3>Open a friend\'s course</h3><label class="label" for="cr-in">Paste the link or code</label><textarea id="cr-in" class="cr-code" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><p class="cr-no" id="cr-in-no" role="alert"></p><div class="btn-row"><button class="btn go" data-s="open">Open it</button><button class="btn" data-s="no">Cancel</button></div>');
  m.onclick = (e) => {
    const w = hit(e, '[data-s]')?.dataset.s;
    if (e.target === m || w === 'no') app.closeModal();
    if (w !== 'open') return;
    const r = decodeCourse(/** @type {HTMLTextAreaElement} */ ($('#cr-in')).value);
    if ('bad' in r) { $('#cr-in-no').textContent = r.bad; return; }
    app.closeModal(); sent(app, r.doc);
  };
}
/** A course from a link. @param {App} app @param {string} text */
export function openShared(app, text) {
  const r = decodeCourse(text);
  if ('bad' in r) { creatorHome(app); app.toast(`That course couldn't be opened. ${r.bad}`, 7000); return; }
  sent(app, r.doc);
}
/** a friend's course, before it is kept @param {App} app @param {OwnDoc} doc */
function sent(app, doc) {
  styled();
  const ok = canRace(doc), had = ownList().find((k) => JSON.stringify(k.doc) === JSON.stringify(doc)), keep = () => { const k = had?.key ?? saveOwn(doc); if (!k) full(app); return k; };
  bandPage(app, { look: { k: 'trail', scene: 'xc-4' }, crumbs: BACK, title: esc(doc.name), screen: 'creator-sent', head: '<p class="lead">A course made by another player</p>',
    body: `<div class="cr-sent"><div class="pl"><div class="cr-pic"><canvas id="cr-pic"></canvas></div></div><div class="pl cr-sent-t"><p class="cr-big">${esc(lineAbout(doc))}</p><p>${esc(whereIs(doc))}, ${SEASONS[doc.season].label.toLowerCase()}. ${esc(GOING[doc.mud].label)} ground.</p>${ok ? '' : `<p class="cr-no">It can't be raced as it is. ${esc(troubles(doc)[0].t)}</p>`}
      <div class="btn-row">${ok ? '<button class="btn go" data-s="race">Keep it and race</button>' : ''}<button class="lk-a" data-s="edit">Keep it and change it</button><button class="lk-a" data-s="no">No thanks</button></div></div></div>` });
  requestAnimationFrame(() => { const c = $opt('#cr-pic'); if (c) miniMap(/** @type {HTMLCanvasElement} */ (c), doc); });
  onPage({ click: (b) => {
    const { nav, s } = b.dataset;
    if (nav === 'home') app.home();
    else if (s === 'no') creatorHome(app);
    else if (s === 'race') { keep(); raceIt(app, doc); }
    else if (s === 'edit') { const k = keep(); edit(app, doc, k); }
  } });
}

export { edit };
