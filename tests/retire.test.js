// Nothing deletes a save without asking first, and the question says the save goes. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
const { askRetire } = await import('../js/ui/career.js');

const press = (m, sel) => m.onclick({ target: { closest: (s) => (s === sel ? {} : null) } });
function page() {
  const m = { onclick: null, html: '' };
  return { m, modal: (html) => { m.html = html; return m; }, closeModal() {} };
}

test('retire: it asks, says the save goes, and only the yes ends the career', () => {
  const app = page(); let ended = 0;
  askRetire(app, { tier: 'college', slot: 'a' }, () => { ended++; });
  assert.match(app.m.html, /deletes the save for good/);
  press(app.m, '[data-n]'); assert.equal(ended, 0);
  press(app.m, '[data-y]'); assert.equal(ended, 1);
  askRetire(app, { tier: 'pro', mp: { shared: true } }, () => {});
  assert.doesNotMatch(app.m.html, /deletes the save/, 'a shared career keeps its save');
});

test('retire: every button that deletes a save asks first', () => {
  const kills = /delete(Career|Dynasty|Shared|Coach)\(|\bslots\.remove\(/;
  let n = 0;
  for (const f of fs.readdirSync(new URL('../js/ui/', import.meta.url)).filter((x) => x.endsWith('.js'))) {
    const L = fs.readFileSync(new URL(`../js/ui/${f}`, import.meta.url), 'utf8').split('\n');
    L.forEach((l, i) => {
      if (!kills.test(l)) return;
      n++;
      if (f === 'career.js' && /only this career's slot/.test(l)) return; // the last page of a career, asked before it opens
      const near = L.slice(Math.max(0, i - 1), i + 1).join('\n');
      assert.match(near, /\bask\(app/, `${f}:${i + 1} deletes a save without asking`);
    });
  }
  assert.ok(n >= 7, `${n} places found`);
  const career = fs.readFileSync(new URL('../js/ui/career.js', import.meta.url), 'utf8');
  for (const l of career.split('\n')) if (/\bsummary\(app, c\)/.test(l) && !/^function/.test(l)) assert.match(l, /askRetire\(/);
});
