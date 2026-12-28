// The event groups of track and field: what each one is, the types of athlete in it, and what it does in a high school fall.
// A career with no group is a distance career, as every career was before (docs/tf-career.md).

import { HJ, PV, LJ, TJ, SP, DT, HT, JT, HEP, DEC, H100, H110, H300, H400 } from '../data/events.js';
import { isHeld } from '../data/eventRules.js';

/** @typedef {'spr' | 'jmp' | 'thr' | 'mul'} Grp a career's event group (distance: none) */
/** @typedef {'dist' | Grp} AnyGrp */
/** @typedef {import('./career.js').Tier} Tier */
/** @typedef {import('./career.js').Sex} Sex */
/**
 * The ratings outside distance (ath.tf), by a flat name: top speed, power, spring, holding speed, and the technique of each
 * thing there is to learn.
 * @typedef {'vel' | 'pow' | 'spr' | 'hold'} Body4
 * @typedef {'start' | 'hurdle' | 'high' | 'vault' | 'horiz' | 'shot' | 'disc' | 'hammer' | 'jav'} Tec
 * @typedef {Record<Body4, number> & { tec: Record<Tec, number> }} Tf
 * @typedef {Partial<Record<Body4 | Tec, number>>} TfMod
 */
/** @type {Body4[]} */
export const BODY4 = ['vel', 'pow', 'spr', 'hold'];
/** @type {Tec[]} */
export const TECS = ['start', 'hurdle', 'high', 'vault', 'horiz', 'shot', 'disc', 'hammer', 'jav'];
/** @type {Record<Body4 | Tec, string>} */
export const TF_LABEL = { vel: 'Speed', pow: 'Strength', spr: 'Spring', hold: 'Speed endurance', start: 'Start', hurdle: 'Hurdling',
  high: 'High jump', vault: 'Vault', horiz: 'Runway', shot: 'Shot', disc: 'Discus', hammer: 'Hammer', jav: 'Javelin' };

/** @param {string} k @returns {k is Body4} */
const isBody = (k) => k === 'vel' || k === 'pow' || k === 'spr' || k === 'hold';
/** @param {Tf} tf @param {Body4 | Tec} k */
export const getTf = (tf, k) => (isBody(k) ? tf[k] : tf.tec[k]);
/** @param {Tf} tf @param {Body4 | Tec} k @param {number} v */
export function setTf(tf, k, v) {
  const x = Math.max(1, Math.min(99, v));
  if (isBody(k)) tf[k] = x; else tf.tec[k] = x;
}

/** Whether an athlete's own career can be in a group other than distance: not yet, only a coach's (a new career's Event row, and moving there from distance). @type {boolean} */
export const OWN_CAREERS = false;

/** @typedef {{ label: string, sub: string, who: string, coach: string }} GroupDef who: one of them */
/** @type {Record<AnyGrp, GroupDef>} */
export const GROUPS = {
  dist: { label: 'Distance', sub: '800 and up, cross country', who: 'runner', coach: 'Distance coach' },
  spr: { label: 'Sprints', sub: '100 to 400, hurdles', who: 'sprinter', coach: 'Sprint coach' },
  jmp: { label: 'Jumps', sub: 'Long, triple, high, vault', who: 'jumper', coach: 'Jumps coach' },
  thr: { label: 'Throws', sub: 'Shot, discus, javelin', who: 'thrower', coach: 'Throws coach' },
  mul: { label: 'Multis', sub: 'A bit of everything', who: 'multi-eventer', coach: 'Multis coach' },
};
export const GRPS = /** @type {Grp[]} */ (['spr', 'jmp', 'thr', 'mul']);
/** @param {unknown} g @returns {g is Grp} */
export const isGrp = (g) => GRPS.includes(/** @type {Grp} */ (g));

