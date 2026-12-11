// A venue measured from the air (js/data/lidar/*.js, built by tools/lidar/build.py from USGS 3DEP airborne LiDAR):
// its land every few metres and every tree as it stands (where, how tall, how wide its crown at four heights), with
// the aerial photograph (img/<id>-aerial.jpg, USGS NAIP) the ground is coloured from. Loaded only for a race there.
// In the behind view the trees are 3D crowns in the one depth-tested picture with the ground (chaseGL.js treeMesh),
// so a crown is never cut by a sprite's edge and hides, and is hidden by, the land and other crowns pixel by pixel.

/** @typedef {{ x0: number, y0: number, z0: number, step: number, nx: number, ny: number, H: Float32Array,
 *   T: Int16Array, nt: number, photo: HTMLCanvasElement | HTMLImageElement | null, box: [number, number, number, number] }} Lidar
 *   box: the photo's ground, x0 y0 x1 y1 */

/** what each venue has, and the photo's ground (x0, y0, x1, y1 in its metres east and north) */
const HAS = /** @type {Record<string, { mod: () => Promise<{ LIDAR: any }>, photo: string, box: [number, number, number, number] }>} */ ({
  lavern: { mod: () => import('../data/lidar/lavern.js'), photo: 'img/lavern-aerial.jpg', box: [-900, -1190, 370, 470] },
});

/** @type {Map<string, Lidar | null>} */ const DONE = new Map();
/** @type {Map<string, Promise<void>>} */ const PEND = new Map();

/** start loading a venue's LiDAR (no-op without one) @param {string} id */
export function loadLidar(id) {
  const h = HAS[id];
  if (!h || DONE.has(id) || PEND.has(id)) return;
  const photo = new Promise((res) => {
    if (typeof Image === 'undefined') { res(null); return; }
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null);
    try { im.src = new URL(h.photo, document.baseURI).href; } catch { res(null); }
  });
  PEND.set(id, Promise.all([h.mod(), photo]).then(([m, ph]) => {
    const L = m.LIDAR, bin = (/** @type {string} */ s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
    const D = new Uint16Array(bin(L.dem)), H = new Float32Array(D.length);
    for (let k = 0; k < D.length; k++) H[k] = L.z0 + D[k] / 20;
    DONE.set(id, { x0: L.x0, y0: L.y0, z0: L.z0, step: L.step, nx: L.nx, ny: L.ny, H, T: new Int16Array(bin(L.trees)), nt: L.nt,
      photo: /** @type {HTMLImageElement | null} */ (ph), box: h.box });
  }).catch((e) => { console.warn('LiDAR unavailable', e); DONE.set(id, null); }).finally(() => PEND.delete(id)));
}
/** whether a venue's LiDAR is still on its way @param {string} id */
export const lidarPending = (id) => PEND.has(id);
/** a venue's LiDAR, if it has one and it has come @param {string} id @returns {Lidar | null} */
export const lidarOf = (id) => DONE.get(id) ?? null;

/**
 * The land's height at a point (m), from the LiDAR's ground, or null outside it. @param {Lidar} L @param {number} x
 * @param {number} y
 */
export function lidarZ(L, x, y) {
  const fx = (x - L.x0) / L.step - 0.5, fy = (y - L.y0) / L.step - 0.5;
  if (fx < 0 || fy < 0 || fx > L.nx - 1.001 || fy > L.ny - 1.001) return null;
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j, q = j * L.nx + i, H = L.H;
  return (H[q] * (1 - u) + H[q + 1] * u) * (1 - w) + (H[q + L.nx] * (1 - u) + H[q + L.nx + 1] * u) * w;
}
/** how far inside the LiDAR's ground a point is (m; negative outside) @param {Lidar} L @param {number} x @param {number} y */
export function lidarIn(L, x, y) {
  return Math.min(x - L.x0, L.x0 + L.nx * L.step - x, y - L.y0, L.y0 + L.ny * L.step - y);
}

/** @typedef {{ x: number, y: number, h: number, base: number, r: [number, number, number, number] }} LTree */
/** every tree, as measured @param {Lidar} L @returns {LTree[]} */
export function lidarTrees(L) {
  const T = L.T, out = [];
  for (let k = 0; k < L.nt; k++) {
    const o = k * 9;
    out.push({ x: T[o] / 10, y: T[o + 1] / 10, h: T[o + 3] / 10, base: T[o + 4] / 10,
      r: /** @type {[number, number, number, number]} */ ([T[o + 5] / 10, T[o + 6] / 10, T[o + 7] / 10, T[o + 8] / 10]) });
  }
  return out;
}

