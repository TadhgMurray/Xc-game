// Ground at a venue that isn't the race's course but that the course runs along, onto or over: the rest of a running track,
// a road or a path past where the course leaves it, a lot. Drawn by the 3D ground (chaseGL.js groundMesh; made up by
// xcTracks.js), so what's run on goes on where it really does and doesn't stop square at the course's own end. Only drawn:
// the footing, and the times, are the course's. Traced from the aerial photographs (Holyrood, which has none, from
// OpenStreetMap), in the game's meters.

/**
 * way: a strip down a line of points [x, y, how wide], smoothed; ring: the line closes on itself, and is the strip's left edge
 * band: the ground between two lines of points
 * surf: what it's made of ('road': the asphalt of the roads around, with its shoulders, chaseRoads.js); col: its color, if
 * not that surface's own. over: laid over the course, not under it. curve: a band's two sides curved through their points; worn:
 * no curb, its edges broken up into the ground beside. litter: only what lies on the ground, so trees and grass grow up through it
 * isle: an island in a road, a curb around it
 * @typedef {{ way?: number[][], ring?: boolean, band?: [number[][], number[][]], surf: 'paved' | 'gravel' | 'dirt' | 'track' | 'turf' | 'road', col?: string, over?: boolean, curve?: boolean, worn?: boolean, litter?: boolean, isle?: boolean }} Ground
 */
/**
 * more: what there is, in a file of the venue's own (paved/<id>.js): a race needs only its own venue's
 * ground: that, once it has come (moreGround)
 * bare: the course's meters [from, to] drawn as the ground they lie on, where what's listed here is what's run on
 * oval: a 400 m track, as xcTracks.js draws them: its middle, the way its straights lie, its lanes, and its color if not the usual red
 * paint: the lines on its roads: along which points, how wide (0.12 m), what color (white), and dashes [m on, every m]
 * @typedef {{ line: number[][], w?: number, col?: string, dash?: [number, number] }} Paint
 * @typedef {{ more?: () => Promise<{ GROUND: Ground[], PAINT?: Paint[] }>, ground?: Ground[], paint?: Paint[], bare?: [number, number][], oval?: { at: [number, number], u: [number, number], str: number, r: number, w: number, lanes: number, col?: string } }} Venue
 */

const BLUE = '#4d7fae';

