// The rest of the colleges with cross country teams, besides the first ones in names.js: packed by tools/colleges/pack.mjs from the
// lists in tools/colleges, where each school's sources are. Don't edit it by hand.

/** Conferences: key, then name, short name and (where it isn't "<short> Championship") the championship's. @type {Record<string, string[]>} */
export const MORE_CONFS = {
  uac: ['United Athletic Conference', 'UAC'],
  mac: ['Mid-American Conference', 'MAC'],
  swac: ['Southwestern Athletic Conference', 'SWAC'],
  aeast: ['America East Conference', 'America East'],
  patriot: ['Patriot League', 'Patriot League'],
  sunbelt: ['Sun Belt Conference', 'Sun Belt'],
  asun: ['Atlantic Sun Conference', 'ASUN'],
  mvc: ['Missouri Valley Conference', 'Missouri Valley'],
  bigwest: ['Big West Conference', 'Big West'],
  caa: ['Coastal Athletic Association', 'CAA'],
  metro: ['Metro Conference', 'Metro'],
  nec: ['Northeast Conference', 'NEC'],
  bigsouth: ['Big South Conference', 'Big South'],
  socon: ['Southern Conference', 'SoCon'],
  horizon: ['Horizon League', 'Horizon League'],
  meac: ['Mid-Eastern Athletic Conference', 'MEAC'],
  a10: ['Atlantic 10 Conference', 'Atlantic 10'],
  cusa: ['Conference USA', 'Conference USA'],
  southland: ['Southland Conference', 'Southland'],
  ovc: ['Ohio Valley Conference', 'OVC'],
  summit: ['Summit League', 'Summit League'],
  wcc: ['West Coast Conference', 'West Coast'],
  ne10: ['Northeast-10 Conference', 'NE10'],
  siac: ['Southern Intercollegiate Athletic Conference', 'SIAC'],
  sac: ['South Atlantic Conference', 'SAC'],
  lsc: ['Lone Star Conference', 'Lone Star'],
  gac: ['Great American Conference', 'GAC'],
  peach: ['Peach Belt Conference', 'Peach Belt'],
  ssc: ['Sunshine State Conference', 'Sunshine State'],
  carolinas: ['Conference Carolinas', 'Conference Carolinas'],
  pacwest: ['Pacific West Conference', 'PacWest'],
  ciaa: ['Central Intercollegiate Athletic Association', 'CIAA'],
  cacc: ['Central Atlantic Collegiate Conference', 'CACC'],
  mec: ['Mountain East Conference', 'Mountain East'],
  ecc: ['East Coast Conference', 'ECC'],
  glvc: ['Great Lakes Valley Conference', 'GLVC'],
  'ind-D2': ['Independent', 'Independent', 'Independents Invitational'],
  ccs: ['Collegiate Conference of the South', 'CCS'],
  maccom: ['MAC Commonwealth', 'MAC Commonwealth'],
  empire8: ['Empire 8', 'Empire 8'],
  sunyac: ['State University of New York Athletic Conference', 'SUNYAC'],
  pac: ['Presidents\' Athletic Conference', 'PAC'],
  c2c: ['Coast to Coast Athletic Conference', 'Coast to Coast'],
  hcac: ['Heartland Collegiate Athletic Conference', 'Heartland'],
  macfre: ['MAC Freedom', 'MAC Freedom'],
  nacc: ['Northern Athletics Collegiate Conference', 'NACC'],
  odac: ['Old Dominion Athletic Conference', 'ODAC'],
  newmac: ['New England Women\'s and Men\'s Athletic Conference', 'NEWMAC'],
  oac: ['Ohio Athletic Conference', 'OAC'],
  liberty: ['Liberty League', 'Liberty League'],
  cunyac: ['City University of New York Athletic Conference', 'CUNYAC'],
  mwc: ['Midwest Conference', 'Midwest'],
  saa: ['Southern Athletic Association', 'SAA'],
  umac: ['Upper Midwest Athletic Conference', 'UMAC'],
  sliac: ['St. Louis Intercollegiate Athletic Conference', 'SLIAC'],
  usasouth: ['USA South Athletic Conference', 'USA South'],
  mascac: ['Massachusetts State Collegiate Athletic Conference', 'MASCAC'],
  unitedeast: ['United East Conference', 'United East'],
  amcc: ['Allegheny Mountain Collegiate Conference', 'AMCC'],
  landmark: ['Landmark Conference', 'Landmark'],
  scac: ['Southern Collegiate Athletic Conference', 'SCAC'],
  atleast: ['Atlantic East Conference', 'Atlantic East'],
  gnacne: ['Great Northeast Athletic Conference', 'GNAC'],
  cne: ['Conference of New England', 'CNE'],
  ncac: ['North Coast Athletic Conference', 'NCAC'],
  amsw: ['American Southwest Conference', 'American Southwest'],
  littleeast: ['Little East Conference', 'Little East'],
  skyline: ['Skyline Conference', 'Skyline'],
  nwc: ['Northwest Conference', 'Northwest'],
  nac: ['North Atlantic Conference', 'North Atlantic'],
  njac: ['New Jersey Athletic Conference', 'NJAC'],
  'ind-D3': ['Independent', 'Independent', 'Independents Invitational'],
  ssac: ['Southern States Athletic Conference', 'SSAC'],
  whac: ['Wolverine-Hoosier Athletic Conference', 'WHAC'],
  gsac: ['Great Southwest Athletic Conference', 'Great Southwest'],
  sun: ['The Sun Conference', 'Sun'],
  heart: ['Heart of America Athletic Conference', 'Heart of America'],
  frontier: ['Frontier Conference', 'Frontier'],
  kcac: ['Kansas Collegiate Athletic Conference', 'KCAC'],
  appalachian: ['Appalachian Athletic Conference', 'AAC'],
  riverstates: ['River States Conference', 'River States'],
  amidwest: ['American Midwest Conference', 'American Midwest'],
  sooner: ['Sooner Athletic Conference', 'Sooner'],
  continental: ['Continental Athletic Conference', 'Continental'],
  hbcuac: ['HBCU Athletic Conference', 'HBCU'],
  chicagoland: ['Chicagoland Collegiate Athletic Conference', 'CCAC'],
  redriver: ['Red River Athletic Conference', 'Red River'],
  calpac: ['California Pacific Conference', 'Cal Pac'],
  wjcac: ['Western Junior College Athletic Conference', 'WJCAC'],
  kjccc: ['Kansas Jayhawk Community College Conference', 'KJCCC'],
  swjcc: ['Southwest Junior College Conference', 'SWJCC'],
  accac: ['Arizona Community College Athletic Conference', 'ACCAC'],
  njcaa9: ['NJCAA Region 9', 'Region 9'],
  fcsaa: ['Florida College System Activities Association', 'FCSAA'],
  ntjcac: ['North Texas Junior College Athletic Conference', 'NTJCAC'],
  scenicwest: ['Scenic West Athletic Conference', 'Scenic West'],
  mccac: ['Missouri Community College Athletic Conference', 'MCCAC'],
  gcaajc: ['Georgia Collegiate Athletic Association', 'GCAA'],
  mdjuco: ['Maryland Junior College Athletic Conference', 'Maryland JUCO'],
  iccac: ['Iowa Community College Athletic Conference', 'ICCAC'],
  cjcc: ['Carolinas Junior College Conference', 'Carolinas'],
  macccms: ['Mississippi Association of Community Colleges Conference', 'MACCC'],
  njcaa15: ['NJCAA Region 15', 'Region 15'],
  njcaa24: ['NJCAA Region 24', 'Region 24'],
  mccaa: ['Michigan Community College Athletic Association', 'MCCAA'],
  bistate: ['Bi-State Conference', 'Bi-State'],
  acccal: ['Alabama Community College Conference', 'ACCC'],
  arrowhead: ['Arrowhead Conference', 'Arrowhead'],
  occac: ['Ohio Community College Athletic Conference', 'OCCAC'],
  mondak: ['Mon-Dak Conference', 'Mon-Dak'],
  epac: ['Eastern Pennsylvania Athletic Conference', 'EPAC'],
  gardenst: ['Garden State Athletic Conference', 'Garden State'],
  tccaa: ['Tennessee Community College Athletic Association', 'TCCAA'],
  wnyac: ['Western New York Athletic Conference', 'Western New York'],
  skyway: ['Illinois Skyway Collegiate Conference', 'Skyway'],
  wpac: ['Western Pennsylvania Athletic Conference', 'WPAC'],
  masscc: ['Massachusetts Community College Athletic Association', 'Mass CC'],
  midstate: ['Mid-State Athletic Conference', 'Mid-State'],
  mountval: ['Mountain Valley Athletic Conference', 'Mountain Valley'],
  n4c: ['North Central Community College Conference', 'N4C'],
  cunycc: ['CUNY Athletic Conference community colleges', 'CUNY CC'],
  westernstate: ['Western State Conference', 'Western State'],
  big8ca: ['Big 8 Conference', 'Big 8'],
  goldenvalley: ['Golden Valley Conference', 'Golden Valley'],
  southcoast: ['South Coast Conference', 'South Coast'],
  inlandempire: ['Inland Empire Conference', 'Inland Empire'],
  coastca: ['Coast Conference', 'Coast'],
  centralvalley: ['Central Valley Conference', 'Central Valley'],
  pcacca: ['Pacific Coast Athletic Conference', 'PCAC'],
  orangeempire: ['Orange Empire Conference', 'Orange Empire'],
  bayvalley: ['Bay Valley Conference', 'Bay Valley'],
  nwacs: ['Northwest Athletic Conference South Region', 'NWAC South'],
  nwacn: ['Northwest Athletic Conference North Region', 'NWAC North'],
};
/** The first schools now: the state, and what has changed since their row in names.js ('': as there): the division's region, the
 * conference, the division, and the sex that has no team any more. @type {Record<string, string[]>} */
