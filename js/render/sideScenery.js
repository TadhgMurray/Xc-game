// The side view of a cross country race: the sky, the layered tree lines, the field (patchy,
// mown and trampled grass, fallen leaves), the running line worn to earth or churned to mud,
// long shadows, the crowd and the race-day furniture (team tents, parked buses, banners,
// distance boards, the start boxes). scene.js calls in here from small hooks; track and
// indoor races never build any of this.
//
// Everything is seeded from the course and the position on it (or built once into canvases),
// so nothing shimmers from frame to frame and the per-frame cost stays small.

import { clamp, lerp, mix, shade, rgba, RNG, luminance } from '../util.js';
import { drawSpectator, drawSpectatorFront, roundRect } from './runner.js';

const TAU = Math.PI * 2;
const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
// smooth value noise along one axis, 0..1
const vn = (t, salt) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return H1(i, salt) * (1 - u) + H1(i + 1, salt) * u; };

const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#8a8f3a', '#a8662a', '#c97a2c'];
const LEAF = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#9a5a26', '#7a4a22', '#c9a23a'];
const UMBRELLAS = ['#1d3557', '#e63946', '#2a9d8f', '#f1faee', '#111111', '#f4a261', '#264653'];
const CARS = ['#b8bcc2', '#2b2d31', '#8c1c22', '#1f3b63', '#e8e6e1', '#5a6168', '#2f4f3a', '#9a9da2'];
const TRAILS = new Set(['dirt', 'woods', 'gravel', 'sand', 'mud']);
const PAR_FIELD = 0.45; // parallax of the far edge of the field (tents, buses)

// what the sky is doing today: 'clear', 'overcast', 'rain' or 'fog'
export function skyKind(sc) {
  const fc = sc.race?.weather?.fc;
  if (fc) return fc.sky === 'fog' ? 'fog' : fc.rain0 > 0.05 ? 'rain' : fc.sky === 'clear' ? 'clear' : 'overcast';
  const w = sc.course.weather;
  return w === 'clear' ? 'clear' : w === 'fog' ? 'fog' : w === 'rain' || w === 'drizzle' ? 'rain' : 'overcast';
}

// ------------------------------------------------------------------ build (once per layout)
export function buildSide(sc) {
  const { H, theme: th, course } = sc;
  sc.side = null;
  if (course.track || course.indoor) return;
  const S = { real: sc.gfx === 'real' };
  blurCopy.off = !!sc.pixel;
  sc.side = S;
  S.sky = skyKind(sc);
  S.cool = mix(th.sky[1], '#a3b3c6', 0.45); // air: paler and a little bluer with distance
  S.us = course.country === 'USA';
  S.teams = Object.values(sc.race?.teams || {}).filter((t) => t && t.colors && t.colors[0]);
  S.clouds = makeClouds(sc, S, 2200, Math.round(H * 0.42));
  S.far = hazeCopy(sc.farTreeTile, S.cool, S.sky === 'fog' ? 0.35 : 0.2);
  S.mid = makeMidTrees(sc, S, 2200, Math.round(H * 0.17));
  S.blobs = makeBlobs(sc, S);
  S.litter = th.leaves ? [0, 1, 2].map((i) => makeLitter(sc, i)) : null;
  S.shadow = S.sky === 'clear' ? [0, 1].map((i) => makeShadow(sc, i)) : null;
  S.clusters = makeClusters(sc, S);
  S.canopy = sc.track.sections.some((x) => x.terrain === 'woods') ? makeCanopy(sc, S) : null;
  S.soil = [mix(th.dirt, '#e2d6bc', 0.3), shade(th.dirt, -0.3), mix(th.dirt, '#3b3a2a', 0.35)].map((col, i) => softBlob(col, S.real ? 0.2 : 0.26, sc.seed + 90 + i, S.real ? 3 : 2));
  // more tree shapes than the six the chase view shares, and a second kind mixed in
  const kinds = sc.treeKinds;
  S.main = kinds.flatMap((k) => sc.sprites[k]);
  const hPx = Math.round(sc.basePpm * 13 * sc.dpr);
  for (let i = 0; i < 3; i++) S.main.push(sc.makeTree(kinds[0], new RNG(sc.seed + 900 + i * 31), hPx));
  const alt = { conifer: 'bare', poplar: 'bare' }[th.trees];
  S.altP = { conifer: 0.2, poplar: 0.3 }[th.trees] || 0;
  S.alt = alt ? [0, 1, 2].map((i) => sc.makeTree(alt, new RNG(sc.seed + 950 + i * 37), hPx)) : null;
}

function hazeCopy(c, col, a) {
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
  const x = o.getContext('2d');
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = rgba(col, a); x.fillRect(0, 0, o.width, o.height);
  return o;
}
function blurCopy(c, px) {
  if (blurCopy.off) return c; // the pixel style: hard edges, never a blur
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
  const x = o.getContext('2d'); x.filter = `blur(${px}px)`; x.drawImage(c, 0, 0); x.filter = 'none';
  return o;
}

// Clouds with shape: fair-weather cumulus (bright heaped tops, flat grey bases) under a
// clear sky; a deck of stratocumulus cells with darker undersides when it's overcast, lower
// and darker in rain. Smaller and flatter toward the horizon.
function makeClouds(sc, S, w, h) {
  const [c, x] = sc.canvas(w, h);
  const R = new RNG(sc.seed + 5), th = sc.theme, k = S.sky;
  if (k === 'fog') return c;
  const wrap = (fn) => { for (const dx of [-w, 0, w]) { x.save(); x.translate(dx, 0); fn(); x.restore(); } };
  if (k === 'clear') {
    const shadow = mix(th.sky[0], '#8f9aab', 0.55), lit = mix('#ffffff', th.sun[2], 0.25);
    for (let i = 0; i < 10; i++) {
      const t = R.next(), yb = h * (0.22 + 0.62 * Math.pow(t, 0.8)), size = (1 - t * 0.6) * R.range(40, 105), cx = R.range(0, w);
      const puffs = [], n = 6 + R.int(0, 6);
      for (let j = 0; j < n; j++) {
        const u = R.range(-1, 1), r = size * R.range(0.3, 0.55) * (1 - Math.abs(u) * 0.45);
        puffs.push([cx + u * size * 1.15, yb - r * R.range(0.35, 0.9) - (1 - Math.abs(u)) * size * 0.28, r]);
      }
      const flat = 1 - t * 0.35; // squash toward the horizon
      puffs.sort((a, b) => b[1] - a[1]); // low puffs first: the heaped tops come last, lit
      wrap(() => {
        x.save(); x.beginPath(); x.rect(cx - size * 3, yb - size * 3, size * 6, size * 3); x.clip();
        x.translate(0, yb); x.scale(1, flat); x.translate(0, -yb);
        if (!S.real) {
          x.fillStyle = rgba(shadow, 0.9); x.beginPath(); for (const [px, py, r] of puffs) { x.moveTo(px + r, py); x.arc(px, py, r, 0, TAU); } x.fill();
          x.fillStyle = rgba(lit, 0.95); x.beginPath(); for (const [px, py, r] of puffs) { const ox = sc.sunDir * r * 0.14, oy = -r * 0.2; x.moveTo(px + ox + r * 0.84, py + oy); x.arc(px + ox, py + oy, r * 0.84, 0, TAU); } x.fill();
        } else {
          for (const [px, py, r] of puffs) {
            const g = x.createRadialGradient(px + sc.sunDir * r * 0.3, py - r * 0.45, r * 0.05, px, py, r * 1.02);
            g.addColorStop(0, rgba(lit, 1)); g.addColorStop(0.5, rgba(mix(lit, shadow, 0.3), 0.97)); g.addColorStop(1, rgba(shadow, 0.9));
            x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
          }
          const bg = x.createLinearGradient(0, yb - size * 0.35, 0, yb); // the flat grey base
          bg.addColorStop(0, rgba(shadow, 0)); bg.addColorStop(1, rgba(shade(shadow, -0.08), 0.55));
          x.globalCompositeOperation = 'source-atop'; x.fillStyle = bg; x.fillRect(cx - size * 3, yb - size * 0.35, size * 6, size * 0.35); x.globalCompositeOperation = 'source-over';
        }
        x.restore();
      });
    }
  } else {
    const rain = k === 'rain' ? 1 : 0;
    // broad darker masses first, so the deck isn't one even grey
    const mass = mix(th.sky[0], '#4a525c', 0.35 + rain * 0.25);
    for (let i = 0; i < 16; i++) {
      const cx = R.range(0, w), cy = h * R.range(0.05, 0.75), rw = R.range(150, 400), rh = rw * R.range(0.12, 0.25);
      wrap(() => {
        const g = x.createRadialGradient(cx, cy, 1, cx, cy, rw); g.addColorStop(0, rgba(mass, 0.38)); g.addColorStop(1, rgba(mass, 0));
        x.save(); x.translate(cx, cy); x.scale(1, rh / rw); x.translate(-cx, -cy); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rw, 0, TAU); x.fill(); x.restore();
      });
    }
    // cells: lumpy, gathered in drifts with breaks between, smaller and flatter toward
    // the horizon; the far ones first, so the ones overhead overlap them
    const cells = [];
    for (let i = 0; i < 300; i++) {
      const t = Math.pow(R.next(), 0.7), px = R.range(0, w);
      if (vn(px / 230 + t * 4.3, 731) < 0.42 - rain * 0.12) continue;
      cells.push([px, t, R.int(0, 1e9)]);
    }
    cells.sort((a, b) => b[1] - a[1]);
    for (const [px, t, sd] of cells) {
      const Rc = new RNG(sd), y = h * (0.02 + 0.86 * t), cw = lerp(130, 22, t) * Rc.range(0.6, 1.4), ch = cw * lerp(0.42, 0.2, t);
      const under = mix(th.sky[0], '#4f5862', 0.3 + rain * 0.22 + Rc.range(0, 0.12));
      const top = mix(th.sky[1], '#ffffff', 0.32 - rain * 0.22 + Rc.range(-0.08, 0.08));
      const a = lerp(0.72, 0.5, t);
      const lumps = [0, 1, 2].map(() => [Rc.range(-0.35, 0.35) * cw, Rc.range(-0.25, 0.1) * ch, cw * Rc.range(0.28, 0.48)]);
      wrap(() => {
        const e = (ox, oy, rx, ry) => { x.moveTo(px + ox + rx, y + oy); x.ellipse(px + ox, y + oy, rx, ry, 0, 0, TAU); };
        x.fillStyle = rgba(under, a); x.beginPath(); for (const [ox, oy, r] of lumps) e(ox, oy + ch * 0.32, r * 0.88, r * ch / cw * 1.2); x.fill();
        x.fillStyle = rgba(mix(under, top, 0.55), a); x.beginPath(); for (const [ox, oy, r] of lumps) e(ox, oy - ch * 0.04, r, r * ch / cw * 1.3); x.fill();
        x.fillStyle = rgba(top, a * 0.75); x.beginPath(); for (const [ox, oy, r] of lumps) e(ox + sc.sunDir * r * 0.15, oy - ch * 0.3, r * 0.55, r * ch / cw * 0.7); x.fill();
      });
    }
  }
  return S.real ? blurCopy(c, (k === 'clear' ? 1.6 : 2.4) * sc.dpr) : blurCopy(c, 0.6 * sc.dpr);
}

