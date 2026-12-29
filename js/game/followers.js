// Followers and deals: how many people follow a runner, the shops and brands that ask, what a deal asks back, and what the
// money goes on. An afternoon given to someone else brings some too, and aura (how you carry yourself: worked out from how you
// win and lose) makes a result go further. Only a runner's own career has it (`c.fame`, made by startFame): shared, team and coached careers never do,
// and a save without it goes on as it was. Followers bring deals; no rating or race looks at them.

import { hashStr, ordinal } from '../util.js';
import { DEALS_YES } from '../data/dealStates.js';
import { ensureBody, recoverBody } from './training.js';
import { farMeet } from './schedule.js';
import { divOf } from './programs.js';
import { tookRecord } from './records.js';
import { note, program, meetSkipped } from './career.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Result} Row */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {import('./workouts.js').Week} Week */
/** @typedef {'shop' | 'bars' | 'camp' | 'shoes'} DealId */
/** @typedef {'therapy' | 'family' | 'teamcamp' | 'flight'} Buy */
/** What a deal asks. post: one of the week's posts; line: a post that says you'll win; store: a Saturday; camp: a week with the kids.
 * `by`: the last week it can be done, counted by `Fame.w` (a camp: the season it opens). `pay`: what it pays, once done.
 * @typedef {{ k: 'post' | 'line' | 'store' | 'camp', by: number, pay: number }} Ask */
/** `from`: the week it starts (a big one in college is checked first). `meet`: the one you said you'd win.
 * @typedef {{ id: DealId, pay: number, from: number, asks: Ask[], meet?: string }} Deal */
/** `less`: what it pays without the line. `till`: the last week it stands. `wait`: your state doesn't allow it yet.
 * @typedef {{ id: DealId, pay: number, less?: number, till: number, wait?: 1 }} Offer */
/** @typedef {{ t: string, d: number }} Change */
/**
 * @typedef {object} Fame
 * @property {number} n followers
 * @property {number} w weeks since it began
 * @property {number} cash
 * @property {import('./career.js').Tier} tier the level its deals are for
 * @property {number} seen how many rows of the history are counted
 * @property {Change[]} last what last week did
 * @property {string} post this week's: 'team', 'work', 'none', or a deal's id
 * @property {Deal[]} deals
 * @property {Offer[]} offers
 * @property {Partial<Record<DealId, number>>} asked the season each last asked
 * @property {{ s: number, d: number }} signed what this school year's deals come to
 * @property {Partial<Record<Buy, string>>} buys what's paid for, and the part of the season it's for
 * @property {{ key: string, gap: number, won: boolean, late: number } | null} [close] how the week's race finished: the gap to the next runner
 *   (first or second only), and the places won or lost since the last kilometer
 * @property {number} [aura] 0 to 100
 * @property {Change[]} [aur] what moved it last week
 * @property {(Change & { a: number })[]} [talk] what you said in an interview, counted at the week's end; a: what it does to the aura
 * @property {string} [help] what this week's free afternoon goes on ('' or one of HELP)
 * @property {number[]} [helped] the weeks it went on something
 * @property {string | null} [said] the meet you said you'd win, as `season:key`
 * @property {1} [moved] the savings have gone into a first pro winter
 * @property {1} [first] a first contract has been signed
 */

