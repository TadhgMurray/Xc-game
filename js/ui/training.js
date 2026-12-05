// Training screens shared by the career hub and the team manager: the season plan, the week
// of sessions (presets, swaps, mileage), this week's decision, the race-day warm-up, last
// week's workouts and what the training did.

import { $, esc, clamp, fmtTime } from '../util.js';
import { ATTRS } from '../sim/athlete.js';
import { FOCUS, MILES } from '../game/training.js';
import * as W from '../game/workouts.js';
export const peakLine = W.peakLine; // the race-flash review after the race you peaked for

const ATTR = Object.fromEntries(ATTRS.map((x) => [x.k, x.label]));
const KEY_DAYS = { 1: 'k1', 3: 'k2', 6: 'long' };
const evOf = (c) => (c.part === 'track' ? (c.track?.season === 'indoor' ? c.track?.ievents : c.track?.events)?.[0] : null);
const PRESET_SHORT = { base: 'Base', threshold: 'Threshold', intervals: '5K pace', hills: 'Hills', speed: 'Speed', terrain: 'Trails', track: 'Track', recovery: 'Recovery' };

// --- the season plan -----------------------------------------------------------------------
export function seasonStrip(c) {
  const sp = W.seasonPlan(c);
  if (!sp.target) return '';
  const e = c.sched[c.wi];
  const ph = W.phaseAt(c, e.week, sp.target);
  const wo = sp.target.week - e.week;
  const toGo = wo > 0 ? `${wo} week${wo > 1 ? 's' : ''} to the ${esc(sp.target.meet.name)}` : wo === 0 ? `${esc(sp.target.meet.name)} this week` : `after the ${esc(sp.target.meet.name)}`;
  return `<div class="splan">
    <div class="splan-h"><span><span class="label">Season plan</span><b>${W.PHASES[ph].label}</b> · ${toGo}</span><button class="btn small ghost" data-tr="target">Peak for…</button></div>
    <div class="splan-row" role="img" aria-label="Season plan by week">${sp.weeks.map((x) => `<span class="sp-w ph-${x.phase} ${x.week === e.week ? 'now' : ''} ${x.week < e.week ? 'done' : ''}" title="Week ${x.week}: ${W.PHASES[x.phase].label}${x.meet ? ` · ${esc(x.meet.name)}` : ''}">${x.target ? '★' : x.meet ? '●' : ''}<i>${x.week}</i></span>`).join('')}</div>
    <p class="muted splan-what">${esc(W.PHASES[ph].what)}${ph === 'taper' ? ' Race-pace work in the last weeks sharpens you; weeks and weeks of it leave you flat.' : ''}</p>
  </div>`;
}
export function targetPicker(app, c, done) {
  const list = c.sched.filter((e) => e.type === 'meet' && e.meet.champ);
  const T = W.targetMeet(c);
  const m = app.modal(`<h3>Which race do you peak for?</h3><p class="muted">The plan builds towards it: base, then build, a week of sharpening, and a taper into race week. After it you hold your form for whatever comes next.</p>
    <div class="plan-grid">${list.map((e) => `<button class="plan ${e === T ? 'on' : ''}" data-tgt="${esc(e.meet.key)}"><b>${esc(e.meet.name)}</b><span>Week ${e.week}${e.meet.needs ? ' · you have to qualify' : ''}</span></button>`).join('')}</div>`);
  m.onclick = (ev) => { const b = ev.target.closest('[data-tgt]'); if (ev.target === m) app.closeModal(); if (!b) return; W.setTarget(c, b.dataset.tgt); app.closeModal(); done(); };
}

