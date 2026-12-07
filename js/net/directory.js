// The list of open races. Hosts who make their race public say so in a well-known room,
// 'harrier-open' (DIR_CODE through the usual transport), by setting their presence there to a
// small listing, refreshed every few seconds. Anyone looking for a race reads everyone's
// presence in that room. No messages are sent, so the room needs no topics.
//
// Listings come from other people's games: every field is checked and cleaned here, and names
// are still escaped wherever they are shown. A listing that stops being refreshed is dropped.

import { PROTO, MAX_ONLINE, cleanCode, cleanName, cleanSetup, okPid } from './protocol.js';

export const DIR_CODE = 'open';
// LIST_MS: how often a host refreshes its listing. STALE_MS: a listing not refreshed in this
// long is dropped (a host whose game has stopped, or whose goodbye was lost).
export const LIST_MS = 4000, STALE_MS = 15000;

export function cleanListing(x, ok) {
  if (!x || typeof x !== 'object' || x.v !== PROTO || !okPid(x.pid)) return null;
  const code = cleanCode(x.code); if (!code) return null;
  const setup = cleanSetup({ kind: x.kind, place: x.place, div: x.div, ev: x.ev, field: x.field, weather: 'live', seed: 1 }, ok);
  if (!setup) return null;
  const ph = ['lobby', 'race', 'done'].includes(x.ph) ? x.ph : null; if (!ph) return null;
  const n = Number.isInteger(x.n) ? Math.max(1, Math.min(MAX_ONLINE, x.n)) : 1;
  return { pid: x.pid, code, nm: cleanName(x.nm, ''), host: cleanName(x.host), kind: setup.kind, place: setup.place, div: setup.div, ev: setup.ev, field: setup.field, n, max: MAX_ONLINE, ph, s: Number.isInteger(x.s) ? x.s : 0 };
}
// a race someone can walk into now: in the lobby, with room
export const isOpen = (x) => x.ph === 'lobby' && x.n < x.max;
// quick join: the fullest open race (people are waiting there), then the newest heard
export function bestOpen(list, skip = []) {
  return list.filter((x) => isOpen(x) && !skip.includes(x.code)).sort((a, b) => b.n - a.n || b.at - a.at)[0] || null;
}

// A host's listing: set now and every LIST_MS while the race is public. `get` returns
// HostSession.listing(). stop() takes it down and leaves the room.
export class Publisher {
  constructor(chan, get, { manual = false } = {}) {
    this.chan = chan; this.get = get; this.s = 0; this.stopped = false;
    if (!manual) this.h = setInterval(() => this.tick(), LIST_MS);
    this.tick();
  }
  tick() { if (this.stopped) return; const x = this.get(); if (x) this.chan.presence({ ...x, s: ++this.s }); }
  stop() {
    if (this.stopped) return;
    this.stopped = true; clearInterval(this.h);
    try { this.chan.presence({ pid: 'gone' + this.s, v: 0 }); } catch { /* gone */ }
    try { this.chan.leave(); } catch { /* gone */ }
  }
}

// Someone looking for a race: everyone's listing, cleaned, with stale ones dropped.
// onChange(list) whenever it changes; list() sorted fullest first.
export class Browser {
  constructor(chan, { ok, now = () => Date.now(), manual = false, onChange = () => {} }) {
    this.chan = chan; this.ok = ok; this.now = now; this.onChange = onChange; this.seen = new Map(); this.stopped = false;
    chan.onPeers((peers) => this.take(peers));
    if (!manual) this.h = setInterval(() => this.tick(), 1000);
  }
  take(peers) {
    if (this.stopped) return;
    const now = this.now(), here = new Set();
    for (const p of Array.isArray(peers) ? peers.slice(0, 2000) : []) {
      const x = cleanListing(p, this.ok); if (!x || here.has(x.pid)) continue;
      here.add(x.pid);
      const had = this.seen.get(x.pid);
      // a listing is fresh when its count moves on: an unchanged one ages, and once stale
      // stays hidden until it moves on again
      this.seen.set(x.pid, !had || had.s !== x.s ? { ...x, at: now } : { ...x, at: had.at, stale: had.stale });
    }
    for (const pid of [...this.seen.keys()]) if (!here.has(pid)) this.seen.delete(pid);
    this.prune(now);
    this.onChange(this.list());
  }
  prune(now) { let gone = false; for (const x of this.seen.values()) if (!x.stale && now - x.at > STALE_MS) { x.stale = true; gone = true; } return gone; }
  tick() { if (!this.stopped && this.prune(this.now())) this.onChange(this.list()); }
  list() { return [...this.seen.values()].filter((x) => !x.stale).sort((a, b) => (isOpen(b) - isOpen(a)) || b.n - a.n || b.at - a.at).map(({ stale, ...x }) => x); }
  stop() { if (this.stopped) return; this.stopped = true; clearInterval(this.h); try { this.chan.leave(); } catch { /* gone */ } }
}
