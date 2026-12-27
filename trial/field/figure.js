// An athlete in any pose, seen from anywhere: a small skeleton stood in the field's own space and drawn with the game's proportions
// (js/render/runner.js), then shaded and outlined in pixels as the game's people are. No faces.

/** the long jump's: where its line is, along and across the field */
export const LINE = -10, WAY = -29.4;
const D = Math.PI / 180, { sin, cos, max, min, hypot } = Math;
const mixv = (a, b, t) => a + (b - a) * t;
export function shade(hex, a) { const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

/** where a camera puts a point of the field: al along the straights, ac across them, z up. @param {{ cam: number[], yaw: number, pitch: number, F: number, cx: number, cyS: number }} C */
export function lens(C) {
  // (the game's side view: no nearer, no further, but what is across the field goes up the picture)
  if (C.side) return (al, ac, z) => { const d = C.way + (WAY - ac), k = C.ppm * max(0.6, 1 - d * 0.009); return { x: C.line - (al - LINE) * C.ppm, y: C.base - d * C.dpm - z * k, d: 60 + d, k }; };
  const cy = cos(C.yaw), sy = sin(C.yaw), cp = cos(C.pitch), sp = sin(C.pitch), [X, Y, Z] = C.cam;
  return (al, ac, z) => { const dx = al - X, dy = ac - Y, dz = z - Z, f = dx * cy + dy * sy, d = f * cp - dz * sp; return d < 0.2 ? null : { x: C.cx + ((dx * sy - dy * cy) * C.F) / d, y: C.cyS - ((f * sp + dz * cp) * C.F) / d, d, k: C.F / d }; };
}

/** a pose, all in degrees: pitch, roll the whole body (forward, to the left); bend, twist the back; legs: hip forward, hip out, knee, ankle; arms: shoulder forward, out, elbow */
export const REST = { pitch: 0, roll: 0, bend: 2, twist: 0, lh: 2, lo: 3, lk: 4, la: 0, rh: 2, ro: 3, rk: 4, ra: 0, ls: 4, lx: 8, le: 12, rs: 4, rx: 8, re: 12, head: 0 };
export const pose = (o) => ({ ...REST, ...o });
/** between two poses @returns {typeof REST} */
export const blend = (a, b, t) => { const o = {}; for (const k in REST) o[k] = mixv(a[k], b[k], t); return o; };
const ease = (t) => t * t * (3 - 2 * t);
/** through a list of [when, pose] @param {[number, typeof REST][]} L @param {number} t */
export function along(L, t) {
  if (t <= L[0][0]) return L[0][1];
  for (let i = 1; i < L.length; i++) if (t < L[i][0]) return blend(L[i - 1][1], L[i][1], ease((t - L[i - 1][0]) / (L[i][0] - L[i - 1][0])));
  return L[L.length - 1][1];
}
/** running, as the game's runners do: ph the stride (a whole one is two steps; the left foot is down at 0), hard 0 to 1 */
export function running(ph, hard = 1, lean = 6) {
  const amp = 0.42 + hard * 0.3, leg = (p) => { const a = amp * sin(p) + 0.1, sw = max(0, cos(p + 0.9)); return [a / D, (0.22 + (1.2 + hard * 0.75) * sw * sw) / D, -12 - 20 * sw]; };
  const arm = (p) => { const s = sin(p - 0.39); return [(-0.1 - (0.55 + hard * 0.35) * s) / D, (1.6 - 0.35 * s) / D]; };
  const L = leg(ph), R = leg(ph + Math.PI), a = arm(ph), b = arm(ph + Math.PI);
  return pose({ bend: lean, lh: L[0], lk: L[1], la: L[2], lo: 1, rh: R[0], rk: R[1], ra: R[2], ro: 1, ls: a[0], le: a[1], lx: 9, rs: b[0], re: b[1], rx: 9, twist: 9 * sin(ph) });
}

const add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const lin = (...p) => { const o = [0, 0, 0]; for (let i = 0; i < p.length; i += 2) for (let j = 0; j < 3; j++) o[j] += p[i][j] * p[i + 1]; return o; };
/** where every joint is. at: { al, ac, z, yaw } z: the hips' height, or (feet: true) the ground's under the lower foot */
export function joints(P, at, h = 1.78) {
  const k = h / 1.75, y = at.yaw, F0 = [cos(y), sin(y), 0], L0 = [-sin(y), cos(y), 0], U0 = [0, 0, 1];
  const p = P.pitch * D, r = P.roll * D, U1 = lin(U0, cos(p), F0, sin(p)), F = lin(F0, cos(p), U0, -sin(p)), U = lin(U1, cos(r), L0, sin(r)), L = lin(L0, cos(r), U1, -sin(r));
  const b = P.bend * D, tw = P.twist * D, Ut = lin(U, cos(b), F, sin(b)), Fb = lin(F, cos(b), U, -sin(b)), Lt = lin(L, cos(tw), Fb, -sin(tw)), Ft = lin(Fb, cos(tw), L, sin(tw));
  let hip = [at.al, at.ac, at.z];
  const leg = (s, a, o, kn, an) => { const A = a * D, O = o * D, dir = (t) => lin(U, -cos(t) * cos(O), F, sin(t) * cos(O), L, s * sin(O)), H = add(hip, L, s * 0.085 * k), K = add(H, dir(A), 0.45 * k), N = add(K, dir(A - kn * D), 0.45 * k), T = add(N, dir(A - kn * D + (90 - 8 + an) * D), 0.2 * k); return { H, K, N, T }; };
  let l = leg(1, P.lh, P.lo, P.lk, P.la), q = leg(-1, P.rh, P.ro, P.rk, P.ra);
  if (at.feet) { const low = min(l.N[2] - 0.05 * k, l.T[2] - 0.02, q.N[2] - 0.05 * k, q.T[2] - 0.02), dz = at.z - low; hip = [hip[0], hip[1], hip[2] + dz]; l = leg(1, P.lh, P.lo, P.lk, P.la); q = leg(-1, P.rh, P.ro, P.rk, P.ra); }
  const neck = add(hip, Ut, 0.5 * k), hd = P.head * D, up = lin(Ut, cos(hd), Ft, sin(hd)), head = add(neck, up, 0.17 * k), face = lin(Ft, cos(hd), Ut, -sin(hd));
  const arm = (s, a, o, e) => { const A = a * D, O = o * D, dir = (t) => lin(Ut, -cos(t) * cos(O), Ft, sin(t) * cos(O), Lt, s * sin(O)), S = add(add(neck, Lt, s * 0.175 * k), Ut, -0.045 * k), E = add(S, dir(A), 0.28 * k), W = add(E, dir(A + e * D), 0.27 * k); return { S, E, W }; };
  return { k, hip, neck, head, face, up, Lt, L, legs: [l, q], arms: [arm(1, P.ls, P.lx, P.le), arm(-1, P.rs, P.rx, P.re)] };
}

/** the figure, on a canvas whose pixels are 1 / s of the lens's @param {CanvasRenderingContext2D} x @param {ReturnType<typeof lens>} pt */
export function paint(x, pt, J, look, kit, { hold } = {}) {
  const Q = (p) => pt(p[0], p[1], p[2]), k = J.k, H = Q(J.hip); if (!H) return;
  const w = H.k * k, thick = max(1, min(1.3, 1 + (60 - H.k) / 160)), parts = [];
  x.lineCap = 'round'; x.lineJoin = 'round';
  const seg = (a, b, wa, wb, col) => { const A = Q(a), B = Q(b); if (!A || !B) return; const dx = B.x - A.x, dy = B.y - A.y, l = hypot(dx, dy) || 1e-3, nx = -dy / l, ny = dx / l, ra = wa * w * thick / 2, rb = wb * w * thick / 2; x.fillStyle = col; x.beginPath(); x.arc(A.x, A.y, ra, 0, 7); x.arc(B.x, B.y, rb, 0, 7); x.fill(); x.beginPath(); x.moveTo(A.x + nx * ra, A.y + ny * ra); x.lineTo(B.x + nx * rb, B.y + ny * rb); x.lineTo(B.x - nx * rb, B.y - ny * rb); x.lineTo(A.x - nx * ra, A.y - ny * ra); x.fill(); };
  const at = (a, b, t) => [mixv(a[0], b[0], t), mixv(a[1], b[1], t), mixv(a[2], b[2], t)], dep = (p) => Q(p)?.d ?? 0, mid = H.d;
  for (const { H: h, K, N, T } of J.legs) { const far = dep(at(h, N, 0.4)) > mid + 0.035, c = (v) => shade(v, far ? -0.27 : 0);
    parts.push([dep(at(h, N, 0.5)), () => { seg(h, K, 0.165, 0.105, c(look.skin)); seg(K, at(K, N, 0.35), 0.105, 0.112, c(look.skin)); seg(at(K, N, 0.35), N, 0.112, 0.066, c(look.skin)); seg(at(K, N, 0.82), N, 0.075, 0.07, c('#f1efe8')); seg(N, T, 0.09, 0.07, c(look.shoe)); seg(h, at(h, K, 0.42), 0.205, 0.185, c(kit.shorts)); }]); }
  for (const { S, E, W } of J.arms) { const far = dep(at(S, W, 0.4)) > dep(J.neck) + 0.04, c = (v) => shade(v, far ? -0.27 : 0);
    parts.push([dep(at(S, W, 0.5)), () => { seg(S, E, 0.098, 0.072, c(look.skin)); seg(E, W, 0.072, 0.056, c(look.skin)); seg(at(E, W, 0.97), at(E, W, 1.12), 0.075, 0.065, c(look.skin)); seg(S, at(S, E, 0.16), 0.112, 0.1, c(kit.primary)); }]); }
  parts.push([dep(at(J.hip, J.neck, 0.5)), () => {
    const s = 0.135 * k, hw = 0.082 * k, A = [add(J.hip, J.L, hw), add(add(J.neck, J.Lt, s), J.Lt, 0), add(J.neck, J.Lt, -s), add(J.hip, J.L, -hw)].map(Q); if (A.some((q) => !q)) return;
    seg(at(J.neck, J.head, -0.1), at(J.neck, J.head, 0.6), 0.09, 0.085, shade(look.skin, -0.12));
    const poly = (col, lw, P) => { x.fillStyle = x.strokeStyle = col; x.lineWidth = lw * w; x.beginPath(); P.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); x.closePath(); x.fill(); x.stroke(); };
    const lerp = (a, b, t) => ({ x: mixv(a.x, b.x, t), y: mixv(a.y, b.y, t) });
    poly(kit.primary, 0.15, [lerp(A[0], A[1], 0.1), lerp(A[0], A[1], 0.9), lerp(A[3], A[2], 0.9), lerp(A[3], A[2], 0.1)]);
    poly(kit.secondary, 0.028, [lerp(A[0], A[1], 0.62), lerp(A[0], A[1], 0.72), lerp(A[3], A[2], 0.72), lerp(A[3], A[2], 0.62)]);
    poly(kit.shorts, 0.16, [lerp(A[0], A[1], -0.02), lerp(A[0], A[1], 0.1), lerp(A[3], A[2], 0.1), lerp(A[3], A[2], -0.02)]);
  }]);
  parts.push([dep(J.head) - 0.01, () => {
    const c = Q(J.head), r = 0.112 * w; if (!c) return;
    const f = Q(add(J.head, J.face, 0.07 * k)), back = Q(add(J.head, J.face, -0.05 * k)), top = Q(add(J.head, J.up, 0.035 * k)), toward = c.d - f.d; if (!f || !back || !top) return;
    const disc = (X, Y, R, col) => { x.fillStyle = col; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); };
    if (look.hairStyle === 'pony') { const t1 = Q(add(add(J.head, J.face, -0.15 * k), J.up, 0.05 * k)), t2 = Q(add(add(J.head, J.face, -0.24 * k), J.up, -0.09 * k)); if (t1 && t2) { x.strokeStyle = look.hair; x.lineWidth = r * 0.62; x.beginPath(); x.moveTo(back.x, back.y); x.quadraticCurveTo(t1.x, t1.y, t2.x, t2.y); x.stroke(); } }
    if (look.hairStyle === 'bun') { const t = Q(add(add(J.head, J.face, -0.1 * k), J.up, 0.1 * k)); if (t) disc(t.x, t.y, r * 0.5, look.hair); }
    disc(c.x, c.y, r, look.skin);
    const hx = c.x + (back.x - c.x) * 0.55 + (top.x - c.x) * 0.75, hy = c.y + (back.y - c.y) * 0.55 + (top.y - c.y) * 0.75;
    x.save(); x.beginPath(); x.arc(c.x, c.y, r * (look.hairStyle === 'curly' ? 1.18 : 1.05), 0, 7); x.clip();
    if (toward < 0.02) disc(c.x + (top.x - c.x) * 0.4, c.y + (top.y - c.y) * 0.4, r * 1.2, look.hair); else { disc(hx, hy, r * 1.02, look.hair); disc(c.x + (f.x - c.x) * 0.72 - (top.x - c.x) * 0.5, c.y + (f.y - c.y) * 0.72 - (top.y - c.y) * 0.5, r * 0.82, look.skin); }
    x.restore();
    if (look.band) { x.strokeStyle = kit.secondary; x.lineWidth = r * 0.26; const a = Q(add(add(J.head, J.Lt, 0.1 * k), J.up, 0.035 * k)), b = Q(add(add(J.head, J.Lt, -0.1 * k), J.up, 0.035 * k)), m = Q(add(add(J.head, J.face, toward > 0 ? 0.1 * k : -0.1 * k), J.up, 0.03 * k)); if (a && b && m) { x.beginPath(); x.moveTo(a.x, a.y); x.quadraticCurveTo(m.x, m.y, b.x, b.y); x.stroke(); } }
  }]);
  if (hold) { const W = J.arms[hold.hand].W, E = J.arms[hold.hand].E, p = add(W, lin(W, 1, E, -1), 0.35), q = Q(p); if (q) parts.push([q.d - 0.03, () => hold.draw(x, q)]); }
  parts.sort((a, b) => b[0] - a[0]);
  for (const [, f] of parts) f();
}