// The nearer tree line: copses of trees with gaps between them where the far, paler line
// shows through. Hazed less than the far line, more than the trees beside the course.
function makeMidTrees(sc, S, w, h) {
  const [c, x] = sc.canvas(w, h);
  const R = new RNG(sc.seed + 77), th = sc.theme, kind = th.trees, real = S.real;
  const fogK = S.sky === 'fog' ? 0.55 : 0.3;
  const air = (col) => mix(col, S.cool, fogK);
  const skyline = ['city', 'citysmall', 'london', 'belgrade', 'sea', 'crag', 'raceway', 'mountains', 'mesa'].includes(th.backdrop);
  const open = skyline ? 0.52 : 0.36;
  const sun = sc.sunDir;
  let Rt = R; // each tree draws from its own generator, so its wrapped copies match
  const crown = (cx, cy, rx, ry, col) => {
    const R = Rt;
    if (!real) {
      x.fillStyle = air(shade(col, -0.12)); x.beginPath(); x.ellipse(cx, cy + ry * 0.12, rx, ry, 0, 0, TAU); x.fill();
      x.fillStyle = air(shade(col, 0.1)); x.beginPath(); x.ellipse(cx + sun * rx * 0.2, cy - ry * 0.2, rx * 0.62, ry * 0.6, 0, 0, TAU); x.fill();
      return;
    }
    const n = Math.round(18 + rx * 1.2);
    for (let i = 0; i < n; i++) {
      const a = R.range(0, TAU), d = Math.sqrt(R.next()), qx = cx + Math.cos(a) * d * rx, qy = cy + Math.sin(a) * d * ry;
      const t = clamp(0.5 - Math.sin(a) * d * 0.4 + Math.cos(a) * d * sun * 0.25 + R.range(-0.2, 0.2), 0, 1);
      x.fillStyle = air(shade(col, -0.25 + t * 0.35));
      x.beginPath(); x.ellipse(qx, qy, rx * R.range(0.18, 0.3), ry * R.range(0.14, 0.24), R.range(0, Math.PI), 0, TAU); x.fill();
    }
  };
  const tree = (px, ht, k2) => {
    const R = Rt, base = h;
    if (k2 === 'conifer') {
      const col = R.pick(['#2c4632', '#34523a', '#263f2d', '#3a5640']), wd = ht * R.range(0.18, 0.26);
      x.fillStyle = air(shade(col, -0.1)); x.beginPath(); x.moveTo(px - wd, base); x.lineTo(px, base - ht); x.lineTo(px + wd, base); x.fill();
      x.fillStyle = air(shade(col, 0.12)); x.beginPath(); x.moveTo(px, base - ht); x.lineTo(px + sun * wd, base); x.lineTo(px + sun * wd * 0.3, base); x.fill();
      if (real) { x.strokeStyle = air(shade(col, -0.25)); x.lineWidth = 0.8; for (let j = 1; j < 6; j++) { const yy = base - ht * (j / 6.5), hw = wd * (1 - j / 6.5); x.beginPath(); x.moveTo(px - hw, yy + 2); x.lineTo(px + hw, yy + 2); x.stroke(); } }
      return;
    }
    if (k2 === 'bare' || k2 === 'poplar') {
      const col = air('#4d433b'), pop = k2 === 'poplar';
      x.strokeStyle = col; x.lineCap = 'round';
      const branch = (bx, by, len, ang, lw, d) => {
        const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
        x.lineWidth = lw; x.beginPath(); x.moveTo(bx, by); x.lineTo(ex, ey); x.stroke();
        if (d > 0) for (let i = 0; i < 2 + (d < 2 ? 1 : 0); i++) branch(ex, ey, len * R.range(0.6, 0.78), ang + R.range(-1, 1) * (pop ? 0.25 : 0.6), lw * 0.62, d - 1);
      };
      branch(px, base, ht * (pop ? 0.45 : 0.36), -Math.PI / 2 + R.range(-0.05, 0.05), Math.max(1, ht * 0.03), 4);
      x.globalAlpha = 0.28; x.fillStyle = col; x.beginPath(); x.ellipse(px, base - ht * 0.62, ht * (pop ? 0.1 : 0.3), ht * 0.34, 0, 0, TAU); x.fill(); x.globalAlpha = 1;
      return;
    }
    if (k2 === 'palm') {
      x.strokeStyle = air('#8b6f4e'); x.lineWidth = Math.max(1, ht * 0.025); x.beginPath(); x.moveTo(px, base); x.quadraticCurveTo(px + ht * 0.05, base - ht * 0.5, px + ht * 0.02, base - ht); x.stroke();
      x.strokeStyle = air('#55703a'); x.lineWidth = Math.max(1, ht * 0.02);
      for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.38, L = ht * 0.24; x.beginPath(); x.moveTo(px + ht * 0.02, base - ht); x.quadraticCurveTo(px + Math.cos(a) * L * 0.7, base - ht + Math.sin(a) * L * 0.5 - L * 0.2, px + Math.cos(a) * L, base - ht + Math.sin(a) * L + L * 0.5); x.stroke(); }
      return;
    }
    // broadleaf (autumn colours, eucalyptus grey-green, or plain green)
    const euc = k2 === 'eucalyptus';
    const col = euc ? R.pick(['#6f7d5e', '#7d8b6a', '#86947a']) : k2 === 'autumn' ? (R.chance(0.2) ? R.pick(['#6d7a3a', '#5f6e3a']) : R.pick(AUTUMN)) : R.pick(['#4f6b38', '#5a7a40', '#466233']);
    x.strokeStyle = air(euc ? '#cfc6b2' : '#3e3228'); x.lineWidth = Math.max(1, ht * 0.035);
    x.beginPath(); x.moveTo(px, base); x.lineTo(px + R.range(-2, 2), base - ht * 0.55); x.stroke();
    const rx = ht * R.range(0.28, 0.4), ry = ht * R.range(0.28, 0.36), cy = base - ht + ry;
    crown(px, cy, rx, ry, col);
    if (R.chance(0.5)) crown(px + R.range(-0.6, 0.6) * rx, cy + ry * 0.3, rx * 0.7, ry * 0.65, col);
  };
  const cov = (px) => 0.55 * vn(px / 160 + sc.seed % 97, 701) + 0.3 * vn(px / 55, 702) + 0.15 * vn(px / 17, 703);
  const kinds = kind === 'palm' ? ['palm', 'eucalyptus'] : kind === 'eucalyptus' ? ['eucalyptus'] : [kind];
  // a low hedge and scrub line along the foot, so the trees stand in something
  x.fillStyle = air(shade(th.rough, -0.25));
  for (let px = -10; px < w + 10; px += R.range(5, 10)) { const r = h * R.range(0.05, 0.11); x.beginPath(); x.ellipse(px, h, r * 1.6, r, 0, Math.PI, TAU); x.fill(); }
  // wrap: a period of w, so the tile repeats without a seam
  const per = (fn) => { for (const dx of [-w, 0, w]) { x.save(); x.translate(dx, 0); fn(); x.restore(); } };
  for (let px = 0; px < w; px += R.range(7, 15)) {
    const cv = Math.min(cov(px), cov(px + w)) * 0.5 + 0.5 * cov(px); // fade toward the seam
    if (cv < open && !R.chance(0.08)) continue;
    const ht = h * clamp(0.38 + (cv - open) * 1.6 + R.range(-0.08, 0.12), 0.3, 0.98);
    const k2 = R.chance(0.1) && kind !== 'palm' ? (kind === 'conifer' ? 'bare' : kind === 'autumn' ? 'conifer' : kind) : R.pick(kinds);
    const seed = R.int(0, 1e9);
    per(() => { Rt = new RNG(seed); tree(px, ht, k2); });
  }
  return real ? blurCopy(c, 0.5 * sc.dpr) : c;
}

function softBlob(col, a, seed, blur) {
  const c = document.createElement('canvas'); c.width = 160; c.height = 64;
  const x = c.getContext('2d'), R = new RNG(seed);
  x.fillStyle = rgba(col, a);
  for (let i = 0; i < 14; i++) { const t = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.6; x.beginPath(); x.ellipse(80 + Math.cos(t) * d * 64, 32 + Math.sin(t) * d * 20, R.range(14, 32), R.range(5, 11), 0, 0, TAU); x.fill(); }
  return blurCopy(c, blur);
}

// The canopy overhead in the woods, seen from underneath and from the side: masses of leaf
// clusters, dark below and lit at the top, with sky showing through; bare branches in winter.
// One tile, repeated along the course and slid up out of the frame at the edge of the woods.
function makeCanopy(sc, S) {
  const th = sc.theme, ppm = sc.basePpm, w = Math.round(28 * ppm), h = Math.round(sc.H * 0.3);
  const [c, x] = sc.canvas(w, h);
  const R = new RNG(sc.seed + 123), sun = sc.sunDir;
  const per = (fn) => { for (const dx of [-w, 0, w]) { x.save(); x.translate(dx, 0); fn(); x.restore(); } };
  if (th.trees === 'bare' || th.trees === 'poplar') {
    // winter: limbs reaching in from above, a tangle of twigs
    const col = '#2e2620';
    const branch = (Rb, bx, by, len, ang, lw, d) => {
      const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
      x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo((bx + ex) / 2 + Rb.range(-1, 1) * len * 0.2, (by + ey) / 2, ex, ey); x.stroke();
      if (d > 0) for (let i = 0; i < 2 + (d < 3 ? 1 : 0); i++) branch(Rb, ex, ey, len * Rb.range(0.55, 0.75), ang + Rb.range(-0.7, 0.7), lw * 0.62, d - 1);
    };
    for (let i = 0; i < 9; i++) {
      const bx = R.range(0, w), a = Math.PI / 2 + R.range(-1.1, 1.1), len = h * R.range(0.35, 0.6), sd = R.int(0, 1e9);
      per(() => branch(new RNG(sd), bx, -10, len, a, Math.max(2, ppm * 0.25), 5)); // the same limb in each copy
    }
    return c;
  }
  const conifer = th.trees === 'conifer';
  const pal = conifer ? ['#16241a', '#1f3322', '#2a432c', '#3b5a3a'] : th.leaves ? ['#3a2a14', '#5a4020', '#8a6428', '#b98a3a'] : th.trees === 'eucalyptus' ? ['#2e3628', '#45503a', '#5f6c50', '#7d8b6a'] : ['#1a2a16', '#263c20', '#36522c', '#4f6e3a'];
  // the canopy's lower edge: hangs lower in clumps
  const f1 = R.range(0, TAU), f2 = R.range(0, TAU), f3 = R.range(0, TAU); // periodic, so the tile repeats cleanly
  const edge = (px) => { const u = (px / w) * TAU; return h * (0.6 + 0.14 * Math.sin(u * 3 + f1) + 0.09 * Math.sin(u * 7 + f2) + 0.05 * Math.sin(u * 17 + f3)); };
  const n = S.real ? 2600 : 420;
  for (let i = 0; i < n; i++) {
    const fringe = R.next() < 0.12; // a few sprays hanging below the edge, so it isn't a hard line
    const px = R.range(0, w), e = edge(px), py = e * (fringe ? 1 + Math.pow(R.next(), 1.5) * 0.2 : R.range(-0.05, 1));
    const t = clamp(0.75 - (py / e) * 0.75 + (R.next() - 0.5) * 0.35 + (sun > 0 ? px / w - 0.5 : 0.5 - px / w) * 0.1, 0, 0.999);
    const col = pal[Math.floor(t * 4)];
    const r = (S.real ? ppm * R.range(0.12, 0.3) : ppm * R.range(0.5, 1.1)) * (fringe ? 0.55 : 1);
    const rot = R.range(-0.5, 0.5);
    per(() => { x.fillStyle = col; x.beginPath(); x.ellipse(px, py, r * 1.3, r * 0.8, rot, 0, TAU); x.fill(); });
  }
  // gaps where the sky shows through
  x.globalCompositeOperation = 'destination-out';
  // small and gathered in loose clusters: the canopy is thin there
  for (let i = 0; i < (S.real ? 22 : 8); i++) {
    const cx = R.range(0, w), cy = R.range(0.1, 0.55) * edge(cx), spread = ppm * R.range(0.4, 1.2);
    for (let j = 0; j < (S.real ? 9 : 4); j++) {
      const px = cx + R.normal(0, spread), py = cy + R.normal(0, spread * 0.5), r = ppm * (S.real ? R.range(0.03, 0.11) : R.range(0.1, 0.22)), rot = R.range(-0.8, 0.8);
      per(() => { x.beginPath(); x.ellipse(px, py, r * 1.5, r, rot, 0, TAU); x.fill(); });
    }
  }
  x.globalCompositeOperation = 'source-over';
  return S.real ? blurCopy(c, 0.4 * sc.dpr) : c;
}

