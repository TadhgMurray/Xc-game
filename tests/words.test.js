// The game's words: no stock phrases, exclamation marks or dashes in what the player reads,
// and race commentary that reads like an announcer. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { raceReport } = await import('../js/ui/results.js');

// Phrases that sound like filler or a brochure, not a coach or an announcer.
const STOCK = /\bthe engine\b|\bbuild(s)? the engine\b|comes down to|toes? the line|whether you have anything left|sits and kicks|a second clear|tells the story|\bjourney\b|\bunlock|\belevate|seamless|crucial|leverage|\bdive in\b|at the end of the day|\bit's not just\b|if you can hang on|, which |for strength on the climbs/i;
// Marketing verbs and slogans (from "LLM UI smells"): say what the thing does instead.
const SELL = /\bsupercharg|\bunleash|\bempower|\bstreamlin|\beffortless|\bnext[- ]level|\bgame[- ]?changer|\brevolutioni[sz]|\bcutting[- ]edge|\bbest[- ]in[- ]class|\bskyrocket|\blevel up\b|like never before|\breimagin|\bharness(es|ing)? the\b|\bimmersive\b|\bthe ultimate\b|\btake your \w+ to\b/i;
const LABELS = /\b(Your goal|The ground|Conditions)\b/; // labels where a plain word, or nothing, does

// Every quoted string and template literal in a source file (comments skipped), roughly.
function strings(src) {
  const out = [];
  for (let i = 0, n = src.length; i < n;) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let s = ''; i++;
      while (i < n && src[i] !== c) {
        if (src[i] === '\\') { s += src[i + 1]; i += 2; continue; }
        if (c === '`' && src[i] === '$' && src[i + 1] === '{') { let d = 1; i += 2; while (i < n && d) { if (src[i] === '{') d++; else if (src[i] === '}') d--; i++; } s += '#'; continue; }
        s += src[i++];
      }
      i++; out.push(s);
      continue;
    }
    i++;
  }
  return out;
}

