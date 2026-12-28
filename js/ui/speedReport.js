// The speed report (the pause sheet's settings, beside the FPS counter): the last ten seconds of the race as plain text, for
// the player to copy and paste to whoever is making the game faster. Nothing is sent anywhere.
import { VIEW, viewOf } from '../render/viewOpts.js';
import { COPY_TEST } from '../render/copyTest.js';
import { ONE_GL } from '../render/oneGL.js';
import { crewSize } from '../render/spriteCrew.js';
import { FAR, FREEZE } from './speedLog.js';

/** @typedef {import('./speedLog.js').SpeedLog} SpeedLog */
/** what the report says before the frames @typedef {[string, string][]} Facts */

/** @param {number[]} v @param {number} p */
const at = (v, p) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
/** @param {number} x @param {number} [d] */
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-');
/** @param {number} t */
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** the facts and the frames, as text @param {Facts} facts @param {SpeedLog} L */
export function reportText(facts, L) {
  const R = L.rows(), out = ['Harrier speed report', ...facts.map(([k, v]) => `${k}: ${v}`), ''];
  if (!R.length) return [...out, 'No frames yet: run some of the race, then pause and copy this again.'].join('\n');
  const page = (/** @type {number} */ k) => L.sim[k] + L.draw[k] + L.hud[k], rest = (/** @type {number} */ k) => Math.max(0, L.gap[k] - page(k));
  const gaps = R.map((k) => L.gap[k]), over = (/** @type {number} */ ms) => gaps.filter((g) => g > ms).length;
  const total = gaps.reduce((a, b) => a + b, 0);
  out.push(`Last ${R.length} frames, ${f(total / 1000)} s: ${f((1000 * R.length) / total)} frames a second. Over 20 ms: ${over(20)}, over 34: ${over(34)}, over 50: ${over(50)}, over 100: ${over(100)}.`,
    '',
    `${'ms a frame'.padEnd(20)}${['p50', 'p95', 'p99', 'max'].map((x) => x.padStart(7)).join('')}`);
  /** @param {string} name @param {(k: number) => number} of */
  const line = (name, of) => {
    const v = R.map(of).filter((x) => !Number.isNaN(x));
    out.push(name.padEnd(20) + (v.length ? [0.5, 0.95, 0.99, 1].map((p) => f(at(v, p)).padStart(7)).join('') : '  not timed'));
  };
  line('frame gap', (k) => L.gap[k]); line('page, all', page); line('  race', (k) => L.sim[k]); line('  drawing', (k) => L.draw[k]);
  line('    sprites made', (k) => L.madeMs[k]); line('  HUD and sound', (k) => L.hud[k]); line('everything else', rest);
  line('GPU, 3D picture', (k) => L.gpu3[k]); line('GPU, palette', (k) => L.gpuP[k]);
  out.push('(everything else: the gap less the page: waiting for the screen, GPU, copies, the browser)', '', 'a frame'.padEnd(20) + ['p50', 'p95', 'p99', 'max'].map((x) => x.padStart(7)).join(''));
  /** @type {Map<string, number>} */ const ways = new Map();
  for (const k of R) if (L.way[k]) ways.set(L.way[k], (ways.get(L.way[k]) ?? 0) + 1);
  line('sprites made late', (k) => L.made[k]); line('people drawn', (k) => L.people[k]); line('copies from 3D', (k) => L.copies[k]); line('flushes', (k) => L.flushes[k]);
  if (ways.size) {
    const one = ways.get('one') ?? 0, why = [...ways].filter(([w]) => w !== 'one').sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w} ${n}`);
    out.push('', `In one WebGL context: ${one} of ${R.length} frames${why.length ? `. The usual way: ${why.join(', ')}` : ''}. (Its palette pass is in the 3D picture's GPU time.)`);
  }
  // --- the whole race's freezes, however long ago
  out.push('', `Frames over ${FREEZE} ms, and ${FAR} times the usual one, in the whole race: ${L.freezeN}${L.freezeN > L.freezes.length ? ` (the first ${L.freezes.length} here)` : ''}`);
  for (const z of L.freezes) {
    const bits = [`usual ${f(z.usual)}`, `race ${f(z.sim)}`, `drawing ${f(z.draw)}`, `HUD ${f(z.hud)}`, `else ${f(Math.max(0, z.gap - z.sim - z.draw - z.hud))}`, `${z.made} sprites made (${f(z.madeMs)} ms)`];
    bits.push(z.size === z.was ? `picture ${z.size}` : `picture ${z.was} became ${z.size}`);
    if (z.gc) bits.push('garbage collection likely' + (z.drop > 1 ? ` (heap down ${f(z.drop)} MB)` : ''));
    if (z.what) bits.push(`the browser: ${z.what}`);
    out.push(`${f(z.gap)}  at ${clock(z.clock)}, ${Math.round(z.dist)} m, ${z.speed}x: ${bits.join(', ')}`);
  }
  // --- the slowest
  out.push('', 'The 10 slowest frames (ms):');
  const end = L.at[R[R.length - 1]];
  for (const k of [...R].sort((a, b) => L.gap[b] - L.gap[a]).slice(0, 10)) {
    const bits = [`race ${f(L.sim[k])}`, `drawing ${f(L.draw[k])}`, `HUD ${f(L.hud[k])}`, `else ${f(rest(k))}`];
    if (!Number.isNaN(L.gpu3[k])) bits.push(`GPU ${f(L.gpu3[k])}`);
    if (!Number.isNaN(L.gpuP[k])) bits.push(`palette ${f(L.gpuP[k])}`);
    const notes = [`${L.made[k]} sprites made (${f(L.madeMs[k])} ms)`, `${L.copies[k]} copies`, `${L.flushes[k]} flushes`, `${L.people[k]} people`];
    if (L.way[k]) notes.push(L.way[k] === 'one' ? 'one context' : `usual way (${L.way[k]})`);
    if (L.gc[k] || L.drop[k] > 1) notes.push('garbage collection likely' + (L.drop[k] > 1 ? ` (heap down ${f(L.drop[k])} MB)` : ''));
    const a = L.at[k], b = a + L.gap[k];
    for (let i = 0; i < Math.min(L.loafN, L.loafAt.length); i++) if (2 * (Math.min(b, L.loafAt[i] + L.loafMs[i]) - Math.max(a, L.loafAt[i])) > L.loafMs[i]) notes.push(`long frame ${Math.round(L.loafMs[i])} ms (styles and layout ${Math.round(L.loafStyle[i])}${L.loafWhat[i] ? `; ${L.loafWhat[i]}` : ''})`);
    out.push(`${f(L.gap[k])}  at ${clock(L.clock[k])}, ${Math.round(L.dist[k])} m, ${L.speed[k]}x, ${f((end - a) / 1000)} s before the end: ${bits.join(', ')}`, `      ${notes.join(', ')}`);
  }
  // --- what the browser says itself
  const from = L.at[R[0]], heard = L.obs.length;
  const long = Array.from({ length: Math.min(L.longN, L.longAt.length) }, (_, i) => i).filter((i) => L.longAt[i] >= from);
  out.push('', heard ? `Long tasks (over 50 ms) in that time: ${long.length}${long.length ? `, ${long.sort((a, b) => L.longMs[b] - L.longMs[a]).slice(0, 8).map((i) => Math.round(L.longMs[i])).join(', ')} ms` : ''}` : 'Long tasks: this browser does not report them',
    `Garbage collections noticed, small ones too: ${L.reg || L.heapMoves ? R.filter((k) => L.gc[k] || L.drop[k] > 1).length : 'this browser does not say'}${L.hasHeap ? `. Heap ${f(L.heap / 1048576, 0)} MB${L.heapMoves > 2 ? '' : ' (this browser gives it only roughly, so falls are not seen)'}` : ''}`);
  return out.join('\n');
}