export const TUNE = {
  start: 200, pull: 0.6, quiet: 0.005, post: 0.015, sold: 0.005, broke: 0.05, boast: 0.08, closeBy: 1, closeAdd: 0.4,
  saved: 7500, bonus: 2000, bonusAt: 25000, report: 600, odds: 0.3, stands: 4, family: 0.1, teamcamp: 0.08, unload: 0.3, kids: 0.6,
  help: 0.03, helpAgain: 0.015, helpTired: 0.03, aura: 10, auraFade: 0.04, auraMul: 0.005,
};
/** @type {Record<DealId, { who: string, what: string, hs: number, college: number, less?: number, need: { hs: number, college: number } }>} */
export const DEALS = {
  shop: { who: 'Main Street Run Shop', what: 'Shoes at half price for a year. A Saturday at the store, and a post.', hs: 150, college: 150, need: { hs: 800, college: 800 } },
  bars: { who: 'Oat & Mile bars', what: "Three posts before the big meet. They want you to say you'll win it.", hs: 400, college: 400, less: 250, need: { hs: 4000, college: 4000 } },
  camp: { who: 'Pine Lake Running Camp', what: 'A week coaching kids in the summer, and few miles of your own.', hs: 800, college: 450, need: { hs: 4000, college: 4000 } },
  shoes: { who: 'Kestrel Shoes', what: 'Ten posts over the school year.', hs: 10000, college: 20000, need: { hs: 15000, college: 25000 } },
};
/** What a free afternoon can go on. @type {Record<string, { label: string, sub: string, did: string }>} */
export const HELP = {
  food: { label: 'Food bank', sub: 'Pack boxes for a few hours', did: 'An afternoon at the food bank' },
  kids: { label: 'Kids\' run club', sub: 'A mile with the elementary school', did: 'The kids\' run club' },
  trail: { label: 'Trail clean-up', sub: 'Clear the trail you train on', did: 'Cleaning up the trail' },
};
const DEAL_IDS = /** @type {DealId[]} */ (Object.keys(DEALS));
/** @type {Record<Buy, { cost: number, label: string, sub: string }>} */
export const BUYS = {
  therapy: { cost: 300, label: 'Physical therapy this season', sub: 'Sore spots settle sooner.' },
  family: { cost: 250, label: 'Your family at the big meet', sub: "Morale goes up that week. You get it back if you don't make it there." },
  teamcamp: { cost: 450, label: 'Summer camp with the team', sub: 'Morale is up when next season starts.' },
  flight: { cost: 400, label: 'A flight to a big meet', sub: 'A stronger race in place of your invitational. You run it on your own.' },
};
/** What a win is worth, in followers: a place is worth part of it. @type {Record<import('./career.js').Tier, Record<string, number>>} */
const WORTH = {
  hs: { dual: 500, topen: 500, iopen: 500, invite: 1200, big: 2500, conf: 2000, tconf: 2000, iconf: 2000, state: 8000, tstate: 8000, istate: 7000, regional: 15000,
    nationals: 30000, tnats: 30000, inbni: 30000, brooks: 30000, sectional: 3500, tsect: 3500, xq1: 3000, xq2: 3500, xq3: 3500 },
  college: { dual: 4000, topen: 4000, iopen: 4000, opener: 4000, invite: 12000, prenats: 20000, conf: 20000, tconf: 20000, iconf: 18000, regional: 25000, tregional: 25000, nationals: 110000, tncaa: 110000, incaa: 100000 },
  pro: { trials: 120000, tusa: 120000, iusa: 90000, worlds: 300000 },
};
const OTHER = { hs: 1500, college: 9000, pro: 60000 }, RECORD = { hs: 15000, college: 45000, pro: 120000 }, SCORER = 6000;
/** the meets a brand or your family comes for, by level @type {Record<'hs' | 'college', string[]>} */
const BIG = { hs: ['state', 'istate', 'tstate'], college: ['nationals', 'incaa', 'tncaa'] };
const TITLE = { hs: BIG.hs, college: ['conf', 'iconf', 'tconf'] };
const NATIONAL = ['nationals', 'tnats', 'inbni', 'brooks', 'tncaa', 'incaa'];

/** @param {number} place */
function share(place) {
  if (place <= 3) return [1, 0.75, 0.65][place - 1];
  if (place <= 5) return 0.5;
  if (place <= 10) return 0.35;
  return place <= 25 ? 0.15 : 0.04;
}
/** @param {Career} c */
export const fame = (c) => (c.mp || c.coached ? null : c.fame ?? null);
/** Only your own career may have it. @param {Career} c */
export const mayHave = (c) => !c.mp && !c.coached && !c.over;
/** the part of a year, as things bought for it are marked @param {Career} c */
const partOf = (c) => `${c.season}:${c.part}:${c.part === 'track' && c.sched.some((e) => e.type === 'meet' && e.meet.indoor) ? 'i' : ''}`;
/** @param {Career} c @returns {'hs' | 'college' | null} */
const school = (c) => (c.tier === 'pro' ? null : c.tier);
/** The first meet still to come (this week's too) of these. @param {Career} c @param {string[]} keys @param {number} [from] */
function ahead(c, keys, from = c.wi) {
  const i = c.sched.findIndex((e, k) => k >= from && e.type === 'meet' && keys.includes(e.meet.key)), e = c.sched[i];
  return e?.type === 'meet' ? { meet: e.meet, gap: i - c.wi } : null;
}

