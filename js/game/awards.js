// Season honors, worked out from c.history at the end of each part of a season (so a save from
// before honors has them all), and the performance of the season by rating. The rules are the
// game's, modeled on the usual ones; see RULES. Diamond League: points for the top 8 at each
// meeting, and the title for winning the final in Zürich.

import { ordinal } from '../util.js';
import { eventName } from '../data/courses.js';

/** @typedef {import('./f2types.js').HistoryEntry} HistoryEntry */
/** @typedef {import('./f2types.js').Tier} Tier */
/** @typedef {'xc' | 'indoor' | 'outdoor'} Part */
/** @typedef {'league' | 'state' | 'aa' | 'team' | 'dl'} HonorKind */
/**
 * @typedef {{ s: number, part: Part, tier: Tier, label: string, kind: HonorKind, meet: string | null,
 *   place: number | null, ev: number | string | null, pts?: number }} Honor
 */
/** @typedef {{ history?: HistoryEntry[] }} HonoredCareer */

/** @param {HistoryEntry} h @returns {Part} */
export const partOf = (h) => {
  if (!h.track) return 'xc';
  return h.indoor ? 'indoor' : 'outdoor';
};
/** @type {Record<Part, string>} */
export const PART_NAME = { xc: 'Cross country', indoor: 'Indoor track', outdoor: 'Outdoor track' };

const DL = ['tpre', 'tbislett', 'tnyc', 'tmonaco', 'tzurich'];
/** @type {[Tier, string[], number, number, string, HonorKind][]} tier, meet keys, places from–to, honor */
export const RULES = [
  ['hs', ['conf'], 1, 7, 'All-League, first team', 'league'],
  ['hs', ['conf'], 8, 14, 'All-League, second team', 'league'],
  ['hs', ['tconf', 'iconf'], 1, 3, 'All-League', 'league'],
  ['hs', ['state'], 1, 15, 'All-State', 'state'],
  ['hs', ['tstate', 'istate'], 1, 6, 'All-State', 'state'],
  ['hs', ['nationals'], 1, 21, 'All-American', 'aa'], // (Nike Cross Nationals: first 21)
  ['hs', ['brooks'], 1, 5, 'All-American, first team', 'aa'], // (Brooks XC Championships: first 15, in three teams)
  ['hs', ['brooks'], 6, 10, 'All-American, second team', 'aa'],
  ['hs', ['brooks'], 11, 15, 'All-American, third team', 'aa'],
  ['hs', ['tnats', 'inbni'], 1, 6, 'All-American', 'aa'],
  ['college', ['conf'], 1, 7, 'All-Conference, first team', 'league'],
  ['college', ['conf'], 8, 14, 'All-Conference, second team', 'league'],
  ['college', ['tconf', 'iconf'], 1, 3, 'All-Conference', 'league'],
  ['college', ['regional'], 1, 25, 'All-Region', 'state'],
  ['college', ['nationals'], 1, 40, 'NCAA All-American', 'aa'],
  ['college', ['tncaa', 'incaa'], 1, 8, 'NCAA All-American, first team', 'aa'],
  ['college', ['tncaa', 'incaa'], 9, 16, 'NCAA All-American, second team', 'aa'],
  ['pro', ['trials'], 1, 6, 'US team for the World Cross Country Championships', 'team'],
  ['pro', ['tusa'], 1, 3, 'US team', 'team'],
  ['pro', ['iusa'], 1, 2, 'US team for the World Indoors', 'team'],
  ['pro', ['worlds'], 1, 3, 'World Cross Country medal', 'aa'],
  ['pro', DL, 1, 3, 'Diamond League podium', 'dl'],
  ['pro', ['tzurich'], 1, 1, 'Diamond League champion', 'aa'],
];
const MEDAL = ['gold', 'silver', 'bronze'];
/** The junior colleges' national (or state) meets: how many are All-Americans at each. @type {Record<string, number>} */
const JUCO_AA = { 'NJCAA Division I': 15, 'NJCAA Division II': 25, 'NJCAA Division III': 15, CCCAA: 14, NWAC: 7 };
/** The junior colleges' association or division a meet is of, or none. @param {string | null | undefined} meet */
const jucoOf = (meet) => /^(NJCAA Division I{1,3}|CCCAA|NWAC)(?= )(?! (North|South) )/.exec(meet ?? '')?.[1] ?? null;
// a Division II, III or NAIA championship's honors carry its name
/** @param {string} label @param {string | null | undefined} meet */
const divLabel = (label, meet) => {
  if (!label.startsWith('NCAA')) return label;
  if (/^NAIA/.test(meet ?? '')) return label.replace('NCAA', 'NAIA');
  const jc = jucoOf(meet);
  if (jc) return label.replace('NCAA', jc === 'CCCAA' ? 'California' : jc.split(' ')[0]);
  const m = /^NCAA (Division III?)\b/.exec(meet ?? '');
  return m ? label.replace('NCAA', `NCAA ${m[1]}`) : label;
};

