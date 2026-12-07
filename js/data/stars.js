// Real distance runners, past and present, who turn up in senior national-team and pro club
// fields. Ratings are a guess at their level and the kind of runner they are, not a record
// of anything they ran; nothing in the game says what they won.
//
// [first, last, nation, sex, level, kind, past, skin]
//   nation  a team in NATIONS (js/data/names.js)
//   level   about where their endurance sits on the 0–99 scale at their best
//   kind    800 | mid (1500 to 5000) | long (5000, 10,000, cross country) | xc | steeple | road
//   past    1 for a runner from an earlier era (they turn up less often)
//   skin    d (darker) or m (medium) where the nation alone doesn't say

/** @typedef {'800'|'mid'|'long'|'xc'|'steeple'|'road'} StarKind */
/**
 * @typedef {[first: string, last: string, nation: string, sex: 'M'|'F', level: number, kind: StarKind,
 *   past?: number, skin?: 'd'|'m'|null]} Star
 */

/** @type {Record<StarKind, number[]>} */
export const STAR_KINDS = {
  // [end, spd, hil, mud, kck, iq, con] as offsets from the level
  800: [-7, 3, -8, -9, 3, -1, -2],
  mid: [-2, 1, -4, -5, 3, 0, -1],
  long: [0, -3, -1, -2, -2, -1, 0],
  xc: [0, -4, 2, 2, -3, 0, 0],
  steeple: [-1, -1, -1, -3, 0, -1, -1],
  road: [1, -7, -1, -4, -7, 0, 1],
};

