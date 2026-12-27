// A new career: name, school, talent, type of runner and racing style, and how they look,
// with the runner animated beside the form. Also the little animated runner other screens use.

import { esc, clamp } from '../util.js';
import { ATTRS, TACTICS } from '../sim/athlete.js';
import { REGIONS } from '../game/schedule.js';
import { ALL_STATES, homeCourses, regionOfState, schoolsIn, wayTo } from '../game/homeState.js';
import { hsSchool } from '../game/schools.js';
import { facilitiesLabel } from '../game/programs.js';
import * as K from '../game/career.js';
import { loadLeagues } from '../game/league.js';
import { runnerName } from '../game/profiles.js';
import { frameOf } from '../render/pixel.js';
import { runnerFrames } from './look.js';
import { $, $opt, hit, courseOf } from './screenTypes.js';
import { begin, startsAs } from '../game/tfCareer.js';
import { OWN_CAREERS, GROUPS, GRPS, TYPES, TF_LABEL, getTf, groupEvents, isGrp, shownRatings } from '../game/tfGroups.js';
import { eventName } from '../data/courses.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Look} Look */
/** @typedef {import('./screenTypes.js').Team} Team */
/**
 * The choices so far.
 * @typedef {{ grp: import('../game/tfGroups.js').AnyGrp, type: string, evs: number[], first: string, last: string, sex: 'M' | 'F', state: string, school: number, archetype: K.Archetype,
 *   talent: K.Talent, tactic: K.Tactic, look: Look & { shoe: string, sock: string, gait: number, arm: number } }} Choice
 */

const SKINS = ['#f6d7bd', '#f1c9a5', '#e5b48f', '#d19a6e', '#b57a50', '#8d5a3b', '#6b4029', '#4a2c1d'];
const HAIRS = ['#151515', '#2e211a', '#6b4428', '#a06a3a', '#d4a55a', '#e6c88a', '#7a2e1d'];
const STYLES = { M: ['short', 'buzz', 'curly', 'cap', 'long'], F: ['pony', 'bun', 'braid', 'short', 'cap'] };
/** @type {Record<string, string>} */
const STYLE_LABEL = { short: 'Short', buzz: 'Buzz', curly: 'Curls', cap: 'Cap', long: 'Long', pony: 'Ponytail', bun: 'Bun', braid: 'Braid' };
const TALENT = /** @type {Record<string, { label: string, sub: string, lvl: number, pot: number[] }>} */ (K.TALENT);
const ARCHETYPES = /** @type {Record<string, { label: string, sub: string, mod: Record<string, number> }>} */ (K.ARCHETYPES);

/**
 * An animated runner on a small canvas, in the race's pixel art: the picture is drawn at a low art
 * resolution (the runner is the race's own baked sprite, look.js runnerFrames) and put on screen
 * a whole number of device pixels per art pixel, unsmoothed. The look and uniform are read every
 * frame, so a change of skin, hair or uniform shows at once. It stops itself when the canvas leaves
 * the page.
 * @param {HTMLCanvasElement} cv @param {() => { look: Omit<Look, 'gait' | 'arm'> & { gait?: number, arm?: number } }} getAth
 * @param {() => import('../render/sceneryShared.js').TeamLook} getTeam @param {string} [bg]
 */