// --- how many -------------------------------------------------------------------
/** What a result brings a runner with `n` followers. @param {Career} c @param {Row} h @param {number} n @param {boolean} [scorer] */
export function gainOf(c, h, n, scorer = false) {
  if (!h.place || h.relay || h.jv) return 0;
  let w = (WORTH[h.tier][h.key] ?? OTHER[h.tier]) * share(h.place);
  if (scorer) w = Math.max(w, SCORER);
  if (h.place === 1 && tookRecord(c, h)) w = Math.max(w, RECORD[h.tier]);
  return Math.round(Math.max((w - n) * TUNE.pull, h.place <= 3 ? n * 0.01 : 0, 0));
}
/** Begin: a new runner's few, or what an older save's results would have brought. @param {Career} c @returns {Fame | null} */
export function startFame(c) {
  if (!mayHave(c)) return null;
  if (c.fame) return c.fame;
  let n = TUNE.start;
  for (const h of c.history) n += gainOf(c, h, n);
  /** @type {Fame} */
  const f = { n, w: 0, cash: 0, tier: c.tier, seen: c.history.length, last: [], post: 'none', deals: [], offers: [], asked: {}, signed: { s: c.season, d: 0 }, buys: {}, aura: TUNE.aura, aur: [], help: '', helped: [] };
  if (c.tier === 'pro') { f.moved = 1; f.first = 1; } // (their first contract is behind them)
  c.fame = f;
  return f;
}
/** How a race finished, kept for the week's count. @param {Career} c @param {{ results: () => { r: { ath: { id: string }, time?: number | null, kmPlace?: number[] } }[] }} race @param {string} key */
export function noteFinish(c, race, key) {
  const f = fame(c);
  if (!f) return;
  const res = race.results(), i = res.findIndex((x) => x.r.ath.id === 'me'), t = res[i]?.r.time;
  if (i < 0 || !t) return;
  const by = i ? Number(t) - Number(res[i - 1].r.time) : Number(res[1]?.r.time ?? Infinity) - Number(t), was = res[i].r.kmPlace?.at(-1);
  f.close = { key, gap: by >= 0 ? by : Infinity, won: !i, late: was ? was - (i + 1) : 0 };
}
/** What a result does to your aura. @param {Career} c @param {Row} h @param {NonNullable<Fame['close']> | null} near @returns {Change[]} */
function auraOf(c, h, near) {
  const place = Number(h.place), out = [];
  if (place === 1) {
    if (near && near.gap < TUNE.closeBy) out.push({ t: 'Won it on the line', d: 6 });
    else if (near && Number.isFinite(near.gap) && near.gap >= 5) out.push({ t: `Won by ${near.gap.toFixed(0)} s`, d: 7 });
    else out.push({ t: 'Won', d: 4 });
    const last = c.history.filter((x) => !x.relay && !!x.place).slice(0, c.history.indexOf(h) + 1).slice(-3);
    if (last.length === 3 && last.every((x) => x.place === 1)) out.push({ t: 'Three wins in a row', d: 4 });
    if ([...BIG.hs, ...NATIONAL, 'worlds'].includes(h.key)) out.push({ t: 'A big title', d: 8 });
  }
  if (near && near.late >= 6) out.push({ t: `Passed ${near.late} late on`, d: 4 });
  if (near && near.late <= -8) out.push({ t: `Passed by ${-near.late} late on`, d: -5 });
  return out;
}
/** How much further a result goes with it. @param {Fame} f */
const reach = (f) => 1 + (f.aura ?? TUNE.aura) * TUNE.auraMul;
/** This week's results, the best of each meet. @param {Career} c @param {Fame} f @returns {Change[]} */
function fromRaces(c, f) {
  /** @type {Map<string, { h: Row, d: number }>} */
  const by = new Map();
  const last = c.tier === 'college' ? c.ran?.by?.me?.at(-1) : undefined;
  for (const h of c.history.slice(f.seen)) {
    const d = gainOf(c, h, f.n, !h.track && last != null && last <= 5), was = by.get(h.key);
    if (h.place && !h.relay && (!was || d > was.d)) by.set(h.key, { h, d });
  }
  f.seen = c.history.length;
  /** @type {Change[]} */
  const out = [], up = reach(f);
  /** @type {Change[]} */
  const aur = f.aur = [];
  for (const { h, d } of by.values()) {
    const fin = f.close?.key === h.key ? f.close : null, place = Number(h.place), near = fin && place <= 3 && fin.gap <= TUNE.closeBy ? fin : null;
    const got = Math.round(d * up * (near ? 1 + TUNE.closeAdd : 1));
    aur.push(...auraOf(c, h, fin));
    if (got) out.push({ t: `${h.meet}: ${ordinal(place)}${near ? `, by ${near.gap.toFixed(1)} s` : ''}`, d: got });
    if (f.said !== `${h.s}:${h.key}`) continue;
    f.said = null;
    if (place === 1) { out.push({ t: "You said you'd win, and you did", d: Math.round(f.n * TUNE.boast) }); aur.push({ t: "Said you'd win, and did", d: 8 }); }
    else if (place > 3) { out.push({ t: `You said you'd win, and were ${ordinal(place)}`, d: -Math.round(f.n * TUNE.boast) }); aur.push({ t: "Said you'd win, and didn't", d: -10 }); }
  }
  f.close = null;
  return out;
}
/** what a line you said to a reporter brings, by how you said it: a share of who follows you, and aura after a good day and a bad one
 * @type {Record<'humble' | 'confident' | 'funny' | 'honest', [number, number, number]>} */
