// Who holds the sprints, hurdles, jumps, throws and multis, and by which rules (docs/events-plan.md, part 6).
//
// Every value here was read in a rule book or on an official meet page, named beside it; SOURCES has the links. What wasn't
// found isn't here, and the event isn't offered: Vermont's and Rhode Island's own pages couldn't be read (they use the program
// of the New England Championships, which their athletes go on to), and most states' indoor meets couldn't either.
// Only the events of docs/events-plan.md: the distance races, the 4×400 and the longer relays are where they always were.

import {
  H55, H60, H100, H110, H300, H400, HJ, PV, LJ, TJ, SP, DT, HT, WT, JT, PEN, HEPI, HEP, DEC, PENO, kindOf,
} from './events.js';

/**
 * Where: a level, and for a high school its state (none: what every state read holds). sex: 'M' or 'F'.
 * @typedef {{ tier: string, state?: string | null, indoor?: boolean, sex: string }} Where
 * @typedef {{ n: number, height: number, first: number, gap: number, last: number }} Hurdles
 *   how many, how high (mm), and the meters to the first, between them, and from the last to the line
 * @typedef {{ start: number, raises: [number, number][], under: number, nth: number }} Bar
 *   under: the bar starts this far (mm) below the nth best entry; raises: [athletes left at least, up by]
 * @typedef {{
 *   ev: number | string, lanes: number, rounds: number, field: number,
 *   hurdles?: Hurdles, grams?: number, tries?: number, finalTries?: number, finalists?: number, bar?: Omit<Bar, 'start'>,
 *   parts?: (number)[][], src: string[],
 * }} EventRules
 *   rounds: how many rounds of a sprint or hurdles in a full championship; 1: sections against the clock.
 *   field: how many are in the championship. finalists: how many get the last three tries (ties for it go on too).
 *   parts: a multi's events, day by day
 */

