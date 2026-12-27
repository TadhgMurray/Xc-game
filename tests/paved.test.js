// The ground at a venue past its course (js/data/paved.js): a running track is there all the way around, and a road, a path
// or a lot the course runs along or over goes on to where it really goes. Every place of it, each held to it. And nothing by
// the course is lost to it: as many tents, buses, cars, fans and stakes as without it. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { courseById } = await import('../js/data/courses.js');
const { PAVED } = await import('../js/data/paved.js'), { ROUTES } = await import('../js/data/routes.js'), { routed } = await import('../js/sim/route.js');
const { bareAt, groundOf, onGround, ownTrack, standsOn, trackAt, trackColor, trackMarks, trackPieces, tracksOf } = await import('../js/render/xcTracks.js');
const { lidarOf } = await import('../js/render/lidar.js'), { fanPlace, onGrass } = await import('../js/render/dayPlaces.js');
const { photoOwn } = await import('../js/render/chaseGL.js');
const { onOval, ovalAround } = await import('../js/sim/plan.js');

/** a place: its course, points the ground goes through without a gap, and whether its first and last are on a road the map has
 * @type {[string, string, number[][], [boolean, boolean]?][]} */
const PLACES = [
  ['Oakville, the road and the lot', 'oakville', [[323.4, -830], [323.9, -809], [324.4, -787], [326, -752], [327.5, -737], [332, -729], [341, -726], [353, -725]]],
  ['Oakville, the road and the lot', 'oakville', [[355, -715], [380, -715]]],
  ['Cedarville, the parking lot', 'cedarville', [[338, -778], [350, -780], [380, -785], [440, -772], [480, -762]]],
  ['Casper, the streets', 'casper', [[934.2, -536], [924.5, -555.6], [915.3, -602], [903.4, -654.6], [889.7, -711.4], [886.2, -726]]],
  ['Casper, the streets', 'casper', [[859.5, -737.3], [783.5, -699], [771.3, -692.6]]],
  ['Fort Devens, Grant Road', 'devens', [[21, -455], [16.8, -465], [12.8, -478], [10.4, -490], [9.3, -503]]],
  ['Elgoibar, the parking lot', 'elgoibar', [[230, -18.2], [234.3, -24.6], [238, -32], [251.4, -42.5], [264.7, -50.9], [278.4, -59.8], [298.7, -78.7], [307.3, -96], [309.6, -107], [315, -111], [325, -110.6], [328.4, -106.5]]],
  ['Elgoibar, the parking lot', 'elgoibar', [[328.4, -106.5], [325.9, -91.3], [319.3, -72.7], [307.2, -56.8], [291.1, -42.5], [284.3, -52.8], [278.4, -59.8]]],
  ['Elgoibar, the parking lot', 'elgoibar', [[233, -22.6], [242, -28], [256, -30.4], [284, -29.6], [292.3, -29.2], [312, -28.8], [320.4, -31.4], [331.1, -33.6], [339.3, -39.3], [351.9, -57.8], [363.5, -93.8], [366, -106.3], [363.4, -109.8], [354.3, -110.6], [349.8, -108.2]]],
  ['Elgoibar, the parking lot', 'elgoibar', [[349.8, -108.2], [345.1, -89.2], [338, -70.3], [331.5, -57.9], [318.6, -41.4], [309.9, -33]]],
  ['Elgoibar, the parking lot', 'elgoibar', [[255.9, -30.6], [252.1, -38.8], [251.4, -42.5]]],
  ['Agri Park, the lanes past the building', 'agripark', [[364.1, -477.7], [413.6, -475.2], [528.5, -469.5], [631.4, -464.4], [698.4, -459.8], [715, -458]]],
  ['Agri Park, the lanes past the building', 'agripark', [[364.1, -477.7], [365.4, -440], [366.8, -389], [367, -380], [373.4, -238.3]]],
  ['Agri Park, the lanes past the building', 'agripark', [[847.7, -449.5], [843, -452], [827.9, -450.9], [773.5, -453.6], [721.7, -457], [713, -458.2]]],
  ['Sunken Meadow, the parking lot', 'sunkenmeadow', [[80, -320], [0, -390], [-90, -455]]],
  ["Bowdoin, the park road's loop", 'bowdoin', [[448.4, -709.6], [460, -723.5], [473.9, -739.5], [483.2, -756.6], [493.9, -772], [504.6, -785], [515.8, -796], [522.5, -799.5]]],
  ["Bowdoin, the park road's loop", 'bowdoin', [[522.5, -799.5], [529.7, -798.4], [532.5, -792], [526.2, -780.5], [516.5, -769.5], [503.8, -758.6], [485.2, -745.6], [473.9, -739.5]]],
  ['the campground at turn two', 'mis', [[726, -1256], [704, -1268], [706, -1277], [714, -1290], [727, -1320], [741, -1344], [747, -1358]]],
  ['the campground at turn two', 'mis', [[706, -1270], [690, -1274], [666, -1274], [608, -1310], [598, -1322], [595, -1345], [595, -1365]]],
  ['the campground at turn two', 'mis', [[595, -1365], [700, -1370], [738, -1365], [758, -1351], [799, -1320], [836, -1293], [870, -1259], [889, -1215], [889, -1171], [843, -1174], [794, -1179], [734, -1186]]],
  ['the campground at turn two', 'mis', [[844, -1174], [840, -1208], [816, -1242], [772, -1283], [734, -1315], [722, -1323], [656, -1322], [598, -1319]]],
  ['Stanford, the path', 'stanfordgc', [[432.9, -431.5], [430, -447], [425.6, -471], [421, -495.8]]],
  ['Hershey, the park entrance', 'hershey', [[828, -76], [806, -99], [786, -122], [765, -147], [745, -174], [728, -205], [716, -230]]],
  ['Hershey, the park entrance', 'hershey', [[877.6, -11.1], [861, -15.5], [843, -31.5], [824, -51.5], [807.5, -69.7], [784, -96.5], [761, -122.4], [747, -141], [732.9, -162.5], [720.1, -194.8], [711.4, -216.6], [696.2, -255], [685, -280.5]]],
  ['Hershey, the park entrance', 'hershey', [[808, -120.5], [800.8, -128.7], [782, -153], [760.9, -180.2], [741, -208], [727, -228], [718.5, -240], [711.5, -250.3]]],
  ["Ohio, the speedway's drives", 'ohiontr', [[386, -556.7], [393.5, -567.6], [395.2, -575], [412.6, -598.8], [417.4, -599.4], [424, -595], [488, -554], [553, -512.2], [557.6, -509.4], [585.1, -490.6], [627, -464], [668, -438]]],
  ["Ohio, the speedway's drives", 'ohiontr', [[393.5, -567.6], [394.4, -560.4], [400.3, -555.2], [413.6, -547.1], [424, -540.8], [446.6, -526.2], [490, -504], [520, -488], [533, -481]]],
  ["Ohio, the speedway's drives", 'ohiontr', [[269.1, -318.9], [303, -376], [336.3, -433.7], [377.5, -496.4], [401.9, -530.8], [413.6, -547.1]]],
  ["Ohio, the speedway's drives", 'ohiontr', [[336.3, -433.7], [376.7, -419.1], [400, -414], [414.1, -407.8], [430.6, -406], [454.1, -406.5], [478.8, -406.8], [500.6, -412.2], [513.8, -419.5], [518.1, -443.3], [521.6, -458.5], [527.5, -471], [533, -481], [542, -496], [553, -512.2]]],
  ['Albufeira, the worn track past the start', 'albufeira', [[258.9, -224.2], [257.5, -216.5], [255.6, -209], [251, -200.5], [246, -191.5], [241.5, -183.5]]],
  ['Albufeira, the worn track past the start', 'albufeira', [[258.9, -224.2], [258.4, -221], [257.2, -215], [255.4, -208], [252.5, -202.5]]],
  ['the speedway, all the way around', 'mis', [[314, -299], [215, -586], [188, -910], [250, -1198], [510, -1308], [757, -1010], [893, -452], [918, -247], [797, -50], [599, -17], [406, -170], [314, -299]]],
  ['Pomona, its high jump apron', 'pomona', [[316, -131], [328, -131]]],
  ['WakeMed, the greenway where it bends off along the trees', 'wakemed', [[718.4, -637.7], [720.2, -657.6], [719, -675.6], [715, -694.8], [704.1, -712.2]]],
  ['Woodward, the lake road', 'woodward', [[449.2, -736.8], [400, -764], [370, -811], [309.1, -1036.1]], [true, true]],
  ['Woodward, down the road', 'woodward', [[738.2, -51.1], [767.5, -84], [780, -138], [810.4, -189.6]], [true, true]],
  ["Holyrood, Queen's Drive", 'holyrood', [[239.4, -396.8], [330, -397.1]], [true, true]],
  ['Mt. SAC, the Airstrip', 'mtsac', [[97, -5], [150, -98], [180, -150], [238, -250], [290, -340], [324, -400], [355, -455], [360, -474]]],
  ['Mt. SAC, the lot by it', 'mtsac', [[354, -436], [373, -416], [374, -396], [380, -387]]],
  ['Mt. SAC, the road into the lot', 'mtsac', [[392, -367.5], [413, -349.6], [432, -338.8], [448.5, -331.4], [461, -325.5], [469, -320], [473, -304], [475, -209]]],
  ['Mt. SAC, the lot across the lawn', 'mtsac', [[243, -308], [288, -396]]],
  ["Mt. SAC, the stadium's plaza", 'mtsac', [[349, -198], [382, -195], [398, -191.5], [457, -205.5], [492, -197]]],
  ['McAlpine, by the lake', 'mcalpine', [[52, -973], [30, -1003], [-4, -1041], [-48, -1063]]],
  ['McAlpine, the greenway', 'mcalpine', [[180.2, -582], [163, -620.5], [131, -680], [92, -762]]],
  ['Balboa, Upas Street', 'balboa', [[626.8, 5], [690, 7], [750.5, 3.6]], [true, true]],
  ['Cinque Mulini, the farm lane', 'cinque', [[237, -177.4], [278, -147]], [true, true]],
  ['Wartburg, the side street', 'wartburg', [[24, -141.4], [-12, -129.5], [-42.5, -121], [-44, -92]], [true, false]],
  ["Bowdoin, the park's drive", 'bowdoin', [[591.4, -417.7], [607, -425.3]], [true, true]],
  ['Bowdoin, the turn south', 'bowdoin', [[588.5, -419], [589, -445], [566, -526]]],
  ['Itálica, the long street', 'italica', [[384, -226], [378, -335], [376.5, -567]]],
  ['Itálica, the street it joins', 'italica', [[290.5, -333], [290.5, -616]]],
  ['Houghton, the gravel path', 'houghton', [[272, -678], [340, -715], [400, -741], [446, -756.4]]],
  ['Hart Ranch, the campground', 'hartranch', [[620.5, -355], [638, -302.6], [685, -331], [707, -365]]],
  ['Hart Ranch, the finish', 'hartranch', [[203, -267.4], [170, -274]]],
  ['Itálica, the avenue', 'italica', [[681.7, -218.9], [680.4, -136.3], [681.2, -64], [682.4, 16.1]], [true, true]],
  ['Kenyon, the gravel lot', 'kenyon', [[596.8, -497.9], [593.8, -521.8], [585.5, -544.7]]],
  ['Kenyon, the gravel drive', 'kenyon', [[561.5, -585.5], [562, -503.8], [565, -407.9], [569, -317.9], [571.7, -198], [575.3, -102]]],
  ['Kenyon, Meadow Lane', 'kenyon', [[150, -223.2], [151.7, -156], [171, -107.9], [228, -69], [300, -31.2], [371.9, 12]]],
  ['Kenyon, the lane to the ballpark', 'kenyon', [[148.2, -220.7], [145.8, -275.9], [143.4, -325.2]]],
  ['Kenyon, the yard', 'kenyon', [[145.8, -331.1], [162, -341.9], [172.2, -362.9], [174.6, -407.9], [174, -461.9], [166.7, -484.7]]],
  ['Getafe, the white track', 'getafe', [[643.8, -460.3], [695.1, -463.9], [723.3, -461.3], [751.5, -455.2], [802.8, -452.1], [843.8, -448]]],
  ['Getafe, the path up the clearing', 'getafe', [[850, -338.2], [843.8, -353.6], [836.1, -379.2], [828.4, -404.9], [817.2, -421.3], [797.7, -439.8]]],
  ['Getafe, the path across it', 'getafe', [[754.1, -386.9], [762.8, -395.6], [802.8, -425.4], [812, -435.7], [818.2, -450]]],
  ['Getafe, the path under the trees', 'getafe', [[659.1, -433.1], [687.4, -432.6], [710.5, -429.5], [731, -419.2], [746.4, -400.8]]],
  ['Getafe, the cut across the clearing', 'getafe', [[846.9, -339.2], [818.2, -358.7], [782.3, -379.2]]],
  ['Getafe, the lane by the field', 'getafe', [[14.8, -287.9], [12.7, -322.8], [14.3, -358.7], [16.9, -376.7]]],
  ['Getafe, the lane south of it', 'getafe', [[128.2, -371.5], [129.2, -404.9], [129.7, -435.7]]],
  ['Almodóvar, the circuit', 'almodovar', [[354.8, -367.3], [366.1, -339.1], [377.3, -310.9], [366.1, -302.5], [352, -310.9], [335.1, -330.7]]],
  ['Almodóvar, the yard', 'almodovar', [[383, -327.8], [375.9, -356], [367.5, -381.4], [360.4, -392.6]]],
  ['Almodóvar, the field track', 'almodovar', [[23.9, -164.5], [25.3, -113.8], [42.2, -91.3], [66.1, -80], [88.7, -85.6], [94.3, -99.7]]],
  ['Almodóvar, the long track', 'almodovar', [[205.5, -46.7], [168.9, -50.4], [154.9, -65.9], [143.6, -96.9], [129.5, -127.9], [126.6, -158.9]]],
  ['Almodóvar, the west track', 'almodovar', [[23.9, -164.5], [19.6, -198.3], [11.2, -220.8], [14, -240.5], [26.7, -263], [21.1, -285.6]]],
  ['Almodóvar, the lane around the circuit', 'almodovar', [[402.7, -423.6], [414, -378.5], [425.2, -325], [436.5, -226.4], [436.5, -198.3], [419.6, -164.5]]],
  ['Almodóvar, the drive', 'almodovar', [[140.7, -403.9], [157.6, -402.5], [202.7, -401.1], [242.1, -413.7], [278.7, -423.6], [354.8, -434.9]]],
  ['Almodóvar, the lane by the olives', 'almodovar', [[263.3, -92.7], [298.5, -95.5], [335.1, -98.3], [360.4, -116.6], [399.9, -120.9], [450.6, -122.2]]],
  ['Almodóvar, the lane along the bank', 'almodovar', [[157.6, -402.5], [177.4, -434.9], [185.8, -457.4], [208.4, -477.1], [242.1, -477.1], [292.9, -467.2]]],
  ['Almodóvar, the way to the road', 'almodovar', [[-14.1, -353.2], [-4.3, -350.4], [18.2, -398.3]]],
  ['Fanshawe, the cart path to the start', 'fanshawe', [[344, 205.3], [333.9, 188.6], [339.3, 135.3], [338.6, 58.6], [327.3, 28.5], [329.3, -12.8]]],
  ['Fanshawe, the path past the woods', 'fanshawe', [[352, -397], [394, -375], [434, -356.3], [480.7, -363], [492, -376.4]]],
  ['Fanshawe, its branch', 'fanshawe', [[387.3, -308.3], [410.7, -331.7], [434, -356.3]]],
  ['Fanshawe, the other branch', 'fanshawe', [[432, -303.7], [450.7, -337], [434, -356.3]]],
  ['Fanshawe, the path by the lake', 'fanshawe', [[602.8, -273.6], [622.8, -278.3], [644.1, -305], [658.8, -339.7]]],
  ['Fanshawe, the path to the garden', 'fanshawe', [[634.1, -418.4], [634.1, -451.7], [637.5, -490.4], [647.5, -508.4], [655.5, -538.4]]],
  ['Fanshawe, its branch west', 'fanshawe', [[602.8, -483.8], [620.8, -488.4], [637.5, -490.4]]],
  ['Fanshawe, the lane by the garden', 'fanshawe', [[744.2, -579.8], [718.8, -583.8], [714.8, -589.8], [724.8, -625.2], [742.2, -665.2], [757.5, -705.9]]],
  ['Fanshawe, the lane through the park', 'fanshawe', [[697.5, -558.5], [718.8, -583.8], [744.2, -579.8], [837.6, -566.5], [848.9, -599.8], [861.6, -635.2]]],
  ['Fanshawe, the dirt lane to the lake', 'fanshawe', [[752.2, -386.4], [787.5, -393], [824.2, -418.4], [845.6, -458.4], [854.2, -501.8], [837.6, -566.5]]],
  ['Fanshawe, the lane to the quarry', 'fanshawe', [[33.8, -551.8], [70.5, -611.8], [97.2, -678.5], [130.5, -785.3], [163.9, -885.3], [197.2, -992]]],
  ['Fanshawe, the path by the south green', 'fanshawe', [[514, -655.2], [516.1, -698.5], [534.1, -735.2], [567.4, -753.2]]],
  ['Fanshawe, the clubhouse lane', 'fanshawe', [[183.9, 235.3], [203.9, 185.3], [228.6, 135.3], [253.9, 131.9], [270.6, 155.3]]],
  ['Fanshawe, the path under the clubhouse', 'fanshawe', [[87.1, -78.2], [103.8, -54.8], [133.8, -46.2], [170.5, -36.8], [207.2, -30.2], [217.2, 1.9]]],
  ['Flagstaff, the road north', 'flagstaff', [[676.8, -310.8], [683.8, -246.5], [690.9, -191.7], [698.7, -136.8], [707.3, -89.8], [712.8, -71]]],
  ['Flagstaff, the short cut to the straight', 'flagstaff', [[399.3, -548.2], [438.5, -553.7], [493.4, -561.6], [540.4, -567.8], [567.8, -574.9], [595.3, -592.9]]],
  ['Flagstaff, the old track across the mesa', 'flagstaff', [[389.9, -379.7], [422.8, -407.2], [454.2, -442.4], [477.7, -485.5], [509.1, -524.7], [540.4, -556.1]]],
  ['Flagstaff, the wide road', 'flagstaff', [[611, -741.8], [605.9, -762.3], [600.7, -785.5], [595.6, -811.2], [590.4, -829.7], [585.9, -841]]],
  ['Flagstaff, the walk through the gate', 'flagstaff', [[584.7, -858.5], [584.7, -865.7], [590, -869.1], [590, -883.1], [590.4, -893.8]]],
  ['Flagstaff, the walk to the hut', 'flagstaff', [[579.1, -858.5], [576, -853.3], [569.9, -852.3], [563.7, -856.8], [554.7, -863.4]]],
  ['Flagstaff, the parking lot', 'flagstaff', [[563.7, -900.6], [562.7, -920.1], [564.7, -938.7], [571.9, -948.9]]],
  ['Flagstaff, the entrance road', 'flagstaff', [[594.6, -893.8], [595.6, -916], [595.6, -936.6], [595.6, -953.1], [595.6, -969.5]]],
  ['Flagstaff, the trail past the tank', 'flagstaff', [[612.6, -776.7], [635.7, -807], [649.1, -814.2], [659.3, -825.6], [666.5, -833.8], [677.8, -846.1]]],
  ['Flagstaff, the trail south', 'flagstaff', [[606.9, -970.5], [625.4, -972.6], [638.8, -975.7], [644.3, -983.9], [647, -1002.4], [650.5, -1018.9]]],
  ['Flagstaff, the track to the lot', 'flagstaff', [[514.4, -838.9], [522.6, -848.2], [529.8, -860.5], [535.9, -874.9], [540.1, -889.3], [544.2, -898.6]]],
  ['Graham Creek, the track along the woods', 'grahamcreek', [[-16.8, -280.2], [-0.7, -280.7], [24.6, -285.8], [52.3, -291.9], [85.1, -294.4], [115.4, -299.9]]],
  ['Graham Creek, the first apron', 'grahamcreek', [[38.7, -133.3], [38.7, -147.5]]],
  ['Graham Creek, the second apron', 'grahamcreek', [[179.6, -133.3], [180.1, -147.5], [181.1, -154.5]]],
  ['Graham Creek, the drive into the woods', 'grahamcreek', [[311.3, -133.3], [311.3, -152.5], [311.3, -187.9], [313.3, -218.1], [311.3, -232.3], [288.1, -234.3]]],
  ['Graham Creek, the third apron', 'grahamcreek', [[375.4, -133.3], [377, -147.5]]],
  ['Graham Creek, the way in to the lot', 'grahamcreek', [[-7.7, -173.7], [-46.1, -173.2], [-101.7, -173.2], [-109.7, -167.7], [-110.2, -151.5]]],
  ['Graham Creek, the lot', 'grahamcreek', [[-23.4, -175.2], [-24.4, -208], [-31, -238.3], [-38, -257.5]]],
  ['Graham Creek, the upper lot', 'grahamcreek', [[-40.1, -153.5], [-27.9, -165.6], [-25.9, -172.7]]],
  ['Graham Creek, the walk to the building', 'grahamcreek', [[-25.9, -200], [-66.3, -200]]],
  ['Osage Centre, The creek trail', 'osage', [[273, -478.7], [282.6, -468], [284.4, -457.5], [265.7, -432.4], [248.3, -409.6], [233.1, -394.7]]],
  ['Osage Centre, The creek trail in the woods', 'osage', [[283.4, -985], [280.3, -944.7], [271.4, -831.5], [258.2, -799.3], [234.5, -772.7], [190.3, -728.6]]],
  ['Osage Centre, The short trail link', 'osage', [[257.2, -488.3], [265.1, -483.5], [273, -478.7]]],
  ['Osage Centre, The path from the lot', 'osage', [[321.3, -332.9], [321.6, -348.3], [315.9, -370.9], [303.3, -406], [292.6, -437], [284.7, -457.6]]],
  ['Osage Centre, The drive in', 'osage', [[361, -48.6], [353.9, -64.1], [345.5, -79.5], [342.7, -90.8]]],
  ['Osage Centre, The west drive', 'osage', [[342.7, -89.4], [325.8, -95.6], [303.3, -102.1], [285, -111.9], [272.9, -127.4], [268.9, -142.9]]],
  ['Osage Centre, The east drive', 'osage', [[344.1, -90.8], [359.6, -99.2], [375.1, -110.5], [387.7, -123.2], [397.6, -142.9], [404.6, -159.8]]],
  ['Osage Centre, The front lot', 'osage', [[289.2, -179.5], [314.5, -169.6], [345.5, -159.2], [376.5, -147.9], [390.5, -142.9]]],
  ['Osage Centre, The west side', 'osage', [[278, -179.5], [292, -218.9], [303.3, -252.6], [314, -283.6], [323, -308.9]]],
  ['Osage Centre, The big west lot', 'osage', [[248.4, -179.5], [254, -202], [263.9, -232.9], [275.1, -266.7], [286.4, -299.1], [290.6, -313.2]]],
  ['Osage Centre, The top of the west lot', 'osage', [[232.9, -186.5], [247, -172.4], [263.9, -169.6], [278, -171]]],
  ['Osage Centre, The south drive', 'osage', [[428.5, -238.6], [429.9, -258.3], [418.7, -280.8], [404.6, -293.5], [384.9, -300.5], [353.9, -310.3]]],
  ['Osage Centre, The south lot', 'osage', [[323, -289.2], [345.5, -283.6], [373.7, -275.2], [400.4, -265.3]]],
  ['Osage Centre, The curved lot', 'osage', [[383.5, -303.3], [393.4, -321.6], [408.8, -341.3], [429.9, -359.6], [452.5, -373.1], [477.8, -383.5]]],
  ['Osage Centre, The service yard', 'osage', [[477.8, -383.5], [494.7, -386.3], [507.4, -392], [508.2, -407.5], [508.8, -420.1]]],
  ['Osage Centre, The water park deck', 'osage', [[469.4, -214.6], [480.6, -230.1], [484.8, -252.6], [480.6, -278], [480.6, -297.7], [491.9, -317.4]]],
  ['Osage Centre, The gas station', 'osage', [[452.5, -45.8], [469.4, -61.2], [491.9, -72.5], [511.6, -78.1]]],
  ['Blue Sky, The drive around the fields', 'bluesky', [[-69, -815.4], [-46.1, -814.4], [-23.3, -806.8], [4.6, -783], [40.1, -760.1], [85.7, -732.3]]],
  ['Blue Sky, The drive to the paintball field', 'bluesky', [[537, -892], [549.7, -870.2], [567.4, -847.4], [574.5, -829.6], [571.5, -811.9], [566.4, -791.6]]],
  ['Blue Sky, The paintball lot', 'bluesky', [[577.6, -677.5], [581.6, -697.8], [585.7, -718.1], [589.2, -736.8]]],
  ['Blue Sky, The first side lot', 'bluesky', [[565.4, -788], [547.1, -777.4], [539, -778.4], [531.9, -791.6]]],
  ['Blue Sky, The second side lot', 'bluesky', [[405.2, -874.7], [422.9, -865.1], [440.6, -849.9]]],
  ['Blue Sky, The drive to the pond', 'bluesky', [[1158.2, -1305.8], [1165.8, -1273.3], [1173.4, -1242.9], [1176.9, -1222.6], [1165.8, -1208.4], [1154.6, -1202.8]]],
  ['Blue Sky, The track to the barn', 'bluesky', [[1177.9, -1224.6], [1201.3, -1226.1], [1241.8, -1225.6], [1272.2, -1227.7], [1297.6, -1243.9], [1315.3, -1256.6]]],
  ['Youthtowne, The road in', 'youthtowne', [[593.9, -133.4], [565.3, -177.1], [542.6, -207.2], [515, -247.4], [498.4, -277.6], [493.4, -298.7]]],
  ['Youthtowne, The drive past the house', 'youthtowne', [[551.7, -514.7], [564.2, -522.2], [575.8, -543.9], [585.8, -569], [594.4, -596.6], [600.4, -624.2]]],
  ['Youthtowne, The drive to the house', 'youthtowne', [[551.7, -514.7], [545.7, -527.8], [547.2, -543.9], [550.2, -559.9]]],
  ['Youthtowne, The north lane', 'youthtowne', [[286.4, 162], [331.6, 134.4], [366.8, 104.2], [380.9, 74.1], [384.4, 33.9], [395.9, -21.4]]],
  ['Youthtowne, The ballfield lane', 'youthtowne', [[490.4, -295.7], [437.1, -301.2], [386.9, -307.7], [341.7, -314.3], [319.1, -318.8], [310, -323.8]]],
  ['Youthtowne, The west lane', 'youthtowne', [[305.5, -260], [306.5, -287.6], [310, -320.3], [314.6, -368], [322.6, -413.2], [331.6, -453.4]]],
  ['Youthtowne, The lower gravel lot', 'youthtowne', [[317.6, -294.2], [361.8, -288.6], [412, -282.6], [454.7, -277.6], [475.3, -278.6]]],
  ['Youthtowne, The upper gravel lot', 'youthtowne', [[319.6, -267.5], [361.8, -263.5], [412, -257.5], [449.7, -252.5], [470.8, -254]]],
  ['Youthtowne, The south lot', 'youthtowne', [[364.3, -496.6], [396.9, -483.6], [442.2, -472.5], [492.4, -461], [522.5, -455.9], [538.6, -461]]],
  ['Youthtowne, The second south lot', 'youthtowne', [[364.3, -497.6], [386.9, -517.7], [437.1, -508.7], [484.9, -499.6], [517.5, -490.6], [544.7, -488.6]]],
  ['Youthtowne, The path by the fields', 'youthtowne', [[613, -290.1], [638.1, -300.2], [663.2, -307.7], [688.3, -327.8], [713.5, -345.4], [733.6, -370.5]]],
  ['Youthtowne, The big infield', 'youthtowne', [[389.4, -446.4], [407, -446.4]]],
  ['Youthtowne, The small infield', 'youthtowne', [[464.3, -343.9], [472.3, -343.9]]],
  ['Van Cortlandt, The path around the fields', 'vcp', [[556.2, -1708.6], [570.7, -1726.9], [597, -1751.6], [606.3, -1756.5], [616.7, -1758.7], [629.4, -1757.3]]],
  ['Van Cortlandt, The fork by the street', 'vcp', [[558.4, -1632.7], [540.9, -1662.5], [523.4, -1692.3]]],
  ['Van Cortlandt, The path up the hill', 'vcp', [[726.8, -871.4], [708.4, -885], [698.2, -888.1], [686.9, -894.8], [679.8, -903.7], [672.3, -922.1]]],
  ['Van Cortlandt, The path in from the street', 'vcp', [[522.8, -1009.9], [528.2, -1012.9], [538.7, -1015.1], [547.3, -1022.4], [555.2, -1034.1], [561.2, -1045]]],
  ['Van Cortlandt, The path by the woods', 'vcp', [[758.9, -1079.8], [752.3, -1047.1], [745.7, -1014.3], [739.1, -981.6], [735.1, -952.4], [731.1, -923.3]]],
  ['Van Cortlandt, The way through to the fields', 'vcp', [[727.2, -894.2], [721.3, -888.5], [715.2, -886], [708.4, -885]]],
  ['Van Cortlandt, The terrace by the finish', 'vcp', [[580, -1443.3], [582, -1465.2], [584, -1487]]],
  ['Van Cortlandt, The northwest infield', 'vcp', [[641.8, -1095.5], [652.8, -1096.5]]],
  ['Van Cortlandt, The northeast infield', 'vcp', [[672.9, -1093.5], [680.4, -1085.5], [690.4, -1085.5], [695, -1094.5], [693.5, -1107.1], [679.4, -1108.6]]],
  ['Van Cortlandt, The southwest infield', 'vcp', [[654.3, -1132.6], [631.7, -1133.7], [627.7, -1149.7], [639.3, -1162.3], [654.3, -1162.8], [657.3, -1139.7]]],
  ['Van Cortlandt, The southeast infield', 'vcp', [[681.4, -1132.1], [704.5, -1127.6], [711.5, -1140.7], [704.5, -1155.7], [689.4, -1158.7], [680.9, -1139.7]]],
  ['Van Cortlandt, The middle of the ball fields', 'vcp', [[655.3, -1119.6], [664.3, -1115.6], [674.4, -1117.1]]],
  ['Van Cortlandt, Cricket strip 1', 'vcp', [[684.4, -1578.3], [684.4, -1605.4]]],
  ['Van Cortlandt, Cricket strip 2', 'vcp', [[804.9, -1577.3], [804.9, -1612.5]]],
  ['Van Cortlandt, Cricket strip 3', 'vcp', [[916.3, -1576.3], [916.3, -1602.4]]],
  ['Van Cortlandt, Cricket strip 4', 'vcp', [[873.1, -1478], [873.1, -1504]]],
  ['Van Cortlandt, Cricket strip 5', 'vcp', [[618.2, -1668.7], [618.2, -1699.3]]],
  ['Van Cortlandt, Cricket strip 6', 'vcp', [[733.6, -1675.7], [733.6, -1704.3]]],
  ['Van Cortlandt, Cricket strip 7', 'vcp', [[838, -1685.7], [838, -1711.8]]],
  ['Van Cortlandt, Cricket strip 8', 'vcp', [[938.4, -1673.7], [938.4, -1712.8]]],
  ['LIU Post, The lane by the fields', 'liu', [[87.4, 134.4], [98.2, 108.1], [109, 81.8], [123.3, 60.5], [137.6, 39.1], [145.6, 15.3]]],
  ['LIU Post, The drive to the clubhouse', 'liu', [[247, -219.2], [238.9, -235.3], [222.9, -246.8]]],
  ['LIU Post, The clubhouse lot', 'liu', [[219.4, -247.3], [230.4, -269.4], [241.5, -291]]],
  ['LIU Post, The stadium lot', 'liu', [[361.3, -44.6], [371.9, -64.7], [381.9, -84.3]]],
  ['LIU Post, The row of parking', 'liu', [[383.4, -79.8], [406, -69.2], [428.6, -58.7], [451.6, -47.9], [474.7, -37.1]]],
  ['LIU Post, The drive to the stadium lot', 'liu', [[334.3, -16], [343.3, -31.1], [356.3, -51.2]]],
  ['LIU Post, The old court', 'liu', [[178.7, 13], [196.3, -18.6]]],
  ['LIU Post, The north courts', 'liu', [[148.7, 77.8], [166.2, 44.1]]],
  ['LIU Post, The next courts', 'liu', [[166.2, 43.6], [179.8, 16.1]]],
  ['LIU Post, The gray courts', 'liu', [[50.8, -310.5], [63.4, -338.6]]],
  ['LIU Post, The big gray courts', 'liu', [[104.5, -284.9], [117, -314]]],
  ['LIU Post, The green courts', 'liu', [[161.7, -314.5], [174.2, -341.1]]],
  ['LIU Post, The green courts by the corner', 'liu', [[83.4, -352.2], [96, -378.2]]],
  ['LIU Post, The warning track', 'liu', [[275.6, -213.2], [293.1, -199.2], [313.2, -186.6], [338.3, -179.1], [363.4, -178.1], [383.4, -186.6]]],
  ['LIU Post, The infield', 'liu', [[315.2, -268.4], [319.2, -256.8], [334.3, -250.8], [349.3, -254.3], [354.8, -267.4]]],
  ['LIU Post, The third base line', 'liu', [[314.2, -266.9], [326.7, -293]]],
  ['LIU Post, The first base line', 'liu', [[356.3, -275.4], [329.7, -293.5]]],
  ['LIU Post, Home plate', 'liu', [[325.2, -294.5], [328.2, -294.5], [331.3, -294.5]]],
  ['LIU Post, The softball infield', 'liu', [[668.9, -391.8], [668.9, -398.8], [668.9, -408.8], [668.9, -415.9]]],
  ['LIU Post, The riding ring', 'liu', [[542.9, -192.1], [545.5, -216.7], [548, -241.3], [550.2, -265.9], [552.5, -290.5]]],
  ['Bucknell, The drive past the ballpark', 'bucknell', [[449.4, -457.2], [465.3, -487.7], [480, -513.5], [486.5, -521.9], [509.8, -551.8], [525.8, -576.4]]],
  ['Bucknell, The gravel drive past the panels', 'bucknell', [[603.2, -715], [605.5, -719.7], [611.7, -728], [620.5, -739.7], [623.6, -751], [620, -767.7]]],
  ['Bucknell, The lot by the ballpark', 'bucknell', [[627.8, -435], [620.3, -427.5], [606.7, -420.5], [589.2, -413.4], [571.6, -409.4], [556.5, -415.4]]],
  ['Bucknell, The village road', 'bucknell', [[787.1, -472.1], [769.4, -491.1], [751.7, -510.2], [743.3, -516.7], [735.6, -522.4], [722.5, -530.5]]],
  ['Bucknell, The gravel lane', 'bucknell', [[486.7, -521.9], [482.2, -534], [470.1, -553.1], [453.5, -579.2], [436, -600.3], [417.4, -618.4]]],
  ['Bucknell, The cart path by the trees', 'bucknell', [[367.7, -574.2], [372.2, -586.7], [378.2, -601.3], [384.7, -615.4], [390.8, -630.4], [396.3, -643.5]]],
  ['Bucknell, The cart path by the pond', 'bucknell', [[349.1, -556.6], [338, -556.6], [325.5, -559.1], [315.4, -566.1], [308.9, -575.2], [306.4, -585.2]]],
  ['Bucknell, The cart path round the green', 'bucknell', [[257.7, -425.5], [267.7, -421], [280.3, -420], [287.8, -423.5], [294.8, -434.5], [300.8, -442.6]]],
  ['Bucknell, The path to the stadium', 'bucknell', [[576.5, -383.8], [579.6, -381.3], [598, -368], [627.4, -346.7], [656.8, -325.4], [668.6, -343.1]]],
  ['Bucknell, The warning track', 'bucknell', [[630.8, -496.3], [625.3, -477.2], [616.8, -460.6], [603.2, -446.1], [586.6, -436.5], [569.1, -430.5]]],
  ['Bucknell, The third base side', 'bucknell', [[486.7, -472.2], [501.3, -492.3], [509.8, -514.9], [515.8, -535], [529.9, -552.6], [541.4, -561.6]]],
  ['Bucknell, The first base side', 'bucknell', [[549, -562.1], [569.1, -549.1], [589.2, -530], [609.3, -517.4], [630.8, -498.3]]],
  ['Bucknell, The infield', 'bucknell', [[530.4, -520.9], [538.9, -511.9], [550, -506.9], [563, -508.9], [571.6, -517.4], [575.1, -527.5]]],
  ['Bucknell, The softball outfield track', 'bucknell', [[566.6, -580.2], [581.6, -567.6], [596.7, -561.1], [614.3, -560.6], [631.9, -567.6], [645.4, -580.2]]],
  ['Bucknell, The softball infield', 'bucknell', [[592.2, -614.3], [607.2, -618.4], [622.3, -614.3]]],
  ['Bucknell, The seven courts', 'bucknell', [[818.2, -105.5], [797.4, -129.5], [776.7, -153.4], [755.9, -177.4]]],
  ['Bucknell, The four courts', 'bucknell', [[768, -217.5], [792.1, -240.6], [816.2, -263.8]]],
  ['Bucknell, The bunkers', 'bucknell', [[260.8, -448.4], [261.6, -447.2], [263.6, -443.7], [267.1, -440.6], [270.7, -438.7], [272, -438]]],
  ['Brookside, The wash', 'brookside', [[349.1, 139.9], [349.2, 102.4], [349.4, 64.8], [349.6, 27.3], [349.8, -10.2], [350, -47.8]]],
  ['Brookside, The dirt track by the start', 'brookside', [[503.3, -891.5], [523.6, -884.7], [551.7, -875.7], [585.5, -865.6], [619.3, -854.3], [650.8, -844.2]]],
  ['Brookside, The dirt track by the road', 'brookside', [[585.5, -431], [608, -435.5], [630.5, -436.6], [645.2, -434.3]]],
  ['Brookside, The bare ground', 'brookside', [[536, -276.7], [538.2, -291.3], [536, -316.1], [540.5, -336.4], [542.7, -353.3]]],
  ['Brookside, The bare ground by the green', 'brookside', [[467.3, -288], [459.4, -316.1], [448.1, -338.6], [439.1, -361.1], [422.2, -375.2]]],
  ['Brookside, The bare ground up north', 'brookside', [[501.1, -17.7], [504.4, -34.6], [503.3, -54.3], [501.1, -66.2]]],
  ['Brookside, The cart path by the wash', 'brookside', [[461, -366.9], [452.4, -359.8], [440, -353.2], [427.9, -343.3], [423.6, -340.9], [419.8, -340.3]]],
  ['Brookside, The cart path in the middle', 'brookside', [[424, -57.8], [430.7, -64.4], [439.8, -71.7], [450.2, -80.8], [460, -89.8], [468.4, -98.2]]],
  ['Brookside, The cart path by the finish', 'brookside', [[651.1, -1124.4], [647, -1122.4], [635.6, -1107.6], [633.9, -1104.8], [627.7, -1094.2], [620.9, -1081.1]]],
  ['Brookside, The east cart path', 'brookside', [[397.4, 46.8], [420, 50.7], [442.5, 54.7], [445.6, 54.7], [448.5, 53.8], [451, 52]]],
  ['Brookside, The second cart path', 'brookside', [[461, -366.9], [466.2, -372.6], [471.3, -378], [473.8, -380], [476.7, -381], [479.8, -381.1]]],
  ['Brookside, The cart path by the clubhouse', 'brookside', [[648.4, -1150.8], [644.6, -1149.2], [638.1, -1144.7], [606.3, -1124.4], [601.9, -1123.1], [596.5, -1119.6]]],
  ['Brookside, The cart path past the start', 'brookside', [[559.5, -1091.2], [562.3, -1086.5], [561.9, -1080.8], [558.2, -1072.3], [554, -1064], [550.7, -1045.7]]],
  ['Brookside, The bunkers', 'brookside', [[445.7, 17], [444.5, 18.2], [442.8, 20], [440.8, 22.2], [439, 24], [437.8, 25.1]]],
  ['Hayward High School, The parking lot', 'haywardhs', [[255.5, -177.3], [258, -191.6], [261.1, -207.9], [265.7, -237.6], [270.3, -270.8], [272.8, -293.8]]],
  ['Hayward High School, The blacktop', 'haywardhs', [[295.8, -262.6], [320.3, -281.5], [345.9, -300.9], [363.7, -314.7], [381.6, -328.5]]],
  ['Hayward High School, The way out of the lot', 'haywardhs', [[281, -293.8], [267.2, -319.3], [258, -330.5]]],
  ['Hayward High School, The school drive', 'haywardhs', [[567.6, -155], [565.2, -162.9], [562.3, -172.1], [558.5, -200.1], [559.4, -207.8], [562.8, -214.1]]],
  ['Hayward High School, The east lot', 'haywardhs', [[724.8, -251.9], [721.8, -277.4], [718.7, -302.9]]],
  ['Hayward High School, The drive to the track', 'haywardhs', [[258, -330.5], [237.6, -339.2], [213.1, -338.2], [196.7, -325.4], [190.1, -310.1], [197.8, -297.8]]],
  ['Hayward High School, The track', 'haywardhs', [[92, -173.7], [101, -195.4], [109.9, -217.1], [120.1, -241.4], [130.3, -265.7], [141.6, -284.6]]],
  ['Hayward High School, The end of the track', 'haywardhs', [[142.6, -275.9], [169.2, -264.9], [195.7, -253.9]]],
  ['Hayward High School, The football field', 'haywardhs', [[112, -153.8], [129.1, -190.1], [146.3, -226.3], [163.5, -262.6]]],
  ['Hayward High School, The tennis courts', 'haywardhs', [[312.7, -416.3], [295, -449.5], [277.4, -482.7]]],
  ['Hayward High School, The upper courts', 'haywardhs', [[324.4, -421.4], [312.2, -447]]],
  ['Hayward High School, The lower courts', 'haywardhs', [[307.1, -454.1], [293.8, -482.7]]],
  ['Hayward High School, The softball infield', 'haywardhs', [[301.4, -311.1], [301.4, -317.2], [301.4, -329.5], [301.4, -341.8], [301.4, -347.9]]],
  ['Hayward High School, The baseball infield', 'haywardhs', [[646.2, -321.3], [644.1, -330.5], [639, -346.9], [633.9, -362.2], [629.8, -371.4]]],
  ['Hayward High School, The infield grass', 'haywardhs', [[646.2, -330.5], [640, -344.8], [633.9, -358.1]]],
  ['Galway Downs, The racetrack', 'galway', [[817.6, -289.9], [827.4, -289.9], [837.2, -289.9], [847.5, -290.9], [857.2, -292.5], [867, -294.5]]],
  ['Galway Downs, The training track', 'galway', [[747.8, -364.4], [754.4, -364.9], [761.1, -365.4], [768.3, -367], [775, -368.5], [782.2, -371.1]]],
  ['Galway Downs, The lane by the big fields', 'galway', [[265.7, -519.1], [270, -545.3], [274.4, -571.5], [272.4, -594.9], [270.3, -618.3], [275.4, -644.5]]],
  ['Galway Downs, The lane behind the polo fields', 'galway', [[364.9, -446.1], [389.8, -429.9], [414.7, -413.7], [443.9, -400.6], [473.1, -387.5], [502.2, -374.4]]],
  ['Galway Downs, The way in from the road', 'galway', [[350.5, -472.3], [363.3, -443], [350.5, -408.1], [341.7, -383.2], [333, -358.2]]],
  ['Galway Downs, The yard inside the track', 'galway', [[397.2, -640.4], [413.7, -665.1], [440.9, -691.3], [473.3, -705.7]]],
  ['Newhall Park, The south lot', 'newhall', [[883.6, -839.1], [902.7, -859.1], [923.7, -884.2], [945.7, -916.2]]],
  ['Newhall Park, The east lot', 'newhall', [[1041.9, -752.9], [1045.9, -762.9], [1058.9, -777], [1073, -793]]],
  ['Newhall Park, The path by the creek', 'newhall', [[1211.2, -943.3], [1206.2, -947.3], [1193.2, -957.3], [1174.7, -950.8], [1155.6, -929.8], [1151.6, -913.7]]],
  ['Newhall Park, The path by Turtle Creek Road', 'newhall', [[506.3, -366], [496.8, -371.5], [491.3, -386.3], [489.2, -391.8], [505.1, -421.2], [520.9, -443.8]]],
  ['Newhall Park, The path behind the small pond', 'newhall', [[910.7, -656.7], [914.3, -642.7], [909.7, -628.4], [878, -612.6], [855.4, -589.9], [849.4, -562.1]]],
  ['Newhall Park, The path by the big pond', 'newhall', [[804.7, -559.2], [805.3, -547.5], [804.5, -537.4], [800.7, -525], [785.8, -509.6], [771.2, -499.3]]],
  ['Newhall Park, The oak tree corner', 'newhall', [[939.7, -833.1], [964.8, -822.1], [992.3, -805], [1014.9, -787], [1032.9, -773], [1040.9, -758.9]]],
  ['Newhall Park, The path to the parking lot', 'newhall', [[952.4, -831.1], [961.2, -866.7], [967.4, -896.3], [966.2, -928.9], [968.1, -942.7], [973.5, -955.5]]],
  ['Newhall Park, The dirt path on the hill', 'newhall', [[536.3, -579.7], [543.5, -587.3], [549.2, -596.2], [553.7, -607.8], [563.1, -620.7], [576.8, -637.4]]],
  ['Newhall Park, The path across the hill', 'newhall', [[401.7, -472.5], [411, -479.1], [433.4, -495.1], [458.7, -518], [483.9, -541], [506.6, -547.8]]],
  ['Newhall Park, The path up the hill', 'newhall', [[-17.8, -212.7], [-38.1, -241.4], [-46.2, -256.9], [-68.5, -272.2], [-72.7, -282.7], [-68, -302.9]]],
  ['Newhall Park, The playground', 'newhall', [[965.8, -848.1], [973.8, -842.1], [982.8, -835.1]]],
  ['Saint-Galmier, the lane by the far turn', 'galmier', [[473.7, -425.2], [496.9, -352.4], [513.8, -283], [533.9, -236]], [true, true]],
  ['Le Mans, the lane behind the stands', 'lemans', [[367, -467.4], [340, -474.8], [294.9, -486.6], [207.5, -512.7], [85.8, -549.3]], [true, false]],
  ['Vittel, the gravel training track', 'vittel', [[387.2, -433.4], [615.0, -405.4], [751.7, -662.7], [636.0, -888.1], [421.8, -723.8]]],
  ['Montauban, the lane behind the track', 'montauban', [[330.6, -471.6], [318.6, -493], [281.5, -545], [250.8, -580.8], [235, -599.6]], [true, true]],
  ['Fredonia, Ring Road at the start', 'fredonia', [[14.3, -157.4], [66.6, -132], [86.8, -122.1]], [true, true]],
  ['Fredonia, Ring Road by the woods', 'fredonia', [[308, -122.1], [346.6, -141.3], [389.6, -162.8]], [true, true]],
  ['Ivey Redmon, Beeson Road', 'iveyredmon', [[714.4, -290.1], [708.1, -372.3], [701.6, -523.8]], [true, true]],
  ['Lehigh, Goodman Drive', 'lehigh', [[275.7, -647.1], [221.5, -653], [171.7, -662]], [true, true]],
  ['Lehigh, the road the course crosses', 'lehigh', [[1083.2, -581.9], [1093.3, -582.6]], [true, true]],
  ['Agri Park, along the trees', 'agripark', [[337, -1221.4], [497.3, -1226.6], [645.8, -1231.3]]],
  ['Agri Park, by the pond', 'agripark', [[618.3, -828.9], [613.9, -793.5]], [true, true]],
  ['Franklin Park, Sigourney Street', 'franklin', [[374.2, -470.8], [400.6, -455.9]], [true, true]],
  ['Franklin Park, Walnut Avenue', 'franklin', [[447.2, -374.2], [450.1, -335.7], [622.5, -40]], [false, true]],
  ['Bathurst, The Chase', 'bathurst', [[1522, -950.5], [1545, -902.2]], [true, true]],
  ['Hershey, Hockersville Road', 'hershey', [[580.4, -304.2], [566.2, -276]], [true, true]],
  ['Sanders Ferry, where the course turns', 'sandersferry', [[90.5, -334.4], [124.1, -325.4]], [true, true]],
  ['Sanders Ferry, near the start', 'sandersferry', [[399, -63.7], [401.3, -98.5]], [true, true]],
  ['Fort Vancouver, the park road', 'fortvan', [[118, -514], [140.8, -442.7], [192.6, -355.6], [354.1, -385]]],
  ['Harkness, the drive', 'harkness', [[148.3, 291.8], [336.8, -186.4]]],
  ['Harkness, the farm track', 'harkness', [[588.1, -133.9], [471.6, -170.9]]],
  ["Trentham, the bridge into the parking lot's lane", 'trentham', [[361.9, -531], [314.3, -485.4], [255, -424.5]], [true, false]],
  ['Detweiller, the highway', 'detweiller', [[524.3, -549.2], [524.9, -640], [519.8, -736.6]], [true, true]],
  ['Detweiller, the park road', 'detweiller', [[314, -13.9], [300.5, -22.6], [287.7, -32.4]], [true, true]],
  ['Great Park, the promenade', 'wood', [[100, -561], [500, -564], [800, -569.5], [1100, -568], [1284, -650]]],
  ['Great Park, the walk by the stadium', 'wood', [[944, -566], [969, -487], [958, -318]]],
  ['Great Park, the walk south', 'wood', [[939, -600], [942, -900]]],
  ['Deerfield, the street', 'deerfield', [[507, -257.5], [507.3, -249.4]], [true, true]],
  ['Deerfield, the park road', 'deerfield', [[551.9, -396.9], [560.9, -405]], [true, true]],
  ['Deerfield, the drive', 'deerfield', [[542.6, -448.8], [519, -477], [495.2, -511.3]], [true, true]],
  ['Rancocas Valley, the entrance road', 'rvxc', [[521.8, -710.1], [513.2, -751.1]], [true, true]],
  ['Rancocas Valley, the lane by the stadium', 'rvxc', [[605.3, -334.3], [580.2, -329.4]], [true, true]],
  ['Rancocas Valley, the lane to the highway', 'rvxc', [[835.7, -212.3], [837.8, -197.1]], [true, true]],
  ['Sun Willows, the roundabout', 'sunwillows', [[62, -482.9], [69.2, -474.1], [78.3, -478.2]], [true, true]],
  ['Harlow Platts, the north lot', 'harlow', [[176.5, -292.6], [164.6, -307.6], [152.6, -322.8]]],
  ['Harlow Platts, the south lot', 'harlow', [[95.7, -395.0], [84.6, -409.6], [73.5, -424.4]]],
  ['Harlow Platts, the traffic circle', 'harlow', [[568.9, -282.4], [561.9, -300.8], [580.3, -307.8], [587.3, -289.4], [568.9, -282.4]], [true, true]],
  ['Spa Thermal Park, the drive', 'spa', [[382.6, -475], [375.9, -458.6], [368.3, -442.1], [363.7, -431.8], [362.3, -428.2]], [true, false]],
  ['Spa Thermal Park, the parking lot', 'spa', [[356.3, -418.4], [352.2, -409.2], [351.0, -394.8], [351.2, -382.4], [352.7, -373.7], [356.8, -367.5], [363.0, -364.4], [369.2, -367.0], [373.0, -374.2], [373.3, -384.5], [373.0, -396.8], [371.5, -408.2], [367.6, -417.4]]],
  ['Spa Thermal Park, the road below it', 'spa', [[421.3, -584.3], [423.8, -594.4], [426, -606.3]], [true, true]],
  ['Massey, Albany Drive', 'massey', [[217, -233.9], [224, -235.7], [231, -237.5]], [true, true]],
  ['Massey, the farm lane', 'massey', [[222.4, -219.8], [220.6, -227], [220.9, -234.9]], [true, true]],
  ['Saxton Field, the parking lot', 'saxton', [[441.1, -333.7], [453.6, -324.3], [469.3, -308.6], [478.7, -299.2]]],
  ['Saxton Field, its way out', 'saxton', [[482.5, -315.5], [492.5, -323.0], [498.8, -330.5], [502.5, -337.4], [505.0, -343.1]], [false, true]],
  ['the Agrodome, the farm track', 'agrodome', [[151.3, -41.8], [148.9, -58.0], [146.6, -72.7], [139.5, -93.3], [127.8, -113.9], [113.0, -129.8], [98.3, -141.6], [89.5, -158.1], [85.4, -172.8], [81.3, -187.5], [78.3, -200.4], [83.0, -206.3], [95.4, -212.2], [110.1, -214.6], [121.9, -220.4], [126.6, -228.7], [125.4, -243.4], [120.7, -261.0], [116.0, -278.7], [110.7, -299.3], [110.1, -311.1], [116.0, -321.7], [127.8, -329.3], [145.4, -334.0], [168.9, -334.6], [186.6, -335.2], [204.3, -339.9], [221.9, -345.8], [245.5, -346.4], [263.1, -344.6], [280.8, -349.3], [295.5, -362.3], [310.2, -375.8], [324.9, -385.2], [339.6, -397.0], [357.3, -407.6], [377.9, -414.6], [398.5, -418.2], [422.0, -415.8], [439.7, -412.3], [460.3, -415.2], [477.9, -425.2], [492.6, -438.8], [504.4, -451.1], [519.1, -462.9], [539.7, -475.3], [563.2, -488.8], [592.7, -499.4], [622.1, -509.4], [651.5, -514.1], [680.9, -515.3], [710.4, -519.4], [733.9, -525.3], [757.4, -527.0], [769.2, -530.0], [782.2, -535.9], [788.0, -537.0], [795.0, -539.0]], [true, true]],
  ['Amend Park, the parking lots', 'amend', [[416.2, -179.5], [601.3, -179.5]]],
  ['Amend Park, the lot by the turf field', 'amend', [[210.4, -371.5], [210.4, -521.4]]],
  ['Choctaw Trails, the gravel drive', 'choctaw', [[555.7, -696.6], [585.8, -806.8], [640.4, -1000.3], [679.1, -1141.5], [690.8, -1228.8]]],
  ['Choctaw Trails, the field tracks', 'choctaw', [[584, -799], [703.2, -766.7], [807.6, -738.4], [798.9, -627.8], [759.1, -483.2]]],
  ['Yankton Trail Park, the lot the lap goes around', 'yankton', [[252, -149.5], [298.5, -230]]],
  ['Yankton Trail Park, the east lot', 'yankton', [[602.3, -146], [602.3, -268]]],
  ['Northwestern State, the gravel drive behind the track', 'natchitoches', [[620, -420.1], [570.4, -428.6], [535, -434.1]]],
  ['Northwestern State, the parking lot', 'natchitoches', [[446, -89.6], [508, -83.3]]],
  ['Parkhurst, the lane to the campground', 'parkhurst', [[212.3, -620.6], [288.1, -625.2], [373, -630.3]]],
  ['Parkhurst, the campground road', 'parkhurst', [[527.3, -689.6], [531.2, -773], [533.2, -827.8]]],
  ['Cabell Midland, the tennis courts', 'cabell', [[481, -396], [525, -410.4]]],
  ['Cabell Midland, the gravel road past the barns', 'cabell', [[56.5, -448.6], [85.2, -431.1], [112.1, -426]]],
  ['Hawaii Prep, the road in', 'hpa', [[14.2, -415.8], [6.4, -331.8], [16.6, -286.8]]],
  ['Hawaii Prep, the parking lot by the ball field', 'hpa', [[341, -510], [341, -595]]],
  ['Spokane Valley, the path around the loop', 'spokane', [[383.2, -267.2], [279.8, -319.1], [188.1, -382.5], [79.1, -409.7], [39.2, -359.8], [30.1, -286]]],
  ['Spokane Valley, the gravel road by the railroad', 'spokane', [[-56.7, -300.9], [-52.9, -222.9], [139.2, -172.1], [391.8, -107.1]]],
  ['Hyères, the trotting track', 'hyeres', [[467.9, -93.4], [463.6, -169.4], [456.5, -305.1]]],
  ['Hyères, the wide sand at its south end', 'hyeres', [[325, -510], [328, -550], [350, -590], [350, -620]]],
  ['The Abbey, the parking lot', 'abbey', [[293, -376.3], [293, -422.9]]],
  ['The Abbey, the cart path', 'abbey', [[308.8, -373.2], [359.7, -333.9], [410.6, -315.1]]],
  ['Timpanogos, the cart path by the canal', 'timpanogos', [[885.1, -789.6], [818.9, -551.7], [598.4, -492.3], [740.9, -633]]],
  ["Timpanogos, the range's drive", 'timpanogos', [[133.5, 35.5], [187.2, -61.7], [230, -149.1], [290.6, -310.3]]],
  ['Blue River, the path by the river', 'blueriver', [[70, -458.9], [465.8, -469], [648.2, -222.7], [615, 132.9]]],
  ['Blue River, the parking lot', 'blueriver', [[276.1, 102.1], [276.1, -124.4]]],
  ['Cottonwood Creek, the path by the pond', 'cottonwood', [[604, -533.5], [581, -600.2], [363.4, -226.3], [311, -451.3]]],
  ['Cottonwood Creek, the far path', 'cottonwood', [[409.9, -683.4], [825.2, -878.1], [1023.7, -746.9], [1037.4, -402]]],
  ['the Agrodome, the yard loop', 'agrodome', [[-85.3, -430.5], [-66.4, -435.2], [-42.9, -441.1], [-19.4, -445.2], [-4.7, -438.8], [7.1, -424.6], [12.4, -408.2], [14.2, -392.3], [23.0, -385.8], [33.6, -375.8], [38.9, -364.0], [39.5, -349.3], [33.6, -331.7], [23.0, -315.2], [10.1, -300.5], [-1.7, -289.3], [-10.5, -285.8], [-22.3, -291.1], [-32.3, -298.1], [-40.0, -308.1], [-44.1, -319.9], [-50.0, -324.6]]],
];
/** a venue's view; only the last one kept, as the game keeps the maps of only the last few (lidar.js), its lakes with them
 * @type {{ id: string, v: Promise<any> } | null} */ let last = null;
