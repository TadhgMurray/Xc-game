// What people see of the game from outside it: the page's title, description and link preview, the install manifest, the README's
// feature list, the course list and a page a course, and the sitemap. All from the game's own data, so no count or name goes stale.
//
//   node scripts/site.mjs            index.html, manifest.webmanifest and README.md brought up to date (npm run site)
//   node scripts/site.mjs --github   the wording for the GitHub page
//
// The build (scripts/build.mjs) writes the course pages and the sitemap into dist/, with the head as it is that day. tests/site.test.js
// fails when index.html, the manifest, the README or the preview picture's count is behind. A new course's in-game picture:
// node tools/coursepics.cjs --course <id>; without one its page shows the map and shares the game's own preview picture.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COURSES, TRACKS, DIVISIONS, courseFor, courseStats, raceDistance, xcDist } from '../js/data/courses.js';
import { PHOTO_MAPS } from '../js/data/photoMaps.js';
import { ROUTES } from '../js/data/routes.js';
import { isLap, routeNote } from '../js/ui/routeNote.js';
import { realRace, routed } from '../js/sim/route.js';
import { coursePath } from '../js/render/overview.js';
import { hasBuilt, hasLidar, LIDAR_CREDIT } from '../js/render/lidar.js';
import { esc } from '../js/util.js';

/** @typedef {import('../js/sim/types.js').Course} Course */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HOME = 'https://harrierxc.com/';
/** how many there are, down to the ten: what the page's head, the README and the preview picture say */
export const MANY = `${Math.floor(COURSES.length / 10) * 10}+`;
const name = (/** @type {string} */ id) => courseFor(id).name;
const [SAC, VCP, HOLMDEL, LAVERN, PARLIAMENT] = ['mtsac', 'vcp', 'holmdel', 'lavern', 'parliament'].map(name);
const routes = COURSES.filter((c) => ROUTES[c.id]).length;

export const FEATURES = [
  `${MANY} real cross country courses, from ${SAC}, ${VCP}, ${HOLMDEL} and ${LAVERN} to ${PARLIAMENT} in London`,
  `The real 5K, 6K, 8K and 10K routes, where a map of them exists (${Math.floor(routes / 10) * 10}+ courses)`,
  'Quick race: pick a course and go',
  'Career: a runner from freshman year to the pros, with the real State meets, nationals and pro clubs',
  'Coaching: run a high school or college team',
  'Race friends on one screen or online',
  'Guillotine races: the last runners are cut at each checkpoint',
  `Track, indoors and out, on ${TRACKS.length} real tracks, with relays and the steeplechase`,
  'A race of the day, the same for everyone',
];
export const TITLE = `Harrier: cross country running game, ${MANY} real courses`;
const short = (/** @type {string} */ n) => n.replace(/ Park$/, '');
export const ABOUT = `Race ${MANY} real cross country courses free in your browser: ${SAC}, ${short(VCP)}, ${short(HOLMDEL)}. Take a runner from high school to the pros, or coach a team.`;
const SHARE = `Race ${MANY} real XC courses, take a runner from high school to the pros, or coach a team. Free in your browser.`;
const KEYWORDS = ['cross country game', 'XC game', 'cross country running game', 'running game', 'track and field game', 'running simulator', 'browser game', `${SAC} cross country course`, `${VCP} cross country course`, `${HOLMDEL} cross country course`, `${LAVERN} cross country course`];
export const GITHUB = {
  description: `Free cross country running game in the browser: ${MANY} real courses, a career from high school to the pros, coaching, track and online races.`,
  website: HOME,
  topics: ['cross-country', 'running', 'running-game', 'track-and-field', 'sports-game', 'browser-game', 'simulation-game', 'multiplayer-game', 'pixel-art', 'javascript', 'webgl', 'canvas'],
};
/** pictures of the game, for the install page and the search engines */
export const SCREENS = [
  { src: 'img/site/race.jpg', sizes: '1280x720', form_factor: 'wide', label: `A race at ${VCP}` },
  { src: 'img/site/career.jpg', sizes: '1280x720', form_factor: 'wide', label: 'A week in a runner\'s career' },
  { src: 'img/site/atlas.jpg', sizes: '1280x720', form_factor: 'wide', label: 'The course atlas' },
  { src: 'img/site/phone.jpg', sizes: '780x1688', form_factor: 'narrow', label: `${SAC} on a phone` },
];
/** @param {unknown} o as it goes in a page's script */
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

