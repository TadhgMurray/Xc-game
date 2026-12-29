// Name pools and programs. Every athlete, coach, high school and club is invented;
// the college programs are real schools (see COLLEGES).

// Elite national teams (their runners' names: NATION_NAMES in namePools.js).
export const NATIONS = {
  KEN: { name: 'Kenya', colors: ['#c8102e', '#111111', '#ffffff'] },
  ETH: { name: 'Ethiopia', colors: ['#078930', '#fcdd09', '#da121a'] },
  UGA: { name: 'Uganda', colors: ['#000000', '#fcdc04', '#d90000'] },
  ERI: { name: 'Eritrea', colors: ['#4189dd', '#ea0437', '#12ad2b'] },
  USA: { name: 'United States', colors: ['#0a3161', '#ffffff', '#b31942'] },
  GBR: { name: 'Great Britain', colors: ['#012169', '#ffffff', '#c8102e'] },
  ESP: { name: 'Spain', colors: ['#aa151b', '#f1bf00', '#aa151b'] },
  FRA: { name: 'France', colors: ['#002395', '#ffffff', '#ed2939'] },
  AUS: { name: 'Australia', colors: ['#00843d', '#ffcd00', '#012169'] },
  JPN: { name: 'Japan', colors: ['#ffffff', '#bc002d', '#111111'] },
  CAN: { name: 'Canada', colors: ['#d52b1e', '#ffffff', '#d52b1e'] },
  NOR: { name: 'Norway', colors: ['#ba0c2f', '#ffffff', '#00205b'] },
  BRN: { name: 'Bahrain', colors: ['#ce1126', '#ffffff', '#ce1126'] },
  IRL: { name: 'Ireland', colors: ['#169b62', '#ffffff', '#ff883e'] },
};

// The countries at the Europeans: the ten with the best senior teams there in December 2026, men and women (those above, and
// these, who race only there).
export const EUROPE_ONLY = {
  BEL: { name: 'Belgium', colors: ['#fdda24', '#ef3340', '#111111'] },
  ITA: { name: 'Italy', colors: ['#0066b3', '#ffffff', '#009246'] },
  POR: { name: 'Portugal', colors: ['#da291c', '#046a38', '#ffe900'] },
  SWE: { name: 'Sweden', colors: ['#fecc02', '#006aa7', '#fecc02'] },
  NED: { name: 'Netherlands', colors: ['#f36c21', '#ffffff', '#21468b'] },
};
export const EUROPE = ['GBR', 'ESP', 'FRA', 'NOR', 'IRL', ...Object.keys(EUROPE_ONLY)];