/** Does a high school in this state do this event outdoors? With no state named, yes. @param {number} ev @param {Sex} sex @param {string | null} [state] */
const stateHas = (ev, sex, state) => !state || isHeld(ev, { tier: 'hs', state, sex });
/** The hurdles run outdoors: the sprint and the long one. @param {Tier} tier @param {Sex} sex @param {string | null} [state] a high school's: a few run the 400 */
export const hurdlesOf = (tier, sex, state) => [sex === 'F' ? H100 : H110, tier === 'hs' && !(state && stateHas(H400, sex, state)) ? H300 : H400];

/**
 * The events a group can take up, outdoors. The hammer comes with college: few high schools throw it.
 * @param {Grp} g @param {Tier} tier @param {Sex} sex @param {string | null} [state] a high school's: not every state has the javelin, the vault or the triple jump @returns {number[]}
 */
export function groupEvents(g, tier, sex, state = null) {
  if (g === 'spr') return [100, 200, 400, ...hurdlesOf(tier, sex, state)];
  if (g === 'jmp') return [LJ, TJ, HJ, PV].filter((e) => tier !== 'hs' || stateHas(e, sex, state));
  if (g === 'thr') return tier === 'hs' ? [SP, DT, JT].filter((e) => stateHas(e, sex, state)) : [SP, DT, HT, JT];
  return [sex === 'F' ? HEP : DEC];
}

/**
 * A distance runner's scale (js/game/fields.js: 50 high school, 69 college, 84 pro) on the one the event ratings use, where 80 is
 * a state champion and 88 the 8th at the NCAA. Careers and teams reckon in the first; only the ratings themselves (ath.tf) are in the second.
 * @type {[number, number][]}
 */
const SCALE = [[0, 0], [35, 40], [50, 59], [60, 70], [69, 79], [76, 85.5], [84, 91], [90, 95], [99, 99]];
/** The ratings an all-rounder has, all of them, to be this good at a multi: lower than a specialist's one, and in the decathlon's ten
 * lower than in the heptathlon's seven. @type {Record<'M' | 'F', [number, number][]>} */
const ROUND = { M: [[0, 0], [20, 13], [50, 36], [70, 58], [80, 70.2], [88, 79.4], [95, 81.3], [99, 81.6]],
  F: [[0, 0], [20, 15], [50, 42], [70, 63], [80, 74], [88, 81], [95, 84], [99, 86]] };
/** @param {number} x @param {0 | 1} from @param {[number, number][]} [T] */
function along(x, from, T = SCALE) {
  const v = Math.max(0, Math.min(99, x)), i = Math.max(1, T.findIndex((p) => v <= p[from])), a = T[i - 1], b = T[i], to = 1 - from;
  return a[to] + (b[to] - a[to]) * (v - a[from]) / (b[from] - a[from]);
}
/** @param {number} level */
export const toEv = (level) => along(level, 0);
/** @param {number} rating @param {string} [sex] */
export const allRound = (rating, sex) => along(rating, 0, ROUND[sex === 'F' ? 'F' : 'M']);
/** @param {number} rating */
export const fromEv = (rating) => along(rating, 1);

/** The technique an event is made of, the most of it first. @type {Partial<Record<number, Tec[]>>} */
const TEC_OF = { 100: ['start'], 200: ['start'], 400: ['start'], [H100]: ['hurdle', 'start'], [H110]: ['hurdle', 'start'],
  [H300]: ['hurdle'], [H400]: ['hurdle'], [HJ]: ['high'], [PV]: ['vault'], [LJ]: ['horiz'], [TJ]: ['horiz'], [SP]: ['shot'],
  [DT]: ['disc'], [HT]: ['hammer'], [JT]: ['jav'], [HEP]: ['hurdle', 'high', 'shot', 'horiz', 'jav'],
  [DEC]: ['horiz', 'shot', 'high', 'hurdle', 'disc', 'vault', 'jav', 'start'] };
