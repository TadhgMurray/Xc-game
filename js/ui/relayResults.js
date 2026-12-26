// Relay results: team times, each leg's runner and split, the fastest split on each leg.

import { foldRow, wireFolds } from './digest.js';
import { courseLook } from './look.js';
import { esc, fmtGap as gapRaw, fmtTime as fmtRaw, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { heroHtml, goHtml, continueButtons, weatherText, raceTitle, secHead, keepRows, allBtn, wireAll } from './results.js';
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
    s += ` Your leg ${split(sp[mine])}, ${rank === 1 ? 'the' : ordinal(rank)} fastest on that leg.`;
  }
  out.push(s);
  return out;
}

/** @param {App} app @param {Race} race @param {{ onContinue?: (race: Race) => void, continueLabel?: string, again?: import('./results.js').Again }} o */
export function showRelayResults(app, race, { onContinue, continueLabel = 'Continue', again }) {
  const { res, R, legs, P, W, mine } = relayOf(race);
  const best = R.legs.map((_d, k) => Math.min(...res.map(({ r }) => legs(r)[k] ?? Infinity)));
  const winners = esc(W?.team?.name ?? ''), go = goHtml('res-go', continueLabel, again), at = P?.time ? P : W;
  /** how a split ranks on its leg @param {Runner} r @param {number} k */
  const rank = (r, k) => 1 + res.filter((x) => (legs(x.r)[k] ?? Infinity) < (legs(r)[k] ?? Infinity)).length;
  const by = P?.time ? fmtGap(P.time - (W?.time ?? 0)) : '', gap = P?.time && P.place > 1 ? `${by}${by.includes(':') ? '' : ' s'} behind ${winners}` : 'Winners';
  const hero = P?.time
<<<<<<< HEAD
    ? heroHtml(P.place, ordinal(P.place).replace(/\d+/, ''), fmtTime(P.time), `<p class="res-own">${esc(P.team?.name ?? '')}. ${gap}.${mine >= 0 ? `<br>Your leg <b>${split(legs(P)[mine])}</b>, ${ordinal(rank(P, mine))} fastest.` : ''}</p>`, go)
    : heroHtml(1, 'st', W ? fmtTime(W.time ?? 0) : fmtRaw(undefined, 2), `<p class="res-own">${winners}.</p>`, go);
  const own = at ? slotOf(at).legs.map((L, k) => `<tr class="${race.playerIds.has(L.ath.id) ? 'me' : ''}"><td>${R.legs[k]} m</td><td>${esc(shortName(L.ath))}</td><td class="r"><b class="num">${split(legs(at)[k])}</b></td><td class="r">${legs(at)[k] == null ? '' : ordinal(rank(at, k))}</td></tr>`).join('') : '';
  const cells = (/** @type {Runner} */ r) => {
=======
    ? heroHtml(P.place, ordinal(P.place).replace(/\d+/, ''), fmtTime(P.time), `<div class="muted">${esc(P.team?.name ?? '')}, ${
      P.place === 1 ? 'the winners' : `+${fmtGap(P.time - (W?.time ?? 0))} to ${winners}`}${mine >= 0 ? `, your leg ${split(legs(P)[mine])}` : ''}</div>`, goHtml('res-go', continueLabel, again))
    : heroHtml(1, 'st', `${winners}, ${W ? fmtTime(W.time ?? 0) : fmtRaw(undefined, 2)}`, `<div class="muted">${esc(R.name)}</div>`, goHtml('res-go', continueLabel, again));
  /** @type {(string | readonly [string, string])[]} */
  const cols = ['Pl', 'Team', ['Time', 'class="r"'], ['Gap', 'class="r"'],
    ...R.legs.map((d, k) => /** @type {const} */ ([`Leg ${k + 1}<br><small class="muted">${d} m</small>`, 'class="r"']))];
  const rows = res.map(({ place, r }) => {
>>>>>>> df19fbb6a5c963aad4c6e271e4e5aa0c2381d358
    const sp = legs(r);
    return slotOf(r).legs.map((L, k) => {
      const me = race.playerIds.has(L.ath.id), fast = sp[k] != null && sp[k] === best[k];
      return `<td class="r" style="white-space:nowrap${me ? ';color:var(--flag);font-weight:700' : ''}"><small>${esc(shortName(L.ath))}</small><br><b class="num">${split(sp[k])}</b>${fast ? ' <small title="Fastest split on this leg">★</small>' : ''}</td>`;
    }).join('');
  };
  const team = (/** @type {Runner} */ r) => `<span class="swatch" style="background:${r.team?.colors[0] ?? '#888'}"></span>`;
  const all = res.map(({ place, r }) => `<tr class="${r.isPlayer ? 'me' : ''}"><td class="pl">${place}</td><td title="${esc(r.team?.name ?? '')}">${team(r)}${esc(r.team?.short ?? r.team?.name ?? '')}</td>${cells(r)}</tr>`).join('');
  const keep = keepRows(res.length, (i) => res[i].r === P, 2);
  const list = res.map(({ place, r }, i) => `<tr class="${r.isPlayer ? 'me' : ''}${keep?.(i) ?? ''}"><td class="pl">${place}</td><td>${team(r)}${esc(r.team?.name ?? '')}${slotOf(r).drops ? ' <small class="muted">(dropped baton)</small>' : ''}</td><td class="r"><b>${fmtTime(r.time ?? 0)}</b></td><td class="r muted">${place === 1 ? '' : `+${fmtGap((r.time ?? 0) - (W?.time ?? 0))}`}</td></tr>`).join('');
  const { name, place: where = '' } = race.course;
  const report = relayReport(race).map((p) => `<p>${esc(p)}</p>`).join('');
  bandPage(app, {
    title: esc(raceTitle(race)),
    head: `<p class="lead">${esc([name, where].filter(Boolean).join(', '))}.<br>${esc(`${race.div.short} ${R.name}, ${res.length} teams. ${weatherText(race)}.`)}</p>`,
    bandStyle: courseLook(race.course),
    body: `<div class="res-2"><div>${hero}
      ${secHead(P?.time ? 'Your team' : 'The winners', tableHtml(['Leg', 'Runner', ['Split', 'class="r"'], ['On the leg', 'class="r"']], own, 'res'))}
      <div class="frows">${foldRow('rel-splits', 'Splits', 'Every leg of every team', `<p class="muted" style="margin:0;font-size:14px">★ fastest on the leg</p>${tableHtml(['Pl', 'Team', ...R.legs.map((d, k) => /** @type {[string, string]} */ ([`Leg ${k + 1}<br><small class="muted">${d} m</small>`, 'class="r"']))], all, 'res')}`)}
      ${report ? foldRow('res-report', 'Race report', 'Who won and how', `<div class="report">${report}</div>`) : ''}</div></div>
      <div><div class="full-res" style="--rows:${res.length}">${secHead('Results', tableHtml(['Pl', 'Team', ['Time', 'class="r"'], ['Gap', 'class="r"']], list, `res rel${keep ? ' short' : ''}`) + allBtn(keep, `All ${res.length} teams`))}</div>
      <div class="btn-row">${goHtml('res-go2', continueLabel, again)}</div></div></div>`,
  });
  wireAll(); wireFolds(document);
  continueButtons(app, race, onContinue, again);
}
