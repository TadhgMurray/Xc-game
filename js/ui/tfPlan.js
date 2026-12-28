// A week's plan for sprinters, jumpers, throwers and multi-eventers: the days, the kinds of week and how much of it. An athlete's own
// career (tfHub.js) and a coach's groups (tfTeam.js) both have one.

import { esc } from '../util.js';
import { GROUPS, TF_LABEL } from '../game/tfGroups.js';
import { PRESETS, presetsFor, presetOf, weekDays, VOLUME, TIER_VOL, VOL_MIN, VOL_MAX, tecShares } from '../game/tfTrain.js';

/** @typedef {import('../game/tfTrain.js').TfPlan} TfPlan */
/** @typedef {{ g: import('../game/tfGroups.js').AnyGrp, also?: import('../game/tfGroups.js').Grp | null, main?: import('../game/tfGroups.js').AnyGrp, plan: TfPlan, evs: number[], tier: import('../game/career.js').Tier, fall: boolean, fit: string, auto: string }} PlanOf
 *   g: whose week it is; also: the other group of someone in two, whose weeks can be picked too; fit: the line under the week; auto: what the button that hands the plan over says */

/** how much a week, in the group's own count @param {PlanOf['g']} g @param {PlanOf['tier']} tier @param {number} vol */
export const amount = (g, tier, vol) => { const V = VOLUME[g]; return (Math.round(V.n * TIER_VOL[tier] * vol / V.step) * V.step).toLocaleString('en-US'); };

/** @param {PlanOf} o */
export function planHtml({ g, also = null, main = g, plan: p, evs, tier, fall, fit, auto }) {
  const V = VOLUME[g], n = amount(g, tier, p.vol), tecs = [...new Set(tecShares(evs, { ...p, tec: null }).map(([t]) => t))];
  return `<p class="wk-plan">${esc(presetOf(g, p.preset).label)}, ${n} ${esc(V.label.toLowerCase().replace(/ a week$/, ''))}. <span class="muted">${p.auto ? auto : 'Your plan'}.</span></p>
    <div class="wgrid">${weekDays(g, p, tier).map((d) => `<div class="wd ${d.key ? 'key' : ''}"><span class="d">${d.day}</span><b>${esc(d.name)}</b><small>${esc(d.sub)}</small></div>`).join('')}</div>
    ${fit}
    <div class="tplan"><div class="tp-h"><span class="label">${fall ? 'This block' : 'This week'}</span><button class="chip auto ${p.auto ? 'on' : ''}" data-auto="1" aria-pressed="${!!p.auto}">${p.auto ? '✓ ' : ''}${auto}</button></div>
    ${(also ? [main, also] : [g]).map((x) => `${also ? `<span class="label" style="margin-top:10px">${esc(GROUPS[x].label)}</span>` : ''}<div class="presets">${presetsFor(x, evs).filter((k) => (!fall || k !== 'meet') && !(also && x !== main && (k === 'meet' || k === 'rest'))).map((k) => `<button class="chip ${x === g && k === p.preset ? 'on' : ''}" data-pre="${k}" ${also && x === also ? `data-pg="${x}" data-also="1"` : ''}>${esc(PRESETS[x][k].label)}</button>`).join('')}</div>`).join('')}
    ${tecs.length > 1 && presetOf(g, p.preset).gain.tec ? `<div style="margin-top:14px"><span class="label">More of</span><div class="chips">${tecs.map((t) => `<button class="chip ${p.tec === t ? 'on' : ''}" data-tec="${t}" aria-pressed="${p.tec === t}">${esc(TF_LABEL[t])}</button>`).join('')}</div></div>` : ''}
    <div class="tp-miles" style="margin-top:14px"><label class="label" for="tf-vol">${esc(V.label)}: <b id="tf-n">${n}</b></label><input type="range" id="tf-vol" min="${VOL_MIN}" max="${VOL_MAX}" step="0.05" value="${p.vol}"></div></div>`;
}
/** The plan after a press of one of its buttons; null: it wasn't one. @param {TfPlan} p @param {HTMLElement} b @param {() => TfPlan} usual @returns {TfPlan | null} */
export function planClick(p, b, usual) {
  const d = b.dataset;
  if (d.auto) return p.auto ? { ...p, auto: false } : { ...usual(), auto: true };
  if (d.pre) { const own = { ...p, preset: d.pre, auto: false }; delete own.g; return { ...own, ...(d.pg && d.also ? { g: /** @type {import('../game/tfGroups.js').Grp} */ (d.pg) } : {}) }; }
  if (d.tec) return { ...p, tec: p.tec === d.tec ? null : /** @type {TfPlan['tec']} */ (d.tec), auto: false };
  return null;
}
