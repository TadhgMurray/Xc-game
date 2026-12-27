// How strong each college's teams are, on the game's scale (names.js: 75 is an average Division I team, a dozen points apart
// from a good regional one). Worked out from real places in the last three seasons where there are any (mres, wres in the lists), the
// game's own schools being the yardstick; else an estimate by the level of the school's conference. Used by pack.mjs.

/** The normal score of a place: 1st of 30 is about 2, the middle 0, last about -2. */
export const z = (place, of) => {
  const p = (place - 0.5) / of, q = Math.min(p, 1 - p), t = Math.sqrt(-2 * Math.log(q));
  const v = t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
  return p < 0.5 ? v : -v;
};
const YEAR = { 2026: 1, 2025: 0.7, 2024: 0.45 };
/** "2026:reg3/28,conf2;2025:nat12" in pieces. */
export const results = (s) => (s || '').split(';').filter(Boolean).flatMap((y) => {
  const [yr, list] = y.split(':');
  return list.split(',').map((x) => { const m = /^(nat|reg|conf)(\d+)(?:\/(\d+))?$/.exec(x); if (!m) throw new Error(`result ${x}`); return { yr: +yr, k: m[1], place: +m[2], of: +(m[3] || 0) }; });
});
/** What a normal score is worth where none of the game's own schools race, set by hand: the junior colleges. The best of the NJCAA's first
 * division run with middling Division I teams, and its last with the smaller Division III ones. */
const LINE = { J1: [55, 8], J2: [49, 7], J3: [42, 5.5], CA: [47, 6.5], NW: [45, 6] };
const mean = (l) => l.reduce((s, x) => s + x, 0) / l.length;
const wmean = (l) => l.reduce((s, [v, w]) => s + v * w, 0) / l.reduce((s, [, w]) => s + w, 0);

/**
 * @param {{ short: string, div: string, conf: string, dreg: string, res: ReturnType<typeof results> }[]} teams one sex, one division
 * @param {(short: string) => number} known the game's number for a school it had (0: none)
 * @returns {Map<string, { v: number, from: 'game' | 'results' | 'conference' }>}
 */
export function score(teams, known) {
  const div = teams[0].div, N = teams.length, regs = {}, confs = {};
  for (const t of teams) { (regs[t.dreg] ??= []).push(t); (confs[t.conf] ??= []).push(t); }
  // every team's normal score in its region, or the whole country at nationals (a place there is a place of all the division's teams)
  const zOf = (t, kinds) => t.res.filter((r) => kinds.includes(r.k)).map((r) => {
    const w = YEAR[r.yr] * (r.k === 'nat' ? 1.6 : 1);
    if (r.k === 'nat') return { k: r.k, z: z(Math.min(r.place, N), N), w };
    const all = r.k === 'reg' ? regs[t.dreg].length : confs[t.conf].length;
    return { k: r.k, z: z(r.place, Math.max(r.of || all, r.place)), w };
  });
  // the country's line: what a normal score is worth, from the game's schools with results
  const anchors = teams.filter((t) => known(t.short) > 0);
  const pts = anchors.flatMap((t) => zOf(t, ['nat', 'reg']).map((r) => ({ t, ...r, y: known(t.short) })));
  // a region's level (some are deeper than others), pulled to none where few of its schools are known
  const lvl = Object.fromEntries(Object.keys(regs).map((r) => [r, 0]));
  let [a, b] = LINE[div] ?? [62, 9];
  for (let n = 0; n < 30; n++) {
    const xs = pts.map((p) => [p.z, p.y - (p.k === 'reg' ? lvl[p.t.dreg] : 0), p.w]);
    if (xs.length > 5) {
      const mx = wmean(xs.map(([x, , w]) => [x, w])), my = wmean(xs.map(([, y, w]) => [y, w]));
      b = Math.max(5, Math.min(13, xs.reduce((s, [x, y, w]) => s + w * (x - mx) * (y - my), 0) / xs.reduce((s, [x, , w]) => s + w * (x - mx) ** 2, 0)));
      a = my - b * mx;
    }
    for (const r of Object.keys(regs)) { const l = pts.filter((p) => p.k === 'reg' && p.t.dreg === r).map((p) => p.y - a - b * p.z); lvl[r] = l.reduce((s, x) => s + x, 0) / (l.length + 4); }
  }
  const out = new Map();
  for (const t of teams) {
    if (known(t.short) > 0) { out.set(t.short, { v: known(t.short), from: 'game' }); continue; }
    const l = zOf(t, ['nat', 'reg']);
    if (l.length) out.set(t.short, { v: wmean(l.map((r) => [a + b * r.z + (r.k === 'reg' ? lvl[t.dreg] : 0), r.w])), from: 'results' });
  }
  const all = [...out.values()].map((x) => x.v), low = mean(all) - 4;
  // a conference's level: what is known of it, pulled to a little under the division's where that is little (a team nobody
  // has a result for is seldom one of the best)
  const level = Object.fromEntries(Object.entries(confs).map(([k, l]) => { const v = l.flatMap((t) => (out.has(t.short) ? [out.get(t.short).v] : [])); return [k, (v.reduce((s, x) => s + x, 0) + low * 3) / (v.length + 3)]; }));
  const later = [];
  for (const t of teams) {
    if (out.has(t.short)) continue;
    const l = zOf(t, ['conf']);
    later.push([t.short, l.length ? { v: wmean(l.map((r) => [level[t.conf] + b * 0.7 * r.z, r.w])), from: 'results' } : { v: level[t.conf] - 1, from: 'conference' }]);
  }
  for (const [k, v] of later) out.set(k, v);
  for (const v of out.values()) v.v = Math.max(28, Math.min(95, Math.round(v.v)));
  return Object.assign(out, { line: { a, b, lvl, level } });
}
