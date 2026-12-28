// A venue measured from the air (js/data/lidar/*.js, built by tools/lidar/build.py from USGS 3DEP airborne LiDAR, a
// national survey's, or tools/lidar/synth.py's stand-in from open elevation, canopy height and building maps):
// its land every few meters and every tree as it stands (where, how tall, how wide its crown at four heights), with
// the aerial photograph (img/<id>-aerial.jpg, USGS NAIP) the ground is colored from. Loaded only for a race there.
// In the behind view the trees are 3D crowns in the one depth-tested picture with the ground (chaseGL.js treeMesh),
// so a crown is never cut by a sprite's edge and hides, and is hidden by, the land and other crowns pixel by pixel.

import { footOf, leanOf, stemOf } from './crowns.js';
import { GRAIN, WOOD } from './look.js';
import { BARK, GROWN, HEADS, KIND, clearOf, grow, woodOver } from './treeShapes.js';
import { moreGround } from '../data/paved.js';
import { FENCES_OF } from '../data/fences.js';
import { MAPPED_OF } from '../data/mapped.js';
import { Corners, Indices } from './corners.js';

/** @typedef {{ roads: any[][], blds: number[][], rails?: number[][], water?: number[][], decks?: number[][], fences?: any[][], mapped?: { WAYS: any[][], AREAS: any[][], LINES: any[][], THINGS: any[][] } }} OsmFeat the roads, buildings, railroads and open water around a venue, and the planks over it (chase.js planks) (js/data/osm, tools/lidar/osmfeat.py) */
/** @typedef {{ x0: number, y0: number, z0: number, step: number, nx: number, ny: number, H: Float32Array,
 *   T: Int16Array, nt: number, photo: HTMLCanvasElement | HTMLImageElement | null, bytes: Blob | null,
 *   box: [number, number, number, number], osm: OsmFeat | null,
 *   brush: import('./undergrowth.js').Brush | null }} Lidar brush: how thick it is under the trees, where that was measured
 *   box: the photo's ground, x0 y0 x1 y1; osm: its roads and buildings, where they've been gathered; bytes: the photo's
 *   file as it came, for the worker to decode its pixels from (chaseGL.js photoOf) without fetching it again */

/** the venues measured, each its data module (esbuild makes each a chunk of its own, fetched only for a race there);
 * its photo is img/<id>-aerial.jpg and the photo's ground (x0, y0, x1, y1 in game meters) is the module's box */
