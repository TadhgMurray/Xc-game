// Sprites on their way from the worker to the page, a lot at a time: all their pixels in one buffer, which the page sends back to be
// filled again. (Each came with a buffer or two of its own, an object and a box: some 100,000 of each a race at 32x.)
// In it, as 32-bit numbers: how many sprites, then ROW for each, then their pixels one after another.

/** a sprite's numbers: its order's id, how many pixels it has and how many its proxy (0: the same ones), FLAGS, and its box cut */
const ROW = 8, CUT = 1, FAILED = 2;
/** @typedef {{ id: number, px?: Uint32Array, pp?: Uint32Array | null, cut?: number[] | null, err?: string }} One */

/** how many numbers a lot takes @param {One[]} L */
export const lotSize = (L) => L.reduce((n, a) => n + ROW + (a.px?.length ?? 0) + (a.pp && a.pp !== a.px ? a.pp.length : 0), 1);
/** a lot put into a buffer with room for it @param {One[]} L @param {ArrayBuffer} buf */
export function packLot(L, buf) {
  const A = new Uint32Array(buf);
  let o = 1 + L.length * ROW;
  A[0] = L.length;
  L.forEach(({ id, px, pp, cut, err }, i) => {
    const r = 1 + i * ROW, own = pp && pp !== px ? pp : null;
    A[r] = id; A[r + 1] = px?.length ?? 0; A[r + 2] = own?.length ?? 0; A[r + 3] = (cut ? CUT : 0) | (err !== undefined ? FAILED : 0);
    for (let j = 0; j < 4; j++) A[r + 4 + j] = cut?.[j] ?? 0;
    if (px) { A.set(px, o); o += px.length; }
    if (own) { A.set(own, o); o += own.length; }
  });
}
/** each sprite of a lot in turn, its pixels still in the lot's buffer: whoever wants them longer copies them
 * @param {ArrayBuffer} buf @param {(i: number, id: number, a: { px: Uint32Array, pp: Uint32Array, cut?: number[] } | null) => void} each */
export function openLot(buf, each) {
  const A = new Uint32Array(buf), n = A[0];
  for (let i = 0, o = 1 + n * ROW; i < n; i++) {
    const r = 1 + i * ROW, np = A[r + 1], nq = A[r + 2], how = A[r + 3];
    if (how & FAILED) { each(i, A[r], null); continue; }
    const px = A.subarray(o, o + np), pp = nq ? A.subarray(o + np, o + np + nq) : px;
    o += np + nq;
    each(i, A[r], { px, pp, cut: how & CUT ? [A[r + 4], A[r + 5], A[r + 6], A[r + 7]] : undefined });
  }
}
