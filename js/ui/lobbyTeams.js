// The online lobby's teams: the host makes them (a name, two colors and a pattern, from a
// ready-made uniform or their own), everyone picks one, and the host can move people between
// them. With no teams made, runners in the same uniform race as one team, as before.
// (The teams travel in the race's settings, js/net/protocol.js; the race is built from them
// in quickMulti.js.)

import { esc } from '../util.js';
import { MAX_TEAMS, KIT_STYLES, cleanName } from '../net/protocol.js';
import { teamPresets, newTeamId } from '../game/multi.js';

/** @typedef {import('../net/protocol.js').Team} Team */
/** @typedef {import('../net/protocol.js').Setup} Setup */
/** @typedef {import('../sim/types.js').Tier} Tier */

const STYLE_NAMES = { plain: 'Plain', sash: 'Sash', band: 'Band', stripe: 'Stripe', yoke: 'Yoke', hoops: 'Hoops' };
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
/** @param {number} n */
export const numWord = (n) => WORDS[n] ?? String(n);

/** a team's colors as a small square @param {Team} t */
export const teamDot = (t) => `<i class="kit-dot" style="--k1:${t.c[0]};--k2:${t.c[1]}"></i>`;
/** @param {Setup} s */
export const teamsOf = (s) => s.teams ?? [];

/**
 * The host's part of the race settings: teams by uniform or made by the host, the teams, and
 * on the country whether short teams are filled with computer runners.
 * @param {Setup} s @param {Tier} tier
 */
export function teamsBlock(s, tier) {
  const teams = teamsOf(s), trk = s.kind === 'track', people = s.field === 'people';
  const seg = (/** @type {string} */ k, /** @type {[string, string][]} */ opts, /** @type {string} */ on) => `<div class="seg" data-s="${k}">${opts.map(([v, l]) => `<button data-v="${v}" class="${v === on ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let body = '<p class="muted mp-small">Runners in the same uniform race as one team.</p>';
  if (teams.length) {
    const used = new Set(teams.map((t) => t.c.join()));
    const presets = teamPresets(tier).filter((p) => !used.has(p.c.join()));
    const add = teams.length < MAX_TEAMS ? `<div class="mp-tadd"><span class="label">Add a team</span><div class="kits">${presets.map((p) => `<button class="kit" data-tadd="${p.k}" title="${esc(p.name)}" aria-label="Add ${esc(p.name)}" style="--k1:${p.c[0]};--k2:${p.c[1]}"></button>`).join('')}<button class="btn small" data-tadd="custom">Your own</button></div></div>` : `<p class="muted mp-small">${numWord(MAX_TEAMS)} teams at most.</p>`;
    body = `<div class="mp-teams">${teams.map((t) => teamRow(t, teams.length > 1)).join('')}</div>${add}
      <p class="muted mp-small">Everyone picks a team in the lobby. You can move people with the team box by their name.</p>`;
  }
  let short = '';
  if (!trk && people) short = '<p class="muted mp-small">No computer runners, so short teams score on what they have: as many score as the smallest team of two or more has.</p>';
  else if (!trk) {
    short = `<div><span class="label">Short teams</span>${seg('fill', [['1', 'Fill with computer runners'], ['0', 'Score what each has']], s.fill === false ? '0' : '1')}
      <p class="muted mp-small">${s.fill === false ? 'Teams race as they are. As many score as the smallest team of two or more has, and the results say so.' : 'A team with fewer than seven people is made up to seven with runners near your level.'}</p></div>`;
  } else if (teams.length) short = '<p class="muted mp-small">On the track, teams get points for the first eight places (10, 8, 6, 5, 4, 3, 2, 1).</p>';
  return `<div><span class="label">Teams</span>${seg('teams', [['kit', 'By uniform'], ['set', 'Make teams']], teams.length ? 'set' : 'kit')}${body}</div>${short}`;
}
/** @param {Team} t @param {boolean} canGo */
function teamRow(t, canGo) {
  const id = esc(t.id);
  return `<div class="mp-trow" data-tid="${id}">
    <span class="mp-tkit" style="--k1:${t.c[0]};--k2:${t.c[1]}"></span>
    <input type="text" class="mp-tname" data-tname="${id}" value="${esc(t.name)}" maxlength="24" autocomplete="off" aria-label="Team name">
    <label class="mp-tcol" title="Main color"><input type="color" data-tc="0" data-tid="${id}" value="${t.c[0]}" aria-label="${esc(t.name)} main color"></label>
    <label class="mp-tcol" title="Second color"><input type="color" data-tc="1" data-tid="${id}" value="${t.c[1]}" aria-label="${esc(t.name)} second color"></label>
    <select data-tst="${id}" aria-label="${esc(t.name)} singlet">${KIT_STYLES.map((k) => `<option value="${k}" ${k === t.st ? 'selected' : ''}>${STYLE_NAMES[k]}</option>`).join('')}</select>
    ${canGo ? `<button class="mp-kick" data-tdel="${id}" title="Remove ${esc(t.name)}" aria-label="Remove ${esc(t.name)}">✕</button>` : ''}
  </div>`;
}

