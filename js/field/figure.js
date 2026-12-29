// An athlete in any pose, seen from anywhere: a small skeleton stood in the field's own space and drawn with the runners' proportions
// (render/runner.js), then shaded and outlined in pixels as they are. No faces.

/** @typedef {[number, number, number]} P3 */
/** @typedef {{ x: number, y: number, d: number, k: number }} Pt a point of the picture: d how far off, k pixels a meter there */
/** @typedef {(al: number, ac: number, z?: number) => Pt | null} Lens */
/**
 * What a backdrop is seen from. In the side view: where the takeoff line is, pixels a meter along, pixels a meter across, the foot of the
 * picture, how far in the runway is. From a place in the field: that, which way, and the lens. o: what the field's own places are moved by there.
 * @typedef {{ side: true, line: number, ppm: number, dpm: number, base: number, way: number } | { side?: false, cam: P3, yaw: number, pitch: number, F: number, cx: number, cyS: number, o: [number, number] }} Cam
 */
/** @typedef {{ skin: string, hair: string, hairStyle?: string, shoe: string, band?: boolean }} Look */
/** @typedef {{ primary: string, secondary: string, shorts: string }} Kit */
/** @typedef {{ pitch: number, roll: number, bend: number, twist: number, lh: number, lo: number, lk: number, la: number, rh: number, ro: number, rk: number, ra: number, ls: number, lx: number, le: number, rs: number, rx: number, re: number, head: number }} Pose
 *   all in degrees: pitch, roll the whole body (forward, to the left); bend, twist the back; legs: hip forward, hip out, knee, ankle; arms: shoulder forward, out, elbow */
/** @typedef {{ al: number, ac: number, z: number, yaw: number, feet?: boolean }} At z: the hips' height, or (feet) the ground's under the lower foot */
/** @typedef {{ hand: number, draw: (x: CanvasRenderingContext2D, q: Pt) => void }} Hold */

