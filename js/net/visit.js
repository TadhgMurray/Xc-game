// "I'm here": where the game is served by its own server (server/setup.sh), each open copy says so when it loads and
// once a minute while it's in view (POST /api/visit), for the stats page's visitor counts (server/stats.mjs). All it
// sends is a random id this device made for itself the first time, and what the counts are of: its kind (a phone, a tablet or a computer), browser and
// system, its clock's time zone, the site a link here was on (the site only, never the page), how it is opened, and the races run since the last time.
// No name, account, address or place.

import { relayUrl } from './config.js';
import { store } from '../util.js';

/** what has been run since it was last sent: a key, how many times @type {Record<string, number>} */ let did = {};
/**
 * A race begun or ended, for the counts. @param {'race' | 'done'} what @param {'quick' | 'day' | 'career' | 'online' | 'together' | 'watch'} [how] @param {string} [course] its id
 */
export function noted(what, how, course) {
  for (const k of [what, how && `how-${how}`, course && `on-${course}`]) if (k && (did[k] || Object.keys(did).length < 24)) did[k] = (did[k] ?? 0) + 1;
}
/** what the device is, from what it says of itself @param {string} ua @param {number} touch how many fingers it takes */
export function kindOf(ua, touch) {
  const pad = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Macintosh/.test(ua) && touch > 1) || (/Android/.test(ua) && !/Mobile/.test(ua));
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux|X11/.test(ua) ? 'Linux' : 'Other';
  const web = /Edg/.test(ua) ? 'Edge' : /OPR|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Instagram|FBA[NV]|Discord|Snapchat|TikTok|Reddit/i.test(ua) ? 'In an app' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  return { kind: pad ? 'Tablet' : /Mobi|iPhone|iPod/.test(ua) ? 'Phone' : 'Computer', os, web };
}
/** The site a link here was on, if it was another's. @param {string} from the referrer @param {string} host ours */
export function siteOf(from, host) {
  try { const h = new URL(from).hostname.replace(/^www\./, ''); return h && h !== host.replace(/^www\./, '').split(':')[0] ? h.slice(0, 40) : ''; } catch { return ''; }
}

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
  let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { /* not told */ }
  const app = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches;
  const about = { ...kindOf(navigator.userAgent ?? '', navigator.maxTouchPoints ?? 0), zone, from: siteOf(document.referrer ?? '', location.host), app: app ? 'Home screen' : 'Browser' };
  let first = true;
  const ping = () => {
    if (document.visibilityState === 'hidden') return;
    const now = did, body = JSON.stringify(first ? { id, about, did } : { id, did });
    first = false; did = {};
    fetch('/api/visit', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => { for (const k in now) did[k] = (did[k] ?? 0) + now[k]; }); // (not sent: with the next)
  };
  ping();
  setInterval(ping, 60e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); });
}