export const SOURCES = /** @type {Record<string, string>} */ ({
  ncaa: 'NCAA Cross Country and Track and Field Rules Book: hurdle tables, implements, rules 6 and 7',
  wa: 'World Athletics Book of Rules, C1.1 and C2.1: hurdles (TR22), field events (TR24 to TR38), combined events (TR39)',
  usatf: 'https://www.usatf.org/events/2026/2026-usatf-outdoor-championships/entry-requirements-qualifying-standards',
  usatfIn: 'https://www.usatf.org/events/2026/2026-usatf-indoor-championships/qualification-information',
  // the national high school rules, as states print them
  hs: 'https://www.uiltexas.org/files/athletics/tf-specifications.pdf',
  hsIn: 'NFHS pre-meet notes: indoor weight, boys 25 lb, girls 20 lb',
  tables: 'https://fcatletisme.cat/wp-content/uploads/taulaiaafprovescombinades2016.pdf',
  AL: 'https://www.ahsaa.com/Portals/0/Publications/2021-2022/86654%20text%20Track%20and%20Field.pdf',
  AK: 'https://asaa.org/wp-content/uploads/26-27-Track-and-Field.pdf',
  AZ: 'https://aiaonline.org/files/18220/2026-aia-state-track-field-tournament-guide.pdf',
  AR: 'https://aptg.co/rv8MLj',
  CA: 'https://files.finishedresults.com/2026/TF/CIF/CIF-SS_Masters_State_Advancers.pdf',
  CO: 'https://chsaa-media.sfo3.cdn.digitaloceanspaces.com/wp-content/uploads/2026/03/25154149/26_CHSAA_Track_Field_Bulletin_2_9_26.pdf',
  CT: 'http://ciacsports.com/site/resources/Tournament%20Info/Outdoor%20Track/Information%20Packet%202025-2026.pdf',
  DC: 'https://assets-rst7.rschooltoday.com/rst7files/uploads/sites/801/2026/05/11110738/DCSAA-Outdoor-Track-2026-Bulletin.pdf',
  DE: 'DIAA state championships, results of 2026 (indoor and outdoor)',
  FL: 'https://s3.amazonaws.com/fhsaa.org/documents/2025/10/7/2526_track_sport_manual.pdf',
  GA: 'https://www.ghsa.net/constitution-section-2026-2027-track-and-field',
  HI: 'https://hhsaa.org/assets/content/sports/track_field/tournament/2026/2026-HHSAA-Track-and-Field-Coaches-Packet--v4-28-2026.pdf',
  ID: 'https://idhsaa.org/asset/TRACK/Track%202027.pdf',
  IL: 'https://ihsa-assets-prod.nyc3.digitaloceanspaces.com/documents/boys-track-field/2026-27/t-and-cs.pdf',
  IN: 'https://www.ihsaa.org/sports/boys/track-field/2025-26-tournament',
  IA: 'https://ighsau.nyc3.digitaloceanspaces.com/postseason-track-manual.pdf',
  KS: 'https://www.kshsaa.org/publications/trackfield.pdf',
  KY: 'https://khsaa.org/05-17-26-khsaa-state-outdoor-track-field-preliminary-performance-lists/',
  LA: 'LHSAA Handbook 2026-27 and the state meet results of 2026',
  ME: 'https://www.mpa.cc/resources/Tournament%20Info/Outdoor%20Track%20Girls/Bulletin%202025-26.pdf',
  MD: 'https://www.mpssaa.org/wp-content/uploads/2026/03/Track_and_Field_Bulletin_2026.pdf',
  MA: 'https://www.miaa.net/sites/default/files/2026-06/outdoor-track-format-2027.pdf',
  MI: 'https://www.mhsaa.com/sites/default/files/Track%20Field-Boys/2026/Track-PSTI-2026-CI-edit.pdf',
  MN: 'https://www.mshsl.org/sites/default/files/2025-03/track-and-field-2024-2025.pdf',
  MS: 'https://www.misshsaa.com/wp-content/uploads/2026/10/2026-27-MHSAA-Handbook-Final-V7.pdf',
  MO: 'https://www.mshsaa.org/resources/Activities/TrackandField/Manual.pdf',
  MT: 'https://assets-rst7.rschooltoday.com/rst7files/uploads/sites/152/2025/10/19110646/18-Track-26-27.pdf',
  NE: 'https://nsaahome.org/textfile/track/tfmanual.pdf',
  NV: 'https://www.leg.state.nv.us/nac/nac-385b.html',
  NH: 'https://assets-rst7.rschooltoday.com/rst7files/uploads/sites/586/2026/09/21143835/30HB-26-27-XXVIII-Outdoor-Track.pdf',
  NJ: 'https://www.njsiaa.org/sites/default/files/documents/2026-03/springtracktournament-regs-2025-26.pdf',
  NM: 'https://www.nmact.org/file/TandF_bylaws.pdf',
  NY: 'https://s3.amazonaws.com/sidearm.sites/sectionthree.sidearmsports.com/documents/2026/3/3/2026_Spring_Track_Field_Information_Packet.pdf',
  NC: 'NCHSAA Handbook 2026-27 and the 6A and 8A state meet results of 2026',
  ND: 'NDHSAA 2026 Track and Field Regulations',
  OH: 'OHSAA 2027 track and field regulations and advancement chart',
  OK: 'OSSAA 2026-27 Track and Field Coaches Manual',
  OR: 'https://www.osaa.org/docs/btf/trackadinfo.pdf',
  PA: 'https://www.piaa.org/assets/web/documents/Handbook%20-%20Section%20III%20-%20Rules%20and%20Regulations.pdf',
  SC: 'https://schsl.org/wp-content/uploads/2026/07/2026-27-Rules-Section.docx-2.pdf',
  SD: 'https://www.sdhsaa.com/Handbook/ATH-TrackField.pdf',
  TN: 'https://cms-files.tssaa.org/documents/tssaa/2025-26/sports-regulations/2025-26TrackRegulations.pdf',
  TX: 'https://www.uiltexas.org/policy/constitution/athletics/track-field',
  UT: 'https://www.uhsaa.org/Publications/Handbook/SportSections/Track.pdf',
  VA: 'VHSL class 1 state meet results of 2026 (the other classes\' pages weren\'t read)',
  WA: 'WIAA 2026 Track and Field Postseason Standard Operating Procedures',
  WV: 'https://assets-rst7.rschooltoday.com/rst7files/uploads/sites/588/2026/07/12081801/Track-and-Field-Coaches-Packet-2026.pdf',
  WI: 'https://www.wiaawi.org/sites/default/files/2026-07/tracktournregs.pdf',
  WY: 'https://www.whsaa.org/whsaa/handbook.pdf',
  NE26: 'New England Interscholastic Championships, meet information 2026',
  MAin: 'https://www.miaa.net/sites/default/files/2025-11/indoor-track-2025-26-schedule-qualifying-marks.pdf',
  NJin: 'https://www.njsiaa.org/sites/default/files/documents/2025-11/indoor-track-regs-2025-26.pdf',
  INin: 'https://hsr.iatccc.org/wp-content/uploads/2026/03/2026-HSR-Small-School-Results.pdf',
  MIin: 'Michigan Indoor Track and Field Championships, schedule of events 2026',
  ILin: 'Illinois Top Times 2026, meet packet',
});

