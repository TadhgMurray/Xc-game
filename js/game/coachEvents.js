// Coach mode's moments between weeks (manager mode): now and then, not every week, a runner or
// the team brings the coach something to decide. A JV runner asks to race in the seven; the seven
// look flat and could skip Thursday's session; the seniors want the long run as a team run on the
// trails; a grinder wants to add morning runs. Each has a cost either way and a default: leave it
// and the week goes on as a no. Answers change buy-in, fitness, fatigue, the miles a runner is
// built for and the lineup, which the training model and the race read (coaching.js, training.js).

import { RNG, clamp } from '../util.js';
import { ovr, fullName, shortName } from '../sim/athlete.js';
import { isJuco, programById } from './programs.js';
import { chemOf } from './chemistry.js';

/**
 * @typedef {import('./manager.js').Dynasty} Team
 * @typedef {import('./manager.js').Member} TeamRunner
 * @typedef {'raceUp' | 'flat' | 'teamRun' | 'extra'} EvKey
 * @typedef {{ k: EvKey, key: string, id?: string, out?: string, meet?: string }} CoachEvent
 *   key: the week it's for (season:part:week); id: the runner asking; out: who'd make way; meet: the meet's name
 * @typedef {{ t: string, k?: string }} Line
 */

/** how often a week brings one, and never two weeks running */
const CHANCE = 0.3;
const ASK_YES = { racer: 0.14, other: 0.1 }, ASK_NO = { racer: 0.08, other: 0.04 };

/** @param {Team} d */
const weekKey = (d) => `${d.season}:${d.part ?? 'xc'}:${d.wi}`;
/** @param {Team} d @param {string | undefined} id */
const byId = (d, id) => d.roster.find((a) => a.id === id);
/** @param {Team} d */
const sevenOf = (d) => d.lineup.map((id) => byId(d, id)).filter(/** @returns {a is TeamRunner} */ (a) => a !== undefined && !a.injury);
/** @param {TeamRunner} a */
const healthy = (a) => !a.injury && !a.sore;

/**
 * The event this week, if it's still this week's.
 * @param {Team} d @returns {CoachEvent | null}
 */
export const eventOf = (d) => (d.ev?.key === weekKey(d) ? d.ev : null);

/**
 * A new week: maybe something comes up. `o` says what the week is (manager.js knows the
 * schedule): a meet this week and its name, cross country in season (not summer or track).
 * @param {Team} d @param {{ season: boolean, meet: { name: string } | null, jv: TeamRunner[] }} o
 */
export function rollEvent(d, o) {
  const key = weekKey(d), lastWeek = `${d.season}:${d.part ?? 'xc'}:${d.wi - 1}`;
  d.ev = null;
  if (!o.season || d.roster.length < 8 || d.evAt === lastWeek) return null;
  const rng = new RNG((d.seed + d.season * 977 + d.wi * 53 + 11) >>> 0);
  if (!rng.chance(o.meet ? CHANCE + 0.1 : CHANCE)) return null;
  const seven = sevenOf(d);
  /** @type {CoachEvent[]} */
  const can = [];
  // a JV runner close to the seven asks to race up (racers first), the likeliest ask in a race week
  if (o.meet && seven.length >= 7) {
    const jv = o.jv.filter(healthy).sort((a, b) => ovr(b.a) - ovr(a.a));
    const top = jv.at(0), racer = top && jv.find((a) => a.pers === 'racer' && ovr(a.a) >= ovr(top.a) - 4);
    const asker = racer ?? top, out = [...seven].sort((a, b) => ovr(a.a) - ovr(b.a)).at(0);
    if (asker && out && ovr(asker.a) >= ovr(out.a) - 6) {
      /** @type {CoachEvent} */
      const ev = { k: 'raceUp', key, id: asker.id, out: out.id, meet: o.meet.name };
      can.push(ev, ev);
    }
  }
  // heavy legs in the seven
  const tired = seven.length ? seven.reduce((s, a) => s + a.fatigue, 0) / seven.length : 0;
  if (tired > 0.75) can.push({ k: 'flat', key });
  can.push({ k: 'teamRun', key });
  const grinder = d.roster.find((a) => a.pers === 'grinder' && healthy(a));
  if (grinder) can.push({ k: 'extra', key, id: grinder.id });
  const ev = rng.pick(can);
  d.ev = ev; d.evAt = key;
  return ev;
}

/**
 * The card: the question and the two answers, yes first.
 * @param {Team} d @param {CoachEvent} ev @returns {{ label: string, text: string, yes: [string, string], no: [string, string], more: [string, string, string][] } | null} more: other answers: which, and as yes and no
 */
