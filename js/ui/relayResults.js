// Relay results: your team's place and time with its four legs beside them, then every team's, the fastest split on each leg starred.

import { factsRow } from './facts.js';
import { esc, fmtGap as gapRaw, fmtTime as fmtRaw, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { raceDiv } from '../data/courses.js';
import { continueButtons, shareButton, weatherText, raceTitle } from './results.js';
import { goHtml, heroHtml, newsRow, replayClicks, resBar, secHead, wholeRow } from './resultBox.js';
import { decidedOnce, decidedText } from '../game/replay.js';
import { toShare } from './share.js';
import { bandPage, tableHtml } from './pageKit.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./screenTypes.js').RelayDef} RelayDef */

/** to the hundredth, as the hub and the records give it @param {number} t */
const fmtTime = (t) => fmtRaw(t, 2);
/** a gap behind the winners, in hundredths as the times are @param {number} t */
const fmtGap = (t) => gapRaw(t, 2);
/** @param {number | null | undefined} t */
const split = (t) => {
  if (t == null) return '—';
  return t < 59.995 ? t.toFixed(2) : fmtTime(t);
};

/** a team's place in the relay: every runner in a relay race has one @param {Runner} r */
const slotOf = (r) => {
  if (!r.relay) throw new Error('relayResults: a runner with no relay team');
  return r.relay;
};
/** The relay, its legs' splits, and your leg. @param {Race} race */
function relayOf(race) {
  const res = race.results(), R = race.relay;
  if (!R) throw new Error('relayResults: not a relay');
  /** @param {Runner} r @returns {(number | null)[]} */
  const legs = (r) => race.legSplits?.(r) ?? [];
  const P = race.player;
  const mine = P ? slotOf(P).legs.findIndex((L) => race.playerIds.has(L.ath.id)) : -1;
  return { res, R, legs, P, W: res[0]?.r, mine };
}

/** @param {Race} race @returns {string[]} */
export function relayReport(race) {
  const { res, R, W } = relayOf(race);
  if (!res.length) return [];
  const second = res[1]?.r;
  const margin = second ? (second.time ?? 0) - (W.time ?? 0) : 0;
  let how = `by ${margin.toFixed(1)} seconds`;
  if (margin < 0.5) how = 'at the line';
  else if (margin < 3) how = `by ${margin.toFixed(2)} seconds`;
  const out = [`${W.team?.name ?? 'The winners'} won the ${R.name.replace(/^D(?=istance)/, 'd')} in ${fmtTime(W.time ?? 0)} ${how}, ${shortName(W.ath)} on the anchor.`];
  const drops = race.runners.filter((r) => slotOf(r).drops);
  // (your team's own place, time and leg are at the top of the page)
  if (drops.length) out.push(`${drops.map((r) => r.team?.name).join(' and ')} dropped the baton.`);
  return out;
}

/** Your team leg by leg: the split, where it comes among all on that leg, and the team's place after it. @param {Race} race */
function legsTable(race) {
  const { res, legs, P } = relayOf(race);
  if (!P) return '';
  const all = res.map(({ r }) => legs(r)), mine = legs(P), sum = (/** @type {(number | null)[]} */ x, /** @type {number} */ k) => x.slice(0, k + 1).reduce((/** @type {number} */ a, b) => a + (b ?? Infinity), 0);
  /** @param {number} v @param {number[]} xs */
  const nth = (v, xs) => (Number.isFinite(v) ? ordinal(1 + xs.filter((x) => x < v - 1e-6).length) : '—');
  const rows = slotOf(P).legs.map((L, k) => `<tr class="${race.playerIds.has(L.ath.id) ? 'me' : ''}"><td class="pl">${k + 1}</td><td>${esc(shortName(L.ath))}</td><td class="r">${split(mine[k])}</td><td class="r">${nth(mine[k] ?? Infinity, all.map((x) => x[k] ?? Infinity))}</td><td class="r">${k === mine.length - 1 && P.place ? ordinal(P.place) : nth(sum(mine, k), all.map((x) => sum(x, k)))}</td></tr>`).join('');
  return secHead('Your four legs', tableHtml(['Leg', 'Runner', ['Split', 'class="r"'], ['On leg', 'class="r"'], ['Team', 'class="r"']], rows, 'res rl-mine'));
}

