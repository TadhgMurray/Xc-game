// Oaklawn's grandstand, about 400 m of it along the home stretch: each block's outline and height from the laser scan of 2016 (USGS
// 3DEP) and the aerial photo. The two high ones at the north end are the five-level, glass-enclosed addition of 1974-75, all
// glass to the track; the hall and the hotel by the last turn (2021) are newer than the scan, their heights by their stories.

/** @typedef {[number, number]} P2 */
const WALL = '#d9d3c4', ROOF = '#c9cac6', CAP = '#eeeae0', BAR = '#e6e1d4', GLASS = /** @type {[number, number, number]} */ ([0.2, 0.28, 0.34]), DARK = /** @type {[number, number, number]} */ ([0.14, 0.18, 0.23]);
/** Its blocks: height over the ground on its street side (m), where its walls start (another block's roof, or 0: the ground), its
 * floors, which walls (by the corner each starts at) are glass to the track or have windows, its corners counterclockwise
 * @type {{ h: number, on?: number, floors: number, glass?: number[], win?: number[], p: P2[] }[]} */
const BLOCKS = [
  { h: 25, floors: 5, glass: [1, 2], win: [3, 5, 6, 7, 8], p: [[128, -495.5], [154, -495], [148.5, -370], [156.5, -316], [117.7, -312.5], [117.5, -322], [108, -322], [104, -358], [107.5, -378], [109, -417], [128, -417]] },
  { h: 28.3, on: 25, floors: 1, glass: [1], p: [[148.4, -482.7], [153.4, -482.7], [150.4, -425], [145, -425]] },
  { h: 20, floors: 4, win: [3], p: [[113.5, -495.5], [128, -495.5], [128, -417], [109, -417]] },
  { h: 18.3, floors: 4, glass: [1], p: [[119, -572], [161.5, -569], [157, -495], [127.5, -496], [127.5, -525], [115.5, -525]] },
  { h: 14, floors: 3, win: [3], p: [[115.5, -525], [127.5, -525], [127.5, -496], [113.5, -496]] },
  { h: 7.3, floors: 2, win: [0, 3], p: [[92, -482], [113.5, -493], [111, -447], [90, -447]] },
  { h: 9.4, floors: 2, glass: [1], win: [4], p: [[100, -662], [167.7, -659], [162, -569.5], [119, -572], [116.5, -552], [93.3, -553]] },
  { h: 11, floors: 2, win: [0, 3], p: [[104.3, -716], [172.5, -712.5], [171.7, -659], [104, -662]] },
  { h: 10, floors: 2, glass: [2], p: [[172.5, -712.5], [205, -716], [214.5, -688], [171.7, -659]] },
  { h: 13.5, floors: 2, win: [0, 1, 7], p: [[175, -771.7], [244, -808], [248, -800], [250.8, -757], [234, -746.7], [240, -733], [205, -715.8], [172.5, -712.5]] },
  { h: 27.5, floors: 8, win: [0, 1, 2], p: [[205, -706], [282.3, -745.8], [292.3, -727.4], [214.5, -688]] },
];

/** @param {import('./solids.js').Solids} S @param {(x: number, y: number) => number} land */
export function grandstand(S, land) {
  S.begin('stand', 'grandstand');
  const base = land(170, -400) - 2.5; // (the apron before it stands that much over the street behind)
  for (const { h, on, floors, glass = [], win = [], p } of BLOCKS) {
    const m = p.length, top = base + h, foot = on ? base + on - 0.2 : -1 + p.reduce((lo, [ax, ay], k) => { // (under the lowest ground along its walls)
      const [bx, by] = p[(k + 1) % m];
      for (let i = 0; i < 12; i++) lo = Math.min(lo, land(ax + ((bx - ax) * i) / 12, ay + ((by - ay) * i) / 12));
      return lo;
    }, base);
    S.prism(p, foot, top, WALL, ROOF);
    if (!on) S.cur.foot.push(p);
    for (let k = 0; k < m; k++) {
      const [ax, ay] = p[k], [bx, by] = p[(k + 1) % m], d = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / d, ty = (by - ay) / d;
      const at = (/** @type {number} */ a, /** @type {number} */ z, /** @type {number} */ q) => /** @type {[number, number, number]} */ ([ax + tx * a + ty * q, ay + ty * a - tx * q, z]);
      const quad = (/** @type {[number, number, number, number]} */ [a0, a1, z0, z1], /** @type {string | number[]} */ c, q = 0.08, fine = false) => S.face([at(a0, z0, q), at(a1, z0, q), at(a1, z1, q), at(a0, z1, q)], c, fine);
      quad([0, d, top - 0.7, top], CAP);
      const all = glass.includes(k);
      if (!all && !win.includes(k)) continue;
      // (from the ground before that wall, where it's higher, up to under the cap)
      const g = on ? base + on : Math.max(base, land(...groundBy(at, 0.2 * d)), land(...groundBy(at, 0.8 * d))), fl = (top - 0.9 - g) / floors;
      for (let f = 0; f < floors; f++) {
        const z0 = g + f * fl + (all ? 0.5 : 1.1), z1 = g + (f + 1) * fl - (all ? 0.25 : 0.7);
        if (z1 - z0 > 0.5) quad([1, d - 1, z0, z1], all ? GLASS : DARK);
      }
      // the bars between the panes; between a hotel's windows, wall
      const plain = floors > 6 ? 4.2 : 5, gap = all ? 6 : plain, n = Math.max(1, Math.round((d - 2) / gap)), w = all ? 0.18 : 0.9;
      for (let i = 1; i < n; i++) { const a = 1 + ((d - 2) * i) / n; quad([a - w, a + w, g + 0.4, top - 0.9], all ? BAR : WALL, 0.14, all); }
    }
  }
}
/** the ground 2 m before a wall @param {(a: number, z: number, q: number) => [number, number, number]} at @param {number} a @returns {[number, number]} */
function groundBy(at, a) { const q = at(a, 0, 2); return [q[0], q[1]]; }
