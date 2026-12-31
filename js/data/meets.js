// The big meets of the fall that real schools and towns hold every year, on the game's own courses. What each is worth to begin with (0 to 100: how strong
// and how big its field is), the week of the season it is run in, who it is for (h: high schools, c: colleges), and the college that holds it.
// They go up and down from there in each save (game/meetBook.js).

/** id, name, course, worth, week, for, host @type {[string, string, string, number, number, 'h' | 'c', string?][]} */
export const REAL_MEETS = [
  ['manh', 'Manhattan Invitational', 'vcp', 92, 6, 'h'], ['griakh', 'Roy Griak Invitational', 'griak', 90, 5, 'h'], ['wood', 'Woodbridge Classic', 'wood', 90, 4, 'h'],
  ['mtsac', 'Mt. SAC Invitational', 'mtsac', 91, 6, 'h'], ['great', 'Great American Festival', 'wakemed', 85, 5, 'h'], ['clovis', 'Clovis Invitational', 'woodward', 84, 6, 'h'],
  ['twilight', 'Desert Twilight', 'toka', 84, 5, 'h'], ['firman', 'Bob Firman Invitational', 'eagle', 80, 4, 'h'], ['stanh', 'Stanford Invitational', 'stanfordgc', 80, 5, 'h'],
  ['chile', 'Chile Pepper Festival', 'agripark', 78, 6, 'h'], ['shore', 'Shore Coaches Invitational', 'holmdel', 78, 5, 'h'], ['rimrock', 'Rim Rock Classic', 'rimrock', 76, 5, 'h'],
  ['jesse', 'Jesse Owens Classic', 'oakville', 66, 5, 'h'], ['woods', 'Woods Trail Run', 'thetford', 66, 5, 'h'], ['queens', 'Queensbury Invitational', 'queensbury', 64, 3, 'h'],
  ['bullrun', 'Bull Run Invitational', 'hereford', 64, 4, 'h'], ['festival', 'Festival of Champions', 'belfast', 64, 5, 'h'], ['oatlands', 'Oatlands Invitational', 'oatlands', 62, 4, 'h'],
  ['wickham', 'Wickham Park Invitational', 'wickham', 62, 5, 'h'], ['spartanh', 'Spartan Invitational', 'forestakers', 62, 3, 'h'], ['crystal', 'Crystal Springs Invitational', 'crystal', 60, 4, 'h'],
  ['breeze', 'Cool Breeze Invitational', 'galway', 58, 2, 'h'], ['ocean', 'Ocean State Invitational', 'goddard', 55, 4, 'h'], ['polegreen', 'Pole Green Classic', 'polegreen', 52, 3, 'h'],
  ['suffolk', 'Suffolk Coaches Invitational', 'sunkenmeadow', 48, 4, 'h'], ['early', 'Early Season Invitational', 'obetz', 48, 3, 'h'], ['blue', 'Bluegrass Invitational', 'masterson', 45, 3, 'h'],
  ['hoagland', 'Ray Hoagland Invitational', 'rvxc', 38, 3, 'h'],

  ['nutty', 'Nuttycombe Invitational', 'zimmer', 94, 6, 'c', 'cWIS'], ['paul', 'Paul Short Run', 'lehigh', 90, 5, 'c', 'cLEH'], ['griak', 'Roy Griak Invitational', 'griak', 88, 4, 'c', 'cMINN'],
  ['conn', 'Conn College Invitational', 'harkness', 86, 6, 'c', 'cCONN'], ['cowboy', 'Cowboy Jamboree', 'osu', 78, 4, 'c', 'cOKST'], ['louis', 'Louisville Classic', 'tomsawyer', 76, 5, 'c', 'cLOU'],
  ['stan', 'Stanford Invitational', 'stanfordgc', 72, 4, 'c', 'cSTAN'], ['blugold', 'Blugold Invitational', 'whitetail', 72, 6, 'c', 'cUWEC'], ['pennst', 'Penn State National Open', 'pennstate', 70, 7, 'c', 'cPSU'],
  ['stampede', 'Southern Stampede', 'rutledge', 66, 4, 'c', 'cMOSO'], ['panorama', 'Panorama Farms Invitational', 'panorama', 64, 4, 'c', 'cUVA'], ['inter', 'Augustana Interregional', 'saukie', 64, 6, 'c', 'cAGSI'],
  ['cows', 'Running of the Cows', 'carleton', 62, 4, 'c', 'cCARL'], ['capital', 'Capital Cross Challenge', 'arcade', 62, 5, 'c', 'cSAC'], ['iowast', 'Iowa State Classic', 'ames', 60, 5, 'c', 'cISU'],
  ['rcc', 'Riverside Invitational', 'riverside', 60, 4, 'c'], ['allohio', 'All-Ohio Championships', 'cedarville', 58, 5, 'c', 'cCEDV'], ['stolaf', 'St. Olaf Invitational', 'stolaf', 56, 5, 'c', 'cSTO'],
  ['lobo', 'Lobo Invitational', 'unm', 52, 3, 'c', 'cUNM'], ['pomona', 'Pomona-Pitzer Invitational', 'pomona', 52, 6, 'c', 'cPP'], ['spartan', 'Spartan Invitational', 'forestakers', 50, 3, 'c', 'cMSU'],
  ['cowbell', 'Cowbell Invitational', 'principia', 50, 6, 'c', 'cPRNC'], ['hunts', 'Huntsville Invitational', 'johnhunt', 50, 3, 'c', 'cUAH'], ['knight', 'Knight Invitational', 'calvin', 48, 3, 'c', 'cCALV'],
  ['mounds', 'Angel Mounds Invitational', 'angelmounds', 48, 3, 'c'], ['augie', 'Augustana Twilight', 'yankton', 46, 3, 'c', 'cAUGS'], ['kyte', 'George Kyte Classic', 'flagstaff', 46, 3, 'c'],
  ['ash', 'Ash Creek Invitational', 'ashcreek', 45, 4, 'c', 'cWOU'], ['upstate', 'Upstate Eye Opener', 'milliken', 44, 2, 'c', 'cUPST'], ['usf', 'San Francisco Invitational', 'ggp', 44, 2, 'c'],
  ['eagle', 'Eagle Invitational', 'stjames', 42, 4, 'c', 'cBENU'], ['huston', 'Dan Huston Invitational', 'wartburg', 40, 3, 'c', 'cWART'], ['ung', 'UNG Invitational', 'ungxc', 38, 4, 'c'],
  ['fall', 'Fall Festival', 'liu', 36, 4, 'c'], ['bison', 'Bison Open', 'bucknell', 35, 2, 'c', 'cBUCK'], ['colonial', 'Colonial Invitational', 'youthtowne', 34, 3, 'c', 'cRMU'],
  ['houghton', 'Houghton Invitational', 'houghton', 30, 3, 'c', 'cHGHT'],
];

/** What a meet on one of the game's made courses (starterCourses.js) is called, by the course. Those too short for a high school's or a college's race have none. @type {Record<string, string>} */
export const MADE_MEETS = {
  harvest: 'Harvest Loop Classic', windmill: 'Windmill Ridge Open', logjam: 'Log Jam Invitational', mudbowl: 'Mud Bowl', switchback: 'Switchback Classic', granite: 'Granite Mountain Invitational',
  figure8: 'Double Cross Invitational', twoloops: 'Long and Short Classic', orchard: 'Cider Mill Invitational', beachrun: 'Dune Run', bluegrass: 'Paddock Hill Classic', snowbound: 'Snowbound Invitational',
  tenmile: 'County Line Open', creekside: 'Three Creeks Invitational', gauntlet: 'Gauntlet Invitational', parkrun: 'Fountain Park Invitational', quarry: 'Old Quarry Invitational', redwood: 'Tall Timber Classic',
  championship: 'Heartache Hill Classic', backtoback: 'Heartbreak Twins Invitational', sandpit: 'Sand and Stone Classic', threelaps: 'Triple Loop Invitational', 'river-bend': 'River Bend Invitational', 'long-ridge': 'Long Ridge Open',
};
