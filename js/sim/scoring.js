// Cross country team scores.
/** @typedef {{ scorers: number, max: number }} Scoring */

/**
 * Cross country team scoring: a team needs `scorers` finishers to score. Only runners from
 * scoring teams earn places; the top `scorers` count, the next ones (up to `max`) displace.
 * Ties break on the next runner.
 * @template {{ teamId: string, time?: number|null }} R
 * @param {R[]} ordered @param {Partial<Scoring>} scoring
 */
export function scoreTeams(ordered, { scorers = 5, max = 7 } = {}) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const r of ordered) counts[r.teamId] = (counts[r.teamId] ?? 0) + 1;
  const teamIds = Object.keys(counts).filter((t) => counts[t] >= scorers && t !== 'open');
  /** @type {Record<string, number>} */
  const seen = {};
  /** @type {Record<string, { place: number, r: R }[]>} */
  const pts = {};
  let place = 0;
  for (const r of ordered) {
    if (!teamIds.includes(r.teamId)) continue;
    seen[r.teamId] = (seen[r.teamId] ?? 0) + 1;
    if (seen[r.teamId] > max) continue;
    (pts[r.teamId] ??= []).push({ place: ++place, r });
  }
  const out = teamIds.map((id) => {
    const p = pts[id] ?? [];
    const last = p.length >= scorers ? p[scorers - 1].r.time : null;
    return {
      teamId: id, score: p.slice(0, scorers).reduce((s, x) => s + x.place, 0), tieb: p[scorers]?.place ?? 9999,
      // (neither with a runner past the scorers: the better last scorer)
      tieb2: p[scorers - 1]?.place ?? 9999, runners: p,
      spread: last != null ? last - (p[0].r.time ?? 0) : null, place: 0,
    };
  });
  out.sort((a, b) => a.score - b.score || a.tieb - b.tieb || a.tieb2 - b.tieb2);
  out.forEach((x, i) => (x.place = i + 1));
  return out;
}
