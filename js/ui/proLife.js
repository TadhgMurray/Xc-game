// A pro's winter: its two pages (the invitations, then the contract and the money), its panel on the hub, and how it went
// on the season's last page. The rules are in game/proLife.js.
import { esc, fmtTime, ordinal, stop } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { courseById, eventName } from '../data/courses.js';
import { onPage, panel } from './pageKit.js';
import { bookBand } from './logbook.js';
import { clubPlace } from '../game/clubs.js';
import * as K from '../game/career.js';
import * as P from '../game/proLife.js';
import * as O from '../game/offers.js';
import * as RV from '../game/rivals.js';
import { isLast } from '../game/pastRunners.js';
import { reasons } from '../game/early.js';
import { chasing } from '../game/stillToDo.js';

/** @typedef {import('./screenTypes.js').App} App @typedef {import('./screenTypes.js').Career} Career */
/** @param {string} attrs @param {boolean} on @param {string} t @param {string} sub */
const card = (attrs, on, t, sub, dis = false) => `<button class="plan ${on ? 'on' : ''}" ${attrs} aria-pressed="${on}"${dis ? ' disabled' : ''}><b>${esc(t)}</b><span>${esc(sub)}</span></button>`;

/** Who you know is going. @param {Career} c @param {import('../game/career.js').Meet} m */
function going(c, m) {
  const l = RV.attending(c, m).map((rv) => fullName(rv.ath));
  if (!l.length) return '';
  return l.length > 2 ? ` ${l[0]}, ${l[1]} and ${l.length - 2} more of your rivals are going.` : ` ${l.join(' and ')} ${l.length > 1 ? 'are' : 'is'} going.`;
}
/** @param {Career} c @param {P.Pick} k @param {P.Choice} x @param {string} week @param {boolean} on */
function raceCard(c, k, x, week, on) {
  const at = `data-week="${week}" data-pick="${k}"`, e = x.e;
  if (e.type !== 'meet') return card(at, on, 'Week off', 'A full week\'s training at home.');
  const m = e.meet, where = courseById(m.course)?.place ?? '', shut = P.shut(c, week, k), cost = x.cost ? ` The trip costs you ${P.usd(x.cost)}.` : '';
  if (shut === 'invited') return card(at, false, m.name, `${where}. They only invite runners with a contract or a semi-pro's place.`, true);
  const say = { strong: 'A strong field, $5,000 to win, and the best preparation. They pay for your trip.', weak: 'A smaller field, $2,000 to win.', off: '',
    home: 'A hard race for your club, $800 to win. Your club pays for the trip.' }[/** @type {string} */ (k)] ?? `${m.stars} star${m.stars === 1 ? '' : 's'}, ${m.nTeams} clubs, $400 to win.`;
  const g = chasing(c), mine = g?.k === 'win' && g.key === m.key ? ' It\'s the one you\'re chasing.' : '';
  return card(at, on, m.name, `${where}. ${say}${cost}${shut ? ' That\'s more than you have.' : ''}${mine}${going(c, m)}`, !!shut);
}

