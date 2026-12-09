// A venue model (venueModel.js) drawn as a CAD program draws one: every triangle into a depth buffer, so
// what is nearer hides what is behind it at every pixel (no painter's order to get wrong), each face
// lit flat by the sun, the ground's own colour looked up where each pixel lands, and a dark line round
// each thing and along each fold. What it draws is what the model is: a hole in it shows as the backdrop.

/** @typedef {import('./venueModel.js').Model} Model */
/**
 * @typedef {{ eye: number[], at: number[], fov?: number, ortho?: number, up?: number[], W: number, H: number,
 *   back?: number, lines?: boolean }} Cam
 *   fov: degrees down the height (perspective); ortho: pixels a metre (looking straight along at - eye)
 */

const SUN = norm([-0.45, 0.35, 0.82]);
/** @param {number[]} a */
function norm(a) { const L = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / L, a[1] / L, a[2] / L]; }
/** @param {number[]} a @param {number[]} b */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * The ground's colours, looked up fast: a coarse sheet over the whole model, and fine tiles made as they are needed.
 * @param {Model} m
 */
function groundColours(m) {
  const [x0, y0, , x1, y1] = m.box, CW = Math.ceil(x1 - x0), CH = Math.ceil(y1 - y0), coarse = new Int32Array(CW * CH).fill(-1);
  const FINE = 0.25, TS = 64, tiles = new Map();
  /** @param {number} x @param {number} y @param {boolean} fine */
  return (x, y, fine) => {
    if (fine) {
      const fx = Math.floor((x - x0) / FINE), fy = Math.floor((y - y0) / FINE), k = Math.floor(fx / TS) * 65536 + Math.floor(fy / TS);
      let t = tiles.get(k);
      if (!t) tiles.set(k, (t = new Int32Array(TS * TS).fill(-1)));
      const q = (fy % TS) * TS + (fx % TS);
      if (t[q] < 0) t[q] = m.matAt(x0 + (fx + 0.5) * FINE, y0 + (fy + 0.5) * FINE);
      return t[q];
    }
    const i = Math.max(0, Math.min(CW - 1, Math.floor(x - x0))), j = Math.max(0, Math.min(CH - 1, Math.floor(y - y0))), q = j * CW + i;
    if (coarse[q] < 0) coarse[q] = m.matAt(x0 + i + 0.5, y0 + j + 0.5);
    return coarse[q];
  };
}

/**
 * Draw the model. @param {Model} m @param {Cam} cam
 * @returns {{ rgba: Uint8ClampedArray, holes: number, drawn: number }}
 */