const HAS = /** @type {Record<string, () => Promise<{ LIDAR: any }>>} */ ({
  lavern: () => import('../data/lidar/lavern.js'),
  mtsac: () => import('../data/lidar/mtsac.js'),
  holmdel: () => import('../data/lidar/holmdel.js'),
  zimmer: () => import('../data/lidar/zimmer.js'),
  lehigh: () => import('../data/lidar/lehigh.js'),
  ganscreek: () => import('../data/lidar/ganscreek.js'),
  franklin: () => import('../data/lidar/franklin.js'),
  apalachee: () => import('../data/lidar/apalachee.js'),
  panorama: () => import('../data/lidar/panorama.js'),
  detweiller: () => import('../data/lidar/detweiller.js'),
  osu: () => import('../data/lidar/osu.js'),
  vcp: () => import('../data/lidar/vcp.js'),
  woodward: () => import('../data/lidar/woodward.js'),
  crystal: () => import('../data/lidar/crystal.js'),
  khp: () => import('../data/lidar/khp.js'),
  bathurst: () => import('../data/lidar/bathurst.js'),
  moesgaard: () => import('../data/lidar/moesgaard.js'),
  parliament: () => import('../data/lidar/parliament.js'),
  belgrade: () => import('../data/lidar/belgrade.js'),
  kololo: () => import('../data/lidar/kololo.js'),
  abbotstown: () => import('../data/lidar/abbotstown.js'),
  glendoveer: () => import('../data/lidar/glendoveer.js'),
  tomsawyer: () => import('../data/lidar/tomsawyer.js'),
  holyrood: () => import('../data/lidar/holyrood.js'),
  italica: () => import('../data/lidar/italica.js'),
  elgoibar: () => import('../data/lidar/elgoibar.js'),
  fukuoka: () => import('../data/lidar/fukuoka.js'),
  balboa: () => import('../data/lidar/balboa.js'),
  mandria: () => import('../data/lidar/mandria.js'),
  cinque: () => import('../data/lidar/cinque.js'),
  bydgoszcz: () => import('../data/lidar/bydgoszcz.js'),
  belmont: () => import('../data/lidar/belmont.js'),
  mcalpine: () => import('../data/lidar/mcalpine.js'),
  dannehl: () => import('../data/lidar/dannehl.js'),
  hershey: () => import('../data/lidar/hershey.js'),
  obetz: () => import('../data/lidar/obetz.js'),
  rimrock: () => import('../data/lidar/rimrock.js'),
  westwindsor: () => import('../data/lidar/westwindsor.js'),
  watts: () => import('../data/lidar/watts.js'),
  atapuerca: () => import('../data/lidar/atapuerca.js'),
  chamberscreek: () => import('../data/lidar/chamberscreek.js'),
  johnhunt: () => import('../data/lidar/johnhunt.js'),
  angelmounds: () => import('../data/lidar/angelmounds.js'),
  oatlands: () => import('../data/lidar/oatlands.js'),
  iveyredmon: () => import('../data/lidar/iveyredmon.js'),
  capdecouverte: () => import('../data/lidar/capdecouverte.js'),
  plouay: () => import('../data/lidar/plouay.js'),
  laeken: () => import('../data/lidar/laeken.js'),
  wollaton: () => import('../data/lidar/wollaton.js'),
  yankton: () => import('../data/lidar/yankton.js'),
  forestakers: () => import('../data/lidar/forestakers.js'),
  hopkinton: () => import('../data/lidar/hopkinton.js'),
  stlawrence: () => import('../data/lidar/stlawrence.js'),
  whitetail: () => import('../data/lidar/whitetail.js'),
  riverside: () => import('../data/lidar/riverside.js'),
  pomona: () => import('../data/lidar/pomona.js'),
  wartburg: () => import('../data/lidar/wartburg.js'),
  lubbock: () => import('../data/lidar/lubbock.js'),
  houghton: () => import('../data/lidar/houghton.js'),
  slcrac: () => import('../data/lidar/slcrac.js'),
  rutledge: () => import('../data/lidar/rutledge.js'),
  dreampark: () => import('../data/lidar/dreampark.js'),
  kearney: () => import('../data/lidar/kearney.js'),
  hartranch: () => import('../data/lidar/hartranch.js'),
  ohiontr: () => import('../data/lidar/ohiontr.js'),
  colfax: () => import('../data/lidar/colfax.js'),
  salem: () => import('../data/lidar/salem.js'),
  lockhaven: () => import('../data/lidar/lockhaven.js'),
  fortdodge: () => import('../data/lidar/fortdodge.js'),
  wingate: () => import('../data/lidar/wingate.js'),
  bostick: () => import('../data/lidar/bostick.js'),
  hereford: () => import('../data/lidar/hereford.js'),
  walkingstick: () => import('../data/lidar/walkingstick.js'),
  shelby: () => import('../data/lidar/shelby.js'),
  ashcreek: () => import('../data/lidar/ashcreek.js'),
  arcade: () => import('../data/lidar/arcade.js'),
  milliken: () => import('../data/lidar/milliken.js'),
  oahu: () => import('../data/lidar/oahu.js'),
  carleton: () => import('../data/lidar/carleton.js'),
  stolaf: () => import('../data/lidar/stolaf.js'),
  saukie: () => import('../data/lidar/saukie.js'),
  bigspring: () => import('../data/lidar/bigspring.js'),
  ames: () => import('../data/lidar/ames.js'),
  unm: () => import('../data/lidar/unm.js'),
  genesee: () => import('../data/lidar/genesee.js'),
  fredonia: () => import('../data/lidar/fredonia.js'),
  fortvan: () => import('../data/lidar/fortvan.js'),
  harkness: () => import('../data/lidar/harkness.js'),
  sandersferry: () => import('../data/lidar/sandersferry.js'),
  ridges: () => import('../data/lidar/ridges.js'),
  penrose: () => import('../data/lidar/penrose.js'),
  oldsettlers: () => import('../data/lidar/oldsettlers.js'),
  sunwillows: () => import('../data/lidar/sunwillows.js'),
  lane: () => import('../data/lidar/lane.js'),
  bartlett: () => import('../data/lidar/bartlett.js'),
  albufeira: () => import('../data/lidar/albufeira.js'),
  cave: () => import('../data/lidar/cave.js'),
  nrc: () => import('../data/lidar/nrc.js'),
  hardwick: () => import('../data/lidar/hardwick.js'),
  challans: () => import('../data/lidar/challans.js'),
  lemans: () => import('../data/lidar/lemans.js'),
  montauban: () => import('../data/lidar/montauban.js'),
  vittel: () => import('../data/lidar/vittel.js'),
  galmier: () => import('../data/lidar/galmier.js'),
  pontet: () => import('../data/lidar/pontet.js'),
  hyeres: () => import('../data/lidar/hyeres.js'),
  kenyon: () => import('../data/lidar/kenyon.js'),
  flagstaff: () => import('../data/lidar/flagstaff.js'),
  grahamcreek: () => import('../data/lidar/grahamcreek.js'),
  osage: () => import('../data/lidar/osage.js'),
  bluesky: () => import('../data/lidar/bluesky.js'),
  youthtowne: () => import('../data/lidar/youthtowne.js'),
  liu: () => import('../data/lidar/liu.js'),
  bucknell: () => import('../data/lidar/bucknell.js'),
  getafe: () => import('../data/lidar/getafe.js'),
  almodovar: () => import('../data/lidar/almodovar.js'),
  fanshawe: () => import('../data/lidar/fanshawe.js'),
  falkirk: () => import('../data/lidar/falkirk.js'),
  stromlo: () => import('../data/lidar/stromlo.js'),
  toro: () => import('../data/lidar/toro.js'),
  wood: () => import('../data/lidar/wood.js'),
  brookside: () => import('../data/lidar/brookside.js'),
  haywardhs: () => import('../data/lidar/haywardhs.js'),
  newhall: () => import('../data/lidar/newhall.js'),
  galway: () => import('../data/lidar/galway.js'),
  lisbon: () => import('../data/lidar/lisbon.js'),
  casper: () => import('../data/lidar/casper.js'),
  cedarville: () => import('../data/lidar/cedarville.js'),
  calvin: () => import('../data/lidar/calvin.js'),
  pennstate: () => import('../data/lidar/pennstate.js'),
  thetford: () => import('../data/lidar/thetford.js'),
  principia: () => import('../data/lidar/principia.js'),
  devens: () => import('../data/lidar/devens.js'),
  stjames: () => import('../data/lidar/stjames.js'),
  bethpage: () => import('../data/lidar/bethpage.js'),
  pocatello: () => import('../data/lidar/pocatello.js'),
  mciver: () => import('../data/lidar/mciver.js'),
  eagle: () => import('../data/lidar/eagle.js'),
  stanfordgc: () => import('../data/lidar/stanfordgc.js'),
  killens: () => import('../data/lidar/killens.js'),
  ponaganset: () => import('../data/lidar/ponaganset.js'),
  oakville: () => import('../data/lidar/oakville.js'),
  queensbury: () => import('../data/lidar/queensbury.js'),
  oaklawn: () => import('../data/lidar/oaklawn.js'),
  reno: () => import('../data/lidar/reno.js'),
  ashton: () => import('../data/lidar/ashton.js'),
  toka: () => import('../data/lidar/toka.js'),
  gardner: () => import('../data/lidar/gardner.js'),
  goddard: () => import('../data/lidar/goddard.js'),
  masterson: () => import('../data/lidar/masterson.js'),
  polegreen: () => import('../data/lidar/polegreen.js'),
  pierce: () => import('../data/lidar/pierce.js'),
  monu: () => import('../data/lidar/monu.js'),
  ggp: () => import('../data/lidar/ggp.js'),
  harlow: () => import('../data/lidar/harlow.js'),
  highland: () => import('../data/lidar/highland.js'),
  gcsu: () => import('../data/lidar/gcsu.js'),
  bourbon: () => import('../data/lidar/bourbon.js'),
  belfast: () => import('../data/lidar/belfast.js'),
  barge: () => import('../data/lidar/barge.js'),
  hagley: () => import('../data/lidar/hagley.js'),
  spa: () => import('../data/lidar/spa.js'),
  massey: () => import('../data/lidar/massey.js'),
  ungxc: () => import('../data/lidar/ungxc.js'),
  deerfield: () => import('../data/lidar/deerfield.js'),
  rvxc: () => import('../data/lidar/rvxc.js'),
  silvercreek: () => import('../data/lidar/silvercreek.js'),
  halswell: () => import('../data/lidar/halswell.js'),
  saxton: () => import('../data/lidar/saxton.js'),
  agrodome: () => import('../data/lidar/agrodome.js'),
  ascot: () => import('../data/lidar/ascot.js'),
  blueriver: () => import('../data/lidar/blueriver.js'),
  timpanogos: () => import('../data/lidar/timpanogos.js'),
  cottonwood: () => import('../data/lidar/cottonwood.js'),
  abbey: () => import('../data/lidar/abbey.js'),
  amend: () => import('../data/lidar/amend.js'),
  choctaw: () => import('../data/lidar/choctaw.js'),
  spokane: () => import('../data/lidar/spokane.js'),
  natchitoches: () => import('../data/lidar/natchitoches.js'),
  parkhurst: () => import('../data/lidar/parkhurst.js'),
  cabell: () => import('../data/lidar/cabell.js'),
  hpa: () => import('../data/lidar/hpa.js'),
  trentham: () => import('../data/lidar/trentham.js'),
  wakemed: () => import('../data/lidar/wakemed.js'),
  wickham: () => import('../data/lidar/wickham.js'),
  sunkenmeadow: () => import('../data/lidar/sunkenmeadow.js'),
  bowdoin: () => import('../data/lidar/bowdoin.js'),
  griak: () => import('../data/lidar/griak.js'),
  mis: () => import('../data/lidar/mis.js'),
  agripark: () => import('../data/lidar/agripark.js'),
});
/** the venues whose roads and buildings around the course are drawn (OpenStreetMap), each its data module */
const OSM_HAS = /** @type {Record<string, () => Promise<{ OSM: OsmFeat }>>} */ ({
  crystal: () => import('../data/osm/crystal.js'),
  lavern: () => import('../data/osm/lavern.js'),
  mtsac: () => import('../data/osm/mtsac.js'),
  glendoveer: () => import('../data/osm/glendoveer.js'),
  khp: () => import('../data/osm/khp.js'),
  lehigh: () => import('../data/osm/lehigh.js'),
  zimmer: () => import('../data/osm/zimmer.js'),
  apalachee: () => import('../data/osm/apalachee.js'),
  balboa: () => import('../data/osm/balboa.js'),
  bathurst: () => import('../data/osm/bathurst.js'),
  belgrade: () => import('../data/osm/belgrade.js'),
  bydgoszcz: () => import('../data/osm/bydgoszcz.js'),
  cinque: () => import('../data/osm/cinque.js'),
  detweiller: () => import('../data/osm/detweiller.js'),
  elgoibar: () => import('../data/osm/elgoibar.js'),
  franklin: () => import('../data/osm/franklin.js'),
  fukuoka: () => import('../data/osm/fukuoka.js'),
  ganscreek: () => import('../data/osm/ganscreek.js'),
  holmdel: () => import('../data/osm/holmdel.js'),
  holyrood: () => import('../data/osm/holyrood.js'),
  italica: () => import('../data/osm/italica.js'),
  kololo: () => import('../data/osm/kololo.js'),
  mandria: () => import('../data/osm/mandria.js'),
  moesgaard: () => import('../data/osm/moesgaard.js'),
  osu: () => import('../data/osm/osu.js'),
  panorama: () => import('../data/osm/panorama.js'),
  parliament: () => import('../data/osm/parliament.js'),
  tomsawyer: () => import('../data/osm/tomsawyer.js'),
  vcp: () => import('../data/osm/vcp.js'),
  woodward: () => import('../data/osm/woodward.js'),
  abbotstown: () => import('../data/osm/abbotstown.js'),
  belmont: () => import('../data/osm/belmont.js'),
  mcalpine: () => import('../data/osm/mcalpine.js'),
  dannehl: () => import('../data/osm/dannehl.js'),
  hershey: () => import('../data/osm/hershey.js'),
  obetz: () => import('../data/osm/obetz.js'),
  rimrock: () => import('../data/osm/rimrock.js'),
  westwindsor: () => import('../data/osm/westwindsor.js'),
  watts: () => import('../data/osm/watts.js'),
  atapuerca: () => import('../data/osm/atapuerca.js'),
  chamberscreek: () => import('../data/osm/chamberscreek.js'),
  johnhunt: () => import('../data/osm/johnhunt.js'),
  angelmounds: () => import('../data/osm/angelmounds.js'),
  oatlands: () => import('../data/osm/oatlands.js'),
  iveyredmon: () => import('../data/osm/iveyredmon.js'),
  capdecouverte: () => import('../data/osm/capdecouverte.js'),
  plouay: () => import('../data/osm/plouay.js'),
  laeken: () => import('../data/osm/laeken.js'),
  wollaton: () => import('../data/osm/wollaton.js'),
  yankton: () => import('../data/osm/yankton.js'),
  forestakers: () => import('../data/osm/forestakers.js'),
  hopkinton: () => import('../data/osm/hopkinton.js'),
  stlawrence: () => import('../data/osm/stlawrence.js'),
  whitetail: () => import('../data/osm/whitetail.js'),
  riverside: () => import('../data/osm/riverside.js'),
  pomona: () => import('../data/osm/pomona.js'),
  wartburg: () => import('../data/osm/wartburg.js'),
  lubbock: () => import('../data/osm/lubbock.js'),
  houghton: () => import('../data/osm/houghton.js'),
  slcrac: () => import('../data/osm/slcrac.js'),
  rutledge: () => import('../data/osm/rutledge.js'),
  dreampark: () => import('../data/osm/dreampark.js'),
  kearney: () => import('../data/osm/kearney.js'),
  hartranch: () => import('../data/osm/hartranch.js'),
  ohiontr: () => import('../data/osm/ohiontr.js'),
  colfax: () => import('../data/osm/colfax.js'),
  salem: () => import('../data/osm/salem.js'),
  lockhaven: () => import('../data/osm/lockhaven.js'),
  fortdodge: () => import('../data/osm/fortdodge.js'),
  wingate: () => import('../data/osm/wingate.js'),
  bostick: () => import('../data/osm/bostick.js'),
  hereford: () => import('../data/osm/hereford.js'),
  walkingstick: () => import('../data/osm/walkingstick.js'),
  shelby: () => import('../data/osm/shelby.js'),
  ashcreek: () => import('../data/osm/ashcreek.js'),
  arcade: () => import('../data/osm/arcade.js'),
  milliken: () => import('../data/osm/milliken.js'),
  oahu: () => import('../data/osm/oahu.js'),
  carleton: () => import('../data/osm/carleton.js'),
  stolaf: () => import('../data/osm/stolaf.js'),
  saukie: () => import('../data/osm/saukie.js'),
  bigspring: () => import('../data/osm/bigspring.js'),
  ames: () => import('../data/osm/ames.js'),
  unm: () => import('../data/osm/unm.js'),
  genesee: () => import('../data/osm/genesee.js'),
  fredonia: () => import('../data/osm/fredonia.js'),
  fortvan: () => import('../data/osm/fortvan.js'),
  harkness: () => import('../data/osm/harkness.js'),
  sandersferry: () => import('../data/osm/sandersferry.js'),
  ridges: () => import('../data/osm/ridges.js'),
  penrose: () => import('../data/osm/penrose.js'),
  oldsettlers: () => import('../data/osm/oldsettlers.js'),
  sunwillows: () => import('../data/osm/sunwillows.js'),
  lane: () => import('../data/osm/lane.js'),
  bartlett: () => import('../data/osm/bartlett.js'),
  albufeira: () => import('../data/osm/albufeira.js'),
  cave: () => import('../data/osm/cave.js'),
  nrc: () => import('../data/osm/nrc.js'),
  hardwick: () => import('../data/osm/hardwick.js'),
  challans: () => import('../data/osm/challans.js'),
  lemans: () => import('../data/osm/lemans.js'),
  montauban: () => import('../data/osm/montauban.js'),
  vittel: () => import('../data/osm/vittel.js'),
  galmier: () => import('../data/osm/galmier.js'),
  pontet: () => import('../data/osm/pontet.js'),
  hyeres: () => import('../data/osm/hyeres.js'),
  kenyon: () => import('../data/osm/kenyon.js'),
  flagstaff: () => import('../data/osm/flagstaff.js'),
  grahamcreek: () => import('../data/osm/grahamcreek.js'),
  osage: () => import('../data/osm/osage.js'),
  bluesky: () => import('../data/osm/bluesky.js'),
  youthtowne: () => import('../data/osm/youthtowne.js'),
  liu: () => import('../data/osm/liu.js'),
  bucknell: () => import('../data/osm/bucknell.js'),
  getafe: () => import('../data/osm/getafe.js'),
  almodovar: () => import('../data/osm/almodovar.js'),
  fanshawe: () => import('../data/osm/fanshawe.js'),
  falkirk: () => import('../data/osm/falkirk.js'),
  stromlo: () => import('../data/osm/stromlo.js'),
  toro: () => import('../data/osm/toro.js'),
  wood: () => import('../data/osm/wood.js'),
  brookside: () => import('../data/osm/brookside.js'),
  haywardhs: () => import('../data/osm/haywardhs.js'),
  newhall: () => import('../data/osm/newhall.js'),
  galway: () => import('../data/osm/galway.js'),
  lisbon: () => import('../data/osm/lisbon.js'),
  casper: () => import('../data/osm/casper.js'),
  cedarville: () => import('../data/osm/cedarville.js'),
  calvin: () => import('../data/osm/calvin.js'),
  pennstate: () => import('../data/osm/pennstate.js'),
  thetford: () => import('../data/osm/thetford.js'),
  principia: () => import('../data/osm/principia.js'),
  devens: () => import('../data/osm/devens.js'),
  stjames: () => import('../data/osm/stjames.js'),
  bethpage: () => import('../data/osm/bethpage.js'),
  pocatello: () => import('../data/osm/pocatello.js'),
  mciver: () => import('../data/osm/mciver.js'),
  eagle: () => import('../data/osm/eagle.js'),
  stanfordgc: () => import('../data/osm/stanfordgc.js'),
  killens: () => import('../data/osm/killens.js'),
  ponaganset: () => import('../data/osm/ponaganset.js'),
  oakville: () => import('../data/osm/oakville.js'),
  queensbury: () => import('../data/osm/queensbury.js'),
  oaklawn: () => import('../data/osm/oaklawn.js'),
  reno: () => import('../data/osm/reno.js'),
  ashton: () => import('../data/osm/ashton.js'),
  toka: () => import('../data/osm/toka.js'),
  gardner: () => import('../data/osm/gardner.js'),
  goddard: () => import('../data/osm/goddard.js'),
  masterson: () => import('../data/osm/masterson.js'),
  polegreen: () => import('../data/osm/polegreen.js'),
  pierce: () => import('../data/osm/pierce.js'),
  monu: () => import('../data/osm/monu.js'),
  ggp: () => import('../data/osm/ggp.js'),
  harlow: () => import('../data/osm/harlow.js'),
  highland: () => import('../data/osm/highland.js'),
  gcsu: () => import('../data/osm/gcsu.js'),
  bourbon: () => import('../data/osm/bourbon.js'),
  belfast: () => import('../data/osm/belfast.js'),
  barge: () => import('../data/osm/barge.js'),
  hagley: () => import('../data/osm/hagley.js'),
  spa: () => import('../data/osm/spa.js'),
  massey: () => import('../data/osm/massey.js'),
  ungxc: () => import('../data/osm/ungxc.js'),
  deerfield: () => import('../data/osm/deerfield.js'),
  rvxc: () => import('../data/osm/rvxc.js'),
  silvercreek: () => import('../data/osm/silvercreek.js'),
  halswell: () => import('../data/osm/halswell.js'),
  saxton: () => import('../data/osm/saxton.js'),
  agrodome: () => import('../data/osm/agrodome.js'),
  ascot: () => import('../data/osm/ascot.js'),
  blueriver: () => import('../data/osm/blueriver.js'),
  timpanogos: () => import('../data/osm/timpanogos.js'),
  cottonwood: () => import('../data/osm/cottonwood.js'),
  abbey: () => import('../data/osm/abbey.js'),
  amend: () => import('../data/osm/amend.js'),
  choctaw: () => import('../data/osm/choctaw.js'),
  spokane: () => import('../data/osm/spokane.js'),
  natchitoches: () => import('../data/osm/natchitoches.js'),
  parkhurst: () => import('../data/osm/parkhurst.js'),
  cabell: () => import('../data/osm/cabell.js'),
  hpa: () => import('../data/osm/hpa.js'),
  trentham: () => import('../data/osm/trentham.js'),
  wakemed: () => import('../data/osm/wakemed.js'),
  wickham: () => import('../data/osm/wickham.js'),
  sunkenmeadow: () => import('../data/osm/sunkenmeadow.js'),
  bowdoin: () => import('../data/osm/bowdoin.js'),
  griak: () => import('../data/osm/griak.js'),
  mis: () => import('../data/osm/mis.js'),
  agripark: () => import('../data/osm/agripark.js'),
});
/** the venues with buildings OpenStreetMap hasn't got (tools/lidar/outlines.py), each its data module: they go with OSM_HAS's */
const BUILT_HAS = /** @type {Record<string, () => Promise<{ BUILT: number[][] }>>} */ ({
  abbey: () => import('../data/built/abbey.js'),
  abbotstown: () => import('../data/built/abbotstown.js'),
  agripark: () => import('../data/built/agripark.js'),
  agrodome: () => import('../data/built/agrodome.js'),
  albufeira: () => import('../data/built/albufeira.js'),
  amend: () => import('../data/built/amend.js'),
  ames: () => import('../data/built/ames.js'),
  angelmounds: () => import('../data/built/angelmounds.js'),
  apalachee: () => import('../data/built/apalachee.js'),
  arcade: () => import('../data/built/arcade.js'),
  ascot: () => import('../data/built/ascot.js'),
  ashcreek: () => import('../data/built/ashcreek.js'),
  ashton: () => import('../data/built/ashton.js'),
  balboa: () => import('../data/built/balboa.js'),
  barge: () => import('../data/built/barge.js'),
  bartlett: () => import('../data/built/bartlett.js'),
  bathurst: () => import('../data/built/bathurst.js'),
  belfast: () => import('../data/built/belfast.js'),
  belgrade: () => import('../data/built/belgrade.js'),
  belmont: () => import('../data/built/belmont.js'),
  bethpage: () => import('../data/built/bethpage.js'),
  bigspring: () => import('../data/built/bigspring.js'),
  blueriver: () => import('../data/built/blueriver.js'),
  bluesky: () => import('../data/built/bluesky.js'),
  bostick: () => import('../data/built/bostick.js'),
  bourbon: () => import('../data/built/bourbon.js'),
  bowdoin: () => import('../data/built/bowdoin.js'),
  brookside: () => import('../data/built/brookside.js'),
  bucknell: () => import('../data/built/bucknell.js'),
  bydgoszcz: () => import('../data/built/bydgoszcz.js'),
  cabell: () => import('../data/built/cabell.js'),
  calvin: () => import('../data/built/calvin.js'),
  capdecouverte: () => import('../data/built/capdecouverte.js'),
  carleton: () => import('../data/built/carleton.js'),
  casper: () => import('../data/built/casper.js'),
  cave: () => import('../data/built/cave.js'),
  cedarville: () => import('../data/built/cedarville.js'),
  challans: () => import('../data/built/challans.js'),
  chamberscreek: () => import('../data/built/chamberscreek.js'),
  choctaw: () => import('../data/built/choctaw.js'),
  cinque: () => import('../data/built/cinque.js'),
  colfax: () => import('../data/built/colfax.js'),
  cottonwood: () => import('../data/built/cottonwood.js'),
  crystal: () => import('../data/built/crystal.js'),
  dannehl: () => import('../data/built/dannehl.js'),
  deerfield: () => import('../data/built/deerfield.js'),
  detweiller: () => import('../data/built/detweiller.js'),
  devens: () => import('../data/built/devens.js'),
  dreampark: () => import('../data/built/dreampark.js'),
  eagle: () => import('../data/built/eagle.js'),
  elgoibar: () => import('../data/built/elgoibar.js'),
  falkirk: () => import('../data/built/falkirk.js'),
  fanshawe: () => import('../data/built/fanshawe.js'),
  flagstaff: () => import('../data/built/flagstaff.js'),
  forestakers: () => import('../data/built/forestakers.js'),
  fortdodge: () => import('../data/built/fortdodge.js'),
  fortvan: () => import('../data/built/fortvan.js'),
  franklin: () => import('../data/built/franklin.js'),
  fredonia: () => import('../data/built/fredonia.js'),
  galmier: () => import('../data/built/galmier.js'),
  galway: () => import('../data/built/galway.js'),
  ganscreek: () => import('../data/built/ganscreek.js'),
  gardner: () => import('../data/built/gardner.js'),
  gcsu: () => import('../data/built/gcsu.js'),
  genesee: () => import('../data/built/genesee.js'),
  getafe: () => import('../data/built/getafe.js'),
  ggp: () => import('../data/built/ggp.js'),
  glendoveer: () => import('../data/built/glendoveer.js'),
  goddard: () => import('../data/built/goddard.js'),
  grahamcreek: () => import('../data/built/grahamcreek.js'),
  griak: () => import('../data/built/griak.js'),
  hagley: () => import('../data/built/hagley.js'),
  halswell: () => import('../data/built/halswell.js'),
  hardwick: () => import('../data/built/hardwick.js'),
  harkness: () => import('../data/built/harkness.js'),
  harlow: () => import('../data/built/harlow.js'),
  hartranch: () => import('../data/built/hartranch.js'),
  haywardhs: () => import('../data/built/haywardhs.js'),
  hereford: () => import('../data/built/hereford.js'),
  hershey: () => import('../data/built/hershey.js'),
  highland: () => import('../data/built/highland.js'),
  holmdel: () => import('../data/built/holmdel.js'),
  holyrood: () => import('../data/built/holyrood.js'),
  hopkinton: () => import('../data/built/hopkinton.js'),
  houghton: () => import('../data/built/houghton.js'),
  hpa: () => import('../data/built/hpa.js'),
  hyeres: () => import('../data/built/hyeres.js'),
  italica: () => import('../data/built/italica.js'),
  iveyredmon: () => import('../data/built/iveyredmon.js'),
  johnhunt: () => import('../data/built/johnhunt.js'),
  kearney: () => import('../data/built/kearney.js'),
  kenyon: () => import('../data/built/kenyon.js'),
  khp: () => import('../data/built/khp.js'),
  killens: () => import('../data/built/killens.js'),
  kololo: () => import('../data/built/kololo.js'),
  laeken: () => import('../data/built/laeken.js'),
  lane: () => import('../data/built/lane.js'),
  lavern: () => import('../data/built/lavern.js'),
  lehigh: () => import('../data/built/lehigh.js'),
  lemans: () => import('../data/built/lemans.js'),
  lisbon: () => import('../data/built/lisbon.js'),
  liu: () => import('../data/built/liu.js'),
  lockhaven: () => import('../data/built/lockhaven.js'),
  lubbock: () => import('../data/built/lubbock.js'),
  mandria: () => import('../data/built/mandria.js'),
  massey: () => import('../data/built/massey.js'),
  masterson: () => import('../data/built/masterson.js'),
  mcalpine: () => import('../data/built/mcalpine.js'),
  mciver: () => import('../data/built/mciver.js'),
  milliken: () => import('../data/built/milliken.js'),
  mis: () => import('../data/built/mis.js'),
  moesgaard: () => import('../data/built/moesgaard.js'),
  montauban: () => import('../data/built/montauban.js'),
  monu: () => import('../data/built/monu.js'),
  mtsac: () => import('../data/built/mtsac.js'),
  natchitoches: () => import('../data/built/natchitoches.js'),
  newhall: () => import('../data/built/newhall.js'),
  nrc: () => import('../data/built/nrc.js'),
  oahu: () => import('../data/built/oahu.js'),
  oaklawn: () => import('../data/built/oaklawn.js'),
  oakville: () => import('../data/built/oakville.js'),
  oatlands: () => import('../data/built/oatlands.js'),
  obetz: () => import('../data/built/obetz.js'),
  ohiontr: () => import('../data/built/ohiontr.js'),
  oldsettlers: () => import('../data/built/oldsettlers.js'),
  osage: () => import('../data/built/osage.js'),
  osu: () => import('../data/built/osu.js'),
  panorama: () => import('../data/built/panorama.js'),
  parkhurst: () => import('../data/built/parkhurst.js'),
  parliament: () => import('../data/built/parliament.js'),
  pennstate: () => import('../data/built/pennstate.js'),
  penrose: () => import('../data/built/penrose.js'),
  pierce: () => import('../data/built/pierce.js'),
  plouay: () => import('../data/built/plouay.js'),
  pocatello: () => import('../data/built/pocatello.js'),
  polegreen: () => import('../data/built/polegreen.js'),
  pomona: () => import('../data/built/pomona.js'),
  ponaganset: () => import('../data/built/ponaganset.js'),
  pontet: () => import('../data/built/pontet.js'),
  principia: () => import('../data/built/principia.js'),
  queensbury: () => import('../data/built/queensbury.js'),
  reno: () => import('../data/built/reno.js'),
  ridges: () => import('../data/built/ridges.js'),
  rimrock: () => import('../data/built/rimrock.js'),
  riverside: () => import('../data/built/riverside.js'),
  rutledge: () => import('../data/built/rutledge.js'),
  rvxc: () => import('../data/built/rvxc.js'),
  salem: () => import('../data/built/salem.js'),
  sandersferry: () => import('../data/built/sandersferry.js'),
  saukie: () => import('../data/built/saukie.js'),
  saxton: () => import('../data/built/saxton.js'),
  shelby: () => import('../data/built/shelby.js'),
  silvercreek: () => import('../data/built/silvercreek.js'),
  slcrac: () => import('../data/built/slcrac.js'),
  spa: () => import('../data/built/spa.js'),
  spokane: () => import('../data/built/spokane.js'),
  stanfordgc: () => import('../data/built/stanfordgc.js'),
  stjames: () => import('../data/built/stjames.js'),
  stlawrence: () => import('../data/built/stlawrence.js'),
  stolaf: () => import('../data/built/stolaf.js'),
  stromlo: () => import('../data/built/stromlo.js'),
  sunkenmeadow: () => import('../data/built/sunkenmeadow.js'),
  sunwillows: () => import('../data/built/sunwillows.js'),
  thetford: () => import('../data/built/thetford.js'),
  timpanogos: () => import('../data/built/timpanogos.js'),
  toka: () => import('../data/built/toka.js'),
  tomsawyer: () => import('../data/built/tomsawyer.js'),
  toro: () => import('../data/built/toro.js'),
  trentham: () => import('../data/built/trentham.js'),
  ungxc: () => import('../data/built/ungxc.js'),
  unm: () => import('../data/built/unm.js'),
  vcp: () => import('../data/built/vcp.js'),
  vittel: () => import('../data/built/vittel.js'),
  wakemed: () => import('../data/built/wakemed.js'),
  walkingstick: () => import('../data/built/walkingstick.js'),
  wartburg: () => import('../data/built/wartburg.js'),
  watts: () => import('../data/built/watts.js'),
  westwindsor: () => import('../data/built/westwindsor.js'),
  whitetail: () => import('../data/built/whitetail.js'),
  wickham: () => import('../data/built/wickham.js'),
  wingate: () => import('../data/built/wingate.js'),
  wollaton: () => import('../data/built/wollaton.js'),
  wood: () => import('../data/built/wood.js'),
  woodward: () => import('../data/built/woodward.js'),
  yankton: () => import('../data/built/yankton.js'),
  youthtowne: () => import('../data/built/youthtowne.js'),
  zimmer: () => import('../data/built/zimmer.js'),
});
/** the venues whose brush was measured under their trees (tools/lidar/brush.py), each its data module @typedef {{ x0: number, y0: number, nx: number, ny: number, q: string }} BrushText */
const BRUSH_HAS = /** @type {Record<string, () => Promise<{ BRUSH: BrushText }>>} */ ({
  agripark: () => import('../data/brush/agripark.js'),
  amend: () => import('../data/brush/amend.js'),
  ames: () => import('../data/brush/ames.js'),
  angelmounds: () => import('../data/brush/angelmounds.js'),
  apalachee: () => import('../data/brush/apalachee.js'),
  arcade: () => import('../data/brush/arcade.js'),
  ashton: () => import('../data/brush/ashton.js'),
  balboa: () => import('../data/brush/balboa.js'),
  bartlett: () => import('../data/brush/bartlett.js'),
  belfast: () => import('../data/brush/belfast.js'),
  belmont: () => import('../data/brush/belmont.js'),
  bethpage: () => import('../data/brush/bethpage.js'),
  bigspring: () => import('../data/brush/bigspring.js'),
  blueriver: () => import('../data/brush/blueriver.js'),
  bluesky: () => import('../data/brush/bluesky.js'),
  bostick: () => import('../data/brush/bostick.js'),
  bourbon: () => import('../data/brush/bourbon.js'),
  bowdoin: () => import('../data/brush/bowdoin.js'),
  brookside: () => import('../data/brush/brookside.js'),
  bucknell: () => import('../data/brush/bucknell.js'),
  cabell: () => import('../data/brush/cabell.js'),
  calvin: () => import('../data/brush/calvin.js'),
  carleton: () => import('../data/brush/carleton.js'),
  casper: () => import('../data/brush/casper.js'),
  cave: () => import('../data/brush/cave.js'),
  cedarville: () => import('../data/brush/cedarville.js'),
  chamberscreek: () => import('../data/brush/chamberscreek.js'),
  choctaw: () => import('../data/brush/choctaw.js'),
  colfax: () => import('../data/brush/colfax.js'),
  cottonwood: () => import('../data/brush/cottonwood.js'),
  crystal: () => import('../data/brush/crystal.js'),
  dannehl: () => import('../data/brush/dannehl.js'),
  deerfield: () => import('../data/brush/deerfield.js'),
  detweiller: () => import('../data/brush/detweiller.js'),
  devens: () => import('../data/brush/devens.js'),
  dreampark: () => import('../data/brush/dreampark.js'),
  flagstaff: () => import('../data/brush/flagstaff.js'),
  forestakers: () => import('../data/brush/forestakers.js'),
  fortdodge: () => import('../data/brush/fortdodge.js'),
  franklin: () => import('../data/brush/franklin.js'),
  fredonia: () => import('../data/brush/fredonia.js'),
  galway: () => import('../data/brush/galway.js'),
  ganscreek: () => import('../data/brush/ganscreek.js'),
  gardner: () => import('../data/brush/gardner.js'),
  gcsu: () => import('../data/brush/gcsu.js'),
  genesee: () => import('../data/brush/genesee.js'),
  ggp: () => import('../data/brush/ggp.js'),
  goddard: () => import('../data/brush/goddard.js'),
  grahamcreek: () => import('../data/brush/grahamcreek.js'),
  griak: () => import('../data/brush/griak.js'),
  harkness: () => import('../data/brush/harkness.js'),
  harlow: () => import('../data/brush/harlow.js'),
  haywardhs: () => import('../data/brush/haywardhs.js'),
  hershey: () => import('../data/brush/hershey.js'),
  highland: () => import('../data/brush/highland.js'),
  holmdel: () => import('../data/brush/holmdel.js'),
  hopkinton: () => import('../data/brush/hopkinton.js'),
  houghton: () => import('../data/brush/houghton.js'),
  hpa: () => import('../data/brush/hpa.js'),
  iveyredmon: () => import('../data/brush/iveyredmon.js'),
  johnhunt: () => import('../data/brush/johnhunt.js'),
  kearney: () => import('../data/brush/kearney.js'),
  kenyon: () => import('../data/brush/kenyon.js'),
  khp: () => import('../data/brush/khp.js'),
  killens: () => import('../data/brush/killens.js'),
  lehigh: () => import('../data/brush/lehigh.js'),
  liu: () => import('../data/brush/liu.js'),
  lockhaven: () => import('../data/brush/lockhaven.js'),
  lubbock: () => import('../data/brush/lubbock.js'),
  masterson: () => import('../data/brush/masterson.js'),
  mcalpine: () => import('../data/brush/mcalpine.js'),
  milliken: () => import('../data/brush/milliken.js'),
  mis: () => import('../data/brush/mis.js'),
  monu: () => import('../data/brush/monu.js'),
  natchitoches: () => import('../data/brush/natchitoches.js'),
  newhall: () => import('../data/brush/newhall.js'),
  oahu: () => import('../data/brush/oahu.js'),
  oaklawn: () => import('../data/brush/oaklawn.js'),
  oakville: () => import('../data/brush/oakville.js'),
  oatlands: () => import('../data/brush/oatlands.js'),
  obetz: () => import('../data/brush/obetz.js'),
  ohiontr: () => import('../data/brush/ohiontr.js'),
  oldsettlers: () => import('../data/brush/oldsettlers.js'),
  osage: () => import('../data/brush/osage.js'),
  osu: () => import('../data/brush/osu.js'),
  panorama: () => import('../data/brush/panorama.js'),
  parkhurst: () => import('../data/brush/parkhurst.js'),
  pennstate: () => import('../data/brush/pennstate.js'),
  penrose: () => import('../data/brush/penrose.js'),
  pierce: () => import('../data/brush/pierce.js'),
  pocatello: () => import('../data/brush/pocatello.js'),
  polegreen: () => import('../data/brush/polegreen.js'),
  pomona: () => import('../data/brush/pomona.js'),
  ponaganset: () => import('../data/brush/ponaganset.js'),
  principia: () => import('../data/brush/principia.js'),
  queensbury: () => import('../data/brush/queensbury.js'),
  reno: () => import('../data/brush/reno.js'),
  ridges: () => import('../data/brush/ridges.js'),
  rimrock: () => import('../data/brush/rimrock.js'),
  riverside: () => import('../data/brush/riverside.js'),
  rutledge: () => import('../data/brush/rutledge.js'),
  rvxc: () => import('../data/brush/rvxc.js'),
  salem: () => import('../data/brush/salem.js'),
  sandersferry: () => import('../data/brush/sandersferry.js'),
  saukie: () => import('../data/brush/saukie.js'),
  shelby: () => import('../data/brush/shelby.js'),
  silvercreek: () => import('../data/brush/silvercreek.js'),
  slcrac: () => import('../data/brush/slcrac.js'),
  spokane: () => import('../data/brush/spokane.js'),
  stanfordgc: () => import('../data/brush/stanfordgc.js'),
  stjames: () => import('../data/brush/stjames.js'),
  stlawrence: () => import('../data/brush/stlawrence.js'),
  stolaf: () => import('../data/brush/stolaf.js'),
  sunkenmeadow: () => import('../data/brush/sunkenmeadow.js'),
  thetford: () => import('../data/brush/thetford.js'),
  timpanogos: () => import('../data/brush/timpanogos.js'),
  toka: () => import('../data/brush/toka.js'),
  tomsawyer: () => import('../data/brush/tomsawyer.js'),
  toro: () => import('../data/brush/toro.js'),
  ungxc: () => import('../data/brush/ungxc.js'),
  unm: () => import('../data/brush/unm.js'),
  vcp: () => import('../data/brush/vcp.js'),
  wartburg: () => import('../data/brush/wartburg.js'),
  watts: () => import('../data/brush/watts.js'),
  westwindsor: () => import('../data/brush/westwindsor.js'),
  whitetail: () => import('../data/brush/whitetail.js'),
  wickham: () => import('../data/brush/wickham.js'),
  wingate: () => import('../data/brush/wingate.js'),
  wood: () => import('../data/brush/wood.js'),
  woodward: () => import('../data/brush/woodward.js'),
  yankton: () => import('../data/brush/yankton.js'),
  youthtowne: () => import('../data/brush/youthtowne.js'),
  zimmer: () => import('../data/brush/zimmer.js'),
});
/** whether a venue's buildings are partly those (for its credit) @param {string} id */
export const hasBuilt = (id) => !!BUILT_HAS[id];
/** whose outlines js/data/built has, where they aren't Microsoft's (outlines.json's 'outlines'; two in Spain are drawn on the photo) */
const BUILT_FROM = { LINZ: 'agrodome ascot barge hagley halswell massey saxton spa trentham', IGN: 'capdecouverte challans galmier hyeres lemans montauban plouay pontet vittel', own: 'elgoibar italica' };
/** the credit for a course's added buildings, after OpenStreetMap's @param {string} id */
export const builtCredit = (id) => {
  const has = (/** @type {string} */ l) => l.split(' ').includes(id);
  return has(BUILT_FROM.LINZ) ? ' (ODbL) and LINZ building outlines (CC BY 4.0)' : has(BUILT_FROM.IGN) ? ' (ODbL) and IGN BD TOPO (Licence Ouverte 2.0)' : has(BUILT_FROM.own) ? ' (ODbL), some drawn on the photo' : ' and Microsoft building footprints (ODbL)';
};
/** where each venue's land, trees and photo come from (for the course atlas), when not USGS 3DEP LiDAR and NAIP */
const G30 = 'Copernicus GLO-30 land, Meta/WRI canopy heights and OpenStreetMap buildings';
export const LIDAR_CREDIT = /** @type {Record<string, string>} */ ({
  holyrood: 'Scottish Public Sector LiDAR Phase 5 (OGL)', parliament: 'Environment Agency National LIDAR Programme 2017-18 (OGL)',
  fukuoka: 'GSI 5 m DEM and seamless aerial photo (出典: 国土地理院, maps.gsi.go.jp), Meta/WRI canopy heights, OpenStreetMap buildings', moesgaard: 'Danmarks Højdemodel/Terræn, Klimadatastyrelsen (CC BY 4.0, via Mapterhorn), Meta/WRI canopy heights, OpenStreetMap buildings',
  abbotstown: 'OPW lidar DTM: contains Irish Public Sector Data (Geological Survey Ireland & the Office of Public Works) licensed under CC BY 4.0; Meta/WRI canopy heights, OpenStreetMap buildings', belgrade: G30, kololo: G30,
  bathurst: 'NSW Spatial Services lidar contours and imagery (CC BY 4.0), Meta/WRI canopy heights, OpenStreetMap buildings', cinque: 'DTM 5X5, Regione Lombardia (CC BY 4.0), Meta/WRI canopy heights, OpenStreetMap buildings; Geoportale Nazionale orthophoto',
  mandria: 'Regione Piemonte ICE 2009-2011 lidar DTM 5 m (CC BY 4.0), Meta/WRI canopy heights, OpenStreetMap buildings; Geoportale Nazionale orthophoto',
  bartlett: 'USGS 3DEP LiDAR and The National Map orthoimagery',
  albufeira: 'Direção-Geral do Território lidar DTM (CC BY 4.0, via Mapterhorn) and OrtoSat2023, Meta/WRI canopy heights, OpenStreetMap buildings',
  lisbon: 'Direção-Geral do Território lidar DTM (CC BY 4.0, via Mapterhorn) and OrtoSat2023, Meta/WRI canopy heights, OpenStreetMap buildings',
  italica: 'IGN MDT05 land and PNOA orthophoto (CC BY 4.0 scne.es), Meta/WRI canopy heights, OpenStreetMap buildings',
  elgoibar: 'IGN MDT05 land and PNOA orthophoto (CC BY 4.0 scne.es), Meta/WRI canopy heights, OpenStreetMap buildings',
  bydgoszcz: 'GUGiK NMT land and orthophoto (geoportal.gov.pl), Meta/WRI canopy heights, OpenStreetMap buildings',
  atapuerca: 'IGN MDT05 land and PNOA orthophoto (CC BY 4.0 scne.es), Meta/WRI canopy heights, OpenStreetMap buildings',
  almodovar: 'IGN MDT05 land and PNOA orthophoto, trees read off the orthophoto (CC BY 4.0 scne.es), OpenStreetMap roads',
  getafe: 'IGN MDT05 land and PNOA orthophoto (CC BY 4.0 scne.es), Meta/WRI canopy heights, OpenStreetMap buildings',
  capdecouverte: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  plouay: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  laeken: 'Digitaal Hoogtemodel Vlaanderen II land (via Mapterhorn) and NGI/IGN Belgium orthophoto (open license), Meta/WRI canopy heights, OpenStreetMap buildings',
  wollaton: 'Environment Agency lidar land (OGL, via Mapterhorn), Meta/WRI canopy heights, OpenStreetMap buildings',
  hardwick: 'Environment Agency National LIDAR Programme 2021 (OGL v3), OpenStreetMap buildings',
  challans: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  lemans: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  montauban: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  vittel: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  galmier: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  pontet: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  hyeres: 'IGN LiDAR HD and BD ORTHO (Etalab 2.0 open license, geoservices.ign.fr)',
  falkirk: 'Scottish Government and Fugro LiDAR phase 4, Crown copyright 2020 (OGL v3), OpenStreetMap buildings',
  stromlo: 'Geoscience Australia 5 m lidar land (via Mapterhorn) and ACT Government aerial photo (CC BY 4.0), Meta/WRI canopy heights, OpenStreetMap buildings',
  barge: 'LINZ lidar and aerial photos, Northland Regional Council (CC BY 4.0)',
  hagley: 'LINZ lidar (Environment Canterbury 2020) and aerial photos (Christchurch City Council 2025) (CC BY 4.0)',
  spa: 'LINZ lidar (Waikato Regional Council 2021) and aerial photos (Taupō District Council 2025) (CC BY 4.0)',
  massey: 'LINZ lidar (Palmerston North City Council 2018) and aerial photos (Palmerston North City Council 2024) (CC BY 4.0)',
  halswell: 'LINZ lidar (Environment Canterbury 2020) and aerial photos (Christchurch City Council 2015-16) (CC BY 4.0)',
  saxton: 'LINZ lidar (Nelson and Tasman councils 2020-22) and aerial photos (Nelson City Council 2022-25) (CC BY 4.0)',
  agrodome: 'LINZ lidar (Bay of Plenty councils 2020) and aerial photos (Bay of Plenty councils 2015-17) (CC BY 4.0)',
  ascot: 'LINZ lidar (Environment Canterbury 2020) and aerial photos (Christchurch City Council 2025) (CC BY 4.0)',
  cottonwood: 'USGS 3DEP lidar and USDA NAIP photo, Meta/WRI canopy heights, OpenStreetMap buildings',
  trentham: 'LINZ lidar and aerial photos, Upper Hutt City Council 2021 (CC BY 4.0)',
  wakemed: 'NC OneMap DEM03 lidar land (NC CGIA, www.nconemap.gov) and NAIP photo, Meta/WRI canopy heights, OpenStreetMap buildings',
  oahu: 'USGS 3DEP LiDAR and USGS aerial photo (The National Map)',
  glendoveer: 'State of Oregon lidar (DOGAMI) land and tree heights, NAIP photo, OpenStreetMap buildings',
});
/** whether a venue has land and trees measured from the air @param {string} id */
export const hasLidar = (id) => id in HAS;
/** boxes of modules built before they carried one */
const OLDBOX = /** @type {Record<string, [number, number, number, number]>} */ ({ lavern: [-900, -1190, 370, 470] });

