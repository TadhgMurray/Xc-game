// Racing a career meet live with a league friend. When your career is at a cross country meet
// and a friend in one of your leagues is at the same meet right now (same season, week, meet,
// course and division), the week card says so and offers to race it together. Whoever asks
// first hosts: their game builds the race from their own career (the friend in it as a person,
// not the computer), sends the field to the friend's game, and runs the race; it is the online
// race from Race friends (js/ui/multi.js netHooks) from there. Both careers record the result.
//
// Topics: the league room ('harrier-L<code>') only uses presence; the race room uses the race
// topics (lobby, hello, input, snap, bye) and 'field', the field in pieces.

import { esc, hashStr, RNG, clamp, ordinal, gapS } from '../util.js';
import { Race } from '../sim/race.js';
import { fullName } from '../sim/athlete.js';
import { courseById, DIVISIONS } from '../data/courses.js';
import * as K from '../game/career.js';
import * as LG from '../game/league.js';
import { ATTR, rec } from '../game/netCheck.js';
import { KIT_KEYS, tagColor } from '../game/multi.js';
import { activeProfile, loadProfiles, profileById, publicId } from '../game/profiles.js';
import { pickTransport } from '../net/transport.js';
import { HostSession, GuestSession } from '../net/session.js';
import { makePid } from '../net/protocol.js';
import { holdSeat } from '../net/seat.js';
import { whoAmI } from '../net/account.js';
import { bindMeetSpeed, measureFor, meetSpeed, showMeetSpeed } from './netSpeed.js';
import { CHECKS, sameCheck, sentCheck } from './quickMulti.js';
import { netHooks } from './multi.js';
import { runRace, autoRest } from './raceScreen.js';
import { aheadMeet } from './aheadMeet.js';
import { runOut } from './runOut.js';
import { hub, careerScreen, setHubExtra } from './career.js';
import { autoSync } from './profile.js';
import { onPage, q, or, BIG, bandPage } from './pageKit.js';
import { okEasy } from '../sim/easyRace.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('../sim/types.js').Sex} Sex */
/** @typedef {import('../net/protocol.js').Msg} Msg */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {{ uid: string, n: string, e: object | null, host: string | null, code: string }} Friend a league friend at this meet */
/** @typedef {import('../game/career.js').Meet} Meet */
/** @typedef {import('../sim/types.js').DivKey} DivKey */
/** @typedef {{ leave(): void, presence(p: object): void, onPeers(fn: (list: Peer[]) => void): void }} Chan */
/** @typedef {{ pid?: string, uid?: unknown, mk?: string, n?: unknown, e?: unknown, host?: unknown } | null} Peer */
/** @typedef {Awaited<ReturnType<typeof whoAmI>>} Me */

const CHUNK = 12000;
/** the meet a career is at, as a key both games make the same, or null @param {Career} c */
export const meetKey = (c) => {
  const e = K.current(c);
  if (e?.type !== 'meet' || e.meet.track || K.meetSkipped(c, e) || c.wi >= c.sched.length || c.phase) return null;
  return [c.season, e.week, e.meet.key, e.meet.course, K.divFor(c.tier, c.sex)].join('|');
};
/** @param {string} code @param {string} mk */
const roomFor = (code, mk) => 'LV' + code + hashStr(mk).toString(36).toUpperCase();
/** @param {App} app @param {Career} c @param {string} title @param {Line[]} lines */
const backToHub = (app, c, title, lines) => hub(app, c, { title, lines });

