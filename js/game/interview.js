// The interview at the finish after a race that mattered: a title, a real record, a rival beaten for the first time, a first
// race with a pro contract, or a bad day as the favorite. Two or three questions about what happened in that race, and four
// ways to answer (ui/interview.js, drawn by render/interviewStage.js). What you say goes in the diary, moves your morale a little and,
// with followers, brings some of them and some aura the week after (followers.js); no race or rating looks at it.

import { clamp, hashStr, fmtTime, ordinal } from '../util.js';
import { ovr, shortName } from '../sim/athlete.js';
import { note } from './career.js';
import { tookRecord } from './records.js';
import { active } from './rivals.js';
import { talked } from './followers.js';

/** @typedef {import('./f2types.js').Career} Career */
/** @typedef {import('./f2types.js').Race} Race */
/** @typedef {import('./f2types.js').Meet} Meet */
/** @typedef {import('./f2types.js').Runner} Runner */
/** @typedef {import('./career.js').Result} Row */
/** @typedef {'world' | 'nation' | 'state' | 'record' | 'pro' | 'rival' | 'lost'} Why */
/** @typedef {'humble' | 'confident' | 'funny' | 'honest'} Tone */
/** This season's interviews: what each was about, how many ever, and the race the last one was after.
 * @typedef {{ s: number, n: number, seen: string[], done: string[], last?: string }} Press */
/** @typedef {{ ask: string, say: { k: Tone, t: string }[] }} Question */
/** @typedef {{ id: string, why: Why, from: string, qs: Question[] }} Interview */
/** A question and its four answers, in the order of TONES. NAME, HE, HIS, HIM: the runner it's about; X: what is filled in. @typedef {[string, string, string, string, string]} Lines */

export const TONES = /** @type {Tone[]} */ (['humble', 'confident', 'funny', 'honest']);
/** whether careers have them: not yet, the look is being chosen (ui/interview.js) */
export const INTERVIEWS = false;
/** what each way of answering does to your morale, after a good day and after a bad one @type {Record<Tone, [number, number]>} */
const MOOD = { humble: [0.01, 0.02], confident: [0.015, 0.005], funny: [0.01, 0.01], honest: [0.01, 0.03] };
/** at most this many a season, and this many of the smaller reasons */
const MOST = 3, SMALL = 2;
/** @type {Record<string, 'state' | 'nation' | 'world'>} the meets whose winner is asked */
const TITLES = {
  state: 'state', istate: 'state', tstate: 'state', worlds: 'world',
  nationals: 'nation', brooks: 'nation', tnats: 'nation', inbni: 'nation', tncaa: 'nation', incaa: 'nation', trials: 'nation', tusa: 'nation', iusa: 'nation',
};
/** @type {Record<Why, string>} who asks */
const FROM = { world: 'The TV crew', nation: 'A running magazine', state: 'The local paper', record: 'A running magazine', pro: 'A running magazine', rival: 'The local paper', lost: 'The local paper' };

