// A venue measured from the air (js/data/lidar/*.js, built by tools/lidar/build.py from USGS 3DEP airborne LiDAR):
// its land every few metres and every tree as it stands (where, how tall, how wide its crown at four heights), with
// the aerial photograph (img/<id>-aerial.jpg, USGS NAIP) the ground is coloured from. Loaded only for a race there.
// In the behind view the trees are 3D crowns in the one depth-tested picture with the ground (chaseGL.js treeMesh),
// so a crown is never cut by a sprite's edge and hides, and is hidden by, the land and other crowns pixel by pixel.

/** @typedef {{ x0: number, y0: number, z0: number, step: number, nx: number, ny: number, H: Float32Array,
 *   T: Int16Array, nt: number, photo: HTMLCanvasElement | HTMLImageElement | null, box: [number, number, number, number] }} Lidar
 *   box: the photo's ground, x0 y0 x1 y1 */

/** the venues measured, each its data module (esbuild makes each a chunk of its own, fetched only for a race there);
 * its photo is img/<id>-aerial.jpg and the photo's ground (x0, y0, x1, y1 in game metres) is the module's box */
const HAS = /** @type {Record<string, () => Promise<{ LIDAR: any }>>} */ ({
  lavern: () => import('../data/lidar/lavern.js'),
  mtsac: () => import('../data/lidar/mtsac.js'),
  holmdel: () => import('../data/lidar/holmdel.js'),
  zimmer: () => import('../data/lidar/zimmer.js'),
  lehigh: () => import('../data/lidar/lehigh.js'),
  ganscreek: () => import('../data/lidar/ganscreek.js'),
  franklin: () => import('../data/lidar/franklin.js'),
  apalachee: () => import('../data/lidar/apalachee.js'),
  panorama: () => import('../data/lidar/panorama.js'),
  detweiller: () => import('../data/lidar/detweiller.js'),
  osu: () => import('../data/lidar/osu.js'),
  vcp: () => import('../data/lidar/vcp.js'),
  woodward: () => import('../data/lidar/woodward.js'),
  crystal: () => import('../data/lidar/crystal.js'),
  khp: () => import('../data/lidar/khp.js'),
});
/** boxes of modules built before they carried one */
const OLDBOX = /** @type {Record<string, [number, number, number, number]>} */ ({ lavern: [-900, -1190, 370, 470] });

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
    try { im.src = new URL(`img/${id}-aerial.jpg`, document.baseURI).href; } catch { res(null); }
  });
  PEND.set(id, Promise.all([h(), photo]).then(([m, ph]) => {
    const L = m.LIDAR, bin = (/** @type {string} */ s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
    const D = new Uint16Array(bin(L.dem)), H = new Float32Array(D.length);
    for (let k = 0; k < D.length; k++) H[k] = L.z0 + D[k] / 20;
    DONE.set(id, { x0: L.x0, y0: L.y0, z0: L.z0, step: L.step, nx: L.nx, ny: L.ny, H, T: new Int16Array(bin(L.trees)), nt: L.nt,
      photo: /** @type {HTMLImageElement | null} */ (ph), box: L.box ?? OLDBOX[id] });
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
 * @typedef {{ x: number, y: number, z: number, h: number, base: number, r: number[], near: boolean, leafy: number,
 *   col: [number, number, number], oak?: boolean }} TreeIn
 */
/**
 * The 3D trees. Near the course each is grown: a trunk, limbs and branches out to the crown's measured edge, twigs
 * at their tips (lines a pixel wide), and a faint haze of the twigs too fine to draw filling the crown; an oak still
 * in leaf has its crown thick with brown leaves. Farther off a tree is its crown's shape (the haze filled in,
 * as the woods look from across a field) on a trunk. Vertices as chaseGL's meshes have them (position, colour,
 * texture weights, normal: 13 floats), the first weight the fill (how much of a crown is twigs rather than gaps, for
 * the shader's lace; 1 for wood). Triangles (I) and lines (L) share the vertices.
 * @param {TreeIn[]} trees @param {[number, number, number]} sun (unit, towards the sun) @param {[number, number, number]} bark
 * @returns {{ V: Float32Array, I: Uint32Array, L: Uint32Array }}
 */
export function treeGeometry(trees, sun, bark) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  /** @type {number[]} */ const L = [];
  const vtx = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number[]} */ c, /** @type {number} */ fill) => {
    V.push(x, y, z, c[0], c[1], c[2], fill, 0, 0, 0, 0, 0, 1);
    return V.length / 13 - 1;
  };
  const twig = [bark[0] * 1.25, bark[1] * 1.22, bark[2] * 1.2];
  /** a length of wood from a to b, ra to rb thick: three sides @param {number[]} a @param {number[]} b @param {number} ra @param {number} rb */
  const wood = (a, b, ra, rb) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
    // two directions square to it
    let px = -dy, py = dx, pz = 0; const pl = Math.hypot(px, py) || 1; if (pl < 1e-3) { px = 1; py = 0; } else { px /= pl; py /= pl; }
    const qx = (dy * pz - dz * py) / l, qy = (dz * px - dx * pz) / l, qz = (dx * py - dy * px) / l;
    const o = V.length / 13;
    for (let s = 0; s < 3; s++) {
      const an = (s / 3) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an);
      const nx = px * ca + qx * sa, ny = py * ca + qy * sa, nz = qz * sa;
      const lit = 0.7 + 0.45 * Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]);
      const c = [bark[0] * lit, bark[1] * lit, bark[2] * lit];
      vtx(a[0] + nx * ra, a[1] + ny * ra, a[2] + nz * ra, c, 1);
      vtx(b[0] + nx * rb, b[1] + ny * rb, b[2] + nz * rb, c, 1);
    }
    for (let s = 0; s < 3; s++) { const p = o + s * 2, q = o + ((s + 1) % 3) * 2; I.push(p, q, p + 1, q, q + 1, p + 1); }
  };
  /** a twig, a pixel wide @param {number[]} a @param {number[]} b */
  const line = (a, b) => { L.push(vtx(a[0], a[1], a[2], twig, 1), vtx(b[0], b[1], b[2], twig, 1)); };

  trees.forEach((t, k) => {
    let ctr = 0; const R = () => hh(k * 7919 + ctr++, 4242);
    const H = Math.max(t.h, 3), base = clampN(t.base, 1.2, H * 0.6), CH = H - base;
    /** the crown's radius at height z over the ground (0 at the top), from the four measured @param {number} z */
    const env = (z) => {
      const f = (z - base) / CH, r = t.r, q = f * 4 - 0.5;
      if (f >= 1) return 0;
      if (q <= 0) return r[0] * clampN(0.55 + 0.45 * (f / 0.125), 0.35, 1);
      if (q >= 3) return r[3] * Math.max(0, (1 - f) / 0.125) ** 0.6;
      const i = Math.floor(q), u = q - i;
      return r[i] * (1 - u) + r[i + 1] * u;
    };
    const lean = [(R() - 0.5) * 0.1 * H, (R() - 0.5) * 0.1 * H];
    const cx = (/** @type {number} */ z) => t.x + lean[0] * (z / H), cy = (/** @type {number} */ z) => t.y + lean[1] * (z / H);
    const tw = Math.min(0.5, 0.1 + H * 0.011);
    const P = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => [x, y, t.z + z];
    // the trunk, up into the crown
    // (in leaf, a crown hides its limbs: only a bare one, or a thin oak, has them drawn)
    const limbs = t.near && t.leafy < 0.85, fork = base + CH * (limbs ? 0.08 : 0.3);
    wood(P(t.x, t.y, -0.3), P(cx(fork), cy(fork), fork), tw, tw * 0.8);
    if (limbs) {
      // the leader on up, and the limbs off it to the crown's edge, their branches, and the twigs at their tips
      const top = H * 0.94, mid = fork + (top - fork) * 0.55;
      const wig = [(R() - 0.5) * tw * 3, (R() - 0.5) * tw * 3];
      wood(P(cx(fork), cy(fork), fork), P(cx(mid) + wig[0], cy(mid) + wig[1], mid), tw * 0.8, tw * 0.5);
      wood(P(cx(mid) + wig[0], cy(mid) + wig[1], mid), P(cx(top), cy(top), top), tw * 0.5, 0.04);
      /** @type {number[][]} */ const tips = [];
      const n = 4 + Math.floor(R() * 3), a0 = R() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const az = a0 + (i / n) * Math.PI * 2 + (R() - 0.5) * 0.7;
        const z0 = fork + (mid - fork) * (i / n) * 0.9 + R() * 0.6;
        const z1 = Math.min(H * 0.92, z0 + CH * (0.25 + R() * 0.35)), r1 = env(z1) * (0.75 + R() * 0.2);
        const s0 = P(cx(z0), cy(z0), z0), e = P(cx(z1) + Math.cos(az) * r1, cy(z1) + Math.sin(az) * r1, z1);
        // bent: out first, then up
        const kz = z0 + (z1 - z0) * 0.35, kr = r1 * 0.55;
        const kn = P(cx(kz) + Math.cos(az) * kr, cy(kz) + Math.sin(az) * kr, kz);
        const lr = tw * (0.42 - i * 0.03);
        wood(s0, kn, lr, lr * 0.6); wood(kn, e, lr * 0.6, lr * 0.25);
        // its branches: from the bend and the end, toward the crown's edge round about
        for (const [from, w] of /** @type {[number[], number][]} */ ([[kn, 0.5], [e, 1]])) {
          for (let j = 0; j < 2; j++) {
            const baz = az + (j ? 1 : -1) * (0.45 + R() * 0.5), bz = Math.min(H * 0.97, from[2] - t.z + CH * (0.08 + R() * 0.18) * w);
            const br = env(bz) * (0.88 + R() * 0.12);
            const be = P(cx(bz) + Math.cos(baz) * br, cy(bz) + Math.sin(baz) * br, bz);
            line(from, be);
            tips.push(be);
          }
        }
        tips.push(e);
      }
      // twigs: a few short ones off each tip, out and up
      for (const p of tips) {
        const m = 2 + Math.floor(R() * 3);
        for (let j = 0; j < m; j++) {
          const az = R() * Math.PI * 2, el = 0.2 + R() * 0.9, l = 0.5 + R() * 1.1;
          line(p, [p[0] + Math.cos(az) * Math.cos(el) * l, p[1] + Math.sin(az) * Math.cos(el) * l, p[2] + Math.sin(el) * l]);
        }
      }
    }
    // the crown's shape: the haze of fine twigs (or the oak's leaves); far off the whole tree
    const seg = limbs ? 9 : t.near ? 8 : 6, rings = limbs ? 6 : t.near ? 5 : 3, fill = t.near && t.leafy < 0.6 ? 0.1 : t.near && t.oak ? 0.5 : t.leafy;
    const c0 = V.length / 13;
    for (let j = 0; j <= rings; j++) {
      const f = j / rings, z = base + CH * f, Rr = j === rings ? 0 : env(z);
      for (let s = 0; s < seg; s++) {
        const a = ((s + (j & 1) * 0.5) / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const lump = j === rings ? 1 : 0.8 + 0.4 * hh(k * 31 + j, s);
        const nz = (f - 0.45) * 1.6, nn = Math.hypot(ca, sa, nz), dot = (ca * sun[0] + sa * sun[1] + nz * sun[2]) / nn;
        const lit = 0.66 + 0.4 * Math.max(-0.3, dot) + 0.16 * f + (hh(k * 7 + j, s * 3) - 0.5) * 0.14;
        vtx(cx(z) + ca * Rr * lump, cy(z) + sa * Rr * lump, t.z + z + (j === rings ? 0 : (hh(k + j, s * 5) - 0.5) * CH * 0.08),
          [t.col[0] * lit, t.col[1] * lit, t.col[2] * lit], fill);
      }
    }
    const midv = vtx(cx(base), cy(base), t.z + base + CH * 0.06, [t.col[0] * 0.55, t.col[1] * 0.55, t.col[2] * 0.55], fill);
    for (let s = 0; s < seg; s++) I.push(midv, c0 + ((s + 1) % seg), c0 + s);
    for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) {
      const a = c0 + j * seg + s, b = c0 + j * seg + ((s + 1) % seg), c = a + seg, d = b + seg;
      I.push(a, b, c, b, d, c);
    }
  });
  return { V: Float32Array.from(V), I: Uint32Array.from(I), L: Uint32Array.from(L) };
}
/** @param {number} v @param {number} a @param {number} b */
function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
