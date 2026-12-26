// A race for the last places on the team: once a season, before the conference meet, when you're near the line in college.
// Five are safe. Everyone near the line races 5K at home for the other two places, or the coach picks as he always does.
import { RNG, ordinal } from '../util.js';
import { dayFormRoll, fullName } from '../sim/athlete.js';
import { Race } from '../sim/race.js';
import { courseFor, raceDistance } from '../data/courses.js';
import { freshness } from './training.js';
import * as K from './career.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Athlete} Athlete */
/**
 * How the season's trial went (in the save as c.trial), and the seven it left.
 * @typedef {{ s: number, how: 'run' | 'sim' | 'coach', seven: string[] | null, place?: number, of?: number, made?: boolean }} Trial
 * @typedef {{ meet: string, safe: Athlete[], field: Athlete[], spot: number }} Offer spot: yours on the depth chart as it stands
 */
export const SAFE = 5, PLACES = 2;
/** how many race for them, and what it takes out of the legs of everyone who does */
const FIELD = 9, TIRED = 0.15;
/** how close to the last place you must be on paper, either way (half of the depth chart is the last few races, so a runner
 * 8th on it may be one who'd be 2nd home: that's no race) */
const CLOSE = 0.0175;
/** what a runner is good for today, over a flat 5K @param {Athlete} a */
const paper = (a) => K.flat5k(a) * (1 - freshness(a));

/** Is there a trial this week? The last training week before the conference meet, once a season, for someone the coach isn't sure of who has a real chance. @param {Career} c @returns {Offer | null} */
export function trialNow(c) {
  if (c.tier !== 'college' || c.part === 'track' || c.mp || c.phase || c.redshirt || c.trial?.s === c.season) return null;
  const e = c.sched[c.wi], n = c.sched[c.wi + 1];
  if (e?.type !== 'train' || n?.type !== 'meet' || n.meet.key !== 'conf' || c.ath.injury > 0 || c.ath.body.mode === 'rest') return null;
  const chart = K.depthChart(c), spot = chart.findIndex((x) => x.me) + 1;
  if (spot <= SAFE || spot > SAFE + FIELD) return null;
  const others = chart.filter((x) => !x.me).map((x) => x.ath), field = others.slice(SAFE, SAFE + FIELD - 1);
  const last = field.map(paper).sort((x, y) => x - y).at(PLACES - 1);
  if (!last || Math.abs(last / paper(c.ath) - 1) > CLOSE) return null;
  return { meet: `the ${n.meet.name}`, safe: others.slice(0, SAFE), field: [c.ath, ...field], spot };
}

/** The trial, ready to run: your teammates, on the home course. @param {Career} c @param {Offer} o */
export function buildTrial(c, o) {
  const prog = K.program(c), course = courseFor(prog?.home ?? 'vcp'), divKey = K.divFor(c.tier, c.sex), rng = new RNG(c.seed + c.season * 613 + 5);
  return new Race({ course, divKey, distance: raceDistance(course, 'hsB'), teams: { [c.team.id]: c.team }, playerIds: [c.ath.id], meetName: 'Time trial', seed: rng.int(1, 1e9),
    entrants: o.field.map((ath) => ({ ath, teamId: c.team.id, freshness: freshness(ath), dayForm: dayFormRoll(rng, ath) + ((ath.morale ?? 0.6) - 0.6) * 0.01 })) });
}
/**
 * The trial is run: the first two home are in, with the five who were safe, for the rest of the championships.
 * @param {Career} c @param {Offer} o @param {{ results: () => { r: { ath: Athlete, place: number } }[] }} race @param {'run' | 'sim'} how @returns {import('./career.js').Line}
 */
export function recordTrial(c, o, race, how) {
  const ids = race.results().map((x) => x.r.ath), place = ids.findIndex((a) => a.id === c.ath.id) + 1, made = place > 0 && place <= PLACES;
  c.trial = { s: c.season, how, seven: [...o.safe, ...ids.slice(0, PLACES)].map((a) => a.id), place, of: ids.length, made };
  for (const a of o.field) a.fatigue = Math.min(1.6, a.fatigue + TIRED);
  const next = ids[made ? PLACES : PLACES - 1];
  let t = `${ordinal(place)} of ${ids.length}. You're in the seven for ${o.meet}. ${fullName(next)} was the first one out.`;
  if (!made) t = `${ordinal(place)} of ${ids.length}. ${fullName(next)} took the last place. You're out for ${o.meet}.`;
  K.note(c, `Time trial: ${t}`, made ? 'good' : 'bad');
  K.saveCareer(c);
  return { t, k: made ? 'good' : 'bad' };
}
/** No trial: the coach's own order stands. @param {Career} c */
export function coachPicks(c) { c.trial = { s: c.season, how: 'coach', seven: null }; K.saveCareer(c); }