// --- high schools, outdoors, state by state ---------------------------------------------------
// What every state read holds: 100, 200, 400, the high hurdles, 4×100, high and long jump, shot and discus. What differs:
//   J javelin   L 400 m hurdles (otherwise the 300)   v no pole vault   t no triple jump   2 the 4×200 (g: girls only)
//   m a sprint medley   P a pentathlon   D a decathlon and, for girls, H a heptathlon
/** @type {Record<string, string>} */
const HS_OUT = {
  AL: 'J D H', AK: 'v 2', AZ: 'J', AR: '2', CA: '', CO: '2', CT: 'J', DC: '2', DE: '2', FL: 'J L', GA: '2', HI: '',
  IA: 'L v t 2 m', ID: 'J 2 m', IL: '2', IN: 't', KS: 'J 2', KY: '2', LA: 'J 2', MA: 'J L P', MD: '2', ME: 'J', MI: 't 2',
  MN: '2', MO: 'J 2', MS: '2', MT: 'J', NC: '2', ND: 'J 2', NE: '', NH: 'J', NJ: 'J L', NM: 'J 2 m', NV: '2', NY: 'L P',
  OH: 't 2', OK: 't 2', OR: 'J', PA: 'J', SC: 'J L', SD: 'J 2 m', TN: '2 D Pg', TX: '2', UT: 'J t 2 m', VA: '', WA: 'J 2g',
  WI: '2', WV: 't', WY: 'm',
  RI: 'J', VT: 'J', // the New England Championships' program (NE26), not their own state meets'
};
/** Each leg of a sprint medley, by state, meters: in Idaho the girls' is half the boys'. @type {Record<string, number[]>} */
const SMR = { IA: [100, 100, 200, 400], default: [200, 200, 400, 800], IDg: [100, 100, 200, 400] };

// --- high schools, indoors: only the state meets whose program was read --------------------------
/** @type {Record<string, { evs: (number|string)[], src: string } | undefined>} */
const HS_IN = {
  MA: { evs: [55, H55, 300, '4x200', HJ, LJ, SP], src: 'MAin' },
  NJ: { evs: [55, H55, 400, HJ, PV, SP], src: 'NJin' },
  DE: { evs: [55, H55, 200, 400, '4x200', HJ, PV, LJ, TJ, SP], src: 'DE' },
  IN: { evs: [60, H60, '4x200', HJ, PV, LJ, SP], src: 'INin' },
  MI: { evs: [60, H60, 200, 400, '4x200', 'smr', HJ, PV, LJ, TJ, SP, WT], src: 'MIin' },
  IL: { evs: [60, H60, 200, 400, HJ, PV, LJ, TJ, SP], src: 'ILin' }, // (its relays aren't in the packet read)
  WY: { evs: [55, H55, 200, 400, '4x100', 'smr', HJ, PV, LJ, TJ, SP], src: 'WY' },
};
/** What all of them hold, for a meet with no state: the 60 and its hurdles, as in half of them. @type {(number|string)[]} */
const HS_IN_COMMON = [60, H60, HJ, SP];

// --- the program -----------------------------------------------------------------------------
/**
 * The sprints, hurdles, short relays, jumps, throws and multis a level holds, in a meet's order. Empty: none, or not known.
 * @param {Where} w @returns {(number|string)[]}
 */
