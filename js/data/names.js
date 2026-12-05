// Name pools and programmes. Every athlete, coach, high school and club is invented;
// the college programmes are real schools (see COLLEGES).

export const FIRST_M = ['Aiden', 'Liam', 'Noah', 'Mateo', 'Owen', 'Caleb', 'Ethan', 'Isaac', 'Jonah', 'Luca', 'Miles', 'Rowan', 'Silas', 'Theo', 'Wes', 'Eli', 'Gavin', 'Hugo', 'Jude', 'Kai', 'Leo', 'Marcus', 'Nico', 'Oscar', 'Reid', 'Sam', 'Tomas', 'Victor', 'Wyatt', 'Zach', 'Adrian', 'Brady', 'Colin', 'Dante', 'Emmett', 'Finn', 'Grant', 'Hayes', 'Ivan', 'Jalen', 'Kieran', 'Lucas', 'Malik', 'Nate', 'Parker', 'Quinn', 'Rafael', 'Shane', 'Tristan', 'Andre', 'Ben', 'Cole', 'Diego', 'Evan', 'Felix', 'Gabe', 'Henry', 'Jack', 'Kofi', 'Logan', 'Max', 'Omar', 'Pablo', 'Ryan', 'Sean', 'Tyler', 'Will', 'Xavier', 'Yusuf'];
export const FIRST_F = ['Ava', 'Maya', 'Nora', 'Isla', 'Clara', 'Elena', 'Grace', 'Hazel', 'Ivy', 'June', 'Kate', 'Lena', 'Mia', 'Naomi', 'Olive', 'Piper', 'Quinn', 'Rosa', 'Sadie', 'Tess', 'Uma', 'Vera', 'Willa', 'Zoe', 'Abby', 'Bella', 'Cora', 'Daisy', 'Emma', 'Fiona', 'Gemma', 'Hana', 'Iris', 'Jade', 'Keira', 'Lucy', 'Mara', 'Nina', 'Opal', 'Paige', 'Riley', 'Sofia', 'Talia', 'Valeria', 'Wren', 'Ximena', 'Yara', 'Amara', 'Brynn', 'Celia', 'Dana', 'Erin', 'Faith', 'Greta', 'Holly', 'Ines', 'Josie', 'Kenna', 'Laila', 'Megan', 'Nell', 'Orla', 'Ruby', 'Sasha', 'Tara'];
export const LAST = ['Adams', 'Alvarez', 'Bauer', 'Bennett', 'Brennan', 'Brooks', 'Callahan', 'Carver', 'Castillo', 'Chen', 'Cole', 'Costa', 'Dalton', 'Delgado', 'Dunn', 'Ellis', 'Farrell', 'Fischer', 'Flores', 'Foster', 'Gallagher', 'Garcia', 'Grady', 'Hale', 'Harper', 'Hayes', 'Hughes', 'Iverson', 'Jensen', 'Kane', 'Keller', 'Kim', 'Larsen', 'Lopez', 'Lynch', 'Maddox', 'Moreno', 'Murphy', 'Nash', 'Nguyen', 'Novak', 'O\'Brien', 'Okafor', 'Ortiz', 'Park', 'Patel', 'Pierce', 'Quinlan', 'Ramos', 'Reyes', 'Rhodes', 'Riley', 'Rossi', 'Ryan', 'Santos', 'Sawyer', 'Shaw', 'Silva', 'Sloane', 'Stone', 'Sullivan', 'Tanaka', 'Torres', 'Vance', 'Vargas', 'Walsh', 'Ward', 'Weber', 'Whitaker', 'Wilder', 'Wolfe', 'Yates', 'Young', 'Zimmerman', 'Abernathy', 'Bishop', 'Crane', 'Doyle', 'Eriksen', 'Fontaine', 'Garrity', 'Holloway', 'Ingram', 'Kowalski', 'Lindqvist', 'McCray', 'Navarro', 'Okoro', 'Prescott', 'Rourke', 'Strand', 'Thornton', 'Underwood', 'Voss', 'Whelan'];

