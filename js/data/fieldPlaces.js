// Where the pits, runways, mats, rings and cages are at the outdoor stadiums, read off open aerial photos, for drawing later.
//
// Meters, on each stadium's real track: 0, 0 is the middle of the infield; x grows the way the home straight is run, so the finish is at
// its right end; y grows toward the home straight. str and R are the real straight and the inside radius, which aren't the same everywhere
// (Franklin Field and Arcadia are the odd ones). onOval() moves a place onto the oval the game draws.
//
// Good to about half a meter where the photo is sharp and a meter and a half where it isn't (`cm`: how much ground one of its dots covers).
// sure: false is a place that is there, but what it is for, or which way it is used, is a reading and not plain in the photo. `not` says
// what couldn't be seen. Mats and cages are moved about, so theirs is where they stood that day.

import { OUTDOOR_OVAL } from './oval.js';

/** @typedef {[number, number]} P */
/**
 * k: 'long' (long and triple jump), 'vault', 'high', 'shot', 'cage' (discus and hammer), 'jav'
 * run: a runway, from its start to where the jump or throw is made; pit, mat: middle, then how far across in x and in y;
 * ring: the middle of a throwing circle; to: which way it is thrown, degrees, 0 along x and 90 toward the home straight
 * @typedef {{ k: 'long'|'vault'|'high'|'shot'|'cage'|'jav', run?: [P, P], pit?: [number, number, number, number], mat?: [number, number, number, number],
 *   ring?: P, to?: number, sure?: false }} Place
 */
/** @typedef {{ str: number, R: number, photo: string, cm: number, not: string, list: Place[] }} Places */

const NAIP = 'USDA National Agriculture Imagery Program';