/** venues with land and trees but no aerial photo (none free to use): not asked for, so there's no failed request */
const NO_PHOTO = new Set(['abbotstown', 'belgrade', 'holyrood', 'kololo', 'moesgaard', 'parliament', 'wollaton', 'hardwick', 'falkirk']);

/** @type {Map<string, Lidar | null>} */ const DONE = new Map();
/** @type {Map<string, Promise<void>>} */ const PEND = new Map();
/** Each venue loaded, compact (its heights as stored, two bytes a cell; its trees): the module's own copy, base64 text,
 * is let go once read. DONE, the venue unpacked with its photograph (tens of MB), is kept for the last few venues
 * only, and unpacked again from here if one comes back (a career visits dozens of courses).
 * @type {Map<string, { L: any, D: Uint16Array, T: Int16Array, O: OsmFeat | null, B: import('./undergrowth.js').Brush | null }>} */
const RAW = new Map();
const KEEP = 4;

/** @param {string} id @param {HTMLImageElement | null} ph @param {Blob | null} [bytes] */
function unpack(id, ph, bytes = null) {
  const r = /** @type {{ L: any, D: Uint16Array, T: Int16Array, O: OsmFeat | null, B: import('./undergrowth.js').Brush | null }} */ (RAW.get(id)), { L, D } = r, H = new Float32Array(D.length);
  for (let k = 0; k < D.length; k++) H[k] = L.z0 + D[k] / 20;
  DONE.set(id, { x0: L.x0, y0: L.y0, z0: L.z0, step: L.step, nx: L.nx, ny: L.ny, H, T: r.T, nt: L.nt, photo: ph, bytes, box: L.box ?? OLDBOX[id], osm: r.O, brush: r.B });
  for (const k of DONE.keys()) { if (DONE.size <= KEEP) break; if (k !== id) DONE.delete(k); }
}

