// A team career's race day (teamCareer.js): racing a meet live with whoever is on (the online
// race from Race friends, js/ui/multi.js netHooks), or simulating it.

import { esc } from '../util.js';
import { fullName } from '../sim/athlete.js';
import * as TC from '../game/teamCareer.js';
import { KIT_KEYS, tagColor } from '../game/multi.js';
import { isRelayKey } from '../game/careerRelay.js';
import { backend } from '../net/account.js';
import { pickTransport } from '../net/transport.js';
import { HostSession, GuestSession } from '../net/session.js';
import { makePid } from '../net/protocol.js';
import { whoAmI } from '../net/account.js';
import { holdSeat } from '../net/seat.js';
import { bindMeetSpeed, measureFor, meetSpeed, showMeetSpeed } from './netSpeed.js';
import { sameCheck, sentCheck } from './quickMulti.js';
import { netHooks } from './multi.js';
import { aheadSoon, coming, leaveMeet } from './aheadMeet.js';
import { runRace, autoRest } from './raceScreen.js';
import { runOut } from './runOut.js';
import { showResults } from './results.js';
import { $, $opt, hit, courseOf, DIVS } from './screenTypes.js';
import { bandPage } from './pageKit.js';
import {
  tc, net, setView, isView, stopPoll, screens, stateOf, OK, evName, needKey, needTitle, roomOf, myKit, profOf, friendProf,
  uidByMember, shown, sync, watchRoom, setPresence, online, page, panelsHtml,
} from './teamNet.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('./teamNet.js').Team} Team */
/** @typedef {import('./teamNet.js').Need} Need */
/** @typedef {import('./teamNet.js').Peer} Peer */
/** @typedef {import('./teamNet.js').InputEntry} InputEntry */
/** @typedef {import('./teamNet.js').Inputs} Inputs */
/** @typedef {import('./teamNet.js').TeamRace} TeamRace */
/** @typedef {import('../net/protocol.js').Player} Player */
/** @typedef {{ host: string, n: string }} HostPeer */

/** @param {string} div */
const divName = (div) => {
  const girls = DIVS[/** @type {DivKey} */ (div)].sex === 'F';
  if (girls) return div === 'hsG' ? "Girls' race" : "Women's race";
  return div === 'hsB' ? "Boys' race" : "Men's race";
};
/** a teammate hosting this race, or anyone here for it @param {Need} need @param {Peer} p */
const forNeed = (need, p) => p.g === need.g && p.div === need.div && (p.ev ?? null) === (need.ev ?? null);

