// Google in the profile page's account box: a second way in, for those who forget a password. Loaded only there, and only
// when the server has Google's client id (server/google.mjs); Google's own script only once its button is to be drawn.
// https://developers.google.com/identity/gsi/web/reference/js-reference

import { api, backend, googleSignUp, keepSignIn, whoAmI } from '../net/account.js';
import { mine } from '../net/marks.js';
import { q, val } from './pageKit.js';

/** @typedef {{ credential?: string }} Said */
/** @typedef {{ initialize(o: { client_id: string, nonce: string, callback: (r: Said) => void }): void,
 *   renderButton(el: HTMLElement, o: Record<string, string | number>): void }} Gsi */
/** @typedef {{ err: (t: string) => void, fail: (e: unknown) => void, signedIn: () => Promise<void>, again: (note?: string) => void }} Page */

const SRC = 'https://accounts.google.com/gsi/client';
/** @type {Promise<Gsi> | null} */
let script = null;
const load = () => script ??= new Promise((/** @type {(g: Gsi) => void} */ res, rej) => {
  const s = document.createElement('script');
  const off = () => { script = null; s.remove(); rej(new Error("Google's button didn't load.")); };
  s.src = SRC; s.async = true; s.onerror = off;
  s.onload = () => { const g = /** @type {{ google?: { accounts?: { id?: Gsi } } }} */ (globalThis).google?.accounts?.id; if (g) res(g); else off(); };
  document.head.append(s);
});

/** Google's button in the box, and what it said sent to the server. @param {Page} page @param {(j: Record<string, unknown>) => unknown} then */
async function button(page, then) {
  const box = q('#pf-google'), b = await backend();
  if (!box || b.kind !== 'relay' || !b.google) return;
  try {
    const [g, { nonce }] = await Promise.all([load(), api(b, 'POST', 'google/nonce', {})]);
    if (!box.isConnected) return;
    g.initialize({ client_id: b.google, nonce: String(nonce), callback: async (r) => {
      if (!box.isConnected) return;
      try { await then(await api(b, 'POST', 'google', { credential: r.credential })); } catch (e) { page.fail(e); void button(page, then); } // (a nonce is good once)
    } });
    box.textContent = '';
    g.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', width: 240 });
  } catch (e) { if (box.isConnected) page.fail(e); }
}

const NEW = `<div class="pf-sign"><input type="text" id="pf-gname" maxlength="20" autocomplete="username" placeholder="Pick a username" aria-label="Username"><div class="btn-row"><button class="btn small go" data-a="g-new">New account</button><button class="btn small ghost" data-a="g-have">I have an account</button></div><p class="muted pf-small" id="pf-err"></p></div>`;
const PASS = `<div class="pf-sign"><input type="password" id="pf-newpass" maxlength="200" autocomplete="new-password" placeholder="New password" aria-label="New password"><div class="btn-row"><button class="btn small go" data-a="g-save">Save password</button></div></div>`;
const OFF = `<div class="pf-sign"><input type="password" id="pf-offpass" maxlength="200" autocomplete="current-password" placeholder="Your password" aria-label="Your password"><div class="btn-row"><button class="btn small go" data-a="g-unlink">Unlink Google</button></div></div>`;
let ticket = '';
/** when Google last said it was them: the server lets a password be set for 15 minutes */
let sure = 0;

/** @param {Page} page */
export async function googleBox(page) {
  const b = await backend(), box = q('#pf-google');
  if (!box || b.kind !== 'relay' || !b.google) return;
  if (await whoAmI()) {
    const { linked, pass } = await api(b, 'GET', 'google');
    box.innerHTML = linked ? `<p>Google linked.</p><div class="btn-row"><button class="btn small" data-a="g-pass">New password</button>${pass ? '<button class="btn small ghost" data-a="g-off">Unlink</button>' : ''}</div>`
      : '<div class="btn-row"><button class="btn small" data-a="g-link">Link Google</button></div>';
    return;
  }
  sure = 0;
  await button(page, async (j) => {
    if (keepSignIn(b.base, j)) { sure = Date.now(); return page.signedIn(); }
    ticket = String(j.ticket ?? ''); q('#pf-acct .pf-sign')?.remove(); box.innerHTML = NEW; q('#pf-gname')?.focus();
  });
}
/** a button of the box @param {string} a @param {Page} page */
export async function onGoogle(a, page) {
  const b = await backend(), box = q('#pf-google');
  if (!box || b.kind !== 'relay') return;
  const askPass = () => { box.innerHTML = PASS; q('#pf-newpass')?.focus(); };
  switch (a) {
    case 'g-have': return page.again('Sign in, then link Google.');
    case 'g-link': return button(page, () => { sure = Date.now(); page.again('Google linked.'); });
    case 'g-pass': return Date.now() - sure < 6e5 ? askPass() : button(page, () => { sure = Date.now(); askPass(); });
    case 'g-off': box.innerHTML = OFF; q('#pf-offpass')?.focus(); return;
    case 'g-unlink': await api(b, 'POST', 'google/unlink', { pass: val('#pf-offpass') }); sure = 0; return page.again('Google unlinked.');
    case 'g-new': await googleSignUp(ticket, val('#pf-gname').trim(), mine().key); sure = Date.now(); return page.signedIn();
    case 'g-save':
      try { await api(b, 'POST', 'password', { pass: val('#pf-newpass') }); } catch (e) {
        if (/** @type {{ status?: number }} */ (e).status !== 403) throw e;
        sure = 0; page.fail(e); return button(page, () => { sure = Date.now(); askPass(); });
      }
      sure = 0; return page.again('Password changed.');
    default:
  }
}
