// Followers and deals, for a runner's own career: how many follow you and why, this week's post and free afternoon, the deals and the money.

import { esc } from '../util.js';
import * as F from '../game/followers.js';
import * as K from '../game/career.js';
import { onPage, panel, plural } from './pageKit.js';
import { bookPage, part } from './logbook.js';
import { stateName } from '../game/homeState.js';

/** @typedef {import('../game/career.js').Career} Career */
/** @typedef {import('./screenTypes.js').App} App */

const num = (/** @type {number} */ n) => Math.round(n).toLocaleString('en-US');
const usd = (/** @type {number} */ n) => `$${num(n)}`;
const sign = (/** @type {number} */ n) => `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`;

/** @param {F.Change[]} L */
const changes = (L) => `<ul class="fm-ch">${L.map((x) => `<li><span>${esc(x.t)}</span><b class="${x.d < 0 ? 'down' : ''}">${sign(x.d)}</b></li>`).join('')}</ul>`;
/** @param {string} attr @param {boolean} on @param {string} label @param {string} sub @param {boolean} [off] */
const card = (attr, on, label, sub, off = false) => `<button class="plan ${on ? 'on' : ''}" ${attr} aria-pressed="${on}"${off ? ' disabled' : ''}><b>${esc(label)}</b><span>${esc(sub)}</span></button>`;

/** @param {F.Fame} f */
function countHtml(f) {
  const sum = f.last.reduce((s, x) => s + x.d, 0), aura = Math.round(f.aura ?? 0);
  return panel('Followers', `<p class="fm-n"><b>${num(f.n)}</b>${f.last.length ? ` <span class="${sum < 0 ? 'down' : ''}">${sign(sum)} last week</span>` : ''}</p>${f.last.length ? changes(f.last) : ''}`)
    + panel('Aura', `<p class="fm-n"><b>${aura}</b></p><div class="meter fm-aura"><div class="bar"><i style="width:${aura}%"></i></div></div>${f.aur?.length ? changes(f.aur) : ''}<p class="muted">How you win and lose. Every result reaches ${Math.round(aura * F.TUNE.auraMul * 100)}% more people.</p>`);
}
/** @param {Career} c @param {F.Fame} f */
function weekHtml(c, f) {
  const can = F.canHelp(c), n = F.helpBrings(c);
  return panel('This week\'s post', `<div class="plan-grid">${F.posts(c).map((p) => card(`data-post="${p.k}"`, f.post === p.k, p.label, p.due ? `${p.sub}. Due` : p.sub)).join('')}</div>`)
    + panel('A free afternoon', `<div class="plan-grid">${Object.entries(F.HELP).map(([k, h]) => card(`data-help="${k}"`, f.help === k, h.label, h.sub, !can)).join('')}${card('data-help=""', !f.help, 'Keep it', 'Rest', !can)}</div><p class="muted">${can ? `Brings about ${num(n)} followers. Your legs are a little more tired.` : 'No time this week.'}</p>`);
}
/** @param {Career} c @param {F.Offer} o */
function offerHtml(c, o) {
  const D = F.DEALS[o.id], where = c.state ? stateName(c.state) : '';
  const btns = o.wait ? `<p class="muted">${where ? `${esc(where)} doesn't allow it in high school.` : 'Your school has no state, so nobody can allow it.'} It waits for college.</p>`
    : `<div class="btn-row"><button class="btn small go" data-sign="${o.id}">Sign</button>${o.less ? `<button class="btn small" data-plain="${o.id}">Sign, but not that line: ${usd(o.less)}</button>` : ''}<button class="btn small ghost" data-no="${o.id}">No thanks</button></div>`;
  return `<li><b>${esc(D.who)}, ${usd(o.pay)}</b><p>${esc(D.what)}</p>${btns}</li>`;
}
/** @param {F.Fame} f @param {F.Deal} d */
function dealHtml(f, d) {
  const word = { post: 'post', line: 'post', store: 'Saturday at the store', camp: 'week at the camp' };
  const left = /** @type {const} */ (['store', 'camp']).flatMap((k) => (d.asks.some((a) => a.k === k) ? [`a ${word[k]}`] : [])), n = d.asks.filter((a) => a.k === 'post' || a.k === 'line').length;
  return `<li><b>${esc(F.DEALS[d.id].who)}, ${usd(d.pay)}</b><p>Still to do: ${esc([...left, ...(n ? [plural(n, 'post')] : [])].join(', '))}.${d.from > f.w ? ' It starts next week.' : ''}</p></li>`;
}
/** @param {Career} c @param {F.Fame} f */
function dealsHtml(c, f) {
  const no = c.tier === 'hs' && !F.allowed(c), none = !f.offers.length && !f.deals.length;
  if (c.tier === 'pro') return '';
  return panel('Deals', `${no && none ? `<p>${c.state ? `${esc(stateName(c.state))} doesn't allow high school runners to be paid.` : 'High school runners need a state that allows it.'} Offers wait for college.</p>` : ''}${none && !no ? '<p class="muted">Nobody has asked yet.</p>' : ''}<ul class="fm-deals">${f.offers.map((o) => offerHtml(c, o)).join('')}${f.deals.map((d) => dealHtml(f, d)).join('')}</ul>`);
}
/** @param {Career} c @param {F.Fame} f */
function moneyHtml(c, f) {
  if (c.tier === 'pro') return '';
  return panel('Money', `<p class="fm-n"><b>${usd(f.cash)}</b></p><div class="plan-grid">${/** @type {F.Buy[]} */ (Object.keys(F.BUYS)).filter((k) => k !== 'flight' || c.tier === 'hs').map((k) => {
    const b = F.BUYS[k], has = !!f.buys[k];
    return card(`data-buy="${k}"`, has, `${b.label}, ${usd(b.cost)}`, has ? 'Paid for' : b.sub, has || !F.canBuy(c, k));
  }).join('')}</div><p class="muted">Up to ${usd(F.TUNE.saved)} of it goes with you if you turn pro.</p>`);
}

/** The page. @param {App} app @param {Career} c @param {() => void} back @param {() => import('./career.js').Shell | undefined} [shell] */
export function fansPage(app, c, back, shell) {
  const f = F.fame(c);
  if (!f) { back(); return; }
  const again = () => { K.saveCareer(c); fansPage(app, c, back, shell); }, S = shell?.(), paid = c.tier !== 'pro';
  bookPage(app, {
    ...(S ?? { title: 'Followers', crumbs: `<button class="btn ghost small" data-back="1">← ${esc(c.team.name)}</button>`, foot: '<button class="btn go" data-back="1">Back</button>' }), screen: 'career-fans',
    left: part('count', countHtml(f)) + part('week', weekHtml(c, f)), right: paid ? part('deals', dealsHtml(c, f)) + part('money', moneyHtml(c, f)) : undefined,
    tabs: [['count', 'Followers'], ['week', 'This week'], paid && ['deals', f.offers.length ? `Deals ${f.offers.length}` : 'Deals'], paid && ['money', 'Money']],
  });
  onPage({ click: (b) => {
    const d = b.dataset;
    if (S?.click(b)) return;
    if (d.back) { K.saveCareer(c); back(); return; }
    if (d.post !== undefined) F.setPost(c, d.post);
    else if (d.help !== undefined) F.setHelp(c, d.help);
    else if (d.sign) F.sign(c, d.sign);
    else if (d.plain) F.sign(c, d.plain, { plain: true });
    else if (d.no) F.refuse(c, d.no);
    else if (d.buy) F.buy(c, d.buy);
    else return;
    again();
  } });
}