/** @param {Peer | undefined} host @param {Peer[]} here */
function liveHint(host, here) {
  if (host) return 'Their game runs the race.';
  return here.length ? 'Start the race and teammates who are on can join it.' : 'Nobody else is on right now. You can race it with the computer running your teammates.';
}
/** @param {string} u @param {Team} T @param {Set<string>} on */
function whoRuns(u, T, on) {
  if (u === T.uid) return 'You';
  return on.has(u) ? 'On now' : 'Run by the computer';
}
/** @param {Need} need @param {[string, InputEntry][]} ents @param {Team} T @param {Peer[]} here @param {Flash[] | null} panels */
function raceDayHtml(need, ents, T, here, panels) {
  const host = here.find((p) => p.host);
  const on = new Set(here.map((p) => p.uid));
  const course = courseOf(need.meet.course);
  const where = need.meet.venue ? [need.meet.venue.name, need.meet.venue.place] : [course?.name, course?.place];
  return `
      ${panelsHtml(panels)}
      <div class="week-card">
        <h3>${esc(divName(need.div))}${need.ev != null ? `, ${esc(evName(need.ev))}` : ''}</h3>
        <p class="muted" style="margin:4px 0 0">${esc(where.filter(Boolean).join(', '))}.</p>
        <ul class="pf-list tc-roster">${ents.map(([u, e]) => `<li class="${u === T.uid ? 'me' : ''}"><span>${esc(e.first)} ${esc(e.last)}${u === T.uid || on.has(u) ? ' <i class="tc-on" title="On now"></i>' : ''}<small>${whoRuns(u, T, on)}${e.out ? ', not racing' : ''}</small></span></li>`).join('')}</ul>
        <div class="btn-row" style="margin-top:14px">${host ? `<button class="btn go" data-o="join" style="font-size:20px">Join ${esc(host.n.split(' ')[0] || 'the')}'s race</button>` : '<button class="btn go" data-o="host" style="font-size:20px">Race it live</button>'}<button class="btn" data-o="sim">Simulate it</button></div>
        <p class="muted mpc-small" style="margin-top:10px">${liveHint(host, here)} Teammates who aren't on are run by the computer on their ratings.</p>
      </div>`;
}

/**
 * A meet to race: who's in it and who's on, then race it live (host or join) or simulate it.
 * @param {App} app @param {Team} T @param {Need} need @param {Flash[] | null} panels
 */
export function raceDay(app, T, need, panels) {
  const st = stateOf(T);
  // not racing (injured or resting), or a relay (the computer runs the legs): run it now
  if (T.c.weekOut || isRelayKey(need.ev)) { void simulateNow(app, T, need, { show: false, panels }); return; }
  setView('race', T);
  const ents = Object.entries(tc.newInputs(st.def, st.rows, need.g, need.div, { ev: need.ev, sheets: st.sheets })?.ents ?? {});
  /** @type {string | null} */
  let was = null;
  const render = () => {
    if (!isView('race', T)) return;
    const here = online().filter((p) => forNeed(need, p));
    const host = here.find((p) => p.host);
    const key = JSON.stringify([host?.host, [...new Set(here.map((p) => p.uid))].sort()]);
    if (key === was) return;
    was = key;
    const back = () => { setPresence({ host: null }); screens.teamPage(app, T, panels); };
    const pg = page(app, need.meet.name, raceDayHtml(need, ents, T, here, panels), { back, code: T.code, tag: 'Race day' });
    pg.onclick = (e) => {
      const o = hit(e, '[data-o]')?.dataset.o;
      if (o === 'back') { back(); return; }
      if (o === 'sim') void simulateNow(app, T, need, { show: true });
      if (o === 'host') void hostLive(app, T, need);
      if (o !== 'join') return;
      const h = online().find((p) => forNeed(need, p) && p.host);
      if (h?.host) void joinLive(app, T, need, { host: h.host, n: h.n }); else { was = null; render(); }
    };
  };
  void watchRoom(T, { g: need.g, div: need.div, ev: need.ev ?? null, host: null });
  if (net.room) net.room.onChange = render;
  render();
  if (need.ev == null) aheadSoon(() => {
    const i = tc.newInputs(st.def, st.rows, need.g, need.div, { sheets: st.sheets }), cfg = i && tc.teamSetup(st.def, i)?.cfg;
    return cfg ? { ...coming(cfg), solo: true } : null;
  }, () => isView('race', T));
  // someone else may run it meanwhile: their sheet arrives with the next read
  stopPoll();
  net.poll = window.setInterval(async () => {
    if (!isView('race', T)) { stopPoll(); return; }
    await sync(T);
    if (net.view.kind === 'race' && stateOf(T).sheets[needKey(need)]) { stopPoll(); screens.step(app, T); }
  }, 15000);
}

/**
 * Run the meet on this device; `show` its results, or go straight on.
 * @param {App} app @param {Team} T @param {Need} need @param {{ show?: boolean, panels?: Flash[] | null }} [o]
 */
export async function simulateNow(app, T, need, { show = true, panels = null } = {}) {
  const st = stateOf(T);
  if (st.sheets[needKey(need)]) { screens.step(app, T, panels); return; }
  /** @type {Inputs | null} */
  const inp = tc.newInputs(st.def, st.rows, need.g, need.div, { ev: need.ev, by: T.uid, sheets: st.sheets, players: show ? [T.uid] : [] });
  /** @type {TeamRace | null} */
  const race = inp && tc.computerRace(st.def, inp);
  leaveMeet();
  if (!inp || !race) { app.toast('That meet couldn\'t be run.'); screens.teamPage(app, T, panels); return; }
  setView('live', T); // (nothing else changes the page behind the card: raceDay looks for others' results, keepFresh for a changed team)
  await runOut(app, race);
  setView('team', T);
  TC.addSheet(T, TC.sheetFrom(st.def, inp, race));
  void sync(T);
  if (!show) { screens.step(app, T, panels); return; }
  shown.add(needKey(need));
  race.localId = TC.memberId(T.uid);
  race.online = true;
  showResults(app, race, { mode: 'player', myTeam: race.teamMeet.teamId, onContinue: () => screens.step(app, T), continueLabel: 'Back to the team' });
}

// --- racing it live: the online race, with this team's race in it --------------------------------------------
/** @param {App} app @param {string} code @param {string} [key] */
async function openRoom(app, code, key) {
  const tr = await pickTransport();
  if (!tr) { app.toast('No connection here.'); return null; }
  try { return await tr.open(code, key); } catch { app.toast('Couldn\'t connect. Try again in a moment.'); return null; }
}
/** @param {App} app @param {string} title @param {string} body @param {() => void} onLeave */
function livePage(app, title, body, onLeave) {
  bandPage(app, {
    screen: 'team-live', pageCls: 'mpc-hand',
    crumbs: '<button class="btn ghost small" data-o="leave">← Back</button><span class="tag">Race day, live</span>',
    title: esc(title), body: `<div id="tc-live">${body}</div>`,
  });
  $('#scr-page').onclick = (e) => { if (hit(e, '[data-o=leave]')) onLeave(); };
}
// after a live race: the host's sheet goes in the host's row, and the team goes by it. A guest
// waits a little for it; if it never comes, the guest's own copy of the race stands in.
/** @param {Team} T @param {Inputs} inp @param {TeamRace} race */
const sheetOf = (T, inp, race) => (race._tcSheet ??= TC.sheetFrom(stateOf(T).def, { ...inp, live: true, at: Date.now() }, race));
/** The race is over in the game that ran it: the team has it at once, not once its player is done with the results. (Not if
 * nobody else was heard at the end: another's game may have it) @param {Team} T @param {Inputs} inp @param {TeamRace} race @param {HostSession | GuestSession} S */
function tellTeam(T, inp, race, S) {
  const L = S.live();
  if (!(L instanceof HostSession) || race._tcDone || cutOff(L)) return;
  TC.addSheet(T, sheetOf(T, inp, race)); void sync(T);
}
/** nobody else heard by the end, of those who didn't say goodbye: it may be this game that was cut off, and another's that has the team's result @param {HostSession} S */
const cutOff = (S) => S.list().filter((p) => !S.byes.has(p.pid)).length > 1 && S.liveCount() < 2;
/** @param {App} app @param {Team} T @param {Inputs} inp @param {TeamRace} race @param {boolean} [guest] */
function finishLive(app, T, inp, race, guest = false) {
  if (race._tcDone) return; race._tcDone = true;
  const sheet = sheetOf(T, inp, race);
  shown.add(TC.sheetKey(inp.g, inp.div, inp.ev));
  if (!guest) { setView('team', T); TC.addSheet(T, sheet); void sync(T); screens.step(app, T); return; }
  void hostResult(app, T, inp, () => { TC.addSheet(T, sheet); void sync(T); screens.step(app, T); });
}
/** @param {App} app @param {Team} T @param {Inputs} inp @param {() => void} fallback */
async function hostResult(app, T, inp, fallback) {
  setView('live', T);
  livePage(app, 'Race day', '<p>Getting the result from the host…</p>', () => {});
  const key = TC.sheetKey(inp.g, inp.div, inp.ev);
  for (let i = 0; i < 5; i++) {
    await sync(T);
    const s = stateOf(T).sheets[key];
    if (s?.live && s.by === inp.by) { setView('team', T); screens.step(app, T); return; }
    await new Promise((r) => setTimeout(r, 2500));
  }
  setView('team', T);
  fallback();
}

/** How long the rest of a race may take the others, ms: at its speed, with the last of it at 2x, and time to spare.
 * @param {TeamRace} race @param {number} speed */
function restOf(race, speed) {
  const left = Math.max(0, ...race.runners.filter((r) => !r.done).map((r) => (race.D - r.s) / Math.max(2, r.s / Math.max(1, race.t))));
  return (left / speed + 60) * 1500;
}
/** The race goes on in another's game: its result is waited for as long as the race may last. Back leaves it to come later.
 * @param {App} app @param {OnNow} on @param {() => void} fallback */
async function lateResult(app, { T, inp, race, S }, fallback) {
  setView('live', T);
  let here = true;
  livePage(app, 'Race day', '<p>The race is still on. Waiting for the result…</p>', () => { here = false; setView('team', T); screens.teamPage(app, T, null); });
  const key = TC.sheetKey(inp.g, inp.div, inp.ev), until = Date.now() + restOf(race, speedOf(S));
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 4000));
    if (!here || !isView('live', T)) return;
    await sync(T);
    if (!here || !isView('live', T)) return;
    if (stateOf(T).sheets[key]?.live) { setView('team', T); screens.step(app, T); return; }
  }
  fallback();
}
/** The one whose game runs the race leaves it. Another's goes on with it if it can, and the team has that race; if not it
 * is run out here. (Closed only once it is run: from then a guest waits just so long for the result, hostResult)
 * @param {App} app @param {OnNow} on @param {HostSession} S */
async function passOn(app, on, S) {
  const { T, need, inp, race } = on;
  autoRest(race); setView('live', T);
  livePage(app, need.meet.name, '<p>Leaving the race…</p>', () => {});
  const runs = async () => { await runOut(app, race); S.close(); finishLive(app, T, inp, race); };
  const took = !race.done && await S.passOn();
  setPresence({ host: null });
  if (took) void lateResult(app, on, () => void runs()); else await runs();
}
/** @param {HostSession | GuestSession} S */
const speedOf = (S) => Number(/** @type {{ speed?: number } | undefined} */ (S.lobby?.setup)?.speed) || 2;

/** the race's human runners, given to the players who are in the room @param {Team} T @param {TeamRace} race @param {Player[]} players @param {{ by: string, kind: string | null, host: boolean }} o */
function seatPlayers(T, race, players, { by, kind, host }) {
  for (const p of players) {
    const u = uidByMember(T, p.prof ?? '') ?? (p.host ? by : null); // (the host may be another by now than the one who built it)
    const R = u ? race.runners.find((/** @type {Runner} */ r) => r.ath.id === TC.memberId(u) && r.isPlayer) : undefined;
    if (!u || !R) continue;
    Object.assign(R, { pid: p.pid, pname: p.name, tag: tagColor(p.kit), prof: u === T.uid ? profOf(T.c) : friendProf(kind, u) });
    if (host && !p.host && !p.ready && R.ctrl) R.ctrl.auto = true;
  }
  for (const R of race.humans) {
    if (R.pid) continue;
    Object.assign(R, { pid: 'gone' + R.idx, pname: fullName(R.ath), tag: tagColor('blue') });
    if (host && R.ctrl) R.ctrl.auto = true;
  }
  race.live = true;
}

/** @param {App} app @param {Team} T @param {Need} need */
async function hostLive(app, T, need) {
  const code = roomOf(T, need);
  setView('live', T);
  const chan = await openRoom(app, code); if (!chan) { screens.step(app, T); return; }
  const kind = (await backend()).kind;
  const S = new HostSession(chan, { pid: makePid(), code, me: { name: fullName(T.c.ath), kit: myKit(), prof: TC.memberId(T.uid) }, kits: KIT_KEYS, ok: OK, setup: { kind: 'xc', place: need.meet.course, div: need.div, ev: 0, field: 'inv', weather: 'live', seed: 1 } });
  setPresence({ g: need.g, div: need.div, ev: need.ev ?? null, host: code });
  measureFor(S);
  let started = false;
  /** @type {TeamRace | null} */
  let race = null;
  /** @type {Inputs | null} */
  let inp = null;
  /** @type {number | undefined} */
  let waitT;
  /** @type {number | undefined} */
  let resend;
  const leave = () => { clearTimeout(waitT); clearInterval(resend); S.close(); setPresence({ host: null }); screens.step(app, T); };
  // two of you asked at the same moment: one game joins the other
  S.onRivalHost(() => { if (started) return; clearTimeout(waitT); clearInterval(resend); S.close(); setPresence({ host: null }); void joinLive(app, T, need, { host: code, n: 'your teammate' }); });
  /** @returns {Player[]} */
  const guests = () => /** @type {Player[]} */ (S.list()).filter((p) => !p.host);
  const show = () => {
    if (started) return;
    const gs = guests();
    livePage(app, needTitle(need), `<p>${gs.length ? `With you: ${gs.map((p) => `<b>${esc(p.name)}</b>`).join(', ')}.` : 'Waiting for teammates who are on to join.'}</p>
      <div class="btn-row"><button class="btn go" id="tc-start" style="font-size:20px">Start the race</button></div>
      ${meetSpeed(S)}
      <p class="muted mpc-small">Your game runs the race. Anyone who isn't here is run by the computer, and so is anyone who drops out.</p>`, leave);
    $('#tc-start').onclick = start; bindMeetSpeed(S);
  };
  const maybeGo = () => { const gs = guests(); if (race && gs.length && gs.every((p) => p.ready)) go(); };
  S.on('players', () => { if (!started) show(); else maybeGo(); });
  show();
  function start() {
    if (started) return;
    started = true;
    const st = stateOf(T);
    const joined = guests().flatMap((p) => uidByMember(T, p.prof) ?? []);
    const i = /** @type {Inputs | null} */ (tc.newInputs(st.def, st.rows, need.g, need.div, { ev: need.ev, by: T.uid, live: true, players: [T.uid, ...joined], sheets: st.sheets }));
    inp = i;
    race = i && tc.buildTeamRace(st.def, i);
    if (!i || !race) { app.toast('That meet couldn\'t be built.'); leave(); return; }
    TC.sendChunks(S, 'field', { v: 1, inp: i });
    /** @type {{ ck?: number }} */ (S.lobby).ck = sentCheck(race); S.broadcast();
    $('#tc-live').innerHTML = '<p>Sending the race to your teammates…</p>';
    waitT = window.setTimeout(go, joined.length ? 15000 : 0);
    resend = window.setInterval(() => { if (S.closed || S.lobby.ph !== 'lobby') { clearInterval(resend); return; } TC.sendChunks(S, 'field', { v: 1, inp: i }); }, 3000);
    maybeGo();
  }
  function go() {
    if (S.closed || !race || !inp || S.lobby.ph !== 'lobby') { clearTimeout(waitT); clearInterval(resend); return; }
    const r = race, i = inp;
    clearTimeout(waitT); clearInterval(resend);
    const info = S.start((Math.random() * 2 ** 31) | 0);
    seatPlayers(T, r, /** @type {Player[]} */ (info.players), { by: T.uid, kind, host: true });
    const after = () => {
      const alone = !r._tcSheet && cutOff(S);
      seat.stop(); S.reopen(); S.close(); setPresence({ host: null });
      finishLive(app, T, i, r, alone || !(S.live() instanceof HostSession));
    };
    const seat = keepSeat(T, need, i, r, S);
    const onLeave = () => { seat.stop(); void passOn(app, { T, need, inp: i, race: r, S }, S); };
    runRace(app, { race: r, mode: 'player', myTeam: r.teamMeet.teamId, multi: netHooks(r, S, { host: true, outLabel: 'Back to the team', onLeave, onEnd: () => { tellTeam(T, i, r, S); } }), onDone: after, continueLabel: 'Back to the team', onQuit: onLeave });
  }
}

