// Landmarks: the things you'd recognize from each venue, drawn as distant silhouettes.
// Each course lists them in its data with a place on the course map, so they sit in the
// right direction in the camera behind the runner and pass by in the broadcast view.
//
// A landmark's `at` is in course-map units (the 0–100 drawing in courses.js), or it is
// `dir` (compass degrees, 0 = north/up the map) and `dist` (meters) from the map center.
// `base` is the ground height under it in meters. `open` marks a far one seen across open
// ground, with no tree line in front of it in the broadcast view.
//
// Draw functions work in meters about the landmark's base center (y up) and take k, the
// pixels per meter at that distance, and C, which hazes a color for the distance.

const TAU = Math.PI * 2;

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {[number, number][]} Pts */
/**
 * @typedef {object} Landmark
 * @property {number} w  width in meters
 * @property {number} h  height in meters
 * @property {boolean} [solid]  built for real in the view behind the runner (structures.js), so not drawn flat there
 * @property {(ctx: Ctx, x: number, y: number, k: number, C: (c: string) => string, o: Placed) => void} draw
 */
/** @typedef {ReturnType<typeof pen>} Pen */
/** a landmark as a course lists it @typedef {{ kind: string, at?: [number, number], dir?: number, dist?: number,
 *   base?: number, open?: boolean, zoom?: number, wall?: string, roof?: string }} Spot */
/** and placed (placeLandmarks)
 * @typedef {Spot & { x: number, y: number, p: number, dist: number, def: Landmark }} Placed
 */

/** a seeded stream of numbers in [0, 1) @param {number} seed */
const lcg = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

/** a cliff band under the skyline hy, from a0 to a1, h0 to h1 high, with scree below it
 * @param {Pen} p @param {(a: number) => number} hy @param {() => number} rnd @param {string[]} cols  face, cleft, scree
 * @param {[number, number, number, number]} span */
function crags({ ctx, x, y, k }, hy, rnd, [face, cleft, scree], [a0, a1, h0, h1]) {
  /** @type {Pts} */
  const top = [], bot = [];
  for (let a = a0; a <= a1; a += 10) {
    const t = (a - a0) / (a1 - a0), h = h0 + (h1 - h0) * t * (1 - t) * 4;
    top.push([a, hy(a) - 3]); bot.push([a, hy(a) - 3 - h]);
  }
  ctx.fillStyle = scree; ctx.beginPath();
  bot.forEach(([a, b], i) => { const X = x + a * k, Y = y - (b - 2) * k; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X,
    Y); });
  for (let i = bot.length - 1; i >= 0; i--) { const [a, b] = bot[i]; ctx.lineTo(x + (a + 6) * k, y - Math.max(2,
    b * 0.55) * k); }
  ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = face; ctx.beginPath();
  top.forEach(([a, b], i) => { const X = x + a * k, Y = y - b * k; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(x + bot[i][0] * k, y - bot[i][1] * k);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = cleft; ctx.lineWidth = Math.max(0.6, 1.6 * k);
  for (let i = 1; i < top.length - 1; i++) {
    if (rnd() < 0.35) continue;
    const [a, b] = top[i];
    ctx.beginPath(); ctx.moveTo(x + a * k, y - b * k); ctx.lineTo(x + (a + rnd() * 4) * k, y - bot[i][1] * k);
      ctx.stroke();
  }
}

/** a pen for one landmark: shapes in meters about its base center (y up) @param {Ctx} ctx @param {number} x
 * @param {number} y @param {number} k */
function pen(ctx, x, y, k) {
  return {
    ctx, x, y, k,
    /** @param {Pts} pts @param {string} col */
    poly(pts, col) {
      ctx.fillStyle = col; ctx.beginPath();
      pts.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * k, y - b * k) : ctx.moveTo(x + a * k, y - b * k)));
      ctx.closePath(); ctx.fill();
    },
    /** @param {number} x0 @param {number} y0 @param {number} w @param {number} h @param {string} col */
    rect(x0, y0, w, h, col) { ctx.fillStyle = col; ctx.fillRect(x + x0 * k, y - (y0 + h) * k, w * k, h * k); },
    /** a smooth hill profile through (x, h) points @param {Pts} pts @param {string} col */
    hill(pts, col) {
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(x + pts[0][0] * k, y);
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = pts[i], [c, d] = pts[i + 1];
        ctx.quadraticCurveTo(x + a * k, y - b * k, x + ((a + c) / 2) * k, y - ((b + d) / 2) * k);
      }
      const [la, lb] = pts[pts.length - 1];
      ctx.lineTo(x + la * k, y - lb * k); ctx.lineTo(x + la * k, y); ctx.closePath(); ctx.fill();
    },
  };
}

