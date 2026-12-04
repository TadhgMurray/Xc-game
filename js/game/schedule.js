import { courseById } from '../data/courses.js';
import { CONFERENCES, programById } from './programs.js';

// Season calendars for each level. Meets reference real venues; meet names are generic.

export const REGIONS = {
  Northeast: { label: 'Northeast', courses: ['vcp', 'franklin', 'holmdel'], invite: 'franklin', big: 'vcp', conf: 'franklin', state: 'holmdel', regional: 'vcp' },
  West: { label: 'West', courses: ['mtsac', 'balboa'], invite: 'balboa', big: 'mtsac', conf: 'balboa', state: 'mtsac', regional: 'mtsac' },
  Northwest: { label: 'Northwest', courses: ['glendoveer'], invite: 'glendoveer', big: 'mtsac', conf: 'glendoveer', state: 'glendoveer', regional: 'glendoveer' },
  Midwest: { label: 'Midwest', courses: ['zimmer', 'lavern'], invite: 'zimmer', big: 'lavern', conf: 'zimmer', state: 'lavern', regional: 'zimmer' },
};
const COLLEGE_HOME = { Northeast: 'vcp', West: 'balboa', Northwest: 'glendoveer', Midwest: 'zimmer', South: 'holmdel' };

const BIG_NAME = { vcp: 'Van Cortlandt Invitational', mtsac: 'Mt. SAC Invitational', lavern: 'Terre Haute Invitational', franklin: 'Franklin Park Classic' };

export function seasonSchedule(tier, region, season = 1, { teamMode = false } = {}) {
  const T = (week) => ({ week, type: 'train' });
  const M = (week, meet) => ({ week, type: 'meet', meet });
  if (tier === 'hs') {
    const R = REGIONS[region] || REGIONS.Northeast;
    return [
      T(1),
      M(2, { key: 'dual', name: 'Season opener', course: R.invite, nTeams: 3, lvl: 0 }),
      T(3),
      M(4, { key: 'invite', name: `${courseName(R.invite)} Invitational`, course: R.invite, nTeams: 12, lvl: 1 }),
      T(5),
      M(6, { key: 'big', name: BIG_NAME[R.big] || 'Invitational', course: R.big, nTeams: 22, lvl: 5, big: true }),
      T(7),
      M(8, { key: 'conf', name: 'Conference championship', course: R.conf, nTeams: 8, lvl: 0, champ: 'Conference' }),
      M(9, { key: 'state', name: 'State championship', course: R.state, nTeams: 22, lvl: 5, champ: 'State', qualify: { indiv: 30, teams: 4 } }),
      M(10, { key: 'regional', name: `${R.label} regional`, course: R.regional, nTeams: 20, lvl: 9, champ: 'Regional', needs: 'state', qualify: { indiv: 8, teams: 2 } }),
      T(11),
      M(12, { key: 'nationals', name: 'National championship', course: teamMode ? 'glendoveer' : 'balboa', nTeams: teamMode ? 22 : 16, lvl: 15, champ: 'National', needs: 'regional' }),
    ];
  }
  if (tier === 'college') {
    const home = COLLEGE_HOME[region] || 'franklin';
    return [
      T(1),
      M(2, { key: 'dual', name: 'Season opener', course: home, nTeams: 4, lvl: 0 }),
      T(3),
      M(4, { key: 'invite', name: 'Zimmer Invitational', course: 'zimmer', nTeams: 22, lvl: 4, big: true }),
      T(5),
      M(6, { key: 'prenats', name: 'Pre-Nationals', course: 'lavern', nTeams: 24, lvl: 5, big: true }),
      T(7),
      M(8, { key: 'conf', name: 'Conference championship', course: home, nTeams: 10, lvl: 2, champ: 'Conference' }),
      T(9),
      M(10, { key: 'regional', name: `${region} regional`, course: home, nTeams: 24, lvl: 4, champ: 'Regional', qualify: { indiv: 25, teams: 2 } }),
      T(11),
      M(12, { key: 'nationals', name: 'NCAA Championships', course: 'lavern', nTeams: 24, lvl: 7, champ: 'NCAA', needs: 'regional', champDist: true }),
    ];
  }
  const worlds = season % 2 ? 'bathurst' : 'moesgaard';
  return [
    T(1),
    M(2, { key: 'cinque', name: 'Cinque Mulini', course: 'cinque', nTeams: 9, lvl: 0 }),
    T(3),
    M(4, { key: 'edinburgh', name: 'Great Edinburgh XC', course: 'holyrood', nTeams: 9, lvl: 1 }),
    T(5),
    M(6, { key: 'trials', name: 'National trials', course: 'franklin', nTeams: 4, lvl: -2, clubs: true, champ: 'National', qualify: { indiv: 6 } }),
    T(7),
    M(8, { key: 'parliament', name: 'Parliament Hill National', course: 'parliament', nTeams: 8, lvl: -1 }),
    T(9),
    M(10, { key: 'worlds', name: 'World Championships', course: worlds, nTeams: 14, lvl: 3, champ: 'World', needs: 'trials' }),
  ];
}

