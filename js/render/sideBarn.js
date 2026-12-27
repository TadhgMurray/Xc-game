// The barn at Hopkinton (barn.js) in the side view, its near wall and roof left off so the race shows. Painted once for a size in the picture's own
// pixels, everything from whole pixel to whole pixel, and put down on whole ones: drawn finer and then made that coarse, a board's edge fell on a
// pixel or between two, so its boards broke off and changed width.
import { clamp } from '../util.js';
import { sunClear } from './chaseRunner.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** its height at the eaves, the ridge and the loft, m, and how far past the way the posts, the stalls' fronts and the far wall stand */
const BARN = { eave: 4.9, ridge: 8.3, loft: 2.72, post: 0.8, stall: 1.95, wall: 4.6, near: -0.8 };
/** how many bays, from post to post */ const BAYS = 5;
/** how far along and how much nearer the sun's light comes for each meter down, there */ const SUN_A = 1.39, SUN_B = 0.47;
/** where it gets in at the near end: from u0 to u1 across from the far side and up to z, the door and the panes over it, and how bright */
const SUNNY = { u0: 4.5, u1: 8.4, z: 4.45, by: 0.42 };
/** how far out of its doors the ground is worn, m */ const WORN = 6;
/** the day on the floor by a door, in steps */ const DAY = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => `rgba(206,160,112,${(0.065 * n).toFixed(3)})`);
/** which of 16 steps of light a pixel is on the bright side of, so one goes into the next with no edge between them */
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// (dark, but not so dark that the palette makes them black: a black gap looks like a hole)
const SEAM = '#3a2a20', ROOF = ['#4b3829', '#503c2c', '#483527', '#4d3a2a'], WALL = ['#523d2b', '#574230', '#5f4833', '#543f2d'], SHADE = '#3b2b21';
const WOOD = { lit: '#7b5d3f', face: '#6a4c33', dark: '#4a3424' }, OLD = { lit: '#634932', face: '#543c29', dark: '#38281c' };
const STRAW = ['#a88a48', '#b99a55', '#c4a763', '#93773b'], TWINE = '#75592c', FLOOR = '#6f583d';

/** any number to one from 0 to 1 @param {number} i @param {number} k */
const rnd = (i, k) => { const v = Math.sin(i * 91.7 + k * 17.3 + 3.1) * 43758.5453; return v - Math.floor(v); };

/** What the pictures are of: px to a meter, meters of it, q px to a line, and in px down from the ridge where the far wall, the stalls' fronts and the far
 * posts meet the floor; way: down from the ridge to the race's near edge, at each px along @typedef {{ k: number, m: number, q: number, far: number, stall: number, post: number, near: number, way: number[] }} Size */

/** @param {Ctx} c @param {Size} S */
function pen(c, { k, q }) {
  const px = (/** @type {number} */ v) => Math.round(v * k);
  /** a box in whole pixels: from x, y, w wide and h high */
  const box = (/** @type {string} */ col, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  /** a timber, lit along its top or its left and dark along the other side */
  const timber = (/** @type {typeof WOOD} */ T, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => {
    box(T.face, x, y, w, h);
    if (w > h) { box(T.lit, x, y, w, q); box(T.dark, x, y + h - q, w, q); } else { box(T.lit, x, y, q, h); box(T.dark, x + w - q, y, q, h); }
  };
  /** one that leans, t px thick, a step at a time */
  // eslint-disable-next-line max-params -- a line's own
  const lean = (/** @type {string} */ col, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ t) => {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / q));
    for (let i = 0; i <= n; i++) box(col, x0 + Math.round(((x1 - x0) * i) / n / q) * q, y0 + Math.round(((y1 - y0) * i) / n / q) * q, t, q);
  };
  return { px, box, timber, lean };
}
/** where the posts stand, px, their left sides @param {Size} S @param {number} w */
const postsAt = ({ k, m }, w) => Array.from({ length: BAYS + 1 }, (_, i) => Math.round((0.45 + ((m - 0.9) * i) / BAYS) * k - w / 2));

/** The hay on the loft of a bay from x to x1, up from y: bales in whole rows, a heap, or both, no two bays the same
 * @param {Ctx} c @param {Size} S @param {number} bay @param {number} x @param {number} x1 @param {number} y */
