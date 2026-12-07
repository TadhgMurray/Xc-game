// The profile page: who is playing, their stats, the saves they own, other profiles on this
// device, and an account to keep the stats in step across devices.

import { $, esc, fmtTime, ordinal } from '../util.js';
import { KITS, kitOf } from '../game/multi.js';
import * as P from '../game/profiles.js';
import { backend, whoAmI, signIn, signUp, signOut, pullProfile, pushProfile } from '../net/account.js';
import { factsRow } from './facts.js';
import { loadMpCareers } from '../game/mpCareer.js';

const kitSwatch = (k) => { const K = kitOf(k); return `<i class="kit-dot" style="--k1:${K.colors[0]};--k2:${K.colors[1]}"></i>`; };
const dateText = (t) => { try { return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };
const MODE = { quick: 'Quick race', career: 'Career', online: 'Online', league: 'League' };
const KIND = { career: 'Career', coach: 'Coach', manager: 'Team manager', shared: 'Shared career' };

export const publicId = P.publicId;

// the strip on the title screen: who is playing, and a way to switch
export function whoStrip() {
  const st = P.loadProfiles(), p = P.activeProfile(st);
  return `${kitSwatch(p.kit)}<button class="who-name" data-who="profile" title="Your profile">${esc(p.name)}</button><button class="who-sw" data-who="switch">${st.list.length > 1 ? 'Switch' : 'Add a player'}</button>`;
}
export function onWho(app, b, rerender) {
  if (b.dataset.who === 'profile') { profilePage(app); return true; }
  if (b.dataset.who === 'switch') { switchModal(app, rerender); return true; }
  return false;
}

export function switchModal(app, done) {
  const st = P.loadProfiles();
  const m = app.modal(`<h3>Who's playing?</h3>
    <div class="pf-pick">${st.list.map((p) => `<button class="pf-row ${p.id === st.active ? 'on' : ''}" data-pid="${esc(p.id)}">${kitSwatch(p.kit)}<b>${esc(p.name)}</b><small>${P.totals(p.stats).races} races</small></button>`).join('')}</div>
    ${st.list.length < P.MAX_PROFILES ? `<div class="pf-new"><label class="label" for="pf-nn">New player</label><div class="mp-join-row"><input type="text" id="pf-nn" maxlength="24" autocomplete="off" placeholder="Name"><button class="btn" data-add="1">Add</button></div></div>` : ''}
    <div class="btn-row"><button class="btn ghost" data-x="1">Close</button></div>`);
  m.onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target === m || b?.dataset.x) { app.closeModal(); return; }
    if (!b) return;
    if (b.dataset.pid) { P.setActive(b.dataset.pid); app.closeModal(); done?.(); }
    if (b.dataset.add) {
      const n = $('#pf-nn')?.value.trim(); if (!n) { $('#pf-nn')?.focus(); return; }
      const used = new Set(st.list.map((p) => p.kit)), kit = KITS.find((k) => !used.has(k.k))?.k || 'red';
      P.addProfile(n, kit); app.closeModal(); done?.();
    }
  };
  m.onkeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'pf-nn') m.querySelector('[data-add]')?.click(); };
}

