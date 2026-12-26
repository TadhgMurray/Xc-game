// What will you work on? The page a pro's winter opens with from 26. The rules are in game/yearWork.js.
import { esc } from '../util.js';
import { bandPage, footBar, onPage, panel } from './pageKit.js';
import * as K from '../game/career.js';
import * as Y from '../game/yearWork.js';

/** @typedef {import('./screenTypes.js').App} App @typedef {import('./screenTypes.js').Career} Career */
const ASKS = { hills: 'Climbs, on firm ground. The Hills rating helps most here.', soft: 'Deep mud. The Terrain rating helps most here.', lap: 'Firm, and not too hilly. Speed and Kick help here.', none: 'It suits every kind of runner about the same.' };
/** @param {Career} c */
const lead = (c) => { const n = c.ath.age; return n >= Y.HOLD_AGE ? `You're ${n}. You won't get much faster now, but you can still change how you race.` : `You're ${n}. One thing gets better this year, and another gets worse.`; };

/** @param {App} app @param {Career} c @param {() => void} onDone @param {Y.Work} [pick] */
export function workPage(app, c, onDone, pick = 'none') {
  const card = (/** @type {Y.Work} */ k) => `<button class="plan ${k === pick ? 'on' : ''}" data-work="${k}" aria-pressed="${k === pick}"><b>${esc(Y.WORK[k].label)}</b><span>${esc(Y.WORK[k].sub)}</span></button>`;
  bandPage(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}, season ${c.season}</span>`, title: 'What will you work on?', style: 'display:grid;gap:22px;max-width:900px', screen: 'pro-work', keep: 'pro-work',
    head: `<p class="lead">${lead(c)}</p>`,
    body: panel('This year', `<div class="goals">${Y.worksOf(c).map(card).join('')}</div>`)
      + panel('What it could mean', `<p class="muted">What this winter's courses ask for. You choose the races in weeks 2 and 4 next.</p><ul class="sched">${Y.winterCourses(c).map((x) => `<li><span class="wk">W${x.week}</span><span class="t">${esc(x.meet)}<small>${ASKS[x.k]}</small></span></li>`).join('')}</ul>`),
    foot: footBar(Y.WORK[pick].label, esc(Y.WORK[pick].sub), '<button class="btn go" id="work-go">Start the year</button>'),
  });
  onPage({ click: (b) => {
    if (b.id === 'work-go') { Y.startWork(c, pick); K.saveCareer(c); onDone(); return; }
    const k = Y.worksOf(c).find((x) => x === b.dataset.work);
    if (k) workPage(app, c, onDone, k);
  } });
}