const view = (/** @type {string} */ id) => (last?.id === id ? last : (last = { id, v: viewOf(OPEN.find((c) => c.id === id), { teams: 8 }) })).v;
/** how far a point is from the middle of the nearest road the map has @param {number[][]} roads @param {number[]} p */
const toRoad = (roads, [x, y]) => Math.min(...roads.flatMap((q) => Array.from({ length: Math.max(0, (q.length - 5) / 2) }, (_, i) => {
  const [a, b, c, d] = q.slice(3 + 2 * i), u = c - a, w = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * w) / (u * u + w * w || 1)));
  return Math.hypot(a + t * u - x, b + t * w - y);
})));

test("the field inside a running track goes right out to its curb, around the bends too", async () => {
  let n = 0;
  for (const id of Object.keys(PAVED)) {
    if (PAVED[id].oval) continue; // (its own, and only as much of its field as differs from the ground there: Pomona)
    const v = await view(id);
    for (const o of tracksOf(v)) {
      n++;
      const P = trackPieces(v, o), edge = P.slice(0, -1).flatMap(({ rows }) => rows.slice(1).flatMap((r, i) => [0, r.length - 1].map((k) => [rows[i][k], r[k]])));
      for (let s = 0; s < ovalAround(o); s += 1.5) {
        const [x, y] = onOval(o, s, -o.w / 2 - 0.02); // (just inside the curb: what's there is inside a piece, or within a few centimeters of one's edge)
        const near = Math.min(...edge.map(([a, b]) => { const ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(a[0] + t * ux - x, a[1] + t * uy - y); }));
        assert.ok(near < 0.6, `${id}: ${near.toFixed(2)} m of bare ground inside the curb at ${s} m around`);
      }
    }
  }
  assert.ok(n, 'there is one');
});

