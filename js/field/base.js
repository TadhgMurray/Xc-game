// The jumps and throws as they are played: what each is called here, what is done in it, and the units a mark is said in. Who holds what, what
// anyone is worth and how a competition goes are the game's own (docs/events-plan.md).
import { DT, HJ, HT, JT, LJ, PV, SP, TJ, WT } from '../data/events.js';
import { feetText, markText } from '../data/marks.js';

/** @typedef {'long' | 'triple' | 'high' | 'vault' | 'shot' | 'discus' | 'hammer' | 'weight' | 'javelin'} FieldKey */
/** how: what to do, in a line; act: the button; noun: one go at it @type {Record<FieldKey, { ev: number, act: string, noun: string, how: string }>} */
export const PLAY = {
  long: { ev: LJ, act: 'Jump', noun: 'jump', how: 'Tap left and right to run. Press at the board and hold, and let go when the arc is green. Press again in the air to throw your legs out.' },
  triple: { ev: TJ, act: 'Jump', noun: 'jump', how: 'Tap left and right to run. Press at the board and as the hop lands. Press and hold as the step lands, and let go when the arc is green. Press again in the air for your legs.' },
  high: { ev: HJ, act: 'Jump', noun: 'jump', how: 'Tap left and right to run. Press on the mark and hold. Let go over the bar, to snap your legs clear.' },
  vault: { ev: PV, act: 'Vault', noun: 'vault', how: 'Tap left and right to run. Press on the mark to plant the pole, and hold. Let go at the top, to turn over the bar.' },
  shot: { ev: SP, act: 'Throw', noun: 'throw', how: 'Tap left and right to wind up. Press on the beat and hold. Let go straight down the middle.' },
  discus: { ev: DT, act: 'Throw', noun: 'throw', how: 'Tap left and right to wind up. Press on the first beat, then press the second and hold. Let go down the middle.' },
  hammer: { ev: HT, act: 'Throw', noun: 'throw', how: 'Tap left and right to swing it. Press on each turn’s beat, and hold the last. Let go down the middle.' },
  weight: { ev: WT, act: 'Throw', noun: 'throw', how: 'Tap left and right to swing it. Press on each turn’s beat, and hold the last. Let go down the middle.' },
  javelin: { ev: JT, act: 'Throw', noun: 'throw', how: 'Tap left and right to run. Press at the line and hold. Let go when the arc is green.' },
};
/** @type {Record<number, FieldKey | undefined>} */
const KEY = Object.fromEntries(Object.entries(PLAY).map(([k, p]) => [p.ev, /** @type {FieldKey} */ (k)]));
/** An event's word here, by its code; undefined for one that isn't a jump or a throw. @param {number | string} ev */
export const keyOf = (ev) => KEY[Number(ev)];
/** A mark said as its level says it: feet and inches for a high school, meters for the rest. @param {number | string} ev @param {number | null | undefined} mm @param {string} tier */
export const say = (ev, mm, tier) => markText(ev, mm, { tier, none: '' }).replace(/ m$/, '');
/** The same for a length in meters. @param {number} m @param {string} tier */
export const sayMeters = (m, tier) => (tier === 'hs' ? feetText(Math.round(m * 1000)) : m.toFixed(2));
/** A short distance off a line: 4 cm, 1½ in. @param {number} m @param {string} tier */
export function sayShort(m, tier) {
  if (tier !== 'hs') return `${Math.max(1, Math.round(m * 100))} cm`;
  const h = Math.max(1, Math.round(m / 0.0127)), i = Math.floor(h / 2); return `${i || ''}${h % 2 ? '½' : ''} in`;
}
