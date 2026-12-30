// What the menu screens share: the app they draw into, the page's event handlers, and the bits
// of markup every screen repeats (a log of lines, a uniform dot, a row of choices, stars).
import { esc } from '../util.js';
import { KITS, kitOf } from '../game/multi.js';

/** @typedef {import('./screenTypes.js').App} App the app object from main.js */
/** @typedef {{ t: string, k?: string, w?: number, brief?: string }} Line a line of a log: text and an optional tone class (w, brief: digest.js) */
/** @typedef {{ title: string, lines: Line[] }} Flash what just happened, shown at the top of a page */

// The saves, as their own modules load them (their shapes are theirs).
/** @typedef {NonNullable<ReturnType<typeof import('../game/career.js').loadCareer>>} Career */
/** @typedef {NonNullable<ReturnType<typeof import('../game/manager.js').loadDynasty>>} Dynasty */

/**
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {HTMLElement | null}
 */
export const q = (sel, root = document) => root.querySelector(sel);
/** an input's value, '' when it isn't on the page @param {string} sel */
export const val = (sel) => /** @type {HTMLInputElement | null} */ (q(sel))?.value ?? '';
/** the element under an event that matches `sel` @param {Event} e @param {string} [sel] */
export const hit = (e, sel = 'button') => /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest(sel));

/**
 * @typedef {object} Handlers
 * @property {(b: HTMLElement, e: MouseEvent) => unknown} [click] a click on a `sel` (default: a button)
 * @property {string} [sel]
 * @property {(t: HTMLInputElement) => unknown} [change]
 * @property {(t: HTMLInputElement) => unknown} [input]
 * @property {(e: KeyboardEvent, t: HTMLInputElement) => unknown} [key]
 */
/**
 * The page's handlers; any not given are cleared, so one screen's never act on the next.
 * @param {Handlers} h
 * @returns {HTMLElement} the page
 */
export function onPage({ click, sel, change, input, key }) {
  const p = /** @type {HTMLElement} */ (q('#scr-page'));
  /** @param {Event} e */
  const tgt = (e) => /** @type {HTMLInputElement} */ (e.target);
  p.onclick = click ? (e) => { const b = hit(e, sel); if (!b) return; if (b.hasAttribute('data-all')) return allRows(b); if (b.dataset.pt) pickPart(b); click(b, e); } : null;
  p.onchange = change ? (e) => change(tgt(e)) : null;
  p.oninput = input ? (e) => input(tgt(e)) : null;
  p.onkeydown = key ? (e) => key(e, tgt(e)) : null;
  return p;
}

/**
 * A yes-or-no question in the modal; the backdrop or the second button says no.
 * @param {App} app
 * @param {string} body the heading and the question
 * @param {[string, string]} labels the buttons: yes and no
 * @param {() => void} onYes
 * @param {() => void} [onNo]
 */
export function ask(app, body, [yes, no], onYes, onNo) {
  const m = app.modal(`${body}<div class="btn-row"><button class="btn go" data-y="1">${yes}</button><button class="btn" data-n="1">${no}</button></div>`);
  m.onclick = (e) => {
    const y = hit(e, '[data-y]');
    if (!y && !hit(e, '[data-n]') && e.target !== m) return;
    app.closeModal();
    if (y) onYes(); else onNo?.();
  };
}

/** @param {Line} l */
export const lineHtml = (l) => `<p class="${l.k ?? ''}">${esc(l.t)}</p>`;
/** @param {Line[]} lines */
export const logHtml = (lines) => `<div class="log">${lines.map(lineHtml).join('')}</div>`;
/** a flash panel @param {Flash} f @param {string} [attrs] on the panel */
export const flashHtml = (f, attrs = '') => `<div class="panel"${attrs}><h3>${esc(f.title)}</h3>${logHtml(f.lines)}</div>`;

/** @param {number} n @param {number} [of] */
export const stars = (n, of = 5) => '★'.repeat(n) + '☆'.repeat(of - n);
/** @param {string} k a uniform */
export const kitDot = (k) => { const K = kitOf(k); return `<i class="kit-dot" style="--k1:${K.colors[0]};--k2:${K.colors[1]}"></i>`; };
/**
 * The uniform picker's buttons.
 * @param {string} on the chosen uniform
 * @param {string} attr the attribute that carries a kit's key
 * @param {string} [extra] more attributes for each button
 */