export function programOf({ tier, state, indoor = false, sex }) {
  const f = sex === 'F', high = f ? H100 : H110;
  if (tier !== 'hs') {
    if (indoor) return [60, 200, 400, H60, HJ, PV, LJ, TJ, SP, WT, f ? PEN : HEPI].filter((e) => tier === 'college' || e !== 200);
    return [100, 200, 400, high, H400, '4x100', HJ, PV, LJ, TJ, SP, DT, HT, JT, f ? HEP : DEC].filter((e) => tier === 'college' || e !== '4x100');
  }
  if (indoor) return state ? [...(HS_IN[state]?.evs ?? [])] : [...HS_IN_COMMON];
  return !state || state in HS_OUT ? stateProgram(new Set((state ? HS_OUT[state] : '').split(' ')), f) : [];
}
/** @param {Set<string>} k a state's letters @param {boolean} f */
function stateProgram(k, f) {
  /** @type {[number|string, boolean][]} */
  const all = [
    [100, true], [200, true], [400, true], [f ? H100 : H110, true], [k.has('L') ? H400 : H300, true], ['4x100', true],
    ['4x200', k.has('2') || (f && k.has('2g'))], ['smr', k.has('m')], [HJ, true], [PV, !k.has('v')], [LJ, true], [TJ, !k.has('t')],
    [SP, true], [DT, true], [JT, k.has('J')], [PENO, k.has('P') || (f && k.has('Pg'))], [DEC, !f && k.has('D')], [HEP, f && k.has('H')],
  ];
  return all.filter(([, y]) => y).map(([e]) => e);
}
/** Is an event of these held there? @param {number|string} ev @param {Where} w */
export const isHeld = (ev, w) => programOf(w).some((e) => String(e) === String(ev));
/** Where a program was read: a key of SOURCES. @param {Where} w @returns {string | null} */
export function programSource({ tier, state, indoor = false }) {
  if (tier === 'college') return 'ncaa';
  if (tier !== 'hs') return indoor ? 'usatfIn' : 'usatf';
  if (!state) return 'hs';
  if (indoor) return HS_IN[state]?.src ?? null;
  if (state === 'RI' || state === 'VT') return 'NE26';
  return state in HS_OUT ? state : null;
}
/** A sprint medley's legs, meters. @param {Where} w */
export function medleyLegs({ state, sex, indoor }) {
  if (!indoor && state === 'IA') return SMR.IA;
  return !indoor && state === 'ID' && sex === 'F' ? SMR.IDg : SMR.default;
}

// --- hurdles -----------------------------------------------------------------------------------
// [how many, to the first, between, to the line], meters: the NCAA's and World Athletics' tables agree. 300 m: eight, 45, 35 and
// 10 (Kansas prints it; eight and the heights in Pennsylvania's and Texas's).
/** @type {Record<number, { M?: number[], F?: number[] } | undefined>} */
const SPACE = {
  [H55]: { M: [5, 13.72, 9.14, 4.72], F: [5, 13, 8.5, 8] }, [H60]: { M: [5, 13.72, 9.14, 9.72], F: [5, 13, 8.5, 13] },
  [H110]: { M: [10, 13.72, 9.14, 14.02] }, [H100]: { F: [10, 13, 8.5, 10.5] },
  [H300]: { M: [8, 45, 35, 10], F: [8, 45, 35, 10] }, [H400]: { M: [10, 45, 35, 40], F: [10, 45, 35, 40] },
};
/** The heights, mm: [short hurdles, long hurdles]. High schools: 39 and 36 inches for boys, 33 and 30 for girls. */
const HIGH = { hs: { M: [991, 914], F: [838, 762] }, college: { M: [1067, 914], F: [840, 762] }, pro: { M: [1067, 914], F: [838, 762] } };
/** @param {number} ev @param {'hs'|'college'|'pro'} t @param {'M'|'F'} s @returns {Hurdles | null} */
function hurdlesOf(ev, t, s) {
  const x = SPACE[ev]?.[s];
  return x ? { n: x[0], first: x[1], gap: x[2], last: x[3], height: HIGH[t][s][ev >= H300 ? 1 : 0] } : null;
}