// eslint-disable-next-line max-params -- where it lies
function hay(c, S, bay, x, x1, y) {
  const { px, box, lean } = pen(c, S), { q } = S, w = px(0.94), h = px(0.4);
  const bales = (/** @type {number} */ x0, /** @type {number[]} */ rows) => rows.forEach((n, r) => { // (a row one short stands half a bale in, on the two under each)
    for (let i = 0; i < n; i++) {
      const u = x0 + Math.round(((rows[0] - n) * w) / 2) + i * w, v = y - (r + 1) * h;
      box(STRAW[(r * 2 + i + bay) % 3], u, v, w, h); box(STRAW[2], u, v, w, q); box(TWINE, u, v + h - q, w, q); box(TWINE, u + w - q, v, q, h);
      for (const f of [0.28, 0.66]) box(STRAW[3], u + Math.round(w * f), v, q, h - q);
    }
  });
  const heap = (/** @type {number} */ x0, /** @type {number} */ x2, /** @type {number} */ up) => {
    for (let u = x0; u < x2; u += q) {
      const f = (u + q / 2 - x0) / (x2 - x0), t = Math.round((up * S.k * Math.max(0, Math.sin(Math.PI * f)) ** 0.7 + (rnd(u / q, bay + 40) - 0.5) * 2 * q) / q) * q;
      if (t < q) continue;
      box(STRAW[1], u, y - t, q, t); box(STRAW[2], u, y - t, q, q); box(STRAW[0], u, y - Math.round((t * 0.7) / q) * q, q, Math.round((t * 0.7) / q) * q); box(STRAW[3], u, y - Math.round((t * 0.3) / q) * q, q, Math.round((t * 0.3) / q) * q);
    }
    for (let i = 0; i < 26; i++) { // wisps on it
      const f = 0.12 + 0.76 * rnd(i, bay + 50), t = up * S.k * Math.sin(Math.PI * f) ** 0.7 * (0.1 + 0.75 * rnd(i, bay + 60)), u = x0 + Math.round(((x2 - x0) * f) / q) * q;
      box(i % 3 ? STRAW[2] : TWINE, u, y - Math.round(t / q) * q, q * (2 + (i & 1)), q);
    }
  };
  const mid = (x + x1) / 2;
  if (bay === 0) bales(Math.round(mid - 2 * w), [4, 4, 3]);
  else if (bay === 1) { heap(x + px(0.25), x1 - px(0.25), 1.75); lean(WOOD.lit, x1 - px(0.75), y, x1 - px(1.15), y - px(1.85), q); for (const d of [-1, 0, 1]) box('#8d8a84', x1 - px(1.15) + d * q, y - px(2.1), q, px(0.25)); } // (its fork stuck in it)
  else if (bay === 2) { heap(x + px(1.7), x1 - px(0.15), 0.95); bales(x + px(0.3), [2, 2, 1]); }
  else if (bay === 3) bales(Math.round(mid - 1.5 * w), [3, 2, 1]);
  else { heap(x + px(0.2), x1 - px(1.5), 1.2); bales(x1 - px(0.2) - w, [1, 1]); }
}
/** The front of a stall from x to x1, standing at y, and what is in it: boards, or a gate from post to post
 * @param {Ctx} c @param {Size} S @param {number} bay @param {number} x @param {number} x1 */