/** The first question, by what it's about. @type {Record<Why, Lines[]>} */
export const FIRST = {
  world: [
    ["You're the best in the world. Has it sunk in?", 'Not yet. I want to find everyone who got me here.', "It will. I've said it since I was a kid.", "Ask me when I can feel my legs.", "No. I keep waiting for someone to pass me."],
    ['What goes through your head at a finish like that?', 'Home, and everyone up at this hour to watch.', "That I'd like to do it again.", 'Mostly where the water is.', 'Relief. I was scared of today for a month.'],
  ],
  nation: [
    ['Best in the country. Did you think you could win it?', 'My coach did, and that was enough for me.', 'Yes. I came here to win.', 'I thought I could find the course. The rest was a bonus.', 'Some mornings I did, but not this one.'],
    ['When did you know you had it?', 'Not until the line. This field is too good.', "When I looked back and they weren't there.", 'When someone handed me a banana.', "I never did. I was hanging on the whole way."],
    ['Has it sunk in yet?', "It's for everyone who ran those miles with me.", "It has, and I'd like another one.", "No, but I've sunk. I may need a hand up.", 'Not really. I was so nervous I barely slept.'],
  ],
  state: [
    ['How does it sound to be called state champion?', 'It sounds like my whole team.', "Like something I've been saying all year.", "Good. Say it again, slower. Someone's filming.", "Strange. I wasn't sure I'd ever hear it."],
    ['Who is this one for?', 'Everyone I run with every morning.', 'For me. I wanted it.', 'My alarm clock. It never missed a day.', 'My coach. I wanted to quit in the summer.'],
    ['When did you know you had it?', 'When I heard my team yelling. They got me here.', 'At the start line.', "About now, if you tell me it's official.", "I didn't. I thought they were right behind me."],
  ],
  record: [
    ['That time is a record here. Did you know you were on it?', 'No. I was only racing the people next to me.', 'I knew at halfway.', "I can't do math when I run.", 'I heard someone yell it, and then it hurt more.'],
    ['Nobody has run that fast here. Can you go faster?', 'With a field like that on a day like this, maybe.', 'Yes.', 'Not today.', "I don't know. That was all I had."],
  ],
  pro: [
    ['Your first race as a pro. What was different?', 'Not much. The same people taught me to do this.', "Nothing. I've belonged here for a while.", 'I read my contract twice. It still says I have to run.', 'I was nervous. Someone is paying for this now.'],
    ['You have a contract now. Did you feel it today?', 'I felt lucky, mostly.', 'I felt fast.', 'Only in my shoes, because they finally match.', 'Yes. I thought about it more than the race.'],
  ],
  rival: [
    ['You had never beaten NAME before. What changed?', "Nothing. HE's still the one everyone looks for.", 'I got better.', 'HE finally had an off day. I sent flowers.', "I stopped running HIS race. It took me long enough."],
    ['NAME always had the better of you. Not today. How?', 'HE made me this good. I mean that.', "That's how it's going to be now.", "I've had so much practice finishing behind HIM.", "I don't know yet. I was sure HE'd come back at me."],
  ],
  lost: [
    ['A lot of people picked you today. What happened?', 'The people in front of me ran a great race.', "A bad day. It won't be like this next time.", 'I was picked? Someone should have told my legs.', 'I had nothing today, and I knew it early.'],
    ['You were the favorite, and you came in X. How do you feel?', 'Happy for the people who beat me. They earned it.', "Angry. I'll be back.", 'Like the favorite at finding a chair.', 'Bad. I let the pressure get to me.'],
  ],
};
/** What happened in the race. @type {Record<string, Lines[]>} */
export const FACTS = {
  fell: [['You went down out there. What did you think?', 'That my team was counting on me to get up.', 'That I still had time.', 'That the grass here is very nice up close.', "That it was over. It took me a while to believe it wasn't."]],
  hillGood: [["You went hard up X and passed people. Was that the plan?", 'My coach said to be patient until there, so I was.', "Yes. Nobody climbs like I do.", 'I wanted it to be over sooner.', "Not really. I felt good and hoped it would last."]],
  hillBad: [['Why did X cost you places?', 'Others ran it better. I can learn from that.', "It won't next time.", 'I took in the view.', 'I went into it too hard. That was my mistake.']],
  went: [['When NAME made a move you went too. Were you sure?', 'HE pulled me along. I only had to hang on.', "Yes. I wasn't going to let HIM go.", "No, but my legs didn't ask me.", 'No. I thought it was too early for me.']],
  letGo: [['NAME made a move and you let HIM go. Why?', 'HE was stronger there, and good for HIM.', 'I had my own plan, and I trust it.', 'I waved. HE was in a hurry.', "I couldn't go. I wish I had tried."]],
  sent: [['You went with X to go. Was that the plan?', 'My team was right there yelling. I just listened.', 'I knew nobody could follow.', 'The plan was to go later, but I counted wrong.', 'No. I was scared of a sprint.']],
  close: [['X at the line. Did you know who had it?', 'No. It could have gone either way.', 'I knew.', 'I closed my eyes, so you tell me.', 'No, and I thought I had lost it.']],
  closeLost: [['X short at the line. What does that feel like?', 'We pushed each other to that. It was a good race.', "It means I'm close.", 'I should have grown a longer nose.', 'It hurts. I started my kick too late.']],
  late: [['You passed X people in the last part of the race. How?', 'I kept thinking of my team.', 'I had more left than they did.', 'I heard there was food at the finish.', "I'd gone out slower than I wanted. It worked out."]],
  faded: [['You lost X places late. What went wrong?', 'They finished well. I have to learn from them.', 'I went for it, and I would again.', 'I was being polite.', 'I went out too fast. I knew better.']],
  hot: [['It was X out there. How did you handle it?', 'The same way everyone else did.', 'I like it hot.', "I'm about half water now. It's all on my shirt.", 'Badly. I should have had more to drink.']],
  cold: [['X at the start. How do you get ready for that?', 'My teammates and I stood very close together.', "I don't mind. It bothers the others more.", "I haven't felt my hands since breakfast.", 'I kept my gloves on, and I still went out stiff.']],
  rain: [['What was it like out there in the rain?', 'The same for all of us. We got through it.', 'My kind of day.', 'I have a lot of the course in my shoes.', 'Slippery. I was careful in every turn.']],
  windy: [['How much did the wind matter?', 'I got to hide behind some very good runners.', 'Not to me.', "I ran one mile and the wind ran the other.", 'A lot. I was alone in it for too long.']],
};
/** When there's little else to ask. @type {Lines[]} */
export const NEXT = [
  ["What's next?", 'Back to work with my team on Monday.', 'More of this.', 'Pancakes.', "Rest. I've been more tired than I've said."],
  ['What would you tell someone starting out?', 'Find good people to run with.', "Believe you'll win, and then do the work.", 'Double knot your shoes.', 'It gets hard. It still does for me.'],
  ['What did your coach say before the start?', 'To look after each other out there.', 'Nothing, because we both knew.', '"Go left at the big tree."', 'To calm down, and I needed to hear it.'],
];
/** the facts worth most first */
const ORDER = ['fell', 'close', 'closeLost', 'sent', 'hillGood', 'went', 'faded', 'late', 'hillBad', 'letGo', 'rain', 'hot', 'cold', 'windy'];

