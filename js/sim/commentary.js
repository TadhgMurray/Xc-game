// The broadcast: what the race log says about the leaders, the course, the splits and the
// player's moves. Nothing here changes the race; it only reads it.

import { eventName, xcDist } from '../data/courses.js';
import { ordinal, fmtTime } from '../util.js';
import { shortName } from './athlete.js';
import { introLine, steepleCommentary, realAt } from './trackEvents.js';

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./track.js').SectionRun} SectionRun */

/** @param {string} n */
const midName = (n) => n.replace(/^The /, 'the ');
// names that read after "leads them": "Down the Heath"
const VERB_NAME = /^(into|down|up|across|over|through|along|around|onto|under|off|past|round) /i;
// names that say where they are, or which way they go: "Behind the Houses", "Back to the Start"
const PLACE = /^(along|around|past|across|behind|over|under|below|through|beside|above|between|inside the|outside the|by|round|on) /i;
const WAY = /^(back (to|down|up|across|into|through|along|around|over|past|beside|by|under|behind|toward|from)|over to|up|down|out|to|into|onto|off|from|toward|in and|straight (off|up|to|down))\b/i;
const END = /^(?:the )?(start|gun|finish)(?: (?:in|on) .+)?$/i;
const SMALL = /\b(Up|Down|Along|Across|Through|Around|Over|Past|Beside|By|Under|Behind|To|From|Into|Off|Out|Of|On|In|Toward|And|The)\b/g;
/** whether a stretch's name already says where @param {string} n */
export const saysWhere = (n) => END.test(n) || WAY.test(n) || PLACE.test(n);
/**
 * Where a stretch is, in a sentence: "on the West Loop", "at the start", "along the Trees", "on the way back to the Start".
 * @param {string} name
 */
export function onStretch(name) {
  const n = name.replace(/, (start|(last|second) (lap|time)|lap \d+)$| \(.+\)$/i, '');
  const end = END.exec(n)?.[1].toLowerCase();
  if (end) return `at the ${end === 'finish' ? end : 'start'}`;
  if (WAY.test(n)) return `on the way ${lower1(n).replace(SMALL, (x) => x.toLowerCase())}`;
  if (PLACE.test(n)) return lower1(n).replace(SMALL, (x) => x.toLowerCase());
  return `on ${midName(n).replace(/^(Back|Home) straight$/, (x) => `the ${x.toLowerCase()}`)}`;
}
/** @param {string} s */
const lower1 = (s) => s[0].toLowerCase() + s.slice(1);

/**
 * What the commentary has said so far.
 * @typedef {{ secSeen: Set<string>, secN: number, leaderId: string|null, leadT: number, leadN: number,
 *   saidLead: string|null, saidT: number, cutUp: Set<string>, lastSection: number, nextSplit: number, bonkN: number,
 *   water: boolean }} Talk
 */
/** @returns {Talk} */
export const talkState = () => ({
  secSeen: new Set(), secN: 0, leaderId: null, leadT: 0, leadN: 0, saidLead: null, saidT: -99,
  cutUp: new Set(), lastSection: -1, nextSplit: 0, bonkN: -1, water: false,
});

/** The race's opening line. @param {Race} race */
export function introText(race) {
  const c = race.course, n = race.runners.length, D = race.D;
  const starters = `${n} starter${n === 1 ? '' : 's'}.`;
  const line = introLine(race);
  if (line) return line;
  if (!c.track) return `${c.name}. ${race.div.label}, ${xcDist(D)}. ${starters}`;
  const q = D / c.lap;
  const laps = `${Math.floor(q)}${['', '¼', '½', '¾'][Math.round((q % 1) * 4) % 4]}`;
  return `${c.name}. ${race.div.label}, ${eventName(D)}, ${laps} laps. ${starters}`;
}

/** What a stretch has in it: the climb, the ground, the obstacles. @param {Race} race @param {SectionRun} sec */
function sectionBits(race, sec) {
  const tr = race.track, a = Math.max(0, sec.start), b = Math.min(race.D, sec.end), len = b - a, name = sec.name;
  let up = 0, down = 0, wMin = Infinity;
  for (let i = a + 1; i <= b; i++) {
    const d = tr.elev[i] - tr.elev[i - 1];
    if (d > 0) up += d; else down -= d;
    wMin = Math.min(wMin, tr.width[i]);
  }
  const wPrev = tr.width[Math.max(0, a - 30)];
  const obst = new Set(tr.features.filter((f) => f.at >= a && f.at < b).map((f) => f.type));
  /** @type {Partial<Record<import('./types.js').Terrain, string>>} */
  const ground = { mud: `${Math.round(len / 50) * 50} m of mud`, woods: 'in the trees', paved: 'on the road' };
  const bits = [climbWords(up, down, name), ground[sec.terrain],
      wMin <= 4.5 && wPrev > wMin + 3 ? 'single file' : null];
  for (const [type, words, named] of OBSTACLES) if (obst.has(type) && !named?.test(name)) bits.push(words);
  return bits.filter((x) => x != null);
}
/**
 * @type {[import('./types.js').Feature['type'], string, RegExp|null][]} what's on a stretch, unless its name says it
 */
