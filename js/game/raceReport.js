// The race told back to the coach: where each of theirs won and lost places and to whom, and two or three plain things it comes to, each with
// something to do about it next week. All of it is read off a finished race: the time and the place at every split. Nothing runs during one.

import { clamp, list, ordinal } from '../util.js';
import { fullName, shortName } from '../sim/athlete.js';
import { climbsOf } from '../sim/climbs.js';

/** @typedef {import('../sim/race.js').Race} Race @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ id: string, name: string, at: number[], time: number, lines: { t: string, k: string }[] }} Row at: their place at each mark, the last at the line */
/** t: what happened; to: what to do about it; k: good or bad; n: how much it matters @typedef {{ t: string, to: string, k: 'good' | 'bad' | '', n: number }} Find */
/** @typedef {{ marks: string[], rows: Row[], finds: Find[] }} Report */

/** the most marks across the table: it has to fit a phone */
const MARKS = 5;

/** @param {number[]} L */
const median = (L) => { const s = [...L].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
/** @param {number[]} L */
const sum = (L) => L.reduce((s, x) => s + x, 0);

/** @param {Race} race @param {string | null | undefined} teamId @returns {Report | null} */
export function reportOf(race, teamId) {
  if (!teamId || race.relay || race.cuts) return null;
  const all = race.runners.filter((r) => r.time), ours = race.results().filter((x) => x.r.teamId === teamId && x.r.time).map((x) => x.r).slice(0, 7), D = race.D, trk = !!race.course.track;
  // (the splits before the line that everybody has)
  const S = race.splitAt.map((s, i) => ({ s, i })).filter((x) => x.s < D - 1 && x.s <= D * 0.985);
  if (!ours.length || S.length < 2 || all.length < 4) return null;
  const n = Math.min(MARKS - 1, S.length), marks = [...new Set(Array.from({ length: n }, (_, j) => (n === 1 ? S.length - 1 : Math.round((j * (S.length - 1)) / (n - 1)))))].map((j) => S[j]);
  /** when somebody was at a mark (the line after the last) @param {Runner} r @param {number} j */
  const t = (r, j) => (j < marks.length ? r.splits[marks[j].i] : /** @type {number} */ (r.time));
  const here = all.filter((r) => marks.every((m) => r.splits[m.i] != null)), won = race.results()[0]?.r;
  const place = (/** @type {Runner} */ r, /** @type {number} */ j) => (j < marks.length ? 1 + here.filter((q) => q !== r && t(q, j) < t(r, j)).length : r.place);
  const label = (/** @type {number} */ s) => (trk ? `${Math.round(s)}` : `${+(s / 1000).toFixed(1)}k`);
  const mine = ours.filter((r) => here.includes(r));
  if (!mine.length) return null;
  /** who went by between two marks @param {Runner} r @param {number} j the later one @param {boolean} up they went by them, not the other way */
  const by = (r, j, up) => here.filter((q) => q !== r && (up ? t(q, j - 1) < t(r, j - 1) && t(q, j) > t(r, j) : t(q, j - 1) > t(r, j - 1) && t(q, j) < t(r, j)));
  const team = (/** @type {Runner} */ q) => { const T = race.teams[q.teamId]; return T?.short && T.short.length > 4 ? T.short : T?.name ?? ''; };
  // (named: the two who came in nearest to them)
  const who = (/** @type {Runner} */ r, /** @type {Runner[]} */ L) => { const o = L.filter((q) => q.teamId !== teamId), top = [...o].sort((a, b) => Math.abs(a.place - r.place) - Math.abs(b.place - r.place)).slice(0, 2), more = L.length - top.length; return top.length ? `${top.map((q) => `${shortName(q.ath)}${team(q) ? ` (${team(q)})` : ''}`).join(', ')}${more > 0 ? ` and ${more} more` : ''}` : 'teammates'; };
  const between = (/** @type {number} */ j) => (j === marks.length ? 'over the last stretch' : `between ${label(marks[j - 1].s)} and ${label(marks[j].s)}`).replace(/(\d)k\b/g, '$1 km');
  /** @type {Row[]} */
  const rows = mine.map((r) => {
    const at = [...marks.map((_, j) => place(r, j)), r.place];
    let up = 0, down = 0;
    for (let j = 1; j < at.length; j++) { const d = at[j - 1] - at[j]; if (d > (up ? at[up - 1] - at[up] : 0)) up = j; if (d < (down ? at[down - 1] - at[down] : 0)) down = j; }
    /** @type {Row['lines']} */
    const lines = [];
    if (up) { const g = at[up - 1] - at[up], L = by(r, up, true); if (L.length) lines.push({ t: `Won ${g} ${between(up)}. Went by ${who(r, L)}.`, k: 'good' }); }
    if (down) { const g = at[down] - at[down - 1], L = by(r, down, false); if (L.length) lines.push({ t: `Lost ${g} ${between(down)}. Passed by ${who(r, L)}.`, k: 'bad' }); }
    if (!lines.length) lines.push({ t: `Held ${ordinal(r.place)} the whole way.`, k: '' });
    return { id: String(r.ath.id), name: fullName(r.ath), at, time: /** @type {number} */ (r.time), lines };
  });
  return { marks: [...marks.map((m) => label(m.s)), 'Finish'], rows, finds: findings() };

  /** What it comes to, what matters most first. @returns {Find[]} */
  function findings() {
    /** @type {Find[]} */
    const F = [], N = Math.min(mine.length, race.scoring?.scorers ?? 5), five = mine.slice(0, N), small = five.length < 4, some = small ? `${list(five.map((r) => shortName(r.ath)))}` : `Your first ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][N] ?? N}`;
    const mid = Math.max(0, marks.findIndex((m) => m.s >= D * 0.5)), last = marks.length - 1, need = Math.max(2, five.length * 1.6), midAt = (trk ? `${label(marks[mid].s)} m` : `${label(marks[mid].s)}`).replace(/(\d)k\b/, '$1 km');
    // the second half, up to the last mark; and from there in
    const late = last > mid ? sum(five.map((r) => place(r, mid) - place(r, last))) : 0, home = sum(five.map((r) => place(r, last) - r.place));
    /** how fast they opened against what they averaged, next to everybody else: under 0 is faster @param {Runner} r */
    const open = (r) => (t(r, 0) / marks[0].s) / (/** @type {number} */ (r.time) / D), usual = median(here.map(open)), hot = sum(five.map((r) => open(r) / usual - 1)) / five.length;
    // who took the places
    const took = new Map(), count = (/** @type {number} */ from) => { for (const r of five) for (const q of here) if (q.teamId !== teamId && t(q, from) > t(r, from) && /** @type {number} */ (q.time) < /** @type {number} */ (r.time)) took.set(q.teamId, (took.get(q.teamId) ?? 0) + 1); };
    const mostly = (/** @type {number} */ from) => { took.clear(); count(from); const x = [...took].sort((a, b) => b[1] - a[1])[0]; return x && x[1] >= 3 && race.teams[x[0]] ? ` ${race.teams[x[0]].name} took the most, ${x[1]}.` : ''; };
    const places = (/** @type {number} */ k) => `${k} place${k === 1 ? '' : 's'}`;
    if (late <= -need) {
      if (hot < -0.008) F.push({ t: `${some} went out faster than they could hold, and lost ${places(-late)} after ${midAt}.${mostly(mid)}`, to: trk ? 'Start the next one slower. Race-pace reps teach what it should feel like.' : 'Next race, sit and then move. Race-pace reps teach what it should feel like.', k: 'bad', n: -late / need + 0.4 });
      else F.push({ t: `${some} lost ${places(-late)} after ${midAt}.${mostly(mid)}`, to: 'A tempo run this week, and a longer long run.', k: 'bad', n: -late / need });
    } else if (late >= need) F.push({ t: `${some} won ${places(late)} after ${midAt}.`, to: hot > 0.008 && place(five[0], 0) > 1 ? 'They had more left than they needed. Go out a little harder next time.' : 'Keep the long runs as they are. This is what they\'re for.', k: 'good', n: (late / need) * 0.8 });
    if (home <= -need * 0.7) F.push({ t: `${some} lost ${places(-home)} from the last mark to the line.${mostly(last)}`, to: '400s at 3K pace, or strides after the easy runs.', k: 'bad', n: -home / need + 0.2 });
    else if (home >= need * 0.8) F.push({ t: `${some} won ${places(home)} from the last mark to the line.`, to: 'They can finish. Keep them close until then.', k: 'good', n: (home / need) * 0.7 });
    if (!trk) hills(F, five);
    if (!small && N >= 5) teams(F, N);
    const down = mine.filter((r) => r.falls), bonk = mine.filter((r) => r.bonks && r.place - place(r, last) >= 2);
    if (bonk.length) F.push({ t: `${list(bonk.map((r) => shortName(r.ath)))} ran out of everything before the line.`, to: 'Hold them back early next time, and look at how tired they were going in.', k: 'bad', n: 0.9 + bonk.length * 0.25 });
    if (down.length) F.push({ t: `${list(down.map((r) => shortName(r.ath)))} went down.`, to: 'Nothing to train for. Look at the knees on Monday.', k: '', n: 0.6 });
    if (won && won.teamId === teamId && F.length < 2) F.push({ t: `${shortName(won.ath)} won it.`, to: 'Ask for more than that next time.', k: 'good', n: 0.5 });
    return F.sort((a, b) => b.n - a.n).slice(0, 3);
  }
  /** The kilometers with the climbing in them against the others, next to the field. @param {Find[]} F @param {Runner[]} five */
  function hills(F, five) {
    const C = climbsOf(race.track);
    if (!C.length || race.splitAt.length < 3) return;
    /** @type {[number, number][]} */
    const seg = race.splitAt.map((s, i) => [i ? race.splitAt[i - 1] : 0, s]);
    const up = seg.map(([a, b]) => sum(C.map((c) => (Math.max(0, Math.min(b, c.crest) - Math.max(a, c.foot)) / c.len) * c.rise))), most = Math.max(...up), j = up.indexOf(most);
    if (most < 12 || j === 0) return; // (the first kilometer is about getting out)
    const took = (/** @type {Runner} */ r, /** @type {number} */ i) => r.splits[i] - (i ? r.splits[i - 1] : 0), full = here.filter((r) => r.splits[j] != null);
    // (each against their own average, so it's the hill and not how good they are)
    const share = (/** @type {Runner} */ r) => took(r, j) / ((/** @type {number} */ (r.time) * (seg[j][1] - seg[j][0])) / D), usual = median(full.map(share)), O = five.filter((r) => r.splits[j] != null);
    const off = sum(O.map((r) => share(r) / usual - 1)) / Math.max(1, O.length), sec = Math.round(Math.abs(off) * median(O.map((r) => took(r, j)))), at = `${+(seg[j][1] / 1000).toFixed(1)} km`;
    if (sec >= 2 && off > 0.006) F.push({ t: `The climbing before ${at} cost them about ${sec} seconds each, next to everyone else.`, to: 'Hill repeats this week, or the long run on the trails.', k: 'bad', n: clamp(off * 100, 0.6, 2) });
    if (sec >= 2 && off < -0.006) F.push({ t: `They were better than the rest on the climbing before ${at}, by about ${sec} seconds each.`, to: 'Plan to move there next time a course has a hill like it.', k: 'good', n: clamp(-off * 80, 0.5, 1.5) });
  }
  /** The team's score: how close it was, and how far apart they ran. @param {Find[]} F @param {number} N */
  function teams(F, N) {
    const T = race.teamScores(), me = T.find((x) => x.teamId === teamId);
    if (!me) return;
    const near = T.find((x) => x.place === me.place - 1) ?? T.find((x) => x.place === me.place + 1), them = near && race.results().filter((x) => x.r.teamId === near.teamId && x.r.time).map((x) => x.r).slice(0, N);
    const gap = near ? Math.abs(near.score - me.score) : 99, lost = !!near && near.place < me.place, name = near ? race.teams[near.teamId]?.name ?? '' : '';
    if (near && them && them.length === N && gap <= 12) {
      // (the pair where most of it was: their nth against yours)
      const P = mine.slice(0, N).map((r, i) => ({ i, r, q: them[i], g: lost ? r.place - them[i].place : them[i].place - r.place })).sort((a, b) => b.g - a.g)[0], sec = Math.abs(/** @type {number} */ (P.r.time) - /** @type {number} */ (P.q.time));
      const nth = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][P.i];
      F.push({ t: `${gap ? `${gap} point${gap === 1 ? '' : 's'}` : 'A tie'} ${lost ? 'behind' : 'ahead of'} ${name}. Their ${nth} was ${sec < 1 ? 'right' : `${Math.round(sec)} second${Math.round(sec) === 1 ? '' : 's'}`} ${lost ? 'ahead of' : 'behind'} yours.`, to: lost ? `${shortName(P.r.ath)} is where the points are. Have them mark somebody next time.` : `They'll come for ${shortName(P.r.ath)} next time.`, k: lost ? 'bad' : 'good', n: 1.6 - gap * 0.06 });
    }
    const spread = (/** @type {Runner[]} */ L) => /** @type {number} */ (L[N - 1].time) - /** @type {number} */ (L[0].time), S2 = T.filter((x) => x.teamId !== teamId && x.place <= Math.max(5, me.place)).flatMap((x) => { const L = race.results().filter((y) => y.r.teamId === x.teamId && y.r.time).map((y) => y.r); return L.length >= N ? [spread(L)] : []; });
    const own = spread(mine), usual = median(S2);
    if (S2.length >= 2 && own > usual * 1.35 && own - usual > 8) F.push({ t: `${Math.round(own)} seconds from your first to your ${['', '', '', '', '', 'fifth', 'sixth', 'seventh'][N] ?? 'last'}. The teams around you had ${Math.round(usual)}.`, to: 'Run the middle ones together in workouts, and pack up in the race.', k: 'bad', n: clamp(own / usual - 0.5, 0.8, 1.7) });
    else if (S2.length >= 2 && own < usual * 0.7) F.push({ t: `Only ${Math.round(own)} seconds from your first to your ${['', '', '', '', '', 'fifth', 'sixth', 'seventh'][N] ?? 'last'}. The teams around you had ${Math.round(usual)}.`, to: 'Keep them together. Now move the whole pack up.', k: 'good', n: 0.9 });
  }
}