// --- the game's own page
const gameLd = () => ({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', '@id': `${HOME}#site`, name: 'Harrier', alternateName: 'Harrier XC', url: HOME },
  { '@type': ['VideoGame', 'WebApplication'], '@id': `${HOME}#game`, name: 'Harrier', alternateName: ['Harrier XC', 'Harrier cross country running game'], url: HOME, description: ABOUT,
    image: `${HOME}img/og.png`, screenshot: SCREENS.map((s) => HOME + s.src), genre: ['Sports', 'Running', 'Cross country', 'Simulation'], gamePlatform: 'Web browser', applicationCategory: 'GameApplication', operatingSystem: 'Any', browserRequirements: 'JavaScript',
    playMode: ['SinglePlayer', 'MultiPlayer', 'CoOp'], inLanguage: 'en', isAccessibleForFree: true, featureList: FEATURES, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }] });
/** @param {{ title: string, about: string, share?: string, url: string, img: string, alt: string }} o */
const cards = ({ title, about, url, img, alt }) => `<meta property="og:site_name" content="Harrier">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image">`;
export const headHtml = () => `<title>${esc(TITLE)}</title>
<meta name="description" content="${esc(ABOUT)}">
<meta name="keywords" content="${esc(KEYWORDS.join(', '))}">
${cards({ title: 'Harrier, the cross country running game', about: SHARE, url: HOME, img: `${HOME}img/og.png`, alt: 'Runners from behind in a cross country race, in pixel art' })}
${ld(gameLd())}`;
/** what is between two marks in a file, put anew @param {string} s @param {string} a @param {string} b @param {string} mid */
function between(s, a, b, mid) {
  const i = s.indexOf(a), j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error(`no ${a} ... ${b}`);
  return `${s.slice(0, i + a.length)}\n${mid}\n${s.slice(j)}`;
}
export const indexHtml = (/** @type {string} */ s) => between(s, '<!-- site: made by scripts/site.mjs -->', '<!-- /site -->', headHtml());
export const manifest = () => `${JSON.stringify({
  name: 'Harrier: cross country running game', short_name: 'Harrier', description: SHARE, id: '/', start_url: '/', scope: '/', display: 'standalone', lang: 'en', categories: ['games', 'sports'],
  background_color: '#141a2e', theme_color: '#141a2e', icons: [{ src: 'img/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
  screenshots: SCREENS.map((s) => ({ ...s, type: 'image/jpeg' })),
  shortcuts: [['Quick race', 'quick'], ['Career', 'career'], ['Coach', 'manager'], ['Race of the day', 'daily']].map(([n, k]) => ({ name: n, url: `/?go=${k}` })),
}, null, 2)}\n`;
export const readme = (/** @type {string} */ s) => between(s, '<!-- features: made by scripts/site.mjs -->', '<!-- /features -->', FEATURES.map((f) => `- ${f}`).join('\n'));

