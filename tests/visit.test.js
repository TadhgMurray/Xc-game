// Who the stats page counts as a visitor (js/net/visit.js): a player's device, not the owner's own and not a browser run by a program.
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** @type {Map<string, string>} */ const kept = new Map();
const put = (/** @type {string} */ k, /** @type {unknown} */ value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
put('localStorage', { getItem: (/** @type {string} */ k) => kept.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept.set(k, v); }, removeItem: (/** @type {string} */ k) => { kept.delete(k); } });
const { startVisits } = await import('../js/net/visit.js');

test('a player is counted; the owner and a browser run by a program are not', () => {
  put('location', { protocol: 'https:', host: 'harrierxc.com', hostname: 'harrierxc.com', origin: 'https://harrierxc.com', search: '', href: 'https://harrierxc.com/' });
  kept.set('harrier.relay', '"wss://harrierxc.com/"');
  put('document', { visibilityState: 'visible', addEventListener() {} });
  put('setInterval', () => 0);
  let sent = 0;
  put('fetch', () => { sent++; return Promise.resolve(); });
  const visit = (/** @type {boolean} */ webdriver) => { sent = 0; put('navigator', { webdriver }); startVisits(); return sent; };
  assert.equal(visit(false), 1, 'a player');
  assert.equal(visit(true), 0, 'run by a program');
  kept.set('harrier.nocount', 'true');
  assert.equal(visit(false), 0, "the owner's own device");
});