// soft patches of a colour, for the field: drawn scaled, many times, anywhere
function makeBlobs(sc, S) {
  const th = sc.theme, base = th.rough;
  const tints = {
    dry: mix(base, '#cfc77c', 0.42),
    lush: mix(shade(base, -0.2), '#2f5a2a', 0.2),
    bare: mix(base, th.dirt, 0.6),
    damp: mix(shade(base, -0.32), '#34443a', 0.3),
    clover: mix(shade(base, -0.1), '#3d6b34', 0.35),
  };
  const out = {};
  for (const [k, col] of Object.entries(tints)) {
    out[k] = [0, 1].map((v) => {
      const c = document.createElement('canvas'); c.width = 200; c.height = 80;
      const x = c.getContext('2d'), R = new RNG(sc.seed + 40 + v * 7 + k.length * 13);
      x.fillStyle = rgba(col, S.real ? 0.22 : 0.3);
      for (let i = 0; i < 16; i++) {
        const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.62;
        x.beginPath(); x.ellipse(100 + Math.cos(a) * d * 80, 40 + Math.sin(a) * d * 26, R.range(18, 40), R.range(7, 14), 0, 0, TAU); x.fill();
      }
      if (k === 'clover') { x.fillStyle = 'rgba(245,245,230,0.5)'; for (let i = 0; i < 26; i++) { const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.6; x.fillRect(100 + Math.cos(a) * d * 80, 40 + Math.sin(a) * d * 26, 1.5, 1.2); } }
      return blurCopy(c, S.real ? 4 : 2.5);
    });
  }
  return out;
}

// the shadow of a crown on the ground: soft, broken up by the gaps between the leaves
function makeShadow(sc, v) {
  const c = document.createElement('canvas'); c.width = 220; c.height = 110;
  const x = c.getContext('2d'), R = new RNG(sc.seed + 80 + v);
  x.fillStyle = 'rgba(14,22,10,0.16)';
  for (let i = 0; i < 70; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.8;
    x.beginPath(); x.ellipse(110 + Math.cos(a) * d * 92, 55 + Math.sin(a) * d * 42, R.range(8, 22), R.range(5, 12), R.range(0, 3), 0, TAU); x.fill();
  }
  return blurCopy(c, 3);
}

// a scatter of fallen leaves, about 3 m by 1 m of ground, at the scene's scale
function makeLitter(sc, v) {
  const ppm = sc.basePpm, dpm = ppm * 0.42, dpr = sc.dpr;
  const [c, x] = sc.canvas(3 * ppm, 1.2 * dpm);
  const R = new RNG(sc.seed + 60 + v * 11), w = 3 * ppm, h = 1.2 * dpm;
  const n = 46;
  for (let i = 0; i < n; i++) {
    const a = R.range(0, TAU), d = Math.min(1, Math.abs(R.normal(0, 0.42))), px = w / 2 + Math.cos(a) * d * w * 0.48, py = h / 2 + Math.sin(a) * d * h * 0.45;
    const L = ppm * R.range(0.045, 0.08);
    x.globalAlpha = R.range(0.55, 0.95);
    x.fillStyle = shade(LEAF[Math.floor(R.next() * LEAF.length)], R.range(-0.25, 0.05));
    x.beginPath(); x.ellipse(px, py, L, L * 0.45, R.range(-0.6, 0.6), 0, TAU); x.fill();
  }
  void dpr;
  x.globalAlpha = 1;
  return c;
}

// ------------------------------------------------------------------ the far edge of the field
// Team tents, parked buses and cars, people: built once into sprites, then slid past at
// a parallax between the far tree line and the course, near the start and the finish.
function makeClusters(sc, S) {
  const tr = sc.track, lap = tr.lap, off = tr.offset || 0, course = sc.course;
  const terrAtLap = (p) => { const s = ((p - off) % lap + lap) % lap; return tr.terr[tr.idx(Math.min(s, tr.D))]; };
  const fs = sc.basePpm * 0.3; // px per metre out there
  const out = [];
  const place = (p, make, salt) => {
    if (terrAtLap(p) === 'woods') return;
    const R = new RNG(sc.seed + salt * 101);
    const spr = make(R, fs);
    out.push({ p: ((p % lap) + lap) % lap, spr, w: spr.width / sc.dpr, h: spr.height / sc.dpr });
  };
  // the team camp beside the finish field, and by today's start if that's somewhere else
  [-270, -175, -85, 30, 115].forEach((d, i) => place(lap + d, (R, f) => tentRow(sc, S, R, f), 10 + i));
  if (off > 400 && lap - off > 400) [20, 110].forEach((d, i) => place(off + d, (R, f) => tentRow(sc, S, R, f), 20 + i));
  // buses and cars parked at the edge of a field, away from the finish
  place(off > 400 ? off - 140 : lap * 0.5, (R, f) => vehicleRow(sc, S, R, f, true), 30);
  place(lap - 380, (R, f) => vehicleRow(sc, S, R, f, false), 31);
  void course;
  return out;
}

function farPerson(x, px, gy, f, R, coat) {
  const h = R.range(1.55, 1.85) * f;
  x.fillStyle = '#2a2d33'; x.fillRect(px - 0.12 * f, gy - h * 0.48, 0.24 * f, h * 0.48);
  x.fillStyle = coat; x.fillRect(px - 0.2 * f, gy - h * 0.84, 0.4 * f, h * 0.4);
  x.fillStyle = R.pick(['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624']); x.beginPath(); x.arc(px, gy - h * 0.92, 0.12 * f, 0, TAU); x.fill();
}

function tentRow(sc, S, R, f) {
  const n = R.int(3, 6), gap = () => R.range(-0.4, 1.2);
  const widths = []; let len = 1;
  for (let i = 0; i < n; i++) { const tw = R.chance(0.25) ? 4.5 : 3; widths.push(tw); len += tw + gap() + 0.4; }
  const Wm = len + 2, Hm = 4.2;
  const [c, x] = sc.canvas(Wm * f, Hm * f);
  const gy = Hm * f - 1, air = (col) => mix(col, S.cool, 0.22);
  const teams = S.teams.length ? S.teams : [{ colors: ['#1f3b63', '#ffffff'] }, { colors: ['#8c1c22', '#ffffff'] }, { colors: ['#1d6b3c', '#f2c230'] }];
  let px = 1;
  const people = [];
  for (let i = 0; i < n; i++) {
    const tw = widths[i] * f, legH = 2.05 * f, val = 0.3 * f, roofH = (widths[i] > 3 ? 0.75 : 0.55) * f;
    const tm = R.pick(teams), c1 = tm.colors[0], c2 = tm.colors[1] || '#ffffff';
    const plain = R.chance(0.15), roof = air(plain ? '#e8e6e0' : c1), trim = air(plain ? '#2f5c9e' : c2);
    // shade inside, the back legs, gear and people under the canopy
    x.fillStyle = 'rgba(20,22,26,0.28)'; x.fillRect(px, gy - legH, tw, legH);
    x.fillStyle = air('#6d7178'); x.fillRect(px + 0.25 * f, gy - legH, Math.max(1, 0.07 * f), legH - 0.15 * f); x.fillRect(px + tw - 0.2 * f, gy - legH, Math.max(1, 0.07 * f), legH - 0.15 * f);
    for (let k = 0; k < R.int(1, 3); k++) { x.fillStyle = air(R.pick(['#2b2d31', '#3e4f6a', shade(c1, -0.2), '#6b4c3a'])); x.fillRect(px + R.range(0.3, widths[i] - 1) * f, gy - 0.45 * f, R.range(0.4, 0.9) * f, 0.45 * f); }
    for (let k = 0; k < R.int(1, 4); k++) people.push([px + R.range(0.3, widths[i] - 0.3) * f, R.chance(0.6) ? air(c1) : air(R.pick(['#2b2d31', '#e8e6e1', '#3a3a3a']))]);
    // front legs, valance and the peaked roof (lit on the sun side)
    x.fillStyle = air('#9aa0a8'); x.fillRect(px, gy - legH, Math.max(1, 0.08 * f), legH); x.fillRect(px + tw - 0.08 * f, gy - legH, Math.max(1, 0.08 * f), legH);
    x.fillStyle = roof; x.fillRect(px - 0.05 * f, gy - legH - val, tw + 0.1 * f, val);
    x.fillStyle = trim; x.fillRect(px - 0.05 * f, gy - legH - val * 0.55, tw + 0.1 * f, val * 0.22);
    x.fillStyle = roof; x.beginPath(); x.moveTo(px - 0.12 * f, gy - legH - val); x.lineTo(px + tw * 0.5, gy - legH - val - roofH); x.lineTo(px + tw + 0.12 * f, gy - legH - val); x.fill();
    x.fillStyle = sc.sunDir > 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
    x.beginPath(); x.moveTo(px + tw * 0.5, gy - legH - val - roofH); x.lineTo(px + tw + 0.12 * f, gy - legH - val); x.lineTo(px + tw * 0.5, gy - legH - val); x.fill();
    if (R.chance(0.35)) { // a flag on a pole beside the tent
      const fx = px + tw + 0.4 * f; x.fillStyle = air('#c9ccd0'); x.fillRect(fx, gy - 3.6 * f, Math.max(1, 0.05 * f), 3.6 * f);
      x.fillStyle = air(c1); x.beginPath(); x.moveTo(fx, gy - 3.6 * f); x.quadraticCurveTo(fx + 0.5 * f, gy - 3.4 * f, fx + 0.35 * f, gy - 2.2 * f); x.lineTo(fx, gy - 2.4 * f); x.fill();
    }
    px += tw + gap() * f + 0.4 * f;
  }
  for (const [pp, coat] of people) farPerson(x, pp, gy, f, R, coat);
  for (let k = 0; k < R.int(2, 6); k++) farPerson(x, R.range(0.5, Wm - 0.5) * f, gy + R.range(0, 0.6) * f, f, R, air(R.pick(['#1f3a5f', '#8b1e2d', '#2f5d3a', '#3a3a3a', '#d4a017', '#e8e4da'])));
  return c;
}

