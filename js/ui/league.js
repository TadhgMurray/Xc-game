// Leagues on screen: make one, join one with a code, the table, and keeping your entry up to date.
// The game side is js/game/league.js; the network is js/net/account.js.

import { $, esc, store } from '../util.js';
import * as LG from '../game/league.js';
import { whoAmI, backend, createLeague, joinLeague, getLeague, putLeague, names } from '../net/account.js';
import { loadCareer } from '../game/career.js';
import { fullName } from '../sim/athlete.js';
import { profilePage } from './profile.js';
import { activeProfile, loadProfiles } from '../game/profiles.js';

const LEVEL = { hs: 'High school', college: 'College', pro: 'Pro' };
let lastSync = 0, syncing = null, lastSig = '';
const nameCache = {};

// Publish this device's runner and results to each league, and read the leagues back.
export function syncLeagues({ force = false } = {}) {
  if (syncing) return syncing;
  // straight away when there is something new to publish (a result, a new week), else once a minute
  const c0 = loadCareer(), sig = JSON.stringify([LG.loadLeagues().list.map((L) => L.results.length), c0?.season, c0?.wi]);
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
          await putLeague(L.code, { entry, results: L.results, name: L.name });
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
async function namesFor(ids) {
  const want = ids.filter((id) => !(id in nameCache));
  if (want.length) Object.assign(nameCache, await names(want).catch(() => ({})));
  for (const id of want) if (!(id in nameCache)) nameCache[id] = '';
  return nameCache;
}

// --- the way in ----------------------------------------------------------------------------------------
export async function leagueEntry(app, note = '') {
  page(app, 'Leagues', '<p class="muted">Checking for an account…</p>');
  const b = await backend(), me = await whoAmI();
  if (!b.kind) return page(app, 'Leagues', `<p>Leagues need somewhere to keep the league: claude.ai, or a copy of the game with an account server. This copy has neither, so leagues are off here.</p>`);
  if (!me) return page(app, 'Leagues', `<p>Sign in first, from your profile. Leagues are kept with your account.</p><div class="btn-row"><button class="btn go" data-o="profile">Your profile</button></div>`);
  const s = LG.loadLeagues(), c = loadCareer();
  page(app, 'Leagues', `
    ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
    <p class="lg-me">${c ? `Your runner in leagues: <b>${esc(fullName(c.ath))}</b>, ${esc(c.team.name)} (your career).` : 'Start a career and your runner joins your leagues. Until then you can still see the table.'}</p>
    ${s.list.length ? `<ul class="pf-list lg-list">${s.list.map((L) => `<li><span><b>${esc(L.name)}</b><small>Code ${esc(L.code)}${L.cache ? `, ${L.cache.members.length} in it` : ''}</small></span><span class="r"><button class="btn small" data-open="${esc(L.code)}">Open</button></span></li>`).join('')}</ul>` : '<p class="muted">You aren\'t in a league yet.</p>'}
    <div class="grid2">
      <div><h3>New league</h3><div class="mp-join-row"><input type="text" id="lg-name" maxlength="40" placeholder="League name" autocomplete="off" aria-label="League name"><button class="btn go" data-o="new">Make it</button></div></div>
      <div><h3>Join a league</h3><div class="mp-join-row"><input type="text" id="lg-code" maxlength="8" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="League code"><button class="btn" data-o="join">Join</button></div></div>
    </div>`);
  syncLeagues().then((ok) => { if (ok && $('.lg-list')) leagueEntry(app, note); });
}

function page(app, title, body, back = null) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button></div><h2>${esc(title)}</h2></div></div>
    <div class="page"><div class="page-in lg">${body}</div></div>`, 'league');
  const pg = $('#scr-page');
  pg.oninput = null; pg.onchange = null;
  pg.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'lg-code') pg.querySelector('[data-o=join]')?.click(); if (e.key === 'Enter' && e.target.id === 'lg-name') pg.querySelector('[data-o=new]')?.click(); };
  pg.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const o = b.dataset.o;
    if (o === 'back') { if (back) return back(); const { multiEntry } = await import('./lobby.js'); return multiEntry(app); }
    if (o === 'profile') return profilePage(app, { back: () => leagueEntry(app) });
    if (b.dataset.open) return leaguePage(app, b.dataset.open);
    if (o === 'leave') { LG.dropLeague(b.dataset.code); return leagueEntry(app, 'Left the league on this device.'); }
    if (o === 'refresh') { b.disabled = true; await syncLeagues({ force: true }); return leaguePage(app, b.dataset.code); }
    try {
      if (o === 'new') {
        if (LG.loadLeagues().list.length >= LG.MAX_LEAGUES) return app.toast('That is enough leagues for now.');
        b.disabled = true;
        const me = await whoAmI();
        const name = $('#lg-name')?.value.trim() || `${activeProfile(loadProfiles()).name}'s league`;
        const code = await createLeague(name, LG.makeLeagueCode());
        LG.addLeague(code, name, me.uid);
        await syncLeagues({ force: true });
        return leaguePage(app, code);
      }
      if (o === 'join') {
        const code = LG.cleanCode($('#lg-code')?.value);
        if (!code) return app.toast('A league code is six letters and numbers.');
        b.disabled = true;
        const me = await whoAmI();
        await joinLeague(code);
        LG.addLeague(code, 'League', me.uid);
        await syncLeagues({ force: true });
        return leaguePage(app, code);
      }
    } catch (err) { b.disabled = false; app.toast(err.status === 404 ? 'No league with that code.' : err.message || 'That didn\'t work.'); }
  };
}

