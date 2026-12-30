// Finding a college among all of them: by its name, its state, its conference and its division. For a coaching job, a letter to a
// college's coach, a junior college on signing day and the college a team goes to.

import { esc } from '../util.js';
import { CONFERENCES, DIVISIONS, PROGRAMS, isJuco } from '../game/programs.js';
import { ALL_STATES } from '../game/homeState.js';
import { words, more } from './courseFind.js';
import { bandPage, onPage, q, segButtons } from './pageKit.js';
import { bookBand } from './logbook.js';

/** @typedef {import('../game/programs.js').Program} Program */
/** @typedef {import('../game/programs.js').Sex} Sex */
/** What's asked for. div: '' all, a division, or 'juco'. @typedef {{ q: string, state: string, conf: string, div: string, sex: Sex }} Ask */
/** @typedef {{ kind: string, title: string, lead?: string, back: string, sex: Sex, bothSexes?: boolean, divs?: 'all' | 'four' | 'juco', div?: string,
 *   ok?: (p: Program) => boolean, tag?: (p: Program) => string, onBack: () => void, onPick: (p: Program, sex: Sex) => void }} PickOpts
 *   kind: what it's for (what was asked for last is still there the next time); divs: every school, the four-year ones or the junior colleges;
 *   ok: the ones to show; tag: a word on a row, where there's one */

/** rows drawn at a time */
const STEP = 60;
/** @type {Record<string, Ask | undefined>} */
const LAST = {};
/** @type {Map<string, string[]> | null} */
let index = null;
/** Every school's name as words, and all together. */
const names = () => (index ??= new Map(PROGRAMS.map((p) => { const w = words(p.name); return [p.id, [...more(w), w.join('')]]; })));
const stateName = (/** @type {string} */ code) => ALL_STATES.find(([k]) => k === code)?.[1] ?? code;
const inDiv = (/** @type {Program} */ p, /** @type {string} */ div) => !div || (div === 'juco' ? isJuco(p) : p.div === div);

/** The schools asked for, the strongest first. @param {Program[]} list @param {Ask} a */
export function findSchools(list, a) {
  const typed = words(a.q), run = typed.join('');
  const named = (/** @type {Program} */ p) => { const w = names().get(p.id) ?? []; return typed.every((t) => w.some((x) => x.startsWith(t))) || (run.length > 2 && !!w.at(-1)?.startsWith(run)); };
  const placed = (/** @type {Program} */ p) => { const w = words(`${p.state} ${stateName(p.state)} ${CONFERENCES[p.conf].short}`); return typed.every((t) => w.some((x) => x.startsWith(t))); };
  const all = list.filter((p) => p.pr[a.sex] > 0 && inDiv(p, a.div) && (!a.state || p.state === a.state) && (!a.conf || p.conf === a.conf));
  const hit = typed.length ? all.filter(named) : all;
  return (hit.length ? hit : all.filter(placed)).sort((x, y) => y.pr[a.sex] - x.pr[a.sex] || (x.name < y.name ? -1 : 1));
}

