import { clamp } from '../util.js';

/** how wide (m) a cross country start is for n runners @param {number} n */
export const startOf = (n) => clamp(16 + n * 0.32, 24, 90);
