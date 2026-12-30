// What a course's country is like, by where it is: which trees grow there, and when its leaves turn. From the ranges the trees have,
// not from pictures of each course: where more is known of one, js/data/woods.js says it.

/** @typedef {{ mix: [string, number][], low?: [number, string], late: number, sun?: boolean, south?: boolean, mild?: boolean, thin?: boolean }} Region
 * mix: kinds of trees (js/render/treeShapes.js KIND), how many of each in a hundred; low: what those under so many meters are; late: how many months later its leaves
 * turn than in the middle of the eastern states; sun: dry summers, its hills gold until the winter's rain; south: south of the equator; thin: dry country, whose grass is never a lawn's green; mild: its grass is green all winter */

/** @param {string} s 'tall 60, field 40' @param {number} late @param {Partial<Region>} [more] @returns {Region} */
const R = (s, late, more = {}) => ({ mix: s.split(', ').map((q) => { const [k, n] = q.split(' '); return [k, Number(n)]; }), late, ...more });
const LOW = /** @type {[number, string]} */ ([6, 'field']), YOUNG = /** @type {[number, string]} */ ([6, 'youngpine']);
const NEW_ENGLAND = R('tall 64, field 18, whitepine 12, birch 6', -0.2, { low: LOW }), MID_ATLANTIC = R('tall 74, field 22, whitepine 4', 0.1, { low: LOW }), LAKES = R('tall 58, field 28, whitepine 8, birch 6', -0.25, { low: LOW });
const CORN = R('tall 58, field 42', 0, { low: LOW }), PLAINS = R('field 64, tall 36', 0, { low: LOW }), UPLAND = R('tall 70, field 30', 0.2, { low: LOW }), PIEDMONT = R('tall 56, field 22, tallpine 22', 0.5, { low: LOW });
const GULF = R('live 42, tallpine 38, tall 20', 0.9, { low: LOW }), TEXAS = R('live 62, field 38', 0.8, { low: LOW }), COAST_CA = R('live 72, gum 28', 0.8, { sun: true, low: [6, 'live'] }), VALLEY = R('live 40, field 60', 0.7, { sun: true, low: LOW });
const RAIN_NW = R('fir 60, tall 40', 0.1, { low: LOW, mild: true }), DRY_NW = R('field 60, tall 25, tallpine 15', -0.1, { low: LOW, thin: true }), ROCKIES = R('field 55, tall 25, tallpine 20', -0.2, { low: LOW, thin: true }), DESERT = R('live 100', 0.8, { thin: true });
const NORTH_EUROPE = R('tall 58, field 36, birch 6', 0.2, { low: LOW, mild: true }), SOUTH_FRANCE = R('live 40, tallpine 35, field 25', 0.6, { low: LOW , mild: true }), IBERIA = R('live 58, tallpine 42', 0.8, { sun: true, low: [6, 'live'] }), PO = R('tall 60, field 40', 0.5, { low: LOW });
/** @type {Record<string, Region>} by the state, or the country */
const PLACES = {
  'New York': MID_ATLANTIC, 'New Jersey': MID_ATLANTIC, Pennsylvania: MID_ATLANTIC, Maryland: MID_ATLANTIC, Delaware: MID_ATLANTIC, Massachusetts: NEW_ENGLAND, Connecticut: NEW_ENGLAND, 'Rhode Island': NEW_ENGLAND,
  'New Hampshire': NEW_ENGLAND, Vermont: NEW_ENGLAND, Maine: NEW_ENGLAND, Michigan: LAKES, Wisconsin: LAKES, Minnesota: LAKES, Ohio: CORN, Indiana: CORN, Illinois: CORN, Iowa: CORN, Missouri: UPLAND, Kansas: PLAINS, Nebraska: PLAINS,
  Oklahoma: PLAINS, 'North Dakota': PLAINS, 'South Dakota': PLAINS, Kentucky: UPLAND, Tennessee: UPLAND, 'West Virginia': UPLAND, Virginia: UPLAND, Arkansas: PIEDMONT, 'North Carolina': PIEDMONT, 'South Carolina': PIEDMONT, Georgia: PIEDMONT,
  Alabama: PIEDMONT, Mississippi: PIEDMONT, Louisiana: GULF, Florida: GULF, Texas: TEXAS, California: COAST_CA, Oregon: RAIN_NW, Washington: RAIN_NW, Idaho: DRY_NW, Montana: DRY_NW, Wyoming: ROCKIES, Colorado: ROCKIES, Utah: ROCKIES, Nevada: DRY_NW,
  'New Mexico': PLAINS, Arizona: DESERT, Hawaii: R('live 80, palm 20', 0), Alaska: R('fir 50, birch 50', -0.8, { low: [6, 'birch'] }), GBR: NORTH_EUROPE, IRL: NORTH_EUROPE, BEL: NORTH_EUROPE, DEN: NORTH_EUROPE, FRA: NORTH_EUROPE,
  POL: R('tall 45, tallpine 30, birch 15, field 10', 0, { low: LOW }), SRB: PO, ITA: PO, ESP: IBERIA, Portugal: IBERIA, AUS: R('gum 100', 0, { south: true, sun: true }), NZL: R('field 42, tall 28, tallpine 18, cypress 12', 0.3, { south: true, low: LOW, mild: true }),
  // (a player's own course says no more than this: js/game/ownLooks.js)
  'New England': NEW_ENGLAND, 'The Midwest': LAKES, 'The Plains': PLAINS, 'The South': PIEDMONT, 'The Northwest': RAIN_NW, 'The Rockies': ROCKIES, 'The Desert': DESERT,
  JPN: R('live 45, tallpine 30, tall 25', 0.8, { low: LOW }), UGA: R('live 85, palm 15', 0), CAN: LAKES,
};
/** where a course's own corner of it is another country @type {Record<string, Region>} */
const HERE = {
  woodward: VALLEY, arcade: VALLEY, colfax: DRY_NW, sunwillows: DRY_NW, spokane: R('tallpine 75, tall 25', -0.1, { low: YOUNG, thin: true }), hartranch: R('tallpine 65, field 35', -0.2, { low: YOUNG, thin: true }), penrose: R('tallpine 50, field 50', -0.2, { low: YOUNG, thin: true }), monu: R('tallpine 70, field 30', -0.2, { low: YOUNG, thin: true }),
  mtsac: R('live 85, gum 15', 0.8, { sun: true, low: [6, 'live'] }), flagstaff: R('tallpine 100', -0.2, { low: YOUNG, thin: true }), lubbock: { ...PLAINS, thin: true }, hpa: R('gum 60, live 40', 0), italica: R('gum 45, live 55', 0.8, { sun: true }), hyeres: SOUTH_FRANCE, pontet: SOUTH_FRANCE, montauban: SOUTH_FRANCE, capdecouverte: SOUTH_FRANCE, elgoibar: NORTH_EUROPE, atapuerca: PLAINS,
  johnhunt: UPLAND, polegreen: PIEDMONT, grahamcreek: GULF, natchitoches: PIEDMONT, bartlett: R('fir 50, birch 50', -0.8, { low: [6, 'birch'] }), hagley: R('tall 60, field 40', 0.3, { south: true, low: LOW, mild: true }), laeken: NORTH_EUROPE,
};
const EVER = new Set(['live', 'tallpine', 'youngpine', 'fir', 'gum', 'cypress', 'whitepine', 'redwood', 'palm']);
/** whether a kind keeps its leaves all winter @param {string} k */ export const evergreen = (k) => EVER.has(k);
/** the evergreen a wood said to be all conifers is of @param {Region} r */
const needle = (r) => r.mix.find(([k]) => /pine|fir/.test(k))?.[0] ?? (r.late < 0.15 && !r.south ? 'whitepine' : 'tallpine');
/** @type {WeakMap<object, Region>} */ const made = new WeakMap();
/** @param {any} course @returns {Region} */
export function regionOf(course) {
  let r = made.get(course);
  if (!r) {
    r = HERE[course.id] ?? PLACES[course.country] ?? PLACES[String(course.place).split(', ').pop() ?? ''] ?? CORN;
    const th = course.theme, more = (/** @type {string} */ k, /** @type {number} */ n) => { const q = /** @type {Region} */ (r); if ((q.mix.find((m) => m[0] === k)?.[1] ?? 0) < n) r = { ...q, mix: [[k, n], ...q.mix.filter((m) => m[0] !== k).map(([m, v]) => /** @type {[string, number]} */ ([m, v * (1 - n / 100)]))] }; };
    // (what the course's own page says of its woods goes before the country around it)
    if (th.trees === 'conifer' || th.pines) more(needle(r), 65); else if (th.trees === 'palm') more('palm', 40);
    made.set(course, r);
  }
  return r;
}