export function renderCad(m, cam) {
  const { W, H } = cam, persp = !cam.ortho, F = persp ? H / 2 / Math.tan(((cam.fov ?? 50) * Math.PI) / 360) : /** @type {number} */ (cam.ortho);
  const fw = norm([cam.at[0] - cam.eye[0], cam.at[1] - cam.eye[1], cam.at[2] - cam.eye[2]]);
  const rt = norm(cross(fw, cam.up ?? [0, 0, 1])), up = cross(rt, fw), E = cam.eye;
  const depth = new Float32Array(W * H).fill(-Infinity), id = new Int32Array(W * H).fill(-1), dist = new Float32Array(W * H);
  const rgba = new Uint8ClampedArray(W * H * 4), look = m.ground ??= groundColours(m);
  const NEAR = 0.3;
  /** camera space of world point k of P @param {number} k */
  const csOf = (k) => {
    const dx = m.P[k] - E[0], dy = m.P[k + 1] - E[1], dz = m.P[k + 2] - E[2];
    return [dx * rt[0] + dy * rt[1] + dz * rt[2], dx * up[0] + dy * up[1] + dz * up[2], dx * fw[0] + dy * fw[1] + dz * fw[2], m.P[k], m.P[k + 1]];
  };
  const cols = new Float32Array(3);
  for (let t = 0; t < m.n; t++) {
    let poly = [csOf(t * 9), csOf(t * 9 + 3), csOf(t * 9 + 6)];
    if (persp) {
      if (poly.every((p) => p[2] < NEAR)) continue;
      if (poly.some((p) => p[2] < NEAR)) { // cut at the near plane
        const out = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          if (a[2] >= NEAR) out.push(a);
          if ((a[2] < NEAR) !== (b[2] < NEAR)) { const u = (NEAR - a[2]) / (b[2] - a[2]); out.push(a.map((v, j) => v + (b[j] - v) * u)); }
        }
        poly = out;
      }
    }
    // the face's light: its normal, turned to face the lens
    const k = t * 9, P = m.P;
    let n = norm(cross([P[k + 3] - P[k], P[k + 4] - P[k + 1], P[k + 5] - P[k + 2]], [P[k + 6] - P[k], P[k + 7] - P[k + 1], P[k + 8] - P[k + 2]]));
    const toEye = persp ? [E[0] - P[k], E[1] - P[k + 1], E[2] - P[k + 2]] : [-fw[0], -fw[1], -fw[2]];
    if (n[0] * toEye[0] + n[1] * toEye[1] + n[2] * toEye[2] < 0) n = [-n[0], -n[1], -n[2]];
    const lit = 0.58 + 0.42 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    const c = m.col[t], own = c !== 0;
    if (own) { cols[0] = ((c >> 16) & 255) * lit; cols[1] = ((c >> 8) & 255) * lit; cols[2] = (c & 255) * lit; }
    // to the screen: x, y, and what is drawn straight across it (1/z, x/z, y/z, z/z for perspective)
    const S = poly.map((p) => {
      const q = persp ? 1 / p[2] : 1;
      return [W / 2 + p[0] * F * q, H / 2 - p[1] * F * q, persp ? q : -p[2], p[3] * q, p[4] * q, q, p[2]];
    });
    for (let i = 1; i + 1 < S.length; i++) {
      const a = S[0], b = S[i], d = S[i + 1];
      const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      const xa = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), xb = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], d[0])));
      const ya = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), yb = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((b[0] - px) * (d[1] - py) - (b[1] - py) * (d[0] - px)) / area;
        const w1 = ((d[0] - px) * (a[1] - py) - (d[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        // a pixel on an edge goes to one of its faces (a touch of slack so two faces always meet)
        if (w0 < -1e-7 || w1 < -1e-7 || w2 < -1e-7) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * d[2], q = y * W + x;
        if (z <= depth[q]) continue;
        depth[q] = z; id[q] = m.id[t];
        const qq = w0 * a[5] + w1 * b[5] + w2 * d[5];
        dist[q] = persp ? 1 / qq : w0 * a[6] + w1 * b[6] + w2 * d[6];
        let r = cols[0], g = cols[1], bl = cols[2];
        if (!own) {
          const wx = (w0 * a[3] + w1 * b[3] + w2 * d[3]) / qq, wy = (w0 * a[4] + w1 * b[4] + w2 * d[4]) / qq;
          const gc = look(wx, wy, persp ? dist[q] / F < 0.7 : /** @type {number} */ (cam.ortho) > 1.4); // a fine look where a pixel is under a metre
          r = ((gc >> 16) & 255) * lit; g = ((gc >> 8) & 255) * lit; bl = (gc & 255) * lit;
        }
        rgba[q * 4] = r; rgba[q * 4 + 1] = g; rgba[q * 4 + 2] = bl; rgba[q * 4 + 3] = 255;
      }
    }
  }
  // the backdrop, haze, and the lines: round each thing, and where the depth jumps (a fold or a skyline)
  const back = cam.back ?? 0xe9eef2;
  let holes = 0, drawn = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = y * W + x;
    if (id[q] < 0) {
      rgba[q * 4] = (back >> 16) & 255; rgba[q * 4 + 1] = (back >> 8) & 255; rgba[q * 4 + 2] = back & 255; rgba[q * 4 + 3] = 255;
      continue;
    }
    drawn++;
    if (persp) {
      const h = Math.min(0.55, 1 - Math.exp(-dist[q] / 3200));
      for (let c = 0; c < 3; c++) rgba[q * 4 + c] += (((back >> (16 - 8 * c)) & 255) - rgba[q * 4 + c]) * h;
    }
  }
  // a hole: backdrop with the model's ground both above and below it in its column (sky shows only over the model)
  for (let x = 0; x < W; x++) {
    let seen = false, run = 0;
    for (let y = 0; y < H; y++) {
      const q = y * W + x;
      // (only between two bits of the ground: under a tree's crown or a mast's lamps the sky shows by rights)
      if (id[q] >= 0) { if (seen && run && id[q] <= 3) holes += run; seen = id[q] <= 3; run = 0; } else if (seen) run++;
    }
  }
  if (cam.lines !== false) {
    const line = new Uint8Array(W * H);
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const q = y * W + x;
      for (const o of [1, W]) {
        const a = id[q], b = id[q + o];
        if (a < 0 && b < 0) continue;
        const za = dist[q], zb = dist[q + o];
        const jump = a < 0 || b < 0 || (a !== b && !(a <= 1 && b <= 1)) || Math.abs(za - zb) > 0.04 * Math.min(za, zb) + 0.3;
        if (jump) line[za <= zb || b < 0 ? q : q + o] = 1;
      }
    }
    for (let q = 0; q < W * H; q++) if (line[q]) for (let c = 0; c < 3; c++) rgba[q * 4 + c] *= 0.45;
  }
  return { rgba, holes, drawn };
}