// Elite national teams: first-name / surname pools per country (invented athletes).
export const NATIONS = {
  KEN: { name: 'Kenya', colors: ['#c8102e', '#111111', '#ffffff'], m: ['Kipchumba', 'Kibet', 'Cheruiyot', 'Kiprono', 'Rotich', 'Kemboi', 'Langat', 'Mutai'], f: ['Chebet', 'Jepkosgei', 'Chepngetich', 'Jerotich', 'Cherono', 'Jepchirchir', 'Chelangat', 'Kirui'], first: { M: ['Dennis', 'Collins', 'Wesley', 'Gideon', 'Edwin', 'Elias', 'Amos', 'Victor'], F: ['Esther', 'Mercy', 'Lilian', 'Naomi', 'Rose', 'Purity', 'Joyce', 'Caroline'] } },
  ETH: { name: 'Ethiopia', colors: ['#078930', '#fcdd09', '#da121a'], m: ['Gebremariam', 'Tadese', 'Wolde', 'Mekonen', 'Girma', 'Tola', 'Abera', 'Kebede'], f: ['Teshome', 'Getachew', 'Alemu', 'Worku', 'Desta', 'Mulugeta', 'Abebe', 'Fikadu'], first: { M: ['Dereje', 'Yared', 'Tesfaye', 'Mulugeta', 'Abel', 'Henok', 'Natnael', 'Biruk'], F: ['Meseret', 'Tigist', 'Genet', 'Birtukan', 'Selam', 'Hirut', 'Mestawet', 'Zeineba'] } },
  UGA: { name: 'Uganda', colors: ['#000000', '#fcdc04', '#d90000'], m: ['Kipsang', 'Ayeko', 'Rungaru', 'Toroitich', 'Musagala', 'Kiprop', 'Chemonges', 'Otim'], f: ['Chemutai', 'Chepkurui', 'Chekwel', 'Chesang', 'Ayikoru', 'Kiprotich', 'Nakato', 'Akello'], first: { M: ['Isaac', 'Peter', 'Moses', 'Brian', 'Emmanuel', 'Andrew', 'Simon', 'Abel'], F: ['Grace', 'Annet', 'Doreen', 'Agnes', 'Joan', 'Brenda', 'Irene', 'Ruth'] } },
  ERI: { name: 'Eritrea', colors: ['#4189dd', '#ea0437', '#12ad2b'], m: ['Ghebreslassie', 'Tesfay', 'Mengis', 'Kidane', 'Teklemariam', 'Berhe'], f: ['Hailu', 'Tesfamariam', 'Weldu', 'Tekle', 'Mehari', 'Yohannes'], first: { M: ['Filmon', 'Robel', 'Yonas', 'Daniel', 'Yemane', 'Samuel'], F: ['Rahel', 'Nazret', 'Saba', 'Helen', 'Luam', 'Senait'] } },
  USA: { name: 'United States', colors: ['#0a3161', '#ffffff', '#b31942'], m: null, f: null },
  GBR: { name: 'Great Britain', colors: ['#012169', '#ffffff', '#c8102e'], m: null, f: null },
  ESP: { name: 'Spain', colors: ['#aa151b', '#f1bf00', '#aa151b'], m: ['Fernández', 'Ruiz', 'Gómez', 'Marín', 'Navarro', 'Ortega'], f: ['Guerrero', 'Pérez', 'Sánchez', 'Díaz', 'Martín', 'Lorenzo'], first: { M: ['Javier', 'Pablo', 'Sergio', 'Álvaro', 'Diego', 'Marcos'], F: ['Marta', 'Carla', 'Lucía', 'Irene', 'Laura', 'Blanca'] } },
  FRA: { name: 'France', colors: ['#002395', '#ffffff', '#ed2939'], m: ['Bedrani', 'Laros', 'Lauvergne', 'Mortier', 'Rivière', 'Fabre'], f: ['Bonnet', 'Lefèvre', 'Martin', 'Roux', 'Garnier', 'Chevalier'], first: { M: ['Antoine', 'Mathieu', 'Julien', 'Romain', 'Louis', 'Théo'], F: ['Alice', 'Margaux', 'Chloé', 'Léa', 'Manon', 'Camille'] } },
  AUS: { name: 'Australia', colors: ['#00843d', '#ffcd00', '#012169'], m: null, f: null },
  JPN: { name: 'Japan', colors: ['#ffffff', '#bc002d', '#111111'], m: ['Tanaka', 'Suzuki', 'Endo', 'Ota', 'Yoshida', 'Mori'], f: ['Nakamura', 'Ishida', 'Kobayashi', 'Ono', 'Sato', 'Inoue'], first: { M: ['Ren', 'Haruto', 'Kazuya', 'Daiki', 'Sora', 'Yuto'], F: ['Nozomi', 'Yuka', 'Rina', 'Mio', 'Haruka', 'Ai'] } },
  CAN: { name: 'Canada', colors: ['#d52b1e', '#ffffff', '#d52b1e'], m: null, f: null },
  NOR: { name: 'Norway', colors: ['#ba0c2f', '#ffffff', '#00205b'], m: ['Solberg', 'Haugen', 'Lunde', 'Dahl', 'Berg', 'Strand'], f: ['Hansen', 'Nilsen', 'Bakken', 'Moen', 'Lie', 'Holm'], first: { M: ['Sondre', 'Magnus', 'Emil', 'Sindre', 'Jonas', 'Henrik'], F: ['Ingrid', 'Thea', 'Silje', 'Hedda', 'Maren', 'Sigrid'] } },
  BRN: { name: 'Bahrain', colors: ['#ce1126', '#ffffff', '#ce1126'], m: ['Yaqoob', 'Salem', 'Hassan', 'Isa', 'Mansoor', 'Rashid'], f: ['Jamal', 'Salem', 'Yousef', 'Hassan', 'Isa', 'Rashid'], first: { M: ['Dawit', 'Abraham', 'Mohammed', 'Ahmed', 'Tariq', 'Khalid'], F: ['Eunice', 'Ruth', 'Mimi', 'Layla', 'Noor', 'Fatima'] } },
  IRL: { name: 'Ireland', colors: ['#169b62', '#ffffff', '#ff883e'], m: null, f: null },
};

