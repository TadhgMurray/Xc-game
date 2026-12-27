// When real meets are run: local start times, each with its source, and how high the sun stands then (degrees, worked
// out from the place and the date; under 0 it has set, under -6 it is dark). Read by hours.js:
// it never changes a race, only its light. Searched in December 2026; `note` says what is uncertain.
// The exact day is a guess for Desert Twilight, Payton Jordan 2024, Mt. SAC 2017 and Herculis (a few days move the sun by
// a degree or two); their times are from the source.
// `dist` 0: every race of the meet. `sex` '': both. Meets not here have no time that was found.
/**
 * @typedef {{dist:number, sex:''|'M'|'W', date:string, t:string, sun:number}} StartTime
 * @typedef {{name:string, course:string, races:StartTime[], from:string, note?:string}} MeetTimes
 */
/** @type {MeetTimes[]} */
export const START_TIMES = [
  { name: 'Desert Twilight', course: 'toka', races: [
    { dist: 0, sex: '', date: '2020-09-25', t: '19:30', sun: -15 },
  ], from: 'https://news.asu.edu/20201228-desert-twilight-feature-two-races-community-events',
    note: 'the open 5K; the first races are earlier, junior high at 17:40' },
  { name: 'Woodbridge Cross Country Classic', course: 'wood', races: [
    { dist: 0, sex: '', date: '2025-09-20', t: '20:00', sun: -15 },
  ], from: 'https://cityofirvine.gov/node/9596',
    note: 'Friday 17:00 to 23:00 and Saturday 15:00 to 23:00, the fast races late; 20:00 is chosen from within that' },
  { name: 'Cool Breeze Invitational', course: 'brookside', races: [
    { dist: 0, sex: 'W', date: '2018-09-07', t: '21:14', sun: -25 },
    { dist: 0, sex: 'M', date: '2018-09-07', t: '21:34', sun: -29 },
  ], from: 'https://ca.milesplit.com/articles/246921/national-power-claremont-tops-field-opening-at-cool-breeze',
    note: 'the seeded races, under portable floodlights; the first varsity races are earlier, about 20:34' },
  { name: 'Cool Breeze Invitational 2026', course: 'galway', races: [
    { dist: 0, sex: 'W', date: '2026-09-05', t: '20:43', sun: -20 },
    { dist: 0, sex: 'M', date: '2026-09-05', t: '21:08', sun: -25 },
  ], from: 'https://files.finishedresults.com/XC2026/ASICS%20Cool%20Breeze%20Invitational%20-%2014299/15.pdf',
    note: 'the Sundown Showdown; the varsity from 19:43. How the course is lit was not found' },
  { name: 'North Coast Section Championships', course: 'haywardhs', races: [
    { dist: 0, sex: 'M', date: '2025-11-22', t: '11:30', sun: 32 },
    { dist: 0, sex: 'W', date: '2025-11-22', t: '13:00', sun: 30 },
  ], from: 'https://redwoodempirerunning.com/wp-content/uploads/2025/11/NCS_Preview_25_Albert.pdf', note: 'Division 1; the first race is at 8:30' },
  { name: 'De La Salle Invitational', course: 'newhall', races: [
    { dist: 4828, sex: 'W', date: '2026-09-19', t: '09:35', sun: 30 },
    { dist: 4828, sex: 'M', date: '2026-09-19', t: '10:05', sun: 35 },
    { dist: 3219, sex: 'W', date: '2026-09-19', t: '11:05', sun: 45 },
    { dist: 3219, sex: 'M', date: '2026-09-19', t: '11:30', sun: 48 },
  ], from: 'https://dlsinvitational.com/race-schedule', note: 'the 2 miles: freshmen and sophomores' },
  { name: 'Augustana Twilight', course: 'yankton', races: [
    { dist: 0, sex: 'M', date: '2026-09-04', t: '21:15', sun: -14 },
    { dist: 0, sex: 'W', date: '2026-09-04', t: '21:45', sun: -19 },
  ], from: 'https://cune.edu/athletics/teams/cross-country/news/meet-info-2026-augustana-twilight' },
  { name: 'NCAA Division I Cross Country Championships', course: 'ganscreek', races: [
    { dist: 0, sex: 'W', date: '2025-11-22', t: '09:20', sun: 21 },
    { dist: 0, sex: 'M', date: '2025-11-22', t: '10:10', sun: 26 },
  ], from: 'https://trackandfieldnews.com/article/ncaa-cross-country-preview-overview-schedule/' },
  { name: 'Nike Cross Nationals', course: 'glendoveer', races: [
    { dist: 0, sex: 'W', date: '2026-12-05', t: '10:05', sun: 17 },
    { dist: 0, sex: 'M', date: '2026-12-05', t: '11:35', sun: 22 },
  ], from: 'https://www.watchathletics.com/schedule/watchlive/12524' },
  { name: 'Paul Short Run', course: 'lehigh', races: [
    { dist: 0, sex: 'M', date: '2024-10-04', t: '11:00', sun: 38 },
    { dist: 0, sex: 'W', date: '2024-10-04', t: '11:45', sun: 43 },
  ], from: 'https://pennathletics.com/news/2024/10/3/mens-cross-country-cross-country-travels-to-lehigh-for-paul-short-run.aspx',
    note: 'a Friday' },
  { name: 'World Cross Country Championships 2023', course: 'bathurst', races: [
    { dist: 0, sex: 'W', date: '2023-02-18', t: '17:30', sun: 29 },
    { dist: 0, sex: 'M', date: '2023-02-18', t: '18:30', sun: 16 },
  ], from: 'https://www.watchathletics.com/page/3626/world-athletics-cross-country-championships-2023-event-schedule' },
  { name: 'Van Cortlandt Invitational', course: 'vcp', races: [
    { dist: 0, sex: 'M', date: '2016-10-08', t: '12:51', sun: 43 },
    { dist: 0, sex: 'W', date: '2016-10-08', t: '14:58', sun: 34 },
  ], from: 'https://ny.milesplit.com/articles/192832/manhattan-live-updates-and-results',
    note: 'the Manhattan Invitational: the first varsity races; the day begins at 9:05' },
  { name: 'Louisville Classic', course: 'tomsawyer', races: [
    { dist: 0, sex: 'M', date: '2025-10-04', t: '13:00', sun: 46 },
    { dist: 0, sex: 'W', date: '2025-10-04', t: '13:30', sun: 47 },
  ], from: 'https://ky.milesplit.com/meets/691863-louisville-xc-classic-2025/info',
    note: 'the high school varsity; the colleges run first, from 9:00' },
  { name: 'Mt. SAC Invitational', course: 'mtsac', races: [
    { dist: 0, sex: 'M', date: '2025-10-25', t: '09:35', sun: 27 },
    { dist: 0, sex: 'W', date: '2025-10-25', t: '10:03', sun: 31 },
  ], from: 'https://runmtsac.com/wp-content/uploads/2025/10/ScheduleHS.pdf',
    note: 'the team sweepstakes of the bigger schools' },
  { name: 'Panorama Farms Invitational', course: 'panorama', races: [
    { dist: 0, sex: 'M', date: '2024-10-12', t: '11:30', sun: 40 },
    { dist: 0, sex: 'W', date: '2024-10-12', t: '10:45', sun: 34 },
  ], from: 'https://va.milesplit.com/meets/596820-albemarle-invitational-2024/info',
    note: 'the high school meet held there, the Albemarle Invitational' },
  { name: 'Terre Haute Invitational', course: 'lavern', races: [
    { dist: 0, sex: 'M', date: '2024-10-05', t: '21:00', sun: -19 },
    { dist: 0, sex: 'W', date: '2024-10-05', t: '21:30', sun: -25 },
  ], from: 'https://in.milesplit.com/meets/709341-nike-xc-town-twilight-invitational-2025/info',
    note: 'the Nike XC Town Twilight, under lights' },
  { name: 'Brooks XC Championships', course: 'balboa', races: [
    { dist: 0, sex: 'M', date: '2025-12-13', t: '10:05', sun: 29 },
    { dist: 0, sex: 'W', date: '2025-12-13', t: '09:15', sun: 24 },
  ], from: 'https://flotrack.org/events/14624321-2025-brooks-xc-championships-presented-by-fleet-feet/schedule', note: 'as the Foot Locker Nationals two years before: 10:00 and 9:15' },
  { name: 'Nike Cross Midwest Regional', course: 'lavern', races: [
    { dist: 0, sex: 'M', date: '2019-11-17', t: '15:00', sun: 22 },
    { dist: 0, sex: 'W', date: '2019-11-17', t: '15:40', sun: 17 },
  ], from: 'https://oh.milesplit.com/articles/271146-nike-cross-regional-midwest-meet-information', note: 'the championship races; open ones from 12:20' },
  { name: 'Cinque Mulini', course: 'cinque', races: [
    { dist: 0, sex: 'M', date: '2025-11-23', t: '12:30', sun: 24 },
    { dist: 0, sex: 'W', date: '2025-11-23', t: '11:50', sun: 24 },
  ], from: 'https://cinquemulini.org/wp-content/uploads/sites/78/2025/11/93ma-Cinque-Mulini-Comunicato-stampa-22-novembre-2025.docx' },
  { name: 'Cross de Elgoibar', course: 'elgoibar', races: [
    { dist: 0, sex: 'M', date: '2022-01-09', t: '13:15', sun: 25 },
    { dist: 0, sex: 'W', date: '2022-01-09', t: '12:30', sun: 24 },
  ], from: 'https://carrerasdemontana.com/2022/01/07/cross-elgoibar-2022-el-world-cross-country-tour-a-euskadi/amp/' },
  { name: 'Cross de Atapuerca', course: 'atapuerca', races: [
    { dist: 0, sex: 'M', date: '2025-11-23', t: '13:20', sun: 27 },
    { dist: 0, sex: 'W', date: '2025-11-23', t: '12:45', sun: 27 },
  ], from: 'https://atletismorfea.es/sites/default/files/2025-11/Normas%20reguladoras%20-%20Cross%202025%20-%20Clubes.pdf',
    note: 'the Spanish club championships run there with it' },
  { name: 'Parliament Hill National', course: 'parliament', races: [
    { dist: 0, sex: 'M', date: '2018-02-24', t: '15:00', sun: 19 },
    { dist: 0, sex: 'W', date: '2018-02-24', t: '14:20', sun: 23 },
  ], from: 'https://englishcrosscountry.co.uk/news/timetable-changed-for-the-nationals-and-relays/' },
  { name: 'National trials', course: '', races: [
    { dist: 0, sex: 'M', date: '2025-12-06', t: '12:55', sun: 21 },
    { dist: 0, sex: 'W', date: '2025-12-06', t: '13:50', sun: 18 },
  ], from: 'https://usatf.org/events/2025/2025-26-usatf-cross-country-championships',
    note: 'the USATF championships, in Portland' },
  { name: 'Payton Jordan Invitational', course: 'stanford', races: [
    { dist: 0, sex: '', date: '2018-05-03', t: '20:57', sun: -11 },
    { dist: 10000, sex: 'M', date: '2024-05-01', t: '22:00', sun: -22 },
  ], from: 'https://flotrack.org/articles/12433125-payton-jordan-invitational-schedule-2024-what-to-know',
    note: '2024 was a plan; 20:57 is the first invited heat of 2018, from gostanford.com' },
  { name: 'Arcadia Invitational', course: 'arcadia', races: [
    { dist: 3200, sex: 'W', date: '2026-04-11', t: '20:46', sun: -18 },
    { dist: 3200, sex: 'M', date: '2026-04-11', t: '21:02', sun: -21 },
  ], from: 'https://www.watchathletics.com/page/7573/results-arcadia-invitational-2026' },
  { name: 'Penn Relays', course: 'franklinfield', races: [
    { dist: 5000, sex: 'M', date: '2025-04-24', t: '21:00', sun: -14 },
    { dist: 10000, sex: 'M', date: '2025-04-24', t: '22:30', sun: -27 },
  ], from: 'https://www.watchathletics.com/page/6560/schedule-penn-relays-2025',
    note: 'Thursday, the distance night; MileSplit has 20:20 and 22:00' },
  { name: 'Texas Relays', course: 'myers', races: [
    { dist: 10000, sex: 'W', date: '2026-04-01', t: '21:40', sun: -24 },
    { dist: 10000, sex: 'M', date: '2026-04-01', t: '22:20', sun: -32 },
  ], from: 'https://www.watchathletics.com/schedule/watchlive/11542',
    note: 'a preview has the 10000 a day later at 21:35 and 21:55: night either way' },
  { name: 'Mt. SAC Relays', course: 'hilmer', races: [
    { dist: 10000, sex: 'W', date: '2025-04-17', t: '19:40', sun: -4 },
    { dist: 10000, sex: 'M', date: '2025-04-17', t: '20:20', sun: -12 },
    { dist: 5000, sex: 'W', date: '2017-04-14', t: '19:50', sun: -7 },
    { dist: 5000, sex: 'M', date: '2017-04-14', t: '20:20', sun: -12 },
  ], from: 'https://runmtsac.com/wp-content/uploads/2025/04/MEET-PROGRAM.pdf',
    note: 'the 5000s from https://www.watchathletics.com/page/1638/schedule-mt-sac-relays-2017 (day of the week not checked)' },
  { name: 'Drake Relays', course: 'drake', races: [
    { dist: 10000, sex: 'W', date: '2016-04-28', t: '19:30', sun: 6 },
  ], from: 'https://www.letsrun.com/wp-content/uploads/2016/04/2016DrakeRelaysSchedule_4_13_16.pdf',
    note: 'Thursday, the distance carnival; in 2025 it began at 16:30' },
  { name: 'NCAA First Round', course: '', races: [
    { dist: 5000, sex: 'W', date: '2025-05-31', t: '20:10', sun: 2 },
  ], from: 'https://gopsusports.com/news/2025/05/27/track-and-field-prepared-for-ncaa-east-region-prelims',
    note: 'Jacksonville; time zone not given, taken as local' },
  { name: 'NCAA Outdoor Championships', course: 'hayward', races: [
    { dist: 5000, sex: 'M', date: '2025-06-13', t: '18:55', sun: 19 },
    { dist: 5000, sex: 'W', date: '2025-06-14', t: '19:55', sun: 9 },
    { dist: 10000, sex: 'M', date: '2026-06-10', t: '19:56', sun: 8 },
  ], from: 'https://www.flotrack.org/articles/14271363-when-are-the-5000-meter-events-at-the-2025-ncaa-outdoor-championships',
    note: 'the 10000 from https://flashresults.ncaa.com/Outdoor/2026/index.htm' },
  { name: 'Outdoor Nationals', course: 'hayward', races: [
    { dist: 5000, sex: 'W', date: '2025-06-19', t: '18:21', sun: 25 },
    { dist: 5000, sex: 'M', date: '2025-06-19', t: '19:05', sun: 17 },
    { dist: 3200, sex: 'W', date: '2024-06-14', t: '18:48', sun: 20 },
    { dist: 3200, sex: 'M', date: '2024-06-14', t: '19:14', sun: 16 },
    { dist: 1609, sex: 'W', date: '2026-06-19', t: '13:43', sun: 68 },
    { dist: 1609, sex: 'M', date: '2026-06-19', t: '14:18', sun: 65 },
  ], from: 'https://www.watchathletics.com/schedule/watchlive/10176',
    note: 'Nike Outdoor Nationals; the two mile from milesplit.com/articles/335812, the mile from watchlive/11902' },
  { name: 'Prefontaine Classic', course: 'hayward', races: [
    { dist: 5000, sex: 'W', date: '2025-07-05', t: '13:20', sun: 69 },
  ], from: 'https://www.flotrack.org/articles/14368166-prefontaine-classic-2025-recap-news-results',
    note: '16:20 Eastern; an afternoon meet, not a night one' },
  { name: 'US Championships', course: 'hayward', races: [
    { dist: 5000, sex: 'M', date: '2025-08-02', t: '13:52', sun: 63 },
    { dist: 5000, sex: 'W', date: '2025-08-02', t: '14:31', sun: 60 },
  ], from: 'https://www.letsrun.com/news/2025/07/2025-usatf-outdoor-championship-track-and-field-schedule-tv-streaming/',
    note: 'the sources disagree on the day, not on the hour' },
  { name: 'Bislett Games', course: 'bislett', races: [
    { dist: 1609, sex: 'M', date: '2025-06-12', t: '20:56', sun: 8 },
    { dist: 5000, sex: 'M', date: '2025-06-12', t: '21:14', sun: 6 },
  ], from: 'https://www.watchathletics.com/schedule/watchlive/9385',
    note: 'LetsRun has the mile ten minutes later' },
  { name: 'Herculis', course: 'louis2', races: [
    { dist: 0, sex: '', date: '2026-07-10', t: '20:00', sun: 11 },
  ], from: 'https://www.diamondleague.com/?p=125709',
    note: 'start of the main program; it lasts two hours, to nightfall' },
  { name: 'Weltklasse Zürich', course: 'letzigrund', races: [
    { dist: 0, sex: '', date: '2024-09-05', t: '20:00', sun: -1 },
  ], from: 'https://worldathletics.org/competitions/diamond-league/news/how-to-watch-athletics-2024-diamond-league-zurich',
    note: 'start of the main program; it lasts two hours' },
];
// Where no real time was found: JUDGMENT, NOT SOURCED. The first and the last start of each kind of meet; a meet's own time lies
// between them, picked by the meet and the seed, so it is always the same one.
/** @type {Record<string, {days:string, from:string, to:string}>} */
export const USUAL_TIMES = {
  hsXc: { days: 'Saturday', from: '08:00', to: '10:30' }, // (the first race from 8 to 9, the varsity's up to an hour and a half later)
  // (these four from the schedules of some thirty meets of 2020 to 2026: a high school state or section meet from 8:15 to 10:40, a college
  // invitational from 8:15 to 11:50, an NCAA regional from 8:30 to noon)
  hsChamp: { days: 'Saturday', from: '08:30', to: '11:00' },
  collegeXc: { days: 'Friday or Saturday', from: '08:30', to: '11:00' },
  regionalXc: { days: 'Friday', from: '08:30', to: '12:00' },
  champXc: { days: 'Saturday', from: '10:00', to: '12:00' },
  smallTrack: { days: 'any', from: '16:00', to: '18:00' },
  eveningTrack: { days: 'Friday', from: '17:30', to: '19:50' }, // a high school league's or section's finals
  nightTrack: { days: 'Friday', from: '19:00', to: '21:30' }, // twilight and Friday meets, big invitationals and finals
};
