// Relay results: team times, each leg's runner and split, the fastest split on each leg.

import { $, esc, fmtTime as fmtRaw, ordinal } from '../util.js';

// Times are rounded up to the hundredth, as photo-finish timing does (this also keeps 119.996 from printing as 1:60.00).
const fmtTime = (t, d = 2) => (t == null || !isFinite(t) ? fmtRaw(t, d) : fmtRaw(Math.sign(t) * Math.ceil(Math.abs(t) * 10 ** d - 1e-6) / 10 ** d, d));
import { shortName } from '../sim/athlete.js';

const split = (t) => (t == null ? '—' : t < 60 ? t.toFixed(2) : fmtTime(t, 2));

export function relayReport(race) {
  const res = race.results();
  if (!res.length) return [];
  const R = race.relay, W = res[0].r, second = res[1]?.r, out = [];
  const margin = second ? second.time - W.time : 0;
  const how = margin < 0.5 ? 'at the line' : margin < 3 ? `by ${margin.toFixed(2)} seconds` : `by ${margin.toFixed(1)} seconds`;
  out.push(`${W.team?.name || 'The winners'} won the ${R.name} in ${fmtTime(W.time, 2)} ${how}, ${shortName(W.ath)} on the anchor.`);
  // the fastest split on each leg
  const best = R.legs.map((d, k) => {
    let b = null;
    for (const { r } of res) { const t = race.legSplits(r)[k]; if (t != null && (!b || t < b.t)) b = { r, t }; }
    return b;
  });
  const fl = best.map((b, k) => b && `leg ${k + 1}, ${shortName(b.r.relay.legs[k].ath)} (${b.r.team?.short || ''}) ${split(b.t)}`).filter(Boolean);
  if (fl.length) out.push(`Fastest splits: ${fl.join('; ')}.`);
  const drops = race.runners.filter((r) => r.relay.drops);
  if (drops.length) out.push(`${drops.map((r) => r.team?.name).join(' and ')} dropped the baton and lost seconds picking it up.`);
  const P = race.player;
  if (P && P.time) {
    const k = P.relay.legs.findIndex((L) => race.playerIds.has(L.ath.id));
    const sp = race.legSplits(P);
    let s = `Your team finished ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time, 2)}.`;
    if (k >= 0) {
      const rank = res.map(({ r }) => race.legSplits(r)[k]).filter((t) => t != null).sort((a, b) => a - b).indexOf(sp[k]) + 1;
      s += ` You ran leg ${k + 1} (${R.legs[k]} m) in ${split(sp[k])}, the ${ordinal(rank)} fastest split on that leg.`;
    }
    out.push(s);
  }
  return out;
}

export function showRelayResults(app, race, { onContinue, continueLabel } = {}) {
  const res = race.results(), R = race.relay;
  const P = race.player, W = res[0]?.r;
  const mineLeg = P ? P.relay.legs.findIndex((L) => race.playerIds.has(L.ath.id)) : -1;
  const best = R.legs.map((d, k) => Math.min(...res.map(({ r }) => race.legSplits(r)[k] ?? Infinity)));
  const hero = P && P.time ? `
    <div class="res-hero">
      <div class="place">${P.place}<sup>${ordinal(P.place).replace(/\d+/, '')}</sup></div>
      <div><div class="time">${fmtTime(P.time, 2)}</div><div class="muted">${esc(P.team?.name || '')} · ${P.place === 1 ? 'Winners' : `+${fmtTime(P.time - W.time, 2)} to ${esc(W.team?.name || '')}`}${mineLeg >= 0 ? ` · your leg ${split(race.legSplits(P)[mineLeg])}` : ''}</div></div>
      <div class="btn-row"><button class="btn go" id="res-go">${esc(continueLabel || 'Continue')}</button></div>
    </div>` : `
    <div class="res-hero">
      <div class="place">1<sup>st</sup></div>
      <div><div class="time">${esc(W?.team?.name || '')} · ${fmtTime(W?.time, 2)}</div><div class="muted">${esc(R.name)}</div></div>
      <div class="btn-row"><button class="btn go" id="res-go">${esc(continueLabel || 'Continue')}</button></div>
    </div>`;
  const legHead = R.legs.map((d, k) => `<th class="r">Leg ${k + 1}<br><small class="muted">${d} m</small></th>`).join('');
  const rows = res.map(({ place, r }) => {
    const sp = race.legSplits(r);
    const cells = r.relay.legs.map((L, k) => {
      const me = race.playerIds.has(L.ath.id), fast = sp[k] != null && sp[k] === best[k];
      return `<td class="r" style="white-space:nowrap${me ? ';color:var(--flag);font-weight:700' : ''}"><small>${esc(shortName(L.ath))}</small><br><b class="num">${split(sp[k])}</b>${fast ? ' <small title="Fastest split on this leg">★</small>' : ''}</td>`;
    }).join('');
    return `<tr class="${r.isPlayer ? 'me' : ''}"><td class="pl">${place}</td><td><span class="swatch" style="background:${r.team?.colors[0] || '#888'}"></span>${esc(r.team?.name || '')}${r.relay.drops ? ' <small class="muted">(dropped baton)</small>' : ''}</td><td class="r"><b>${fmtTime(r.time, 2)}</b></td><td class="r muted">${place === 1 ? '' : '+' + fmtTime(r.time - W.time, 2)}</td>${cells}</tr>`;
  }).join('');
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">${esc(race.div.short)} · ${esc(R.name)}</span><span style="opacity:.8">${esc(race.course.place)} · ${race.weather ? esc(race.weather.summary()) : `${race.course.temp}°C · ${esc(race.course.weather)}`}</span></div>
      <h2>${esc(race.meetName || race.course.name)}</h2>
      <p class="lead">${esc(race.course.name)} · ${res.length} teams · legs of ${R.legs.join(', ')} m</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:34px">
      ${hero}
      <div><h3 style="font-size:26px;margin-bottom:10px">Race report</h3><div class="report">${relayReport(race).map((p) => `<p>${esc(p)}</p>`).join('')}</div></div>
      <div><h3 style="font-size:26px;margin-bottom:10px">Team results and leg splits</h3>
        <p class="muted" style="margin:0 0 8px;font-size:14px">Splits are taken as the team crosses each exchange line. The first leg is from a standing start; the others start on the run. ★ fastest split on the leg.</p>
        <div class="tbl-wrap"><table class="res"><thead><tr><th>Pl</th><th>Team</th><th class="r">Time</th><th class="r">Gap</th>${legHead}</tr></thead><tbody>${rows}</tbody></table></div></div>
      <div class="btn-row"><button class="btn go" id="res-go2">${esc(continueLabel || 'Continue')}</button></div>
    </div></div>`);
  const pg = $('#scr-page'); pg.onclick = pg.onchange = pg.oninput = null;
  const go = () => (onContinue ? onContinue(race) : app.home());
  $('#res-go').onclick = go; $('#res-go2').onclick = go;
}