// Fictional high schools by region. [name, short, primary, secondary]
export const HS_TEAMS = {
  Northeast: [['North Ridge', 'NRDG', '#13294b', '#f2a900'], ['St. Brendan\'s', 'STBR', '#7a1f2b', '#f2f2f2'], ['Hudson Valley', 'HUDV', '#1d6b44', '#ffffff'], ['Fox Chapel Hollow', 'FOXH', '#c4512d', '#1d1d1b'], ['Bayside Prep', 'BAYP', '#1f5fa8', '#ffffff'], ['Lakeland Regional', 'LAKE', '#3b2a6b', '#d9b54a'], ['Mill Creek', 'MILL', '#0f5257', '#f4d35e'], ['Briar Hill', 'BRIA', '#6b2737', '#e7c8a0'], ['Kingsbridge', 'KING', '#2c2c2c', '#e3412b'], ['Harbor Point', 'HARB', '#0c4a6e', '#e2e8f0'], ['Ridgefield West', 'RIDW', '#7c2d12', '#fde68a'], ['Pine Grove', 'PINE', '#14532d', '#d1fae5']],
  West: [['Mesa Verde', 'MESA', '#9a3412', '#fef3c7'], ['Canyon Crest', 'CANC', '#0e7490', '#ffffff'], ['Sierra Vista', 'SIER', '#1e3a8a', '#fbbf24'], ['Arroyo Seco', 'ARRY', '#7f1d1d', '#e5e5e5'], ['Pacific Heights', 'PACH', '#0f766e', '#f5f5f4'], ['Golden Valley', 'GOLD', '#a16207', '#1c1917'], ['San Gabriel Catholic', 'SGCA', '#581c87', '#fafaf9'], ['Coyote Hills', 'COYO', '#57534e', '#f97316'], ['Del Mar Ridge', 'DELM', '#075985', '#fde047'], ['Redlands Grove', 'REDL', '#b91c1c', '#ffffff'], ['Ventana', 'VENT', '#365314', '#ecfccb'], ['Laguna Pines', 'LAGU', '#1e40af', '#e0f2fe']],
  Northwest: [['Cascade Falls', 'CASC', '#14532d', '#facc15'], ['Willamette Central', 'WILL', '#7c2d12', '#ffffff'], ['Timberline', 'TIMB', '#1f2937', '#22c55e'], ['Columbia River', 'COLR', '#1e3a8a', '#e5e7eb'], ['Hood View', 'HOOD', '#4c1d95', '#f5f3ff'], ['Rainier Prep', 'RAIN', '#0f766e', '#ccfbf1'], ['Douglas Fir', 'DFIR', '#3f6212', '#fef9c3'], ['Puget Sound Academy', 'PUGT', '#0c4a6e', '#f97316'], ['Siuslaw', 'SIUS', '#991b1b', '#fef2f2'], ['Bend Highlands', 'BEND', '#1e293b', '#38bdf8'], ['Spokane Valley', 'SPOK', '#9a3412', '#1c1917'], ['Coos Harbor', 'COOS', '#065f46', '#ffffff']],
  Midwest: [['Prairie View', 'PRVW', '#92400e', '#fef3c7'], ['Lakeshore', 'LKSH', '#1d4ed8', '#ffffff'], ['St. Ignatius North', 'IGNA', '#7f1d1d', '#facc15'], ['Cedar Rapids West', 'CEDR', '#14532d', '#f0fdf4'], ['Three Rivers', 'THRV', '#1e1b4b', '#e0e7ff'], ['Oak Creek', 'OAKC', '#3f3f46', '#f59e0b'], ['Maple Heights', 'MAPL', '#b91c1c', '#fef2f2'], ['Northfield', 'NFLD', '#0f172a', '#93c5fd'], ['Harvest Hills', 'HARV', '#a16207', '#422006'], ['Kettle Moraine', 'KETL', '#166534', '#fde68a'], ['Saint Paul Academy', 'STPA', '#4c1d95', '#fef08a'], ['Great Plains', 'GRPL', '#78350f', '#ffffff']],
};

