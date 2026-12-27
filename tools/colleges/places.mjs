// Where each college and each college-length course is: latitude, longitude and height in meters, from GeoNames (cities500.txt, CC BY
// 4.0, https://download.geonames.org/export/dump/). node tools/colleges/places.mjs cities500.txt  writes places.tsv for pack.mjs.
import fs from 'node:fs';
import { COURSES } from '../../js/data/courses.js';

const DIR = new URL('.', import.meta.url).pathname;
const NAMES = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming';
const CODE = Object.fromEntries(NAMES.split('|').map((x) => [x.slice(3), x.slice(0, 2)]));
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(city of|township|village|borough|town)\b/g, '').replace(/^st\.? /, 'saint ').replace(/^mt\.? /, 'mount ').replace(/^ft\.? /, 'fort ').replace(/[^a-z]/g, '');

const at = new Map();
for (const line of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  const f = line.split('\t');
  if (f[8] !== 'US' && f[8] !== 'PR') continue;
  const st = f[8] === 'PR' ? 'PR' : f[10], row = { lat: +f[4], lon: +f[5], m: +(f[15] || f[16]), pop: +f[14] };
  const names = [f[1], f[2], ...f[3].split(',')];
  names.forEach((n, i) => { const k = `${st}|${plain(n)}`, had = at.get(k), v = { ...row, own: i < 2 }; if (!had || (v.own && !had.own) || (v.own === had.own && v.pop > had.pop)) at.set(k, v); });
}
const out = [], miss = [];
const add = (key, city, st) => { const p = at.get(`${st}|${plain(city)}`); if (p) out.push([key, p.lat.toFixed(3), p.lon.toFixed(3), Math.round(p.m)].join('\t')); else miss.push(`${key}: ${city}, ${st}`); };
const seen = new Set();
for (const f of fs.readdirSync(DIR).filter((x) => /^schools-.*\.tsv$/.test(x))) {
  const [h, ...rows] = fs.readFileSync(DIR + f, 'utf8').trim().split('\n').map((l) => l.split('\t'));
  for (const r of rows) { const k = `${r[h.indexOf('city')]}, ${r[h.indexOf('state')]}`; if (!seen.has(k)) { seen.add(k); add(k, r[h.indexOf('city')], r[h.indexOf('state')]); } }
}
for (const c of COURSES) { const m = /([^,]+), ([^,]+)$/.exec(c.place ?? ''); if (m && CODE[m[2]]) add(`course:${c.id}`, m[1].trim(), CODE[m[2]]); }
// places GeoNames has no town for, by hand from its other lists
const OWN = fs.existsSync(`${DIR}places-own.tsv`) ? fs.readFileSync(`${DIR}places-own.tsv`, 'utf8').trim().split('\n').filter((l) => l && l[0] !== '#') : [];
const have = new Set(OWN.map((l) => l.split('\t')[0]));
fs.writeFileSync(`${DIR}places.tsv`, `place\tlat\tlon\tmeters\n${[...out.filter((l) => !have.has(l.split('\t')[0])), ...OWN].join('\n')}\n`);
console.log(`${out.length} placed; not found:\n${miss.filter((x) => !have.has(x.split(':').slice(0, x.startsWith('course') ? 2 : 1).join(':'))).join('\n')}`);
