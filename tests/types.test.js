// The type check (npm run typecheck) finds nothing. Skipped where TypeScript or node's types aren't installed: without
// node's types tsc stops at that one line of tsconfig.json and never looks at the code, which is how 158 errors went unseen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), need = createRequire(import.meta.url);
/** @param {string} m */
const at = (m) => { try { return need.resolve(m); } catch { return null; } };
const tsc = at('typescript/bin/tsc') ?? at('typescript/lib/tsc.js'), node = at('@types/node/package.json');
const old = tsc && Number(need('typescript/package.json').version.split('.')[0]) === 6; // (what package.json asks for: 7 reads the notes its own way)

test('the type check finds nothing', { skip: !(old && node) && 'TypeScript 6 or @types/node not installed' }, async () => {
  const out = await new Promise((done) => {
    execFile(process.execPath, [String(tsc), '-p', root, '--pretty', 'false'], { cwd: root, maxBuffer: 1 << 24 }, (e, a, b) => done(e ? a + b || String(e) : ''));
  });
  const L = String(out).split('\n').filter((l) => /error TS/.test(l));
  assert.ok(!out, `${L.length} type errors, the first of them:\n${(L.length ? L : [out]).slice(0, 10).join('\n')}`);
});