/** Decompress a gzipped ArrayBuffer using browser/Node DecompressionStream @param {ArrayBuffer} buf */
async function gunzip(buf) {
  const ds = new DecompressionStream('gzip');
  const w = ds.writable.getWriter();
  w.write(new Uint8Array(buf));
  w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
/** Decode LDR1/LDR2 binary LiDAR payload @param {Uint8Array} u */
function decodeLidarBin(u) {
  const v2 = u[0] === 76 && u[1] === 68 && u[2] === 82 && u[3] === 50;
  if (!v2 && !(u[0] === 76 && u[1] === 68 && u[2] === 82 && u[3] === 49)) throw new Error('bad lidar magic');
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const jlen = dv.getUint32(4, true);
  const L = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + jlen)));
  let p = 8 + jlen;
  const nx = L.nx, ny = L.ny, nDem = nx * ny, nt = L.nt;
  const D = new Uint16Array(nDem);
  const loD = u.subarray(p, p + nDem), hiD = u.subarray(p + nDem, p + nDem * 2);
  p += nDem * 2;
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const idx = row + i;
      const pred = v2
        ? (i > 0 && j > 0 ? (D[idx - 1] + D[idx - nx] - D[idx - nx - 1]) & 0xffff : i > 0 ? D[idx - 1] : j > 0 ? D[idx - nx] : 0)
        : (i > 0 ? D[idx - 1] : j > 0 ? D[idx - nx] : 0);
      D[idx] = (pred + (loD[idx] | (hiD[idx] << 8))) & 0xffff;
    }
  }
  const T = new Int16Array(nt * 9);
  const COLS = [0, 1, 3, 4, 5, 6, 7, 8];
  for (let ci = 0; ci < COLS.length; ci++) {
    const col = COLS[ci], lo = u.subarray(p, p + nt), hi = u.subarray(p + nt, p + nt * 2);
    p += nt * 2;
    let prev = 0;
    for (let k = 0; k < nt; k++) {
      const raw = lo[k] | (hi[k] << 8);
      if (ci < 2) {
        prev = (prev + raw) & 0xffff;
        T[k * 9 + col] = (prev << 16) >> 16;
      } else if (v2 && (ci === 3 || ci >= 5)) {
        const refCol = COLS[ci - 1];
        const sum = (T[k * 9 + refCol] + raw) & 0xffff;
        T[k * 9 + col] = (sum << 16) >> 16;
      } else {
        T[k * 9 + col] = (raw << 16) >> 16;
      }
    }
  }
  return { L, D, T };
}
/** @param {BrushText} B @returns {import('./undergrowth.js').Brush} */
export function brushOf(B) {
  const s = atob(B.q), q = new Uint8Array(B.nx * B.ny);
  for (let i = 0; i < q.length; i++) { const c = s.charCodeAt(i >> 1); q[i] = i & 1 ? c >> 4 : c & 15; }
  return { x0: B.x0, y0: B.y0, nx: B.nx, ny: B.ny, q };
}
/** what grows under the trees, as packed (tools/lidar/pack.mjs packBrush) @param {Uint8Array} u @returns {import('./undergrowth.js').Brush} */
export function decodeBrushBin(u) {
  if (u[0] !== 66 || u[1] !== 82 || u[2] !== 83 || u[3] !== 49) throw new Error('bad brush magic');
  const d = new DataView(u.buffer, u.byteOffset, u.byteLength), nx = d.getUint16(8, true), ny = d.getUint16(10, true), q = new Uint8Array(nx * ny);
  for (let i = 0; i < q.length; i++) { const c = u[12 + (i >> 1)]; q[i] = i & 1 ? c >> 4 : c & 15; }
  return { x0: d.getInt16(4, true), y0: d.getInt16(6, true), nx, ny, q };
}
/** Decode OSM1 binary road/building/rail payload @param {Uint8Array} u @returns {OsmFeat} */
export function decodeOsmBin(u) {
  if (u[0] !== 79 || u[1] !== 83 || u[2] !== 77 || u[3] !== 49) throw new Error('bad osm magic');
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const nRoads = dv.getUint32(4, true), nBlds = dv.getUint32(8, true), nRails = dv.getUint32(12, true);
  let p = 16;
  const readVar = () => {
    let res = 0, shift = 0;
    for (;;) {
      const b = u[p++];
      res |= (b & 0x7f) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
    }
    return (res >>> 1) ^ -(res & 1);
  };
  const roads = new Array(nRoads);
  for (let i = 0; i < nRoads; i++) {
    const kind = String.fromCharCode(u[p++]);
    const w10 = dv.getUint16(p, true); p += 2;
    const flags = u[p++];
    const npts = dv.getUint16(p, true); p += 2;
    const row = new Array(3 + npts * 2);
    row[0] = kind; row[1] = w10 / 10; row[2] = flags;
    let px = 0, py = 0;
    for (let j = 0; j < npts; j++) {
      px += readVar(); py += readVar();
      row[3 + j * 2] = px / 10; row[4 + j * 2] = py / 10;
    }
    roads[i] = row;
  }
  const blds = new Array(nBlds);
  for (let i = 0; i < nBlds; i++) {
    const h10 = dv.getUint16(p, true); p += 2;
    const npts = dv.getUint16(p, true); p += 2;
    const row = new Array(1 + npts * 2);
    row[0] = (h10 & 0x7fff) / 10;
    let px = 0, py = 0;
    for (let j = 0; j < npts; j++) {
      px += readVar(); py += readVar();
      row[1 + j * 2] = px / 10; row[2 + j * 2] = py / 10;
    }
    if (h10 & 0x8000) row.push(readVar()); // (how it looks: chaseRoads.js lookOf)
    blds[i] = row;
  }
  const rails = new Array(nRails);
  for (let i = 0; i < nRails; i++) {
    const flags = u[p++];
    const npts = dv.getUint16(p, true); p += 2;
    const row = new Array(1 + npts * 2);
    row[0] = flags;
    let px = 0, py = 0;
    for (let j = 0; j < npts; j++) {
      px += readVar(); py += readVar();
      row[1 + j * 2] = px / 10; row[2 + j * 2] = py / 10;
    }
    rails[i] = row;
  }
  /** @type {number[][]} */ const water = [];
  if (p + 1 < u.length) { // (ponds and rivers, where a venue has them)
    const n = dv.getUint16(p, true); p += 2;
    for (let i = 0; i < n; i++) {
      const rings = u[p++], row = [rings];
      for (let r = 0; r < rings; r++) {
        const npts = dv.getUint16(p, true); p += 2; row.push(npts);
        let px = 0, py = 0;
        for (let j = 0; j < npts; j++) { px += readVar(); py += readVar(); row.push(px / 10, py / 10); }
      }
      water.push(row);
    }
  }
  return { roads, blds, ...(rails.length ? { rails } : null), ...(water.length ? { water } : null) };
}
const canBin = () => typeof fetch === 'function' && typeof DecompressionStream === 'function' && typeof document !== 'undefined';