/** @param {Career} c @returns {Press} */
const press = (c) => { const p = c.press; return p?.s === c.season && Array.isArray(p.seen) && Array.isArray(p.done) ? p : { s: c.season, n: p?.n ?? 0, seen: [], done: [], ...(p?.last ? { last: p.last } : {}) }; };
/** @param {Row} h a race day */
const dayOf = (h) => `${h.s}:${h.track ? (h.indoor ? 'i' : 't') : 'x'}:${h.week}`;

/** What it's about, the biggest first, or null. @param {Career} c @param {Race} race @param {Row} h @param {Runner} P @returns {{ why: Why, who?: Runner } | null} */
function reason(c, race, h, P) {
  const title = h.place === 1 && !h.jv && Object.hasOwn(TITLES, h.key) ? TITLES[h.key] : null;
  if (title) return { why: title };
  if (tookRecord(c, h)) return { why: 'record' };
  if (c.tier === 'pro' && !!c.pro?.lvl && c.history.filter((x) => x.tier === 'pro' && !!x.place).length === 1) return { why: 'pro' };
  // (beaten at last: this was the first win in four meetings or more)
  const ids = new Set(active(c).map((rv) => rv.ath.id)), who = race.runners.find((r) => { const o = c.h2h[r.ath.id]; return ids.has(r.ath.id) && r.place > P.place && o?.w === 1 && o.l >= 3; });
  if (who) return { why: 'rival', who };
  const mine = ovr(P.ath.a);
  if (P.place > 5 && !h.jv && Object.hasOwn(TITLES, h.key) && !race.runners.some((r) => r !== P && ovr(r.ath.a) >= mine)) return { why: 'lost' };
  return null;
}
/** What happened, for the questions: the fact, whom it's about, and what is filled in. @param {Race} race @param {Runner} P @returns {{ k: string, who?: Runner, x?: string }[]} */
function facts(race, P) {
  /** @type {{ k: string, who?: Runner, x?: string }[]} */
  const out = [];
  const T = P.tally, time = Number(P.time), res = race.results().map((x) => x.r), i = res.indexOf(P);
  if (P.falls) out.push({ k: 'fell' });
  const gap = (/** @type {Runner | undefined} */ r) => (r?.time ? Math.abs(r.time - time) : Infinity);
  const secs = (/** @type {number} */ d) => `${d < 0.05 ? 'Less than 0.1' : d.toFixed(1)} s`;
  if (P.place === 1 && gap(res[1]) < 1) out.push({ k: 'close', x: secs(gap(res[1])) });
  if (P.place === 2 && gap(res[0]) < 1) out.push({ k: 'closeLost', x: secs(gap(res[0])) });
  if (T?.go != null && T.go >= 250 && P.place <= 3) out.push({ k: 'sent', x: `${Math.round(T.go / 50) * 50} m` });
  const hill = T?.hills.filter((o) => o.p0 != null && o.p1 != null && o.name).map((o) => ({ name: o.name, att: o.att, d: Number(o.p0) - Number(o.p1) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  if (hill && hill.att && hill.d >= 3) out.push({ k: 'hillGood', x: hill.name });
  if (hill && hill.d <= -4) out.push({ k: 'hillBad', x: hill.name });
  for (const m of [...(T?.moves ?? [])].reverse()) {
    const who = race.runners.find((r) => r.ath.id === m.id);
    if (!who || Math.abs(who.place - P.place) > 8) continue;
    if (m.went && who.place > P.place) { out.push({ k: 'went', who }); break; }
    if (!m.went && who.place < P.place) { out.push({ k: 'letGo', who }); break; }
  }
  const was = P.kmPlace.at(-1);
  if (was && i >= 0 && was - P.place >= 5) out.push({ k: 'late', x: String(was - P.place) });
  if (was && P.place - was >= 5) out.push({ k: 'faded', x: String(P.place - was) });
  const temp = race.forecast?.temp;
  if (race.forecast?.rain0) out.push({ k: 'rain' });
  if (temp != null && temp >= 26) out.push({ k: 'hot', x: `${Math.round(temp * 1.8 + 32)}°F` });
  if (temp != null && temp <= 1) out.push({ k: 'cold', x: `${Math.round(temp * 1.8 + 32)}°F` });
  if (race.wind && race.wind.speed >= 6 && !race.course.track) out.push({ k: 'windy' });
  return out.sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k));
}
/** @param {Career} c @param {Lines} L @param {Runner} [who] @param {string} [x] @returns {Question} */
function fill(c, L, who, x = '') {
  const f = c.sex === 'F', he = f ? 'she' : 'he', name = who ? shortName(who.ath) : '';
  const put = (/** @type {string} */ s) => {
    const t = s.replace(/\bNAME\b/g, name).replace(/\bHIS\b/g, f ? 'her' : 'his').replace(/\bHIM\b/g, f ? 'her' : 'him').replace(/\bHE\b/g, he).replace(/\bX\b/g, x);
    return t.charAt(0).toUpperCase() + t.slice(1).replace(/([.?!] )([a-z])/g, (_m, a, b) => a + b.toUpperCase());
  };
  return { ask: put(L[0]), say: TONES.map((k, i) => ({ k, t: put(L[i + 1]) })) };
}

/**
 * The interview after this race, or null: two or three a season, never after two races in a row, and the smaller reasons leave
 * room for the big ones. The race must be recorded. Asked again for the same race it is the same one.
 * @param {Career} c @param {Race} race @param {Meet} meet @returns {Interview | null}
 */
export function interviewAfter(c, race, meet) {
  const P = race.runners.find((r) => r.ath.id === 'me'), h = c.history.at(-1);
  if (!P?.time || race.relay || c.mp || c.coached || !h || h.key.replace(/-jv$/, '') !== meet.key || h.place !== P.place) return null;
  const p = press(c), id = `${dayOf(h)}:${h.key}:${h.event ?? ''}`, old = p.seen.includes(id), R = reason(c, race, h, P);
  if (!R || p.done.includes(id)) return null;
  if (!old) {
    const day = dayOf(h), before = c.history.findLast((x) => !!x.place && dayOf(x) !== day);
    if (p.last === day || (before && p.last === dayOf(before)) || p.seen.length >= (R.why === 'world' || R.why === 'nation' || R.why === 'state' ? MOST : SMALL)) return null;
    p.seen.push(id); p.n++; p.last = day;
  }
  c.press = p;
  const k = (hashStr(`${c.seed}|press`) >>> 0) + p.n;
  const pick = (/** @type {Lines[]} */ L) => L[k % L.length];
  const qs = [fill(c, pick(FIRST[R.why]), R.who, ordinal(P.place)), ...facts(race, P).slice(0, 2).map((f) => fill(c, pick(FACTS[f.k]), f.who, f.x))];
  if (qs.length < 3) qs.push(fill(c, pick(NEXT)));
  return { id, why: R.why, from: FROM[R.why], qs };
}
/**
 * What you said, a tone for each question answered (fewer when you left): the last goes in the diary, and people talk about it.
 * @param {Career} c @param {Interview} x @param {Tone[]} said @returns {{ fans: number, mood: number }} how many more will follow you, and what it did to your morale
 */
export function answered(c, x, said) {
  const p = press(c), none = { fans: 0, mood: 0 }, bad = x.why === 'lost';
  if (p.done.includes(x.id)) return none;
  p.done.push(x.id); c.press = p;
  const lines = said.slice(0, x.qs.length).flatMap((k, i) => { const s = x.qs[i].say.find((o) => o.k === k); return s ? [{ ask: x.qs[i].ask, ...s }] : []; }), last = lines.at(-1);
  if (!last) return none;
  note(c, `Asked "${last.ask}" you said: "${last.t}"`);
  let fans = 0; for (const l of lines) fans += talked(c, l.k, l.t, bad);
  const was = c.ath.morale; c.ath.morale = clamp(was + lines.reduce((t, l) => t + MOOD[l.k][+bad], 0), 0, 1);
  return { fans, mood: c.ath.morale - was };
}
/** The race in a line, over the questions: 1st, 15:12.4, State championship. @param {Race} race @param {Meet} meet */
export function headline(race, meet) {
  const P = race.runners.find((r) => r.ath.id === 'me');
  return P?.time ? { place: ordinal(P.place), line: `${fmtTime(P.time)}, ${meet.name}` } : null;
}