// ---------------------------------------------------------------- the trees as meshes
/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;

/**
 * The 3D trees: each a trunk and a lumpy crown round its measured profile, coloured and lit. Vertices as chaseGL's
 * meshes have them (position, colour, texture weights, normal: 13 floats), the first texture weight the crown's
 * fill (how much of it is leaves and twigs rather than gaps, for the shader's lace), and triangles.
 * @param {{ x: number, y: number, z: number, h: number, base: number, r: number[], near: boolean, leafy: number,
 *   col: [number, number, number] }[]} trees @param {[number, number, number]} sun (unit, towards the sun)
 * @param {[number, number, number]} bark
 * @returns {{ V: Float32Array, I: Uint32Array }}
 */
export function treeGeometry(trees, sun, bark) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  const vtx = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number[]} */ c, /** @type {number} */ fill) => {
    V.push(x, y, z, c[0], c[1], c[2], fill, 0, 0, 0, 0, 0, 1);
    return V.length / 13 - 1;
  };
  trees.forEach((t, k) => {
    const seg = t.near ? 9 : 6, rings = t.near ? 6 : 3;
    // the trunk: four sides, to well up into the crown (a bare crown shows it)
    const tw = Math.min(0.55, 0.12 + t.h * 0.012), top = t.base + (t.h - t.base) * 0.45;
    const t0 = V.length / 13;
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a);
      const lit = 0.75 + 0.35 * Math.max(0, ca * sun[0] + sa * sun[1]);
      const c = [bark[0] * lit, bark[1] * lit, bark[2] * lit];
      vtx(t.x + ca * tw, t.y + sa * tw, t.z - 0.3, c, 1);
      vtx(t.x + ca * tw * 0.4, t.y + sa * tw * 0.4, t.z + top, c, 1);
    }
    for (let s = 0; s < 4; s++) {
      const a = t0 + s * 2, b = t0 + ((s + 1) % 4) * 2;
      I.push(a, b, a + 1, b, b + 1, a + 1);
    }
    // the crown: rings from its base to its top, each as wide as the profile says there, lumpy
    const c0 = V.length / 13, H = t.h - t.base;
    const prof = (/** @type {number} */ f) => { // radius at f of the way up the crown (0 base, 1 top)
      const r = t.r, q = f * 4 - 0.5;
      if (q <= 0) return r[0] * (0.55 + 0.45 * (f / 0.125));
      if (q >= 3) return r[3] * Math.max(0, (1 - f) / 0.125) ** 0.6;
      const i = Math.floor(q), u = q - i;
      return r[i] * (1 - u) + r[i + 1] * u;
    };
    const lean = [(hh(k, 9) - 0.5) * 0.12 * H, (hh(k, 10) - 0.5) * 0.12 * H];
    for (let j = 0; j <= rings; j++) {
      const f = j / rings, z = t.z + t.base + H * f, R = j === rings ? 0 : prof(f);
      for (let s = 0; s < seg; s++) {
        const a = ((s + (j & 1) * 0.5) / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const lump = j === rings ? 1 : 0.78 + 0.44 * hh(k * 31 + j, s);
        const x = t.x + lean[0] * f + ca * R * lump, y = t.y + lean[1] * f + sa * R * lump;
        // light: the side to the sun and the top brighter, the underside and the far side darker; leaves vary
        const nz = (f - 0.45) * 1.6, n = Math.hypot(ca, sa, nz), dot = (ca * sun[0] + sa * sun[1] + nz * sun[2]) / n;
        const lit = 0.62 + 0.42 * Math.max(-0.3, dot) + 0.18 * f + (hh(k * 7 + j, s * 3) - 0.5) * 0.16;
        vtx(x, y, z + (j === rings ? 0 : (hh(k + j, s * 5) - 0.5) * H * 0.08), [t.col[0] * lit, t.col[1] * lit, t.col[2] * lit], t.leafy);
      }
    }
    // the base closed by a fan to its middle
    const mid = vtx(t.x, t.y, t.z + t.base + H * 0.06, [t.col[0] * 0.5, t.col[1] * 0.5, t.col[2] * 0.5], t.leafy);
    for (let s = 0; s < seg; s++) I.push(mid, c0 + ((s + 1) % seg), c0 + s);
    for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) {
      const a = c0 + j * seg + s, b = c0 + j * seg + ((s + 1) % seg), c = a + seg, d = b + seg;
      I.push(a, b, c, b, d, c);
    }
  });
  return { V: Float32Array.from(V), I: Uint32Array.from(I) };
}