/** The first on the left page, the rest on the right. @param {string[]} l */
const halves = (l) => ({ body: l.slice(0, Math.ceil(l.length / 2)).join(''), right: l.slice(Math.ceil(l.length / 2)).join('') });
/** The two pages, then the season. @param {App} app @param {Career} c @param {() => void} onDone */
export function winterPages(app, c, onDone) {
  if (!P.pending(c)) { onDone(); return; }
  const w = /** @type {P.Winter} */ (P.winter(c)), all = P.choices(c), weeks = Object.keys(w.picks), pick = (/** @type {string} */ k) => all[k]?.[w.picks[k]]?.e;
  const names = weeks.flatMap((k) => { const e = pick(k); return e?.type === 'meet' ? [e.meet.name] : []; });
  bookBand(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}, season ${c.season}</span>`, title: 'Your winter races', screen: 'pro-races', keep: 'pro-races',
    head: '<p class="lead">One choice a week. The trials are in week 6.</p>',
    ...halves(weeks.map((k) => panel(`Week ${k}`, `<div class="goals">${/** @type {[P.Pick, P.Choice][]} */ (Object.entries(all[k])).map(([p, x]) => raceCard(c, p, x, k, w.picks[k] === p)).join('')}</div>`))),
    foot: '<button class="btn go" id="pro-next">Enter these races</button>', note: esc(`${names.length ? names.join(', ') : 'No races before the trials'}. ${w.trips ? `Trips cost ${P.usd(w.trips)}` : 'No trips to pay for'}`),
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
  const safe = (w.till ?? 0) > c.season;
  let next = 'Do it and they offer more next winter. Miss it and the next one is smaller.';
  if (w.lvl === 1) next = 'Do it and they offer more next winter. Miss it and the contract ends.';
  if (w.lvl === P.CONTRACTS.length - 1) next = 'Do it and they sign you again. Miss it and the next one is smaller.';
  if (safe) next = 'Do it and they offer more next winter. Miss it and you still have next winter on this contract.';
  return `<p>${esc(D.wants)}</p><p class="muted">${isLast(c) ? 'It\'s your last winter, so there\'s no next contract to race for.' : `${next} A US team or a Diamond League podium in the summer counts the same.`}</p>`;
};
/** @param {App} app @param {Career} c @param {() => void} onDone */
function moneyPage(app, c, onDone) {
  const w = /** @type {P.Winter} */ (P.winter(c)), have = P.toSpend(c), rest = P.left(c), pay = P.payOf(w), free = w.free ?? [];
  const buys = /** @type {P.Buy[]} */ (Object.keys(P.BUYS));
  const cheapest = Math.min(...buys.map((k) => P.BUYS[k].cost));
  const money = pay ? `${P.usd(P.LIVING)} of the contract goes on living.${w.saved ? ` With ${P.usd(w.saved)} saved, you have` : ' You have'} <b>${P.usd(have)}</b> to spend.`
    : `${w.job ? '' : 'A part-time job pays for your living, and leaves you a little more tired every week. '}You have <b>${P.usd(have)}</b> to spend${w.job === 'full' ? ', this winter\'s savings from work included' : ''}.`;
  const jobs = !w.lvl && w.job ? panel('How you live this winter', `<div class="goals">${jobCards(c, w.job, (k) => P.canJob(c, k), w.show)}</div>`) : '';
  bookBand(app, {
    crumbs: `<span class="tag">${esc(K.classLabel(c))}, season ${c.season}</span>`, title: pay ? 'Your contract' : w.job === 'full' ? 'An amateur\'s winter' : 'A winter without a contract', screen: 'pro-money', keep: 'pro-money',
    head: `<p class="lead">${pay ? `${esc(c.team.name)}, ${P.usd(pay)} this winter.` : `You run for ${esc(c.team.name)}, unpaid.`}</p>`,
    body: jobs + panel(pay ? 'What they want by spring' : 'How to earn a contract', `${w.kind && w.kind !== 'money' ? `<p><b>${esc(O.KINDS[w.kind].t)}.</b> ${esc(w.kind === 'care' && !free.length ? 'That was for the first winter.' : O.KINDS[w.kind].sub)}</p>` : ''}${deal(c)}`),
    right: panel('Your money', `<p>${money} What's left carries over.</p>${have < cheapest && !free.length ? '<p class="muted">Not enough for a camp, therapy or early flights yet.</p>'
        : `<div class="goals">${buys.map((k) => card(`data-buy="${k}"`, w.buy.includes(k), `${P.BUYS[k].label}, ${free.includes(k) ? 'paid by the club' : P.usd(P.BUYS[k].cost)}`, P.BUYS[k].sub, !P.canBuy(c, k))).join('')}</div>`}`),
    foot: '<button class="btn go" id="pro-start">Start the winter</button><button class="btn" id="pro-back">Back to the races</button>', note: `${P.usd(rest)} left. ${w.trips ? `Trips: ${P.usd(w.trips)}. ` : ''}${w.buy.length ? `Paid: ${w.buy.map((k) => P.BUYS[k].short).join(', ')}` : 'Nothing bought'}`,
  });
  onPage({ click: (b) => {
    if (b.id === 'pro-back') { winterPages(app, c, onDone); return; }
    if (b.id === 'pro-start') { P.startWinter(c); K.saveCareer(c); onDone(); return; }
    if (b.dataset.job && P.takeJob(c, b.dataset.job)) moneyPage(app, c, onDone);
    if (b.dataset.buy && P.toggleBuy(c, b.dataset.buy)) moneyPage(app, c, onDone);
  } });
}

/** The ways to live without a contract. @param {Career} c @param {O.Job} on @param {(k: O.Job) => boolean} can @param {number} [show] what a race pays for showing up */
const jobCards = (c, on, can, show = O.showUp(c)) => /** @type {O.Job[]} */ (['part', 'full', 'none']).map((k) => card(`data-job="${k}"`, on === k, O.JOBS[k].t, !can(k) && k === 'part' ? 'No club has a place for you yet. Get a bit faster, or a bigger following.' : O.JOBS[k].sub.replace('$ for', `${P.usd(show)} for`), !can(k))).join('');
/** which of the offers is marked, and how you'd live without one */
let marked = 0;
/** @type {O.Job | null} */ let living = null;
/** What to sign, for the button. @param {Career} c @returns {{ deal?: O.Deal, job?: O.Job }} */
export function signing(c) {
  const l = O.own(c) ? O.offers(c) : [], out = { deal: l[marked] ?? l[0], job: living ?? undefined };
  marked = 0; living = null;
  return out;
}
/** A press on one of them: is it marked now? @param {HTMLElement} b */
export function mark(b) {
  const d = b.dataset;
  if (d.deal != null) marked = Number(d.deal); else if (d.job) living = /** @type {O.Job} */ (d.job); else return false;
  return true;
}
/** @param {O.Deal} d @param {boolean} on @param {string} attrs its data attributes @param {boolean} [alone] the only offer */
function dealCard(d, on, attrs, alone = false) {
  const club = O.clubOf(d), k = O.KINDS[d.kind], sub = d.kind === 'care' && d.lvl === 1 ? 'A smaller club. It covers therapy and early flights in your first winter.' : k.sub;
  return card(attrs, on, `${club.name}, ${P.usd(d.pay)}`, `${k.t === 'Camp, therapy and flights paid' && d.lvl === 1 ? 'Therapy and flights paid' : alone && d.kind === 'money' ? 'Money only' : k.t}. ${alone && d.kind === 'money' ? 'You pay for camps, therapy and flights yourself.' : sub} ${stop(clubPlace(club.id))}`);
}
/** The offers there are to choose from, and the marked one's terms. @param {O.Deal[]} l */
function dealsHtml(l) {
  const i = Math.min(marked, l.length - 1), d = l[i], D = P.CONTRACTS[d.lvl], rest = d.pay - P.LIVING;
  return `<div class="goals">${l.map((x, j) => dealCard(x, j === i, `data-deal="${j}"`, l.length === 1)).join('')}</div><p style="margin-top:14px">${P.usd(P.LIVING)} goes on living. ${rest > 0 ? `That leaves ${P.usd(rest)} for camps, therapy and flights.` : 'That leaves nothing over.'}</p><p><b>By spring:</b> ${esc(D.wants[0].toLowerCase() + D.wants.slice(1))}</p>`;
}
/** A contract straight from high school (game/early.js). @param {Career} c */
function earlyPage(c) {
  const l = O.offers(c), o = l[0];
  const why = reasons(c).map((r) => `<li><span class="wk">S${r.s}</span><span class="t">${esc(r.meet)}<small>${esc(r.ev ? eventName(r.ev) : 'Cross country')}</small></span><span class="rs">${r.time ? fmtTime(r.time, 2) : '1st'}</span></li>`).join('');
  return {
    crumbs: '<span class="tag">Signing day</span>', title: l.length > 1 ? `${COUNT[l.length]} clubs want you` : esc(O.clubOf(o).name), screen: 'pro-offer', keep: 'pro-offer',
    head: `<p class="lead">${l.length > 1 ? 'They want you to turn pro now.' : `${esc(stop(clubPlace(o.club)))} They want you to turn pro now.`}</p>`,
    body: panel(l.length > 1 ? 'The offers' : 'The offer', `${dealsHtml(l)}<p><b>No college team.</b> You race grown professionals every time. You can still go to college after any of your first three seasons.</p>`),
    right: panel('Why they want you', `<ul class="sched">${why}</ul>`),
    foot: '<button class="btn go" data-x="pro">Sign and turn pro</button><button class="btn" data-x="college">Back to the colleges</button>',
  };
}
/** After college: the club, what it pays and wants, and why it wants you. @param {Career} c */
export function proPage(c) {
  if (c.tier === 'hs') return earlyPage(c);
  if (O.own(c)) return ownPage(c);
  const o = K.proOffer(c), club = esc(o.club.name), rows = P.bestCollege(c); // (a shared career: no money in it)
  const offer = o.sponsored ? '<p>A professional contract.</p>' : '<p>They have a place for you, but no contract.</p>';
  const why = rows.length ? `<ul class="sched">${rows.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))}, ` : ''}of ${h.of}, in ${fmtTime(Number(h.time), h.track ? 2 : 0)}</small></span><span class="rs">${ordinal(Number(h.place))}</span></li>`).join('')}</ul>` : '';
  return {
    crumbs: '<button class="btn ghost small" data-x="over">← College</button>', title: club, screen: 'pro-offer',
    head: `<p class="lead">${esc(stop(clubPlace(o.club.id)))} ${o.sponsored ? 'They want you to turn pro.' : 'You can run for them unsponsored.'}</p>`,
    body: panel(o.sponsored ? 'The offer' : 'No contract yet', offer),
    right: why ? panel(o.sponsored ? 'Why they want you' : 'Your best in college', why) : '',
    foot: `<button class="btn go" data-x="pro">${o.sponsored ? 'Sign and turn pro' : 'Keep running'}</button><button class="btn" data-x="retire">Retire</button>`,
  };
}

const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
/** After college, your own career: the clubs that want you, or how to go on without one. @param {Career} c */
function ownPage(c) {
  const l = O.offers(c), semi = O.canSemi(c), rows = P.bestCollege(c), fans = O.fansLine(c), few = l.length === 1, job = living && (living !== 'part' || semi) && living !== 'none' ? living : semi ? 'part' : 'full';
  if (!l.length) living = job;
  const why = rows.length ? `<ul class="sched">${rows.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))}, ` : ''}of ${h.of}, in ${fmtTime(Number(h.time), h.track ? 2 : 0)}</small></span><span class="rs">${ordinal(Number(h.place))}</span></li>`).join('')}</ul>` : '';
  const lead = l.length ? `${few ? `${esc(stop(clubPlace(l[0].club)))} They want` : 'They want'} you to turn pro.` : 'No club has called, but you can keep running and earn a contract.';
  return {
    crumbs: '<button class="btn ghost small" data-x="over">← College</button>', title: l.length ? few ? esc(O.clubOf(l[0]).name) : `${COUNT[l.length]} clubs want you` : 'No contract yet', screen: 'pro-offer', keep: 'pro-offer',
    head: `<p class="lead">${lead}</p>`,
    body: panel(l.length ? few ? 'The offer' : 'The offers' : 'How you\'d go on', l.length ? dealsHtml(l) : `<div class="goals">${jobCards(c, job, (k) => k === 'full' || (k === 'part' && semi))}</div><p style="margin-top:14px"><b>To earn a contract:</b> ${esc(P.CONTRACTS[0].wants[0].toLowerCase() + P.CONTRACTS[0].wants.slice(1))}</p>`),
    right: why || fans ? panel(l.length ? 'Why they want you' : 'Why nobody called', `${l.length ? '' : `<p>${esc(O.whyNone(c))}</p>`}${why}${fans ? `<p class="muted" style="margin-top:10px">${esc(fans)}</p>` : ''}`) : '',
    foot: `<button class="btn go" data-x="pro">${l.length ? 'Sign and turn pro' : job === 'part' ? 'Go on as a semi-pro' : 'Go on as an amateur'}</button><button class="btn" data-x="retire">Retire</button>`,
  };
}

/** On the hub: what they want, and how it's going. @param {Career} c */
export function proPanel(c) {
  const w = P.winter(c);
  if (!w?.set || w.end || c.part === 'track') return '';
  const none = w.job === 'full' ? 'Amateur, no contract' : w.job === 'part' ? 'Semi-pro, no contract' : 'No contract';
  const now = P.progress(c), won = P.prizes(c).reduce((s, x) => s + x.d, 0);
  return panel(w.lvl ? `Your contract, ${P.usd(P.payOf(w))}` : none, `<p>${esc(P.CONTRACTS[w.lvl].wants)}</p>${now.met ? '<p><b>Done.</b></p>' : ''}${w.job === 'part' || w.job === 'full' ? `<p>Work leaves room for ${O.JOB.miles[w.job]} miles a week.</p>` : ''}<p class="muted">${esc(now.how)} ${P.usd(P.left(c) + won)} in the bank${won ? `, ${P.usd(won)} of it prize money` : ''}.</p>`);
}

/** @param {Career} c @param {P.Winter} w @param {P.WinterEnd} e */
function offerHtml(c, w, e) {
  const club = esc(c.team.name), to = P.nextClub(c), next = esc(to.name), moves = to.id !== c.team.id, D = P.CONTRACTS[e.lvl], pay = e.kept || e.lvl === w.lvl ? P.payOf(w) : D.pay, how = `<p>${esc(e.track || e.how || 'You didn\'t get to race for it.')}</p>`;
  if (isLast(c)) return `${how}<p>That was your last winter as a pro, so there's nothing left to sign.</p>`;
  if (e.deals && e.lvl > w.lvl) {
    const l = e.deals.map((d, i) => dealCard(d, e.pick === 'go' && (e.deal ?? 0) === i, `data-offer="${i}"`)).join(''), D1 = P.CONTRACTS[e.deals[e.deal ?? 0].lvl];
    return `${how}<p>${e.track ? 'That counts the same as the winter\'s races.' : w.lvl ? 'That\'s what they asked for.' : e.called ? 'It wasn\'t enough on its own, but you\'re fast enough now, and people follow you.' : 'That gets you a contract.'} <b>${e.deals.length} clubs want you for next winter.</b></p><div class="goals">${l}${w.lvl ? card('data-offer="stay"', e.pick === 'stay', `Stay with ${c.team.name} on ${P.usd(P.payOf(w))}`, `The same as this winter. ${P.CONTRACTS[w.lvl].wants}`) : ''}</div>${e.pick === 'go' ? `<p style="margin-top:14px"><b>Next spring:</b> ${esc(D1.wants[0].toLowerCase() + D1.wants.slice(1))}</p>` : ''}`;
  }
  if (e.kept) return `${how}<p>That isn't what they asked for, but <b>you have another winter with ${club} for sure</b>, for ${P.usd(pay)}.</p>`;
  if (!w.lvl) return how + (e.lvl ? `<p><b>${next} offers you ${P.usd(D.pay)} for next winter.</b> ${esc(D.wants)}</p>` : '<p>No offer this time. You keep going, and can try again next winter.</p>');
  if (!e.lvl) return `${how}<p><b>${club} won't renew your contract.</b> You can go on as a semi-pro or an amateur, and earn another one.</p>`;
  if (e.lvl < w.lvl) return `${how}<p>That isn't what they asked for${moves ? `, and ${club} won't renew` : ''}. <b>${next} offers ${P.usd(D.pay)} for next winter.</b> ${esc(D.wants)}</p>`;
  if (e.lvl === w.lvl) return `${how}<p><b>${club} signs you again for ${P.usd(pay)}.</b></p>`;
  return `${how}<p>${e.track ? 'That counts the same as the winter\'s races' : 'That\'s what they asked for'}, and ${moves ? `<b>${next}</b> offers` : 'they offer'} more.</p><div class="goals">${card('data-offer="go"', e.pick === 'go', `Sign for ${P.usd(D.pay)}`, D.wants)}${card('data-offer="stay"', e.pick === 'stay', `Stay${moves ? ` with ${club}` : ''} on ${P.usd(P.payOf(w))}`, `The same as this winter. ${P.CONTRACTS[w.lvl].wants}`)}</div>`;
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
  const rows = row('Saved before', w.saved) + row('Contract', P.payOf(w)) + row('Saved from work', w.job === 'full' && !w.lvl ? O.JOB.saves.full : 0) + e.prizes.map((x) => row(x.t, x.d)).join('')
    + (w.lvl || w.job === 'none' ? row('Living', -P.LIVING) : '') + w.buy.map((k) => row(P.BUYS[k].label, w.free?.includes(k) ? 0 : -P.BUYS[k].cost)).join('') + row('Physical therapy', -w.med) + row('Saved', e.left, true);
  return panel(w.lvl ? 'Your contract' : 'No contract', offerHtml(c, w, e)) + panel('The winter\'s money', `<div class="tbl-wrap"><table style="width:100%"><tbody>${rows}</tbody></table></div>`);
}