/** @param {Program} p @param {Sex} sex @param {string} tag */
const row = (p, sex, tag) => `<button class="pk-row" data-pid="${esc(p.id)}"><i style="background:${p.colors[0]}"></i><span><b>${esc(p.name)}${tag ? ` <em class="tag">${esc(tag)}</em>` : ''}</b><small>${esc(CONFERENCES[p.conf].short)}, ${DIVISIONS[p.div].short}, ${p.state}. Academics ${p.acad}, campus life ${p.life}</small></span><u>${p.pr[sex]}<small>prestige</small></u></button>`;
/** @param {[string, string][]} opts @param {string} on @param {string} every */
const options = (opts, on, every) => `<option value="">${every}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(l)}</option>`).join('')}`;

/** The page. @param {import('./pageKit.js').App} app @param {PickOpts} o */
export function schoolPick(app, o) {
  const divs = o.divs ?? 'all', list = PROGRAMS.filter((p) => !p.shut && (divs === 'all' || isJuco(p) === (divs === 'juco')) && (o.ok?.(p) ?? true));
  /** @type {Ask} */ const a = LAST[o.kind] = { q: '', state: '', conf: '', div: o.div ?? '', ...LAST[o.kind], sex: o.sex };
  /** @type {[string, string][]} */
  const divButtons = [['', 'All'], ['D1', 'D-I'], ['D2', 'D-II'], ['D3', 'D-III'], ['NAIA', 'NAIA'], ...(divs === 'all' ? [/** @type {[string, string]} */ (['juco', 'Juco'])] : [])];
  /** @type {Program[]} */
  let hit = [], shown = 0;
  (o.kind === 'write' || o.kind === 'juco' ? bookBand : bandPage)(app, {
    crumbs: `<button class="btn ghost small" data-nav="back">← ${o.back}</button>`, title: o.title, head: o.lead ? `<p class="lead">${o.lead}</p>` : '', screen: 'school-pick',
    body: `<div class="pk"><div class="pk-ask">
      <label class="pk-q"><span class="label">Name</span><input type="search" id="pk-q" value="${esc(a.q)}" placeholder="${divs === 'juco' ? 'Try Iowa, or Mesa' : 'Try Mines, or Saint'}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
      <label><span class="label">State</span><select id="pk-st"></select></label><label><span class="label">Conference</span><select id="pk-cf"></select></label></div>
      ${divs === 'juco' && !o.bothSexes ? '' : `<div class="pk-segs">${divs === 'juco' ? '' : `<div class="seg" data-k="div" aria-label="Division">${segButtons(divButtons, a.div)}</div>`}${o.bothSexes ? `<div class="seg" data-k="sex" aria-label="Team">${segButtons([['M', 'Men'], ['F', 'Women']], a.sex)}</div>` : ''}</div>`}
      <p class="pk-n"><b id="pk-n" role="status"></b><span>strongest first</span></p><div id="pk-list"></div><div id="pk-end"></div></div>`,
  });
  const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (q(id));
  const box = el('#pk-list');
  const add = () => {
    if (shown >= hit.length) return;
    box.insertAdjacentHTML('beforeend', hit.slice(shown, shown + STEP).map((p) => row(p, a.sex, o.tag?.(p) ?? '')).join(''));
    shown += STEP;
  };
  const selects = () => {
    const here = list.filter((p) => p.pr[a.sex] > 0 && inDiv(p, a.div)), confs = new Map(here.map((p) => [p.conf, p.div])), states = new Set(here.map((p) => p.state));
    if (!states.has(a.state)) a.state = '';
    if (!confs.has(a.conf)) a.conf = '';
    el('#pk-st').innerHTML = options([...states].map((s) => /** @type {[string, string]} */ ([s, stateName(s)])).sort((x, y) => (x[1] < y[1] ? -1 : 1)), a.state, 'Every state');
    el('#pk-cf').innerHTML = options([...confs].map(([k, d]) => /** @type {[string, string]} */ ([k, `${CONFERENCES[k].short}${a.div && a.div !== 'juco' ? '' : ` (${DIVISIONS[d].short})`}`])).sort((x, y) => x[1].localeCompare(y[1], 'en', { numeric: true })), a.conf, 'Every conference');
  };
  const show = () => {
    hit = findSchools(list, a); shown = 0;
    el('#pk-n').textContent = `${hit.length.toLocaleString('en-US')} school${hit.length === 1 ? '' : 's'}`;
    box.innerHTML = hit.length ? '' : '<p class="muted">No school like that. Try fewer letters, or another state.</p>';
    add();
  };
  selects(); show();
  onPage({
    input: (t) => { if (t.id === 'pk-q') { a.q = t.value; show(); } },
    change: (t) => { if (t.id === 'pk-st') a.state = t.value; else if (t.id === 'pk-cf') a.conf = t.value; else return; show(); },
    click: (b) => {
      if (b.dataset.nav) return o.onBack();
      const p = b.dataset.pid && list.find((x) => x.id === b.dataset.pid);
      if (p) return o.onPick(p, a.sex);
      const k = b.parentElement?.dataset.k, v = b.dataset.v ?? '';
      if (k !== 'div' && k !== 'sex') return;
      if (k === 'div') a.div = v; else a.sex = v === 'F' ? 'F' : 'M';
      for (const x of b.parentElement?.children ?? []) x.classList.toggle('on', x === b);
      selects(); show();
    },
  });
  // (more of them as the end of the list comes near)
  const end = el('#pk-end'), eye = new IntersectionObserver((es) => {
    if (!end.isConnected) return eye.disconnect();
    if (es.some((e) => e.isIntersecting)) { add(); eye.unobserve(end); eye.observe(end); }
  }, { rootMargin: '600px' });
  eye.observe(end);
}
