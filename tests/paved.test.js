// The ground at a venue past its course (js/data/paved.js): a running track is there all the way around, and a road, a path
// or a lot the course runs along or over goes on to where it really goes. Every place of it, each held to it. And nothing by
// the course is lost to it: as many tents, buses, cars, fans and stakes as without it. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { PAVED } = await import('../js/data/paved.js');
const { bareAt, groundOf, onGround, ownTrack, standsOn, trackAt, trackColor, trackMarks, tracksOf } = await import('../js/render/xcTracks.js');
const { lidarOf } = await import('../js/render/lidar.js'), { fanPlace, onGrass } = await import('../js/render/dayPlaces.js');
const { onOval, ovalAround } = await import('../js/sim/plan.js');

/** a place: its course, points the ground goes through without a gap, and whether its first and last are on a road the map has
 * @type {[string, string, number[][], [boolean, boolean]?][]} */
const PLACES = [
  ['the speedway, all the way around', 'mis', [[314, -299], [215, -586], [188, -910], [250, -1198], [510, -1308], [757, -1010], [893, -452], [918, -247], [797, -50], [599, -17], [406, -170], [314, -299]]],
  ['Pomona, its high jump apron', 'pomona', [[316, -131], [328, -131]]],
  ['Woodward, the lake road', 'woodward', [[449.2, -736.8], [400, -764], [370, -811], [309.1, -1036.1]], [true, true]],
  ['Woodward, down the road', 'woodward', [[738.2, -51.1], [767.5, -84], [780, -138], [810.4, -189.6]], [true, true]],
  ["Holyrood, Queen's Drive", 'holyrood', [[239.4, -396.8], [330, -397.1]], [true, true]],
  ['Mt. SAC, the Airstrip', 'mtsac', [[186, -142], [237.6, -228], [300, -342], [359, -454]]],
  ['Mt. SAC, the lot by it', 'mtsac', [[350, -418], [390, -390]]],
  ['McAlpine, by the lake', 'mcalpine', [[52, -973], [30, -1003], [-4, -1041], [-48, -1063]]],
  ['McAlpine, the greenway', 'mcalpine', [[180.2, -582], [163, -620.5], [131, -680], [92, -762]]],
  ['Balboa, Upas Street', 'balboa', [[626.8, 5], [690, 7], [750.5, 3.6]], [true, true]],
  ['Cinque Mulini, the farm lane', 'cinque', [[237, -177.4], [278, -147]], [true, true]],
  ['Wartburg, the side street', 'wartburg', [[24, -141.4], [-12, -129.5], [-42.5, -121], [-44, -92]], [true, false]],
  ["Bowdoin, the park's drive", 'bowdoin', [[591.4, -417.7], [607, -425.3]], [true, true]],
  ['Bowdoin, the turn south', 'bowdoin', [[588.5, -419], [589, -445], [566, -526]]],
  ['Itálica, the long street', 'italica', [[384, -226], [378, -335], [376.5, -567]]],
  ['Itálica, the street it joins', 'italica', [[290.5, -333], [290.5, -616]]],
  ['Houghton, the gravel path', 'houghton', [[272, -678], [340, -715], [400, -741], [446, -756.4]]],
  ['Hart Ranch, the campground', 'hartranch', [[620.5, -355], [638, -302.6], [685, -331], [707, -365]]],
  ['Hart Ranch, the finish', 'hartranch', [[203, -267.4], [170, -274]]],
  ['Itálica, the avenue', 'italica', [[681.7, -218.9], [680.4, -136.3], [681.2, -64], [682.4, 16.1]], [true, true]],
  ['Saint-Galmier, the lane by the far turn', 'galmier', [[473.7, -425.2], [496.9, -352.4], [513.8, -283], [533.9, -236]], [true, true]],
  ['Le Mans, the lane behind the stands', 'lemans', [[367, -467.4], [340, -474.8], [294.9, -486.6], [207.5, -512.7], [85.8, -549.3]], [true, false]],
  ['Montauban, the lane behind the track', 'montauban', [[330.6, -471.6], [318.6, -493], [281.5, -545], [250.8, -580.8], [235, -599.6]], [true, true]],
  ['Fredonia, Ring Road at the start', 'fredonia', [[14.3, -157.4], [66.6, -132], [86.8, -122.1]], [true, true]],
  ['Fredonia, Ring Road by the woods', 'fredonia', [[308, -122.1], [346.6, -141.3], [389.6, -162.8]], [true, true]],
  ['Ivey Redmon, Beeson Road', 'iveyredmon', [[714.4, -290.1], [708.1, -372.3], [701.6, -523.8]], [true, true]],
  ['Lehigh, Goodman Drive', 'lehigh', [[275.7, -647.1], [221.5, -653], [171.7, -662]], [true, true]],
  ['Lehigh, the road the course crosses', 'lehigh', [[1083.2, -581.9], [1093.3, -582.6]], [true, true]],
  ['Agri Park, along the trees', 'agripark', [[340.5, -1220.2], [480, -1220], [663, -1219.4]], [true, true]],
  ['Agri Park, by the pond', 'agripark', [[618.3, -828.9], [613.9, -793.5]], [true, true]],
  ['Franklin Park, Sigourney Street', 'franklin', [[374.2, -470.8], [400.6, -455.9]], [true, true]],
  ['Franklin Park, Walnut Avenue', 'franklin', [[447.2, -374.2], [450.1, -335.7], [622.5, -40]], [false, true]],
  ['Bathurst, The Chase', 'bathurst', [[1522, -950.5], [1545, -902.2]], [true, true]],
  ['Hershey, Hockersville Road', 'hershey', [[580.4, -304.2], [566.2, -276]], [true, true]],
  ['Sanders Ferry, where the course turns', 'sandersferry', [[90.5, -334.4], [124.1, -325.4]], [true, true]],
  ['Sanders Ferry, near the start', 'sandersferry', [[399, -63.7], [401.3, -98.5]], [true, true]],
  ['Fort Vancouver, the park road', 'fortvan', [[118, -514], [140.8, -442.7], [192.6, -355.6], [354.1, -385]]],
  ['Harkness, the drive', 'harkness', [[148.3, 291.8], [336.8, -186.4]]],
  ['Harkness, the farm track', 'harkness', [[588.1, -133.9], [471.6, -170.9]]],
  ["Trentham, the bridge into the parking lot's lane", 'trentham', [[361.9, -531], [314.3, -485.4], [255, -424.5]], [true, false]],
  ['Detweiller, the highway', 'detweiller', [[524.3, -549.2], [524.9, -640], [519.8, -736.6]], [true, true]],
  ['Detweiller, the park road', 'detweiller', [[314, -13.9], [300.5, -22.6], [287.7, -32.4]], [true, true]],
  ['Great Park, the promenade', 'wood', [[100, -561], [500, -564], [800, -569.5], [1100, -568], [1284, -650]]],
  ['Great Park, the walk by the stadium', 'wood', [[944, -566], [969, -487], [958, -318]]],
  ['Great Park, the walk south', 'wood', [[939, -600], [942, -900]]],
  ['Sun Willows, the roundabout', 'sunwillows', [[62, -482.9], [69.2, -474.1], [78.3, -478.2]], [true, true]],
  ['Harlow Platts, the north lot', 'harlow', [[176.5, -292.6], [164.6, -307.6], [152.6, -322.8]]],
  ['Harlow Platts, the south lot', 'harlow', [[95.7, -395.0], [84.6, -409.6], [73.5, -424.4]]],
  ['Harlow Platts, the traffic circle', 'harlow', [[568.9, -282.4], [561.9, -300.8], [580.3, -307.8], [587.3, -289.4], [568.9, -282.4]], [true, true]],
  ['Spa Thermal Park, the drive', 'spa', [[382.6, -475], [375.9, -458.6], [368.3, -442.1], [363.7, -431.8], [362.3, -428.2]], [true, false]],
  ['Spa Thermal Park, the parking lot', 'spa', [[356.3, -418.4], [352.2, -409.2], [351.0, -394.8], [351.2, -382.4], [352.7, -373.7], [356.8, -367.5], [363.0, -364.4], [369.2, -367.0], [373.0, -374.2], [373.3, -384.5], [373.0, -396.8], [371.5, -408.2], [367.6, -417.4]]],
  ['Spa Thermal Park, the road below it', 'spa', [[421.3, -584.3], [423.8, -594.4], [426, -606.3]], [true, true]],
  ['Massey, Albany Drive', 'massey', [[217, -233.9], [224, -235.7], [231, -237.5]], [true, true]],
  ['Massey, the farm lane', 'massey', [[222.4, -219.8], [220.6, -227], [220.9, -234.9]], [true, true]],
  ['Saxton Field, the parking lot', 'saxton', [[441.1, -333.7], [453.6, -324.3], [469.3, -308.6], [478.7, -299.2]]],
  ['Saxton Field, its way out', 'saxton', [[482.5, -315.5], [492.5, -323.0], [498.8, -330.5], [502.5, -337.4], [505.0, -343.1]], [false, true]],
  ['the Agrodome, the farm track', 'agrodome', [[151.3, -41.8], [148.9, -58.0], [146.6, -72.7], [139.5, -93.3], [127.8, -113.9], [113.0, -129.8], [98.3, -141.6], [89.5, -158.1], [85.4, -172.8], [81.3, -187.5], [78.3, -200.4], [83.0, -206.3], [95.4, -212.2], [110.1, -214.6], [121.9, -220.4], [126.6, -228.7], [125.4, -243.4], [120.7, -261.0], [116.0, -278.7], [110.7, -299.3], [110.1, -311.1], [116.0, -321.7], [127.8, -329.3], [145.4, -334.0], [168.9, -334.6], [186.6, -335.2], [204.3, -339.9], [221.9, -345.8], [245.5, -346.4], [263.1, -344.6], [280.8, -349.3], [295.5, -362.3], [310.2, -375.8], [324.9, -385.2], [339.6, -397.0], [357.3, -407.6], [377.9, -414.6], [398.5, -418.2], [422.0, -415.8], [439.7, -412.3], [460.3, -415.2], [477.9, -425.2], [492.6, -438.8], [504.4, -451.1], [519.1, -462.9], [539.7, -475.3], [563.2, -488.8], [592.7, -499.4], [622.1, -509.4], [651.5, -514.1], [680.9, -515.3], [710.4, -519.4], [733.9, -525.3], [757.4, -527.0], [769.2, -530.0], [782.2, -535.9], [788.0, -537.0], [795.0, -539.0]], [true, true]],
  ['the Agrodome, the yard loop', 'agrodome', [[-85.3, -430.5], [-66.4, -435.2], [-42.9, -441.1], [-19.4, -445.2], [-4.7, -438.8], [7.1, -424.6], [12.4, -408.2], [14.2, -392.3], [23.0, -385.8], [33.6, -375.8], [38.9, -364.0], [39.5, -349.3], [33.6, -331.7], [23.0, -315.2], [10.1, -300.5], [-1.7, -289.3], [-10.5, -285.8], [-22.3, -291.1], [-32.3, -298.1], [-40.0, -308.1], [-44.1, -319.9], [-50.0, -324.6]]],
];
/** a venue's view; only the last one kept, as the game keeps the maps of only the last few (lidar.js), its lakes with them
 * @type {{ id: string, v: Promise<any> } | null} */ let last = null;