const TALK = { funny: [0.02, 1, 1], confident: [0.015, 2, -2], honest: [0.01, 0, 1], humble: [0.008, 0, 0] };
/** People talk about what you said: counted with the week that follows. @param {Career} c @param {keyof typeof TALK} k @param {string} line @param {boolean} bad @returns {number} how many more follow you for it */
export function talked(c, k, line, bad) {
  const f = fame(c); if (!f) return 0;
  const [share, up, down] = TALK[k], d = Math.max(5, Math.round(f.n * share));
  (f.talk ??= []).push({ t: `"${line}"`, d, a: bad ? down : up });
  return d;
}
/** Say you'll win a meet. @param {Career} c @param {string} key */
export function sayWin(c, key) { const f = fame(c); if (f) f.said = `${c.season}:${key}`; }

// --- the week's post --------------------------------------------------------------
/** the next thing a deal wants posted @param {Deal} d */
const nextPost = (d) => d.asks.find((a) => a.k === 'post' || a.k === 'line');
/** @typedef {{ k: string, label: string, sub: string, due?: boolean }} Post */
/** What you could post this week: one thing. `due`: a deal wants it this week. @param {Career} c @returns {Post[]} */
export function posts(c) {
  const f = fame(c);
  if (!f) return [];
  const paid = f.deals.flatMap((d) => {
    const a = nextPost(d), late = a ? a.by - f.w : 0;
    return !a || d.from > f.w ? [] : [{ k: d.id, label: `For ${DEALS[d.id].who}`, sub: a.k === 'line' ? "You say you'll win" : `They want it ${late <= 0 ? 'this week' : `within ${late + 1} weeks`}`, due: late <= 0 }];
  });
  return [...paid, { k: 'team', label: 'The team', sub: 'You and your teammates' }, { k: 'work', label: "This week's workout", sub: 'How training is going' }, { k: 'none', label: 'Nothing', sub: 'A quiet week' }];
}
/** @param {Career} c @param {string} k */
export function setPost(c, k) {
  const f = fame(c);
  if (!f || !posts(c).some((p) => p.k === k)) return false;
  f.post = k;
  return true;
}
/** A deal waits on this week's post and it isn't picked. @param {Career} c */
export const postDue = (c) => { const f = fame(c); return !!f && posts(c).some((p) => p.due && p.k !== f.post); };

