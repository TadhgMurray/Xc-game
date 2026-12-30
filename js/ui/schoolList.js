// Schools in the log book: a list to press, and the pressed one read beside it. Recruiting, signing day and the transfer
// portal are all made of these (recruiting.js).

import { esc, clamp, list, ordinal } from '../util.js';
import { ovr } from '../sim/athlete.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import * as V from '../game/visit.js';
import { rankOf, rankWith, rivalsOf } from '../game/teamRanks.js';
import { coachOf, conferenceOf, prestigeOf, programById, scholLabel } from '../game/programs.js';
import { act, fact, nameHead } from './logbook.js';
import { stars } from './pageKit.js';

/** @typedef {import('./pageKit.js').Career} Career @typedef {import('../game/programs.js').Program} Program */
/** @typedef {{ pid: string, schol?: K.Schol, walkOn?: boolean }} Option */
/** @typedef {{ schol?: K.Schol, walkOn?: boolean, spotOf?: number | null, season?: number, signing?: boolean }} Known what this page says of a school: spotOf, your place when it's known; signing, the rank with you on the team */

const prog = (/** @type {string} */ id) => /** @type {Program} */ (programById(id));
/** @type {Record<string, string>} */
const AID = { full: 'Full', partial: 'Partial', need: 'Need', none: 'None' };
const aidWord = (/** @type {Option} */ o) => (o.walkOn ? 'Walk-on' : AID[o.schol ?? 'none']);
const YEAR = ['', 'Fr', 'So', 'Jr', 'Sr'];
/** the first of a list are shown, and the rest at a press */
const FIRST = 12;

/** @type {Record<string, [string, (c: Career, a: Option, b: Option, season: number) => number]>} */
const SORTS = {
  best: ['Best team first', (c, a, b) => prestigeOf(prog(b.pid), c.sex) - prestigeOf(prog(a.pid), c.sex)],
  rank: ['By rank', (c, a, b, s) => (rankOf(c, prog(a.pid), s) || 999) - (rankOf(c, prog(b.pid), s) || 999)],
  aid: ['Most aid first', (_c, a, b) => ['full', 'partial', 'need', 'none'].indexOf(a.walkOn ? 'none' : a.schol ?? 'none') - ['full', 'partial', 'need', 'none'].indexOf(b.walkOn ? 'none' : b.schol ?? 'none')],
  name: ['By name', (_c, a, b) => prog(a.pid).name.localeCompare(prog(b.pid).name)],
};
/** how the lists are sorted, and whether all of one is shown, while you play */
const view = { sort: 'best', all: false };
/** A press on the list's own buttons. @param {string | undefined} x */
export function listClick(x) {
  const keys = Object.keys(SORTS);
  if (x === 'sort') view.sort = keys[(keys.indexOf(view.sort) + 1) % keys.length];
  else if (x === 'all') view.all = true;
  else return false;
  return true;
}
/** In the order the list has them, the one you committed to first. @param {Career} c @param {Option[]} l @param {number} season */
export function sorted(c, l, season) {
  const mine = c.tier === 'hs' ? R.ensureRecruit(c).committed : null, by = SORTS[view.sort][1];
  return [...l].sort((a, b) => +(b.pid === mine) - +(a.pid === mine) || by(c, a, b, season));
}

/**
 * The list. @param {Career} c @param {Option[]} l sorted @param {{ sel: string | undefined, title: string, season: number, withYou?: boolean, find?: boolean }} o
 */
export function schoolList(c, l, { sel, title, season, withYou = false, find = true }) {
  const all = view.all || l.length <= FIRST + 1, show = all ? l : l.slice(0, FIRST), tf = !!c.grp, five = withYou && !tf ? ' o5' : '';
  const nth = (/** @type {number} */ n) => (n ? ordinal(n) : '–');
  const row = (/** @type {Option} */ o) => {
    const p = prog(o.pid), done = c.tier === 'hs' && R.ensureRecruit(c).committed === o.pid;
    return `<button type="button" class="o${five}${o.pid === sel ? ' k' : ''}" data-pid="${o.pid}"><u style="background:${p.colors[0]}"></u><span><b>${esc(p.name)}</b><small>${done ? 'Committed' : esc(conferenceOf(p).short)}</small></span><span>${aidWord(o)}</span><span class="e">${tf ? esc(R.programCard(c, o.pid, { season }).tf?.short.replace(/^.* /, '') ?? '–') : nth(rankOf(c, p, season))}</span>${five ? `<span class="e w">${nth(rankWith(c, p, season))}</span>` : ''}</button>`;
  };
  return `<div class="hd"><h3>${title}</h3>${find && l.length > 1 ? `<span class="so"><span class="muted">${SORTS[view.sort][0]}</span> ${act('data-x="sort"', 'Sort')}</span>` : ''}</div>
    ${l.length ? `<div class="th${five}"><span></span><span>School</span><span>Aid</span><span>${five ? 'Now' : 'Ranked'}</span>${five ? '<span>With you</span>' : ''}</div>${show.map(row).join('')}` : ''}
    ${all ? '' : `<div class="r"><span>${l.length - FIRST} more</span>${act('data-x="all"', 'Show all')}</div>`}`;
}

