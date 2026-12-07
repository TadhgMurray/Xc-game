// A new career: name, school, talent, type of runner and racing style, and how they look,
// with the runner animated beside the form. Also the little animated runner other screens use.

import { esc, clamp } from '../util.js';
import { ATTRS, TACTICS } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { REGIONS } from '../game/schedule.js';
import * as K from '../game/career.js';
import { computePose, drawRunnerFigure, kitFor } from '../render/runner.js';
import { $, $opt, hit, courseOf } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Look} Look */
/** @typedef {import('./screenTypes.js').Team} Team */
/** @typedef {keyof typeof REGIONS} Region */
/**
 * The choices so far.
 * @typedef {{ first: string, last: string, sex: 'M' | 'F', region: Region, school: number, archetype: K.Archetype,
 *   talent: K.Talent, tactic: K.Tactic, look: Look & { shoe: string, sock: string, gait: number, arm: number } }} Choice
 */

const SKINS = ['#f6d7bd', '#f1c9a5', '#e5b48f', '#d19a6e', '#b57a50', '#8d5a3b', '#6b4029', '#4a2c1d'];
const HAIRS = ['#151515', '#2e211a', '#6b4428', '#a06a3a', '#d4a55a', '#e6c88a', '#7a2e1d'];
const STYLES = { M: ['short', 'buzz', 'curly', 'cap', 'long'], F: ['pony', 'bun', 'braid', 'short', 'cap'] };
/** @type {Record<string, string>} */
const STYLE_LABEL = { short: 'Short', buzz: 'Buzz', curly: 'Curls', cap: 'Cap', long: 'Long', pony: 'Ponytail', bun: 'Bun', braid: 'Braid' };
const TALENT = /** @type {Record<string, { label: string, sub: string, lvl: number, pot: number[] }>} */ (K.TALENT);
const ARCHETYPES = /** @type {Record<string, { label: string, sub: string, mod: Record<string, number> }>} */ (K.ARCHETYPES);
const SCHOOLS = /** @type {Record<Region, [string, string, string, string][]>} */ (/** @type {unknown} */ (HS_TEAMS));

/**
 * An animated runner on a small canvas; it stops itself when the canvas leaves the page.
 * @param {HTMLCanvasElement} cv @param {() => { look: Omit<Look, 'gait' | 'arm'> }} getAth
 * @param {() => import('../render/sceneryShared.js').TeamLook} getTeam @param {string} [bg]
 */
export function animateRunner(cv, getAth, getTeam, bg = '#0f3d2e') {
  let ph = 0, last = performance.now();
  /** @param {number} now */
  const loop = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; ph += dt * 1.55 * Math.PI * 2;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // mown stripes sliding past
    const off = (now / 1000 * 140) % 60;
    for (let x = -off; x < W; x += 60) { ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(x, H * 0.72, 30, H); }
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, H * 0.72, W, 2);
    const ath = getAth(), team = getTeam();
    const k = H / 2.35;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.86, k * 0.42, k * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    const pose = computePose(ph, { height: ath.look.height, gait: 1, arm: 1, intensity: 1.05, lean: 0.14 });
    ctx.save(); ctx.translate(W / 2, H * 0.86); ctx.scale(k, -k);
    drawRunnerFigure(ctx, pose, ath.look, kitFor(team), { phase: ph });
    ctx.restore();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** @param {Choice} st */