test('a road, a path or a lot past the course goes on to where it really goes, at each of its places', async () => {
  assert.deepEqual([...new Set(PLACES.map((p) => p[1]))].sort(), Object.keys(PAVED).filter((id) => PAVED[id].more || PAVED[id].oval).sort(), 'every venue with ground in paved.js is held to it');
  for (const [name, id, pts, joins = [false, false]] of PLACES) {
    const v = await view(id), four = groundOf(v);
    // each of its points is on one piece of ground, and that piece has no row more than 12 m from the one before
    for (const [x, y] of pts) assert.ok(onGround(v, x, y, 1), `${name}: ground at ${x}, ${y}`);
    for (const { rows } of four) rows.slice(1).forEach((r, i) => r.forEach((p, k) => assert.ok(Math.hypot(p[0] - rows[i][k][0], p[1] - rows[i][k][1]) < 12, `${name}: a gap at ${p}`)));
    const mid = (/** @type {number[]} */ p) => four.map(({ rows }) => rows.some((r, i) => i > 0 && [r, rows[i - 1]].some((q) => Math.hypot((q[0][0] + q[q.length - 1][0]) / 2 - p[0], (q[0][1] + q[q.length - 1][1]) / 2 - p[1]) < Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) / 2 + 5)));
    const through = pts.map(mid).reduce((a, b) => a.map((q, i) => q && b[i]));
    assert.ok(through.includes(true), `${name}: one piece from end to end`);
    const roads = v.roads ?? lidarOf(id)?.osm?.roads ?? [];
    joins.forEach((j, k) => { if (j) assert.ok(toRoad(roads, pts[k ? pts.length - 1 : 0]) < 1.5, `${name}: it meets the map's road`); });
  }
});