// --- implements, grams ------------------------------------------------------------------------
/** @type {Record<'hs'|'college'|'pro', Record<'M'|'F', Record<number, number>>>} */
const GRAMS = {
  // 12 lb and 1.6 kg; 4 kg and 1 kg (Texas, Alabama, Georgia). The hammer isn't in a state program read. Indoor weight: 25 and 20 lb
  hs: { M: { [SP]: 5443, [DT]: 1600, [JT]: 800, [WT]: 11340 }, F: { [SP]: 4000, [DT]: 1000, [JT]: 600, [WT]: 9072 } },
  college: { M: { [SP]: 7260, [DT]: 2000, [HT]: 7260, [JT]: 800, [WT]: 15880 }, F: { [SP]: 4000, [DT]: 1000, [HT]: 4000, [JT]: 600, [WT]: 9080 } },
  pro: { M: { [SP]: 7260, [DT]: 2000, [HT]: 7260, [JT]: 800, [WT]: 15880 }, F: { [SP]: 4000, [DT]: 1000, [HT]: 4000, [JT]: 600, [WT]: 9080 } },
};

// --- multis: their events, day by day --------------------------------------------------------------
/** @type {Record<number, number[][]>} */
const PARTS = {
  [DEC]: [[100, LJ, SP, HJ, 400], [H110, DT, PV, JT, 1500]], [HEP]: [[H100, HJ, SP, 200], [LJ, JT, 800]],
  [HEPI]: [[60, LJ, SP, HJ], [H60, PV, 1000]], [PEN]: [[H60, HJ, SP, LJ, 800]],
};
/** A high school's outdoor pentathlon, in its state's order. @param {string|null|undefined} state @param {boolean} f */
function pentathlon(state, f) {
  if (state === 'MA') return f ? [[H100, HJ, LJ, SP, 800]] : [[H110, LJ, SP, HJ, 1500]];
  if (state === 'TN') return [[H100, SP, HJ, LJ, 800]];
  return f ? [[H100, HJ, SP, LJ, 800]] : [[H110, HJ, SP, LJ, 1500]]; // New York's
}

// --- the bar ---------------------------------------------------------------------------------------
// Each meet's committee sets the first height from the entries; what it is most like is Kansas's printed rule: two raises under
// the sixth best entry (2 inches a raise in the high jump, 6 in the vault). A college's or a professional field is
// closer together and all of it has qualified, so there it is the 18th or the 10th (ours, not a printed rule). Then: Iowa and Ohio go up 2 inches and later 1, and
// Colorado halves the raise with three left; the NCAA 5 cm and later 3, 15 and later 5 at the least; the 2025 world finals 4, 3 and 2.
const inch = 25.4;
/** @type {Record<'hs'|'college'|'pro', Record<number, Omit<Bar, 'start'>>>} */
const BARS = {
  hs: { [HJ]: { nth: 6, under: 4 * inch, raises: [[4, 2 * inch], [0, inch]] }, [PV]: { nth: 6, under: 12 * inch, raises: [[4, 6 * inch], [0, 3 * inch]] } },
  college: { [HJ]: { nth: 18, under: 100, raises: [[9, 50], [0, 30]] }, [PV]: { nth: 18, under: 300, raises: [[7, 150], [4, 100], [0, 50]] } },
  pro: { [HJ]: { nth: 10, under: 100, raises: [[8, 40], [4, 30], [0, 20]] }, [PV]: { nth: 10, under: 300, raises: [[8, 150], [4, 100], [0, 50]] } },
};
/** @type {Record<'hs'|'m', Record<number, number>>} */
const STEP = { hs: { [HJ]: 2 * inch, [PV]: 6 * inch }, m: { [HJ]: 10, [PV]: 50 } };
/**
 * The first height, mm, for a field with these entries. It is on an even inch, a half foot (a vault), a centimeter or 5 cm.
 * @param {number} ev HJ or PV @param {Where} w @param {number[]} entries the marks they come with, mm
 */