// --- one league --------------------------------------------------------------------------------------------
export async function leaguePage(app, code) {
  const s = LG.loadLeagues(), L = s.list.find((x) => x.code === code);
  if (!L) return leagueEntry(app);
  const C = L.cache || { members: [], entries: {}, results: {} };
  const nm = await namesFor(C.members);
  const who = (u) => (u === L.uid ? 'You' : nm[u] || 'A friend');
  const T = LG.leagueTable(C);
  const mine = (L.results || []).slice(-10).reverse();
  page(app, L.name, `
    <div class="mp-code lg-code"><span class="label">League code</span><b class="lcd">${esc(code)}</b><small>Friends join with this code from Leagues.</small></div>
    <div class="tbl-wrap"><table class="res"><thead><tr><th>Pl</th><th>Player</th><th>Runner</th><th class="opt">Team</th><th class="r">Won</th><th class="r">Lost</th></tr></thead><tbody>
      ${T.rows.map((r) => { const e = C.entries[r.uid]; return `<tr class="${r.uid === L.uid ? 'me' : ''}"><td class="pl">${r.rank}</td><td>${esc(who(r.uid))}</td><td>${e ? `${esc(e.first)} ${esc(e.last)}<small class="muted"> ${esc(LEVEL[e.tier])}, season ${e.s}</small>` : '<span class="muted">No runner yet</span>'}</td><td class="opt">${e ? `<span class="swatch" style="background:${esc(e.team.colors[0])}"></span>${esc(e.team.name)}` : ''}</td><td class="r">${r.w}</td><td class="r">${r.l}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="muted pf-small">A win is finishing ahead of a league friend at a meet. Friends turn up in your races when they'd plausibly be there: the same level and region, or a championship or big invitational. When they aren't online, the computer runs them on their real ratings.</p>
    <div class="grid2">
      <div><h3>Head to head</h3>${C.members.filter((u) => u !== L.uid).length ? `<ul class="pf-list">${C.members.filter((u) => u !== L.uid).map((u) => `<li><span>You v ${esc(who(u))}</span><span class="r">${T.h2h[L.uid]?.[u] || 0}–${T.h2h[u]?.[L.uid] || 0}</span></li>`).join('')}</ul>` : '<p class="muted">Nobody else yet. Send them the code.</p>'}</div>
      <div><h3>Your recent meets</h3>${mine.length ? `<ul class="pf-list">${mine.map((r) => `<li><span>${esc(r.m)}<small>v ${esc(who(r.vs))}${r.live ? ', live' : ''}</small></span><span class="r">${r.me < r.th ? 'Won' : 'Lost'}<small>${r.d < 0.05 ? "on the line" : `by ${r.d.toFixed(1)} s`}</small></span></li>`).join('')}</ul>` : '<p class="muted">No meets against league friends yet.</p>'}</div>
    </div>
    <div class="btn-row"><button class="btn small" data-o="refresh" data-code="${esc(code)}">Refresh</button><button class="btn small ghost" data-o="leave" data-code="${esc(code)}">Leave on this device</button></div>`, () => leagueEntry(app));
}