/**
 * The honors a meet gives, by place: its rows of RULES, a division's own where it differs (the coaches' association's: Division III
 * names 35 All-Region, NAIA track the first eight only; the junior colleges': JUCO_AA, and a region's meet that stands for a conference's). @param {Tier} tier @param {string} key @param {string | null} [meet] its name
 * @returns {{ from: number, to: number, label: string, kind: HonorKind }[]}
 */
export function honorsAt(tier, key, meet) {
  const naia = /^NAIA/.test(meet ?? ''), d3 = /\bDivision III\b/.test(meet ?? ''), jc = jucoOf(meet), region = /^Region \d|California Regional$/.test(meet ?? '');
  return RULES.filter(([t, keys, from]) => t === tier && keys.includes(key) && !((naia || jc) && from === 9))
    .map(([, , from, to, label, kind]) => ({ from, to: jc && key === 'nationals' ? JUCO_AA[jc] : d3 && label === 'All-Region' ? 35 : to,
      label: divLabel(naia || jc ? label.replace(', first team', '') : region ? label.replace('Conference', 'Region') : label, meet), kind }));
}

/**
 * The honors for one part of one season.
 * @param {HonoredCareer} c
 * @param {number} s
 * @param {Part} part
 * @returns {Honor[]}
 */
export function partHonors(c, s, part) {
  const rows = (c.history ?? []).filter((h) => h.s === s && h.place && partOf(h) === part);
  /** @type {Honor[]} */
  const out = [];
  for (const h of rows) {
    const place = h.cp ?? h.place ?? 0; // (among the conference's own, where guests ran)
    for (const { from, to, label, kind } of honorsAt(h.tier, h.key, h.meet)) {
      if (place < from || place > to) continue;
      if (place > 15 && h.meet === 'National championship') continue; // (the high school final of older saves: first 15)
      const medal = h.key === 'worlds' ? `${MEDAL[place - 1]} ` : '';
      out.push({ s, part, tier: h.tier, label: label.replace(/medal$/, `${medal}medal`), kind, meet: h.meet, place,
        ev: h.track ? h.event : null });
    }
  }
  const dl = rows.filter((h) => h.tier === 'pro' && DL.includes(h.key) && h.key !== 'tzurich');
  const pts = dl.reduce((n, h) => n + Math.max(0, 9 - (h.place ?? 9)), 0); // 8 for a win down to 1 for 8th
  const label = `Diamond League points: ${pts} from ${dl.length} meeting${dl.length > 1 ? 's' : ''}`;
  if (pts > 0) out.push({ s, part, tier: 'pro', label, kind: 'dl', meet: null, place: null, ev: null, pts });
  return out;
}

/**
 * The best-rated race of a part, and whether it beat every earlier season.
 * @param {HonoredCareer} c
 * @param {number} s
 * @param {Part} part
 */
export function performanceOf(c, s, part) {
  const all = c.history ?? [];
  const best = all.filter((h) => h.s === s && h.place && partOf(h) === part)
    .reduce((/** @type {HistoryEntry | null} */ b, h) => (h.rating && (!b?.rating || h.rating.pts > b.rating.pts)
      ? h : b), null);
  if (!best?.rating) return null;
  const before = all.filter((h) => h.s < s && h.place).reduce((m, h) => Math.max(m, h.rating?.pts ?? -1), -1);
  return { h: best, pts: best.rating.pts, careerBest: before >= 0 && best.rating.pts > before };
}

/**
 * Every honor of the career, newest first.
 * @param {HonoredCareer} c
 */
export function careerHonors(c) {
  const parts = new Set((c.history ?? []).filter((h) => h.place).map((h) => `${h.s}:${partOf(h)}`));
  return [...parts].flatMap((k) => {
    const [s, part] = k.split(':');
    return partHonors(c, +s, /** @type {Part} */ (part));
  }).sort((a, b) => b.s - a.s);
}

/**
 * "All-State, 1600 m (4th, State championship)"
 * @param {{ label: string, ev?: number | string | null, place?: number | null, meet?: string | null }} x
 */
export function honorText(x) {
  return `${x.label}${x.ev ? `, ${eventName(x.ev)}` : ''}${x.place ? ` (${ordinal(x.place)}, ${x.meet ?? ''})` : ''}`;
}
