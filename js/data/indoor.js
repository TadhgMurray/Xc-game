// The indoor venues: 200 m ovals under a roof, for the winter season and quick races.
// They join TRACKS (see courses.js) with `indoor: true` and an `oval` (see oval.js): the
// straight length, six lanes and the bank angle. `alt` is the venue's height above sea
// level in metres; distance races at altitude are slower (see sim/race.js).
//
// What is checked and what is assumed (see the README):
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
// are 36 inches (0.915 m) except Albuquerque's 42 inches. Track colours are not claimed.

import { ovalOf, ovalSections, ovalMapPts } from './oval.js';

// lap metres, turn one 0-64.6, back straight 64.6-100, turn two 100-164.6, home 164.6-200
const SEAT = (kind = 'arena') => [[164.6, 200, 13, 8, kind], [0, 64.6, 8, 6, kind], [64.6, 100, 13, 8, kind], [100, 164.6, 8, 6, kind]];
const ARENA = (o) => ({
  sky: ['#20242b', '#7d7a72'], sun: [0.5, 0.12, '#fff6e0'], backdrop: 'citysmall', back: '#5d5f62', trees: 'poplar',
  grass: '#4f6a8c', rough: '#3a3e45', dirt: '#6d5846', crowd: 2, ...o,
});
const common = { country: 'USA', track: true, indoor: true, lap: 200, mud: 0, temp: 20, weather: 'indoors', features: [], landmarks: [] };

export const INDOOR_TRACKS = [
  {
    ...common, id: 'armory', name: 'The Armory', place: 'Washington Heights, New York', region: 'Northeast', surface: '#2f5c9e',
    blurb: 'The old Fort Washington Avenue Armory on 168th Street, with a banked 200 m oval on its third floor and the crowd right on the rail. The Millrose Games have run here since 2012, and so does most of New York\'s high school winter.',
    meets: 'Millrose Games · Nike Indoor Nationals · New York high school meets',
    alt: 40, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: SEAT(),
    theme: ARENA({ grass: '#666a71', roof: 'barrel', crowd: 2.2, board: 132 }),
  },
  {
    ...common, id: 'bu', name: 'BU Track & Tennis Center', place: 'Boston, Massachusetts', region: 'Northeast', surface: '#b23a33',
    blurb: 'Boston University\'s banked six-lane 200 m track, opened in 2002 and reckoned by many the fastest indoor track in the world. On one February day in 2023, 52 men broke four minutes for the mile here.',
    meets: 'David Hemery Valentine Invitational · Terrier DMR Challenge',
    alt: 10, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: [[164.6, 200, 8, 6, 'arena'], [64.6, 100, 6, 4, 'arena']],
    theme: ARENA({ grass: '#5b6d7e', roof: 'flat', crowd: 1.5, board: 82 }),
  },
  {
    ...common, id: 'tyson', name: 'Randal Tyson Track Center', place: 'Fayetteville, Arkansas', region: 'South Central', surface: '#a8323a',
    blurb: 'Arkansas\'s indoor arena, opened in 2000 around a banked 200 m oval. It has hosted the NCAA Indoor Championships more than a dozen times, 2026 among them, and the Tyson Invitational fills it with college distance runners chasing qualifying marks.',
    meets: 'NCAA Indoor Championships · Tyson Invitational',
    alt: 380, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: SEAT(),
    theme: ARENA({ grass: '#6b5c55', roof: 'barrel', crowd: 2.2, board: 132 }),
  },
  {
    ...common, id: 'abq', name: 'Albuquerque Convention Center', place: 'Albuquerque, New Mexico', region: 'Mountain', surface: '#3e5fa8',
    blurb: 'A portable banked oval laid out in the convention hall every winter, 1,500 m above sea level. The US Indoor Championships came here ten times between 2010 and 2024, and the 2023 NCAA meet was the first at altitude. The thin air costs distance runners a second or two a lap.',
    meets: 'US Indoor Championships · 2023 NCAA Indoor Championships',
    alt: 1510, oval: { str: 34.027, lanes: 6, laneW: 1.067, bank: 12 }, stands: [[164.6, 200, 12, 8, 'arena'], [64.6, 100, 12, 8, 'arena']],
    theme: ARENA({ grass: '#7a7466', rough: '#45433f', roof: 'flat', crowd: 1.6, board: 132 }),
  },
  {
    ...common, id: 'tracknb', name: 'The TRACK at New Balance', place: 'Brighton, Boston, Massachusetts', region: 'Northeast', surface: '#b8402f',
    blurb: 'New Balance\'s arena beside its Boston headquarters, with a hydraulically banked 200 m track. New Balance Nationals Indoor, the national high school meet, runs here every March, and the 2024 NCAA Indoor Championships came here too.',
    meets: 'New Balance Nationals Indoor · New Balance Indoor Grand Prix · 2024 NCAA Indoor Championships',
    alt: 10, oval: { str: 35.368, lanes: 6, laneW: 0.915, bank: 10 }, stands: SEAT(),
    theme: ARENA({ grass: '#5e6670', roof: 'barrel', crowd: 2, board: 132 }),
  },
];
// elevation and sections follow from the oval (see courses.js for how they're used)
for (const c of INDOOR_TRACKS) {
  const g = ovalOf(c);
  c.s = ovalSections(g); c.map = ovalMapPts(g.str, g.R); c.elev = [[0, c.alt || 0], [c.lap, c.alt || 0]];
  // the stands follow the venue's own straights and bends
  const b = +g.bend.toFixed(1), b2 = +(g.bend + g.str).toFixed(1), b3 = +(2 * g.bend + g.str).toFixed(1);
  c.stands = c.stands.map(([p0, p1, ...r]) => [{ 0: 0, 64.6: b, 100: b2, 164.6: b3, 200: c.lap }[p0] ?? p0, { 0: 0, 64.6: b, 100: b2, 164.6: b3, 200: c.lap }[p1] ?? p1, ...r]);
}

