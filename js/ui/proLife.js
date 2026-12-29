// A pro's winter: its two pages (the invitations, then the contract and the money), its panel on the hub, and how it went
// on the season's last page. The rules are in game/proLife.js.
import { esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { courseById, eventName } from '../data/courses.js';
import { bandPage, footBar, onPage, panel, BIG } from './pageKit.js';
import { clubPlace } from '../game/clubs.js';
import * as K from '../game/career.js';
import * as P from '../game/proLife.js';
import * as RV from '../game/rivals.js';
import { isLast } from '../game/pastRunners.js';
import { reasons } from '../game/early.js';
import { chasing } from '../game/stillToDo.js';

/** @typedef {import('./screenTypes.js').App} App @typedef {import('./screenTypes.js').Career} Career */
const STYLE = 'display:grid;gap:22px;max-width:900px';
/** @param {string} attrs @param {boolean} on @param {string} t @param {string} sub */
const card = (attrs, on, t, sub, dis = false) => `<button class="plan ${on ? 'on' : ''}" ${attrs} aria-pressed="${on}"${dis ? ' disabled' : ''}><b>${esc(t)}</b><span>${esc(sub)}</span></button>`;

/** Who you know is going. @param {Career} c @param {import('../game/career.js').Meet} m */
function going(c, m) {
  const l = RV.attending(c, m).map((rv) => fullName(rv.ath));
  if (!l.length) return '';
  return l.length > 2 ? ` ${l[0]}, ${l[1]} and ${l.length - 2} more of your rivals are going.` : ` ${l.join(' and ')} ${l.length > 1 ? 'are' : 'is'} going.`;
}
/** @param {Career} c @param {P.Pick} k @param {import('../game/career.js').SchedEntry} e */
function raceCard(c, k, e, week = 0, on = false) {
  const at = `data-week="${week}" data-pick="${k}"`;
  if (e.type !== 'meet') return card(at, on, 'Stay home and train', 'A full week\'s work, no flight, and fresher for the trials.');
  const m = e.meet, where = courseById(m.course)?.place ?? '';
  const say = { strong: 'A strong field, $5,000 to win, and the best preparation.', weak: 'A smaller field, and a race you could do well in. $2,000 to win.',
    home: 'A hard race for your club, $800 to win, and no flight. It doesn\'t count as a race abroad.' }[k];
  const g = chasing(c), mine = g?.k === 'win' && g.key === m.key ? ' It\'s the one you\'re chasing.' : '';
  return card(at, on, m.name, `${where}. ${say}${mine}${going(c, m)}`);
}

/** The two pages, then the season. @param {App} app @param {Career} c @param {() => void} onDone */
export function winterPages(app, c, onDone) {
  if (!P.pending(c)) { onDone(); return; }
  const w = /** @type {P.Winter} */ (P.winter(c)), all = P.choices(c), weeks = Object.keys(w.picks);
  const names = weeks.map((k) => { const e = all[k][w.picks[k]]; return e.type === 'meet' ? e.meet.name : 'a week at home'; });
  bandPage(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}, season ${c.season}</span>`, title: 'Winter invitations', style: STYLE, screen: 'pro-races', keep: 'pro-races',
    head: '<p class="lead">Two weekends, one choice for each.</p>',
    body: weeks.map((k) => panel(`Week ${k}`, `<div class="goals">${/** @type {P.Pick[]} */ (['strong', 'weak', 'home']).map((p) => raceCard(c, p, all[k][p], Number(k), w.picks[k] === p)).join('')}</div>`)).join(''),
    foot: footBar('Winter invitations', esc(`${names[0]}, then ${names[1]}`), '<button class="btn go" id="pro-next">Accept both</button>'),
  });
  onPage({ click: (b) => {
    if (b.id === 'pro-next') { K.saveCareer(c); moneyPage(app, c, onDone); return; }
    if (b.dataset.pick && P.pickRace(c, b.dataset.week ?? '', b.dataset.pick)) winterPages(app, c, onDone);
  } });
}
/** @param {Career} c what they want, and what it brings */
const deal = (c) => {
  const w = /** @type {P.Winter} */ (P.winter(c)), D = P.CONTRACTS[w.lvl];
  if (!w.lvl) return `<p>${esc(D.wants)}</p>`;
  let next = 'Do it and they offer more next winter. Miss it and the next one is smaller.';
  if (w.lvl === 1) next = 'Do it and they offer more next winter. Miss it and the contract ends.';
  if (w.lvl === P.CONTRACTS.length - 1) next = 'Do it and they sign you again. Miss it and the next one is smaller.';
  return `<p>${esc(D.wants)}</p><p class="muted">${isLast(c) ? 'It\'s your last winter, so there\'s no next contract to race for.' : `${next} A US team or a Diamond League podium in the summer counts the same.`}</p>`;
};
/** @param {App} app @param {Career} c @param {() => void} onDone */
function moneyPage(app, c, onDone) {
  const w = /** @type {P.Winter} */ (P.winter(c)), have = P.toSpend(c), rest = P.left(c), pay = P.CONTRACTS[w.lvl].pay;
  const buys = /** @type {P.Buy[]} */ (Object.keys(P.BUYS));
  const cheapest = Math.min(...buys.map((k) => P.BUYS[k].cost));
  const money = pay ? `${P.usd(P.LIVING)} of the contract goes on living.${w.saved ? ` With ${P.usd(w.saved)} saved, you have` : ' You have'} <b>${P.usd(have)}</b> to spend.`
    : `A part-time job pays for your living, and leaves you a little more tired every week. You have <b>${P.usd(have)}</b> saved.`;
  bandPage(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}, season ${c.season}</span>`, title: pay ? 'Your contract' : 'No contract', style: STYLE, screen: 'pro-money', keep: 'pro-money',
    head: `<p class="lead">${pay ? `${esc(c.team.name)}, ${P.usd(pay)} this winter.` : `You run for ${esc(c.team.name)}, unpaid.`}</p>`,
    body: panel(pay ? 'What they want by spring' : 'How to earn one', deal(c))
      + panel('Your money', `<p>${money} What's left carries over.</p>${have < cheapest ? '<p class="muted">Not enough for a camp, therapy or early flights yet.</p>'
        : `<div class="goals">${buys.map((k) => card(`data-buy="${k}"`, w.buy.includes(k), `${P.BUYS[k].label}, ${P.usd(P.BUYS[k].cost)}`, P.BUYS[k].sub, !P.canBuy(c, k))).join('')}</div>`}`),
    foot: footBar(`${P.usd(rest)} left`, w.buy.length ? `Paid: ${w.buy.map((k) => P.BUYS[k].short).join(', ')}` : 'Nothing bought',
      '<button class="btn" id="pro-back">Races</button><button class="btn go" id="pro-start">Start the winter</button>'),
  });
  onPage({ click: (b) => {
    if (b.id === 'pro-back') { winterPages(app, c, onDone); return; }
    if (b.id === 'pro-start') { P.startWinter(c); K.saveCareer(c); onDone(); return; }
    if (b.dataset.buy && P.toggleBuy(c, b.dataset.buy)) moneyPage(app, c, onDone);
  } });
}