// --- who else is at this meet: presence in each league's room -----------------------------------------
/** @type {{ mk: string | null, chans: Chan[], peers: Map<string, Friend[]>, me: { pid: string, host: string | null } | null, onChange: (() => void) | null }} */
const watch = { mk: null, chans: [], peers: new Map(), me: null, onChange: null };
/** @param {Peer} p @param {string} uid @param {string} mk */
const isHere = (p, uid, mk) => !!p && p.pid !== watch.me?.pid && p.mk === mk && typeof p.uid === 'string' && p.uid !== uid;
/** in the league, as it was last read @param {{ uid: string, code: string }} f */
const isMember = (f) => { const L = LG.loadLeagues().list.find((x) => x.code === f.code); return !!L && (!L.cache || L.cache.members.includes(f.uid)); };
/** someone here isn't on the list: they may have joined since it was read. It is read again, once for each @param {Friend[]} here */
async function readAgain(here) {
  const strange = here.filter((f) => !isMember(f) && !asked.has(f.code + f.uid));
  if (!strange.length) return;
  for (const f of strange) asked.add(f.code + f.uid);
  const { syncLeagues } = await import('./league.js');
  await syncLeagues(); await syncLeagues({ force: true }); // (one that was on its way may have been too early)
  watch.onChange?.();
}
const asked = /** @type {Set<string>} */ (new Set());
/** @param {NonNullable<Peer>} p @param {string} code @returns {Friend} */
const friendOf = (p, code) => ({ uid: String(p.uid), n: or(p.n, '').slice(0, 40), e: LG.cleanEntry(p.e),
  host: typeof p.host === 'string' && /^[A-Za-z0-9]{4,40}$/.test(p.host) ? p.host : null, code });
/** @param {Career} c */
async function watchMeet(c) {
  const mk = meetKey(c);
  if (mk === watch.mk) return;
  for (const ch of watch.chans) try { ch.leave(); } catch { /* gone */ }
  watch.chans = []; watch.peers = new Map(); watch.mk = mk;
  if (!mk) return;
  const me = await whoAmI(), s = LG.loadLeagues();
  if (!me || !s.list.length || watch.mk !== mk) return;
  const tr = await pickTransport();
  if (!tr) return;
  const mine = { pid: makePid(), uid: me.uid, mk, n: fullName(c.ath), e: LG.entryFromCareer(c), host: null };
  watch.me = mine;
  for (const L of s.list) {
    try {
      /** @type {Chan} */
      const ch = await tr.open('L' + L.code);
      if (watch.mk !== mk) { ch.leave(); return; }
      ch.onPeers((list) => {
        const here = list.filter((p) => isHere(p, me.uid, mk)).map((p) => friendOf(/** @type {NonNullable<Peer>} */ (p), L.code));
        watch.peers.set(L.code, here); void readAgain(here);
        watch.onChange?.();
      });
      ch.presence(mine);
      watch.chans.push(ch);
    } catch (e) { console.warn('league room', e); }
  }
}
/** @param {string | null} room */
const setHosting = (room) => {
  if (!watch.me) return;
  watch.me.host = room;
  for (const ch of watch.chans) try { ch.presence(watch.me); } catch { /* gone */ }
};
const friendsHere = () => [...watch.peers.values()].flat().filter((p) => p.e && isMember(p));

// the week card's line about friends at this meet
setHubExtra((/** @type {App} */ app, /** @type {Career} */ c) => {
  watchMeet(c); void autoSync().then(() => watch.onChange?.()); // (a friend may have run this meet since)
  if (!LG.loadLeagues().list.length) return null;
  const paint = () => {
    const el = q('#lg-live'), was = q('#lg-in');
    if (!el || !was) return;
    // (told before the race, not after: it is in the table already)
    const meet = meetKey(c) ? K.meetOf(K.current(c)) : null, got = meet ? LG.alreadyIn(c, meet) : [];
    was.hidden = !got.length;
    was.innerHTML = got.map(({ n, r }) => `League: already decided against <b>${esc(n)}</b>, you ${r.me < r.th ? 'won' : 'lost'}${r.d < 0.05 ? ' on the line' : ` by ${gapS(r.d)}`}.`).join('<br>');
    const f = friendsHere().at(0);
    el.hidden = !f;
    if (f) el.innerHTML = `<span><b>${esc(f.n)}</b> from your league is at this meet right now.</span><button class="btn small go" \
data-act="lg-live">${f.host ? 'Join their live race' : 'Race it live together'}</button>`;
  };
  watch.onChange = paint;
  setTimeout(paint, 0);
  return {
    head: '<div id="lg-live" class="lg-live" hidden></div>', atMeet: '<p id="lg-in" class="wk-where" hidden></p>',
    /** @param {string | undefined} act */
    onAct(act) {
      if (act !== 'lg-live') return false;
      const f = friendsHere().at(0);
      if (!f) app.toast('They\'ve gone.');
      else if (f.host) joinLive(app, c, f);
      else hostLive(app, c, f);
      return true;
    },
  };
});

