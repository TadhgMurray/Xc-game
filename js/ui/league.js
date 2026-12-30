// Leagues on screen: make one, join one with a code, the table, and keeping your entry up to date.
// The game side is js/game/league.js; the network is js/net/account.js.

import { esc, gapS } from '../util.js';
import * as LG from '../game/league.js';
import { whoAmI, backend, createLeague, joinLeague, getLeague, putLeague, names, numberOf } from '../net/account.js';
import { loadCareer } from '../game/career.js';
import { fullName } from '../sim/athlete.js';
import { profilePage } from './profile.js';
import { activeProfile, loadProfiles } from '../game/profiles.js';
import { ask, q, val, onPage, or, bandPage, tableHtml } from './pageKit.js';
import { copyLine } from './copyLine.js';
import { noTag } from './playerNo.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {ReturnType<typeof LG.loadLeagues>['list'][number]} League */

/** @type {Record<string, string>} */
const LEVEL = { hs: 'High school', college: 'College', pro: 'Pro' };
const START = '<button class="pl-row" data-o="career"><b>Start a career</b></button>', say = (/** @type {string} */ t) => `<div class="pl"><p class="pl-row">${t}</p></div>`;
let lastSync = 0, lastSig = '';
/** @type {Promise<boolean> | null} */
let syncing = null;
/** @type {Record<string, string>} */
const nameCache = {};

/** Publish this device's runner and results to each league, and read the leagues back. */
export function syncLeagues({ force = false } = {}) {
  if (syncing) return syncing;
  // straight away when there is something new to publish (a result, a new week), else once a minute
  const c0 = loadCareer(), sig = JSON.stringify([LG.loadLeagues().list.map((/** @type {League} */ L) => L.results.length), c0?.season, c0?.wi]);
  if (!force && Date.now() - lastSync < (sig !== lastSig ? 4000 : 60000)) return Promise.resolve(false);
  syncing = (async () => {
    try {
      const me = await whoAmI(); if (!me) return false;
      const s = LG.loadLeagues(); if (!s.list.length) return false;
      const c = loadCareer(), mine = c && (!c.profile || c.profile === activeProfile(loadProfiles()).id) ? c : null;
      const entry = LG.entryFromCareer(mine);
      for (const L of s.list) {
        if (L.uid && L.uid !== me.uid) continue; // joined from another account
        try {
          // (read first: what another device of theirs has put there stays)
          const got = LG.cleanLeague(await getLeague(L.code), L.code);
          L.results = LG.mergeResults(L.results, got.results[me.uid] ?? []);
          // (no runner yet: the table can still be read, so a failed write mustn't stop the read)
          await putLeague(L.code, { entry: entry ?? undefined, results: L.results, name: L.name }).catch((e) => console.warn('league write', L.code, e));
          L.cache = LG.cleanLeague(await getLeague(L.code), L.code);
          if (L.cache.name) L.name = L.cache.name;
          L.uid = me.uid; L.at = Date.now();
        } catch (e) { console.warn('league sync', L.code, e); }
      }
      LG.saveLeagues(s);
      lastSync = Date.now(); lastSig = sig;
      return true;
    } finally { syncing = null; }
  })();
  return syncing;
}
/** @param {string[]} ids */
async function namesFor(ids) {
  const want = ids.filter((id) => !(id in nameCache));
  if (want.length) Object.assign(nameCache, await names(want).catch(() => ({})));
  for (const id of want) nameCache[id] ??= '';
  return nameCache;
}