/** the finest step of the page's clock, in ms: some browsers give whole ones only, and small times then mean little */
function clockStep() {
  let best = Infinity, t = performance.now();
  for (const t0 = t; t - t0 < 6;) { const u = performance.now(); if (u > t) best = Math.min(best, u - t); t = u; }
  return best;
}

/** @param {any} gl */
function rendererOf(gl) {
  if (!gl) return 'none in use';
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/**
 * The device, the page and the race. @param {import('./raceScreen.js').RaceView} v
 * @returns {Facts}
 */
export function factsOf(v) {
  const { race, scene, state } = v, n = /** @type {any} */ (navigator), u = n.userAgentData, scenes = v.scenes();
  const s0 = scenes[0] ?? scene, g = s0.chase?.glv, off = /** @type {any} */ (globalThis);
  const views = scenes.map((s) => ({ chase: 'behind', side: 'side', eyes: 'first person' })[viewOf(s)]).join(', ');
  let soft = s0.view === 'chase' ? 'no 3D picture (WebGL 2 missing or lost)' : 'no 3D picture in this view';
  if (g) soft = g.softGL ? 'ON for the 3D picture' : 'off';
  return [
    ['Browser', String(n.userAgent)],
    ['System', [u ? `${u.platform}${u.mobile ? ', mobile' : ''}` : n.platform, n.hardwareConcurrency && `${n.hardwareConcurrency} cores`, n.deviceMemory && `${n.deviceMemory} GB or more`].filter(Boolean).join(', ')],
    ['Screen', `${off.screen?.width}x${off.screen?.height}, page ${off.innerWidth}x${off.innerHeight}, pixel ratio ${off.devicePixelRatio}`],
    ['Refreshes', v.pacer.text()],
    ['Canvas', scenes.map((s) => `${s.cv.width}x${s.cv.height}, art ${s.art?.width ?? '-'}x${s.art?.height ?? '-'}, fine ${s.fine}`).join('; ')],
    ['WebGL', rendererOf(g?.gl ?? s0.gq?.gl)],
    ['Software path', `${soft}; palette pass on the ${s0.gq ? 'GPU' : 'processor'}`],
    ['Clock step', `${f(clockStep(), 3)} ms`],
    ['Race', `${race.course.name}, ${race.div.short}, ${race.runners.length} runners, ${v.mode}`],
    ['View', `${views}${scenes.length > 1 ? ' (split screen; GPU not timed)' : ''}, ${scene.style}`],
    ...(COPY_TEST ? [/** @type {[string, string]} */ (['TEST ON', COPY_TEST === 'one' ? 'one copy fewer (copytest=one): no grass tufts or tree shadows' : 'no grass tufts or tree shadows (copytest=plain)'])] : []),
    ['One WebGL context (?onegl=1)', ONE_GL ? 'ON' : 'off'],
    ['Sprite workers (?twocrew=1)', String(crewSize())],
    ['Speed', `${state.speed}x`],
    ['Behind view', `runners in front ${VIEW.see ? 'see-through' : 'solid'}, camera ${VIEW.high ? 'high' : 'normal'}`],
    ['FPS counter', v.showFps ? 'on' : 'off (GPU times need it on)'],
  ];
}

/** the settings' line (the pause sheet) */
export const speedPicker = () => '<div class="assist speed-rep"><span class="lbl">Speed report</span><button class="chip" data-speedrep="1" title="Copy the last 600 frames, and every freeze of the race, as text">Copy<small>Last 600 frames and every freeze, as text. Not sent anywhere</small></button></div>';

/** Copied, or else shown to be selected. @param {HTMLElement} b the button @param {string} text */
export async function copyReport(b, text) {
  const row = /** @type {HTMLElement} */ (b.closest('.speed-rep')), say = /** @type {HTMLElement} */ (b.querySelector('small'));
  try { await navigator.clipboard.writeText(text); say.textContent = 'Copied: paste it where you like'; return true; } catch { /* not allowed here: the old way, or by hand */ }
  let box = /** @type {HTMLTextAreaElement | null} */ (row.nextElementSibling?.matches('.speed-text') ? row.nextElementSibling : null);
  if (!box) { box = document.createElement('textarea'); box.className = 'speed-text'; box.readOnly = true; box.setAttribute('aria-label', 'Speed report'); row.after(box); }
  box.value = text; box.focus(); box.select(); box.scrollTo(0, 0);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* by hand, then */ }
  say.textContent = ok ? 'Copied: paste it where you like' : 'Could not copy: select the text below';
  return ok;
}