function courseName(id) { return courseById(id).name; }

// --- career college seasons ----------------------------------------------------
// A college runner's calendar: a home opener, a regional invitational, the two big
// midseason meets (Madison and the pre-nationals at Terre Haute), then conference,
// regionals and the national championship. Meet names are invented.
const EARLY = {
  Northeast: { course: 'vcp', name: 'Bronx Collegiate Invitational' },
  West: { course: 'mtsac', name: 'Walnut Hills College Challenge' },
  Northwest: { course: 'glendoveer', name: 'Rose City Invitational' },
  Midwest: { course: 'lavern', name: 'Wabash Valley Opener' },
  South: { course: 'holmdel', name: 'Blue Hills Invitational' },
};
export const DRIFT = 0.15; // field level gained per week of a college season
const REGIONAL_COURSE = { Northeast: 'franklin', West: 'balboa', Northwest: 'glendoveer', Midwest: 'zimmer', South: 'holmdel' };

export function collegeCareerSchedule(prog, season) {
  const T = (week) => ({ week, type: 'train' });
  const M = (week, meet) => ({ week, type: 'meet', meet });
  const conf = CONFERENCES[prog.conf];
  const members = conf.members.map((s) => programById('c' + s)).filter(Boolean);
  const host = members[season % members.length];
  const early = EARLY[prog.region] || EARLY.Northeast;
  // teams get fitter through the autumn, as yours does: fields are a little stronger every week
  const L = (week, x) => +(x + (week - 1) * DRIFT).toFixed(2);
  return [
    T(1),
    M(2, { key: 'opener', name: `${prog.name} Opener`, course: prog.home, nTeams: 5, lvl: L(2, -1), open: true, pool: 'region', region: prog.region }),
    T(3),
    M(4, { key: 'early', name: early.name, course: early.course, nTeams: 14, lvl: L(4, 0), open: true, pool: 'region', region: prog.region }),
    T(5),
    M(6, { key: 'invite', name: 'Four Lakes Invitational', course: 'zimmer', nTeams: 22, lvl: L(6, 2), big: true }),
    T(7),
    M(8, { key: 'prenats', name: 'Terre Haute Pre-Nationals', course: 'lavern', nTeams: 20, lvl: L(8, 2), big: true }),
    T(9),
    M(10, { key: 'conf', name: `${conf.short} Championship`, course: host.home, nTeams: members.length, lvl: L(10, 0.5), champ: 'Conference', pool: 'conf', host: host.name }),
    T(11),
    M(12, { key: 'regional', name: `${prog.region} Regional`, course: REGIONAL_COURSE[prog.region] || 'franklin', nTeams: 14, lvl: L(12, 1), champ: 'Regional', pool: 'region', region: prog.region, champDist: true, qualify: { indiv: 4, teams: 2, atLarge: 10 } }),
    T(13),
    M(14, { key: 'nationals', name: 'NCAA Championships', course: 'lavern', nTeams: 16, lvl: L(14, 2), champ: 'NCAA', needs: 'regional', champDist: true, pool: 'best' }),
  ];
}
