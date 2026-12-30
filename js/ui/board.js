// The coach's page: a team room board. On a computer a green column at the side has the team, its sections and the main button,
// with the papers pinned beside it. On a phone the same page is a header, tabs for the parts of a section, one paper, and the
// main button over the sections at the bottom. The look is css/board.css.

import { q } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** a part of a section on a phone: its key and the word on its tab @typedef {readonly [string, string]} Part */

/** as wide as a computer: all of it in one view (css/board.css has the same number) */
export const big = () => !!globalThis.matchMedia?.('(min-width: 900px)').matches;
/** the part each page was left on, while you play @type {Map<string, string>} */
const LEFT = new Map();

/** A small action: a word to press. @param {string} attrs @param {string} text @param {boolean} [on] it's on already */
export const lk = (attrs, text, on = false) => `<button type="button" class="lk${on ? ' on' : ''}" ${attrs}>${text}</button>`;
/**
 * A paper on the board.
 * @param {string} title @param {string} body
 * @param {{ act?: string, c?: '' | 'b' | 'y', part?: string, cls?: string, attrs?: string }} [o] act: what can be done with it, at its head; c: a blue pin, or yellow paper; part: the tab it's under on a phone
 */
export const pin = (title, body, { act = '', c = '', part = '', cls = '', attrs = '' } = {}) => `<section class="pin${c ? ` ${c}` : ''}${cls ? ` ${cls}` : ''}"${part ? ` data-part="${part}"` : ''}${attrs}>${title || act ? `<div class="bd-h"><h3>${title}</h3>${act}</div>` : ''}${body}</section>`;
/** A line of a paper: its name, a few words under it, what's at the end. @param {string} t @param {string} [sub] @param {string} [end] @param {string} [n] before it */
export const line = (t, sub = '', end = '', n = '') => `<div class="bd-r">${n ? `<b class="n">${n}</b>` : ''}<span class="t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</div>`;
/** What there is to know, a word and what it is. @param {(readonly [string, string, string?] | null | undefined | false | '')[]} rows */
export const kv = (rows) => `<dl class="bd-kv">${rows.map((r) => (r ? `<div><dt>${r[0]}</dt><dd>${r[1]}${r[2] ? `<small>${r[2]}</small>` : ''}</dd></div>` : '')).join('')}</dl>`;
/** Panels as papers. @param {string} html */
export const pins = (html) => html.replace(/class="(?:panel|(?=week-card))/g, (m) => (m.endsWith('panel') ? 'class="pin' : 'class="pin '));
/** The columns the papers hang in. @param {string} cls how wide each is (css/board.css) @param {string[]} cols */
export const cols = (cls, cols) => `<div class="bd-cols ${cls}">${cols.map((c) => `<div class="bd-col">${c}</div>`).join('')}</div>`;

/** sections a phone has no room for along the bottom */
const EXTRA = new Set(['program', 'recruit', 'poll', 'history']);
/** The sections. @param {[string, string][]} tabs @param {string} cur @param {Record<string, number>} [count] what waits in one */
export function sections(tabs, cur, count = {}) {
  const many = tabs.length > 5, at = (/** @type {[string, string]} */ [k]) => many && EXTRA.has(k);
  const btn = (/** @type {[string, string]} */ [k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${cur === k}" class="${cur === k ? 'on' : ''}" style="order:${tabs.findIndex(([x]) => x === k)}">${l}${count[k] ? `<i aria-label="${count[k]} waiting">${count[k]}</i>` : ''}</button>`;
  const rest = tabs.filter(at);
  return `<div class="bd-nav" id="tabs" role="tablist" style="--n:${tabs.length - rest.length + +many}">${tabs.filter((t) => !at(t)).map(btn).join('')}${many ? `<div class="bd-xtra" role="presentation">${rest.map(btn).join('')}</div><button type="button" class="bd-more${rest.some(([k]) => k === cur) ? ' on' : ''}" data-more="1" aria-expanded="false">More</button>` : ''}</div>`;
}

/** the page that's up, and whose tab it remembers @type {[string, HTMLElement] | null} */
let UP = null;
/** Show the part of the page that this is in (a phone has one at a time). @param {Element} el */
export function showPart(el) {
  const p = /** @type {HTMLElement | null} */ (el.closest('[data-part].off'));
  if (p && UP?.[1].contains(p)) show(UP[0], UP[1], p.dataset.part);
}
/** @param {string} key @param {HTMLElement} root @param {string} [to] */
function show(key, root, to) {
  const tabs = /** @type {HTMLElement[]} */ ([...root.querySelectorAll('[data-bp]')]), has = (/** @type {string | undefined} */ k) => tabs.some((t) => t.dataset.bp === k);
  if (!tabs.length) return;
  const k = has(to) ? /** @type {string} */ (to) : has(LEFT.get(key)) ? /** @type {string} */ (LEFT.get(key)) : tabs[0].dataset.bp ?? '';
  LEFT.set(key, k);
  for (const t of tabs) { const on = t.dataset.bp === k; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); }
  for (const p of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-part]'))) p.classList.toggle('off', p.dataset.part !== k);
}
/**
 * A page of the board, given what bandPage (pageKit.js) is.
 * @param {App} app
 * @param {{ crumbs?: string, title: string, head?: string, body: string, screen?: string, foot?: string, nav?: string, parts?: Part[], keyOf?: string, start?: boolean, cls?: string, style?: string, pageCls?: string }} o
 *   nav: the sections; parts: the tabs a phone has; keyOf: whose tab is remembered (else the screen's); start: back to the first of them
 */
export function board(app, { crumbs = '', title, head = '', body, screen = '', foot = '', nav = '', parts = [], keyOf = screen, start = false, cls = '' }) {
  const tabs = parts.length > 1 ? `<div class="bd-tabs" role="tablist" style="--n:${parts.length}">${parts.map(([k, l]) => `<button type="button" role="tab" data-bp="${k}">${l}</button>`).join('')}</div>` : '';
  app.page(`<div class="bd${cls ? ` ${cls}` : ''}${nav ? ' has-nav' : ''}"><div class="bd-side"><header class="bd-head">${crumbs ? `<div class="crumbs">${crumbs}</div>` : ''}<h2>${title}</h2>${head}</header>
    ${nav || foot ? `<div class="bd-dock">${nav}${foot}</div>` : ''}</div>${tabs}<div class="bd-main">${body}</div></div>`, screen);
  const root = q('#scr-page .bd');
  if (!root?.classList) return;
  if (start) LEFT.delete(keyOf);
  UP = [keyOf, root];
  show(keyOf, root);
  root.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-bp], [data-more]')), n = q('.bd-nav', root);
    if (b?.dataset.more) { const on = !!n?.classList.toggle('open'); b.setAttribute('aria-expanded', String(on)); if (on) q('.bd-xtra button', root)?.focus({ preventScroll: true }); e.stopPropagation(); return; }
    if (n?.classList.contains('open')) { n.classList.remove('open'); q('.bd-more', root)?.setAttribute('aria-expanded', 'false'); }
    if (!b) return;
    e.stopPropagation();
    show(keyOf, root, b.dataset.bp);
    const p = q('#scr-page'); if (p) p.scrollTop = 0;
  });
}
/** The part a page opens on next. @param {string} key @param {string} part */
export function openPart(key, part) { LEFT.set(key, part); }
