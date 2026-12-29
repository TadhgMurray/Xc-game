// The indoor venues: 200 m ovals under a roof, for the winter season and quick races.
// They join TRACKS (see courses.js) with `indoor: true` and an `oval` (see oval.js): the
// straight length, six lanes and the bank angle. `alt` is the venue's height above sea
// level in meters; distance races at altitude are slower (see sim/race.js).
//
// What is checked and what is assumed (see docs/track.md):
//   The Armory: a banked six-lane 200 m Mondo track on the third floor of the Fort
//     Washington Avenue Armory on 168th Street; the Millrose Games moved here in 2012;
//     renamed the Nike Track & Field Center at the Armory in 2023; Nike Indoor Nationals.
//   BU Track & Tennis Center: a banked six-lane 200 m track, opened in 2002; 52 men broke
//     four minutes for the mile there in one day in February 2023; Grant Fisher's 12:44.09
//     indoor 5000 world record (David Hemery Valentine Invitational, 2025).
//   Randal Tyson Track Center: Arkansas's banked 200 m track, opened in 2000, host of the
//     NCAA Indoor Championships more than a dozen times, 2026 included. Six lanes assumed.
//   Albuquerque Convention Center: a portable banked six-lane 200 m track with 12-degree
//     banking and 21 m bends (the city's release for the 2021 track); the US Indoor
//     Championships ten times between 2010 and 2024; the 2023 NCAA Indoor Championships,
//     the first NCAA meet at altitude. About 1,510 m up (downtown Albuquerque).
//   The TRACK at New Balance: a hydraulically banked 200 m track in Brighton, Boston; New
//     Balance Nationals Indoor and the 2024 NCAA Indoor Championships.
// Bank angles other than Albuquerque's are World Athletics' standard 10 degrees; lane widths
// are 36 inches (0.915 m) except Albuquerque's 42 inches. Colors and halls are from photographs for
// BU (its own, February 2023), the Armory (its blue track of 2024), Randal Tyson (red and gray lanes) and New Balance; Albuquerque's are not claimed.

import { ovalOf, ovalSections, ovalMapPts } from './oval.js';
import { MILE, TWO_MILE } from './events.js';

export { MILE, TWO_MILE };

/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../sim/types.js').Stand} Stand */
/** @typedef {import('../sim/types.js').Theme} Theme */

// lap meters, turn one 0-64.6, back straight 64.6-100, turn two 100-164.6, home 164.6-200
/** @type {Stand[]} */
const SEAT = [[164.6, 200, 13, 8, 'arena'], [0, 64.6, 8, 6, 'arena'], [64.6, 100, 13, 8, 'arena'],
    [100, 164.6, 8, 6, 'arena']];
/** @param {Partial<Theme>} o @returns {Theme} */
const ARENA = (o) => ({
  sky: ['#20242b', '#7d7a72'], sun: [0.5, 0.12, '#fff6e0'], backdrop: 'citysmall', back: '#5d5f62', trees: 'poplar',
  grass: '#4f6a8c', rough: '#3a3e45', dirt: '#6d5846', crowd: 2, ...o,
});

/** a college's hall: a plain light shed @type {Theme['hall']} */
const FIELDHOUSE = { roof: ['#8b8f92', '#b9bcbc'], wall: ['#c9c9c4', '#c1c1bb'], truss: '#dcdedd', banners: ['#33506e', '#e9e7e2'], windows: [[0.6, 0.78, '#d6e2e8']] };
/**
 * An indoor venue: its oval sets its sections, map, flat elevation and where its stands fall.
 * @param {Omit<Course, 'track'|'indoor'|'lap'|'mud'|'temp'|'weather'|'features'|'landmarks'|'s'|'map'|'elev'>} c
 * @returns {Course}
 */