/** @param {string} depth depthWord's @param {number | null} spot */
function youText(depth, spot) {
  if (spot === 1) return 'You\'d be their fastest runner';
  if (/^top/i.test(depth)) return `You'd be in their ${depth.toLowerCase()}`;
  return esc(depth);
}
/** @param {Career} c @param {ReturnType<typeof R.programCard>} v */
function rosterHtml(c, v) {
  if (v.tf || !v.roster) return '';
  const me = { me: true, a: c.ath.a, first: c.ath.first, last: c.ath.last, yr: 0 };
  return `<details class="roster-peek"><summary>Roster next season</summary><ol>${[...v.roster, me].sort((x, y) => ovr(y.a) - ovr(x.a)).map((/** @type {{ me?: boolean, a: K.Attrs, first: string, last: string, yr?: number }} */ m) => `<li class="${m.me ? 'me' : ''}"><span>${esc(m.first)} ${esc(m.last)}${m.me ? ' (you)' : ` ${YEAR[Math.min(4, Math.max(1, m.yr ?? 0))]}`}</span><b>${ovr(m.a)}</b></li>`).join('')}</ol></details>`;
}
/** Your place on its team, in words. @param {ReturnType<typeof R.programCard>} v @param {Known} o */
function placeText(v, { spotOf = null, signing = false }) {
  const known = v.knows('rank') || spotOf != null, spot = spotOf ?? v.spot;
  if (v.tf) return known ? `#${spot} of ${v.of}` : esc(v.depth);
  if (known) return `#${spot} of ${v.of}`;
  return youText(v.depth, signing ? spot : null);
}
/** One school, read. @param {Career} c @param {string} pid @param {Known} [o] */
export function schoolPage(c, pid, o = {}) {
  const v = R.programCard(c, pid, { season: o.season }), p = v.p, a = v.attrs, sc = o.schol ?? v.offer?.schol, season = o.season ?? c.season + 1;
  const tag = o.walkOn ? 'Walk-on tryout' : sc ? scholLabel(sc) : 'No offer yet', near = rivalsOf(p, c.sex).filter((q) => rankOf(c, q, season));
  const found = v.visit?.know?.filter((k) => k !== 'team' && k !== 'rank').map((k) => V.fact(c, p, k)) ?? [], poll = p.div === 'D1' ? 'preseason poll' : `${v.div.short} preseason poll`;
  const more = [R.ensureRecruit(c).committed === pid && c.tier === 'hs' ? 'committed' : '', v.visit ? 'visited' : ''].filter(Boolean).join(', ');
  const team = v.tf ? esc(v.tf.line) : o.signing && v.rank ? `<b>${ordinal(v.rank)} now, ${ordinal(rankWith(c, p, season))} with you</b>` : `<b>${ordinal(v.rank)}</b> in the ${esc(poll)}`;
  return `<div data-pid="${pid}" class="sch">${nameHead(p.colors[0], esc(p.name), `<span class="pc">${esc(v.conf.name)}</span><span class="ph">${esc(v.conf.short)}, ${esc(tag.toLowerCase())}</span>${p.div !== 'D1' ? `, ${esc(v.div.label)}` : ''}${more ? `, ${more}` : ''}`, `<span class="pc">${esc(tag)}</span>`)}
    ${fact('Team', team, v.tf ? '' : `<span class="stars">${stars(clamp(Math.round((v.prestige - 40) / 11), 1, 5))}</span> prestige ${v.prestige}`)}
    ${fact('You', placeText(v, o))}
    ${v.tf ? '' : fact('Coach', `<b>${esc(coachOf(c, p))}</b>`, `${esc(v.phil.label.replace(' & ', ' and '))}. ${esc(v.phil.sub)}`)}
    ${v.knows('team') && !v.tf ? fact('Runners', esc(v.culture.label), `${esc(v.culture.sub)}${p.altitude ? ', trains at altitude' : ''}`) : ''}
    ${fact('Classes', esc(a.academics.replace(' (', ', ').replace(')', '')))}${fact('Campus', esc(a.life.replace(' (', ', ').replace(')', '')))}${fact('Facilities', esc(a.facilities))}
    ${/^Athletic scholarships$/.test(a.aid) ? '' : fact('Aid', esc(a.aid))}
    ${fact('Where', `${esc(v.dist.label)}, ${esc(p.region)}`, esc(a.climate))}
    ${o.signing && near.length ? fact('Rivals', esc(list(near.map((q) => q.name))), `Ranked ${list(near.map((q) => ordinal(rankOf(c, q, season))))}`) : ''}
    ${v.tf ? '' : fact('Home course', esc(v.home?.name ?? ''))}${found.length ? fact('Your visit', esc(found.join(' '))) : ''}${rosterHtml(c, v)}</div>`;
}