test("a venue's other ground comes with its land: a file each, none of it for the other venues' races", async () => {
  const { readdirSync, readFileSync } = await import('node:fs'), at = new URL('../js/data/', import.meta.url), { hasLidar } = await import('../js/render/lidar.js');
  const more = Object.keys(PAVED).filter((id) => PAVED[id].more);
  assert.deepEqual(readdirSync(new URL('paved/', at)).sort(), more.map((id) => `${id}.js`).sort());
  for (const id of more) {
    assert.ok(hasLidar(id), `${id} has land to come with`);
    assert.ok((await /** @type {any} */ (PAVED[id]).more()).GROUND.length, id);
    assert.ok(readFileSync(new URL('paved.js', at), 'utf8').includes(`${id}.js`), id);
  }
  // a page of its own, where nothing has come yet: no ground, and not kept as none
  const fresh = await import(/** @type {any} */ ('../js/data/paved.js?fresh'));
  assert.ok(Object.values(fresh.PAVED).every((v) => !v.ground), 'nothing comes before it is asked for');
  await fresh.moreGround('mis'); await fresh.moreGround('lane'); await fresh.moreGround('nowhere');
  assert.deepEqual(fresh.PAVED.mis.ground, PAVED.mis.ground);
  assert.deepEqual(Object.keys(fresh.PAVED).filter((id) => fresh.PAVED[id].ground), ['mis']);
  const v = /** @type {any} */ ({ sc: { course: { id: 'soon' } } }), g = PAVED.mis.ground;
  PAVED.soon = { more: async () => ({ GROUND: g ?? [] }) };
  assert.equal(groundOf(v).length, 0); assert.equal(onGround(v, 314, -299), false);
  PAVED.soon.ground = g;
  assert.ok(groundOf(v).length && onGround(v, 314, -299), 'laid once it has come');
  delete PAVED.soon;
});

