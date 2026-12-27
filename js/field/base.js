// The field events and the multis: their codes, what each is thrown, how good people are at them, what a mark is worth, and how one is
// written. Marks are in meters here and in whole millimeters in a result (see result() in contest.js), times in seconds.
// Everything the rest of js/field asks about an event goes through this file.

/** @typedef {'long' | 'triple' | 'high' | 'vault' | 'shot' | 'discus' | 'hammer' | 'weight' | 'javelin'} FieldKey */
/** @typedef {'M' | 'F'} Sex */
/** @typedef {'hs' | 'college' | 'pro'} Tier */
/** @typedef {'60' | '100' | '200' | '400' | '800' | '1000' | '1500' | '60h' | '100h' | '110h'} RunKey a multi's runs */
/** @typedef {FieldKey | RunKey} PartKey */
/** @typedef {{ key: FieldKey, ev: number, name: string, short: string, kind: 'jump' | 'height' | 'throw', act: string, noun: string }} FieldInfo */
/** @typedef {{ ev: number, name: string, short: string, sex: Sex, parts: PartKey[], day2: number, indoor: boolean, tiers: Tier[] }} MultiInfo day2: the first event of the second day (0: it's all in one) */

/** @type {Record<FieldKey, FieldInfo>} */
export const FIELD = {
  long: { key: 'long', ev: 15003, name: 'Long jump', short: 'Long jump', kind: 'jump', act: 'Jump', noun: 'jump' },
  triple: { key: 'triple', ev: 15004, name: 'Triple jump', short: 'Triple jump', kind: 'jump', act: 'Jump', noun: 'jump' },
  high: { key: 'high', ev: 15001, name: 'High jump', short: 'High jump', kind: 'height', act: 'Jump', noun: 'jump' },
  vault: { key: 'vault', ev: 15002, name: 'Pole vault', short: 'Pole vault', kind: 'height', act: 'Vault', noun: 'vault' },
  shot: { key: 'shot', ev: 15011, name: 'Shot put', short: 'Shot', kind: 'throw', act: 'Throw', noun: 'throw' },
  discus: { key: 'discus', ev: 15012, name: 'Discus', short: 'Discus', kind: 'throw', act: 'Throw', noun: 'throw' },
  hammer: { key: 'hammer', ev: 15013, name: 'Hammer', short: 'Hammer', kind: 'throw', act: 'Throw', noun: 'throw' },
  weight: { key: 'weight', ev: 15014, name: 'Weight throw', short: 'Weight', kind: 'throw', act: 'Throw', noun: 'throw' },
  javelin: { key: 'javelin', ev: 15015, name: 'Javelin', short: 'Javelin', kind: 'throw', act: 'Throw', noun: 'throw' },
};
export const KEYS = /** @type {FieldKey[]} */ (Object.keys(FIELD));
/** @type {Tier[]} */
const ALL = ['hs', 'college', 'pro'];
/** @type {Record<string, MultiInfo>} */
export const MULTI = {
  dec: { ev: 15024, name: 'Decathlon', short: 'Decathlon', sex: 'M', parts: ['100', 'long', 'shot', 'high', '400', '110h', 'discus', 'vault', 'javelin', '1500'], day2: 5, indoor: false, tiers: ALL },
  hep: { ev: 15023, name: 'Heptathlon', short: 'Heptathlon', sex: 'F', parts: ['100h', 'high', 'shot', '200', 'long', 'javelin', '800'], day2: 4, indoor: false, tiers: ALL },
  hepi: { ev: 15022, name: 'Indoor heptathlon', short: 'Heptathlon', sex: 'M', parts: ['60', 'long', 'shot', 'high', '60h', 'vault', '1000'], day2: 4, indoor: true, tiers: ALL },
  pen: { ev: 15021, name: 'Indoor pentathlon', short: 'Pentathlon', sex: 'F', parts: ['60h', 'high', 'shot', 'long', '800'], day2: 0, indoor: true, tiers: ALL },
  peno: { ev: 15025, name: 'Pentathlon', short: 'Pentathlon', sex: 'F', parts: ['100h', 'high', 'shot', 'long', '800'], day2: 0, indoor: false, tiers: ['hs'] },
};
/** @type {Record<RunKey, { name: string, m: number, dec: number }>} */
export const RUN = {
  60: { name: '60 m', m: 60, dec: 2 }, 100: { name: '100 m', m: 100, dec: 2 }, 200: { name: '200 m', m: 200, dec: 2 }, 400: { name: '400 m', m: 400, dec: 2 },
  800: { name: '800 m', m: 800, dec: 2 }, 1000: { name: '1000 m', m: 1000, dec: 2 }, 1500: { name: '1500 m', m: 1500, dec: 2 },
  '60h': { name: '60 m hurdles', m: 60, dec: 2 }, '100h': { name: '100 m hurdles', m: 100, dec: 2 }, '110h': { name: '110 m hurdles', m: 110, dec: 2 },
};
/** @param {PartKey} k @returns {k is FieldKey} */
export const isField = (k) => Object.hasOwn(FIELD, k);
/** @param {PartKey} k */
export const partName = (k) => (isField(k) ? FIELD[k].name : RUN[k].name);
/** the field events there are, indoors or out: no hammer, discus or javelin under a roof, and no weight outside @param {boolean} indoor */
export const eventsAt = (indoor) => KEYS.filter((k) => (indoor ? !['discus', 'hammer', 'javelin'].includes(k) : k !== 'weight'));
/** the multis there are @param {boolean} indoor @param {Sex} sex @param {Tier} tier */
export const multisAt = (indoor, sex, tier) => Object.keys(MULTI).filter((k) => MULTI[k].indoor === indoor && MULTI[k].sex === sex && MULTI[k].tiers.includes(tier));

