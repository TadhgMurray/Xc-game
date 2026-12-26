// Roads, bridges and paving by every cross country course that end in nothing: what the map tool cut away beside the course
// (tools/lidar/osmfeat.py) and nothing joins up again, or what it never drew. tests/looseends.test.js holds every course to it.
//   node tools/looseends.mjs [course ...] [--all] [--json FILE]   (--all: the known ones too)
// Leaves 1 when any course has one that isn't known. To mend one, lay the missing piece in js/data/paved.js. One that is
// so in the real place goes in KNOWN, with why; one found and not mended yet, in TO_MEND.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OPEN, viewOf } from './structures.mjs';
import { lidarOf } from '../js/render/lidar.js';
import { groundOf, onGround, trackAt } from '../js/render/xcTracks.js';

/** how far past the course's edge an end is looked for (m): a road lies flat, a bridge and its walls are seen from afar */
export const NEAR = 45, FAR = 450;
/** an end this near to what it leads to meets it (m) */
const MEETS = 4;
/** ground whose end is seen; dirt and sand fade into the grass */
const HARD = new Set(['paved', 'gravel', 'track']);

/** @typedef {{ what: 'road' | 'rail' | 'bridge' | 'ground' | 'course', x: number, y: number, off: number, next: number, kind: string }} Loose
 *   off: how far past the course's edge; next: how far to the nearest road (999: none) */

/** the ends left as they are: so in the real place, as its aerial photo shows, or as good as can be @type {Record<string, [number, number, string][]>} */
export const KNOWN = {
  vcp: [[979, -1225, 'the parkway: what is missing lies on the course itself'], [1042, -1231, 'the parkway: what is missing lies on the course itself'],
    [1178, -1224, 'the parkway: what is missing lies on the course itself']],
  khp: [[958, -665, 'a lane on the map that the photo does not show']],
  hyeres: [[497, -335, "a street end at the track's fence"]],
  challans: [[406, -217, "the drive ends at the track's gate"], [93, -250, 'a street end, where driveways begin'], [487, -507, 'the lane becomes a footpath under the trees']],
  obetz: [[659, -361, 'the drive ends at the field']],
  unm: [[111, -248, 'the edge of a parking lot'], [302, 16, 'a street end between houses']],
  harkness: [[217, -200, 'the edge of a parking lot']],
  cinque: [[52, -223, 'the mill yard'], [44, -153, 'the farm yard'], [339, -208, 'the course turns off the road into a field'],
    [303, -145, 'the course turns off the road into a field'], [222, -160, 'the course turns off the road into a field'], [119, -222, 'the course turns off the road into a field']],
  belgrade: [[451, -153, 'the course turns off a path; there is no photo to show where the path goes'], [372, -202, 'the course turns off a path; there is no photo to show where the path goes'],
    [395, -215, 'the course turns off a path; there is no photo to show where the path goes']],
  mandria: [[505, -149, 'the photo shows no paving going on'], [580, -114, 'the photo shows no paving going on']],
  mtsac: [[299, -373, 'the course crosses the lawn'], [259, -300, 'the course crosses the lawn']],
  woodward: [[785, -234, 'the photo shows no paving going on']],
  mcalpine: [[-9, -975, 'the path ends at a shelter']],
  wakemed: [[-29, -406, 'a dead end street'], [-10, -244, 'a dead end street'], [-17, -297, 'a dead end street'], [-5, -347, 'a dead end street'], [-16, -135, 'a dead end street']],
  wartburg: [[581, -178, 'a street end'], [379, -179, 'a street end'], [-12, -84, 'the drive ends at a garage']],
  saukie: [[381, 9, 'an alley end behind the houses'], [430, 4, 'an alley end behind the houses'], [530, 3, 'a driveway']],
  trentham: [[252, -420, 'the lane ends at the clubhouse']],
  sunwillows: [[592, -337, 'a dead end between houses']],
  lubbock: [[534, -429, 'the track fades out']],
  bigspring: [[234, -388, 'a driveway']],
  moesgaard: [[324, -618, 'the avenue leads to the museum, which the game does not have']],
  osu: [[1000, -514, 'a dead end street']],
  bowdoin: [[369, -450, 'the end of a parking lot'], [442, 15, 'a track in the woods'], [476, -13, 'a track in the woods'], [540, -94, 'the dirt path is the same road'], [541, -100, 'the dirt path is the same road']],
  bostick: [[735, -189, 'a driveway']],
  ashcreek: [[538, -218, 'a dead end street']],
  cedarville: [[609, -985, 'a drive ends at the field']],
  calvin: [[102, -757, 'a lane ends in the trees']],
  hardwick: [[808, -203, 'a street end between houses']],
  casper: [[957, -272, 'the edge of a parking lot']],
  devens: [[867, -298, 'a drive ends at a small lot']],
  oldsettlers: [[804, -771, 'a cul-de-sac'], [802, -597, 'a cul-de-sac']],
};

