// Packs the college lists in this folder into js/data/moreColleges.js.   node tools/colleges/pack.mjs [D1 D2 D3 NAIA JUCO]
// The first schools (names.js) keep their row there and get their state here, and what has changed. Strengths: score.mjs. Academics
// and campus life: from the share admitted, the share who graduate and the size, by the line the first schools' own numbers make.
// Home course: the nearest one a college race can be run on (places.mjs); a home course a school really has goes in programs.js.
import fs from 'node:fs';
import { COLLEGES, SMALL_COLLEGES, SCHOOL_TRAITS } from '../../js/data/names.js';
import { COURSES, courseById, raceDistance } from '../../js/data/courses.js';
import { results, score } from './score.mjs';

const DIR = new URL('.', import.meta.url).pathname, OUT = new URL('../../js/data/moreColleges.js', import.meta.url).pathname;
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['D1', 'D2', 'D3', 'NAIA', 'JUCO'];
/** junior colleges: the division each race in is one of the game's (programs.js) */
const SUB = { NJCAA1: 'J1', NJCAA2: 'J2', NJCAA3: 'J3', CCCAA: 'CA', NWAC: 'NW' };
const divs = files.flatMap((f) => (f === 'JUCO' ? Object.values(SUB) : [f]));
const table = (f) => { const [h, ...rows] = fs.readFileSync(DIR + f, 'utf8').trim().split('\n').map((l) => l.split('\t')); return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); };
const FIRST = new Map([...COLLEGES, ...SMALL_COLLEGES].map((t) => [t[1], t]));
const src = fs.readFileSync(new URL('../../js/game/programs.js', import.meta.url), 'utf8');
const OLD_CONFS = new Set([...src.match(/export const CONFERENCES[\s\S]*?\.\.\.MORE_CONFS/)[0].matchAll(/(\w+): \['/g)].map((m) => m[1]));

// --- places ---------------------------------------------------------------------------------------
const PLACE = new Map(table('places.tsv').map((r) => [r.place, [+r.lat, +r.lon, +r.meters]]));
const COURSE = COURSES.filter((c) => c.country === 'USA' && raceDistance(courseById(c.id), 'colM') >= 8000 && raceDistance(courseById(c.id), 'colW') === 6000 && PLACE.has(`course:${c.id}`));
const miles = ([a, b], [c, d]) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 7918 * Math.asin(Math.sqrt(h)); };
const HIGH = 1310; // meters: 4,300 ft
const homeOf = (at) => COURSE.map((c) => ({ id: c.id, d: miles(at, PLACE.get(`course:${c.id}`)) })).sort((a, b) => a.d - b.d)[0];

// --- academics and campus life ----------------------------------------------------------------------
/** Least squares. @param {number[][]} X @param {number[]} y */
function fit(X, y) {
  const n = X[0].length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (__, j) => X.reduce((s, r) => s + r[i] * r[j], 0)), X.reduce((s, r, k) => s + r[i] * y[k], 0)]);
  for (let i = 0; i < n; i++) { const p = A[i][i]; for (let j = i; j <= n; j++) A[i][j] /= p; for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } }
  return A.map((r) => r[n]);
}
// (codes the made-up schools of old saves had: programs.js LEGACY_IDS)
const CODE = { SCU: 'SCLA', HPU: 'HIPT', CBU: 'CALB' };
const all = files.flatMap((d) => table(`schools-${d}.tsv`).map((r) => ({ ...r, short: CODE[r.short] ?? r.short, div: d === 'JUCO' ? SUB[r.sub] : d })));
// (a junior college takes everyone who applies)
const nums = (r) => { const l = r.acad.split(','); if (r.sub && !l[0]) l[0] = '100'; return [0, 1, 2].map((i) => (l[i] ? +l[i] : null)); };
/** what is known of a school, what isn't at the middle of its division */
const mids = Object.fromEntries(divs.map((d) => [d, [0, 1, 2].map((i) => { const l = all.filter((r) => r.div === d).map((r) => nums(r)[i]).filter((x) => x != null).sort((a, b) => a - b); return l[l.length >> 1]; })]));
const X = (r) => { const [adm, grad, size] = nums(r).map((x, i) => x ?? mids[r.div][i]); return [1, adm, grad, Math.log(Math.max(100, size || mids[r.div][2]))]; };
const known = all.filter((r) => SCHOOL_TRAITS[r.short]);
const [acadW, lifeW] = [0, 1].map((i) => fit(known.map(X), known.map((r) => SCHOOL_TRAITS[r.short][i])));
const by = (w, r) => Math.round(Math.max(40, Math.min(99, X(r).reduce((s, x, i) => s + x * w[i], 0))));

/** a school's colors where none were found */
const PLAIN = ['#4a5560', '#e8e4da'];