// --- the course pages
/** @type {Record<string, [string, string]>} the codes the courses have, as a name and as an address wants it */
const LANDS = { USA: ['United States', 'US'], GBR: ['Great Britain', 'GB'], DEN: ['Denmark', 'DK'], AUS: ['Australia', 'AU'], ITA: ['Italy', 'IT'], SRB: ['Serbia', 'RS'], IRL: ['Ireland', 'IE'], ESP: ['Spain', 'ES'], UGA: ['Uganda', 'UG'], JPN: ['Japan', 'JP'], POL: ['Poland', 'PL'], FRA: ['France', 'FR'], NZL: ['New Zealand', 'NZ'], BEL: ['Belgium', 'BE'], Portugal: ['Portugal', 'PT'], CAN: ['Canada', 'CA'] };
/** @param {Course} c */
const land = (c) => { const l = LANDS[c.country]; if (!l) throw new Error(`scripts/site.mjs: LANDS has no ${c.country} (${c.id})`); return l; };
/** the state, or the country @param {Course} c */
const whereOf = (c) => (c.country === 'USA' ? c.place.split(', ').at(-1) ?? '' : land(c)[0]);
/** the meets, one each ("2026 · 2023" being two years of the one before) @param {Course} c @returns {string[]} */
export const meetsOf = (c) => c.meets.split(/\s*[·;]\s*/).reduce((/** @type {string[]} */ l, m) => { if (/^\d{4}$/.test(m) && l.length) l[l.length - 1] += `, ${m}`; else l.push(m[0].toUpperCase() + m.slice(1)); return l; }, []);
const WHO = { hs: 'high school', college: 'college', pro: 'senior' };
/** The races here whose way is off a real map: the distance, who runs it, and where it's from. @param {Course} c */
export function realRaces(c) {
  /** @type {Map<number, { D: number, who: string[], off: string, by: string }>} */
  const out = new Map();
  for (const [k, d] of Object.entries(DIVISIONS)) {
    const D = raceDistance(c, /** @type {import('../js/sim/types.js').DivKey} */ (k)), real = realRace(c, D);
    if (c.source?.approx || !(real ? !real.ours : isLap(c, D))) continue;
    const w = /** @type {Record<string, string>} */ (WHO)[d.tier] + (d.tier === 'college' ? (d.sex === 'M' ? ' men' : ' women') : ''), r = out.get(D);
    if (!r) out.set(D, { D, who: [w], off: routeNote(c, D).replace(/^.*?(\d+% (?:short|long)) on the map.*$/s, 'map $1').match(/^map .*/)?.[0] ?? '', by: real?.by ?? '' }); else if (!r.who.includes(w)) r.who.push(w);
  }
  for (const r of out.values()) if (r.who.length > 1) r.who = r.who.filter((w) => w !== 'senior'); // (a college's distance, which the pros run here too)
  for (const r of out.values()) if (r.who.includes('college men') && r.who.includes('college women')) r.who = [...r.who.filter((w) => !w.startsWith('college')), 'college'];
  return [...out.values()].sort((a, b) => a.D - b.D);
}
const dists = (/** @type {{ D: number }[]} */ l) => l.map((r) => xcDist(r.D));
const and = (/** @type {string[]} */ l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
const N1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
export const picOf = (/** @type {string} */ id) => (fs.existsSync(path.join(ROOT, `img/course/${id}.jpg`)) ? `img/course/${id}` : null);
const climb = (/** @type {number} */ m) => `${m} m (${Math.round(m * 3.2808 / 10) * 10} ft)`;

/** the points that make its shape, the rest left out @param {number[][]} p @param {number} e how far off they may be @returns {number[][]} */
function thin(p, e) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  let far = 0, k = 0;
  p.forEach((q, i) => { const d = l > 1e-6 ? Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l : Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > far) { far = d; k = i; } });
  return far > e ? [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)] : [a, b];
}
/** The way over the photograph from above, cut to the part it goes through. @param {Course} lap @param {Course} c the race shown */
function mapHtml(lap, c, /** @type {string} */ what) {
  const all = coursePath(c).pts, wide = Math.max(...all.map((p) => p[0])) - Math.min(...all.map((p) => p[0])), pts = thin(all, wide / 900), P = PHOTO_MAPS[lap.id];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(x1 - x0, y1 - y0) * 0.06;
  let X = x0 - pad, Y = y0 - pad, W = x1 - x0 + 2 * pad, H = y1 - y0 + 2 * pad;
  if (P) { const h = Math.min(P[3], Math.max(H, W / 1.7)); Y = Math.max(P[5], Math.min(P[5] + P[3] - h, Y - (h - H) / 2)); if (h >= H) H = h; else { Y = y0 - pad; } }
  if (W < H * 1.7) { const w = H * 1.7; X -= (w - W) / 2; W = w; if (P) X = Math.max(P[4], Math.min(P[4] + P[0] - W, X)); }
  const pc = (/** @type {number} */ v) => `${N1(v * 100)}%`, u = W / 100;
  const xy = (/** @type {number[]} */ p) => `${N1((p[0] - X) / u)},${N1((p[1] - Y) / u)}`, d = `M${pts.map(xy).join(' ')}`, dot = (/** @type {number[]} */ p, /** @type {string} */ f) => { const [a, b] = xy(p).split(','); return `<circle cx="${a}" cy="${b}" r="1.5" fill="${f}" stroke="#1a1f30" stroke-width=".5"/>`; };
  const img = P ? `<img src="/img/thumb/${lap.id}.jpg" srcset="/img/thumb/${lap.id}.webp 480w, /img/thumb/${lap.id}.jpg 1400w" sizes="(max-width:820px) ${Math.round(P[0] / W * 92)}vw, ${Math.round(P[0] / W * 760)}px" alt="" loading="lazy" style="left:${pc((P[4] - X) / W)};top:${pc((P[5] - Y) / H)};width:${pc(P[0] / W)};height:${pc(P[3] / H)}">` : '';
  return `<figure><div class="map" style="aspect-ratio:${N1(W / u)}/${N1(H / u)};background:${c.theme.grass}">${img}<svg viewBox="0 0 100 ${N1(H / u)}" role="img" aria-label="${esc(`Map of the ${what} at ${lap.name}`)}"><path d="${d}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#c4361f" stroke-width=".9" stroke-linejoin="round"/>${dot(pts[pts.length - 1], '#c4361f')}${dot(pts[0], '#fff')}</svg></div><figcaption>The ${esc(what)}. ${Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < u * 1.5 ? 'White dot: start and finish.' : 'White dot: start. Red dot: finish.'}</figcaption></figure>`;
}
/** @param {Course} c */
function profileHtml(c) {
  const e = c.elev.filter((_, i) => i % Math.ceil(c.elev.length / 160) === 0 || i === c.elev.length - 1), z = e.map((p) => p[1]), lo = Math.min(...z), hi = Math.max(...z), end = e[e.length - 1][0], h = Math.max(hi - lo, 12);
  const p = e.map(([s, y]) => `${N1(s / end * 100)},${N1(22 - (y - lo) / h * 18)}`).join(' ');
  return `<svg class="prof" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label="Elevation, from ${Math.round(lo)} to ${Math.round(hi)} m"><path d="M0,24 ${p} 100,24Z" fill="#5a9b34"/></svg>`;
}
/** as the atlas credits it (ui/quick.js atlas) @param {Course} c */
function creditOf(c) {
  const from = !c.source ? 'Drawn from race descriptions.' : `${c.source.map === 'OpenStreetMap' ? 'Map © OpenStreetMap contributors.' : `Route from the ${c.source.map}.`} Elevation: ${c.source.elev}.${c.source.approx ? ' Approximate route.' : ''}`;
  const by = [...new Set(realRaces(c).map((x) => x.by).filter(Boolean))].map((x) => x.replace(/\.$/, '').replace(/^./, (m) => m.toUpperCase()));
  return `${from}${by.length ? ` Routes: ${by.join('; ')}.` : ''}${hasLidar(c.id) ? ` Land and trees: ${LIDAR_CREDIT[c.id] ?? 'USGS 3DEP LiDAR and NAIP photo'}.${hasBuilt(c.id) ? ' Buildings: © OpenStreetMap contributors and Microsoft building footprints (ODbL).' : ''}` : ''}`;
}
const CSS = `@font-face{font-family:Archivo;src:url(/fonts/archivo-latin.woff2) format("woff2");font-weight:100 900;font-display:swap}@font-face{font-family:"Jersey 15";src:url(/fonts/jersey15-latin.woff2) format("woff2");font-display:swap}
*{box-sizing:border-box;min-width:0}body{margin:0;background:#dbe6bf;color:#1a1f30;font:17px/1.5 Archivo,system-ui,sans-serif}a{color:#9c2814}
header{background:#141a2e;color:#fff;border-bottom:8px solid #5a9b34;padding:18px 0 22px}header a{color:#fff}nav{font-size:15px;display:flex;gap:18px;flex-wrap:wrap}nav a{padding:8px 0}
h1,h2,h3{font-family:"Jersey 15",Archivo,sans-serif;font-weight:400;line-height:1;margin-block:0}h1{font-size:clamp(44px,11vw,72px);margin-top:12px;overflow-wrap:break-word}h2{font-size:34px;margin:34px 0 10px}h3{font-size:26px;margin:22px 0 6px}header p{margin-block:8px 0;color:#c9d0e6}
p{margin:0 0 12px}main{padding:22px 0 10px}img{display:block;max-width:100%}.pic{width:100%;height:auto;border:3px solid #1a1f30}figure{margin:0 0 14px}figcaption,.small,footer{font-size:14px;color:#454c5c}figcaption{padding-top:6px}
.go{display:inline-block;background:#c4361f;color:#fff;font-weight:700;font-size:20px;text-decoration:none;padding:12px 24px 14px;border:3px solid #1a1f30;box-shadow:0 4px 0 #1a1f30;margin:18px 0 6px}.go:hover{background:#d6432a}a:focus-visible{outline:3px solid #1f5fd0;outline-offset:3px}
.map{position:relative;overflow:hidden;border:3px solid #1a1f30}.map img{position:absolute;max-width:none}.map svg{position:absolute;inset:0;width:100%;height:100%}.prof{display:block;width:100%;height:110px;background:#141a2e;border:3px solid #1a1f30;margin:14px 0 6px}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 18px;margin:0}dt{font-weight:700}dd{margin:0}ul{margin:0;padding-left:20px}.list{list-style:none;padding:0}.list li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;padding:9px 0;border-bottom:1px solid #a9bd86}.list small{grid-column:1/3;color:#454c5c;font-size:14px}.list a{font-weight:700}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,46%),1fr));gap:12px}.cards a{background:#fffbef;border:3px solid #1a1f30;color:inherit;text-decoration:none;font-weight:700}.cards img{width:100%;height:auto}.cards span{display:block;padding:8px 12px}.cards small{display:block;font-weight:400;color:#454c5c}header>*,main,footer{width:min(92vw,760px);margin-inline:auto}footer{padding:16px 0 40px;border-top:1px solid #a9bd86;margin-top:28px}`;
/** @param {{ title: string, about: string, url: string, img: string, alt: string, data: unknown, nav: string, h1: string, sub: string, main: string, foot: string }} o */
const page = (o) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.about)}">
<meta name="theme-color" content="#141a2e">
<link rel="canonical" href="${o.url}">
<link rel="icon" href="/img/icon.png" type="image/png">
${cards(o)}
${ld(o.data)}
<style>${CSS}</style>
</head>
<body>
<header><nav>${o.nav}</nav><h1>${esc(o.h1)}</h1><p>${esc(o.sub)}</p></header>
<main>
${o.main}
</main>
<footer>${o.foot}</footer>
</body>
</html>
`;
const NOTE = 'Harrier is a game, with no tie to the parks, schools or meets it names.';
const crumbs = (/** @type {[string, string][]} */ l) => ({ '@type': 'BreadcrumbList', itemListElement: l.map(([n, item], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item })) });
export const urlOf = (/** @type {Course} */ c) => `${HOME}courses/${c.id}/`;
/** the game, on this course (js/main.js reads it) @param {Course} c */
export const raceLink = (c) => `/?course=${c.id}`;

/** @param {Course} c */
export function coursePage(c) {
  const real = realRaces(c), shown = real.at(-1), r = shown ? routed(c, shown.D) : c, st = courseStats(r), meets = meetsOf(c), pic = picOf(c.id), [, code] = land(c), url = urlOf(c), where = whereOf(c);
  const what = shown ? xcDist(shown.D) : 'lap', lapKm = `${(c.lap / 1000).toFixed(2)} km`, near = COURSES.filter((x) => x !== c && whereOf(x) === where).slice(0, 12);
  const title = `${c.name} cross country course: map, distances, climb`;
  const about = `${c.name}, ${c.place}: ${real.length ? `the real ${and(dists(real))} on a map` : 'the course on a map'}, ${st.gain} m of climb, and the meets held there. Race it free in Harrier, a cross country game in your browser.`;
  const foot = `<p>${esc(creditOf(c)).replace(/OpenStreetMap/, '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>')}</p><p>${NOTE}</p>`;
  return page({
    title: title.length > 62 ? `${c.name} cross country course map` : title, about, url, img: HOME + (pic ? `${pic}.jpg` : 'img/og.png'), alt: pic ? `A race at ${c.name} in Harrier` : 'A cross country race in Harrier', h1: c.name, sub: c.place, foot,
    data: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebPage', '@id': url, url, name: title, description: about, inLanguage: 'en', isPartOf: { '@id': `${HOME}#site` }, ...(pic ? { primaryImageOfPage: `${HOME}${pic}.jpg` } : {}),
        about: { '@type': 'Place', name: c.name, address: { '@type': 'PostalAddress', addressLocality: c.place.split(', ')[0], ...(c.country === 'USA' ? { addressRegion: where } : {}), addressCountry: code } } },
      crumbs([['Harrier', HOME], ['Courses', `${HOME}courses/`], [c.name, url]])] },
    nav: '<a href="/">Harrier</a><a href="/courses/">All courses</a>',
    main: `<p>${esc(c.blurb)}</p>
${pic ? `<figure><img class="pic" src="/${pic}.jpg" srcset="/${pic}.webp 640w, /${pic}.jpg 1200w" sizes="(max-width:820px) 92vw, 760px" width="1200" height="630" alt="${esc(`A race at ${c.name} in the game, from behind the runners`)}"><figcaption>${esc(c.name)} in the game</figcaption></figure>` : ''}
<a class="go" href="${raceLink(c)}">Race here</a><p class="small">Free, in your browser. Nothing to install.</p>
<h2>Map</h2>
${mapHtml(c, r, what)}
<dl><dt>${real.length ? 'Real routes' : 'Route'}</dt><dd>${real.length ? real.map((x) => `<b>${esc(xcDist(x.D))}</b>, ${esc(and(x.who))}${x.off ? ` <span class="small">(${x.off})</span>` : ''}`).join('<br>') : `A ${lapKm} lap${!c.source || c.source.approx ? ', roughly as it was' : ', from a real map'}. The game's races run laps of it.`}</dd>
<dt>Climb</dt><dd>${climb(st.gain)} over the ${what === 'lap' ? `${lapKm} lap` : what}</dd></dl>
${profileHtml(r)}<p class="small">Elevation, start to finish</p>
<h2>Meets</h2>
<ul>${meets.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
${near.length ? `<h2>More in ${esc(where)}</h2>\n<p>${near.map((x) => `<a href="/courses/${x.id}/">${esc(x.name)}</a>`).join(', ')}</p>` : ''}`,
  });
}
const BEST = ['mtsac', 'vcp', 'holmdel', 'lavern', 'woodward', 'parliament'];
export function listPage() {
  /** @type {Map<string, Course[]>} */
  const by = new Map();
  for (const c of COURSES) by.set(whereOf(c), [...(by.get(whereOf(c)) ?? []), c]);
  const us = new Set(COURSES.filter((c) => c.country === 'USA').map(whereOf)), ab = (/** @type {string} */ a, /** @type {string} */ b) => a.localeCompare(b, 'en'), keys = [...by.keys()], url = `${HOME}courses/`;
  const group = (/** @type {string} */ k) => `<h3>${esc(k)}</h3>\n<ul class="list">${(by.get(k) ?? []).sort((a, b) => ab(a.name, b.name)).map((c) => `<li><a href="/courses/${c.id}/">${esc(c.name)}</a><span>${esc(dists(realRaces(c)).join(', '))}</span><small>${esc(c.place)}</small></li>`).join('')}</ul>`;
  const about = `Maps of ${COURSES.length} real cross country courses, with distances, climb and meets: ${BEST.slice(0, 4).map(name).join(', ')} and more. Race any of them free in Harrier.`;
  return page({
    title: `${COURSES.length} cross country courses: maps and distances | Harrier`, about, url, img: `${HOME}img/og.png`, alt: 'A cross country race in Harrier', h1: 'Cross country courses', sub: `${COURSES.length} real courses, all in the game.`, foot: `<p>${NOTE}</p>`,
    data: { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', '@id': url, url, name: 'Cross country courses', description: about, inLanguage: 'en', isPartOf: { '@id': `${HOME}#site` },
      mainEntity: { '@type': 'ItemList', numberOfItems: COURSES.length, itemListElement: COURSES.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: urlOf(c) })) } }, crumbs([['Harrier', HOME], ['Courses', url]])] },
    nav: '<a href="/">Harrier</a>',
    main: `<div class="cards">${BEST.map(courseFor).map((c) => `<a href="/courses/${c.id}/">${picOf(c.id) ? `<img src="/${picOf(c.id)}.webp" width="640" height="336" loading="lazy" alt="">` : ''}<span>${esc(c.name)}<small>${esc(c.place)}</small></span></a>`).join('')}</div>
<h2>United States</h2><p class="small">The distances are those with a real map of the route.</p>
${keys.filter((k) => us.has(k)).sort(ab).map(group).join('\n')}
<h2>Elsewhere</h2>
${keys.filter((k) => !us.has(k)).sort(ab).map(group).join('\n')}`,
  });
}
export const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[HOME, `${HOME}courses/`, ...COURSES.map(urlOf)].map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`;
/** The files a build adds, by where they go. @returns {Map<string, string>} */
export const pages = () => new Map([['sitemap.xml', sitemap()], ['courses/index.html', listPage()], ...COURSES.map((c) => /** @type {[string, string]} */ ([`courses/${c.id}/index.html`, coursePage(c)]))]);
/** The files kept in the repo that this script writes a part of. @type {[string, (s: string) => string][]} */
export const KEPT = [['index.html', indexHtml], ['manifest.webmanifest', manifest], ['README.md', readme]];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--github')) console.log(`Description: ${GITHUB.description}\nWebsite: ${GITHUB.website}\nTopics: ${GITHUB.topics.join(' ')}`);
  else for (const [f, make] of KEPT) { const p = path.join(ROOT, f), s = fs.readFileSync(p, 'utf8'), n = make(s); if (n !== s) { fs.writeFileSync(p, n); console.log(`${f}: brought up to date`); } }
}