/** the meet this career is at (a live race is only offered at one) @param {Career} c */
const meetNow = (c) => {
  const meet = K.meetOf(K.current(c));
  if (!meet) throw new Error('leagueLive: not at a meet');
  return meet;
};

// --- the field, sent to the friend's game ------------------------------------------------------------------
/** @typedef {import('../sim/types.js').Team} Team */
/** @typedef {import('../sim/types.js').Athlete} Athlete */
/** a runner as the field sends them @typedef {Pick<Athlete, 'id' | 'first' | 'last' | 'sex' | 'age' | 'nation' | 'a' | 'tactic' | 'look' | 'league'>} Ath */
/**
 * The race as the friend's game needs it. Runner order is the race's; the host's own runner goes
 * out under their league id.
 * @param {Pick<Race, 'teams' | 'runners' | 'course' | 'divKey' | 'D' | 'meetName' | 'scoring' | 'forecast' | 'seed' | 'cfg'>} race
 * @param {{ hostUid: string, guestUid: string }} who
 */
export function packField(race, { hostUid, guestUid }) {
  /** @type {Record<string, Team>} */
  const teams = {};
  for (const [id, t] of Object.entries(race.teams)) teams[id] = { id: t.id, name: t.name, short: t.short, colors: t.colors, kitStyle: t.kitStyle ?? 'plain' };
  const ents = race.runners.map((r) => {
    const a = r.ath, me = a.id === 'me';
    let league = {};
    if (a.league) league = { league: a.league };
    else if (me) league = { league: hostUid };
    // (their day, where the career knows it: form, freshness, and a warm-up or a race run hurt)
    const e = race.cfg.entrants[r.idx];
    return { t: r.teamId, ...(e.dayForm == null ? {} : { df: e.dayForm }), ...(e.freshness == null ? {} : { fr: e.freshness }), ...(r.csPen ? { cp: r.csPen } : {}), a: { id: me ? LG.leagueId(hostUid) : a.id, first: a.first, last: a.last, sex: a.sex, age: a.age, nation: a.nation ? String(a.nation) : null,
      a: a.a, tactic: a.tactic, look: a.look, ...league } };
  });
  return { v: 1, course: race.course.id, div: race.divKey, D: race.D, meet: race.meetName, scoring: race.scoring, fc: race.forecast ?? null, teams, ents,
    hu: hostUid, gu: guestUid, seed: race.seed, ...(race.cfg.easy ? { ez: race.cfg.easy } : {}) };
}
/** @typedef {ReturnType<typeof packField>} Field */
/** @typedef {{ t: string, a: Ath, df?: number, fr?: number, cp?: number }} Ent */
/** a part of their speed gained or lost to the day @param {unknown} v */
const dayOf = (v) => (typeof v === 'number' && isFinite(v) ? clamp(v, -0.12, 0.12) : undefined);
/** the teams, each checked; null if one is off @param {Record<string, Team> | undefined} raw */
function cleanTeams(raw) {
  /** @type {Record<string, Team>} */
  const teams = {};
  for (const [id, t] of Object.entries(raw ?? {})) {
    const e = LG.cleanEntry({ v: 1, first: 'x', last: 'x', sex: 'F', tier: 'hs', a: { end: 50, spd: 50, hil: 50, mud: 50, kck: 50, iq: 50, con: 50 }, team: t });
    if (e?.team.id !== id) return null;
    teams[id] = e.team;
  }
  return teams;
}
/** one runner, checked; null if anything is off @param {Ent} x @param {Record<string, Team>} teams @param {Sex} sex */
function cleanRunner(x, teams, sex) {
  const e = LG.cleanEntry({ v: 1, first: x.a.first, last: x.a.last, sex, tier: 'hs', age: x.a.age, a: x.a.a, tactic: x.a.tactic, look: x.a.look, team: teams[x.t] });
  if (!e) return null;
  const nation = typeof x.a.nation === 'string' && /^[A-Z]{3}$/.test(x.a.nation) ? x.a.nation : null;
  /** @type {Athlete} */
  const a = { id: x.a.id, first: e.first, last: e.last, sex, age: e.age, nation, a: { ...e.a }, pot: 60, tactic: e.tactic, look: e.look, fitness: 0.5, fatigue: 0.2, injury: 0 };
  for (const k of ATTR) a.a[k] = clamp(+x.a.a[k], 15, 99); // unrounded, as the host has them
  if (typeof x.a.league === 'string') a.league = x.a.league.slice(0, 80);
  const df = dayOf(x.df), fr = dayOf(x.fr);
  return { ath: a, teamId: x.t, ...(df == null ? {} : { dayForm: df }), ...(fr == null ? {} : { freshness: fr }) };
}
/** @param {unknown} x */
const badEnt = (x) => {
  const e = /** @type {Partial<Ent> | null} */ (x);
  return !e?.a || typeof e.a.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(e.a.id);
};
/** the runners, each checked; null if one is off @param {Ent[]} list @param {Record<string, Team>} teams @param {Sex} sex */
function cleanRunners(list, teams, sex) {
  const out = [], ids = new Set();
  for (const x of list) {
    if (badEnt(x) || !(x.t in teams) || ids.has(x.a.id)) return null;
    const r = cleanRunner(x, teams, sex);
    if (!r) return null;
    ids.add(x.a.id);
    out.push(r);
  }
  return out;
}
/** @param {Field} f @param {string} course @param {DivKey} div */
const badField = (f, course, div) => typeof f !== 'object' || f.v !== 1 || f.course !== course || f.div !== div || !Array.isArray(f.ents)
  || f.ents.length < 2 || f.ents.length > 400;
