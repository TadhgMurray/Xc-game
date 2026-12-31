// Where a course or a school is, as far as the game says: an American state, or another country. Each with about where its people live, for
// how far a trip is (game/meetBook.js). A made course's place is its number in this list (game/ownCode.js): only ever added to at the end.

/** code, name, latitude, longitude @type {[string, string, number, number][]} */
export const PLACES = [
  ['AL', 'Alabama', 33, -86.8], ['AK', 'Alaska', 61.2, -149.9], ['AZ', 'Arizona', 33.4, -112], ['AR', 'Arkansas', 35, -92.5], ['CA', 'California', 35.5, -119.4], ['CO', 'Colorado', 39.5, -105.2],
  ['CT', 'Connecticut', 41.5, -72.9], ['DE', 'Delaware', 39.4, -75.6], ['DC', 'District of Columbia', 38.9, -77], ['FL', 'Florida', 28.3, -81.7], ['GA', 'Georgia', 33.4, -83.9], ['HI', 'Hawaii', 21.3, -157.8],
  ['ID', 'Idaho', 44, -115.3], ['IL', 'Illinois', 41.3, -88.4], ['IN', 'Indiana', 40.1, -86.3], ['IA', 'Iowa', 41.9, -93], ['KS', 'Kansas', 38.5, -96.5], ['KY', 'Kentucky', 37.8, -85.3],
  ['LA', 'Louisiana', 30.7, -91.4], ['ME', 'Maine', 44.3, -69.7], ['MD', 'Maryland', 39.1, -76.8], ['MA', 'Massachusetts', 42.3, -71.4], ['MI', 'Michigan', 42.9, -84.2], ['MN', 'Minnesota', 45.2, -93.6],
  ['MS', 'Mississippi', 32.6, -89.6], ['MO', 'Missouri', 38.4, -92.2], ['MT', 'Montana', 46.8, -111.2], ['NE', 'Nebraska', 41.2, -97.4], ['NV', 'Nevada', 37.2, -116.3], ['NH', 'New Hampshire', 43.2, -71.5],
  ['NJ', 'New Jersey', 40.4, -74.4], ['NM', 'New Mexico', 34.7, -106.3], ['NY', 'New York', 41.5, -74.6], ['NC', 'North Carolina', 35.5, -79.7], ['ND', 'North Dakota', 47.4, -99.3], ['OH', 'Ohio', 40.5, -82.7],
  ['OK', 'Oklahoma', 35.6, -96.8], ['OR', 'Oregon', 44.7, -122.6], ['PA', 'Pennsylvania', 40.5, -77], ['RI', 'Rhode Island', 41.8, -71.4], ['SC', 'South Carolina', 34, -81], ['SD', 'South Dakota', 44, -98.4],
  ['TN', 'Tennessee', 35.8, -86.4], ['TX', 'Texas', 30.9, -97.4], ['UT', 'Utah', 40.4, -111.9], ['VT', 'Vermont', 44.1, -72.8], ['VA', 'Virginia', 37.8, -77.8], ['WA', 'Washington', 47.3, -121.6],
  ['WV', 'West Virginia', 38.8, -80.8], ['WI', 'Wisconsin', 43.7, -89], ['WY', 'Wyoming', 42.7, -106.9],
  ['CAN', 'Canada', 44.5, -78], ['GBR', 'Great Britain', 52.8, -1.6], ['IRL', 'Ireland', 53.1, -7.5], ['FRA', 'France', 47.5, 2.5], ['ESP', 'Spain', 40.4, -3.7], ['ITA', 'Italy', 43.8, 11.2],
  ['BEL', 'Belgium', 50.9, 4.4], ['DEN', 'Denmark', 55.8, 10.6], ['POL', 'Poland', 52, 19.3], ['SRB', 'Serbia', 44.8, 20.5], ['AUS', 'Australia', -34.5, 148], ['NZL', 'New Zealand', -39.5, 175.5],
  ['JPN', 'Japan', 35.4, 137.5], ['UGA', 'Uganda', 0.3, 32.6], ['KEN', 'Kenya', -0.5, 36], ['ETH', 'Ethiopia', 9, 39], ['GER', 'Germany', 50.8, 9.8], ['NED', 'Netherlands', 52.1, 5.1],
  ['NOR', 'Norway', 60.5, 9], ['SWE', 'Sweden', 59, 15.5], ['POR', 'Portugal', 39.8, -8.4], ['MEX', 'Mexico', 20.5, -100], ['BRA', 'Brazil', -20, -45], ['RSA', 'South Africa', -28, 27],
];
/** the first of them are states */ export const STATES_N = 51;
const AT = new Map(PLACES.map((p, i) => [p[0], i]));
/** @param {string | null | undefined} code */
export const placeName = (code) => PLACES[AT.get(String(code)) ?? -1]?.[1] ?? '';
/** its number, or -1 @param {unknown} code */
export const placeNo = (code) => AT.get(String(code)) ?? -1;
/** @param {string | null | undefined} code */
export const isState = (code) => { const i = placeNo(code); return i >= 0 && i < STATES_N; };
/** A place by the name a course has it under: "New London, Connecticut". @param {{ place?: string, country?: string } | null | undefined} c */
export function placeOfCourse(c) {
  if (!c) return '';
  if (c.country !== 'USA') return placeNo(c.country) < 0 ? '' : String(c.country);
  const n = c.place?.split(', ').pop();
  return PLACES.find((p, i) => i < STATES_N && p[1] === n)?.[0] ?? '';
}
/** Miles between two of them, as the road goes; within one, an hour's drive. @param {string} a @param {string} b */
export function miles(a, b) {
  const p = PLACES[placeNo(a)], q = PLACES[placeNo(b)];
  if (!p || !q) return 400;
  if (p === q) return 60;
  const r = Math.PI / 180, h = Math.sin(((q[2] - p[2]) * r) / 2) ** 2 + Math.cos(p[2] * r) * Math.cos(q[2] * r) * Math.sin(((q[3] - p[3]) * r) / 2) ** 2;
  return Math.max(60, Math.round((3959 * 2 * Math.asin(Math.sqrt(h)) * 1.15) / 10) * 10);
}
