// Ground at a venue that isn't the race's course but that the course runs along, onto or over: the rest of a running track,
// a road or a path past where the course leaves it, a lot. Drawn by the 3D ground (chaseGL.js groundMesh; made up by
// xcTracks.js), so what's run on goes on where it really does and doesn't stop square at the course's own end. Only drawn:
// the footing, and the times, are the course's. Traced from the aerial photographs (Holyrood, which has none, from
// OpenStreetMap), in the game's meters.

/**
 * way: a strip down a line of points [x, y, how wide], smoothed; ring: the line closes on itself, and is the strip's left edge
 * band: the ground between two lines of points
 * surf: what it's made of ('road': the asphalt of the roads around, with its shoulders, chaseRoads.js); col: its color, if
 * not that surface's own. over: laid over the course, not under it
 * @typedef {{ way?: number[][], ring?: boolean, band?: [number[][], number[][]], surf: 'paved' | 'gravel' | 'dirt' | 'track' | 'road', col?: string, over?: boolean }} Ground
 */
/**
 * ground: what there is
 * bare: the course's meters [from, to] drawn as the ground they lie on, where what's listed here is what's run on
 * oval: a 400 m track, as xcTracks.js draws them: its middle, the way its straights lie, its color and lanes
 * @typedef {{ ground?: Ground[], bare?: [number, number][], oval?: { at: [number, number], u: [number, number], str: number, r: number, w: number, lanes: number, col: string } }} Venue
 */

const BLUE = '#4d7fae';

