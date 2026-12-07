// Racing a career meet live with a league friend. When your career is at a cross country meet
// and a friend in one of your leagues is at the same meet right now (same season, week, meet,
// course and division), the week card says so and offers to race it together. Whoever asks
// first hosts: their game builds the race from their own career (the friend in it as a person,
// not the computer), sends the field to the friend's game, and runs the race; it is the online
// race from Race friends (js/ui/multi.js netHooks) from there. Both careers record the result.
//
// Topics: the league room ('harrier-L<code>') only uses presence; the race room uses the race
// topics (lobby, hello, input, snap, bye) and 'field', the field in pieces.

import { $, esc, hashStr, RNG, clamp, ordinal } from '../util.js';
import { Race } from '../sim/race.js';
import { fullName } from '../sim/athlete.js';
import { courseById, DIVISIONS } from '../data/courses.js';
import * as K from '../game/career.js';
import * as LG from '../game/league.js';
import { KIT_KEYS, tagColor } from '../game/multi.js';
import { activeProfile, loadProfiles, profileById, publicId } from '../game/profiles.js';
import { pickTransport } from '../net/transport.js';
import { HostSession, GuestSession } from '../net/session.js';
import { makePid } from '../net/protocol.js';
import { whoAmI } from '../net/account.js';
import { CHECKS, raceCheck } from './quickMulti.js';
import { netHooks } from './multi.js';
import { runRace, autoRest } from './raceScreen.js';
import { hub, careerScreen, setHubExtra } from './career.js';
import { autoSync } from './profile.js';

const CHUNK = 12000;
export const meetKey = (c) => {
  const e = K.current(c);
  if (!e || e.type !== 'meet' || e.meet.track || K.meetSkipped(c, e) || c.wi >= c.sched.length || c.phase) return null;
  return [c.season, e.week, e.meet.key, e.meet.course, K.divFor(c.tier, c.sex)].join('|');
};
const roomFor = (code, mk) => 'LV' + code + hashStr(mk).toString(36).toUpperCase();

// --- who else is at this meet: presence in each league's room -----------------------------------------
const watch = { mk: null, chans: [], peers: new Map(), me: null, onChange: null };
async function watchMeet(c) {
  const mk = meetKey(c);
  if (mk === watch.mk) return;
  for (const ch of watch.chans) try { ch.leave(); } catch { /* gone */ }
  watch.chans = []; watch.peers = new Map(); watch.mk = mk;
  if (!mk) return;
  const me = await whoAmI(), s = LG.loadLeagues();
  if (!me || !s.list.length || watch.mk !== mk) return;
  const tr = await pickTransport(); if (!tr) return;
  watch.me = { pid: makePid(), uid: me.uid, mk, n: fullName(c.ath), e: LG.entryFromCareer(c), host: null };
  for (const L of s.list) {
    try {
      const ch = await tr.open('L' + L.code);
      if (watch.mk !== mk) { ch.leave(); return; }
      ch.onPeers((list) => {
        const here = list.filter((p) => p && p.pid !== watch.me.pid && p.mk === mk && typeof p.uid === 'string' && p.uid !== me.uid && (!L.cache || L.cache.members.includes(p.uid)));
        watch.peers.set(L.code, here.map((p) => ({ uid: p.uid, n: String(p.n || '').slice(0, 40), e: LG.cleanEntry(p.e), host: typeof p.host === 'string' && /^[A-Za-z0-9]{4,40}$/.test(p.host) ? p.host : null, code: L.code })));
        watch.onChange?.();
      });
      ch.presence(watch.me);
      watch.chans.push(ch);
    } catch (e) { console.warn('league room', e); }
  }
}
const setHosting = (room) => { if (!watch.me) return; watch.me.host = room; for (const ch of watch.chans) try { ch.presence(watch.me); } catch { /* gone */ } };
const friendsHere = () => [...watch.peers.values()].flat().filter((p) => p.e);