// ------------------------------------------------------------------ what they throw
/** in kilograms: high school, then college and the pros @type {Partial<Record<FieldKey, Record<Sex, [number, number]>>>} */
const KILOS = {
  shot: { M: [5.44, 7.26], F: [4, 4] }, discus: { M: [1.6, 2], F: [1, 1] }, hammer: { M: [5.44, 7.26], F: [4, 4] },
  weight: { M: [11.34, 15.88], F: [9.07, 9.07] }, javelin: { M: [0.8, 0.8], F: [0.6, 0.6] },
};
/** what an American high school calls its own @type {Record<string, string>} */
const POUNDS = { 5.44: '12 lb', 7.26: '16 lb', 11.34: '25 lb', 15.88: '35 lb', 9.07: '20 lb' };
/** what is thrown, in kilograms @param {FieldKey} key @param {Sex} sex @param {Tier} tier */
export const kilosOf = (key, sex, tier) => KILOS[key]?.[sex][tier === 'hs' ? 0 : 1] ?? 0;
/** the same in words, '' for a jump @param {FieldKey} key @param {Sex} sex @param {Tier} tier */
export function weightText(key, sex, tier) {
  const kg = kilosOf(key, sex, tier); if (!kg) return '';
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return tier === 'hs' || key === 'weight' ? POUNDS[kg] ?? `${kg} kg` : `${kg} kg`;
}
/** from the board to the sand in the triple jump, in meters @param {Sex} sex @param {Tier} tier */
export function boardTo(sex, tier) {
  if (sex === 'M') return tier === 'hs' ? 11 : 13;
  return tier === 'hs' ? 9 : 11;
}

// ------------------------------------------------------------------ how good they are
/** a good mark for: a high school varsity athlete, a state finalist, a college finalist, a world finalist
 * @type {Record<FieldKey, Record<Sex, [number, number, number, number]>>} */
const GOOD = {
  long: { M: [6.05, 7.0, 7.85, 8.15], F: [4.95, 5.8, 6.5, 6.92] },
  triple: { M: [12.5, 14.4, 16.2, 17.25], F: [10.2, 12.0, 13.6, 14.6] },
  high: { M: [1.8, 2.03, 2.2, 2.28], F: [1.52, 1.7, 1.86, 1.98] },
  vault: { M: [3.5, 4.75, 5.55, 5.88], F: [2.6, 3.7, 4.45, 4.78] },
  shot: { M: [13.2, 17.6, 20.1, 21.7], F: [9.9, 13.3, 17.7, 19.7] },
  discus: { M: [40, 54, 61, 67.5], F: [31, 43, 57, 66] },
  hammer: { M: [47, 64, 72, 78.5], F: [36, 51, 67.5, 74] },
  weight: { M: [14.5, 20.3, 22.8, 24.4], F: [11, 16.3, 22.4, 24.2] },
  javelin: { M: [45, 60, 73, 83.5], F: [31, 43, 55.5, 62.5] },
};
/** and of somebody who does all of them @type {Record<Sex, Partial<Record<PartKey, [number, number, number, number]>>>} */
const ROUND = {
  M: { 100: [11.9, 11.3, 10.95, 10.72], long: [5.8, 6.5, 7.1, 7.4], shot: [10.2, 13, 13.9, 14.9], high: [1.68, 1.86, 1.97, 2.03], 400: [54, 51, 49.3, 48.2], '110h': [17.5, 15.6, 14.6, 14.15],
    discus: [28, 38, 42.5, 46], vault: [2.9, 3.9, 4.65, 5.0], javelin: [36, 48, 56, 62], 1500: [300, 285, 277, 272], 60: [7.55, 7.18, 7.0, 6.88], '60h': [9.5, 8.6, 8.2, 7.95], 1000: [182, 171, 163, 160] },
  F: { '100h': [17.4, 15.2, 13.85, 13.3], high: [1.42, 1.6, 1.73, 1.82], shot: [8.6, 10.9, 12.7, 14.1], 200: [27.8, 25.6, 24.6, 23.95], long: [4.6, 5.3, 5.85, 6.3], javelin: [24, 34, 41, 47], 800: [155, 143, 135.5, 131.5],
    '60h': [10.3, 9.1, 8.55, 8.25] },
};
/** how strong a field is, 0 a dual meet to 1 the one everybody wants, between the two marks a level goes by
 * @param {[number, number, number, number]} g @param {Tier} tier @param {number} f */