// Fictional high schools by region. [name, short, primary, secondary]
export const HS_TEAMS = {
  Northeast: [['North Ridge', 'NRDG', '#13294b', '#f2a900'], ['St. Brendan\'s', 'STBR', '#7a1f2b', '#f2f2f2'], ['Hudson Valley', 'HUDV', '#1d6b44', '#ffffff'], ['Fox Chapel Hollow', 'FOXH', '#c4512d', '#1d1d1b'], ['Bayside Prep', 'BAYP', '#1f5fa8', '#ffffff'], ['Lakeland Regional', 'LAKE', '#3b2a6b', '#d9b54a'], ['Mill Creek', 'MILL', '#0f5257', '#f4d35e'], ['Briar Hill', 'BRIA', '#6b2737', '#e7c8a0'], ['Kingsbridge', 'KING', '#2c2c2c', '#e3412b'], ['Harbor Point', 'HARB', '#0c4a6e', '#e2e8f0'], ['Ridgefield West', 'RIDW', '#7c2d12', '#fde68a'], ['Pine Grove', 'PINE', '#14532d', '#d1fae5'],
    ['Granite Ridge', 'GRNR', '#374151', '#f97316'], ['Quarry Hill', 'QRRY', '#1e3a8a', '#fca5a5'], ['Elmwood Regional', 'ELMW', '#065f46', '#fde047'], ['St. Columba', 'STCO', '#1e40af', '#fefce8'], ['Brookside', 'BRKS', '#9f1239', '#ffffff'], ['Willow Bend', 'WBND', '#4d7c0f', '#f7fee7'], ['Three Bridges', 'TBRG', '#7c3aed', '#fde68a'], ['East Harbor', 'EHRB', '#0e7490', '#fef3c7']],
  California: [['Canyon Crest', 'CANC', '#0e7490', '#ffffff'], ['Arroyo Seco', 'ARRY', '#7f1d1d', '#e5e5e5'], ['Pacific Heights', 'PACH', '#0f766e', '#f5f5f4'], ['Golden Valley', 'GOLD', '#a16207', '#1c1917'], ['San Gabriel Catholic', 'SGCA', '#581c87', '#fafaf9'], ['Coyote Hills', 'COYO', '#57534e', '#f97316'], ['Del Mar Ridge', 'DELM', '#075985', '#fde047'], ['Redlands Grove', 'REDL', '#b91c1c', '#ffffff'], ['Ventana', 'VENT', '#365314', '#ecfccb'], ['Laguna Pines', 'LAGU', '#1e40af', '#e0f2fe'],
    ['Oak Canyon', 'OAKN', '#166534', '#fef08a'], ['Santa Lucia', 'SLUC', '#1d4ed8', '#fde047'], ['Bluff Point', 'BLUF', '#334155', '#38bdf8'], ['Seaview', 'SEAV', '#0369a1', '#ffffff'], ['Mission Bay', 'MSBY', '#1e3a8a', '#fbbf24'], ['Kern River', 'KERN', '#9a3412', '#fff7ed'], ['Sequoia Ridge', 'SEQR', '#14532d', '#d9f99d'], ['Monterey Coast', 'MCST', '#0c4a6e', '#fde68a'], ['San Joaquin Valley', 'SJQV', '#7c2d12', '#fef3c7'], ['Point Reyes Prep', 'PRYS', '#334155', '#f97316']],
  Southwest: [['Mesa Verde', 'MESA', '#9a3412', '#fef3c7'], ['Sierra Vista', 'SIER', '#1e3a8a', '#fbbf24'], ['Sunridge', 'SUNR', '#c2410c', '#fff7ed'], ['Desert Springs', 'DSPR', '#a16207', '#0f172a'], ['Juniper Flats', 'JUNI', '#0f766e', '#fde68a'], ['Copper Basin', 'COPB', '#9a3412', '#e5e7eb'], ['Saguaro Ridge', 'SAGR', '#166534', '#fde047'], ['Red Mesa', 'REDM', '#991b1b', '#fef2f2'], ['Sandia Peaks', 'SNDP', '#1e40af', '#fca5a5'], ['Wasatch Front', 'WSCH', '#0f172a', '#e2e8f0'],
    ['Front Range', 'FRNG', '#4c1d95', '#fde68a'], ['Pikes Peak Academy', 'PIKE', '#14532d', '#ffffff'], ['Rio Grande', 'RIOG', '#b45309', '#1c1917'], ['Superstition Hills', 'SUPH', '#7f1d1d', '#fbbf24'], ['Bonneville', 'BONN', '#0e7490', '#f8fafc'], ['Painted Desert', 'PNTD', '#c2410c', '#0c4a6e'], ['Silver State', 'SLVS', '#475569', '#e0f2fe'], ['Ponderosa', 'POND', '#365314', '#fef9c3'], ['High Desert', 'HDST', '#a16207', '#ffffff'], ['Cottonwood Canyon', 'CTWD', '#1d4ed8', '#fef08a']],
  Northwest: [['Cascade Falls', 'CASC', '#14532d', '#facc15'], ['Willamette Central', 'WILL', '#7c2d12', '#ffffff'], ['Timberline', 'TIMB', '#1f2937', '#22c55e'], ['Columbia River', 'COLR', '#1e3a8a', '#e5e7eb'], ['Hood View', 'HOOD', '#4c1d95', '#f5f3ff'], ['Rainier Prep', 'RAIN', '#0f766e', '#ccfbf1'], ['Douglas Fir', 'DFIR', '#3f6212', '#fef9c3'], ['Puget Sound Academy', 'PUGT', '#0c4a6e', '#f97316'], ['Siuslaw', 'SIUS', '#991b1b', '#fef2f2'], ['Bend Highlands', 'BEND', '#1e293b', '#38bdf8'], ['Spokane Valley', 'SPOK', '#9a3412', '#1c1917'], ['Coos Harbor', 'COOS', '#065f46', '#ffffff'],
    ['Cedar Hollow', 'CEDH', '#14532d', '#fca5a5'], ['Alder Creek', 'ALDR', '#78350f', '#fef3c7'], ['Silver Falls', 'SILV', '#475569', '#f8fafc'], ['North Fork', 'NFRK', '#1e3a8a', '#f97316'], ['Ridgeline', 'RDGL', '#6d28d9', '#ffffff'], ['Elk Prairie', 'ELKP', '#365314', '#fde047'], ['Hemlock', 'HEML', '#064e3b', '#a7f3d0'], ['Kestrel Point', 'KEST', '#991b1b', '#fde68a']],
  Midwest: [['Prairie View', 'PRVW', '#92400e', '#fef3c7'], ['Lakeshore', 'LKSH', '#1d4ed8', '#ffffff'], ['St. Ignatius North', 'IGNA', '#7f1d1d', '#facc15'], ['Cedar Rapids West', 'CEDR', '#14532d', '#f0fdf4'], ['Three Rivers', 'THRV', '#1e1b4b', '#e0e7ff'], ['Oak Creek', 'OAKC', '#3f3f46', '#f59e0b'], ['Maple Heights', 'MAPL', '#b91c1c', '#fef2f2'], ['Northfield', 'NFLD', '#0f172a', '#93c5fd'], ['Harvest Hills', 'HARV', '#a16207', '#422006'], ['Kettle Moraine', 'KETL', '#166534', '#fde68a'], ['Saint Paul Academy', 'STPA', '#4c1d95', '#fef08a'], ['Great Plains', 'GRPL', '#78350f', '#ffffff'],
    ['Bur Oak', 'BURO', '#166534', '#fef9c3'], ['Elm Valley', 'ELMV', '#1e40af', '#ffffff'], ['Sandhill', 'SAND', '#a16207', '#1c1917'], ['Fairview Central', 'FAIR', '#9f1239', '#fde68a'], ['Lake Holloway', 'LKHL', '#0c4a6e', '#bae6fd'], ['Ironwood', 'IRON', '#27272a', '#ef4444'], ['Bluestem', 'BLST', '#1d4ed8', '#facc15'], ['Twin Lakes', 'TWNL', '#0f766e', '#ffffff']],
  Heartland: [['Black Hills', 'BLKH', '#111827', '#facc15'], ['Missouri Valley', 'MOVL', '#1e3a8a', '#ffffff'], ['Sioux River', 'SIOX', '#7f1d1d', '#fde68a'], ['Platte River', 'PLAT', '#166534', '#f0fdf4'], ['Flint Hills', 'FLNT', '#6d28d9', '#fef3c7'], ['Red River North', 'RRVN', '#b91c1c', '#111827'], ['Driftless', 'DRFT', '#0f766e', '#fde047'], ['Lake Superior', 'LSUP', '#0c4a6e', '#e0f2fe'], ['Prairie Rose', 'PRRS', '#9f1239', '#fff1f2'], ['Loess Hills', 'LOES', '#78350f', '#fef3c7'],
    ['Iron Range', 'IRNR', '#27272a', '#f97316'], ['Wapsipinicon', 'WAPS', '#1d4ed8', '#fbbf24'], ['Northwoods', 'NWDS', '#14532d', '#fde68a'], ['Coulee Region', 'COUL', '#4c1d95', '#ffffff'], ['Sandhills Central', 'SDHC', '#a16207', '#1c1917'], ['Kaw Valley', 'KAWV', '#1e40af', '#fca5a5'], ['Pheasant Ridge', 'PHSR', '#9a3412', '#ecfccb'], ['Bluff Country', 'BLFC', '#334155', '#fde047'], ['Arrowhead', 'ARRW', '#065f46', '#ffffff'], ['Cedar Prairie', 'CDPR', '#7c2d12', '#e5e7eb']],
  South: [['Brazos Valley', 'BRAZ', '#7f1d1d', '#ffffff'], ['Hill Country', 'HILC', '#14532d', '#fde68a'], ['Pecos', 'PECO', '#b45309', '#111827'], ['Ozark Highlands', 'OZRK', '#1e3a8a', '#fbbf24'], ['Bayou Teche', 'BAYU', '#4c1d95', '#fde047'], ['Red River South', 'RRVS', '#b91c1c', '#e5e7eb'], ['Piney Woods', 'PINW', '#166534', '#ffffff'], ['Gulf Coast', 'GULF', '#0369a1', '#fef3c7'], ['Lone Oak', 'LOAK', '#57534e', '#f97316'], ['Cross Timbers', 'XTIM', '#78350f', '#fef9c3'],
    ['Delta Central', 'DELT', '#0f766e', '#ffffff'], ['Arbuckle', 'ARBK', '#9f1239', '#fde68a'], ['Caddo Lake', 'CADO', '#065f46', '#fde047'], ['Blackland Prairie', 'BLKP', '#111827', '#ef4444'], ['Guadalupe', 'GUAD', '#1d4ed8', '#ffffff'], ['Llano Estacado', 'LLAN', '#a16207', '#0c4a6e'], ['Natchez Trace', 'NATZ', '#7c2d12', '#e0f2fe'], ['Ouachita', 'OUAC', '#6d28d9', '#fef3c7'], ['Trinity Valley', 'TRIN', '#0c4a6e', '#fca5a5'], ['San Jacinto', 'SJAC', '#c2410c', '#ffffff']],
  Southeast: [['Blue Ridge', 'BLRG', '#1e3a8a', '#e0f2fe'], ['Piedmont', 'PIED', '#7f1d1d', '#fde68a'], ['Low Country', 'LOWC', '#0f766e', '#ffffff'], ['Tidewater', 'TIDE', '#0c4a6e', '#fbbf24'], ['Chattahoochee', 'CHAT', '#b91c1c', '#111827'], ['Smoky Mountain', 'SMKY', '#475569', '#f97316'], ['Bluegrass', 'BLUG', '#1d4ed8', '#ffffff'], ['Shenandoah', 'SHEN', '#14532d', '#fef3c7'], ['Sea Island', 'SEAI', '#0369a1', '#fde047'], ['Palmetto', 'PALM', '#4c1d95', '#fef08a'],
    ['Magnolia', 'MAGN', '#9f1239', '#ffffff'], ['Cumberland Gap', 'CUMB', '#78350f', '#fde68a'], ['Suwannee', 'SUWN', '#065f46', '#fca5a5'], ['Chesapeake', 'CHES', '#1e40af', '#fef3c7'], ['Outer Banks', 'OBNK', '#0e7490', '#f8fafc'], ['Live Oak', 'LVOK', '#166534', '#fde047'], ['Appalachian', 'APPL', '#27272a', '#facc15'], ['Coastal Plain', 'CSTP', '#c2410c', '#e0f2fe'], ['Tar River', 'TARR', '#7c2d12', '#ffffff'], ['Wiregrass', 'WIRE', '#a16207', '#14532d']],
};