// --- an afternoon for someone else ------------------------------------------------------
/** Is there a free afternoon? Not in a week with a race, or hurt. @param {Career} c */
export const canHelp = (c) => { const e = c.sched[c.wi]; return !!fame(c) && !(c.ath.injury > 0) && e?.type === 'train' && !fame(c)?.deals.some((d) => d.asks.some((a) => a.k === 'store' && a.by <= Number(fame(c)?.w))); };
/** @param {Career} c @param {string} k '' for none */
export function setHelp(c, k) {
  const f = fame(c);
  if (!f || (k && (!Object.hasOwn(HELP, k) || !canHelp(c)))) return false;
  f.help = k;
  return true;
}
/** the last weeks it was done, the four before this one @param {Fame} f */
const lately = (f) => (f.helped ?? []).filter((w) => f.w - w <= 4).length;
/** What an afternoon would bring this week. @param {Career} c */
export const helpBrings = (c) => { const f = fame(c); return f ? Math.max(20, Math.round(f.n * (lately(f) ? TUNE.helpAgain : TUNE.help))) : 0; };
/** @param {Career} c @param {Fame} f @returns {Change[]} */
function helped(c, f) {
  const k = f.help ?? '';
  f.help = '';
  if (!k || !Object.hasOwn(HELP, k) || c.sched[c.wi]?.type !== 'train') return [];
  const d = helpBrings(c);
  f.helped = [...(f.helped ?? []), f.w].slice(-4);
  return [{ t: HELP[k].did, d }];
}

