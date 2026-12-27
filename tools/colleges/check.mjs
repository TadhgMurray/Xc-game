// Checks the college tables: node tools/colleges/check.mjs
// No two schools with one name or one code, colors that can be told apart, every conference and
// region known, and the number of teams beside the number the association publishes.
import { readFileSync, existsSync } from 'node:fs';
import { COLLEGES, SMALL_COLLEGES } from '../../js/data/names.js';
const dir = new URL('.', import.meta.url);
const read = (f) => {
  const [head, ...rows] = readFileSync(new URL(f, dir), 'utf8').trimEnd().split('\n').map((l) => l.split('\t'));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};
// Published counts, men and women, for 2026-27: the NCAA's projected sponsorship (September 2026).
const PUBLISHED = { D1: [331, 362], D2: [267, 288], D3: [385, 399] };
const REGIONS = {
  D1: ['Northeast', 'Mid-Atlantic', 'Southeast', 'South', 'South Central', 'Midwest', 'Great Lakes', 'Mountain', 'West'],
  D2: ['Atlantic', 'Central', 'East', 'Midwest', 'South', 'South Central', 'Southeast', 'West'],
  D3: ['Northeast', 'Mideast', 'Niagara', 'Mid-Atlantic', 'Metro', 'Great Lakes', 'South', 'North', 'Midwest', 'West'],
  NAIA: [''],
  JUCO: [...Array.from({ length: 24 }, (_, i) => `Region ${i + 1}`), 'North', 'South'],
};
const SUBS = ['NJCAA1', 'NJCAA2', 'NJCAA3', 'CCCAA', 'NWAC'];
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => p - q); return (y + 0.05) / (x + 0.05); };
const bad = [];
const codes = new Map();
const names = new Map();
const old = new Map([...COLLEGES, ...SMALL_COLLEGES].map((c) => [c[1], c]));
const confs = new Map(read('confs.tsv').map((c) => [c.key, c]));
const used = new Map();
let plain = 0;
for (const div of ['D1', 'D2', 'D3', 'NAIA', 'JUCO']) {
  if (!existsSync(new URL(`schools-${div}.tsv`, dir))) continue;
  const rows = read(`schools-${div}.tsv`);
  for (const r of rows) {
    const say = (m) => bad.push(`${div} ${r.name}: ${m}`);
    if (!/^[A-Z0-9]{2,5}$/.test(r.short)) say(`code "${r.short}"`);
    if (codes.has(r.short)) say(`code ${r.short} is also ${codes.get(r.short)}`);
    if (names.has(r.name)) say('two schools with this name');
    codes.set(r.short, r.name); names.set(r.name, div);
    // A junior college whose colors were not found has both cells empty; the game gives it neutral ones.
    if (div === 'JUCO' && !r.color1 && !r.color2) plain++;
    else if (![r.color1, r.color2].every((c) => /^#[0-9a-f]{6}$/.test(c))) say('colors');
    else if (contrast(r.color1, r.color2) < 1.9 && !old.has(r.short)) say(`colors too close: ${r.color1} ${r.color2}`);
    if (!/^(MF|M|F)$/.test(r.teams)) say(`teams "${r.teams}"`);
    if (!confs.has(r.conf)) say(`conference "${r.conf}"`);
    if (REGIONS[div] && !REGIONS[div].includes(r.dreg)) say(`region "${r.dreg}"`);
    if (div === 'JUCO' ? !SUBS.includes(r.sub) || r.sub.startsWith('NJCAA') !== r.dreg.startsWith('Region') : r.sub) say(`sub "${r.sub}" ${r.dreg}`);
    if (!/^[A-Z]{2}$/.test(r.state) || !r.city) say('place');
    for (const k of ['mres', 'wres']) if (r[k] && !/^20\d\d:(nat|reg|conf)\d+(\/\d+)?(,(reg|conf)\d+(\/\d+)?)*(;|$)/.test(r[k])) say(`${k} ${r[k]}`);
    if (/[^ -~]/.test(r.name + r.city)) say('a letter the game does not write');
    const u = used.get(r.conf) ?? [0, 0]; u[0] += r.teams.includes('M'); u[1] += r.teams.includes('F'); used.set(r.conf, u);
  }
  const n = (s) => rows.filter((r) => r.teams.includes(s)).length;
  const p = PUBLISHED[div];
  for (const k of div === 'JUCO' ? SUBS : []) console.log(`  ${k}: ${rows.filter((r) => r.sub === k).length} schools`);
  console.log(`${div}: ${rows.length} schools, ${n('M')} men's teams, ${n('F')} women's${p ? ` (published ${p[0]} and ${p[1]})` : ''}; real results for ${rows.filter((r) => r.mres).length} men's, ${rows.filter((r) => r.wres).length} women's`);
}
for (const [s, c] of old) if (!codes.has(s)) console.log(`in the game, not here yet: ${c[0]} (${s}, ${c[8] ?? 'D1'})`);
for (const [k, [m, f]] of used) if (Math.max(m, f) < 5) console.log(`small conference: ${k} ${m} men's, ${f} women's`);
console.log(`colors not found, left empty: ${plain}`);
console.log(bad.length ? bad.join('\n') : 'no faults');
process.exitCode = bad.length ? 1 : 0;
