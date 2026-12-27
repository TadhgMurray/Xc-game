#!/usr/bin/env node
// American spelling and usage check: British spellings and -isms in what the player reads (UI
// strings, race text, data names and descriptions), in code comments, in the README and in docs/.
// Run: node tools/usspell.mjs [--fix]   Prints each hit as file:line: word -> suggestion and exits 1
// if there are any. --fix applies the rules that have a plain replacement (the rest are listed).
//
// Only prose is checked: comments and string literals in js/ (generated data left out), comments
// and strings in css/, index.html, README.md and docs/ outside `code`. Code (identifiers such as
// d.honours, kept for old saves) isn't. Proper names are on ALLOW.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// Generated or real-world data left as it is (map features, photo maps, lidar and horizon grids).
const SKIP = [/^js\/data\/lidar\//, /^js\/data\/osm\//, /^js\/data\/photoMaps\.js$/, /^js\/data\/horizons\.js$/];

/** word stem (British) -> American, matched as whole words with the endings listed. */
const SPELL = [
  // -re
  ['metre', 'meter', ['', 's']], ['kilometre', 'kilometer', ['', 's']], ['centimetre', 'centimeter', ['', 's']],
  ['decimetre', 'decimeter', ['', 's']], ['millimetre', 'millimeter', ['', 's']],
  ['centre', 'center', ['', 's']], ['centred', 'centered', ['']], ['centring', 'centering', ['']], ['amphitheatre', 'amphitheater', ['', 's']],
  ['theatre', 'theater', ['', 's']], ['fibre', 'fiber', ['', 's']], ['fibreglass', 'fiberglass', ['']], ['litre', 'liter', ['', 's']],
  ['calibre', 'caliber', ['']], ['sombre', 'somber', ['']], ['lustre', 'luster', ['']], ['spectre', 'specter', ['']],
  ['meagre', 'meager', ['']], ['manoeuvre', 'maneuver', ['', 's']], ['manoeuvred', 'maneuvered', ['']], ['manoeuvring', 'maneuvering', ['']],
  // -our
  ['colour', 'color', ['', 's', 'ed', 'ing', 'ful', 'less', 'way', 'ways']], ['discolour', 'discolor', ['', 'ed']], ['multicoloured', 'multicolored', ['']],
  ['honour', 'honor', ['', 's', 'ed', 'able', 'ing']], ['dishonour', 'dishonor', ['']],
  ['favour', 'favor', ['', 's', 'ed', 'ing', 'able']], ['unfavourable', 'unfavorable', ['']], ['favourite', 'favorite', ['', 's']],
  ['neighbour', 'neighbor', ['', 's', 'ing', 'hood', 'hoods']], ['behaviour', 'behavior', ['', 's']],
  ['labour', 'labor', ['', 's', 'ed']], ['flavour', 'flavor', ['', 's']], ['humour', 'humor', ['']], ['rumour', 'rumor', ['', 's']],
  ['harbour', 'harbor', ['', 's']], ['armour', 'armor', ['']], ['vigour', 'vigor', ['']], ['rigour', 'rigor', ['']],
  ['endeavour', 'endeavor', ['', 's']], ['odour', 'odor', ['', 's']], ['vapour', 'vapor', ['']], ['parlour', 'parlor', ['']],
  ['glamour', 'glamor', ['']], ['valour', 'valor', ['']], ['splendour', 'splendor', ['']], ['saviour', 'savior', ['']],
  // -ence / -ogue / misc
  ['defence', 'defense', ['', 's']], ['offence', 'offense', ['', 's']], ['pretence', 'pretense', ['']], ['licence', 'license', ['', 's']],
  ['catalogue', 'catalog', ['', 's']], ['catalogued', 'cataloged', ['']], ['analogue', 'analog', ['']],
  ['programme', 'program', ['', 's']], ['grey', 'gray', ['', 's', 'er', 'est', 'ish', 'ed', 'ing', 'ness']],
  ['tyre', 'tire', ['', 's']], ['kerb', 'curb', ['', 's', 'side', 'stone', 'stones']], ['storey', 'story', ['']], ['storeys', 'stories', ['']],
  ['plough', 'plow', ['', 's', 'ed', 'ing']], ['aluminium', 'aluminum', ['']], ['mould', 'mold', ['', 's', 'y', 'ed', 'ing']],
  ['smoulder', 'smolder', ['', 's', 'ed', 'ing']], ['moult', 'molt', ['', 's', 'ed', 'ing']], ['sceptic', 'skeptic', ['', 's', 'al']],
  ['cheque', 'check', ['', 's']], ['pyjama', 'pajama', ['', 's']], ['draught', 'draft', ['', 's', 'y']], ['cosy', 'cozy', ['']],
  ['jewellery', 'jewelry', ['']], ['aeroplane', 'airplane', ['', 's']], ['gaol', 'jail', ['', 's']], ['moustache', 'mustache', ['', 's']],
  ['judgement', 'judgment', ['', 's']], ['acknowledgement', 'acknowledgment', ['', 's']], ['ageing', 'aging', ['']],
  ['enrol', 'enroll', ['', 's']], ['enrolment', 'enrollment', ['', 's']], ['fulfil', 'fulfill', ['', 's']], ['fulfilment', 'fulfillment', ['']],
  ['instalment', 'installment', ['', 's']], ['skilful', 'skillful', ['', 'ly']], ['wilful', 'willful', ['', 'ly']],
  ['practise', 'practice', ['', 's', 'd']], ['practising', 'practicing', ['']], ['anticlockwise', 'counterclockwise', ['']],
  ['learnt', 'learned', ['']], ['spelt', 'spelled', ['']], ['dreamt', 'dreamed', ['']], ['burnt', 'burned', ['']], ['spoilt', 'spoiled', ['']],
  ['leant', 'leaned', ['']], ['smelt', 'smelled', ['']], ['whilst', 'while', ['']], ['amongst', 'among', ['']],
  ['towards', 'toward', ['']], ['afterwards', 'afterward', ['']], ['upwards', 'upward', ['']], ['downwards', 'downward', ['']],
  ['outwards', 'outward', ['']], ['inwards', 'inward', ['']], ['onwards', 'onward', ['']], ['homewards', 'homeward', ['']],
  ['sidewards', 'sideward', ['']], ['skywards', 'skyward', ['']], ['northwards', 'northward', ['']], ['southwards', 'southward', ['']],
  ['eastwards', 'eastward', ['']], ['westwards', 'westward', ['']], ['seawards', 'seaward', ['']], ['inlandwards', 'inland', ['']],
  ['per cent', 'percent', ['']], ['team-mate', 'teammate', ['', 's']], ['maths', 'math', ['']], ['fortnight', 'two weeks', ['']], ['fortnightly', 'every two weeks', ['']],
  ['tarmac', 'asphalt', ['']], ['lorry', 'truck', ['']], ['lorries', 'trucks', ['']], ['motorway', 'highway', ['', 's']],
  ['car park', 'parking lot', ['', 's']], ['carpark', 'parking lot', ['', 's']], ['trainers', 'running shoes', ['']],
  ['mum', 'mom', ['', 's']], ['in hospital', 'in the hospital', ['']],
  ['at the weekend', 'on the weekend', ['']], ['at weekends', 'on weekends', ['']], ['different to', 'different from', ['']],
  ['sixth form', 'senior year', ['']], ['staff room', 'teachers\' lounge', ['']], ['staffroom', 'teachers\' lounge', ['']],
  ['holidays', 'vacation', ['']], ['petrol', 'gas', ['']], ['pavement', 'sidewalk', ['', 's']], ['railway', 'railroad', ['', 's']],
  ['level crossing', 'railroad crossing', ['', 's']], ['zebra crossing', 'crosswalk', ['', 's']], ['high street', 'main street', ['']],
  ['postcode', 'ZIP code', ['', 's']], ['full stop', 'period', ['']], ['tannoy', 'PA', ['']],
  ['year round', 'year-round', ['']],
];

/** -ise / -isation verbs: stem + ending (British) -> z. */
const ISE = ['real', 'recogn', 'organ', 'special', 'random', 'styl', 'galvan', 'apolog', 'prior', 'visual', 'final', 'custom', 'categor',
  'stabil', 'synchron', 'util', 'symbol', 'harmon', 'memor', 'penal', 'author', 'character', 'neutral', 'local', 'capital', 'critic',
  'standard', 'equal', 'personal', 'material', 'mobil', 'theor', 'sanit', 'tantal', 'jeopard', 'fertil', 'modern', 'vocal', 'scrutin',
  'sympath', 'rational', 'mesmer', 'terror', 'fantas', 'energ', 'steril', 'immun', 'hospital', 'legal', 'central', 'digit', 'summar',
  'minim', 'maxim', 'optim', 'normal', 'initial', 'serial', 'emphas', 'regular', 'general', 'agon', 'patron', 'idol', 'dramat',
  'econom', 'familiar', 'industrial', 'ideal', 'margin', 'polar', 'popular', 'quant',
  'revolution', 'satir', 'social', 'subsid', 'trivial', 'urban', 'vandal', 'victim', 'vapor', 'weather',
  'cannibal', 'colon', 'crystal', 'destabil', 'formal', 'global', 'homogen',
  'hypothes', 'interior', 'internal', 'mechan', 'metabol', 'motor', 'parallel', 'pasteur', 'philosoph', 'plagiar',
  'pressur', 'proselyt', 'psychoanal', 'rubber', 'scandal', 'signal', 'solemn', 'spiritual', 'strateg', 'temporal', 'unitis',
  'ostrac'];
const ISE_END = ['ise', 'ises', 'ised', 'ising', 'isation', 'isations', 'iser', 'isers'];
const YSE = [['analys', 'analyz'], ['paralys', 'paralyz'], ['catalys', 'catalyz']];
const LL = ['travel', 'cancel', 'level', 'label', 'model', 'funnel', 'marvel', 'signal', 'total', 'fuel', 'channel', 'tunnel', 'dial',
  'shovel', 'jewel', 'duel', 'grovel', 'pedal', 'quarrel', 'refuel', 'snorkel', 'swivel', 'tassel', 'yodel', 'counsel', 'dishevel', 'equal',
  'libel', 'pencil', 'rival', 'spiral', 'unravel', 'bevel', 'chisel', 'gravel', 'tinsel', 'squirrel', 'barrel', 'kernel', 'panel', 'cudgel'];

/** Usage that reads British: [regex, suggestion, replacement]. Without a replacement it is only listed, for a person to word. */
const ROUND_VERB = 'loops?|goes|go|going|went|runs?|ran|running|turns?|turned|turning|back|way|swings?|swung|swinging|curves?|curved|curving|bends?|bent|bending|winds?|wound|winding|laps?|lapped|circles?|circled|circling|comes?|came|coming|heads?|headed|heading|sweeps?|swept|sweeping|hooks?|hooked|wraps?|wrapped|wrapping|sits?|placed|scattered|spread|leaves|trees|hedges?|fence|trail|path|lane|loop|look|looks|looked|looking|walk|walks|walked|walking|move|moves|moved|moving|spin|spins|spun|spinning|it|them';
/** @type {[RegExp, string, string?][]} */
const USAGE = [
  [new RegExp(`\\b(?<=(?:${ROUND_VERB}) )round\\b(?! (one|two|three|four|five|six|seven|eight|nine|ten|of|robin|trip|number)\\b)`, 'i'), 'around', 'around'],
  [/(?<![Ff]irst |[Ss]econd |[Tt]hird |[Ff]inal |[Oo]pening |[Ee]arly |[Ll]ate |a |the |each |every |one |this |that |[Nn]ext |[Ll]ast |per |[0-9] |\.)\bround(?= (the|a|an|its|his|her|their|them|it|each|every|which|this|that|and|from|behind|past|in|on|its|to the (start|finish|line|other|far|back|front|left|right|east|west|north|south)|to (its|the) start)\b)(?! the (nearest|number|result|time|value|total))/i, 'around', 'around'],
  [/\ball round\b/i, 'all around', 'all around'],
  [/\b(in|into) the (team|squad)\b(?!'s|’s| colou?rs?| tents?| bus| room)/i, 'on the team'],
  [/\b(at|to|from|go to|went to|goes to|going to) university\b/i, 'college'],
  [/\bfixture (list|calendar|card)s?\b|\b(home|away|weekend|season's|next|upcoming) fixtures?\b/i, 'meet / schedule'],
  [/\b(football|rugby|cricket|hockey|playing|sports?) pitch(es)?\b/i, 'field'],
  [/\b(athletics) (track|club|stadium|meeting|meet|team|season|coach)s?\b/i, 'track (and field)'],
  [/\b(kit|kits)\b(?![-:=?(]| \?|['"])/i, 'uniform'],
  [/\b(running vest|club vest|vests?)\b/i, 'singlet'],
  [/\bautumn(s|'s)?\b/i, 'fall'],
  [/\b(grass |soft )?verges?\b/i, 'edge / shoulder'],
  [/\b(jumper|trousers|nappy|biscuits?|crisps|queue up|queued up|holidays?|motorway|dual carriageway|lay-by)\b/i, 'American word'],
  [/\bin future\b/i, 'in the future'],
  [/\b(Mr|Mrs|Ms|Dr)\b(?![.]|[a-z])(?= [A-Z])/, 'with a period (Mr., Dr.)'],
  [/\b([0-3]?[0-9])(st|nd|rd|th)? (January|February|March|April|May|June|July|August|September|October|November|December)\b/, 'Month day'],
  [/\b(revise|revising|revision) for\b/i, 'study for'],
  [/\b(full marks|top marks)\b/i, 'a perfect score'],
  [/\btick (the|a|this) (box|boxes|option)\b|\btick ?box(es)?\b/i, 'check'],
  [/\bfirst XI\b|\b1st XI\b/i, 'varsity'],
  [/\b(year|Year) (7|8|9|10|11|12|13)\b(?! (season|race|meet))/, 'grade'],
  [/\bwas (sat|stood)\b/i, 'was sitting / standing'],
  [/\bPBs?\b/, 'PR (personal record)'],
  [/\bphysios?\b/i, 'physical therapy'],
  [/\badverts?\b/i, 'ad'],
];

/** Proper names (and identifiers quoted in prose) that keep their spelling. */
const ALLOW = [
  /National Aquatic Centre/, /Licence Ouverte/, /Osage Centre/, /Centre\|CNTR/, /Kerb(s)?\b(?= Tracker)/, /Parliament Hill/, /Holyrood/, /English National/, /World Athletics/,
  /European Athletics/, /Athletics (Ireland|Kenya|Australia|Canada|Weekly|Federation of India)/, /UK Athletics/, /Scottish Athletics/,
  /Irish Athletics/, /Northern Ireland Athletics/, /Welsh Athletics/, /Royal Spanish Athletics Federation/, /Athletics Association/,
  /Athletics Club/, /Athletics Championships/, /Commonwealth Games/, /\bFirst Round\b/, /national_lidar_programme/, /LIDAR Programme/i, /Autumn(?=, )/, /Autumn Tanner/, /Favour(?=, )/,
  /Rock Centre/, /Equestrian Centre/, /Sports Centre/, /Leisure Centre/, /Visitor Centre/, /Centre(?= (Court|Parcs))/, /Grey(?= (Abbey|Street|College|Cup))/,
  /Earl Grey/, /McIntyre/, /Tyrell/, /Tyrese/, /\bLady Grey\b/, /Theatre(?= Royal)/, /Bridleway/, /\bTram(way)?\b/,
];

const S = (w) => w[0].toUpperCase() + w.slice(1);
function keepCase(src, to) {
  if (src === src.toUpperCase() && /[A-Z]{2}/.test(src)) return to.toUpperCase();
  if (src[0] === src[0].toUpperCase()) return S(to);
  return to;
}
/** British word (lower case) -> American. */
const WORDS = new Map();
for (const [b, a, ends] of SPELL) for (const e of ends) WORDS.set(b + e, a + e);
for (const st of ISE) for (const e of ISE_END) WORDS.set(st + e, st + e.replace('is', 'iz'));
for (const [b, a] of YSE) for (const e of ['e', 'es', 'ed', 'ing', 'er', 'ers']) WORDS.set(b + e, a + e);
for (const st of LL) for (const e of ['led', 'ling', 'ler', 'lers']) {
  if (/^(dial|equal|signal|total|rival|panel|pencil|spiral|kernel|barrel|squirrel)$/.test(st) && !/^(led|ling)$/.test(e)) continue;
  WORDS.set(st + e, st + e.slice(1));
}
const american = (/** @type {string} */ m) => WORDS.get(m.toLowerCase().replace(/\s+/g, ' ')) ?? m;
/**
 * The rules: one for every word with a plain American spelling (WORDS), then the usage ones.
 * @type {{ re: RegExp, to: (m: string) => string | null, hint: (m: string) => string }[]}
 */
export const RULES = [{
  re: new RegExp(`\\b(?:${[...WORDS.keys()].sort((x, y) => y.length - x.length).map((w) => w.replace(/ /g, '[ \\n]+')).join('|')})\\b`, 'gi'),
  to: (m) => keepCase(m, american(m)), hint: american,
}];
for (const [re, hint, to] of USAGE) RULES.push({ re: new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), to: (m) => (to ? keepCase(m, to) : null), hint: () => hint });
const ALLOW_RE = ALLOW.map((re) => new RegExp(re.source, re.flags + 'g'));

/**
 * The prose in a source file: [start, end] ranges of comments and string literals (js, mjs, css),
 * or the whole file outside `code` (md), or all of it (html).
 * @param {string} src @param {string} ext
 */
export function proseRanges(src, ext) {
  if (ext === 'html') return [[0, src.length]];
  if (ext === 'md') {
    const out = []; let last = 0;
    for (const m of src.matchAll(/```[\s\S]*?```|`[^`\n]*`/g)) { out.push([last, m.index]); last = m.index + m[0].length; }
    out.push([last, src.length]);
    return out;
  }
  const out = [];
  const n = src.length;
  let i = 0, prev = ''; // prev: the last significant code character, for telling a regex from division
  /** @param {string} q */
  const str = (q) => {
    const s = i; i++;
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') { i += 2; continue; }
      if (q === '`' && src[i] === '$' && src[i + 1] === '{') { out.push([s, i]); i += 2; code(1); return str2(); }
      if (q !== '`' && src[i] === '\n') break;
      i++;
    }
    out.push([s, i]); i++;
  };
  const str2 = () => { // the rest of a template after a ${...}
    const s = i;
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '$' && src[i + 1] === '{') { out.push([s, i]); i += 2; code(1); return str2(); }
      i++;
    }
    out.push([s, i]); i++;
  };
  /** @param {number} depth braces to close (0: top level) */
  const code = (depth) => {
    while (i < n) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { const s = i; while (i < n && src[i] !== '\n') i++; out.push([s, i]); continue; }
      if (c === '/' && src[i + 1] === '*') { const s = i; const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; out.push([s, i]); continue; }
      if (ext !== 'css' && c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || prev === '' || /\b(return|typeof|case|of|in|void)$/.test(src.slice(Math.max(0, i - 8), i).trimEnd()))) {
        i++; let cls = false; // a regex literal: skipped as code
        while (i < n && src[i] !== '\n') { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; else if (src[i] === '/' && !cls) break; i++; }
        i++; prev = 'r'; continue;
      }
      if (c === "'" || c === '"' || (c === '`' && ext !== 'css')) { str(c); prev = 's'; continue; }
      if (depth && c === '{') depth++;
      else if (depth && c === '}') { depth--; if (!depth) { i++; return; } }
      if (!/\s/.test(c)) prev = c;
      i++;
    }
  };
  code(0);
  return out;
}

const blank = (/** @type {string} */ m) => m.replace(/[^\n]/g, ' ');
/**
 * What of a comment or string isn't prose, blanked (same length): JSDoc types and the names after
 * them, and in markup the tag names and class, id, data and style attributes. Null for a string
 * that is a key or an id (one word in lower case: 'autumn', 'programme:', 'data-kit').
 * @param {string} t @param {string} ext @returns {string | null}
 */
function mask(t, ext) {
  if (ext !== 'js' && ext !== 'mjs' && ext !== 'css') return t;
  if (t.startsWith('//') || t.startsWith('/*')) {
    let o = t;
    for (let k = 0; k < 4; k++) o = o.replace(/\{[^{}]*\}/g, blank);
    return o.replace(/\b[\w$]+(\.[\w$]+)+\b|'[a-z][\w:-]*'|`[^`\n]*`/g, blank).replace(/(@(?:param|property|prop|typedef)\s+)(\[?[\w.$]+\]?)/g, (m, x, n) => x + blank(n));
  }
  const body = t.replace(/^['"`]|['"`]$/g, '');
  if (/^[a-z][\w:./-]*$/.test(body) || (/^[\w-]*$/.test(body) && !/^[A-Z][a-z]+$/.test(body))) return null;
  return t.replace(/\b(class|id|data-[\w-]+|style|href|src|for|name|type|role|value)=("[^"]*("|$)|'[^']*('|$)|\\?"[^"]*$)/g, blank).replace(/<\/?[a-z][\w-]*/gi, blank);
}

/** Every hit in one file's text. @param {string} src @param {string} ext */
export function hits(src, ext) {
  // the prose alone, at its own place: everything else (code, ids) blanked with \x01, which no rule matches or reads as a space
  const t = Array.from({ length: src.length }, (_, i) => (src[i] === '\n' ? '\n' : '\x01'));
  for (const [a, b] of proseRanges(src, ext)) {
    const m = mask(src.slice(a, b), ext);
    if (m !== null) for (let i = 0; i < m.length; i++) t[a + i] = m[i];
  }
  const text = t.join('');
  const allowed = [];
  for (const re of ALLOW_RE) for (const m of text.matchAll(re)) allowed.push([m.index, m.index + m[0].length]);
  const out = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const s = m.index, e = s + m[0].length;
      if (allowed.some(([x, y]) => s < y && e > x)) continue;
      out.push({ at: s, len: m[0].length, word: m[0], to: r.to(m[0]), hint: r.hint(m[0]) });
    }
  }
  return out.sort((x, y) => x.at - y.at);
}

/** The files checked, relative to the repo root. */
export function files() {
  const out = ['index.html', 'README.md', ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)];
  const walk = (d) => {
    for (const f of readdirSync(join(ROOT, d))) {
      const p = join(d, f);
      if (statSync(join(ROOT, p)).isDirectory()) walk(p);
      else if (/\.(js|mjs|css)$/.test(f) && !SKIP.some((re) => re.test(p))) out.push(p);
    }
  };
  walk('js'); walk('css');
  return out;
}

/** Check (and with fix, correct) every file: the hits left, as 'file:line: word -> suggestion'. */
export function check(fix = false) {
  const report = [];
  for (const f of files()) {
    let src = readFileSync(join(ROOT, f), 'utf8');
    const ext = f.split('.').pop() ?? '';
    let hs = hits(src, ext);
    if (fix && hs.some((h) => h.to)) {
      let outSrc = '', last = 0;
      for (const h of hs) { if (!h.to || h.at < last) continue; outSrc += src.slice(last, h.at) + h.to; last = h.at + h.len; }
      src = outSrc + src.slice(last);
      writeFileSync(join(ROOT, f), src);
      hs = hits(src, ext);
    }
    for (const h of hs) report.push(`${relative(ROOT, join(ROOT, f))}:${src.slice(0, h.at).split('\n').length}: ${h.word.replace(/\s+/g, ' ')} -> ${h.hint}`);
  }
  return report;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const report = check(process.argv.includes('--fix'));
  for (const l of report) console.log(l);
  if (report.length) { console.log(`${report.length} British spellings or usages`); process.exit(1); }
  console.log('usspell: no British spellings or usages found');
}
