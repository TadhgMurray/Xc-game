// Your seat in an online race, kept for this tab while its page is out of sight or closing: a page that is loaded again
// (a phone drops one it has no room for) comes back as the same player, and has its runner back.
import { okPid } from './protocol.js';
const KEY = 'harrier.seat', KEEP_MS = 10 * 60000;
/** key: what the relay knows this game by. more: what a league's or a team's race needs to be built again (js/ui/leagueLive.js, js/ui/teamLive.js)
 * @typedef {{ code: string, pid: string, key?: string, kind?: 'league' | 'team', more?: Record<string, unknown> }} Seat */

/** Kept only while out of sight: a tab copied from this one doesn't sit in the same seat. Returns how to
 * keep it now (the page is closing) and how to stop.
 * @param {() => Seat | null} seat null when there is no race to come back to */
export function holdSeat(seat) {
  const put = () => { const s = seat(); if (s) try { sessionStorage.setItem(KEY, JSON.stringify({ ...s, at: Date.now() })); } catch { /* no storage */ } };
  const see = () => { if (document.visibilityState === 'hidden') put(); else drop(); };
  document.addEventListener('visibilitychange', see); globalThis.addEventListener?.('pagehide', put);
  return { put, stop: () => { document.removeEventListener('visibilitychange', see); globalThis.removeEventListener?.('pagehide', put); } };
}
function drop() { try { sessionStorage.removeItem(KEY); } catch { /* no storage */ } }

/** The seat this tab had, once: it is given up as it is read. @returns {Seat | null} */
export function takeSeat(now = Date.now()) {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    drop();
    return s && typeof s.code === 'string' && okPid(s.pid) && now - s.at < KEEP_MS 
      ? { code: s.code, pid: s.pid, ...(typeof s.key === 'string' && /^[a-z0-9]{12,40}$/.test(s.key) ? { key: s.key } : {}), ...(s.kind === 'league' || s.kind === 'team' ? { kind: s.kind, more: Object(s.more) } : {}) } : null;
  } catch { return null; }
}
