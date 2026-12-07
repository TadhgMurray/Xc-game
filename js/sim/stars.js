// Real runners in senior fields (js/data/stars.js): which of them a team brings to a race,
// and the athlete each one is. A star is the same runner every time (same id, ratings and
// look), and whether one races is decided from the field itself, so a seeded field is the
// same field every time.

import { RNG, clamp, hashStr } from '../util.js';
import { STARS, STAR_KINDS } from '../data/stars.js';
import { PRO_CLUBS } from '../data/names.js';
import { evMetres, isSteeple } from '../data/events.js';
import { randomLook } from './athlete.js';

const KEYS = ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con'];
const DARK = ['#6b4029', '#4a2c1d', '#5a3624', '#7a4a30'];
const MEDIUM = ['#d19a6e', '#b57a50', '#8d5a3b'];
const LIGHT = ['#f1c9a5', '#e5b48f', '#f6d7bd', '#d19a6e'];
const SKIN = { d: DARK, m: MEDIUM };

const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
export const starId = (first, last) => 's-' + slug(first + ' ' + last);

// A US runner races for one of the pro clubs, the same one every time.
export const starClub = (first, last) => 'p' + PRO_CLUBS[hashStr(starId(first, last)) % PRO_CLUBS.length][1];

// Whether a runner of this kind races this event (null: cross country or the roads).
export function starFits(kind, ev) {
  if (ev == null) return kind === 'xc' || kind === 'long' || kind === 'road';
  if (isSteeple(ev)) return kind === 'steeple';
  const m = evMetres(ev);
  if (m <= 1000) return kind === '800';
  if (m <= 1700) return kind === '800' || kind === 'mid';
  if (m <= 5000) return kind === 'mid' || kind === 'long' || (m > 3300 && kind === 'xc');
  return kind === 'long' || kind === 'xc' || kind === 'road';
}

// The stars who could run for this team: a national team (id 'n' + nation) or a US club.
export function starsFor(team, sex, ev = null) {
  return STARS.filter(([f, l, nation, s, , kind]) => s === sex && starFits(kind, ev)
    && (team.id === 'n' + nation || (nation === 'USA' && team.id === starClub(f, l))));
}

export function makeStar([first, last, nation, sex, level, kind, past = 0, skin = null]) {
  const id = starId(first, last), h = hashStr(id);
  const rng = new RNG(h);
  const off = STAR_KINDS[kind];
  const a = Object.fromEntries(KEYS.map((k, i) => [k, clamp(Math.round(level + off[i]), 20, 99)]));
  const look = randomLook(rng, sex, nation);
  const pal = SKIN[skin] || (['KEN', 'ETH', 'UGA', 'ERI'].includes(nation) ? null : LIGHT);
  if (pal) look.skin = pal[h % pal.length];
  if (pal === DARK) look.hair = '#151515';
  return {
    id, first, last, sex, nation, age: 24 + (h % 9),
    a, pot: clamp(level + 2, 20, 99),
    tactic: kind === '800' || kind === 'mid' ? 'kick' : kind === 'road' ? 'even' : h % 3 ? 'pack' : 'front',
    look, fitness: 0.5, fatigue: 0.2, injury: 0,
    star: kind, ...(past ? { past: 1 } : {}), ...(kind === 'steeple' ? { hrd: 86 } : {}),
  };
}

// Stars to put in a team's generated squad: up to `max` of those who could run, each racing
// on the day with a chance (less for a runner from an earlier era). `seed` comes from the
// field, so the same field gets the same stars. Skips anyone already in `book`.
export function pickStars(team, sex, ev, max, seed, book = null) {
  const rng = new RNG(seed);
  const out = [];
  for (const s of rng.shuffle(starsFor(team, sex, ev))) {
    if (out.length >= max) break;
    if (book?.has(s[0], s[1])) continue;
    if (rng.chance(s[6] ? 0.12 : 0.35)) out.push(makeStar(s));
  }
  return out;
}
