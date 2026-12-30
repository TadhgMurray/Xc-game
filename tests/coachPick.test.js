// Taking a coaching job, clicked through in a browser: the college picker has the page to itself while it's up, and gives it back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

/** @type {any} */ const { serve } = createRequire(import.meta.url)('../tools/pagekit.cjs');
/** @type {any} */ let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* (none here) */ }

test('a coach picks another college, then the groups, and takes the job', { skip: !chromium && 'no playwright', timeout: 120000 }, async () => {
  const S = await serve(new URL('..', import.meta.url).pathname), b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 900, height: 900 } });
    /** @type {string[]} */ const errs = [];
    p.on('pageerror', (/** @type {Error} */ e) => errs.push(e.message));
    await p.route(/googleapis|gstatic/, (/** @type {any} */ r) => r.abort());
    await p.goto(S.url);
    await p.click('[data-go=manager]');
    await p.click('[data-k=tier] [data-v=college]');
    await p.click('#m-find');
    await p.click('.band [data-nav]'); // (back without picking one: the page is alive too)
    await p.click('#m-find');
    await p.click('[data-k=div] [data-v=juco]');
    const row = p.locator('.pk-row').nth(2); await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); // (one out of sight has no text yet)
    const name = await row.locator('b').innerText();
    await row.click();
    assert.equal(await p.innerText('.pk-own b'), name);
    await p.click('[data-job=jmp]'); await p.click('[data-add=mul]');
    await p.click('#m-go');
    await p.waitForFunction((/** @type {string} */ n) => document.querySelector('#scr-page h2')?.textContent?.includes(n), name, { timeout: 15000 });
    assert.match(await p.innerText('#scr-page'), /jumps and multis coach/i);
    assert.deepEqual(errs, []);
  } finally { await b.close(); S.close?.(); }
});