export function eventCard(d, ev) {
  const a = byId(d, ev.id), out = byId(d, ev.out);
  switch (ev.k) {
    case 'raceUp': // (gone once the seven changed under it: the asker's in, or the one to sit out is out)
      if (!a || !out || !d.lineup.includes(out.id) || d.lineup.includes(a.id)) return null;
      return { label: 'A runner asks', text: `${fullName(a)} (JV, ${ovr(a.a)}) wants a place in the seven at the ${ev.meet ?? 'meet'}. ${shortName(out)} (${ovr(out.a)}) would sit out.`,
        yes: ['Give them the race', `In for ${shortName(out)}. Big buy-in lift; ${shortName(out)} won't love it`], no: ['Not this time', a.pers === 'racer' ? 'A racer takes that hard' : 'A little disappointed'],
        more: [['trial', 'Race for it on Tuesday', 'The faster one goes. Both will be tired'], ['next', 'The next one is yours', 'They\'ll hold you to it']] };
    case 'flat':
      return { label: 'Heavy legs', text: 'The seven look flat on the warm-up. They\'re tired from the last few weeks.',
        yes: ["Cut Thursday's session", 'Fresher legs this week, a little fitness given up'], no: ['Keep the plan', 'They do the work tired'],
        more: [['worst', 'Sit out the two most tired', 'The rest do the session'], ['easy', 'A whole easy week', 'Very fresh legs, more fitness given up']] };
    case 'teamRun':
      return { label: isJuco(programById(String(d.team?.id))) ? 'The sophomores ask' : 'The seniors ask', text: "They want Saturday's long run as one team run on the trails, all together at the slowest runner's pace.",
        yes: ['Do it', 'Buy-in up for everyone, leaders most; the seven lose a little of the run'], no: ['Keep it on the roads', 'Grinders are happy; the leaders less so'],
        more: [['half', 'Together for the first half', 'A bit of both'], ['jvlead', 'Yes, and the JV picks the trail', 'The JV will love it. The seven lose a little of the run']] };
    case 'extra':
      if (!a) return null;
      return { label: 'A runner asks', text: `${fullName(a)} wants to add morning runs: an extra 10 miles a week.`,
        yes: ['Let them', 'More base and fitness; a chance of a sore leg'], no: ['Not yet', 'Grinders hate being held back'],
        more: [['five', 'Five miles, not ten', 'A little more base, and safer'], ['bike', 'On the bike instead', 'Fitness, and no pounding']] };
  }
}

/** @param {TeamRunner} a @param {number} x */
const buy = (a, x) => { a.buy = +clamp(a.buy + x, 0.05, 1).toFixed(3); };
/** @param {TeamRunner} a */
const persOf = (a) => (a.pers === 'racer' ? 'racer' : 'other');