export const kitButtons = (on, attr, extra = '') => KITS.map((k) => `<button class="kit ${on === k.k ? 'on' : ''}" \
  ${attr}="${k.k}" title="${k.label}" aria-label="${k.label} uniform" style="--k1:${k.colors[0]};--k2:${k.colors[1]}"${extra}></button>`).join('');
/**
 * Buttons for a choice, the chosen one on: `<button data-v>` each.
 * @param {ReadonlyArray<readonly [string | number, string]>} opts value and label
 * @param {string | number} on
 */
export const segButtons = (opts, on) => opts.map(([v, l]) => `<button data-v="${v}" class="${on === v ? 'on' : ''}">${l}</button>`).join('');
/** `n` and a word, plural unless n is 1 @param {number} n @param {string} w */
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** the main button's size */
export const BIG = 'style="font-size:20px"';
/** `s`, or `d` when `s` is empty or missing (unlike `??`, '' and 0 give `d`)
 * @template {string | undefined} D @param {unknown} s @param {D} d @returns {string | D} */
export const or = (s, d) => (s ? String(s) : d);

/** Standard band-header + page-body shell shared by menu/hub screens.
 * @param {App} app
 * @param {{ look?: Look, crumbs?: string, title: string, titleCls?: string, head?: string, body: string, pageCls?: string, screen?: string, style?: string, bandStyle?: string, keep?: string, foot?: string }} o keep: a part kept as it is (main.js page); foot: a bar that is always in sight (footBar) */
export function bandPage(app, { look, crumbs = '', title, titleCls = '', head = '', body, pageCls = '', screen = '', style = '', bandStyle = '', keep = '', foot = '' }) {
  app.page(`
    <div class="band"${bandStyle ? ` style="${bandStyle}"` : ''}><div class="band-in">
      ${crumbs ? `<div class="crumbs">${crumbs}</div>` : ''}
      <h2${titleCls ? ` class="${titleCls}"` : ''}>${title}</h2>${head}
    </div></div>${look?.k === 'track' ? '<div class="curb"></div>' : ''}
    <div class="page"><div class="page-in${pageCls ? ' ' + pageCls : ''}"${style ? ` style="${style}"` : ''}>${body}</div></div>${foot}`, screen, keep);
  if (look) wear(look);
}
/** @typedef {{ k: 'trail' | 'track' | 'plain', scene?: string, ground?: 'red' | 'lanes' | 'sand' | 'curve' | 'grass' }} Look how a page is dressed (css/look.css,
 *   css/courses.css): on a trail sign, a scoreboard over the track, or plain lists; scene: the picture behind the sign (img/scene); ground: what the track's page lies on */
/** The page dressed. (Its picture is fetched now, and only the one this screen's width shows. main.js undresses it as the next page is put up.) @param {Look} look */
export function wear({ k, scene = '', ground = 'red' }) {
  const p = /** @type {HTMLElement} */ (q('#scr-page')), url = (/** @type {string} */ f) => `url("${new URL(`img/scene/${f}.webp`, document.baseURI).href}")`;
  for (const x of ['trail', 'track', 'plain']) p.classList.toggle(`lk-${x}`, x === k);
  p.dataset.ground = ground;
  for (const [v, f] of [['--sc', scene], ['--scw', scene && `${scene}-w`]]) if (f) p.style.setProperty(v, url(f)); else p.style.removeProperty(v);
}
/** a setting on one line, what is picked at its end: a press opens its choices under it (pressRow)
 * @param {string} k @param {string} label @param {string} value @param {string} html the choices @param {string} open the row that is open */