export const FIRST_NOW = {
  AFA: ['CO'],
  ALA: ['AL'],
  ASU: ['AZ'],
  ARK: ['AR'],
  BYU: ['UT'],
  BOIS: ['ID', 'West'],
  BUT: ['IN'],
  COLO: ['CO'],
  CLST: ['CO'],
  CLMB: ['NY'],
  COR: ['NY'],
  DUKE: ['NC'],
  FLA: ['FL'],
  FSU: ['FL'],
  GTWN: ['DC'],
  GONZ: ['WA'],
  HARV: ['MA'],
  IND: ['IN'],
  IOWA: ['IA'],
  ISU: ['IA'],
  LOU: ['KY'],
  MICH: ['MI'],
  MSU: ['MI'],
  MINN: ['MN'],
  MONT: ['MT'],
  MTST: ['MT'],
  NCST: ['NC'],
  UNM: ['NM'],
  UNC: ['NC'],
  NAU: ['AZ'],
  UNCO: ['CO'],
  ND: ['IN'],
  OKST: ['OK', 'Midwest'],
  MISS: ['MS'],
  ORE: ['OR'],
  ORST: ['OR'],
  PENN: ['PA'],
  PSU: ['PA'],
  PRIN: ['NJ'],
  PROV: ['RI'],
  RICE: ['TX'],
  STAN: ['CA'],
  SYR: ['NY'],
  TENN: ['TN'],
  TEX: ['TX'],
  TAMU: ['TX'],
  TTU: ['TX', 'Mountain'],
  TULN: ['LA'],
  TLSA: ['OK', 'Midwest'],
  UCD: ['CA'],
  UCON: ['CT', '', '', '', 'M'],
  UTEP: ['TX'],
  UTSA: ['TX'],
  UTAH: ['UT'],
  USU: ['UT'],
  NOVA: ['PA'],
  UVA: ['VA'],
  WAKE: ['NC'],
  UW: ['WA'],
  WAST: ['WA'],
  WEB: ['UT'],
  UWF: ['FL', '', 'asun', 'D1'],
  WVU: ['WV'],
  WICH: ['KS'],
  WIS: ['WI'],
  WYO: ['WY'],
  YALE: ['CT'],
  ADST: ['CO'],
  UAA: ['AK'],
  AUGS: ['SD'],
  CSUP: ['CO'],
  CPP: ['CA'],
  CEDV: ['OH'],
  UCM: ['MO'],
  CHIC: ['CA'],
  CSM: ['CO'],
  FER: ['MI'],
  GVSU: ['MI'],
  HILL: ['MI'],
  IUP: ['PA'],
  LEE: ['TN'],
  MTU: ['MI'],
  UMD: ['MN'],
  MNSU: ['MN'],
  MOSO: ['MO'],
  PGST: ['KS'],
  SVSU: ['MI'],
  SPU: ['WA'],
  SHIP: ['PA'],
  SRU: ['PA'],
  CSUS: ['CA'],
  TIFF: ['OH'],
  VAL: ['GA'],
  WCU: ['CO'],
  WWU: ['WA'],
  WINO: ['MN'],
  ALB: ['MI'],
  AMH: ['MA', 'Mideast'],
  CALV: ['MI'],
  CARL: ['MN', 'North'],
  CWRU: ['OH'],
  UCHI: ['IL'],
  CMS: ['CA'],
  CONN: ['CT', 'Mideast'],
  DSON: ['PA'],
  EMRY: ['GA', 'South'],
  GUST: ['MN', 'North'],
  HAV: ['PA', 'Metro'],
  HOPE: ['MI'],
  IWU: ['IL'],
  JHU: ['MD'],
  LORA: ['IA', 'Midwest'],
  LUTH: ['IA', 'Midwest', 'mwc'],
  MIDD: ['VT', 'Mideast'],
  NCC: ['IL'],
  OXY: ['CA'],
  PP: ['CA'],
  STO: ['MN', 'North'],
  TUFT: ['MA', 'Northeast'],
  WART: ['IA', 'Midwest'],
  WASH: ['MO'],
  WHTN: ['IL'],
  WMS: ['MA', 'Mideast'],
  UWEC: ['WI', 'North'],
  UWL: ['WI', 'North'],
  UWO: ['WI', 'North'],
  CVL: ['KY'],
  CIDA: ['ID'],
  CONC: ['NE'],
  UCUM: ['KY'],
  DOAN: ['NE'],
  DORD: ['IA'],
  HUNT: ['IN'],
  INWU: ['IN'],
  LWC: ['KY'],
  OIT: ['OR'],
  SOU: ['OR'],
  TAYL: ['IN'],
};
// "@conference|division", then its schools: name|short|color|color|men's prestige|women's|state|division region|academics|campus life|
// home course|1 at altitude
export const MORE = `
@uac|D1
Abilene Christian|ACU|4f2170|ffffff|74|72|TX|South Central|66|63|lubbock
Austin Peay|APSU|c41e3a|ffffff|74|72|TN|South|53|63|angelmounds
Central Arkansas|UCA|582c83|ffffff|74|77|AR|South Central|61|68|agripark
Eastern Kentucky|EKU|861f41|ffffff|86|77|KY|Southeast|60|69|khp
Little Rock|UALR|6e2639|ffffff|74|72|AR|South Central|58|60|shelby
North Alabama|UNA|592b8a|ffb92a|74|72|AL|South|63|67|johnhunt
Tarleton State|TAR|4f2d7f|ffffff|74|72|TX|Midwest|57|69|cottonwood
UT Arlington|UTA|0064b1|f58025|77|72|TX|South Central|58|74|cottonwood
West Georgia|UWG|0033a1|db1a21|74|72|GA|South|60|63|johnhunt
@mac|D1
Akron|AKR|041e42|a89968|75|76|OH|Great Lakes|64|68|silvercreek
Ball State|BALL|ba0c2f|ffffff|0|72|IN|Great Lakes|65|73|blueriver
Bowling Green|BGSU|4f2c1d|ff7300|69|80|OH|Great Lakes|68|74|mis
Buffalo|BUF|005bbb|ffffff|75|71|NY|Northeast|72|79|fredonia
Central Michigan|CMU|6a0032|ffc82e|71|75|MI|Great Lakes|63|71|forestakers
Eastern Michigan|EMU|046a38|ffffff|76|74|MI|Great Lakes|57|66|mis
Kent State|KENT|002664|efab00|70|59|OH|Great Lakes|58|71|silvercreek
Miami (Ohio)|MIOH|b61e2e|ffffff|77|73|OH|Great Lakes|77|81|cedarville
Ohio|OHIO|154734|ffffff|74|77|OH|Great Lakes|66|76|obetz
Toledo|TOL|0b2240|ffcd00|84|88|OH|Great Lakes|63|70|mis
UMass|UMSS|881c1c|ffffff|74|72|MA|Northeast|78|82|wickham
Western Michigan|WMU|532e1f|f1c500|0|77|MI|Great Lakes|64|72|calvin
@swac|D1
Alabama A&M|AAMU|660000|ffffff|70|70|AL|South|50|57|johnhunt
Alabama State|ALST|000000|c99700|70|70|AL|South|48|56|johnhunt
Alcorn State|ALCN|512d6d|cc8a00|70|70|MS|South|66|59|choctaw
Arkansas-Pine Bluff|UAPB|000000|eeb310|70|70|AR|South Central|61|54|shelby
Bethune-Cookman|BCU|6f263d|f2a900|70|70|FL|South|51|55|bostick
Florida A&M|FAMU|008344|ffffff|0|70|FL|South|74|69|apalachee
Grambling State|GRAM|000000|ecaa00|70|70|LA|South Central|57|57|choctaw
Jackson State|JKST|002147|008ed6|70|70|MS|South|55|61|choctaw
Mississippi Valley State|MVSU|046a38|ffffff|70|70|MS|South|46|48|choctaw
Prairie View A&M|PV|4f2582|fec325|70|70|TX|South Central|57|65|watts
Southern|SUBR|05356e|ffc72c|70|70|LA|South Central|49|60|choctaw
Texas Southern|TXSO|6f263d|ffffff|70|70|TX|South Central|43|57|watts
@aeast|D1
Albany|UALB|46166b|eeb211|71|70|NY|Northeast|68|73|bowdoin
Binghamton|BING|005a43|ffffff|77|71|NY|Northeast|83|80|bluesky
Bryant|BRY|231f20|b09863|68|75|RI|Northeast|81|72|franklin
Maine|MAIN|003263|b0d7ff|72|73|ME|Northeast|62|69|hopkinton
NJIT|NJIT|cc0000|071d49|71|70|NJ|Mid-Atlantic|74|74|vcp
New Hampshire|UNH|041e42|ffffff|70|67|NH|Northeast|74|77|hopkinton
UMBC|UMBC|000000|fdb515|71|70|MD|Mid-Atlantic|71|74|oatlands
UMass Lowell|UML|0067b1|ffffff|80|70|MA|Northeast|70|75|franklin
Vermont|UVM|005710|ffc20e|69|69|VT|Northeast|79|79|stlawrence
@patriot|D1
American|AMER|005099|ffffff|74|72|DC|Mid-Atlantic|77|74|oatlands
Army|ARMY|2c2a29|d3bc8d|81|80|NY|Northeast|90|74|bowdoin
Boston University|BU|cc0000|ffffff|78|75|MA|Northeast|90|83|franklin
Bucknell|BUCK|003865|ef5b0c|74|72|PA|Mid-Atlantic|88|73|bucknell
Colgate|COLG|821019|ffffff|74|72|NY|Northeast|93|74|genesee
Holy Cross|HC|602d89|ffffff|72|68|MA|Northeast|90|72|franklin
Lafayette|LAF|910029|ffffff|74|72|PA|Mid-Atlantic|88|72|lehigh
Lehigh|LEH|653819|c2a875|74|72|PA|Mid-Atlantic|88|76|lehigh
Loyola Maryland|LOYM|005a3c|ffffff|74|72|MD|Mid-Atlantic|76|71|oatlands
Navy|NAVY|00225b|b5a67c|80|79|MD|Mid-Atlantic|92|75|oatlands
@sunbelt|D1
App State|APP|222222|ffcc00|75|72|NC|Southeast|69|78|mcalpine
Arkansas State|ARST|cc092f|ffffff|70|69|AR|South Central|64|70|shelby
Coastal Carolina|CCU|006f71|ffffff|68|68|SC|Southeast|62|69|wingate
Georgia Southern|GASO|041e42|a99260|0|69|GA|South|59|73|milliken
Georgia State|GAST|0039a6|ffffff|0|69|GA|South|61|73|johnhunt
James Madison|JMU|450084|b3a369|0|70|VA|Southeast|77|81|panorama
Louisiana|UL|ce181e|ffffff|70|69|LA|South Central|59|69|choctaw
Louisiana Tech|LT|003087|cb333b|70|69|LA|South Central|65|70|choctaw
Louisiana-Monroe|ULM|840029|fdb913|70|69|LA|South Central|61|64|choctaw
Marshall|MRSH|00b140|ffffff|70|69|WV|Mid-Atlantic|60|67|obetz
South Alabama|USA|00205b|bf0d3e|70|69|AL|South|64|68|choctaw
Southern Miss|USM|000000|ffd046|0|69|MS|South|59|69|choctaw
Troy|TROY|98002e|ffffff|70|69|AL|South|57|68|apalachee
@big12|D1
Arizona|ARIZ|ab0520|0c234b|81|76|AZ|West|68|82|toka
Baylor|BAY|154734|ffb81c|79|78|TX|South Central|81|80|cottonwood
Cincinnati|CIN|000000|e00122|79|77|OH|Great Lakes|71|82|cedarville
Houston|HOU|c92a39|ffffff|79|78|TX|South Central|67|80|watts
Kansas|KU|0051ba|ffffff|77|68|KS|Midwest|68|78|rimrock
Kansas State|KSU|330a57|ffffff|71|71|KS|Midwest|71|77|rimrock
TCU|TCU|4d1979|ffffff|79|78|TX|South Central|85|80|cottonwood
UCF|UCF|000000|b7a369|0|78|FL|South|78|86|abbey
@sec|D1
Auburn|AUB|03244d|f26522|75|81|AL|South|81|83|johnhunt
Georgia|UGA|ba0c2f|ffffff|83|75|GA|South|85|86|milliken
Kentucky|UK|0033a0|ffffff|79|79|KY|Southeast|69|80|khp
LSU|LSU|461d7c|fdd023|72|82|LA|South Central|69|79|choctaw
Mississippi State|MSST|5d1725|ffffff|78|80|MS|South|70|77|choctaw
Missouri|MIZZ|000000|fdb719|79|84|MO|Midwest|74|81|ganscreek
Oklahoma|OU|841617|f0ebc4|83|79|OK|Midwest|73|80|osu
South Carolina|SC|73000a|ffffff|0|86|SC|Southeast|77|83|wingate
Vanderbilt|VAN|000000|cfae70|71|81|TN|South|94|79|johnhunt
@asun|D1
Bellarmine|BELL|660000|ffffff|70|70|KY|Southeast|74|67|tomsawyer
Florida Gulf Coast|FGCU|004785|ffffff|71|70|FL|South|65|71|abbey
Jacksonville|JU|004e42|c5b783|71|70|FL|South|64|60|bostick
Lipscomb|LIP|331e54|f4aa00|81|83|TN|South|75|68|johnhunt
North Florida|UNF|00246b|ffffff|79|70|FL|South|73|75|bostick
Queens (N.C.)|QUOC|00205b|a89968|71|70|NC|Southeast|70|58|mcalpine
Stetson|STET|006747|ffffff|71|70|FL|South|69|63|abbey
@mvc|D1
Belmont|BEL|00205b|c8102e|73|71|TN|South|70|73|johnhunt
Bradley|BRAD|a50000|ffffff|78|80|IL|Midwest|75|70|detweiller
Drake|DRKE|1b4677|ffffff|73|70|IA|Midwest|76|67|ames
Evansville|EVAN|470a68|ed8b00|66|64|IN|Great Lakes|74|64|angelmounds
Illinois State|ILST|ce142b|ffffff|74|75|IL|Midwest|67|77|detweiller
Indiana State|INST|224e92|ffffff|72|78|IN|Great Lakes|57|63|lavern
Murray State|MURR|002144|ecac00|69|74|KY|Southeast|65|69|osage
Northern Iowa|UNI|500778|ffb500|60|72|IA|Midwest|69|73|wartburg
Southern Illinois|SIU|72253d|ffffff|69|66|IL|Midwest|64|70|osage
UIC|UIC|001e62|d50032|76|63|IL|Midwest|65|75|stjames
Valparaiso|VALP|5c3000|ffe300|68|69|IN|Great Lakes|72|65|stjames
@acc|D1
Boston College|BC|8c2232|dbcca6|79|84|MA|Northeast|91|80|franklin
California|CAL|041e42|ffc72c|74|78|CA|West|92|88|ggp
Clemson|CLEM|f56600|522d80|75|85|SC|Southeast|85|84|milliken
Georgia Tech|GT|b39051|003057|78|82|GA|South|92|85|johnhunt
Miami (Fla.)|MIA|005030|f05a00|79|80|FL|South|87|79|abbey
Pittsburgh|PITT|003594|ffb81c|79|81|PA|Mid-Atlantic|82|83|youthtowne
SMU|SMU|cc0035|ffffff|0|83|TX|South Central|81|77|cottonwood
Virginia Tech|VT|861f41|e87722|84|84|VA|Southeast|82|85|salem
@ivy|D1
Brown|BRWN|4e3629|ffffff|73|74|RI|Northeast|96|80|franklin
Dartmouth|DART|00693e|ffffff|76|75|NH|Northeast|97|77|hopkinton
@bigwest|D1
Cal Poly|CP|154734|f8e08e|75|78|CA|West|86|83|woodward
Cal State Bakersfield|CSUB|003594|ffc72c|0|65|CA|West|57|66|pierce
Cal State Fullerton|CSUF|00244e|ff7900|70|73|CA|West|66|81|mtsac
Cal State Northridge|CSUN|ce1126|ffffff|67|65|CA|West|60|76|pierce
California Baptist|CALB|002554|a07400|81|80|CA|West|65|70|riverside
Long Beach State|LBSU|000000|ecaa00|70|66|CA|West|73|80|mtsac
Sacramento State|SAC|043927|c4b581|66|72|CA|West|58|75|arcade
UC Irvine|UCI|0c2340|ffc72c|69|76|CA|West|85|85|mtsac
UC Riverside|UCR|003da5|ffb81c|70|70|CA|West|73|80|riverside
UC San Diego|UCSD|182b49|ffcd00|73|75|CA|West|85|85|balboa
UC Santa Barbara|UCSB|003660|febc11|69|74|CA|West|84|83|pierce
Utah Valley|UVU|275d38|ffffff|81|81|UT|Mountain|56|72|timpanogos|1
@caa|D1
Campbell|CAMP|000000|fb471f|73|67|NC|Southeast|66|63|wakemed
Charleston|COFC|772432|c6bc89|71|71|SC|Southeast|71|73|wingate
Elon|ELON|73000a|b59a57|71|75|NC|Southeast|80|75|iveyredmon
Hampton|HAMP|265198|ffffff|73|62|VA|Southeast|72|67|polegreen
Hofstra|HOF|003591|fdc82f|78|63|NY|Northeast|71|70|liu
Monmouth|MONM|041e42|ffffff|73|69|NJ|Mid-Atlantic|73|70|holmdel
North Carolina A&T|NCAT|004684|fdb927|73|69|NC|Southeast|66|70|iveyredmon
Northeastern|NE|d41b2c|ffffff|75|73|MA|Northeast|92|83|franklin
Stony Brook|SBRK|990000|ffffff|76|70|NY|Northeast|78|79|sunkenmeadow
Towson|TOW|000000|ffbb00|0|69|MD|Mid-Atlantic|68|76|oatlands
UNC Wilmington|UNCW|006666|ffd600|73|69|NC|Southeast|74|77|wakemed
William & Mary|WM|004e38|b79257|77|74|VA|Southeast|88|78|polegreen
@metro|D1
Canisius|CAN|0e2756|ffba00|68|67|NY|Northeast|70|62|fredonia
Fairfield|FAIR|e0143e|ffffff|67|66|CT|Northeast|87|75|sunkenmeadow
Iona|IONA|661e2b|eaaf0f|85|72|NY|Northeast|66|64|vcp
Manhattan|MAN|00703c|a39161|68|62|NY|Northeast|72|67|vcp
Marist|MRST|c8102e|ffffff|71|69|NY|Northeast|82|74|bowdoin
Merrimack|MRMK|003768|f1c400|65|65|MA|Northeast|73|69|franklin
Mount St. Mary's|MSM|002f6c|84754e|68|67|MD|Mid-Atlantic|70|62|bigspring
Niagara|NIAG|582c83|ffffff|59|59|NY|Northeast|69|65|fredonia
Quinnipiac|QUIN|0a2240|ffb819|64|77|CT|Northeast|78|75|wickham
Rider|RID|981e32|ffffff|68|67|NJ|Mid-Atlantic|69|65|westwindsor
Sacred Heart|SHU|cd1041|ffffff|62|68|CT|Northeast|78|75|sunkenmeadow
Saint Peter's|PETE|003c71|ffffff|68|67|NJ|Mid-Atlantic|64|61|vcp
Siena|SIE|006b54|fcc917|73|67|NY|Northeast|77|70|bowdoin
@nec|D1
Central Connecticut|CCSU|1a4784|ffffff|71|64|CT|Northeast|61|66|wickham
Chicago State|CHST|006666|ffffff|70|67|IL|Midwest|47|44|stjames
Fairleigh Dickinson|FDU|72293c|ffffff|70|67|NJ|Mid-Atlantic|62|62|vcp
LIU|LIU|69b3e7|000000|70|67|NY|Northeast|65|67|vcp
Le Moyne|LEM|00452a|fff30d|70|67|NY|Northeast|71|66|genesee
Mercyhurst|MERC|0f4f44|ffffff|70|67|PA|Mid-Atlantic|68|63|fredonia
New Haven|NHVN|004b8d|ffc425|70|67|CT|Northeast|71|68|sunkenmeadow
Stonehill|STNH|2f2975|ffffff|70|64|MA|Northeast|78|68|franklin
Wagner|WAG|004331|ffffff|70|67|NY|Northeast|69|62|holmdel
@bigsouth|D1
Charleston Southern|CHSO|002855|a89968|76|71|SC|Southeast|60|61|wingate
Gardner-Webb|GWEB|bb0000|ffffff|69|69|NC|Southeast|62|58|milliken
High Point|HIPT|330072|ffffff|74|78|NC|Southeast|74|71|iveyredmon
Longwood|LONG|002147|ffffff|63|69|VA|Southeast|67|65|panorama
Presbyterian|PRES|0060a9|ffffff|69|69|SC|Southeast|67|55|milliken
Radford|RAD|c2011b|ffffff|67|70|VA|Southeast|58|64|salem
UNC Asheville|UNCA|003da5|ffffff|74|74|NC|Southeast|61|62|milliken
USC Upstate|UPST|00833e|ffffff|66|64|SC|Southeast|59|60|milliken
Winthrop|WIN|660000|f0b323|60|65|SC|Southeast|63|63|mcalpine
@american|D1
Charlotte|CHAR|005035|a49665|77|76|NC|Southeast|68|78|mcalpine
East Carolina|ECU|582c83|ffc72c|74|72|NC|Southeast|65|76|wakemed
Florida Atlantic|FAU|003366|cc0000|74|72|FL|South|68|77|abbey
Memphis|MEM|004991|ffffff|74|72|TN|South|62|70|shelby
North Texas|UNT|00853e|ffffff|74|72|TX|South Central|66|78|cottonwood
South Florida|SFLA|006747|cfc493|74|72|FL|South|78|83|abbey
Temple|TEM|990033|ffffff|74|72|PA|Mid-Atlantic|71|79|belmont
UAB|UAB|1a5632|fdb913|0|72|AL|South|67|74|johnhunt
@socon|D1
Chattanooga|UTC|00386b|e0aa0f|72|71|TN|South|63|70|johnhunt
East Tennessee State|ETSU|00053e|ffc72c|72|71|TN|South|62|69|milliken
Furman|FUR|582c83|ffffff|80|79|SC|Southeast|81|67|milliken
Mercer|MER|000000|cb5307|72|71|GA|South|75|71|apalachee
Samford|SAMF|0c2340|ba0c2f|72|71|AL|South|77|72|johnhunt
Tennessee Tech|TNTC|4f2984|ffdd00|72|71|TN|South|64|69|johnhunt
The Citadel|CIT|002856|7badd3|72|71|SC|Southeast|86|69|wingate
UNC Greensboro|UNCG|0f2044|ffb71b|72|71|NC|Southeast|62|72|iveyredmon
VMI|VMI|ae122a|ffd619|72|71|VA|Southeast|77|65|salem
Western Carolina|WCAR|592c88|b9975b|72|68|NC|Southeast|66|71|milliken
Wofford|WOFF|282829|8a6e4b|72|71|SC|Southeast|84|68|milliken
@horizon|D1
Cleveland State|CLEV|006a4d|ffffff|0|61|OH|Great Lakes|59|67|silvercreek
Detroit Mercy|DETM|a6093d|ffffff|72|69|MI|Great Lakes|77|68|mis
Green Bay|UWGB|006a4d|ffffff|72|66|WI|Great Lakes|57|64|zimmer
IU Indianapolis|IUIN|990000|f1be48|75|70|IN|Great Lakes|62|70|blueriver
Milwaukee|MILW|222222|ffb81c|64|64|WI|Great Lakes|57|70|dannehl
Northern Illinois|NIU|ba0c2f|ffffff|0|68|IL|Midwest|59|67|stjames
Northern Kentucky|NKU|000000|ffc82e|73|66|KY|Southeast|64|68|cedarville
Oakland|OAK|000000|b59a57|68|73|MI|Great Lakes|63|71|forestakers
Purdue Fort Wayne|PFW|000000|c28e0e|69|70|IN|Great Lakes|54|61|mis
Robert Morris|RMU|001e41|aa182c|70|68|PA|Mid-Atlantic|69|66|youthtowne
Wright State|WRST|046a38|cba052|62|66|OH|Great Lakes|53|63|cedarville
Youngstown State|YSU|ce0e2d|ffffff|78|74|OH|Great Lakes|61|67|youthtowne
@meac|D1
Coppin State|COPP|003056|ffc915|68|66|MD|Mid-Atlantic|50|48|oatlands
Delaware State|DSU|d51c28|ffffff|75|72|DE|Mid-Atlantic|60|60|dreampark
Howard|HOW|003a63|e31837|71|78|DC|Mid-Atlantic|78|75|oatlands
Maryland Eastern Shore|UMES|651d32|ffffff|73|67|MD|Mid-Atlantic|51|55|polegreen
Morgan State|MORG|002d74|ff4e00|67|70|MD|Mid-Atlantic|55|64|oatlands
Norfolk State|NORF|007b5e|fab80a|78|75|VA|Southeast|51|59|polegreen
North Carolina Central|NCCU|862633|ffffff|71|71|NC|Southeast|58|64|wakemed
South Carolina State|SCST|900028|ffffff|67|66|SC|Southeast|51|55|wingate
@bigeast|D1
Creighton|CREI|005ca9|00235d|69|66|NE|Midwest|80|74|ames
DePaul|DEP|003da5|ffffff|72|67|IL|Midwest|69|75|stjames
Marquette|MARQ|003366|ffcc00|70|66|WI|Great Lakes|77|76|dannehl
Seton Hall|HALL|0060a9|ffffff|74|73|NJ|Mid-Atlantic|73|71|vcp
St. John's|SJU|c3002f|011e41|0|73|NY|Northeast|70|74|vcp
Xavier|XAV|0c2340|ffffff|70|69|OH|Great Lakes|72|70|cedarville
@a10|D1
Davidson|DAV|d02139|ffffff|71|72|NC|Southeast|94|71|mcalpine
Dayton|DAY|002f87|d70036|69|72|OH|Great Lakes|79|76|cedarville
Duquesne|DUQ|041e42|ba0c2f|71|69|PA|Mid-Atlantic|75|73|youthtowne
Fordham|FOR|72253d|ffffff|69|61|NY|Northeast|80|78|vcp
George Mason|GMU|215732|ffc72c|74|73|VA|Southeast|66|78|oatlands
George Washington|GW|002d62|e4cf9f|77|69|DC|Mid-Atlantic|83|79|oatlands
La Salle|LAS|003057|f1c400|71|78|PA|Mid-Atlantic|66|62|belmont
Loyola Chicago|LUC|582931|fdb913|81|77|IL|Midwest|72|76|stjames
Rhode Island|URI|68abe8|041e42|74|66|RI|Northeast|73|76|harkness
Richmond|RICH|000066|990000|70|75|VA|Southeast|91|73|polegreen
Saint Joseph's|JOES|9e1b32|ffffff|78|69|PA|Mid-Atlantic|78|74|belmont
Saint Louis|SLU|003da5|ffffff|68|70|MO|Midwest|78|76|principia
St. Bonaventure|SBU|4e3227|fdda24|66|56|NY|Northeast|73|65|houghton
VCU|VCU|000000|ffb300|71|69|VA|Southeast|65|77|polegreen
@cusa|D1
Delaware|DEL|00539f|ffd200|0|72|DE|Mid-Atlantic|76|80|dreampark
Florida International|FIU|081e3f|b6862c|73|72|FL|South|76|84|abbey
Jacksonville State|JVST|ca2026|ffffff|73|72|AL|South|59|65|johnhunt
Kennesaw State|KENN|0b1315|fdbb30|73|72|GA|South|58|75|johnhunt
Liberty|LIB|0a254e|b72025|76|80|VA|Southeast|62|81|salem
Middle Tennessee|MTSU|0066cc|ffffff|80|72|TN|South|62|71|johnhunt
Missouri State|MOST|5e0009|ffffff|0|71|MO|Midwest|63|72|rutledge
New Mexico State|NMSU|7e141b|ffffff|75|73|NM|Mountain|60|70|unm
Sam Houston|SHSU|f56423|000000|73|72|TX|South Central|61|73|watts
Western Kentucky|WKU|b01e24|ffffff|72|72|KY|Southeast|61|71|angelmounds
@southland|D1
East Texas A&M|ETAM|0a2846|edac09|74|73|TX|South Central|53|65|cottonwood
Houston Christian|HCU|062f87|fa4d09|74|73|TX|South Central|60|60|watts
Incarnate Word|UIW|cb333b|ffffff|77|73|TX|South Central|60|64|watts
LSU New Orleans|UNO|461d7c|fdd023|74|73|LA|South Central|55|59|choctaw
Lamar|LAM|e31937|ffffff|74|79|TX|South Central|53|63|watts
McNeese|MCN|00529b|ffd204|74|73|LA|South Central|59|63|watts
Nicholls|NICH|c41230|ffffff|74|73|LA|South Central|60|64|choctaw
Northwestern State|NWST|492f92|f78426|74|73|LA|South Central|55|62|choctaw
Southeastern Louisiana|SELA|215732|ffc72c|74|73|LA|South Central|55|66|choctaw
Stephen F. Austin|SFA|5f259f|ffffff|81|73|TX|South Central|61|69|watts
Texas A&M-Corpus Christi|AMCC|0067c5|ffffff|79|78|TX|South Central|52|62|watts
UT Rio Grande Valley|RGV|f05023|ffffff|74|73|TX|South Central|59|75|watts
@ovc|D1
Eastern Illinois|EIU|004c97|ffffff|68|65|IL|Midwest|63|63|lavern
Lindenwood|LIND|000000|b5a36a|69|66|MO|Midwest|67|65|principia
Morehead State|MORE|005eb8|ffcf00|65|59|KY|Southeast|60|63|angelmounds
SIU Edwardsville|SIUE|d81e05|ffffff|69|66|IL|Midwest|61|69|principia
Southeast Missouri State|SEMO|ce1126|ffffff|70|66|MO|Midwest|67|69|osage
Southern Indiana|USI|002856|cf102d|76|74|IN|Great Lakes|60|65|angelmounds
Tennessee State|TNST|171796|ff0504|69|66|TN|South|53|58|johnhunt
UT Martin|UTM|0d223f|f58220|69|66|TN|South|60|64|osage
Western Illinois|WIU|663399|ffcc00|64|58|IL|Midwest|61|63|detweiller
@bigsky|D1
Eastern Washington|EWU|b7142e|ffffff|68|69|WA|West|55|63|spokane
Idaho|IDHO|eaab00|000000|70|76|ID|West|66|69|colfax
Idaho State|IDST|f47920|000000|77|74|ID|Mountain|55|63|slcrac|1
Portland State|PRST|154734|ffffff|64|68|OR|West|59|70|glendoveer
Southern Utah|SUU|e91d2d|ffffff|77|69|UT|Mountain|66|71|timpanogos|1
Utah Tech|UTU|003058|ba1c21|70|73|UT|West|53|62|timpanogos
@pac12|D1
Fresno State|FRES|c41230|13284c|75|71|CA|West|61|75|woodward
San Diego State|SDSU|c41230|ffffff|0|73|CA|West|79|83|balboa
Texas State|TXST|501214|6a5638|75|75|TX|South Central|59|76|watts
@mw|D1
Grand Canyon|GCU|522398|ffffff|72|71|AZ|West|58|79|toka
Hawaii|HAW|024731|ffffff|0|72|HI|West|65|74|ggp
Nevada|NEV|041e42|ffffff|72|68|NV|Mountain|65|73|arcade|1
San Jose State|SJSU|0038a8|ffb81a|69|65|CA|West|67|79|stanfordgc
UNLV|UNLV|cf0a2c|ffffff|0|59|NV|West|57|73|riverside
@b1g|D1
Illinois|ILL|13294b|ff5f05|74|76|IL|Midwest|83|86|lavern
Maryland|MARY|ce1126|ffffff|0|79|MD|Mid-Atlantic|84|86|oatlands
Nebraska|NEB|d00000|ffffff|65|77|NE|Midwest|68|78|rimrock
Northwestern|NW|582c83|ffffff|0|84|IL|Midwest|95|81|stjames
Ohio State|OSU|ba0c2f|ffffff|76|76|OH|Great Lakes|81|88|obetz
Purdue|PUR|000000|cfb991|80|78|IN|Great Lakes|80|86|lavern
Rutgers|RUTG|cf102d|ffffff|78|77|NJ|Mid-Atlantic|80|86|westwindsor
UCLA|UCLA|2774ae|f2a900|77|78|CA|West|91|87|mtsac
USC|USC|9d2235|ffc72c|0|62|CA|West|90|84|mtsac
@summit|D1
Kansas City|UMKC|004b87|ffc72c|66|63|MO|Midwest|65|67|rimrock
North Dakota|UND|009a44|ffffff|76|78|ND|Midwest|66|71|griak
North Dakota State|NDSU|005643|ffc82e|72|72|ND|Midwest|66|73|griak
Omaha|OMA|000000|d71920|0|64|NE|Midwest|59|69|ames
Oral Roberts|ORU|002462|dac792|75|61|OK|Midwest|62|64|osu
South Dakota|SDAK|ad0000|ffffff|67|68|SD|Midwest|64|68|yankton
South Dakota State|SDST|0032a0|ffd100|77|76|SD|Midwest|64|71|yankton
St. Thomas (Minn.)|STTH|500878|ffffff|71|69|MN|Midwest|74|73|griak
@wcc|D1
Loyola Marymount|LMU|ab0c2f|ffffff|0|67|CA|West|81|75|mtsac
Pacific|PAC|000000|f47920|64|71|CA|West|76|69|arcade
Pepperdine|PEPP|00205c|ee7624|72|66|CA|West|80|71|pierce
Portland|PORT|330072|ffffff|82|78|OR|West|78|71|glendoveer
Saint Mary's|SMC|06315b|d80024|74|68|CA|West|71|65|ggp
San Diego|USD|003b70|75bee9|60|62|CA|West|82|75|balboa
San Francisco|USF|00543c|fdbb30|75|80|CA|West|72|69|ggp
Santa Clara|SCLA|862633|ffffff|72|74|CA|West|86|77|stanfordgc
Seattle U|SEAU|aa0000|ffffff|64|66|WA|West|74|70|chamberscreek
@ne10|D2
Adelphi|ADEL|4f2c1d|ffb500|52|52|NY|East|75|71|liu
American International|AIC|000000|ffb60f|52|52|MA|East|54|52|wickham
Assumption|ASMP|005b99|ffffff|52|52|MA|East|76|66|franklin
Bentley|BENT|000000|1b5faa|52|52|MA|East|87|76|franklin
Franklin Pierce|FPU|a91938|ffffff|52|52|NH|East|65|57|hopkinton
Pace|PACE|00337f|ffc61e|52|52|NY|East|64|68|vcp
Saint Anselm|STA|143e5f|ffffff|52|52|NH|East|80|69|hopkinton
Saint Michael's|SMCV|5e2278|dacd96|52|52|VT|East|75|63|stlawrence
Southern Connecticut State|SCNN|001489|ffffff|52|52|CT|East|59|65|sunkenmeadow
Southern New Hampshire|SNHU|1a326c|fab20b|52|52|NH|East|47|80|hopkinton
@gsc|D2
Alabama-Huntsville|UAH|003da5|ffffff|58|58|AL|South|69|69|johnhunt
Auburn-Montgomery|AUM|000000|f04e39|59|56|AL|South|52|55|johnhunt
Christian Brothers|CBUM|cc092f|a49791|50|55|TN|South|66|57|shelby
Delta State|DLST|00753e|ffffff|0|53|MS|South|60|58|choctaw
Mississippi Christian|MCMS|0c2340|69b3e7|58|57|MS|South|77|64|choctaw
Montevallo|UMON|49176d|ffc423|52|54|AL|South|69|61|johnhunt
Trevecca Nazarene|TREV|66209c|ffffff|53|52|TN|South|65|58|johnhunt
Union (Tenn.)|UU|aa0c31|ffffff|54|56|TN|South|80|66|shelby
West Alabama|UWA|a6192e|ffffff|54|49|AL|South|58|55|choctaw
@gnac|D2
Alaska Fairbanks|UAF|1e59ae|fcd006|52|55|AK|West|53|58|chamberscreek
Central Washington|CWU|ab0032|ffffff|55|60|WA|West|59|67|chamberscreek
Montana State Billings|MSUB|002f5f|f0b310|50|49|MT|West|51|54|amend
Northwest Nazarene|NNU|b51946|ffffff|58|58|ID|West|71|58|colfax
Saint Martin's|SMRT|bf0c26|ffffff|47|50|WA|West|66|58|chamberscreek
Simon Fraser|SFU|cc0633|ffffff|54|57|BC|West|62|60|chamberscreek
Western Oregon|WOU|e31837|ffffff|59|59|OR|West|56|59|ashcreek
@siac|D2
Albany State|ALBS|0039a6|eaab00|0|53|GA|South|49|58|apalachee
Allen|ALLN|004c97|ffd100|52|51|SC|South|51|44|wingate
Benedict|BENE|4c145e|f9d616|52|51|SC|South|57|55|wingate
Central State|CENT|71273d|ffcb00|52|51|OH|South|43|51|cedarville
Clark Atlanta|CAU|ce1126|ffffff|52|51|GA|South|57|58|johnhunt
Edward Waters|EDWA|772583|e87722|52|51|FL|South|47|47|bostick
Fort Valley State|FVSU|003087|eaaa00|52|51|GA|South|57|56|apalachee
Kentucky State|KYST|046a38|ffd100|52|51|KY|South|49|50|khp
Lane|LANE|000080|ffffff|52|51|TN|South|45|43|shelby
LeMoyne-Owen|LOC|421383|988344|52|51|TN|South|47|44|shelby
Miles|MILE|580d69|e2d000|52|51|AL|South|45|45|johnhunt
Morehouse|MOHS|891e31|ffffff|52|0|GA|South|70|63|johnhunt
Savannah State|SAVS|002294|f24d17|52|51|GA|South|53|56|bostick
Spring Hill|SHC|49176d|ffffff|48|46|AL|South|71|58|choctaw
Tuskegee|TUSK|7b0707|f2bd2c|56|51|AL|South|69|62|apalachee
@sac|D2
Anderson (S.C.)|AND|010101|8c714c|65|60|SC|Southeast|77|68|milliken
Carson-Newman|CN|ff671f|0c2340|51|60|TN|Southeast|64|58|milliken
Catawba|CATA|13294e|ffffff|62|65|NC|Southeast|63|56|mcalpine
Coker|COKR|002855|ffc72c|56|56|SC|Southeast|54|50|wingate
Emory & Henry|EH|1b3d75|d5ad28|55|52|VA|Southeast|68|58|salem
Lenoir-Rhyne|LR|89192c|ffffff|60|57|NC|Southeast|62|57|mcalpine
Lincoln Memorial|LMUT|002461|ffffff|59|60|TN|Southeast|64|57|khp
Mars Hill|MHU|002d72|90754d|59|58|NC|Southeast|63|54|milliken
Newberry|NBRY|ce0e2d|ffffff|53|49|SC|Southeast|57|55|milliken
Tusculum|TUSC|ff651c|ffffff|58|53|TN|Southeast|59|50|milliken
UVA Wise|UVAW|d21414|ffffff|56|53|VA|Southeast|66|53|khp
Wingate|WING|00205b|c5b783|69|67|NC|Southeast|56|58|wingate
@lsc|D2
Angelo State|ASTX|245397|f0c33b|55|55|TX|South Central|57|63|lubbock
Cameron|CAM|000000|ffc425|58|55|OK|South Central|48|52|osu
Dallas Baptist|DBU|0b1f2c|c41230|58|60|TX|South Central|67|63|cottonwood
Eastern New Mexico|ENMU|006633|ffffff|55|55|NM|South Central|53|58|lubbock
Lubbock Christian|LCU|10147e|ffffff|53|48|TX|South Central|64|56|lubbock
Midwestern State|MWSU|862633|eaaa00|0|58|TX|South Central|55|60|osu
Oklahoma Christian|OC|660000|cccccc|57|58|OK|South Central|68|63|osu
St. Edward's|SEU|002566|998f4d|54|57|TX|South Central|66|62|watts
Texas A&M International|TAMI|61162d|ffffff|62|54|TX|South Central|64|64|watts
Texas A&M-Kingsville|TAMK|005daa|fcc01f|55|55|TX|South Central|56|62|watts
Texas A&M-Texarkana|TAMT|13294e|7bb0e2|55|55|TX|South Central|52|51|agripark
UT Dallas|UTD|004730|de7008|56|55|TX|South Central|77|81|cottonwood
UT Permian Basin|UTPB|e35205|ffffff|0|55|TX|South Central|54|60|lubbock
UT Tyler|UTT|002f6c|cb6015|55|56|TX|South Central|56|65|cottonwood
West Texas A&M|WT|581818|ffffff|65|66|TX|South Central|58|66|lubbock
Western New Mexico|WNMU|42196f|febe10|52|52|NM|South Central|59|57|unm|1
@gac|D2
Arkansas Tech|ATU|115740|ffcd00|0|56|AR|Central|56|63|agripark
Arkansas-Monticello|UAM|00965e|ffffff|55|52|AR|Central|63|59|choctaw
East Central|ECOK|000000|ff5200|68|56|OK|Central|52|52|osu
Harding|HARD|000000|cbb778|62|54|AR|Central|75|69|shelby
Henderson State|HSU|a91d36|ffffff|0|52|AR|Central|55|52|agripark
Northwestern Oklahoma State|NWOS|000000|cc092f|56|49|OK|Central|56|52|osu
Oklahoma Baptist|OBU|007934|f3cf45|60|56|OK|Central|68|57|osu
Ouachita Baptist|OUAC|552988|ffc627|57|58|AR|Central|74|63|agripark
Southeastern Oklahoma State|SEOK|0033a0|ffdd00|0|54|OK|Central|51|55|osu
Southern Arkansas|SAU|003da5|ffd100|53|52|AR|Central|60|59|choctaw
Southern Nazarene|SNU|891717|ffffff|49|45|OK|Central|60|56|osu
Southwestern Oklahoma State|SWOS|1b365d|ffffff|0|52|OK|Central|59|61|osu
@miaa|D2
Arkansas-Fort Smith|UAFS|002856|ffffff|46|53|AR|Central|56|60|agripark
Central Oklahoma|UCO|003366|ffcc00|0|49|OK|Central|52|63|osu
Emporia State|EMP|000000|bb8d0a|52|51|KS|Central|64|62|rimrock
Fort Hays State|FHSU|000000|f6be00|59|60|KS|Central|60|68|rimrock
Missouri Western|MOWE|000000|ffc700|60|53|MO|Central|53|54|rimrock
Nebraska-Kearney|UNK|004d86|e4a115|62|59|NE|Central|67|67|yankton
Newman|NEWM|051c48|b32d33|53|50|KS|Central|66|55|osu
Northwest Missouri State|NWMS|006a4e|ffffff|65|59|MO|Central|61|64|rimrock
Rogers State|RSU|0c2340|ba0c2f|57|61|OK|Central|50|54|rutledge
Washburn|WBRN|002e5e|ffffff|63|55|KS|Central|62|64|rimrock
@gmac|D2
Ashland|ASHL|5c068c|ffc72c|55|55|OH|Midwest|67|62|kenyon
Findlay|FIND|000000|f47920|55|55|OH|Midwest|69|64|mis
Lake Erie|LEC|113d2a|ffffff|55|55|OH|Midwest|62|52|silvercreek
Malone|MALO|003e7e|ffffff|55|55|OH|Midwest|68|56|silvercreek
Northwood|NWD|093161|0080c3|55|55|MI|Midwest|72|63|forestakers
Ohio Dominican|ODU|000000|ffc72c|55|55|OH|Midwest|63|54|obetz
Thomas More|TMU|00559f|ffffff|55|55|KY|Midwest|61|56|cedarville
Ursuline|URSU|143173|ffdd00|55|55|OH|Midwest|68|55|silvercreek
Walsh|WLSH|6d0020|b6985a|55|55|OH|Midwest|69|60|silvercreek
@peach|D2
Augusta|AUG|002f55|ffffff|62|61|GA|Southeast|59|64|milliken
Clayton State|CLAY|092c74|fc6719|57|54|GA|Southeast|55|59|johnhunt
Columbus State|COLS|003359|c60c30|51|52|GA|Southeast|53|62|apalachee
Flagler|FLAG|a52238|f4811f|62|63|FL|Southeast|63|61|bostick
Georgia College|GCSU|003399|ffffff|60|59|GA|Southeast|66|68|milliken
Georgia Southwestern State|GSW|1c3f7b|c69e29|54|54|GA|Southeast|53|54|apalachee
Lander|LAND|235782|f8e463|55|55|SC|Southeast|61|62|milliken
Middle Georgia State|MGA|633393|ffffff|0|54|GA|Southeast|44|57|apalachee
North Georgia|UNG|002f87|ffc82e|0|57|GA|Southeast|53|66|milliken
USC Aiken|USCA|75263b|ffffff|52|54|SC|Southeast|58|59|milliken
USC Beaufort|USCB|002d62|e0c398|47|47|SC|Southeast|57|55|wingate
@ssc|D2
Barry|BARR|9d1c1f|ffffff|55|56|FL|South|56|55|abbey
Eckerd|ECK|4f868e|00205b|46|54|FL|South|74|65|abbey
Embry-Riddle (Fla.)|ERAU|03539e|ffcb06|63|60|FL|South|72|72|bostick
Florida Southern|FSC|0060a9|ffffff|60|61|FL|South|74|66|abbey
Florida Tech|FIT|770000|ffffff|56|0|FL|South|69|64|abbey
Lynn|LYNN|003da5|ffffff|55|56|FL|South|67|63|abbey
Nova Southeastern|NSU|003893|ffffff|55|59|FL|South|68|70|abbey
Palm Beach Atlantic|PBA|002b5c|ffffff|57|59|FL|South|63|61|abbey
Saint Leo|LEO|205c40|f2a900|55|56|FL|South|56|63|abbey
Tampa|TAMP|000000|c8102e|61|63|FL|South|75|74|abbey
@carolinas|D2
Barton|BART|18468b|ffffff|54|54|NC|Southeast|60|54|wakemed
Belmont Abbey|BAC|ba0c2f|ffffff|56|51|NC|Southeast|64|56|mcalpine
Chowan|CHOW|003087|ffffff|54|54|NC|Southeast|53|44|polegreen
Converse|CONV|3c1053|daaa00|59|55|SC|Southeast|61|54|milliken
Emmanuel (Ga.)|EMUG|f2a900|862633|52|54|GA|Southeast|60|51|milliken
Erskine|ERSK|6f1931|b8a46a|51|54|SC|Southeast|57|48|milliken
Ferrum|FERR|010101|998542|54|54|VA|Southeast|54|48|salem
Francis Marion|FMU|193a80|ffffff|47|54|SC|Southeast|54|56|wingate
King (Tenn.)|KING|cc132c|ffffff|54|54|TN|Southeast|58|53|milliken
Lees-McRae|LMC|2a574a|fcc01c|55|55|NC|Southeast|62|53|milliken
Mount Olive|UMO|005f3e|fec057|57|56|NC|Southeast|58|56|wakemed
North Greenville|NGU|000000|d60036|55|60|SC|Southeast|66|60|milliken
Shorter|SHOR|0068b3|ffffff|54|54|GA|Southeast|59|54|johnhunt
Southern Wesleyan|SWU|0033a0|ffffff|54|52|SC|Southeast|63|55|milliken
UNC Pembroke|UNCP|000000|a67f31|60|62|NC|Southeast|55|62|wingate
Young Harris|YHC|260053|ffffff|61|53|GA|Southeast|59|49|milliken
@nsic|D2
Bemidji State|BEMI|004d44|ffffff|0|54|MN|Central|65|61|griak
Concordia-St. Paul|CSP|002f65|deb407|55|47|MN|Central|62|61|griak
Jamestown|JAME|f2622b|ffffff|54|54|ND|Central|64|56|yankton
Mary (N.D.)|MARN|00539b|f58426|57|62|ND|Central|72|65|yankton
Minnesota Crookston|UMC|7a0019|ffcc33|51|51|MN|Central|58|56|griak
Minnesota State Moorhead|MSUM|a6192e|ffffff|59|53|MN|Central|66|62|griak
Minot State|MINO|006242|ffffff|50|54|ND|Central|61|57|amend
Northern State|NOST|990033|ffcc66|54|54|SD|Central|63|57|yankton
Sioux Falls|USFL|492f91|ffffff|54|55|SD|Central|71|61|yankton
Southwest Minnesota State|SMSU|3a1807|bcaa71|54|54|MN|Central|63|59|yankton
St. Cloud State|SCSU|a10209|ffffff|0|52|MN|Central|55|62|griak
Wayne State (Neb.)|WSCN|000000|fbbf22|52|48|NE|Central|65|63|yankton
@pacwest|D2
Biola|BIOL|c8102e|489fdf|58|63|CA|West|73|68|mtsac
Chaminade|CHAM|004990|ffffff|49|49|HI|West|63|59|ggp
Concordia Irvine|CUI|004c23|fdb724|56|60|CA|West|63|56|mtsac
Dominican (Calif.)|DOMC|000000|ffb81d|53|51|CA|West|76|64|ggp
Hawaii Pacific|HPAC|007298|71b1c8|51|53|HI|West|57|58|ggp
Hawaii-Hilo|UHH|d81e05|ffffff|0|52|HI|West|59|56|ggp
Jessup|JESS|00539f|ffffff|52|54|CA|West|60|56|arcade
Point Loma|PLNU|0e553f|fdb827|0|58|CA|West|77|71|balboa
Vanguard|VANG|003768|ffc522|49|58|CA|West|68|60|mtsac
Westmont|WMNT|810031|ffffff|55|52|CA|West|74|63|pierce
@rmac|D2
Black Hills State|BHSU|006233|ffc726|59|59|SD|South Central|56|56|amend
Chadron State|CHAD|660033|ffffff|49|53|NE|South Central|62|57|harlow
Colorado Christian|CCUC|00416b|fed925|61|61|CO|South Central|71|71|harlow|1
Colorado Mesa|CMSU|5d0022|fed103|60|62|CO|South Central|55|64|timpanogos|1
Fort Lewis|FLC|000066|ffcc33|64|61|CO|South Central|54|56|unm|1
MSU Denver|MSUD|00447c|ffffff|60|55|CO|South Central|45|63|harlow|1
New Mexico Highlands|NMHU|502d7f|ffffff|59|51|NM|South Central|51|50|unm|1
Regis (Colo.)|REGI|002b49|f1c400|55|59|CO|South Central|64|62|harlow|1
South Dakota Mines|SDSM|071d49|b3a369|57|56|SD|South Central|63|60|amend
UCCS|UCCS|000000|cfb87c|63|63|CO|South Central|55|66|monu|1
Westminster (Utah)|WSTU|380e56|bc9b6b|53|52|UT|South Central|74|59|slcrac
@psac|D2
Bloomsburg|BLOM|6e121e|ffdd00|51|61|PA|Atlantic|60|69|bucknell
East Stroudsburg|ESU|db0436|ffffff|60|65|PA|Atlantic|57|62|lehigh
Gannon|GANN|960a2c|f9a72b|55|56|PA|Atlantic|75|67|fredonia
Kutztown|KUTZ|782f40|a49473|60|60|PA|Atlantic|62|67|lehigh
Lock Haven|LHU|7a0026|ffffff|57|55|PA|Atlantic|60|69|lockhaven
Mansfield|MANS|d3103e|ffffff|50|49|PA|Atlantic|60|69|lockhaven
Millersville|MILL|000000|eeb111|0|59|PA|Atlantic|63|66|hershey
PennWest California|PWC|da291c|ffffff|52|56|PA|Atlantic|59|66|youthtowne
PennWest Clarion|PWCL|003366|97824a|0|57|PA|Atlantic|59|66|youthtowne
PennWest Edinboro|PWE|bb131a|ffffff|56|67|PA|Atlantic|59|66|fredonia
Pittsburgh-Johnstown|UPJ|1c2957|cdb87d|47|52|PA|Atlantic|64|60|pennstate
Seton Hill|SHIL|bf0033|fcd06b|51|54|PA|Atlantic|73|63|youthtowne
Shepherd|SHEP|041e42|c0b661|49|48|WV|Atlantic|60|60|oatlands
West Chester|WCUP|540e69|faaa20|63|65|PA|Atlantic|70|75|dreampark
@ciaa|D2
Bluefield State|BLST|092769|c1a458|54|54|WV|Atlantic|52|50|salem
Bowie State|BOWI|1d252c|ffce00|54|54|MD|Atlantic|54|59|oatlands
Claflin|CLAF|000000|cc3727|54|54|SC|Atlantic|63|57|wingate
Elizabeth City State|ECSU|0032a0|ffffff|54|54|NC|Atlantic|62|57|polegreen
Fayetteville State|FSUN|0046ad|ffffff|61|60|NC|Atlantic|53|60|wakemed
Johnson C. Smith|JCSU|002d56|ffcf01|54|54|NC|Atlantic|58|50|mcalpine
Lincoln (Pa.)|LUPA|003366|ff7f00|54|54|PA|Atlantic|62|56|dreampark
Livingstone|LIV|86b0c6|ffffff|54|54|NC|Atlantic|49|44|mcalpine
Shaw|SHAW|671333|f5b544|54|54|NC|Atlantic|46|44|wakemed
Virginia State|VAST|1f3d7b|e05527|54|54|VA|Atlantic|52|60|polegreen
Virginia Union|VUU|8f012d|ffffff|54|54|VA|Atlantic|48|49|polegreen
Winston-Salem State|WSSU|c8102e|ffffff|54|54|NC|Atlantic|60|62|iveyredmon
@cacc|D2
Bridgeport|BPRT|440099|ffffff|52|52|CT|East|55|53|sunkenmeadow
Caldwell|CALD|c8102e|ffffff|52|52|NJ|East|68|60|vcp
Chestnut Hill|CHES|e4002b|fed141|52|52|PA|East|64|54|belmont
Dominican (N.Y.)|DOMN|1e1e1e|c51230|52|52|NY|East|62|53|vcp
Felician|FEL|3e4827|fedb00|52|52|NJ|East|61|58|vcp
Georgian Court|GCUN|06038d|c69214|52|52|NJ|East|71|61|holmdel
Goldey-Beacom|GBC|0c2340|cba052|52|52|DE|East|68|56|dreampark
Holy Family|HFU|00a3e0|ffffff|52|52|PA|East|73|66|belmont
Jefferson|JEFF|152456|58b7dd|52|52|PA|East|73|69|belmont
Post|POST|5e2750|ff8200|52|52|CT|East|49|64|wickham
Wilmington (Del.)|WILU|00964e|fec532|52|52|DE|East|45|58|dreampark
@ccaa|D2
Cal Poly Humboldt|HUM|046a38|ffc72c|54|58|CA|West|55|63|arcade
Cal State Dominguez Hills|CSDH|860038|f0b310|0|55|CA|West|53|66|mtsac
Cal State East Bay|CSEB|d50032|ffffff|53|54|CA|West|57|67|crystal
Cal State LA|CSLA|000000|ffce00|47|47|CA|West|60|73|mtsac
Cal State Monterey Bay|CSMB|002a4e|9e8b50|52|58|CA|West|66|70|stanfordgc
Cal State San Bernardino|CSSB|0065bd|ffffff|0|54|CA|West|59|71|riverside
Cal State San Marcos|CSSM|007ac3|35b7e9|58|59|CA|West|60|72|balboa
Fresno Pacific|FPAC|001f55|fc5d00|56|57|CA|West|64|57|woodward
San Francisco State|SFSU|52247f|ffcc00|51|53|CA|West|56|71|ggp
UC Merced|UCME|002856|daa900|54|54|CA|West|69|73|woodward
@mec|D2
Charleston (W.Va.)|UCWV|992244|ffd200|66|59|WV|Atlantic|63|58|salem
Concord|CONW|862633|ffffff|59|54|WV|Atlantic|56|55|salem
Davis & Elkins|DE|c8102e|ffffff|63|64|WV|Atlantic|59|51|panorama
Fairmont State|FAIM|6f263d|ffffff|54|54|WV|Atlantic|62|62|youthtowne
Frostburg State|FROS|ba0c2f|ffffff|55|55|MD|Atlantic|58|59|oatlands
Glenville State|GLEN|003da5|ffffff|56|58|WV|Atlantic|51|49|youthtowne
Point Park|PPU|6d8d23|fdb813|61|64|PA|Atlantic|62|61|youthtowne
Shawnee State|SSU|00205b|ffffff|58|57|OH|Atlantic|50|52|obetz
West Liberty|WLU|000000|ffcd33|56|52|WV|Atlantic|62|58|youthtowne
West Virginia State|WVSU|000000|c99700|56|56|WV|Atlantic|53|52|salem
West Virginia Wesleyan|WVWC|ff4c00|ffffff|56|59|WV|Atlantic|62|55|youthtowne
Wheeling|WHLG|e31937|ffffff|51|51|WV|Atlantic|59|47|youthtowne
@ecc|D2
D'Youville|DYV|b02424|ffffff|52|52|NY|East|70|61|fredonia
Daemen|DAE|0000ff|ffffff|52|52|NY|East|69|61|fredonia
District of Columbia|UDC|76232f|f1be48|0|52|DC|East|50|55|oatlands
Molloy|MOLL|960423|ffffff|52|52|NY|East|72|68|liu
Queens (N.Y.)|QC|00263e|cb2c30|52|52|NY|East|63|69|vcp
Roberts Wesleyan|RWU|c10230|ffffff|52|52|NY|East|58|52|genesee
St. Thomas Aquinas|STAC|72263d|f5be48|52|52|NY|East|64|56|vcp
Staten Island|CSI|69b3e7|000000|52|52|NY|East|50|63|holmdel
@gliac|D2
Davenport|DAVN|d5160c|ffffff|57|57|MI|Midwest|61|63|calvin
Lake Superior State|LSSU|003f87|ffc61e|57|57|MI|Midwest|63|57|calvin
Northern Michigan|NMU|095339|ffc425|0|57|MI|Midwest|62|67|whitetail
Purdue Northwest|PNW|000000|e6d395|57|57|IN|Midwest|58|62|stjames
Roosevelt|RSVT|008752|72c267|57|57|IL|Midwest|50|56|stjames
Wayne State (Mich.)|WAYN|115e56|c79316|57|57|MI|Midwest|64|73|mis
Wisconsin-Parkside|UWP|004631|ffffff|57|57|WI|Midwest|57|58|dannehl
@glvc|D2
Drury|DRUR|e31837|ffffff|52|52|MO|Midwest|72|60|rutledge
Illinois-Springfield|UIS|0c2340|a89968|52|52|IL|Midwest|63|61|detweiller
Indianapolis|UIND|9d2136|ffffff|52|52|IN|Midwest|67|63|blueriver
Lewis|LEW|ed174d|ffffff|52|52|IL|Midwest|66|65|stjames
Lincoln (Mo.)|LUMO|102548|ffffff|0|52|MO|Midwest|48|48|ganscreek
Maryville (Mo.)|MVL|c8102e|ffffff|52|52|MO|Midwest|66|69|rimrock
McKendree|MCK|470a68|b7970c|52|54|IL|Midwest|64|58|principia
Missouri S&T|MST|154734|ceb888|52|52|MO|Midwest|71|70|ganscreek
Missouri-St. Louis|UMSL|b5121b|eeb211|52|52|MO|Midwest|70|68|principia
Quincy|QUCY|581e00|ffd457|52|52|IL|Midwest|64|53|ganscreek
Rockhurst|ROCK|0046ad|ffffff|52|52|MO|Midwest|77|65|rimrock
Southwest Baptist|SBUM|4a217e|ffffff|52|52|MO|Midwest|61|54|rutledge
Truman|TRU|510c76|ffffff|52|52|MO|Midwest|75|68|ganscreek
Upper Iowa|UIU|0d1030|689cd3|0|52|IA|Midwest|49|53|wartburg
William Jewell|WJC|e4002b|ffffff|52|52|MO|Midwest|77|59|rimrock
@ind-D2|D2
Puerto Rico-Bayamon|UPRB|99ccff|006699|52|52|PR|South|59|55|abbey
Puerto Rico-Mayaguez|UPRM|009cde|ffffff|52|52|PR|South|61|66|abbey
Puerto Rico-Rio Piedras|UPRP|009cde|ffffff|52|52|PR|South|63|66|abbey
@miaam|D3
Adrian|ADRN|000000|ffc72c|45|47|MI|Great Lakes|64|58|mis
Alma|ALMA|862633|ffffff|44|49|MI|Great Lakes|77|62|forestakers
Kalamazoo|KZOO|ec6820|ffffff|50|51|MI|Great Lakes|78|64|calvin
Olivet|OLIV|bd0034|ffffff|46|42|MI|Great Lakes|56|50|forestakers
Saint Mary's (Ind.)|SMCI|00335f|458cca|0|52|IN|Great Lakes|78|66|calvin
Trine|TRIN|00305c|c5b783|54|59|IN|Great Lakes|73|67|mis
@ccs|D3
Agnes Scott|AGNS|5f249f|ffffff|0|45|GA|South|77|60|johnhunt
Asbury|ASB|3c1053|ffffff|45|49|KY|Great Lakes|74|62|khp
Belhaven|BELH|1d3c34|ffd100|46|47|MS|South|73|60|choctaw
Covenant|COV|008556|ffffff|51|52|GA|South|74|61|johnhunt
Huntingdon|HNTG|c8102e|ffffff|42|42|AL|South|64|54|johnhunt
LaGrange|LAGR|c4203c|ffffff|47|0|GA|South|58|47|johnhunt
Piedmont|PIED|144734|b5a268|46|42|GA|South|63|57|milliken
@maccom|D3
Albright|ALBR|ba0c2f|ffffff|47|49|PA|Mid-Atlantic|64|57|lehigh
Alvernia|ALV|9b2743|eaaa00|46|48|PA|Mid-Atlantic|66|59|lehigh
Eastern|EAST|6f2c3f|ffffff|51|52|PA|Metro|65|63|belmont
Hood|HOOD|236192|ffffff|47|49|MD|Mid-Atlantic|66|57|oatlands
Messiah|MESS|002856|ffffff|55|59|PA|Mid-Atlantic|79|69|hershey
Neumann|NEUM|003466|ffd102|47|49|PA|Metro|60|56|dreampark
Stevenson|STVN|004e42|ffffff|45|45|MD|Mid-Atlantic|72|67|oatlands
Widener|WIDE|0057b8|ffc845|52|49|PA|Metro|73|67|dreampark
York (Pa.)|YCP|293b49|b0bfbf|49|54|PA|Mid-Atlantic|69|65|hershey
@empire8|D3
Alfred|ALFR|550d8a|f5aa01|45|45|NY|Niagara|61|56|houghton
Brockport|BRPT|00533e|ffc726|45|45|NY|Niagara|62|64|genesee
Geneseo|GNSO|003896|ffffff|45|45|NY|Niagara|75|69|genesee
Hartwick|HWCK|0033a1|ffffff|45|45|NY|Niagara|66|57|bluesky
Houghton|HGHT|2e1a47|b3a369|45|45|NY|Niagara|70|58|houghton
Keuka|KEUK|00583d|ffc423|45|45|NY|Niagara|65|54|genesee
Nazareth (N.Y.)|NAZ|4b375e|d4a66d|45|45|NY|Niagara|76|66|genesee
Russell Sage|SAGE|006f51|ffffff|46|42|NY|Mideast|72|59|bowdoin
SUNY Poly|SPOL|002d72|eaaa00|45|45|NY|Niagara|66|61|stlawrence
St. John Fisher|SJF|993333|ffcc33|45|45|NY|Niagara|78|68|genesee
Utica|UTIC|0c223f|e75200|45|45|NY|Niagara|63|61|stlawrence
@sunyac|D3
Alfred State|ALFS|003c71|ffcd00|45|48|NY|Niagara|64|63|houghton
Buffalo State|BFST|cc6600|ffffff|45|48|NY|Niagara|52|58|fredonia
Cortland|CORT|b91000|ffffff|45|48|NY|Niagara|76|72|genesee
Fredonia|FRED|0033a0|ffffff|45|48|NY|Niagara|65|62|fredonia
Oneonta|ONEO|cb2c30|ffffff|45|48|NY|Niagara|71|69|bluesky
Oswego|OSW|235937|ffcc33|45|48|NY|Niagara|65|67|genesee
Plattsburgh|PLAT|c8102e|ffffff|49|52|NY|Mideast|65|64|stlawrence
SUNY Canton|CNTN|002d72|009a44|43|48|NY|Mideast|53|56|stlawrence
SUNY Cobleskill|COBL|fe5000|000000|45|48|NY|Niagara|59|57|bowdoin
SUNY Delhi|DELH|2c5234|ffc72c|45|48|NY|Niagara|58|60|bluesky
SUNY Morrisville|SMOR|00175d|ffffff|45|48|NY|Niagara|49|52|genesee
SUNY Potsdam|POTS|8a1538|a2aaad|45|48|NY|Mideast|66|60|stlawrence
@pac|D3
Allegheny|ALLE|0c2340|ffc72c|44|49|PA|Great Lakes|78|62|fredonia
Bethany (W.Va.)|BTHY|115740|ffffff|46|51|WV|Mid-Atlantic|66|52|youthtowne
Chatham|CHAT|735990|ffffff|46|51|PA|Mid-Atlantic|74|61|youthtowne
Franciscan|FUS|2c5234|998542|48|51|OH|Great Lakes|80|69|youthtowne
Geneva|GEN|89734c|ffffff|52|56|PA|Mid-Atlantic|71|60|youthtowne
Grove City|GCC|da291c|ffffff|51|56|PA|Mid-Atlantic|81|70|youthtowne
Hiram|HIRM|003a70|ffffff|46|46|OH|Great Lakes|66|56|silvercreek
Saint Francis (Pa.)|SFPA|bd1f25|ffffff|46|51|PA|Mid-Atlantic|79|67|pennstate
Saint Vincent|SVC|1e5632|daac28|49|56|PA|Mid-Atlantic|77|63|youthtowne
Thiel|THIE|998643|0d204a|46|51|PA|Mid-Atlantic|67|55|youthtowne
Washington & Jefferson|WJ|000000|a4343a|49|57|PA|Mid-Atlantic|72|62|youthtowne
Waynesburg|WAYB|b95205|ffffff|42|53|PA|Mid-Atlantic|65|57|youthtowne
Westminster (Pa.)|WMPA|0c2340|ffffff|46|51|PA|Mid-Atlantic|68|59|youthtowne
@c2c|D3
Alverno|ALVO|010101|e4002b|0|50|WI|North|62|52|dannehl
Christopher Newport|CNU|0039a6|ffffff|51|55|VA|South|75|72|polegreen
Johnson & Wales (N.C.)|JWUC|153683|fcb913|49|50|NC|South|57|52|mcalpine
Mary Washington|UMW|14315a|ffffff|50|49|VA|South|70|67|polegreen
Regent|RGNT|002f6c|069948|45|47|VA|South|67|63|polegreen
Salisbury|SALI|8a0000|ffc420|54|58|MD|Mid-Atlantic|66|69|dreampark
UC Santa Cruz|UCSC|0f1640|e0a600|55|54|CA|West|74|79|stanfordgc
Warren Wilson|WWC|004976|ffffff|49|50|NC|South|60|50|milliken
@hcac|D3
Anderson (Ind.)|ANDI|fe5000|ffffff|41|44|IN|Great Lakes|67|58|blueriver
Berea|BRA|004b87|ffffff|37|45|KY|Great Lakes|80|62|khp
Bluffton|BLUF|512d6d|ffffff|41|43|OH|Great Lakes|68|53|cedarville
Earlham|EARL|861f41|ffffff|39|46|IN|Great Lakes|80|62|blueriver
Franklin|FRNK|ffd100|001e60|46|42|IN|Great Lakes|70|57|blueriver
Hanover|HANV|a6192e|ffffff|46|52|IN|Great Lakes|74|62|tomsawyer
Manchester|MANC|e0cc61|0a0203|49|54|IN|Great Lakes|64|54|blueriver
Mount St. Joseph|MSJ|003366|ffcc00|42|46|OH|Great Lakes|68|57|cedarville
Rose-Hulman|RHIT|741415|ffffff|54|50|IN|Great Lakes|76|68|lavern
Transylvania|TRAN|b20d35|ffffff|39|49|KY|Great Lakes|71|60|khp
@macfre|D3
Arcadia|ARCA|9d2235|ffffff|51|54|PA|Metro|67|61|belmont
DeSales|DESL|ba0c2f|002855|54|53|PA|Metro|74|66|lehigh
Delaware Valley|DVU|215732|ffffff|46|50|PA|Metro|61|58|belmont
FDU-Florham|FDUF|9d1536|ffffff|46|51|NJ|Metro|73|66|vcp
King's (Pa.)|KNGS|cc0033|ffcd00|48|50|PA|Mid-Atlantic|68|61|lehigh
Lebanon Valley|LVC|00305c|ffffff|56|57|PA|Mid-Atlantic|73|65|hershey
Marywood|MRYW|1a5632|f5a800|51|51|PA|Mid-Atlantic|75|64|lehigh
Misericordia|MISE|0168b3|fed105|50|59|PA|Mid-Atlantic|77|66|bucknell
Stevens Institute of Technology|STEV|a32638|ffffff|54|55|NJ|Metro|88|76|vcp
@miac|D3
Augsburg|AGSB|75263b|ffffff|46|45|MN|North|65|62|griak
Bethel (Minn.)|BETH|002f5f|fdc900|53|52|MN|North|74|66|griak
Concordia (Minn.)|CMOR|7d0042|ffcf46|50|52|MN|North|76|65|griak
Hamline|HMLN|95021e|ffffff|47|47|MN|North|63|59|griak
Macalester|MAC|01426a|d44420|55|54|MN|North|93|72|griak
Saint Benedict|CSBN|be0f34|ffffff|0|52|MN|North|81|68|griak
Saint John's (Minn.)|STJN|be0f34|ffffff|55|0|MN|North|70|62|griak
Saint Mary's (Minn.)|SMUM|c8102e|002855|49|46|MN|North|70|61|whitetail
St. Catherine|SCAT|491a6a|f7d465|0|48|MN|North|70|66|griak
St. Scholastica|CSS|2650a4|f4bd49|52|54|MN|North|71|64|whitetail
@cciw|D3
Augustana (Ill.)|AGSI|002f6c|ffd100|52|55|IL|Midwest|77|68|saukie
Carroll (Wis.)|CARR|e35205|0c2340|48|48|WI|North|75|66|dannehl
Carthage|CARH|d72316|ffffff|54|50|WI|North|70|66|dannehl
Elmhurst|ELMH|0c2340|00a3e0|52|58|IL|Midwest|71|66|stjames
Millikin|MLKN|113c61|ffffff|53|53|IL|Midwest|65|57|detweiller
North Park|NPU|0057a8|fcce0d|47|50|IL|Midwest|65|59|stjames
@nacc|D3
Aurora|AURO|003591|ffffff|47|55|IL|Midwest|67|66|stjames
Benedictine (Ill.)|BENU|ba0c2f|000000|48|47|IL|Midwest|56|57|stjames
Concordia (Wis.)|CUW|005596|faa634|50|50|WI|North|72|65|dannehl
Concordia Chicago|CUCH|800000|ffd700|48|48|IL|Midwest|60|56|stjames
Dominican (Ill.)|DOMI|002855|ffffff|48|43|IL|Midwest|67|64|stjames
Edgewood|EDGE|9d2235|ffffff|48|47|WI|North|70|59|zimmer
Illinois Tech|IIT|cc0000|ffffff|45|48|IL|Midwest|77|67|stjames
Lakeland|LAKE|0c233f|ffc62f|48|47|WI|North|56|52|dannehl
MSOE|MSOE|ba122b|ffffff|57|46|WI|North|72|64|dannehl
Marian (Wis.)|MRNW|003da5|ffffff|48|47|WI|North|62|54|zimmer
Rockford|RKFD|522e91|ffce51|46|49|IL|Midwest|59|53|stjames
St. Norbert|SNC|1a472b|edbd3d|53|51|WI|North|75|66|zimmer
Wisconsin Lutheran|WLC|006643|ffffff|51|47|WI|North|73|60|dannehl
@odac|D3
Averett|AVER|0c2340|ffb81c|47|46|VA|South|63|54|iveyredmon
Batten|BATT|003e69|15a7cc|48|53|VA|South|61|55|polegreen
Bridgewater (Va.)|BRDG|9d2235|ffffff|47|51|VA|South|63|58|panorama
Eastern Mennonite|EMEN|0057b7|ffffff|47|47|VA|South|67|57|panorama
Guilford|GUIL|862633|ffffff|39|47|NC|South|60|53|iveyredmon
Hampden-Sydney|HSC|9d183d|ffffff|46|0|VA|South|76|59|panorama
Hollins|HLNS|298bc8|ffffff|0|46|VA|South|77|59|salem
Lynchburg|LYNB|e4002b|ffffff|57|54|VA|South|73|60|salem
Randolph|RAND|fad000|000000|42|44|VA|South|65|55|salem
Roanoke|ROAN|ad1742|ffffff|53|50|VA|South|70|63|salem
Shenandoah|SHEN|98012d|ffffff|51|52|VA|South|70|64|oatlands
Sweet Briar|SBC|ee2b74|ffffff|0|43|VA|South|70|53|panorama
Washington and Lee|WLEE|003399|ffffff|60|56|VA|South|98|73|salem
@sciac|D3
Azusa Pacific|APU|990000|ffffff|49|49|CA|West|68|65|mtsac
Cal Lutheran|CLU|492d74|ffcc24|45|50|CA|West|74|66|pierce
Caltech|CALT|ff6c0c|ffffff|51|50|CA|West|97|67|mtsac
Chapman|CHAP|862633|ffffff|48|49|CA|West|81|77|mtsac
La Verne|ULV|003c29|be5d11|49|47|CA|West|69|65|pomona
Redlands|RDLD|7a2426|ffffff|51|51|CA|West|71|64|riverside
Whittier|WTTR|661c78|edb200|49|49|CA|West|67|56|mtsac
@newmac|D3
Babson|BABS|006644|ffffff|54|50|MA|Northeast|94|74|franklin
Clark|CLRK|cc0000|ffffff|48|47|MA|Northeast|83|68|franklin
Coast Guard|USCG|2554c7|f47f24|54|56|CT|Mideast|97|70|harkness
Emerson|EMRS|2e008b|ffc72c|45|49|MA|Northeast|82|72|franklin
MIT|MIT|a31f34|c2c0bf|60|59|MA|Northeast|97|78|franklin
Mount Holyoke|MHC|203861|7fbce5|0|47|MA|Mideast|86|70|wickham
Salve Regina|SALV|00447c|ffffff|44|52|RI|Mideast|77|67|harkness
Smith|SMTH|002d62|f1ab00|0|55|MA|Mideast|90|71|wickham
Springfield|SPRI|862633|ffffff|48|50|MA|Mideast|76|65|wickham
WPI|WPI|ac2b37|ffffff|55|52|MA|Northeast|86|78|franklin
Wellesley|WELL|0142a4|ffffff|0|54|MA|Northeast|94|73|franklin
Wheaton (Mass.)|WHMA|1374ba|ffffff|50|51|MA|Northeast|77|66|franklin
@oac|D3
Baldwin Wallace|BW|4e3629|f1c400|52|52|OH|Great Lakes|73|67|silvercreek
Capital|CAP|330072|ffffff|51|50|OH|Great Lakes|68|60|obetz
Heidelberg|HEID|fa4616|ffffff|49|48|OH|Great Lakes|69|59|kenyon
Marietta|MRTA|00205b|ffffff|39|49|OH|Great Lakes|70|59|kenyon
Mount Union|UMU|661c78|ffffff|52|53|OH|Great Lakes|71|64|silvercreek
Muskingum|MUSK|bf2037|ffffff|42|46|OH|Great Lakes|65|58|kenyon
Ohio Northern|ONU|ff6600|ffffff|53|54|OH|Great Lakes|75|67|cedarville
Otterbein|OTT|e21b23|ca9e5a|53|55|OH|Great Lakes|68|63|obetz
Wilmington (Ohio)|WLMO|024e43|7ab800|47|46|OH|Great Lakes|61|55|cedarville
@liberty|D3
Bard|BARD|010101|ffffff|47|49|NY|Mideast|77|66|bowdoin
Clarkson|CLKS|03522b|ffd204|50|46|NY|Mideast|75|67|stlawrence
Hobart|HOBA|472663|ff6418|50|0|NY|Niagara|77|65|genesee
Ithaca|ITH|003b71|ffbb00|50|50|NY|Niagara|75|70|genesee
RIT|RIT|f76902|ffffff|50|50|NY|Niagara|72|76|genesee
RPI|RPI|e2231b|ffffff|61|55|NY|Mideast|80|74|bowdoin
St. Lawrence|SLAW|af1e2d|ffffff|53|56|NY|Mideast|83|68|stlawrence
Union (N.Y.)|UNIO|822433|ffffff|51|53|NY|Mideast|85|69|bowdoin
Vassar|VASS|951829|ffffff|55|59|NY|Mideast|92|72|bowdoin
William Smith|WSMI|00593d|ffffff|0|50|NY|Niagara|77|65|genesee
@cunyac|D3
Baruch|BARU|00263e|8bb8e8|45|46|NY|Niagara|74|76|vcp
Brooklyn|BKLN|862041|f1be48|45|46|NY|Metro|64|68|vcp
City College of New York|CCNY|7d55c7|000000|45|46|NY|Niagara|62|68|vcp
Hunter|HUNR|2e008b|ffc72c|45|46|NY|Niagara|67|73|vcp
John Jay|JJAY|0d2c89|ffffff|45|46|NY|Niagara|64|69|vcp
Lehman|LEHM|1c377b|c9a93e|45|46|NY|Niagara|61|67|vcp
Medgar Evers|MEC|231f20|fdd044|45|47|NY|Metro|43|51|vcp
York (N.Y.)|YCNY|0d2c89|ffffff|45|46|NY|Metro|50|55|vcp
@nescac|D3
Bates|BATE|b30838|ffffff|56|55|ME|Northeast|93|70|hopkinton
Bowdoin|BOWD|000000|ffffff|54|56|ME|Northeast|97|72|hopkinton
Colby|COLB|002878|ffffff|57|54|ME|Northeast|93|71|hopkinton
Hamilton|HAM|002f86|d6ba8b|51|53|NY|Niagara|94|72|stlawrence
Trinity (Conn.)|TRNC|00305c|f7d117|53|54|CT|Mideast|88|70|wickham
Wesleyan (Conn.)|WESL|d72121|000000|56|58|CT|Mideast|93|74|wickham
@mwc|D3
Beloit|BELO|003865|f2a900|44|46|WI|North|80|63|zimmer
Cornell (Iowa)|CORI|523178|ffffff|54|58|IA|Midwest|69|59|ashton
Grinnell|GRIN|000000|da291c|56|58|IA|Midwest|92|69|ames
Illinois College|ILLC|003591|818a90|49|50|IL|Midwest|70|59|principia
Knox|KNOX|5b2b82|fce200|48|46|IL|Midwest|78|64|saukie
Lake Forest|LFC|c8102e|000000|50|52|IL|Midwest|79|66|dannehl
Lawrence|LAWR|003d6a|ffffff|54|51|WI|North|82|67|zimmer
Monmouth (Ill.)|MONI|a40c34|ffffff|49|50|IL|Midwest|67|56|saukie
Ripon|RIP|c31d36|ffffff|52|54|WI|North|70|56|zimmer
@saa|D3
Berry|BRRY|00205b|ffffff|53|51|GA|South|76|66|johnhunt
Centre|CNTR|000000|ffcc00|49|53|KY|Great Lakes|83|66|khp
Maryville (Tenn.)|MVTN|640a28|ff6600|46|47|TN|South|65|54|milliken
Millsaps|MLSP|330066|ffffff|44|49|MS|South|74|54|choctaw
Oglethorpe|OGLE|000000|ffdd00|43|49|GA|South|65|59|johnhunt
Rhodes|RHOD|c4022b|ffffff|52|54|TN|South|84|69|shelby
Sewanee|SEWA|582c83|ceb888|50|48|TN|South|83|67|johnhunt
Southwestern (Texas)|STHW|000000|ffcc33|42|45|TX|West|82|65|cottonwood
Trinity (Texas)|TRNT|723130|ffffff|52|56|TX|West|87|70|watts
@umac|D3
Bethany Lutheran|BLC|a6192e|ffffff|46|43|MN|North|74|55|carleton
Crown (Minn.)|CRWN|3c1053|ffffff|46|45|MN|North|70|52|griak
Martin Luther|MLC|000000|c8102e|48|49|MN|North|78|62|carleton
Minnesota Morris|UMMO|8c1919|e19b14|44|41|MN|North|69|58|griak
North Central (Minn.)|NCUM|002857|b4a169|46|45|MN|North|67|57|griak
Northwestern-St. Paul|UNWS|331e54|ecac00|46|45|MN|North|75|66|griak
Wisconsin-Superior|UWS|000000|ffd046|51|45|WI|North|57|56|whitetail
@sliac|D3
Blackburn|BLKB|f33452|ffffff|44|47|IL|Midwest|64|49|principia
Eureka|EUR|862633|ac8400|41|47|IL|Midwest|56|47|detweiller
Greenville|GREN|e35205|ffffff|48|52|IL|Midwest|63|56|principia
Lyon|LYON|001e51|ffffff|41|48|AR|Midwest|64|51|shelby
MUW|MUW|174074|75b2dd|44|47|MS|South|63|59|johnhunt
Principia|PRNC|b5985a|102b52|50|47|IL|Midwest|78|57|principia
Spalding|SPAL|2b338c|ffd103|41|47|KY|Great Lakes|59|51|tomsawyer
Webster|WBST|0047bb|ffbf3f|51|45|MO|Midwest|66|62|principia
Westminster (Mo.)|WMMO|002f56|6eb1df|44|47|MO|Midwest|67|55|ganscreek
@uaa|D3
Brandeis|BRAN|002855|ffffff|52|57|MA|Northeast|84|72|franklin
Carnegie Mellon|CARM|990000|ffffff|57|62|PA|Mid-Atlantic|94|80|youthtowne
NYU|NYU|57068c|ffffff|58|61|NY|Niagara|89|85|vcp
Rochester|ROCH|001e5f|ffd82b|48|50|NY|Niagara|85|76|genesee
@usasouth|D3
Brevard|BREV|003b75|ffffff|46|43|NC|South|63|50|milliken
Greensboro|GRBO|007a53|ffffff|46|46|NC|South|61|50|iveyredmon
Mary Baldwin|MBAL|ffc525|53585b|42|44|VA|South|57|51|panorama
Meredith|MERE|6d1a34|ffffff|0|51|NC|South|77|64|wakemed
Methodist|METH|034d36|fabf16|46|40|NC|South|57|53|wakemed
North Carolina Wesleyan|NCWU|003c69|d8a901|46|46|NC|South|60|55|wakemed
Pfeiffer|PFE|ffc627|000000|56|49|NC|South|61|53|wingate
Southern Virginia|SVU|9e1b32|ffffff|46|55|VA|South|56|52|salem
William Peace|PEAC|006944|ffffff|46|46|NC|South|62|53|wakemed
@mascac|D3
Bridgewater State|BRSU|a6192e|ffffff|52|47|MA|Northeast|60|67|franklin
Fitchburg State|FITC|00563f|e9af2f|50|47|MA|Northeast|63|62|franklin
Framingham State|FRAM|ebab00|000000|46|46|MA|Northeast|59|59|franklin
MCLA|MCLA|25408f|a3b86a|0|47|MA|Mideast|61|53|wickham
Mass Maritime|MMA|002066|ffd527|46|47|MA|Northeast|74|65|franklin
Westfield State|WSFD|00247d|8e774d|49|53|MA|Mideast|61|62|wickham
Worcester State|WOR|003896|f0e07d|44|48|MA|Northeast|64|65|franklin
@centennial|D3
Bryn Mawr|BMC|fedb00|010101|0|54|PA|Metro|89|67|youthtowne
Franklin & Marshall|FM|0035ad|73cfff|49|59|PA|Mid-Atlantic|86|67|hershey
Gettysburg|GBRG|e87722|002f6c|51|57|PA|Mid-Atlantic|84|68|bigspring
McDaniel|MCD|00674d|f6d016|45|52|MD|Mid-Atlantic|66|60|oatlands
Muhlenberg|MUHL|a41d36|ffffff|48|52|PA|Metro|83|69|lehigh
Swarthmore|SWAT|9d2235|ffffff|58|63|PA|Metro|96|71|dreampark
Ursinus|URS|98012e|fcb034|51|51|PA|Metro|75|65|belmont
@arc|D3
Buena Vista|BVU|0c2340|ffcd00|51|51|IA|Midwest|68|60|ames
Central (Iowa)|CNTI|e4002b|ffffff|57|60|IA|Midwest|68|59|ames
Coe|COE|93282c|cba052|49|50|IA|Midwest|71|59|ashton
Dubuque|DUBQ|002d72|ffffff|54|53|IA|Midwest|59|56|saukie
Nebraska Wesleyan|NWU|aa985d|ffffff|55|55|NE|Midwest|69|61|rimrock
Simpson (Iowa)|SIMP|931a29|efb402|56|54|IA|Midwest|70|61|ames
@unitedeast|D3
Cairn|CARN|6f263d|ffffff|40|48|PA|Metro|65|55|westwindsor
Cedar Crest|CEDR|ffc72c|010101|0|46|PA|Metro|69|58|lehigh
Gallaudet|GALL|e8d4a2|002a5c|43|47|DC|South|68|54|oatlands
Keystone|KEYS|001680|f79239|44|47|PA|Mid-Atlantic|56|50|lehigh
Lancaster Bible|LBC|c51230|ffffff|45|50|PA|Mid-Atlantic|77|64|hershey
Notre Dame (Md.)|NDMU|003768|64c295|44|47|MD|Mid-Atlantic|60|51|oatlands
Penn College|PCT|bed330|000000|43|46|PA|Mid-Atlantic|62|63|bucknell
Penn State Abington|PSAB|bed330|000000|47|42|PA|Metro|43|52|belmont
Penn State Berks|PSBK|bed330|000000|47|49|PA|Mid-Atlantic|48|52|lehigh
Penn State Brandywine|PSBW|bed330|000000|44|47|PA|Metro|43|46|dreampark
Penn State Harrisburg|PSHB|bed330|000000|42|50|PA|Mid-Atlantic|45|55|hershey
St. Mary's (Md.)|SMCM|00205c|fec10d|46|51|MD|Mid-Atlantic|73|63|polegreen
@amcc|D3
Carlow|CARW|3c1053|f1c400|44|47|PA|Mid-Atlantic|73|63|youthtowne
Hilbert|HILB|0071ce|ffc629|44|47|NY|Niagara|62|55|fredonia
La Roche|LRU|ee2e24|ffffff|44|47|PA|Mid-Atlantic|62|52|youthtowne
Mount Aloysius|MTAL|192c70|ffffff|44|47|PA|Mid-Atlantic|65|57|pennstate
Penn State Altoona|PSAL|001e44|ffffff|42|48|PA|Mid-Atlantic|40|48|pennstate
Penn State Behrend|PSBD|001e44|ffffff|0|47|PA|Niagara|58|61|fredonia
Pittsburgh-Greensburg|UPG|003594|ffb81c|44|47|PA|Mid-Atlantic|58|55|youthtowne
@landmark|D3
Catholic|CUA|990000|ffffff|51|57|DC|South|76|70|oatlands
Drew|DREW|0c2340|ffffff|49|54|NJ|Metro|77|64|vcp
Elizabethtown|ETWN|004c97|ffffff|53|56|PA|Mid-Atlantic|81|69|hershey
Goucher|GOUC|003da5|ffd100|45|51|MD|Mid-Atlantic|67|57|oatlands
Juniata|JUN|1b365d|a89968|47|51|PA|Mid-Atlantic|74|63|pennstate
Lycoming|LYCO|00305c|e6b012|38|47|PA|Mid-Atlantic|69|58|bucknell
Moravian|MORV|00267a|ffffff|57|59|PA|Metro|80|67|lehigh
Scranton|SCRN|4a245e|ffffff|51|56|PA|Mid-Atlantic|80|73|lehigh
Susquehanna|SUSQ|651c32|ff6a14|51|53|PA|Mid-Atlantic|79|69|bucknell
Wilkes|WILK|002855|ffcd00|46|43|PA|Mid-Atlantic|66|62|lehigh
@scac|D3
Centenary (La.)|CTLA|800000|ffffff|47|48|LA|South|74|57|choctaw
Colorado College|CC|000000|efab1e|56|56|CO|West|91|70|monu|1
Concordia (Texas)|CTX|4a1f78|f2ae22|42|42|TX|West|58|54|watts
Dallas|UD|003a70|ffffff|47|48|TX|West|76|62|cottonwood
Hendrix|HNDX|010101|e87722|47|48|AR|Midwest|79|63|agripark
LeTourneau|LETU|001e69|f8b435|49|48|TX|West|75|61|cottonwood
Ozarks (Ark.)|OZRK|9c9a9b|582d70|54|53|AR|Midwest|65|53|agripark
St. Thomas (Texas)|USTX|ff0000|f2bf49|50|47|TX|West|70|67|watts
Texas Lutheran|TLU|000000|eaab00|45|48|TX|West|62|58|watts
@atleast|D3
Centenary (N.J.)|CTNJ|051c2c|ffffff|44|47|NJ|Metro|73|60|lehigh
Gwynedd Mercy|GMER|bf0d3e|ffb81c|44|47|PA|Metro|67|58|belmont
Immaculata|IMM|062562|68b2e3|44|51|PA|Metro|70|61|dreampark
Marymount|MMNT|10069f|ffffff|44|48|VA|South|64|60|oatlands
Pratt|PRAT|ffce2e|000000|44|49|NY|Niagara|76|71|vcp
Saint Elizabeth|SELZ|1d2858|ffffff|44|47|NJ|Metro|65|52|vcp
@gnacne|D3
Colby-Sawyer|CSAW|0085ca|ffffff|39|49|NH|Northeast|68|56|hopkinton
Dean|DEAN|862633|ffffff|44|45|MA|Northeast|66|57|franklin
Elms|ELMS|154734|89764b|44|45|MA|Mideast|71|59|wickham
Emmanuel (Mass.)|EMMA|0047bb|ffcd00|43|47|MA|Northeast|71|63|franklin
Lasell|LASL|13294b|69b3e7|44|45|MA|Northeast|71|61|franklin
Mitchell|MTCH|000000|e91b2d|44|45|CT|Mideast|61|49|harkness
New England College|NEC|000f30|ffffff|44|44|NH|Northeast|55|51|hopkinton
Norwich|NRWH|87212e|907c4b|48|48|VT|Mideast|69|64|hopkinton
Regis (Mass.)|REGC|b6121d|eca600|44|45|MA|Northeast|77|62|franklin
Rivier|RIV|004c97|ffffff|44|45|NH|Northeast|66|58|hopkinton
Saint Joseph (Conn.)|USJ|002d62|ffd200|44|45|CT|Northeast|71|58|wickham
Saint Joseph's (Maine)|SJME|005ccb|ffffff|44|45|ME|Northeast|67|57|hopkinton
Simmons|SIMM|0a416a|f5d03a|0|40|MA|Northeast|80|67|franklin
@cne|D3
Curry|CURR|462c8d|ffffff|44|49|MA|Northeast|62|58|franklin
Endicott|ENDI|00325b|007c5a|47|53|MA|Northeast|77|69|franklin
Gordon|GORD|003882|00ffff|50|49|MA|Northeast|77|64|franklin
Hartford|HART|da1a32|ffffff|51|49|CT|Northeast|63|65|wickham
Johnson & Wales|JWU|004680|eaaa00|0|49|RI|Mideast|60|62|franklin
New England|UNE|003882|ffffff|47|51|ME|Northeast|68|64|hopkinton
Nichols|NCHO|000000|007a5f|46|49|MA|Northeast|66|57|wickham
Roger Williams|RWIL|003d6e|e0ad12|51|51|RI|Mideast|70|68|franklin
Suffolk|SUFF|142f53|c6a141|49|56|MA|Northeast|66|66|franklin
Wentworth|WIT|cf142b|f7d417|53|45|MA|Northeast|67|67|franklin
Western New England|WNE|003082|e6b012|47|51|MA|Mideast|70|65|wickham
@ncac|D3
DePauw|DPAU|111c24|ffcf01|50|55|IN|Great Lakes|82|68|lavern
Denison|DENI|a6192e|ffffff|51|53|OH|Great Lakes|86|68|kenyon
John Carroll|JCU|28334a|b9975b|54|58|OH|Great Lakes|76|68|silvercreek
Kenyon|KEN|4b2e84|ffffff|50|52|OH|Great Lakes|90|70|kenyon
Oberlin|OBER|c41e3a|ffc40c|49|51|OH|Great Lakes|86|71|silvercreek
Ohio Wesleyan|OWU|c51230|ffffff|45|57|OH|Great Lakes|74|62|obetz
Wabash|WAB|ec1c2c|fdc9a1|47|0|IN|Great Lakes|79|62|lavern
Wittenberg|WITT|c51f35|ffffff|48|50|OH|Great Lakes|71|60|cedarville
Wooster|WOO|000000|f7be15|46|48|OH|Great Lakes|77|65|silvercreek
@amsw|D3
East Texas Baptist|ETBU|081f2c|ecbc00|44|48|TX|West|63|55|watts
Hardin-Simmons|HSUT|581483|ad841f|44|44|TX|West|58|55|lubbock
Mary Hardin-Baylor|UMHB|4f1f91|ffc726|44|45|TX|West|58|60|cottonwood
McMurry|MCM|6f1830|ffffff|44|48|TX|West|62|53|lubbock
Schreiner|SCHR|581515|ffffff|44|40|TX|West|60|54|cottonwood
@littleeast|D3
Eastern Connecticut State|ECSC|0c2340|ffffff|52|49|CT|Mideast|63|63|wickham
Keene State|KSC|c60c30|ffffff|53|52|NH|Northeast|64|63|hopkinton
Plymouth State|PLYM|135841|ffffff|51|53|NH|Northeast|62|62|hopkinton
Rhode Island College|RIC|910027|c39909|48|48|RI|Mideast|56|62|franklin
Southern Maine|USMA|1e3b78|ffcc00|51|50|ME|Northeast|57|60|hopkinton
UMass Boston|UMB|005a8b|a0cfeb|48|48|MA|Northeast|59|69|franklin
UMass Dartmouth|UMSD|003764|fec24d|52|52|MA|Northeast|59|64|franklin
Vermont State-Castleton|VTCS|00563b|ffffff|45|45|VT|Mideast|56|59|hopkinton
Western Connecticut|WCSU|002856|ff4d00|47|48|CT|Mideast|61|62|bowdoin
@skyline|D3
Farmingdale State|FARM|004c45|ffffff|47|47|NY|Metro|61|67|bethpage
Manhattanville|MVLL|a60438|ffffff|47|47|NY|Niagara|67|60|vcp
Merchant Marine|USMM|093a88|ffffff|53|47|NY|Metro|86|64|vcp
Mount Saint Mary (N.Y.)|MSMC|0067b1|ffffff|47|47|NY|Mideast|65|58|bowdoin
Mount Saint Vincent|UMSV|c5b358|007e95|47|47|NY|Metro|62|61|vcp
Purchase|PURC|877050|ffffff|47|47|NY|Niagara|69|65|vcp
SUNY Maritime|SMAR|0f2752|ffffff|47|47|NY|Niagara|66|58|vcp
SUNY Old Westbury|OWES|00693e|fffff0|47|47|NY|Metro|56|60|liu
Sarah Lawrence|SLC|3d6229|6e9a43|47|47|NY|Niagara|74|63|vcp
St. Joseph's (Brooklyn)|SJBK|0077d4|ffffff|47|47|NY|Metro|73|67|vcp
St. Joseph's (Long Island)|SJLI|03205b|f9b826|50|49|NY|Metro|73|67|sunkenmeadow
Yeshiva|YU|325a89|85878a|47|47|NY|Niagara|86|73|vcp
@nwc|D3
George Fox|GFU|081e3f|bc9c16|55|55|OR|West|71|67|glendoveer
Lewis & Clark|LC|e66b3f|ffffff|53|47|OR|West|76|67|glendoveer
Linfield|LINF|470a68|d50032|46|45|OR|West|69|62|ashcreek
Pacific (Ore.)|PACU|b51217|ffffff|47|47|OR|West|74|65|glendoveer
Pacific Lutheran|PLU|000000|fbba37|47|46|WA|West|70|65|chamberscreek
Puget Sound|UPS|660000|ffffff|51|52|WA|West|75|64|chamberscreek
Whitman|WHIT|001f5b|ffc627|50|48|WA|West|83|65|colfax
Whitworth|WTWR|c22033|ffffff|54|53|WA|West|71|64|spokane
Willamette|WLMT|98002e|b39d6e|50|51|OR|West|75|65|ashcreek
@nac|D3
Husson|HUSS|004c45|a89968|45|45|ME|Northeast|68|64|hopkinton
Lesley|LESL|8c92ac|ffffff|41|45|MA|Northeast|57|53|franklin
Maine Maritime|MMAC|003da5|fdda25|48|45|ME|Northeast|72|57|hopkinton
Maine-Farmington|UMF|782f40|ffffff|49|48|ME|Northeast|61|56|hopkinton
Maine-Presque Isle|UMPI|0032a0|ffc72c|45|45|ME|Northeast|53|55|hopkinton
Thomas (Maine)|THOM|b52c1f|ffffff|48|42|ME|Northeast|67|56|hopkinton
Vermont State-Lyndon|VTLY|046a38|002855|40|45|VT|Mideast|56|59|hopkinton
@njac|D3
Kean|KEAN|003057|ffffff|49|49|NJ|Metro|59|67|holmdel
Montclair State|MCLR|d1190d|ffffff|0|53|NJ|Metro|67|76|vcp
Ramapo|RAMA|87212e|ffffff|50|56|NJ|Metro|72|70|vcp
Rowan|ROWN|57150b|ffcc00|55|58|NJ|Metro|70|76|dreampark
Rutgers-Camden|RUTC|cf102d|ffffff|48|51|NJ|Metro|69|66|belmont
Rutgers-Newark|RUTN|cf102d|ffffff|42|51|NJ|Metro|70|71|vcp
SUNY New Paltz|NPLZ|00205b|0072ce|50|48|NY|Mideast|74|71|bowdoin
Stockton|STOC|000000|80bcec|53|57|NJ|Metro|69|72|belmont
TCNJ|TCNJ|154a7c|fcbc15|61|60|NJ|Metro|83|77|westwindsor
@ind-D3|D3
Maranatha Baptist|MBU|041e41|f0c415|45|46|WI|North|75|57|zimmer
@wiac|D3
Wisconsin-Platteville|UWPL|ff5800|0047ba|55|48|WI|North|64|67|zimmer
Wisconsin-River Falls|UWRF|c80f2e|ffffff|56|54|WI|North|65|66|griak
Wisconsin-Stevens Point|UWSP|59178a|fcc917|61|57|WI|North|60|67|zimmer
Wisconsin-Stout|UWST|012169|ffffff|57|52|WI|North|61|65|whitetail
Wisconsin-Whitewater|UWW|502d7f|ffffff|59|55|WI|North|62|69|zimmer
@ssac|NAIA
Abraham Baldwin|ABAC|006400|ffc72c|51|50|GA||56|58|apalachee
Blue Mountain|BMCU|0c1137|4a8ac9|50|50|MS||59|49|shelby
Brewton-Parker|BPU|f78f1e|012d6b|51|50|GA||46|45|apalachee
Dalton State|DLTN|00263a|ffffff|0|50|GA||50|56|johnhunt
Faulkner|FAUL|0032a0|ffffff|48|50|AL||56|53|johnhunt
Life|LIFE|164732|97c93c|51|50|GA||58|52|johnhunt
Loyola (La.)|LOLA|660000|f4aa00|54|50|LA||66|65|choctaw
Mobile|MOBI|a32136|ffffff|52|52|AL||67|59|choctaw
Thomas (Ga.)|THGA|006938|000000|51|50|GA||56|47|apalachee
UT Southern|UTS|54565a|ff8300|56|50|TN||52|48|johnhunt
William Carey|WCRY|d01144|ffffff|53|52|MS||69|61|choctaw
Xavier (La.)|XULA|ffc530|000000|51|50|LA||66|62|choctaw
@whac|NAIA
Aquinas|AQ|76232f|ffffff|54|54|MI||66|58|calvin
Cleary|CLRY|9d2235|0c2340|52|51|MI||76|60|forestakers
Cornerstone|CORN|13294b|d9c89d|54|57|MI||70|61|calvin
Defiance|DEFI|7300e6|ffd200|52|51|OH||61|46|mis
Indiana Tech|INTC|fa4616|000000|52|51|IN||61|55|mis
Lawrence Tech|LTU|005fb8|ffffff|52|51|MI||72|61|mis
Madonna|MADO|003893|fcd116|56|51|MI||67|59|mis
Michigan-Dearborn|UMDB|fad224|001449|52|51|MI||70|68|mis
Rochester Christian|ROCC|ce202f|ffffff|52|51|MI||57|52|forestakers
@gsac|NAIA
Arizona Christian|ARZC|da291c|f1b434|55|51|AZ||55|50|toka
Embry-Riddle (Ariz.)|ERAZ|003594|ffc521|55|56|AZ||73|68|toka|1
Hope International|HIU|001489|ffffff|54|51|CA||72|52|mtsac
La Sierra|LASI|004363|f5c400|48|51|CA||63|57|riverside
Ottawa (Ariz.)|OUAZ|000000|ffbe29|51|51|AZ||49|45|toka
Park Gilbert|PRKG|9d2235|f5a81c|50|0|AZ||61|54|toka
Soka|SOKA|10147f|ffc72a|53|51|CA||92|64|mtsac
The Master's|TMAS|0d223f|daaa00|59|56|CA||67|61|pierce
@sun|NAIA
Ave Maria|AMU|0a2240|00833e|53|50|FL||70|57|abbey
Keiser|KEIS|0d295e|006db3|51|50|FL||61|73|abbey
SCAD|SCAD|fdd100|000000|56|54|GA||70|77|bostick
Southeastern|SEFL|000000|e31b23|55|52|FL||60|61|abbey
St. Thomas (Fla.)|STU|862633|ffffff|51|50|FL||47|52|abbey
Warner|WARN|002b5c|e9aa1c|51|50|FL||58|47|abbey
Webber|WEBB|234f33|ae831f|51|50|FL||54|47|abbey
@heart|NAIA
Baker|BAKR|1e2d50|f4761d|51|52|KS||65|58|rimrock
Benedictine (Kan.)|BENK|231f20|b30838|53|54|KS||69|65|rimrock
Central Methodist|CMET|006341|ffffff|51|50|MO||66|55|ganscreek
Clarke|CLKE|0c2340|ffcd00|51|50|IA||66|54|saukie
Culver-Stockton|CSC|003594|ffffff|51|50|MO||59|53|ganscreek
Graceland|GRLD|00275c|ffcb0b|51|50|IA||60|52|ames
Grand View|GVIE|ba0c2f|ffffff|51|50|IA||60|57|ames
MidAmerica Nazarene|MNU|071d49|bf0d3e|51|50|KS||59|52|rimrock
Missouri Baptist|MOBU|002144|ffffff|51|52|MO||64|57|principia
Missouri Valley|MVC|501e54|f56600|50|50|MO||50|48|ganscreek
Mount Mercy|MMER|003768|ffdd00|53|53|IA||64|56|ashton
Park|PARK|a90553|f5a81c|56|50|MO||54|58|rimrock
Peru State|PERU|0d4d92|ffffff|51|50|NE||57|51|rimrock
St. Ambrose|SAMB|002d72|ffffff|51|50|IA||74|65|saukie
William Penn|WPNN|002d72|ffffff|51|50|IA||60|52|ashton
William Woods|WWDS|124734|ffffff|53|50|MO||63|55|ganscreek
@frontier|NAIA
Bellevue|BELU|523178|daaa00|52|52|NE||48|60|ames
Bismarck State|BSC|5070b6|ffffff|52|51|ND||59|59|yankton
Carroll (Mont.)|CARO|330072|ceb888|55|54|MT||75|62|amend
Dakota State|DKST|004165|00a9e0|53|51|SD||61|59|yankton
Dickinson State|DCKS|002d72|ffffff|52|51|ND||63|52|amend
Montana State-Northern|MSUN|5070b6|ffffff|52|51|MT||59|50|amend
Montana Tech|MTEC|5070b6|ffffff|54|53|MT||68|61|amend|1
Montana-Western|UMWE|5070b6|ffffff|52|51|MT||58|55|amend|1
Providence (Mont.)|PRVM|5070b6|ffffff|52|51|MT||56|44|amend
Rocky Mountain|RMC|005a2d|af9b0a|55|53|MT||62|52|amend
Valley City State|VCSU|810027|ffffff|52|51|ND||61|55|yankton
@kcac|NAIA
Bethany (Kan.)|BTNY|0035ad|ffd100|51|51|KS||57|45|rimrock
Bethel (Kan.)|BETK|8a2432|ffffff|54|51|KS||63|52|rimrock
Evangel|EVNG|75243d|ffffff|55|54|MO||70|60|rutledge
Friends|FRND|ab0635|ffffff|54|53|KS||67|55|osu
Kansas Wesleyan|KWU|5a2a82|fec524|54|54|KS||60|52|rimrock
McPherson|MCPH|cc0000|ffffff|51|48|KS||60|52|rimrock
Oklahoma Wesleyan|OKWU|002244|fdb913|49|52|OK||63|51|osu
Ottawa|OTTK|000000|ffbe29|48|49|KS||50|46|rimrock
Saint Mary (Kan.)|USMK|0c2340|ffd100|56|54|KS||61|54|rimrock
Southwestern (Kan.)|SWCK|8031a7|ffffff|49|45|KS||58|51|osu
Sterling|STRL|00275d|a9233e|53|50|KS||62|48|osu
Tabor|TABR|002d72|ffcd00|51|53|KS||56|45|rimrock
York (Neb.)|YORK|005eb8|ffffff|49|47|NE||66|49|rimrock
@crossroads|NAIA
Bethel (Ind.)|BETI|17489a|ffffff|54|53|IN||67|59|calvin
Goshen|GOSH|582c83|ffffff|55|53|IN||69|57|mis
Grace|GRCE|a6101b|ffffff|57|56|IN||68|61|mis
Marian (Ind.)|MARI|031e51|fdb813|56|55|IN||69|65|blueriver
Mount Vernon Nazarene|MVNU|002855|046938|54|53|OH||70|61|kenyon
Saint Francis (Ind.)|SFIN|084ca4|ffffff|54|53|IN||64|60|mis
Spring Arbor|SPAR|001641|ffdd00|54|54|MI||74|59|mis
@midsouth|NAIA
Bethel (Tenn.)|BETT|005daa|ffffff|55|48|TN||53|50|osage
Cumberland|CUMB|98002e|ffffff|54|54|TN||61|57|johnhunt
Freed-Hardeman|FHU|6f2c3f|ffcd00|47|51|TN||79|64|shelby
Georgetown (Ky.)|GTKY|000000|ff6600|50|53|KY||61|56|khp
@appalachian|NAIA
Brenau|BREN|010101|ebbc4e|0|53|GA||53|50|milliken
Bryan|BRYN|990000|fdba00|52|51|TN||67|55|johnhunt
Columbia (S.C.)|CCSC|5b2c83|ffffff|52|51|SC||56|54|wingate
Columbia International|CIU|002b5c|fdd14f|52|51|SC||62|54|wingate
Milligan|MLGN|ff6a13|ffffff|58|58|TN||72|58|milliken
Montreat|MONR|0a2240|aa9767|54|53|NC||61|51|milliken
Pikeville|PIKE|ff4713|ffffff|52|51|KY||59|53|khp
Reinhardt|REIN|003468|f0b310|52|51|GA||59|51|johnhunt
Spartanburg Methodist|SPMC|074a8c|ffffff|52|51|SC||60|54|milliken
Tennessee Wesleyan|TNWU|0a2c86|ffffff|52|51|TN||65|54|johnhunt
Truett McConnell|TMCU|002a46|fec541|52|51|GA||68|56|milliken
Union (Ky.)|UNKY|f16422|ffffff|52|51|KY||60|50|khp
@riverstates|NAIA
Brescia|BRES|004c97|daaa00|51|46|KY||70|51|angelmounds
IU Columbus|IUC|980000|eceaea|51|49|IN||61|54|blueriver
IU East|IUE|0078c1|ffffff|54|53|IN||58|57|blueriver
IU Kokomo|IUK|0078c1|ffffff|54|52|IN||59|58|blueriver
Kentucky Christian|KCU|eb1927|ffffff|51|50|KY||53|42|khp
Midway|MWAY|0055a5|ffd24f|51|50|KY||58|55|khp
Rio Grande|RIO|b80000|ffffff|54|54|OH||59|54|obetz
Saint Mary-of-the-Woods|SMWC|0078c1|ffffff|51|51|IN||64|54|lavern
WVU Tech|WVIT|0078c1|ffffff|51|50|WV||57|48|salem
@gpac|NAIA
Briar Cliff|BRCL|00205b|f2a900|47|47|IA||63|51|yankton
Dakota Wesleyan|DWU|004c97|ffffff|47|47|SD||68|54|yankton
Hastings|HAST|9d2235|ffffff|50|51|NE||67|56|rimrock
Midland|MIDL|0c2340|e87722|52|50|NE||62|54|yankton
Morningside|MSID|7c2629|ffffff|50|53|IA||66|57|yankton
Mount Marty|MMU|091f40|fdb71a|51|48|SD||77|57|yankton
Northwestern (Iowa)|NWIA|a80000|ffffff|53|53|IA||73|62|yankton
Saint Mary (Neb.)|CSMN|093254|f6cf3c|0|53|NE||75|54|ames
Waldorf|WALD|471f6e|b79257|47|50|IA||59|56|wartburg
@ccc|NAIA
Bushnell|BUSH|041e42|ffcd00|48|51|OR||71|54|ashcreek
Corban|CORB|041e42|f2a900|55|53|OR||69|57|ashcreek
Eastern Oregon|EOU|002855|b3a369|55|55|OR||53|56|colfax
Evergreen State|EVER|046a38|ffffff|52|53|WA||53|55|chamberscreek
Lewis-Clark State|LCSC|003865|e10000|54|55|ID||55|56|colfax
Northwest (Wash.)|NWUW|004677|fdbe50|53|52|WA||74|59|chamberscreek
Trinity Western|TWES|002856|bd9b60|58|53|BC||61|54|chamberscreek
Walla Walla|WALL|3f4727|c36d15|51|49|WA||69|59|colfax
Warner Pacific|WPU|73b5e0|ffffff|52|48|OR||65|49|glendoveer
@amidwest|NAIA
Central Baptist|CBC|003da5|ffffff|50|49|AR||62|48|agripark
Columbia (Mo.)|CCMO|002855|c7c8ca|53|52|MO||62|64|ganscreek
Cottey|COTT|3a5dae|fbdb65|0|52|MO||72|50|rutledge
Crowley's Ridge|CRC|115740|ffffff|49|49|AR||67|45|shelby
Hannibal-LaGrange|HLGU|b51219|002b58|51|49|MO||70|52|ganscreek
UHSP|UHSP|4e2a84|fcb714|53|46|MO||68|52|principia
Williams Baptist|WLBU|0a4fa2|ffffff|47|50|AR||56|47|shelby
@sooner|NAIA
Central Christian (Kan.)|CCCK|cc0000|ffffff|51|50|KS||58|43|rimrock
College of the Ozarks|COFO|710a2c|ffffff|51|55|MO||79|60|agripark
John Brown|JBU|144c84|f9ca24|51|53|AR||79|66|agripark
Mid-America Christian|MACU|ac1f2d|ffffff|55|50|OK||50|52|osu
Nelson|NELS|592c82|f9a51b|51|50|TX||54|53|cottonwood
Oklahoma City|OKCU|004b87|ffffff|54|55|OK||67|59|osu
Oklahoma Panhandle State|OPSU|001f5b|cf0a2c|51|50|OK||45|43|walkingstick
Science & Arts|USAO|cc0000|ffffff|51|50|OK||61|52|osu
Texas Wesleyan|TXWU|002460|fed000|51|50|TX||57|54|cottonwood
Wayland Baptist|WBU|cc0000|ffffff|51|50|TX||48|48|lubbock
@continental|NAIA
Champion Christian|CHMP|004990|ffffff|51|0|AR||52|40|agripark
Florida College|FLCO|c8102e|ffffff|51|49|FL||72|56|abbey
Florida National|FNU|9d2235|ffffff|51|49|FL||57|56|abbey
Haskell|HASK|470a68|ffb81c|55|52|KS||49|47|rimrock
Hesston|HESS|004990|ffffff|51|49|KS||77|56|rimrock
Washington Adventist|WASU|183657|ee6623|51|0|MD||65|48|oatlands
@hbcuac|NAIA
Dillard|DILL|000000|ffffff|50|52|LA||69|55|choctaw
Fisk|FISK|002d72|f0b323|50|50|TN||63|51|johnhunt
Jarvis Christian|JARV|f8cc4a|0631a2|50|50|TX||50|43|cottonwood
Philander Smith|PHIL|1f5b41|cfb62b|50|50|AR||57|49|shelby
Rust|RUST|0696d6|181d50|50|50|MS||46|40|choctaw
Stillman|STIL|16304b|c5b358|50|50|AL||56|47|johnhunt
Talladega|TALL|000000|ffffff|50|52|AL||60|51|johnhunt
Tougaloo|TOUG|002a85|ffffff|50|52|MS||72|55|choctaw
Virgin Islands|UVI|000000|ffffff|50|50|VI||45|49|abbey
Voorhees|VOOR|006ea7|ffffff|50|50|SC||51|42|milliken
Wilberforce|WILB|156734|eecb14|50|50|OH||44|40|cedarville
Wiley|WILE|5c3a8c|ffffff|52|50|TX||59|50|watts
@chicagoland|NAIA
Governors State|GOVS|010101|e57200|51|52|IL||50|50|stjames
IU Northwest|IUNW|7593ab|ffffff|51|51|IN||55|55|stjames
Judson|JUDS|172751|a4832e|51|51|IL||59|47|stjames
Mount Mary|MMRY|00467e|897840|0|51|WI||69|54|dannehl
Olivet Nazarene|ONAZ|48206e|fdb913|54|54|IL||71|63|stjames
Saint Xavier|SXU|b20838|ffffff|51|51|IL||64|63|stjames
St. Francis (Ill.)|STFR|503412|ffd400|54|57|IL||73|61|stjames
Viterbo|VITE|9c1f2e|ffffff|51|51|WI||72|61|whitetail
@redriver|NAIA
North American|NAMU|002d74|ffffff|0|49|TX||60|49|watts
Our Lady of the Lake|OLLU|0056b9|ffffff|53|52|TX||61|53|watts
Southwest (N.M.)|USW|d42027|032740|50|49|NM||48|40|lubbock
Texas A&M-Victoria|TAMV|da291c|ffffff|50|0|TX||44|51|watts
UNT Dallas|UNTD|0000ff|ffffff|50|49|TX||55|57|cottonwood
@calpac|NAIA
Northern New Mexico|NNMC|006d3b|001329|50|49|NM||45|43|unm|1
Pacific Union|PUC|246238|bda769|50|49|CA||69|54|arcade
Simpson (Calif.)|SIMC|c8102e|ffffff|52|52|CA||54|49|arcade
@wjcac|J1
Amarillo|AMAR|003da5|ffffff|57|58|TX|Region 5|49|61|lubbock
Eastern New Mexico-Ruidoso|ENMUR|4a5560|e8e4da|58|60|NM|Region 5|45|40|unm|1
El Paso CC|EPCC|4a5560|e8e4da|55|66|TX|Region 5|41|64|unm
New Mexico JC|NMJC|c8102e|ffc72c|69|62|NM|Region 5|58|59|lubbock
New Mexico Military|NMMI|c8102e|000000|0|60|NM|Region 5|67|47|lubbock
Odessa|ODES|003da5|ffffff|65|69|TX|Region 5|52|60|lubbock
South Plains|SPC|003da5|f26722|55|60|TX|Region 5|46|58|lubbock
Western Texas|WTC|003da5|ffffff|61|60|TX|Region 5|62|53|lubbock
@kjccc|J1
Barton CC|BARTK|0056b4|b6985a|57|57|KS|Region 6|54|57|osu
Butler (Kan.)|BUCC|43215f|a29061|64|62|KS|Region 6|48|58|osu
Cloud County|CLOUD|000000|ffd900|56|61|KS|Region 6|65|56|rimrock
Coffeyville|COFF|ff173d|ffffff|53|57|KS|Region 6|56|52|rutledge
Colby CC|COLBY|0038a8|ffffff|60|56|KS|Region 6|64|56|monu
Dodge City|DC3|4e2583|efb30f|55|57|KS|Region 6|54|52|osu
Fort Hays Tech Northwest|FHTN|000000|f6be00|57|64|KS|Region 6|75|57|monu
Fort Scott|FSCC|5b122b|808080|55|57|KS|Region 6|56|50|rutledge
Garden City|GCCC|512f2e|ffc700|57|57|KS|Region 6|61|58|walkingstick
Highland (Kan.)|HCCK|002855|ffc72c|57|57|KS|Region 6|54|53|rimrock
Hutchinson|HUTCH|d9293e|ffffff|66|62|KS|Region 6|63|64|osu
Neosho County|NCCC|000000|ff7800|54|55|KS|Region 6|58|53|rutledge
Pratt CC|PRACC|0e4d8e|ffffff|48|57|KS|Region 6|60|51|osu
@swjcc|J1
Blinn|BLINN|003da5|ffffff|59|59|TX|Region 14|40|57|watts
Bossier Parish|BPCC|6a1b2d|ffc72c|0|56|LA|Region 14|42|55|choctaw
Victoria (Tex.)|VICT|4a5560|e8e4da|55|56|TX|Region 14|48|53|watts
@accac|J1
Central Arizona|CAC|006400|ffc72c|65|61|AZ|Region 1|40|53|toka
@njcaa9|J1
Central Wyoming|CWC|4a5560|e8e4da|54|55|WY|Region 9|55|52|amend|1
Trinidad State|TSJC|003da5|ffc72c|54|55|CO|Region 9|62|57|walkingstick|1
@fcsaa|J1
Chipola|CHIP|002366|ffc72c|0|55|FL|Region 8|66|60|apalachee
Seminole State (Fla.)|SSCFL|003087|f1c400|52|55|FL|Region 8|55|68|abbey
@ntjcac|J1
Cisco|CISCO|0047b6|ffffff|0|58|TX|Region 5|53|54|cottonwood
Hill|HILLC|4a5560|e8e4da|56|57|TX|Region 5|50|54|cottonwood
North Central Texas|NCTC|003da5|ffffff|55|58|TX|Region 5|50|60|cottonwood
Ranger|RANG|5b2c83|ffffff|58|62|TX|Region 5|49|49|cottonwood
Weatherford|WEATH|000000|ffc72c|0|63|TX|Region 5|40|52|cottonwood
@scenicwest|J1
Colorado Northwestern|CNCC|c8102e|ffffff|55|0|CO|Region 18|52|46|timpanogos|1
Salt Lake|SLCC|1d4ed8|ffc72c|62|62|UT|Region 18|43|63|slcrac|1
Snow|SNOW|003da5|f26722|65|67|UT|Region 18|56|61|timpanogos|1
Southern Idaho|CSID|ffc72c|000000|62|68|ID|Region 18|48|56|slcrac
@mccac|J1
Crowder|CROW|4a5560|e8e4da|60|59|MO|Region 16|59|60|rutledge
@gcaajc|J1
Georgia Highlands|GHC|000066|f26722|0|56|GA|Region 17|41|54|johnhunt
@mdjuco|J1
Hagerstown|HAGE|4a5560|e8e4da|51|55|MD|Region 20|54|58|oatlands
@iccac|J1
Indian Hills|IHCC|6a1b2d|ffc72c|59|59|IA|Region 11|55|55|ashton
Iowa Central|ICCC|000080|ffffff|65|58|IA|Region 11|54|58|ames
Iowa Western|IWCC|1d4ed8|ffffff|67|72|IA|Region 11|56|59|ames
@cjcc|J1
Louisburg|LOUC|4a5560|e8e4da|52|55|NC|Region 10|58|44|wakemed
South Carolina-Sumter|USCS|73000a|ffffff|53|0|SC|Region 10|59|50|wingate
@macccms|J1
Meridian|MCCMS|008000|ffffff|54|57|MS|Region 23|53|56|choctaw
@njcaa15|J1
Monroe (N.Y.)|MONRU|4488dd|ffcc33|53|54|NY|Region 15|63|65|vcp
@njcaa24|J1
Vincennes|VINC|1e2952|ffd700|62|62|IN|Region 24|52|58|angelmounds
@mdjuco|J2
Allegany|ALCM|006400|0a1f44|49|49|MD|Region 20|56|57|oatlands
Baltimore County|CCBC|4a5560|e8e4da|49|49|MD|Region 20|40|60|oatlands
Carroll CC|CARC|4a5560|e8e4da|51|49|MD|Region 20|56|57|oatlands
Howard CC|HOWC|4a5560|e8e4da|49|49|MD|Region 20|43|57|oatlands
@kjccc|J2
Allen (Kan.)|ALLEN|4a5560|e8e4da|56|52|KS|Region 6|52|49|rimrock
Cowley|COWL|000000|ef5311|59|62|KS|Region 6|61|58|osu
@mccaa|J2
Alpena|ALPC|9f1d35|ffffff|43|0|MI|Region 12|58|52|forestakers
Bay|BAYC|00813b|ffffff|46|45|MI|Region 12|47|48|calvin
Grand Rapids|GRCC|ffcb05|003da5|52|59|MI|Region 12|40|58|calvin
Jackson|JACKM|f0a817|7d0044|49|50|MI|Region 12|48|56|mis
Kirtland|KIRT|2c3e4f|ffffff|47|50|MI|Region 12|51|50|calvin
Lake Michigan|LAKMI|c8102e|ffffff|40|50|MI|Region 12|46|51|calvin
Lansing|LANSC|003da5|8a8d8f|63|54|MI|Region 12|42|58|forestakers
Macomb|MACO|4a5560|e8e4da|58|57|MI|Region 12|40|58|mis
Marian-Ancilla|ANCIL|ffc72c|000000|49|50|IN|Region 12|57|43|stjames
Mid Michigan|MIDM|003d71|00aeef|49|50|MI|Region 12|46|52|calvin
Montcalm|MONTC|4a5560|e8e4da|44|48|MI|Region 12|57|54|calvin
Mott|MOTT|000000|ffcc33|49|53|MI|Region 12|46|57|forestakers
Muskegon|MSKCC|003da5|ffc72c|53|61|MI|Region 12|48|54|calvin
North Central Michigan|NCMC|003da5|ffc72c|48|53|MI|Region 12|52|50|calvin
Oakland CC|OAKC|006400|ffffff|52|46|MI|Region 12|40|59|forestakers
Schoolcraft|SCHO|102753|ce8e25|49|50|MI|Region 12|40|56|mis
Southwestern Michigan|SMCMI|4a5560|e8e4da|57|53|MI|Region 12|52|53|calvin
St. Clair County|SC4|003da5|ffc72c|54|56|MI|Region 12|53|55|forestakers
Wayne County|WCCCD|4a5560|e8e4da|36|37|MI|Region 12|42|57|mis
@bistate|J2
Arkansas-Rich Mountain|UARM|4a5560|e8e4da|54|51|AR|Region 2|70|56|agripark
Carl Albert State|CASC|003da5|ffffff|53|53|OK|Region 2|52|52|agripark
Connors State|CNRS|f26722|000000|51|51|OK|Region 2|55|57|agripark
Murray State (Okla.)|MURO|4a5560|e8e4da|52|53|OK|Region 2|49|52|osu
National Park|NPC|4a5560|e8e4da|51|51|AR|Region 2|46|50|agripark
Northwest Arkansas|NWACC|4a5560|e8e4da|55|56|AR|Region 2|51|60|agripark
Redlands CC|REDL|4a5560|e8e4da|52|51|OK|Region 2|50|49|osu
@acccal|J2
Calhoun|CALC|4a5560|e8e4da|53|56|AL|Region 22|51|62|johnhunt
Coastal Alabama|COAL|4a5560|e8e4da|51|53|AL|Region 22|49|59|choctaw
Enterprise State|ESCC|006400|ffffff|51|51|AL|Region 22|53|54|apalachee
Gadsden State|GSCC|ba122b|000000|51|54|AL|Region 22|48|56|johnhunt
Jefferson State|JSCC|4a5560|e8e4da|50|51|AL|Region 22|43|56|johnhunt
Lurleen B. Wallace|LBW|003da5|ffffff|51|52|AL|Region 22|59|55|apalachee
Marion Military|MMI|f26722|000000|51|52|AL|Region 22|52|43|johnhunt
Northeast Alabama|NACC|003da5|ffffff|54|54|AL|Region 22|61|59|johnhunt
Northwest Shoals|NWSC|000080|ff0000|51|52|AL|Region 22|53|55|johnhunt
Shelton State|SSCC|006400|50c878|57|55|AL|Region 22|46|54|johnhunt
Southern Union|SUSCC|4a5560|e8e4da|53|52|AL|Region 22|46|56|johnhunt
Wallace State|WSH|4a5560|e8e4da|59|61|AL|Region 22|60|64|johnhunt
Wallace-Dothan|WCCD|4a5560|e8e4da|51|52|AL|Region 22|51|57|apalachee
@arrowhead|J2
Carl Sandburg|SANDB|4a5560|e8e4da|52|40|IL|Region 4|58|54|saukie
Highland (Ill.)|HCCIL|ff7f00|ffffff|49|49|IL|Region 4|61|55|zimmer
Illinois Valley|IVCC|4a5560|e8e4da|49|45|IL|Region 4|53|56|detweiller
Kishwaukee|KISH|4a5560|e8e4da|49|47|IL|Region 4|56|57|stjames
Sauk Valley|SVCC|4a5560|e8e4da|49|52|IL|Region 4|62|57|saukie
@cjcc|J2
Central Carolina|CCCNC|4a5560|e8e4da|49|49|NC|Region 10|56|60|wakemed
Cleveland CC|CLVCC|003da5|ffffff|51|49|NC|Region 10|50|50|milliken
Gaston|GASTC|0e2c59|f4c300|0|49|NC|Region 10|65|66|mcalpine
Northeastern Tech|NETC|4a5560|e8e4da|49|0|SC|Region 10|58|53|wingate
Richard Bland|RBC|115740|ffffff|49|49|VA|Region 10|53|49|polegreen
@fcsaa|J2
Central Florida CC|CCF|4a5560|e8e4da|0|52|FL|Region 8|54|62|bostick
Daytona State|DSC|0079c1|002f87|60|61|FL|Region 8|51|64|bostick
Eastern Florida State|EFSC|007940|003c5b|55|57|FL|Region 8|54|67|abbey
Florida Gateway|FGC|006400|ffd200|50|51|FL|Region 8|58|59|bostick
Florida State-Jacksonville|FSCJ|005f7f|231f20|54|52|FL|Region 8|49|67|bostick
Gulf Coast State|GCSC|003da5|ffc72c|0|56|FL|Region 8|55|60|apalachee
Lake-Sumter State|LSSC|1251a4|ffffff|55|53|FL|Region 8|55|61|abbey
Pasco-Hernando State|PHSC|000000|e6bb00|59|57|FL|Region 8|52|62|abbey
Pensacola State|PSC|036a38|ffffff|0|52|FL|Region 8|50|62|apalachee
South Florida State|SFSC|4a5560|e8e4da|0|52|FL|Region 8|61|60|abbey
State College of Florida|SCFMS|387c2b|00355f|0|52|FL|Region 8|52|63|abbey
Tallahassee State|TALST|005296|e5b611|0|51|FL|Region 8|50|64|apalachee
@accac|J2
Coconino|COCO|00797a|ffc72c|59|56|AZ|Region 1|44|51|toka|1
Estrella Mountain|EMCC|642667|bd893f|55|56|AZ|Region 1|45|56|toka
Glendale (Ariz.)|GCCAZ|cb333b|2d2926|57|56|AZ|Region 1|40|56|toka
Mesa CC|MESAC|004c97|ffffff|62|67|AZ|Region 1|40|57|toka
Paradise Valley|PVCC|003da5|d9c89e|63|64|AZ|Region 1|40|53|toka
Pima|PIMA|f26722|003da5|62|60|AZ|Region 1|42|61|toka
Southern Nevada|CSNV|0a1f44|ffc72c|56|58|NV|Region 1|40|64|riverside
Tohono O'odham|TOCC|4a5560|e8e4da|55|56|AZ|Region 1|42|44|toka
@occac|J2
Cuyahoga|TRIC|008c95|000000|0|43|OH|Region 12|42|61|silvercreek
@njcaa24|J2
Danville Area|DACC|006400|ffc72c|52|0|IL|Region 24|60|57|lavern
Heartland|HCCH|003da5|ffffff|59|58|IL|Region 24|61|62|detweiller
Kaskaskia|KASK|000080|ffffff|53|52|IL|Region 24|65|62|principia
Lake Land|LLC|af0000|000000|61|56|IL|Region 24|64|63|lavern
Parkland|PRKLD|00833e|fed820|0|54|IL|Region 24|51|57|lavern
Spoon River|SRC|1e1850|639d87|53|0|IL|Region 24|57|52|detweiller
@mondak|J2
Dawson|DAWS|c8102e|000000|51|49|MT|Region 13|61|45|amend
Williston State|WILST|006400|ffffff|49|49|ND|Region 13|57|51|amend
@epac|J2
Delaware Tech|DTCC|006400|ffffff|48|49|DE|Region 19|43|60|dreampark
Harcum|HARC|800080|ffffff|48|49|PA|Region 19|60|54|youthtowne
@iccac|J2
Des Moines Area|DMACC|003da5|ffffff|64|61|IA|Region 11|52|65|ames
Eastern Iowa|EICC|4a5560|e8e4da|52|52|IA|Region 11|56|61|saukie
Hawkeye|HAWK|0051a6|fe6100|51|52|IA|Region 11|59|61|wartburg
North Iowa Area|NIACC|007fff|ffc72c|53|53|IA|Region 11|68|61|wartburg
Southeastern (Iowa)|SECC|af0000|000000|56|55|IA|Region 11|62|60|saukie
Southwestern (Iowa)|SWIA|c8102e|0a1f44|52|0|IA|Region 11|71|59|ames
@macccms|J2
East Central (Miss.)|ECCC|000000|ffc61e|49|50|MS|Region 23|56|55|choctaw
Northeast Mississippi|NEMCC|000000|ccbb77|52|54|MS|Region 23|56|59|shelby
@gardenst|J2
Essex County|ESSC|008000|ffff00|48|49|NJ|Region 19|40|54|vcp
Union (N.J.)|UCNJ|4a5560|e8e4da|48|49|NJ|Region 19|47|61|holmdel
@tccaa|J2
Jackson State CC|JSCT|006400|ffc72c|0|52|TN|Region 7|47|53|shelby
Motlow State|MOTL|006400|ffc72c|50|0|TN|Region 7|51|58|johnhunt
Pellissippi State|PELL|003da5|ffd200|55|55|TN|Region 7|48|60|milliken
Roane State|RNST|4a5560|e8e4da|54|50|TN|Region 7|53|58|johnhunt
Walters State|WALT|d50032|00244d|52|51|TN|Region 7|53|59|milliken
@swjcc|J2
Jacksonville College|JACKC|5b2c83|ffc72c|56|52|TX|Region 14|57|41|watts
Texas Southmost|TSC|f5831a|0a4776|56|56|TX|Region 14|51|58|watts
@mccac|J2
Metropolitan (Mo.)|MCCKC|002366|ffffff|50|50|MO|Region 16|49|63|rimrock
State Fair|SFCC|4a5560|e8e4da|55|54|MO|Region 16|54|58|ganscreek
@wnyac|J2
Monroe CC|MCCNY|ffc72c|000000|48|49|NY|Region 3|44|58|genesee
@skyway|J2
Moraine Valley|MVCC|006400|ffffff|56|55|IL|Region 4|52|63|stjames
Morton|MORT|4a5560|e8e4da|48|50|IL|Region 4|47|53|stjames
Oakton|OAKT|4a5560|e8e4da|41|0|IL|Region 4|46|58|stjames
Waubonsee|WAUB|4a5560|e8e4da|47|50|IL|Region 4|54|63|stjames
@njcaa15|J2
Orange County (N.Y.)|OCCNY|0a1f44|f26722|48|49|NY|Region 15|43|54|bluesky
@wpac|J2
Potomac State|PSCWV|eaaa00|002855|51|55|WV|Region 20|53|50|oatlands
Westmoreland|WESTC|0083c2|ffffff|49|50|PA|Region 20|46|52|youthtowne
@njcaa9|J2
Southeast (Neb.)|SCCNE|4a5560|e8e4da|52|49|NE|Region 9|52|62|rimrock
@wpac|J3
Allegheny County|CCAC|c8102e|ffffff|42|43|PA|Region 20|43|59|youthtowne
Pennsylvania Highlands|PHIGH|4a5560|e8e4da|42|0|PA|Region 20|56|51|pennstate
@gardenst|J3
Atlantic Cape|ACCC|4a5560|e8e4da|0|44|NJ|Region 19|45|55|dreampark
Bergen|BERG|32127a|f26722|43|44|NJ|Region 19|41|58|vcp
Brookdale|BRKC|1f3d7d|ffffff|46|44|NJ|Region 19|46|60|holmdel
Ocean County|OCEAN|4a5560|e8e4da|43|44|NJ|Region 19|55|62|holmdel
Rowan-Cumberland|RCSJC|29568f|ffc600|43|46|NJ|Region 19|50|54|dreampark
Rowan-Gloucester|RCSJG|29568f|ffc600|46|46|NJ|Region 19|49|58|dreampark
@masscc|J3
Bristol|BRISC|003119|878b8f|42|43|MA|Region 21|42|56|franklin
MassBay|MASSB|000080|5a8e23|42|43|MA|Region 21|45|54|franklin
Northern Essex|NECC|4a5560|e8e4da|42|43|MA|Region 21|46|55|franklin
@midstate|J3
Broome|BROOM|232323|eeb310|43|43|NY|Region 3|45|53|bluesky
Finger Lakes|FLCC|003da5|ffffff|43|43|NY|Region 3|48|55|genesee
Onondaga|OCCSY|56a0d3|ffffff|47|43|NY|Region 3|46|56|genesee
@mountval|J3
Clinton|CLINT|003da5|f26722|43|44|NY|Region 3|50|43|stlawrence
Herkimer|HERK|163029|c99212|43|44|NY|Region 3|53|52|stlawrence
Hudson Valley|HVCC|00492c|ffffff|48|47|NY|Region 3|48|60|bowdoin
Mohawk Valley|MVNY|2e8b57|000000|43|44|NY|Region 3|52|57|stlawrence
@n4c|J3
DuPage|CODG|228b22|ffffff|52|51|IL|Region 4|41|61|stjames
Harper|HARP|003da5|ffffff|50|46|IL|Region 4|58|68|stjames
Joliet|JJC|5b2c83|ffffff|46|45|IL|Region 4|41|58|stjames
@mccac|J3
East Central (Mo.)|ECCMO|1d4ed8|c5b358|45|0|MO|Region 16|58|57|principia
Jefferson (Mo.)|JEFC|c8102e|001489|47|48|MO|Region 16|53|57|principia
Mineral Area|MINAC|c8102e|000000|50|53|MO|Region 16|61|59|osage
St. Charles|STCC|931638|919693|44|49|MO|Region 16|48|58|principia
@wnyac|J3
Erie|SUNYE|c8102e|000000|42|46|NY|Region 3|44|57|fredonia
Jamestown CC|JCCNY|006400|ffc72c|42|0|NY|Region 3|55|56|fredonia
@njcaa15|J3
Fashion Institute|FITNY|4a5560|e8e4da|43|50|NY|Region 15|80|76|vcp
Suffolk County|SUFFC|000000|ffffff|46|44|NY|Region 15|43|62|sunkenmeadow
Westchester|WCCNY|062c49|ceaf0f|43|44|NY|Region 15|43|58|vcp
@gcaajc|J3
Georgia Military|GMC|c8102e|000000|42|48|GA|Region 17|50|58|milliken
Oxford (Ga.)|OXF|003da5|ffc72c|42|44|GA|Region 17|97|69|milliken
@epac|J3
Harrisburg Area|HACC|4a5560|e8e4da|43|43|PA|Region 19|40|58|hershey
Luzerne County|LUZ|0a1f44|00797a|0|43|PA|Region 19|42|52|bucknell
Northampton|NCCPA|003da5|f26722|43|43|PA|Region 19|40|56|lehigh
Philadelphia CC|CCPHI|000000|fff200|43|0|PA|Region 19|41|59|belmont
Thaddeus Stevens|TSCT|990000|b0b7bc|48|43|PA|Region 19|72|61|hershey
@occac|J3
Hocking|HOCK|fca311|0084c9|43|0|OH|Region 12|50|51|obetz
Lorain County|LCCC|0a1f44|f9cd04|47|43|OH|Region 12|50|60|silvercreek
Terra State|TERRA|4a5560|e8e4da|43|42|OH|Region 12|58|54|kenyon
@cunycc|J3
Hostos|HOST|4a5560|e8e4da|43|43|NY|Region 15|40|53|vcp
Kingsborough|KBCC|003da5|f26722|43|43|NY|Region 15|45|59|vcp
LaGuardia|LAGCC|c4262e|ffffff|43|43|NY|Region 15|42|60|vcp
Manhattan CC|BMCC|4a5560|e8e4da|45|43|NY|Region 15|41|62|vcp
Queensborough|QCC|ffb339|1c3056|43|43|NY|Region 15|41|58|vcp
@mccaa|J3
Kellogg|KELL|003da5|8a8d8f|46|49|MI|Region 12|45|53|forestakers
@cjcc|J3
Patrick & Henry|PHCC|ffc72c|000000|42|43|VA|Region 10|57|55|iveyredmon
@westernstate|CA
Allan Hancock|AHC|004988|ffcd00|50|50|CA|South|48|61|pierce
Antelope Valley|AVC|8b1c40|f18a20|49|50|CA|South|47|63|pierce
Bakersfield College|BAKC|c8102e|ffffff|52|50|CA|South|40|60|pierce
Canyons|COC|003da5|ffc72c|53|52|CA|South|52|68|pierce
Citrus|CITR|004371|f15a25|49|50|CA|South|57|66|mtsac
Cuesta|CUES|026d4d|000000|49|53|CA|South|59|67|woodward
Glendale (Calif.)|GLCC|a32035|ffc629|50|55|CA|South|52|65|pierce
Los Angeles Mission|LAMC|003da5|b0b7bc|49|50|CA|South|42|58|pierce
Moorpark|MOOR|000000|9bcbeb|56|50|CA|South|52|66|pierce
Oxnard|OXN|4a5560|e8e4da|49|50|CA|South|51|62|pierce
Santa Monica|SMON|00549e|ffffff|49|50|CA|South|40|63|pierce
Ventura|VENT|ff6c0e|030000|49|50|CA|South|52|65|pierce
West Los Angeles|WLAC|003da5|ffc72c|49|54|CA|South|43|58|pierce
@big8ca|CA
American River|ARC|c8102e|ffffff|55|53|CA|North|49|69|arcade
Diablo Valley|DVC|006400|ffffff|45|48|CA|North|59|72|ggp
Modesto|MJC|003da5|ffffff|49|48|CA|North|44|63|stanfordgc
Sacramento City|SCC|8a0028|fcce00|38|48|CA|North|47|65|arcade
San Joaquin Delta|SJDC|f9c623|101010|45|48|CA|North|47|65|arcade
Santa Rosa|SRJC|4a5560|e8e4da|43|48|CA|North|48|65|ggp
Sierra|SIER|af2124|ffffff|0|48|CA|North|53|68|arcade
@goldenvalley|CA
Butte|BUTTE|000000|ccac00|51|49|CA|North|55|66|arcade
Lake Tahoe|LTCC|4a5560|e8e4da|50|45|CA|North|62|64|arcade|1
Redwoods|CR|4a5560|e8e4da|49|37|CA|North|50|58|arcade
Shasta|SHAS|006400|ffffff|44|45|CA|North|43|56|arcade
@southcoast|CA
Cerritos|CERR|002e66|ffffff|52|54|CA|South|44|64|mtsac
Compton|COMP|c8102e|ffffff|49|51|CA|South|46|54|mtsac
East Los Angeles|ELAC|006400|ffffff|43|52|CA|South|49|69|mtsac
El Camino|ECC|003da5|8a8d8f|49|49|CA|South|50|68|pierce
Long Beach City|LBCC|ee2a24|000000|49|52|CA|South|44|66|mtsac
Los Angeles Harbor|LAHC|003da5|ffd200|55|45|CA|South|52|63|mtsac
Mt. San Antonio|MSAC|6a1b2d|ffffff|57|62|CA|South|52|71|mtsac
Pasadena City|PCC|9a122c|ffc72c|49|51|CA|South|54|71|mtsac
@inlandempire|CA
Cerro Coso|CCOSO|4a5560|e8e4da|48|47|CA|South|48|55|pomona
Chaffey|CHAF|c8102e|000000|48|47|CA|South|47|65|pomona
Crafton Hills|CRAF|006400|ffc72c|58|47|CA|South|49|59|riverside
Desert|COD|cc0000|ffc423|48|47|CA|South|47|62|riverside
Victor Valley|VVC|6a1b2d|ffc72c|48|47|CA|South|52|59|pomona
@coastca|CA
Chabot|CHAB|4a5560|e8e4da|46|49|CA|North|57|69|crystal
De Anza|DEANZ|4a5560|e8e4da|47|48|CA|North|66|76|stanfordgc
Hartnell|HARTN|9a2a2a|ffd700|51|56|CA|North|51|64|stanfordgc
Monterey Peninsula|MPC|850237|ffffff|40|49|CA|North|53|62|stanfordgc
San Jose City|SJCC|5b2c83|ffc72c|45|49|CA|North|51|62|stanfordgc
San Mateo|SANM|003da5|ffffff|42|49|CA|North|59|68|crystal
@centralvalley|CA
Clovis CC|CLOV|4a5560|e8e4da|58|59|CA|North|58|67|woodward
Fresno City|FCC|c8102e|ffffff|35|51|CA|North|40|63|woodward
Madera|MADC|4a5560|e8e4da|46|51|CA|North|51|59|woodward
Porterville|PRTV|c8102e|000000|46|51|CA|North|50|56|woodward
Sequoias|COS|24337a|f05423|53|54|CA|North|52|66|woodward
@pcacca|CA
Cuyamaca|CUYA|131721|e2e0c1|54|50|CA|South|48|61|balboa
Imperial Valley|IVCCA|c8102e|000000|0|50|CA|South|54|65|balboa
San Bernardino Valley|SBVC|25347a|979899|54|53|CA|South|46|63|riverside
San Diego City|SDCC|c8102e|ffc72c|51|50|CA|South|42|59|balboa
San Diego Mesa|SDMC|0a1f44|ffc72c|63|58|CA|South|51|68|balboa
Southwestern (Calif.)|SWCC|ffc72c|6a1b2d|51|50|CA|South|49|67|balboa
@orangeempire|CA
Fullerton College|FULC|00449e|ffd600|50|51|CA|South|51|68|mtsac
Golden West|GWC|ffc72c|006400|49|49|CA|South|58|68|mtsac
Orange Coast|OCC|f99239|002d6a|52|45|CA|South|55|70|mtsac
Riverside City|RCC|f26722|000000|60|56|CA|South|51|68|riverside
Saddleback|SADD|b30838|fdbe57|48|51|CA|South|56|71|riverside
Santa Ana|SANA|e31837|000000|44|0|CA|South|44|66|mtsac
Santiago Canyon|SCCOL|003da5|ffc72c|49|49|CA|South|56|67|mtsac
@bayvalley|CA
Laney|LANEY|228b22|c0c0c0|0|47|CA|North|46|59|ggp
Mendocino|MENDO|002666|bf9900|45|47|CA|North|46|53|arcade
Merritt|MERR|ffc72c|000000|45|47|CA|North|44|56|ggp
@nwacs|NW
Chemeketa|CHEM|4a5560|e8e4da|0|43|OR|South|40|55|ashcreek
Clackamas|CLACK|4a5560|e8e4da|41|40|OR|South|44|56|glendoveer
Clark CC|CLARC|003da5|ffffff|44|43|WA|South|50|59|fortvan
Lane CC|LANEC|4a5560|e8e4da|53|48|OR|South|43|56|ashcreek
Mt. Hood|MHCC|4a5560|e8e4da|43|36|OR|South|42|53|glendoveer
Southwestern Oregon|SWOCC|4a5560|e8e4da|49|55|OR|South|55|53|ashcreek
Treasure Valley|TVCC|4a5560|e8e4da|46|50|OR|South|54|52|colfax
Umpqua|UMPQ|4a5560|e8e4da|37|45|OR|South|51|55|ashcreek
@nwacn|NW
Edmonds|EDMO|4a5560|e8e4da|45|43|WA|North|43|53|chamberscreek
Everett|EVCC|c8102e|ffffff|45|51|WA|North|50|59|chamberscreek
Green River|GREEN|4a5560|e8e4da|45|43|WA|North|53|61|chamberscreek
Olympic|OLYC|c8102e|ffffff|45|43|WA|North|49|57|chamberscreek
Pierce|PIER|4a5560|e8e4da|0|43|WA|North|48|58|chamberscreek
Spokane|CCSPO|003da5|ffc72c|55|43|WA|North|48|56|spokane
`;