/** A race promised (chemistry.js keeps count of it). @param {Team} d @param {TeamRunner} a */
function promiseRace(d, a) {
  const c = chemOf(d);
  c.proms = [...c.proms.filter((p) => p.id !== a.id || p.k !== 'race'), { k: 'race', id: a.id, s: d.season, wi: d.wi }];
}
/** @typedef {(d: Team, yes: boolean, ev: CoachEvent, rng: RNG, how?: string) => Line | null} Answer */
/** @type {Record<EvKey, Answer>} */
const ANSWER = {
  raceUp(d, yes, ev, rng, how) {
    const a = byId(d, ev.id), out = byId(d, ev.out);
    if (!a || !out || !d.lineup.includes(out.id) || d.lineup.includes(a.id)) return null; // (moot: no answer, no hard feelings)
    if (how === 'next') { buy(a, 0.05); promiseRace(d, a); return { t: `You told ${fullName(a)} the next one is theirs.`, k: '' }; }
    if (how === 'trial') {
      for (const r of [a, out]) r.fatigue = clamp(r.fatigue + 0.12, 0, 1.6);
      if (ovr(a.a) + rng.normal(0, 3) <= ovr(out.a) + rng.normal(0, 3)) { buy(a, 0.03); buy(out, 0.03); return { t: `${fullName(out)} won the time trial and keeps the place. ${fullName(a)} had a fair shot at it.`, k: '' }; }
      buy(out, 0.06); yes = true; // (a fair race: easier to take than being told)
    }
    if (!yes || a.injury) {
      buy(a, -ASK_NO[persOf(a)]);
      return { t: `${fullName(a)} stays on the JV for now.`, k: '' };
    }
    d.lineup = d.lineup.map((id) => (id === out.id ? a.id : id));
    if (d.packLeader === out.id) d.packLeader = d.lineup[0] ?? null;
    buy(a, ASK_YES[persOf(a)]); a.morale = clamp(a.morale + 0.05, 0.1, 1);
    buy(out, out.pers === 'racer' ? -0.08 : -0.03);
    return { t: `${fullName(a)} races in the seven at the ${ev.meet ?? 'meet'}, in for ${fullName(out)}.`, k: 'good' };
  },
  flat(d, yes, _ev, _rng, how) {
    if (how === 'worst') {
      const two = sevenOf(d).sort((x, y) => y.fatigue - x.fatigue).slice(0, 2);
      for (const r of two) { r.fatigue = clamp(r.fatigue - 0.25, 0, 1.6); r.fitness = clamp(r.fitness - 0.015, 0, 1.3); }
      return { t: `${two.map(fullName).join(' and ')} sat out Thursday and look better for it.`, k: 'good' };
    }
    if (how === 'easy') {
      for (const r of sevenOf(d)) { r.fatigue = clamp(r.fatigue - 0.28, 0, 1.6); r.fitness = clamp(r.fitness - 0.045, 0, 1.3); }
      return { t: 'The seven had an easy week and are very fresh.', k: 'good' };
    }
    if (!yes) return { t: 'The seven trained through the heavy legs.', k: '' };
    for (const r of sevenOf(d)) { r.fatigue = clamp(r.fatigue - 0.15, 0, 1.6); r.fitness = clamp(r.fitness - 0.02, 0, 1.3); }
    return { t: "You cut Thursday's session, and the seven are fresher.", k: 'good' };
  },
  teamRun(d, yes, _ev, _rng, how) {
    if (how === 'half') { for (const r of d.roster) buy(r, r.pers === 'leader' ? 0.03 : 0.02); return { t: 'They ran out together, and back at their own pace.', k: 'good' }; }
    if (how === 'jvlead') {
      for (const r of d.roster) buy(r, d.lineup.includes(r.id) ? 0.025 : 0.055);
      for (const r of sevenOf(d)) r.fitness = clamp(r.fitness - 0.01, 0, 1.3);
      return { t: 'The JV picked a trail with two rivers in it. Everyone came back wet and happy.', k: 'good' };
    }
    if (!yes) {
      for (const r of d.roster) if (r.pers === 'grinder') buy(r, 0.01); else if (r.pers === 'leader') buy(r, -0.02);
      return { t: 'The long run stayed on the roads.', k: '' };
    }
    /** @type {Partial<Record<string, number>>} */
    const lift = { leader: 0.06, grinder: 0.02 };
    for (const r of d.roster) buy(r, lift[r.pers] ?? 0.04);
    for (const r of sevenOf(d)) r.fitness = clamp(r.fitness - 0.008, 0, 1.3);
    return { t: 'The team did its long run together on the trails. Everyone bought in a little more.', k: 'good' };
  },
  extra(d, yes, ev, rng, how) {
    const a = byId(d, ev.id);
    if (!a) return null;
    if (how === 'bike') { a.fitness = clamp(a.fitness + 0.012, 0, 1.3); buy(a, -0.01); return { t: `${fullName(a)} is on the bike three mornings a week.`, k: 'good' }; }
    if (how === 'five') { a.base = (a.base ?? 30) + 1; a.fitness = clamp(a.fitness + 0.01, 0, 1.3); buy(a, 0.02); return { t: `${fullName(a)} added two short morning runs.`, k: 'good' }; }
    if (!yes) { buy(a, a.pers === 'grinder' ? -0.04 : -0.02); return { t: `${fullName(a)} keeps to the plan's miles.`, k: '' }; }
    a.base = (a.base ?? 30) + 2; a.fitness = clamp(a.fitness + 0.02, 0, 1.3); buy(a, 0.03);
    // a bigger week on a body that isn't built for it: a sore leg is likelier
    if (!a.sore && rng.chance(clamp(0.25 / (a.dur ?? 1), 0.1, 0.5))) {
      a.sore = rng.pick(['shin', 'Achilles', 'calf']);
      return { t: `${fullName(a)} added morning runs, and has a sore ${a.sore}.`, k: 'bad' };
    }
    return { t: `${fullName(a)} added morning runs.`, k: 'good' };
  },
};

/**
 * Answer this week's event (or let it lapse, which is a no). Returns the line for the notebook.
 * @param {Team} d @param {boolean} yes @param {string} [how] one of the card's other answers @returns {Line | null}
 */
export function answerEvent(d, yes, how) {
  const ev = eventOf(d);
  if (!ev) return null;
  d.ev = null;
  return ANSWER[ev.k](d, yes, ev, new RNG((d.seed + d.season * 31 + d.wi * 7 + (how ? 3 : yes ? 1 : 2)) >>> 0), how);
}