/** start loading a venue's LiDAR (no-op without one) @param {string} id */
export function loadLidar(id) {
  const h = HAS[id];
  if (!h || PEND.has(id)) return;
  if (DONE.has(id)) { const v = DONE.get(id); DONE.delete(id); DONE.set(id, /** @type {Lidar | null} */ (v)); return; } // (now the most recent)
  /** @type {Promise<[HTMLImageElement, Blob | null] | null>} */
  const photo = new Promise((res) => {
    if (typeof Image === 'undefined' || NO_PHOTO.has(id)) { res(null); return; }
    let url = '', fallbackUrl = '';
    try {
      url = new URL(`img/${id}-aerial.webp`, document.baseURI).href;
      fallbackUrl = new URL(`img/${id}-aerial.jpg`, document.baseURI).href;
    } catch { res(null); return; }
    /** @param {string} src @param {Blob | null} bytes @param {() => void} [onFail] */
    const picture = (src, bytes, onFail) => {
      const im = new Image(), done = () => { if (bytes) URL.revokeObjectURL(src); res([im, bytes]); };
      // (decoded off the page's thread before it's handed on: drawn first, it was decoded there, 50 ms and more)
      im.onload = () => { im.decode().then(done, done); };
      im.onerror = () => { if (bytes) URL.revokeObjectURL(src); if (onFail) onFail(); else res(null); };
      im.src = src;
    };
    // (fetched once, its bytes kept: the picture is made from them, and the worker that decodes its pixels for the 3D
    // ground is handed the same bytes. Each fetching it, it came down twice, two megabytes and more. Where it can't be
    // fetched so (a page opened from a file), the picture fetches it itself, as before)
    if (typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') { picture(url, null, () => picture(fallbackUrl, null)); return; }
    fetch(url).then((r) => (r.ok ? r.blob() : fetch(fallbackUrl).then((r2) => (r2.ok ? r2.blob() : null))))
      .then((b) => { if (b) picture(URL.createObjectURL(b), b); else res(null); },
        () => picture(url, null, () => picture(fallbackUrl, null)));
  });
  const fetchOsm = () => {
    if (!OSM_HAS[id]) return Promise.resolve(null);
    if (canBin()) {
      try {
        const u = new URL(`data/osm/${id}.bin.gz`, document.baseURI).href;
        return fetch(u).then((r) => (r.ok ? r.arrayBuffer().then(gunzip).then(decodeOsmBin) : OSM_HAS[id]().then((m) => m.OSM))).catch(() => OSM_HAS[id]().then((m) => m.OSM).catch(() => null));
      } catch { /* fallback below */ }
    }
    return OSM_HAS[id]().then((m) => m.OSM).catch(() => null);
  };
  const fetchBuilt = () => {
    const mod = () => BUILT_HAS[id]().then((m) => m.BUILT).catch(() => /** @type {number[][]} */ ([]));
    if (!canBin()) return mod();
    try { return fetch(new URL(`data/built/${id}.bin.gz`, document.baseURI).href).then((r) => (r.ok ? r.arrayBuffer().then(gunzip).then((b) => decodeOsmBin(b).blds) : mod())).catch(mod); } catch { return mod(); }
  };
  /** @returns {Promise<import('./undergrowth.js').Brush | null>} */
  const fetchBrush = () => {
    const mod = () => BRUSH_HAS[id]().then((m) => brushOf(m.BRUSH)).catch(() => null);
    if (!canBin()) return mod();
    try { return fetch(new URL(`data/brush/${id}.bin.gz`, document.baseURI).href).then((r) => (r.ok ? r.arrayBuffer().then(gunzip).then(decodeBrushBin) : mod())).catch(mod); } catch { return mod(); }
  };
  const fetchLidar = () => {
    if (canBin()) {
      try {
        const u = new URL(`data/lidar/${id}.bin.gz`, document.baseURI).href;
        return fetch(u).then((r) => (r.ok ? r.arrayBuffer().then(gunzip).then(decodeLidarBin) : null)).catch(() => null);
      } catch { /* fallback below */ }
    }
    return Promise.resolve(null);
  };
  const fences = FENCES_OF[id] ? FENCES_OF[id]().then((m) => m.FENCES).catch(() => undefined) : undefined; // (without them the course is drawn all the same)
  const mapped = MAPPED_OF[id] ? MAPPED_OF[id]().catch(() => undefined) : undefined; // (nor this)
  const osm = RAW.has(id) || !OSM_HAS[id] ? Promise.resolve(null) : Promise.all([fetchOsm(), BUILT_HAS[id] ? fetchBuilt() : [], fences, mapped])
    .then(([O, B, W, M]) => O && { ...O, blds: B.length ? [...O.blds, ...B] : O.blds, ...(W || M ? { fences: [...W ?? [], ...M?.THINGS ?? []] } : null), ...(M ? { mapped: M } : null) });
  const data = RAW.has(id) ? Promise.resolve(null) : Promise.all([fetchLidar(), osm, RAW.has(id) || !BRUSH_HAS[id] ? null : fetchBrush()]).then(async ([dec, O, B]) => {
    if (dec) { RAW.set(id, { L: dec.L, D: dec.D, T: dec.T, O, B }); return; }
    const m = await h();
    const L = m.LIDAR, bin = (/** @type {string} */ s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
    if (typeof L.dem !== 'string') throw new Error('LiDAR module already read');
    RAW.set(id, { L: { ...L, dem: null, trees: null }, D: new Uint16Array(bin(L.dem)), T: new Int16Array(bin(L.trees)), O, B });
    L.dem = null; L.trees = null; // (the text, a third bigger than what it holds)
  });
  const ground = moreGround(id).catch(() => {}); // (without it the course is drawn all the same)
  PEND.set(id, Promise.all([data, photo, ground]).then(([, ph]) => unpack(id, ph?.[0] ?? null, ph?.[1] ?? null))
    .catch((e) => { console.warn('LiDAR unavailable', e); DONE.set(id, null); }).finally(() => PEND.delete(id)));
}
/** whether a venue's LiDAR is still on its way @param {string} id */
export const lidarPending = (id) => PEND.has(id);
/** a venue's LiDAR, if it has one and it has come @param {string} id @returns {Lidar | null} */
export const lidarOf = (id) => {
  const v = DONE.get(id);
  if (v === undefined && RAW.has(id)) loadLidar(id); // (let go while a scene still wanted it: back shortly, from RAW)
  return v ?? null;
};

/**
 * The land's height at a point (m), from the LiDAR's ground, or null outside it. @param {Lidar} L @param {number} x
 * @param {number} y
 */
export function lidarZ(L, x, y) {
  const fx = (x - L.x0) / L.step - 0.5, fy = (y - L.y0) / L.step - 0.5;
  if (fx < 0 || fy < 0 || fx > L.nx - 1.001 || fy > L.ny - 1.001) return null;
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j, q = j * L.nx + i, H = L.H;
  return (H[q] * (1 - u) + H[q + 1] * u) * (1 - w) + (H[q + L.nx] * (1 - u) + H[q + L.nx + 1] * u) * w;
}
/** how far inside the LiDAR's ground a point is (m; negative outside) @param {Lidar} L @param {number} x @param {number} y */
export function lidarIn(L, x, y) {
  return Math.min(x - L.x0, L.x0 + L.nx * L.step - x, y - L.y0, L.y0 + L.ny * L.step - y);
}

/** @typedef {{ x: number, y: number, h: number, base: number, r: [number, number, number, number] }} LTree */
/** every tree, as measured (one with no height isn't there: tools/lidar/poles.py) @param {Lidar} L @returns {LTree[]} */
export function lidarTrees(L) {
  const T = L.T, out = [];
  for (let k = 0; k < L.nt; k++) {
    const o = k * 9;
    out.push({ x: T[o] / 10, y: T[o + 1] / 10, h: T[o + 3] / 10, base: T[o + 4] / 10,
      r: /** @type {[number, number, number, number]} */ ([T[o + 5] / 10, T[o + 6] / 10, T[o + 7] / 10, T[o + 8] / 10]) });
  }
  return out;
}

/** those of them that are trees: the scan took light poles and pylons for trees too, over 20 m tall, a few meters across and on their own,
 * and each was drawn as a pale tower or a lump on a stem @param {Lidar} L */
export function standingTrees(L) {
  const T = lidarTrees(L), Q = 14, at = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / Q) * 65536 + Math.floor(y / Q);
  /** @type {Map<number, LTree[]>} the tall ones, by the square they stand in (looked for among all of them, a quarter of a second at Van Cortlandt) */ const tall = new Map();
  for (const t of T) if (t.h > 8) { const k = at(t.x, t.y), l = tall.get(k); if (l) l.push(t); else tall.set(k, [t]); }
  const near = (/** @type {LTree} */ t) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (tall.get(at(t.x + i * Q, t.y + j * Q))?.some((o) => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < Q)) return true;
    return false;
  };
  return T.filter((t) => t.h < 20 || t.base === 0 || Math.max(...t.r) > t.h / 8 || near(t));
}