const OBSTACLES = [['hay', 'hay bales', /hay/i], ['water', 'a water crossing', null],
    ['roof', 'the museum roof', /roof/i],
  ['mill', 'the mill', /mill/i]];
/** @param {number} up @param {number} down @param {string} name */
function climbWords(up, down, name) {
  if (up >= 12 && up > down * 1.5) return `${Math.round(up)} m of climb`;
  if (/descent|down|hill|climb/i.test(name)) return null; // the name already says it
  if (down >= 12 && down > up * 1.5) return 'downhill';
  return up >= 12 ? 'up and down' : null;
}

/**
 * What a section asks of the runners, in a line, or null when there's nothing to say. Each
 * stretch is described once; laps two and on are quieter.
 * @param {Race} race @param {SectionRun} sec @param {Runner} L
 */
function sectionLine(race, sec, L) {
  const T = race.talk, name = sec.name;
  if (Math.min(race.D, sec.end) - Math.max(0, sec.start) < 120 || T.secSeen.has(name)) return null;
  T.secSeen.add(name);
  const bits = sectionBits(race, sec);
  if (!bits.length) return null;
  const said = bits.slice(0, 2).join(', ');
  // one shape after another, so a lap of the course doesn't read as the same sentence four times
  const v = ++T.secN % 4, who = shortName(L.ath);
  if (VERB_NAME.test(name)) {
    return [`${name}, ${said}. ${who} in front.`, `${who} leads them ${lower1(name)}, ${said}.`,
      `${name} now, ${said}, and ${who} leads.`,
      `${who} takes them ${lower1(name)}. ${said[0].toUpperCase() + said.slice(1)}.`][v];
  }
  // names that already say where
  if (/^back\b/i.test(name) || saysWhere(name)) {
    return [`${name}, ${said}. ${who} in front.`, `${name} now, ${said}.`, `${name}, ${said}, and ${who} leads.`,
      `${name} next, ${said}, with ${who} in front.`][v];
  }
  // "Into the Wilderness", but "Switchbacks now", not "Into Switchbacks"
  if (!/^The /.test(name)) {
    return [`${who} onto ${name}, ${said}.`, `${name} now, ${said}.`, `${who} leads on ${name}, ${said}.`,
      `${name} next, ${said}, with ${who} in front.`][v];
  }
  const mid = midName(name), into = /hill|top|road|bridge|straight|ridge|knowe|bank|roof|climb/i.test(name) ?
      'Onto' : 'Into';
  return [`${who} onto ${mid}, ${said}.`, `${into} ${mid} now, ${said}.`,
      `${who} leads them ${into.toLowerCase()} ${mid}, ${said}.`,
    `${name} next, ${said}, with ${who} in front.`][v];
}

/**
 * Call a new leader only once it sticks: 8 s in front with daylight behind (leaders flicker in a pack).
 * @param {Race} race @param {Runner} L
 */
function leadCall(race, L) {
  const T = race.talk, id = L.ath.id;
  if (T.leaderId !== id) {
    if (!T.leaderId) T.saidLead = id;
    T.leaderId = id; T.leadT = race.t;
  }
  const margin = race.order[1] ? (L.s - race.order[1].s) / Math.max(1, L.v) : 9;
  if (id === T.saidLead || race.t - T.leadT <= 8 || margin <= 1 || race.t - T.saidT <= 30) return;
  const where = race.track.sectionAt(L.s).name, on = onStretch(where), who = shortName(L.ath);
  const odd = ++T.leadN % 2 === 1;
  let text;
  const s = Math.round(margin);
  if (margin >= 2 && odd) text = `${who} takes the lead ${on}. ${s} s up.`;
  else if (margin >= 2) text = `${who} goes to the front ${on} and opens ${s} s.`;
  else text = odd ? `${who} takes it up ${on}.` : `A change at the front ${on}: ${who} leads.`;
  race.log(text, 'lead', L);
  race.events[race.events.length - 1].where = where; // for the race report
  T.saidLead = id; T.saidT = race.t;
}

/**
 * The leader into a new stretch: what it holds, and the second time round, if it's cut up.
 * @param {Race} race @param {Runner} L
 */
