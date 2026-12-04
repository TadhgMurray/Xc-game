// The courses. Each profile is a stylised approximation of the real venue:
// named sections, elevation keypoints (metres) and surface, laid out over one lap.
// Races longer than a lap run extra laps; shorter ones start part-way round so
// every race finishes in the same chute.

export const TERRAIN = {
  grass: { label: 'Grass', cost: 1.0, mudBase: 0.35 },
  dirt: { label: 'Dirt trail', cost: 0.99, mudBase: 0.5 },
  woods: { label: 'Wooded trail', cost: 1.01, mudBase: 0.55 },
  mud: { label: 'Mud', cost: 1.0, mudBase: 1.0 },
  paved: { label: 'Paved', cost: 0.97, mudBase: 0.0 },
  gravel: { label: 'Gravel', cost: 1.0, mudBase: 0.1 },
  sand: { label: 'Sand', cost: 1.1, mudBase: 0.0 },
};

// s: [start, end, name, terrain, width(m)]
export const COURSES = [
  {
    id: 'vcp', name: 'Van Cortlandt Park', place: 'The Bronx, New York', country: 'USA', region: 'Northeast',
    blurb: 'The oldest cross country course in America. A mile of open Flats, then the Cow Path, the bridge over the parkway and the Back Hills, where Cemetery Hill waits.',
    meets: 'Manhattan Invitational · NYC city championships · Ivy League heps',
    lap: 5000, mud: 0.25, temp: 12, weather: 'clear',
    elev: [[0, 14], [1100, 15], [1250, 24], [1400, 28], [1600, 29], [1900, 41], [2100, 34], [2400, 46], [2700, 42], [2950, 58], [3100, 61], [3300, 47], [3500, 33], [3700, 28], [3820, 21], [3950, 15], [5000, 14]],
    s: [[0, 1100, 'The Flats', 'grass', 55], [1100, 1400, 'Cow Path', 'dirt', 4], [1400, 1600, 'The Bridge', 'paved', 3.5], [1600, 2700, 'Back Hills', 'woods', 4], [2700, 3100, 'Cemetery Hill', 'woods', 3.5], [3100, 3500, 'Back Hills descent', 'woods', 4], [3500, 3700, 'The Bridge', 'paved', 3.5], [3700, 3950, 'Cow Path', 'dirt', 4.5], [3950, 5000, 'The Flats', 'grass', 30]],
    features: [{ at: 1500, type: 'bridge', len: 70 }, { at: 3600, type: 'bridge', len: 70 }],
    landmarks: [{ kind: 'house', at: [24, 100], base: 14 }],
    map: [[8, 86], [40, 88], [70, 86], [80, 78], [72, 70], [56, 62], [52, 52], [58, 40], [70, 30], [62, 16], [46, 12], [34, 22], [40, 34], [48, 46], [46, 56], [38, 64], [22, 70], [10, 76], [8, 84]],
    theme: { sky: ['#7fa9d6', '#e9dcc4'], sun: [0.78, 0.3, '#fff1cf'], backdrop: 'city', back: '#9aa7b4', trees: 'autumn', grass: '#6f8f3f', rough: '#5a7a35', dirt: '#8a6a48', crowd: 0.9, leaves: true },
  },
  {
    id: 'mtsac', name: 'Mt. SAC', place: 'Walnut, California', country: 'USA', region: 'West',
    blurb: 'Dry hills above the Valley Loop. Poop-out Hill arrives early, the Switchbacks bend you double, and Reservoir Hill is the climb everyone remembers.',
    meets: 'Mt. SAC Cross Country Invitational · Southern Section finals',
    lap: 4715, dist: { hs: 4715 }, mud: 0, temp: 26, weather: 'clear',
    elev: [[0, 200], [600, 198], [1300, 201], [1480, 222], [1800, 214], [2100, 220], [2600, 239], [2850, 255], [3100, 266], [3400, 240], [3700, 205], [4715, 200]],
    s: [[0, 600, 'Start Field', 'grass', 45], [600, 1300, 'Valley Loop', 'grass', 8], [1300, 1500, 'Poop-out Hill', 'dirt', 4], [1500, 2100, 'Back Hills', 'dirt', 5], [2100, 2600, 'Switchbacks', 'dirt', 3], [2600, 3100, 'Reservoir Hill', 'dirt', 4], [3100, 3700, 'The Descent', 'dirt', 5], [3700, 4715, 'Valley Finish', 'grass', 12]],
    features: [],
    landmarks: [{ kind: 'stadium', at: [30, 102], base: 198 }],
    map: [[10, 84], [36, 88], [58, 82], [72, 70], [66, 58], [78, 50], [70, 42], [82, 34], [72, 26], [80, 16], [60, 12], [44, 20], [36, 34], [26, 46], [30, 60], [18, 70], [10, 80]],
    theme: { sky: ['#5c95d8', '#f4e6c8'], sun: [0.3, 0.18, '#fff7e0'], backdrop: 'mountains', back: '#9a8fa0', trees: 'eucalyptus', grass: '#b59a52', rough: '#a3874a', dirt: '#b08a5c', crowd: 0.7, heat: true },
  },
  {
    id: 'franklin', name: 'Franklin Park', place: 'Boston, Massachusetts', country: 'USA', region: 'Northeast',
    blurb: 'Out across the Playstead, into the Wilderness, then up Bear Cage Hill past the old zoo walls. A Boston institution since the 1910s.',
    meets: 'New England championships · Coaches Invitational',
    lap: 5000, mud: 0.35, temp: 10, weather: 'overcast',
    elev: [[0, 40], [900, 40], [1200, 48], [1500, 44], [1900, 52], [2300, 46], [2450, 56], [2600, 63], [2900, 52], [3200, 44], [4100, 42], [5000, 40]],
    s: [[0, 900, 'The Playstead', 'grass', 55], [900, 1500, 'Into the Wilderness', 'woods', 4], [1500, 2300, 'The Wilderness', 'woods', 4], [2300, 2600, 'Bear Cage Hill', 'woods', 3.5], [2600, 3200, 'Wilderness return', 'woods', 4], [3200, 4100, 'Golf course edge', 'grass', 10], [4100, 5000, 'The Playstead', 'grass', 30]],
    features: [],
    landmarks: [{ kind: 'stadium', at: [28, 98], base: 40 }],
    map: [[12, 82], [44, 84], [64, 78], [76, 64], [84, 48], [78, 32], [64, 20], [50, 24], [56, 38], [48, 50], [34, 46], [24, 56], [28, 70], [14, 78]],
    theme: { sky: ['#8796a8', '#d9d6cc'], sun: [0.65, 0.25, '#f3ecdc'], backdrop: 'citysmall', back: '#9da3aa', trees: 'autumn', grass: '#6a8740', rough: '#56713a', dirt: '#7c6047', crowd: 0.8, leaves: true },
  },
  {
    id: 'holmdel', name: 'Holmdel Park', place: 'Holmdel, New Jersey', country: 'USA', region: 'Northeast',
    blurb: 'Fast fields, then the plunge into the Bowl and the long, steep pull back out. Course records here are a New Jersey obsession.',
    meets: 'Shore Coaches Invitational · NJSIAA Meet of Champions',
    lap: 5000, mud: 0.3, temp: 11, weather: 'clear',
    elev: [[0, 60], [800, 56], [1400, 55], [1700, 31], [2050, 58], [3000, 55], [3200, 45], [3500, 62], [4300, 58], [5000, 60]],
    s: [[0, 800, 'Start Field', 'grass', 55], [800, 1400, 'Woods Loop', 'woods', 5], [1400, 1700, 'Into the Bowl', 'grass', 8], [1700, 2050, 'Bowl Hill', 'grass', 6], [2050, 3000, 'Ridge Trail', 'woods', 5], [3000, 3500, 'Back Climb', 'woods', 5], [3500, 4300, 'Woods Return', 'woods', 5], [4300, 5000, 'Finish Fields', 'grass', 25]],
    features: [],
    landmarks: [{ kind: 'barn', at: [102, 72], base: 58 }],
    map: [[10, 80], [38, 86], [60, 80], [72, 66], [86, 60], [88, 44], [76, 38], [70, 24], [52, 14], [36, 22], [42, 36], [30, 48], [20, 60], [12, 74]],
    theme: { sky: ['#6f9fd3', '#efe2c8'], sun: [0.82, 0.22, '#fff2d2'], backdrop: 'rolling', back: '#8fa08a', trees: 'autumn', grass: '#6c8d3c', rough: '#577534', dirt: '#866649', crowd: 0.8, leaves: true },
  },
  {
    id: 'balboa', name: 'Balboa Park', place: 'San Diego, California', country: 'USA', region: 'West',
    blurb: 'Morley Field and the canyons below it. For decades the national high school final came down to who could still run on the last climb out.',
    meets: 'National high school championships (1979–2020s) · San Diego Section',
    lap: 5000, mud: 0, temp: 20, weather: 'clear',
    elev: [[0, 100], [700, 98], [1400, 76], [1800, 100], [2300, 97], [2700, 96], [3000, 80], [3300, 82], [3700, 104], [5000, 100]],
    s: [[0, 700, 'Morley Field', 'grass', 45], [700, 1400, 'Canyon Trail', 'dirt', 4], [1400, 1800, 'Canyon Climb', 'dirt', 4], [1800, 2700, 'Mesa Trail', 'dirt', 5], [2700, 3300, 'Second Canyon', 'dirt', 4], [3300, 3700, 'The Climb Out', 'dirt', 4], [3700, 5000, 'Morley Field', 'grass', 25]],
    features: [],
    landmarks: [{ kind: 'ctower', dir: 225, dist: 1100, base: 95 }],
    map: [[14, 80], [40, 84], [62, 78], [74, 62], [70, 46], [80, 30], [64, 18], [46, 24], [52, 40], [38, 50], [24, 44], [16, 58], [14, 74]],
    theme: { sky: ['#4f8fd6', '#f2e8d2'], sun: [0.25, 0.32, '#fff6dc'], backdrop: 'mesa', back: '#b7a58c', trees: 'palm', grass: '#8aa04f', rough: '#9d8a55', dirt: '#c5a074', crowd: 0.7 },
  },
  {
    id: 'glendoveer', name: 'Glendoveer', place: 'Portland, Oregon', country: 'USA', region: 'Northwest',
    blurb: 'Flat on paper, savage in December. Rain, standing water, bogs churned to soup and hay bales to hurdle under the Douglas firs.',
    meets: 'National high school team championships · Northwest regionals',
    lap: 5000, mud: 0.9, temp: 6, weather: 'rain',
    elev: [[0, 33], [800, 32], [1300, 35], [1700, 33], [2200, 34], [2600, 36], [3300, 33], [4000, 34], [4500, 32], [5000, 33]],
    s: [[0, 800, 'Start Straight', 'grass', 55], [800, 1700, 'Fairway Loop', 'grass', 10], [1700, 2200, 'The Bog', 'mud', 8], [2200, 2500, 'Hay Bale Row', 'grass', 8], [2500, 3300, 'Under the Firs', 'grass', 8], [3300, 4000, 'Second Bog', 'mud', 8], [4000, 5000, 'Finish Straight', 'mud', 20]],
    features: [{ at: 2300, type: 'hay' }, { at: 2420, type: 'hay' }, { at: 4420, type: 'hay' }],
    map: [[10, 70], [44, 74], [70, 70], [86, 56], [80, 40], [62, 32], [70, 18], [48, 12], [30, 20], [38, 34], [24, 44], [14, 56], [10, 66]],
    theme: { sky: ['#6b737c', '#a7aca9'], sun: [0.5, 0.2, '#d8dad5'], backdrop: 'firs', back: '#5f6c66', trees: 'conifer', grass: '#4e7a3a', rough: '#3e6531', dirt: '#5d4632', crowd: 0.8 },
  },
  {
    id: 'lavern', name: 'LaVern Gibson', place: 'Terre Haute, Indiana', country: 'USA', region: 'Midwest',
    blurb: 'Built for cross country and nothing else: wide, flat, and fast, with a long home straight where national titles are lost in the last 200 metres.',
    meets: 'NCAA Division I championships · Pre-Nationals · Indiana state finals',
    lap: 2000, mud: 0.3, temp: 6, weather: 'overcast',
    elev: [[0, 160], [400, 160], [800, 162], [1200, 161], [1600, 159], [2000, 160]],
    s: [[0, 400, 'Start Field', 'grass', 80], [400, 1200, 'North Loop', 'grass', 14], [1200, 1600, 'Far Turn', 'grass', 12], [1600, 2000, 'Home Straight', 'grass', 18]],
    features: [],
    landmarks: [{ kind: 'barn', at: [-8, 46], base: 160 }],
    map: [[10, 70], [40, 74], [70, 70], [88, 56], [86, 34], [66, 22], [40, 22], [22, 32], [30, 48], [50, 54], [30, 62], [12, 66]],
    theme: { sky: ['#8c949c', '#cfc9bd'], sun: [0.6, 0.3, '#ece6d6'], backdrop: 'plains', back: '#8f978c', trees: 'bare', grass: '#7a8a46', rough: '#6b7640', dirt: '#6e5a44', crowd: 1 },
  },
  {
    id: 'zimmer', name: 'Thomas Zimmer Course', place: 'Madison, Wisconsin', country: 'USA', region: 'Midwest',
    blurb: 'Golf-course grass on the University Ridge. The rollers never let you settle and the big hill comes just as the race starts to hurt.',
    meets: 'Wisconsin early-season invitational · Big Ten · NCAA championships',
    lap: 4000, mud: 0.15, temp: 10, weather: 'clear',
    elev: [[0, 300], [600, 302], [1000, 310], [1400, 304], [1900, 322], [2300, 316], [2700, 320], [3300, 302], [4000, 300]],
    s: [[0, 600, 'Start Field', 'grass', 70], [600, 1400, 'The Rollers', 'grass', 12], [1400, 1900, 'The Big Hill', 'grass', 10], [1900, 2700, 'The Ridge', 'grass', 10], [2700, 3300, 'Back Downhill', 'grass', 10], [3300, 4000, 'Home Stretch', 'grass', 16]],
    features: [],
    landmarks: [{ kind: 'barn', at: [98, 88], base: 298 }],
    map: [[10, 78], [42, 84], [70, 78], [84, 62], [72, 48], [84, 34], [70, 18], [46, 14], [30, 24], [44, 38], [30, 52], [16, 62], [10, 74]],
    theme: { sky: ['#5e98dc', '#ece5d0'], sun: [0.72, 0.28, '#fff4d8'], backdrop: 'rolling', back: '#93a58c', trees: 'autumn', grass: '#6d9640', rough: '#5e8238', dirt: '#806247', crowd: 0.9, leaves: true },
  },
  {
    id: 'parliament', name: 'Parliament Hill', place: 'Hampstead Heath, London', country: 'GBR', region: 'Europe',
    blurb: 'Hundreds of runners charge straight up the hill from the gun, the city skyline behind them. Then it is mud, more mud, and the hill again each lap.',
    meets: 'English National Cross Country Championships',
    lap: 4000, dist: { proM: 12000, proW: 8000 }, mud: 0.95, temp: 5, weather: 'drizzle',
    elev: [[0, 70], [250, 84], [500, 98], [1300, 92], [1700, 72], [2300, 66], [2800, 96], [3500, 95], [4000, 70]],
    s: [[0, 500, 'The Start Hill', 'grass', 80], [500, 1300, 'Across the Heath', 'mud', 7], [1300, 1700, 'Into the Woods', 'mud', 5], [1700, 2300, 'The Bottoms', 'mud', 6], [2300, 2800, 'Kite Hill', 'grass', 7], [2800, 3500, 'Heath Top', 'mud', 7], [3500, 4000, 'Down to the Finish', 'grass', 12]],
    features: [],
    landmarks: [{ kind: 'london', dir: 165, dist: 6000, base: 20, zoom: 2.2 }],
    map: [[12, 84], [30, 66], [44, 50], [62, 44], [80, 36], [86, 20], [66, 12], [48, 22], [40, 34], [26, 32], [16, 46], [24, 62], [14, 78]],
    theme: { sky: ['#7d8590', '#bfc0b8'], sun: [0.4, 0.3, '#e2e0d8'], backdrop: 'london', back: '#8d939a', trees: 'bare', grass: '#5d7a3b', rough: '#4c6732', dirt: '#5a4330', crowd: 1, breath: true },
  },
  {
    id: 'holyrood', name: 'Holyrood Park', place: 'Edinburgh, Scotland', country: 'GBR', region: 'Europe',
    blurb: 'A short, brutal loop under Arthur\'s Seat: straight up Haggis Knowe, round the crags, through Hunter\'s Bog and back to the loch.',
    meets: 'Great Edinburgh Cross Country (2005–2018)',
    lap: 2000, mud: 0.6, temp: 3, weather: 'clear',
    elev: [[0, 60], [300, 62], [550, 90], [700, 86], [1100, 76], [1300, 70], [1500, 66], [2000, 60]],
    s: [[0, 300, 'Start Meadow', 'grass', 45], [300, 700, 'Haggis Knowe', 'grass', 6], [700, 1100, 'Under the Crags', 'grass', 6], [1100, 1500, 'Hunter\'s Bog', 'mud', 7], [1500, 2000, 'Lochside', 'grass', 14]],
    features: [],
    landmarks: [{ kind: 'arthur', dir: 95, dist: 1500, base: 40 }],
    map: [[14, 80], [30, 62], [38, 44], [58, 30], [78, 34], [86, 52], [72, 66], [52, 74], [34, 84], [16, 84]],
    theme: { sky: ['#6e9cd0', '#e8dcc6'], sun: [0.2, 0.42, '#fff0cc'], backdrop: 'crag', back: '#8f8778', trees: 'bare', grass: '#6c8344', rough: '#5c6f3c', dirt: '#6b5440', crowd: 0.8, breath: true },
  },
  {
    id: 'moesgaard', name: 'Moesgaard', place: 'Aarhus, Denmark', country: 'DEN', region: 'Europe',
    blurb: 'The 2019 world championships ran up and over the museum\'s grass roof, then down through forest mud and a deep pit by the coast.',
    meets: 'World Cross Country Championships 2019',
    lap: 2000, mud: 0.8, temp: 7, weather: 'overcast',
    elev: [[0, 40], [300, 42], [480, 56], [620, 66], [660, 66], [800, 44], [1200, 36], [1450, 34], [1700, 40], [2000, 40]],
    s: [[0, 300, 'Start Field', 'grass', 45], [300, 660, 'The Museum Roof', 'grass', 9], [660, 800, 'Off the Roof', 'grass', 8], [800, 1200, 'Forest Trail', 'woods', 5], [1200, 1450, 'The Mud Pit', 'mud', 7], [1450, 1700, 'Coastal Meadow', 'grass', 10], [1700, 2000, 'Finish Straight', 'grass', 16]],
    features: [{ at: 300, type: 'roof', len: 500 }, { at: 1320, type: 'water', len: 20 }],
    landmarks: [{ kind: 'house', at: [98, 42], base: 45, wall: '#e6dfd2', roof: '#3a3a3a' }],
    map: [[12, 76], [30, 64], [42, 46], [60, 40], [76, 50], [86, 66], [70, 80], [50, 86], [30, 84], [14, 80]],
    theme: { sky: ['#7a8c9e', '#cfd2cc'], sun: [0.55, 0.26, '#eef0ea'], backdrop: 'sea', back: '#8d9ea6', trees: 'conifer', grass: '#5f8740', rough: '#4f7337', dirt: '#5e4a36', crowd: 1, breath: true },
  },
  {
    id: 'bathurst', name: 'Mount Panorama', place: 'Bathurst, Australia', country: 'AUS', region: 'Pacific',
    blurb: 'The 2023 world championships went up the motor-racing mountain in the February heat: a wall of a climb, hay bales, a mud pit and the run down Pit Straight.',
    meets: 'World Cross Country Championships 2023',
    lap: 2000, mud: 0.35, temp: 30, weather: 'clear',
    elev: [[0, 680], [300, 682], [520, 700], [700, 713], [900, 706], [1300, 684], [1600, 680], [2000, 680]],
    s: [[0, 300, 'Start Straight', 'grass', 50], [300, 700, 'The Mountain Climb', 'dirt', 8], [700, 900, 'Hay Bales', 'grass', 8], [900, 1300, 'Steep Descent', 'dirt', 8], [1300, 1600, 'The Mud Pit', 'mud', 8], [1600, 2000, 'Pit Straight', 'paved', 18]],
    features: [{ at: 760, type: 'hay' }, { at: 840, type: 'hay' }, { at: 1400, type: 'water', len: 18 }],
    landmarks: [{ kind: 'pits', at: [28, 100], base: 680 }],
    map: [[10, 82], [24, 64], [34, 44], [50, 28], [70, 22], [84, 36], [80, 54], [68, 68], [48, 80], [26, 86], [10, 82]],
    theme: { sky: ['#3f84d6', '#f6e4c2'], sun: [0.45, 0.12, '#fffbe8'], backdrop: 'raceway', back: '#a69a7a', trees: 'eucalyptus', grass: '#b2a35a', rough: '#a08f50', dirt: '#b5805a', crowd: 0.9, heat: true },
  },
  {
    id: 'cinque', name: 'Cinque Mulini', place: 'San Vittore Olona, Italy', country: 'ITA', region: 'Europe',
    blurb: 'One of the oldest races in the sport, run since 1933 through the yards and buildings of the old mills on the Olona. Mist, mud and cobbles.',
    meets: 'Campaccio-season classic · World Athletics cross country tour',
    lap: 2500, mud: 0.45, temp: 4, weather: 'fog',
    elev: [[0, 192], [400, 193], [520, 190], [700, 191], [1300, 195], [1500, 193], [2000, 196], [2200, 192], [2500, 192]],
    s: [[0, 400, 'Village Start', 'grass', 30], [400, 700, 'The First Mill', 'paved', 4], [700, 1300, 'Olona Meadows', 'grass', 8], [1300, 1500, 'Mill Yard', 'paved', 4], [1500, 2000, 'Poplar Field', 'mud', 8], [2000, 2200, 'The Last Mill', 'paved', 4], [2200, 2500, 'Finish Meadow', 'grass', 20]],
    features: [{ at: 560, type: 'mill' }, { at: 1400, type: 'mill' }, { at: 2100, type: 'mill' }],
    landmarks: [{ kind: 'church', dir: 10, dist: 650, base: 192 }],
    map: [[12, 70], [30, 62], [44, 66], [60, 56], [78, 52], [86, 36], [70, 24], [50, 28], [36, 20], [20, 30], [24, 48], [12, 62]],
    theme: { sky: ['#a9aea8', '#d6d4cb'], sun: [0.5, 0.3, '#f0eee4'], backdrop: 'farms', back: '#a7aba1', trees: 'poplar', grass: '#6b8442', rough: '#5c733b', dirt: '#6d5846', crowd: 0.9, breath: true },
  },
];