/** the runway the side view looks at: across the field, and the place along it that Cam's line is */
export const WAY = -29.4, AT = -10;
const D = Math.PI / 180, { sin, cos, max, min, hypot } = Math;
const mixv = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
/** @param {string} hex @param {number} a */
export function shade(hex, a) { const n = parseInt(hex.slice(1), 16), f = (/** @type {number} */ v) => Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

/** where a camera puts a point of the field: al along the straights, ac across them, z up @param {Cam} C @returns {Lens} */
export function lens(C) {
  // (the side view: nothing gets smaller along it, and what is across the field goes up the picture)
  if (C.side) return (al, ac, z = 0) => { const d = C.way + (WAY - ac), k = C.ppm * max(0.6, 1 - d * 0.009); return { x: C.line - (al - AT) * C.ppm, y: C.base - d * C.dpm - z * k, d: 60 + d, k }; };
  const cy = cos(C.yaw), sy = sin(C.yaw), cp = cos(C.pitch), sp = sin(C.pitch), [X, Y, Z] = C.cam, [oa, oc] = C.o;
  return (al, ac, z = 0) => { const dx = al + oa - X, dy = ac + oc - Y, dz = z - Z, f = dx * cy + dy * sy, d = f * cp - dz * sp; return d < 0.2 ? null : { x: C.cx + ((dx * sy - dy * cy) * C.F) / d, y: C.cyS - ((f * sp + dz * cp) * C.F) / d, d, k: C.F / d }; };
}

/** @type {Pose} */
const REST = { pitch: 0, roll: 0, bend: 2, twist: 0, lh: 2, lo: 3, lk: 4, la: 0, rh: 2, ro: 3, rk: 4, ra: 0, ls: 4, lx: 8, le: 12, rs: 4, rx: 8, re: 12, head: 0 };
const JOINTS = /** @type {(keyof Pose)[]} */ (Object.keys(REST));
/** @param {Partial<Pose>} o @returns {Pose} */
export const pose = (o) => ({ ...REST, ...o });
/** between two poses @param {Pose} a @param {Pose} b @param {number} t @returns {Pose} */
export function blend(a, b, t) { const o = { ...a }; for (const k of JOINTS) o[k] = mixv(a[k], b[k], t); return o; }
const ease = (/** @type {number} */ t) => t * t * (3 - 2 * t);
/** through a list of [when, pose] @param {[number, Pose][]} L @param {number} t */
export function along(L, t) {
  if (t <= L[0][0]) return L[0][1];
  for (let i = 1; i < L.length; i++) if (t < L[i][0]) return blend(L[i - 1][1], L[i][1], ease((t - L[i - 1][0]) / (L[i][0] - L[i - 1][0])));
  return L[L.length - 1][1];
}
/** running, as the runners do: ph the stride (a whole one is two steps; the left foot is down at 0) @param {number} ph @param {number} [hard] 0 to 1 @param {number} [lean] */
export function running(ph, hard = 1, lean = 6) {
  const amp = 0.42 + hard * 0.3, leg = (/** @type {number} */ p) => { const a = amp * sin(p) + 0.1, sw = max(0, cos(p + 0.9)); return [a / D, (0.22 + (1.2 + hard * 0.75) * sw * sw) / D, -12 - 20 * sw]; };
  const arm = (/** @type {number} */ p) => { const s = sin(p - 0.39); return [(-0.1 - (0.55 + hard * 0.35) * s) / D, (1.6 - 0.35 * s) / D]; };
  const L = leg(ph), R = leg(ph + Math.PI), a = arm(ph), b = arm(ph + Math.PI);
  return pose({ bend: lean, lh: L[0], lk: L[1], la: L[2], lo: 1, rh: R[0], rk: R[1], ra: R[2], ro: 1, ls: a[0], le: a[1], lx: 9, rs: b[0], re: b[1], rx: 9, twist: 9 * sin(ph) });
}

/** @param {P3} a @param {P3} b @param {number} s @returns {P3} */
const add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
/** two directions mixed @param {P3} a @param {number} s @param {P3} b @param {number} t @returns {P3} */
const two = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
/** @param {P3} a @param {P3} b @param {number} t @returns {P3} */
const at3 = (a, b, t) => [mixv(a[0], b[0], t), mixv(a[1], b[1], t), mixv(a[2], b[2], t)];
/** @typedef {{ k: number, hip: P3, neck: P3, head: P3, face: P3, up: P3, Lt: P3, L: P3, legs: { H: P3, K: P3, N: P3, T: P3 }[], arms: { S: P3, E: P3, W: P3 }[] }} Body where every joint is: hip, knee, ankle, toe; shoulder, elbow, wrist; the left first */
/** @param {Pose} P @param {At} at @param {number} [h] how tall, m @returns {Body} */
export function joints(P, at, h = 1.78) {
  const k = h / 1.75, y = at.yaw, U0 = /** @type {P3} */ ([0, 0, 1]), F0 = /** @type {P3} */ ([cos(y), sin(y), 0]), L0 = /** @type {P3} */ ([-sin(y), cos(y), 0]);
  const p = P.pitch * D, r = P.roll * D, U1 = two(U0, cos(p), F0, sin(p)), F = two(F0, cos(p), U0, -sin(p)), U = two(U1, cos(r), L0, sin(r)), L = two(L0, cos(r), U1, -sin(r));
  const b = P.bend * D, tw = P.twist * D, Ut = two(U, cos(b), F, sin(b)), Fb = two(F, cos(b), U, -sin(b)), Lt = two(L, cos(tw), Fb, -sin(tw)), Ft = two(Fb, cos(tw), L, sin(tw));
  let hip = /** @type {P3} */ ([at.al, at.ac, at.z]);
  const leg = (/** @type {number} */ s, /** @type {[number, number, number, number]} */ [a, o, kn, an]) => {
    const A = a * D, O = o * D, dir = (/** @type {number} */ t) => add(two(U, -cos(t) * cos(O), F, sin(t) * cos(O)), L, s * sin(O)), H = add(hip, L, s * 0.085 * k), K = add(H, dir(A), 0.45 * k), N = add(K, dir(A - kn * D), 0.45 * k);
    return { H, K, N, T: add(N, dir(A - kn * D + (82 + an) * D), 0.2 * k) };
  };
  const both = () => [leg(1, [P.lh, P.lo, P.lk, P.la]), leg(-1, [P.rh, P.ro, P.rk, P.ra])];
  let legs = both();
  if (at.feet) { const low = min(...legs.map((q) => min(q.N[2] - 0.05 * k, q.T[2] - 0.02))); hip = [hip[0], hip[1], hip[2] + at.z - low]; legs = both(); }
  const neck = add(hip, Ut, 0.5 * k), hd = P.head * D, up = two(Ut, cos(hd), Ft, sin(hd)), head = add(neck, up, 0.17 * k), face = two(Ft, cos(hd), Ut, -sin(hd));
  const arm = (/** @type {number} */ s, /** @type {[number, number, number]} */ [a, o, e]) => { const A = a * D, O = o * D, dir = (/** @type {number} */ t) => add(two(Ut, -cos(t) * cos(O), Ft, sin(t) * cos(O)), Lt, s * sin(O)), S = add(add(neck, Lt, s * 0.175 * k), Ut, -0.045 * k), E = add(S, dir(A), 0.28 * k); return { S, E, W: add(E, dir(A + e * D), 0.27 * k) }; };
  return { k, hip, neck, head, face, up, Lt, L, legs, arms: [arm(1, [P.ls, P.lx, P.le]), arm(-1, [P.rs, P.rx, P.re])] };
}

/** what the parts of a body are painted with: where a point goes, and a limb's piece between two of them */
class Brush {
  /** @param {CanvasRenderingContext2D} x @param {Lens} pt @param {number} w */
  constructor(x, pt, w) { this.x = x; this.pt = pt; this.w = w; this.thick = 1; }
  /** @param {P3} p */
  at(p) { return this.pt(p[0], p[1], p[2]); }
  /** @param {P3} p */
  far(p) { return this.at(p)?.d ?? 0; }
  /** @param {P3} a @param {P3} b @param {number} wa @param {number} wb @param {string} col */
  seg(a, b, wa, wb, col) {
    const A = this.at(a), B = this.at(b), x = this.x; if (!A || !B) return; const dx = B.x - A.x, dy = B.y - A.y, l = hypot(dx, dy) || 1e-3, nx = -dy / l, ny = dx / l, s = (this.w * this.thick) / 2, ra = wa * s, rb = wb * s;
    x.fillStyle = col; x.beginPath(); x.arc(A.x, A.y, ra, 0, 7); x.arc(B.x, B.y, rb, 0, 7); x.fill();
    x.beginPath(); x.moveTo(A.x + nx * ra, A.y + ny * ra); x.lineTo(B.x + nx * rb, B.y + ny * rb); x.lineTo(B.x - nx * rb, B.y - ny * rb); x.lineTo(A.x - nx * ra, A.y - ny * ra); x.fill();
  }
  /** @param {number} X @param {number} Y @param {number} r @param {string} col */
  disc(X, Y, r, col) { const x = this.x; x.fillStyle = col; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); }
  /** @param {string} col @param {number} lw @param {{ x: number, y: number }[]} P */
  poly(col, lw, P) { const x = this.x; x.fillStyle = x.strokeStyle = col; x.lineWidth = lw * this.w; x.beginPath(); P.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); x.closePath(); x.fill(); x.stroke(); }
}
/** @param {Brush} b @param {Body} J @param {Look} look @param {Kit} kit */
function torso(b, J, look, kit) {
  const s = 0.135 * J.k, hw = 0.082 * J.k, A = [add(J.hip, J.L, hw), add(J.neck, J.Lt, s), add(J.neck, J.Lt, -s), add(J.hip, J.L, -hw)].map((p) => b.at(p)); if (A.some((q) => !q)) return;
  const [a, c, d, e] = /** @type {Pt[]} */ (A), lerp = (/** @type {Pt} */ p, /** @type {Pt} */ q, /** @type {number} */ t) => ({ x: mixv(p.x, q.x, t), y: mixv(p.y, q.y, t) });
  const band = (/** @type {number} */ t0, /** @type {number} */ t1) => [lerp(a, c, t0), lerp(a, c, t1), lerp(e, d, t1), lerp(e, d, t0)];
  b.seg(at3(J.neck, J.head, -0.1), at3(J.neck, J.head, 0.6), 0.09, 0.085, shade(look.skin, -0.12));
  b.poly(kit.primary, 0.15, band(0.1, 0.9)); b.poly(kit.secondary, 0.028, band(0.62, 0.72)); b.poly(kit.shorts, 0.16, band(-0.02, 0.1));
}
/** the hair behind the head: a pony tail or a bun @param {Brush} b @param {Body} J @param {Look} look @param {Pt} back @param {number} r */
function tail(b, J, look, back, r) {
  const k = J.k, p = (/** @type {number} */ f, /** @type {number} */ u) => b.at(add(add(J.head, J.face, f * k), J.up, u * k)), x = b.x;
  if (/pony|braid|long/.test(look.hairStyle ?? '')) { const t1 = p(-0.15, 0.05), t2 = p(-0.24, -0.09); if (t1 && t2) { x.strokeStyle = look.hair; x.lineWidth = r * 0.62; x.beginPath(); x.moveTo(back.x, back.y); x.quadraticCurveTo(t1.x, t1.y, t2.x, t2.y); x.stroke(); } }
  if (look.hairStyle === 'bun') { const t = p(-0.1, 0.1); if (t) b.disc(t.x, t.y, r * 0.5, look.hair); }
}
/** @param {Brush} b @param {Body} J @param {Look} look @param {Kit} kit */
function head(b, J, look, kit) {
  const k = J.k, x = b.x, r = 0.112 * b.w, c = b.at(J.head), f = b.at(add(J.head, J.face, 0.07 * k)), back = b.at(add(J.head, J.face, -0.05 * k)), top = b.at(add(J.head, J.up, 0.035 * k)); if (!c || !f || !back || !top) return;
  const toward = c.d - f.d; tail(b, J, look, back, r); b.disc(c.x, c.y, r, look.skin); if (look.hairStyle === 'bald') return;
  x.save(); x.beginPath(); x.arc(c.x, c.y, r * (/curly|afro/.test(look.hairStyle ?? '') ? 1.2 : 1.05), 0, 7); x.clip();
  if (toward < 0.02) b.disc(c.x + (top.x - c.x) * 0.4, c.y + (top.y - c.y) * 0.4, r * 1.2, look.hair);
  else { b.disc(c.x + (back.x - c.x) * 0.55 + (top.x - c.x) * 0.75, c.y + (back.y - c.y) * 0.55 + (top.y - c.y) * 0.75, r * 1.02, look.hair); b.disc(c.x + (f.x - c.x) * 0.72 - (top.x - c.x) * 0.5, c.y + (f.y - c.y) * 0.72 - (top.y - c.y) * 0.5, r * 0.82, look.skin); }
  x.restore(); if (!look.band) return;
  const side = (/** @type {number} */ s) => b.at(add(add(J.head, J.Lt, s * k), J.up, 0.035 * k)), A = side(0.1), B = side(-0.1), m = b.at(add(add(J.head, J.face, (toward > 0 ? 0.1 : -0.1) * k), J.up, 0.03 * k));
  if (A && B && m) { x.strokeStyle = kit.secondary; x.lineWidth = r * 0.26; x.beginPath(); x.moveTo(A.x, A.y); x.quadraticCurveTo(m.x, m.y, B.x, B.y); x.stroke(); }
}
/** the figure @param {CanvasRenderingContext2D} x @param {Lens} pt @param {Body} J @param {{ look: Look, kit: Kit }} who @param {Hold} [hold] what's in a hand */
export function paint(x, pt, J, { look, kit }, hold) {
  const H = pt(J.hip[0], J.hip[1], J.hip[2]); if (!H) return;
  const b = new Brush(x, pt, H.k * J.k), mid = H.d; b.thick = max(1, min(1.3, 1 + (60 - H.k) / 160)); x.lineCap = 'round'; x.lineJoin = 'round';
  /** @type {[number, () => void][]} */ const parts = [];
  for (const { H: h, K, N, T } of J.legs) {
    const dim = b.far(at3(h, N, 0.4)) > mid + 0.035 ? -0.27 : 0, skin = shade(look.skin, dim), calf = at3(K, N, 0.35);
    parts.push([b.far(at3(h, N, 0.5)), () => { b.seg(h, K, 0.165, 0.105, skin); b.seg(K, calf, 0.105, 0.112, skin); b.seg(calf, N, 0.112, 0.066, skin); b.seg(at3(K, N, 0.82), N, 0.075, 0.07, shade('#f1efe8', dim)); b.seg(N, T, 0.09, 0.07, shade(look.shoe, dim)); b.seg(h, at3(h, K, 0.42), 0.205, 0.185, shade(kit.shorts, dim)); }]);
  }
  for (const { S, E, W } of J.arms) {
    const dim = b.far(at3(S, W, 0.4)) > b.far(J.neck) + 0.04 ? -0.27 : 0, skin = shade(look.skin, dim);
    parts.push([b.far(at3(S, W, 0.5)), () => { b.seg(S, E, 0.098, 0.072, skin); b.seg(E, W, 0.072, 0.056, skin); b.seg(at3(E, W, 0.97), at3(E, W, 1.12), 0.075, 0.065, skin); b.seg(S, at3(S, E, 0.16), 0.112, 0.1, shade(kit.primary, dim)); }]);
  }
  parts.push([b.far(at3(J.hip, J.neck, 0.5)), () => torso(b, J, look, kit)], [b.far(J.head) - 0.01, () => head(b, J, look, kit)]);
  if (hold) { const { W, E } = J.arms[hold.hand], q = b.at(at3(E, W, 1.35)); if (q) parts.push([q.d - 0.03, () => hold.draw(x, q)]); }
  parts.sort((p, q) => q[0] - p[0]); for (const [, f] of parts) f();
}

