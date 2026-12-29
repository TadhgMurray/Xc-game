// What a college coach can put money into (game/upgrades.js): each thing has eight levels, and a line for what each one is.

/** @typedef {'track' | 'recovery' | 'medical' | 'altitude' | 'locker' | 'tutors' | 'advisers' | 'degrees' | 'house' | 'dining' | 'dorms' | 'trips' | 'scouts'} UpKey */
/** @typedef {'facilities' | 'academics' | 'campus' | 'recruiting'} UpGroup */

/** @type {Record<UpGroup, string>} */
export const GROUPS = { facilities: 'Facilities', academics: 'Academics', campus: 'Campus life', recruiting: 'Recruiting' };

/** @type {Record<UpKey, { g: UpGroup, label: string, sub: string, is: string[] }>} sub: what a level does; is: the eight levels */
export const UPGRADES = {
  track: { g: 'facilities', label: 'Track and trails', sub: 'Training does more',
    is: ['Fresh lines on the track', 'A mile of wood-chip trail', 'New track surface', 'Lights on the track', 'A grass 2K loop', 'Trails plowed all winter', 'An indoor track', 'Your own cross country course'] },
  recovery: { g: 'facilities', label: 'Recovery room', sub: 'Less tired each week',
    is: ['Two ice tubs', 'Foam rollers and mats', 'A massage table', 'Compression boots', 'A cold plunge', 'A massage therapist twice a week', 'A sauna', 'A recovery room open all night'] },
  medical: { g: 'facilities', label: 'Training room', sub: 'Fewer injuries',
    is: ['A taping table', 'A trainer on Tuesdays', 'A trainer every day', 'A stationary bike room', 'An underwater treadmill', 'A bone scan on campus', 'A sports doctor on call', 'A sports medicine clinic'] },
  altitude: { g: 'facilities', label: 'Altitude camp', sub: 'More out of the summer',
    is: ['A week in tents', 'A week in a cabin', 'Two weeks in a rented house', 'Two weeks with a cook', 'Three weeks in Flagstaff', 'Three weeks, whole team', 'A month in Park City', 'A team house at 7,000 feet'] },
  locker: { g: 'facilities', label: 'Locker room', sub: 'Recruits like the visit more',
    is: ['A coat of paint', 'A name on every locker', 'New benches', 'A wall of team photos', 'A lounge with a couch', 'A trophy case by the door', 'A locker room just for runners', 'The one recruits post about'] },
  tutors: { g: 'academics', label: 'Tutoring', sub: 'Academics up 1',
    is: ['Study hall on Sundays', 'A math tutor', 'Tutors four nights a week', 'A quiet room by the track', 'A writing coach', 'Tutors on the road', 'A tutor for every major', 'An athletes\' study center'] },
  advisers: { g: 'academics', label: 'Advisers', sub: 'Fewer runners transfer out',
    is: ['Office hours with an adviser', 'Classes that don\'t clash with practice', 'An adviser for the team', 'Help finding summer jobs', 'First pick of classes', 'A fifth-year plan for everyone', 'A career fair for athletes', 'An adviser from day one to graduation'] },
  degrees: { g: 'academics', label: 'New majors', sub: 'Academics up 2',
    is: ['A sports science minor', 'A sports science major', 'A new physics lab', 'A nursing program', 'An engineering wing', 'A business school', 'A graduate program in coaching', 'A research institute'] },
  house: { g: 'campus', label: 'Team house', sub: 'Better team chemistry',
    is: ['Team dinner once a month', 'Team dinner every Sunday', 'A house four runners share', 'A bigger house near the trails', 'A porch and a grill', 'Two houses, side by side', 'A house with room for the freshmen', 'The house everybody wants to live in'] },
  dining: { g: 'campus', label: 'Dining hall', sub: 'Better moods, campus life up 1',
    is: ['Open an hour later', 'Real breakfast before long runs', 'A pasta night', 'A nutritionist once a month', 'A smoothie bar', 'A chef who knows runners', 'A table just for the team', 'Food people drive in for'] },
  dorms: { g: 'campus', label: 'Dorms', sub: 'Campus life up 2',
    is: ['New mattresses', 'Quiet floors', 'Air conditioning', 'Kitchens on every floor', 'A dorm near the track', 'Suites for sophomores', 'A new hall', 'A new hall with a view'] },
  trips: { g: 'recruiting', label: 'Recruiting trips', sub: 'One more official visit a year',
    is: ['A gas card', 'A hotel in place of the couch', 'A trip to the state meets', 'A rental car budget', 'Flights to nationals', 'Home visits anywhere', 'Two trips a week in the fall', 'A plane ticket whenever you ask'] },
  scouts: { g: 'recruiting', label: 'Scouting', sub: 'Guesses about recruits get closer',
    is: ['A subscription to the results sites', 'Splits from every state meet', 'A student who watches film', 'Alumni who send tips', 'A part-time scout', 'A scout in the West', 'Scouts in every region', 'You know them before they do'] },
};