/** the ends that are wrong and wait to be mended: take each off as it is @type {Record<string, [number, number, string][]>} */
export const TO_MEND = {
  oakville: [[324, -787, 'a road end near the line'], [324, -810, 'a road end near the line'], [324, -828, 'a road end near the line'], [543, -91, 'a road end near the line']],
  stanfordgc: [[421, -495, 'not looked at yet'], [433, -432, 'not looked at yet']],
  devens: [[9, -502, 'the road beside the course'], [20, -457, 'the road beside the course']],
  casper: [[929, -546, 'the street beside the course'], [925, -555, 'the street beside the course'], [914, -605, 'the street beside the course'], [913, -614, 'the street beside the course'],
    [887, -724, 'the street beside the course'], [858, -737, 'the street by the lot'], [773, -693, 'the street by the lot']],
  wood: [[882, -574, "the park's concrete path goes on"], [1102, -560, "the park's concrete path goes on"], [959, -516, "the park's concrete path goes on"],
    [907, -699, 'the photo shows the paving 30 m to the east'], [697, -572, "the park's concrete path goes on"], [514, -694, "the amphitheater's paving"]],
  hershey: [[719, -240, 'the wide drive goes on'], [801, -129, 'the wide drive goes on'], [878, -11, 'a junction']],
  elgoibar: [[231, -19, 'the road goes on to the sports center']],
  ohiontr: [[394, -568, 'the drive goes on into the lots'], [377, -419, 'the drive goes on to a junction']],
  agripark: [[848, -451, 'the drive goes on as a path'], [364, -478, 'the crossing lanes are not drawn']],
  sunkenmeadow: [[88, -306, 'the road turns into the parking lot']],
  bowdoin: [[450, -711, 'the road goes on past the ball field']],
  mis: [[724, -1266, 'the lane goes on around the bend']],
};

/** how far from (x, y) to a line of points from index s on @param {ArrayLike<number>} q
 * @param {number} s @param {number} x @param {number} y */
function away(q, s, x, y) {
  let r = Infinity;
  for (let k = s; k + 3 < q.length; k += 2) {
    const a = q[k], b = q[k + 1], u = q[k + 2] - a, w = q[k + 3] - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * w) / (u * u + w * w || 1)));
    r = Math.min(r, (a + t * u - x) ** 2 + (b + t * w - y) ** 2);
  }
  return Math.sqrt(r);
}

