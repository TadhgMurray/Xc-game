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
export function relayUrl() {
  const o = store.get('harrier.relay');
  return typeof o === 'string' && /^wss?:\/\//.test(o) ? o : RELAY_URL;
}
export function devLocal() {
  try { if (/[?&]net=local\b/.test(location.search)) return true; } catch { /* no location */ }
  return store.get('harrier.net') === 'local';
}