/** @type {Record<string, Venue>} */
export const PAVED = {
  // the speedway: its banked track all the way around, the paving inside the back stretch and the two ends of the pits, the pit road
  mis: { ground: [
    { surf: 'paved', ring: true, way: [
      [308.6, -301, 25], [276, -368, 25], [249, -435, 25], [224, -514, 25], [209, -576, 24], [197.5, -649, 22], [186, -719, 22], [180, -757, 22],
      [177, -800, 23], [176.5, -910, 23], [180, -989, 24], [197, -1093, 25], [215, -1160, 26], [241.5, -1210, 27], [289, -1256, 27], [339, -1291, 26],
      [396, -1315, 25], [453, -1323, 25], [506, -1320, 24], [560, -1306, 24], [620, -1268, 25], [668, -1216, 25], [712, -1156, 25], [752, -1068, 24],
      [768, -1012, 23], [804, -860, 22], [844, -720, 22], [876, -600, 22], [904, -452, 22], [926, -336, 22], [932, -311, 24], [929.5, -247, 24],
      [919, -183, 25], [895, -132, 27], [855, -81, 27], [804, -38, 28], [744, -8, 28], [659, 3, 28], [599, -3, 28], [552, -16, 28],
      [501, -47, 28], [450, -98, 27], [398, -158, 27], [360, -209, 26], [335, -252, 25]] },
    { surf: 'paved', band: [[[854, -326], [850, -352], [836, -452], [800, -596], [752, -792], [728, -860], [690, -1004], [620, -1180]],
      [[915, -326], [910, -352], [892, -452], [862, -596], [815, -780], [795, -860], [755, -1004], [668, -1200]]] },
    { surf: 'paved', band: [[[210, -955], [226, -1002], [273, -1051], [271, -1103], [278, -1147], [281, -1210]],
      [[190, -955], [192, -1002], [200, -1051], [212, -1103], [228, -1147], [265, -1215]]] },
    { surf: 'paved', band: [[[422, -170], [450, -192], [410, -235], [378, -268], [357, -272]],
      [[400, -175], [385, -195], [368, -220], [352, -245], [345, -262]]] },
    { surf: 'paved', way: [[368, -264, 15], [359, -310, 17], [337, -400, 25], [317, -500, 27], [291, -600, 26], [266, -700, 26], [239, -800, 24], [230, -850, 18], [217, -900, 14], [204, -930, 12], [200, -960, 12]] },
  ] },
  // the college's track, blue, of which the race runs the north bend; the chutes that lead onto its straights, and the high jump's apron
  pomona: { oval: { at: [329.8, -190.5], u: [0, 1], str: 84.4, r: 36.3, w: 10, lanes: 8, col: BLUE },
    bare: [[425, 541], [1323, 1450], [3534, 3660], [5744, 5871], [7956, 8068]],
    ground: [
      { surf: 'track', col: BLUE, band: [[[284, -150], [284, -117], [306, -107]], [[288, -150], [292, -128], [309, -110]]] },
      { surf: 'track', col: BLUE, band: [[[375.5, -150], [374.5, -124], [354, -106]], [[372, -150], [366, -128], [347, -111]]] },
      { surf: 'track', col: BLUE, band: [[[376.5, -225], [376.5, -264], [347, -276]], [[372, -225], [364, -254], [344, -271]]] },
      { surf: 'track', col: BLUE, band: [[[334.5, -115.5], [336, -127], [330, -138], [313, -143.5], [299, -137]], [[333, -115.5], [321, -118], [313, -120.5], [306, -127], [299, -136]]] },
      { surf: 'track', col: BLUE, way: [[338.8, -110, 3.4], [333.5, -143, 3.4]] },
      { surf: 'track', col: '#b98a72', way: [[344, -121, 1.5], [346.5, -139.5, 11]] },
    ] },
  // the park's road: beside the lake, on from where the finish leaves it and
  // past the end of the Rock's downhill
  woodward: { bare: [[340, 678], [2736, 2863], [4808, 5138]],
    ground: [
      { surf: 'road', over: true, way: [[449.2, -736.8, 7], [438, -740.5, 7.4], [425, -746.5, 8], [412, -754.5, 8.4], [400, -764, 8.8], [391, -775, 8.4], [384, -789, 8.4], [370, -811, 8.4], [364, -828, 8.4], [358, -852, 8], [354, -880, 8], [351, -908, 8], [344, -930, 8], [336, -948, 8], [326, -964, 8], [315, -981, 8], [308, -999, 8], [305.6, -1018, 8], [306, -1028, 7.6], [309.1, -1036.1, 7]] },
      { surf: 'road', over: true, way: [[738.2, -51.1, 7], [748, -57, 7.2], [758, -68, 7.6], [767.5, -84, 7.6], [774, -101, 7.8], [777.5, -120, 8], [780, -138, 8], [784, -155, 8], [791, -171, 8], [800.5, -182, 7.6], [810.4, -189.6, 7]] },
    ] },
  // Queen's Drive, under the hairpin and across to where the map takes it up again
  holyrood: { ground: [{ surf: 'road', over: true, way: [[239.4, -396.8, 7.4], [262, -397.1, 7.4], [300, -397.3, 7.4], [330, -397.1, 7.4]] }] },
  // the Airstrip, the campus road it is, down to where the trail leaves it, and the lot beside it
  mtsac: { ground: [
    { surf: 'paved', over: true, way: [[186, -142, 13], [205, -172, 13], [237.6, -228, 13], [270, -293, 13], [300, -342, 13], [321, -382, 13], [343, -421, 13], [359, -454, 13], [364.5, -466, 13]] },
    { surf: 'paved', over: true, band: [[[345, -405], [356, -432], [366, -455], [368, -472]], [[393, -365], [398, -400], [393, -425], [377, -466]]] },
  ] },
  // the gravel path beside the start field, from the lot to the Greenway, the one across to the lake, and the one the finish is on
  mcalpine: { bare: [[231, 256]], ground: [
    { surf: 'gravel', over: true, way: [[180.2, -582, 11], [176.9, -590, 10.6], [170.3, -606.8, 8], [163, -620.5, 5.6], [153.5, -638, 3.8], [141.5, -659, 3.2], [131, -680, 3.2], [120, -701, 3.2], [106, -731, 3.2], [92, -762, 3.4], [80, -790, 3.6], [66, -820, 4], [52, -852, 4.4], [39, -879, 5], [26, -912, 5], [17, -935, 5.4], [13, -950, 6]] },
    { surf: 'gravel', way: [[40, -880, 3], [58, -889, 3], [76, -896, 3], [93, -901, 3.4], [106, -901, 4.4], [114, -901, 5]] },
    { surf: 'gravel', over: true, way: [[52, -973, 6], [45, -983, 6], [37, -993, 7], [30, -1003, 8.4], [21, -1014.5, 9], [10, -1027, 7.6], [-4, -1041, 6], [-20, -1052, 5], [-36, -1060, 4], [-48, -1063, 3.4]] },
    { surf: 'gravel', way: [[33, -996, 7], [29, -982, 5.4], [21.5, -968, 5], [15, -956, 6], [13, -950, 6]] },
    { surf: 'gravel', way: [[19, -963, 5], [6, -965.5, 6], [-3, -969, 5], [-9, -975, 4]] },
  ] },
  // Upas Street, along the park's edge between the two ends the map has of it; and the park's drive at the foot of the hill
  balboa: { ground: [
    { surf: 'road', way: [[626.8, 5, 7.4], [645, 6.2, 7.4], [690, 7, 7.4], [730, 5.6, 7.4], [750.5, 3.6, 7.4]] },
    { surf: 'road', over: true, way: [[625.1, -67.8, 7], [624, -75, 7], [622.6, -82, 7]] },
  ] },
  // the lane from the mills to the crossroads
  cinque: { ground: [{ surf: 'road', over: true, way: [[237, -177.4, 7], [250, -167.6, 7], [264, -157.2, 7], [278, -147, 7]] }] },
  // the side street, on over the course to the last house and around it
  wartburg: { ground: [
    { surf: 'road', over: true, way: [[24, -141.4, 7], [12.4, -140.3, 7], [5, -137, 7.6], [-3, -132.5, 9], [-12, -129.5, 9.6], [-24, -129.5, 8], [-35, -128, 6.4], [-42.5, -121, 6], [-44.5, -108, 5.6], [-44, -92, 5.6], [-39, -85, 5.8], [-28, -83.4, 6], [-12, -84.4, 6]] },
  ] },
  // the park's drive, one road over the rail trail, and the turn south off it to the house
  bowdoin: { ground: [
    { surf: 'road', over: true, way: [[591.4, -417.7, 7], [599, -421, 7], [607, -425.3, 7]] },
    { surf: 'road', way: [[588.5, -419, 7], [589.5, -430, 8], [589, -445, 9], [587, -462, 9], [584.5, -480, 8.4], [579, -498, 9], [571, -513, 11], [566, -526, 14]] },
  ] },
  // the farm tracks on the Roman town's streets, squared off, that the course joins and leaves
  italica: { ground: [
    { surf: 'dirt', over: true, way: [[384, -226, 6], [380, -240, 6], [379, -270, 5.4], [378.5, -300, 5.4], [378, -335, 6], [377.5, -400, 7], [377.5, -455, 6], [378, -500, 4.4], [377.5, -540, 4], [376.5, -567, 4]] },
    { surf: 'dirt', over: true, way: [[290.5, -333, 5], [290.5, -365, 6], [290.5, -400, 6], [290.5, -455, 6], [291, -500, 5.4], [290.5, -560, 5], [290.5, -616, 5]] },
    { surf: 'dirt', way: [[378, -334.5, 6], [430, -333.5, 6.4], [494, -331, 6]] },
    { surf: 'dirt', way: [[291, -396, 7], [340, -393.5, 7], [378, -391.5, 8]] },
    { surf: 'dirt', way: [[176, -455, 4], [291, -454.5, 4.4], [378, -454.5, 5]] },
    { surf: 'dirt', way: [[293, -500.5, 4], [378, -499.5, 4], [450, -500, 3.6]] },
    { surf: 'dirt', way: [[293, -568, 3.4], [340, -567.5, 3.4], [377, -566, 3.6], [450, -563, 3]] },
    { surf: 'dirt', way: [[346, -176, 5], [358, -197, 5.4], [372, -214, 6.4], [386, -228, 8], [402, -240, 5.6], [420, -252, 4.8], [440, -262.5, 4.8], [462, -268.5, 5], [486, -271, 6], [500, -272, 7]] },
  ] },
  // the gravel path across the fields, from the lot to the river trail
  houghton: { ground: [
    { surf: 'dirt', over: true, way: [[272, -678, 6], [286, -687, 5], [304, -699, 3.6], [322, -709, 3], [340, -715, 3], [360, -720.5, 3], [380, -730.5, 3.2], [400, -741, 3.2], [418, -751.5, 3.4], [433, -756, 4], [446, -756.4, 5], [459, -755.8, 6]] },
  ] },
  // the campground's roads: the loop, the two rows and the way in, the cabins' lane; and at the finish the ranch's road and the yard
  hartranch: { ground: [
    { surf: 'dirt', way: [[620.5, -355, 7], [621, -338, 7], [623, -322, 6.6], [629, -309, 6.4], [638, -302.6, 6.4], [649, -301, 6.4], [660, -304.4, 6.4], [671, -314, 6.4], [685, -331, 6.6], [699, -349.5, 6.8], [707, -365, 7], [708.5, -378, 7], [702, -392, 7], [690, -404, 7], [676, -416, 7], [662, -425.5, 7], [650, -429, 7], [638, -424.5, 7], [628, -412, 7], [622.5, -395, 7], [620.5, -375, 7], [620.5, -355, 7]] },
    { surf: 'dirt', way: [[619, -343, 7], [608, -331.5, 7.6], [592, -323, 9], [574, -317, 7.4], [540, -309, 7], [505, -303.5, 7], [482, -303, 7], [470, -307, 7], [467, -314, 7], [475, -320, 7], [500, -323, 6.6], [540, -325.5, 6.6], [580, -326.5, 6.6], [604, -329, 6]] },
    { surf: 'dirt', way: [[618, -369, 6], [600, -370, 6], [580, -374, 6.4], [566, -381.5, 7], [553, -388, 7], [530, -388.5, 6], [440, -388.5, 6], [345, -388, 6]] },
    { surf: 'dirt', way: [[551, -391, 6], [551, -440, 6], [551.5, -500, 6], [553, -550, 6]] },
    { surf: 'dirt', way: [[703, -353, 5], [712, -340, 4], [718, -328, 4], [717, -314, 4], [708, -298, 4], [694, -279, 4], [676, -265.5, 3.4]] },
    { surf: 'dirt', over: true, way: [[212, -264.5, 0.6], [203, -267.4, 5], [192, -270.4, 9], [180, -272.6, 10], [170, -274, 10]] },
    { surf: 'dirt', way: [[100, -189, 5], [130, -198.5, 5], [160, -212, 5], [180, -222, 4.6], [197, -229.5, 2.4]] },
  ] },
};