function stall(c, S, bay, x, x1) {
  const { px, box, timber, lean } = pen(c, S), { q, far, stall: y } = S, w = x1 - x;
  box(SHADE, x, far - px(1.3), w, y - far + px(1.3)); // the dark of it, its straw, its manger along the wall
  for (let i = 0; i < w / q; i++) { const t = Math.round((px(0.16) + rnd(i, bay + 70) * px(0.2)) / q) * q; box(STRAW[i % 5 ? 3 : 0], x + i * q, y - t - px(0.1), q, t); }
  timber(OLD, x, far - px(0.95), w, px(0.34));
  const r = Math.max(2 * q, px(0.2)), rail = (/** @type {number} */ up, T = WOOD) => timber(T, x, y - px(up) - r, w, r);
  if (bay % 2) { // a gate: its frame, and a brace from its hinge up
    rail(0.12); rail(1.1); rail(0.62, OLD);
    for (const u of [x + q, x1 - q - r]) timber(WOOD, u, y - px(1.1) - r, r, px(0.98) + r);
    lean(WOOD.lit, x + q + r, y - px(0.12) - r, x1 - 2 * q - 2 * r, y - px(1.1), 2 * q);
    box('#8d8a84', x1 - q - r, y - px(0.72), r + q, 2 * q); // its latch
  } else for (const up of [0.1, 0.44, 0.78, 1.12]) rail(up, up > 1 ? WOOD : OLD);
  if (bay === 0) { box('#8d8a84', x + px(0.7), y - px(0.98), px(0.34), px(0.36)); box('#b4b1a8', x + px(0.7), y - px(0.98), px(0.34), q); } // a pail hung on it
  if (bay === 2) { const u = x + Math.round(w * 0.55); box('#a53c2e', u, y - px(1.34), px(0.95), px(0.62)); box('#c9b27a', u, y - px(0.9), px(0.95), q); box('#7d2f26', u, y - px(0.72) - q, px(0.95), q); } // a horse blanket over it
  if (bay === 4) for (const f of [0.2, 0.36]) { lean('#9b7f4e', x + Math.round(w * f), y - px(1.3), x + Math.round(w * f) + q, y - px(0.6), q); box('#9b7f4e', x + Math.round(w * f) - q, y - px(0.65), 3 * q, q); } // two halters
}
/** What stands behind the runners: the floor, the far wall, the roof's boards, the loft with its hay, the stalls, the far posts @param {Ctx} c @param {Size} S */
export function farSide(c, S) {
  const { px, box, timber, lean } = pen(c, S), { q, far, post, way } = S, W = way.length, eave = far - px(BARN.eave), pw = Math.max(3 * q, px(0.26)), P = postsAt(S, pw);
  // the floor: earth, chaff trodden into it, the day in at its doors; its near edge worn into the grass
  for (let x = 0; x < W; x += q) box(FLOOR, x, far, q, way[x] - far - (rnd(x / q, 1) < 0.35 ? q : 0) - (rnd(x / q, 2) < 0.15 ? q : 0));
  for (let i = 0; i < 70; i++) {
    const x = Math.floor((rnd(i, 3) * (W - px(0.6))) / q) * q, y = far + Math.floor((rnd(i, 4) * (way[x] - far - 3 * q)) / q) * q;
    box(i % 3 ? '#5a432e' : '#a88a55', x, y, q * (i % 3 ? 2 + Math.floor(rnd(i, 5) * 5) : 2), q);
  }
  for (let x = 0; x < W; x += q) { // (the day in at each door)
    const f = clamp(1 - Math.min(x, W - q - x) / px(1.9), 0, 1) * 6;
    if (f > 0) for (let y = far; y < way[x] - q; y += q) { const n = Math.floor(f + DOTS[(((y - far) / q) & 3) * 4 + ((x / q) & 3)] / 16); if (n) box(DAY[n], x, y, q, q); }
  }
  // the roof: whole boards, each from one rafter post to another, and rafters from the eave to the ridge
  const rows = Math.max(1, Math.round(eave / px(0.42)));
  for (let r = 0; r < rows; r++) {
    const y0 = Math.round((eave * r) / rows), y1 = Math.round((eave * (r + 1)) / rows);
    for (let i = -1; i < BAYS + 1; i++) { const a = i < 0 ? 0 : P[i], b = i >= BAYS ? W : P[i + 1]; box(ROOF[Math.floor(rnd(r * 9 + ((i + 1 + (r & 1)) >> 1), 6) * 4)], a, y0, b - a, y1 - y0); }
    box(SEAM, 0, y1 - q, W, q);
  }
  for (let i = 0; i < BAYS; i++) for (let j = i ? 1 : 0; j <= 4; j++) { const big = j % 4 === 0, x = Math.round(P[i] + ((P[i + 1] - P[i]) * j) / 4), w = big ? pw : 2 * q, T = big ? WOOD : OLD; box(T.face, x, 0, w, eave); box(T.lit, x, 0, q, eave); }
  timber(OLD, 0, Math.round(eave / 2), W, Math.max(3 * q, px(0.2)));
  // the wall: boards as wide as each other, whole from the eave to the floor, day in a few of the seams between them
  const bw = Math.max(3 * q, px(0.3));
  for (let x = 0, i = 0; x < W; x += bw, i++) {
    box(WALL[Math.floor(rnd(i, 7) * 4)], x, eave, Math.min(bw, W - x), far - eave); box(rnd(i, 8) < 0.09 ? '#a98b58' : SEAM, Math.min(W, x + bw) - q, eave, q, far - eave);
  }
  timber(WOOD, 0, eave, W, Math.max(3 * q, px(0.22)));
  for (const x of [0, W - 3 * q]) timber(OLD, x, eave, 3 * q, post - eave); // (the ends of the barn beside its doors)
  for (let i = 0; i < BAYS; i++) stall(c, S, i, P[i] + pw, P[i + 1]);
  // the loft: under it dark, its hay, its edge, its rail
  const deck = post - px(BARN.loft);
  box(SHADE, 0, deck, W, px(0.55));
  for (let i = 0; i < BAYS; i++) hay(c, S, i, P[i] + pw, P[i + 1], deck);
  timber(WOOD, 0, deck, W, Math.max(4 * q, px(0.27))); timber(WOOD, 0, deck - px(0.85), W, 2 * q);
  // the beam over the posts and the posts, a brace each way from each
  const beam = post - px(BARN.eave), bh = Math.max(4 * q, px(0.3)), arm = px(0.55);
  for (let i = 0; i <= BAYS; i++) {
    if (i < BAYS) lean(WOOD.face, P[i] + pw, beam + bh + arm, P[i] + pw + arm, beam + bh, 2 * q);
    if (i) lean(WOOD.face, P[i] - 2 * q, beam + bh + arm, P[i] - 2 * q - arm, beam + bh, 2 * q);
    timber(WOOD, P[i], beam, pw, post - beam + q); box(WOOD.dark, P[i] - q, post, pw + 2 * q, q);
  }
  timber(WOOD, 0, beam, W, bh);
  // the lights: a cord from post to post, and a lamp every so far along it
  for (let i = 0; i < BAYS; i++) {
    const a = P[i] + pw, b = P[i + 1], n = b - a, sag = (/** @type {number} */ x) => beam + bh + Math.round((px(0.95) * 4 * (x / n) * (1 - x / n)) / q) * q;
    for (let x = 0; x < n; x += q) { const y = sag(x), z = sag(Math.min(n, x + q)); box('#9a8a6c', a + x, Math.min(y, z), q, Math.max(q, Math.abs(z - y))); }
    for (let j = 1; j < 7; j++) { const x = Math.round((n * j) / 7 / q) * q, y = sag(x) + q; box('rgba(255,206,120,0.16)', a + x - 2 * q, y - q, 5 * q, 5 * q); box('rgba(255,206,120,0.2)', a + x - q, y, 3 * q, 3 * q); box('#ffe6a6', a + x - (q >> 1), y, 2 * q, 2 * q); }
  }
}
/** The sun on the floor, at its brightest, strong in the middle of each patch and gone by its edge. For each meter up it got in, it lies SUN_A farther along
 * and SUN_B nearer @param {Ctx} c @param {Size} S @param {number} across how wide the way and what is past it are, m @param {number} down a meter across, px */
