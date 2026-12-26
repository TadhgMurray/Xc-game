// High school regions. The game follows the Nike Cross Regionals (NXR) map, New York aside: eight
// regions, each its own states, as MileSplit's NXR qualifier hub lists them (California is a region
// of its own; for New York, a region of its own too, see LATE_STATES). Older saves used four
// regions, with one 'West' for California, Arizona and Nevada: those become California or the
// Southwest by the school (hsRegion, migrateHsSchool).

import { HS_TEAMS } from '../data/names.js';

/** The eight high school regions, west to east. */
export const HS_REGIONS = ['Northwest', 'California', 'Southwest', 'Heartland', 'Midwest', 'South', 'Southeast',
  'Northeast'];

/** Each region's states: [postal code, name]. @type {Record<string, [string, string][]>} */
export const REGION_STATES = {
  Northwest: [['OR', 'Oregon'], ['WA', 'Washington'], ['ID', 'Idaho'], ['MT', 'Montana'], ['WY', 'Wyoming'],
    ['AK', 'Alaska'], ['HI', 'Hawaii']],
  California: [['CA', 'California']],
  Southwest: [['AZ', 'Arizona'], ['CO', 'Colorado'], ['NM', 'New Mexico'], ['NV', 'Nevada'], ['UT', 'Utah']],
  Heartland: [['IA', 'Iowa'], ['MN', 'Minnesota'], ['WI', 'Wisconsin'], ['KS', 'Kansas'], ['NE', 'Nebraska'],
    ['SD', 'South Dakota'], ['ND', 'North Dakota']],
  Midwest: [['IL', 'Illinois'], ['IN', 'Indiana'], ['MI', 'Michigan'], ['OH', 'Ohio'], ['MO', 'Missouri']],
  South: [['TX', 'Texas'], ['OK', 'Oklahoma'], ['AR', 'Arkansas'], ['LA', 'Louisiana'], ['MS', 'Mississippi']],
  Southeast: [['NC', 'North Carolina'], ['VA', 'Virginia'], ['GA', 'Georgia'], ['FL', 'Florida'], ['TN', 'Tennessee'],
    ['KY', 'Kentucky'], ['SC', 'South Carolina'], ['AL', 'Alabama'], ['MD', 'Maryland'], ['WV', 'West Virginia'],
    ['DE', 'Delaware'], ['DC', 'District of Columbia']],
  Northeast: [['PA', 'Pennsylvania'], ['NJ', 'New Jersey'], ['MA', 'Massachusetts'], ['CT', 'Connecticut'],
    ['NH', 'New Hampshire'], ['ME', 'Maine'], ['RI', 'Rhode Island'], ['VT', 'Vermont']],
};

/** New York, a Nike region of its own, joined the game late, for runner careers: in the Northeast, but not one of the states its coaching
 * seasons are made from (a saved league has its schools and the size of its fields from those). @type {Record<string, [string, string][]>} */
export const LATE_STATES = { Northeast: [['NY', 'New York']] };

/** A line for the region: its states by name. @param {string} region */
export const statesLine = (region) => (REGION_STATES[region] ?? []).map(([, n]) => n).join(', ');

// The old West's schools, in their old order (a saved team career keeps a school as an index).
const OLD_WEST = ['Mesa Verde', 'Canyon Crest', 'Sierra Vista', 'Arroyo Seco', 'Pacific Heights', 'Golden Valley',
  'San Gabriel Catholic', 'Coyote Hills', 'Del Mar Ridge', 'Redlands Grove', 'Ventana', 'Laguna Pines', 'Sunridge',
  'Desert Springs', 'Oak Canyon', 'Juniper Flats', 'Copper Basin', 'Santa Lucia', 'Bluff Point', 'Seaview'];
const TEAMS = /** @type {Record<string, string[][]>} */ (/** @type {unknown} */ (HS_TEAMS));

/**
 * A high school region as this version knows it: one of the eight, an old 'West' moved to California or
 * the Southwest by its school (California when the school isn't known), or null if it isn't a region.
 * @param {unknown} region @param {string | null} [school] the school's name
 * @returns {string | null}
 */
export function hsRegion(region, school = null) {
  if (typeof region !== 'string') return null;
  if (HS_REGIONS.includes(region)) return region;
  if (region !== 'West') return null;
  return school && TEAMS.Southwest.some((t) => t[0] === school) ? 'Southwest' : 'California';
}

/**
 * A school saved as a region and an index into that region's list: where it is now.
 * @param {string} region @param {number} idx @returns {{ region: string, idx: number } | null}
 */
export function migrateHsSchool(region, idx) {
  if (HS_REGIONS.includes(region)) return { region, idx };
  if (region !== 'West') return null;
  const name = OLD_WEST[idx] ?? OLD_WEST[0];
  const to = /** @type {string} */ (hsRegion('West', name));
  return { region: to, idx: Math.max(0, TEAMS[to].findIndex((t) => t[0] === name)) };
}