// --- deals ----------------------------------------------------------------------
/** Does your state let you, for now? After high school nobody asks. @param {Career} c */
export const allowed = (c) => c.tier !== 'hs' || (!!c.state && DEALS_YES.includes(c.state));
/** A top ten at a national championship at this level. @param {Career} c */
const topTen = (c) => c.history.some((h) => h.tier === c.tier && NATIONAL.includes(h.key) && !h.relay && !!h.place && h.place <= 10);
/** Would they ask you now? @param {Career} c @param {Fame} f @param {DealId} id */
function wants(c, f, id) {
  const at = school(c);
  if (!at || f.n < DEALS[id].need[at] || f.asked[id] === c.season || f.offers.some((o) => o.id === id) || f.deals.some((d) => d.id === id)) return false;
  if (id === 'shoes') return topTen(c);
  if (id === 'camp') return c.year < 4;
  if (id === 'bars') return (ahead(c, TITLE[at])?.gap ?? 0) >= 4;
  return true;
}
/** @param {Career} c @param {Fame} f @returns {DealId | null} who asks this week: one at the most */
function newOffer(c, f) {
  const at = school(c), id = DEAL_IDS.find((k) => wants(c, f, k) && (hashStr(`${c.seed}|deal|${k}|${f.w}`) >>> 0) % 1000 < TUNE.odds * 1000);
  if (!at || !id) return null;
  const D = DEALS[id];
  f.asked[id] = c.season;
  f.offers.push({ id, pay: D[at], ...(D.less ? { less: D.less } : {}), till: f.w + TUNE.stands, ...(allowed(c) ? {} : { wait: /** @type {const} */ (1) }) });
  return id;
}
/** Three posts, a store Saturday...: what it asks, the pay split between them. @param {Career} c @param {Fame} f @param {Offer} o @param {number} from @param {boolean} plain @returns {Ask[]} */
function asksOf(c, f, o, from, plain) {
  const pay = plain ? o.less ?? o.pay : o.pay, at = school(c) ?? 'hs';
  if (o.id === 'camp') return [{ k: 'camp', by: c.season + 1, pay }];
  if (o.id === 'shop') {
    let j = Math.max(1, from - f.w);
    while (c.sched[c.wi + j]?.type === 'meet') j++;
    return [{ k: 'store', by: f.w + j, pay: 100 }, { k: 'post', by: from + 5, pay: pay - 100 }];
  }
  if (o.id === 'shoes') return Array.from({ length: 10 }, (_, i) => ({ k: /** @type {const} */ ('post'), by: from + 3 + i * 3, pay: pay / 10 }));
  // (the last of them the week before the meet)
  const end = f.w + Math.max(3, (ahead(c, TITLE[at])?.gap ?? 7) - 1), each = Math.floor(pay / 3), gap = Math.max(1, Math.floor((end - from) / 2));
  return [0, 1, 2].map((i) => ({ k: i === 2 && !plain ? 'line' : 'post', by: end - (2 - i) * gap, pay: i === 2 ? pay - 2 * each : each }));
}
/** Sign it. plain: without saying you'll win. @param {Career} c @param {string} id @param {{ plain?: boolean }} [o] */
export function sign(c, id, { plain = false } = {}) {
  const f = fame(c), o = f?.offers.find((x) => x.id === id);
  if (!f || !o || o.wait || !allowed(c) || !school(c) || (plain && !o.less)) return false;
  const pay = plain ? o.less ?? o.pay : o.pay, prog = program(c);
  if (f.signed.s !== c.season) f.signed = { s: c.season, d: 0 };
  f.signed.d += pay;
  // NCAA Division I: once a year's deals pass $600 in all they are reported, and a week goes by before they start
  const from = f.w + (prog && divOf(prog) === 'D1' && f.signed.d > TUNE.report ? 1 : 0), big = o.id === 'bars' && !plain ? ahead(c, TITLE[school(c) ?? 'hs'])?.meet.key : undefined;
  f.offers = f.offers.filter((x) => x !== o);
  f.deals.push({ id: o.id, pay, from, asks: asksOf(c, f, o, from, plain), ...(big ? { meet: big } : {}) });
  note(c, `You signed a deal with ${DEALS[o.id].who}.`, 'good');
  return true;
}
/** @param {Career} c @param {string} id */
export function refuse(c, id) {
  const f = fame(c), n = f?.offers.length;
  if (!f) return false;
  f.offers = f.offers.filter((o) => o.id !== id);
  return f.offers.length !== n;
}
/** @param {Fame} f @param {Deal} d @param {Ask} a */
function did(f, d, a) { d.asks.splice(d.asks.indexOf(a), 1); f.cash += a.pay; }
/** The week's post, and what it did. @param {Career} c @param {Fame} f @returns {Change[]} */
function posted(c, f) {
  const k = f.post, d = f.deals.find((x) => x.id === k), a = d && d.from <= f.w ? nextPost(d) : null;
  f.post = 'none';
  if (d && a) {
    did(f, d, a);
    if (a.k === 'line' && d.meet) sayWin(c, d.meet);
    return [{ t: `A post for ${DEALS[d.id].who}`, d: -Math.round(f.n * TUNE.sold) }];
  }
  return k === 'team' || k === 'work' ? [{ t: k === 'team' ? 'Your picture of the team' : 'Your post on the workout', d: Math.max(5, Math.round(f.n * TUNE.post)) }] : [];
}
/** What the deals asked for by this week: done, put off for a race, or missed. @param {Career} c @param {Fame} f @returns {Change[]} */
function kept(c, f) {
  /** @type {Change[]} */
  const out = [];
  for (const d of [...f.deals]) {
    for (const a of [...d.asks]) {
      if (a.k === 'store' && a.by <= f.w) { if (c.sched[c.wi]?.type === 'meet') a.by = f.w + 1; else did(f, d, a); }
      else if (a.k === 'camp' && kidsWeek(c, a)) did(f, d, a);
      else if ((a.k === 'post' || a.k === 'line') && a.by <= f.w) {
        out.push({ t: `You didn't post what ${DEALS[d.id].who} asked for`, d: -Math.round(f.n * TUNE.broke) });
        note(c, `${DEALS[d.id].who} ended your deal: you didn't do what it asked.`, 'bad');
        d.asks = [];
        break;
      }
    }
  }
  f.deals = f.deals.filter((d) => d.asks.length);
  return out;
}
/** @param {Career} c @param {Ask} a the summer week with the kids: the first of a season */
const kidsWeek = (c, a) => a.k === 'camp' && c.season >= a.by && c.part === 'xc' && c.wi === 0;