/** @param {typeof P.CONTRACTS[number]} D */
const payHtml = (D) => `<p><b>${P.usd(D.pay)} a winter.</b> ${P.usd(P.LIVING)} goes on living. That leaves ${P.usd(D.pay - P.LIVING)} for camps, therapy and flights.</p><p><b>By spring:</b> ${esc(D.wants[0].toLowerCase() + D.wants.slice(1))}</p>`;
/** A contract straight from high school (game/early.js). @param {Career} c */
function earlyPage(c) {
  const o = K.proOffer(c), D = P.CONTRACTS[o.step];
  const why = reasons(c).map((r) => `<li><span class="wk">S${r.s}</span><span class="t">${esc(r.meet)}<small>${esc(r.ev ? eventName(r.ev) : 'Cross country')}</small></span><span class="rs">${r.time ? fmtTime(r.time, 2) : '1st'}</span></li>`).join('');
  return {
    crumbs: '<span class="tag">Signing day</span>', title: esc(o.club.name), style: STYLE, screen: 'pro-offer',
    head: `<p class="lead">${esc(clubPlace(o.club.id))}. They want you to turn pro now.</p>`,
    body: panel('The offer', `${payHtml(D)}<p><b>No college team.</b> You race grown professionals every time. You can still go to college after any of your first three seasons.</p>`)
      + panel('Why they want you', `<ul class="sched">${why}</ul>`)
      + `<div class="btn-row"><button class="btn go" data-x="pro" ${BIG}>Sign and turn pro</button><button class="btn" data-x="college">Back to the colleges</button></div>`,
  };
}
/** After college: the club, what it pays and wants, and why it wants you. @param {Career} c */
export function proPage(c) {
  if (c.tier === 'hs') return earlyPage(c);
  const o = K.proOffer(c), D = P.CONTRACTS[o.step], club = esc(o.club.name), pay = payHtml(D), rows = P.bestCollege(c), alone = !c.mp; // (a shared career has no money)
  const none = `<p>They have a place for you, but no contract.${alone ? ' A part-time job pays for your living.' : ''}</p>${alone ? `<p>${esc(D.wants)}</p>` : ''}`;
  let offer = none;
  if (o.sponsored) offer = alone ? pay : '<p>A professional contract.</p>';
  const why = rows.length ? `<ul class="sched">${rows.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))}, ` : ''}of ${h.of}, in ${fmtTime(Number(h.time), h.track ? 2 : 0)}</small></span><span class="rs">${ordinal(Number(h.place))}</span></li>`).join('')}</ul>` : '';
  return {
    crumbs: '<span class="tag">Graduation</span>', title: club, style: STYLE, screen: 'pro-offer',
    head: `<p class="lead">${esc(clubPlace(o.club.id))}. ${o.sponsored ? 'They want you to turn pro.' : 'You can run for them unsponsored.'}</p>`,
    body: panel(o.sponsored ? 'The offer' : 'No contract yet', offer) + (why ? panel(o.sponsored ? 'Why they want you' : 'Your best in college', why) : '')
      + `<div class="btn-row"><button class="btn go" data-x="pro" ${BIG}>${o.sponsored ? 'Sign and turn pro' : 'Keep running'}</button></div>`
      + `<div class="btn-row pro-stop"><button class="btn" data-x="retire">Retire</button><span class="muted">${c.mp ? 'Your career ends after college.' : 'Your career ends after college. You\'re asked once more.'}</span></div>`,
  };
}

