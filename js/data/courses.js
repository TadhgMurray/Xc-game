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
  track: { label: 'Track', cost: 1.05, mudBase: 0.0, track: true }, // calibrated to real winning times (see README)
};

// s: [start, end, name, terrain, width(m)]
export const COURSES = [
  {
    id: 'vcp', name: 'Van Cortlandt Park', place: 'The Bronx, New York', country: 'USA', region: 'Northeast',
    blurb: 'The oldest cross country course in America. A mile of open Flats, then the Cow Path, the bridge over the parkway and the Back Hills, where Cemetery Hill waits.',
    meets: 'Manhattan Invitational · NYC city championships · Ivy League heps',
    lap: 5000, dist: { hs: 4023 }, mud: 0.25, temp: 12, weather: 'clear', // high school races here are 2.5 miles
    elev: [[0, 10], [121, 12], [202, 13], [242, 13], [363, 10], [423, 9], [464, 9], [585, 9], [625, 8], [665, 8], [706, 8], [806, 8], [907, 8], [988, 9], [1089, 10], [1169, 13], [1270, 16], [1391, 21], [1452, 20], [1593, 15], [1653, 15], [1694, 17], [1774, 24], [1835, 28], [1935, 36], [1996, 37], [2117, 35], [2258, 39], [2298, 41], [2379, 49], [2419, 52], [2480, 53], [2601, 57], [2661, 57], [2742, 59], [2843, 53], [2944, 47], [3044, 44], [3105, 38], [3266, 28], [3367, 31], [3448, 30], [3508, 31], [3609, 34], [3690, 32], [3770, 24], [3891, 23], [3972, 27], [4073, 38], [4194, 41], [4274, 37], [4355, 31], [4476, 18], [4536, 11], [4577, 8], [4698, 7], [4738, 7], [4819, 8], [4919, 9], [5000, 10]],
    s: [[0, 830, 'The Flats', 'grass', 55], [830, 1270, 'Cow Path', 'dirt', 4], [1270, 1390, 'The Bridge', 'paved', 3.5], [1390, 2460, 'Back Hills', 'woods', 4], [2460, 3870, 'Back Hills descent', 'woods', 4], [3870, 4000, 'The Bridge', 'paved', 3.5], [4000, 4360, 'Cemetery Hill', 'woods', 3.5], [4360, 4590, 'Down to the Flats', 'dirt', 4.5], [4590, 5000, 'The Flats', 'grass', 30]],
    features: [{ at: 1330, type: 'bridge', len: 70 }, { at: 3935, type: 'bridge', len: 70 }],
    landmarks: [{ kind: 'house', at: [41, 101], base: 10 }],
    map: [[43.4, 96], [41.2, 95.3], [39.1, 94.7], [37.5, 93.4], [36.5, 91.4], [35.6, 89.3], [35.1, 87.2], [35.2, 85], [35.2, 82.8], [35.3, 80.5], [35.3, 78.3], [35.4, 76.1], [35.4, 73.8], [35.5, 71.6], [36.3, 69.7], [38, 68.2], [39.7, 66.8], [41.6, 66.2], [43.8, 66.5], [44.1, 66.1], [43.7, 63.9], [43.3, 61.7], [43, 59.5], [42.7, 57.3], [44.1, 55.9], [46.4, 56.1], [48.6, 56.3], [50.8, 56.6], [53, 56.3], [53.9, 55], [53.1, 52.9], [52.1, 51], [51.4, 48.8], [51, 46.9], [50.2, 45], [51.3, 43.6], [52.2, 41.6], [53.3, 39.6], [53.8, 37.5], [53.7, 35.3], [53.2, 33.1], [53.2, 30.9], [53.6, 28.7], [53.7, 26.5], [53.9, 24.3], [53.6, 22.1], [53.8, 20], [55.4, 18.5], [56.4, 16.5], [56.1, 14.3], [56.1, 12.1], [57.4, 10.3], [58.5, 8.4], [58.6, 6.4], [58.9, 5.1], [60.8, 4], [62.8, 4.6], [63.7, 6.6], [64.5, 8.7], [64.9, 10.9], [64.1, 13], [63.3, 15.1], [63, 17.2], [62.9, 19.3], [63.2, 21.4], [64.1, 23.3], [62.6, 24.7], [61.4, 26.6], [60.5, 28.4], [61.6, 30.3], [63.2, 31.8], [64.3, 33.7], [64.4, 35.8], [63.3, 37.8], [62.9, 40], [62.9, 42.2], [62.6, 44.4], [62, 46.6], [60.8, 48.4], [60.6, 46.6], [60.3, 45.1], [59.8, 47.2], [58.1, 48.4], [57.3, 50.4], [55.9, 51.9], [54.1, 53.3], [54, 55.4], [54.5, 57.6], [54.1, 59.7], [52.9, 61.6], [51.1, 62.8], [50.8, 64.9], [51.5, 66.7], [50.7, 68.8], [50.6, 71], [50.8, 73.1], [52, 74.8], [52.6, 76.6], [53.7, 78.3], [54.6, 80.4], [53.3, 80.9], [52.7, 82.6], [52.4, 84.8], [52.2, 87.1], [51.4, 89.1], [50.3, 91.1], [49.2, 93], [47.6, 94.3], [45.5, 95.2], [43.4, 96]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
    theme: { sky: ['#7fa9d6', '#e9dcc4'], sun: [0.78, 0.3, '#fff1cf'], backdrop: 'city', back: '#9aa7b4', trees: 'autumn', grass: '#6f8f3f', rough: '#5a7a35', dirt: '#8a6a48', crowd: 0.9, leaves: true },
  },
  {
    id: 'mtsac', name: 'Mt. SAC', place: 'Walnut, California', country: 'USA', region: 'West',
    blurb: 'Dry hills above the Valley Loop. Poop-out Hill arrives early, the Switchbacks bend you double, and Reservoir Hill is the climb everyone remembers.',
    meets: 'Mt. SAC Cross Country Invitational · Southern Section finals',
    lap: 4715, dist: { hs: 4715 }, mud: 0, temp: 26, weather: 'clear',
    elev: [[0, 221], [130, 219], [261, 217], [326, 216], [500, 216], [652, 218], [739, 221], [826, 218], [956, 217], [1043, 217], [1108, 216], [1282, 216], [1434, 219], [1521, 221], [1608, 217], [1738, 217], [1847, 218], [1912, 221], [1999, 233], [2064, 240], [2195, 251], [2260, 253], [2325, 248], [2412, 247], [2499, 241], [2564, 240], [2651, 230], [2868, 222], [2933, 218], [2998, 217], [3194, 217], [3281, 230], [3368, 237], [3455, 237], [3542, 228], [3607, 227], [3694, 220], [3781, 226], [3846, 235], [3933, 243], [4107, 238], [4194, 228], [4346, 224], [4541, 221], [4715, 221]],
    s: [[0, 310, 'Start Field', 'grass', 45], [310, 1820, 'Valley Loop', 'grass', 8], [1820, 2460, 'Switchbacks', 'dirt', 3], [2460, 3120, 'Back to the Valley', 'dirt', 5], [3120, 3520, 'Poop-out Hill', 'dirt', 4], [3520, 3770, 'The Saddle', 'dirt', 5], [3770, 4230, 'Reservoir Hill', 'dirt', 4], [4230, 4550, 'The Gauntlet', 'dirt', 6], [4550, 4715, 'Valley Finish', 'grass', 12]],
    features: [],
    landmarks: [{ kind: 'stadium', at: [60, 6], base: 223 }],
    map: [[48.2, 23.8], [48.2, 30.5], [48.2, 37.1], [48.2, 43.8], [48.2, 50.4], [48.9, 55.4], [48.8, 61.9], [50.5, 62], [51.3, 68.6], [53.3, 74.9], [56.9, 80.3], [63, 82.2], [69.3, 80], [74.9, 76.4], [80.4, 72.6], [85.9, 68.9], [81.9, 67.6], [76.7, 71.7], [70.2, 72.5], [64.3, 69.4], [60.7, 63.8], [57.8, 57.9], [52.1, 59.4], [50.8, 65.3], [52.2, 71.8], [54.7, 78], [59.8, 82], [66.2, 81.1], [72.2, 78.3], [77.7, 74.5], [83.2, 70.8], [85, 66.4], [79.4, 69.7], [73.5, 72.5], [67.1, 71.2], [62.2, 66.8], [59.3, 60.8], [56.9, 54.9], [56.8, 48.3], [60.1, 46.1], [64.7, 46.1], [64.9, 50], [68.9, 48.3], [72.9, 43], [78.3, 39.1], [83.3, 34.8], [88.4, 30.5], [85.3, 25.1], [81.6, 19.7], [81.2, 13.1], [80.8, 6.6], [76.5, 4], [75.7, 10.5], [73.9, 16.9], [73.4, 23.5], [73, 30.1], [71.2, 36.3], [65.4, 39.4], [59.9, 43.3], [56.8, 48.7], [57, 55.3], [52.5, 58.9], [50.9, 57.6], [48.6, 54.3], [49.3, 60.8], [46.2, 66.5], [47.5, 72.9], [48.5, 79.3], [47.2, 85.8], [43.7, 91.2], [37.6, 93.8], [31.3, 96], [26.9, 91.5], [22.3, 86.8], [19.4, 80.9], [18, 76], [22.9, 71.5], [19.7, 66], [18.1, 59.7], [16.7, 53.3], [18.3, 46.9], [17, 40.5], [15.3, 34], [14, 27.5], [12.8, 21], [11.6, 14.5], [13.5, 9.5], [19.2, 6.6], [22.6, 12.3], [26, 18], [29.5, 23.7], [33.2, 28], [37.7, 29.9], [43.4, 26.5], [49.1, 23.1], [48.2, 23.8]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
    theme: { sky: ['#5c95d8', '#f4e6c8'], sun: [0.3, 0.18, '#fff7e0'], backdrop: 'mountains', back: '#9a8fa0', trees: 'eucalyptus', grass: '#b59a52', rough: '#a3874a', dirt: '#b08a5c', crowd: 0.7, heat: true },
  },
  {
    id: 'franklin', name: 'Franklin Park', place: 'Boston, Massachusetts', country: 'USA', region: 'Northeast',
    blurb: 'Out across the Playstead, into the Wilderness, then up Bear Cage Hill past the old zoo walls. A Boston institution since the 1910s.',
    meets: 'New England championships · Coaches Invitational',
    lap: 5000, mud: 0.35, temp: 10, weather: 'overcast',
    elev: [[0, 46], [90, 42], [179, 41], [336, 42], [448, 43], [538, 42], [628, 42], [740, 44], [830, 42], [942, 42], [1076, 45], [1188, 43], [1323, 49], [1457, 51], [1547, 53], [1592, 52], [1704, 42], [1749, 40], [1839, 41], [1928, 45], [1973, 46], [2018, 46], [2130, 42], [2197, 40], [2309, 39], [2377, 39], [2489, 45], [2556, 48], [2623, 49], [2691, 44], [2758, 42], [2848, 44], [2960, 49], [3072, 51], [3139, 54], [3184, 53], [3274, 46], [3341, 41], [3498, 42], [3632, 37], [3700, 42], [3857, 42], [4013, 45], [4126, 44], [4260, 44], [4327, 42], [4417, 43], [4529, 43], [4686, 42], [4798, 43], [4865, 44], [4910, 45], [5000, 46]],
    s: [[0, 480, 'The Playstead', 'grass', 55], [480, 1190, 'Stadium Loop', 'dirt', 6], [1190, 1640, 'Bear Cage Hill', 'dirt', 4], [1640, 2160, 'Bear Cage descent', 'woods', 4], [2160, 2800, 'Into the Wilderness', 'woods', 4], [2800, 4380, 'The Wilderness', 'woods', 4], [4380, 5000, 'The Playstead', 'grass', 30]],
    features: [],
    landmarks: [{ kind: 'stadium', at: [52, 32], base: 43 }],
    map: [[87.2, 50], [82.6, 50], [78.1, 50], [73.5, 50], [69, 50], [64.4, 50], [59.9, 49.7], [55.4, 49.3], [51.5, 48], [50.1, 43.7], [47.4, 40.3], [45.3, 36.4], [45.1, 32], [42.9, 30.3], [43.2, 26.5], [45, 22.3], [48.3, 19.3], [50.3, 21.7], [54.5, 22.6], [57.9, 25.7], [61.7, 27.4], [63.9, 31.3], [65.9, 35.4], [68.5, 39.1], [71.4, 38], [71.4, 33.5], [72, 29], [70.9, 24.8], [68.4, 21], [65.2, 17.9], [62.3, 14.4], [60.8, 10.3], [57.9, 6.8], [53.7, 5.1], [49.8, 4], [46.1, 6.4], [42, 8.2], [39.2, 11.7], [37.5, 15.8], [37.1, 20.3], [37.2, 24.9], [36.9, 29.2], [35.9, 33.6], [33.1, 37.1], [29, 39.2], [27.4, 40.8], [31.9, 41.8], [36.3, 42.8], [39, 45.7], [38.4, 50.1], [37.9, 54.3], [37.3, 58.5], [37.7, 62.9], [34.5, 63.6], [30.7, 62], [31.6, 66.3], [33.5, 70.4], [30.7, 71.3], [27.9, 67.8], [23.9, 66.1], [20, 67.9], [17.4, 70.3], [15.5, 73.8], [12.9, 77.5], [9.5, 80.3], [9.4, 84.7], [12.1, 88.3], [14.9, 91.8], [17.9, 92], [20.8, 90.8], [24.6, 93.2], [28.2, 96], [29.2, 95.3], [31.9, 93.9], [36.4, 93.5], [40.8, 92.6], [44.6, 90.2], [46.2, 86.1], [46, 81.8], [43.3, 78.2], [39.8, 75.5], [39.2, 71.1], [37.9, 66.8], [41.2, 66.7], [45.2, 68.7], [48.8, 71.5], [49.3, 73.3], [53.1, 71], [57, 68.6], [61.2, 67], [65.7, 65.9], [70.1, 64.8], [74.5, 63.7], [78.8, 62.3], [83.2, 61], [87.5, 59.6], [90.6, 56.4], [90.6, 53.1], [87.2, 50]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
    theme: { sky: ['#8796a8', '#d9d6cc'], sun: [0.65, 0.25, '#f3ecdc'], backdrop: 'citysmall', back: '#9da3aa', trees: 'autumn', grass: '#6a8740', rough: '#56713a', dirt: '#7c6047', crowd: 0.8, leaves: true },
  },
  {
    id: 'holmdel', name: 'Holmdel Park', place: 'Holmdel, New Jersey', country: 'USA', region: 'Northeast',
    blurb: 'Fast fields, then the plunge into the Bowl and the long, steep pull back out. Course records here are a New Jersey obsession.',
    meets: 'Shore Coaches Invitational · NJSIAA Meet of Champions',
    lap: 5000, mud: 0.3, temp: 11, weather: 'clear',
    elev: [[0, 83], [124, 84], [270, 82], [456, 86], [581, 84], [664, 84], [788, 84], [871, 81], [934, 82], [1037, 82], [1120, 73], [1224, 61], [1328, 59], [1411, 62], [1473, 62], [1535, 65], [1618, 68], [1743, 79], [1867, 84], [2012, 85], [2137, 87], [2282, 85], [2386, 91], [2490, 91], [2614, 90], [2739, 85], [2822, 83], [2884, 84], [3029, 83], [3112, 81], [3195, 79], [3257, 77], [3320, 79], [3444, 77], [3527, 77], [3589, 72], [3672, 60], [3755, 55], [3817, 55], [3880, 54], [3963, 58], [4025, 55], [4129, 62], [4191, 67], [4295, 69], [4378, 68], [4440, 65], [4544, 55], [4668, 64], [4772, 72], [4876, 80], [4938, 82], [5000, 83]],
    s: [[0, 620, 'Start Field', 'grass', 55], [620, 980, 'Up the Meadow', 'grass', 8], [980, 1230, 'Into the Bowl', 'grass', 8], [1230, 1820, 'Bowl Hill', 'grass', 8], [1820, 2940, 'The Ridge', 'grass', 8], [2940, 3580, 'Into the Woods', 'woods', 5], [3580, 4150, 'Beech Glen', 'woods', 4], [4150, 4440, 'Ridge Walk', 'woods', 4], [4440, 4860, 'Back Climb', 'woods', 4], [4860, 5000, 'Hill Top Finish', 'grass', 25]],
    features: [],
    landmarks: [{ kind: 'barn', at: [89, 117], base: 44 }],
    map: [[55.3, 48], [54.2, 45], [52, 43.2], [48.9, 44.4], [46.2, 46.2], [43.3, 47.7], [40.4, 49.2], [37.2, 48.7], [34, 49.1], [30.9, 48], [28.4, 46], [25.4, 44.6], [22.2, 44], [20.9, 41.5], [23.3, 39.3], [25.7, 37.1], [27.9, 34.7], [30.1, 32.2], [32.3, 29.9], [34.6, 27.5], [36.9, 25.2], [39.6, 23.3], [42, 21.2], [42, 18.1], [45.2, 18.6], [48.4, 19.2], [51.5, 20.2], [53.9, 18.4], [55, 15.4], [52.4, 13.7], [51.5, 10.6], [51.9, 7.4], [49.3, 5.5], [46.2, 4.6], [42.9, 4], [40.1, 5.4], [38.4, 8.2], [37.2, 11.2], [37.3, 14.3], [38, 17.4], [36.3, 20], [34.3, 22.6], [32.2, 25], [29.8, 27.3], [27.5, 29.6], [25.1, 31.9], [24.7, 34.5], [23.6, 37.5], [21.7, 40.1], [19.5, 42.5], [17, 44.6], [14.8, 47], [15.3, 49.8], [18.2, 51.2], [21.5, 51.3], [24.8, 51.5], [28, 51.2], [31.1, 50.1], [34.4, 49.9], [37.6, 50], [40.1, 52], [42.4, 54.3], [45.4, 55.8], [48.3, 55.8], [51, 56.8], [53.5, 58.9], [54.9, 61.9], [57.3, 64.1], [58.6, 67], [58.2, 70.1], [57.9, 73.4], [57.7, 76.6], [58.6, 79.7], [59.4, 82.8], [61.3, 84], [63.9, 85.9], [66.4, 87.9], [68, 90.7], [69.7, 93.5], [71.3, 96], [73.8, 94.3], [74.3, 91.1], [74.3, 87.8], [73.7, 84.6], [74.1, 81.4], [76.1, 79.1], [78.3, 76.7], [79.6, 73.8], [82.5, 72.6], [83.4, 70.2], [85.2, 67.8], [84.2, 64.9], [82, 62.7], [78.8, 61.7], [75.8, 60.6], [75.1, 58], [78.1, 56.8], [79.5, 54.6], [78, 51.8], [76.8, 49.3], [74.8, 47], [71.7, 46.9], [68.4, 47.2], [65.1, 47.4], [61.9, 47.6], [58.6, 47.8], [55.3, 48]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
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
    blurb: 'Gently rolling on paper, savage in December. Rain, standing water, bogs churned to soup and hay bales to hurdle under the Douglas firs.',
    meets: 'National high school team championships · Northwest regionals',
    lap: 5000, mud: 0.75, temp: 6, weather: 'rain',
    elev: [[0, 99], [147, 99], [252, 94], [336, 92], [420, 92], [504, 95], [567, 96], [651, 95], [798, 92], [945, 93], [1071, 96], [1113, 96], [1197, 95], [1282, 94], [1345, 94], [1450, 98], [1513, 99], [1576, 101], [1660, 98], [1807, 99], [1933, 94], [2080, 89], [2122, 88], [2248, 87], [2332, 85], [2479, 84], [2521, 84], [2626, 85], [2689, 87], [2773, 86], [2815, 86], [2962, 85], [3046, 83], [3193, 81], [3361, 83], [3466, 91], [3613, 99], [3718, 102], [3803, 104], [3950, 104], [4076, 105], [4181, 103], [4286, 103], [4349, 102], [4475, 103], [4538, 103], [4685, 105], [4769, 105], [4874, 104], [4916, 103], [4958, 100], [5000, 99]],
    s: [[0, 430, 'Start Straight', 'grass', 55], [430, 1560, 'Fairway Loop', 'grass', 10], [1560, 2300, 'Nature Trail', 'woods', 4], [2300, 3250, 'Under the Firs', 'woods', 4], [3250, 4610, 'East Woods', 'woods', 4], [4610, 5000, 'Finish Straight', 'mud', 20]],
    features: [{ at: 880, type: 'hay' }, { at: 1205, type: 'hay' }, { at: 4690, type: 'hay' }],
    landmarks: [],
    map: [[31.4, 72.2], [28.6, 72.1], [25.7, 72.1], [22.9, 72.1], [20.1, 72], [17.3, 72], [14.4, 71.9], [11.6, 71.9], [8.8, 71.9], [6, 71.8], [4.6, 69.6], [4, 66.9], [4, 64.1], [4.1, 61.3], [4.1, 58.5], [4.2, 55.7], [4.5, 53], [6.7, 51.2], [9.5, 51.1], [12.3, 51], [15.2, 50.9], [17.1, 52.6], [18.2, 55.1], [18.7, 57.8], [19.1, 60.6], [19.5, 63.4], [20.8, 65.6], [23.4, 66], [26.2, 65.4], [28.5, 65.7], [30.2, 68], [31.8, 70.3], [34.4, 69.6], [37, 68.6], [38, 66.1], [37.5, 63.3], [37, 60.5], [36.3, 57.8], [35.7, 55.1], [34.5, 52.6], [33.7, 49.9], [33.8, 47.1], [33.8, 44.3], [33.9, 41.6], [34, 38.8], [33.8, 36], [33.9, 33.2], [33.9, 30.4], [34.2, 27.6], [36.6, 26.5], [39.4, 26.4], [42.3, 26.4], [45.1, 26.3], [47.9, 26.2], [50.7, 26.2], [53.6, 26.2], [56.4, 26.4], [59.1, 26.2], [61.9, 26.5], [64.7, 26.3], [67.6, 26.3], [70.4, 26.3], [73.2, 26.1], [76, 26.2], [78.7, 26.9], [81.5, 26.7], [84.3, 26.3], [87.1, 26.6], [89.8, 26.8], [90.7, 29.4], [92.7, 31.2], [93.6, 33.8], [93.9, 36.5], [94.5, 39.3], [93.4, 41.9], [95.5, 43.5], [96, 46.2], [95.9, 49], [95.5, 51.8], [94.4, 54.3], [92.8, 56.6], [91, 58.8], [88.8, 60.4], [86.7, 62.3], [85.2, 64.7], [83.2, 66.7], [81.5, 68.9], [80.6, 71.5], [79.4, 73.9], [76.6, 73.9], [73.7, 73.9], [70.9, 73.8], [68.1, 73.8], [65.2, 73.8], [62.4, 73.8], [59.6, 73.8], [56.8, 73.8], [53.9, 73.8], [51.1, 73.7], [48.3, 73.6], [45.5, 73.5], [42.6, 73.3], [39.8, 73.1], [37, 72.8], [34.2, 72.5], [31.4, 72.2]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
    theme: { sky: ['#6b737c', '#a7aca9'], sun: [0.5, 0.2, '#d8dad5'], backdrop: 'firs', back: '#5f6c66', trees: 'conifer', grass: '#4e7a3a', rough: '#3e6531', dirt: '#5d4632', crowd: 0.8 },
  },
  {
    id: 'lavern', name: 'LaVern Gibson', place: 'Terre Haute, Indiana', country: 'USA', region: 'Midwest',
    blurb: 'Built for cross country and nothing else: wide, flat, and fast, with a long home straight where national titles are lost in the last 200 metres.',
    meets: 'NCAA Division I championships · Pre-Nationals · Indiana state finals',
    lap: 2000, mud: 0.3, temp: 6, weather: 'overcast',
    elev: [[0, 186], [57, 186], [190, 186], [229, 186], [286, 186], [381, 184], [457, 184], [514, 185], [629, 188], [724, 188], [800, 188], [933, 187], [1010, 185], [1105, 185], [1162, 183], [1257, 181], [1390, 180], [1467, 177], [1562, 173], [1695, 179], [1790, 186], [1829, 187], [1905, 188], [2000, 186]],
    s: [[0, 420, 'Start Field', 'grass', 80], [420, 1010, 'North Loop', 'grass', 14], [1010, 1540, 'Back Field', 'grass', 12], [1540, 1590, 'Far Turn', 'grass', 12], [1590, 2000, 'Home Straight', 'grass', 18]],
    features: [],
    landmarks: [{ kind: 'barn', at: [80, 67], base: 182 }],
    map: [[57.2, 60.2], [56.9, 57.1], [60.3, 52.9], [62.6, 48], [64.9, 43.1], [67.3, 38.2], [69.6, 33.4], [71.9, 28.5], [74.2, 23.6], [76.5, 18.7], [78.7, 13.8], [78.5, 8.6], [74.1, 5.9], [68.7, 5.1], [63.3, 4.4], [57.9, 4], [52.5, 4.6], [47.3, 6.1], [42.1, 7.5], [37.1, 9.7], [32.6, 12.6], [30, 17.1], [29.5, 22.5], [29.2, 27.9], [29.7, 33.2], [30.5, 38.6], [31.4, 43.9], [32.1, 49.2], [32, 54.6], [30.9, 59.9], [28.8, 64.8], [26.8, 69.8], [25, 74.9], [22.7, 79.8], [21.9, 85.1], [21.3, 90.4], [23.5, 94.4], [28.3, 96], [33.7, 95.3], [37.7, 92.6], [40.5, 88], [43.3, 83.3], [46.1, 78.7], [48.9, 74.1], [51.6, 69.4], [54.4, 64.8], [57.2, 60.2]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
    theme: { sky: ['#8c949c', '#cfc9bd'], sun: [0.6, 0.3, '#ece6d6'], backdrop: 'plains', back: '#8f978c', trees: 'bare', grass: '#7a8a46', rough: '#6b7640', dirt: '#6e5a44', crowd: 1 },
  },
  {
    id: 'zimmer', name: 'Thomas Zimmer Course', place: 'Madison, Wisconsin', country: 'USA', region: 'Midwest',
    blurb: 'Golf-course grass on the University Ridge. The rollers never let you settle and the big hill comes just as the race starts to hurt.',
    meets: 'Wisconsin early-season invitational · Big Ten · NCAA championships',
    lap: 4000, mud: 0.15, temp: 10, weather: 'clear',
    elev: [[0, 333], [100, 331], [220, 331], [300, 331], [400, 329], [520, 328], [580, 327], [660, 329], [800, 335], [920, 335], [980, 333], [1140, 332], [1280, 333], [1340, 333], [1480, 329], [1620, 328], [1700, 327], [1820, 323], [1920, 320], [1980, 321], [2040, 324], [2100, 328], [2160, 330], [2260, 328], [2360, 328], [2500, 331], [2600, 331], [2680, 332], [2760, 332], [2840, 333], [2940, 335], [3060, 337], [3220, 335], [3300, 333], [3420, 336], [3480, 337], [3620, 337], [3740, 339], [3860, 336], [3940, 336], [4000, 333]],
    s: [[0, 520, 'Start Field', 'grass', 70], [520, 1040, 'The Rollers', 'grass', 12], [1040, 1620, 'Back Straight', 'grass', 10], [1620, 1970, 'South Loop', 'grass', 10], [1970, 2370, 'The Big Hill', 'grass', 10], [2370, 2640, 'The Hump', 'grass', 10], [2640, 3430, 'The Switchbacks', 'grass', 10], [3430, 4000, 'Home Stretch', 'grass', 16]],
    features: [],
    landmarks: [{ kind: 'barn', at: [70, -14], base: 349 }],
    map: [[29.1, 9.5], [33.4, 13.9], [37.7, 18.4], [42, 22.8], [46.3, 27.2], [50.6, 31.6], [54.9, 36], [59.2, 40.4], [63.5, 44.9], [67.8, 49.3], [72.2, 53.7], [76.5, 58.1], [78.1, 57.1], [77.3, 51], [76.4, 44.9], [75.5, 38.8], [73.9, 32.9], [70.9, 27.5], [67.6, 22.3], [63.1, 18.1], [58.1, 14.5], [53.1, 10.9], [48.1, 7.3], [42.5, 4.6], [40.4, 5.5], [44.5, 10.1], [48.6, 14.8], [52.7, 19.4], [56.8, 24], [60.9, 28.6], [65, 33.2], [68.9, 38], [70.2, 42.9], [67, 48.1], [71, 52.5], [75.3, 57], [79.7, 61.3], [84.2, 65.6], [88.1, 70.3], [92.4, 74.8], [95.7, 79.9], [96, 86], [94.6, 91.9], [89.6, 95.3], [83.5, 95.4], [77.3, 95], [71.4, 93.4], [72.4, 89.3], [76.2, 84.4], [79.2, 79], [79.7, 73], [79.2, 66.8], [78.6, 60.7], [75.6, 65.1], [71.1, 69], [65.1, 68.2], [61.6, 63.3], [58.7, 66], [53.5, 68.8], [49, 65.2], [44.9, 60.6], [40.9, 56], [36.8, 51.3], [32.6, 46.7], [28.5, 42.2], [24.4, 37.6], [18.8, 35.8], [14, 39.4], [15.7, 44.7], [20.8, 48.1], [26, 51.5], [31.4, 54.5], [36.8, 57.4], [40.5, 61.8], [36.1, 65.2], [29.9, 64.6], [24.1, 62.5], [18.6, 59.7], [13.1, 56.8], [8, 53.4], [4.7, 48.2], [4, 42.2], [6.3, 36.5], [9.3, 31.2], [12.8, 26.1], [15.6, 20.6], [18.4, 15.1], [23.3, 11.8], [29.1, 9.5]],
    source: { map: 'OpenStreetMap', elev: 'USGS NED 10 m' },
    theme: { sky: ['#5e98dc', '#ece5d0'], sun: [0.72, 0.28, '#fff4d8'], backdrop: 'rolling', back: '#93a58c', trees: 'autumn', grass: '#6d9640', rough: '#5e8238', dirt: '#806247', crowd: 0.9, leaves: true },
  },
  {
    id: 'parliament', name: 'Parliament Hill', place: 'Hampstead Heath, London', country: 'GBR', region: 'Europe',
    blurb: 'Hundreds of runners charge straight up the hill from the gun, the city skyline behind them. Then it is mud, more mud, and the hill again each lap.',
    meets: 'English National Cross Country Championships',
    lap: 4000, dist: { proM: 12000, proW: 8000 }, mud: 0.95, temp: 5, weather: 'drizzle',
    elev: [[0, 61], [110, 69], [265, 88], [331, 92], [486, 91], [619, 97], [685, 98], [862, 96], [928, 96], [1105, 103], [1171, 105], [1238, 104], [1370, 100], [1481, 103], [1613, 104], [1724, 102], [1856, 91], [2077, 80], [2188, 80], [2298, 83], [2365, 83], [2475, 82], [2630, 78], [2807, 79], [2939, 75], [3072, 70], [3138, 67], [3315, 64], [3470, 59], [3602, 58], [3691, 57], [3801, 58], [3890, 57], [4000, 61]],
    s: [[0, 380, 'The Start Hill', 'grass', 80], [380, 750, 'Across the Top', 'grass', 8], [750, 1520, 'Into the Woods', 'mud', 5], [1520, 1980, 'South Meadow', 'mud', 6], [1980, 2820, 'Down the Heath', 'mud', 7], [2820, 3450, 'The Bottoms', 'mud', 6], [3450, 4000, 'Down to the Finish', 'grass', 12]],
    features: [],
    landmarks: [{ kind: 'london', at: [394, 490], base: 20, zoom: 2.2 }],
    map: [[66.2, 95.4], [63.1, 93.2], [60.1, 91], [57, 88.8], [53.9, 86.7], [50.8, 84.6], [47.6, 82.6], [44.5, 80.6], [41.2, 78.8], [37.7, 77.3], [34.2, 75.9], [30.8, 74.2], [27.5, 72.5], [24.6, 70.1], [21.8, 67.6], [19.1, 65], [16.6, 62.2], [14.2, 59.3], [11.7, 56.5], [10.3, 53], [9.1, 49.5], [7.8, 46], [7.1, 42.4], [7.4, 38.6], [7.7, 34.9], [8.1, 31.2], [10.6, 32.7], [11.6, 29.6], [10.9, 26], [10.9, 22.3], [13.8, 20.7], [16.4, 18], [18.6, 15], [21.3, 12.5], [23.7, 9.6], [26.7, 7.4], [30.2, 6], [33.4, 4], [35.5, 4], [35.2, 7.5], [35.8, 10.2], [36.9, 13.8], [38.1, 17.4], [38.7, 21], [38.4, 24.7], [38, 28.4], [38.2, 32.1], [39.5, 35.6], [40.9, 39.1], [42.2, 42.6], [44.2, 45.8], [46.2, 48.9], [48.2, 52.1], [49.8, 55.5], [51, 59.1], [52.2, 62.6], [53.7, 65.9], [56.8, 68.1], [59.8, 70.3], [63.4, 71.1], [67.1, 71.5], [70.7, 71.3], [73.4, 68.6], [76.1, 66], [79.2, 64.8], [82.8, 65.6], [86.3, 66.7], [88.3, 69.8], [90.3, 73], [91.7, 76.5], [92.9, 80], [91.1, 83.3], [89.3, 86.6], [87, 89.4], [83.5, 90.8], [80, 92.2], [76.7, 94], [73.6, 96], [69.9, 95.9], [66.2, 95.4]],
    source: { map: 'OpenStreetMap', elev: 'EU-DEM 25 m' },
    theme: { sky: ['#7d8590', '#bfc0b8'], sun: [0.4, 0.3, '#e2e0d8'], backdrop: 'london', back: '#8d939a', trees: 'bare', grass: '#5d7a3b', rough: '#4c6732', dirt: '#5a4330', crowd: 1, breath: true },
  },
  {
    id: 'holyrood', name: 'Holyrood Park', place: 'Edinburgh, Scotland', country: 'GBR', region: 'Europe',
    blurb: 'A short, brutal loop under Arthur\'s Seat: straight up Haggis Knowe, round the crags, through Hunter\'s Bog and back to the loch.',
    meets: 'Great Edinburgh Cross Country (2005–2018)',
    lap: 2000, mud: 0.6, temp: 3, weather: 'clear',
    elev: [[0, 40], [75, 40], [151, 39], [189, 41], [283, 47], [377, 47], [415, 49], [453, 53], [491, 58], [547, 67], [604, 78], [642, 84], [679, 87], [755, 83], [811, 80], [887, 69], [925, 66], [1000, 64], [1113, 66], [1151, 65], [1264, 54], [1340, 45], [1377, 42], [1491, 40], [1566, 40], [1679, 37], [1755, 38], [1887, 42], [1925, 42], [2000, 40]],
    s: [[0, 240, 'Start Meadow', 'grass', 45], [240, 470, 'Haggis Knowe', 'grass', 6], [470, 910, 'Under the Crags', 'grass', 6], [910, 1430, 'Hunter\'s Bog', 'mud', 7], [1430, 2000, 'Lochside', 'grass', 14]],
    features: [],
    landmarks: [{ kind: 'arthur', at: [102, 158], base: 211 }],
    map: [[10.6, 20.5], [18.3, 21.2], [26, 21.8], [33.6, 22.6], [41.3, 23.9], [48.9, 25.3], [56.3, 27.3], [63.4, 30.3], [70.5, 33.3], [76.9, 36.5], [71.4, 41.9], [65.5, 46.6], [58, 48.1], [50.4, 49.6], [44.9, 54.3], [40.2, 60.5], [35.6, 66.6], [36.8, 74.2], [38.1, 81.7], [42.1, 87.6], [48.4, 92], [54.7, 96], [61.6, 92.5], [68.5, 89], [71.8, 82.2], [75, 75.2], [78.2, 68.3], [81.7, 61.4], [85.2, 54.6], [87.6, 47.3], [89.3, 39.9], [90.9, 32.4], [92.5, 24.9], [92.6, 18.1], [85.6, 14.8], [78.6, 11.6], [71.4, 9], [63.8, 7.6], [56.2, 6.3], [48.6, 4.9], [41, 4], [33.2, 4.3], [25.5, 4.6], [17.9, 5.4], [11.1, 8.9], [7.4, 13.5], [10.6, 20.5]],
    source: { map: 'OpenStreetMap', elev: 'EU-DEM 25 m' },
    theme: { sky: ['#6e9cd0', '#e8dcc6'], sun: [0.2, 0.42, '#fff0cc'], backdrop: 'crag', back: '#8f8778', trees: 'bare', grass: '#6c8344', rough: '#5c6f3c', dirt: '#6b5440', crowd: 0.8, breath: true },
  },
  {
    id: 'moesgaard', name: 'Moesgaard', place: 'Aarhus, Denmark', country: 'DEN', region: 'Europe',
    blurb: 'The 2019 world championships ran up and over the museum\'s grass roof, then down through forest mud and a deep pit by the coast.',
    meets: 'World Cross Country Championships 2019',
    lap: 2000, dist: { proM: 10240, proW: 10240 }, rough: 1.035, mud: 0.9, temp: 7, weather: 'overcast',
    elev: [[0, 40], [200, 38], [300, 42], [480, 58], [620, 68], [660, 68], [800, 44], [950, 50], [1050, 40], [1200, 34], [1300, 41], [1380, 34], [1450, 32], [1600, 43], [1700, 45], [1850, 38], [2000, 40]],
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

// ---- tracks ---------------------------------------------------------------
// A standard 400 m outdoor track: two 84.39 m straights and two bends of 36.5 m radius
// (lane 1 measured 0.3 m out), eight 1.22 m lanes. Runners go anticlockwise. Lap
// position 0 is the finish line, at the end of the home straight, so a 1600 or 10,000
// starts on the line, a 1500 starts 100 m round (the back straight) and a 5000 at the
// 200 m start, as on a real track.
function ovalMap() {
  const st = 84.39, R = 36.8, pts = [];
  const push = (x, y) => pts.push([x, y]);
  // anticlockwise from the finish (the right end of the home straight), y up
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI; push(st / 2 + Math.cos(a) * R, R + Math.sin(a) * R); }
  for (let i = 1; i < 6; i++) push(st / 2 - (i / 6) * st, 2 * R);
  for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + (i / 12) * Math.PI; push(-st / 2 + Math.cos(a) * R, R + Math.sin(a) * R); }
  for (let i = 1; i < 6; i++) push(-st / 2 + (i / 6) * st, 0);
  // into map units (0-100, y down), centred
  const k = 90 / (st + 2 * R);
  return pts.map(([x, y]) => [+(50 + x * k).toFixed(2), +(50 + (R - y) * k).toFixed(2)]);
}
const OVAL = ovalMap();
const trackSections = (lane) => [[0, 115.6, 'Turn one', 'track', lane], [115.6, 200, 'Back straight', 'track', lane], [200, 315.6, 'Turn two', 'track', lane], [315.6, 400, 'Home straight', 'track', lane]];

// Track events: which distances each division races, and the track field size.
export const TRACK_EVENTS = {
  hs: [1600, 3200],
  college: [1500, 5000, 10000],
  pro: [1500, 5000, 10000],
};
export const eventName = (d) => ({ 1500: '1500 m', 1600: '1600 m', 3000: '3000 m', 3200: '3200 m', 5000: '5000 m', 10000: '10,000 m' }[d] || `${d} m`);

export const TRACKS = [
  {
    id: 'hayward', name: 'Hayward Field', place: 'Eugene, Oregon', country: 'USA', region: 'Northwest', track: true, surface: '#a8452f',
    blurb: 'TrackTown. The rebuilt stadium wraps the oval in a single sweep of stands, and the crowd knows a distance race when it sees one.',
    meets: 'NCAA outdoor championships · US trials · Prefontaine Classic',
    lap: 400, mud: 0, temp: 17, weather: 'clear',
    elev: [[0, 130], [400, 130]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 30, 22], [115.6, 200, 22, 16], [0, 115.6, 18, 12], [200, 315.6, 18, 12]],
    theme: { sky: ['#8fb1cf', '#e3e6df'], sun: [0.35, 0.3, '#fff3d6'], backdrop: 'stadium', back: '#8e9a8a', trees: 'conifer', grass: '#4f8a3c', rough: '#4a7f37', dirt: '#6d5846', crowd: 2.2 },
  },
  {
    id: 'drake', name: 'Drake Stadium', place: 'Des Moines, Iowa', country: 'USA', region: 'Midwest', track: true, surface: '#2f5c9e',
    blurb: 'The blue oval. The Drake Relays have run here since 1910, and the wind off the plains has an opinion on every lap.',
    meets: 'Drake Relays · NCAA and US championships',
    lap: 400, mud: 0, temp: 14, weather: 'overcast',
    elev: [[0, 250], [400, 250]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 24, 16], [115.6, 200, 24, 16]],
    theme: { sky: ['#9aa6b2', '#d9d8d0'], sun: [0.6, 0.3, '#ece6d6'], backdrop: 'stadium', back: '#9aa394', trees: 'poplar', grass: '#5d8a3e', rough: '#557f38', dirt: '#6d5846', crowd: 1.6 },
  },
  {
    id: 'hilmer', name: 'Hilmer Lodge Stadium', place: 'Walnut, California', country: 'USA', region: 'West', track: true, surface: '#b5523b',
    blurb: 'Mt. SAC\'s stadium under the brown hills: the Relays bring fast heats, warm evenings and a crowd up on the bank.',
    meets: 'Mt. SAC Relays · CIF Southern Section finals',
    lap: 400, mud: 0, temp: 22, weather: 'clear',
    elev: [[0, 205], [400, 205]], s: trackSections(9.76), features: [], landmarks: [], map: OVAL,
    stands: [[315.6, 400, 20, 14]],
    theme: { sky: ['#8fb7d9', '#f0e6cf'], sun: [0.3, 0.35, '#fff0c8'], backdrop: 'rolling', back: '#b7a77a', trees: 'eucalyptus', grass: '#6b8a3e', rough: '#8f8550', dirt: '#8b6b44', crowd: 1.4, heat: true },
  },
];

export const courseById = (id) => COURSES.find((c) => c.id === id) || TRACKS.find((c) => c.id === id);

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
