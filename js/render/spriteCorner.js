// How a corner of a sprite or a flat shape goes to the graphics card (chaseGL.js's sprites, kept.js's still things): here on
// its own, so that neither of those has to load the other.

/** numbers a corner: x, y, u, v, one over its distance, alpha, its color (r, g, b: four bytes), and the box of its texture
 * it has anything in (texels, x0, y0, x1, y1: two bytes each) */
export const SPR = 9;
/** a corner of such a box as four bytes @param {number} x @param {number} y */
export const corner = (x, y) => ((x & 0xffff) | (y << 16)) >>> 0;
/** a box with no end: all of a texture */
export const ALL0 = corner(-32768, -32768), ALL1 = corner(32767, 32767);