function sunOn(c, S, across, down) {
  const { k, q, stall: top, way } = S, soft = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ e) => clamp(Math.min(v - a, b - v) / e, 0, 1), P = postsAt(S, 3 * q);
  for (let x = 0; x < way.length; x += q) for (let y = top + q; y < way[x] - q; y += q) {
    if (y <= S.post && P.some((p) => x >= p - q && x < p + 4 * q)) continue;
    const z = (x + q / 2) / k / SUN_A, u = across - (way[x] - k / 2 - y - q / 2) / down - SUN_B * z; // (the floor goes half a meter on from the race's near edge)
    const f = soft(u, SUNNY.u0 - 0.4, SUNNY.u1 + 0.4, 1.4) * clamp((SUNNY.z - z) / 3.6, 0, 1), a = (SUNNY.by * Math.floor(f * f * (3 - 2 * f) * 8 + (DOTS[((y / q) & 3) * 4 + ((x / q) & 3)] + 0.5) / 16)) / 8;
    if (a > 0) { c.fillStyle = `rgba(238,186,132,${a.toFixed(3)})`; c.fillRect(x, y, q, q); }
  }
}
/** The ground out of a door, worn by those who come and go: bare by it and in the middle, then in patches, then grass. top and way: the far and the
 * near edge of the race at each px out from the door @param {Ctx} c @param {number} k @param {number} q @param {number[]} top @param {number[]} way @param {boolean} left the door is on its right */