// Real NCAA Division I cross country programmes (2026 season). Names and school
// colours only: no logos or nicknames. Coaches and athletes are invented.
// [name, short, colour1, colour2, men's prestige, women's prestige, NCAA region, conference]
// Prestige is 1–100 and follows recent results; 0 means the school has no team
// of that sex (West Virginia, Utah and Oregon State run women's cross country only).
export const COLLEGES = [
  // Big Ten
  ['Oregon', 'ORE', '#154733', '#fee123', 85, 89, 'West', 'b1g'],
  ['Washington', 'UW', '#4b2e83', '#b7a57a', 85, 85, 'West', 'b1g'],
  ['Wisconsin', 'WIS', '#c5050c', '#ffffff', 87, 84, 'Great Lakes', 'b1g'],
  ['Michigan', 'MICH', '#00274c', '#ffcb05', 82, 81, 'Great Lakes', 'b1g'],
  ['Michigan State', 'MSU', '#18453b', '#ffffff', 81, 82, 'Great Lakes', 'b1g'],
  ['Indiana', 'IND', '#990000', '#eeedeb', 75, 76, 'Great Lakes', 'b1g'],
  ['Iowa', 'IOWA', '#000000', '#ffcd00', 72, 72, 'Midwest', 'b1g'],
  ['Minnesota', 'MINN', '#7a0019', '#ffcc33', 78, 80, 'Midwest', 'b1g'],
  ['Penn State', 'PSU', '#041e42', '#ffffff', 81, 83, 'Mid-Atlantic', 'b1g'],
  // Big 12
  ['BYU', 'BYU', '#002e5d', '#ffffff', 95, 96, 'Mountain', 'big12'],
  ['Oklahoma State', 'OKST', '#ff7300', '#000000', 94, 88, 'Midwest', 'big12'],
  ['Iowa State', 'ISU', '#c8102e', '#f1be48', 91, 86, 'Midwest', 'big12'],
  ['Colorado', 'COLO', '#000000', '#cfb87c', 91, 86, 'Mountain', 'big12'],
  ['Utah', 'UTAH', '#cc0000', '#ffffff', 0, 85, 'Mountain', 'big12'],
  ['West Virginia', 'WVU', '#002855', '#eaaa00', 0, 93, 'Mid-Atlantic', 'big12'],
  ['Texas Tech', 'TTU', '#cc0000', '#000000', 78, 76, 'Mountain', 'big12'],
  ['Arizona State', 'ASU', '#8c1d40', '#ffc627', 72, 75, 'West', 'big12'],
  // SEC
  ['Arkansas', 'ARK', '#9d2235', '#ffffff', 89, 87, 'South Central', 'sec'],
  ['Alabama', 'ALA', '#9e1b32', '#ffffff', 90, 95, 'South', 'sec'],
  ['Ole Miss', 'MISS', '#14213d', '#ce1126', 86, 80, 'South', 'sec'],
  ['Texas', 'TEX', '#bf5700', '#ffffff', 80, 80, 'South Central', 'sec'],
  ['Texas A&M', 'TAMU', '#500000', '#ffffff', 80, 85, 'South Central', 'sec'],
  ['Florida', 'FLA', '#0021a5', '#fa4616', 78, 87, 'South', 'sec'],
  ['Tennessee', 'TENN', '#ff8200', '#ffffff', 77, 85, 'South', 'sec'],
  // ACC
  ['Notre Dame', 'ND', '#0c2340', '#c99700', 88, 90, 'Great Lakes', 'acc'],
  ['Syracuse', 'SYR', '#f76900', '#000e54', 87, 78, 'Northeast', 'acc'],
  ['Stanford', 'STAN', '#8c1515', '#ffffff', 84, 90, 'West', 'acc'],
  ['NC State', 'NCST', '#cc0000', '#ffffff', 82, 95, 'Southeast', 'acc'],
  ['Wake Forest', 'WAKE', '#000000', '#9e7e38', 85, 78, 'Southeast', 'acc'],
  ['Virginia', 'UVA', '#232d4b', '#f84c1e', 84, 83, 'Southeast', 'acc'],
  ['Louisville', 'LOU', '#ad0000', '#000000', 85, 81, 'Southeast', 'acc'],
  ['North Carolina', 'UNC', '#7bafd4', '#13294b', 79, 85, 'Southeast', 'acc'],
  ['Duke', 'DUKE', '#003087', '#ffffff', 77, 80, 'Southeast', 'acc'],
  ['Florida State', 'FSU', '#782f40', '#ceb888', 76, 82, 'South', 'acc'],
  // Big East
  ['Georgetown', 'GTWN', '#041e42', '#8d817b', 86, 87, 'Mid-Atlantic', 'bigeast'],
  ['Villanova', 'NOVA', '#00205b', '#13b5ea', 83, 84, 'Mid-Atlantic', 'bigeast'],
  ['Providence', 'PROV', '#000000', '#ffffff', 81, 84, 'Northeast', 'bigeast'],
  ['Butler', 'BUT', '#13294b', '#ffffff', 82, 78, 'Great Lakes', 'bigeast'],
  ['UConn', 'UCON', '#000e2f', '#ffffff', 76, 75, 'Northeast', 'bigeast'],
  // Ivy League
  ['Harvard', 'HARV', '#a51c30', '#ffffff', 86, 81, 'Northeast', 'ivy'],
  ['Princeton', 'PRIN', '#e77500', '#121212', 85, 82, 'Mid-Atlantic', 'ivy'],
  ['Cornell', 'COR', '#b31b1b', '#ffffff', 81, 77, 'Northeast', 'ivy'],
  ['Yale', 'YALE', '#00356b', '#ffffff', 80, 76, 'Northeast', 'ivy'],
  ['Columbia', 'CLMB', '#b9d9eb', '#1d4f91', 75, 77, 'Northeast', 'ivy'],
  ['Penn', 'PENN', '#011f5b', '#990000', 74, 74, 'Mid-Atlantic', 'ivy'],
  // Big Sky
  ['Northern Arizona', 'NAU', '#003466', '#ffd200', 93, 88, 'Mountain', 'bigsky'],
  ['Montana State', 'MTST', '#003875', '#f1c400', 81, 80, 'Mountain', 'bigsky'],
  ['Weber State', 'WEB', '#492365', '#ffffff', 81, 81, 'Mountain', 'bigsky'],
  ['Northern Colorado', 'UNCO', '#013c65', '#f6b000', 70, 73, 'Mountain', 'bigsky'],
  ['Montana', 'MONT', '#70002e', '#999999', 70, 70, 'Mountain', 'bigsky'],
  // Pac-12
  ['Colorado State', 'CLST', '#1e4d2b', '#c8c372', 81, 79, 'Mountain', 'pac12'],
  ['Gonzaga', 'GONZ', '#041e42', '#c8102e', 81, 76, 'West', 'pac12'],
  ['Utah State', 'USU', '#0f2439', '#8a8d8f', 78, 79, 'Mountain', 'pac12'],
  ['Boise State', 'BOIS', '#0033a0', '#d64309', 77, 84, 'West', 'pac12'],
  ['Washington State', 'WAST', '#981e32', '#5e6a71', 76, 83, 'West', 'pac12'],
  ['Oregon State', 'ORST', '#dc4405', '#000000', 0, 78, 'West', 'pac12'],
  // Mountain West
  ['New Mexico', 'UNM', '#ba0c2f', '#a7a8aa', 96, 92, 'Mountain', 'mw'],
  ['Air Force', 'AFA', '#003087', '#8a8d8f', 82, 80, 'Mountain', 'mw'],
  ['Wyoming', 'WYO', '#492f24', '#ffc425', 80, 74, 'Mountain', 'mw'],
  ['UTEP', 'UTEP', '#041e42', '#ff8200', 76, 70, 'Mountain', 'mw'],
  ['UC Davis', 'UCD', '#022851', '#ffbf00', 70, 72, 'West', 'mw'],
  // American
  ['Tulsa', 'TLSA', '#002d72', '#c8102e', 84, 76, 'Midwest', 'american'],
  ['Tulane', 'TULN', '#006747', '#418fde', 82, 80, 'South Central', 'american'],
  ['Rice', 'RICE', '#00205b', '#c1c6c8', 73, 73, 'South Central', 'american'],
  ['Wichita State', 'WICH', '#000000', '#ffc217', 72, 72, 'Midwest', 'american'],
  ['UTSA', 'UTSA', '#0c2340', '#f15a22', 70, 70, 'South Central', 'american'],
];

export const PRO_CLUBS = [
  ['Stride Collective', 'STR', '#111111', '#e2231a'], ['Highline Track Club', 'HTC', '#1e3a8a', '#ffffff'], ['Ridgeback Racing', 'RBR', '#14532d', '#f5c400'], ['Northern Lights AC', 'NLA', '#0f766e', '#e0f2fe'],
];
