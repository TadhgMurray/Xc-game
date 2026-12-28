// @ts-check
// How many people a cross country race draws and where they stand: a lot of them at a national championship, families and teammates at an
// invitational, a few parents at a dual meet; by the start and the finish and wherever is a short walk from there, hardly anyone out on a far hill or deep in
// the woods. Both views, the crowd's sound and the cowbells go by it. It only says how thick they are: it is no part of the race.

/** @typedef {{ D: number, meetName?: string, runners: unknown[], crowd?: number, plan?: { X: ArrayLike<number>, Y: ArrayLike<number> } | null, track: import('./track.js').Track }} CrowdRace */

const TOP = /national|ncaa|naia|njcaa|nxn|foot ?locker|brooks xc champ|world|olympic|european|commonwealth|continental|cross de |cinque mulini|great edinburgh|parliament hill nat/i, LESS = /regional|sectional|qualif|pre-?nat|preview/i;
/** what a meet is worth coming out for, 0 to 1 @param {string} name @param {number} n how many run */
export function drawOf(name, n) {
  if (/time trial/i.test(name)) return 0;
  if (TOP.test(name) && !LESS.test(name)) return 1;
  if (/\bstate\b.*(champ|final|meet)|area champs|grand prix|^championship| championships?$/i.test(name) && !/conference|league|region|section|district/i.test(name)) return 0.6;
  if (LESS.test(name) || /champ|conference|section|district/i.test(name)) return 0.45;
  return /dual|league/i.test(name) || n < 40 ? 0.12 : 0.3;
}
/** @param {CrowdRace} race */
export const crowdLevel = (race) => race.crowd ?? drawOf(race.meetName ?? '', race.runners.length);

/** @type {WeakMap<object, { k: number, near: Float32Array }>} */ const NEAR = new WeakMap();
/** m/s: the field over the ground; a spectator over it in a hurry, as the crow flies */ const RUN = 5.2, WALK = 1.9;
/** how far off a pass of the race is still worth seeing (m), how far when it is up a slope in front of them, and how far apart places are looked at (race meters) */ const SEES = 110, SLOPE = 280, STEP = 10;
/**
 * How many go to each meter to watch, 0 to 2.6: they see the start, walk to somewhere they can be before the leaders come by, and want to be back for the finish; of those places they take the
 * ones the race passes most often, so where several legs come close, or below a hill they can watch the field climb, it is packed, and a ridge that is one pass and a long climb is empty.
 * k: a small meet's few people stay close; at a championship more go out early, straight to a far spot. @param {CrowdRace} race @param {number} k
 */
function nearOf(race, k) {
  const { plan, track: tr } = race, was = tr && NEAR.get(tr); if (was?.k === k) return was.near;
  const D = race.D ?? tr?.D ?? 0, near = new Float32Array(D + 1).fill(1);
  if (!plan || !tr) return near;
  const N = plan.X.length, n = Math.ceil(D / STEP) + 1, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), open = new Float64Array(n), V = new Float64Array(n), Q = new Float64Array(n), R = 260 + 140 * k;
  for (let i = 0; i < n; i++) { const s = Math.min(D, i * STEP), q = Math.round(tr.lapPos(s)) % N; X[i] = plan.X[q]; Y[i] = plan.Y[q]; Z[i] = tr.elev?.[tr.idx(s)] ?? 0; open[i] = tr.terr?.[tr.idx(s)] === 'woods' ? 0.15 : 1; }
  for (let i = 0; i < n; i++) {
    // how much of the race goes by within sight of it, in passes
    let sees = 0;
    for (let j = 0; j < n; j++) { const dx = X[i] - X[j], dy = Y[i] - Y[j], d2 = dx * dx + dy * dy; if (d2 < SEES * SEES) sees += open[j] * (1 - d2 / (SEES * SEES)); else if (d2 < SLOPE * SLOPE && Z[j] - Z[i] > 5) sees += 0.8 * open[j] * (1 - d2 / (SLOPE * SLOPE)); }
    const passes = (sees * STEP * open[i]) / (SEES * 1.33), a = Math.hypot(X[i] - X[0], Y[i] - Y[0]), b = Math.hypot(X[i] - X[n - 1], Y[i] - Y[n - 1]), s = i * STEP;
    // whether they get there from the start in time, and back for the finish; how far a walk it is
    const late = Math.max(0, a / WALK - s / RUN) + Math.max(0, b / WALK - (D - s) / RUN), walk = Math.min(a, b) / R;
    const go = Math.exp(-((late / 60) ** 2)) * Math.exp(-(walk * walk) / 2);
    // (and those who leave the start to others and go straight out to where the most is seen, down where the paths are, if they can still be back for the finish)
    const back = Math.max(0, b / WALK - (D - s) / RUN) / 90, up = Math.max(0, Z[i] - Z[0]) / 12;
    Q[i] = Math.exp(-back * back - up * up) * passes * open[i];
    V[i] = Math.min(1.6, (0.03 + 0.17 * k * k + go) * Math.min(1.6, 0.2 + 0.4 * passes));
  }
  // (they gather: the best place there is within a quarter mile of the race, not all along it)
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let j = Math.max(0, i - 30); j < Math.min(n, i + 31); j++) if (Q[j] > best) best = Q[j];
    V[i] = Math.min(2.6, V[i] + Math.max(0, (Q[i] / (best || 1) - 0.78) / 0.22) * Math.max(0, Math.min(2.4, (Q[i] - 0.45) * 2.4)));
  }
  for (let s = 0; s <= D; s++) { const i = Math.min(n - 2, (s / STEP) | 0), f = s / STEP - i; near[s] = V[i] + (V[i + 1] - V[i]) * Math.min(1, f); }
  // (the start and the finish: everyone who came)
  for (let s = 0; s <= D; s++) near[s] = Math.max(near[s], s < 120 ? 1 : 0, D - s < 300 ? 1 : 0);
  NEAR.set(tr, { k, near });
  return near;
}
/**
 * How thick they stand at race meter s, against a full crowd's usual 1 (3 at the start and the finish). @param {CrowdRace} race @param {number} s
 * @param {{ busy: boolean, steep: boolean, woods: boolean }} o busy: by the start or in the run-in
 */
export function crowdHere(race, s, { busy, steep, woods }) {
  const k = crowdLevel(race);
  return (0.2 + 0.8 * k) * (nearOf(race, k)[Math.max(0, Math.min(race.D ?? race.track?.D ?? 0, Math.round(s)))] ?? 1) * (busy ? 3 : 1) * (steep ? 1 + 1.2 * k : 1) * (woods ? 0.04 + 0.2 * k : 1);
}