// A local winter venue: a college fieldhouse or a high school's indoor track. Most are flat,
// unbanked 200 m ovals, which are slower than a banked one; championship venues are banked.
export function localIndoor(base, { name, place, banked = false } = {}) {
  const oval = { ...base.oval, bank: banked ? base.oval.bank : 0, laneW: 0.915, str: 35.368 };
  const c = {
    ...base, id: base.id, name: name || base.name, place: place || base.place, blurb: '', meets: '', alt: base.alt, oval, local: true,
    stands: banked ? [[164.6, 200, 8, 6, 'arena']] : [[164.6, 200, 5, 3, 'bleach']],
    theme: { ...base.theme, crowd: Math.min(0.9, base.theme.crowd), roof: 'flat' },
  };
  const g = ovalOf(c);
  c.s = ovalSections(g); c.map = ovalMapPts(g.str, g.R);
  const b3 = +(2 * g.bend + g.str).toFixed(1);
  c.stands = c.stands.map(([, , ...r]) => [b3, c.lap, ...r]);
  return c;
}

// Indoor events by level, for the career's winter season (what you can pick; each meet's
// `offer` list maps them onto what it actually holds, see game/indoor.js). High schoolers
// pick the 800, the 1000, the mile (run as a 1600 where a meet holds that instead) and the
// two mile (or 3200); colleges the 800, mile, 3000 and 5000; the professional circuit the
// mile (a 1500 at the US championships) and the 3000. The 1000 m is an indoor event: five
// laps of a 200 m oval from a waterfall start.
export const MILE = 1609, TWO_MILE = 3219;
export const INDOOR_EVENTS = { hs: [800, 1000, MILE, TWO_MILE], college: [800, MILE, 3000, 5000], pro: [MILE, 3000] };
// what quick race offers on an indoor track
export const INDOOR_QUICK = { hs: [800, 1000, 1600, MILE, 3200, TWO_MILE], college: [800, 1000, MILE, 3000, 5000], pro: [800, 1000, 1500, MILE, 3000, 5000] };
export const INDOOR_NAMES = { 1609: 'Mile', 3219: 'Two mile' };
export const isIndoorCourse = (c) => !!c?.indoor;