function vehicleRow(sc, S, R, f, buses) {
  const n = buses ? R.int(3, 5) : R.int(4, 8);
  const Wm = n * (buses ? 12.4 : 5.4) + 2, Hm = 3.6;
  const [c, x] = sc.canvas(Wm * f, Hm * f);
  const gy = Hm * f - 1, air = (col) => mix(col, S.cool, 0.25);
  let px = 1 * f;
  for (let i = 0; i < n; i++) {
    if (buses) {
      const L = 11 * f, Hb = 2.9 * f, school = S.us && R.chance(0.85);
      const body = air(school ? '#f2b705' : R.pick(['#eceae4', '#d9dde2', '#e8e6e1'])), win = air('#2a3038');
      x.fillStyle = body; roundRect(x, px, gy - Hb, L, Hb - 0.35 * f, 0.25 * f); x.fill();
      if (school) { x.fillRect(px + L - 0.2 * f, gy - 1.6 * f, 1.4 * f, 1.25 * f); } // the hood
      x.fillStyle = win; for (let k = 0; k < 8; k++) x.fillRect(px + (0.5 + k * 1.25) * f, gy - Hb + 0.4 * f, 1.0 * f, 0.75 * f);
      x.fillStyle = air(school ? '#1a1a1a' : R.pick(['#c8102e', '#1f3b63', '#2f5d3a'])); x.fillRect(px, gy - 1.35 * f, L, Math.max(1, 0.12 * f)); if (!school) x.fillRect(px, gy - 1.1 * f, L, Math.max(1, 0.25 * f));
      x.fillStyle = air('#16171a'); for (const wx of [1.8, L / f - 2.2]) { x.beginPath(); x.arc(px + wx * f, gy - 0.4 * f, 0.48 * f, 0, TAU); x.fill(); }
      px += L + R.range(0.8, 1.6) * f;
    } else {
      const L = R.range(4.2, 4.9) * f, Hc = R.range(1.4, 1.8) * f, body = air(R.pick(CARS));
      x.fillStyle = body; roundRect(x, px, gy - Hc * 0.62, L, Hc * 0.42, 0.2 * f); x.fill();
      x.beginPath(); x.moveTo(px + L * 0.2, gy - Hc * 0.6); x.lineTo(px + L * 0.32, gy - Hc); x.lineTo(px + L * 0.72, gy - Hc); x.lineTo(px + L * 0.86, gy - Hc * 0.6); x.fill();
      x.fillStyle = air('#3a4550'); x.beginPath(); x.moveTo(px + L * 0.27, gy - Hc * 0.63); x.lineTo(px + L * 0.35, gy - Hc * 0.93); x.lineTo(px + L * 0.69, gy - Hc * 0.93); x.lineTo(px + L * 0.8, gy - Hc * 0.63); x.fill();
      x.fillStyle = air('#16171a'); for (const wx of [0.2, 0.8]) { x.beginPath(); x.arc(px + L * wx, gy - 0.3 * f, 0.33 * f, 0, TAU); x.fill(); }
      px += L + R.range(0.5, 1.4) * f;
    }
  }
  if (R.chance(0.7)) for (let k = 0; k < R.int(1, 4); k++) farPerson(x, R.range(0.5, Wm - 0.5) * f, gy + 0.4 * f, f, R, air(R.pick(['#1f3a5f', '#8b1e2d', '#3a3a3a', '#d4a017'])));
  return c;
}

// ------------------------------------------------------------------ per frame: sky and distance
// called from Scene.drawSky between the far tree line and the near landmarks
export function drawSideMid(sc, ctx) {
  const S = sc.side, { W } = sc;
  const mw = S.mid.width / sc.dpr, mh = S.mid.height / sc.dpr;
  const base = sc.farTreeBase + 2;
  const mxo = -((sc.camS * sc.ppm * 0.34) % mw);
  for (let x = mxo - mw; x < W; x += mw) ctx.drawImage(S.mid, x, base - mh, mw, mh);
  // the far edge of the field: tents, buses, people
  const tr = sc.track, lap = tr.lap, off = tr.offset || 0, k = sc.ppm / sc.basePpm;
  for (const cl of S.clusters) {
    let s = cl.p - off; s += Math.round((sc.camS - s) / lap) * lap;
    const x = W / 2 + (s - sc.camS) * sc.ppm * PAR_FIELD, w = cl.w * k, h = cl.h * k;
    if (x + w / 2 < 0 || x - w / 2 > W) continue;
    ctx.drawImage(cl.spr, x - w / 2, base + 3 - h, w, h);
  }
}

// the canopy in the woods: called from Scene.drawForeground, over everything but the weather
export function sideCanopy(sc, ctx, s0, s1) {
  const S = sc.side, tr = sc.track;
  if (!S.canopy) return;
  S.canopyPat ||= ctx.createPattern(S.canopy, 'repeat-x');
  const ramp = 25, z = sc.ppm / sc.basePpm, k0 = z / sc.dpr, x0 = sc.sx(0);
  const hh = canopyDepth(sc, s0, s1), Hv = sc.H - (sc.insetBottom || 0);
  // squeezed to a sliver it reads as a smear along the top: fade it out instead
  const fade = clamp((hh - Hv * 0.05) / (Hv * 0.05), 0, 1);
  if (fade <= 0) return;
  const ga = ctx.globalAlpha; ctx.globalAlpha = ga * fade;
  const ky = hh / ((S.canopy.height / sc.dpr) * z); // squashed, not cut: the hanging edge stays an edge
  ctx.fillStyle = S.canopyPat;
  // one fill under the full canopy; at each edge of the woods, 2 m strips that slide up out of the frame
  const strip = (a, b, y) => {
    const xa = Math.max(-2, sc.sx(a)), xb = Math.min(sc.W + 2, sc.sx(b));
    if (xb <= xa || y + hh <= 0) return;
    S.canopyPat.setTransform(new DOMMatrix([k0, 0, 0, k0 * ky, x0, y]));
    ctx.fillRect(xa, Math.max(0, y), xb - xa + 0.5, y + hh - Math.max(0, y));
  };
  for (const sec of tr.sections) {
    if (sec.terrain !== 'woods' || sec.end + ramp < s0 - 10 || sec.start - ramp > s1 + 10) continue;
    strip(Math.max(sec.start, s0 - 2), Math.min(sec.end, s1 + 2), 0);
    for (const [e, dir] of [[sec.start, -1], [sec.end, 1]]) {
      for (let m = 0; m < ramp; m += 2) {
        const a = dir > 0 ? e + m : e - m - 2;
        if (a + 2 < s0 - 2 || a > s1 + 2) continue;
        const k = 1 - (m + 1) / ramp, kk = k * k * (3 - 2 * k);
        strip(a, a + 2, -(1 - kk) * hh * 0.95);
      }
    }
  }
  ctx.globalAlpha = ga;
}

// How far down the frame the canopy reaches: a band along the top edge, never down onto the
// runners. Its tile is made 30% of the canvas tall, but the title screen shows the race in the
// top part of a tall canvas only (insetBottom), where that hung down over the whole field, and
// a short picture or a climb ahead puts the far runners' heads up near the top. So: at most 30%
// of the picture that shows, and clear of a runner's head on the far tape anywhere in view.
export function canopyDepth(sc, s0, s1) {
  const S = sc.side, tr = sc.track, Hv = sc.H - (sc.insetBottom || 0);
  let hh = Math.min((S.canopy.height / sc.dpr) * (sc.ppm / sc.basePpm), Hv * 0.3);
  for (let s = s0; s <= s1 + 1; s += 1) {
    const w = tr.widthAt(clamp(s, 0, tr.D)), l = sc.vd(s, w);
    hh = Math.min(hh, sc.ly(s, w) - 2.3 * sc.ppm * sc.depthScale(l) - Hv * 0.02);
  }
  return Math.max(0, hh);
}

// ------------------------------------------------------------------ the field
// trees beside the course: in copses with open ground between, two kinds mixed, sizes varied.
// Worked out once per frame (sideField needs them for the leaves under them, sideShadows
// for their shadows, drawBackObjects to draw them).
export function sideTreeList(sc, s0, s1) {
  const S = sc.side;
  if (S.treeFrame === sc.frameNo && S.treeList) return S.treeList;
  const tr = sc.track, th = sc.theme, D = tr.D, top = sc.topDepth, list = [];
  const bare = th.trees === 'bare' || th.trees === 'poplar';
  for (let m = Math.floor((s0 - 34) / 3) * 3; m < s1 + 14; m += 3) {
    const sc0 = clamp(m, 0, D), woods = sc.inWoods(sc0);
    const clump = vn(m / 41, 501) * 0.7 + vn(m / 13, 502) * 0.3;
    const dens = woods ? 0.95 : (bare ? 0.3 : 0.26) * clamp((clump - 0.22) * 2.8, 0, 2.3);
    if (H1(m, 11) > dens) continue;
    const w = tr.widthAt(sc0);
    const depth = woods ? w + 1.2 + H1(m, 12) * 4 : w + 3 + H1(m, 12) * 10;
    if (sc.vd(sc0, depth) > top + 6) continue;
    const alt = S.alt && !woods && H1(m, 15) < S.altP, pool = alt ? S.alt : S.main;
    const h = (woods ? 13 : 6.5 + clump * 6) + H1(m, 14) * 6.5;
    const t = { type: 'tree', s: m + H1(m, 13) * 3, d: depth, h, spr: pool[Math.floor(H1(m, 16) * pool.length)], woods };
    if (onGround(sc, t, w)) list.push(t);
    if (woods) for (let row = 0; row < 2; row++) {
      const d2 = w + 6 + row * 7 + H1(m * 3 + row, 18) * 6;
      if (H1(m * 3 + row, 17) >= 0.75 || sc.vd(sc0, d2) > top + 6) continue;
      const t2 = { type: 'tree', s: m + 1 + H1(m * 3 + row, 19) * 2, d: d2, h: 14 + H1(m * 3 + row, 20) * 8, spr: S.main[Math.floor(H1(m * 3 + row, 21) * S.main.length)], woods };
      if (onGround(sc, t2, w)) list.push(t2);
    }
  }
  S.treeFrame = sc.frameNo; S.treeList = list;
  return list;
}

// The top edge of the field at s, as Scene.drawGround draws it: above it are the tree lines
// and the sky.
export const groundTop = (sc, s) => Math.min(sc.gy(s) - sc.topDepth * sc.dpm, sc.farTreeBase + 2);