test('words: no stock phrases, exclamation marks or em-dashes in player-facing strings', () => {
  const bad = [];
  for (const dir of ['ui', 'game', 'sim', 'data']) {
    for (const f of readdirSync(new URL(`../js/${dir}/`, import.meta.url))) {
      if (!f.endsWith('.js')) continue;
      const src = readFileSync(new URL(`../js/${dir}/${f}`, import.meta.url), 'utf8');
      for (const s of strings(src)) {
        const t = s.replace(/<[^>]+>/g, ' ');
        if (!/[a-z]{3,} [a-z]{3,}/i.test(t)) continue; // ids, classes, selectors
        if (STOCK.test(t) || SELL.test(t) || LABELS.test(t) || /[a-z]!(\s|$)/i.test(t) || /[a-z.,] — [a-z]/i.test(t)) bad.push(`${dir}/${f}: ${t.trim().slice(0, 90)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

// Hint text under or beside a button that only says the button again ("Save" / "Save your
// changes"): a hint has to add something. Buttons and hints are paired within one template string.
const STOP = new Set('a an the your you to of and or for this that it its on in with now here'.split(' '));
const content = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));
export function echoes(label, hint) {
  const L = new Set(content(label)), H = content(hint);
  if (!L.size || !H.length) return false;
  const extra = H.filter((w) => !L.has(w) && !L.has(w.replace(/s$/, ''))).length;
  return extra < H.length && extra <= 1; // it shares the button's words and adds at most one
}
function hintPairs(src) {
  const out = [];
  for (const s of strings(src)) {
    const labels = [...s.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1].replace(/<span class="sub">[\s\S]*?<\/span>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/#/g, ' ').trim()).filter((x) => /[a-z]{3}/i.test(x));
    const hints = [...s.matchAll(/<(p|small|span|div)\b[^>]*class="[^"]*\b(muted|sub|hint|tp-why|mp-small)\b[^"]*"[^>]*>([^<]*)</g)].map((m) => m[3].trim()).filter((x) => /[a-z]{3}/i.test(x) && !x.includes('#'));
    for (const l of labels) for (const h of hints) if (echoes(l, h)) out.push([l, h]);
  }
  return out;
}

test('words: no hint text that only repeats its button', () => {
  assert.ok(echoes('Save', 'Save your changes'));
  assert.ok(echoes('Sign in', 'Sign in now'));
  assert.ok(!echoes('Quick join', 'Quick join puts you in the fullest open race, or starts one others can find.'));
  assert.ok(!echoes('Race friends', 'One screen or online'));
  assert.ok(!echoes('Add a player', 'Checking…'));
  const bad = [];
  for (const dir of ['ui']) {
    for (const f of readdirSync(new URL(`../js/${dir}/`, import.meta.url))) {
      if (!f.endsWith('.js')) continue;
      for (const [l, h] of hintPairs(readFileSync(new URL(`../js/${dir}/${f}`, import.meta.url), 'utf8'))) bad.push(`${dir}/${f}: "${l}" / "${h}"`);
    }
  }
  assert.deepEqual(bad, []);
});

// Words about how the game is built (the backend, servers, databases, the AI that works on it)
// stay out of what the player reads: say it in the player's terms.
const LEAK = /\bclaude\b|claude\.ai|\bdatabase\b|\bbackend\b|\baccount server\b|\bthe server\b|\blocalStorage\b|\brelay server\b/i;
const LEAK_PENDING = new Set(); // its "kept where everyone's phones can reach it" line is being reworded in that file's own change
test('words: no talk of servers, databases or Claude in what the player reads', () => {
  const bad = [];
  for (const f of readdirSync(new URL('../js/ui/', import.meta.url))) {
    if (!f.endsWith('.js') || LEAK_PENDING.has(f)) continue;
    for (const s of strings(readFileSync(new URL(`../js/ui/${f}`, import.meta.url), 'utf8'))) {
      const t = s.replace(/<[^>]+>/g, ' ');
      if (/[a-z]{3,} [a-z]{3,}/i.test(t) && LEAK.test(t)) bad.push(`ui/${f}: ${t.trim().slice(0, 90)}`);
    }
  }
  assert.deepEqual(bad, []);
});

// Clipped fragments: a line made only of very short sentences ("Heavy legs. Ease off.", "Open meet.
// Everyone races."), or a slogan tricolon ("more miles, more fitness, more fatigue"). Strings with
// numbers or names filled in (`#`) are left alone: their length can't be read from the source.
const words = (s) => s.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
function clipped(t) {
  const low = t.replace(/(^|[.?] )([A-Z])/g, (m, a, b) => a + b.toLowerCase()); // names keep their capitals
  if (/(\b[a-z]+) [a-z]+, \1 [a-z]+,? (and )?\1 [a-z]+/.test(low)) return true;
  if (t.includes('#')) return false;
  const sents = t.split(/(?<=[.?])\s+/).map((s) => s.trim()).filter(Boolean);
  return sents.length >= 2 && sents.every((s) => /[.?]$/.test(s) && words(s) < 5);
}

test('words: no strings of clipped fragments or slogan tricolons', () => {
  for (const t of ['Heavy legs. Ease off.', 'Open meet. Everyone races.', 'Exams week. Less sleep, more stress.', 'More miles, more fitness, more fatigue.']) assert.ok(clipped(t), t);
  for (const t of ['You\'re 4th, 15:21.', 'Bell. Kipkemoi leads with a lap to go.', 'Your legs are heavy. An easier week would help.', 'Same uniform, same team.']) assert.ok(!clipped(t), t);
  const bad = [];
  for (const dir of ['ui', 'game', 'sim', 'data']) {
    for (const f of readdirSync(new URL(`../js/${dir}/`, import.meta.url))) {
      if (!f.endsWith('.js')) continue;
      const src = readFileSync(new URL(`../js/${dir}/${f}`, import.meta.url), 'utf8');
      for (const s of strings(src)) {
        const t = s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (/[a-z]{3,} [a-z]{3,}/i.test(t) && clipped(t)) bad.push(`${dir}/${f}: ${t.slice(0, 90)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

// A commentary line with the names, places and numbers taken out, to compare its build with others.
const shape = (t) => t.replace(/\b[A-Z][\w'’.-]*(\s+(of|the|and|to)?\s*[A-Z][\w'’.-]*)*/g, 'X').replace(/\d[\d:.,]*/g, '0').replace(/\b(his|her)\b/g, 'P');

test('words: race commentary is plain, and the report names where the winner took the lead', () => {
  let leads = 0;
  for (const [id, div, seed] of [['vcp', 'hsB', 5], ['franklin', 'colW', 9], ['parliament', 'proM', 2]]) {
    const course = COURSES.find((c) => c.id === id), rng = new RNG(seed);
    const f = makeField(rng, { divKey: div, nTeams: 10 });
    const r = new Race({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor(div.startsWith('pro') ? 'pro' : div.startsWith('hs') ? 'hs' : 'college'), seed });
    r.simulateToEnd(0.25);
    // the stretches of the course aren't all called in the same sentence, and nothing but the
    // splits says the same thing the same way over and over
    const secs = r.events.filter((e) => e.type === 'section').map((e) => shape(e.text)), count = {};
    for (let i = 1; i < secs.length; i++) assert.notEqual(secs[i], secs[i - 1], `${id}: two course calls in a row built the same way`);
    for (const e of r.events) if (!['split', 'player', 'info'].includes(e.type)) count[shape(e.text)] = (count[shape(e.text)] || 0) + 1;
    for (const [s, n] of Object.entries(count)) assert.ok(n <= 3, `${id}: "${s}" ${n} times`);
    for (const e of r.events) {
      assert.ok(!/!/.test(e.text) && !/ — /.test(e.text) && !STOCK.test(e.text), `${id}: ${e.text}`);
      assert.ok(!/[()]/.test(e.text) && e.text.length <= 100, `${id}: commentary stays short, no asides: ${e.text}`);
      if (e.type === 'lead') leads++;
      if (e.type === 'lead') assert.ok(r.track.sections.some((x) => x.name === e.where), `${id}: lead call without a place: ${e.text}`);
    }
    const rep = raceReport(r).join(' ');
    assert.ok(!/decisive move|nobody got close enough/.test(rep), rep);
  }
  assert.ok(leads > 0, 'some lead changes were called');
});

test('words: heavy legs name the sessions with an article only where it takes one, and a school line reads as a list', async () => {
  const W = await import('../js/game/workouts.js');
  const { seasonSuccess } = await import('../js/game/schools.js');
  const say = (a, b) => W.DECISIONS.heavy.text(/** @type {any} */ (null), /** @type {any} */ ({ days: [0, { s: a }, 0, { s: b }] }));
  assert.equal(say('tempo', 'cruise'), 'Coach asks how your legs are. They\'re heavy, with a tempo run on Tuesday and cruise intervals on Thursday.');
  assert.match(say('racepace', 'hills'), /with race-pace reps on Tuesday and hill repeats on Thursday/);
  const why = (team) => seasonSuccess({ team, conf: null, best: null }).why[0];
  assert.equal(why(1), 'the team title at the NCAA Championships');
  assert.equal(why(3), '3rd as a team at the NCAA Championships');
  assert.equal(why(20), 'a team place at the NCAA Championships');
});

test('two at one screen: the results name each, and call neither "you"', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../js/ui/results.js', import.meta.url), 'utf8');
  const names = /const named = \(race, P, t\) => (.*);/.exec(src)?.[1] ?? '';
  const f = new Function('shared', 'shortName', 'race', 'P', 't', `return ${names}`);
  const say = (two, t) => f(() => two, () => 'J. Reyes', {}, { ath: {} }, t);
  assert.equal(say(true, 'You fell at the start. You ran 13:31.0 for 2nd. You passed 2 late.'), 'J. Reyes fell at the start. They ran 13:31.0 for 2nd. They passed 2 late.');
  assert.equal(say(true, 'The jumps cost you 4.0 s.'), 'The jumps cost J. Reyes 4.0 s.');
  assert.equal(say(false, 'You ran 13:31.0 for 2nd.'), 'You ran 13:31.0 for 2nd.');
});

test("coach: the notebook's row doesn't repeat what the week's report just said", async () => {
  const { newNote } = await import('../js/ui/manager.js');
  const notes = [{ text: 'Enzo Gordon has a sore shin.' }, { text: 'Jason Yap is hurt (shin), out 1 week.' }, { text: 'The team did its long run together.' }];
  const rep = (...t) => ({ title: 'Week done', lines: t.map((x) => ({ t: x, k: 'bad' })) });
  assert.equal(newNote(notes, undefined), notes[0].text);
  assert.equal(newNote(notes, rep('Enzo Gordon has a sore shin.')), notes[1].text);
  assert.equal(newNote(notes, rep('Sore: E. Gordon (shin), W. Wilder (hip).', 'Jason Yap is hurt, out 1 week.')), notes[2].text);
  assert.equal(newNote(notes.slice(0, 1), rep('Enzo Gordon has a sore shin.')), '');
});