export function animateRunner(cv, getAth, getTeam, bg = '#0f3d2e') {
  cv.style.imageRendering = 'pixelated';
  const art = document.createElement('canvas');
  const a = /** @type {CanvasRenderingContext2D} */ (art.getContext('2d'));
  let ph = 0, last = performance.now();
  /** @param {number} now */
  const loop = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; ph += dt * 1.55 * Math.PI * 2;
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) { requestAnimationFrame(loop); return; }
    // css pixels per art pixel: chunky, about 60 art pixels of height for a 300 px preview
    const s = Math.max(3, Math.round(H / 60)), D = Math.max(1, Math.round(s * dpr));
    const dw = Math.round(W * dpr), dh = Math.round(H * dpr);
    if (cv.width !== dw || cv.height !== dh) { cv.width = dw; cv.height = dh; }
    const aw = Math.ceil(dw / D), ah = Math.ceil(dh / D);
    if (art.width !== aw || art.height !== ah) { art.width = aw; art.height = ah; }
    // the scene, in art pixels
    a.fillStyle = bg; a.fillRect(0, 0, aw, ah);
    const gy = Math.round(ah * 0.86), ly = Math.round(ah * 0.72);
    // mown stripes sliding past
    const sw = Math.max(4, Math.round(60 / s)), off = Math.floor((now / 1000 * 140 / s) % (sw * 2));
    a.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = -off; x < aw; x += sw * 2) a.fillRect(x, ly, sw, ah - ly);
    a.fillStyle = 'rgba(255,255,255,0.1)'; a.fillRect(0, ly, aw, 1);
    const ath = getAth(), team = getTeam();
    const k = Math.max(10, Math.round(H / 2.35 / s));
    const spr = runnerFrames(ath.look, team, k);
    // a shadow of flat rows under the feet
    const cx = Math.round(aw / 2), rx = Math.round(k * 0.42);
    a.fillStyle = 'rgba(0,0,0,0.25)';
    a.fillRect(cx - rx + 2, gy - 1, rx * 2 - 4, 1); a.fillRect(cx - rx, gy, rx * 2, 1); a.fillRect(cx - rx + 2, gy + 1, rx * 2 - 4, 1);
    a.drawImage(spr.frames[frameOf(ph)], cx - Math.round(spr.w / 2), gy + 2 - spr.h);
    // on screen, D device pixels to the art pixel
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art, 0, 0, aw * D, ah * D);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** A high school's program and facilities, in words. @param {string} short */
function hsLine(short) {
  const h = hsSchool(short);
  const prog = h.prestige >= 70 ? 'Strong program' : h.prestige >= 56 ? 'Solid program' : 'Small program';
  return `${prog} (prestige ${h.prestige}). Facilities ${facilitiesLabel(h.facilities).toLowerCase()}${h.facilities >= 3 ? ' (fewer injuries)' : ''}.`;
}

/** How this state gets a runner to State, in a line or two. @param {string} state */
function wayHtml(state) {
  const w = wayTo(state), name = ALL_STATES.find(([k]) => k === state)?.[1] ?? '';
  return `<b>The way to State.</b> Cross country: ${esc(w.xc)}. Track: ${esc(w.track)}.${w.plain ? ` ${esc(name)} doesn't give all its numbers, so some are ours.` : ''}`;
}
/** The courses you'd race at home, and State's. @param {string} state @param {string} school */
function coursesLine(state, school) {
  const C = homeCourses(state, school, REGIONS[regionOfState(state) ?? 'Northeast']), name = (/** @type {string} */ id) => courseOf(id)?.name;
  return `Home courses: ${[...new Set([C.home, C.conf, C.round])].map(name).join(', ')}. State: ${name(C.state)}.`;
}