// ---------------------------------------------------------------- the trees as meshes
/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;

/**
 * @typedef {{ x: number, y: number, z: number, h: number, base: number, r: number[], near: boolean, open?: boolean, stem?: boolean, over?: boolean, leafy: number,
 *   col: [number, number, number], oak?: boolean, shrub?: boolean, kind?: number, grown?: boolean, way?: number[] | null }} TreeIn grown: of several pictures (treeShapes.js); way: to the course's middle, across it: x, y, how far, half how
 *   wide the course is, how high the leaves over it begin, how far around it is clear, how high over its foot the runners' heads are (chase.js roomOf); kind: 4 and up: treeShapes.js KIND, 0 round (maple, ash), 1 broad (oak), 2 a pine or spruce; near: beside the course, grown in full;
 *   open: in the open or at a wood's edge, so its crown's shape is seen; stem: so its trunk is, however far off
 */
const UP = [0, 0, 1];
/** A tree's own number, by where it stands (to 10 cm): its shape and its shade hang on this, not on its place in a list, so a building that
 * takes the trees off its ground leaves the others as they were. @param {number} x @param {number} y */
export const treeNo = (x, y) => {
  let h = Math.imul(Math.round(x * 10), 0x27d4eb2d); h = Math.imul(h ^ (h >>> 15), 0x165667b1) + Math.round(y * 10) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 12;
};
/**
 * The 3D trees. Near the course each is grown: a trunk, limbs and branches out to the crown's measured edge, twigs
 * at their tips (lines a pixel wide), and a faint haze of the twigs too fine to draw filling the crown; an oak still
 * in leaf has its crown thick with brown leaves. Farther off a tree is its crown's shape (the haze filled in,
 * as the woods look from across a field) on a trunk. Vertices as chaseGL's meshes have them (position, color,
 * texture weights, normal: 13 floats), the first weight the fill (how much of a crown is twigs rather than gaps, for
 * the shader's lace; 1 for wood). Triangles (I) and lines (L) share the vertices.
 * @param {TreeIn[]} trees @param {[number, number, number]} sun (unit, toward the sun) @param {[number, number, number]} bark
 * @returns {{ V: Float32Array, I: Uint32Array, L: Uint32Array }}
 */
