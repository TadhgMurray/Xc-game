// Save slots: a few careers (and a few coaching saves) kept side by side.
//
// The save being played stays under the mode's own key (harrier.career, harrier.dynasty), so everything that reads it
// (records, profiles, leagues, the check for another tab) goes on as before. The others wait under keys of their own
// (harrier.career.slot.<id>), moved there as they are, and an index (harrier.career.slots) says which is which: an id,
// a line or two about each for the picker, and when each was last played. Picking another save swaps the two over.
// A save from before slots is simply the first one: the index is made from it the first time it's read.
//
// A move never deletes before the copy it makes is written, so a browser that's out of room (or another tab holding
// the key) leaves both saves where they were.

import { store } from '../util.js';

/** the most saves of one mode a browser keeps: a long career is a couple of hundred kilobytes, and the browser gives
 * the whole game about five megabytes */
export const MAX_SLOTS = 5;

/**
 * @typedef {{ name: string, line: string, more?: string, color?: string, prof?: string | null }} SlotSum
 *   what the picker shows about a save
 * @typedef {SlotSum & { id: string, at: number }} Slot at: when it was last played (0: not known)
 * @typedef {{ v: 1, active: string | null, list: Slot[] }} SlotIndex active: the slot in the mode's own key
 */

/** @param {string} key */
export const indexKey = (key) => `${key}.slots`;
/** @param {string} key @param {string} id */
export const slotKey = (key, id) => `${key}.slot.${id}`;
/** a key of a save's index or of a waiting save @param {string} k */
export const isSlotKey = (k) => /^harrier\.(career|dynasty)\.slots?(\.|$)/.test(k);

/** @param {unknown} o @returns {o is Record<string, unknown>} */
const isObj = (o) => !!o && typeof o === 'object';
/** @param {unknown} s @returns {s is Slot} */
const okSlot = (s) => isObj(s) && typeof s.id === 'string' && /^[a-z0-9]{1,16}$/.test(s.id);
/** @param {unknown} x */
const str = (x) => (typeof x === 'string' ? x : '');

/** the index as stored, checked (nothing put right yet) @param {string} key @returns {SlotIndex} */
export function readIndex(key) {
  /** @type {Partial<SlotIndex> | null} */
  const raw = store.get(indexKey(key));
  const list = (Array.isArray(raw?.list) ? raw.list : []).filter(okSlot)
    .map((s) => ({ ...s, name: str(s.name), line: str(s.line), at: Number(s.at) || 0 }));
  const active = list.some((s) => s.id === raw?.active) ? /** @type {string} */ (raw?.active) : null;
  return { v: 1, active, list };
}
/** the slots, last played first @param {SlotIndex} ix */
export const byRecent = (ix) => [...ix.list].sort((a, b) => b.at - a.at);
/** whether a mode has any save, without reading one @param {string} key */
export const hasSave = (key) => store.raw(key) != null || readIndex(key).list.length > 0;

/** every key in storage (none where it can't be listed) */
function allKeys() {
  /** @type {string[]} */
  const out = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.push(k); } } catch { /* none */ }
  return out;
}

/** @param {SlotIndex} ix @param {string} id */
const find = (ix, id) => ix.list.find((s) => s.id === id);
/** the time to stamp a slot played now: after every other slot's, so the one played last is clear even within a
 * millisecond @param {SlotIndex} ix */
const tick = (ix) => Math.max(Date.now(), ...ix.list.map((s) => s.at + 1));
/** an id no slot has yet @param {SlotIndex} ix */
function newId(ix) {
  for (;;) {
    const id = Math.floor(Math.random() * 36 ** 6).toString(36);
    if (id && !find(ix, id)) return id;
  }
}

/** The slots of one mode. */
export class Slots {
  /**
   * @param {string} key the mode's own key, where the save being played is
   * @param {(save: any) => SlotSum | null} summary a line about a save, as read back from storage or as played
   */
  constructor(key, summary) { this.key = key; this.summary = summary; }
  /** @param {SlotIndex} ix */
  write(ix) { return store.set(indexKey(this.key), ix); }
  /** keys this tab mustn't write, as another tab has (main.js's storage listener) */
  frozen() { return store.frozen.has(this.key) || store.frozen.has(indexKey(this.key)); }
  /** a line about a save from its text; a save that won't read still gets a card (it can be deleted from there)
   * @param {string | null} raw @returns {SlotSum} */
  sumOf(raw) {
    try { const s = raw ? this.summary(JSON.parse(raw)) : null; if (s) return s; } catch { /* below */ }
    return { name: 'A save that won\'t open', line: 'Something in it is damaged' };
  }

