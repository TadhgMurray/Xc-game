// The bus home (game/busHome.js) on the coach's page: one runner, what they say and three answers; and, the week after
// their next race, how it turned out.

import { esc, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { PERS } from '../game/coaching.js';
import { rideOf, turnedOut, answers } from '../game/busHome.js';
import { clubSay } from '../data/clubWords.js';
import { plural } from './pageKit.js';

/** @typedef {import('../game/manager.js').Dynasty} Dynasty */
const YEAR = ['Freshman', 'Sophomore', 'Junior', 'Senior'], NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

/** @param {Dynasty} d */
export function busCard(d) {
  const x = rideOf(d), was = turnedOut(d);
  const then = was ? `<div class="decide bus-then"><span class="label">${esc(was.meet)}, after what you said</span><p>You told <b>${esc(was.name)}</b>: "${esc(was.said)}" This time: <span${was.good ? ' class="up"' : ''}>${esc(was.t)}</span></p></div>` : '';
  if (!x) return then;
  const { ride: r, a } = x, pers = PERS[/** @type {keyof typeof PERS} */ (a.pers)]?.label.toLowerCase();
  let team = '';
  if (r.team) team = ` ${ordinal(r.team)}${r.off != null ? `, ${r.off ? `${plural(r.off, 'point')} from` : 'tied with'} ${ordinal(r.team - 1)}` : ''}.`;
  const nth = NTH.at(r.nth - 1), who = [d.tier === 'pro' ? `Age ${a.age}` : YEAR.at(a.yr - 1), pers, nth && `your ${nth} ${a.sex === 'F' ? 'woman' : 'man'}`].filter(Boolean).join(', ');
  const ran = `${ordinal(r.place)}${r.first != null && r.first !== r.place ? `, from ${ordinal(r.first)} at the first split` : ''}.`;
  const opts = answers(a, r).map((o) => `<button class="plan" data-bus="${o.k}"><b>"${esc(o.say)}"</b><span>${esc(o.sub)}</span></button>`).join('');
  const said = d.tier === 'pro' ? clubSay : String;
  return said(`${then}<div class="decide bus" id="bus"><span class="label">The bus home from the ${esc(r.meet)}.${team}</span><p><b>${esc(fullName(a))}</b> sits down next to you. <span class="muted">${esc(who)}. ${ran}</span></p><p class="bus-q">"${esc(r.q)}"</p><div class="dopts three summers">${opts}</div></div>`);
}