/** The main event, in a group with more than one. @param {Choice} st */
function mainEvents(st) {
  if (!isGrp(st.grp)) return '';
  const evs = groupEvents(st.grp, 'hs', st.sex, st.state);
  return evs.length > 1 ? `<div><span class="label">Main event</span><div class="chips">${evs.map((e) => `<button class="chip ${st.evs[0] === e ? 'on' : ''}" data-tfev="${e}" aria-pressed="${st.evs[0] === e}">${esc(eventName(e))}</button>`).join('')}</div></div>` : '';
}
/** @param {Choice} st @param {import('../game/tfGroups.js').Grp} g */
const typesHtml = (st, g) => `<div><span class="label">Type of ${GROUPS[g].who}</span><div class="plan-grid">${Object.entries(TYPES[g]).map(([k, t]) => `<button class="plan ${st.type === k ? 'on' : ''}" data-tftype="${k}" aria-pressed="${st.type === k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>`;
/** @param {Choice} st @param {number} lvl @param {Record<string, number>} est a runner's @returns {[string, number][]} */
function ratingsOf(st, lvl, est) {
  if (!isGrp(st.grp)) return ATTRS.map((x) => [x.label, est[x.k]]);
  const tf = startsAs({ grp: st.grp, type: st.type, ev: st.evs[0], sex: st.sex, lvl });
  return shownRatings(st.grp, st.evs).map((k) => [TF_LABEL[k], getTf(tf, k)]);
}
/** @param {Choice} st @param {string} [backLabel] where the back button goes */
function createHtml(st, backLabel = 'Menu') {
  const schools = schoolsIn(st.state);
  const T = TALENT[st.talent], A = ARCHETYPES[st.archetype];
  /** @type {Record<string, number>} */
  const est = { end: T.lvl, spd: T.lvl - 4, hil: T.lvl - 3, mud: T.lvl - 6, kck: T.lvl - 5, iq: T.lvl - 8, con: T.lvl - 6 };
  for (const [k, d] of Object.entries(A.mod)) est[k] += d;
  return `
      <div class="band"><div class="band-in">
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← ${backLabel}</button></div>
        <h2>New career</h2>
      </div></div>
      <div class="page"><div class="page-in">
        <div class="grid2" style="align-items:start">
          <div style="display:grid;gap:20px">
            ${OWN_CAREERS ? `<div><span class="label">Event</span><div class="plan-grid">${/** @type {const} */ (['dist', ...GRPS]).map((g) => `<button class="plan ${st.grp === g ? 'on' : ''}" data-grp="${g}" aria-pressed="${st.grp === g}"><b>${GROUPS[g].label}</b><span>${GROUPS[g].sub}</span></button>`).join('')}</div></div>` : ''}
            ${mainEvents(st)}
            <div class="form-grid">
              <div><label class="label" for="c-first">First name</label><input type="text" id="c-first" value="${esc(st.first)}" maxlength="16"></div>
              <div><label class="label" for="c-last">Last name</label><input type="text" id="c-last" value="${esc(st.last)}" maxlength="18"></div>
              <div><span class="label">Division</span><div class="seg" data-k="sex"><button data-v="M" class="${st.sex === 'M' ? 'on' : ''}">Boys</button><button data-v="F" class="${st.sex === 'F' ? 'on' : ''}">Girls</button></div></div>
              <div><label class="label" for="c-state">State</label><select id="c-state">${ALL_STATES.map(([k, n]) => `<option value="${k}" ${st.state === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
              <div class="full muted" style="font-size:14px;margin-top:-6px">${wayHtml(st.state)}</div>
              <div class="full"><label class="label" for="c-school">High school</label><select id="c-school">${schools.map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
                <div class="muted" style="font-size:14px;margin-top:6px">${hsLine(schools[st.school].short)}</div>
                <div class="muted" style="font-size:14px;margin-top:4px">${esc(coursesLine(st.state, schools[st.school].id))}</div></div>
            </div>
            <div><span class="label">Talent</span><div class="plan-grid">${Object.entries(TALENT).map(([k, t]) => `<button class="plan ${st.talent === k ? 'on' : ''}" data-talent="${k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>
            ${isGrp(st.grp) ? typesHtml(st, st.grp) : `<div><span class="label">Type of runner</span><div class="plan-grid">${Object.entries(ARCHETYPES).map(([k, t]) => `<button class="plan ${st.archetype === k ? 'on' : ''}" data-arch="${k}"><b>${t.label}</b><span>${t.sub}</span></button>`).join('')}</div></div>
            <div><span class="label">Racing style</span><div class="chips" data-k="tactic">${Object.entries(TACTICS).map(([k, t]) => `<button class="chip ${st.tactic === k ? 'on' : ''}" data-v="${k}" title="${esc(t.tip)}">${t.label}</button>`).join('')}</div></div>`}
          </div>
          <div style="display:grid;gap:16px;position:sticky;top:16px">
            <div style="overflow:hidden;height:300px;position:relative"><canvas id="c-prev" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
              <div style="position:absolute;left:16px;bottom:12px;color:#fff"><div style="font:800 30px/1 var(--cond)" id="c-pname">${esc(st.first)} ${esc(st.last)}</div><div style="opacity:.8">${esc(schools[st.school].name)}, Class of ${new Date().getFullYear() + 4}</div></div></div>
            <div style="display:grid;gap:10px">
              <div><span class="label">Skin</span><div class="chips">${SKINS.map((c) => `<button class="chip ${st.look.skin === c ? 'on' : ''}" data-skin="${c}" aria-label="Skin tone" style="width:40px;padding:0;background:${c};border-color:${st.look.skin === c ? 'var(--ink)' : 'transparent'}"></button>`).join('')}</div></div>
              <div><span class="label">Hair</span><div class="chips">${HAIRS.map((c) => `<button class="chip" data-hair="${c}" aria-label="Hair color" style="width:40px;padding:0;background:${c};border-color:${st.look.hair === c ? 'var(--flag)' : 'transparent'};border-width:3px"></button>`).join('')}</div></div>
              <div class="chips">${STYLES[st.sex].map((h) => `<button class="chip ${st.look.hairStyle === h ? 'on' : ''}" data-style="${h}">${STYLE_LABEL[h]}</button>`).join('')}</div>
            </div>
            <div class="panel"><h3 style="font-size:20px">Typical starting ratings</h3><div class="ratings">${ratingsOf(st, T.lvl, est).map(([l, v]) => `<div class="rating"><span>${l}</span><span class="bar"><i style="width:${clamp(v, 0, 99)}%"></i></span><span class="v">${Math.round(v)}</span></div>`).join('')}</div>
              <p class="muted" style="font-size:14px;margin:10px 0 0">Ceiling: ${T.pot[0]}–${T.pot[1]}${isGrp(st.grp) ? '' : ' endurance'}.</p></div>
            <button class="btn go" id="c-go" style="font-size:22px;min-height:54px">Start freshman year</button>
          </div>
        </div>
      </div></div>`;
}

/**
 * The new career form. `start`: what to do with the new career (the hub); `back`: where its back button goes.
 * @param {App} app @param {(c: import('./screenTypes.js').Career) => void} start @param {() => void} [back]
 */
export function createCareer(app, start, back) {
  /** @type {Choice} */
  const st = { grp: 'dist', type: '', evs: [], ...(loadLeagues().list.length ? runnerName() : { first: 'Jordan', last: 'Reyes' }), sex: 'M', state: 'PA', school: 0, archetype: 'balanced', talent: 'prospect', tactic: 'pack', look: { skin: '#d19a6e', hair: '#2e211a', hairStyle: 'short', height: 1.78, shoe: '#ff5a36', sock: '#ffffff', gait: 1, arm: 1 } };
  const teamOf = () => { const t = schoolsIn(st.state)[st.school]; return { id: 'preview' + t.short, name: t.name, short: t.short, colors: t.colors, kitStyle: /** @type {const} */ ('sash') }; };
  const render = () => {
    app.page(createHtml(st, back ? 'Saved careers' : 'Menu'), 'career-create');
    animateRunner(/** @type {HTMLCanvasElement} */ ($('#c-prev')), () => ({ look: st.look }), teamOf);
  };
  render();
  const val = (/** @type {string} */ id) => /** @type {HTMLInputElement | null} */ ($opt(id))?.value ?? '';
  const sync = () => { st.first = val('#c-first').trim() || st.first; st.last = val('#c-last').trim() || st.last; };
  const page = $('#scr-page');
  page.onchange = (e) => {
    const t = /** @type {HTMLSelectElement} */ (e.target);
    if (t.id === 'c-school') { sync(); st.school = Number(t.value); render(); }
    if (t.id === 'c-state' && regionOfState(t.value)) { sync(); st.state = t.value; st.school = 0; render(); }
  };
  page.oninput = (e) => {
    const id = /** @type {HTMLElement} */ (e.target).id;
    if (id === 'c-first' || id === 'c-last') $('#c-pname').textContent = `${val('#c-first')} ${val('#c-last')}`;
  };
  page.onclick = (e) => {
    const b = hit(e); if (!b) return;
    if (b.dataset.nav === 'home') { if (back) back(); else app.home(); return; }
    sync();
    if (b.id === 'c-go') { const s = schoolsIn(st.state)[st.school]; const nc = K.newCareer({ ...st, region: s.region, school: [s.name, s.short, ...s.colors], schoolId: s.id }); start(isGrp(st.grp) ? begin(nc, { grp: st.grp, type: st.type, events: st.evs }) : nc); return; }
    if (choose(st, b)) render();
  };
}

/** Take a choice from a button; true when there was one. @param {Choice} st @param {HTMLElement} b */
function choose(st, b) {
  const grp = /** @type {HTMLElement | null} */ (b.closest('[data-k]')), d = b.dataset;
  if (grp && d.v) {
    const k = grp.dataset.k;
    Object.assign(st, { [String(k)]: d.v });
    if (k === 'sex') { st.look.hairStyle = STYLES[st.sex][0]; st.look.height = st.sex === 'F' ? 1.66 : 1.78; if (isGrp(st.grp)) st.evs = [groupEvents(st.grp, 'hs', st.sex, st.state)[0]]; }
    return true;
  }
  if (d.talent) { if (Object.hasOwn(K.TALENT, d.talent)) st.talent = /** @type {K.Talent} */ (d.talent); }
  else if (d.arch) { if (Object.hasOwn(K.ARCHETYPES, d.arch)) st.archetype = /** @type {K.Archetype} */ (d.arch); }
  else if (d.grp) { st.grp = isGrp(d.grp) ? d.grp : 'dist'; if (isGrp(st.grp)) { st.type = Object.keys(TYPES[st.grp])[0]; st.evs = [groupEvents(st.grp, 'hs', st.sex, st.state)[0]]; } }
  else if (d.tftype) st.type = d.tftype;
  else if (d.tfev) st.evs = [Number(d.tfev)];
  else if (d.skin) st.look.skin = d.skin;
  else if (d.hair) st.look.hair = d.hair;
  else if (d.style) st.look.hairStyle = d.style;
  else return false;
  return true;
}