export const courseById = (id) => COURSES.find((c) => c.id === id);

export const DIVISIONS = {
  hsB: { label: 'High school boys', short: 'HS Boys', sex: 'M', dist: 5000, tier: 'hs', key: 'hs' },
  hsG: { label: 'High school girls', short: 'HS Girls', sex: 'F', dist: 5000, tier: 'hs', key: 'hs' },
  colM: { label: 'College men', short: 'NCAA Men', sex: 'M', dist: 8000, tier: 'college', key: 'colM' },
  colW: { label: 'College women', short: 'NCAA Women', sex: 'F', dist: 6000, tier: 'college', key: 'colW' },
  proM: { label: 'Senior men', short: 'Senior Men', sex: 'M', dist: 10000, tier: 'pro', key: 'proM' },
  proW: { label: 'Senior women', short: 'Senior Women', sex: 'F', dist: 10000, tier: 'pro', key: 'proW' },
};

export function raceDistance(course, divKey, override) {
  if (override) return override;
  const d = DIVISIONS[divKey];
  return course.dist?.[divKey] ?? course.dist?.[d.key] ?? d.dist;
}

export function courseStats(course) {
  let gain = 0;
  for (let i = 1; i < course.elev.length; i++) gain += Math.max(0, course.elev[i][1] - course.elev[i - 1][1]);
  const perKm = gain / (course.lap / 1000);
  const mud = course.mud;
  const heat = Math.max(0, course.temp - 18) / 12;
  const score = Math.min(10, 1 + perKm / 6 + mud * 3 + heat * 1.5 + (course.s.filter((x) => x[4] < 5).length) * 0.25);
  return { gain: Math.round(gain), perKm: Math.round(perKm), difficulty: Math.round(score * 10) / 10 };
}