function between([a, b, c, d], tier, f) {
  const mix = (/** @type {number} */ p, /** @type {number} */ q) => p + (q - p) * f;
  if (tier === 'hs') return mix(a, b);
  const down = a > b ? 1.075 : 0.885; // (a college dual meet; for a run it's the slower)
  return tier === 'college' ? mix(c * down, c) : mix(c, d);
}
/** a good mark in a field event, by a specialist @param {FieldKey} key @param {Sex} sex @param {Tier} tier @param {number} f */
export const goodMark = (key, sex, tier, f) => between(GOOD[key][sex], tier, f);
/** a good mark (or time) in one part of a multi @param {PartKey} key @param {Sex} sex @param {Tier} tier @param {number} f */
export const goodPart = (key, sex, tier, f) => between(/** @type {[number, number, number, number]} */ (ROUND[sex][key]), tier, f);

// ------------------------------------------------------------------ points
/** World Athletics' tables: a(b - time)^c for a run in seconds, a(mark - b)^c for a jump in centimeters or a throw in meters
 * @type {Record<Sex, Partial<Record<PartKey, [number, number, number]>>>} */
const TABLE = {
  M: { 100: [25.4347, 18, 1.81], 60: [58.015, 11.5, 1.81], 400: [1.53775, 82, 1.81], 1000: [0.08713, 305.5, 1.85], 1500: [0.03768, 480, 1.85], '110h': [5.74352, 28.5, 1.92], '60h': [20.5173, 15.5, 1.92],
    long: [0.14354, 220, 1.4], high: [0.8465, 75, 1.42], vault: [0.2797, 100, 1.35], shot: [51.39, 1.5, 1.05], discus: [12.91, 4, 1.1], javelin: [10.14, 7, 1.08] },
  F: { 200: [4.99087, 42.5, 1.81], 800: [0.11193, 254, 1.88], '100h': [9.23076, 26.7, 1.835], '60h': [20.0479, 17, 1.835],
    long: [0.188807, 210, 1.41], high: [1.84523, 75, 1.348], shot: [56.0211, 1.5, 1.05], javelin: [15.9803, 3.8, 1.04] },
};
const CM = new Set(['long', 'high', 'vault']);
/** what a mark or a time comes to @param {PartKey} key @param {Sex} sex @param {number} v @returns {number} */
export function pointsFor(key, sex, v) {
  const [a, b, c] = TABLE[sex][key] ?? [0, 0, 1]; if (!(v > 0)) return 0;
  const d = isField(key) ? v * (CM.has(key) ? 100 : 1) - b : b - v;
  return d > 0 ? Math.floor(a * d ** c + 1e-9) : 0;
}
/** the mark or time that is worth so many @param {PartKey} key @param {Sex} sex @param {number} pts */
export function markFor(key, sex, pts) {
  const [a, b, c] = TABLE[sex][key] ?? [1, 0, 1], d = (Math.max(1, pts) / a) ** (1 / c);
  if (!isField(key)) return Math.floor((b - d) * 100) / 100;
  return Math.ceil(((b + d) / (CM.has(key) ? 100 : 1)) * 100 - 1e-6) / 100;
}

// ------------------------------------------------------------------ in words
/** @param {number} m meters */
export const meters = (m) => m.toFixed(2);
/** in feet and quarter inches, rounded down as they are measured @param {number} m */
export function feet(m) {
  const q = Math.floor((m / 0.0254) * 4 + 1e-6), ft = Math.floor(q / 48), rest = q - ft * 48, frac = ['', '¼', '½', '¾'][rest % 4];
  return `${ft}-${Math.floor(rest / 4)}${frac}`;
}
/** a run's time @param {number} s */
export function clock(s) {
  if (s < 60) return s.toFixed(2);
  const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(2)}`;
}
/** a part's mark or time @param {PartKey} k @param {number} v */
export const partText = (k, v) => { if (!(v > 0)) return 'none'; return isField(k) ? meters(v) : clock(v); };