/** every loose end of a view's course @param {any} v @returns {Loose[]} */
export function looseEnds(v) {
  const osm = lidarOf(v.sc.course.id)?.osm, { X, Y, TX, TY, hwL, lap, terrL } = v;
  /** @type {Loose[]} */ const out = [];
  /** how far past the course's edge, and the lap meter there @returns {[number, number]} */
  const off = (/** @type {number} */ x, /** @type {number} */ y) => {
    let b = Infinity, p = 0;
    for (let q = 0; q < lap; q++) { const d = Math.hypot(X[q] - x, Y[q] - y) - hwL[q]; if (d < b) { b = d; p = q; } }
    return [b, p];
  };
  const roads = (v.roads ?? osm?.roads ?? []).map((/** @type {any[]} */ r) => ({ q: r, s: 3, w: r[1], on: !!(r[2] & 2), rail: false, kind: r[0] }));
  const rails = (osm?.rails ?? []).map((/** @type {any[]} */ r) => ({ q: r, s: 1, w: 3.8, on: !!(r[0] & 2), rail: true, kind: 'rail' }));
  /** the nearest road or railroad but one @param {any} me @param {number} x @param {number} y @param {boolean} rail */
  const next = (me, x, y, rail) => Math.min(999, ...(rail ? rails : roads).filter((/** @type {any} */ r) => r !== me).map((/** @type {any} */ r) => away(r.q, r.s, x, y)));
  /** whether the course itself is hard ground there @param {number} d @param {number} p */
  const onCourse = (d, p) => d < 3 && (HARD.has(terrL[p]) || terrL[p] === 'dirt');
  for (const r of [...roads, ...rails]) {
    const { q, s } = r, n = q.length, ends = [[q[s], q[s + 1]], [q[n - 2], q[n - 1]]];
    if (Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1]) < MEETS) continue; // (a loop closes on itself)
    ends.forEach(([x, y], e) => {
      const [d, p] = off(x, y);
      if (d > (r.on ? FAR : NEAR)) return;
      const m = next(r, x, y, r.rail), own = e ? away(q.slice(0, n - 4), s, x, y) : away(q, s + 4, x, y);
      if (m < MEETS || own < 1 || onGround(v, x, y, 1) || onCourse(d, p)) return;
      out.push({ what: r.on ? 'bridge' : r.rail ? 'rail' : 'road', x: Math.round(x), y: Math.round(y), off: Math.round(d), next: Math.round(m), kind: String(r.kind) });
    });
  }
  // what's laid by hand (paved.js)
  const laid = groundOf(v);
  laid.forEach(({ rows, g }, i) => {
    if (!g.way || g.ring || g.surf === 'dirt' || g.col || Math.max(...g.way.map((p) => p[2])) < 2) return; // (lines of paint)
    for (const row of [rows[0], rows[rows.length - 1]]) {
      const a = row[0], b = row[row.length - 1], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, [d, p] = off(x, y);
      if (d > NEAR || onCourse(d, p) || next(null, x, y, false) < MEETS || trackAt(v, x, y, 2)) continue;
      const half = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2;
      if (laid.some((o, k) => k !== i && o.rows.some((r) => r.some((q) => Math.hypot(q[0] - x, q[1] - y) < half + 3)))) continue;
      out.push({ what: 'ground', x: Math.round(x), y: Math.round(y), off: Math.round(d), next: Math.round(next(null, x, y, false)), kind: g.surf });
    }
  });
  // the course's own paving: where it leaves it, the paving goes on
  for (let p = 0; p < lap; p++) {
    const q = (p + 1) % lap;
    for (const [e, o, t] of [[p, q, 1], [q, p, -1]]) {
      if (terrL[e] !== 'paved' || HARD.has(terrL[o]) || terrL[o] === 'dirt' || terrL[o] === 'woods') continue; // (a wood's path is bare too)
      const x = X[e] + TX[e] * 6 * t, y = Y[e] + TY[e] * 6 * t, m = next(null, x, y, false);
      const goes = [0, -1, 1].some((k) => onGround(v, x + TY[e] * k * hwL[e], y - TX[e] * k * hwL[e], 1));
      if (goes || m < hwL[e] + 6 || trackAt(v, x, y, 3)) continue;
      out.push({ what: 'course', x: Math.round(X[e]), y: Math.round(Y[e]), off: 0, next: Math.round(m), kind: terrL[e] });
    }
  }
  return out;
}

/** why an end is listed, or undefined @param {string} id @param {Loose} l */
export const known = (id, l) => [...KNOWN[id] ?? [], ...(TO_MEND[id] ?? []).map(([x, y, s]) => /** @type {[number, number, string]} */ ([x, y, `to mend: ${s}`]))].find(([x, y]) => Math.hypot(x - l.x, y - l.y) < 8)?.[2];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), jf = A.includes('--json') ? A[A.indexOf('--json') + 1] : null, ids = A.filter((a, i) => !a.startsWith('--') && A[i - 1] !== '--json');
  /** @type {Record<string, (Loose & { why?: string })[]>} */ const res = {};
  let bad = 0;
  for (const c of OPEN) {
    if (ids.length && !ids.includes(c.id)) continue;
    res[c.id] = looseEnds(await viewOf(c, { teams: 8 })).map((l) => ({ ...l, why: known(c.id, l) }));
    for (const l of res[c.id]) {
      if (!l.why) bad++;
      if (!l.why || A.includes('--all')) console.log(`${c.id}: ${l.what} (${l.kind}) ends at ${l.x}, ${l.y}, ${l.off} m past the course's edge, ${l.next} m from the next road${l.why ? ` (${l.why})` : ''}`);
    }
  }
  console.log(`${Object.keys(res).length} courses, ${bad} loose ends`);
  if (jf) writeFileSync(jf, JSON.stringify(res));
  process.exitCode = bad ? 1 : 0;
}
