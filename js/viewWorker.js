// The race drawn off the page's thread, from behind or from the side (?viewworker=0: on it, as where this can't run): by the same scene.js as on the page, on
// the page's own canvas handed over. The race stays on the page, which sends each picture's places (render/viewPack.js) and
// gets the array back once it is drawn (ui/viewHand.js).

import { loadFonts, standIn } from './render/standIn.js';
import { leavesSoon } from './render/leafFile.js';

/** @typedef {import('./render/scene.js').Scene} Scene */
/** @typedef {import('./render/viewPack.js').Picture} Picture */

/** @type {Promise<any[]>} */ let code;
/** @type {typeof import('./render/viewPack.js')} */ let P;
/** @type {typeof import('./render/viewOpts.js').VIEW} */ let look;
/** @type {Scene} */ let scene;
/** a split screen's, one a player: what is told is for one of them (i) @type {Scene[] | null} */ let views = null;
/** what they share (scene.js opts) */ const shared = { tick: 0 };
/** @type {Scene['race']} */ let race;
/** the height of the bar below the picture while it gets ready */ let bar = 0;
/** made before its race, or that one begun: whose its pictures are (bakeCache.js) */ let early = false;
/** its last race's scene kept as it was (Scene.rest); not (left before it was all made): the next is made afresh */ let rested = false;
/** its award ceremony is all made */ let stagedAll = false;
/** @type {import('./ui/warmPump.js').WarmPump | null} */ let pump = null;
/** from behind, the ground in 3D (but a track's, drawn on the canvas everywhere), or it isn't drawn here (viewPack.js drawable): the page is told, and draws */
const inDepth = (s = scene) => { if (s.view !== 'chase' || race.course.track) return; const g = s.chase?.glv; if (!g || g.lost) throw new Error('no WebGL 2 here'); };
const post = (/** @type {object} */ m, /** @type {Transferable[]} */ transfer = []) => globalThis.postMessage(m, { transfer });
/** @param {HTMLCanvasElement} cv @param {number} W @param {number} H a canvas on no page has no size on one */
const sized = (cv, W, H) => {
  Object.defineProperty(cv, 'clientWidth', { configurable: true, value: W }); Object.defineProperty(cv, 'clientHeight', { configurable: true, value: H });
};

/** pictures the page is making small @type {Map<string, (im: ImageBitmap | null) => void>} */ const asked = new Map();

/** made ready, all of it or as far as it is wanted yet: the page is told, with the number it asked with @param {number} n */
async function ready(n) {
  const [, , , { WarmPump }, , , , { lookedAt }] = await code;
  pump?.off();
  const p = (pump = new WarmPump()), step = () => (early ? lookedAt(scene.course.id, () => scene.warmUp()) : (views ?? [scene]).every((s) => s.warmUp()));
  // (looked at now and then as well: what waits on the GPU has no answer to wake it)
  const go = () => {
    if (p !== pump) return;
    if (!p.on(step) || !p.done) { setTimeout(go, 16); return; }
    if (!scene.landOnly) for (const s of views ?? [scene]) inDepth(s);
    post({ k: 'warm', n, shape: localStorage.getItem('harrier.shape') });
  };
  go();
}
/** the player's own courses sent with their races, by id @type {Map<string, any>} */ const OWNS = new Map();
/** one known here by its id too: its land is made here (render/ownLand.js) @param {any} c */
async function own(c) {
  if (!c?.own) return;
  const [{ OWN }, { known }] = await Promise.all([import('./data/courses.js'), import('./game/ownCourse.js')]);
  known(c); OWNS.set(c.id, c); OWN.get = (id) => OWNS.get(id);
}
const settle = (/** @type {Record<string, string | null>} */ kept) => { for (const [k, v] of Object.entries(kept)) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); };

