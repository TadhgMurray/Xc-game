// Sprites on their way from the worker to the page, a lot at a time: all their pixels in one buffer, which the page sends back to be
// filled again. (Each came with a buffer or two of its own, an object and a box: some 100,000 of each a race at 32x.)
// In it, as 32-bit numbers: how many sprites, then ROW for each, then their pixels one after another, each
// sprite's with its outline and its colors after them.

/** a sprite's numbers: its order's id, how many pixels it has and how many its proxy (0: the same ones), FLAGS, its box cut, and how many
 * numbers its outline (two rows to one) and how many colors */
const ROW = 10, CUT = 1, FAILED = 2;
/** @typedef {{ id: number, px?: Uint32Array, pp?: Uint32Array | null, cut?: number[] | null, prof?: Int16Array, cols?: number[], err?: string }} One prof: its outline (PixelImage),
 * cols: its colors, 0xRRGGBB */

/** how many numbers a lot takes @param {One[]} L */
export const lotSize = (L) => L.reduce((n, a) => n + ROW + (a.px?.length ?? 0) + (a.pp && a.pp !== a.px ? a.pp.length : 0) + (a.prof?.length ?? 0) / 2 + (a.cols?.length ?? 0), 1);
/** a lot put into a buffer with room for it @param {One[]} L @param {ArrayBuffer} buf */
export function packLot(L, buf) {
  const A = new Uint32Array(buf), H = new Int16Array(buf);
  let o = 1 + L.length * ROW;
  A[0] = L.length;
  L.forEach(({ id, px, pp, cut, prof, cols, err }, i) => {
    const r = 1 + i * ROW, own = pp && pp !== px ? pp : null;
    A[r] = id; A[r + 1] = px?.length ?? 0; A[r + 2] = own?.length ?? 0; A[r + 3] = (cut ? CUT : 0) | (err !== undefined ? FAILED : 0);
    for (let j = 0; j < 4; j++) A[r + 4 + j] = cut?.[j] ?? 0;
    A[r + 8] = (prof?.length ?? 0) / 2; A[r + 9] = cols?.length ?? 0;
    if (px) { A.set(px, o); o += px.length; }
    if (own) { A.set(own, o); o += own.length; }
    if (prof) { H.set(prof, o * 2); o += prof.length / 2; }
    if (cols) { A.set(cols, o); o += cols.length; }
  });
}
/** each sprite of a lot in turn, all it has still in the lot's buffer: whoever wants them longer copies them
 * @param {ArrayBuffer} buf @param {(i: number, id: number, a: { px: Uint32Array, pp: Uint32Array, cut?: number[], prof: Int16Array, cols: Uint32Array } | null) => void} each */
export function openLot(buf, each) {
  const A = new Uint32Array(buf), n = A[0];
  for (let i = 0, o = 1 + n * ROW; i < n; i++) {
    const r = 1 + i * ROW, np = A[r + 1], nq = A[r + 2], how = A[r + 3], no = A[r + 8], nc = A[r + 9];
    if (how & FAILED) { each(i, A[r], null); continue; }
    const px = A.subarray(o, o + np), pp = nq ? A.subarray(o + np, o + np + nq) : px;
    o += np + nq;
    each(i, A[r], { px, pp, cut: how & CUT ? [A[r + 4], A[r + 5], A[r + 6], A[r + 7]] : undefined, prof: new Int16Array(buf, o * 4, no * 2), cols: A.subarray(o + no, o + no + nc) });
    o += no + nc;
  }
}