export function treeGeometry(trees, sun, bark) {
  const V = new Corners(Math.max(256, trees.length * 12));
  const I = new Indices(Math.max(256, trees.length * 24)), L = new Indices(256);
  let no = 0; // (whose corner it is: the tree's number, so it can be left out: fadeTrees.js; none for scrub)
  const vtx = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number[]} */ c, /** @type {number} */ fill,
    leaf = 0, f = 0, n = UP) => {
    V.push(x, y, z, c[0], c[1], c[2], fill, leaf, f, no, n[0], n[1], n[2]);
    return V.length / 13 - 1;
  };
  const twig = [bark[0] * 1.25, bark[1] * 1.22, bark[2] * 1.2];
  const BARK0 = bark, PALE = /** @type {[number, number, number]} */ (WOOD[1]);
  /** a length of wood from a to b, ra to rb thick: three sides @param {number[]} a @param {number[]} b @param {number} ra @param {number} rb
   * @param {boolean} [foot] a trunk: its corners' normals are from its middle (chaseGL.js VS_T) @param {number} [dim] how light at a, of what it is at b */
  const wood = (a, b, ra, rb, foot = false, dim = 1) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
    // two directions square to it
    let px = -dy, py = dx, pz = 0; const pl = Math.hypot(px, py); if (pl < 1e-3) { px = 1; py = 0; } else { px /= pl; py /= pl; }
    const qx = (dy * pz - dz * py) / l, qy = (dz * px - dx * pz) / l, qz = (dx * py - dy * px) / l;
    const o = V.length / 13;
    for (let s = 0; s < 3; s++) {
      const an = (s / 3) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an);
      const nx = px * ca + qx * sa, ny = py * ca + qy * sa, nz = qz * sa;
      const q = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]), lit = foot ? GRAIN[q > 0.55 ? 2 : q > 0.15 ? 1 : 0] : 0.7 + 0.45 * q; // (a trunk in the tones of the wood in its crown's picture)
      const c = [bark[0] * lit, bark[1] * lit, bark[2] * lit], low = dim < 1 ? [c[0] * dim, c[1] * dim, c[2] * dim] : c;
      vtx(a[0] + nx * ra, a[1] + ny * ra, a[2] + nz * ra, low, 1, 0, 0, foot ? [nx * ra, ny * ra, 0] : UP);
      vtx(b[0] + nx * rb, b[1] + ny * rb, b[2] + nz * rb, c, 1, 0, 0, foot ? [nx * rb, ny * rb, 0] : UP);
    }
    for (let s = 0; s < 3; s++) { const p = o + s * 2, q = o + ((s + 1) % 3) * 2; I.three(p, q, p + 1); I.three(q, q + 1, p + 1); }
  };
  /** a trunk in one piece, five sides, its roots uneven around it @param {{ x: number, y: number, z: number }} t @param {number[][]} T x, y, z, how thick, from its foot up @param {number} k its number */
  const bole = (t, T, k, slim = false, bough = 1e9) => { // (bough: where its leaves begin: over that it is as thin as it is, however far off)
    const o = V.length / 13, a0 = hh(77, k) * 6.2832;
    T.forEach(([x, y, z, r], j) => {
      for (let s = 0; s < 5; s++) {
        const an = a0 + (s / 5) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), lit = (0.7 + 0.45 * Math.max(0, ca * sun[0] + sa * sun[1])) * (z < 0.1 ? 0.62 : z < 0.3 ? 0.84 : 1), q = j < 3 ? r * (0.86 + 0.34 * hh(80 + s, k)) : r;
        vtx(t.x + x + ca * q, t.y + y + sa * q, t.z + z, [bark[0] * lit, bark[1] * lit, bark[2] * lit], 1, 0, 0, z > bough ? UP : [ca * q, sa * q, slim ? -0.4 : 0]);
      }
      if (j) for (let s = 0; s < 5; s++) { const p = o + (j - 1) * 5 + s, q = o + (j - 1) * 5 + ((s + 1) % 5); I.three(p, q, p + 5); I.three(q, q + 5, p + 5); }
    });
  };
  /** a far tree's trunk: three sides to a point up in its crown (a crown on nothing hung in the sky over a hilltop) @param {number[]} a @param {number[]} b @param {number} r */
  const spike = (a, b, r, up = 1) => { // (up: how many times as wide it is at its foot as where the crown starts)
    const o = V.length / 13;
    for (let s = 0; s < 3; s++) {
      const an = (s / 3) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), q = ca * sun[0] + sa * sun[1], lit = GRAIN[q > 0.55 ? 2 : q > 0.15 ? 1 : 0];
      vtx(a[0] + ca * r, a[1] + sa * r, a[2], [bark[0] * lit, bark[1] * lit, bark[2] * lit], 1, 0, 0, [ca * r, sa * r, 0.1 * up]); // (its normal: from its middle, for VS_T)
    }
    const top = vtx(b[0], b[1], b[2], bark, 1);
    for (let s = 0; s < 3; s++) I.three(o + s, o + ((s + 1) % 3), top); // (wound outward: far off, backs are passed over)
  };
  /** a twig, a pixel wide @param {number[]} a @param {number[]} b */
  const line = (a, b) => { // (none in the runners' faces)
    if (now?.way) { const T = now, q = (/** @type {number[]} */ p) => /** @type {[number, number, number]} */ ([p[0] - T.x, p[1] - T.y, p[2] - T.z]), M = woodOver(T, q(a), q(b), 0); if (M.length > 2) return; [a, b] = M.map((p) => [p[0] + T.x, p[1] + T.y, p[2] + T.z]); }
    L.two(vtx(a[0], a[1], a[2], twig, 1), vtx(b[0], b[1], b[2], twig, 1)); };

  /** @type {TreeIn | null} the tree they are of */ let now = null;
  trees.forEach((t) => {
    if (!t.h) return; // (a pole the laser took for a tree)
    bark = t.kind === 3 ? PALE : BARK[t.kind ?? 0] ?? BARK0;
    const k = treeNo(t.x, t.y);
    no = t.shrub ? 0 : k + 1; now = t;
    if ((t.grown || t.kind === KIND.palm) && GROWN.has(t.kind ?? 0)) {
      const { trunk, limbs, pads } = grow(t, k), slim = t.kind === KIND.palm || t.kind === KIND.birch; bole(t, trunk, k, slim, slim ? 1e9 : Math.min(...pads.map((p) => p.z0)) + 0.5);
      const by = t.way && t.way[2] - t.way[3] < 6; // (a tree further in has its thick limbs alone: the thin ones are less than a pixel from the course)
      for (const { a, b, ra, rb } of limbs) if ((t.near && by) || ra > 0.11) wood([t.x + a[0], t.y + a[1], t.z + a[2]], [t.x + b[0], t.y + b[1], t.z + b[2]], ra, rb); // (a thin limb is less than a pixel, far off)
      return;
    }
    let ctr = 0; const R = () => hh(ctr++, k);
    if (t.shrub) return; // (all leaves: crowns.js)
    const H = Math.max(t.h, 3), base = footOf(t), CH = H - base, leafed = !(t.leafy < 0.6 && !t.oak);
    /** the crown's radius at height z over the ground (0 at the top), from the four measured @param {number} z */
    const env = (z) => {
      const f = (z - base) / CH, r = t.r, q = f * 4 - 0.5;
      if (f >= 1) return 0;
      if (q <= 0) return r[0] * clampN(0.55 + 0.45 * (f / 0.125), 0.35, 1);
      if (q >= 3) return r[3] * Math.max(0, (1 - f) / 0.125) ** 0.6;
      const i = Math.floor(q), u = q - i;
      return r[i] * (1 - u) + r[i + 1] * u;
    };
    const lean = [(R() - 0.5) * 0.1 * H, (R() - 0.5) * 0.1 * H];
    if (leafed) { const q = leanOf(k, t); lean[0] = q[0] * H; lean[1] = q[1] * H; }
    const cx = (/** @type {number} */ z) => t.x + lean[0] * (z / H), cy = (/** @type {number} */ z) => t.y + lean[1] * (z / H);
    const own = Math.min(0.5, 0.1 + H * 0.011), stem = leafed ? stemOf(t) : own * 0.8, tw = leafed ? Math.max(stem * 1.36, own * 0.85) : own; // (stem: half how thick it is where its crown starts. Three sides look a fifth thinner than what is round)
    const P = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => [x, y, t.z + z], room = t.way && !clearOf(t, 0, 0, tw * 2.1) ? Math.max(0.08, t.way[5] - 0.05 * HEADS(t)) : 9;
    // the trunk, up into the crown
    // (in leaf, a crown hides its limbs: only a bare one, or a thin oak, has them drawn)
    const limbs = t.near && !leafed, fork = base + CH * (limbs && !leafed ? 0.08 : leafed ? 0.12 : 0.3); // (in leaf the rest of it is in its crown's picture, which it stands behind)
    if (t.near || t.leafy < 0.5) {
      wood(P(cx(-0.9), cy(-0.9), -0.9), P(cx(fork), cy(fork), fork), Math.min(tw, room), leafed ? stem * 1.18 : stem, true);
      // (its foot: wider, darker to the ground, and deep enough for the ground's low side on a slope)
      if (t.near) wood(P(cx(-1.6), cy(-1.6), -1.6), P(cx(0.6), cy(0.6), 0.6), Math.min(tw * 2.1, room), Math.min(tw * 0.98, room), true, 0.1);
    }
    if (limbs) {
      // the leader on up, and the limbs off it to the crown's edge, their branches, and the twigs at their tips
      const top = H * 0.94, mid = fork + (top - fork) * 0.55;
      const wig = [(R() - 0.5) * tw * 3, (R() - 0.5) * tw * 3];
      wood(P(cx(fork), cy(fork), fork), P(cx(mid) + wig[0], cy(mid) + wig[1], mid), tw * 0.8, tw * 0.5);
      wood(P(cx(mid) + wig[0], cy(mid) + wig[1], mid), P(cx(top), cy(top), top), tw * 0.5, THIN);
      /** @type {number[][]} */ const tips = [];
      const n = 4 + Math.floor(R() * 3), a0 = R() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const az = a0 + (i / n) * Math.PI * 2 + (R() - 0.5) * 0.7;
        const z0 = fork + (mid - fork) * (i / n) * 0.9 + R() * 0.6;
        const z1 = Math.min(H * 0.92, z0 + CH * (0.25 + R() * 0.35)), r1 = env(z1) * (0.75 + R() * 0.2);
        const s0 = P(cx(z0), cy(z0), z0), e = P(cx(z1) + Math.cos(az) * r1, cy(z1) + Math.sin(az) * r1, z1);
        // bent: out first, then up
        const kz = z0 + (z1 - z0) * 0.35, kr = r1 * 0.55;
        const kn = P(cx(kz) + Math.cos(az) * kr, cy(kz) + Math.sin(az) * kr, kz);
        const lr = tw * (0.42 - i * 0.03);
        for (const q of [kn, e]) if (q[2] - t.z < HEADS(t) + 0.4 && !clearOf(t, q[0] - t.x, q[1] - t.y, 0.3)) q[2] = t.z + HEADS(t) + 0.4;
        wood(s0, kn, lr, lr * 0.6); wood(kn, e, lr * 0.6, Math.max(THIN, lr * 0.25));
        // its branches: from the bend and the end, toward the crown's edge round about
        for (const [from, w] of /** @type {[number[], number][]} */ ([[kn, 0.5], [e, 1]])) {
          for (let j = 0; j < 2; j++) {
            const baz = az + (j ? 1 : -1) * (0.45 + R() * 0.5), bz = Math.min(H * 0.97, from[2] - t.z + CH * (0.08 + R() * 0.18) * w);
            const br = env(bz) * (0.88 + R() * 0.12);
            const be = P(cx(bz) + Math.cos(baz) * br, cy(bz) + Math.sin(baz) * br, bz);
            line(from, be);
            tips.push(be);
          }
        }
        tips.push(e);
      }
      // twigs: a few short ones off each tip, out and up
      for (const p of tips) {
        const m = 2 + Math.floor(R() * 3);
        for (let j = 0; j < m; j++) {
          const az = R() * Math.PI * 2, el = 0.2 + R() * 0.9, l = 0.5 + R() * 1.1;
          line(p, [p[0] + Math.cos(az) * Math.cos(el) * l, p[1] + Math.sin(az) * Math.cos(el) * l, p[2] + Math.sin(el) * l]);
        }
      }
    }
    if (t.leafy < 0.5 && !t.oak) return; // (bare, and far off: its picture has its trunk)
    if (!t.near && (t.stem || t.open || base > H * 0.3)) spike(P(t.x, t.y, -0.9), P(cx(base + CH * 0.3), cy(base + CH * 0.3), base + CH * 0.3), tw * (t.kind === KIND.birch ? 0.5 : 1) * Math.min(2.2, 0.95 / (1 - base / (base + CH * 0.3))), Math.min(4, 1 / (1 - base / (base + CH * 0.3)))); // (as wide under a high crown as under a low one)
  });
  return { V: V.done(), I: I.done(), L: L.done() };
}
/** no limb thinner than this at its end, m: half a pixel off at 50 m, where a finer one is drawn as dots in the air */ const THIN = 0.06;
/** @param {number} v @param {number} a @param {number} b */
function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
