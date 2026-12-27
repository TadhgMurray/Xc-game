// A word in the finish chute: when a career rival finishes right beside you, now and then you get to say something, and
// it comes back on the start sheet the next time you meet. It's only words: no race, rating or rival changes for it.

import { hashStr } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { active, scopeOf } from './rivals.js';
import { isTempo } from '../sim/easyRace.js';

/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {import('./f2types.js').Race} Race */
/** @typedef {import('./f2types.js').Meet} Meet */
/** @typedef {import('./f2types.js').Runner} Runner */
/** @typedef {'kind' | 'bold' | 'none'} Tone */
/** What you said to a rival, kept with your record against them until you next meet. @typedef {{ k: Tone, t: string, s: number }} Said */
/** The lines used this season, and the week of the last one. @typedef {{ s: number, wi: number, used: string[] }} Spoken */

/** right beside you: this share of your time (1.8 s in 15 minutes) */
const CLOSE = 0.002;
/** how often a close finish has a word in it, and the weeks before there's another */
const ODDS = 0.5, REST = 2;

/** what there is to say, by how it went. @type {Record<'won' | 'lost', Record<'kind' | 'bold', string[]>>} */
export const LINES = {
  won: {
    kind: ['Good race.', 'You made me work for that.', "I couldn't have run that alone.", 'I thought you had me.', 'You pulled me along out there.', 'That was all I had.', 'That was a great run.', "Let's cool down together.", 'You were tough today.', "I hope we get to do that again."],
    bold: ['See you next time.', "I had one more gear.", 'I heard you coming.', "Don't let me get that close again.", 'I was waiting for you to go.', 'I knew I had you at the last turn.', "I'll be ready for you next time too.", 'You went too early.', 'Try me again.', "Wasn't that close."],
  },
  lost: {
    kind: ['Good race.', 'You earned that.', 'You were too strong at the end.', 'I had nothing left for you.', 'You pulled me to that time.', 'That was fun, right up to the end.', 'Great finish.', "Let's cool down together.", 'You were better today.', 'Thanks for the tow.'],
    bold: ["I'll get you next time.", 'Ten more meters.', "I'm closer than I was.", "Don't get used to it.", 'I know where to go now.', "Next time I go first.", "That's the last one you get.", 'I let you go too soon.', 'I almost had you.', "I'm not done with you."],
  },
};
/** where you'd both be racing again, for a rival from your own part of the country @type {Partial<Record<string, string>>} */
const NEXT = { 'hs|league': 'See you at State.', 'college|conf': 'See you at Conference.' };

/** the same draw for the same race, whenever it's asked @param {...(string | number)} k */
const draw = (...k) => (hashStr(k.join('|')) >>> 0) / 4294967296;
/** @param {Career} c @returns {Spoken} this season's */
const spoken = (c) => { const x = c.chute; return x?.s === c.season && Array.isArray(x.used) ? x : { s: c.season, wi: -99, used: [] }; };

/**
 * Whether there's a word to have after this race, with whom, and what you could say. After a race of your own in a
 * career, once it's over. @param {Career} c @param {Race} race @param {Meet} meet @param {number} wi the week it was in
 */
export function chuteOf(c, race, meet, wi) {
  const P = race.runners.find((r) => r.ath.id === 'me'), time = P?.time;
  if (!P || !time || race.relay) return null;
  const by = new Map(active(c).map((rv) => [rv.ath.id, rv])), off = (/** @type {Runner} */ r) => Math.abs((r.time ?? Infinity) - time);
  const near = race.runners.filter((r) => by.has(r.ath.id) && off(r) < time * CLOSE && !isTempo(race, r)).sort((a, b) => off(a) - off(b))[0];
  const rv = near && by.get(near.ath.id), was = spoken(c);
  const key = [c.seed, c.season, meet.key, race.ev ?? '', near?.ath.id].join('|');
  if (!rv || Math.abs(wi - was.wi) < REST || draw(key, 'chute') >= ODDS) return null;
  const won = P.place < near.place, L = LINES[won ? 'won' : 'lost'], next = meet.champ ? null : NEXT[`${c.tier}|${scopeOf(c, rv)}`];
  /** one not used this season @param {string[]} from @param {string} k */
  const pick = (from, k) => { const left = from.filter((t) => !was.used.includes(t)), o = left.length ? left : from; return o[Math.floor(draw(key, k) * o.length)]; };
  return { id: rv.ath.id, nm: shortName(near.ath), gap: off(near), won, wi,
    say: /** @type {{ k: Tone, t: string }[]} */ ([{ k: 'kind', t: pick(L.kind, 'kind') }, { k: 'bold', t: pick(next ? [...L.bold, next] : L.bold, 'bold') }, { k: 'none', t: 'Say nothing' }]) };
}
/** @typedef {NonNullable<ReturnType<typeof chuteOf>>} Chute */

/** Say it: kept for next time. @param {Career} c @param {Chute} x @param {Tone} k @returns {string} how they took it */
export function speak(c, x, k) {
  const t = k === 'none' ? '' : x.say.find((o) => o.k === k)?.t ?? '', was = spoken(c), h = (c.h2h[x.id] ??= { w: 0, l: 0 });
  h.said = { k, t, s: c.season };
  c.chute = { s: c.season, wi: x.wi, used: t ? [...was.used, t] : was.used };
  const he = c.sex === 'F' ? 'she' : 'he', o = TOOK[k];
  return o[Math.floor(draw(c.seed, c.season, x.wi, x.id, k) * o.length)].replaceAll('NAME', x.nm).replaceAll('HE', he);
}
/** @type {Record<Tone, string[]>} */
const TOOK = {
  kind: ['NAME nods and holds out a hand.', 'NAME smiles, still out of breath.', '"You too," says NAME.'],
  bold: ['NAME looks at you for a second and walks on.', '"We\'ll see," says NAME.', 'NAME laughs and walks off.'],
  none: ['You both stand there with your hands on your knees.', 'NAME looks over. You look at the grass.', 'You go one way and NAME goes the other.'],
};
/** @type {Record<Tone, string[]>} */
const BACK = {
  kind: ['HE comes over to wish you luck.', 'HE nods to you at the line.', 'HE jogs a stride with you before the gun.'],
  bold: ['HE brings it up at the start line.', 'HE looks across at you on the line.', '"Go on, then," HE says today.'],
  none: ['Today HE looks straight ahead.', 'HE says nothing today, either.'],
};
/** What you said last time, for the start sheet; '' if nothing. @param {{ sex: string }} c @param {string} id @param {Said | undefined} x */
export function saidText(c, id, x) {
  if (!x || !(x.k in BACK)) return '';
  const o = BACK[x.k], he = c.sex === 'F' ? 'she' : 'he';
  const back = o[Math.floor(draw(id, x.s, x.t, 'back') * o.length)].replace(/^HE/, he[0].toUpperCase() + he.slice(1)).replaceAll('HE', he);
  return `${x.k === 'none' ? 'You said nothing after the last one.' : `After the last one you said "${x.t}"`} ${back}`;
}
