// A short interview after a big result: a State, national or world title, a real record, or a first pro contract. One question
// and what you say to it, which goes in the diary. It's only words: no race, rating or morale changes for it.

import { hashStr } from '../util.js';
import { note } from './career.js';
import { realRecord } from './records.js';
import { isIndoor } from './indoor.js';

/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {import('./career.js').Result} Row */
/** @typedef {'state' | 'nation' | 'world' | 'record' | 'pro'} Kind */
/** @typedef {'team' | 'own' | 'none'} Reply */
/** This season's interviews (`seen`: what each was about) and those already answered; `n`: how many ever.
 * @typedef {{ s: number, n: number, seen: string[], done: string[] }} Press */
/** @typedef {{ id: string, kind: Kind, who: string, ask: string, say: { k: Reply, t: string }[] }} Interview */

/** how many this season there may have been before another: the biggest results are always asked about up to four @type {Record<Kind, number>} */
const ROOM = { world: 4, nation: 4, pro: 4, state: 2, record: 1 };
/** @type {Kind[]} the biggest first */
const RANK = ['world', 'nation', 'pro', 'state', 'record'];
/** @type {Record<string, Kind>} the meets whose winner is asked */
const TITLES = {
  state: 'state', istate: 'state', tstate: 'state',
  nationals: 'nation', brooks: 'nation', tnats: 'nation', inbni: 'nation', tncaa: 'nation', incaa: 'nation', trials: 'nation', tusa: 'nation', iusa: 'nation',
  worlds: 'world',
};
/** who asks @type {Record<Kind, string>} */
const WHO = {
  state: 'A reporter from the local paper finds you by the finish.', nation: 'A reporter stops you on the way to the tents.', world: 'There are cameras at the finish, and one question first.',
  record: 'A reporter has seen the time.', pro: 'A running magazine calls about the contract.',
};
/** the question, then what you could say: about the others, or about yourself @type {Record<Kind, [ask: string, team: string, own: string][]>} */
export const ASKED = {
  state: [
    ['When did you know you had it?', 'When I heard my team yelling. They got me here.', 'When nobody came with me.'],
    ['How does it feel?', 'My coach called it on day one. I just ran.', "Like I've been waiting for it all year."],
    ['Who is this one for?', 'Everyone I run with every morning.', "For me. I wanted it."],
    ['What was the plan today?', 'Stay calm, and trust the training.', 'Win.'],
  ],
  nation: [
    ["Has it sunk in that you're the best in the country?", 'Not yet. I want to find my team first.', 'It will. I came here to win.'],
    ['What did you think about in the last minute?', 'All the people who got me here.', 'Only the line.'],
    ["What's next?", 'A day off, and a long thank-you list.', 'Winning the next one too.'],
    ['Did you think you could win it?', 'My coach did, and that was enough for me.', 'Yes. I said so all year.'],
  ],
  world: [
    ['What do you say to being the best in the world?', 'Thank you. A lot of people ran those miles with me.', "I've said it since I was a kid. Now it's true."],
    ['What goes through your head?', 'Home, and everyone up at this hour to watch.', "That I'd like to do it again."],
  ],
  record: [
    ['Did you know you were on record pace?', 'No. I was only racing the people next to me.', 'I knew at halfway.'],
    ['Can you go faster?', 'On a day like this, with a field like that, maybe.', 'Yes.'],
    ['That record had a big name on it.', "It still does, to me. I grew up on that name.", 'Now it has mine.'],
  ],
  pro: [
    ['What changes with a pro contract?', 'Not much. Same shoes by the door, same alarm.', 'Everything. Now I find out how good I am.'],
    ['Who did you call first?', 'My first coach, and we both went quiet.', "Nobody yet. I went for a run."],
  ],
};
/** what comes of it @type {Record<Reply, string[]>} */
const PRINTED = {
  team: ['It runs with a picture of all of you.', 'Your coach pins it up on the wall.', 'Somebody at home cuts it out.'],
  own: ['That line is the headline.', 'They print it just as you said it.', 'It gets read out at practice more than once.'],
  none: ['You smile and walk on. They write about the race.'],
};
/** what the diary says of a first contract, after college or straight from high school */
const SIGNED = /^You (signed a professional contract|turned pro) /;
const DIVS = /** @type {const} */ ({ hs: ['hsB', 'hsG'], college: ['colM', 'colW'], pro: ['proM', 'proW'] });