  /**
   * The index, put right with what is really stored: a save from before slots (or one written straight to the key)
   * becomes a slot; a slot whose save has gone goes; a waiting save the index lost is found again.
   * @returns {SlotIndex}
   */
  index() {
    const key = this.key, ix = readIndex(key), main = store.raw(key), n = ix.list.length;
    let changed = false;
    if (ix.active && main == null) {
      // the save being played was deleted (or moved aside, and the index never heard): kept if it's waiting
      if (store.raw(slotKey(key, ix.active)) == null) ix.list = ix.list.filter((s) => s.id !== ix.active);
      ix.active = null; changed = true;
    }
    if (!ix.active && main != null) {
      const id = newId(ix);
      ix.list.push({ id, at: tick(ix), ...this.sumOf(main) }); ix.active = id; changed = true;
    }
    ix.list = ix.list.filter((s) => s.id === ix.active || store.raw(slotKey(key, s.id)) != null);
    const pre = slotKey(key, '');
    for (const k of allKeys()) {
      const id = k.startsWith(pre) ? k.slice(pre.length) : '';
      if (id && !find(ix, id) && okSlot({ id })) ix.list.push({ id, at: 0, ...this.sumOf(store.raw(k)) });
    }
    if (changed || ix.list.length !== n) this.write(ix);
    return ix;
  }
  /** the slots, last played first */
  list() { return byRecent(this.index()); }
  /** the slot of the save being played, or null */
  activeId() { return this.index().active; }
  /** the slot played last, or null */
  latest() { return this.list()[0] ?? null; }
  /** room for another save */
  room() { return this.index().list.length < MAX_SLOTS; }

  /** the save being played moved aside to wait in its own key @param {SlotIndex} [ix] */
  park(ix = this.index()) {
    if (!ix.active) return true;
    if (this.frozen()) return false;
    const raw = store.raw(this.key);
    if (raw != null && !store.setRaw(slotKey(this.key, ix.active), raw)) return false;
    store.del(this.key);
    ix.active = null; this.write(ix);
    return true;
  }
  /** a slot's line and time brought up to date @param {SlotIndex} ix @param {string} id @param {unknown} save */
  stamp(ix, id, save) {
    const s = find(ix, id);
    if (!s) return;
    let sum = null;
    try { sum = this.summary(save); } catch (e) { console.warn('slot summary', e); }
    Object.assign(s, sum ?? {}, { at: tick(ix) });
    this.write(ix);
  }
  /**
   * Write a save to its own slot: the one being played, one that's waiting, or (a save with no slot yet) a new
   * one, for which the save being played first moves aside, never written over. The save is given its slot's id.
   * @param {{ slot?: string }} o the save @param {() => unknown} pack the save as written
   */
  save(o, pack) {
    if (this.frozen()) return false;
    const ix = this.index();
    if (o.slot && o.slot !== ix.active && find(ix, o.slot)) {
      // (a save loaded before another was picked: written where it now waits)
      const ok = store.set(slotKey(this.key, o.slot), pack());
      if (ok) this.stamp(ix, o.slot, o);
      return ok;
    }
    if (!o.slot || o.slot !== ix.active) {
      if (!this.park(ix)) return false;
      o.slot = newId(ix);
      ix.list.push({ id: o.slot, at: tick(ix), name: '', line: '' });
      ix.active = o.slot;
    }
    if (!store.set(this.key, pack())) {
      // (a new save that didn't fit: no slot for it)
      if (store.raw(this.key) == null) { ix.list = ix.list.filter((s) => s.id !== o.slot); ix.active = null; this.write(ix); }
      return false;
    }
    this.stamp(ix, o.slot, o);
    return true;
  }
  /** the save to load, as read from the mode's key: its slot written into it, so it saves back there
   * @template T @param {T} s @returns {T} */
  mark(s) {
    const id = this.index().active;
    if (isObj(s) && id) /** @type {{ slot?: string }} */ (s).slot = id;
    return s;
  }
  /**
   * Bring a slot's save into the mode's own key to be played; the one there moves aside to wait.
   * @param {string} id @returns {boolean} false: it isn't there, or the browser wouldn't take the move
   */
  activate(id) {
    const key = this.key, ix = this.index(), s = find(ix, id);
    if (!s) return false;
    if (ix.active === id) { s.at = tick(ix); this.write(ix); return true; }
    const raw = store.raw(slotKey(key, id));
    if (raw == null || this.frozen() || store.frozen.has(slotKey(key, id))) return false;
    const was = ix.active, cur = was ? store.raw(key) : null;
    if (was && cur != null && !store.setRaw(slotKey(key, was), cur)) return false;
    if (!store.setRaw(key, raw)) { if (was) store.del(slotKey(key, was)); return false; }
    ix.active = id; s.at = tick(ix);
    if (!this.write(ix)) {
      // the index wouldn't save: everything back as it was
      if (cur != null) store.setRaw(key, cur); else store.del(key);
      if (was) store.del(slotKey(key, was));
      return false;
    }
    store.del(slotKey(key, id));
    return true;
  }
  /** a slot's save as stored, to look at (null: gone, or it won't read) @param {string} id @returns {unknown} */
  peek(id) { return store.get(this.index().active === id ? this.key : slotKey(this.key, id)); }
  /** delete one slot's save; the others stay @param {string | null | undefined} id */
  remove(id) {
    const ix = this.index();
    if (!id || !find(ix, id)) return;
    if (id === ix.active) { store.del(this.key); ix.active = null; } else store.del(slotKey(this.key, id));
    ix.list = ix.list.filter((s) => s.id !== id);
    this.write(ix);
  }
}
/** @param {string} key @param {(save: any) => SlotSum | null} summary */
export const slotsFor = (key, summary) => new Slots(key, summary);