// --- the week ------------------------------------------------------------------------------
// `wk`: the week (buildWeek); `plan`: the plan it came from; `opt.race`: a race week you could train through.
export function weekGrid(wk, { ath = null, est = null, event = null, swap = true, compact = false } = {}) {
  const cells = wk.days.map((d, i) => {
    const S = W.SESSIONS[d.s], slot = swap && !(i === 3 && wk.raceWeek && !wk.through) ? KEY_DAYS[i] : null;
    const cls = d.s === 'race' ? 'race' : d.s === 'rest' ? 'rest' : S.key || S.slot === 'long' ? 'key' : '';
    const tag = slot ? 'button' : 'div';
    return `<${tag} class="wd ${cls}" ${slot ? `data-tr-slot="${slot}" aria-label="${esc(W.SLOT_NAME[slot])}: ${esc(S.label)}. Tap to swap."` : ''}><span class="d">${d.day}</span><b>${esc(S.short)}</b><small>${d.mi ? `${d.mi} mi` : '—'}</small></${tag}>`;
  }).join('');
  const keys = compact ? '' : wk.days.map((d, i) => ({ d, i })).filter(({ d }) => W.SESSIONS[d.s].key || W.SESSIONS[d.s].slot === 'long').map(({ d }) => {
    const t = ath && est ? W.targetText(ath, est, d.s, event) : '';
    return `<li><b>${d.day}</b> ${esc(W.SESSIONS[d.s].label)}: ${esc(W.sessionDetail(d.s, event))}${t ? ` <span class="tgt">${esc(t)}</span>` : ''}</li>`;
  }).join('');
  return `<div class="wgrid">${cells}</div>${keys ? `<ul class="wkeys">${keys}</ul>` : ''}`;
}