// A tree's foot must be on the field. Trees are planted up to a few metres past the far edge
// of the picture's ground (topDepth), and where the land in view rises above the camera the
// field's top edge comes nearer still: a tree out there stood in the air, over the distant
// tree line or the sky (the title screen, which starts its race on a hill, showed it most).
// Such a tree is brought forward to the edge of the field, so trees gather along a skyline
// instead of popping in and out as the camera rises and falls. False if even that would put
// it in among the tapes, or it is there already (planted by the width a few metres back, where
// a start field widens).
export function onGround(sc, t, w) {
  w = Math.max(w, sc.track.widthAt(clamp(t.s, 0, sc.track.D)));
  if (t.d < w + 0.5) return false;
  const v = (sc.gy(t.s) - groundTop(sc, t.s) - 2) / sc.dpm; // the deepest foot the field shows
  if (sc.vd(t.s, t.d) <= v) return true;
  let a = w + 1, b = t.d; // vd grows with depth: find the depth it reaches v at
  if (sc.vd(t.s, a) > v) return false;
  for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (sc.vd(t.s, c) > v) b = c; else a = c; }
  t.d = a;
  return true;
}

// is this stretch mown? Open grass is; the rough beside dirt trails and in the woods isn't
// Rough heath and hill pasture (Holyrood, Parliament Hill, the Basque hills) isn't mown in stripes.
const ROUGH = new Set(['holyrood', 'parliament', 'elgoibar', 'italica', 'bathurst', 'crystal']);
const mown = (sc, s) => { const tr = sc.track; return !ROUGH.has(sc.course.id) && tr.terr[tr.idx(clamp(s, 0, tr.D))] === 'grass'; };