/** @param {App} app @param {Race} race @param {{ onContinue?: (race: Race) => void, continueLabel?: string, again?: import('./results.js').Again, tape?: import('../game/replay.js').Tape | null, myTeam?: string | null }} o */
export function showRelayResults(app, race, { onContinue, continueLabel = 'Continue', again, tape = null, myTeam = null }) {
  const move = tape ? decidedOnce(tape) : null;
  const { res, R, legs, P, W, mine } = relayOf(race);
  const best = R.legs.map((_d, k) => Math.min(...res.map(({ r }) => legs(r)[k] ?? Infinity)));
  const winners = W?.team?.name ?? '';
  const hero = P?.time
    ? heroHtml(P.place, ordinal(P.place).replace(/\d+/, ''), fmtTime(P.time), esc(`${P.team?.name ?? ''}, ${
      P.place === 1 ? 'the winners' : `+${fmtGap(P.time - (W?.time ?? 0))} to ${winners}`}${mine >= 0 ? `, your leg ${split(legs(P)[mine])}` : ''}`))
    : heroHtml(1, 'st', W ? fmtTime(W.time ?? 0) : fmtRaw(undefined, 2), esc(`${winners}, ${R.name}`));
  const star = ' <small title="Fastest split on this leg">★</small>';
  /** each leg of a team @type {(r: Runner, f: (name: string, time: string, star: string, me: string) => string) => string} */
  const each = (r, f) => { const sp = legs(r); return slotOf(r).legs.map((L, k) => f(esc(shortName(L.ath)), split(sp[k]), sp[k] != null && sp[k] === best[k] ? star : '', race.playerIds.has(L.ath.id) ? ' you' : '')).join(''); };
  const team = (/** @type {Runner} */ r) => `<span class="swatch" style="background:${r.team?.colors[0] ?? '#888'}"></span>${esc(r.team?.name ?? '')}${slotOf(r).drops ? ' <small class="muted">(dropped baton)</small>' : ''}`;
  const gapOf = (/** @type {number} */ place, /** @type {Runner} */ r) => (place === 1 ? '' : `+${fmtGap((r.time ?? 0) - (W?.time ?? 0))}`);
  /** @type {(string | readonly [string, string])[]} */
  const cols = ['Pl', 'Team', ['Time', 'class="r"'], ['Gap', 'class="r"'],
    ...R.legs.map((d, k) => /** @type {const} */ ([`Leg ${k + 1}<br><small class="muted">${d} m</small>`, 'class="r"']))];
  // (a computer has room for a table; a phone gets each team on two lines, its legs under its name)
  const rows = res.map(({ place, r }) => `<tr class="${r.isPlayer ? 'me' : ''}"><td class="pl">${place}</td><td>${team(r)}</td><td class="r"><b>${fmtTime(r.time ?? 0)}</b></td><td class="r muted">${gapOf(place, r)}</td>${each(r, (n, t, st, me) => `<td class="r leg${me}"><small>${n}</small><br><b>${t}</b>${st}</td>`)}</tr>`).join('');
  const list = `<div class="rl-list"><div class="rl-h">${R.legs.map((_d, k) => `<span>Leg ${k + 1}</span>`).join('')}</div>${res.map(({ place, r }) => `<div class="rl-t${r.isPlayer ? ' me' : ''}"><p><b class="n">${place}</b><span class="nm">${team(r)}</span><b class="tm">${fmtTime(r.time ?? 0)}</b><i>${gapOf(place, r)}</i></p><div>${each(r, (n, t, st, me) => `<span class="leg${me}"><small>${n}</small><b>${t}</b>${st}</span>`)}</div></div>`).join('')}</div>`;
  bandPage(app, {
    look: { k: 'track', scene: 'track' }, pageCls: 'rl-page',
    title: esc(raceTitle(race)),
    head: factsRow([['Stadium', race.course.name], ['Where', race.course.place], ['Race', `${raceDiv(race.div)} ${R.name.replace(/^D(?=istance)/, 'd')}`], ['Teams', res.length], ['Legs', `${R.legs.join(', ')} m`], ['Weather', weatherText(race)]]),
    body: `<div class="rl-top"><div>${hero}</div><div>${legsTable(race)}</div></div>
      ${tape ? `<div class="news">${move ? newsRow(decidedText(tape, move), 'res-replay', 'Watch it') : ''}${wholeRow()}</div>` : ''}
      <div class="res-paper"><h3>Race report</h3><div class="report">${relayReport(race).map((p) => `<p>${esc(p)}</p>`).join('')}</div></div>
      ${secHead('Splits', `<p class="rl-key">★ fastest on the leg</p>${tableHtml(cols, rows, 'res rl-all')}${list}`)}`,
    foot: resBar('', goHtml('res-go', continueLabel, again)),
  });
  if (tape) replayClicks(tape, move, myTeam);
  continueButtons(app, race, onContinue, again);
  shareButton(toShare(race, { focus: P, title: raceTitle(race) }));
}