// Real NCAA Division I cross country programs (2026 season). Names and school
// colors only: no logos or nicknames. Coaches and athletes are invented.
// [name, short, color1, color2, men's prestige, women's prestige, NCAA region, conference]
// Prestige is 1–100 and follows recent results; it also sets how strong the roster is; 0 means the school has no team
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
  ['Oklahoma State', 'OKST', '#ff7300', '#000000', 94, 88, 'South Central', 'big12'],
  ['Iowa State', 'ISU', '#c8102e', '#f1be48', 91, 86, 'Midwest', 'big12'],
  ['Colorado', 'COLO', '#000000', '#cfb87c', 91, 86, 'Mountain', 'big12'],
  ['Utah', 'UTAH', '#cc0000', '#ffffff', 0, 85, 'Mountain', 'big12'],
  ['West Virginia', 'WVU', '#002855', '#eaaa00', 0, 93, 'Mid-Atlantic', 'big12'],
  ['Texas Tech', 'TTU', '#cc0000', '#000000', 78, 76, 'South Central', 'big12'],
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
  ['Boise State', 'BOIS', '#0033a0', '#d64309', 77, 84, 'Mountain', 'pac12'],
  ['Washington State', 'WAST', '#981e32', '#5e6a71', 76, 83, 'West', 'pac12'],
  ['Oregon State', 'ORST', '#dc4405', '#000000', 0, 78, 'West', 'pac12'],
  // Mountain West
  ['New Mexico', 'UNM', '#ba0c2f', '#a7a8aa', 96, 92, 'Mountain', 'mw'],
  ['Air Force', 'AFA', '#003087', '#8a8d8f', 82, 80, 'Mountain', 'mw'],
  ['Wyoming', 'WYO', '#492f24', '#ffc425', 80, 74, 'Mountain', 'mw'],
  ['UTEP', 'UTEP', '#041e42', '#ff8200', 76, 70, 'Mountain', 'mw'],
  ['UC Davis', 'UCD', '#022851', '#ffbf00', 70, 72, 'West', 'mw'],
  // American
  ['Tulsa', 'TLSA', '#002d72', '#c8102e', 84, 76, 'South Central', 'american'],
  ['Tulane', 'TULN', '#006747', '#418fde', 82, 80, 'South Central', 'american'],
  ['Rice', 'RICE', '#00205b', '#c1c6c8', 73, 73, 'South Central', 'american'],
  ['Wichita State', 'WICH', '#000000', '#ffc217', 72, 72, 'Midwest', 'american'],
  ['UTSA', 'UTSA', '#0c2340', '#f15a22', 70, 70, 'South Central', 'american'],
];