/** @param {Career} c @returns {Press} */
const press = (c) => { const p = c.press; return p?.s === c.season && Array.isArray(p.seen) && Array.isArray(p.done) ? p : { s: c.season, n: p?.n ?? 0, seen: [], done: [] }; };

/** Whether this took a course's or stadium's real record, and not one you already held. @param {Career} c @param {Row} h */
function tookRecord(c, h) {
  const D = Number(h.event ?? h.dist), div = DIVS[h.tier][c.sex === 'F' ? 1 : 0], real = realRecord(h.course, div, D), t = h.time;
  if (h.place !== 1 || !t || !real || t >= real.t) return false;
  return !c.history.some((x) => x !== h && x.course === h.course && Number(x.event ?? x.dist) === D && x.tier === h.tier && !!x.time && x.time <= t && !x.relay);
}
/** @param {Career} c @param {Row} h @returns {Kind | null} */
function kindOf(c, h) {
  if (h.relay) return null;
  if (h.place === 1 && Object.hasOwn(TITLES, h.key)) return TITLES[h.key];
  return tookRecord(c, h) ? 'record' : null;
}
/** What there is to ask about now, the biggest of it: from the week just run, or a contract just signed. @param {Career} c @returns {{ id: string, kind: Kind } | null} */
function big(c) {
  const track = c.part === 'track', indoor = track && isIndoor(c), wk = c.sched[c.wi - 1]?.week;
  /** @type {{ id: string, kind: Kind }[]} */
  const all = [];
  if (c.tier === 'pro' && c.year === 1 && c.wi === 0 && !track && c.log.some((l) => l.s === c.season && SIGNED.test(l.text))) all.push({ id: 'pro', kind: 'pro' });
  for (let i = c.history.length - 1; wk != null && i >= 0; i--) {
    const h = c.history[i];
    if (h.s !== c.season || !!h.track !== track || !!h.indoor !== indoor || h.week !== wk) break;
    const kind = kindOf(c, h);
    if (kind) all.push({ id: `${h.key}:${h.event ?? ''}`, kind });
  }
  return all.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind)).at(0) ?? null;
}

/** The interview waiting, or null. Shown, it counts for the year, answered or not. @param {Career} c @returns {Interview | null} */
export function interviewOf(c) {
  const x = big(c);
  if (!x) return null;
  const p = press(c), old = p.seen.includes(x.id);
  if (p.done.includes(x.id) || (!old && p.seen.length >= ROOM[x.kind])) return null;
  if (!old) { p.seen.push(x.id); p.n++; }
  c.press = p;
  // (one after another through the list, so a second title gets another question)
  const L = ASKED[x.kind], k = (hashStr(`${c.seed}|press`) >>> 0) + p.n - (p.seen.length - 1 - p.seen.indexOf(x.id)), [ask, team, own] = L[k % L.length];
  return { ...x, who: WHO[x.kind], ask, say: [{ k: 'team', t: team }, { k: 'own', t: own }, { k: 'none', t: 'No comment' }] };
}
/** Answer it. @param {Career} c @param {Interview} x @param {Reply} k @returns {string} what came of it */
export function reply(c, x, k) {
  const p = press(c), o = PRINTED[k];
  if (!p.done.includes(x.id)) p.done.push(x.id);
  c.press = p;
  const said = x.say.find((s) => s.k === k);
  if (k !== 'none' && said) note(c, `Asked "${x.ask}" you said: "${said.t}"`);
  return o[(hashStr([c.seed, c.season, x.id, k].join('|')) >>> 0) % o.length];
}