// A plan editor: the coach's-plan switch, the week type, the seven days and the mileage.
// `ctx`: { plan, auto, why, tier, part, ath, est, event } (see careerCtx and the manager).
export function planEditor(ctx, wk, { raceWeek, champ, injured = false, label = 'This week', mid = 'miles' }) {
  const p = ctx.plan, M = MILES[ctx.tier];
  const auto = !!ctx.auto;
  return `<div class="tp-h"><span class="label">${esc(label)}${injured ? ' (starts when you are back running)' : ''}</span>
      <button class="chip auto ${auto ? 'on' : ''}" data-tr="auto" aria-pressed="${auto}">${auto ? '✓ ' : ''}Coach's plan</button></div>
    ${auto && ctx.why ? `<p class="muted tp-why">${esc(ctx.why)}</p>` : ''}
    <div class="presets" role="group" aria-label="Week type">${Object.keys(W.PRESETS).filter((k) => k !== 'track' || ctx.part === 'track').map((k) => `<button class="chip ${p.focus === k && !Object.keys(p.swaps || {}).length ? 'on' : p.focus === k ? 'half' : ''}" data-tr-preset="${k}" title="${esc(W.PRESETS[k].why)}">${PRESET_SHORT[k]}</button>`).join('')}</div>
    ${weekGrid(wk, { ath: ctx.ath, est: ctx.est, event: ctx.event })}
    <div class="tp-miles">
      <label class="label" for="${mid}">Weekly mileage: <b id="mi-v">${p.miles} mi</b>${raceWeek && !wk.through ? ' (cut by a fifth for race week)' : ''}</label>
      <input type="range" id="${mid}" min="${M.min}" max="${M.max}" step="5" value="${p.miles}">
    </div>
    <div class="tp-opts">
      ${p.miles >= M.ref * 0.9 && p.focus !== 'recovery' ? `<label class="tog"><input type="checkbox" data-tr-tog="doubles" ${p.doubles ? 'checked' : ''}> Doubles <small class="muted">a second short run on three days: the same miles in shorter runs, easier on shins and feet</small></label>` : ''}
      ${raceWeek && !champ ? `<label class="tog"><input type="checkbox" data-tr-tog="through" ${p.through ? 'checked' : ''}> Train through this meet <small class="muted">keep Thursday's session and the full mileage; race on tired legs</small></label>` : ''}
    </div>`;
}
// The career's context for the editor and the clicks.
export function careerCtx(c, { collegeCoach = null, autoFn = null } = {}) {
  const w = W.ensureWk(c);
  const ph = W.phaseAt(c, c.sched[c.wi]?.week ?? 0);
  const cw = collegeCoach ? null : W.coachWeek(c);
  return {
    owner: c, plan: c.plan, tier: c.tier, part: c.part, ath: c.ath, est: w.est, event: evOf(c),
    get auto() { return !!c.plan.auto; }, setAuto: (v) => { c.plan.auto = v; if (v) autoFn?.(); },
    why: collegeCoach ? collegeCoach.why : cw?.why !== W.PHASES[ph].what ? cw?.why : null,
  };
}
// The training block of the career hub's week card.
export function planCard(c, wk, { raceWeek, champ, injured, collegeCoach = null }) {
  return `<div class="tplan">${seasonStrip(c)}${planEditor(careerCtx(c, { collegeCoach }), wk, { raceWeek, champ, injured })}</div>`;
}

function swapSheet(app, ctx, slot, done) {
  const p = ctx.plan;
  const cur = p.swaps?.[slot] || W.PRESETS[p.focus]?.[slot];
  const ev = ctx.event;
  const opts = W.SLOT_CHOICES[slot].filter((k) => k !== 'racepace' || ctx.part === 'track');
  const dev = (k) => { const g = {}; for (const q of W.SESSIONS[k].parts) for (const [a, v] of Object.entries(FOCUS[q.focus].gain)) g[a] = (g[a] || 0) + v * q.w; return Object.entries(g).sort((x, y) => y[1] - x[1]).filter(([, v]) => v >= 0.04).slice(0, 3).map(([a]) => ATTR[a]).join(', '); };
  const m = app.modal(`<h3>${esc(W.SLOT_NAME[slot])}</h3><p class="muted">Swap this week's session. The rest of the week stays as it is.</p>
    <div class="swap-list">${opts.map((k) => { const S = W.SESSIONS[k], t = ctx.ath && ctx.est ? W.targetText(ctx.ath, ctx.est, k, ev) : '', d = dev(k); return `<button class="plan ${k === cur ? 'on' : ''}" data-sw="${k}"><b>${esc(S.label)}</b><span>${esc(W.sessionDetail(k, ev))}${t ? ` Target: ${esc(t)}.` : ''}</span>${d || W.LOADS[k] ? `<span class="sw-meta">${d ? `Builds: ${esc(d)}.` : 'Easy mileage.'}${W.LOADS[k] ? ` Loads: ${esc(W.LOADS[k])}.` : ''}${S.k >= 1.5 ? ' Hard: more fatigue.' : ''}</span>` : ''}</button>`; }).join('')}</div>`);
  m.onclick = (e) => { const b = e.target.closest('[data-sw]'); if (e.target === m) app.closeModal(); if (!b) return; p.swaps = { ...(p.swaps || {}) }; if (b.dataset.sw === W.PRESETS[p.focus]?.[slot]) delete p.swaps[slot]; else p.swaps[slot] = b.dataset.sw; ctx.setAuto(false); app.closeModal(); done(); };
}

// --- this week's decision and the warm-up ----------------------------------------------------
export function decisionCard(c, wk) {
  if (c.ath.injury > 0) return '';
  const ev = W.weekDecision(c, wk);
  if (!ev) return '';
  const D = W.DECISIONS[ev.id], ch = W.decisionChoice(ev);
  return `<div class="decide"><span class="label">This week${ev.choice ? '' : ' · pick one, or leave the default'}</span><p>${esc(D.text(c, wk))}</p>
    <div class="dopts">${Object.entries(D.opts).map(([k, o]) => `<button class="plan ${ch === k ? 'on' : ''}" data-tr-choose="${k}"><b>${esc(o.label)}${!ev.choice && k === D.def ? ' <small class="muted">(default)</small>' : ''}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
}
export function warmupCard(c, temp) {
  const w = W.ensureWk(c);
  return `<div class="decide warm"><span class="label">Race-day warm-up · ${Math.round(temp)}°C at the start</span>
    <div class="dopts three">${Object.entries(W.WARMUPS).map(([k, o]) => `<button class="plan ${w.warm === k ? 'on' : ''}" data-tr-warm="${k}"><b>${esc(o.label)}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
}
// after the race: what the warm-up did
export function warmLine(c, dist, secOf) {
  const r = c.raceWarm; if (!r || !r.eff) return null;
  const s = Math.abs(secOf(r.eff, dist));
  if (!s) return null;
  const L = W.WARMUPS[r.k].label.toLowerCase();
  return r.eff > 0 ? { t: `The ${L} warm-up suited a ${r.temp}°C start: worth about ${s} s.`, k: 'good' } : { t: `The ${L} warm-up didn't suit a ${r.temp}°C start: it cost about ${s} s.`, k: 'bad' };
}

// --- clicks ----------------------------------------------------------------------------------
// Returns true when it handled the click. `ctx` as for planEditor (with `owner`: the career or
// the programme, and `setAuto`); `done` re-renders.
export function onClick(app, ctx, b, done, { save }) {
  const p = ctx.plan, fin = () => { save(); done(); };
  if (b.dataset.trPreset) { p.focus = b.dataset.trPreset; p.swaps = {}; ctx.setAuto(false); fin(); return true; }
  if (b.dataset.trSlot) { swapSheet(app, ctx, b.dataset.trSlot, fin); return true; }
  if (b.dataset.trChoose) { W.choose(ctx.owner, b.dataset.trChoose); fin(); return true; }
  if (b.dataset.trWarm) { W.ensureWk(ctx.owner).warm = b.dataset.trWarm; fin(); return true; }
  const t = b.dataset.tr;
  if (t === 'auto') { ctx.setAuto(!ctx.auto); fin(); return true; }
  if (t === 'target') { targetPicker(app, ctx.owner, () => { if (ctx.auto) ctx.setAuto(true); fin(); }); return true; }
  return false;
}
export function onChange(ctx, t, { save }) {
  if (!t.dataset.trTog) return false;
  ctx.plan[t.dataset.trTog] = t.checked;
  ctx.setAuto(false);
  save();
  return true;
}

// --- last week's workouts --------------------------------------------------------------------
function splitBars(r) {
  if (!r.reps?.length || !r.target) return '';
  const lo = Math.min(...r.reps, r.target * 0.97), hi = Math.max(...r.reps, r.target * 1.04);
  const y = (t) => clamp((t - lo) / (hi - lo), 0, 1);
  return `<div class="splits" aria-hidden="true"><i class="tline" style="bottom:${(1 - y(r.target)) * 100}%"></i>${r.reps.map((t) => `<span class="${t > r.target * 1.006 ? 'slow' : t < r.target * 0.994 ? 'quick' : ''}" style="height:${(1 - y(t)) * 88 + 12}%" title="${fmtTime(t, r.d < 1000 ? 1 : 0)}"></span>`).join('')}</div>`;
}
export function workoutRows(list, { ath = null, event = null } = {}) {
  return list.map((r) => `<div class="wo ${r.tone || ''}">
    <div class="wo-h"><b>${esc(r.day || '')}</b> ${esc(W.workoutLine(r))}</div>
    ${splitBars(r)}
    <p class="wo-feel">${esc(r.feel || '')}${r.trend != null && Math.abs(r.trend) >= 0.3 && r.key === 'hills' ? ` ${Math.abs(r.trend).toFixed(1)} s a rep ${r.trend > 0 ? 'quicker' : 'slower'} than last time.` : ''}</p>
    ${r.shape && ath ? `<p class="wo-shape">${esc(W.shapeLine(r, ath, event))}${r.trend ? ` <span class="${r.trend > 0 ? 'up' : 'dn'}">${r.trend > 0 ? '▲' : '▼'} ${Math.abs(r.trend)} s</span>` : ''}</p>` : ''}
    ${r.mate ? `<p class="muted wo-mate">${esc(r.mate)}</p>` : ''}
  </div>`).join('');
}
export function workoutPanel(c) {
  const w = W.ensureWk(c);
  const last = w.last && w.log.filter((x) => x.s === w.last.s && x.part === w.last.part && x.w === w.last.w).reverse();
  const ev = evOf(c);
  const shapes = w.log.filter((x) => x.shape && x.s === c.season && x.part === (c.part || 'xc')).reverse();
  const pred = W.shape5k(c.ath);
  const evs = c.part === 'track' ? (c.track?.events || []) : c.tier === 'hs' ? [1600, 3200] : [1500, 10000];
  const body = last?.length ? workoutRows(last.map((x) => ({ ...x, label: W.SESSIONS[x.key].label, n: x.reps.length, d: dOf(x.key, ev), reps: x.reps })), { ath: c.ath, event: ev })
    : `<p class="muted">Your key sessions show up here after each week: the splits, how it felt, and what it says about your shape.</p>`;
  return `<div class="panel wopanel"><div class="fc-h"><h3>Workouts</h3>${w.last ? `<span class="muted" style="font-size:14px">Week ${w.last.w}</span>` : ''}</div>
    ${body}
    <div class="shape"><span class="label">Shape now (rested)</span><p><b class="num">${fmtTime(Math.round(pred), 0)}</b> 5K${evs.map((d) => ` · <b class="num">${fmtTime(W.equiv(c.ath, pred, d), d < 3000 ? 1 : 0)}</b> ${d}`).join('')}</p>
    ${shapes.length >= 2 ? `${spark(shapes.map((x) => x.shape))}<p class="muted" style="font-size:13px;margin:4px 0 0">What your workouts said this season: ${fmtTime(shapes[0].shape, 0)} → ${fmtTime(shapes[shapes.length - 1].shape, 0)}.</p>` : ''}</div>
  </div>`;
}
function dOf(key, ev) { return key === 'vo2' ? 1000 : key === 'fast' ? 400 : key === 'cruise' ? W.MI : key === 'racepace' ? W.racepaceSpec(ev).d : key === 'hills' ? 300 : 0; }
function spark(vals) {
  const Wd = 300, H = 48, lo = Math.min(...vals), hi = Math.max(...vals), n = vals.length;
  const x = (i) => 4 + (i * (Wd - 8)) / Math.max(1, n - 1), y = (v) => 6 + ((v - lo) / Math.max(1, hi - lo)) * (H - 12);
  return `<svg class="spark" viewBox="0 0 ${Wd} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}"/></svg>`;
}

// --- what training did ------------------------------------------------------------------
export function progressPanel(c) {
  const w = W.ensureWk(c);
  const by = W.seasonGains(c);
  const rows = ATTRS.map((x) => ({ k: x.k, label: x.label, ...(by[x.k] || { total: 0, src: [] }) })).filter((r) => r.total >= 0.05).sort((a, b) => b.total - a.total);
  const hist = w.hist.filter((h) => h.s === c.season && h.part === (c.part || 'xc'));
  const max = Math.max(MILES[c.tier].max * 0.7, ...hist.map((h) => h.mi + h.x));
  return `<div class="panel"><h3>What training did</h3>
    ${rows.length ? `<ul class="gains">${rows.map((r) => `<li><b>${esc(r.label)} +${r.total.toFixed(1)}</b><span>${r.src.filter((s) => s.v >= 0.05).slice(0, 3).map((s) => `${esc(W.SRC_LABEL[s.src] || s.src)} +${s.v.toFixed(1)}${s.n > 1 ? ` (${s.n} wk)` : ''}`).join(' · ')}</span></li>`).join('')}</ul>` : '<p class="muted">Rating gains from this season\'s training, and the sessions they came from, show up here.</p>'}
    ${hist.length ? `<span class="label" style="margin-top:12px">Weekly mileage this season</span><div class="mibars" style="grid-template-columns:repeat(${Math.max(hist.length, c.sched.length)}, minmax(0, 1fr))">${hist.map((h) => `<span class="ph-${h.ph}" title="Week ${h.w}: ${h.mi} mi${h.x ? ` (+${h.x} cross-training)` : ''}"><i style="height:${(h.mi / max) * 100}%"></i>${h.x ? `<i class="x" style="height:${(h.x / max) * 100}%"></i>` : ''}<small>${h.mi || (h.x ? 'X' : '0')}</small></span>`).join('')}</div>
      <p class="muted" style="font-size:13px;margin:6px 0 0">Colour is the phase: <span class="ph-key ph-base">base</span> <span class="ph-key ph-build">build</span> <span class="ph-key ph-sharpen">sharpen</span> <span class="ph-key ph-taper">taper</span> <span class="ph-key ph-hold">champs</span></p>` : ''}
  </div>`;
}

// --- the week's report ---------------------------------------------------------------------
export function reportLines(c, rep) {
  const L = [];
  const ev = evOf(c);
  for (const r of rep.workouts || []) {
    L.push({ t: `${r.day} · ${W.workoutLine(r)} ${r.feel}`, k: r.tone === 'bad' ? 'bad' : '' });
    if (r.shape) L.push({ t: W.shapeLine(r, c.ath, ev), k: r.trend > 0 ? 'good' : '' });
  }
  if (rep.rival) L.push({ t: rep.rival });
  return L;
}
// "Endurance +0.7 (long run, mileage), Hills +0.4 (hill repeats)"
export function gainText(rep) {
  const g = Object.entries(rep.gains || {}).filter(([, v]) => v >= 0.05).sort((x, y) => y[1] - x[1]);
  if (!g.length) return null;
  const from = (k) => Object.entries(rep.src || {}).map(([s, o]) => [s, o[k] || 0]).filter(([, v]) => v >= 0.03).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([s]) => W.SRC_LABEL[s] || s);
  return 'Training gains: ' + g.map(([k, v]) => { const f = rep.src ? from(k) : []; return `${ATTR[k]} +${v.toFixed(1)}${f.length ? ` (${f.join(', ')})` : ''}`; }).join(', ') + '.';
}