test("ground drawn bare takes the photograph's color where the ground around it does", () => {
  assert.equal(photoOwn([0.42, 0.5, 0.3], 1), 1, 'grass in the sun');
  assert.equal(photoOwn([0.3, 0.45, 0.44], 1), 0, "a tree's blue-green");
  assert.equal(photoOwn([0.42, 0.5, 0.3], 0.3), 0, 'deep shade');
});

test('what is drawn bare starts on the lap, in order', () => {
  for (const [id, { bare }] of Object.entries(PAVED)) if (bare) {
    const lap = courseById(id).lap;
    assert.ok(bare[0][1] <= lap, `${id}: ${bare[0]} of ${lap}`);
    bare.forEach(([a, b], k) => assert.ok(a < b && a >= (bare[k - 1]?.[1] ?? 0), `${id}: ${a} to ${b}`));
  }
});

test('a race on a real route is drawn bare on the same ground as the lap is', () => {
  let n = 0;
  for (const [id, { bare }] of Object.entries(PAVED)) if (bare) {
    const base = courseById(id);
    for (const [a, b] of bare) for (const p of [a, (a + b) / 2, b]) assert.ok(bareAt({ sc: { course: base } }, p), `${id}: bare at ${p}`);
    for (const D of Object.keys(ROUTES[id]?.races ?? {}).map(Number)) {
      const course = routed(base, D), of = course.route?.of;
      if (!of) continue;
      n++;
      for (let i = 0; i < D; i++) assert.equal(bareAt({ sc: { course } }, i), bare.some(([a, b]) => of[i] >= a && of[i] <= b), `${id} ${D}: at ${i}, the lap's ${of[i]}`);
    }
  }
  assert.ok(n > 10, `${n} races`);
});