/** @param {number} ev @returns {Tec[]} */
export const tecOf = (ev) => TEC_OF[ev] ?? ['start'];
/** The ratings worth showing for someone's events: what the group trains, then the technique. @param {Grp} g @param {number[]} evs */
export function shownRatings(g, evs) {
  /** @type {Record<Grp, (Body4)[]>} */
  const b = { spr: ['vel', 'pow', 'hold'], jmp: ['vel', 'spr', 'pow'], thr: ['pow', 'vel'], mul: ['vel', 'pow', 'spr', 'hold'] };
  return /** @type {(Body4 | Tec)[]} */ ([...b[g], ...new Set(evs.flatMap(tecOf))]);
}

/** What the whole group is better and worse at than others of the same talent. @type {Record<Grp, TfMod>} */
export const GROUP_MOD = { spr: { vel: 3, pow: -3 }, jmp: { spr: 3, vel: 1, hold: -8, pow: -3 }, thr: { pow: 5, vel: -6, spr: -3, hold: -18 }, mul: { hold: -1 } };

/** @typedef {{ label: string, sub: string, mod: TfMod }} TypeDef */
/** @type {Record<Grp, Record<string, TypeDef>>} */
export const TYPES = {
  spr: {
    starter: { label: 'Starter', sub: 'More power. Best in the 100', mod: { pow: 6, start: 8, hold: -7 } },
    flyer: { label: 'Flyer', sub: 'More speed. Best in the 200', mod: { vel: 5, start: -6 } },
    long: { label: 'Long sprinter', sub: 'Slows less. Best in the 400', mod: { hold: 10, pow: -4, start: -4 } },
    mid: { label: 'Half-miler', sub: 'More endurance. Best in the 800', mod: { hold: 10, pow: -7, start: -6, vel: -2 } },
    hurdler: { label: 'Hurdler', sub: 'More technique over hurdles', mod: { hurdle: 12, vel: -3, hold: 1 } },
  },
  jmp: {
    quick: { label: 'Fast', sub: 'More speed. Best in the long jump', mod: { vel: 6, spr: -3 } },
    springy: { label: 'Springy', sub: 'More spring. Best in the high jump', mod: { spr: 7, pow: -3, vel: -2 } },
    strong: { label: 'Strong', sub: 'More strength. Best in the triple jump', mod: { pow: 6, spr: 3, vel: -4 } },
  },
  thr: {
    strong: { label: 'Strong', sub: 'More strength. Best in the shot', mod: { pow: 6, vel: -4 } },
    quick: { label: 'Quick', sub: 'More speed. Best in the discus', mod: { vel: 7, pow: -3 } },
    smooth: { label: 'Smooth', sub: 'More technique. Fewer fouls', mod: { shot: 7, disc: 7, hammer: 7, jav: 7, pow: -4 } },
  },
  mul: {
    speed: { label: 'Fast', sub: 'More points in the runs', mod: { vel: 5, hold: 3, shot: -5, disc: -5 } },
    power: { label: 'Strong', sub: 'More points in the throws', mod: { pow: 6, shot: 5, disc: 5, hold: -5 } },
    even: { label: 'Even', sub: 'No weak event', mod: { vault: 4, high: 3, hurdle: 3 } },
  },
};

/** What someone new can be, a step finer than the groups: the hurdles are the sprinters' own, but not many are both.
 * @typedef {'spr' | 'hur' | 'jmp' | 'thr' | 'mul'} StartKey
 * @typedef {{ label: string, evs: number[], type: string }} LineDef evs: the main event first; type: the type that suits it */