/** what the page asks, one after another (some wait for code) @type {Record<string, (m: any) => unknown>} */
const DO = {
  /** the drawing's code and fonts, whether for a race or for one to come @param {{ page: import('./render/standIn.js').PageFacts }} m */
  open(m) {
    standIn(m.page, (url) => new Promise((r) => { asked.set(url, r); post({ k: 'shrink', url }); }));
    void leavesSoon();
    code = Promise.all([import('./render/scene.js'), import('./render/viewPack.js'), import('./render/viewOpts.js'), import('./ui/warmPump.js'),
      import('./render/ahead.js'), import('./render/lidar.js'), loadFonts(m.page), import('./render/bakeCache.js'), import('./render/buildPool.js'), import('./render/planted.js')]);
  },
  /** a race to come: its ground and its pictures begun, as the page does for one it draws itself (ahead.js)
   * @param {{ course: any, D: number, n: number, hour: import('./data/hours.js').Hour, wx?: import('./data/climate.js').WxKind | null }} m */
  async ahead({ course, D, n, hour, wx }) {
    const [{ preloadChase }, , , , { aheadOf }, { loadLidar }] = await code;
    await own(course);
    if (scene) return;
    loadLidar(course.id); preloadChase(); aheadOf(course, D, n, hour, wx);
  },
  /** what any race over a course needs @param {{ id: string }} m */
  async load({ id }) {
    const [{ preloadChase }, , , , , { loadLidar }, , , { warmWorkers }] = await code;
    loadLidar(id); preloadChase(); warmWorkers();
  },
  /** @param {{ n: number, bar: number, early: boolean, land: boolean, view: Scene['view'], eyes: boolean, clouds: ImageData | null, kept: Record<string, string | null>, win: number[], dpr: number, cv: HTMLCanvasElement,
   *   W: number, H: number, q: Picture }} m */
  async start(m) {
    const [{ Scene }, pk, { VIEW }, , { stopAhead }, , , { dropBaked, lookedAt }] = await code;
    P = pk; look = VIEW;
    await own(m.q.course);
    stopAhead(); settle(m.kept);
    early = m.early; bar = m.bar || bar;
    if (early) dropBaked(m.q.course.id);
    Object.assign(globalThis, { devicePixelRatio: m.dpr, innerWidth: m.win[0], innerHeight: m.win[1] });
    sized(m.cv, m.W, m.H);
    // (it makes the other view's pieces before the gun as the page would: their colors are kept from the palette, and the ground shows it)
    scene = new Scene(m.cv, { hardClip: true, clouds: m.clouds });
    scene.view = m.view; scene.eyes = m.eyes;
    scene.insetBottom = bar; scene.landOnly = m.land;
    race = P.raceFrom(m.q);
    if (early) lookedAt(race.course.id, () => scene.setRace(race)); else scene.setRace(race);
    await ready(m.n);
  },
  /** a split screen's race @param {{ kept: Record<string, string | null>, win: number[], dpr: number, q: Picture,
   *   views: { cv: HTMLCanvasElement, W: number, H: number, bar: number, view: Scene['view'], eyes: boolean, art: number, clouds: ImageData | null, res?: number, reach?: number, near?: number }[] }} m */
  async split(m) {
    const [{ Scene }, pk, { VIEW }] = await code;
    P = pk; look = VIEW; settle(m.kept);
    await own(m.q.course);
    Object.assign(globalThis, { devicePixelRatio: m.dpr, innerWidth: m.win[0], innerHeight: m.win[1] });
    race = P.raceFrom(m.q);
    views = m.views.map(({ cv, W, H, bar: b, view, eyes, art, clouds, ...o }) => {
      sized(cv, W, H);
      const s = /** @type {Scene} */ (new Scene(cv, { ...o, hardClip: true, clouds, shared, artW: () => art }));
      s.view = view; s.eyes = eyes; s.insetBottom = b; s.setRace(race);
      return s;
    });
    scene = views[0];
    await ready(1);
  },
  /** a picture of each @param {{ A: Float64Array<ArrayBuffer>[] }} m */
  draws({ A }) {
    shared.tick++;
    try {
      views?.forEach((s, i) => {
        const v = P.unpack(A[i], race, s, look);
        if (v !== s.viewNext) s.turnTo(v);
        s.frame(A[i][1]); inDepth(s); // (turned to the one from behind, its ground is made as it is drawn)
      });
    } finally { post({ k: 'drawn', A }, A.map((a) => a.buffer)); }
  },
  /** another race in its place, over the land the last was: the same to look at, or (again) the next after that one is over
   * @param {{ n: number, again: boolean, kept: Record<string, string | null>, q: Picture }} m */
  async race(m) {
    const [{ Scene }] = await code;
    settle(m.kept);
    scene.staged = null;
    race = P.raceFrom({ ...m.q, course: race.course, plan: race.plan });
    if (!m.again) scene.swapRace(race);
    else if (rested) scene.again(race);
    else {
      const { cv, insetBottom } = scene;
      scene.dispose(); scene = new Scene(cv, { hardClip: true });
      scene.view = 'chase'; scene.insetBottom = insetBottom; scene.setRace(race);
    }
    return ready(m.n);
  },
  /** its race is on @param {{ n: number, W: number, H: number, dpr: number, view: Scene['view'], eyes: boolean, clouds: ImageData | null }} m */
  async on(m) {
    const [, , , , { stopAhead }, , , { raced }] = await code;
    stopAhead(); early = false; scene.landOnly = false; raced(race.course.id);
    scene.view = m.view; scene.eyes = m.eyes; scene.opts.clouds = m.clouds;
    if (scene.W !== m.W || scene.H !== m.H || devicePixelRatio !== m.dpr) DO.size(m);
    return ready(m.n);
  },
  /** its race is over */
  rest() {
    pump?.off(); pump = null;
    rested = scene.canRest();
    if (rested) scene.rest();
  },
  /** its race over, the award ceremony put in its scene and made ready: the course is there already (ui/ceremony.js)
   * @param {{ C: any, name: string, yours: import('./game/ceremony.js').Yours, colors: string[] | null, still: boolean, W: number, H: number, dpr: number }} m */
  async stage(m) {
    const { Stage, unsent } = await import('./render/ceremony.js');
    if (!rested) throw new Error('no scene to stage it in');
    const st = (scene.staged = new Stage(scene, unsent(m.C, race.runners), m.name, m.yours, m.colors)); st.still = m.still;
    scene.insetBottom = 0;
    if (scene.W !== m.W || scene.H !== m.H || devicePixelRatio !== m.dpr) DO.size(m);
    stagedAll = false;
    const go = () => {
      if (scene?.staged !== st) return;
      try {
        if (!scene.warmUp() || !st.ahead(12, 0)) { setTimeout(go, 0); return; }
        inDepth(); scene.frame(0); stagedAll = true; post({ k: 'staged' });
      } catch (err) { stagedAll = true; post({ k: 'err', in: 'stage', err: String(err) }); }
    };
    go();
  },
  /** a picture of it, at a call @param {{ i: number, dt: number }} m */
  award({ i, dt }) {
    const st = scene.staged; if (!st) return;
    if (i !== st.now) st.show(i);
    try { scene.frame(dt); st.ahead(4); } finally { post({ k: 'awarded' }); }
  },
  /** the one kept with the season @param {{ i: number }} m */
  async photo({ i }) {
    const st = scene.staged; if (!st) return;
    const { blobOf } = await import('./render/ceremony.js'), c = st.photo(i);
    scene.frame(0);
    post({ k: 'photo', blob: await blobOf(c) });
  },
  /** the finish of its race for a shared result: a picture of its size, sent back (ui/finishPic.js). Its race over and its scene kept, it is left as
   * it was; else the scene was made for this alone @param {{ A: Float64Array<ArrayBuffer>, i: number, W: number, H: number, bar: number }} m */
  async shot({ A, i, W, H, bar: b }) {
    const { shootFinish } = await import('./render/finishShot.js'), wait = () => new Promise((r) => { setTimeout(r, 8); });
    while (scene.staged && !stagedAll) await wait(); // (the ceremony on its way is made first)
    const st = scene.staged, was = { W: scene.W, H: scene.H, dpr: devicePixelRatio, clouds: scene.opts.clouds ?? null }, again = rested;
    try {
      scene.staged = null;
      DO.size({ W, H, dpr: 1, clouds: null }); scene.insetBottom = b;
      P.unpack(A, race, scene, look);
      while (!scene.warmUp()) await wait();
      const arch = shootFinish(scene, race.runners[i], b); inDepth();
      const im = await globalThis.createImageBitmap(scene.cv);
      post({ k: 'shot', im, arch }, [im]);
    } finally {
      if (again) { if (!st) scene.rest(); scene.insetBottom = st ? 0 : bar; DO.size(was); }
      scene.staged = st;
    }
  },
  /** it is over: the scene as its race left it */
  unstage() { scene.staged = null; scene.insetBottom = bar; scene.rest(); },
  /** let go of, another to be begun */
  async drop() {
    const [, , , , { stopAhead }, , , { dropBaked }, { cutWork, dropEarly }, { dropPlanted }] = await code;
    pump?.off(); pump = null;
    scene?.dispose(); cutWork(); stopAhead(); dropEarly(); dropPlanted(); dropBaked('');
    /** @type {any} */ (scene) = null; bar = 0;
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
  /** @param {{ W: number, H: number, dpr: number, clouds: ImageData | null, art?: number }} m */
  size(m) { scene.opts.clouds = m.clouds; if (m.art) { const { art } = m; scene.opts.artW = () => art; } globalThis.devicePixelRatio = m.dpr; sized(scene.cv, m.W, m.H); scene.resize(); },
  /** @param {{ A: Float64Array<ArrayBuffer> }} m */
  draw({ A }) {
    const v = P.unpack(A, race, scene, look);
    if (v !== scene.viewNext) scene.turnTo(v); // (the one on show goes on till the other is ready)
    try { inDepth(); scene.frame(A[1]); } finally { post({ k: 'drawn', A }, [A.buffer]); }
  },
};
/** @type {Promise<unknown>} */ let last = Promise.resolve();
const act = async (/** @type {any} */ m) => {
  if (views && m.i !== undefined) scene = views[m.i];
  try { await DO[m.k](m); } catch (err) { post({ k: 'err', in: m.k, err: String(/** @type {any} */ (err)?.stack ?? err) }); }
};
globalThis.onmessage = (/** @type {MessageEvent} */ { data: m }) => {
  // (a picture made small is waited for by what is under way)
  if (m.k === 'small' || m.k === 'open') void act(m); else last = last.then(() => act(m));
};
