// The runner's career is a training log book: on a computer two open pages with the sections down the left, on a phone one page
// with a part of it at a time, its tabs on top and the main sections along the bottom. The look is css/logbook.css.

import { esc } from '../util.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {{ k: string, t: string, n?: string | number, hot?: boolean, sub?: string }} Place a section: its name, a count beside it (hot: something there needs you), and a line for the phone's list of the rest */
/**
 * @typedef {{ title: string, lines?: string, crumbs?: string, badge?: string, screen?: string, cls?: string, keep?: string,
 *   left: string, right?: string, tabs?: (readonly [string, string] | null | '' | false)[], nav?: Place[], at?: string, onNav?: (k: string) => void,
 *   main?: string[], navTabs?: boolean, pick?: boolean, onTab?: (k: string) => void, foot?: string, note?: string, footOpen?: string, phoneFoot?: string, open?: boolean, phone?: { title: string, lines?: string } }} Book
 *   phone: another title there. title, lines, crumbs, left, right, foot, note: markup. tabs: a phone's, each with the parts marked by its key (part).
 *   navTabs: the sections are a phone's tabs. pick: on a computer the right page shows one part at a time too. onTab: a tab was pressed
 *   main: the sections along the bottom of a phone, four of them; the rest are behind More. phoneFoot: a foot only a phone has. footOpen: the foot while one row of a list is open on a phone
 */

/** the tab each page was left on, on a phone @type {Map<string, string>} */
const tabOf = new Map();
/** Show this tab when the page is next drawn. @param {string} screen @param {string} k */
export const setTab = (screen, k) => { tabOf.set(screen, k); };

/** The tab a page is on. @param {string} screen */
export const tabNow = (screen) => tabOf.get(screen);
/** A part of a page: on a phone it shows with its own tab only. @param {string} k @param {string} html @param {string} [cls] */
export const part = (k, html, cls = '') => (html ? `<div class="bk-p${cls ? ` ${cls}` : ''}" data-p="${k}">${html}</div>` : '');
/** A heading with what's under it. @param {string} title markup @param {string} body @param {string} [link] a small action beside the heading */
export const sec = (title, body, link = '') => `<section class="bk-s"><div class="hd"><h3>${title}</h3>${link}</div>${body}</section>`;
/** A small action. @param {string} attrs @param {string} t */
export const act = (attrs, t) => `<button type="button"${attrs.startsWith('class=') ? '' : ' class="lk"'} ${attrs}>${t}</button>`;
/** A plain row: a name, a line under it, and what stands at its right. All of it markup. @param {string} t @param {string} [sub] @param {string} [end] */
export const row = (t, sub = '', end = '') => `<div class="r"><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end ? `<span class="e">${end}</span>` : ''}</div>`;
/** A fact with its name at the left. @param {string} k @param {string} t @param {string} [sub] */
export const fact = (k, t, sub = '') => (t ? `<div class="kv"><b>${k}</b><span>${t}${sub ? `<small>${sub}</small>` : ''}</span></div>` : '');
/** The name over one school's or runner's page. @param {string} color @param {string} t @param {string} sub @param {string} [tag] */
export const nameHead = (color, t, sub, tag = '') => `<div class="nm"><u style="background:${esc(color)}"></u><div><h3>${t}</h3><small>${sub}</small></div>${tag ? `<em>${tag}</em>` : ''}</div>`;

/** @param {Place} p @param {string | undefined} at */
const navHtml = (p, at) => `<button type="button" data-book="${p.k}"${p.k === at ? ' class="on" aria-current="page"' : ''}>${esc(p.t)}${p.n != null && p.n !== '' ? `<i${p.hot ? ' class="hot"' : ''}>${esc(String(p.n))}</i>` : ''}</button>`;