function sectionCall(race, L) {
  const T = race.talk, tr = race.track, sec = tr.sectionAt(L.s);
  if (sec.start === T.lastSection || L.s <= 50) return;
  T.lastSection = sec.start;
  const line = race.course.track ? null : sectionLine(race, sec, L);
  if (line) race.log(line, 'section');
  const i0 = tr.idx(L.s + 5);
  if (!tr.mud0 || tr.mudness[i0] - tr.mud0[i0] <= 0.1 || T.cutUp.size >= 2 || T.cutUp.has(sec.name)) return;
  T.cutUp.add(sec.name);
  const deep = tr.mudness[i0] > 0.5;
  let text;
  const on = onStretch(sec.name);
  if (saysWhere(sec.name)) text = `It's cutting up ${on}${deep ? ', ankle-deep in places' : ''}.`;
  else if (T.cutUp.size === 1) text = `${sec.name} is churned up now${deep ? ', ankle-deep' : ''}.`;
  else text = `The field has cut up ${midName(sec.name)}${deep ? ' and it\'s ankle-deep in places' : ''}.`;
  race.log(text, 'section');
}

/**
 * The split's label: a lap, a distance (a 1500 or 5000 starts part-way around), a kilometer or
 * a relay leg ("Leg 2 done", or "Leg 3, 400 m" part-way through a long leg).
 * @param {Race} race @param {number} k @param {number} at @param {boolean} partial
 */
function splitLabel(race, k, at, partial) {
  const R = race.relay;
  if (R) {
    let c = 0, li = 0;
    while (li < R.legs.length - 1 && at > c + R.legs[li]) c += R.legs[li++];
    const within = at - c;
    return within >= R.legs[li] ? `Leg ${li + 1} done` : `Leg ${li + 1}, ${within} m`;
  }
  if (!race.course.track) return `${k} km`;
  return partial ? `${at} m` : `Lap ${k} of ${race.splitAt.length}`;
}

/** How the front of the race looks, two ways. @param {Race} race @param {Runner} L */
function frontWords(race, L) {
  const v = Math.max(1, L.v), sec = race.order.at(1), lead = sec ? (L.s - sec.s) / v : 0;
  const pack = race.order.filter((r) => !r.done && (L.s - r.s) / v < 2).length;
  if (lead >= 2) return [`leads by ${Math.round(lead)} s`, `${Math.round(lead)} s clear`];
  if (pack >= 4) return [`leads a pack of ${pack}`, `${pack} still together at the front`];
  if (pack === 3) return ['leads, three together', 'Three in it'];
  if (sec) return [`leads, ${shortName(sec.ath)} on ${L.ath.sex === 'F' ? 'her' : 'his'} shoulder`,
      `${shortName(sec.ath)} right there`];
  return ['runs alone', 'Nobody with them'];
}

/** @typedef {{ k: number, lab: string, at: number, partial: boolean }} Split the split's number, label, real meters */
/**
 * The leader's split. On the track, every lap of a mile; in longer races about six times,
 * plus the last laps.
 * @param {Race} race @param {Runner} L @param {Split} sp
 */
function leaderSplit(race, L, { k, lab, at, partial }) {
  const trk = race.course.track, nLaps = race.splitAt.length, st = L.splits[k - 1];
  const prev = k > 1 ? L.splits[k - 2] : 0;
  if (!st || !(!trk || nLaps <= 5 || k % Math.ceil(nLaps / 6) === 0 || k >= nLaps - 2)) return;
  const [how, how2] = frontWords(race, L), who = shortName(L.ath);
  if (trk) {
    const bell = k === nLaps - 1;
    if (bell) race.bellRung = true;
    const lapWord = partial && k === 1 ? `the first ${at} m` : 'the lap';
    const lap = (st - prev).toFixed(1);
    race.log(`${bell ? 'Bell' : lab}, ${fmtTime(st, 0)}. ${who} ${how}, ${lap} for ${lapWord}.`, 'split', L);
  } else if (k % 2) race.log(`${lab}, ${fmtTime(st, 0)}. ${who} ${how}.`, 'split', L);
  else {
    const km = k > 1 ? `, ${fmtTime(st - prev, 0)} for the last km` : '';
    race.log(`${who} through ${lab} in ${fmtTime(st, 0)}${km}. ${how2}.`, 'split', L);
  }
}

/**
 * Movers over the previous split, which the front of the race has all passed: places alone
 * mean little in a pack, so they must have gained real time on the lead as well.
 * @param {Race} race @param {number} j
 */
function moversCall(race, j) {
  /** @param {number} q */
  const best = (q) => Math.min(...race.runners.filter((x) => x.splits.length > q).map((x) => x.splits[q]));
  const b0 = best(j - 1), b1 = best(j);
  const movers = [];
  for (const r of race.runners) {
    const kp = r.kmPlace;
    if (kp.length <= j || r.splits.length <= j) continue;
    const up = kp[j - 1] - kp[j], gain = r.splits[j - 1] - b0 - (r.splits[j] - b1);
    if (kp[j] <= 12 && up >= 5 && gain >= 2.5) movers.push({ r, up, gain, at: kp[j] });
  }
  movers.sort((a, b) => b.gain - a.gain);
  for (const m of movers.slice(0, 2)) {
    const who = shortName(m.r.ath), at = ordinal(m.at);
    race.log(j % 2 ? `${who} up ${m.up} places to ${at}.` : `${who} is moving, ${at} now.`, 'move', m.r);
  }
}