/** @type {Record<string, Venue>} */
export const PAVED = {
  // the grass the lane comes out on
  pocatello: { bare: [[4961, 4995]] },
  // the grass past the fence
  lane: { bare: [[1750, 1796], [3871, 3935]] },
  // the open grass at the back wall, by the creek and before the wash
  cave: { bare: [[656, 749], [1559, 1624], [2552, 2606]] },
  // the field out of the wood, and the one before the second creek
  oatlands: { bare: [[3274, 3302], [3902, 3962]] },
  // the corners of the two fields the trail comes out on
  ggp: { bare: [[1201, 1247], [3992, 4069]] },
  // the grass along the wood, up to where the trail goes in
  tomsawyer: { bare: [[857, 1084]] },
  wood: { more: () => import('./paved/wood.js') },
  mis: { more: () => import('./paved/mis.js') },
  pomona: { oval: { at: [329.8, -190.5], u: [0, 1], str: 84.4, r: 36.3, w: 10, lanes: 8, col: BLUE },
    bare: [[425, 541], [1323, 1450], [3534, 3660], [5744, 5871], [7956, 8068]], more: () => import('./paved/pomona.js') },
  cedarville: { more: () => import('./paved/cedarville.js') },
  wakemed: { bare: [[497, 545], [2062, 2184], [4680, 4793]], more: () => import('./paved/wakemed.js') },
  woodward: { bare: [[340, 678], [2736, 2863], [4808, 5138]], more: () => import('./paved/woodward.js') },
  mtsac: { bare: [[0, 159], [2452, 2689], [4038, 4160], [4245, 4262]], more: () => import('./paved/mtsac.js') },
  mcalpine: { bare: [[231, 256]], more: () => import('./paved/mcalpine.js') },
  balboa: { more: () => import('./paved/balboa.js') },
  cinque: { more: () => import('./paved/cinque.js') },
  wartburg: { more: () => import('./paved/wartburg.js') },
  bowdoin: { bare: [[2918, 2985]], more: () => import('./paved/bowdoin.js') },
  italica: { more: () => import('./paved/italica.js') },
  houghton: { more: () => import('./paved/houghton.js') },
  hartranch: { more: () => import('./paved/hartranch.js') },
  hyeres: { more: () => import('./paved/hyeres.js') },
  galmier: { more: () => import('./paved/galmier.js') },
  lemans: { more: () => import('./paved/lemans.js') },
  montauban: { more: () => import('./paved/montauban.js') },
  // the turf track and the field that the course crosses on its way into the wood and out of it
  pontet: { bare: [[2623, 2717], [3153, 3221], [4406, 4494], [4931, 5003], [6979, 7067], [7503, 7576], [9556, 9643], [10079, 10154]] },
  fredonia: { more: () => import('./paved/fredonia.js') },
  iveyredmon: { more: () => import('./paved/iveyredmon.js') },
  // the fairway at the end of the sandy edge
  unm: { bare: [[655, 729], [4008, 4083], [7362, 7436]] },
  lehigh: { more: () => import('./paved/lehigh.js') },
  agripark: { more: () => import('./paved/agripark.js') },
  // the open grass down to the dam
  wingate: { bare: [[1123, 1185], [4130, 4192], [7136, 7198]] },
  bathurst: { more: () => import('./paved/bathurst.js') },
  // the mown lane between the woods, and the lawns past the houses
  bigspring: { bare: [[3898, 3977], [4043, 4252], [4638, 4992]] },
  hershey: { more: () => import('./paved/hershey.js') },
  sandersferry: { more: () => import('./paved/sandersferry.js') },
  fortvan: { more: () => import('./paved/fortvan.js') },
  // the mown grass on past the ditch
  dreampark: { bare: [[616, 655], [5451, 5564]] },
  harkness: { more: () => import('./paved/harkness.js') },
  trentham: { more: () => import('./paved/trentham.js') },
  sunwillows: { more: () => import('./paved/sunwillows.js') },
  detweiller: { more: () => import('./paved/detweiller.js') },
  harlow: { bare: [[1011, 1094], [3435, 3525]], more: () => import('./paved/harlow.js') },
  spa: { more: () => import('./paved/spa.js') },
  massey: { bare: [[1167, 1315]], more: () => import('./paved/massey.js') },
  deerfield: { more: () => import('./paved/deerfield.js') },
  rvxc: { more: () => import('./paved/rvxc.js') },
  ohiontr: { more: () => import('./paved/ohiontr.js') },
  albufeira: { more: () => import('./paved/albufeira.js') },
  casper: { more: () => import('./paved/casper.js') },
  devens: { more: () => import('./paved/devens.js') },
  stanfordgc: { bare: [[388, 452], [833, 888], [952, 977], [2011, 2037], [2259, 2286], [2777, 2833], [2898, 2921], [3956, 3980], [4204, 4230], [4722, 4778], [4843, 4865], [5902, 5924], [6150, 6173], [6665, 6724], [6789, 6808], [7847, 7868]], more: () => import('./paved/stanfordgc.js') },
  elgoibar: { more: () => import('./paved/elgoibar.js') },
  sunkenmeadow: { more: () => import('./paved/sunkenmeadow.js') },
  oakville: { more: () => import('./paved/oakville.js') },
  saxton: { bare: [[404, 512]], more: () => import('./paved/saxton.js') },
  agrodome: { more: () => import('./paved/agrodome.js') },
  timpanogos: { more: () => import('./paved/timpanogos.js') },
  blueriver: { more: () => import('./paved/blueriver.js') },
  cottonwood: { more: () => import('./paved/cottonwood.js') },
  abbey: { more: () => import('./paved/abbey.js') },
  vittel: { more: () => import('./paved/vittel.js') },
  kenyon: { more: () => import('./paved/kenyon.js') },
  getafe: { more: () => import('./paved/getafe.js') },
  almodovar: { more: () => import('./paved/almodovar.js') },
  fanshawe: { more: () => import('./paved/fanshawe.js') },
  amend: { more: () => import('./paved/amend.js') },
  choctaw: { more: () => import('./paved/choctaw.js') },
  spokane: { more: () => import('./paved/spokane.js') },
  flagstaff: { more: () => import('./paved/flagstaff.js') },
  grahamcreek: { more: () => import('./paved/grahamcreek.js') },
  osage: { more: () => import('./paved/osage.js') },
  bluesky: { more: () => import('./paved/bluesky.js') },
  youthtowne: { more: () => import('./paved/youthtowne.js') },
  yankton: { more: () => import('./paved/yankton.js') },
  natchitoches: { more: () => import('./paved/natchitoches.js') },
  parkhurst: { more: () => import('./paved/parkhurst.js') },
  cabell: { more: () => import('./paved/cabell.js') },
  hpa: { more: () => import('./paved/hpa.js'), oval: { at: [126.6, -461.7], u: [0.5628, -0.8266], str: 101.2, r: 31, w: 10.2, lanes: 8 } },
  vcp: { more: () => import('./paved/vcp.js') },
  liu: { more: () => import('./paved/liu.js') },
  bucknell: { more: () => import('./paved/bucknell.js') },
  brookside: { more: () => import('./paved/brookside.js') },
  haywardhs: { more: () => import('./paved/haywardhs.js') },
  newhall: { more: () => import('./paved/newhall.js') },
  galway: { more: () => import('./paved/galway.js') },
};

/** a venue's other ground, fetched once (lidar.js, along with its land) @param {string} id */
export async function moreGround(id) {
  const v = PAVED[id];
  if (v?.more && !v.ground) { const m = await v.more(); v.paint = m.PAINT; v.ground = m.GROUND; }
}