export function firstHeight(ev, w, entries) {
  const t = tierOf(w.tier), b = BARS[t][ev], xs = entries.filter((x) => x > 0).sort((a, c) => c - a);
  const at = (xs[Math.min(b.nth, xs.length) - 1] ?? (ev === HJ ? 1500 : 2500)) - b.under;
  const step = STEP[t === 'hs' ? 'hs' : 'm'][ev];
  return Math.ceil(Math.max(step, Math.floor(at / step + 1e-6) * step) - 1e-6);
}
/** The next height, mm, with so many still in. @param {number} ev @param {Where} w @param {number} h @param {number} left */
export function nextHeight(ev, w, h, left) {
  const t = tierOf(w.tier), up = (BARS[t][ev].raises.find(([n]) => left >= n) ?? [0, 25.4])[1];
  return t === 'hs' ? Math.ceil((Math.floor(h / inch + 1e-6) + Math.round(up / inch)) * inch - 1e-6) : h + up;
}
/** In a multi: 3 cm and 10 cm all through (World Athletics TR39, NCAA). @param {number} ev */
export const multiRaise = (ev) => (ev === HJ ? 30 : 100);

// --- all of it, for one event -----------------------------------------------------------------------
/** @param {string} t @returns {'hs'|'college'|'pro'} */
const tierOf = (t) => (t === 'hs' || t === 'college' ? t : 'pro');
const BOOK = { hs: 'hs', college: 'ncaa', pro: 'wa' };
/**
 * An event's rules at a level; null where it isn't held.
 * @param {number|string} ev @param {Where} w @returns {EventRules | null}
 */
export function rulesOf(ev, w) {
  if (!isHeld(ev, w)) return null;
  return partRules(ev, w, programSource(w));
}
// how many are in a championship: the NCAA's 24 and 16; USATF's "32-3" (32 in three rounds), "24-2", "16-1", and 20 in the 400 indoors
const FIELD = { hs: [16, 16], college: [24, 16], pro: [16, 12] };
const MULTI_FIELD = { hs: [12, 12], college: [24, 16], pro: [16, 12] };
/** The best how many get three more tries: nine in high schools (seven in Louisiana, all in Nevada) and the NCAA, eight for World Athletics. @param {'hs'|'college'|'pro'} t @param {string|null|undefined} state */
function finalistsOf(t, state) {
  if (t === 'pro') return 8;
  if (t === 'hs' && state === 'LA') return 7;
  return t === 'hs' && state === 'NV' ? 99 : 9;
}
/** @param {EventRules} r @param {number} n @param {'hs'|'college'|'pro'} t @param {boolean} indoor */
function runRules(r, n, t, indoor) {
  const short = n <= H110;
  // a state meet: heats and a final up to the high hurdles, sections against the clock in the longer ones
  if (t === 'hs') r.rounds = short ? 2 : 1;
  else r.rounds = t === 'pro' && short && !indoor ? 3 : 2;
  if (t !== 'pro') return;
  r.field = short && !indoor ? 32 : 24;
  if (indoor && n === 400) r.field = 20;
}
/** The same for a part of a multi, which its level may not hold by itself. @param {number|string} ev @param {Where} w @param {string | null} [from] @returns {EventRules} */
export function partRules(ev, w, from = null) {
  const t = tierOf(w.tier), s = w.sex === 'F' ? 'F' : 'M', k = kindOf(ev), n = Number(ev), indoor = !!w.indoor, at = indoor ? 1 : 0;
  // lanes: 8 in the state finals read, 9 in an NCAA outdoor final, 8 indoors and in a US final
  /** @type {EventRules} */
  const r = { ev, lanes: t === 'college' && !indoor ? 9 : 8, rounds: 1, field: FIELD[t][at], src: [...(from ? [from] : []), BOOK[t]] };
  if (k === 'hurdles') r.hurdles = hurdlesOf(n, t, s) ?? undefined;
  if (k === 'hurdles' || k === 'sprint') runRules(r, n, t, indoor);
  if (k === 'throw') r.grams = GRAMS[t][s][n];
  if (k === 'throw' || k === 'jump') Object.assign(r, { tries: 3, finalTries: 3, finalists: finalistsOf(t, w.state) });
  if (k === 'height') Object.assign(r, { tries: 3, bar: BARS[t][n] });
  if (k === 'multi') {
    r.parts = n === PENO ? pentathlon(w.state, s === 'F') : PARTS[n];
    r.field = MULTI_FIELD[t][at];
    r.src.push('tables');
  }
  return r;
}
