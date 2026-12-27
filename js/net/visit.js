// "I'm here": where the game is served by its own server (server/setup.sh), each open copy says so when it loads and
// once a minute while it's in view (POST /api/visit), for the stats page's visitor counts (server/stats.mjs). All it
// sends is a random id this device made for itself the first time: nothing about the person.

import { relayUrl } from './config.js';
import { store } from '../util.js';

export function startVisits() {
  /** the game's own server: the relay set up for this address (not the claude.ai page, not a copy run from files) */
  let ours = false;
  try { const r = relayUrl(); ours = !!r && new URL(r).host === location.host; } catch { /* no location */ }
  // (a device the owner has opened the stats page on isn't counted: stats/index.html marks it, and neither is a browser run by
  // a program: a test of the live site isn't a visitor)
  if (!ours || navigator.webdriver || typeof fetch !== 'function' || store.get('harrier.nocount') === true) return;
  let id = store.get('harrier.device');
  if (typeof id !== 'string' || !/^[a-z0-9]{12,32}$/.test(id)) {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    id = [...b].map((x) => (x % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
    store.set('harrier.device', id);
  }
  const body = JSON.stringify({ id });
  const ping = () => {
    if (document.visibilityState === 'hidden') return;
    fetch('/api/visit', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
  };
  ping();
  setInterval(ping, 60e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); });
}