const view = (/** @type {string} */ id) => (last?.id === id ? last : (last = { id, v: viewOf(OPEN.find((c) => c.id === id), { teams: 8 }) })).v;
/** how far a point is from the middle of the nearest road the map has @param {number[][]} roads @param {number[]} p */
const toRoad = (roads, [x, y]) => Math.min(...roads.flatMap((q) => Array.from({ length: Math.max(0, (q.length - 5) / 2) }, (_, i) => {
  const [a, b, c, d] = q.slice(3 + 2 * i), u = c - a, w = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * w) / (u * u + w * w || 1)));
  return Math.hypot(a + t * u - x, b + t * w - y);
})));

test('a road, a path or a lot past the course goes on to where it really goes, at each of its places', async () => {
  assert.deepEqual([...new Set(PLACES.map((p) => p[1]))].sort(), Object.keys(PAVED).sort(), 'every venue in paved.js is held to it');
  for (const [name, id, pts, joins = [false, false]] of PLACES) {
    const v = await view(id), four = groundOf(v);
    // each of its points is on one piece of ground, and that piece has no row more than 12 m from the one before
    for (const [x, y] of pts) assert.ok(onGround(v, x, y, 1), `${name}: ground at ${x}, ${y}`);
    for (const { rows } of four) rows.slice(1).forEach((r, i) => r.forEach((p, k) => assert.ok(Math.hypot(p[0] - rows[i][k][0], p[1] - rows[i][k][1]) < 12, `${name}: a gap at ${p}`)));
    const mid = (/** @type {number[]} */ p) => four.map(({ rows }) => rows.some((r, i) => i > 0 && [r, rows[i - 1]].some((q) => Math.hypot((q[0][0] + q[q.length - 1][0]) / 2 - p[0], (q[0][1] + q[q.length - 1][1]) / 2 - p[1]) < Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) / 2 + 5)));
    const through = pts.map(mid).reduce((a, b) => a.map((q, i) => q && b[i]));
    assert.ok(through.includes(true), `${name}: one piece from end to end`);
    const roads = v.roads ?? lidarOf(id)?.osm?.roads ?? [];
    joins.forEach((j, k) => { if (j) assert.ok(toRoad(roads, pts[k ? pts.length - 1 : 0]) < 1.5, `${name}: it meets the map's road`); });
  }
});