function createHtml(st) {
  const schools = SCHOOLS[st.region];
  const T = TALENT[st.talent], A = ARCHETYPES[st.archetype];
  /** @type {Record<string, number>} */
  const est = { end: T.lvl, spd: T.lvl - 4, hil: T.lvl - 3, mud: T.lvl - 6, kck: T.lvl - 5, iq: T.lvl - 8, con: T.lvl - 6 };
  for (const [k, d] of Object.entries(A.mod)) est[k] += d;
  return `
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button></div>
        <h2>New career</h2>
        <p class="lead">Four years of high school, four of college, then the pros.</p>
      </div></div>
      <div class="page"><div class="page-in">
        <div class="grid2" style="align-items:start">
          <div style="display:grid;gap:20px">
            <div class="form-grid">
              <div><label class="label" for="c-first">First name</label><input type="text" id="c-first" value="${esc(st.first)}" maxlength="16"></div>
              <div><label class="label" for="c-last">Last name</label><input type="text" id="c-last" value="${esc(st.last)}" maxlength="18"></div>
              <div><span class="label">Division</span><div class="seg" data-k="sex"><button data-v="M" class="${st.sex === 'M' ? 'on' : ''}">Boys</button><button data-v="F" class="${st.sex === 'F' ? 'on' : ''}">Girls</button></div></div>
              <div><span class="label">Region</span><div class="seg" data-k="region">${Object.keys(REGIONS).map((r) => `<button data-v="${r}" class="${st.region === r ? 'on' : ''}">${r}</button>`).join('')}</div></div>
              <div class="full"><label class="label" for="c-school">High school</label><select id="c-school">${schools.map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>
                <div class="muted" style="font-size:14px;margin-top:6px">Home courses: ${REGIONS[st.region].courses.map((id) => courseOf(id)?.name).join(', ')}</div></div>
            </div>
            <div><span class="label">Talent</span><div class="plan-grid">${Object.entries(TALENT).map(([k, t]) => `<button class="plan ${st.talent === k ? 'on' : ''}" data-talent="${k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>
            <div><span class="label">Type of runner</span><div class="plan-grid">${Object.entries(ARCHETYPES).map(([k, t]) => `<button class="plan ${st.archetype === k ? 'on' : ''}" data-arch="${k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>
            <div><span class="label">Racing style</span><div class="chips" data-k="tactic">${Object.entries(TACTICS).map(([k, t]) => `<button class="chip ${st.tactic === k ? 'on' : ''}" data-v="${k}" title="${esc(t.tip)}">${t.label}</button>`).join('')}</div></div>
          </div>
          <div style="display:grid;gap:16px;position:sticky;top:16px">
            <div style="overflow:hidden;height:300px;position:relative"><canvas id="c-prev" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
              <div style="position:absolute;left:16px;bottom:12px;color:#fff"><div style="font:800 30px/1 var(--cond)" id="c-pname">${esc(st.first)} ${esc(st.last)}</div><div style="opacity:.8">${esc(schools[st.school][0])}, Class of ${new Date().getFullYear() + 4}</div></div></div>
            <div style="display:grid;gap:10px">
              <div><span class="label">Skin</span><div class="chips">${SKINS.map((c) => `<button class="chip ${st.look.skin === c ? 'on' : ''}" data-skin="${c}" aria-label="Skin tone" style="width:40px;padding:0;background:${c};border-color:${st.look.skin === c ? 'var(--ink)' : 'transparent'}"></button>`).join('')}</div></div>
              <div><span class="label">Hair</span><div class="chips">${HAIRS.map((c) => `<button class="chip" data-hair="${c}" aria-label="Hair colour" style="width:40px;padding:0;background:${c};border-color:${st.look.hair === c ? 'var(--flag)' : 'transparent'};border-width:3px"></button>`).join('')}</div></div>
              <div class="chips">${STYLES[st.sex].map((h) => `<button class="chip ${st.look.hairStyle === h ? 'on' : ''}" data-style="${h}">${STYLE_LABEL[h]}</button>`).join('')}</div>
            </div>
            <div class="panel"><h3 style="font-size:20px">Starting ratings</h3><div class="ratings">${ATTRS.map((x) => `<div class="rating"><span>${x.label}</span><span class="bar"><i style="width:${clamp(est[x.k], 0, 99)}%"></i></span><span class="v">${Math.round(est[x.k])}</span></div>`).join('')}</div>
              <p class="muted" style="font-size:14px;margin:10px 0 0">Ceiling: ${T.pot[0]}–${T.pot[1]} endurance.</p></div>
            <button class="btn go" id="c-go" style="font-size:22px;min-height:54px">Start freshman year</button>
          </div>
        </div>
      </div></div>`;
}

/**
 * The new career form. `start`: what to do with the new career (the hub).
 * @param {App} app @param {(c: import('./screenTypes.js').Career) => void} start
 */
export function createCareer(app, start) {
  /** @type {Choice} */
  const st = { first: 'Jordan', last: 'Reyes', sex: 'M', region: 'Northeast', school: 0, archetype: 'balanced', talent: 'prospect', tactic: 'pack', look: { skin: '#d19a6e', hair: '#2e211a', hairStyle: 'short', height: 1.78, shoe: '#ff5a36', sock: '#ffffff', gait: 1, arm: 1 } };
  const teamOf = () => { const t = SCHOOLS[st.region][st.school]; return { id: 'preview' + t[1], name: t[0], short: t[1], colors: [t[2], t[3]], kitStyle: /** @type {const} */ ('sash') }; };
  const render = () => {
    app.page(createHtml(st), 'career-create');
    animateRunner(/** @type {HTMLCanvasElement} */ ($('#c-prev')), () => ({ look: st.look }), teamOf);
  };
  render();
  const val = (/** @type {string} */ id) => /** @type {HTMLInputElement | null} */ ($opt(id))?.value ?? '';
  const sync = () => { st.first = val('#c-first').trim() || st.first; st.last = val('#c-last').trim() || st.last; };
  const page = $('#scr-page');
  page.onchange = (e) => {
    const t = /** @type {HTMLSelectElement} */ (e.target);
    if (t.id === 'c-school') { sync(); st.school = Number(t.value); render(); }
  };
  page.oninput = (e) => {
    const id = /** @type {HTMLElement} */ (e.target).id;
    if (id === 'c-first' || id === 'c-last') $('#c-pname').textContent = `${val('#c-first')} ${val('#c-last')}`;
  };
  page.onclick = (e) => {
    const b = hit(e); if (!b) return;
    if (b.dataset.nav === 'home') { app.home(); return; }
    sync();
    if (b.id === 'c-go') { start(K.newCareer({ ...st, school: SCHOOLS[st.region][st.school] })); return; }
    if (choose(st, b)) render();
  };
}

/** Take a choice from a button; true when there was one. @param {Choice} st @param {HTMLElement} b */
function choose(st, b) {
  const grp = /** @type {HTMLElement | null} */ (b.closest('[data-k]')), d = b.dataset;
  if (grp && d.v) {
    const k = grp.dataset.k;
    Object.assign(st, { [String(k)]: d.v });
    if (k === 'region') st.school = 0;
    if (k === 'sex') { st.look.hairStyle = STYLES[st.sex][0]; st.look.height = st.sex === 'F' ? 1.66 : 1.78; }
    return true;
  }
  if (d.talent) { if (Object.hasOwn(K.TALENT, d.talent)) st.talent = /** @type {K.Talent} */ (d.talent); }
  else if (d.arch) { if (Object.hasOwn(K.ARCHETYPES, d.arch)) st.archetype = /** @type {K.Archetype} */ (d.arch); }
  else if (d.skin) st.look.skin = d.skin;
  else if (d.hair) st.look.hair = d.hair;
  else if (d.style) st.look.hairStyle = d.style;
  else return false;
  return true;
}
