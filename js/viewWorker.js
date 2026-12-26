// The race drawn off the page's thread, from behind or from the side (?viewworker=0: on it, as where this can't run): by the same scene.js as on the page, on
// the page's own canvas handed over. The race stays on the page, which sends each picture's places (render/viewPack.js) and
// gets the array back once it is drawn (ui/viewHand.js).

import { loadFonts, standIn } from './render/standIn.js';

/** @typedef {import('./render/scene.js').Scene} Scene */
/** @typedef {import('./render/viewPack.js').Picture} Picture */

/** @type {Promise<any[]>} */ let code;
/** @type {typeof import('./render/viewPack.js')} */ let P;
/** @type {typeof import('./render/viewOpts.js').VIEW} */ let look;
/** @type {Scene} */ let scene;
/** @type {Scene['race']} */ let race;
/** the height of the bar below the picture while it gets ready */ let bar = 0;
/** from behind, the ground in 3D (but a track's, drawn on the canvas everywhere), or it isn't drawn here (viewPack.js drawable): the page is told, and draws */
const inDepth = () => { if (scene.view !== 'chase' || race.course.track) return; const g = scene.chase?.glv; if (!g || g.lost) throw new Error('no WebGL 2 here'); };
const post = (/** @type {object} */ m, /** @type {Transferable[]} */ transfer = []) => globalThis.postMessage(m, { transfer });
/** @param {HTMLCanvasElement} cv @param {number} W @param {number} H a canvas on no page has no size on one */
const sized = (cv, W, H) => {
  Object.defineProperty(cv, 'clientWidth', { configurable: true, value: W }); Object.defineProperty(cv, 'clientHeight', { configurable: true, value: H });
};

/** pictures the page is making small @type {Map<string, (im: ImageBitmap | null) => void>} */ const asked = new Map();

/** @type {Record<string, (m: any) => unknown>} */
const DO = {
  /** the drawing's code and fonts, whether for a race or for one to come @param {{ page: import('./render/standIn.js').PageFacts }} m */
  open(m) {
    standIn(m.page, (url) => new Promise((r) => { asked.set(url, r); post({ k: 'shrink', url }); }));
    code = Promise.all([import('./render/scene.js'), import('./render/viewPack.js'), import('./render/viewOpts.js'), import('./ui/warmPump.js'),
      import('./render/ahead.js'), import('./render/lidar.js'), loadFonts(m.page)]);
  },
  /** a race to come: its ground and its pictures begun, as the page does for one it draws itself (ahead.js)
   * @param {{ course: any, D: number, n: number }} m */
  async ahead({ course, D, n }) {
    const [{ preloadChase }, , , , { aheadOf }, { loadLidar }] = await code;
    if (scene) return;
    loadLidar(course.id); preloadChase(); aheadOf(course, D, n);
  },
  /** @param {{ kept: Record<string, string | null>, win: number[], dpr: number, cv: HTMLCanvasElement, W: number, H: number, q: Picture,
   *   view: 'side' | 'chase', clouds: ImageData | null }} m */
  async start(m) {
    const [{ Scene }, pk, { VIEW }, { WarmPump }, { stopAhead }] = await code;
    P = pk; look = VIEW;
    stopAhead();
    for (const [k, v] of Object.entries(m.kept)) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    Object.assign(globalThis, { devicePixelRatio: m.dpr, innerWidth: m.win[0], innerHeight: m.win[1] });
    sized(m.cv, m.W, m.H);
    // (it makes the other view's pieces before the gun as the page would: their colors are kept from the palette, and the ground shows it)
    scene = new Scene(m.cv, { hardClip: true, clouds: m.clouds });
    scene.view = m.view;
    scene.insetBottom = bar;
    race = P.raceFrom(m.q);
    scene.setRace(race);
    const pump = new WarmPump();
    // (looked at now and then as well: what waits on the GPU has no answer to wake it)
    const go = () => { if (!pump.on(() => scene.warmUp()) || !pump.done) { setTimeout(go, 16); return; } inDepth(); post({ k: 'warm', shape: localStorage.getItem('harrier.shape') }); };
    go();
  },
  /** the bar below the picture, before the first (each picture says it after that: viewPack.js) @param {{ b: number }} m */
  bar(m) { bar = m.b; if (scene) scene.insetBottom = bar; },
  /** @param {{ url: string, im: ImageBitmap | null }} m */
  small(m) { asked.get(m.url)?.(m.im); asked.delete(m.url); },
  /** what is seldom changed @param {{ rival: number, team: string | null, labels: string, zoom: number | null, ghost: Scene['ghost'] }} m */
  set(m) {
    scene.rival = race.runners[m.rival] ?? null; scene.highlightTeam = m.team; scene.labels = m.labels; scene.ghost = m.ghost;
    if (m.zoom !== null) scene.zoom = m.zoom;
  },
  /** what lies over the picture @param {{ covers: number[][] }} m */
  over(m) { scene.covers = m.covers; },
  /** @param {{ W: number, H: number, dpr: number, clouds: ImageData | null }} m */
  size(m) { scene.opts.clouds = m.clouds; globalThis.devicePixelRatio = m.dpr; sized(scene.cv, m.W, m.H); scene.resize(); },
  /** @param {{ A: Float64Array<ArrayBuffer> }} m */
  draw({ A }) {
    const v = P.unpack(A, race, scene, look);
    if (v !== scene.viewNext) scene.turnTo(v); // (the one on show goes on till the other is ready)
    try { inDepth(); scene.frame(A[1]); } finally { post({ k: 'drawn', A }, [A.buffer]); }
  },
};
globalThis.onmessage = async (/** @type {MessageEvent} */ e) => {
  try { await DO[e.data.k](e.data); } catch (err) { post({ k: 'err', in: e.data.k, err: String(/** @type {any} */ (err)?.stack ?? err) }); }
};