function venue(c) {
  const course = /** @type {Course} */ ({
    country: 'USA', track: true, indoor: true, lap: 200, mud: 0, temp: 20, weather: 'indoors',
    features: [], landmarks: [], ...c, s: [], map: [], elev: [[0, c.alt ?? 0], [200, c.alt ?? 0]],
  });
  const g = ovalOf(course);
  course.s = ovalSections(g); course.map = ovalMapPts(g.str, g.R);
  // the stands follow the venue's own straights and bends
  /** @type {Record<number, number>} */
  const at = { 0: 0, 64.6: +g.bend.toFixed(1), 100: +(g.bend + g.str).toFixed(1),
      164.6: +(2 * g.bend + g.str).toFixed(1), 200: 200 };
  course.stands = (c.stands ?? []).map(([p0, p1, ...r]) => [at[p0] ?? p0, at[p1] ?? p1, ...r]);
  return course;
}

export const INDOOR_TRACKS = [
  venue({
    id: 'armory', name: 'The Armory', place: 'Washington Heights, New York', region: 'Northeast', surface: '#2f5c9e',
    blurb: 'A banked oval on the third floor, the crowd on the rail. Home of Millrose.',
    meets: 'Millrose Games · Nike Indoor Nationals · New York high school meets',
    alt: 40, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: SEAT,
    theme: ARENA({ grass: '#3668a6', roof: 'barrel', crowd: 2.2, board: 132, sprint: 8, sprintCol: '#c4553a', mat: '#1f4f9e', floor: 34, rail: 60,
      hall: { roof: ['#b9b3a4', '#ddd8ca'], wall: ['#d9d3c4', '#d2ccbc'], truss: '#b8402c', banners: ['#1d4fa0', '#eceae4', '#1d4fa0'], windows: [[0.66, 0.9, '#dfeaf0']], strut: '#b8412c' } }),
  }),
  venue({
    id: 'bu', name: 'BU Track & Tennis Center', place: 'Boston, Massachusetts', region: 'Northeast', surface: '#a04a42',
    blurb: 'Maybe the fastest indoor track anywhere. 52 sub-4 miles in one day in 2023.',
    meets: 'David Hemery Valentine Invitational · Terrier DMR Challenge',
    alt: 10, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 },
    stands: [[100, 164.6, 11, 7, 'arena'], [164.6, 200, 13, 8, 'arena']],
    theme: ARENA({ grass: '#3f7a56', roof: 'flat', crowd: 1.9, board: 82, sprint: 8, mat: '#c8202c', sprintCol: '#3f7a56', floor: 90, rail: 150, packed: true,
      hall: { roof: ['#84888c', '#b3b7b9'], wall: ['#c3c7c8', '#bcc0c2'], truss: '#dfe2e3', banners: ['#b81d2a', '#e9e7e2', '#b81d2a', '#b81d2a', '#e9e7e2'], windows: [[0.62, 0.9, '#e6edf0', true], [0.06, 0.2, '#9cbccf']], row: '#c01f2e', frame: '#eceeef', net: '#e2dfd5', duct: '#8b888e' } }),
  }),
  venue({
    id: 'tyson', name: 'Randal Tyson Track Center', place: 'Fayetteville, Arkansas', region: 'South Central',
    surface: '#a8323a',
    blurb: 'Arkansas\'s banked oval, where NCAA Indoors has been held again and again.',
    meets: 'NCAA Indoor Championships · Tyson Invitational',
    alt: 380, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: SEAT,
    theme: ARENA({ grass: '#a19e99', roof: 'flat', crowd: 2.2, board: 132, sprint: 8, sprintCol: '#b04a44', lanes2: '#aaa59f', mat: '#b8202a', floor: 40, rail: 50,
      hall: { roof: ['#aaa595', '#d8d2c2'], wall: ['#d6d0c0', '#cec8b8'], truss: '#ece8dc', banners: ['#9d2235', '#e9e4d8'] } }),
  }),
  venue({
    id: 'abq', name: 'Albuquerque Convention Center', place: 'Albuquerque, New Mexico', region: 'Mountain',
    surface: '#3e5fa8',
    blurb: 'A portable oval at 1,500 m. Thin air costs a second a lap.',
    meets: 'US Indoor Championships · 2023 NCAA Indoor Championships',
    alt: 1510, oval: { str: 34.027, lanes: 6, laneW: 1.067, bank: 12 },
    stands: [[164.6, 200, 12, 8, 'arena'], [64.6, 100, 12, 8, 'arena']],
    theme: ARENA({ grass: '#7a7466', rough: '#45433f', roof: 'flat', crowd: 1.6, board: 132, sprint: 8, floor: 30, rail: 40,
      hall: { roof: ['#26282c', '#3a3d42'], wall: ['#2b2d32', '#303338'], truss: '#6a6f77', banners: ['#1f3a68', '#c8102e', '#e9e7e2'] } }),
  }),
  venue({
    id: 'tracknb', name: 'The TRACK at New Balance', place: 'Brighton, Boston, Massachusetts', region: 'Northeast',
    surface: '#b0342f',
    blurb: 'A hydraulic banked track with high school nationals every March.',
    meets: 'New Balance Nationals Indoor · New Balance Indoor Grand Prix · 2024 NCAA Indoor Championships',
    alt: 10, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: SEAT,
    theme: ARENA({ grass: '#9ba1a4', roof: 'flat', crowd: 2, board: 132, sprint: 8, sprintCol: '#b0342f', mat: '#2a2c30', floor: 34, rail: 50,
      hall: { roof: ['#b3b2ac', '#dcdad2'], wall: ['#d5d5d0', '#cdcdc8'], truss: '#efeee8', banners: ['#b3272d', '#e9e7e2', '#33363b'], windows: [[0.05, 0.82, '#a9bcc4']], net: '#24262a', strut: '#b3272d' } }),
  }),
];