// --- the page -----------------------------------------------------------------------------------
export function profilePage(app, { back = () => app.home(), note = '' } = {}) {
  const st = P.loadProfiles(), p = P.activeProfile(st);
  const shared = [];
  for (const g of loadMpCareers()) for (const x of g.players) if (x.prof === p.id && x.c) shared.push({ key: `shared:${g.id}:${x.slot}`, c: x.c });
  P.refreshSaves(p, P.savesNow(), shared); P.putProfile(p);
  const s = p.stats, T = P.totals(s), h2h = P.h2hTotals(s);
  const pbs = Object.entries(s.pb).map(([k, v]) => ({ k, ...v, label: P.pbLabel(k), best: s.best[k] })).sort((a, b) => (a.k[0] === b.k[0] ? a.label.localeCompare(b.label) : a.k[0] === 'x' ? -1 : 1));
  const saves = Object.values(s.saves).sort((a, b) => b.at - a.at);
  const bf = s.c.saved?.races;
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><button class="btn ghost small" data-o="back">← Back</button><span class="tag">Profile</span></div>
      <h2 class="pf-h"><canvas class="sprite" data-sprite="profile" data-kit="${esc(p.kit)}" aria-hidden="true"></canvas>${esc(p.name)}</h2>
      ${factsRow([['Races', T.races], ['Wins', T.wins], ['Podiums', T.pods], ['Since', dateText(p.created)]])}
    </div></div>
    <div class="page"><div class="page-in pf">
      ${note ? `<p class="mp-note">${esc(note)}</p>` : ''}
      <div class="grid2">
        <div style="display:grid;gap:22px;align-content:start">
          <div class="panel"><h3>Personal bests</h3>${pbs.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Race</th><th class="r">Best</th><th class="r">Best place</th></tr></thead><tbody>${pbs.map((x) => `<tr><td>${esc(x.label)}</td><td class="r"><b>${fmtTime(x.t, x.k[0] === 't' ? 2 : 1)}</b></td><td class="r">${x.best ? ordinal(x.best) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No races yet.</p>'}</div>
          <div class="panel"><h3>Recent results</h3>${s.recent.length ? `<ul class="pf-list">${s.recent.map((r) => `<li><span>${esc(r.what)}${r.where && r.where !== r.what ? `<small>${esc(r.where)}${r.vs ? `, with ${esc(r.vs)}` : ''}</small>` : r.vs ? `<small>with ${esc(r.vs)}</small>` : ''}</span><span class="r">${ordinal(r.pl)} of ${r.of}<small>${fmtTime(r.t)}${r.mode ? `, ${esc(MODE[r.mode] || '')}` : ''}</small></span></li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}
            ${bf ? `<p class="muted pf-small">${bf} career race${bf === 1 ? '' : 's'} counted from a save made before profiles. Quick races from before then weren't kept, so they aren't counted.</p>` : ''}</div>
          <div class="panel"><h3>Head to head</h3>${h2h.length ? `<div class="tbl-wrap"><table class="res"><thead><tr><th>Against</th><th class="r">Won</th><th class="r">Lost</th></tr></thead><tbody>${h2h.map((x) => `<tr><td>${esc(x.name || 'Someone')}</td><td class="r">${x.w}</td><td class="r">${x.l}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Race someone else, on one screen or online, and the record goes here.</p>'}</div>
        </div>
        <div style="display:grid;gap:22px;align-content:start">
          <div class="panel"><h3>Saves</h3>${saves.length ? `<ul class="pf-list">${saves.map((x) => `<li><span>${esc(x.name)}<small>${esc(KIND[x.kind] || '')}${x.line ? `, ${esc(x.line)}` : ''}${x.over ? ', finished' : ''}</small></span><span class="r">${x.races ? `${x.races} races` : ''}<small>${x.wins ? `${x.wins} wins` : ''}${x.titles ? `${x.wins ? ', ' : ''}${x.titles} titles` : ''}</small></span></li>`).join('')}</ul>` : '<p class="muted">No saves yet.</p>'}</div>
          <div class="panel"><h3>Name and kit</h3>
            <div class="mp-me"><div><label class="label" for="pf-name">Name</label><input type="text" id="pf-name" value="${esc(p.name)}" maxlength="24" autocomplete="off"></div>
            <div><span class="label">Kit</span><div class="kits">${KITS.map((k) => `<button class="kit ${p.kit === k.k ? 'on' : ''}" data-kit="${k.k}" title="${k.label}" aria-label="${k.label} kit" style="--k1:${k.colors[0]};--k2:${k.colors[1]}"></button>`).join('')}</div></div></div></div>
          <div class="panel" id="pf-acct"><h3>Account</h3><p class="muted">Checking…</p></div>
          <div class="panel"><h3>Players on this device</h3><ul class="pf-list">${st.list.map((x) => `<li class="${x.id === p.id ? 'me' : ''}"><span>${kitSwatch(x.kit)} ${esc(x.name)}</span><span class="r">${x.id === p.id ? '<small>Playing</small>' : `<button class="btn small" data-use="${esc(x.id)}">Play as</button>`}</span></li>`).join('')}</ul>
            <div class="btn-row"><button class="btn small" data-o="switch">Add a player</button>${st.list.length > 1 ? '<button class="btn small ghost" data-o="del">Remove this profile</button>' : ''}</div></div>
        </div>
      </div>
    </div></div>`, 'profile');
  const rer = (n = '') => profilePage(app, { back, note: n });
  const page = $('#scr-page');
  page.onchange = null; page.onkeydown = null;
  page.oninput = (e) => { if (e.target.id === 'pf-name') { clearTimeout(page._nt); page._nt = setTimeout(() => P.editProfile(p.id, { name: e.target.value }), 400); } };
  page.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.o === 'back') return back();
    if (b.dataset.kit) { P.editProfile(p.id, { kit: b.dataset.kit }); return rer(); }
    if (b.dataset.use) { P.setActive(b.dataset.use); return rer(); }
    if (b.dataset.o === 'switch') return switchModal(app, () => rer());
    if (b.dataset.o === 'del') {
      const m = app.modal(`<h3>Remove ${esc(p.name)}?</h3><p>Their stats go. Their saves stay and move to the next player.</p><div class="btn-row"><button class="btn go" data-y="1">Remove</button><button class="btn" data-n="1">Keep</button></div>`);
      m.onclick = (e2) => { if (e2.target.closest('[data-y]')) { P.removeProfile(p.id); app.closeModal(); rer(); } else if (e2.target.closest('[data-n]') || e2.target === m) app.closeModal(); };
      return;
    }
    if (await onAccount(app, b, p)) return;
  };
  accountBox(p);
}

// --- the account box ------------------------------------------------------------------------------
async function accountBox(p) {
  const box = $('#pf-acct'); if (!box) return;
  const b = await backend(), me = await whoAmI();
  if (!$('#pf-acct')) return;
  let html = '<h3>Account</h3>';
  if (!b.kind) html += '<p>Profiles are kept on this device. On a copy of the game with an account server you can sign in and keep your stats on more than one device.</p>';
  else if (p.account && (!me || me.uid !== p.account.uid)) html += `<p>Linked to <b>${esc(p.account.user || 'another account')}</b>. Sign in to sync.</p>${b.kind === 'relay' ? signForm() : ''}`;
  else if (me && p.account) html += `<p>Linked to <b>${esc(me.user || (me.kind === 'claude' ? 'your claude.ai account' : 'your account'))}</b>.${p.syncedAt ? ` Last synced ${esc(dateText(p.syncedAt))}.` : ''}</p><div class="btn-row"><button class="btn small" data-a="sync">Sync now</button>${me.kind === 'relay' ? '<button class="btn small ghost" data-a="out">Sign out</button>' : ''}</div>`;
  else if (me) html += `<p>${me.kind === 'claude' ? 'You\'re signed in to claude.ai' : `Signed in as <b>${esc(me.user)}</b>`}. Link this profile to keep its stats there too.</p><div class="btn-row"><button class="btn small go" data-a="link">Link and sync</button>${me.kind === 'relay' ? '<button class="btn small ghost" data-a="out">Sign out</button>' : ''}</div>`;
  else html += `<p>Sign in to keep this profile's stats on the server too.</p>${signForm()}`;
  box.innerHTML = html;
}
const signForm = () => `<div class="pf-sign"><input type="text" id="pf-user" maxlength="20" autocomplete="username" placeholder="Username" aria-label="Username"><input type="password" id="pf-pass" maxlength="200" autocomplete="current-password" placeholder="Password" aria-label="Password"><div class="btn-row"><button class="btn small go" data-a="in">Sign in</button><button class="btn small" data-a="up">New account</button></div><p class="muted pf-small" id="pf-err"></p></div>`;

async function onAccount(app, b, p) {
  const a = b.dataset.a; if (!a) return false;
  const err = (t) => { const x = $('#pf-err'); if (x) x.textContent = t; else app.toast(t); };
  try {
    if (a === 'in' || a === 'up') {
      const user = $('#pf-user')?.value.trim() || '', pass = $('#pf-pass')?.value || '';
      if (!user || !pass) return err('Type a username and a password.'), true;
      b.disabled = true;
      await (a === 'up' ? signUp(user, pass) : signIn(user, pass));
      const r = await syncProfile(p.id);
      profilePage(app, { note: r.ok ? 'Signed in and synced.' : r.why });
    } else if (a === 'link' || a === 'sync') {
      b.disabled = true;
      const r = await syncProfile(p.id);
      profilePage(app, { note: r.ok ? 'Synced.' : r.why });
    } else if (a === 'out') { await signOut(); profilePage(app); }
  } catch (e) { b.disabled = false; err(e.status === 429 ? 'Too many tries. Wait a minute and try again.' : e.message || 'That didn\'t work.'); }
  return true;
}

// Pull this profile's copy from the account, merge, and push the result back.
export async function syncProfile(id) {
  const me = await whoAmI();
  let p = P.profileById(id);
  if (!me || !p) return { ok: false, why: 'Not signed in.' };
  if (p.account && p.account.uid !== me.uid) return { ok: false, why: 'This profile belongs to another account.' };
  const st = P.loadProfiles();
  if (st.list.some((x) => x.id !== id && x.account?.uid === me.uid)) return { ok: false, why: 'Another profile on this device is linked to that account.' };
  const remote = P.cleanProfile(await pullProfile());
  if (remote) p = P.mergeProfile(p, remote);
  p.account = { kind: me.kind, uid: me.uid, user: me.user || '' };
  p.syncedAt = Date.now();
  const { account, syncedAt, ...doc } = p;
  const T = P.totals(p.stats);
  await pushProfile(doc, { kit: p.kit, races: T.races, wins: T.wins, pods: T.pods, at: p.syncedAt });
  P.putProfile(p);
  return { ok: true, p };
}

// In the background, after races and on the title screen: the playing profile's stats go up
// when they've changed, and leagues get this device's runner and results. Quiet on failure;
// the next try picks it up.
const lastSig = {};
let autoAt = 0;
export async function autoSync() {
  try {
    const p = P.activeProfile(P.loadProfiles());
    if (p.account && Date.now() - autoAt > 8000) {
      const sig = JSON.stringify(P.totals(p.stats)) + Object.keys(p.stats.pb).length + p.name + p.kit;
      if (lastSig[p.id] !== sig) {
        const me = await whoAmI();
        if (me && me.uid === p.account.uid) { autoAt = Date.now(); const r = await syncProfile(p.id); if (r.ok) lastSig[p.id] = sig; }
      }
    }
    const { syncLeagues } = await import('./league.js');
    await syncLeagues();
  } catch (e) { console.warn('sync', e); }
}