/** Draw one of the book's pages. @param {App} app @param {Book} o @returns {HTMLElement} the page */
export function bookPage(app, o) {
  const screen = o.screen ?? '', tabs = (o.tabs ?? []).flatMap((t) => (t ? [t] : [])), nav = o.nav ?? [], main = o.main ?? [];
  let tab = tabOf.get(screen) ?? '';
  if (!tabs.some(([k]) => k === tab)) tab = tabs[0]?.[0] ?? '';
  const low = nav.filter((p) => main.includes(p.k)).sort((a, b) => main.indexOf(a.k) - main.indexOf(b.k)), rest = nav.filter((p) => !main.includes(p.k));
  const more = o.at === 'more' || rest.some((p) => p.k === o.at);
  const headOf = (/** @type {{ title: string, lines?: string }} */ x) => `<h2${x.title.length > 17 ? ' class="long"' : ''}>${x.title}</h2>${x.lines ? `<p>${x.lines}</p>` : ''}`, crumbs = o.crumbs ? `<div class="crumbs">${o.crumbs}</div>` : '';
  app.page(`<div class="bk${o.right ? '' : ' one'}${o.open ? ' open' : ''}${o.cls ? ` ${o.cls}` : ''}${o.pick ? ' pick' : ''}${low.length ? ' low' : ''}">
    <aside class="bk-side"><div class="bk-top">${crumbs}${headOf(o)}</div>${nav.length ? `<nav class="bk-nav" aria-label="Sections">${nav.map((p) => navHtml(p, o.at)).join('')}</nav>` : ''}
      ${o.foot || o.footOpen || o.phoneFoot ? `<div class="foot-bar">${o.note ? `<div class="bk-note">${o.note}</div>` : ''}${o.phoneFoot ? `<div class="foot-b ph">${o.phoneFoot}</div>` : `<div class="foot-b${o.footOpen ? ' shut' : ''}">${o.foot ?? ''}</div>`}${o.footOpen ? `<div class="foot-b opened">${o.footOpen}</div>` : ''}</div>` : ''}</aside>
    <div class="bk-book"><div class="bk-h">${o.badge && !o.phone ? `<span class="ov">${o.badge}</span>` : ''}${crumbs}${headOf(o.phone ?? o)}</div>
      ${tabs.length > 1 ? `<div class="bk-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" data-part="${k}" aria-selected="${k === tab}">${t}</button>`).join('')}</div>` : ''}${o.navTabs ? `<div class="bk-tabs">${nav.map((p) => `<button type="button" data-book="${p.k}" aria-selected="${p.k === o.at}">${esc(p.t)}${p.n ? ` ${p.n}` : ''}</button>`).join('')}</div>` : ''}
      <div class="bk-pages"><div class="bk-l">${o.left}</div>${o.right ? `<div class="bk-r">${o.right}</div>` : ''}</div></div>
    ${low.length ? `<nav class="bk-low" aria-label="Main sections">${low.map((p) => navHtml({ ...p, n: p.hot ? '' : undefined }, o.at)).join('')}<button type="button" data-book="more"${more ? ' class="on"' : ''}>More</button></nav>` : ''}
  </div>`, screen || null, o.keep);
  const page = /** @type {HTMLElement} */ (document.querySelector('#scr-page'));
  showTab(page, tab);
  for (const t of page.querySelectorAll('[data-part]')) {
    t.addEventListener('click', (e) => {
      const k = /** @type {HTMLElement} */ (t).dataset.part ?? '';
      e.stopPropagation(); tabOf.set(screen, k); page.querySelector('.bk')?.classList.remove('open'); showTab(page, k); page.scrollTop = 0; o.onTab?.(k);
    });
  }
  for (const n of page.querySelectorAll('.bk-nav, .bk-low, .bk-tabs')) {
    n.addEventListener('click', (e) => {
      const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-book]'));
      e.stopPropagation();
      if (b) o.onNav?.(b.dataset.book ?? '');
    });
  }
  return page;
}
/** @param {ParentNode} page @param {string} k */
function showTab(page, k) {
  for (const p of /** @type {NodeListOf<HTMLElement>} */ (page.querySelectorAll('.bk-p'))) p.classList.toggle('on', !k || p.dataset.p === k);
  for (const b of /** @type {NodeListOf<HTMLElement>} */ (page.querySelectorAll('.bk-tabs [data-part]'))) b.setAttribute('aria-selected', String(b.dataset.part === k));
}
/** Bring something on the page into sight, whichever tab it's on. @param {string} sel */
export function showIn(sel) {
  const page = document.querySelector('#scr-page'), el = page?.querySelector(sel), p = /** @type {HTMLElement | null | undefined} */ (el?.closest('.bk-p'));
  if (page && p) showTab(page, p.dataset.p ?? '');
  el?.scrollIntoView({ block: 'center' });
}
/** The sections a phone keeps behind More, as a page of their own. @param {Place[]} nav @param {string[]} main */
export const moreHtml = (nav, main) => sec('More', nav.filter((p) => !main.includes(p.k)).map((p) => `<button type="button" class="r go-r" data-sec="${p.k}"><span><b>${esc(p.t)}</b>${p.sub ? `<small>${p.sub}</small>` : ''}</span>${p.n != null && p.n !== '' ? `<span class="e">${esc(String(p.n))}</span>` : ''}</button>`).join(''));

/**
 * A page drawn as one of the menu's (pageKit bandPage), in the book: `body` is the left page and `right` the other.
 * @param {App} app @param {{ crumbs?: string, title: string, head?: string, body: string, right?: string, screen?: string, foot?: string, note?: string, tabs?: Book['tabs'], onTab?: Book['onTab'], cls?: string, open?: boolean, main?: string[], nav?: Place[], at?: string, onNav?: (k: string) => void, badge?: string, keep?: string }} o
 */
export const bookBand = (app, { head = '', body, ...o }) => bookPage(app, { ...o, lines: head.replace(/^<p class="lead">([\s\S]*)<\/p>$/, '$1'), left: body });