// --- the money -------------------------------------------------------------------
/** @param {Career} c @param {Buy} k */
export function canBuy(c, k) {
  const f = fame(c), at = school(c);
  if (!f || !at || f.buys[k] || f.cash < BUYS[k].cost) return false;
  if (k === 'family') return !!ahead(c, BIG[at]);
  if (k === 'teamcamp') return c.year < 4;
  return k === 'therapy' || flightAt(c) >= 0;
}
/** The invitational a flight would take the place of, not this week's. @param {Career} c */
const flightAt = (c) => (c.tier === 'hs' && c.part === 'xc' ? c.sched.findIndex((e, i) => i > c.wi && e.type === 'meet' && e.meet.key === 'invite' && !e.meet.guest) : -1);
/** @param {Career} c @param {string} k */
export function buy(c, k) {
  const f = fame(c), b = /** @type {Buy[]} */ (Object.keys(BUYS)).find((x) => x === k);
  if (!f || !b || !canBuy(c, b)) return false;
  if (b === 'flight') {
    const i = flightAt(c), e = c.sched[i], meet = farMeet(c.region, c.season);
    c.sched[i] = { ...e, type: 'meet', meet };
    note(c, `You're flying to the ${meet.name}.`, 'good');
  }
  f.cash -= BUYS[b].cost;
  f.buys[b] = partOf(c);
  return true;
}
/** What was paid for does its part, in the week's training. @param {Career} c @param {Meet | null} meet the race you go to */
export function fameWeek(c, meet) {
  const f = fame(c);
  if (!f) return;
  turned(c, f);
  const at = school(c), a = c.ath;
  if (f.help && canHelp(c)) a.fatigue += TUNE.helpTired; // (hours on your feet)
  if (!at) return;
  if (f.buys.therapy === partOf(c)) { ensureBody(a); recoverBody(a, TUNE.unload); }
  if (f.buys.family && meet && BIG[at].includes(meet.key)) { a.morale += TUNE.family; delete f.buys.family; note(c, 'Your family came to watch.', 'good'); }
  if (f.buys.teamcamp && !f.buys.teamcamp.startsWith(`${c.season}:`)) { a.morale += TUNE.teamcamp; delete f.buys.teamcamp; note(c, 'A week at camp with the team before the season.', 'good'); }
}
/** The week's days, without what a deal takes: a Saturday at the store, or most of a week with the kids. @param {Career} c @param {Week} wk @returns {Week} */
export function fameDays(c, wk) {
  const f = fame(c);
  if (!f || !f.deals.length || wk.raceWeek) return wk;
  const asks = f.deals.flatMap((d) => d.asks);
  let days = wk.days;
  if (asks.some((a) => kidsWeek(c, a))) days = days.map((d) => ({ ...d, mi: Math.round(d.mi * TUNE.kids) }));
  if (asks.some((a) => a.k === 'store' && a.by <= f.w)) days = days.map((d, i) => (i === 5 ? { ...d, s: 'rest', mi: 0 } : d));
  return days === wk.days ? wk : { ...wk, days, miles: days.reduce((s, d) => s + d.mi, 0) };
}

// --- the week, the years ----------------------------------------------------------
/** High school or college is over: its deals end, and offers a state held back can be signed. @param {Career} c @param {Fame} f */
function turned(c, f) {
  if (f.tier === c.tier) return;
  if (c.tier === 'pro' && f.deals.some((d) => d.id === 'shoes')) note(c, `Your deal with ${DEALS.shoes.who} ended when you signed with a club.`);
  f.deals = []; f.asked = {}; f.said = null; f.post = 'none';
  for (const k of /** @type {const} */ (['family', 'teamcamp'])) if (f.buys[k]) f.cash += BUYS[k].cost;
  f.buys = {};
  // (those that waited are college deals now, at what college pays, and don't ask twice this year; a shoe brand keeps to its first word)
  f.offers = c.tier === 'college' ? f.offers.filter((o) => o.wait).map((o) => ({ id: o.id, pay: o.id === 'shoes' ? o.pay : DEALS[o.id].college, till: f.w + TUNE.stands + 2, ...(o.less ? { less: o.less } : {}) })) : [];
  for (const o of f.offers) f.asked[o.id] = c.season;
  f.tier = c.tier;
}
/** Last week's changes to it, and a little of it gone: it drifts back to where everyone starts. @param {Fame} f */
function auraNow(f) {
  const was = f.aura ?? TUNE.aura, sum = (f.aur ?? []).reduce((s, x) => s + x.d, 0);
  return +Math.min(100, Math.max(0, was + sum - (sum ? 0 : (was - TUNE.aura) * TUNE.auraFade))).toFixed(2);
}
/** The week is over: who came and who left, the deals, and anyone new who asks. Called before the week moves on.
 * @param {Career} c @returns {string[]} news */
