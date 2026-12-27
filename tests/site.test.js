// What search engines, link previews and the course pages say (scripts/site.mjs) is what the game has.
// Behind? node scripts/site.mjs; the preview picture: node tools/coursepics.cjs --og 1
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const S = await import('../scripts/site.mjs'), { COURSES } = await import('../js/data/courses.js'), { POOL } = await import('../js/game/daily.js');
const read = (/** @type {string} */ f) => fs.readFileSync(path.join(S.ROOT, f), 'utf8'), pages = S.pages();
const ld = (/** @type {string} */ h) => [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('the head, the install manifest, the README and the preview picture are up to date', () => {
  for (const [f, make] of S.KEPT) assert.equal(read(f), make(read(f)), `${f} is behind the game: run node scripts/site.mjs`);
  assert.equal(JSON.parse(read('img/site/og.json')).courses, S.MANY, 'img/og-2.png gives an old count: run node tools/coursepics.cjs --og 1');
  assert.ok(COURSES.length >= parseInt(S.MANY, 10));
  assert.ok(S.TITLE.length <= 65 && S.ABOUT.length <= 160, `${S.TITLE.length} ${S.ABOUT.length}`);
  assert.ok(S.GITHUB.description.length <= 350 && S.GITHUB.topics.length <= 20 && S.GITHUB.topics.every((t) => /^[a-z0-9][a-z0-9-]{0,49}$/.test(t)));
  for (const s of S.SCREENS) assert.ok(fs.existsSync(path.join(S.ROOT, s.src)), s.src);
  assert.doesNotMatch(S.headHtml(), /"(aggregateRating|review)"/);
});

test('a page a course, each with its own title, picture and link into the game; all of them in the sitemap', () => {
  const titles = new Set(), map = pages.get('sitemap.xml') ?? '';
  assert.equal(pages.size, COURSES.length + 2);
  for (const c of COURSES) {
    const h = pages.get(`courses/${c.id}/index.html`) ?? '', t = /<title>(.*?)<\/title>/.exec(h)?.[1] ?? '';
    assert.ok(h.includes(`href="/?course=${c.id}"`), c.id); assert.ok(map.includes(`<loc>${S.urlOf(c)}</loc>`), c.id);
    assert.ok(!titles.has(t), `two pages called ${t}`); titles.add(t);
    assert.equal(ld(h)[0]['@graph'][0].about.name, c.name);
    assert.ok(h.length < 60000, `${c.id}: ${h.length} bytes`); assert.doesNotMatch(h, /undefined|NaN|\[object|null</, c.id);
    assert.ok(S.meetsOf(c).length, c.id);
  }
});

test('every link and picture on them is there', () => {
  for (const [f, h] of pages) for (const [, u] of h.matchAll(/(?:href|src|content)="(?:https:\/\/harrierxc\.com)?(\/[^"]*)"/g)) {
    const p = u.replace(/\?.*/, '');
    if (p !== '/' && !p.startsWith('//')) assert.ok(p.endsWith('/') ? pages.has(`${p.slice(1)}index.html`) : fs.existsSync(path.join(S.ROOT, p)), `${f}: ${u}`);
  }
});

test('no sentence is on page after page', () => {
  /** @type {Map<string, number>} */
  const n = new Map(), small = /^(Elevation, start to finish|Harrier is a game|It has no tie)/;
  for (const c of COURSES) for (const d of new Set((/name="description" content="(.*?)"/.exec(pages.get(`courses/${c.id}/index.html`) ?? '')?.[1] ?? '').split(/(?<=[.!]) /))) if (d && !small.test(d)) n.set(d, (n.get(d) ?? 0) + 1);
  const often = [...n].filter(([d, k]) => k > 12 && d.length > 30);
  assert.deepEqual(often, []);
});

test('the sitemap is the front page, the list and every course, once each, and robots.txt points to it', () => {
  const at = [...(pages.get('sitemap.xml') ?? '').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(at, [S.HOME, `${S.HOME}courses/`, ...COURSES.map(S.urlOf)]); assert.equal(new Set(at).size, at.length);
  for (const u of at.slice(1)) assert.ok(pages.has(`${u.slice(S.HOME.length)}index.html`), u);
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/harrierxc\.com\/sitemap\.xml$/m); assert.doesNotMatch(read('robots.txt'), /^Disallow: *\/(courses|$)/m);
});

test("the race of the day's course is given away nowhere", () => {
  assert.ok(POOL.length);
  for (const [f, h] of pages) assert.doesNotMatch(h, /of the day|today|daily/i, f);
});