/**
 * Hard pixels, a light from the upper left, and a dark outline: what the game does to its people.
 * @param {CanvasRenderingContext2D} x @param {number[]} box
 */
export function pixels(x, [bx, by, bw, bh], light = -1) {
  const W = x.canvas.width, H = x.canvas.height; bx = max(0, Math.floor(bx)); by = max(0, Math.floor(by)); bw = min(W - bx, Math.ceil(bw)); bh = min(H - by, Math.ceil(bh)); if (bw < 3 || bh < 3) return;
  const I = x.getImageData(bx, by, bw, bh), d = I.data, on = new Uint8Array(bw * bh), src = new Uint32Array(d.buffer.slice(0)), out = new Uint32Array(d.buffer);
  for (let i = 0; i < on.length; i++) on[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  const tone = (v, f) => { const r = min(255, (v & 255) * f), g = min(255, ((v >> 8) & 255) * f), b = min(255, ((v >> 16) & 255) * f); return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; };
  for (let y = 0; y < bh; y++) for (let X = 0; X < bw; X++) {
    const i = y * bw + X, L = X && on[i - 1], R = X < bw - 1 && on[i + 1], U = y && on[i - bw], B = y < bh - 1 && on[i + bw];
    if (on[i]) { const lit = light < 0 ? L : R, dark = light < 0 ? R : L; out[i] = tone(src[i], !U || !lit ? 1.13 : !dark || !B ? 0.8 : 1); } else if (L || R || U || B) { const n = L ? i - 1 : R ? i + 1 : U ? i - bw : i + bw; out[i] = tone(src[n], 0.3); } else out[i] = 0;
  }
  x.putImageData(I, bx, by);
}