export function followWeek(c) {
  const f = fame(c);
  if (!f) return [];
  turned(c, f);
  const part = partOf(c), e = c.sched[c.wi], raced = c.history.length > f.seen;
  let list = [...fromRaces(c, f), ...(f.talk ?? []).map(({ t, d }) => ({ t, d })), ...posted(c, f), ...helped(c, f), ...kept(c, f)];
  for (const { t, a } of f.talk ?? []) if (a) (f.aur ??= []).push({ t, d: a });
  delete f.talk;
  if (!list.length && !raced && !(e?.type === 'meet' && !meetSkipped(c, e))) list = [{ t: 'A quiet week', d: -Math.round(f.n * TUNE.quiet) }];
  f.n = Math.max(0, f.n + list.reduce((s, x) => s + x.d, 0));
  f.last = list.filter((x) => x.d);
  f.aura = auraNow(f);
  if (f.buys.therapy !== part || c.wi >= c.sched.length - 1) delete f.buys.therapy;
  if (f.buys.flight !== part) delete f.buys.flight;
  // (a family trip to a meet that has gone by without you is paid back)
  const at = school(c);
  if (at && f.buys.family && !ahead(c, BIG[at], c.wi + 1)) { f.cash += BUYS.family.cost; delete f.buys.family; }
  f.w++;
  f.offers = f.offers.filter((o) => o.wait || o.till >= f.w);
  const id = newOffer(c, f);
  if (!id) return [];
  return [f.offers.at(-1)?.wait ? `${DEALS[id].who} would like a deal with you. It has to wait until high school is over.` : `${DEALS[id].who} would like a deal with you.`];
}
/** A deal can be signed that came with the week just gone. @param {Career} c */
export const newDeal = (c) => { const f = fame(c); return !!f && f.offers.some((o) => !o.wait && o.till === f.w + TUNE.stands); };

/** What goes into a pro winter's savings: what you saved, once, and a little more with a first contract if enough people
 * follow you. @param {Career} c @param {number} lvl the contract @param {boolean} first no pro winter before it */
export function toPro(c, lvl, first) {
  const f = fame(c);
  if (!f) return 0;
  turned(c, f);
  let d = 0;
  if (first && !f.moved) { d += Math.min(TUNE.saved, Math.round(f.cash)); f.cash = 0; f.moved = 1; }
  if (lvl > 0 && !f.first) { if (f.n >= TUNE.bonusAt) d += TUNE.bonus; f.first = 1; }
  return d;
}
/** A save read back: anything odd put right. @param {Career} c */
export function mendFame(c) {
  const f = /** @type {Partial<Fame> | null | undefined} */ (c.fame);
  if (f === undefined) return;
  if (!f || typeof f !== 'object' || c.mp || c.coached) { delete c.fame; return; }
  for (const k of /** @type {const} */ (['n', 'w', 'cash', 'seen'])) if (!Number.isFinite(f[k])) f[k] = k === 'seen' ? c.history.length : 0;
  f.seen = Math.min(Number(f.seen), c.history.length);
  f.tier ??= c.tier; f.post = typeof f.post === 'string' ? f.post : 'none';
  if (!Array.isArray(f.last)) f.last = [];
  if (!Array.isArray(f.aur)) f.aur = [];
  if (!Array.isArray(f.helped)) f.helped = [];
  if (!Array.isArray(f.talk)) delete f.talk;
  f.aura = Number.isFinite(f.aura) ? Number(f.aura) : TUNE.aura;
  f.deals = (Array.isArray(f.deals) ? f.deals : []).filter((d) => d && Object.hasOwn(DEALS, d.id) && Array.isArray(d.asks));
  f.offers = (Array.isArray(f.offers) ? f.offers : []).filter((o) => o && Object.hasOwn(DEALS, o.id));
  for (const k of /** @type {const} */ (['asked', 'buys'])) if (!f[k] || typeof f[k] !== 'object') f[k] = {};
  if (!f.signed || typeof f.signed !== 'object') f.signed = { s: c.season, d: 0 };
}