// Real NCAA Division II and III and NAIA cross country programs, in the same style: names and school
// colors only, invented coaches and athletes. A row adds the division and the division's own region
// (NCAA Division II and III each have their own; the NAIA has none, so it is ''). The seventh field is
// still the geographic NCAA region, which sets travel and runners' names.
// [name, short, color1, color2, men's prestige, women's prestige, NCAA region, conference, division, division region]
// Prestige is on the same 1-100 scale as Division I: the best small programs sit around the
// weaker Division I ones, most a good deal lower.
export const SMALL_COLLEGES = [
  // Division II: RMAC
  ['Adams State', 'ADST', '#006341', '#ffffff', 72, 70, 'Mountain', 'rmac', 'D2', 'South Central'],
  ['Colorado Mines', 'CSM', '#21314d', '#92a2bd', 71, 66, 'Mountain', 'rmac', 'D2', 'South Central'],
  ['Western Colorado', 'WCU', '#8a1538', '#9ea2a2', 70, 68, 'Mountain', 'rmac', 'D2', 'South Central'],
  ['CSU Pueblo', 'CSUP', '#ce1126', '#002d62', 58, 58, 'Mountain', 'rmac', 'D2', 'South Central'],
  // GLIAC
  ['Grand Valley State', 'GVSU', '#0065a4', '#000000', 70, 72, 'Great Lakes', 'gliac', 'D2', 'Midwest'],
  ['Michigan Tech', 'MTU', '#000000', '#ffcd00', 60, 62, 'Great Lakes', 'gliac', 'D2', 'Midwest'],
  ['Saginaw Valley State', 'SVSU', '#cc0033', '#003399', 56, 56, 'Great Lakes', 'gliac', 'D2', 'Midwest'],
  ['Ferris State', 'FER', '#b5121b', '#ffc72c', 58, 56, 'Great Lakes', 'gliac', 'D2', 'Midwest'],
  // G-MAC
  ['Hillsdale', 'HILL', '#00205b', '#ffffff', 60, 62, 'Great Lakes', 'gmac', 'D2', 'Midwest'],
  ['Tiffin', 'TIFF', '#002d72', '#ffc72c', 59, 58, 'Great Lakes', 'gmac', 'D2', 'Midwest'],
  ['Cedarville', 'CEDV', '#003da5', '#ffc72c', 58, 60, 'Great Lakes', 'gmac', 'D2', 'Midwest'],
  // NSIC
  ['Augustana (S.D.)', 'AUGS', '#002855', '#fdb913', 60, 60, 'Midwest', 'nsic', 'D2', 'Central'],
  ['Minnesota State', 'MNSU', '#4f2d7f', '#ffc72c', 62, 64, 'Midwest', 'nsic', 'D2', 'Central'],
  ['Minnesota Duluth', 'UMD', '#7a0019', '#ffcc33', 58, 60, 'Midwest', 'nsic', 'D2', 'Central'],
  ['Winona State', 'WINO', '#5d2a8c', '#ffffff', 54, 56, 'Midwest', 'nsic', 'D2', 'Central'],
  // MIAA
  ['Missouri Southern', 'MOSO', '#006a4e', '#ffc82e', 60, 58, 'Midwest', 'miaa', 'D2', 'Central'],
  ['Pittsburg State', 'PGST', '#9e1b32', '#ffb81c', 60, 58, 'Midwest', 'miaa', 'D2', 'Central'],
  ['Central Missouri', 'UCM', '#cf102d', '#000000', 56, 56, 'Midwest', 'miaa', 'D2', 'Central'],
  // CCAA
  ['Chico State', 'CHIC', '#9d2235', '#ffffff', 64, 66, 'West', 'ccaa', 'D2', 'West'],
  ['Cal Poly Pomona', 'CPP', '#1e4d2b', '#ffb81c', 60, 62, 'West', 'ccaa', 'D2', 'West'],
  ['Stanislaus State', 'CSUS', '#a6192e', '#ffd100', 56, 58, 'West', 'ccaa', 'D2', 'West'],
  // GNAC
  ['Western Washington', 'WWU', '#003f87', '#ffffff', 62, 66, 'West', 'gnac', 'D2', 'West'],
  ['Alaska Anchorage', 'UAA', '#00583d', '#ffc425', 62, 64, 'West', 'gnac', 'D2', 'West'],
  ['Seattle Pacific', 'SPU', '#7a1f2b', '#ffffff', 56, 60, 'West', 'gnac', 'D2', 'West'],
  // PSAC
  ['Shippensburg', 'SHIP', '#c8102e', '#003da5', 62, 66, 'Mid-Atlantic', 'psac', 'D2', 'Atlantic'],
  ['Slippery Rock', 'SRU', '#006747', '#ffffff', 60, 58, 'Mid-Atlantic', 'psac', 'D2', 'Atlantic'],
  ['Indiana (Pa.)', 'IUP', '#9e1b32', '#808080', 56, 56, 'Mid-Atlantic', 'psac', 'D2', 'Atlantic'],
  // Gulf South
  ['West Florida', 'UWF', '#004c97', '#009a44', 60, 58, 'South', 'gsc', 'D2', 'South'],
  ['Valdosta State', 'VAL', '#c8102e', '#000000', 52, 54, 'South', 'gsc', 'D2', 'South'],
  ['Lee', 'LEE', '#002f6c', '#a6192e', 58, 58, 'South', 'gsc', 'D2', 'South'],
  // Division III: NESCAC
  ['Williams', 'WMS', '#500082', '#fdcc09', 62, 62, 'Northeast', 'nescac', 'D3', 'New England'],
  ['Middlebury', 'MIDD', '#0d395f', '#ffffff', 60, 62, 'Northeast', 'nescac', 'D3', 'New England'],
  ['Amherst', 'AMH', '#3f1f69', '#ffffff', 58, 58, 'Northeast', 'nescac', 'D3', 'New England'],
  ['Tufts', 'TUFT', '#3e8ede', '#512f2e', 58, 56, 'Northeast', 'nescac', 'D3', 'New England'],
  ['Connecticut College', 'CONN', '#002f5f', '#ffffff', 50, 59, 'Northeast', 'nescac', 'D3', 'New England'],
  // UAA
  ['Washington U.', 'WASH', '#a51417', '#007360', 62, 66, 'Midwest', 'uaa', 'D3', 'Midwest'],
  ['Chicago', 'UCHI', '#800000', '#ffffff', 58, 62, 'Great Lakes', 'uaa', 'D3', 'Midwest'],
  ['Emory', 'EMRY', '#012169', '#f2a900', 54, 58, 'Southeast', 'uaa', 'D3', 'South/Southeast'],
  ['Case Western Reserve', 'CWRU', '#0a304e', '#a6a6a6', 52, 52, 'Great Lakes', 'uaa', 'D3', 'Great Lakes'],
  // Centennial
  ['Johns Hopkins', 'JHU', '#002d72', '#000000', 58, 66, 'Mid-Atlantic', 'centennial', 'D3', 'Mid-Atlantic'],
  ['Haverford', 'HAV', '#8b0000', '#000000', 58, 58, 'Mid-Atlantic', 'centennial', 'D3', 'Mid-Atlantic'],
  ['Dickinson', 'DSON', '#c8102e', '#ffffff', 54, 58, 'Mid-Atlantic', 'centennial', 'D3', 'Mid-Atlantic'],
  // MIAC
  ['Carleton', 'CARL', '#a6192e', '#f1be48', 60, 58, 'Midwest', 'miac', 'D3', 'Central'],
  ['St. Olaf', 'STO', '#000000', '#f1be48', 58, 58, 'Midwest', 'miac', 'D3', 'Central'],
  ['Gustavus Adolphus', 'GUST', '#000000', '#ffc72c', 56, 56, 'Midwest', 'miac', 'D3', 'Central'],
  // WIAC
  ['Wisconsin-La Crosse', 'UWL', '#8a1538', '#a2aaad', 62, 60, 'Great Lakes', 'wiac', 'D3', 'Central'],
  ['Wisconsin-Eau Claire', 'UWEC', '#00205b', '#ffc72c', 58, 60, 'Great Lakes', 'wiac', 'D3', 'Central'],
  ['Wisconsin-Oshkosh', 'UWO', '#000000', '#ffc72c', 56, 54, 'Great Lakes', 'wiac', 'D3', 'Central'],
  // SCIAC
  ['Pomona-Pitzer', 'PP', '#0057b8', '#f68026', 60, 56, 'West', 'sciac', 'D3', 'West'],
  ['Claremont-Mudd-Scripps', 'CMS', '#861f41', '#f1be48', 58, 58, 'West', 'sciac', 'D3', 'West'],
  ['Occidental', 'OXY', '#ff6600', '#000000', 50, 50, 'West', 'sciac', 'D3', 'West'],
  // MIAA (Michigan)
  ['Calvin', 'CALV', '#8c2131', '#f3cd00', 56, 60, 'Great Lakes', 'miaam', 'D3', 'Great Lakes'],
  ['Hope', 'HOPE', '#f46a1f', '#002244', 54, 58, 'Great Lakes', 'miaam', 'D3', 'Great Lakes'],
  ['Albion', 'ALB', '#4b2e83', '#f1be48', 46, 48, 'Great Lakes', 'miaam', 'D3', 'Great Lakes'],
  // CCIW
  ['North Central (Ill.)', 'NCC', '#b5121b', '#ffffff', 64, 58, 'Great Lakes', 'cciw', 'D3', 'Midwest'],
  ['Wheaton (Ill.)', 'WHTN', '#f47b20', '#002855', 56, 58, 'Great Lakes', 'cciw', 'D3', 'Midwest'],
  ['Illinois Wesleyan', 'IWU', '#00843d', '#ffffff', 54, 52, 'Great Lakes', 'cciw', 'D3', 'Midwest'],
  // American Rivers
  ['Wartburg', 'WART', '#f47b20', '#000000', 58, 60, 'Midwest', 'arc', 'D3', 'Central'],
  ['Loras', 'LORA', '#522d80', '#f2a900', 56, 60, 'Midwest', 'arc', 'D3', 'Central'],
  ['Luther', 'LUTH', '#0b3d91', '#ffffff', 56, 56, 'Midwest', 'arc', 'D3', 'Central'],
  // NAIA: Cascade
  ['Southern Oregon', 'SOU', '#c8102e', '#000000', 58, 58, 'West', 'ccc', 'NAIA', ''],
  ['College of Idaho', 'CIDA', '#5e2d79', '#f2a900', 56, 58, 'West', 'ccc', 'NAIA', ''],
  ['Oregon Tech', 'OIT', '#003865', '#ffc72c', 54, 56, 'West', 'ccc', 'NAIA', ''],
  // Crossroads
  ['Indiana Wesleyan', 'INWU', '#a6192e', '#000000', 62, 60, 'Great Lakes', 'crossroads', 'NAIA', ''],
  ['Taylor', 'TAYL', '#4b2e83', '#f2a900', 58, 58, 'Great Lakes', 'crossroads', 'NAIA', ''],
  ['Huntington', 'HUNT', '#00563f', '#ffffff', 56, 52, 'Great Lakes', 'crossroads', 'NAIA', ''],
  // GPAC
  ['Dordt', 'DORD', '#000000', '#f2a900', 56, 56, 'Midwest', 'gpac', 'NAIA', ''],
  ['Doane', 'DOAN', '#f47b20', '#000000', 50, 52, 'Midwest', 'gpac', 'NAIA', ''],
  ['Concordia (Neb.)', 'CONC', '#002d72', '#ffffff', 50, 50, 'Midwest', 'gpac', 'NAIA', ''],
  // Mid-South
  ['Lindsey Wilson', 'LWC', '#002d72', '#ffffff', 56, 54, 'Southeast', 'midsouth', 'NAIA', ''],
  ['Cumberlands', 'UCUM', '#7a1f2b', '#ffffff', 54, 52, 'Southeast', 'midsouth', 'NAIA', ''],
  ['Campbellsville', 'CVL', '#003da5', '#a2aaad', 52, 52, 'Southeast', 'midsouth', 'NAIA', ''],
];