/** @type {Record<StartKey, { label: string, sub: string, grp: Grp }>} */
export const STARTS = {
  spr: { label: 'Sprints', sub: '100 to 800', grp: 'spr' }, hur: { label: 'Hurdles', sub: 'Short, long or both', grp: 'spr' },
  jmp: { label: 'Jumps', sub: 'Long, triple, high, vault', grp: 'jmp' }, thr: { label: 'Throws', sub: 'Shot, discus, javelin', grp: 'thr' },
  mul: { label: 'Multis', sub: 'A bit of everything', grp: 'mul' },
};
export const START_KEYS = /** @type {StartKey[]} */ (Object.keys(STARTS));
/** The choices inside one, leaving out what a high school in this state doesn't have. @param {StartKey} k @param {Sex} sex @param {string | null} [state] @returns {LineDef[]} */
export function linesOf(k, sex, state = null) {
  const [short, long] = hurdlesOf('hs', sex, state), all = GRPS.flatMap((g) => groupEvents(g, 'hs', sex, state));
  /** @type {Record<StartKey, LineDef[]>} */
  const L = {
    spr: [{ label: '100 and 200', evs: [100, 200], type: 'starter' }, { label: '400', evs: [400, 200], type: 'long' }, { label: '400 and 800', evs: [400, 800], type: 'mid' }],
    hur: [{ label: 'Both', evs: [short, long], type: 'hurdler' }, { label: `${short - 1} hurdles`, evs: [short, 100], type: 'hurdler' }, { label: `${long - 1} hurdles`, evs: [long, 400], type: 'hurdler' }],
    jmp: [{ label: 'Long and triple', evs: [LJ, TJ], type: 'quick' }, { label: 'High jump', evs: [HJ], type: 'springy' }, { label: 'Pole vault', evs: [PV], type: 'quick' }],
    thr: [{ label: 'Shot and discus', evs: [SP, DT], type: 'strong' }, { label: 'Shot', evs: [SP], type: 'strong' }, { label: 'Discus', evs: [DT], type: 'quick' }, { label: 'Javelin', evs: [JT], type: 'quick' }],
    mul: [{ label: sex === 'F' ? 'Heptathlon' : 'Decathlon', evs: [sex === 'F' ? HEP : DEC], type: 'even' }],
  };
  return L[k].flatMap((l) => {
    const evs = l.evs.filter((e) => e === 800 || all.includes(e));
    if (!evs.length) return [];
    const one = evs[0] === LJ ? 'Long jump' : 'Triple jump';
    return [{ ...l, evs, label: k === 'jmp' && l.evs.length > evs.length ? one : l.label }];
  });
}

/**
 * What a high school athlete can do in the fall: how much of each rating it gives over the season, how fit it leaves them,
 * and the chance of getting hurt.
 * @typedef {{ label: string, sub: string, gain: TfMod, end?: number, fit: number, risk: number }} FallDef
 */
/** @type {Record<string, FallDef>} */
export const FALLS = {
  football: { label: 'Football', sub: 'Stronger and faster. Can get you hurt', gain: { pow: 2.2, vel: 1.4, spr: 0.4 }, fit: 0.6, risk: 0.16 },
  volleyball: { label: 'Volleyball', sub: 'More spring, some strength', gain: { spr: 2.4, pow: 0.8, jav: 0.6 }, fit: 0.55, risk: 0.05 },
  soccer: { label: 'Soccer', sub: 'Fitter and a little faster', gain: { hold: 2, vel: 0.7 }, end: 1.2, fit: 0.7, risk: 0.06 },
  xc: { label: 'Cross country', sub: 'A lot more endurance, no speed', gain: { hold: 2.6 }, end: 2.4, fit: 0.75, risk: 0.04 },
  lift: { label: 'Weight room', sub: 'The most strength', gain: { pow: 3, spr: 0.6 }, fit: 0.5, risk: 0.02 },
};
/** @param {Grp} g @param {Sex} sex @returns {string[]} */
export function fallsFor(g, sex) {
  const team = sex === 'F' ? 'volleyball' : 'football';
  return g === 'thr' ? [team, 'lift', 'soccer'] : [team, 'lift', g === 'jmp' ? 'soccer' : 'xc', ...(g === 'mul' ? ['soccer'] : [])];
}