// --- the way in ----------------------------------------------------------------------------------------
/** @param {App} app */
export async function leagueEntry(app, note = '') {
  page(app, 'Leagues', say('Checking for an account…'));
  const b = await backend(), me = await whoAmI();
  if (!b.kind) return page(app, 'Leagues', say('Leagues need you signed in, and you can\'t sign in from this copy of the game. You can still race friends on one screen.'));
  if (!me) return page(app, 'Leagues', `<div class="pl"><p class="pl-row">Sign in first, from your profile. Leagues are kept with your account.</p><button class="pl-row" data-o="profile"><b>Your profile</b></button></div>`);
  const s = LG.loadLeagues(), c = loadCareer();
  page(app, 'Leagues', `
    ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
    <div class="g2"><div class="pl lg-list"><h3 class="pl-h">Your leagues</h3>
      ${s.list.map((/** @type {League} */ L) => `<button class="pl-row" data-open="${esc(L.code)}"><span><b>${esc(L.name)}</b><small>Code ${esc(L.code)}${L.cache ? `, ${L.cache.members.length} in it` : ''}</small></span></button>`).join('') || '<p class="pl-row">You aren\'t in a league yet.</p>'}
      <p class="pl-note">Everyone plays their own career, and your runners meet in races.</p></div>
      <div class="pl"><div class="pl-row in"><label for="lg-name"><b>New league</b></label><input type="text" id="lg-name" maxlength="40" placeholder="Name" autocomplete="off"><button class="btn${s.list.length ? '' : ' go'}" data-o="new">Make it</button></div>
      <div class="pl-row in"><label for="lg-code"><b>Join a league</b></label><input type="text" id="lg-code" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn" data-o="join">Join</button></div>
      ${c ? `<div class="pl-row lg-me"><span><b>Your runner in leagues</b><small>${esc(fullName(c.ath))}, ${esc(c.team.name)}</small></span></div>` : `<p class="pl-row lg-me">Start a career and your runner joins your leagues.${s.list.length ? ' Until then you can still see the table.' : ''}</p>${START}`}</div></div>`);
  syncLeagues().then((ok) => { if (ok && q('.lg-list')) leagueEntry(app, note); });
}

/** a new league, or one joined with a code: its code @param {'new' | 'join'} o */
async function newOrJoin(o) {
  const uid = (await whoAmI())?.uid;
  if (!uid) throw new Error('Sign in first, from your profile.');
  if (o === 'new') {
    const name = val('#lg-name').trim() || `${activeProfile(loadProfiles()).name}'s league`;
    const code = await createLeague(name, LG.makeLeagueCode());
    LG.addLeague(code, name, uid);
    return code;
  }
  const code = LG.cleanCode(val('#lg-code'));
  if (!code) throw new Error('A league code is six letters and numbers.'); // checked before this is called
  await joinLeague(code);
  LG.addLeague(code, 'League', uid);
  return code;
}

/** @param {App} app @param {string} title @param {string} body @param {(() => void) | null} [back] */
function page(app, title, body, back = null) {
  bandPage(app, {
    look: { k: 'plain' }, screen: 'league', pageCls: 'lg',
    crumbs: '<button class="btn ghost small" data-o="back">← Back</button>',
    title: esc(title), body,
  });
  const pg = onPage({
    key: (e, t) => { if (e.key === 'Enter' && (t.id === 'lg-code' || t.id === 'lg-name')) q(`[data-o=${t.id === 'lg-code' ? 'join' : 'new'}]`, pg)?.click(); },
    click: async (b) => {
      const o = b.dataset.o, btn = /** @type {HTMLButtonElement} */ (b);
      if (o !== 'new' && o !== 'join') return go(app, b, back);
      if (o === 'new' && LG.loadLeagues().list.length >= LG.MAX_LEAGUES) return app.toast('That is enough leagues for now.');
      if (o === 'join' && !LG.cleanCode(val('#lg-code'))) return app.toast('A league code is six letters and numbers.');
      btn.disabled = true;
      try {
        const code = await newOrJoin(o);
        await syncLeagues({ force: true });
        return leaguePage(app, code);
      } catch (err) {
        btn.disabled = false;
        const x = /** @type {{ status?: number, message?: string }} */ (err);
        app.toast(x.status === 404 ? 'No league with that code.' : or(x.message, 'That didn\'t work.'));
      }
    },
  });
}

/** the page's other buttons @param {App} app @param {HTMLElement} b @param {(() => void) | null} back */
async function go(app, b, back) {
  const o = b.dataset.o, code = b.dataset.code ?? '';
  if (o === 'back') { if (back) return back(); const { multiEntry } = await import('./lobby.js'); return multiEntry(app); }
  if (o === 'copy') return void copyLine(b, code, 'League code, to copy');
  if (o === 'career') { await Promise.all([import('./look.js'), import('./leagueLive.js')]).catch(() => {}); return (await import('./career.js')).careerEntry(app); } // (with what the menu loads for it)
  if (o === 'profile') return profilePage(app, { back: () => leagueEntry(app) });
  if (b.dataset.open) return leaguePage(app, b.dataset.open);
  if (o === 'leave') {
    const { keepLeague } = await import('../game/pastCareers.js'), L = LG.loadLeagues().list.find((x) => x.code === code);
    ask(app, `<h3>Leave ${esc(L?.name ?? 'this league')}?</h3><p>This device forgets the league. You can join again with the code.${L?.results.length ? ' Your results stay under Past careers on the menu.' : ''}</p>`, ['Leave', 'Stay'],
      () => { LG.dropLeague(code); if (L) keepLeague(L); leagueEntry(app, 'Left the league on this device.'); });
    return;
  }
  if (o === 'refresh') { /** @type {HTMLButtonElement} */ (b).disabled = true; await syncLeagues({ force: true }); return leaguePage(app, code); }
}