// the week card's line about friends at this meet
setHubExtra((app, c) => {
  watchMeet(c); autoSync();
  if (!LG.loadLeagues().list.length) return null;
  const paint = () => {
    const el = $('#lg-live'); if (!el) return;
    const f = friendsHere()[0];
    el.hidden = !f;
    if (f) el.innerHTML = `<span><b>${esc(f.n)}</b> from your league is at this meet right now.</span><button class="btn small go" data-act="lg-live">${f.host ? 'Join their live race' : 'Race it live together'}</button>`;
  };
  watch.onChange = paint;
  setTimeout(paint, 0);
  return {
    head: '<div id="lg-live" class="lg-live" hidden></div>',
    onAct(act) {
      if (act !== 'lg-live') return false;
      const f = friendsHere()[0];
      if (!f) { app.toast('They\'ve gone.'); return true; }
      if (f.host) joinLive(app, c, f); else hostLive(app, c, f);
      return true;
    },
  };
});

// --- the field, sent to the friend's game ------------------------------------------------------------------
// Runner order is the race's; the host's own runner goes out under their league id.
export function packField(race, { hostUid, guestUid }) {
  const teams = {};
  for (const [id, t] of Object.entries(race.teams)) teams[id] = { id: t.id, name: t.name, short: t.short, colors: t.colors, kitStyle: t.kitStyle || 'plain' };
  const ents = race.runners.map((r) => {
    const a = r.ath;
    return { t: r.teamId, a: { id: a.id === 'me' ? LG.leagueId(hostUid) : a.id, first: a.first, last: a.last, sex: a.sex, age: a.age, nation: a.nation || null, a: a.a, tactic: a.tactic, look: a.look, ...(a.league ? { league: a.league } : a.id === 'me' ? { league: hostUid } : {}) } };
  });
  return { v: 1, course: race.course.id, div: race.divKey, D: race.D, meet: race.meetName, scoring: race.scoring, fc: race.forecast || null, teams, ents, hu: hostUid, gu: guestUid };
}
// The friend's copy of the race, from the field. Everything is checked; null if anything is off.
export function unpackField(f, { meUid, course, div }) {
  if (!f || typeof f !== 'object' || f.v !== 1 || f.course !== course || f.div !== div || !Array.isArray(f.ents) || f.ents.length < 2 || f.ents.length > 400) return null;
  const C = courseById(course); if (!C || C.track || !DIVISIONS[div]) return null;
  const teams = {};
  for (const [id, t] of Object.entries(f.teams || {})) {
    const e = LG.cleanEntry({ v: 1, first: 'x', last: 'x', sex: 'F', tier: 'hs', a: { end: 50, spd: 50, hil: 50, mud: 50, kck: 50, iq: 50, con: 50 }, team: t });
    if (!e || e.team.id !== id) return null;
    teams[id] = e.team;
  }
  const entrants = [], ids = new Set(), sex = DIVISIONS[div].sex;
  for (const x of f.ents) {
    if (!x || !teams[x.t] || !x.a || typeof x.a.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(x.a.id) || ids.has(x.a.id)) return null;
    const e = LG.cleanEntry({ v: 1, first: x.a.first, last: x.a.last, sex, tier: 'hs', age: x.a.age, a: x.a.a, tactic: x.a.tactic, look: x.a.look, team: teams[x.t] });
    if (!e) return null;
    ids.add(x.a.id);
    const a = { id: x.a.id, first: e.first, last: e.last, sex, age: e.age, nation: typeof x.a.nation === 'string' && /^[A-Z]{3}$/.test(x.a.nation) ? x.a.nation : null, a: {}, pot: 60, tactic: e.tactic, look: e.look, fitness: 0.5, fatigue: 0.2, injury: 0 };
    for (const k of Object.keys(e.a)) a.a[k] = clamp(+x.a.a[k], 15, 99); // unrounded, as the host has them
    if (typeof x.a.league === 'string') a.league = x.a.league.slice(0, 80);
    entrants.push({ ath: a, teamId: x.t });
  }
  const host = entrants.find((x) => x.ath.id === LG.leagueId(f.hu)), mine = entrants.find((x) => x.ath.id === LG.leagueId(meUid));
  if (!host || !mine || f.gu !== meUid) return null;
  mine.ath.id = 'me'; delete mine.ath.league; // this game's own runner, as the career expects
  const sc = f.scoring && f.scoring.scorers >= 3 && f.scoring.scorers <= 7 ? { scorers: f.scoring.scorers | 0, max: clamp(f.scoring.max | 0, f.scoring.scorers | 0, 9) } : undefined;
  const race = new Race({ course: C, divKey: div, distance: clamp(+f.D || 5000, 1000, 16000), entrants, teams, playerIds: ['me', host.ath.id], scoring: sc, meetName: String(f.meet || '').replace(/[<>]/g, '').slice(0, 60), ...(validForecast(f.fc) ? { forecast: f.fc } : { weather: false }) });
  return race;
}
const validForecast = (fc) => fc && typeof fc === 'object' && fc.wind && typeof fc.wind.speed === 'number' && isFinite(fc.wind.speed) && Array.isArray(fc.phases ?? fc.steps ?? []);
function sendField(S, f) {
  const s = JSON.stringify(f), n = Math.ceil(s.length / CHUNK), id = (Math.random() * 1e9) | 0;
  for (let i = 0; i < n; i++) S.send('field', { id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) });
}
function hearField(S, fn) {
  const parts = new Map();
  S.hear('field', (m) => {
    if (m.from !== S.hostPid || !Number.isInteger(m.id) || !Number.isInteger(m.i) || !Number.isInteger(m.n) || m.n > 64 || m.i < 0 || m.i >= m.n || typeof m.d !== 'string' || m.d.length > CHUNK) return;
    const p = parts.get(m.id) || { n: m.n, got: new Array(m.n) };
    parts.set(m.id, p); p.got[m.i] = m.d;
    if (p.got.filter((x) => x != null).length === p.n) { parts.delete(m.id); try { fn(JSON.parse(p.got.join(''))); } catch { /* bad field */ } }
  });
}