/** On the hub: what they want, and how it's going. @param {Career} c */
export function proPanel(c) {
  const w = P.winter(c);
  if (!w?.set || w.end || c.part === 'track') return '';
  const now = P.progress(c), won = P.prizes(c).reduce((s, x) => s + x.d, 0);
  return panel(w.lvl ? `Your contract, ${P.usd(P.CONTRACTS[w.lvl].pay)}` : 'No contract', `<p>${esc(P.CONTRACTS[w.lvl].wants)}</p>${now.met ? '<p><b>Done.</b></p>' : ''}<p class="muted">${esc(now.how)} ${P.usd(P.left(c) + won)} in the bank${won ? `, ${P.usd(won)} of it prize money` : ''}.</p>`);
}

/** @param {Career} c @param {P.Winter} w @param {P.WinterEnd} e */
function offerHtml(c, w, e) {
  const club = esc(c.team.name), to = P.nextClub(c), next = esc(to.name), moves = to.id !== c.team.id, D = P.CONTRACTS[e.lvl], how = `<p>${esc(e.track || e.how || 'You didn\'t get to race for it.')}</p>`;
  if (isLast(c)) return `${how}<p>That was your last winter as a pro, so there's nothing left to sign.</p>`;
  if (!w.lvl) return how + (e.lvl ? `<p><b>${next} offers you ${P.usd(D.pay)} for next winter.</b> ${esc(D.wants)}</p>` : '<p>No offer this time. You keep the job, and can try again next winter.</p>');
  if (!e.lvl) return `${how}<p><b>${club} won't renew your contract.</b> You can still run for them, with a job to pay for it.</p>`;
  if (e.lvl < w.lvl) return `${how}<p>That isn't what they asked for${moves ? `, and ${club} won't renew` : ''}. <b>${next} offers ${P.usd(D.pay)} for next winter.</b> ${esc(D.wants)}</p>`;
  if (e.lvl === w.lvl) return `${how}<p><b>${club} signs you again for ${P.usd(D.pay)}.</b></p>`;
  return `${how}<p>${e.track ? 'That counts the same as the winter\'s races' : 'That\'s what they asked for'}, and ${moves ? `<b>${next}</b> offers` : 'they offer'} more.</p><div class="goals">${card('data-offer="go"', e.pick === 'go', `Sign for ${P.usd(D.pay)}`, D.wants)}${card('data-offer="stay"', e.pick === 'stay', `Stay${moves ? ` with ${club}` : ''} on ${P.usd(P.CONTRACTS[w.lvl].pay)}`, `The same as this winter. ${P.CONTRACTS[w.lvl].wants}`)}</div>`;
}
/** At the end of the track season: the contract, where the track has changed it. @param {Career} c */
export function trackEndHtml(c) {
  const w = P.winter(c), e = w?.end;
  return w && e?.track && c.part === 'track' && !isLast(c) ? panel(e.lvl ? 'Next winter\'s contract' : 'No contract', offerHtml(c, w, e)) : '';
}
/** How the winter went, first on the season's last page. @param {Career} c */
export function proEndHtml(c) {
  const w = P.winter(c), e = w?.end;
  if (!w || !e || c.part === 'track') return '';
  const row = (/** @type {string} */ t, /** @type {number} */ d, b = false) => (d || b ? `<tr><td>${b ? `<b>${esc(t)}</b>` : esc(t)}</td><td class="r" style="text-align:right">${b ? `<b>${P.usd(d)}</b>` : P.usd(d)}</td></tr>` : '');
  const rows = row('Saved before', w.saved) + row('Contract', P.CONTRACTS[w.lvl].pay) + e.prizes.map((x) => row(x.t, x.d)).join('')
    + (w.lvl ? row('Living', -P.LIVING) : '') + w.buy.map((k) => row(P.BUYS[k].label, -P.BUYS[k].cost)).join('') + row('Physical therapy', -w.med) + row('Saved', e.left, true);
  return panel(w.lvl ? 'Your contract' : 'No contract', offerHtml(c, w, e)) + panel('The winter\'s money', `<div class="tbl-wrap"><table style="width:100%"><tbody>${rows}</tbody></table></div>`);
}