// --- the lists ----------------------------------------------------------------------------------------
const confs = new Map(table('confs.tsv').map((r) => [r.key, r])), now = {}, used = {}, groups = [], count = {}, far = [];
for (const d of divs) {
  const rows = all.filter((r) => r.div === d);
  const pr = Object.fromEntries([['M', 4, 'mres'], ['F', 5, 'wres']].map(([s, i, f]) => {
    const got = score(rows.filter((r) => r.teams.includes(s)).map((r) => ({ short: r.short, div: d, conf: r.conf, dreg: r.dreg, res: results(r[f]) })), (x) => FIRST.get(x)?.[i] ?? 0);
    for (const { from } of got.values()) { const c = (count[`${d} ${s}`] ??= { game: 0, results: 0, conference: 0 }); c[from]++; }
    return [s, got];
  }));
  const byConf = {};
  for (const r of rows) {
    const old = FIRST.get(r.short), cf = confs.get(r.conf);
    if (!cf) throw new Error(`${r.name}: no conference ${r.conf}`);
    if (!OLD_CONFS.has(r.conf)) used[r.conf] = r.conf.startsWith('ind-') ? ['Independent', 'Independent', 'Independents Invitational'] : [cf.name, cf.short, ...(cf.championship ? [cf.championship] : [])];
    if (old) {
      // one that changes division moves when the division it leaves is here too, or its old conference is left too small
      if (d !== (old[8] ?? 'D1') && !divs.includes(old[8] ?? 'D1')) { now[r.short] = [r.state]; continue; }
      const teams = `${old[4] ? 'M' : ''}${old[5] ? 'F' : ''}`, wasReg = old[9] ?? old[6];
      const ch = [r.dreg !== wasReg && d !== 'NAIA' ? r.dreg : '', r.conf !== old[7] ? r.conf : '', d !== (old[8] ?? 'D1') ? d : '', [...teams].find((s) => !r.teams.includes(s)) ?? ''];
      while (ch.length && !ch.at(-1)) ch.pop();
      now[r.short] = [r.state, ...ch];
      continue;
    }
    const at = PLACE.get(`${r.city}, ${r.state}`);
    if (!at) throw new Error(`${r.name}: no place for ${r.city}, ${r.state}`);
    const home = homeOf(at); far.push([Math.round(home.d), r.name, home.id]);
    const v = (s) => (r.teams.includes(s) ? pr[s].get(r.short).v : 0), hex = (c, none) => (c || none).replace('#', '').toLowerCase();
    if (/[|\n`\\$]/.test(r.name)) throw new Error(`name ${r.name}`);
    (byConf[r.conf] ??= []).push([r.name, r.short, hex(r.color1, PLAIN[0]), hex(r.color2, PLAIN[1]), v('M'), v('F'), r.state, r.dreg, by(acadW, r), by(lifeW, r), home.id, at[2] >= HIGH ? 1 : ''].join('|').replace(/\|+$/, ''));
  }
  for (const [k, l] of Object.entries(byConf)) groups.push(`@${k}|${d}`, ...l);
}
const str = (x) => `'${String(x).replace(/'/g, "\\'")}'`, row = (o) => Object.entries(o).map(([k, v]) => `  ${/^[A-Za-z_]\w*$/.test(k) ? k : str(k)}: [${v.map(str).join(', ')}],`).join('\n');
const text = fs.readFileSync(OUT, 'utf8');
/** what stands between a line's start and its end */
const put = (t, start, body) => { const i = t.indexOf(start); if (i < 0) throw new Error(start); const e = t.indexOf(';\n', i); return `${t.slice(0, i)}${start}${body}${t.slice(e)}`; };
let next = put(text, 'export const MORE_CONFS = ', Object.keys(used).length ? `{\n${row(used)}\n}` : '{}');
next = put(next, 'export const FIRST_NOW = ', Object.keys(now).length ? `{\n${row(now)}\n}` : '{}');
next = put(next, 'export const MORE = ', groups.length ? `\`\n${groups.join('\n')}\n\`` : "''");
fs.writeFileSync(OUT, next);

const shorts = [...all.map((r) => r.short)], twice = shorts.filter((s, i) => shorts.indexOf(s) !== i), names = all.map((r) => r.name), twin = names.filter((s, i) => names.indexOf(s) !== i);
if (twice.length || twin.length) throw new Error(`twice: ${[...twice, ...twin]}`);
const lost = ['D1', 'D2', 'D3', 'NAIA'].every((d) => divs.includes(d)) ? [...FIRST.keys()].filter((s) => !now[s]) : [];
console.log(`${all.length} schools, ${(next.length / 1024).toFixed(0)} KB; the game's own not in the lists: ${lost.join(' ') || 'none'}`);
console.table(count);
console.log('changed:', Object.entries(now).filter(([, v]) => v.length > 1).map(([k, v]) => `${k} ${v.slice(1).join('/')}`).join('; '));
far.sort((a, b) => b[0] - a[0]); console.log('home course, miles: middle', far[far.length >> 1]?.[0], 'farthest', far.slice(0, 6).map((x) => x.join(' ')).join('; '));
for (const s of ['MIT', 'VT', 'ARIZ', 'UK', 'SFU']) { const r = all.find((x) => x.short === s); if (r) console.log(s, r.name, by(acadW, r), by(lifeW, r)); }