/** @type {Star[]} */
export const STARS = [
  // Kenya
  ['Eliud', 'Kipchoge', 'KEN', 'M', 95, 'road', 1], ['Geoffrey', 'Kamworor', 'KEN', 'M', 93, 'xc'],
  ['Timothy', 'Cheruiyot', 'KEN', 'M', 92, 'mid'], ['Emmanuel', 'Wanyonyi', 'KEN', 'M', 93, '800'],
  ['David', 'Rudisha', 'KEN', 'M', 96, '800', 1], ['Ronald', 'Kwemoi', 'KEN', 'M', 90, 'long'],
  ['Daniel', 'Ebenyo', 'KEN', 'M', 90, 'long'], ['Benson', 'Kipruto', 'KEN', 'M', 92, 'road'],
  ['Evans', 'Chebet', 'KEN', 'M', 91, 'road'], ['Abraham', 'Kibiwot', 'KEN', 'M', 90, 'steeple'],
  ['Amos', 'Serem', 'KEN', 'M', 89, 'steeple'], ['Paul', 'Tergat', 'KEN', 'M', 96, 'xc', 1],
  ['Kipchoge', 'Keino', 'KEN', 'M', 93, 'mid', 1], ['Ezekiel', 'Kemboi', 'KEN', 'M', 93, 'steeple', 1],
  ['Moses', 'Kiptanui', 'KEN', 'M', 94, 'steeple', 1], ['Asbel', 'Kiprop', 'KEN', 'M', 93, 'mid', 1],
  ['Reynold', 'Cheruiyot', 'KEN', 'M', 90, 'mid'], ['Jacob', 'Krop', 'KEN', 'M', 91, 'long'],
  ['Nicholas', 'Kimeli', 'KEN', 'M', 90, 'long'], ['John', 'Ngugi', 'KEN', 'M', 94, 'xc', 1],
  ['Faith', 'Kipyegon', 'KEN', 'F', 97, 'mid'], ['Beatrice', 'Chebet', 'KEN', 'F', 96, 'long'],
  ['Hellen', 'Obiri', 'KEN', 'F', 94, 'long'], ['Agnes', 'Ngetich', 'KEN', 'F', 94, 'xc'],
  ['Mary', 'Moraa', 'KEN', 'F', 92, '800'], ['Peres', 'Jepchirchir', 'KEN', 'F', 93, 'road'],
  ['Brigid', 'Kosgei', 'KEN', 'F', 93, 'road'], ['Margaret', 'Kipkemboi', 'KEN', 'F', 92, 'long'],
  ['Faith', 'Cherotich', 'KEN', 'F', 92, 'steeple'], ['Vivian', 'Cheruiyot', 'KEN', 'F', 95, 'long', 1],
  ['Tegla', 'Loroupe', 'KEN', 'F', 94, 'road', 1], ['Mary', 'Keitany', 'KEN', 'F', 95, 'road', 1],
  ['Pamela', 'Jelimo', 'KEN', 'F', 93, '800', 1], ['Lornah', 'Kiplagat', 'KEN', 'F', 93, 'xc', 1],
  ['Edna', 'Kiplagat', 'KEN', 'F', 92, 'road', 1], ['Catherine', 'Ndereba', 'KEN', 'F', 93, 'road', 1],
  ['Lilian', 'Kasait', 'KEN', 'F', 91, 'long'],
  // Ethiopia
  ['Haile', 'Gebrselassie', 'ETH', 'M', 97, 'long', 1], ['Kenenisa', 'Bekele', 'ETH', 'M', 97, 'xc', 1],
  ['Selemon', 'Barega', 'ETH', 'M', 93, 'long'], ['Berihu', 'Aregawi', 'ETH', 'M', 93, 'long'],
  ['Yomif', 'Kejelcha', 'ETH', 'M', 92, 'long'], ['Hagos', 'Gebrhiwet', 'ETH', 'M', 92, 'long'],
  ['Lamecha', 'Girma', 'ETH', 'M', 93, 'steeple'], ['Getnet', 'Wale', 'ETH', 'M', 90, 'steeple'],
  ['Tamirat', 'Tola', 'ETH', 'M', 92, 'road'], ['Sisay', 'Lemma', 'ETH', 'M', 91, 'road'],
  ['Samuel', 'Tefera', 'ETH', 'M', 91, 'mid'], ['Muktar', 'Edris', 'ETH', 'M', 91, 'long', 1],
  ['Miruts', 'Yifter', 'ETH', 'M', 94, 'long', 1], ['Abebe', 'Bikila', 'ETH', 'M', 95, 'road', 1],
  ['Tadese', 'Worku', 'ETH', 'M', 89, 'long'],
  ['Tirunesh', 'Dibaba', 'ETH', 'F', 97, 'long', 1], ['Genzebe', 'Dibaba', 'ETH', 'F', 95, 'mid', 1],
  ['Meseret', 'Defar', 'ETH', 'F', 95, 'long', 1], ['Derartu', 'Tulu', 'ETH', 'F', 95, 'xc', 1],
  ['Letesenbet', 'Gidey', 'ETH', 'F', 96, 'long'], ['Gudaf', 'Tsegay', 'ETH', 'F', 95, 'mid'],
  ['Tigst', 'Assefa', 'ETH', 'F', 95, 'road'], ['Almaz', 'Ayana', 'ETH', 'F', 95, 'long'],
  ['Ejgayehu', 'Taye', 'ETH', 'F', 92, 'long'], ['Freweyni', 'Hailu', 'ETH', 'F', 92, 'mid'],
  ['Diribe', 'Welteji', 'ETH', 'F', 92, 'mid'], ['Tsigie', 'Gebreselama', 'ETH', 'F', 91, 'long'],
  ['Worknesh', 'Degefa', 'ETH', 'F', 91, 'road'], ['Yalemzerf', 'Yehualaw', 'ETH', 'F', 92, 'road'],
  // Uganda and Eritrea
  ['Joshua', 'Cheptegei', 'UGA', 'M', 96, 'long'], ['Jacob', 'Kiplimo', 'UGA', 'M', 95, 'xc'],
  ['Stephen', 'Kiprotich', 'UGA', 'M', 91, 'road', 1], ['Oscar', 'Chelimo', 'UGA', 'M', 90, 'long'],
  ['Victor', 'Kiplangat', 'UGA', 'M', 90, 'road'],
  ['Peruth', 'Chemutai', 'UGA', 'F', 93, 'steeple'], ['Halimah', 'Nakaayi', 'UGA', 'F', 91, '800'],
  ['Joy', 'Cheptoyek', 'UGA', 'F', 90, 'xc'], ['Stella', 'Chesang', 'UGA', 'F', 89, 'long'],
  ['Zersenay', 'Tadese', 'ERI', 'M', 94, 'xc', 1], ['Ghirmay', 'Ghebreslassie', 'ERI', 'M', 91, 'road'],
  ['Aron', 'Kifle', 'ERI', 'M', 89, 'long'], ['Nazret', 'Weldu', 'ERI', 'F', 88, 'road'],
  // United States
  ['Grant', 'Fisher', 'USA', 'M', 92, 'long'], ['Yared', 'Nuguse', 'USA', 'M', 93, 'mid', 0, 'd'],
  ['Cole', 'Hocker', 'USA', 'M', 93, 'mid'], ['Hobbs', 'Kessler', 'USA', 'M', 91, 'mid'],
  ['Cooper', 'Teare', 'USA', 'M', 90, 'mid'], ['Woody', 'Kincaid', 'USA', 'M', 90, 'long'],
  ['Conner', 'Mantz', 'USA', 'M', 91, 'road'], ['Clayton', 'Young', 'USA', 'M', 89, 'road'],
  ['Bryce', 'Hoppel', 'USA', 'M', 91, '800'], ['Donavan', 'Brazier', 'USA', 'M', 92, '800', 0, 'd'],
  ['Kenneth', 'Rooks', 'USA', 'M', 90, 'steeple'], ['Nico', 'Young', 'USA', 'M', 91, 'long'],
  ['Evan', 'Jager', 'USA', 'M', 92, 'steeple', 1], ['Matthew', 'Centrowitz', 'USA', 'M', 92, 'mid', 1],
  ['Galen', 'Rupp', 'USA', 'M', 92, 'long', 1], ['Steve', 'Prefontaine', 'USA', 'M', 93, 'long', 1],
  ['Jim', 'Ryun', 'USA', 'M', 93, 'mid', 1], ['Bernard', 'Lagat', 'USA', 'M', 94, 'mid', 1, 'd'],
  ['Meb', 'Keflezighi', 'USA', 'M', 91, 'road', 1, 'd'], ['Frank', 'Shorter', 'USA', 'M', 91, 'road', 1],
  ['Craig', 'Virgin', 'USA', 'M', 91, 'xc', 1],
  ['Athing', 'Mu', 'USA', 'F', 95, '800', 0, 'd'], ['Elle', 'St. Pierre', 'USA', 'F', 93, 'mid'],
  ['Nikki', 'Hiltz', 'USA', 'F', 91, 'mid'], ['Sinclaire', 'Johnson', 'USA', 'F', 91, 'mid', 0, 'd'],
  ['Alicia', 'Monson', 'USA', 'F', 92, 'long'], ['Karissa', 'Schweizer', 'USA', 'F', 91, 'long'],
  ['Weini', 'Kelati', 'USA', 'F', 91, 'long', 0, 'd'], ['Emma', 'Coburn', 'USA', 'F', 93, 'steeple'],
  ['Courtney', 'Frerichs', 'USA', 'F', 92, 'steeple'], ['Valerie', 'Constien', 'USA', 'F', 89, 'steeple'],
  ['Ajee', 'Wilson', 'USA', 'F', 92, '800', 0, 'd'], ['Emily', 'Sisson', 'USA', 'F', 91, 'road'],
  ['Fiona', "O'Keeffe", 'USA', 'F', 90, 'road'], ['Parker', 'Valby', 'USA', 'F', 90, 'long'],
  ['Shalane', 'Flanagan', 'USA', 'F', 93, 'long', 1], ['Deena', 'Kastor', 'USA', 'F', 93, 'road', 1],
  ['Joan', 'Benoit', 'USA', 'F', 94, 'road', 1], ['Mary', 'Decker', 'USA', 'F', 94, 'mid', 1],
  ['Jenny', 'Simpson', 'USA', 'F', 93, 'mid', 1], ['Molly', 'Huddle', 'USA', 'F', 92, 'long', 1],
  ['Lynn', 'Jennings', 'USA', 'F', 93, 'xc', 1],
  // Britain and Ireland
  ['Mo', 'Farah', 'GBR', 'M', 96, 'long', 1, 'd'], ['Josh', 'Kerr', 'GBR', 'M', 94, 'mid'],
  ['Jake', 'Wightman', 'GBR', 'M', 92, 'mid'], ['George', 'Mills', 'GBR', 'M', 90, 'long'],
  ['Neil', 'Gourley', 'GBR', 'M', 90, 'mid'], ['Max', 'Burgin', 'GBR', 'M', 91, '800'],
  ['Sebastian', 'Coe', 'GBR', 'M', 95, '800', 1], ['Steve', 'Ovett', 'GBR', 'M', 94, 'mid', 1],
  ['Steve', 'Cram', 'GBR', 'M', 93, 'mid', 1], ['Emile', 'Cairess', 'GBR', 'M', 89, 'road'],
  ['Paula', 'Radcliffe', 'GBR', 'F', 97, 'road', 1], ['Laura', 'Muir', 'GBR', 'F', 93, 'mid'],
  ['Keely', 'Hodgkinson', 'GBR', 'F', 95, '800'], ['Georgia', 'Bell', 'GBR', 'F', 91, 'mid'],
  ['Eilish', 'McColgan', 'GBR', 'F', 92, 'long'], ['Liz', 'McColgan', 'GBR', 'F', 94, 'long', 1],
  ['Kelly', 'Holmes', 'GBR', 'F', 94, '800', 1, 'm'], ['Jemma', 'Reekie', 'GBR', 'F', 90, '800'],
  ['Eamonn', 'Coghlan', 'IRL', 'M', 93, 'mid', 1], ['John', 'Treacy', 'IRL', 'M', 92, 'xc', 1],
  ['Andrew', 'Coscoran', 'IRL', 'M', 89, 'mid'], ['Brian', 'Fay', 'IRL', 'M', 88, 'long'],
  ['Sonia', "O'Sullivan", 'IRL', 'F', 95, 'long', 1], ['Ciara', 'Mageean', 'IRL', 'F', 92, 'mid'],
  ['Sarah', 'Healy', 'IRL', 'F', 90, 'mid'], ['Fionnuala', 'McCormack', 'IRL', 'F', 89, 'xc'],
  ['Catherina', 'McKiernan', 'IRL', 'F', 92, 'xc', 1],
  // Europe
  ['Jakob', 'Ingebrigtsen', 'NOR', 'M', 96, 'mid'], ['Henrik', 'Ingebrigtsen', 'NOR', 'M', 91, 'mid'],
  ['Filip', 'Ingebrigtsen', 'NOR', 'M', 91, 'mid'], ['Narve', 'Gilje Nordås', 'NOR', 'M', 90, 'mid'],
  ['Sondre', 'Nordstad Moen', 'NOR', 'M', 89, 'road'],
  ['Grete', 'Waitz', 'NOR', 'F', 95, 'road', 1], ['Ingrid', 'Kristiansen', 'NOR', 'F', 95, 'long', 1],
  ['Karoline', 'Bjerkeli Grøvdal', 'NOR', 'F', 91, 'long'],
  ['Mohamed', 'Katir', 'ESP', 'M', 91, 'long', 0, 'm'], ['Adel', 'Mechaal', 'ESP', 'M', 90, 'mid', 0, 'm'],
  ['Mario', 'García', 'ESP', 'M', 90, 'mid'], ['Fermín', 'Cacho', 'ESP', 'M', 93, 'mid', 1],
  ['Thierry', 'Ndikumwenayo', 'ESP', 'M', 90, 'long', 0, 'd'],
  ['Marta', 'García', 'ESP', 'F', 90, 'long'], ['Marta', 'Pérez', 'ESP', 'F', 89, 'mid'],
  ['Esther', 'Guerrero', 'ESP', 'F', 88, 'mid'],
  ['Jimmy', 'Gressier', 'FRA', 'M', 90, 'long'], ['Azeddine', 'Habz', 'FRA', 'M', 90, 'mid', 0, 'm'],
  ['Mahiedine', 'Mekhissi', 'FRA', 'M', 93, 'steeple', 1, 'm'], ['Gabriel', 'Tual', 'FRA', 'M', 90, '800', 0, 'm'],
  ['Alessia', 'Zarbo', 'FRA', 'F', 88, 'long'], ['Agathe', 'Guillemot', 'FRA', 'F', 89, 'mid'],
  // Bahrain
  ['Birhanu', 'Balew', 'BRN', 'M', 89, 'long', 0, 'd'], ['Abraham', 'Cheroben', 'BRN', 'M', 89, 'road', 0, 'd'],
  ['Winfred', 'Yavi', 'BRN', 'F', 94, 'steeple', 0, 'd'], ['Kalkidan', 'Gezahegne', 'BRN', 'F', 91, 'long', 0, 'd'],
  ['Maryam', 'Jamal', 'BRN', 'F', 92, 'mid', 1, 'd'], ['Eunice', 'Kirwa', 'BRN', 'F', 89, 'road', 0, 'd'],
  // Australia, Japan and Canada
  ['Stewart', 'McSweyn', 'AUS', 'M', 90, 'mid'], ['Ollie', 'Hoare', 'AUS', 'M', 91, 'mid'],
  ['Peter', 'Bol', 'AUS', 'M', 90, '800', 0, 'd'], ['Craig', 'Mottram', 'AUS', 'M', 91, 'long', 1],
  ['Ron', 'Clarke', 'AUS', 'M', 94, 'long', 1], ['Herb', 'Elliott', 'AUS', 'M', 95, 'mid', 1],
  ['Jack', 'Rayner', 'AUS', 'M', 89, 'long'],
  ['Jessica', 'Hull', 'AUS', 'F', 94, 'mid'], ['Linden', 'Hall', 'AUS', 'F', 91, 'mid'],
  ['Georgia', 'Griffith', 'AUS', 'F', 90, 'mid'], ['Rose', 'Davies', 'AUS', 'F', 89, 'long'],
  ['Genevieve', 'Gregson', 'AUS', 'F', 89, 'steeple'], ['Catriona', 'Bisset', 'AUS', 'F', 90, '800'],
  ['Lisa', 'Martin', 'AUS', 'F', 92, 'road', 1],
  ['Ryuji', 'Miura', 'JPN', 'M', 90, 'steeple'], ['Suguru', 'Osako', 'JPN', 'M', 90, 'road'],
  ['Yuki', 'Kawauchi', 'JPN', 'M', 88, 'road'], ['Toshihiko', 'Seko', 'JPN', 'M', 92, 'road', 1],
  ['Nozomi', 'Tanaka', 'JPN', 'F', 91, 'long'], ['Hitomi', 'Niiya', 'JPN', 'F', 90, 'long'],
  ['Ririka', 'Hironaka', 'JPN', 'F', 90, 'long'], ['Mizuki', 'Noguchi', 'JPN', 'F', 93, 'road', 1],
  ['Naoko', 'Takahashi', 'JPN', 'F', 93, 'road', 1],
  ['Mohammed', 'Ahmed', 'CAN', 'M', 92, 'long', 0, 'd'], ['Marco', 'Arop', 'CAN', 'M', 93, '800', 0, 'd'],
  ['Justyn', 'Knight', 'CAN', 'M', 90, 'long', 0, 'd'], ['Cameron', 'Levins', 'CAN', 'M', 90, 'road'],
  ['Jean-Simon', 'Desgagnés', 'CAN', 'M', 89, 'steeple'],
  ['Gabriela', 'DeBues-Stafford', 'CAN', 'F', 91, 'mid'], ['Natasha', 'Wodak', 'CAN', 'F', 89, 'road'],
];
