// Online play settings.
//
// RELAY_URL: the address of a relay server (server/relay.mjs) for when the game is put up as
// an ordinary website, e.g. 'wss://relay.example.org/'. A page served over https can only
// open wss:// addresses. Left empty, there is no relay, and online play shows only where the
// page has another way to connect (the claude.ai room).
export const RELAY_URL = '';

import { store } from '../util.js';

// For testing: localStorage 'harrier.relay' overrides the relay address, and ?net=local (or
// localStorage 'harrier.net' = 'local') turns on a same-browser connection between tabs.
/** @returns {string} */
export function relayUrl() {
  const o = store.get('harrier.relay');
  return typeof o === 'string' && /^wss?:\/\//.test(o) ? o : RELAY_URL;
}
export function devLocal() {
  try { if (/[?&]net=local\b/.test(location.search)) return true; } catch { /* no location */ }
  return store.get('harrier.net') === 'local';
}

/** `v` after `ms`. @template T @param {number} ms @param {T} v @returns {Promise<T>} */
export const wait = (ms, v) => new Promise((res) => setTimeout(() => res(v), ms));

/** The claude.ai page's capabilities (window.claude.use), where there are any.
 * @returns {((k: string) => Promise<unknown>) | null} */
export function claudeUse() {
  const g = /** @type {{ window?: { claude?: { use?: (k: string) => Promise<unknown> } } }} */ (
    /** @type {unknown} */ (globalThis));
  const c = g.window?.claude;
  return typeof c?.use === 'function' ? (k) => /** @type {{ use: (k: string) => Promise<unknown> }} */ (c).use(k) : null;
}