/** @param {number} v a color, a b g r @param {number} f */
const tone = (v, f) => ((0xff000000 | (min(255, ((v >> 16) & 255) * f) << 16) | (min(255, ((v >> 8) & 255) * f) << 8) | min(255, (v & 255) * f)) >>> 0);
/** hard pixels, a light from the upper left, and a dark outline @param {CanvasRenderingContext2D} x @param {number[]} box */
export function pixels(x, box) {
  const W = x.canvas.width, H = x.canvas.height, bx = max(0, Math.floor(box[0])), by = max(0, Math.floor(box[1])), bw = min(W - bx, Math.ceil(box[2])), bh = min(H - by, Math.ceil(box[3])); if (bw < 3 || bh < 3) return;
  const I = x.getImageData(bx, by, bw, bh), d = I.data, on = new Uint8Array((bw + 2) * (bh + 2)), w2 = bw + 2, src = new Uint32Array(d.buffer.slice(0)), out = new Uint32Array(d.buffer);
  for (let y = 0; y < bh; y++) for (let X = 0; X < bw; X++) on[(y + 1) * w2 + X + 1] = d[(y * bw + X) * 4 + 3] > 110 ? 1 : 0;
  for (let y = 0; y < bh; y++) for (let X = 0; X < bw; X++) {
    const i = y * bw + X, o = (y + 1) * w2 + X + 1, L = on[o - 1], R = on[o + 1], U = on[o - w2], B = on[o + w2]; let v = 0;
    if (on[o]) { let f = 1; if (!U || !L) f = 1.13; else if (!R || !B) f = 0.8; v = tone(src[i], f); }
    else if (L || R || U || B) { let n = i + bw; if (L) n = i - 1; else if (R) n = i + 1; else if (U) n = i - bw; v = tone(src[n], 0.3); }
    out[i] = v;
  }
  x.putImageData(I, bx, by);
}
