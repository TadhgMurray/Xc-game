// Relay results: team times, each leg's runner and split, the fastest split on each leg.

import { factsRow } from './facts.js';
import { esc, fmtGap as gapRaw, fmtTime as fmtRaw, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { heroHtml, goHtml, continueButtons, weatherText, raceTitle } from './results.js';
import { bandPage, tableHtml } from './pageKit.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./screenTypes.js').RelayDef} RelayDef */

/**
 * Times are rounded up to the hundredth, as photo-finish timing does (this also keeps 119.996
 * from printing as 1:60.00).
 * @param {number} t
 */
const fmtTime = (t) => fmtRaw(Math.sign(t) * Math.ceil(Math.abs(t) * 100 - 1e-6) / 100, 2);
/** a gap behind the winners, in hundredths as the times are @param {number} t */
const fmtGap = (t) => gapRaw(Math.ceil(t * 100 - 1e-6) / 100, 2);
/** @param {number | null | undefined} t */
const split = (t) => {
  if (t == null) return '—';
  return t < 60 ? t.toFixed(2) : fmtTime(t);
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
  const { res, R, legs, P, W, mine } = relayOf(race);
  if (!res.length) return [];
  const second = res[1]?.r;
  const margin = second ? (second.time ?? 0) - (W.time ?? 0) : 0;
  let how = `by ${margin.toFixed(1)} seconds`;
  if (margin < 0.5) how = 'at the line';
  else if (margin < 3) how = `by ${margin.toFixed(2)} seconds`;
  const out = [`${W.team?.name ?? 'The winners'} won the ${R.name.replace(/^D(?=istance)/, 'd')} in ${fmtTime(W.time ?? 0)} ${how}, ${shortName(W.ath)} on the anchor.`];
  // the fastest split on each leg
  const fl = R.legs.flatMap((_d, k) => {
    const best = res.map(({ r }) => ({ r, t: legs(r)[k] })).filter((x) => x.t != null)
      .reduce((/** @type {{ r: Runner, t: number } | null} */ b, x) => (!b || (x.t ?? 0) < b.t ? { r: x.r, t: x.t ?? 0 } : b), null);
    return best ? [`leg ${k + 1}, ${shortName(slotOf(best.r).legs[k].ath)} (${best.r.team?.short ?? ''}) ${split(best.t)}`] : [];
  });
  if (fl.length) out.push(`Fastest splits: ${fl.join('; ')}.`);
  const drops = race.runners.filter((r) => slotOf(r).drops);
  if (drops.length) out.push(`${drops.map((r) => r.team?.name).join(' and ')} dropped the baton.`);
  if (!P?.time) return out;
  const sp = legs(P);
  let s = `Your team finished ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time)}.`;
  if (mine >= 0) {
    const rank = res.map(({ r }) => legs(r)[mine]).filter((t) => t != null).sort((a, b) => a - b).indexOf(sp[mine] ?? NaN) + 1;
    s += ` Your leg ${split(sp[mine])}, ${ordinal(rank)} fastest.`;
  }
  out.push(s);
  return out;
}

/** @param {App} app @param {Race} race @param {{ onContinue?: (race: Race) => void, continueLabel?: string, again?: import('./results.js').Again }} o */
export function showRelayResults(app, race, { onContinue, continueLabel = 'Continue', again }) {
  const { res, R, legs, P, W, mine } = relayOf(race);
  const best = R.legs.map((_d, k) => Math.min(...res.map(({ r }) => legs(r)[k] ?? Infinity)));
  const winners = esc(W?.team?.name ?? '');
  const hero = P?.time
    ? heroHtml(P.place, ordinal(P.place).replace(/\d+/, ''), fmtTime(P.time), `<div class="muted">${esc(P.team?.name ?? '')}, ${
      P.place === 1 ? 'Winners' : `+${fmtGap(P.time - (W?.time ?? 0))} to ${winners}`}${mine >= 0 ? `, your leg ${split(legs(P)[mine])}` : ''}</div>`, goHtml('res-go', continueLabel, again))
    : heroHtml(1, 'st', `${winners}, ${W ? fmtTime(W.time ?? 0) : fmtRaw(undefined, 2)}`, `<div class="muted">${esc(R.name)}</div>`, goHtml('res-go', continueLabel, again));
  /** @type {(string | readonly [string, string])[]} */
  const cols = ['Pl', 'Team', ['Time', 'class="r"'], ['Gap', 'class="r"'],
    ...R.legs.map((d, k) => /** @type {const} */ ([`Leg ${k + 1}<br><small class="muted">${d} m</small>`, 'class="r"']))];
  const rows = res.map(({ place, r }) => {
    const sp = legs(r);
    const cells = slotOf(r).legs.map((L, k) => {
      const me = race.playerIds.has(L.ath.id), fast = sp[k] != null && sp[k] === best[k];
      return `<td class="r" style="white-space:nowrap${me ? ';color:var(--flag);font-weight:700' : ''}"><small>${esc(shortName(L.ath))}</small><br><b class="num">${split(sp[k])}</b>${fast ? ' <small title="Fastest split on this leg">★</small>' : ''}</td>`;
    }).join('');
    return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="pl">${place}</td><td><span class="swatch" style="background:${r.team?.colors[0] ?? '#888'}"></span>${esc(r.team?.name ?? '')}${slotOf(r).drops ? ' <small class="muted">(dropped baton)</small>' : ''}</td><td class="r"><b>${fmtTime(r.time ?? 0)}</b></td><td class="r muted">${place === 1 ? '' : '+' + fmtGap((r.time ?? 0) - (W?.time ?? 0))}</td>${cells}</tr>`;
  }).join('');
  bandPage(app, {
    style: 'display:grid;gap:34px',
    title: esc(raceTitle(race)),
    head: factsRow([['Stadium', race.course.name], ['Where', race.course.place], ['Race', `${race.div.short} ${R.name}`], ['Teams', res.length], ['Legs', `${R.legs.join(', ')} m`], ['Weather', weatherText(race)]]),
    body: `${hero}
      <div><h3 style="font-size:26px;margin-bottom:10px">Race report</h3><div class="report">${relayReport(race).map((p) => `<p>${esc(p)}</p>`).join('')}</div></div>
      <div><h3 style="font-size:26px;margin-bottom:10px">Splits</h3><p class="muted" style="margin:0 0 8px;font-size:14px">★ fastest on the leg</p>${tableHtml(cols, rows, 'res')}</div>
      <div class="btn-row">${goHtml('res-go2', continueLabel, again)}</div>`,
  });
  continueButtons(app, race, onContinue, again);
}