export const setRow = (k, label, value, html, open) => `<button class="pl-row" data-row="${k}" aria-expanded="${k === open}"><b>${label}</b><i>${value}</i></button><div class="qs-in"${k === open ? '' : ' hidden'}>${html}</div>`;
/** the runner's name, on a line of its own @param {string} label @param {string} name @param {string} open */
export const nameRow = (label, name, open) => setRow('name', label, esc(name), `<input type="text" id="q-name" value="${esc(name)}" maxlength="28" autocomplete="off" aria-label="${label}">`, open);
/** the same as it is typed @param {HTMLInputElement} t */
export const nameTyped = (t) => { const i = t.closest('.qs-in')?.previousElementSibling?.querySelector('i'); if (i) i.textContent = t.value; };
/** a setting's line pressed: opened, and the one that was open shut; or shut again @param {HTMLElement} b @returns {string} the row now open, or none */
export function pressRow(b) {
  const on = b.getAttribute('aria-expanded') !== 'true';
  for (const x of (b.closest('.pl') ?? b.parentElement)?.querySelectorAll('[data-row]') ?? []) { const o = on && x === b; x.setAttribute('aria-expanded', String(o)); /** @type {HTMLElement} */ (x.nextElementSibling).hidden = !o; }
  if (on) b.nextElementSibling?.querySelector('input')?.focus({ preventScroll: true });
  return on ? String(b.dataset.row) : '';
}
/** A list that starts short: its first rows, and a link for the rest (allRows). Whatever has the class "more" is only there with the rest.
 * @param {string} title @param {string[]} rows @param {{ n?: number, note?: string, more?: boolean, cls?: string }} [o] n: how many at first; more: the rows have more to say, so there's a link either way */
export const cutList = (title, rows, { n = 8, note = '', more = false, cls = '' } = {}) => { const w = rows.length > n ? `All ${rows.length}` : more && rows.length ? 'Details' : '';
  return `<div class="pl cutl${cls && ` ${cls}`}"><h3 class="pl-h"><span>${title}</span>${w && `<button class="lk-a" data-all="${w}" aria-expanded="false">${w}</button>`}</h3>${note}${rows.slice(0, n).join('')}${rows.length > n ? `<div class="more">${rows.slice(n).join('')}</div>` : ''}</div>`; };
/** @param {HTMLElement} b */
function allRows(b) { const on = !!b.closest('.cutl')?.classList.toggle('all'); b.textContent = on ? 'Fewer' : String(b.dataset.all); b.setAttribute('aria-expanded', String(on)); }
/** a phone shows one part of the page at a time: the tabs for them @param {ReadonlyArray<readonly [string, string]>} tabs @param {string} cur */
export const partTabs = (tabs, cur) => `<div class="tabs3 ph">${tabs.map(([k, l]) => `<button data-pt="${k}" class="${k === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
/** and a part's attributes @param {string} k @param {string} cur @param {string} [cls] */
export const part = (k, cur, cls = '') => `data-part="${k}" class="${cls}${k === cur ? '' : ' pt-off'}"`;
/** @param {HTMLElement} b */
export function pickPart(b) {
  for (const x of b.parentElement?.children ?? []) x.classList.toggle('on', x === b);
  b.classList.remove('new');
  for (const x of b.closest('.page-in')?.querySelectorAll('[data-part]') ?? []) x.classList.toggle('pt-off', /** @type {HTMLElement} */ (x).dataset.part !== b.dataset.pt);
}
/** the bar at the foot of the screen, in sight however far the page is scrolled: what the button is for, and the button (or two or three)
 * @param {string} title @param {string} line @param {string} button all of them markup */
export const footBar = (title, line, button) => `<div class="foot-bar"><div class="foot-in"><div class="foot-t"><b>${title}</b><span>${line}</span></div><div class="foot-b">${button}</div></div></div>`;
/** @param {string} title @param {string} body @param {string} [attrs] */
export const panel = (title, body, attrs = '') => `<div class="panel"${attrs}>${title ? `<h3>${title}</h3>` : ''}${body}</div>`;
/** @param {ReadonlyArray<readonly [string, string]>} tabs @param {string} cur @param {string} [attr] */
export const tabBar = (tabs, cur, attr = 'data-tab') => `<div class="seg" id="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" ${attr}="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
/** @param {ReadonlyArray<string | readonly [string, string]>} cols @param {string} rows @param {string} [cls] */
export const tableHtml = (cols, rows, cls = '') => `<div class="tbl-wrap"><table${cls ? ` class="${cls}"` : ''}><thead><tr>${cols.map((c) => (typeof c === 'string' ? `<th>${c}</th>` : `<th ${c[1]}>${c[0]}</th>`)).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;