test("Pomona's track is whole, blue and lined", async () => {
  const v = await view('pomona'), o = tracksOf(v)[0], L = ovalAround(o), one = 2 * (o.str + Math.PI * (o.r + 0.3)), G = PAVED.pomona;
  assert.equal(tracksOf(v).length, 1);
  assert.ok(Math.abs(one - 400) < 3, `${one.toFixed(0)} m around in lane one`);
  for (let t = 0; t < L; t += 5) for (const off of [-4.5, 0, 4.5]) { const [x, y] = onOval(o, t, off); assert.equal(trackAt(v, x, y), 'track', `at ${t} m around`); assert.ok(ownTrack(v, x, y)); }
  assert.equal(trackAt(v, o.x, o.y), null, 'the grass inside is left as it is');
  assert.equal(trackColor(v), '#4d7fae');
  for (const c of OPEN) if (c.id !== 'pomona') assert.equal(trackColor({ sc: { course: c } }), c.oval400?.col ?? null, `${c.id} keeps its own color`);
  assert.ok(trackMarks(v, o).length >= 9, 'its lanes are painted');
  for (const [a, b] of G.bare ?? []) for (const p of [a, b]) assert.ok(bareAt(v, p));
});

test('nothing by the course is lost to that ground: tents, buses, fans and stakes', async () => {
  for (const id of Object.keys(PAVED)) {
    const v = await view(id), T = v.scn.dayThings();
    const kept = PAVED[id];
    delete PAVED[id]; // (as they stand without it)
    v.scn.things = null;
    const was = v.scn.dayThings();
    PAVED[id] = kept; v.scn.things = T;
    const kinds = (/** @type {any[]} */ L) => L.map((t) => t.kind).sort().join();
    if (id !== 'pomona') assert.equal(kinds(T), kinds(was), `${id}: as many of each`);
    else assert.ok(T.length >= was.length, 'pomona: no fewer');
    const clear = v.clearOf();
    for (const t of T) {
      const w = t.kind === 'bus' ? 6 : 3;
      assert.ok(!standsOn(v, t.x, t.y, w), `${id}: a ${t.kind} on the road at ${t.x.toFixed()}, ${t.y.toFixed()}`);
      assert.ok(clear(t.x, t.y, w) && !v.wetAt(t.x, t.y, 1), `${id}: a ${t.kind} on the course or in water`);
    }
    assert.equal(onGrass(v, was, () => false).length, was.length);
    let fans = 0, lost = 0, on = 0, stakes = 0;
    for (let s = 1; s < v.sc.track.D - 1; s += 3) for (const side of [-1, 1]) {
      if (id !== 'pomona' && v.stakeOff(s, side)) stakes++;
      if (!v.fanOK(s, side, 1.6)) continue;
      fans++;
      const at = fanPlace(v, s, side, 1.6);
      if (!at) { lost++; continue; }
      const [x, y] = v.side(v.at(at[0]), side * (v.hw(at[0]) + at[1]));
      if (ownTrack(v, x, y)) on++;
    }
    assert.ok(fans > 500, `${id}: ${fans} places for fans`);
    assert.deepEqual([on, stakes], [0, 0], `${id}: fans on the track, stakes left out`);
    assert.ok(lost <= fans * 0.03, `${id}: ${lost} of ${fans} fans lost`);
  }
});