// Patches of colour, mown stripes and fallen leaves on the ground either side of the course.
// Called from Scene.drawGround before the distance haze, so the far field fades.
export function sideField(sc, ctx, s0, s1) {
  const S = sc.side, tr = sc.track, D = tr.D, ppm = sc.ppm, dpm = sc.dpm, top = sc.topDepth, H = sc.H;
  const step = 6;
  const topY = (s) => Math.min(sc.gy(s) - top * dpm, sc.farTreeBase + 2);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let s = s0; s <= s1 + step; s += step) ctx.lineTo(sc.sx(s), topY(s));
  ctx.lineTo(sc.W, H); ctx.closePath(); ctx.clip();
  // mown stripes: broad diagonal bands, lighter where the grass leans toward the light
  const B = 4.5, T = 0.85, L0 = -9, L1 = top + 4;
  ctx.fillStyle = rgba(mix(sc.theme.rough, '#eef3b8', 0.45), S.real ? 0.075 : 0.1);
  ctx.beginPath();
  const Ls = [L0, -4, 0, 3, 6, 9, 12, L1];
  for (let k = Math.floor((s0 - L1 * T - B) / B); k * B < s1 + B - L0 * T; k++) {
    if (k & 1) continue;
    const mid = k * B + B / 2 + top * 0.3 * T;
    if (!mown(sc, mid)) continue;
    let first = true;
    for (const l of Ls) { const s = k * B + l * T; const x = sc.sx(s), y = sc.ly(s, l); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
    for (let j = Ls.length - 1; j >= 0; j--) { const l = Ls[j], s = (k + 1) * B + l * T; ctx.lineTo(sc.sx(s), sc.ly(s, l)); }
    ctx.closePath();
  }
  ctx.fill();
  // patches: drier and greener grass, clover, thin bare spots, damp hollows
  const CS = 5, CL = 2.4, cold = sc.cold;
  for (let cs = Math.floor((s0 - 8) / CS); cs * CS < s1 + 8; cs++) {
    for (let cl = -4; cl * CL < top + 3; cl++) {
      const key = cs * 977 + cl * 13;
      if (H1(key, 301) > 0.45) continue;
      const s = cs * CS + H1(key, 302) * CS, l = cl * CL + H1(key, 303) * CL;
      const w = tr.widthAt(clamp(s, 0, D));
      if (l > -0.6 && l < w + 0.6) continue;
      if (sc.vd(s, l) > top + 1.5) continue;
      const u = H1(key, 304), woods = sc.inWoods(clamp(s, 0, D));
      const kind = woods ? (u < 0.5 ? 'damp' : u < 0.8 ? 'bare' : 'lush') : u < 0.3 ? 'dry' : u < 0.55 ? 'lush' : u < 0.7 ? 'clover' : u < 0.84 ? (cold ? 'damp' : 'bare') : u < 0.94 ? 'damp' : 'bare';
      const spr = S.blobs[kind][H1(key, 305) < 0.5 ? 0 : 1];
      const sw = (3 + H1(key, 306) * 6) * ppm, sh = (1.1 + H1(key, 307) * 1.8) * dpm;
      ctx.drawImage(spr, sc.sx(s) - sw / 2, sc.ly(s, l) - sh / 2, sw, sh);
    }
  }
  // fallen leaves under autumn trees, and blown along the edges of the course
  if (S.litter) {
    const lw = 3 * ppm, lh = 1.2 * dpm;
    const stamp = (s, l, v) => { const k = 0.6 + H1(v, 317) * 0.6; ctx.drawImage(S.litter[((v % 3) + 3) % 3], sc.sx(s) - lw * k / 2, sc.ly(s, l) - lh * k / 2, lw * k, lh * k); };
    for (const t of sideTreeList(sc, s0, s1)) {
      const n = Math.round(t.s * 10), nl = t.woods ? 1 : 3;
      for (let j = 0; j < nl; j++) stamp(t.s + (H1(n * 4 + j, 311) - 0.5) * 6, t.d + (H1(n * 4 + j, 312) - 0.7) * 4, n + j);
    }
    for (let m = Math.floor(s0 / 2) * 2; m < s1 + 2; m += 2) {
      if (H1(m, 313) > 0.22) continue;
      const w = tr.widthAt(clamp(m, 0, D));
      stamp(m + H1(m, 314) * 2, H1(m, 315) < 0.5 ? -0.6 - H1(m, 316) * 2.5 : w + 0.5 + H1(m, 316) * 2.5, m);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the course surface
// natural width of the trail here (before the start field and the funnels widen it)
const natW = (sc, i) => sc.course.s[sc.track.sec[i]][4];
// the line most runners take: wanders a little across the course
export const lineC = (s, w) => w * 0.5 + (vn(s / 27, 401) - 0.5) * Math.min(w * 0.35, 5);
// On ground with mud lines (sim/mudLines.js) the line moves over to where the field has cut it
// up, as the race goes on, and mud is the going on it; firm is the going beside it.
export function lineAt(tr, m, w, i) {
  const g = tr.goingAt?.(i), lc = lineC(m, w);
  if (!g) { const mud = tr.mudAt(i); return { lc, mud, firm: mud, k: 0 }; }
  return { lc: g.o == null ? lc : lerp(lc, clamp(w / 2 + g.o, 0.6, w - 0.6), clamp(g.k * 2.5, 0, 1)), mud: g.rut, firm: g.firm, k: g.k };
}

// Over the course surface (after its colour and texture, before the ruts, puddles and
// leaves): grass outside the trail where the start field or a funnel widens a trail; mown
// stripes; the running line trampled pale and worn to earth on climbs and bends, churned
// to dark wet mud with shine, footprints and water in the ruts; and on trails, grass
// creeping in at the edges, a packed centre, roots in the woods.
export function sideCourse(sc, ctx, a, b) {
  const S = sc.side, tr = sc.track, D = tr.D, th = sc.theme, ppm = sc.ppm;
  const st = sc.race.weather?.state();
  const wetNow = clamp((tr.wet || 0) * 1.1 + (st ? st.rain * 0.6 : sc.wet ? 0.4 : 0), 0, 1);
  const pts = []; // per metre: [s, w, lc, terr, mud, grade, wide]
  for (let m = a - 1; m <= b + 1; m++) {
    const sm = clamp(m, 0, D), i = tr.idx(sm), w = tr.widthAt(sm), t = tr.terr[i];
    const nat = natW(sc, i), wide = TRAILS.has(t) && t !== 'mud' && w > nat + 3;
    const ln = lineAt(tr, m, w, i);
    pts.push({ s: m, w, lc: ln.lc, t, mud: ln.mud, k: ln.k, g: tr.grade[i], wide, nat });
  }
  const poly = (fill, lo, hi) => { // a band between lateral offsets lo(p) and hi(p), skipping where hi <= lo
    ctx.fillStyle = fill; ctx.beginPath();
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        ctx.moveTo(sc.sx(run[0].s), sc.ly(run[0].s, run[0].hi));
        for (const p of run) ctx.lineTo(sc.sx(p.s), sc.ly(p.s, p.hi));
        for (let j = run.length - 1; j >= 0; j--) ctx.lineTo(sc.sx(run[j].s), sc.ly(run[j].s, run[j].lo));
        ctx.closePath();
      }
      run = [];
    };
    for (const p of pts) { const l0 = clamp(lo(p), 0, p.w), l1 = clamp(hi(p), 0, p.w); if (l1 - l0 > 0.02) run.push({ s: p.s, lo: l0, hi: l1 }); else flush(); }
    flush(); ctx.fill();
  };
  // 1. a start field or funnel that widens a trail: grass either side of the trail itself
  if (pts.some((p) => p.wide)) {
    poly(th.grass, (p) => (p.wide ? 0 : 1e9), (p) => (p.wide ? p.w : -1));
    if (sc.tex) { const M = new DOMMatrix().translate(-((sc.camS * ppm) % 192), 0).scale(clamp(ppm / 24, 0.6, 1.4)); sc.tex.grass.setTransform(M); poly(sc.tex.grass, (p) => (p.wide ? 0 : 1e9), (p) => (p.wide ? p.w : -1)); }
    const dirt = th.dirt, half = (p) => p.nat * 0.5 * (0.85 + 0.3 * vn(p.s / 4, 411));
    poly(rgba(mix(th.grass, dirt, 0.45), 0.6), (p) => (p.wide ? p.lc - half(p) - 0.6 : 1e9), (p) => (p.wide ? p.lc + half(p) + 0.6 : -1));
    poly(dirt, (p) => (p.wide ? p.lc - half(p) : 1e9), (p) => (p.wide ? p.lc + half(p) : -1));
    if (sc.tex) poly(sc.tex.dirt, (p) => (p.wide ? p.lc - half(p) : 1e9), (p) => (p.wide ? p.lc + half(p) : -1));
  }
  const isGrass = (p) => p.t === 'grass' || p.wide;
  // 2. mown stripes on the grass
  {
    const B = 4.5, T = 0.85;
    ctx.fillStyle = rgba(mix(th.grass, '#eef3b8', 0.45), S.real ? 0.08 : 0.11);
    ctx.beginPath();
    for (const p of pts) {
      if (p.t !== 'grass' || p.w < 6 || !mown(sc, p.s)) continue;
      // the stripe that crosses this metre at each lateral position: sample 4 points across
      const n = 6;
      for (let j = 0; j < n; j++) {
        const l = (j + 0.5) / n * p.w, u = p.s - l * T, k = Math.floor(u / B);
        if (k & 1) continue;
        const y0 = sc.ly(p.s, j / n * p.w), y1 = sc.ly(p.s, (j + 1) / n * p.w);
        ctx.rect(sc.sx(p.s) - 0.5, y1, ppm + 1, y0 - y1);
      }
    }
    ctx.fill();
  }
  // 3. the running line on grass: trampled flat and paler, worn to earth on the climbs
  //    and where it's soft, and to dark mud when it's wet
  const hw = (p) => Math.min(p.w * 0.5, 0.9 + p.w * 0.04);
  const heavy = (p) => (p.s < 90 ? 0.25 : 0) + (D - p.s < 80 ? 0.25 : 0);
  const earth = (p) => clamp((Math.abs(p.g) - 0.03) * 8, 0, 0.7) + clamp((p.mud - 0.18) * 1.7, 0, 1) + heavy(p) + p.k * 0.4; // k: worn by the field (mud lines)
  const trample = rgba(mix(th.grass, '#dcd3a0', 0.6), S.real ? 0.26 : 0.3);
  poly(trample, (p) => (isGrass(p) && !p.wide ? p.lc - hw(p) * (1.25 + 0.35 * vn(p.s / 5, 421)) : 1e9), (p) => (isGrass(p) && !p.wide ? p.lc + hw(p) * (1.25 + 0.35 * vn(p.s / 6, 422)) : -1));
  poly(trample, (p) => (isGrass(p) && !p.wide ? p.lc - hw(p) * 0.7 : 1e9), (p) => (isGrass(p) && !p.wide ? p.lc + hw(p) * 0.75 : -1));
  // on a wide field, a second line where part of the field ran
  const l2 = (p) => p.w * (0.2 + 0.12 * vn(p.s / 31, 425));
  poly(trample, (p) => (p.t === 'grass' && p.w > 14 ? l2(p) - hw(p) * 0.6 * vn(p.s / 9, 426) : 1e9), (p) => (p.t === 'grass' && p.w > 14 ? l2(p) + hw(p) * 0.6 * vn(p.s / 9, 426) : -1));
  const eHalf = (p, k) => hw(p) * clamp(earth(p), 0, 1) * clamp(vn(p.s / 6, 430) * 1.8 - 0.35 + earth(p) * 0.5, 0, 1) * (0.55 + 0.6 * vn(p.s / 2.6, 431 + k));
  const soil = mix(th.dirt, '#4a3828', 0.25), wetSoil = mix(th.dirt, '#2b1f15', 0.55);
  const ec = mix(soil, wetSoil, wetNow);
  poly(rgba(ec, 0.55), (p) => (isGrass(p) && !p.wide && earth(p) > 0.15 ? p.lc - eHalf(p, 0) * 1.25 : 1e9), (p) => (isGrass(p) && !p.wide && earth(p) > 0.15 ? p.lc + eHalf(p, 1) * 1.25 : -1));
  poly(rgba(ec, 0.85), (p) => (isGrass(p) && !p.wide && earth(p) > 0.25 ? p.lc - eHalf(p, 0) * 0.8 : 1e9), (p) => (isGrass(p) && !p.wide && earth(p) > 0.25 ? p.lc + eHalf(p, 1) * 0.8 : -1));
  // 4. trails: patches of paler dust and darker damp soil, grass creeping in over the edges,
  //    a packed line down the middle, roots
  for (const p of pts) {
    if (!TRAILS.has(p.t) || p.wide || (p.s & 1)) continue;
    const k = p.s * 3, spr = S.soil[Math.floor(H1(k, 455) * (p.mud > 0.5 ? 3 : 2)) + (p.mud > 0.5 ? 0 : 0)];
    const l = p.w * (0.3 + H1(k, 456) * 0.4), sw = (1.5 + H1(k, 457) * 2.5) * ppm, sh = Math.min(p.w * 0.45, 0.8 + H1(k, 458)) * sc.dpm;
    ctx.drawImage(spr, sc.sx(p.s + H1(k, 459) * 2) - sw / 2, sc.ly(p.s, l) - sh / 2, sw, sh);
  }
  const fringe = rgba(mix(th.rough, th.grass, 0.5), 0.92);
  const fr = (p, salt) => 0.12 + 0.4 * vn(p.s / 1.7, salt) + 0.25 * vn(p.s / 7, salt + 1);
  poly(fringe, (p) => (TRAILS.has(p.t) && p.t !== 'mud' && !p.wide ? 0 : 1e9), (p) => (TRAILS.has(p.t) && p.t !== 'mud' && !p.wide ? fr(p, 441) : -1));
  poly(fringe, (p) => (TRAILS.has(p.t) && p.t !== 'mud' && !p.wide ? p.w - fr(p, 443) : 1e9), (p) => (TRAILS.has(p.t) && p.t !== 'mud' && !p.wide ? p.w : -1));
  poly(rgba(shade(th.dirt, -0.35), 0.12 + wetNow * 0.1), (p) => (TRAILS.has(p.t) && !p.wide ? p.lc - p.w * 0.18 : 1e9), (p) => (TRAILS.has(p.t) && !p.wide ? p.lc + p.w * 0.2 : -1));
  // blades along the trail edges
  ctx.strokeStyle = rgba(shade(th.rough, -0.15), 0.8); ctx.lineWidth = Math.max(1, ppm * 0.03);
  ctx.beginPath();
  for (const p of pts) {
    if (!TRAILS.has(p.t) || p.t === 'mud' || p.wide) continue;
    for (let j = 0; j < 4; j++) {
      const far = j & 1, l = far ? p.w - fr(p, 443) : fr(p, 441), x = sc.sx(p.s + j * 0.25 + H1(p.s * 4 + j, 451) * 0.2), y = sc.ly(p.s, l), hh = ppm * (0.08 + H1(p.s * 4 + j, 452) * 0.1);
      ctx.moveTo(x, y + 1); ctx.lineTo(x + hh * 0.3, y - hh);
    }
  }
  ctx.stroke();
  // roots across the woodland trails, stones on the dry ones
  for (const p of pts) {
    if (p.t === 'woods' && H1(p.s, 461) < 0.16) {
      const far = H1(p.s, 462) < 0.6, l0 = far ? p.w - 0.15 : 0.15, l1 = far ? p.w * (0.45 + H1(p.s, 463) * 0.3) : p.w * (0.25 + H1(p.s, 463) * 0.25);
      const x0 = sc.sx(p.s), y0 = sc.ly(p.s, l0), x1 = sc.sx(p.s + 0.3 + H1(p.s, 464) * 0.5), y1 = sc.ly(p.s, l1), bend = ppm * (H1(p.s, 465) - 0.5) * 0.5;
      ctx.strokeStyle = 'rgba(58,42,28,0.6)'; ctx.lineWidth = Math.max(1, ppm * 0.045);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(170,140,100,0.3)'; ctx.lineWidth = Math.max(1, ppm * 0.018);
      ctx.beginPath(); ctx.moveTo(x0, y0 - 1); ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2 - 1, x1, y1 - 1); ctx.stroke();
    }
  }
  ctx.fillStyle = rgba(mix(th.dirt, '#e8e2d4', 0.45), 0.55);
  ctx.beginPath();
  for (const p of pts) {
    if ((p.t !== 'dirt' && p.t !== 'gravel') || p.wide || p.mud > 0.5) continue;
    for (let j = 0; j < 3; j++) { const k = p.s * 3 + j, x = sc.sx(p.s + H1(k, 471)), y = sc.ly(p.s, H1(k, 472) * p.w), r = Math.max(0.8, ppm * (0.025 + H1(k, 473) * 0.03)); ctx.moveTo(x + r, y); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); }
  }
  ctx.fill();
  // 5. mud: churned dark along the line, footprints, a wet shine and water lying in the ruts
  const muddy = (p) => p.mud > 0.42;
  if (pts.some(muddy)) {
    const core = (p) => (p.t === 'mud' || TRAILS.has(p.t) ? p.w * 0.36 : hw(p) * 0.9) * clamp((p.mud - 0.35) * 2.2, 0, 1) * (0.7 + 0.5 * vn(p.s / 3.1, 481));
    poly(rgba(mix(th.dirt, '#21170f', 0.62), 0.42 + wetNow * 0.25), (p) => (muddy(p) && !p.wide ? p.lc - core(p) : 1e9), (p) => (muddy(p) && !p.wide ? p.lc + core(p) : -1));
    // footprints: dark dents with a lit back edge
    ctx.fillStyle = 'rgba(24,16,10,0.4)'; ctx.beginPath();
    const prints = [];
    for (const p of pts) {
      if (!muddy(p) || p.wide) continue;
      const c = core(p) + 0.3;
      for (let j = 0; j < 7; j++) {
        const k = p.s * 7 + j, x = sc.sx(p.s + H1(k, 491)), y = sc.ly(p.s, p.lc + (H1(k, 492) - 0.5) * 2 * c);
        const rx = Math.max(1.2, ppm * 0.11), ry = Math.max(0.8, ppm * 0.03);
        ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); prints.push(x, y, rx, ry);
      }
    }
    ctx.fill();
    ctx.fillStyle = rgba(mix(th.sky[1], '#ffffff', 0.3), 0.12 + wetNow * 0.2); ctx.beginPath();
    for (let j = 0; j < prints.length; j += 4) { const x = prints[j], y = prints[j + 1] - prints[j + 3] * 0.9, rx = prints[j + 2] * 0.8, ry = Math.max(0.6, prints[j + 3] * 0.45); ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
    ctx.fill();
    if (wetNow > 0.08) {
      // shine: the sky caught in a wet surface, as short level streaks
      const sky = mix(th.sky[1], '#ffffff', 0.35);
      for (const [a, wd, n0] of [[0.1 + wetNow * 0.12, 2.2, 0], [0.2 + wetNow * 0.3, 0.9, 1]]) {
        ctx.fillStyle = rgba(sky, a); ctx.beginPath();
        for (const p of pts) {
          if (p.mud < 0.38 || p.wide) continue;
          const nS = Math.round(1 + p.mud * 2.2 * wetNow);
          for (let j = n0; j < nS; j++) {
            const k = p.s * 9 + j;
            if (H1(k, 504) > 0.75) continue;
            const l = clamp(p.lc + (H1(k, 501) - 0.5) * 2 * Math.max(core(p), p.w * 0.35), 0.1, p.w - 0.1), len = ppm * (0.1 + Math.pow(H1(k, 503), 2) * 1.1);
            const x = sc.sx(p.s + H1(k, 502)), y = sc.ly(p.s, l), ry = Math.max(0.5, ppm * 0.012 * wd);
            ctx.moveTo(x + len, y); ctx.ellipse(x + len / 2, y, len / 2, ry, 0, 0, TAU);
          }
        }
        ctx.fill();
      }
      // water standing in the ruts (the ruts drawn by the scene follow these same lines)
      ctx.strokeStyle = rgba(mix(th.sky[1], '#c9d6df', 0.4), 0.25 + wetNow * 0.35); ctx.lineWidth = Math.max(1, ppm * 0.05);
      ctx.beginPath();
      for (const p of pts) {
        if (p.mud < 0.55 || p.wide) continue;
        const nR = Math.max(2, Math.round(p.w / 1.8));
        for (let r = 0; r < nR; r++) {
          if (H1(Math.floor(p.s / 3) * 7 + r, 58) < 0.35 || H1(Math.floor(p.s / 2) * 11 + r, 511) > 0.35 + wetNow * 0.3) continue;
          const lr = (k) => ((r + 0.5) / nR) * p.w + Math.sin(k * 0.09 + r * 2.1) * 0.45 + Math.sin(k * 0.031 + r) * 0.3;
          const l0 = lr(p.s), l1 = lr(p.s + 1);
          if (l0 > p.w - 0.3 || l0 < 0.3) continue;
          ctx.moveTo(sc.sx(p.s), sc.ly(p.s, l0) - 0.5); ctx.lineTo(sc.sx(p.s + 1), sc.ly(p.s + 1, l1) - 0.5);
        }
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
}

// A puddle at x, y (screen), rx by ry: an irregular pool with a dark wet rim, the sky in
// the water (paler at the far edge) and rings spreading on it while it rains.
export function drawPuddle(sc, ctx, x, y, rx, ry, n, rain = 0) {
  const th = sc.theme;
  ry *= 0.7;
  const u = H1(n, 521), v = H1(n, 526);
  const blob = (cx, cy, ax, ay) => { // a few overlapping pools: never a clean oval
    ctx.beginPath(); ctx.ellipse(cx, cy, ax * 0.7, ay, 0, 0, TAU);
    ctx.moveTo(cx + ax * (0.25 + u * 0.3) + ax * 0.5, cy - ay * 0.2); ctx.ellipse(cx + ax * (0.25 + u * 0.3), cy - ay * 0.2, ax * 0.5, ay * 0.7, 0, 0, TAU);
    ctx.moveTo(cx - ax * (0.25 + v * 0.3) + ax * 0.45, cy + ay * 0.15); ctx.ellipse(cx - ax * (0.25 + v * 0.3), cy + ay * 0.15, ax * 0.45, ay * 0.65, 0, 0, TAU);
  };
  ctx.fillStyle = 'rgba(30,21,14,0.4)'; blob(x, y + ry * 0.35, rx * 1.06, ry * 1.15); ctx.fill(); // the wet near bank
  const g = ctx.createLinearGradient(0, y - ry, 0, y + ry);
  g.addColorStop(0, rgba(mix(th.sky[1], '#8a8f88', 0.2), 0.75)); g.addColorStop(1, rgba(mix(th.sky[0], '#2a323a', 0.5), 0.7));
  ctx.fillStyle = g; blob(x, y, rx, ry); ctx.fill();
  if (rain > 0.05) {
    ctx.strokeStyle = `rgba(235,242,248,${(0.25 + rain * 0.3).toFixed(2)})`; ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const t = (sc.time * (1.1 + H1(n * 3 + k, 522) * 0.6) + H1(n * 3 + k, 523)) % 1, cx = x + (H1(n * 3 + k, 524) - 0.5) * rx, cy = y + (H1(n * 3 + k, 525) - 0.5) * ry * 0.8;
      const rr = Math.max(1, rx * 0.25 * t);
      ctx.moveTo(cx + rr, cy); ctx.ellipse(cx, cy, rr, rr * 0.3, 0, 0, TAU);
    }
    ctx.stroke();
  }
}

// Long shadows of the trees on a clear day, thrown toward the camera by a sun low in the
// sky behind the course. Over the field and the course, under the runners.
export function sideShadows(sc, ctx, s0, s1) {
  const S = sc.side;
  if (S.sky !== 'clear') return;
  const st = sc.race.weather?.state();
  const k = clamp(1 - ((st?.dark ?? 0) - 0.05) * 6, 0, 1) * (sc.course.weather === 'clear' ? 1 : 0.8) * clamp(1 - (st?.rain ?? 0) * 2.5, 0, 1); // the sun goes in when it rains
  if (k <= 0.05) return;
  const ppm = sc.ppm, dpm = sc.dpm, lean = sc.sunDir * 0.45;
  ctx.fillStyle = `rgba(18,28,14,${(0.12 * k).toFixed(3)})`;
  ctx.beginPath();
  const crowns = [];
  for (const t of sideTreeList(sc, s0, s1)) {
    if (t.woods) continue;
    const L = t.h * 1.15, cw = t.h * 0.45;
    const sA = t.s, dA = t.d, sB = t.s - lean * L, dB = t.d - L;
    const x0 = sc.sx(sA), y0 = sc.ly(sA, dA);
    const xm = sc.sx(sA - lean * L * 0.45), ym = sc.ly(sA - lean * L * 0.45, dA - L * 0.45);
    if (Math.max(x0, sc.sx(sB)) + cw * ppm < 0 || Math.min(x0, sc.sx(sB)) - cw * ppm > sc.W) continue;
    const tw = Math.max(1, 0.14 * ppm);
    ctx.moveTo(x0 - tw, y0); ctx.lineTo(x0 + tw, y0); ctx.lineTo(xm + tw * 0.6, ym); ctx.lineTo(xm - tw * 0.6, ym); ctx.closePath();
    const xc = sc.sx(sA - lean * L * 0.72), yc = sc.ly(sA - lean * L * 0.72, dA - L * 0.72);
    crowns.push([xc, yc, cw * 0.6 * ppm, Math.max(3, cw * 0.5 * dpm), Math.round(t.s)]);
  }
  ctx.fill();
  ctx.globalAlpha = 0.55 * k;
  for (const [xc, yc, rx, ry, n] of crowns) ctx.drawImage(S.shadow[n & 1], xc - rx, yc - ry, rx * 2, ry * 2);
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ crowd and furniture
// Fans behind the far tape: one row along most of the course, two to four deep at the start,
// the finish and on the climbs. They cheer as the runners come past; brollies in the rain,
// a few flags in team colours, children at the front.
export function sideCrowd(sc, s0, s1, items) {
  const tr = sc.track, D = tr.D, th = sc.theme, top = sc.topDepth, S = sc.side;
  const st = sc.race.weather?.state();
  const raining = st ? st.rain > 0.12 : sc.wet;
  const rs = [];
  for (const r of sc.race.runners) if (r.s > s0 - 20 && r.s < s1 + 20 && !r.done) rs.push(r.s);
  rs.sort((a, b) => a - b);
  const nearest = (s) => {
    let lo = 0, hi = rs.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (rs[m] < s) lo = m + 1; else hi = m; }
    return Math.min(lo < rs.length ? rs[lo] - s : 1e9, lo > 0 ? s - rs[lo - 1] : 1e9);
  };
  const teams = S.teams;
  for (let m = Math.floor(s0) - 2; m < s1 + 2; m++) {
    if (m < -30 || m > D + 40) continue;
    if (sc.onBridge(m, 3)) continue;
    const s0m = clamp(m, 0, D), g = tr.grade[tr.idx(s0m)], woods = sc.inWoods(s0m);
    const hot = (m < 150 || D - m < 350 ? 1 : 0) + (g > 0.04 ? 0.8 : 0);
    const w = tr.widthAt(s0m);
    for (let r = 0; r < 3; r++) {
      const p = r === 0 ? th.crowd * 0.11 * (1 + 2 * hot) * (woods ? 0.35 : 1) : th.crowd * 0.11 * hot * 1.7 * (1 - r * 0.15) * (woods ? 0.2 : 1);
      if (p <= 0) break;
      for (let j = 0; j < 2; j++) {
        const key = m * 8 + r * 2 + j;
        if (H1(key, 601) > p) continue;
        const s = m + j * 0.5 + H1(key, 602) * 0.45, d = w + 0.8 + r * 0.62 + H1(key, 603) * 0.3;
        if (sc.vd(s0m, d) > top) continue;
        // one of a few dozen fans, drawn once and cached: children only in the front row
        let pi = Math.floor(H1(key, 613) * FAN_PROTOS);
        if (r > 0 && pi < FAN_KIDS) pi += FAN_KIDS;
        const umb = raining && H1(key, 611) < 0.32 ? Math.floor(H1(key, 612) * UMBRELLAS.length) : -1;
        let cheer = H1(key, 614) * 0.7;
        let flag = null;
        if (hot && teams.length && H1(key, 615) < 0.07 && umb < 0) { flag = teams[Math.floor(H1(key, 616) * teams.length)].colors; cheer = 0.8; }
        const dn = nearest(s);
        if (dn < 16) cheer = Math.max(cheer, 0.42 + 0.5 * (1 - dn / 16) * H1(key, 617));
        const mode = umb >= 0 ? 'brolly' : cheer > 0.62 ? 'cheer' : cheer > 0.4 ? 'clap' : 'idle';
        items.push({ type: 'fan', s, d, pi, mode, umb, ph: H1(key, 618) * TAU, flag, draw: drawFan });
      }
    }
  }
}

const FAN_PROTOS = 48, FAN_KIDS = 6, FAN_FRAMES = 6;
// a fan, drawn once at about the size they'll be shown and kept: the crowd at a finish is a
// couple of hundred people, too many to draw limb by limb every frame
// the fan drawn for a crowd slot: one of the prototypes, in a pose and a frame of it
function fanPose(sc, S, pi, mode, f, umb) {
  if (!S.protos) {
    S.protos = [];
    for (let i = 0; i < FAN_PROTOS; i++) {
      const sp = { ...sc.fan(70000 + i * 7919) };
      if (i < FAN_KIDS) sp.h = 1.15 + H1(i, 619) * 0.3;
      S.protos.push(sp);
    }
  }
  const proto = S.protos[pi];
  const sp = { ...proto, flag: null, cheer: mode === 'cheer' ? 0.8 : mode === 'clap' ? 0.5 : 0.1, umbrella: mode === 'brolly' ? UMBRELLAS[umb] : null }; // flags are waved separately
  const t = ((TAU * f) / FAN_FRAMES - (sp.seed || 0)) / 7; // the pose at this frame of the arm swing
  return { sp, t, key: pi * 1000 + (mode === 'cheer' ? 100 : mode === 'clap' ? 200 : mode === 'brolly' ? 300 : 0) + f * 10 + (umb + 1) };
}
function fanSprite(sc, S, pi, mode, f, umb) {
  if (!S.fanCache || Math.abs(sc.ppm - S.fanPpm) > S.fanPpm * 0.18) { S.fanCache = new Map(); S.fanPpm = sc.ppm * 0.93; }
  const { sp, t, key } = fanPose(sc, S, pi, mode, f, umb);
  let c = S.fanCache.get(key);
  if (c) return c;
  const s = S.fanPpm;
  const w = 1.5 * s, h = (sp.h + 0.75) * s;
  const draw = (x) => { if (sp.h * s >= 20) drawSpectatorFront(x, w / 2, h - 1, s, sp, t, { cold: sc.cold }); else drawSpectator(x, w / 2, h - 1, s, sp, t); };
  let cv;
  if (sc.pixel) cv = sc.pp.bakeCss(w, h, draw); // the pixel style: a pixel sprite (pixelPeople.js)
  else { const [c0, x] = sc.canvas(w, h); draw(x); cv = c0; }
  c = { cv, w, h, h0: sp.h };
  S.fanCache.set(key, c);
  return c;
}

function drawFan(sc, ctx, x, y, dsc, it) {
  const S = sc.side, s = sc.ppm * dsc;
  const anim = it.mode === 'cheer' || it.mode === 'clap';
  const f = anim ? Math.floor((((sc.time * 7 + it.ph) % TAU) / TAU) * FAN_FRAMES) % FAN_FRAMES : 0;
  // the pixel style: a fine pixel sprite at the size they're seen at (pixelPeople.js), else
  // one drawn once and scaled
  let h0;
  if (sc.pixel) { const P = fanPose(sc, S, it.pi, it.mode, f, it.umb); if (sc.pp.crowd(ctx, x, y, s, P.sp, P.t, P.key)) h0 = P.sp.h; }
  if (h0 == null) {
    const c = fanSprite(sc, S, it.pi, it.mode, f, it.umb), k = s / S.fanPpm;
    ctx.drawImage(c.cv, x - (c.w / 2) * k, y - (c.h - 1) * k, c.w * k, c.h * k);
    h0 = c.h0;
  }
  if (it.flag) {
    const sp = { h: h0 };
    const hx = x + 0.3 * s, hy = y - (sp.h * 0.8 + 0.36) * s, top = hy - 1.05 * s, wave = Math.sin(sc.time * 4 + it.s) * 0.08 * s;
    ctx.strokeStyle = '#d8d6d0'; ctx.lineWidth = Math.max(1, 0.03 * s); ctx.beginPath(); ctx.moveTo(hx, hy + 0.1 * s); ctx.lineTo(hx, top); ctx.stroke();
    const fw = 0.75 * s, fh = 0.48 * s;
    ctx.fillStyle = it.flag[0]; ctx.beginPath(); ctx.moveTo(hx, top); ctx.quadraticCurveTo(hx + fw * 0.5, top + wave, hx + fw, top + wave * 0.5); ctx.lineTo(hx + fw, top + fh + wave * 0.5); ctx.quadraticCurveTo(hx + fw * 0.5, top + fh + wave, hx, top + fh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = it.flag[1] || '#ffffff'; ctx.fillRect(hx, top + fh * 0.4 + wave * 0.6, fw, fh * 0.2);
  }
}

// distance boards (miles in the US), banners on the tapes near the start and finish, the
// starter's stand. All stand behind the far tape, so they sort in with the crowd.
export function sideFurniture(sc, s0, s1, items) {
  const tr = sc.track, D = tr.D, S = sc.side;
  const unit = S.us ? 1609.344 : 1000;
  for (let k = 1; k * unit < D; k++) {
    const s = k * unit;
    if (s < s0 - 5 || s > s1 + 5) continue;
    items.push({ type: 'board', s, d: tr.widthAt(s) + 0.55, label: `${k} ${S.us ? 'MI' : 'KM'}`, draw: drawBoard });
  }
  // banners hung on the far tape between its posts
  const post = 7, name = (sc.course.name || '').toUpperCase();
  for (let s = Math.floor(s0 / post) * post; s < s1 + post; s += post) {
    const k = Math.round(s / post);
    const nearEnd = (s > D - 230 && s < D - 4) || (s > 4 && s < 70);
    if (!nearEnd || H1(k, 621) < 0.18 || sc.onBridge(s, 3)) continue;
    items.push({ type: 'banner', s: s + 0.35, d: tr.widthAt(clamp(s, 0, D)) + 0.04, k, text: H1(k, 622) < 0.5 ? name : 'CROSS COUNTRY', draw: drawBanner });
  }
  // the starter on a stand at the far end of the line
  if (s0 < 10 && s1 > -10) items.push({ type: 'starter', s: -1.2, d: tr.widthAt(0) + 1.6, draw: drawStarter });
}

function drawBoard(sc, ctx, x, y, dsc, it) {
  const k = sc.ppm * dsc;
  const bw = 1.0 * k, bh = 0.72 * k, by = y - 1.75 * k;
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = Math.max(1, 0.05 * k);
  ctx.beginPath(); ctx.moveTo(x - bw * 0.35, y); ctx.lineTo(x - bw * 0.3, by + bh); ctx.moveTo(x + bw * 0.35, y); ctx.lineTo(x + bw * 0.3, by + bh); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x - sc.sunDir * 0.2 * k, y, bw * 0.45, Math.max(1, 0.06 * k), 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f4f1e8'; roundRect(ctx, x - bw / 2, by, bw, bh, 0.05 * k); ctx.fill();
  ctx.fillStyle = '#c8102e'; ctx.fillRect(x - bw / 2, by, bw, bh * 0.2);
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(sc.sunDir > 0 ? x - bw / 2 : x + bw * 0.35, by, bw * 0.15, bh);
  ctx.fillStyle = '#141414'; ctx.font = `800 ${Math.max(8, Math.round(0.42 * k))}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(it.label, x, by + bh * 0.6);
}

function drawBanner(sc, ctx, x, y, dsc, it) {
  const tr = sc.track, D = tr.D, sA = it.s, sB = it.s + 6.3;
  const wA = tr.widthAt(clamp(sA, 0, D)) + 0.04, wB = tr.widthAt(clamp(sB, 0, D)) + 0.04;
  const kA = sc.ppm * sc.depthScale(sc.vd(sA, wA)), kB = sc.ppm * sc.depthScale(sc.vd(sB, wB));
  const xA = sc.sx(sA), xB = sc.sx(sB), yA = sc.ly(sA, wA), yB = sc.ly(sB, wB);
  if (xB < 0 || xA > sc.W) return;
  const lo = 0.12, hi = 0.88;
  const dark = H1(it.k, 623) < 0.5, bg = dark ? '#16305a' : '#f3f1ea', fg = dark ? '#ffffff' : '#c8102e';
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(xA, yA - lo * kA); ctx.lineTo(xB, yB - lo * kB); ctx.lineTo(xB, yB - hi * kB); ctx.lineTo(xA, yA - hi * kA); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark ? '#c8102e' : '#16305a';
  ctx.beginPath(); ctx.moveTo(xA, yA - lo * kA); ctx.lineTo(xB, yB - lo * kB); ctx.lineTo(xB, yB - (lo + 0.1) * kB); ctx.lineTo(xA, yA - (lo + 0.1) * kA); ctx.closePath(); ctx.fill();
  let size = Math.round(0.46 * Math.min(kA, kB));
  ctx.font = `800 ${size}px "Barlow Condensed", sans-serif`;
  const tw = ctx.measureText(it.text).width, room = (xB - xA) * 0.9;
  if (tw > room) { size = Math.floor((size * room) / tw); ctx.font = `800 ${size}px "Barlow Condensed", sans-serif`; }
  if (size >= 7) {
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tx = (xA + xB) / 2, ty = (yA + yB) / 2 - 0.52 * (kA + kB) / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(xA, ty - size, xB - xA, size * 2); ctx.clip(); ctx.fillText(it.text, tx, ty + 1); ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.moveTo(xA, yA - hi * kA); ctx.lineTo(xB, yB - hi * kB); ctx.lineTo(xB, yB - (hi - 0.06) * kB); ctx.lineTo(xA, yA - (hi - 0.06) * kA); ctx.closePath(); ctx.fill();
}

function drawStarter(sc, ctx, x, y, dsc, it) {
  const k = sc.ppm * dsc, ph = 1.1 * k;
  ctx.fillStyle = '#5a5e66'; ctx.fillRect(x - 0.6 * k, y - ph, 1.2 * k, 0.12 * k);
  ctx.strokeStyle = '#3a3d44'; ctx.lineWidth = Math.max(1, 0.06 * k);
  ctx.beginPath(); ctx.moveTo(x - 0.5 * k, y); ctx.lineTo(x - 0.5 * k, y - ph); ctx.moveTo(x + 0.5 * k, y); ctx.lineTo(x + 0.5 * k, y - ph); ctx.moveTo(x - 0.5 * k, y); ctx.lineTo(x + 0.5 * k, y - ph); ctx.stroke();
  const sp = { h: 1.75, coat: '#c8102e', pants: '#24262b', skin: '#e5b48f', hat: '#1b1b1b', umbrella: null, cheer: sc.race.t < 2 ? 0.7 : 0.1, seed: 7 };
  drawSpectatorFront(ctx, x, y - ph, k, sp, 0, { cold: sc.cold });
  void it;
}

// Items in the course itself that sort in with the runners: the team flags behind each
// start box.
export function sideCourseItems(sc, s0, s1) {
  const out = [];
  if (s0 > 4 || s1 < -14) return out;
  const tr = sc.track, w = tr.widthAt(0), S = sc.side, teams = S.teams;
  if (!teams.length) return out;
  for (let l = 2, i = 0; l < w - 1; l += 4, i++) {
    const col = teams[i % teams.length].colors;
    out.push({ s: -7.6, dep: l, draw: (ctx) => {
      const x = sc.sx(-7.6), y = sc.ly(-7.6, l), k = sc.ppm * sc.depthScale(sc.vd(-7.6, l));
      ctx.strokeStyle = '#e8e6e0'; ctx.lineWidth = Math.max(1, 0.035 * k); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 1.25 * k); ctx.stroke();
      const wave = Math.sin(sc.time * 3 + l) * 0.04 * k;
      ctx.fillStyle = col[0]; ctx.fillRect(x, y - 1.25 * k + wave, 0.5 * k, 0.34 * k);
      ctx.fillStyle = col[1] || '#ffffff'; ctx.fillRect(x, y - 1.25 * k + 0.13 * k + wave, 0.5 * k, 0.08 * k);
    } });
  }
  return out;
}

// detail on the ground nearest the camera, below the course: clumps of longer grass with
// pale tips, clover flowers
export function sideNear(sc, ctx, s0, s1) {
  const th = sc.theme, ppm = sc.ppm, tr = sc.track, D = tr.D;
  const light = rgba(mix(th.rough, '#eef0c0', 0.4), 0.55), dark = rgba(shade(th.rough, -0.35), 0.5);
  ctx.lineWidth = Math.max(1, ppm * 0.04);
  for (const [col, salt] of [[dark, 0], [light, 1]]) {
    ctx.strokeStyle = col; ctx.beginPath();
    for (let m = Math.floor(s0); m < s1; m++) {
      if (sc.onBridge(m, 1)) continue;
      for (let j = 0; j < 3; j++) {
        const k = m * 3 + j;
        if (H1(k, 701) > 0.55) continue;
        const d = -1.2 - H1(k, 702) * 5.5, x = sc.sx(m + H1(k, 703)), y = sc.ly(m, d);
        if (y > sc.H + 4) continue;
        const hh = (0.12 + H1(k, 704) * 0.22) * ppm * (1 + (-d - 1) * 0.06);
        for (let b = 0; b < 3; b++) { const lean = (b - 1) * 0.22 + (H1(k * 4 + b, 705) - 0.5) * 0.2; const bx = x + (b - 1) * ppm * 0.05 + salt; ctx.moveTo(bx, y); ctx.lineTo(bx + lean * hh, y - hh * (0.8 + 0.3 * H1(k * 4 + b, 706)) + salt); }
      }
    }
    ctx.stroke();
  }
  if (!sc.cold) {
    ctx.fillStyle = 'rgba(250,250,240,0.8)'; ctx.beginPath();
    for (let m = Math.floor(s0); m < s1; m++) {
      if (H1(m, 711) > 0.3 || !mown(sc, clamp(m, 0, D))) continue;
      const x = sc.sx(m + H1(m, 712)), y = sc.ly(m, -1 - H1(m, 713) * 4), r = Math.max(1, ppm * 0.03);
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
  }
  void luminance;
}