/** the field's scoring, checked @param {unknown} x */
const scoringOf = (x) => {
  const s = rec(x);
  if (!s) return undefined;
  const n = Number(s.scorers);
  return n >= 3 && n <= 7 ? { scorers: n | 0, max: clamp(Number(s.max) | 0, n | 0, 9) } : undefined;
};
/**
 * The friend's copy of the race, from the field. Everything is checked; null if anything is off.
 * @param {Field | null} f @param {{ meUid: string, course: string, div: DivKey, again?: boolean }} o
 */
export function unpackField(f, { meUid, course, div, again = false }) {
  if (!f || badField(f, course, div)) return null;
  const C = courseById(course), D = DIVISIONS[div];
  if (!C || C.track) return null;
  const teams = cleanTeams(f.teams);
  const entrants = teams && cleanRunners(f.ents, teams, D.sex);
  if (!teams || !entrants) return null;
  // (again: whoever was in it, the one who built it too, back from a page loaded again)
  const mineToo = again && f.hu === meUid;
  const host = entrants.find((x) => x.ath.id === LG.leagueId(mineToo ? f.gu : f.hu)), mine = entrants.find((x) => x.ath.id === LG.leagueId(meUid));
  if (!host || !mine || (f.gu !== meUid && !mineToo)) return null;
  mine.ath.id = 'me'; delete mine.ath.league; // this game's own runner, as the career expects
  const scoring = scoringOf(f.scoring);
  // the luck of it too: both games then run the same race, and either can go on with it alone
  const race = new Race({ course: C, divKey: div, distance: clamp(+f.D || 5000, 1000, 16000), entrants, teams, playerIds: ['me', host.ath.id], scoring,
    meetName: String(f.meet || '').replace(/[<>]/g, '').slice(0, 60), ...(validForecast(f.fc) ? { forecast: f.fc } : { weather: false }), ...(isInt(f.seed) ? { seed: f.seed } : {}),
    ...(f.ez && okEasy(f.ez) ? { easy: f.ez } : {}) });
  race.runners.forEach((r, i) => { const p = dayOf(f.ents[i].cp); if (p) r.csPen = p; });
  return race;
}
/** @param {unknown} x */
const validForecast = (x) => {
  const fc = /** @type {{ wind?: { speed?: unknown }, phases?: unknown, steps?: unknown } | null} */ (x);
  return !!fc && typeof fc === 'object' && !!fc.wind && typeof fc.wind.speed === 'number' && isFinite(fc.wind.speed) && Array.isArray(fc.phases ?? fc.steps ?? []);
};
/** @typedef {{ send(topic: string, m: object): void }} Sender */
/** @typedef {{ hear(topic: string, fn: (m: Msg & { from: string }) => void): void, hostPid: string | null }} Wire */
/** @typedef {{ id: number, i: number, n: number, d: string }} Piece a piece of the field */
/** @param {Sender} S @param {Field} f */
function sendField(S, f) {
  const s = JSON.stringify(f), n = Math.ceil(s.length / CHUNK), id = (Math.random() * 1e9) | 0;
  for (let i = 0; i < n; i++) S.send('field', { id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
}
/** @param {unknown} x @returns {x is number} */
const isInt = (x) => typeof x === 'number' && Number.isInteger(x);
/** a piece of the field from the host, or null if it is off @param {Msg & { from: string }} m @param {string | null} from @returns {Piece | null} */
const pieceOf = (m, from) => {
  const { id, i, n, d } = m;
  if (m.from !== from || !isInt(id) || !isInt(i) || !isInt(n) || n > 64 || i < 0 || i >= n || typeof d !== 'string' || d.length > CHUNK) return null;
  return { id, i, n, d };
};
/** @param {Wire} S @param {(f: Field) => void} fn */
function hearField(S, fn) {
  /** @type {Map<number, { n: number, got: (string | undefined)[] }>} */
  const parts = new Map();
  S.hear('field', (msg) => {
    const m = pieceOf(msg, S.hostPid);
    if (!m) return;
    const p = parts.get(m.id) ?? { n: m.n, got: new Array(m.n) };
    parts.set(m.id, p); p.got[m.i] = m.d;
    if (p.got.filter((x) => x != null).length !== p.n) return;
    parts.delete(m.id);
    try { fn(JSON.parse(p.got.join(''))); } catch { /* bad field */ }
  });
}

// --- hosting ---------------------------------------------------------------------------------------------
const meProfile = () => { const p = activeProfile(loadProfiles()); return { kit: p.kit }; };
/** whose stats a live race goes in: this career's profile @param {Career} c */
const profOf = (c) => publicId(profileById(c.profile) ?? activeProfile(loadProfiles()));
/** and the friend's account @param {NonNullable<Me>} me @param {string} uid */
const friendProf = (me, uid) => `${me.kind === 'claude' ? 'c' : 'a'}:${uid}`.slice(0, 64);
/** @param {App} app @param {string} room @param {string} [key] */
async function openRoom(app, room, key) {
  const tr = await pickTransport();
  if (!tr) { app.toast('No connection here.'); return null; }
  try { return await tr.open(room, key); } catch { app.toast('Couldn\'t connect. Try again in a moment.'); return null; }
}
/** @param {App} app @param {string} title @param {string} body @param {() => void} onLeave */
function livePage(app, title, body, onLeave) {
  bandPage(app, {
    look: { k: 'plain' }, screen: 'league-live', pageCls: 'mpc-hand',
    crumbs: '<button class="btn ghost small" data-o="leave">← Back</button><span class="tag">Live with your league</span>',
    title: esc(title), body: `<div class="pl pad" id="lv-body">${body}</div>`,
  });
  onPage({ sel: '[data-o=leave]', click: onLeave });
}
/** the race's view made on while you wait: the career's page began it, and lets go of it once left @param {Career} c */
const liveAhead = (c) => { aheadMeet(c, (k) => K.meetSetup(k, meetNow(k))); };
/** @param {string} html */
const setBody = (html) => { const b = q('#lv-body'); if (b) b.innerHTML = html; };

/** @typedef {{ pid: string, host?: boolean, ready?: boolean, name: string, kit: string }} LobbyPlayer */
/** this game's uniform, as its session has it @param {{ me: { kit: string } | null }} S */
const myKit = (S) => /** @type {{ kit: string }} */ (S.me).kit;
/** @typedef {Race & { _done?: boolean }} LiveRace a league race, once it has been recorded (_done) */
/**
 * Host a live race: build it from this career, send it, and go once the friend's game has it.
 * @param {App} app @param {Career} c @param {Friend} friend
 */
async function hostLive(app, c, friend) {
  const meet = meetNow(c), room = roomFor(friend.code, String(meetKey(c)));
  const chan = await openRoom(app, room);
  if (!chan) return;
  const me = /** @type {NonNullable<Me>} */ (await whoAmI());
  const S = new HostSession(chan, { pid: makePid(), code: room, me: { name: fullName(c.ath), ...meProfile() }, kits: KIT_KEYS, ok: CHECKS,
    setup: { kind: 'xc', place: meet.course, div: K.divFor(c.tier, c.sex), ev: 0, field: 'inv', weather: 'live', seed: 1 } });
  setHosting(room); measureFor(S);
  let started = false;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let waitT;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let resend;
  /** @type {LiveRace | null} */
  let race = null;
  /** @type {string | null} */
  let was = null;
  // back out before the gun: the week hasn't been run, so racing it later mustn't train it twice
  const unrun = () => {
    if (was === null) return;
    /** @type {Record<string, unknown>} */
    const save = c;
    for (const k of Object.keys(save)) delete save[k];
    Object.assign(c, JSON.parse(was));
    was = null;
  };
  const quit = () => { S.close(); setHosting(null); };
  const leave = () => { clearTimeout(waitT); clearInterval(resend); quit(); unrun(); hub(app, c); };
  // they asked at the same moment and host this room too: one of the two games joins the other
  S.onRivalHost(() => { if (!started) { quit(); joinLive(app, c, { ...friend, host: room }); } });
  /** @returns {LobbyPlayer | undefined} */
  const guest = () => /** @type {LobbyPlayer[]} */ (S.list()).find((p) => !p.host);
  const show = () => {
    const g = guest();
    livePage(app, meet.name, `<p>${g ? `<b>${esc(g.name)}</b> is here.` : `Waiting for <b>${esc(friend.n)}</b> to join.`}</p>
      <div class="btn-row"><button class="btn go" id="lv-go" ${g ? '' : 'disabled'} ${BIG}>Start the race</button></div>
      ${meetSpeed(S)}
      <p class="muted mpc-small">Your game runs the race. If they drop out, the computer runs for them.</p>`, leave);
    const b = q('#lv-go');
    if (b) b.onclick = start;
    bindMeetSpeed(S); liveAhead(c);
  };
  const pack = () => packField(/** @type {never} */ (race), { hostUid: me.uid, guestUid: friend.uid });
  S.on('players', () => { if (!started) show(); else maybeGo(); });
  show();
  // build the race, send it, and go once the friend's game has it (or after a wait)
  function start() {
    if (started || !guest()) return;
    started = true;
    was = JSON.stringify(c);
    K.advanceWeek(c);
    const gid = LG.leagueId(friend.uid);
    // setLive's and buildMeet's options are typed by their defaults (null, players = [])
    LG.setLive(friend.uid, /** @type {never} */ (friend.e));
    try { race = K.buildMeet(c, meet, /** @type {never} */ ({ players: [gid] })); } finally { LG.setLive(null); }
    if (!race?.runners.some((r) => r.ath.id === gid)) { // they weren't put in (not plausible after all)
      app.toast('They can\'t be in this race.'); started = false; race = null; return leave();
    }
    sendField(S, pack());
    Object.assign(S.lobby, { ck: sentCheck(race) }); S.broadcast();
    setBody('<p>Sending them the race…</p>');
    waitT = setTimeout(go, 15000);
    resend = setInterval(() => { if (S.closed || S.lobby.ph !== 'lobby') { clearInterval(resend); return; } sendField(S, pack()); }, 3000);
    maybeGo();
  }
  function maybeGo() { if (race && guest()?.ready) go(); }
  function go() {
    if (S.closed || !race || S.lobby.ph !== 'lobby') { clearTimeout(waitT); clearInterval(resend); return; }
    const R = race;
    clearTimeout(waitT); clearInterval(resend);
    was = null; // the race is on: from here it is recorded, however it ends
    const info = S.start((Math.random() * 2 ** 31) | 0);
    /** @type {LobbyPlayer | undefined} */
    const g = /** @type {LobbyPlayer[]} */ (info.players).find((p) => !p.host);
    const P = R.runners.find((r) => r.ath.id === 'me'), Q = R.runners.find((r) => r.ath.id === LG.leagueId(friend.uid));
    if (P) Object.assign(P, { pid: S.pid, pname: fullName(c.ath), tag: tagColor(myKit(S)), prof: profOf(c) });
    if (Q) Object.assign(Q, { pid: g?.pid ?? 'gone', pname: `${Q.ath.first} ${Q.ath.last}`, tag: tagColor(g?.kit ?? 'blue'), prof: friendProf(me, friend.uid) });
    if (Q?.ctrl && !g?.ready) Q.ctrl.auto = true; // their game never got the race: the computer runs for them
    R.live = true; R.league = true;
    const seat = keepSeat(c, R, S, pack());
    const after = () => { seat.stop(); S.reopen(); quit(); finishLive(app, c, R, meet); };
    // (their game goes on with the race if it can; this career has it as the computer runs it from here)
    const onLeave = async () => { seat.stop(); autoRest(R); void S.passOn(); await runOut(app, R); quit(); finishLive(app, c, R, meet); };
    runRace(app, { race: R, mode: 'player', myTeam: K.myTeamForRace(c, meet).id, multi: netHooks(R, S, { host: true, outLabel: 'Back to your career', onLeave }),
      onDone: after, continueLabel: 'Back to the team', onQuit: onLeave });
  }
}
/** the live race is over: record it in the career, either side @param {App} app @param {Career} c @param {LiveRace} race @param {Meet} meet */
function finishLive(app, c, race, meet) {
  if (race._done) return;
  race._done = true;
  /** @type {{ lines: string[] }} */
  const out = K.recordMeet(c, race, meet);
  const P = race.runners.find((x) => x.ath.id === 'me');
  const st = K.nextWeek(c);
  K.saveCareer(c);
  /** @type {Line[]} */
  const lines = [...(P?.time ? [{ t: `${ordinal(P.place)} of ${race.runners.length} in the live race.`, k: P.place <= 3 ? 'good' : '' }] : []),
    ...out.lines.map((t) => ({ t }))];
  if (st === 'season-end') careerScreen(app, c);
  else backToHub(app, c, `${meet.name}, live`, lines);
}

// --- joining ------------------------------------------------------------------------------------------------
/** a page that goes in the middle of the race comes back to it @param {Career} c @param {LiveRace} race @param {HostSession | GuestSession} S @param {Field | null} f */
const keepSeat = (c, race, S, f) => { const mk = meetKey(c); return holdSeat(() => (race.done || !f ? null : { code: S.code, pid: S.pid, key: S.chan.key, kind: 'league', more: { mk, f } })); };
/** (the career is as it was before the week: it is kept once the race is over) @param {App} app @param {import('../net/seat.js').Seat} s */
export async function backToLeagueRace(app, { code, pid, key, more }) {
  const c = /** @type {Career | null} */ (K.loadCareer()), me = await whoAmI(), f = /** @type {Field | undefined} */ (more?.f);
  if (!c || !me || !f || !Array.isArray(f.ents) || meetKey(c) !== more?.mk || !K.meetOf(K.current(c))) return;
  const uid = f.hu === me.uid ? f.gu : f.hu, a = f.ents.find((x) => x?.a?.id === LG.leagueId(uid))?.a;
  if (a) await joinLive(app, c, { uid, n: `${a.first} ${a.last}`.slice(0, 40), e: null, host: code, code: '' }, { pid, key, f });
}
/** @param {App} app @param {Career} c @param {Friend} friend @param {{ pid: string, key?: string, f: Field } | null} [was] the seat they had, and the race */
async function joinLive(app, c, friend, was = null) {
  const meet = meetNow(c), room = String(friend.host);
  const chan = await openRoom(app, room, was?.key);
  if (!chan) return;
  const me = /** @type {NonNullable<Me>} */ (await whoAmI());
  const S = new GuestSession(chan, { pid: was?.pid ?? makePid(), again: !!was, code: room, me: { name: fullName(c.ath), ...meProfile() }, kits: KIT_KEYS, ok: CHECKS, takeover: true });
  /** @type {LiveRace | null} */
  let race = null;
  let started = false;
  /** @param {string} t */
  const off = (t) => { S.close(); backToHub(app, c, 'Live race', [{ t }]); };
  livePage(app, meet.name, `<p>Joining <b>${esc(friend.n)}</b>'s race…</p>`, () => { S.close(); hub(app, c); });
  liveAhead(c);
  /** @type {Field | null} */
  let field = null;
  const hear = (/** @type {Field} */ f) => {
    if (race || started) return;
    field = f;
    race = unpackField(f, { meUid: me.uid, course: meet.course, div: K.divFor(c.tier, c.sex), again: !!was });
    if (!race) return off('Their race didn\'t match yours, so it can\'t be raced live. Race it on your own.');
    S.setMe({ ready: true });
    setBody('<p>Ready. Waiting for them to start.</p><div id="mt-speed"></div>'); showMeetSpeed(S);
  };
  if (was) hear(was.f); else hearField(S, hear);
  if (S.closed) return;
  measureFor(S);
  S.on('lobby', (/** @type {{ ph: string, ck?: number, gv?: number, pl: LobbyPlayer[] }} */ L) => {
    if (!started) showMeetSpeed(S);
    if (started || L.ph !== 'race' || !race) return;
    if (!sameCheck(race, L)) return off('Their race came out differently here. You may be on different versions of the game.');
    started = true;
    goGuest(app, c, { S, race, L, friend, me, meet, field });
  });
  S.on('hostGone', () => { if (!started) off(`${friend.n} left before the start.`); });
  S.on('noHost', () => { if (!started) off('Their race had gone.'); });
}
/**
 * the guest's side of the race, once the host has started it
 * @param {App} app @param {Career} c
 * @param {{ S: GuestSession, race: LiveRace, L: { pl: LobbyPlayer[] }, friend: Friend, me: NonNullable<Me>, meet: Meet, field: Field | null }} o
 */
function goGuest(app, c, { S, race, L, friend, me, meet, field }) {
  const seat = keepSeat(c, race, S, field);
  K.advanceWeek(c);
  K.meetEntry(c, meet, new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7)); // race-day form, for the diary
  const P = race.runners.find((x) => x.ath.id === 'me');
  if (P) Object.assign(P, { pid: S.pid, pname: fullName(c.ath), tag: tagColor(myKit(S)), prof: profOf(c) });
  const H = race.runners.find((x) => x.isPlayer && x !== P);
  const hp = L.pl.find((p) => p.host);
  if (H) Object.assign(H, { pid: hp?.pid ?? S.hostPid, pname: hp?.name ?? friend.n, tag: tagColor(hp?.kit ?? 'blue'), prof: friendProf(me, friend.uid) });
  race.live = true; race.league = true;
  const solo = () => { seat.stop(); S.close(); soloAfter(app, c, meet); };
  runRace(app, { race, mode: 'player', myTeam: K.myTeamForRace(c, meet).id, multi: netHooks(race, S, { host: false, outLabel: 'Back to your career', onLeave: solo }),
    onDone: () => { seat.stop(); S.close(); finishLive(app, c, race, meet); }, continueLabel: 'Back to the team', onQuit: solo });
}
/** the live race fell through after the week had started: the meet is raced by the computer @param {App} app @param {Career} c @param {Meet} meet */
function soloAfter(app, c, meet) {
  /** @type {LiveRace} */
  const race = K.buildMeet(c, meet);
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  void runOut(app, race).then(() => {
    /** @type {{ lines: string[] }} */
    const out = K.recordMeet(c, race, meet);
    const st = K.nextWeek(c);
    K.saveCareer(c);
    const lines = [{ t: 'The live race was cut short, so your meet was run without them.' }, ...out.lines.map((t) => ({ t }))];
    if (st === 'season-end') careerScreen(app, c);
    else backToHub(app, c, meet.name, lines);
  });
}
