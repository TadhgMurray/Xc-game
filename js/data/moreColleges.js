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
};
// "@conference|division", then its schools: name|short|color|color|men's prestige|women's|state|division region|academics|campus life|
// home course|1 at altitude
export const MORE = `
@uac|D1
Abilene Christian|ACU|4f2170|ffffff|74|72|TX|South Central|65|63|lubbock
Austin Peay|APSU|c41e3a|ffffff|74|72|TN|South|53|63|angelmounds
Central Arkansas|UCA|582c83|ffffff|74|77|AR|South Central|60|68|agripark
Eastern Kentucky|EKU|861f41|ffffff|86|77|KY|Southeast|59|68|khp
Little Rock|UALR|6e2639|ffffff|74|72|AR|South Central|57|59|shelby
North Alabama|UNA|592b8a|ffb92a|74|72|AL|South|62|67|johnhunt
Tarleton State|TAR|4f2d7f|ffffff|74|72|TX|Midwest|57|68|cottonwood
UT Arlington|UTA|0064b1|f58025|77|72|TX|South Central|58|73|cottonwood
West Georgia|UWG|0033a1|db1a21|74|72|GA|South|59|62|johnhunt
@mac|D1
Akron|AKR|041e42|a89968|75|76|OH|Great Lakes|63|67|silvercreek
Ball State|BALL|ba0c2f|ffffff|0|72|IN|Great Lakes|65|74|blueriver
Bowling Green|BGSU|4f2c1d|ff7300|69|80|OH|Great Lakes|68|75|mis
Buffalo|BUF|005bbb|ffffff|75|71|NY|Northeast|72|79|fredonia
Central Michigan|CMU|6a0032|ffc82e|71|75|MI|Great Lakes|63|71|forestakers
Eastern Michigan|EMU|046a38|ffffff|76|74|MI|Great Lakes|57|65|mis
Kent State|KENT|002664|efab00|70|59|OH|Great Lakes|58|71|silvercreek
Miami (Ohio)|MIOH|b61e2e|ffffff|77|73|OH|Great Lakes|77|82|cedarville
Ohio|OHIO|154734|ffffff|74|77|OH|Great Lakes|66|76|obetz
Toledo|TOL|0b2240|ffcd00|84|88|OH|Great Lakes|62|70|mis
UMass|UMSS|881c1c|ffffff|74|72|MA|Northeast|78|83|wickham
Western Michigan|WMU|532e1f|f1c500|0|77|MI|Great Lakes|63|72|calvin
@swac|D1
Alabama A&M|AAMU|660000|ffffff|70|70|AL|South|49|55|johnhunt
Alabama State|ALST|000000|c99700|70|70|AL|South|47|55|johnhunt
Alcorn State|ALCN|512d6d|cc8a00|70|70|MS|South|64|58|choctaw
Arkansas-Pine Bluff|UAPB|000000|eeb310|70|70|AR|South Central|59|52|shelby
Bethune-Cookman|BCU|6f263d|f2a900|70|70|FL|South|50|54|bostick
Florida A&M|FAMU|008344|ffffff|0|70|FL|South|73|67|apalachee
Grambling State|GRAM|000000|ecaa00|70|70|LA|South Central|56|55|choctaw
Jackson State|JKST|002147|008ed6|70|70|MS|South|54|61|choctaw
Mississippi Valley State|MVSU|046a38|ffffff|70|70|MS|South|44|47|choctaw
Prairie View A&M|PV|4f2582|fec325|70|70|TX|South Central|57|65|watts
Southern|SUBR|05356e|ffc72c|70|70|LA|South Central|48|58|choctaw
Texas Southern|TXSO|6f263d|ffffff|70|70|TX|South Central|42|55|watts
@aeast|D1
Albany|UALB|46166b|eeb211|71|70|NY|Northeast|68|73|bowdoin
Binghamton|BING|005a43|ffffff|77|71|NY|Northeast|82|80|bluesky
Bryant|BRY|231f20|b09863|68|75|RI|Northeast|80|73|franklin
Maine|MAIN|003263|b0d7ff|72|73|ME|Northeast|61|70|hopkinton
NJIT|NJIT|cc0000|071d49|71|70|NJ|Mid-Atlantic|74|75|vcp
New Hampshire|UNH|041e42|ffffff|70|67|NH|Northeast|74|79|hopkinton
UMBC|UMBC|000000|fdb515|71|70|MD|Mid-Atlantic|70|74|oatlands
UMass Lowell|UML|0067b1|ffffff|80|70|MA|Northeast|69|75|franklin
Vermont|UVM|005710|ffc20e|69|69|VT|Northeast|79|80|stlawrence
@patriot|D1
American|AMER|005099|ffffff|74|72|DC|Mid-Atlantic|76|75|oatlands
Army|ARMY|2c2a29|d3bc8d|81|80|NY|Northeast|89|74|bowdoin
Boston University|BU|cc0000|ffffff|78|75|MA|Northeast|90|83|franklin
Bucknell|BUCK|003865|ef5b0c|74|72|PA|Mid-Atlantic|87|74|bucknell
Colgate|COLG|821019|ffffff|74|72|NY|Northeast|91|74|genesee
Holy Cross|HC|602d89|ffffff|72|68|MA|Northeast|89|73|franklin
Lafayette|LAF|910029|ffffff|74|72|PA|Mid-Atlantic|87|73|lehigh
Lehigh|LEH|653819|c2a875|74|72|PA|Mid-Atlantic|86|76|lehigh
Loyola Maryland|LOYM|005a3c|ffffff|74|72|MD|Mid-Atlantic|75|72|oatlands
Navy|NAVY|00225b|b5a67c|80|79|MD|Mid-Atlantic|91|75|oatlands
@sunbelt|D1
App State|APP|222222|ffcc00|75|72|NC|Southeast|69|79|mcalpine
Arkansas State|ARST|cc092f|ffffff|70|69|AR|South Central|63|70|shelby
Coastal Carolina|CCU|006f71|ffffff|68|68|SC|Southeast|62|68|wingate
Georgia Southern|GASO|041e42|a99260|0|69|GA|South|59|73|milliken
Georgia State|GAST|0039a6|ffffff|0|69|GA|South|61|71|johnhunt
James Madison|JMU|450084|b3a369|0|70|VA|Southeast|76|82|panorama
Louisiana|UL|ce181e|ffffff|70|69|LA|South Central|59|69|choctaw
Louisiana Tech|LT|003087|cb333b|70|69|LA|South Central|65|71|choctaw
Louisiana-Monroe|ULM|840029|fdb913|70|69|LA|South Central|60|64|choctaw
Marshall|MRSH|00b140|ffffff|70|69|WV|Mid-Atlantic|59|67|obetz
South Alabama|USA|00205b|bf0d3e|70|69|AL|South|63|68|choctaw
Southern Miss|USM|000000|ffd046|0|69|MS|South|59|69|choctaw
Troy|TROY|98002e|ffffff|70|69|AL|South|57|67|apalachee
@big12|D1
Arizona|ARIZ|ab0520|0c234b|81|76|AZ|West|69|83|toka
Baylor|BAY|154734|ffb81c|79|78|TX|South Central|81|80|cottonwood
Cincinnati|CIN|000000|e00122|79|77|OH|Great Lakes|72|83|cedarville
Houston|HOU|c92a39|ffffff|79|78|TX|South Central|67|80|watts
Kansas|KU|0051ba|ffffff|77|68|KS|Midwest|68|79|rimrock
Kansas State|KSU|330a57|ffffff|71|71|KS|Midwest|70|77|rimrock
TCU|TCU|4d1979|ffffff|79|78|TX|South Central|84|80|cottonwood
UCF|UCF|000000|b7a369|0|78|FL|South|78|85|abbey
@sec|D1
Auburn|AUB|03244d|f26522|75|81|AL|South|80|83|johnhunt
Georgia|UGA|ba0c2f|ffffff|83|75|GA|South|85|87|milliken
Kentucky|UK|0033a0|ffffff|79|79|KY|Southeast|69|81|khp
LSU|LSU|461d7c|fdd023|72|82|LA|South Central|69|79|choctaw
Mississippi State|MSST|5d1725|ffffff|78|80|MS|South|69|77|choctaw
Missouri|MIZZ|000000|fdb719|79|84|MO|Midwest|74|82|ganscreek
Oklahoma|OU|841617|f0ebc4|83|79|OK|Midwest|73|81|osu
South Carolina|SC|73000a|ffffff|0|86|SC|Southeast|77|83|wingate
Vanderbilt|VAN|000000|cfae70|71|81|TN|South|93|79|johnhunt
@asun|D1
Bellarmine|BELL|660000|ffffff|70|70|KY|Southeast|72|68|tomsawyer
Florida Gulf Coast|FGCU|004785|ffffff|71|70|FL|South|65|71|abbey
Jacksonville|JU|004e42|c5b783|71|70|FL|South|63|59|bostick
Lipscomb|LIP|331e54|f4aa00|81|83|TN|South|74|69|johnhunt
North Florida|UNF|00246b|ffffff|79|70|FL|South|73|75|bostick
Queens (N.C.)|QUOC|00205b|a89968|71|70|NC|Southeast|68|59|mcalpine
Stetson|STET|006747|ffffff|71|70|FL|South|68|63|abbey
@mvc|D1
Belmont|BEL|00205b|c8102e|73|71|TN|South|70|74|johnhunt
Bradley|BRAD|a50000|ffffff|78|80|IL|Midwest|74|71|detweiller
Drake|DRKE|1b4677|ffffff|73|70|IA|Midwest|75|68|ames
Evansville|EVAN|470a68|ed8b00|66|64|IN|Great Lakes|73|65|angelmounds
Illinois State|ILST|ce142b|ffffff|74|75|IL|Midwest|67|77|detweiller
Indiana State|INST|224e92|ffffff|72|78|IN|Great Lakes|56|62|lavern
Murray State|MURR|002144|ecac00|69|74|KY|Southeast|65|69|osage
Northern Iowa|UNI|500778|ffb500|60|72|IA|Midwest|69|74|wartburg
Southern Illinois|SIU|72253d|ffffff|69|66|IL|Midwest|64|70|osage
UIC|UIC|001e62|d50032|76|63|IL|Midwest|65|75|stjames
Valparaiso|VALP|5c3000|ffe300|68|69|IN|Great Lakes|70|67|stjames
@acc|D1
Boston College|BC|8c2232|dbcca6|79|84|MA|Northeast|90|80|franklin
California|CAL|041e42|ffc72c|74|78|CA|West|91|88|ggp
Clemson|CLEM|f56600|522d80|75|85|SC|Southeast|85|85|milliken
Georgia Tech|GT|b39051|003057|78|82|GA|South|92|85|johnhunt
Miami (Fla.)|MIA|005030|f05a00|79|80|FL|South|86|79|abbey
Pittsburgh|PITT|003594|ffb81c|79|81|PA|Mid-Atlantic|82|84|youthtowne
SMU|SMU|cc0035|ffffff|0|83|TX|South Central|81|78|cottonwood
Virginia Tech|VT|861f41|e87722|84|84|VA|Southeast|81|86|salem
@ivy|D1
Brown|BRWN|4e3629|ffffff|73|74|RI|Northeast|95|81|franklin
Dartmouth|DART|00693e|ffffff|76|75|NH|Northeast|95|78|hopkinton
@bigwest|D1
Cal Poly|CP|154734|f8e08e|75|78|CA|West|85|84|woodward
Cal State Bakersfield|CSUB|003594|ffc72c|0|65|CA|West|56|66|pierce
Cal State Fullerton|CSUF|00244e|ff7900|70|73|CA|West|66|81|mtsac
Cal State Northridge|CSUN|ce1126|ffffff|67|65|CA|West|60|76|pierce
California Baptist|CALB|002554|a07400|81|80|CA|West|64|70|riverside
Long Beach State|LBSU|000000|ecaa00|70|66|CA|West|73|80|mtsac
Sacramento State|SAC|043927|c4b581|66|72|CA|West|58|74|arcade
UC Irvine|UCI|0c2340|ffc72c|69|76|CA|West|85|85|mtsac
UC Riverside|UCR|003da5|ffb81c|70|70|CA|West|73|81|riverside
UC San Diego|UCSD|182b49|ffcd00|73|75|CA|West|85|85|balboa
UC Santa Barbara|UCSB|003660|febc11|69|74|CA|West|83|83|pierce
Utah Valley|UVU|275d38|ffffff|81|81|UT|Mountain|56|71|timpanogos|1
@caa|D1
Campbell|CAMP|000000|fb471f|73|67|NC|Southeast|64|64|wakemed
Charleston|COFC|772432|c6bc89|71|71|SC|Southeast|70|72|wingate
Elon|ELON|73000a|b59a57|71|75|NC|Southeast|79|77|iveyredmon
Hampton|HAMP|265198|ffffff|73|62|VA|Southeast|70|67|polegreen
Hofstra|HOF|003591|fdc82f|78|63|NY|Northeast|70|71|liu
Monmouth|MONM|041e42|ffffff|73|69|NJ|Mid-Atlantic|72|71|holmdel
North Carolina A&T|NCAT|004684|fdb927|73|69|NC|Southeast|66|69|iveyredmon
Northeastern|NE|d41b2c|ffffff|75|73|MA|Northeast|91|83|franklin
Stony Brook|SBRK|990000|ffffff|76|70|NY|Northeast|78|79|sunkenmeadow
Towson|TOW|000000|ffbb00|0|69|MD|Mid-Atlantic|68|76|oatlands
UNC Wilmington|UNCW|006666|ffd600|73|69|NC|Southeast|73|77|wakemed
William & Mary|WM|004e38|b79257|77|74|VA|Southeast|87|79|polegreen
@metro|D1
Canisius|CAN|0e2756|ffba00|68|67|NY|Northeast|68|62|fredonia
Fairfield|FAIR|e0143e|ffffff|67|66|CT|Northeast|86|76|sunkenmeadow
Iona|IONA|661e2b|eaaf0f|85|72|NY|Northeast|65|65|vcp
Manhattan|MAN|00703c|a39161|68|62|NY|Northeast|71|68|vcp
Marist|MRST|c8102e|ffffff|71|69|NY|Northeast|81|75|bowdoin
Merrimack|MRMK|003768|f1c400|65|65|MA|Northeast|72|70|franklin
Mount St. Mary's|MSM|002f6c|84754e|68|67|MD|Mid-Atlantic|68|63|bigspring
Niagara|NIAG|582c83|ffffff|59|59|NY|Northeast|67|66|fredonia
Quinnipiac|QUIN|0a2240|ffb819|64|77|CT|Northeast|77|76|wickham
Rider|RID|981e32|ffffff|68|67|NJ|Mid-Atlantic|67|66|westwindsor
Sacred Heart|SHU|cd1041|ffffff|62|68|CT|Northeast|77|75|sunkenmeadow
Saint Peter's|PETE|003c71|ffffff|68|67|NJ|Mid-Atlantic|63|62|vcp
Siena|SIE|006b54|fcc917|73|67|NY|Northeast|76|71|bowdoin
@nec|D1
Central Connecticut|CCSU|1a4784|ffffff|71|64|CT|Northeast|60|65|wickham
Chicago State|CHST|006666|ffffff|70|67|IL|Midwest|45|41|stjames
Fairleigh Dickinson|FDU|72293c|ffffff|70|67|NJ|Mid-Atlantic|61|62|vcp
LIU|LIU|69b3e7|000000|70|67|NY|Northeast|64|68|vcp
Le Moyne|LEM|00452a|fff30d|70|67|NY|Northeast|70|67|genesee
Mercyhurst|MERC|0f4f44|ffffff|70|67|PA|Mid-Atlantic|67|64|fredonia
New Haven|NHVN|004b8d|ffc425|70|67|CT|Northeast|70|68|sunkenmeadow
Stonehill|STNH|2f2975|ffffff|70|64|MA|Northeast|76|69|franklin
Wagner|WAG|004331|ffffff|70|67|NY|Northeast|67|63|holmdel
@bigsouth|D1
Charleston Southern|CHSO|002855|a89968|76|71|SC|Southeast|59|61|wingate
Gardner-Webb|GWEB|bb0000|ffffff|69|69|NC|Southeast|60|58|milliken
High Point|HIPT|330072|ffffff|74|78|NC|Southeast|73|72|iveyredmon
Longwood|LONG|002147|ffffff|63|69|VA|Southeast|66|66|panorama
Presbyterian|PRES|0060a9|ffffff|69|69|SC|Southeast|65|55|milliken
Radford|RAD|c2011b|ffffff|67|70|VA|Southeast|57|64|salem
UNC Asheville|UNCA|003da5|ffffff|74|74|NC|Southeast|60|62|milliken
USC Upstate|UPST|00833e|ffffff|66|64|SC|Southeast|57|59|milliken
Winthrop|WIN|660000|f0b323|60|65|SC|Southeast|61|62|mcalpine
@american|D1
Charlotte|CHAR|005035|a49665|77|76|NC|Southeast|68|79|mcalpine
East Carolina|ECU|582c83|ffc72c|74|72|NC|Southeast|65|76|wakemed
Florida Atlantic|FAU|003366|cc0000|74|72|FL|South|68|76|abbey
Memphis|MEM|004991|ffffff|74|72|TN|South|61|69|shelby
North Texas|UNT|00853e|ffffff|74|72|TX|South Central|66|78|cottonwood
South Florida|SFLA|006747|cfc493|74|72|FL|South|78|83|abbey
Temple|TEM|990033|ffffff|74|72|PA|Mid-Atlantic|71|80|belmont
UAB|UAB|1a5632|fdb913|0|72|AL|South|67|74|johnhunt
@socon|D1
Chattanooga|UTC|00386b|e0aa0f|72|71|TN|South|62|69|johnhunt
East Tennessee State|ETSU|00053e|ffc72c|72|71|TN|South|61|69|milliken
Furman|FUR|582c83|ffffff|80|79|SC|Southeast|79|68|milliken
Mercer|MER|000000|cb5307|72|71|GA|South|74|71|apalachee
Samford|SAMF|0c2340|ba0c2f|72|71|AL|South|76|74|johnhunt
Tennessee Tech|TNTC|4f2984|ffdd00|72|71|TN|South|63|68|johnhunt
The Citadel|CIT|002856|7badd3|72|71|SC|Southeast|84|70|wingate
UNC Greensboro|UNCG|0f2044|ffb71b|72|71|NC|Southeast|62|72|iveyredmon
VMI|VMI|ae122a|ffd619|72|71|VA|Southeast|75|66|salem
Western Carolina|WCAR|592c88|b9975b|72|68|NC|Southeast|65|71|milliken
Wofford|WOFF|282829|8a6e4b|72|71|SC|Southeast|82|69|milliken
@horizon|D1
Cleveland State|CLEV|006a4d|ffffff|0|61|OH|Great Lakes|58|67|silvercreek
Detroit Mercy|DETM|a6093d|ffffff|72|69|MI|Great Lakes|75|69|mis
Green Bay|UWGB|006a4d|ffffff|72|66|WI|Great Lakes|57|64|zimmer
IU Indianapolis|IUIN|990000|f1be48|75|70|IN|Great Lakes|61|70|blueriver
Milwaukee|MILW|222222|ffb81c|64|64|WI|Great Lakes|57|70|dannehl
Northern Illinois|NIU|ba0c2f|ffffff|0|68|IL|Midwest|59|66|stjames
Northern Kentucky|NKU|000000|ffc82e|73|66|KY|Southeast|63|67|cedarville
Oakland|OAK|000000|b59a57|68|73|MI|Great Lakes|62|71|forestakers
Purdue Fort Wayne|PFW|000000|c28e0e|69|70|IN|Great Lakes|53|60|mis
Robert Morris|RMU|001e41|aa182c|70|68|PA|Mid-Atlantic|67|67|youthtowne
Wright State|WRST|046a38|cba052|62|66|OH|Great Lakes|53|62|cedarville
Youngstown State|YSU|ce0e2d|ffffff|78|74|OH|Great Lakes|60|67|youthtowne
@meac|D1
Coppin State|COPP|003056|ffc915|68|66|MD|Mid-Atlantic|48|45|oatlands
Delaware State|DSU|d51c28|ffffff|75|72|DE|Mid-Atlantic|59|58|dreampark
Howard|HOW|003a63|e31837|71|78|DC|Mid-Atlantic|78|75|oatlands
Maryland Eastern Shore|UMES|651d32|ffffff|73|67|MD|Mid-Atlantic|50|54|polegreen
Morgan State|MORG|002d74|ff4e00|67|70|MD|Mid-Atlantic|54|63|oatlands
Norfolk State|NORF|007b5e|fab80a|78|75|VA|Southeast|50|58|polegreen
North Carolina Central|NCCU|862633|ffffff|71|71|NC|Southeast|57|63|wakemed
South Carolina State|SCST|900028|ffffff|67|66|SC|Southeast|50|54|wingate
@bigeast|D1
Creighton|CREI|005ca9|00235d|69|66|NE|Midwest|79|76|ames
DePaul|DEP|003da5|ffffff|72|67|IL|Midwest|69|75|stjames
Marquette|MARQ|003366|ffcc00|70|66|WI|Great Lakes|76|77|dannehl
Seton Hall|HALL|0060a9|ffffff|74|73|NJ|Mid-Atlantic|72|72|vcp
St. John's|SJU|c3002f|011e41|0|73|NY|Northeast|70|74|vcp
Xavier|XAV|0c2340|ffffff|70|69|OH|Great Lakes|72|71|cedarville
@a10|D1
Davidson|DAV|d02139|ffffff|71|72|NC|Southeast|92|72|mcalpine
Dayton|DAY|002f87|d70036|69|72|OH|Great Lakes|79|77|cedarville
Duquesne|DUQ|041e42|ba0c2f|71|69|PA|Mid-Atlantic|74|74|youthtowne
Fordham|FOR|72253d|ffffff|69|61|NY|Northeast|79|79|vcp
George Mason|GMU|215732|ffc72c|74|73|VA|Southeast|66|79|oatlands
George Washington|GW|002d62|e4cf9f|77|69|DC|Mid-Atlantic|82|79|oatlands
La Salle|LAS|003057|f1c400|71|78|PA|Mid-Atlantic|65|64|belmont
Loyola Chicago|LUC|582931|fdb913|81|77|IL|Midwest|71|77|stjames
Rhode Island|URI|68abe8|041e42|74|66|RI|Northeast|72|77|harkness
Richmond|RICH|000066|990000|70|75|VA|Southeast|89|73|polegreen
Saint Joseph's|JOES|9e1b32|ffffff|78|69|PA|Mid-Atlantic|77|76|belmont
Saint Louis|SLU|003da5|ffffff|68|70|MO|Midwest|77|77|principia
St. Bonaventure|SBU|4e3227|fdda24|66|56|NY|Northeast|72|67|houghton
VCU|VCU|000000|ffb300|71|69|VA|Southeast|65|77|polegreen
@cusa|D1
Delaware|DEL|00539f|ffd200|0|72|DE|Mid-Atlantic|76|81|dreampark
Florida International|FIU|081e3f|b6862c|73|72|FL|South|77|84|abbey
Jacksonville State|JVST|ca2026|ffffff|73|72|AL|South|58|64|johnhunt
Kennesaw State|KENN|0b1315|fdbb30|73|72|GA|South|58|73|johnhunt
Liberty|LIB|0a254e|b72025|76|80|VA|Southeast|63|81|salem
Middle Tennessee|MTSU|0066cc|ffffff|80|72|TN|South|62|70|johnhunt
Missouri State|MOST|5e0009|ffffff|0|71|MO|Midwest|62|72|rutledge
New Mexico State|NMSU|7e141b|ffffff|75|73|NM|Mountain|60|70|unm
Sam Houston|SHSU|f56423|000000|73|72|TX|South Central|60|73|watts
Western Kentucky|WKU|b01e24|ffffff|72|72|KY|Southeast|60|71|angelmounds
@southland|D1
East Texas A&M|ETAM|0a2846|edac09|74|73|TX|South Central|52|64|cottonwood
Houston Christian|HCU|062f87|fa4d09|74|73|TX|South Central|59|60|watts
Incarnate Word|UIW|cb333b|ffffff|77|73|TX|South Central|60|65|watts
LSU New Orleans|UNO|461d7c|fdd023|74|73|LA|South Central|54|58|choctaw
Lamar|LAM|e31937|ffffff|74|79|TX|South Central|52|62|watts
McNeese|MCN|00529b|ffd204|74|73|LA|South Central|58|62|watts
Nicholls|NICH|c41230|ffffff|74|73|LA|South Central|59|64|choctaw
Northwestern State|NWST|492f92|f78426|74|73|LA|South Central|55|62|choctaw
Southeastern Louisiana|SELA|215732|ffc72c|74|73|LA|South Central|54|66|choctaw
Stephen F. Austin|SFA|5f259f|ffffff|81|73|TX|South Central|60|69|watts
Texas A&M-Corpus Christi|AMCC|0067c5|ffffff|79|78|TX|South Central|51|61|watts
UT Rio Grande Valley|RGV|f05023|ffffff|74|73|TX|South Central|59|75|watts
@ovc|D1
Eastern Illinois|EIU|004c97|ffffff|68|65|IL|Midwest|62|62|lavern
Lindenwood|LIND|000000|b5a36a|69|66|MO|Midwest|66|64|principia
Morehead State|MORE|005eb8|ffcf00|65|59|KY|Southeast|59|62|angelmounds
SIU Edwardsville|SIUE|d81e05|ffffff|69|66|IL|Midwest|60|69|principia
Southeast Missouri State|SEMO|ce1126|ffffff|70|66|MO|Midwest|67|69|osage
Southern Indiana|USI|002856|cf102d|76|74|IN|Great Lakes|59|65|angelmounds
Tennessee State|TNST|171796|ff0504|69|66|TN|South|52|56|johnhunt
UT Martin|UTM|0d223f|f58220|69|66|TN|South|59|64|osage
Western Illinois|WIU|663399|ffcc00|64|58|IL|Midwest|60|62|detweiller
@bigsky|D1
Eastern Washington|EWU|b7142e|ffffff|68|69|WA|West|54|62|spokane
Idaho|IDHO|eaab00|000000|70|76|ID|West|66|69|colfax
Idaho State|IDST|f47920|000000|77|74|ID|Mountain|54|62|slcrac|1
Portland State|PRST|154734|ffffff|64|68|OR|West|59|70|glendoveer
Southern Utah|SUU|e91d2d|ffffff|77|69|UT|Mountain|66|71|timpanogos|1
Utah Tech|UTU|003058|ba1c21|70|73|UT|West|53|61|timpanogos
@pac12|D1
Fresno State|FRES|c41230|13284c|75|71|CA|West|61|75|woodward
San Diego State|SDSU|c41230|ffffff|0|73|CA|West|79|83|balboa
Texas State|TXST|501214|6a5638|75|75|TX|South Central|59|76|watts
@mw|D1
Grand Canyon|GCU|522398|ffffff|72|71|AZ|West|59|78|toka
Hawaii|HAW|024731|ffffff|0|72|HI|West|65|74|ggp
Nevada|NEV|041e42|ffffff|72|68|NV|Mountain|65|73|arcade|1
San Jose State|SJSU|0038a8|ffb81a|69|65|CA|West|68|79|stanfordgc
UNLV|UNLV|cf0a2c|ffffff|0|59|NV|West|57|73|riverside
@b1g|D1
Illinois|ILL|13294b|ff5f05|74|76|IL|Midwest|83|86|lavern
Maryland|MARY|ce1126|ffffff|0|79|MD|Mid-Atlantic|84|86|oatlands
Nebraska|NEB|d00000|ffffff|65|77|NE|Midwest|68|78|rimrock
Northwestern|NW|582c83|ffffff|0|84|IL|Midwest|94|82|stjames
Ohio State|OSU|ba0c2f|ffffff|76|76|OH|Great Lakes|81|89|obetz
Purdue|PUR|000000|cfb991|80|78|IN|Great Lakes|80|87|lavern
Rutgers|RUTG|cf102d|ffffff|78|77|NJ|Mid-Atlantic|80|86|westwindsor
UCLA|UCLA|2774ae|f2a900|77|78|CA|West|91|87|mtsac
USC|USC|9d2235|ffc72c|0|62|CA|West|90|84|mtsac
@summit|D1
Kansas City|UMKC|004b87|ffc72c|66|63|MO|Midwest|64|67|rimrock
North Dakota|UND|009a44|ffffff|76|78|ND|Midwest|66|71|griak
North Dakota State|NDSU|005643|ffc82e|72|72|ND|Midwest|66|73|griak
Omaha|OMA|000000|d71920|0|64|NE|Midwest|58|68|ames
Oral Roberts|ORU|002462|dac792|75|61|OK|Midwest|61|64|osu
South Dakota|SDAK|ad0000|ffffff|67|68|SD|Midwest|63|69|yankton
South Dakota State|SDST|0032a0|ffd100|77|76|SD|Midwest|64|72|yankton
St. Thomas (Minn.)|STTH|500878|ffffff|71|69|MN|Midwest|73|74|griak
@wcc|D1
Loyola Marymount|LMU|ab0c2f|ffffff|0|67|CA|West|80|75|mtsac
Pacific|PAC|000000|f47920|64|71|CA|West|75|70|arcade
Pepperdine|PEPP|00205c|ee7624|72|66|CA|West|79|72|pierce
Portland|PORT|330072|ffffff|82|78|OR|West|77|73|glendoveer
Saint Mary's|SMC|06315b|d80024|74|68|CA|West|70|66|ggp
San Diego|USD|003b70|75bee9|60|62|CA|West|81|75|balboa
San Francisco|USF|00543c|fdbb30|75|80|CA|West|71|69|ggp
Santa Clara|SCLA|862633|ffffff|72|74|CA|West|85|78|stanfordgc
Seattle U|SEAU|aa0000|ffffff|64|66|WA|West|73|71|chamberscreek
@ne10|D2
Adelphi|ADEL|4f2c1d|ffb500|52|52|NY|East|74|72|liu
American International|AIC|000000|ffb60f|52|52|MA|East|52|52|wickham
Assumption|ASMP|005b99|ffffff|52|52|MA|East|74|67|franklin
Bentley|BENT|000000|1b5faa|52|52|MA|East|86|77|franklin
Franklin Pierce|FPU|a91938|ffffff|52|52|NH|East|63|58|hopkinton
Pace|PACE|00337f|ffc61e|52|52|NY|East|63|68|vcp
Saint Anselm|STA|143e5f|ffffff|52|52|NH|East|79|71|hopkinton
Saint Michael's|SMCV|5e2278|dacd96|52|52|VT|East|73|65|stlawrence
Southern Connecticut State|SCNN|001489|ffffff|52|52|CT|East|58|65|sunkenmeadow
Southern New Hampshire|SNHU|1a326c|fab20b|52|52|NH|East|48|78|hopkinton
@gsc|D2
Alabama-Huntsville|UAH|003da5|ffffff|58|58|AL|South|68|69|johnhunt
Auburn-Montgomery|AUM|000000|f04e39|59|56|AL|South|50|55|johnhunt
Christian Brothers|CBUM|cc092f|a49791|50|55|TN|South|64|57|shelby
Delta State|DLST|00753e|ffffff|0|53|MS|South|58|58|choctaw
Mississippi Christian|MCMS|0c2340|69b3e7|58|57|MS|South|75|64|choctaw
Montevallo|UMON|49176d|ffc423|52|54|AL|South|67|61|johnhunt
Trevecca Nazarene|TREV|66209c|ffffff|53|52|TN|South|63|58|johnhunt
Union (Tenn.)|UU|aa0c31|ffffff|54|56|TN|South|78|67|shelby
West Alabama|UWA|a6192e|ffffff|54|49|AL|South|56|53|choctaw
@gnac|D2
Alaska Fairbanks|UAF|1e59ae|fcd006|52|55|AK|West|52|57|chamberscreek
Central Washington|CWU|ab0032|ffffff|55|60|WA|West|58|67|chamberscreek
Montana State Billings|MSUB|002f5f|f0b310|50|49|MT|West|49|53|amend
Northwest Nazarene|NNU|b51946|ffffff|58|58|ID|West|69|59|colfax
Saint Martin's|SMRT|bf0c26|ffffff|47|50|WA|West|64|59|chamberscreek
Simon Fraser|SFU|cc0633|ffffff|54|57|BC|West|61|60|chamberscreek
Western Oregon|WOU|e31837|ffffff|59|59|OR|West|55|59|ashcreek
@siac|D2
Albany State|ALBS|0039a6|eaab00|0|53|GA|South|48|56|apalachee
Allen|ALLN|004c97|ffd100|52|51|SC|South|49|42|wingate
Benedict|BENE|4c145e|f9d616|52|51|SC|South|55|55|wingate
Central State|CENT|71273d|ffcb00|52|51|OH|South|41|49|cedarville
Clark Atlanta|CAU|ce1126|ffffff|52|51|GA|South|56|57|johnhunt
Edward Waters|EDWA|772583|e87722|52|51|FL|South|45|45|bostick
Fort Valley State|FVSU|003087|eaaa00|52|51|GA|South|56|55|apalachee
Kentucky State|KYST|046a38|ffd100|52|51|KY|South|48|49|khp
Lane|LANE|000080|ffffff|52|51|TN|South|43|41|shelby
LeMoyne-Owen|LOC|421383|988344|52|51|TN|South|45|43|shelby
Miles|MILE|580d69|e2d000|52|51|AL|South|43|44|johnhunt
Morehouse|MOHS|891e31|ffffff|52|0|GA|South|69|62|johnhunt
Savannah State|SAVS|002294|f24d17|52|51|GA|South|52|55|bostick
Spring Hill|SHC|49176d|ffffff|48|46|AL|South|69|59|choctaw
Tuskegee|TUSK|7b0707|f2bd2c|56|51|AL|South|67|61|apalachee
@sac|D2
Anderson (S.C.)|AND|010101|8c714c|65|60|SC|Southeast|76|69|milliken
Carson-Newman|CN|ff671f|0c2340|51|60|TN|Southeast|62|59|milliken
Catawba|CATA|13294e|ffffff|62|65|NC|Southeast|61|56|mcalpine
Coker|COKR|002855|ffc72c|56|56|SC|Southeast|52|50|wingate
Emory & Henry|EH|1b3d75|d5ad28|55|52|VA|Southeast|66|59|salem
Lenoir-Rhyne|LR|89192c|ffffff|60|57|NC|Southeast|61|57|mcalpine
Lincoln Memorial|LMUT|002461|ffffff|59|60|TN|Southeast|63|57|khp
Mars Hill|MHU|002d72|90754d|59|58|NC|Southeast|61|54|milliken
Newberry|NBRY|ce0e2d|ffffff|53|49|SC|Southeast|55|55|milliken
Tusculum|TUSC|ff651c|ffffff|58|53|TN|Southeast|57|49|milliken
UVA Wise|UVAW|d21414|ffffff|56|53|VA|Southeast|64|51|khp
Wingate|WING|00205b|c5b783|69|67|NC|Southeast|55|58|wingate
@lsc|D2
Angelo State|ASTX|245397|f0c33b|55|55|TX|South Central|56|62|lubbock
Cameron|CAM|000000|ffc425|58|55|OK|South Central|46|50|osu
Dallas Baptist|DBU|0b1f2c|c41230|58|60|TX|South Central|65|64|cottonwood
Eastern New Mexico|ENMU|006633|ffffff|55|55|NM|South Central|52|57|lubbock
Lubbock Christian|LCU|10147e|ffffff|53|48|TX|South Central|62|56|lubbock
Midwestern State|MWSU|862633|eaaa00|0|58|TX|South Central|54|60|osu
Oklahoma Christian|OC|660000|cccccc|57|58|OK|South Central|67|65|osu
St. Edward's|SEU|002566|998f4d|54|57|TX|South Central|65|63|watts
Texas A&M International|TAMI|61162d|ffffff|62|54|TX|South Central|63|63|watts
Texas A&M-Kingsville|TAMK|005daa|fcc01f|55|55|TX|South Central|56|62|watts
Texas A&M-Texarkana|TAMT|13294e|7bb0e2|55|55|TX|South Central|51|50|agripark
UT Dallas|UTD|004730|de7008|56|55|TX|South Central|77|82|cottonwood
UT Permian Basin|UTPB|e35205|ffffff|0|55|TX|South Central|53|59|lubbock
UT Tyler|UTT|002f6c|cb6015|55|56|TX|South Central|56|65|cottonwood
West Texas A&M|WT|581818|ffffff|65|66|TX|South Central|57|66|lubbock
Western New Mexico|WNMU|42196f|febe10|52|52|NM|South Central|57|57|unm|1
@gac|D2
Arkansas Tech|ATU|115740|ffcd00|0|56|AR|Central|55|62|agripark
Arkansas-Monticello|UAM|00965e|ffffff|55|52|AR|Central|62|60|choctaw
East Central|ECOK|000000|ff5200|68|56|OK|Central|50|50|osu
Harding|HARD|000000|cbb778|62|54|AR|Central|74|70|shelby
Henderson State|HSU|a91d36|ffffff|0|52|AR|Central|53|52|agripark
Northwestern Oklahoma State|NWOS|000000|cc092f|56|49|OK|Central|54|51|osu
Oklahoma Baptist|OBU|007934|f3cf45|60|56|OK|Central|66|56|osu
Ouachita Baptist|OUAC|552988|ffc627|57|58|AR|Central|72|64|agripark
Southeastern Oklahoma State|SEOK|0033a0|ffdd00|0|54|OK|Central|50|53|osu
Southern Arkansas|SAU|003da5|ffd100|53|52|AR|Central|59|59|choctaw
Southern Nazarene|SNU|891717|ffffff|49|45|OK|Central|59|56|osu
Southwestern Oklahoma State|SWOS|1b365d|ffffff|0|52|OK|Central|58|60|osu
@miaa|D2
Arkansas-Fort Smith|UAFS|002856|ffffff|46|53|AR|Central|55|59|agripark
Central Oklahoma|UCO|003366|ffcc00|0|49|OK|Central|51|61|osu
Emporia State|EMP|000000|bb8d0a|52|51|KS|Central|63|63|rimrock
Fort Hays State|FHSU|000000|f6be00|59|60|KS|Central|59|68|rimrock
Missouri Western|MOWE|000000|ffc700|60|53|MO|Central|52|53|rimrock
Nebraska-Kearney|UNK|004d86|e4a115|62|59|NE|Central|66|68|yankton
Newman|NEWM|051c48|b32d33|53|50|KS|Central|64|56|osu
Northwest Missouri State|NWMS|006a4e|ffffff|65|59|MO|Central|60|64|rimrock
Rogers State|RSU|0c2340|ba0c2f|57|61|OK|Central|49|52|rutledge
Washburn|WBRN|002e5e|ffffff|63|55|KS|Central|61|64|rimrock
@gmac|D2
Ashland|ASHL|5c068c|ffc72c|55|55|OH|Midwest|65|62|kenyon
Findlay|FIND|000000|f47920|55|55|OH|Midwest|67|64|mis
Lake Erie|LEC|113d2a|ffffff|55|55|OH|Midwest|60|52|silvercreek
Malone|MALO|003e7e|ffffff|55|55|OH|Midwest|66|57|silvercreek
Northwood|NWD|093161|0080c3|55|55|MI|Midwest|71|64|forestakers
Ohio Dominican|ODU|000000|ffc72c|55|55|OH|Midwest|61|55|obetz
Thomas More|TMU|00559f|ffffff|55|55|KY|Midwest|60|57|cedarville
Ursuline|URSU|143173|ffdd00|55|55|OH|Midwest|66|55|silvercreek
Walsh|WLSH|6d0020|b6985a|55|55|OH|Midwest|67|60|silvercreek
@peach|D2
Augusta|AUG|002f55|ffffff|62|61|GA|Southeast|58|63|milliken
Clayton State|CLAY|092c74|fc6719|57|54|GA|Southeast|54|57|johnhunt
Columbus State|COLS|003359|c60c30|51|52|GA|Southeast|53|62|apalachee
Flagler|FLAG|a52238|f4811f|62|63|FL|Southeast|62|61|bostick
Georgia College|GCSU|003399|ffffff|60|59|GA|Southeast|66|68|milliken
Georgia Southwestern State|GSW|1c3f7b|c69e29|54|54|GA|Southeast|51|53|apalachee
Lander|LAND|235782|f8e463|55|55|SC|Southeast|60|62|milliken
Middle Georgia State|MGA|633393|ffffff|0|54|GA|Southeast|43|56|apalachee
North Georgia|UNG|002f87|ffc82e|0|57|GA|Southeast|53|64|milliken
USC Aiken|USCA|75263b|ffffff|52|54|SC|Southeast|57|58|milliken
USC Beaufort|USCB|002d62|e0c398|47|47|SC|Southeast|55|54|wingate
@ssc|D2
Barry|BARR|9d1c1f|ffffff|55|56|FL|South|54|54|abbey
Eckerd|ECK|4f868e|00205b|46|54|FL|South|73|66|abbey
Embry-Riddle (Fla.)|ERAU|03539e|ffcb06|63|60|FL|South|71|72|bostick
Florida Southern|FSC|0060a9|ffffff|60|61|FL|South|73|67|abbey
Florida Tech|FIT|770000|ffffff|56|0|FL|South|68|64|abbey
Lynn|LYNN|003da5|ffffff|55|56|FL|South|65|63|abbey
Nova Southeastern|NSU|003893|ffffff|55|59|FL|South|67|70|abbey
Palm Beach Atlantic|PBA|002b5c|ffffff|57|59|FL|South|62|62|abbey
Saint Leo|LEO|205c40|f2a900|55|56|FL|South|55|62|abbey
Tampa|TAMP|000000|c8102e|61|63|FL|South|75|73|abbey
@carolinas|D2
Barton|BART|18468b|ffffff|54|54|NC|Southeast|58|55|wakemed
Belmont Abbey|BAC|ba0c2f|ffffff|56|51|NC|Southeast|62|56|mcalpine
Chowan|CHOW|003087|ffffff|54|54|NC|Southeast|50|43|polegreen
Converse|CONV|3c1053|daaa00|59|55|SC|Southeast|59|53|milliken
Emmanuel (Ga.)|EMUG|f2a900|862633|52|54|GA|Southeast|58|50|milliken
Erskine|ERSK|6f1931|b8a46a|51|54|SC|Southeast|55|47|milliken
Ferrum|FERR|010101|998542|54|54|VA|Southeast|52|48|salem
Francis Marion|FMU|193a80|ffffff|47|54|SC|Southeast|53|56|wingate
King (Tenn.)|KING|cc132c|ffffff|54|54|TN|Southeast|56|53|milliken
Lees-McRae|LMC|2a574a|fcc01c|55|55|NC|Southeast|61|53|milliken
Mount Olive|UMO|005f3e|fec057|57|56|NC|Southeast|57|55|wakemed
North Greenville|NGU|000000|d60036|55|60|SC|Southeast|65|59|milliken
Shorter|SHOR|0068b3|ffffff|54|54|GA|Southeast|57|54|johnhunt
Southern Wesleyan|SWU|0033a0|ffffff|54|52|SC|Southeast|61|56|milliken
UNC Pembroke|UNCP|000000|a67f31|60|62|NC|Southeast|55|62|wingate
Young Harris|YHC|260053|ffffff|61|53|GA|Southeast|57|48|milliken
@nsic|D2
Bemidji State|BEMI|004d44|ffffff|0|54|MN|Central|64|60|griak
Concordia-St. Paul|CSP|002f65|deb407|55|47|MN|Central|61|61|griak
Jamestown|JAME|f2622b|ffffff|54|54|ND|Central|62|57|yankton
Mary (N.D.)|MARN|00539b|f58426|57|62|ND|Central|71|66|yankton
Minnesota Crookston|UMC|7a0019|ffcc33|51|51|MN|Central|57|56|griak
Minnesota State Moorhead|MSUM|a6192e|ffffff|59|53|MN|Central|65|61|griak
Minot State|MINO|006242|ffffff|50|54|ND|Central|60|56|amend
Northern State|NOST|990033|ffcc66|54|54|SD|Central|61|58|yankton
Sioux Falls|USFL|492f91|ffffff|54|55|SD|Central|69|62|yankton
Southwest Minnesota State|SMSU|3a1807|bcaa71|54|54|MN|Central|62|58|yankton
St. Cloud State|SCSU|a10209|ffffff|0|52|MN|Central|54|62|griak
Wayne State (Neb.)|WSCN|000000|fbbf22|52|48|NE|Central|64|63|yankton
@pacwest|D2
Biola|BIOL|c8102e|489fdf|58|63|CA|West|71|69|mtsac
Chaminade|CHAM|004990|ffffff|49|49|HI|West|62|60|ggp
Concordia Irvine|CUI|004c23|fdb724|56|60|CA|West|61|56|mtsac
Dominican (Calif.)|DOMC|000000|ffb81d|53|51|CA|West|75|66|ggp
Hawaii Pacific|HPAC|007298|71b1c8|51|53|HI|West|56|57|ggp
Hawaii-Hilo|UHH|d81e05|ffffff|0|52|HI|West|57|54|ggp
Jessup|JESS|00539f|ffffff|52|54|CA|West|59|57|arcade
Point Loma|PLNU|0e553f|fdb827|0|58|CA|West|76|72|balboa
Vanguard|VANG|003768|ffc522|49|58|CA|West|66|60|mtsac
Westmont|WMNT|810031|ffffff|55|52|CA|West|72|64|pierce
@rmac|D2
Black Hills State|BHSU|006233|ffc726|59|59|SD|South Central|54|56|amend
Chadron State|CHAD|660033|ffffff|49|53|NE|South Central|60|57|harlow
Colorado Christian|CCUC|00416b|fed925|61|61|CO|South Central|71|72|harlow|1
Colorado Mesa|CMSU|5d0022|fed103|60|62|CO|South Central|55|63|timpanogos|1
Fort Lewis|FLC|000066|ffcc33|64|61|CO|South Central|53|55|unm|1
MSU Denver|MSUD|00447c|ffffff|60|55|CO|South Central|45|62|harlow|1
New Mexico Highlands|NMHU|502d7f|ffffff|59|51|NM|South Central|49|49|unm|1
Regis (Colo.)|REGI|002b49|f1c400|55|59|CO|South Central|63|63|harlow|1
South Dakota Mines|SDSM|071d49|b3a369|57|56|SD|South Central|62|60|amend
UCCS|UCCS|000000|cfb87c|63|63|CO|South Central|55|65|monu|1
Westminster (Utah)|WSTU|380e56|bc9b6b|53|52|UT|South Central|72|60|slcrac
@psac|D2
Bloomsburg|BLOM|6e121e|ffdd00|51|61|PA|Atlantic|60|69|bucknell
East Stroudsburg|ESU|db0436|ffffff|60|65|PA|Atlantic|56|62|lehigh
Gannon|GANN|960a2c|f9a72b|55|56|PA|Atlantic|74|68|fredonia
Kutztown|KUTZ|782f40|a49473|60|60|PA|Atlantic|61|67|lehigh
Lock Haven|LHU|7a0026|ffffff|57|55|PA|Atlantic|60|69|lockhaven
Mansfield|MANS|d3103e|ffffff|50|49|PA|Atlantic|60|69|lockhaven
Millersville|MILL|000000|eeb111|0|59|PA|Atlantic|62|66|hershey
PennWest California|PWC|da291c|ffffff|52|56|PA|Atlantic|58|66|youthtowne
PennWest Clarion|PWCL|003366|97824a|0|57|PA|Atlantic|58|66|youthtowne
PennWest Edinboro|PWE|bb131a|ffffff|56|67|PA|Atlantic|58|66|fredonia
Pittsburgh-Johnstown|UPJ|1c2957|cdb87d|47|52|PA|Atlantic|62|61|pennstate
Seton Hill|SHIL|bf0033|fcd06b|51|54|PA|Atlantic|71|64|youthtowne
Shepherd|SHEP|041e42|c0b661|49|48|WV|Atlantic|59|60|oatlands
West Chester|WCUP|540e69|faaa20|63|65|PA|Atlantic|69|76|dreampark
@ciaa|D2
Bluefield State|BLST|092769|c1a458|54|54|WV|Atlantic|50|50|salem
Bowie State|BOWI|1d252c|ffce00|54|54|MD|Atlantic|53|58|oatlands
Claflin|CLAF|000000|cc3727|54|54|SC|Atlantic|61|56|wingate
Elizabeth City State|ECSU|0032a0|ffffff|54|54|NC|Atlantic|60|57|polegreen
Fayetteville State|FSUN|0046ad|ffffff|61|60|NC|Atlantic|52|59|wakemed
Johnson C. Smith|JCSU|002d56|ffcf01|54|54|NC|Atlantic|56|49|mcalpine
Lincoln (Pa.)|LUPA|003366|ff7f00|54|54|PA|Atlantic|60|55|dreampark
Livingstone|LIV|86b0c6|ffffff|54|54|NC|Atlantic|47|42|mcalpine
Shaw|SHAW|671333|f5b544|54|54|NC|Atlantic|44|43|wakemed
Virginia State|VAST|1f3d7b|e05527|54|54|VA|Atlantic|51|59|polegreen
Virginia Union|VUU|8f012d|ffffff|54|54|VA|Atlantic|47|48|polegreen
Winston-Salem State|WSSU|c8102e|ffffff|54|54|NC|Atlantic|58|61|iveyredmon
@cacc|D2
Bridgeport|BPRT|440099|ffffff|52|52|CT|East|53|52|sunkenmeadow
Caldwell|CALD|c8102e|ffffff|52|52|NJ|East|66|60|vcp
Chestnut Hill|CHES|e4002b|fed141|52|52|PA|East|62|54|belmont
Dominican (N.Y.)|DOMN|1e1e1e|c51230|52|52|NY|East|60|52|vcp
Felician|FEL|3e4827|fedb00|52|52|NJ|East|60|58|vcp
Georgian Court|GCUN|06038d|c69214|52|52|NJ|East|69|62|holmdel
Goldey-Beacom|GBC|0c2340|cba052|52|52|DE|East|66|57|dreampark
Holy Family|HFU|00a3e0|ffffff|52|52|PA|East|72|66|belmont
Jefferson|JEFF|152456|58b7dd|52|52|PA|East|72|71|belmont
Post|POST|5e2750|ff8200|52|52|CT|East|49|62|wickham
Wilmington (Del.)|WILU|00964e|fec532|52|52|DE|East|44|56|dreampark
@ccaa|D2
Cal Poly Humboldt|HUM|046a38|ffc72c|54|58|CA|West|54|62|arcade
Cal State Dominguez Hills|CSDH|860038|f0b310|0|55|CA|West|52|65|mtsac
Cal State East Bay|CSEB|d50032|ffffff|53|54|CA|West|56|67|crystal
Cal State LA|CSLA|000000|ffce00|47|47|CA|West|60|73|mtsac
Cal State Monterey Bay|CSMB|002a4e|9e8b50|52|58|CA|West|65|71|stanfordgc
Cal State San Bernardino|CSSB|0065bd|ffffff|0|54|CA|West|58|71|riverside
Cal State San Marcos|CSSM|007ac3|35b7e9|58|59|CA|West|60|71|balboa
Fresno Pacific|FPAC|001f55|fc5d00|56|57|CA|West|63|57|woodward
San Francisco State|SFSU|52247f|ffcc00|51|53|CA|West|56|71|ggp
UC Merced|UCME|002856|daa900|54|54|CA|West|68|74|woodward
@mec|D2
Charleston (W.Va.)|UCWV|992244|ffd200|66|59|WV|Atlantic|61|58|salem
Concord|CONW|862633|ffffff|59|54|WV|Atlantic|54|54|salem
Davis & Elkins|DE|c8102e|ffffff|63|64|WV|Atlantic|57|52|panorama
Fairmont State|FAIM|6f263d|ffffff|54|54|WV|Atlantic|61|63|youthtowne
Frostburg State|FROS|ba0c2f|ffffff|55|55|MD|Atlantic|56|59|oatlands
Glenville State|GLEN|003da5|ffffff|56|58|WV|Atlantic|49|47|youthtowne
Point Park|PPU|6d8d23|fdb813|61|64|PA|Atlantic|61|62|youthtowne
Shawnee State|SSU|00205b|ffffff|58|57|OH|Atlantic|48|51|obetz
West Liberty|WLU|000000|ffcd33|56|52|WV|Atlantic|60|59|youthtowne
West Virginia State|WVSU|000000|c99700|56|56|WV|Atlantic|51|52|salem
West Virginia Wesleyan|WVWC|ff4c00|ffffff|56|59|WV|Atlantic|60|56|youthtowne
Wheeling|WHLG|e31937|ffffff|51|51|WV|Atlantic|56|46|youthtowne
@ecc|D2
D'Youville|DYV|b02424|ffffff|52|52|NY|East|68|62|fredonia
Daemen|DAE|0000ff|ffffff|52|52|NY|East|68|61|fredonia
District of Columbia|UDC|76232f|f1be48|0|52|DC|East|48|53|oatlands
Molloy|MOLL|960423|ffffff|52|52|NY|East|71|69|liu
Queens (N.Y.)|QC|00263e|cb2c30|52|52|NY|East|62|68|vcp
Roberts Wesleyan|RWU|c10230|ffffff|52|52|NY|East|56|51|genesee
St. Thomas Aquinas|STAC|72263d|f5be48|52|52|NY|East|62|57|vcp
Staten Island|CSI|69b3e7|000000|52|52|NY|East|49|61|holmdel
@gliac|D2
Davenport|DAVN|d5160c|ffffff|57|57|MI|Midwest|60|63|calvin
Lake Superior State|LSSU|003f87|ffc61e|57|57|MI|Midwest|61|57|calvin
Northern Michigan|NMU|095339|ffc425|0|57|MI|Midwest|61|67|whitetail
Purdue Northwest|PNW|000000|e6d395|57|57|IN|Midwest|57|61|stjames
Roosevelt|RSVT|008752|72c267|57|57|IL|Midwest|49|55|stjames
Wayne State (Mich.)|WAYN|115e56|c79316|57|57|MI|Midwest|64|73|mis
Wisconsin-Parkside|UWP|004631|ffffff|57|57|WI|Midwest|56|57|dannehl
@glvc|D2
Drury|DRUR|e31837|ffffff|52|52|MO|Midwest|70|61|rutledge
Illinois-Springfield|UIS|0c2340|a89968|52|52|IL|Midwest|62|61|detweiller
Indianapolis|UIND|9d2136|ffffff|52|52|IN|Midwest|66|63|blueriver
Lewis|LEW|ed174d|ffffff|52|52|IL|Midwest|65|65|stjames
Lincoln (Mo.)|LUMO|102548|ffffff|0|52|MO|Midwest|46|47|ganscreek
Maryville (Mo.)|MVL|c8102e|ffffff|52|52|MO|Midwest|65|70|rimrock
McKendree|MCK|470a68|b7970c|52|54|IL|Midwest|63|58|principia
Missouri S&T|MST|154734|ceb888|52|52|MO|Midwest|70|71|ganscreek
Missouri-St. Louis|UMSL|b5121b|eeb211|52|52|MO|Midwest|69|68|principia
Quincy|QUCY|581e00|ffd457|52|52|IL|Midwest|62|52|ganscreek
Rockhurst|ROCK|0046ad|ffffff|52|52|MO|Midwest|75|66|rimrock
Southwest Baptist|SBUM|4a217e|ffffff|52|52|MO|Midwest|59|54|rutledge
Truman|TRU|510c76|ffffff|52|52|MO|Midwest|74|70|ganscreek
Upper Iowa|UIU|0d1030|689cd3|0|52|IA|Midwest|48|52|wartburg
William Jewell|WJC|e4002b|ffffff|52|52|MO|Midwest|74|59|rimrock
@ind-D2|D2
Puerto Rico-Bayamon|UPRB|99ccff|006699|52|52|PR|South|57|53|abbey
Puerto Rico-Mayaguez|UPRM|009cde|ffffff|52|52|PR|South|60|64|abbey
Puerto Rico-Rio Piedras|UPRP|009cde|ffffff|52|52|PR|South|62|65|abbey
`;
