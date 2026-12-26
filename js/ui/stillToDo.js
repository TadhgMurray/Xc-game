// Still to do: the page that asks which near miss you'll chase, and its panel on the hub. The rules are in game/stillToDo.js.
import { esc } from '../util.js';
import { bandPage, onPage, panel } from './pageKit.js';
import * as K from '../game/career.js';
import * as S from '../game/stillToDo.js';
import { list } from '../game/pastRunners.js';

/** @typedef {import('./screenTypes.js').App} App @typedef {import('./screenTypes.js').Career} Career */
const NUM = ['', 'One thing', 'Two things', 'Three things'];
/** @param {Career} c */
const leftText = (c) => { const n = S.yearsLeft(c); return n === 1 ? 'This is your last year.' : `You have up to ${n} years left.`; };

/** One press picks, and goes on. `leave`: opened from the hub, you can go back with nothing changed. @param {App} app @param {Career} c @param {() => void} onDone @param {boolean} [leave] */
export function todoPage(app, c, onDone, leave = false) {
  const now = S.chasing(c), near = S.nearMisses(c), same = (/** @type {S.Todo} */ g) => JSON.stringify(g) === JSON.stringify(now);
  const opts = now && !near.some(same) ? [now, ...near].slice(0, 3) : near, done = S.doneList(c);
  if (!opts.length) { onDone(); return; }
  const card = (/** @type {string} */ k, /** @type {{ t: string, sub: string }} */ x, on = false) => `<button class="plan ${on ? 'on' : ''}" data-todo="${k}" aria-pressed="${on}"><b>${esc(x.t)}</b><span>${esc(x.sub)}</span></button>`;
  bandPage(app, {
    crumbs: `${leave ? '<button class="btn small ghost" data-todo="back">← Team</button>' : ''}<span class="tag">${esc(K.classLabel(c))}</span>`, title: 'Still to do', style: 'display:grid;gap:22px;max-width:900px', screen: 'still-to-do',
    head: `<p class="lead">${NUM[opts.length]} you nearly did. ${leftText(c)}</p>`,
    body: panel('Pick one to chase', `<div class="goals">${opts.map((g, i) => card(String(i), S.todoText(c, g), same(g))).join('')}${card('none', { t: 'None of them', sub: 'Race each winter as it comes.' })}</div>`)
      + (done.length ? panel('Done', done.map((x) => `<p><b>${x.s.length > 1 ? 'Years' : 'Year'} ${list(x.s.map(String))}.</b> ${esc(x.t)}.</p>`).join('')) : ''),
  });
  onPage({ click: (b) => {
    const k = b.dataset.todo;
    if (k === undefined) return;
    if (k === 'back') { onDone(); return; }
    const g = opts[Number(k)] ?? null;
    if (!g || !same(g)) S.chase(c, g); // (the same one again goes on from when it began)
    K.saveCareer(c); onDone();
  } });
}
/** On the hub. @param {Career} c */
export function todoPanel(c) {
  const g = S.chasing(c), x = g ? S.todoText(c, g) : null;
  if (!x && (c.year < 3 || !S.nearMisses(c).length)) return '';
  return panel('Still to do', `${x ? `<p><b>${esc(x.t)}.</b> ${esc(x.sub)}</p>` : '<p>Something you nearly did, to chase over the years.</p>'}<button class="btn small" data-act="todo">${x ? 'Change it' : 'Pick one'}</button>`);
}