// Academics and campus life for every college, 1-100, by short. These are the game's own ratings
// (a mix of selectivity and reputation for academics; the social scene, the town and the outdoors
// for campus life), not anyone's published ranking.
/** @type {Record<string, [number, number]>} */
export const SCHOOL_TRAITS = {
  ORE: [72, 88], UW: [84, 82], WIS: [86, 95], MICH: [92, 94], MSU: [74, 84], IND: [76, 90], IOWA: [72, 84],
  MINN: [80, 78], PSU: [78, 92], BYU: [74, 70], OKST: [64, 78], ISU: [70, 80], COLO: [78, 92], UTAH: [74, 82],
  WVU: [62, 82], TTU: [64, 78], ASU: [70, 86], ARK: [66, 84], ALA: [66, 90], MISS: [62, 90], TEX: [88, 94],
  TAMU: [80, 90], FLA: [88, 92], TENN: [72, 88], ND: [94, 90], SYR: [80, 82], STAN: [99, 86], NCST: [80, 80],
  WAKE: [88, 76], UVA: [92, 88], LOU: [66, 72], UNC: [92, 92], DUKE: [97, 86], FSU: [78, 88], GTWN: [94, 84],
  NOVA: [86, 80], PROV: [76, 72], BUT: [74, 74], UCON: [80, 76], HARV: [99, 82], PRIN: [99, 78], COR: [96, 80],
  YALE: [99, 82], CLMB: [98, 80], PENN: [98, 84], NAU: [60, 78], MTST: [64, 80], WEB: [56, 60], UNCO: [58, 66],
  MONT: [64, 82], CLST: [70, 84], GONZ: [78, 80], USU: [62, 68], BOIS: [62, 76], WAST: [68, 72], ORST: [70, 74],
  UNM: [62, 66], AFA: [88, 50], WYO: [62, 68], UTEP: [54, 58], UCD: [84, 74], TLSA: [74, 64], TULN: [86, 88],
  RICE: [95, 72], WICH: [58, 60], UTSA: [56, 60],
  ADST: [56, 64], CSM: [92, 70], WCU: [62, 82], CSUP: [54, 56], GVSU: [68, 76], MTU: [82, 66], SVSU: [56, 58],
  FER: [58, 60], HILL: [86, 62], TIFF: [54, 54], CEDV: [74, 64], AUGS: [72, 66], MNSU: [60, 70], UMD: [66, 74],
  WINO: [60, 68], MOSO: [54, 56], PGST: [56, 62], UCM: [56, 60], CHIC: [62, 84], CPP: [72, 64], CSUS: [58, 56],
  WWU: [72, 82], UAA: [58, 60], SPU: [72, 68], SHIP: [58, 62], SRU: [60, 66], IUP: [58, 66], UWF: [62, 72],
  VAL: [54, 64], LEE: [62, 60],
  WMS: [98, 74], MIDD: [96, 76], AMH: [98, 72], TUFT: [95, 78], CONN: [89, 72], WASH: [96, 80], UCHI: [98, 70], EMRY: [94, 76],
  CWRU: [90, 64], JHU: [98, 70], HAV: [95, 66], DSON: [86, 68], CARL: [95, 74], STO: [86, 70], GUST: [82, 66],
  UWL: [72, 80], UWEC: [72, 76], UWO: [64, 66], PP: [97, 78], CMS: [97, 74], OXY: [88, 76], CALV: [80, 64],
  HOPE: [80, 70], ALB: [72, 56], NCC: [78, 64], WHTN: [84, 62], IWU: [82, 64], WART: [74, 64], LORA: [70, 60],
  LUTH: [78, 64],
  SOU: [62, 74], CIDA: [74, 64], OIT: [70, 58], INWU: [66, 62], TAYL: [74, 70], HUNT: [62, 56], DORD: [70, 60],
  DOAN: [66, 60], CONC: [64, 58], LWC: [54, 54], UCUM: [54, 54], CVL: [54, 54],
};

