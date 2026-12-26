// Makes the start's samples off the page's thread (bank.js), sends them once, and is done.
import { startBank } from './bank.js';

globalThis.onmessage = (e) => {
  const G = startBank(e.data); let r = G.next(); while (!r.done) r = G.next();
  const all = new Set(), walk = (/** @type {any} */ v) => { if (v instanceof Float32Array) all.add(v.buffer); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(r.value); globalThis.postMessage(r.value, { transfer: [...all] });
};