// eslint-disable-next-line max-params -- a picture's own
export function worn(c, k, q, top, way, left) {
  const n = top.length, cell = 4 * q, soft = (/** @type {number} */ x, /** @type {number} */ y) => { // (patches, a few px each)
    const i = Math.floor(x / cell / 2), j = Math.floor(y / cell), u = x / cell / 2 - i, v = y / cell - j, at = (/** @type {number} */ a, /** @type {number} */ b) => rnd(i + a + (j + b) * 57, left ? 80 : 81);
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  };
  for (let x = 0; x + q <= n; x += q) {
    const f = (x + q / 2) / k / WORN, X = left ? n - x - q : x;
    for (let y = Math.ceil(top[x] / q) * q; y < way[x]; y += q) {
      const v = Math.abs((y - top[x]) / (way[x] - top[x]) - 0.5) * 2, d = 1.25 - 1.5 * f - 0.6 * v ** 3 + (soft(x, y) - 0.5) * 0.9 + (rnd(x / q + y * 3, 82) - 0.5) * 0.25;
      if (d <= 0.5) continue;
      c.fillStyle = d > 0.85 ? FLOOR : '#7d6a45';
      if (rnd(x / q, y + 83) < 0.04) c.fillStyle = '#a88a55'; // (chaff)
      c.fillRect(X, y, q, q);
    }
  }
}
/** and in front of the runners: its shade over all of it, the near posts and their beam, the ends and the roof cut through at the ridge
 * @param {Ctx} c @param {Size} S @param {number} edge px it is wider at either end */
function nearSide(c, S, edge) {
  const { px, box, timber } = pen(c, S), { q, far, near, way, k, m } = S, W = way.length, over = 2 * q, y0 = over, pw = Math.max(3 * q, px(0.26)), beam = near - px(BARN.eave) + y0;
  for (let x = 0; x < W; x += q) box('rgba(24,15,8,0.12)', edge + x, y0, q, way[x]);
  postsAt({ ...S, k, m }, pw).forEach((p) => { const y = near + way[Math.min(W - 1, p + q)] - way[W >> 1] + y0; timber(WOOD, edge + p, beam, pw, y - beam); box(WOOD.dark, edge + p - q, y - q, pw + 2 * q, q); });
  timber(WOOD, edge, beam, W, Math.max(4 * q, px(0.28)));
  for (const x of [edge, edge + W - 3 * q]) timber(OLD, x, y0, 3 * q, far - px(1.6) + y0); // the ends over their doorways, seen edge on
  box('#a3a2a0', 0, 0, W + 2 * edge, 2 * q); box('#c0bfbb', 0, 0, W + 2 * edge, q); box(OLD.dark, 0, 2 * q, W + 2 * edge, q);
}

/** the pictures there are, for a size @type {{ key: string, back: HTMLCanvasElement | null, sun: HTMLCanvasElement | null, front: HTMLCanvasElement | null, out: HTMLCanvasElement[], edge: number, slope: number, todo: (() => void)[] }} */
const PAINTED = { key: '', back: null, sun: null, front: null, out: [], edge: 0, slope: 0, todo: [] };
/** @param {number} w @param {number} h @param {(c: Ctx) => void} draw */
function painted(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = Math.max(1, w); cv.height = Math.max(1, h);
  draw(/** @type {Ctx} */ (cv.getContext('2d', { willReadFrequently: true })));
  return cv;
}
/** whether any of it is in the picture, or nearly @param {Scene} sc @param {number} a @param {number} b */
const inView = (sc, a, b) => sc.sx(b + WORN + 3) > 0 && sc.sx(a - WORN - 3) < sc.W;
/** The barn's inside in the picture, where nothing falls: left, top, right, bottom; null when none is @param {Scene} sc @returns {[number, number, number, number] | null} */
export function insideBarn(sc) {
  for (const f of sc.track.features) if (f.type === 'barn' && inView(sc, f.at, f.at + (f.len ?? 0))) {
    const a = f.at, b = a + (f.len ?? 0), m = (a + b) / 2;
    return [sc.sx(a), sc.ly(m, sc.track.widthAt(a) + BARN.wall) - BARN.ridge * sc.ppm, sc.sx(b), Math.max(sc.gy(a), sc.gy(b)) + 0.5 * sc.ppm];
  }
  return null;
}
/** The pictures of the barn from race meter a to b, painted if there are none of its size, and where they go: x, y in the picture's pixels
 * @param {Scene} sc @param {number} a @param {number} b */