test("Pomona's track is whole, blue and lined", async () => {
  const v = await view('pomona'), o = tracksOf(v)[0], L = ovalAround(o), one = 2 * (o.str + Math.PI * (o.r + 0.3)), G = PAVED.pomona;
  assert.equal(tracksOf(v).length, 1);
  assert.ok(Math.abs(one - 400) < 3, `${one.toFixed(0)} m around in lane one`);
  for (let t = 0; t < L; t += 5) for (const off of [-4.5, 0, 4.5]) { const [x, y] = onOval(o, t, off); assert.equal(trackAt(v, x, y), 'track', `at ${t} m around`); assert.ok(ownTrack(v, x, y)); }
  assert.equal(trackAt(v, o.x, o.y), null, 'the grass inside is left as it is');
  assert.equal(trackColor(v), '#4d7fae');
  for (const c of OPEN) if (c.id !== 'pomona') assert.equal(trackColor({ sc: { course: c } }), c.oval400?.col ?? null, `${c.id} keeps its own color`);
  assert.ok(trackMarks(v, o).length >= 9, 'its lanes are painted');
  for (const [a, b] of G.bare ?? []) for (const p of [a, b]) assert.ok(bareAt({ sc: { course: courseById('pomona') } }, p));
});

test('nothing by the course is lost to that ground: tents, buses, fans and stakes', async () => {
  for (const id of Object.keys(PAVED)) {
    const v = await view(id), T = v.scn.dayThings();
    const kept = PAVED[id];
    delete PAVED[id]; // (as they stand without it)
    v.scn.things = null;
    const was = v.scn.dayThings();
    PAVED[id] = kept; v.scn.things = T;
    const kinds = (/** @type {any[]} */ L) => L.map((t) => t.kind).sort().join();
    if (id !== 'pomona') assert.equal(kinds(T), kinds(was), `${id}: as many of each`);
    else assert.ok(T.length >= was.length, 'pomona: no fewer');
    const clear = v.clearOf();
    for (const t of T) {
      const w = t.kind === 'bus' ? 6 : 3;
      assert.ok(!standsOn(v, t.x, t.y, w), `${id}: a ${t.kind} on the road at ${t.x.toFixed()}, ${t.y.toFixed()}`);
      assert.ok(clear(t.x, t.y, w) && !v.wetAt(t.x, t.y, 1), `${id}: a ${t.kind} on the course or in water`);
    }
    assert.equal(onGrass(v, was, () => false).length, was.length);
    let fans = 0, lost = 0, on = 0, stakes = 0;
    for (let s = 1; s < v.sc.track.D - 1; s += 3) for (const side of [-1, 1]) {
      const [ex, ey] = v.side(v.at(s), side * v.hw(s));
      if (!kept.oval && ownTrack(v, ex, ey)) stakes++; // (no rope goes where the edge is on the track)
      if (!v.fanOK(s, side, 1.6)) continue;
      fans++;
      const at = fanPlace(v, s, side, 1.6);
      if (!at) { lost++; continue; }
      const [x, y] = v.side(v.at(at[0]), side * (v.hw(at[0]) + at[1]));
      if (ownTrack(v, x, y)) on++;
    }
    assert.ok(fans > 500, `${id}: ${fans} places for fans`);
    assert.deepEqual([on, stakes], [0, 0], `${id}: fans on the track, stakes left out`);
    assert.ok(lost <= fans * 0.03, `${id}: ${lost} of ${fans} fans lost`);
  }
});