/** Mount Panorama: the pit building @param {Pen} p @param {(c: string) => string} C @param {boolean} fine */
function pitGarages(p, C, fine) {
  // the pit building: a row of garages, a glazed first floor, a sponsor fascia and a roof
  p.rect(-130, 0, 200, 9, C('#d9d6cf'));
  p.rect(-130, 6, 200, 2.5, C('#56697a'));
  if (fine) for (let a = -130; a <= 70; a += 3) p.rect(a - 0.1, 6, 0.2, 2.5, C('#c9ccce'));
  p.rect(-130, 5.6, 200, 0.4, C('#b9b6ae'));
  for (let a = -126, i = 0; a < 68; a += 9, i++) {
    const open = i % 5 === 2;
    p.rect(a - 0.3, 0, 7.6, 5.4, C('#7d8288'));
    p.rect(a, 0, 7, 5.1, C(open ? '#2a2d32' : '#a3a8ad'));
    for (let h = 0.45; fine && !open && h < 5.1; h += 0.45) p.rect(a, h, 7, 0.08, C('#878c92'));
    if (fine && open) p.rect(a + 2, 0, 3, 1.1, C('#c8102e'));
  }
  pitFascia(p, C);
  // pit wall along the front
  p.rect(-134, 0, 208, 1.0, C('#eeece6'));
  for (let a = -130; fine && a < 70; a += 12) p.rect(a, 0.25, 6, 0.55, C(a % 24 ? '#2f6fb3' : '#e2231a'));
}
/** the pit building's sponsor fascia and roof @param {Pen} p @param {(c: string) => string} C */
function pitFascia(p, C) {
  const { ctx, x, y, k } = p;
  p.rect(-130, 8.5, 200, 2.3, C('#2f6fb3'));
  for (let a = -122; a < 66; a += 32) { p.rect(a, 8.8, 14, 1.7, C('#f4f2ec')); p.rect(a + 14, 8.8, 3, 1.7,
    C('#e2231a')); }
  if (k * 1.3 > 6) {
    ctx.fillStyle = C('#1d2b3a'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${1.35 * k}px "Barlow Condensed", sans-serif`;
    for (let a = -122; a < 66; a += 32) ctx.fillText('PANORAMA', x + (a + 7) * k, y - 9.65 * k, 13 * k);
  }
  p.rect(-131.5, 10.8, 203, 0.9, C('#8a8f95'));
  p.rect(-131.5, 10.8, 203, 0.25, C('#5e6369'));
}
/** its race control tower @param {Pen} p @param {(c: string) => string} C @param {boolean} fine */
function pitTower(p, C, fine) {
  // race control tower: a glazed floor on each level, a control room on top
  p.rect(72, 0, 16, 22, C('#c9c6bf'));
  p.rect(86, 0, 2, 22, C('#aeaba4'));
  for (let h = 3; h < 20; h += 4) {
    p.rect(73, h, 14, 1.8, C('#5b6f80'));
    if (fine) for (let a = 75; a < 87; a += 2.5) p.rect(a, h, 0.2, 1.8, C('#c9c6bf'));
  }
  p.rect(71, 22, 18, 3.4, C('#3e5a70'));
  if (fine) for (let a = 72.5; a < 89; a += 2) p.rect(a, 22, 0.2, 3.4, C('#9fb1bf'));
  p.rect(69.5, 25.4, 21, 1.1, C('#3e4a55'));
  p.rect(79.6, 26.5, 0.4, 3.5, C('#3e4a55'));
}
/** its grandstand @param {Pen} p @param {(c: string) => string} C @param {boolean} fine */
function pitStand(p, C, fine) {
  const { ctx, x, y, k } = p;
  // the grandstand: tiers of seats under a cantilevered roof
  p.poly([[92, 0], [132, 0], [132, 12], [92, 20]], C('#a5a19a'));
  p.poly([[93, 1.5], [131, 1.5], [131, 11.2], [93, 17.5]], C('#6c7178'));
  for (let t = 1; t < 9; t++) { const h = 1.5 + t * 1.9, a1 = Math.min(131, 93 + ((17.5 - h) / 6.3) * 38);
    if (a1 > 94) p.rect(93, h - 0.3, a1 - 93, 0.3, C('#8e939a')); }
  if (fine) {
    const rnd = lcg(3);
    const shirts = ['#e8e4da', '#2f5c9e', '#c8102e', '#f2c230', '#1d6b3c', '#3b3b3b'];
    for (let i = 0; i < 140; i++) { const a = 94 + rnd() * 36, top = 17.5 - ((a - 93) / 38) * 6.3,
      h = 2 + rnd() * (top - 3); ctx.fillStyle = C(shirts[Math.floor(rnd() * shirts.length)]);
      ctx.fillRect(x + a * k, y - h * k, Math.max(1, 0.5 * k), Math.max(1, 0.6 * k)); }
  }
  for (const [a, h] of [[93, 20], [112, 16], [131, 12]]) p.rect(a - 0.3, 0, 0.6, h, C('#8d8a84'));
  p.poly([[89, 20], [134, 11.6], [134, 12.6], [89, 21.5]], C('#e8e6e0'));
}

/** @type {Record<string, Landmark | undefined>} */
export const LANDMARKS = {
  // Arthur's Seat and the Salisbury Crags above Holyrood Park: the lion's head summit,
  // the long back, and the cliff band of the crags
  arthur: { w: 1900, h: 200, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    /** @type {Pts} */
    const P = [[-950, 0], [-760, 40], [-520, 95], [-360, 128], [-250, 168], [-170, 192], [-110, 184], [-40, 150], [80,
      132],
      [260, 112], [420, 82], [560, 70], [700, 40], [950, 0]];
    p.hill(P, C('#6f7656'));
    // the height of the skyline at a: things sit on the hill, not float in front of it
    /** @param {number} a */
    const hy = (a) => {
      const i = P.findIndex(([a1], j) => j > 0 && a <= a1);
      if (i < 0) return 0;
      const [a0, b0] = P[i - 1], [a1, b1] = P[i];
      return b0 + ((b1 - b0) * (a - a0)) / (a1 - a0);
    };
    // gorse: dark rounded clumps scattered down the slopes, denser near the top
    const rnd = lcg(11), gorse = C('#646b4e'), gorse2 = C('#686f52');
    for (let i = 0; i < 160; i++) {
      const a = -760 + rnd() * 1420, top = hy(a), d = 5 + Math.pow(rnd(), 1.6) * top * 0.8;
      if (top - d < 4) continue;
      ctx.fillStyle = rnd() < 0.5 ? gorse : gorse2;
      ctx.beginPath(); ctx.ellipse(x + a * k, y - (top - d) * k, (3 + rnd() * 8) * k, (1.5 + rnd() * 2.5) * k, 0, 0,
        TAU); ctx.fill();
    }
    // Salisbury Crags: a cliff band just under the skyline on the western shoulder, with scree fanning out below it
    const cols = [C('#8a7d69'), C('#5f574b'), C('#7d7663')];
    crags(p, hy, rnd, cols, [250, 590, 10, 24]);
    crags(p, hy, rnd, cols, [-205, -125, 6, 12]);
  } },
  // the view south from Parliament Hill: the City towers, the Shard, St Paul's, the BT Tower
  london: { w: 3600, h: 310, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const low = C('#5f676e'), mid = C('#4b535b'), dark = C('#3f464e');
    // low rooftops across the whole view
    const rnd = lcg(7);
    for (let a = -1800; a < 1700;) { const w = 40 + rnd() * 110, h = 18 + rnd() * 30; p.rect(a, 0, w, h, low); a += w; }
    // BT Tower, west
    p.rect(-1500, 0, 16, 150, mid); p.rect(-1506, 150, 28, 14, dark); p.rect(-1500, 164, 16, 14, mid);
    // St Paul's dome and lantern
    p.rect(160, 0, 110, 50, mid);
    ctx.fillStyle = mid; ctx.beginPath(); ctx.ellipse(x + 215 * k, y - 62 * k, 38 * k, 36 * k, 0, Math.PI, TAU);
      ctx.fill();
    p.rect(207, 92, 16, 18, mid); p.rect(212, 110, 6, 10, mid);
    // the City cluster
    for (const [a, w, h] of [[500, 50, 180], [560, 45, 230], [615, 55, 278], [680, 40, 200], [730, 60, 160], [800, 45,
      225], [860, 50, 140]]) p.rect(a, 0, w, h, dark);
    // the Gherkin
    ctx.fillStyle = mid; ctx.beginPath(); ctx.ellipse(x + 950 * k, y - 85 * k, 28 * k, 95 * k, 0, 0, TAU); ctx.fill();
    // the Shard, south of the river
    p.poly([[1150, 0], [1235, 0], [1198, 310], [1190, 310]], C('#56636e'));
    // cranes
    ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, 3 * k);
    for (const a of [-700, 360, 1450]) { ctx.beginPath(); ctx.moveTo(x + a * k, y); ctx.lineTo(x + a * k, y - 120 * k);
      ctx.moveTo(x + (a - 25) * k, y - 118 * k); ctx.lineTo(x + (a + 70) * k, y - 118 * k); ctx.stroke(); }
  } },
  // Center City Philadelphia from Belmont Plateau, 5 km south-east: City Hall's tower among the glass towers
  // (each at its place across the view and its real height, west of the Schuylkill the FMC Tower and Cira Center)
  philly: { w: 2400, h: 345, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const low = C('#66707a'), mid = C('#525c66'), dark = C('#454e58'), glass = C('#5b6b7a'), stone = C('#6e6a62');
    // mid-rise blocks across the city's width
    const rnd = lcg(19);
    for (let a = -760; a < 1120;) {
      const w = 30 + rnd() * 70, h = (a > -450 && a < 420 ? 70 : 25) + rnd() * (a > -450 && a < 420 ? 80 : 40);
      p.rect(a, 0, w, h, low); a += w + rnd() * 25;
    }
    // City Hall: the building, its tower, the clock stage, the dome and William Penn
    p.rect(-255, 0, 150, 45, stone); p.rect(-192, 45, 24, 80, stone); p.rect(-195, 118, 30, 14, stone);
    p.poly([[-192, 132], [-168, 132], [-172, 152], [-188, 152]], stone); p.rect(-182, 152, 4, 15, C('#5f5848'));
    // Comcast Center: the tall glass obelisk
    p.poly([[-64, 0], [-10, 0], [-12, 282], [-37, 297], [-62, 282]], glass);
    // Three Logan Square
    p.poly([[-2, 0], [38, 0], [38, 205], [18, 225], [-2, 205]], mid);
    // Comcast Technology Center: the tallest, flat-topped
    p.rect(102, 0, 52, 330, dark); p.rect(108, 330, 40, 12, mid);
    // One Liberty Place and its spire, Two Liberty Place
    p.rect(66, 0, 48, 190, glass); p.poly([[70, 190], [110, 190], [100, 230], [80, 230]], glass);
    p.poly([[82, 230], [98, 230], [91, 288], [89, 288]], glass);
    p.rect(186, 0, 40, 200, mid); p.poly([[186, 200], [226, 200], [214, 248], [206, 258], [198, 248]], mid);
    // BNY Mellon Center with its stepped top
    p.rect(254, 0, 44, 214, dark); p.poly([[254, 214], [298, 214], [282, 241], [270, 241]], dark);
    // across the river: Cira Center and the FMC Tower
    p.poly([[728, 0], [772, 0], [772, 120], [728, 133]], glass);
    p.rect(850, 0, 44, 223, mid);
    // cranes
    ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, 3 * k);
    for (const a of [-420, 520]) { ctx.beginPath(); ctx.moveTo(x + a * k, y); ctx.lineTo(x + a * k, y - 140 * k);
      ctx.moveTo(x + (a - 25) * k, y - 138 * k); ctx.lineTo(x + (a + 70) * k, y - 138 * k); ctx.stroke(); }
  } },
  // a stadium: grandstand, roof and light towers (Hilmer Lodge, White Stadium)
  stadium: { w: 200, h: 40, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    p.poly([[-100, 0], [100, 0], [90, 14], [-90, 14]], C('#a59a88'));
    p.poly([[-70, 14], [70, 14], [60, 24], [-60, 24]], C('#8a8476'));
    p.rect(-64, 24, 128, 3, C('#d7d4cc'));
    for (let a = -88; a < 90; a += 12) p.rect(a, 2, 7, 9, C('#7b7366'));
    for (const a of [-96, 96]) { p.rect(a - 1, 0, 2, 38, C('#62666a')); p.rect(a - 6, 36, 12, 6, C('#e9e7df')); }
  } },
  // the California Tower and the museum wings in Balboa Park
  ctower: { w: 160, h: 62, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const wall = C('#e7dcc6'), roof = C('#b98c4e');
    p.rect(-70, 0, 50, 16, wall); p.rect(20, 0, 60, 14, wall);
    p.rect(-12, 0, 24, 40, wall); p.rect(-9, 40, 18, 9, wall); p.rect(-6, 49, 12, 5, wall);
    ctx.fillStyle = C('#3f7fa7'); ctx.beginPath(); ctx.ellipse(x, y - 54 * k, 6 * k, 6 * k, 0, Math.PI, TAU);
      ctx.fill();
    p.rect(-0.6, 59, 1.2, 4, roof);
    for (const a of [-7, -1, 5]) p.rect(a, 42, 2, 4, C('#3c3a35'));
    ctx.fillStyle = C('#3f7fa7'); ctx.beginPath(); ctx.ellipse(x - 42 * k, y - 16 * k, 10 * k, 8 * k, 0, Math.PI, TAU);
      ctx.fill();
    p.poly([[18, 14], [82, 14], [76, 19], [24, 19]], roof);
  } },
  // a two-story Georgian stone house with a hipped roof (Van Cortlandt House, Moesgaard manor)
  // eslint-disable-next-line max-params -- chase.js (another group's) and sideView.js pass the landmark sixth
  house: { w: 30, h: 15, draw(ctx, x, y, k, C, o) {
    const p = pen(ctx, x, y, k);
    p.rect(-14, 0, 28, 9, C(o.wall ?? '#a39279'));
    p.poly([[-15, 9], [15, 9], [10, 14], [-10, 14]], C(o.roof ?? '#4c4a4c'));
    for (const a of [-11, -6, 3, 8]) for (const b of [1.5, 5.5]) p.rect(a, b, 2, 2.4, C('#3b3631'));
    p.rect(-1.2, 0, 2.4, 3.6, C('#3b3631'));
    for (const a of [-8, 8]) p.rect(a - 0.8, 12, 1.6, 4, C(o.wall ?? '#a39279'));
  } },
  // a red barn and silo
  barn: { w: 40, h: 18, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    p.rect(-12, 0, 22, 8, C('#9b3b2c'));
    p.poly([[-13, 8], [11, 8], [8, 12.5], [-1, 14.5], [-10, 12.5]], C('#5a3d33'));
    p.rect(-3, 0, 6, 5.5, C('#6e2a20'));
    p.rect(13, 0, 5, 17, C('#b8b3a8'));
    ctx.fillStyle = C('#8e8a82'); ctx.beginPath(); ctx.ellipse(x + 15.5 * k, y - 17 * k, 2.5 * k, 2 * k, 0, Math.PI,
      TAU); ctx.fill();
  } },
  // the Mount Panorama pit complex: pit garages, the race control tower and the grandstand
  pits: { w: 260, h: 30, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k), fine = k > 0.9; // close enough for windows, door slats and lettering
    pitGarages(p, C, fine); pitTower(p, C, fine); pitStand(p, C, fine);
  } },
  // a village church with a campanile (San Vittore Olona)
  church: { w: 40, h: 42, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    p.rect(-16, 0, 22, 12, C('#c8ab8a'));
    p.poly([[-17, 12], [7, 12], [-5, 18]], C('#9a5a3e'));
    p.rect(8, 0, 7, 34, C('#b9977a'));
    p.rect(9.5, 27, 1.6, 4, C('#4a3e35')); p.rect(12, 27, 1.6, 4, C('#4a3e35'));
    p.poly([[7.5, 34], [15.5, 34], [11.5, 41]], C('#9a5a3e'));
    p.rect(11.2, 41, 0.6, 3, C('#4a3e35'));
  } },
  // Boone Pickens Stadium, Stillwater: the brick bowl with the tall west-side tower of suites
  // and press box, its glass bands and the orange trim
  pickens: { w: 260, h: 52, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const brick = C('#8e4f3c'), brick2 = C('#7a4334'), glass = C('#4c5b68'), orange = C('#e07a2a'),
      steel = C('#b9b6ae');
    // the far stands: a low rim either side
    p.poly([[-130, 0], [130, 0], [124, 16], [-124, 16]], brick2);
    for (let a = -120; a < 120; a += 9) p.rect(a, 4, 5, 8, C('#6c3d30'));
    p.rect(-124, 16, 248, 1.4, steel);
    // the west tower: brick base, three glass bands, the press box and a flat roof
    p.rect(-78, 0, 156, 30, brick);
    for (const h of [10, 18, 26]) p.rect(-74, h, 148, 3.4, glass);
    for (let a = -72; a < 74; a += 12) p.rect(a, 0, 2.2, 30, brick2);
    p.rect(-60, 30, 120, 12, brick);
    p.rect(-56, 33, 112, 6, glass);
    p.rect(-62, 42, 124, 2, orange);
    p.rect(-64, 44, 128, 2.5, steel);
    // corner towers and light banks on the roof
    for (const a of [-82, 74]) { p.rect(a, 0, 8, 38, brick2); p.poly([[a - 1, 38], [a + 9, 38], [a + 4, 43]],
      C('#5a5048')); }
    for (const a of [-40, 0, 40]) { p.rect(a - 0.5, 46.5, 1, 3, C('#62666a')); p.rect(a - 6, 49, 12, 3, C('#e9e7df')); }
  } },
  // a Kentucky Horse Park barn: long white walls, a green roof and cupolas, and a white plank
  // fence along the paddock in front
  horsebarn: { w: 90, h: 16, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const wall = C('#ece8df'), roof = C('#2f5b43'), trim = C('#c9c3b6'), door = C('#5c4a3a');
    p.rect(-40, 0, 80, 7, wall);
    p.poly([[-43, 7], [43, 7], [37, 12], [-37, 12]], roof);
    for (let a = -36; a < 36; a += 8) p.rect(a, 0, 3.2, 4.6, door);
    for (const a of [-24, 0, 24]) {
      p.rect(a - 2, 12, 4, 2.4, wall);
      p.poly([[a - 2.8, 14.4], [a + 2.8, 14.4], [a, 16.6]], roof);
      p.rect(a - 0.15, 16.6, 0.3, 1.2, trim);
    }
    // plank fence: posts and three rails
    const fence = C('#f6f4ee');
    for (let a = -45; a <= 45; a += 3) p.rect(a, 0, 0.25, 1.4, fence);
    for (const h of [0.35, 0.75, 1.15]) p.rect(-45, h, 90.3, 0.16, fence);
  } },
  // the Man o' War memorial: the bronze horse on its stone plinth
  manowar: { w: 14, h: 7, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const stone = C('#c9c4b8'), bronze = C('#4f3b2c');
    p.rect(-6, 0, 12, 1, stone); p.rect(-4.5, 1, 9, 2.4, stone);
    // body, neck and head, legs, tail: a horse standing to the left
    ctx.fillStyle = bronze; ctx.beginPath(); ctx.ellipse(x, y - 4.9 * k, 2.3 * k, 0.9 * k, 0, 0, TAU); ctx.fill();
    p.poly([[-1.6, 5.2], [-2.4, 6.9], [-3.4, 6.7], [-2.6, 6.3], [-2.0, 5.0]], bronze);
    for (const a of [-1.7, -1.1, 1.1, 1.7]) p.rect(a - 0.17, 3.4, 0.34, 1.6, bronze);
    p.poly([[2.2, 5.3], [2.9, 4.3], [2.7, 3.9], [2.0, 5.0]], bronze);
  } },
  // the Usce towers across the road from Friendship Park: two glass office towers, the
  // older one with its antenna mast, and the shopping center at their feet
  usce: { w: 170, h: 141, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    const glass = C('#4d6274'), glass2 = C('#5d7486'), frame = C('#a9b2b8'), mall = C('#c9c4ba');
    p.rect(-85, 0, 170, 14, mall);
    p.rect(-85, 12, 170, 2, C('#8f8a80'));
    // Usce Tower 1, with the mast on top
    p.rect(-48, 0, 34, 95, glass);
    p.rect(-48, 0, 4, 95, glass2);
    for (let h = 4; h < 95; h += 3.8) p.rect(-48, h, 34, 0.35, frame);
    p.rect(-46, 95, 30, 3, frame);
    p.rect(-32, 98, 1.6, 43, C('#7d858b'));
    // Usce Tower 2
    p.rect(8, 0, 32, 88, glass2);
    p.rect(36, 0, 4, 88, glass);
    for (let h = 4; h < 88; h += 3.8) p.rect(8, h, 32, 0.35, frame);
    p.rect(10, 88, 28, 2.5, frame);
  } },
  // two round water tanks on the hillside above Crystal Springs, Belmont
  tanks: { w: 50, h: 14, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    for (const [a, r, h] of [[-12, 9, 10], [11, 8, 9]]) {
      p.rect(a - r, 0, 2 * r, h, C('#b9b6a9'));
      ctx.fillStyle = C('#9d9a8e'); ctx.beginPath(); ctx.ellipse(x + a * k, y - h * k, r * k, 1.6 * k, 0, Math.PI,
        TAU); ctx.fill();
      p.rect(a - r, h * 0.55, 2 * r, 0.6, C('#8f8c80'));
    }
    p.rect(-26, 0, 52, 1.2, C('#8a7d5e'));
  } },
  // the Roman amphitheater at Italica: the long, low oval of stone tiers, broken in places,
  // with the arched entrances along the outer wall
  amphi: { w: 160, h: 20, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    p.hill([[-80, 0], [-70, 9], [-50, 15], [-20, 17], [20, 17], [50, 14], [70, 8], [80, 0]], C('#b79f7a'));
    p.rect(-62, 3, 124, 7, C('#c8b08a'));
    for (let a = -58; a < 58; a += 9) { ctx.fillStyle = C('#6f5d47'); ctx.beginPath(); ctx.ellipse(x + a * k,
      y - 6 * k, 2.4 * k, 3.2 * k, 0, 0, TAU); ctx.fill(); }
    p.poly([[-24, 17], [-14, 17], [-17, 20], [-22, 20]], C('#a58e6a'));
    p.poly([[30, 16], [40, 15], [37, 18]], C('#a58e6a'));
  } },
  // the National Aquatic Centre beside the Sport Ireland Campus: a long, low glass hall under
  // a pale wave roof (dark glass, so it reads against a gray sky)
  aquatic: { w: 150, h: 22, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    p.rect(-75, 0, 150, 12, C('#4f6470'));
    for (let a = -72; a < 72; a += 6) p.rect(a, 0, 0.8, 12, C('#8ea3ae'));
    p.rect(-76, 11, 152, 1.6, C('#e6eaea'));
    ctx.fillStyle = C('#b8c8d2'); ctx.beginPath(); ctx.moveTo(x - 77 * k, y - 12.6 * k);
    for (let a = -77; a <= 77; a += 3) ctx.lineTo(x + a * k, y - (12.6 + 5 + 4 * Math.sin((a + 77) / 25)) * k);
    ctx.lineTo(x + 77 * k, y - 12.6 * k); ctx.closePath(); ctx.fill();
  } },
  // the Castello della Mandria at La Mandria: a long, low royal farm palace of pale ochre
  // plaster under terracotta roofs, a taller center block and rows of windows
  mandria: { w: 150, h: 20, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k);
    p.rect(-75, 0, 150, 10, C('#c9ad7e'));
    p.poly([[-76, 10], [76, 10], [73, 13.5], [-73, 13.5]], C('#9c5a3c'));
    p.rect(-16, 0, 32, 14, C('#d1b689'));
    p.poly([[-17, 14], [17, 14], [13, 18.5], [-13, 18.5]], C('#8f5236'));
    for (let a = -71; a < 71; a += 5) { if (Math.abs(a) < 18) continue; for (const b of [1.8, 6]) p.rect(a, b, 1.6,
      2.4, C('#4f4236')); }
    for (let a = -13; a < 14; a += 4) for (const b of [2, 6.5, 10.5]) p.rect(a, b, 1.8, 2.4, C('#4f4236'));
    p.rect(-2.5, 0, 5, 4.6, C('#3e342b'));
  } },
  // the Great Park's tethered balloon in Irvine, 36 m tall, down on its landing: an orange ball with paler gores, its
  // lines and the ring of the gondola (behind the runner: structures.js balloon)
  greatballoon: { w: 24, h: 36, solid: true, draw(ctx, x, y, k, C) {
    const p = pen(ctx, x, y, k), Y = y - 24.6 * k, R = 11.2 * k;
    p.rect(-9, 0, 18, 1.4, C('#d6d3ca'));
    for (const a of [-1, 0, 1]) p.poly([[a * 8.4 - 0.5, 17], [a * 8.4 + 0.5, 17], [a * 3 + 0.5, 3], [a * 3 - 0.5, 3]], C('#5f4a36'));
    p.rect(-4, 1.4, 8, 2.6, C('#4a423a'));
    ctx.fillStyle = C('#f0912a'); ctx.beginPath(); ctx.arc(x, Y, R, 0, TAU); ctx.fill();
    ctx.fillStyle = C('#b9540f');
    for (const [a, b] of [[1, 0.8], [0.52, 0.2]]) {
      ctx.beginPath(); ctx.ellipse(x, Y, R * a, R, 0, 0, TAU); ctx.ellipse(x, Y, R * b, R, 0, 0, TAU); ctx.fill('evenodd');
    }
  } },
};

// Map units and directions to world meters, given the plan's meters-per-map-unit.
/** @typedef {{ mk?: number, lap: number, X: ArrayLike<number>, Y: ArrayLike<number> }} MapPlan */
/** @param {{ landmarks?: Spot[] }} course @param {MapPlan} plan
 * @returns {Placed[]} */
export function placeLandmarks(course, plan) {
  const k = plan.mk ?? 1;
  return (course.landmarks ?? []).flatMap((lm) => {
    const def = LANDMARKS[lm.kind];
    if (!def) return [];
    const b = ((lm.dir ?? 0) * Math.PI) / 180, d0 = lm.dist ?? 0;
    const [x, y] = lm.at ? [lm.at[0] * k, -lm.at[1] * k] : [50 * k + Math.sin(b) * d0, -50 * k + Math.cos(b) * d0];
    // the nearest point of the lap, for the broadcast view
    let best = Infinity, p = 0;
    for (let i = 0; i < plan.lap; i += 4) {
      const d = (plan.X[i] - x) ** 2 + (plan.Y[i] - y) ** 2;
      if (d < best) { best = d; p = i; }
    }
    return [{ ...lm, x, y, p, dist: Math.sqrt(best), def }];
  });
}
