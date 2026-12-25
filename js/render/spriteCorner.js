// How a corner of a sprite or a flat shape goes to the graphics card (chaseGL.js), here on its own so that whatever else writes
// corners need not load all of that.

/** numbers a corner: x, y, one over its distance, alpha, its color (r, g, b: four bytes), and which row of the sprites' list it
 * is of, times 4, plus which corner of it (0 to 3 around from the top left). Row 0 is the plain white a flat shape is drawn with: 0.
 * (What a row holds, where on its texture a sprite is and the box of that with anything in it, went with every corner: with those
 * it was 36 bytes, and at a start with its fences and tents nearly every corner is a flat shape's, which has no use for them.) */
export const SPR = 6;
/** a corner of a sprite's box (texels) as four bytes @param {number} x @param {number} y */
export const corner = (x, y) => ((x & 0xffff) | (y << 16)) >>> 0;
/** a box with no end: all of a texture */
export const ALL0 = corner(-32768, -32768), ALL1 = corner(32767, 32767);
/** the sprites' list as a texture: so many rows of it side by side, 8 numbers each: where the sprite's left, top, right and
 * bottom are on its texture (of 1), and its box (texels: left, top, right, bottom) */
export const ROWS = 128;