/** @typedef {{ T: Team, need: Need, inp: Inputs, race: TeamRace, S: HostSession | GuestSession }} OnNow a race that's on, to be left */
/** a page that goes in the middle of the race comes back to it @param {Team} T @param {Need} need @param {Inputs} inp @param {TeamRace} race @param {HostSession | GuestSession} S */
const keepSeat = (T, need, inp, race, S) => holdSeat(() => (race.done ? null : { code: S.code, pid: S.pid, key: S.chan.key, kind: 'team', more: { team: T.code, g: need.g, div: need.div, ev: need.ev ?? null, inp } }));
/** @param {App} app @param {import('../net/seat.js').Seat} s */
export async function backToTeamRace(app, { code, pid, key, more }) {
  await import('./teamCareer.js'); // (its pages)
  const T = /** @type {Team | null} */ (TC.teamByCode(String(more?.team)));
  if (!T || (await whoAmI())?.uid !== T.uid) return;
  const st = stateOf(T), { need } = /** @type {{ need: Need | null }} */ (tc.catchUp(T.c, st.def, { g: st.clk.g, sheets: st.sheets, rows: st.rows, uid: T.uid }));
  if (need?.g !== more?.g || need?.div !== more?.div || (need?.ev ?? null) !== more?.ev || !need) { screens.step(app, T); return; }
  void watchRoom(T, { g: need.g, div: need.div, ev: need.ev ?? null, host: null });
  await joinLive(app, T, need, { host: code, n: 'your team' }, { pid, key, inp: more?.inp });
}
/** @param {App} app @param {Team} T @param {Need} need @param {HostPeer} host @param {{ pid: string, key?: string, inp: unknown } | null} [was] the seat they had, and the race */
async function joinLive(app, T, need, host, was = null) {
  setView('live', T);
  const chan = await openRoom(app, host.host, was?.key); if (!chan) { screens.step(app, T); return; }
  const kind = (await backend()).kind;
  const S = new GuestSession(chan, { pid: was?.pid ?? makePid(), again: !!was, code: host.host, me: { name: fullName(T.c.ath), kit: myKit(), prof: TC.memberId(T.uid) }, kits: KIT_KEYS, ok: OK, takeover: true });
  /** @type {TeamRace | null} */
  let race = null;
  /** @type {Inputs | null} */
  let inp = null;
  let started = false;
  /** @param {string} [t] */
  const back = (t) => { S.close(); setView('team', T); screens.step(app, T, t ? [{ title: 'Race day', lines: [{ t }] }] : null); };
  livePage(app, needTitle(need), `<p>Joining <b>${esc(host.n)}</b>'s race…</p>`, () => back());
  const hear = (/** @type {unknown} */ m) => {
    if (race || started) return;
    const x = tc.cleanInputs(m && typeof m === 'object' && 'inp' in m ? m.inp : undefined);
    const st = stateOf(T);
    /** @type {TeamRace | null} */
    const r = x?.g === need.g && x.div === need.div && (x.ev ?? null) === (need.ev ?? null) ? tc.buildTeamRace(st.def, x) : null;
    if (!x || !r) { back('Their race didn\'t match yours, so it can\'t be raced together. Race it or simulate it here.'); return; }
    race = r; inp = x;
    S.setMe({ ready: true });
    const el = $opt('#tc-live'); if (el) el.innerHTML = `<p>Ready. Waiting for <b>${esc(host.n)}</b> to start.</p><div id="mt-speed"></div>${x.players.includes(T.uid) ? '' : '<p class="muted">You joined after they started, so the computer runs your runner. You can watch.</p>'}`;
    showMeetSpeed(S);
  };
  if (was) hear({ inp: was.inp }); else TC.hearChunks(S, 'field', hear);
  if (S.closed) return;
  measureFor(S);
  S.on('lobby', (L) => {
    if (!started) showMeetSpeed(S);
    if (started || L.ph !== 'race' || !race || !inp) return;
    const r = race, i = inp;
    if (!sameCheck(r, L)) { back('Their race came out differently here. You may be on different versions of the game.'); return; }
    started = true;
    seatPlayers(T, r, L.pl, { by: i.by, kind, host: false });
    // (the host went and this game ran the race from there: its result is the team's)
    S.on('host', () => { setPresence({ g: need.g, div: need.div, ev: need.ev ?? null, host: host.host }); });
    const mine = () => S.live() instanceof HostSession, seat = keepSeat(T, need, i, r, S);
    const done = () => {
      seat.stop();
      const L = S.live(), ran = mine();
      if (L instanceof HostSession) { L.reopen(); setPresence({ host: null }); }
      S.close(); finishLive(app, T, i, r, !ran);
    };
    // the host left and nobody here could go on, or this guest left: whoever runs the race finishes it if they can
    const cut = () => {
      seat.stop();
      const L = S.live();
      if (L instanceof HostSession) { void passOn(app, { T, need, inp: i, race: r, S }, L); return; }
      const on = S.state.kind === 'joined' && !r.done;
      S.close();
      const sim = () => void simulateNow(app, T, need, { show: false, panels: [{ title: need.meet.name, lines: [{ t: 'The live race was cut short, so the computer ran it.' }] }] });
      if (on) void lateResult(app, { T, need, inp: i, race: r, S }, sim); else void hostResult(app, T, i, sim);
    };
    runRace(app, { race: r, mode: 'player', myTeam: r.teamMeet.teamId, multi: netHooks(r, S, { host: false, outLabel: 'Back to the team', onLeave: cut, onEnd: () => { tellTeam(T, i, r, S); } }), onDone: done, continueLabel: 'Back to the team', onQuit: cut });
  });
  S.on('hostGone', () => { if (!started) back(`${host.n} left before the start.`); });
  S.on('noHost', () => { if (!started) back('Their race had gone.'); });
}