/**
 * A local winter venue: a college fieldhouse or a high school's indoor track. Most are flat,
 * unbanked 200 m ovals, which are slower than a banked one; championship venues are banked.
 * @param {Course} base @param {{ name?: string, place?: string, banked?: boolean }} o @returns {Course}
 */
export function localIndoor(base, { name, place, banked = false } = {}) {
  const b = /** @type {import('../sim/types.js').OvalSpec} */ (base.oval);
  const oval = { ...b, bank: banked ? b.bank : 0, laneW: 0.915, str: 35.368 };
  /** @type {Course} */
  const c = {
    ...base, name: name ?? base.name, place: place ?? base.place, blurb: '', meets: '', oval, local: true,
    theme: { ...base.theme, crowd: Math.min(0.9, base.theme.crowd), roof: 'flat', lanes2: undefined, sprintCol: undefined, floor: 24, rail: 24, hall: FIELDHOUSE },
  };
  const g = ovalOf(c);
  c.s = ovalSections(g); c.map = ovalMapPts(g.str, g.R);
  const b3 = +(2 * g.bend + g.str).toFixed(1);
  c.stands = [banked ? [b3, c.lap, 8, 6, 'arena'] : [b3, c.lap, 5, 3, 'bleach']];
  return c;
}

// Indoor events by level, for the career's winter season (what you can pick; each meet's
// `offer` list maps them onto what it actually holds, see game/indoor.js). High schoolers
// pick the 800, the 1000, the mile (run as a 1600 where a meet holds that instead) and the
// two mile (or 3200); colleges the 800, mile, 3000 and 5000; the professional circuit the
// mile (a 1500 at the US championships) and the 3000. The 1000 m is an indoor event: five
// laps of a 200 m oval from a waterfall start.
export const INDOOR_EVENTS = { hs: [800, 1000, MILE, TWO_MILE], college: [800, MILE, 3000, 5000], pro: [MILE, 3000] };
// what quick race offers on an indoor track
export const INDOOR_QUICK = { hs: [800, 1000, 1600, MILE, 3200, TWO_MILE], college: [800, 1000, MILE, 3000, 5000],
    pro: [800, 1000, 1500, MILE, 3000, 5000] };
