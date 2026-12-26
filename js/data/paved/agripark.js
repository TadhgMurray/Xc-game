// the farm's roads: from the gate, along the trees and up; and by the pond
/** @type {import('../paved.js').Ground[]} */
export const GROUND = [
  // (North Quality and West Cassatt: the lane past the farm building, and the dirt track on from it to the crossroads)
  { surf: 'dirt', col: '#b39c74', over: true, way: [[364.1, -477.7, 4.4], [413.6, -475.2, 4.4], [528.5, -469.5, 4.4], [631.4, -464.4, 4.4], [698.4, -459.8, 4.4], [715, -458, 4.4]] },
  { surf: 'dirt', col: '#b39c74', over: true, way: [[364.1, -477.7, 4.4], [365.4, -440, 4.4], [366.8, -389, 4.4], [367, -380, 4.4], [373.4, -238.3, 4.4]] },
  { surf: 'road', over: true, way: [[847.7, -449.5, 6.4], [843, -452, 6.4], [827.9, -450.9, 6.4], [773.5, -453.6, 6.4], [721.7, -457, 6.4], [713, -458.2, 6.4]] },
  // (the gravel lane along the trees; the race runs on the grass beside it)
  { surf: 'gravel', over: true, way: [[327.2, -1222.3, 5], [337.0, -1221.4, 5], [380.0, -1221.9, 5], [421.0, -1223.1, 5], [497.3, -1226.6, 5], [542.2, -1227.8, 5], [600.9, -1229.4, 5], [620.4, -1230.5, 5], [645.8, -1231.3, 5], [655.6, -1227.2, 5], [663.4, -1220.4, 5], [667.9, -1208.6, 5]] },
  { surf: 'road', over: true, way: [[618.3, -828.9, 7], [615.1, -816.7, 7], [614.3, -799.9, 7], [613.9, -793.5, 7]] },
];
