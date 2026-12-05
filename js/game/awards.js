// Career mode: season honours. At the end of each part of a season (cross country, indoors,
// outdoors) your results at the championship meets earn honours, by the rules below, and the
// performance ratings pick your performance of the season. Everything is worked out from the
// results kept in c.history, so a save from before honours has them all on load.
//
// The rules are the game's, modelled on the usual ones (real leagues, states and conferences
// each have their own):
//   High school   All-League: top 7 (first team) and 8th–14th (second team) at the league
//                 (conference) cross country meet; top 3 in an event at the league track meet.
//                 All-State: top 15 at the state cross country meet; top 6 in an event at state.
//                 All-American: top 15 at cross country nationals; top 6 in an event at
//                 outdoor or indoor nationals.
//   College       All-Conference: top 7 (first team) and 8th–14th (second team) at the
//                 conference cross country meet; top 3 in an event at the conference track meet.
//                 All-Region: top 25 at the NCAA regional.
//                 All-American: top 40 at the NCAA cross country championships; top 8 (first
//                 team) and 9th–16th (second team) in an event at the NCAA indoor or outdoor
//                 championships.
//   Pros          National team: top 6 at the national cross country trials, top 3 at the US
//                 Championships, top 2 at the US Indoor Championships.
//                 World cross country medals: top 3.
//                 Diamond League: a podium at a meeting, points for the top 8 at each one
//                 (8 for a win down to 1 for 8th), and the title for winning the final in Zürich.

import { ordinal } from '../util.js';
import { eventName } from '../data/courses.js';

export const partOf = (h) => (h.track ? (h.indoor ? 'indoor' : 'outdoor') : 'xc');
export const PART_NAME = { xc: 'Cross country', indoor: 'Indoor track', outdoor: 'Outdoor track' };

// [tier, meet keys, from place, to place, honour, kind]
const RULES = [
  ['hs', ['conf'], 1, 7, 'All-League, first team', 'league'],
  ['hs', ['conf'], 8, 14, 'All-League, second team', 'league'],
  ['hs', ['tconf', 'iconf'], 1, 3, 'All-League', 'league'],
  ['hs', ['state'], 1, 15, 'All-State', 'state'],
  ['hs', ['tstate', 'istate'], 1, 6, 'All-State', 'state'],
  ['hs', ['nationals'], 1, 15, 'All-American', 'aa'],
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
  ['pro', ['tpre', 'tbislett', 'tnyc', 'tmonaco', 'tzurich'], 1, 3, 'Diamond League podium', 'dl'],
  ['pro', ['tzurich'], 1, 1, 'Diamond League champion', 'aa'],
];
export const DL_MEETS = ['tpre', 'tbislett', 'tnyc', 'tmonaco', 'tzurich'];
const DL_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];
const MEDAL = ['gold', 'silver', 'bronze'];

// The honours for one part of one season: [{ s, part, tier, label, kind, meet, place, ev }]
export function partHonours(c, s, part) {
  const rows = (c?.history || []).filter((h) => h && h.s === s && h.place && partOf(h) === part);
  const out = [];
  for (const h of rows) {
    for (const [tier, keys, from, to, label, kind] of RULES) {
      if (h.tier !== tier || !keys.includes(h.key) || h.place < from || h.place > to) continue;
      const medal = h.key === 'worlds' ? ` (${MEDAL[h.place - 1]})` : '';
      out.push({ s, part, tier, label: label + medal, kind, meet: h.meet, place: h.place, ev: h.track ? h.event : null });
    }
  }
  // Diamond League points across the season's meetings
  const dl = rows.filter((h) => h.tier === 'pro' && DL_MEETS.includes(h.key) && h.key !== 'tzurich');
  const pts = dl.reduce((n, h) => n + (DL_POINTS[h.place - 1] || 0), 0);
  if (pts > 0) out.push({ s, part, tier: 'pro', label: `Diamond League points: ${pts} from ${dl.length} meeting${dl.length > 1 ? 's' : ''}`, kind: 'dl', meet: null, place: null, ev: null, pts });
  return out;
}

// The best-rated race of a part: { h, pts } or null
export function performanceOf(c, s, part) {
  const rated = (c?.history || []).filter((h) => h && h.s === s && h.place && h.rating && h.rating.pts != null && partOf(h) === part);
  const best = rated.sort((a, b) => b.rating.pts - a.rating.pts)[0];
  if (!best) return null;
  const before = (c.history || []).filter((h) => h && h.s < s && h.place && h.rating).reduce((m, h) => Math.max(m, h.rating.pts), -1);
  return { h: best, pts: best.rating.pts, careerBest: before >= 0 && best.rating.pts > before };
}

// Every honour of the career, newest first.
export function careerHonours(c) {
  const seen = new Set(), out = [];
  for (const h of c?.history || []) {
    if (!h || !h.place) continue;
    const k = `${h.s}:${partOf(h)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(...partHonours(c, h.s, partOf(h)));
  }
  return out.sort((a, b) => b.s - a.s);
}

// "All-State, 1600 m (4th, State championship)"
export function honourText(x) {
  return `${x.label}${x.ev ? `, ${eventName(x.ev)}` : ''}${x.place ? ` (${ordinal(x.place)}, ${x.meet})` : ''}`;
}
