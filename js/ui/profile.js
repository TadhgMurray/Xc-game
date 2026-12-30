// The profile page: who is playing, their stats, the saves they own, other profiles on this
// device, and an account to keep the stats in step across devices.

import { esc, fmtTime, ordinal, store } from '../util.js';
import { kindOf } from '../data/events.js';
import { markText } from '../data/marks.js';
import { KITS } from '../game/multi.js';
import * as P from '../game/profiles.js';
import { backend, whoAmI, signIn, signUp, signOut, pullProfile, pushProfile } from '../net/account.js';
import { factsRow } from './facts.js';
import { q, val, hit, onPage, ask, kitDot, kitButtons, or, bandPage, plural, cutList, nameTyped, part, partTabs, pressRow, setRow } from './pageKit.js';
import { mine } from '../net/marks.js';
import { noTag } from './playerNo.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {ReturnType<typeof P.activeProfile>} Profile */

/** @param {number} t */
const dateText = (t) => { try { return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };
/** @type {Record<string, string>} */
const MODE = { quick: 'Quick race', career: 'Career', online: 'Online', league: 'League' };
/** @type {Record<string, string>} */
const KIND = { career: 'Career', coach: 'Coach (old save)', manager: 'Coach', shared: 'Shared career' };
/** a line of a list @param {string} name @param {string} small @param {string} end @param {string} [more] what it says once the list is all open */
const row = (name, small, end, more = '') => `<span><b>${name}</b>${small && `<small>${small}</small>`}${more && `<small class="more">${more}</small>`}</span><i>${end}</i>`;
const line = (/** @type {Parameters<typeof row>} */ ...a) => `<div class="pl-row">${row(...a)}</div>`, none = (/** @type {string} */ t) => `<div class="pl-row"><b>${t}</b></div>`;
/** the part a phone shows, and the row that is open */
let tab = 'races', open = '';

export const publicId = P.publicId;

// the strip on the title screen: who is playing, and a way to switch
export function whoStrip() {
  const st = P.loadProfiles(), p = P.activeProfile(st);
  return `${kitDot(p.kit)}<button class="who-name" data-who="profile" title="Your profile">${esc(p.name)}</button><button class="who-sw" data-who="switch">${st.list.length > 1 ? 'Switch' : 'Add a player'}</button>`;
}
/** @param {App} app @param {HTMLElement} b @param {() => void} rerender */
export function onWho(app, b, rerender) {
  if (b.dataset.who === 'profile') { profilePage(app); return true; }
  if (b.dataset.who === 'switch') { switchModal(app, rerender); return true; }
  return false;
}

/** @param {App} app @param {() => void} done */
export function switchModal(app, done) {
  const st = P.loadProfiles();
  const m = app.modal(`<h3>Who's playing?</h3>
    <div class="pf-pick">${st.list.map((/** @type {Profile} */ p) => `<button class="pf-row ${p.id === st.active ? 'on' : ''}" data-pid="${esc(p.id)}">${kitDot(p.kit)}<b>${esc(p.name)}</b><small>${plural(P.totals(p.stats).races, 'race')}</small></button>`).join('')}</div>
    ${st.list.length < P.MAX_PROFILES ? `<div class="pf-new"><label class="label" for="pf-nn">New player</label><div class="mp-join-row"><input type="text" id="pf-nn" maxlength="24" autocomplete="off" placeholder="Name"><button class="btn" data-add="1">Add</button></div></div>` : ''}
    <div class="btn-row"><button class="btn ghost" data-x="1">Close</button></div>`);
  m.onclick = (e) => {
    const b = hit(e);
    if (e.target === m || b?.dataset.x) { app.closeModal(); return; }
    if (b?.dataset.pid) { P.setActive(b.dataset.pid); app.closeModal(); done(); }
    if (b?.dataset.add) {
      const n = val('#pf-nn').trim(); if (!n) { q('#pf-nn')?.focus(); return; }
      const used = new Set(st.list.map((/** @type {Profile} */ p) => p.kit));
      P.addProfile(n, KITS.find((k) => !used.has(k.k))?.k ?? 'red'); app.closeModal(); done();
    }
  };
  m.onkeydown = (e) => { if (e.key === 'Enter' && /** @type {Element} */ (e.target).id === 'pf-nn') q('[data-add]', m)?.click(); };
}

// --- the page -----------------------------------------------------------------------------------
/** the profile's stats as the page shows them @param {Profile} p */
function stats(p) {
  const shared = [];
  for (const g of MPC?.loadMpCareers() ?? []) for (const x of g.players) if (x.prof === p.id && x.c) shared.push({ key: `shared:${g.id}:${x.slot}`, c: x.c });
  P.refreshSaves(p, P.savesNow(), shared); P.putProfile(p);
  const s = p.stats;
  const pbs = Object.entries(s.pb).map(([k, v]) => ({ k, ...v, label: P.pbLabel(k), best: s.best[k] }))
    .sort((a, b) => (a.k[0] === b.k[0] ? a.label.localeCompare(b.label) : +(a.k[0] !== 'x') * 2 - 1)); // cross country first
  return { s, T: P.totals(s), h2h: P.h2hTotals(s), pbs, saves: Object.entries(s.saves).map(([k, v]) => ({ ...v, k })).sort((a, b) => b.at - a.at), bf: s.c.saved?.races };
}

/** A PR as it is written: a time, or a jump's or a throw's mark. @param {{ k: string, t: number }} x */
const best = (x) => (kindOf(P.pbEvent(x.k)) ? markText(P.pbEvent(x.k), x.t) : fmtTime(x.t, x.k[0] === 't' ? 2 : 1));
/** @param {{ what: string, where?: string, vs?: string, pl: number, of: number, t: number, ev?: number, mode?: string }} r */
const recentRow = (r) => line(esc(r.what), esc([r.where !== r.what ? r.where : '', r.ev ? markText(r.ev, r.t) : fmtTime(r.t)].filter(Boolean).join(', ')), `${ordinal(r.pl)} of ${r.of}`, esc([r.vs ? `with ${r.vs}` : '', MODE[r.mode ?? ''] ?? ''].filter(Boolean).join(', ')));
/** the button that opens a save this device is on now @type {Record<string, string>} */
const OPENS = { career: 'harrier.career', manager: 'harrier.dynasty' };
/** @param {{ k: string, name: string, kind: string, line?: string, over?: boolean, races?: number, wins?: number, titles?: number }} x */
function saveRow(x) {
  const [kind, seed] = x.k.split(':'), now = !!OPENS[kind] && String(store.get(OPENS[kind])?.seed ?? 0) === seed;
  const won = [x.wins ? plural(x.wins, 'win') : '', x.titles ? plural(x.titles, 'title') : ''].filter(Boolean).join(', ');
  const html = row(esc(x.name), esc([x.kind === 'career' ? '' : KIND[x.kind], x.line, x.over ? 'finished' : '', won].filter(Boolean).join(', ')), x.races ? plural(x.races, 'race') : '');
  return now ? `<button class="pl-row" data-save="${kind}">${html}</button>` : `<div class="pl-row">${html}</div>`;
}

// shared careers (and the career code under them) load with the profile page, not with the menu
/** @type {typeof import('../game/mpCareer.js') | null} */
let MPC = null;

/** @param {App} app @param {{ back?: () => void, note?: string }} [o] */
export function profilePage(app, o = {}) {
  if (!q('#scr-page.on .pf')) { tab = 'races'; open = ''; }
  if (!MPC) { import('../game/mpCareer.js').then((m) => { MPC = m; profilePage(app, o); }).catch(console.error); return; }
  const { back = () => app.home(), note = '' } = o;
  const st = P.loadProfiles(), p = P.activeProfile(st);
  const { s, T, h2h, pbs, saves, bf } = stats(p);
  bandPage(app, {
    look: { k: 'plain' }, screen: 'profile', pageCls: 'pf r3', titleCls: 'pf-h',
    crumbs: '<button class="btn ghost small" data-o="back">← Back</button>',
    title: `<canvas class="sprite" data-sprite="profile" data-kit="${esc(p.kit)}" aria-hidden="true"></canvas>${esc(p.name)}`,
    head: factsRow([['Races', T.races], ['Wins', T.wins], ['Podiums', T.pods], ['Since', dateText(p.created)]]),
    body: `${note ? `<p class="mp-note">${esc(note)}</p>` : ''}${partTabs([['races', 'Races'], ['bests', 'Bests'], ['saves', 'Saves'], ['you', 'You']], tab)}
      <div ${part('bests', tab)}>${cutList('Personal bests', pbs.length ? pbs.map((x) => { const name = x.label.replace(' (new route)', ''); return line(esc(name), '', best(x), [name === x.label ? '' : 'New route', x.best ? `Best place ${ordinal(x.best)}` : ''].filter(Boolean).join(', ')); }) : [none('No races yet')], { more: !!pbs.length })}</div>
      <div ${part('races', tab)}>${cutList('Latest races', s.recent.length ? s.recent.map(recentRow) : [none('Nothing yet')], { n: 6, more: !!s.recent.length, note: bf ? `<p class="pl-note more">${bf} career race${bf === 1 ? '' : 's'} counted from a save made before profiles. Quick races from before then weren't kept, so they aren't counted.</p>` : '' })}
        ${h2h.length ? cutList('Head to head', h2h.map((x) => line(esc(or(x.name, 'Someone')), '', `Won ${x.w}, lost ${x.l}`)), { n: 5 }) : ''}</div>
      <div><div ${part('saves', tab)}>${cutList('Saves', saves.length ? saves.map(saveRow) : [none('No saves yet')], { n: 5 })}</div>
        <div ${part('you', tab)}><div class="pl"><h3 class="pl-h">You</h3>
          ${setRow('name', 'Name', esc(p.name), `<input type="text" id="pf-name" value="${esc(p.name)}" maxlength="24" autocomplete="off" aria-label="Name">`, open)}
          ${setRow('kit', 'Uniform', esc(KITS.find((k) => k.k === p.kit)?.label ?? ''), `<div class="kits">${kitButtons(p.kit, 'data-kit')}</div>`, open)}
          ${setRow('acct', 'Account', p.account ? esc(or(p.account.user, 'Linked')) : 'On this device', '<div id="pf-acct"><p>Checking…</p></div>', open)}</div>
        <div class="pl"><h3 class="pl-h">Players</h3>${st.list.map((/** @type {Profile} */ x) => (x.id === p.id ? `<div class="pl-row me">${kitDot(x.kit)}<b>${esc(x.name)}</b><i>Playing</i></div>` : `<button class="pl-row" data-use="${esc(x.id)}">${kitDot(x.kit)}<b>${esc(x.name)}</b><i>Play as</i></button>`)).join('')}
          <button class="pl-row" data-o="switch"><b>Add a player</b></button>${st.list.length > 1 ? '<button class="pl-row" data-o="del"><b>Remove this profile</b></button>' : ''}</div></div></div>`,
  });
  const rer = (n = '') => profilePage(app, { back, note: n });
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let nameT;
  onPage({
    input: (t) => { if (t.id === 'pf-name') { nameTyped(t); clearTimeout(nameT); nameT = setTimeout(() => P.editProfile(p.id, { name: t.value }), 400); } },
    click: async (b) => {
      if (b.dataset.pt) { tab = b.dataset.pt; return; }
      if (b.dataset.row) { open = pressRow(b); return; }
      // a name still waiting to be saved is saved first, so the next page shows it
      const nm = /** @type {HTMLInputElement | null} */ (q('#pf-name'));
      if (nameT !== undefined && nm) { clearTimeout(nameT); nameT = undefined; P.editProfile(p.id, { name: nm.value }); }
      if (b.dataset.o === 'back') return back();
      if (b.dataset.save) return b.dataset.save === 'career' ? import('./career.js').then((m) => m.continueCareer(app)).catch(app.loadFailed) : import('./manager.js').then((m) => m.continueDynasty(app)).catch(app.loadFailed);
      if (b.dataset.kit) { P.editProfile(p.id, { kit: b.dataset.kit }); return rer(); }
      if (b.dataset.use) { P.setActive(b.dataset.use); return rer(); }
      if (b.dataset.o === 'switch') return switchModal(app, () => rer());
      if (b.dataset.o === 'del') return ask(app, `<h3>Remove ${esc(p.name)}?</h3><p>Their stats go. Their saves stay and move to the next player.</p>`, ['Remove', 'Keep'], () => { P.removeProfile(p.id); rer(); });
      return onAccount(app, b, p, back);
    },
  });
  accountBox(p);
}

// --- the account box ------------------------------------------------------------------------------
const outBtn = '<button class="btn small ghost" data-a="out">Sign out</button>';
/** @param {Profile} p */
async function accountBox(p) {
  if (!q('#pf-acct')) return;
  const b = await backend(), me = await whoAmI();
  const box = q('#pf-acct'); if (!box) return;
  box.innerHTML = accountText(p, b.kind, me);
}
/**
 * @param {Profile} p @param {string | null} kind how this copy of the game signs in, if it can
 * @param {Awaited<ReturnType<typeof whoAmI>>} me
 */
function accountText(p, kind, me) {
  if (!kind) return '<p>Kept on this device. You can\'t sign in from this copy of the game.</p>';
  if (p.account && me?.uid !== p.account.uid) return `<p>Linked to <b>${esc(or(p.account.user, 'another account'))}</b>. Sign in to sync.</p>${kind === 'relay' ? signForm() : ''}`;
  if (!me) return `${mine().no ? `<p>Your number is ${noTag(mine().no)}.</p>` : ''}<p>Sign in to keep this profile's stats on your other devices too.</p>${signForm()}`;
  const out = me.kind === 'relay' ? outBtn : '';
  if (p.account) return `<p>Linked to <b>${esc(or(me.user, 'your account'))}</b>${noTag(me.no)}.${p.syncedAt ? ` Last synced ${esc(dateText(p.syncedAt))}.` : ''}</p><div class="btn-row"><button class="btn small" data-a="sync">Sync now</button>${out}</div>`;
  return `<p>${me.kind === 'claude' ? 'You\'re signed in' : `Signed in as <b>${esc(me.user)}</b>${noTag(me.no)}`}. Link this profile to keep its stats there too.</p><div class="btn-row"><button class="btn small go" data-a="link">Link and sync</button>${out}</div>`;
}
const signForm = () => `<div class="pf-sign"><input type="text" id="pf-user" maxlength="20" autocomplete="username" placeholder="Username" aria-label="Username"><input type="password" id="pf-pass" maxlength="200" autocomplete="current-password" placeholder="Password" aria-label="Password"><div class="btn-row"><button class="btn small go" data-a="in">Sign in</button><button class="btn small" data-a="up">New account</button></div><p class="muted pf-small" id="pf-err"></p></div>`;

/** @param {App} app @param {HTMLElement} b @param {Profile} p @param {() => void} back where the page was opened from */
async function onAccount(app, b, p, back) {
  const a = b.dataset.a; if (!a) return;
  /** @param {string} t */
  const err = (t) => { const x = q('#pf-err'); if (x) x.textContent = t; else app.toast(t); };
  const busy = (/** @type {boolean} */ on) => { /** @type {HTMLButtonElement} */ (b).disabled = on; };
  try {
    if (a === 'out') { await signOut(); return profilePage(app, { back }); }
    if (a === 'in' || a === 'up') {
      const user = val('#pf-user').trim(), pass = val('#pf-pass');
      if (!user || !pass) return err('Type a username and a password.');
      busy(true);
      await (a === 'up' ? signUp(user, pass, mine().key) : signIn(user, pass));
      if (a === 'up' && !p.account) P.nameFromAccount(p.id, user);
    } else busy(true);
    const r = await syncProfile(p.id);
    const done = a === 'in' || a === 'up' ? 'Signed in and synced.' : 'Synced.';
    if (!q('#pf-acct')) return app.toast(r.ok ? done : or(r.why, 'Not synced.')); // (left before the answer came: stay where they are now)
    profilePage(app, { back, note: r.ok ? done : r.why });
  } catch (e) {
    busy(false);
    const x = /** @type {{ status?: number, message?: string }} */ (e);
    err(x.status === 429 ? 'Too many tries. Wait a minute and try again.' : or(x.message, 'That didn\'t work.'));
  }
}

/** Pull this profile's copy from the account, merge, and push the result back. @param {string} id */
export async function syncProfile(id) {
  const me = await whoAmI();
  let p = P.profileById(id);
  if (!me || !p) return { ok: false, why: 'Not signed in.' };
  if (p.account && p.account.uid !== me.uid) return { ok: false, why: 'This profile belongs to another account.' };
  if (P.loadProfiles().list.some((/** @type {Profile} */ x) => x.id !== id && x.account?.uid === me.uid)) return { ok: false, why: 'Another profile on this device is linked to that account.' };
  const remote = P.cleanProfile(await pullProfile());
  if (remote) p = P.mergeProfile(p, remote);
  p.account = { kind: me.kind, uid: me.uid, user: or(me.user, '') };
  p.syncedAt = Date.now();
  const doc = { ...p }; delete doc.account; delete doc.syncedAt;
  const T = P.totals(p.stats);
  const summary = { kit: p.kit, races: T.races, wins: T.wins, pods: T.pods, at: p.syncedAt };
  await pushProfile(doc, /** @type {null} */ (/** @type {unknown} */ (summary))); // its parameter is untyped (null by default)
  P.putProfile(p);
  return { ok: true, p };
}

// In the background, after races and on the title screen: the playing profile's stats go up
// when they've changed, and leagues get this device's runner and results. Quiet on failure;
// the next try picks it up.
/** @type {Record<string, string>} */
const lastSig = {};
let autoAt = 0;
export async function autoSync() {
  try {
    const p = P.activeProfile(P.loadProfiles());
    const sig = JSON.stringify(P.totals(p.stats)) + Object.keys(p.stats.pb).length + p.name + p.kit;
    if (p.account && Date.now() - autoAt > 8000 && lastSig[p.id] !== sig) {
      const me = await whoAmI();
      if (me?.uid === p.account.uid) { autoAt = Date.now(); const r = await syncProfile(p.id); if (r.ok) lastSig[p.id] = sig; }
    }
    // only a device that is in a league loads the league code for it
    const lg = /** @type {{ list?: unknown[] } | null} */ (store.get('harrier.leagues'));
    if (!lg?.list?.length) return;
    const { syncLeagues } = await import('./league.js');
    await syncLeagues();
  } catch (e) { console.warn('sync', e); }
}