// Real American clubs and training groups with men and women racing, each checked to be going in December 2026. Names and
// about the colors they race in: what a club pays or asks in the game is the game's own.
// [name, code, shirt, trim, size (3 the biggest contracts, 1 the smallest), where]
/** @type {[string, string, string, string, number, string][]} */
export const PRO_CLUBS = [
  ['On Athletics Club', 'OAC', '#f4f4f2', '#111111', 3, 'Boulder, Colorado'], ['Swoosh TC', 'SWO', '#111111', '#f4f4f2', 3, 'Oregon, Arizona and Utah'],
  ['HOKA NAZ Elite', 'NAZ', '#1aa3dc', '#111111', 3, 'Flagstaff, Arizona'], ['Brooks Beasts Track Club', 'BBT', '#12305c', '#2a9db0', 3, 'Seattle, Washington'],
  ['Puma Elite Running', 'PEL', '#f5b81c', '#111111', 3, 'Chapel Hill, North Carolina'], ['Dark Sky Distance', 'DSD', '#f0743e', '#1a1a1a', 3, 'Flagstaff, Arizona'],
  ['Hansons-Brooks Distance Project', 'HBD', '#d8232a', '#111111', 2, 'Rochester Hills, Michigan'], ['Boston Athletic Association', 'BAA', '#ffd200', '#111111', 2, 'Boston, Massachusetts'],
  ['Atlanta Track Club', 'ATC', '#e0312f', '#ffffff', 2, 'Atlanta, Georgia'], ['Minnesota Distance Elite', 'MDE', '#14284b', '#76bc43', 2, 'Minneapolis, Minnesota'],
  ['New York Athletic Club', 'NYAC', '#ffffff', '#c8102e', 2, 'New York City'], ['Peninsula Distance Club', 'PDC', '#4f9a47', '#ffffff', 1, 'Redwood City, California'],
  ['GRC Tracksmith', 'GRC', '#0b4db3', '#ffffff', 1, 'Washington, D.C.'], ['Garden State Track Club', 'GSTC', '#1a1a1a', '#f2ea1c', 1, 'New Jersey'],
  ['Driftless Distance Project', 'DDP', '#1a1a1a', '#e84fa8', 1, 'Southwest Wisconsin'], ['HOKA Aggies Running Club', 'ARC', '#22307a', '#ffffff', 1, 'Northern California'],
  ['New Balance Boston', 'NBB', '#c8102e', '#e9ecef', 3, 'Boston, Massachusetts'], ['Saucony', 'SAUC', '#ffffff', '#e8562a', 2, 'All over the United States'], // (Saucony's runners each live and train where they like)
];