/**
 * The leader through a split point: the time, the movers, and where each human is.
 * @param {Race} race @param {Runner} L
 */
function splitCall(race, L) {
  const T = race.talk, x = race.splitAt[T.nextSplit];
  if (T.nextSplit >= race.splitAt.length || L.s < x || x >= race.D) return;
  const trk = race.course.track, k = T.nextSplit + 1, at = Math.round(realAt(race, x));
  const partial = Math.abs(race.splitAt[0] - (trk ? race.course.lap : 1000)) > 1;
  const sp = { k, lab: splitLabel(race, k, at, partial), at, partial };
  leaderSplit(race, L, sp);
  if (k >= 3) moversCall(race, k - 2);
  playerSplits(race, L, sp);
  T.nextSplit++;
}
/** how far clear you are when you lead: the time it would take to cover the gap @param {Race} race @param {Runner} L */
function leadBy(race, L) {
  const next = race.order.find((r) => r !== L && !r.done), s = next ? (L.s - next.s) / Math.max(1, L.v) : 0;
  return s < 1 ? 'with the leaders' : `${s < 10 ? s.toFixed(1) : Math.round(s)} s clear`;
}
/** Where each human is at the split. @param {Race} race @param {Runner} L @param {Split} sp */
function playerSplits(race, L, { k, lab, partial }) {
  const trk = race.course.track, st = L.splits[k - 1];
  for (const P of race.humans) {
    if (P.done || !P.splits[k - 1]) continue;
    const gap = P.splits[k - 1] - st;
    let down = `${gap < 10 ? gap.toFixed(1) : Math.round(gap)} s down`;
    if (P === L) down = leadBy(race, L); else if (gap < 0.5) down = 'with the leaders';
    const t = (P.splits[k - 1] - (k > 1 ? P.splits[k - 2] : 0)).toFixed(1);
    let lap = '';
    if (trk) lap = partial && k === 1 ? `, in ${t}` : `, ${t} lap`; // (a 5000's first split is 200 m, not a lap)
    const at = trk && !partial && !race.relay ? `Lap ${k}` : lab;
    race.log(`${at}: you're ${ordinal(P.curPlace)}, ${down}${lap}.`, 'player', P);
  }
}

/**
 * Who went with the player's moves: one call per move, stragglers deciding later don't get their own line.
 * @param {Race} race
 */
function moveCalls(race) {
  for (const [P, m] of race.moveLogs) {
    if (race.t - m.t <= 2.5) continue;
    race.moveLogs.delete(P);
    if (P.done || race.t - (P.moveSaid ?? -99) <= 30) continue;
    P.moveSaid = race.t;
    const n = m.yes.length;
    const two = m.yes.slice(0, 2).map((x) => shortName(x.ath)), who = n > 2 ? `${two.join(', ')} and ${n - 2} more` : two.join(' and ');
    if (n) race.log(`${who} ${n > 1 ? 'go' : 'goes'} with you.`, 'player', P);
    else if (m.no) race.log('Nobody goes with you, so you have a gap.', 'player', P);
  }
}

const BONK_WORDS = ['is paying for the early pace', 'is going backwards now', 'has gone, dropping through the field'];

/** One step's commentary, from the gun until the leader finishes. @param {Race} race */
export function commentary(race) {
  if (race.finishers.length) return;
  const ord = race.order;
  let L = null;
  for (let i = 0; i < ord.length; i++) if (!ord[i].done) { L = ord[i]; break; }
  if (!L) return;
  if (race.t > 20) leadCall(race, L);
  sectionCall(race, L);
  if (race.course.track && !race.bellRung && L.s >= race.D - race.course.lap * 0.95) {
    race.bellRung = true;
    race.log(`Bell. ${shortName(L.ath)} leads with a lap to go.`, 'split', L);
  }
  splitCall(race, L);
  moveCalls(race);
  const topN = ord.length < 8 ? ord.length : 8;
  for (let i = 0; i < topN; i++) {
    const r = ord[i];
    if (!r.bonk || r.isPlayer || r.bonkLogged || r.s <= 600 || race.D - r.s <= 800 || r.done) continue;
    r.bonkLogged = true;
    race.log(`${shortName(r.ath)} ${BONK_WORDS[(race.talk.bonkN = race.talk.bonkN + 1) % 3]}.`, 'bonk', r);
  }
  if (race.steeple) steepleCommentary(race);
}