/** @type {Record<string, Places>} */
export const FIELD_PLACES = {
  hayward: {
    str: 84.39, R: 36.5, photo: 'Oregon Statewide Imagery Program, 2024', cm: 15, not: '',
    list: [
      { k: 'long', run: [[41, 26.7], [-22.6, 26.7]], pit: [-28.9, 26.6, 10.6, 3.4] }, { k: 'long', run: [[-22.6, 26.7], [41, 26.7]], pit: [46.8, 26.6, 10.6, 3.4] },
      { k: 'long', run: [[28, 31.9], [-36.5, 31.9]], pit: [-42, 31.8, 10.6, 3.4] }, { k: 'long', run: [[-36.5, 31.9], [28, 31.9]], pit: [33.6, 31.9, 10.6, 3.4] },
      { k: 'vault', run: [[-60.5, -22.6], [-15, -22.6]], mat: [-9.8, -22.6, 14, 7.4] }, { k: 'vault', run: [[51, -22.4], [-3, -22.5]], mat: [-9.8, -22.6, 14, 7.4] },
      { k: 'vault', run: [[-48, -29], [3, -29]], mat: [8.8, -29, 14, 7.2] }, { k: 'vault', run: [[59.6, -29], [15, -29]], mat: [8.8, -29, 14, 7.2] },
      { k: 'high', mat: [69.4, -10.9, 4, 8] }, { k: 'high', mat: [67.8, 13.5, 4, 8] },
      { k: 'shot', ring: [42, -10.4], to: 180 }, { k: 'shot', ring: [41.8, 14.5], to: 180 },
      { k: 'cage', ring: [10.5, -14], to: 161 }, { k: 'jav', run: [[73, 2], [32, 2]], to: 180 },
    ],
  },
  drake: {
    str: 84.39, R: 36.5, photo: `${NAIP}, 2023`, cm: 30, not: 'No vault or high jump mats were out. The pits had their covers on.',
    list: [
      { k: 'long', run: [[-64, 26], [-64, -17.5]], pit: [-64, -22, 2.8, 8.8] }, { k: 'long', run: [[-60, 25], [-60, -21]], pit: [-60, -25.6, 2.8, 8.8] },
      { k: 'long', run: [[20, 34], [-32.5, 34]], pit: [-37.4, 34, 8.6, 2.9] }, { k: 'long', run: [[-22, 34], [29.5, 34]], pit: [34.3, 34, 8.6, 2.9] },
      { k: 'vault', run: [[-55, -32.6], [45, -32.6]], sure: false },
      { k: 'cage', ring: [-109.4, 41.3], to: 219 }, { k: 'shot', ring: [-104.4, 29.4], to: 180, sure: false }, { k: 'jav', run: [[-102, -18], [-115, -16.5]], to: 180, sure: false },
    ],
  },
  hilmer: {
    str: 84.39, R: 36.5, photo: `${NAIP}, 2024`, cm: 60, not: 'Three more small circles at the corners of the infield, with lines from them, couldn\'t be told apart.',
    list: [
      { k: 'long', run: [[33, -33], [-28, -33]], pit: [-33.3, -33, 10.5, 3.8] }, { k: 'long', run: [[50, -28.3], [-11.5, -28.3]], pit: [-17, -28.3, 10.5, 3.8] },
      { k: 'vault', run: [[2, 30], [-45, 30]], mat: [-50.4, 29.9, 10, 7.3] }, { k: 'vault', run: [[60, 30], [12.5, 30]], mat: [7.4, 29.9, 10, 7.3] },
      { k: 'high', mat: [67.5, -14.9, 7.5, 4.6] }, { k: 'high', mat: [68.3, 15.8, 7.5, 4.6] },
      { k: 'cage', ring: [-64.9, 16], to: 0 }, { k: 'shot', ring: [100, -18.5], to: -11 },
      { k: 'jav', run: [[-91, 0.8], [-58, 0.8]], to: 0 }, { k: 'jav', run: [[91, 0.6], [57, 0.6]], to: 180 },
    ],
  },
  franklinfield: {
    str: 69.6, R: 38.2, photo: 'City of Philadelphia, 2025', cm: 15, not: 'No ring, cage or javelin runway is in the stadium: its throws are held elsewhere, and that place wasn\'t looked for. The second long jump runway\'s pit was covered.',
    list: [
      { k: 'vault', run: [[-39.5, 34.2], [-4.5, 34.2]], mat: [2.1, 34.3, 12.4, 6.5] }, { k: 'vault', run: [[43.5, 34.2], [8.5, 34.2]], mat: [2.1, 34.3, 12.4, 6.5] },
      { k: 'long', run: [[-40, -35.2], [25, -35.2]], pit: [29.3, -35.3, 8, 3] }, { k: 'long', run: [[-46, -32.4], [36, -32.4]], sure: false },
      { k: 'high', mat: [70.4, -0.2, 3.8, 7.3] },
    ],
  },
  myers: {
    str: 84.39, R: 36.5, photo: `${NAIP}, 2024`, cm: 60, not: 'Which of the white mats at the far end are for the high jump.',
    list: [
      { k: 'long', run: [[60, 51.2], [6.5, 51.2]], pit: [1.7, 51.2, 8.5, 3] }, { k: 'long', run: [[60, 55.4], [6.5, 55.4]], pit: [1.7, 55.4, 8.5, 3] },
      { k: 'long', run: [[8, 52], [67, 52]], pit: [71.5, 52, 8.5, 3] }, { k: 'long', run: [[8, 56.2], [67, 56.2]], pit: [71.5, 56.2, 8.5, 3] },
      { k: 'vault', run: [[-27, 52], [-72, 52]], mat: [-77.6, 52, 10, 7] },
      { k: 'high', mat: [-62, -14.9, 3.3, 9.5], sure: false }, { k: 'high', mat: [-63.5, 12.6, 3.3, 9.5], sure: false },
      { k: 'shot', ring: [-60, 24.9], to: 0 }, { k: 'shot', ring: [59.3, -24.9], to: 180 }, { k: 'shot', ring: [59, -12.4], to: 180 },
      { k: 'shot', ring: [58.6, 14.9], to: 180 }, { k: 'shot', ring: [58.3, 27.4], to: 180 },
      { k: 'cage', ring: [-77.6, 42.6], to: -30, sure: false },
      { k: 'jav', run: [[-78, -8], [-57, -8]], to: 0 }, { k: 'jav', run: [[78, 7], [57, 7]], to: 180 }, { k: 'jav', run: [[14, -99.7], [-11, -102.7]], to: 180, sure: false },
    ],
  },
  stanford: {
    str: 84.39, R: 36.5, photo: `${NAIP}, 2024`, cm: 60, not: '',
    list: [
      { k: 'long', run: [[27, 28], [-36, 28]], pit: [-41.6, 27.7, 10, 3.7] }, { k: 'long', run: [[-36, 28], [28, 28]], pit: [33.5, 27.8, 10, 3.7] },
      { k: 'long', run: [[23, 32.5], [-31, 32.5]], pit: [-36.6, 32.5, 10, 3.7] }, { k: 'long', run: [[-31, 32.5], [23.5, 32.5]], pit: [29, 32.3, 10, 3.7] },
      { k: 'vault', run: [[43, 30], [43, -17]], mat: [43, -22.8, 7.5, 10] }, { k: 'vault', run: [[26, -31], [-10, -31]], sure: false },
      { k: 'high', mat: [72, -9.3, 4.3, 8] }, { k: 'high', mat: [71.6, 9, 4.3, 8] },
      { k: 'cage', ring: [-54.5, -22.6], to: 20 }, { k: 'cage', ring: [-88.6, -35], to: 137 },
      { k: 'shot', ring: [-55.4, 21.1], to: -20 }, { k: 'shot', ring: [-82, 32.9], to: 200 },
      { k: 'jav', run: [[-91, 0.5], [-53, 0.5]], to: 0 }, { k: 'jav', run: [[78, 0.3], [41, 0.3]], to: 180 },
    ],
  },
  arcadia: {
    str: 97.5, R: 32.6, photo: `${NAIP}, 2024`, cm: 60, not: 'A black mat beside the first turn. No cage was up. The rings for the shot.',
    list: [
      { k: 'long', run: [[5, -30], [-38, -30]], pit: [-42.3, -29.8, 8, 3.5] }, { k: 'long', run: [[60, -29.7], [17.6, -29.7]], pit: [13.4, -29.5, 8, 3.5] },
      { k: 'vault', run: [[-68, -24], [-68, 13]], mat: [-67, 17.6, 8, 9], sure: false }, { k: 'high', mat: [77.4, 1.1, 6.5, 6.3], sure: false },
      { k: 'cage', ring: [95.2, -4.7], to: 20, sure: false },
    ],
  },
  icahn: {
    str: 76.5, R: 39.4, photo: 'New York State orthoimagery, 2024', cm: 15, not: 'The ring for the shot. Two concrete pads outside the first turn may be for throwing.',
    list: [
      { k: 'long', run: [[-2, -53.1], [-53, -52.4]], pit: [-58.6, -52.2, 11, 4] }, { k: 'long', run: [[-53, -52.4], [-2, -53.1]], pit: [4, -53.1, 11, 4] },
      { k: 'long', run: [[61, -53.8], [10, -53.2]], pit: [4, -53.1, 11, 4] }, { k: 'long', run: [[10, -53.2], [61, -53.8]], pit: [66.8, -53.9, 11, 4] },
      { k: 'vault', run: [[-62.9, -26], [-62.6, 16.5]], mat: [-62.4, 21.5, 7, 9.5] }, { k: 'vault', run: [[-53.6, -31], [-53.2, 24]], mat: [-53, 28.8, 7, 9.5] },
      { k: 'high', mat: [60, 11.4, 4, 7.5], sure: false },
      { k: 'cage', ring: [67.4, -17.1], to: 170 }, { k: 'jav', run: [[-91, -1.5], [-56, -1.5]], to: 0 }, { k: 'jav', run: [[95.5, -0.9], [59.5, -0.8]], to: 180 },
    ],
  },
  louis2: {
    str: 84.39, R: 36.5, photo: 'IGN BD ORTHO', cm: 20, not: 'The roofs hide both straights and most of the back turn, so the finish is taken to be on the northwest side. No cage was up.',
    list: [
      { k: 'long', run: [[-60, -20], [-60, 17]], pit: [-60, 20.8, 4, 7.5] }, { k: 'long', run: [[61, -20], [61, 16.6]], pit: [61, 20.4, 4.2, 7.3] },
      { k: 'vault', run: [[-64, 26], [-64, -19]], mat: [-64.1, -23.3, 6, 8.5] }, { k: 'high', mat: [-70.6, -1.2, 3, 6], sure: false },
      { k: 'shot', ring: [60.6, -24.2], to: 170 }, { k: 'shot', ring: [63.2, -24.6], to: 170 }, { k: 'jav', run: [[78, -3.3], [57, -3.3]], to: 180 },
    ],
  },
  letzigrund: {
    str: 78.1, R: 38.6, photo: 'swisstopo SWISSIMAGE', cm: 10, not: 'No mats or cage were out, and the back straight was in shadow. The pits.',
    list: [
      { k: 'long', run: [[-41, -37], [38, -37]], sure: false }, { k: 'vault', run: [[-65.7, 27], [-65.7, -27]], sure: false }, { k: 'vault', run: [[-58.6, 22], [-58.6, -22]], sure: false },
      { k: 'shot', ring: [-60, -25.7], to: 25 }, { k: 'jav', run: [[-91, -0.6], [-56, -0.6]], to: 0 }, { k: 'jav', run: [[91, -0.6], [56.5, -0.6]], to: 180 },
    ],
  },
};
/** The stadiums with none, and why. */
export const NOT_SEEN = {
  bislett: 'No open aerial photo of Oslo could be fetched.',
  armory: 'Indoors.', bu: 'Indoors.', tyson: 'Indoors.', abq: 'Indoors.', tracknb: 'Indoors.',
};

/** A place at a real stadium moved onto the oval the game draws, so that nothing inside the track ends up on it. @param {Places} s @param {P} p @returns {P} */
export function onOval(s, [x, y]) {
  const G = OUTDOOR_OVAL, half = s.str / 2, k = G.R / s.R, a = Math.abs(x);
  return [a <= half ? x * (G.str / s.str) : Math.sign(x) * (G.str / 2 + (a - half) * k), y * k];
}
