// The season's goal: the page that asks for one (with a goodbye to the seniors who left), its panel on the hub, and how
// it went at the top of the season's last page. The rules are in game/goal.js.
import { esc } from '../util.js';
import { bandPage, onPage, panel, logHtml } from './pageKit.js';
import * as K from '../game/career.js';
import * as G from '../game/goal.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */

const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** @param {Career} c the seniors who left before this season */
function byeHtml(c) {
  const list = c.byes?.s === c.season ? c.byes.list : [];
  if (!list.length) return '';
  const say = list.filter((b) => b.t), rest = list.filter((b) => !b.t).map((b) => esc(b.nm)), n = list.length;
  return panel('Goodbye', `<p>${NUM[n] ?? n} ${n === 1 ? 'senior' : 'seniors'} left the team.</p>${say.map((b) => `<p class="bye"><b>${esc(b.nm)}.</b> ${esc(b.t)}</p>`).join('')}${rest.length ? `<p class="muted">Also gone: ${rest.join(', ')}.</p>` : ''}`);
}

/**
 * What do you want this year? One press picks, and goes on.
 * @param {App} app @param {Career} c @param {() => void} onDone
 */
export function goalPage(app, c, onDone) {
  const S = G.goalsOf(c);
  if (!S || !G.canPick(c)) { onDone(); return; }
  const card = (/** @type {string} */ k, /** @type {{ t: string, sub: string }} */ x) => `<button class="plan ${S.pick === k ? 'on' : ''}" data-goal="${k}"><b>${esc(x.t)}</b><span>${esc(x.sub)}</span></button>`;
  bandPage(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}, season ${c.season}</span>`, title: 'What do you want this year?',
    head: '<p class="lead">Pick one. You can change it until the first championship.</p>', style: 'display:grid;gap:22px;max-width:900px', screen: 'career-goal',
    body: `<div class="goals">${S.opts.map((o) => card(o.k, G.goalText(c, o))).join('')}${card('none', { t: 'No goal', sub: 'Just run.' })}</div>${byeHtml(c)}`,
  });
  onPage({ click: (b) => {
    if (!b.dataset.goal || !G.pickGoal(c, b.dataset.goal)) return;
    K.saveCareer(c); onDone();
  } });
}

/** The goal on the hub. @param {Career} c */
export function goalPanel(c) {
  const S = G.goalsOf(c), open = S && G.canPick(c), now = G.goalNow(c);
  if (!S || (!now && !open)) return '';
  const word = S.pick ? 'Change it' : 'Pick a goal';
  return panel('This season\'s goal', `<p>${esc(now || (S.pick ? 'None this season.' : 'A time, a rival or a place to run for this season.'))}</p>${open ? `<button class="btn small" data-act="goal">${word}</button>` : ''}`);
}

/** How it went, first on the season's last page. @param {Career} c */
export function goalEndHtml(c) {
  const l = G.goalEnd(c);
  return l ? panel('This season\'s goal', logHtml([l])) : '';
}
