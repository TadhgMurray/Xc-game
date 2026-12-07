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
        if (STOCK.test(t) || LABELS.test(t) || /[a-z]!(\s|$)/i.test(t) || /[a-z.,] — [a-z]/i.test(t)) bad.push(`${dir}/${f}: ${t.trim().slice(0, 90)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('words: race commentary is plain, and the report names where the winner took the lead', () => {
  let leads = 0;
  for (const [id, div, seed] of [['vcp', 'hsB', 5], ['franklin', 'colW', 9], ['parliament', 'proM', 2]]) {
    const course = COURSES.find((c) => c.id === id), rng = new RNG(seed);
    const f = makeField(rng, { divKey: div, nTeams: 10 });
    const r = new Race({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor(div.startsWith('pro') ? 'pro' : div.startsWith('hs') ? 'hs' : 'college'), seed });
    r.simulateToEnd(0.25);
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