// --- one league --------------------------------------------------------------------------------------------
/** @param {App} app @param {string} code */
export async function leaguePage(app, code) {
  const L = LG.loadLeagues().list.find((x) => x.code === code);
  if (!L) return leagueEntry(app);
  const C = LG.leagueNow(L);
  const nm = await namesFor(C.members);
  /** @param {string} u */
  const who = (u) => (u === L.uid ? 'You' : or(nm[u], 'A friend'));
  const T = LG.leagueTable(C);
  const h2h = /** @type {Record<string, Record<string, number> | undefined>} */ (T.h2h);
  const mine = LG.resultsOf(C, L.uid).slice(-10).reverse();
  const others = C.members.filter((/** @type {string} */ u) => u !== L.uid);
  /** @param {{ uid: string, rank: number, w: number, l: number }} r */
  const row = (r) => {
    const e = C.entries[r.uid];
    return `<tr class="${r.uid === L.uid ? 'me' : ''}"><td class="pl">${r.rank}</td><td>${esc(who(r.uid))}${noTag(numberOf(r.uid))}</td><td>${e ? `${esc(e.first)} ${esc(e.last)}<small class="muted"> ${esc(LEVEL[e.tier])}, season ${e.s}</small>` : '<span class="muted">No runner yet</span>'}</td><td class="opt">${e ? `<span class="swatch" style="background:${esc(e.team.colors[0])}"></span>${esc(e.team.name)}` : ''}</td><td class="r">${r.w}</td><td class="r">${r.l}</td></tr>`;
  };
  /** @param {ReturnType<typeof LG.resultsOf>[number]} r */
  const meet = (r) => `<li><span>${esc(r.m)}<small>v ${esc(who(r.vs))}${noTag(numberOf(r.vs))}${r.live ? ', live' : r.by === L.uid ? '' : ', in their race'}</small></span><span class="r">${r.me < r.th ? 'Won' : 'Lost'}<small>${r.d < 0.05 ? 'on the line' : `by ${gapS(r.d)}`}</small></span></li>`;
  page(app, L.name, `
    <div class="g2"><div><div class="pl"><div class="pl-row lg-code"><span><b>League code</b><small>Friends join with this</small></span><i class="lcd">${esc(code)}</i><button class="lk-a" data-o="copy" data-code="${esc(code)}">Copy</button></div></div>
    <div class="pl"><h3 class="pl-h">Table</h3>${tableHtml(['Pl', 'Player', 'Runner', ['Team', 'class="opt"'], ['Won', 'class="r"'], ['Lost', 'class="r"']], T.rows.map(row).join(''), 'res')}
    ${loadCareer() || C.entries[L.uid] ? '' : `<p class="pl-row">Start a career and your runner joins this league.</p>${START}`}
    <p class="pl-note">A win is finishing ahead of a league friend at a meet. If you both run the same meet, each in your own career, the first result counts. A live race counts before both.</p></div></div>
      <div><div class="pl"><h3 class="pl-h">Head to head</h3>${others.length ? `<ul class="pf-list">${others.map((/** @type {string} */ u) => `<li><span>You v ${esc(who(u))}${noTag(numberOf(u))}</span><span class="r">${h2h[L.uid]?.[u] ?? 0}–${h2h[u]?.[L.uid] ?? 0}</span></li>`).join('')}</ul>` : '<p class="pl-row">Nobody else yet. Send them the code.</p>'}</div>
      <div class="pl"><h3 class="pl-h">Your recent meets</h3>${mine.length ? `<ul class="pf-list">${mine.map(meet).join('')}</ul>` : '<p class="pl-row">No meets against league friends yet.</p>'}</div></div></div>
    <div class="r-end"><button class="lk-a" data-o="refresh" data-code="${esc(code)}">Refresh</button><button class="lk-a" data-o="leave" data-code="${esc(code)}">Leave on this device</button></div>`, () => leagueEntry(app));
}
