// What a pro club's coach can put a sponsor's money into (game/upgrades.js, game/proClub.js): eight levels each, as at a college.

/** @typedef {'alti' | 'physio' | 'lab' | 'travel' | 'base'} ClubUp */
/** @type {Record<string, string>} */
export const CLUB_GROUPS = { training: 'Training', club: 'The club' };
/** @type {Record<ClubUp, { g: string, label: string, sub: string, is: string[] }>} */
export const CLUB_UPS = {
  alti: { g: 'training', label: 'Altitude house', sub: 'Training does more',
    is: ['Two rooms in Flagstaff for a month', 'A small house for a month', 'A house for six weeks', 'A house for two months', 'A bigger house, a cook on weekends', 'A house all winter', 'A house all year', 'Your own house at 7,000 feet'] },
  physio: { g: 'training', label: 'Physical therapy', sub: 'Fewer injuries',
    is: ['A table in the back room', 'Someone on Tuesdays', 'Someone twice a week', 'An anti-gravity treadmill', 'Someone on every trip', 'A clinic down the hall', 'Scans the same day', 'A full-time doctor'] },
  lab: { g: 'training', label: 'Lab', sub: 'Training does more, less tired each week',
    is: ['A lactate meter', 'Blood tests twice a year', 'A treadmill with a mask', 'A sports scientist one day a week', 'Heat chamber', 'Shoe tests before anyone else', 'A sports scientist all week', 'A lab others ask to visit'] },
  travel: { g: 'club', label: 'Travel', sub: 'Fresher on race day, and an easier way into big meets',
    is: ['No more red-eye flights', 'A night more at the hotel', 'Seats with legroom', 'Two nights before every race', 'Someone who books it all', 'Meals sorted wherever you are', 'A house in Europe for July', 'Business class'] },
  base: { g: 'club', label: 'Base', sub: 'Happier runners, and new ones want to come',
    is: ['Lockers at the city track', 'A room of your own', 'A gym', 'A kitchen', 'An office with a window', 'A clubhouse by the trails', 'Apartments for the new ones', 'Your own track'] },
};