/**
 * The settings after a change to the teams.
 * @param {Setup} s @param {Tier} tier
 * @param {{ k: 'mode', on: boolean } | { k: 'add', preset: string } | { k: 'del', id: string } | { k: 'name', id: string, name: string }
 *   | { k: 'color', id: string, i: number, c: string } | { k: 'style', id: string, st: string } | { k: 'fill', on: boolean }} a
 * @returns {Setup}
 */
export function editTeams(s, tier, a) {
  const teams = teamsOf(s).map((t) => ({ ...t, c: /** @type {[string, string]} */ ([...t.c]) }));
  const P = teamPresets(tier), out = { ...s };
  /** @param {Team[]} list */
  const put = (list) => { if (list.length) out.teams = list; else delete out.teams; return out; };
  const one = (/** @type {string} */ id) => teams.find((t) => t.id === id);
  switch (a.k) {
    case 'mode':
      if (!a.on) return put([]);
      return teams.length ? out : put(P.slice(0, 2).map((p, i) => ({ id: 't' + (i + 1), name: p.name, c: p.c, st: p.st })));
    case 'fill': if (a.on) delete out.fill; else out.fill = false; return out;
    case 'add': {
      if (teams.length >= 8) return out;
      const p = P.find((x) => x.k === a.preset);
      const id = newTeamId(teams);
      const t = p ? { id, name: p.name, c: p.c, st: p.st } : { id, name: `Team ${teams.length + 1}`, c: /** @type {[string, string]} */ (['#2a9d8f', '#ffffff']), st: /** @type {const} */ ('plain') };
      return put([...teams, t]);
    }
    case 'del': return put(teams.length > 1 ? teams.filter((t) => t.id !== a.id) : teams);
    case 'name': { const t = one(a.id); if (t) t.name = cleanName(a.name, t.name); return put(teams); }
    case 'color': { const t = one(a.id); if (t && /^#[0-9a-f]{6}$/i.test(a.c)) t.c[a.i ? 1 : 0] = a.c.toLowerCase(); return put(teams); }
    case 'style': { const t = one(a.id), st = KIT_STYLES.find((k) => k === a.st); if (t && st) t.st = st; return put(teams); }
  }
  return out;
}

/** a player's own team choice @param {Team[]} teams @param {string | undefined} tm @param {boolean} locked */
export const teamPicker = (teams, tm, locked) => (teams.length ? `<div class="mp-myteam${locked ? ' locked' : ''}"><span class="label">Your team</span><div class="mp-tpick">${teams.map((t) => `<button class="chip ${t.id === tm ? 'on' : ''}" data-team="${esc(t.id)}"${locked ? ' disabled' : ''}>${teamDot(t)}${esc(t.name)}</button>`).join('')}</div></div>` : '');

/** the teams, as the guests see the settings @param {Setup} s */
export function teamsFact(s) {
  const n = teamsOf(s).length, trk = s.kind === 'track';
  if (!n) return 'By uniform';
  let short = '';
  if (!trk) short = s.field === 'people' || s.fill === false ? ', short teams as they are' : ', filled to seven';
  return `${numWord(n).replace(/^./, (c) => c.toUpperCase())} ${n === 1 ? 'team' : 'teams'}${short}`;
}

/**
 * The runners list grouped by team: a heading for each team (with how many are on it), its
 * people under it. `row` draws one player. With no teams, the list as it was.
 * @template {{ pid: string, tm?: string }} P
 * @param {P[]} list @param {Team[]} teams @param {(p: P) => string} row
 */
export function groupByTeam(list, teams, row) {
  if (!teams.length) return list.map(row).join('');
  return teams.map((t) => {
    const on = list.filter((p) => (teams.some((x) => x.id === p.tm) ? p.tm : teams[0].id) === t.id);
    return `<li class="mp-thead">${teamDot(t)}<b>${esc(t.name)}</b><small>${on.length}</small></li>${on.map(row).join('')}`;
  }).join('');
}
/** the host's box for moving a player to another team @param {{ pid: string, name: string, tm?: string }} p @param {Team[]} teams */
export const moveBox = (p, teams) => `<select class="mp-move" data-move="${esc(p.pid)}" aria-label="${esc(p.name)}'s team">${teams.map((t) => `<option value="${esc(t.id)}" ${t.id === p.tm ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;
