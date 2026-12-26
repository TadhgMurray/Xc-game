// A map that knows which of its things were used longest ago, as a Map does if each is deleted and set again when used, but with nothing
// deleted: the behind view uses some 300 pictures a frame, and every few frames that filled the Map's table with the places of those deleted
// and made another. A table left behind still points to the one after it, and once one is among the memory's old things all those that came
// after stay, with everything they held, until the next long collection. The short ones had 3 MB of it to copy each time: 8 to 18 ms.

/** @template K, V @typedef {{ key: K, value: V | undefined, before: Place<K, V> | null, after: Place<K, V> | null }} Place */

/** @template K, V */
export class Lately {
  constructor() {
    /** @type {Map<K, Place<K, V>>} */ this.at = new Map();
    /** @type {Place<K, V> | null} used longest ago */ this.first = null;
    /** @type {Place<K, V> | null} used last */ this.last = null;
  }
  get size() { return this.at.size; }
  /** @param {K} key */
  has(key) { return this.at.has(key); }
  /** what is there, its place kept @param {K} key @returns {V | undefined} */
  get(key) { return this.at.get(key)?.value; }
  /** what is there, now the last used @param {K} key @returns {V | undefined} */
  use(key) {
    const p = this.at.get(key);
    if (!p) return undefined;
    if (p !== this.last) { this.unlink(p); this.link(p); }
    return p.value;
  }
  /** as a Map's: a new one goes last, one there already keeps its place @param {K} key @param {V} value */
  set(key, value) {
    const p = this.at.get(key);
    if (p) { p.value = value; return this; }
    /** @type {Place<K, V>} */ const q = { key, value, before: null, after: null };
    this.at.set(key, q); this.link(q);
    return this;
  }
  /** @param {K} key */
  delete(key) {
    const p = this.at.get(key);
    if (!p) return false;
    // (it points to nothing from now on: a table left behind may have it still)
    this.at.delete(key); this.unlink(p); p.value = undefined;
    return true;
  }
  /** those there, the one used longest ago first @returns {K[]} */
  keys() { const L = []; for (let p = this.first; p; p = p.after) L.push(p.key); return L; }
  /** @param {Place<K, V>} p */
  link(p) { p.before = this.last; if (this.last) this.last.after = p; else this.first = p; this.last = p; }
  /** @param {Place<K, V>} p */
  unlink(p) {
    if (p.before) p.before.after = p.after; else this.first = p.after;
    if (p.after) p.after.before = p.before; else this.last = p.before;
    p.before = p.after = null;
  }
}
