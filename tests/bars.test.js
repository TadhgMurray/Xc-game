// The effort gauge and the reserve tank write to the page only for a change that shows (js/ui/bars.js). Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { Bars } = await import('../js/ui/bars.js');

/** a box 400 px wide that counts what is written to it */
function box() {
  let writes = 0, cls = '';
  const style = new Proxy(/** @type {Record<string, string>} */ ({}), { set(o, k, v) { o[String(k)] = v; writes++; return true; } });
  return { style, get writes() { return writes; }, get cls() { return cls; }, getBoundingClientRect: () => ({ left: 10.4, width: 400 }),
    classList: { toggle: (/** @type {string} */ c, /** @type {boolean} */ on) => { cls = on ? c : ''; } } };
}

test('the gauge and the tank are written only when a pixel changes, and a long step glides', () => {
  /** @type {Record<string, ReturnType<typeof box>>} */
  const at = { '.gauge': box(), '.tank': box(), '.gauge .mk': box(), '.gauge .sus': box(), '.tank i': box() };
  const B = new Bars(/** @type {any} */ ({ querySelector: (/** @type {string} */ s) => at[s] }));
  const mk = at['.gauge .mk'], sus = at['.gauge .sus'], fill = at['.tank i'];
  B.set(0.5, 0.4, 1);
  assert.equal(mk.style.left, '50%'); assert.equal(sus.style.left, '40%'); assert.equal(fill.style.width, '100%');
  const n = mk.writes + sus.writes + fill.writes;
  for (let i = 1; i <= 100; i++) B.set(0.5, 0.4 + i * 1e-5, 1 - i * 1e-4); // (4 px off the tank, under half of one for the arrow)
  assert.ok(sus.writes <= 2, `arrow written ${sus.writes} times`);
  assert.ok(fill.writes >= 4 && fill.writes <= 6, `tank written ${fill.writes} times`);
  assert.equal(mk.writes, 1);
  assert.ok(n === 3 && !fill.cls, 'a pixel at a time needs no glide');
  B.set(0.8, 0.4, 0.99);
  assert.equal(mk.style.left, '80%'); assert.equal(mk.cls, 'glide');
});