// English clubs that race the National at Parliament Hill: each had a full senior team, men and women, at the 2026 one. Names,
// and about the colors listed in its program. [name, code, shirt, trim, pattern]
/** @type {[string, string, string, string, import('../sim/types.js').KitStyle][]} */
export const ENGLISH_CLUBS = [
  ['Tonbridge AC', 'TON', '#f4f4f2', '#1f4fa3', 'stripe'], ['Leeds City AC', 'LDS', '#1f4fa3', '#f2b01e', 'sash'],
  ['Salford Harriers', 'SFD', '#c8102e', '#ffffff', 'sash'], ['Herne Hill Harriers', 'HHH', '#c8102e', '#111111', 'stripe'],
  ['Aldershot, Farnham & District AC', 'AFD', '#ffffff', '#14723c', 'band'], ['Gateshead Harriers', 'GAT', '#ffffff', '#c8102e', 'band'],
  ['Morpeth Harriers', 'MPH', '#1d4fc4', '#ffffff', 'band'], ['Thames Hare & Hounds', 'THH', '#ffffff', '#111111', 'sash'],
  ['Sale Harriers Manchester', 'SHM', '#14723c', '#ffffff', 'band'], ['Thames Valley Harriers', 'TVH', '#7fb8e6', '#111111', 'plain'],
];
