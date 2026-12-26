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
  yankton: [[519, -272, 'the edge of a parking lot'], [142, -411, 'the path ends at the west lot'], [121, -323, 'the path between two fields stops'], [478, -76, 'the path between two fields stops'],
    [408, -111, 'the path between two fields stops']],
  parliament: [[511, -947, "the street ends at the Heath's gate"]],
  hpa: [[341, -508, 'the edge of a parking lot'], [513, -394, 'the edge of the lot behind the arts center'], [361, -447, 'the yard ends beside the pool'], [601, -224, 'the drive ends at the Energy Lab'],
    [571, -252, 'the drive ends in front of the Energy Lab'], [348, -387, 'the path ends at the student union'], [370, -432, 'the lane ends at a shed']],
  natchitoches: [[530, -434, 'the gravel drive ends behind the track'], [577, -208, 'the edge of a parking lot']],
  parkhurst: [[414, -691, 'a gravel spur to park a camper on'], [402, -717, 'a gravel spur to park a camper on'], [438, -748, 'a gravel spur to park a camper on']],
  cabell: [[223, -378, 'the gravel ends at the shed'], [11, -458, 'the gravel ends at a house'], [374, -489, "the path ends at the practice field's shed"], [720, -177, 'the walk ends at the dugout'],
    [470, -194, 'the asphalt ends at the grass path around the ball field'], [443, -224, "the road meets the stadium's gate"]],
  amend: [[416, -179, 'the edge of a parking lot'], [601, -179, 'the edge of a parking lot'], [210, -371, 'the edge of a parking lot'], [32, -531, 'the edge of a parking lot'],
    [181, -322, "the edge of the pavilion's plaza"], [245, -358, 'the walk meets the wall around the turf field']],
  spokane: [[392, -107, 'the gravel road by the railroad ends at the top of the course'], [383, -267, 'the park path ends at a lookout over the course'], [178, -218, 'the gravel path ends at the finish line']],
  vcp: [[960, -819, 'the parkway goes on under the footbridge the race runs over'], [946, -822, 'the parkway goes on under the footbridge the race runs over'],
    [950, -835, 'the parkway goes on under the footbridge the race runs over'], [962, -832, 'the parkway goes on under the footbridge the race runs over']],
  khp: [[958, -665, 'a lane on the map that the photo does not show']],
  grahamcreek: [[328, -335, 'the track fades into the mown field'], [39, -147, 'an apron onto the field'], [181, -154, 'an apron onto the field'], [377, -147, 'an apron onto the field'], [-8, -174, 'the walk ends at the park building']],
  osage: [[509, -420, 'the service yard ends in the grass']],
  bluesky: [[578, -677, 'the edge of the gravel lot'], [589, -737, 'the edge of the gravel lot'], [532, -791, 'the end of the small lot'], [1155, -1203, 'the drive ends at the pond']],
  liu: [[70, -412, 'the lane fades into the mown strip behind the courts'], [237, -321, 'the lane fades into the mown strip behind the courts'], [232, -299, 'the lane fades into the mown strip behind the courts'],
    [242, -291, 'the edge of the clubhouse lot'], [196, -19, 'the edge of the old court'], [223, -212, 'the race leaves the lane, which goes on beside it']],
  youthtowne: [[616, -685, 'the gravel drive ends in the grass'], [550, -560, 'the drive ends at the house'], [306, -260, 'the lane ends in the grass'], [613, -290, 'the gravel path fades into the grass']],
  flagstaff: [[555, -863, 'the walk ends at a hut']],
  osu: [[917, -464, 'a street end between houses, at the fence']],
  hyeres: [[497, -335, "a street end at the track's fence"]],
  fanshawe: [[329, -13, 'the cart path ends at a tee'], [603, -274, 'the cart path ends on the fairway'], [659, -340, 'the cart path ends in the trees'], [634, -418, 'the cart path ends on the fairway'],
    [656, -538, 'the cart path ends on the fairway'], [603, -484, 'the cart path ends on the fairway'],
    [387, -308, 'the cart path ends at a tee'], [432, -304, 'the cart path ends at a tee']],
  kenyon: [[562, -585, 'the gravel drive ends in a gravel lot'], [597, -498, 'the edge of the gravel lot'], [142, -491, 'the yard meets the lane']],
  challans: [[406, -217, "the drive ends at the track's gate"], [93, -250, 'a street end, where driveways begin']],
  obetz: [[659, -361, 'the drive ends at the field']],
  saxton: [[422, -364, 'the edge of a parking lot, at the trees']],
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
  wakemed: [[-29, -406, 'a dead end street'], [-10, -244, 'a dead end street'], [-17, -297, 'a dead end street'], [-5, -347, 'a dead end street'], [-16, -135, 'a dead end street'],
    [718, -638, 'the gravel ends in the grass, by the trees']],
  wartburg: [[581, -178, 'a street end'], [379, -179, 'a street end'], [-12, -84, 'the drive ends at a garage']],
  saukie: [[381, 9, 'an alley end behind the houses'], [430, 4, 'an alley end behind the houses'], [530, 3, 'a driveway']],
  trentham: [[535, -321, 'the lane goes on under the trees'], [248, -214, 'the lane goes on under the trees']],
  sunwillows: [[592, -337, 'a dead end between houses']],
  lubbock: [[534, -429, 'the track fades out']],
  bigspring: [[234, -388, 'a driveway']],
  moesgaard: [[324, -618, 'the avenue leads to the museum, which the game does not have']],
  bowdoin: [[369, -450, 'the end of a parking lot'], [442, 15, 'a track in the woods'], [476, -13, 'a track in the woods'], [540, -94, 'the dirt path is the same road'], [541, -100, 'the dirt path is the same road']],
  bostick: [[735, -189, 'a driveway']],
  ashcreek: [[538, -218, 'a dead end street']],
  calvin: [[102, -757, 'a lane ends in the trees']],
  hardwick: [[808, -203, 'a street end between houses']],
  harlow: [[183, -285, 'the edge of a parking lot'], [147, -330, 'the edge of a parking lot'], [101, -388, 'the edge of a parking lot'], [68, -432, 'the edge of a parking lot']],
  casper: [[957, -272, 'the edge of a parking lot']],
  devens: [[867, -298, 'a drive ends at a small lot']],
  hershey: [[828, -76, 'the paving between the two roadways narrows to nothing']],
  oakville: [[543, -91, 'the map has the road go on, but the photo shows only trees']],
  mis: [[724, -1266, 'the course leaves the lane, which goes on beside it']],
  polegreen: [[153, -450, 'the drive ends at the field']],
  timpanogos: [[383, -441, 'the cart path ends at a green'], [470, -387, 'the cart path ends at a tee'], [487, -392, 'the cart path ends at a tee'], [233, -516, 'the cart path ends in the dirt'],
    [306, -500, 'the cart path ends at a tee'], [125, -431, 'the cart path ends at a tee'], [326, -293, 'the cart path ends at a tee'], [547, -89, 'the cart path ends at a green'],
    [558, -225, 'the cart path ends at a tee'], [391, -262, 'the cart path ends at a tee']],
  abbey: [[450, -364, 'the cart path ends in the grass'], [317, -473, 'the cart path ends in the grass'], [357, -500, 'the cart path ends in the grass'], [319, -505, 'the cart path ends in the grass'], [534, -470, 'the cart path ends in the grass'], [608, -459, 'the cart path ends in the grass'], [521, -480, 'the cart path ends in the grass'], [592, -527, 'the cart path ends in the grass'], [320, -650, 'the cart path ends in the grass'], [380, -659, 'the cart path ends in the grass']],
  cottonwood: [[754, -309, 'the edge of a parking lot']],
  oldsettlers: [[804, -771, 'a cul-de-sac'], [802, -597, 'a cul-de-sac']],
};

/** the ends that are wrong and wait to be mended: take each off as it is @type {Record<string, [number, number, string][]>} */
export const TO_MEND = {
  lisbon: [[171, -368, 'the park lane goes on across the field, past the real start']],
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
    if (r.kind === 't' || r.kind === 'b' || r.kind === 'u') continue; // (a path worn away to nothing, chaseRoads.js; a creek's dry bed; a footbridge the course runs on)
    if (Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1]) < MEETS) continue; // (a loop closes on itself)
    ends.forEach(([x, y], e) => {
      const [d, p] = off(x, y);
      if (d > (r.on ? FAR : NEAR)) return;
      const m = next(r, x, y, r.rail), own = e ? away(q.slice(0, n - 4), s, x, y) : away(q, s + 4, x, y);
      if (m < MEETS || own < 1 || onGround(v, x, y, 1) || onCourse(d, p) || (r.kind === 'f' && d < r.w / 2 + 2)) return; // (a footbridge comes out onto the course)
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