test('a point is on the other ground just when one of its pieces has it, all along a course', async () => {
  // (as it was asked before, with .some(), and of every piece, not the square's alone)
  const inside = (/** @type {number[][]} */ q, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ m) => {
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const [px, py] = q[k], ux = q[(k + 1) % 4][0] - px, uy = q[(k + 1) % 4][1] - py;
      s += ux * (y - py) - uy * (x - px) > 0 ? 1 : -1;
      const t = Math.max(0, Math.min(1, ((x - px) * ux + (y - py) * uy) / (ux * ux + uy * uy || 1)));
      if (m && Math.hypot(x - px - t * ux, y - py - t * uy) < m) return true;
    }
    return Math.abs(s) === 4;
  };
  for (const id of ['mtsac', 'pomona', 'oakville', 'elgoibar']) {
    const v = await view(id), four = groundOf(v).filter(({ g }) => !g.litter).flatMap(({ rows }) => rows.slice(1).map((b, i) => [rows[i][0], rows[i][b.length - 1], b[b.length - 1], b[0]]));
    let on = 0, off = 0;
    for (let s = 0; s < v.sc.track.D; s += 1.7) for (let o = -13; o <= 13; o += 2.3) {
      const [x, y] = v.side(v.at(s), o);
      for (const m of [0, 1]) {
        const is = four.some((q) => inside(q, x, y, m));
        assert.equal(onGround(v, x, y, m), is, `${id}: ${o} m across at ${s}`);
        if (is) on++; else off++;
      }
    }
    assert.ok(on > 20 && off > 20, `${id}: ${on} on it, ${off} not`);
  }
});

test('the race is on the road behind the trees, between its curbs, and under the footbridge onto the Airstrip', async () => {
  const v = /** @type {any} */ (await viewOf(OPEN.find((c) => c.id === 'mtsac'), { div: 'hsB', teams: 8 })), { X, Y, hwL } = v;
  for (let s = 2462; s < 2646; s++) {
    const dx = X[s + 1] - X[s - 1], dy = Y[s + 1] - Y[s - 1], l = Math.hypot(dx, dy), w = s < 2606 ? hwL[s] - 0.3 : 0;
    assert.ok(l / 2 > 0.9 && l / 2 < 1.05, `${s} m: a meter is ${(l / 2).toFixed(2)} m of road`);
    for (const o of [-w, 0, w]) assert.ok(onGround(v, X[s] - (o * dy) / l, Y[s] + (o * dx) / l), `${s} m, ${o.toFixed(1)} m across`);
  }
  const at = [343.3 + 352.7, -384.6 - 400.4].map((q) => q / 2); // (the footbridge, from one landing to the other)
  assert.ok(Math.min(...Array.from(X, (x, s) => Math.hypot(x - at[0], Y[s] - at[1]))) < 2.5, 'under the footbridge');
});