function pictures(sc, a, b) {
  const A = sc.dpr, k = Math.round(sc.ppm * A * 10) / 10, m = b - a, mid = (a + b) / 2, w = sc.track.widthAt(a), W = Math.max(8, Math.round(m * k)), top = sc.ly(mid, w + BARN.wall) * A - BARN.ridge * k;
  // (all of it measured down from the ridge and only that put on a whole pixel: each on its own went a pixel up or down against the rest as the camera rose)
  const y = (/** @type {number} */ l) => Math.round(sc.ly(mid, l) * A - top), front = (/** @type {number} */ s) => (sc.gy(s) + 0.5 * sc.ppm) * A - top;
  const down = [w + BARN.wall, w + BARN.stall, w + BARN.post, BARN.near].map(y), key = [k, W, down, Math.round(front(mid))].join(), slope = front(a) - front(b);
  // (the hills are drawn steeper or flatter as the camera goes: the floor isn't painted again for each pixel of that)
  if (PAINTED.key !== key || Math.abs(PAINTED.slope - slope) > 3) {
    PAINTED.slope = slope;
    const q = Math.max(1, Math.round(k / 16)), way = Array.from({ length: W }, (_, x) => Math.round(front(a + ((x + 0.5) / W) * m)));
    const S = { k, m, q, far: down[0], stall: down[1], post: down[2], near: down[3], way }, H = Math.max(...way) + 2 * q, edge = Math.round(0.35 * k);
    PAINTED.key = key; PAINTED.edge = edge;
    const outs = [a, b].map((s, i) => {
      const at = Array.from({ length: Math.round(WORN * k) }, (_, x) => s + ((i ? 1 : -1) * (x + 0.5)) / k);
      return { top: at.map((t) => Math.round(sc.ly(t, sc.track.widthAt(t)) * A - top)), near: at.map((t) => Math.round(front(t))) };
    }), across = w + BARN.wall, down1 = sc.dpm * A;
    PAINTED.back = PAINTED.sun = PAINTED.front = null; PAINTED.out = [];
    PAINTED.todo = [() => { PAINTED.back = painted(W, H, (c) => farSide(c, S)); }, ...outs.map((o, i) => () => { PAINTED.out[i] = painted(o.top.length, Math.max(...o.near) + q, (c) => worn(c, k, q, o.top, o.near, !i)); }),
      () => { PAINTED.sun = painted(W, H, (c) => sunOn(c, S, across, down1)); }, () => { PAINTED.front = painted(W + 2 * edge, H + 2 * q, (c) => nearSide(c, S, edge)); }];
  }
  // (one a frame while it is still out of the picture, all that are left once it is in it)
  do PAINTED.todo.shift()?.(); while (PAINTED.todo.length && inView(sc, a, b));
  if (PAINTED.todo.length) return null;
  // (the camera goes by whole pixels, so its part is rounded apart from the barn's own: together, a barn half a pixel off went to and fro with every frame)
  const cx = Math.round(-sc.camS * sc.ppm * A), cy = Math.round(sc.camElev * sc.ppm * sc.ex * A);
  return { x: cx + Math.round(sc.sx(a) * A + sc.camS * sc.ppm * A), y: cy + Math.round(top - sc.camElev * sc.ppm * sc.ex * A), A };
}
/** @param {Ctx} ctx @param {HTMLCanvasElement | null} cv @param {number} x @param {number} y @param {number} A */
function put(ctx, cv, x, y, A) { if (cv) ctx.drawImage(cv, x / A, y / A, cv.width / A, cv.height / A); }
/** behind the runners @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
export function barnBack(sc, ctx, a, b) {
  const P = pictures(sc, a, b);
  if (!P) return;
  const { x, y, A } = P, sun = sunClear(/** @type {any} */ (sc)), smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  put(ctx, PAINTED.out[0], x - PAINTED.out[0].width, y, A); put(ctx, PAINTED.out[1], x + /** @type {HTMLCanvasElement} */ (PAINTED.back).width, y, A);
  put(ctx, PAINTED.back, x, y, A);
  if (sun > 0) { const al = ctx.globalAlpha; ctx.globalAlpha = al * sun; put(ctx, PAINTED.sun, x, y, A); ctx.globalAlpha = al; }
  ctx.imageSmoothingEnabled = smooth;
}
/** and in front of them @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
export function barnFront(sc, ctx, a, b) {
  if (PAINTED.todo.length) return;
  const P = pictures(sc, a, b);
  if (!P) return;
  const { x, y, A } = P, q = Math.max(1, Math.round((sc.ppm * A) / 16)), smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  put(ctx, PAINTED.front, x - PAINTED.edge, y - 2 * q, A);
  ctx.imageSmoothingEnabled = smooth;
}