// --- hosting ---------------------------------------------------------------------------------------------
const meProfile = () => { const p = activeProfile(loadProfiles()); return { kit: p.kit }; };
// whose stats a live race goes in: this career's profile, and the friend's account
const profOf = (c) => publicId(profileById(c.profile) || activeProfile(loadProfiles()));
const friendProf = (me, uid) => `${me.kind === 'claude' ? 'c' : 'a'}:${uid}`.slice(0, 64);
async function openRoom(app, room) {
  const tr = await pickTransport();
  if (!tr) { app.toast('No connection here.'); return null; }
  try { return await tr.open(room); } catch { app.toast('Couldn\'t connect. Try again in a moment.'); return null; }
}
function livePage(app, c, title, body, onLeave) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="leave">← Back</button><span class="tag">Live with your league</span></div><h2>${esc(title)}</h2></div></div>
    <div class="page"><div class="page-in mpc-hand" id="lv-body">${body}</div></div>`, 'league-live');
  $('#scr-page').onclick = (e) => { if (e.target.closest('[data-o=leave]')) onLeave(); };
}

async function hostLive(app, c, friend) {
  const meet = K.current(c).meet, mk = meetKey(c), room = roomFor(friend.code, mk);
  const chan = await openRoom(app, room); if (!chan) return;
  const me = await whoAmI();
  const S = new HostSession(chan, { pid: makePid(), code: room, me: { name: fullName(c.ath), ...meProfile() }, kits: KIT_KEYS, ok: CHECKS, setup: { kind: 'xc', place: meet.course, div: K.divFor(c.tier, c.sex), ev: 0, field: 'inv', weather: 'live', seed: 1 } });
  setHosting(room);
  let started = false, race = null, waitT = null, resend = null, was = null;
  // back out before the gun: the week hasn't been run, so racing it later mustn't train it twice
  const unrun = () => { if (was == null) return; for (const k of Object.keys(c)) delete c[k]; Object.assign(c, JSON.parse(was)); was = null; };
  const leave = () => { clearTimeout(waitT); clearInterval(resend); S.close(); setHosting(null); unrun(); hub(app, c); };
  // they asked at the same moment and host this room too: one of the two games joins the other
  S.onRivalHost(() => { if (started) return; S.close(); setHosting(null); joinLive(app, c, { ...friend, host: room }); });
  const show = () => {
    const g = S.list().find((p) => !p.host);
    livePage(app, c, meet.name, `<p>${g ? `<b>${esc(g.name)}</b> is here.` : `Waiting for <b>${esc(friend.n)}</b> to join.`}</p>
      <div class="btn-row"><button class="btn go" id="lv-go" ${g ? '' : 'disabled'} style="font-size:20px">Start the race</button></div>
      <p class="muted mpc-small">Your game runs the race. If they drop out, the computer runs for them.</p>`, leave);
    const go = $('#lv-go'); if (go) go.onclick = start;
  };
  S.on('players', () => { if (!started) show(); else maybeGo(); });
  show();
  // build the race, send it, and go once the friend's game has it (or after a wait)
  function start() {
    if (started) return;
    const g = S.list().find((p) => !p.host); if (!g) return;
    started = true;
    was = JSON.stringify(c);
    K.advanceWeek(c);
    const gid = LG.leagueId(friend.uid);
    LG.setLive(friend.uid, friend.e);
    try { race = K.buildMeet(c, meet, { players: [gid] }); } finally { LG.setLive(null); }
    if (!race.runners.some((r) => r.ath.id === gid)) { // they weren't put in (not plausible after all)
      app.toast('They can\'t be in this race.'); started = false; race = null; return leave();
    }
    sendField(S, packField(race, { hostUid: me.uid, guestUid: friend.uid }));
    S.lobby.ck = raceCheck(race); S.broadcast();
    $('#lv-body').innerHTML = '<p>Sending them the race…</p>';
    waitT = setTimeout(go, 15000);
    resend = setInterval(() => { if (!S.closed && S.lobby.ph === 'lobby') sendField(S, packField(race, { hostUid: me.uid, guestUid: friend.uid })); }, 3000);
    maybeGo();
  }

  function maybeGo() { const g = S.list().find((p) => !p.host); if (race && g?.ready) go(false); }
  function go() {
    if (!race || S.lobby.ph !== 'lobby') return;
    clearTimeout(waitT); clearInterval(resend);
    was = null; // the race is on: from here it is recorded, however it ends
    const info = S.start((Math.random() * 2 ** 31) | 0);
    const g = info.players.find((p) => !p.host);
    const P = race.runners.find((r) => r.ath.id === 'me'), Q = race.runners.find((r) => r.ath.id === LG.leagueId(friend.uid));
    if (P) Object.assign(P, { pid: S.pid, pname: fullName(c.ath), tag: tagColor(S.me.kit), prof: profOf(c) });
    if (Q) Object.assign(Q, { pid: g?.pid || 'gone', pname: `${Q.ath.first} ${Q.ath.last}`, tag: tagColor(g?.kit || 'blue'), prof: friendProf(me, friend.uid) });
    if (Q && !g?.ready) Q.ctrl.auto = true; // their game never got the race: the computer runs for them
    race.live = true; race.league = true;
    const after = () => { S.reopen(); S.close(); setHosting(null); finishHost(app, c, race, meet); };
    runRace(app, { race, mode: 'player', myTeam: K.myTeamForRace(c, meet).id, multi: netHooks(race, S, { host: true, outLabel: 'Back to your career', onLeave: () => { autoRest(race); race.simulateToEnd(0.25); S.close(); setHosting(null); finishHost(app, c, race, meet); } }), onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } });
  }
}
function finishHost(app, c, race, meet) {
  if (race._done) return; race._done = true;
  const out = K.recordMeet(c, race, meet);
  const P = race.runners.find((x) => x.ath.id === 'me');
  const st = K.nextWeek(c); K.saveCareer(c);
  const lines = [...(P?.time ? [{ t: `${ordinal(P.place)} of ${race.runners.length} in the live race.`, k: P.place <= 3 ? 'good' : '' }] : []), ...out.lines.map((t) => ({ t }))];
  st === 'season-end' ? careerScreen(app, c) : hub(app, c, { title: `${meet.name}, live`, lines });
}

// --- joining ------------------------------------------------------------------------------------------------
async function joinLive(app, c, friend) {
  const meet = K.current(c).meet, room = friend.host;
  const chan = await openRoom(app, room); if (!chan) return;
  const me = await whoAmI();
  const S = new GuestSession(chan, { pid: makePid(), code: room, me: { name: fullName(c.ath), ...meProfile() }, kits: KIT_KEYS, ok: CHECKS });
  let race = null, started = false;
  const leave = () => { S.close(); hub(app, c); };
  livePage(app, c, meet.name, `<p>Joining <b>${esc(friend.n)}</b>'s race…</p>`, leave);
  hearField(S, (f) => {
    if (race || started) return;
    const r = unpackField(f, { meUid: me.uid, course: meet.course, div: K.divFor(c.tier, c.sex) });
    if (!r) { S.close(); return hub(app, c, { title: 'Live race', lines: [{ t: 'Their race didn\'t match yours, so it can\'t be raced live. Race it on your own.' }] }); }
    race = r;
    S.setMe({ ready: true });
    $('#lv-body') && ($('#lv-body').innerHTML = '<p>Ready. Waiting for them to start.</p>');
  });
  S.on('lobby', (L) => {
    if (started || L.ph !== 'race' || !race) return;
    if (L.ck && raceCheck(race) !== L.ck) { S.close(); return hub(app, c, { title: 'Live race', lines: [{ t: 'Their race came out differently here. You may be on different versions of the game.' }] }); }
    started = true;
    K.advanceWeek(c);
    K.meetEntry(c, meet, new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7)); // race-day form, for the diary
    const P = race.runners.find((x) => x.ath.id === 'me');
    if (P) Object.assign(P, { pid: S.pid, pname: fullName(c.ath), tag: tagColor(S.me.kit), prof: profOf(c) });
    const H = race.runners.find((x) => x.isPlayer && x !== P);
    const hp = L.pl.find((p) => p.host);
    if (H) Object.assign(H, { pid: hp?.pid || S.hostPid, pname: hp?.name || friend.n, tag: tagColor(hp?.kit || 'blue'), prof: friendProf(me, friend.uid) });
    race.live = true; race.league = true;
    const done = () => { S.close(); finishGuest(app, c, race, meet); };
    runRace(app, { race, mode: 'player', myTeam: K.myTeamForRace(c, meet).id, multi: netHooks(race, S, { host: false, outLabel: 'Back to your career', onLeave: () => { S.close(); soloAfter(app, c, meet); } }), onDone: done, continueLabel: 'Back to the team', onQuit: () => { S.close(); soloAfter(app, c, meet); } });
  });
  S.on('hostGone', () => { if (!started) { S.close(); hub(app, c, { title: 'Live race', lines: [{ t: `${friend.n} left before the start.` }] }); } });
  S.on('noHost', () => { if (!started) { S.close(); hub(app, c, { title: 'Live race', lines: [{ t: 'Their race had gone.' }] }); } });
}
function finishGuest(app, c, race, meet) {
  if (race._done) return; race._done = true;
  const out = K.recordMeet(c, race, meet);
  const P = race.runners.find((x) => x.ath.id === 'me');
  const st = K.nextWeek(c); K.saveCareer(c);
  const lines = [...(P?.time ? [{ t: `${ordinal(P.place)} of ${race.runners.length} in the live race.`, k: P.place <= 3 ? 'good' : '' }] : []), ...out.lines.map((t) => ({ t }))];
  st === 'season-end' ? careerScreen(app, c) : hub(app, c, { title: `${meet.name}, live`, lines });
}
// the live race fell through after the week had started: the meet is raced by the computer
function soloAfter(app, c, meet) {
  const race = K.buildMeet(c, meet);
  if (race.player) race.player.ctrl.auto = true;
  race.simulateToEnd(0.25);
  const out = K.recordMeet(c, race, meet);
  const st = K.nextWeek(c); K.saveCareer(c);
  const lines = [{ t: 'The live race was cut short, so your meet was run without them.' }, ...out.lines.map((t) => ({ t }))];
  st === 'season-end' ? careerScreen(app, c) : hub(app, c, { title: meet.name, lines });
}
