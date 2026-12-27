// What a sprint adds to the pictures (sprintDraw.js), put here when one is raced: no other race fetches it, or asks more than whether it's there.

/**
 * @typedef {{ side?: (pp: any, ctx: any, r: any, x: number, y: number, kpx: number) => void, back?: (pp: any, ctx: any, r: any, x: number, y: number, s: number) => void,
 *   ahead?: (v: any, cs: number, sMax: number) => any[], thing?: (v: any, ctx: any, it: any, fog: import('./chase.js').Fog) => void, beside?: (sc: any, s0: number, s1: number) => any[] }} SprintArt
 */
/** @type {SprintArt} */
export const sprintArt = {};
