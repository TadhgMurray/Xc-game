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
};
// "@conference|division", then its schools: name|short|color|color|men's prestige|women's|state|division region|academics|campus life|
// home course|1 at altitude
export const MORE = `
@uac|D1
Abilene Christian|ACU|4f2170|ffffff|74|72|TX|South Central|65|60|lubbock
Austin Peay|APSU|c41e3a|ffffff|74|72|TN|South|52|60|angelmounds
Central Arkansas|UCA|582c83|ffffff|74|77|AR|South Central|60|66|agripark
Eastern Kentucky|EKU|861f41|ffffff|86|77|KY|Southeast|59|66|khp
Little Rock|UALR|6e2639|ffffff|74|72|AR|South Central|57|55|shelby
North Alabama|UNA|592b8a|ffb92a|74|72|AL|South|62|65|johnhunt
Tarleton State|TAR|4f2d7f|ffffff|74|72|TX|Midwest|56|66|cottonwood
UT Arlington|UTA|0064b1|f58025|77|72|TX|South Central|58|72|cottonwood
West Georgia|UWG|0033a1|db1a21|74|72|GA|South|59|58|johnhunt
@mac|D1
Akron|AKR|041e42|a89968|75|76|OH|Great Lakes|63|64|silvercreek
Ball State|BALL|ba0c2f|ffffff|0|72|IN|Great Lakes|64|73|blueriver
Bowling Green|BGSU|4f2c1d|ff7300|69|80|OH|Great Lakes|67|74|mis
Buffalo|BUF|005bbb|ffffff|75|71|NY|Northeast|72|80|fredonia
Central Michigan|CMU|6a0032|ffc82e|71|75|MI|Great Lakes|62|70|forestakers
Eastern Michigan|EMU|046a38|ffffff|76|74|MI|Great Lakes|56|63|mis
Kent State|KENT|002664|efab00|70|59|OH|Great Lakes|58|69|silvercreek
Miami (Ohio)|MIOH|b61e2e|ffffff|77|73|OH|Great Lakes|76|83|cedarville
Ohio|OHIO|154734|ffffff|74|77|OH|Great Lakes|66|76|obetz
Toledo|TOL|0b2240|ffcd00|84|88|OH|Great Lakes|61|69|mis
UMass|UMSS|881c1c|ffffff|74|72|MA|Northeast|78|84|wickham
Western Michigan|WMU|532e1f|f1c500|0|77|MI|Great Lakes|63|71|calvin
@swac|D1
Alabama A&M|AAMU|660000|ffffff|70|70|AL|South|50|50|johnhunt
Alabama State|ALST|000000|c99700|70|70|AL|South|46|50|johnhunt
Alcorn State|ALCN|512d6d|cc8a00|70|70|MS|South|65|54|choctaw
Arkansas-Pine Bluff|UAPB|000000|eeb310|70|70|AR|South Central|60|47|shelby
Bethune-Cookman|BCU|6f263d|f2a900|70|70|FL|South|50|50|bostick
Florida A&M|FAMU|008344|ffffff|0|70|FL|South|74|65|apalachee
Grambling State|GRAM|000000|ecaa00|70|70|LA|South Central|57|51|choctaw
Jackson State|JKST|002147|008ed6|70|70|MS|South|54|57|choctaw
Mississippi Valley State|MVSU|046a38|ffffff|70|70|MS|South|44|41|choctaw
Prairie View A&M|PV|4f2582|fec325|70|70|TX|South Central|57|62|watts
Southern|SUBR|05356e|ffc72c|70|70|LA|South Central|49|54|choctaw
Texas Southern|TXSO|6f263d|ffffff|70|70|TX|South Central|42|51|watts
@aeast|D1
Albany|UALB|46166b|eeb211|71|70|NY|Northeast|67|72|bowdoin
Binghamton|BING|005a43|ffffff|77|71|NY|Northeast|82|80|bluesky
Bryant|BRY|231f20|b09863|68|75|RI|Northeast|79|73|franklin
Maine|MAIN|003263|b0d7ff|72|73|ME|Northeast|60|68|hopkinton
NJIT|NJIT|cc0000|071d49|71|70|NJ|Mid-Atlantic|73|74|vcp
New Hampshire|UNH|041e42|ffffff|70|67|NH|Northeast|73|79|hopkinton
UMBC|UMBC|000000|fdb515|71|70|MD|Mid-Atlantic|70|73|oatlands
UMass Lowell|UML|0067b1|ffffff|80|70|MA|Northeast|69|75|franklin
Vermont|UVM|005710|ffc20e|69|69|VT|Northeast|78|80|stlawrence
@patriot|D1
American|AMER|005099|ffffff|74|72|DC|Mid-Atlantic|76|74|oatlands
Army|ARMY|2c2a29|d3bc8d|81|80|NY|Northeast|90|74|bowdoin
Boston University|BU|cc0000|ffffff|78|75|MA|Northeast|90|84|franklin
Bucknell|BUCK|003865|ef5b0c|74|72|PA|Mid-Atlantic|87|74|bucknell
Colgate|COLG|821019|ffffff|74|72|NY|Northeast|91|74|genesee
Holy Cross|HC|602d89|ffffff|72|68|MA|Northeast|89|72|franklin
Lafayette|LAF|910029|ffffff|74|72|PA|Mid-Atlantic|87|72|lehigh
Lehigh|LEH|653819|c2a875|74|72|PA|Mid-Atlantic|87|76|lehigh
Loyola Maryland|LOYM|005a3c|ffffff|74|72|MD|Mid-Atlantic|74|71|oatlands
Navy|NAVY|00225b|b5a67c|80|79|MD|Mid-Atlantic|91|75|oatlands
@sunbelt|D1
App State|APP|222222|ffcc00|75|72|NC|Southeast|68|79|mcalpine
Arkansas State|ARST|cc092f|ffffff|70|69|AR|South Central|63|68|shelby
Coastal Carolina|CCU|006f71|ffffff|68|68|SC|Southeast|62|66|wingate
Georgia Southern|GASO|041e42|a99260|0|69|GA|South|59|71|milliken
Georgia State|GAST|0039a6|ffffff|0|69|GA|South|62|69|johnhunt
James Madison|JMU|450084|b3a369|0|70|VA|Southeast|76|83|panorama
Louisiana|UL|ce181e|ffffff|70|69|LA|South Central|58|67|choctaw
Louisiana Tech|LT|003087|cb333b|70|69|LA|South Central|64|69|choctaw
Louisiana-Monroe|ULM|840029|fdb913|70|69|LA|South Central|59|61|choctaw
Marshall|MRSH|00b140|ffffff|70|69|WV|Mid-Atlantic|58|65|obetz
South Alabama|USA|00205b|bf0d3e|70|69|AL|South|63|66|choctaw
Southern Miss|USM|000000|ffd046|0|69|MS|South|58|68|choctaw
Troy|TROY|98002e|ffffff|70|69|AL|South|56|65|apalachee
@big12|D1
Arizona|ARIZ|ab0520|0c234b|81|76|AZ|West|68|84|toka
Baylor|BAY|154734|ffb81c|79|78|TX|South Central|80|81|cottonwood
Cincinnati|CIN|000000|e00122|79|77|OH|Great Lakes|71|84|cedarville
Houston|HOU|c92a39|ffffff|79|78|TX|South Central|67|80|watts
Kansas|KU|0051ba|ffffff|77|68|KS|Midwest|67|80|rimrock
Kansas State|KSU|330a57|ffffff|71|71|KS|Midwest|70|77|rimrock
TCU|TCU|4d1979|ffffff|79|78|TX|South Central|84|81|cottonwood
UCF|UCF|000000|b7a369|0|78|FL|South|78|86|abbey
@sec|D1
Auburn|AUB|03244d|f26522|75|81|AL|South|81|84|johnhunt
Georgia|UGA|ba0c2f|ffffff|83|75|GA|South|85|88|milliken
Kentucky|UK|0033a0|ffffff|79|79|KY|Southeast|68|81|khp
LSU|LSU|461d7c|fdd023|72|82|LA|South Central|69|79|choctaw
Mississippi State|MSST|5d1725|ffffff|78|80|MS|South|69|77|choctaw
Missouri|MIZZ|000000|fdb719|79|84|MO|Midwest|73|83|ganscreek
Oklahoma|OU|841617|f0ebc4|83|79|OK|Midwest|72|81|osu
South Carolina|SC|73000a|ffffff|0|86|SC|Southeast|77|84|wingate
Vanderbilt|VAN|000000|cfae70|71|81|TN|South|94|80|johnhunt
@asun|D1
Bellarmine|BELL|660000|ffffff|70|70|KY|Southeast|71|67|tomsawyer
Florida Gulf Coast|FGCU|004785|ffffff|71|70|FL|South|65|69|abbey
Jacksonville|JU|004e42|c5b783|71|70|FL|South|63|56|bostick
Lipscomb|LIP|331e54|f4aa00|81|83|TN|South|73|67|johnhunt
North Florida|UNF|00246b|ffffff|79|70|FL|South|73|74|bostick
Queens (N.C.)|QUOC|00205b|a89968|71|70|NC|Southeast|67|55|mcalpine
Stetson|STET|006747|ffffff|71|70|FL|South|67|61|abbey
@mvc|D1
Belmont|BEL|00205b|c8102e|73|71|TN|South|69|74|johnhunt
Bradley|BRAD|a50000|ffffff|78|80|IL|Midwest|73|70|detweiller
Drake|DRKE|1b4677|ffffff|73|70|IA|Midwest|74|66|ames
Evansville|EVAN|470a68|ed8b00|66|64|IN|Great Lakes|72|63|angelmounds
Illinois State|ILST|ce142b|ffffff|74|75|IL|Midwest|66|77|detweiller
Indiana State|INST|224e92|ffffff|72|78|IN|Great Lakes|56|59|lavern
Murray State|MURR|002144|ecac00|69|74|KY|Southeast|64|68|osage
Northern Iowa|UNI|500778|ffb500|60|72|IA|Midwest|68|73|wartburg
Southern Illinois|SIU|72253d|ffffff|69|66|IL|Midwest|63|69|osage
UIC|UIC|001e62|d50032|76|63|IL|Midwest|64|74|stjames
Valparaiso|VALP|5c3000|ffe300|68|69|IN|Great Lakes|69|65|stjames
@acc|D1
Boston College|BC|8c2232|dbcca6|79|84|MA|Northeast|90|81|franklin
California|CAL|041e42|ffc72c|74|78|CA|West|92|89|ggp
Clemson|CLEM|f56600|522d80|75|85|SC|Southeast|85|86|milliken
Georgia Tech|GT|b39051|003057|78|82|GA|South|92|86|johnhunt
Miami (Fla.)|MIA|005030|f05a00|79|80|FL|South|86|79|abbey
Pittsburgh|PITT|003594|ffb81c|79|81|PA|Mid-Atlantic|81|85|youthtowne
SMU|SMU|cc0035|ffffff|0|83|TX|South Central|80|78|cottonwood
Virginia Tech|VT|861f41|e87722|84|84|VA|Southeast|81|87|salem
@ivy|D1
Brown|BRWN|4e3629|ffffff|73|74|RI|Northeast|96|81|franklin
Dartmouth|DART|00693e|ffffff|76|75|NH|Northeast|96|78|hopkinton
@bigwest|D1
Cal Poly|CP|154734|f8e08e|75|78|CA|West|86|85|woodward
Cal State Bakersfield|CSUB|003594|ffc72c|0|65|CA|West|56|64|pierce
Cal State Fullerton|CSUF|00244e|ff7900|70|73|CA|West|66|82|mtsac
Cal State Northridge|CSUN|ce1126|ffffff|67|65|CA|West|59|76|pierce
California Baptist|CALB|002554|a07400|81|80|CA|West|64|69|riverside
Long Beach State|LBSU|000000|ecaa00|70|66|CA|West|73|80|mtsac
Sacramento State|SAC|043927|c4b581|66|72|CA|West|58|73|arcade
UC Irvine|UCI|0c2340|ffc72c|69|76|CA|West|86|86|mtsac
UC Riverside|UCR|003da5|ffb81c|70|70|CA|West|72|81|riverside
UC San Diego|UCSD|182b49|ffcd00|73|75|CA|West|85|87|balboa
UC Santa Barbara|UCSB|003660|febc11|69|74|CA|West|84|84|pierce
Utah Valley|UVU|275d38|ffffff|81|81|UT|Mountain|56|69|timpanogos|1
@caa|D1
Campbell|CAMP|000000|fb471f|73|67|NC|Southeast|63|61|wakemed
Charleston|COFC|772432|c6bc89|71|71|SC|Southeast|70|71|wingate
Elon|ELON|73000a|b59a57|71|75|NC|Southeast|79|77|iveyredmon
Hampton|HAMP|265198|ffffff|73|62|VA|Southeast|70|65|polegreen
Hofstra|HOF|003591|fdc82f|78|63|NY|Northeast|70|69|liu
Monmouth|MONM|041e42|ffffff|73|69|NJ|Mid-Atlantic|71|70|holmdel
North Carolina A&T|NCAT|004684|fdb927|73|69|NC|Southeast|66|67|iveyredmon
Northeastern|NE|d41b2c|ffffff|75|73|MA|Northeast|92|84|franklin
Stony Brook|SBRK|990000|ffffff|76|70|NY|Northeast|78|80|sunkenmeadow
Towson|TOW|000000|ffbb00|0|69|MD|Mid-Atlantic|67|76|oatlands
UNC Wilmington|UNCW|006666|ffd600|73|69|NC|Southeast|73|77|wakemed
William & Mary|WM|004e38|b79257|77|74|VA|Southeast|87|79|polegreen
@metro|D1
Canisius|CAN|0e2756|ffba00|68|67|NY|Northeast|68|59|fredonia
Fairfield|FAIR|e0143e|ffffff|67|66|CT|Northeast|86|76|sunkenmeadow
Iona|IONA|661e2b|eaaf0f|85|72|NY|Northeast|64|62|vcp
Manhattan|MAN|00703c|a39161|68|62|NY|Northeast|70|66|vcp
Marist|MRST|c8102e|ffffff|71|69|NY|Northeast|80|75|bowdoin
Merrimack|MRMK|003768|f1c400|65|65|MA|Northeast|72|68|franklin
Mount St. Mary's|MSM|002f6c|84754e|68|67|MD|Mid-Atlantic|67|60|bigspring
Niagara|NIAG|582c83|ffffff|59|59|NY|Northeast|66|64|fredonia
Quinnipiac|QUIN|0a2240|ffb819|64|77|CT|Northeast|77|76|wickham
Rider|RID|981e32|ffffff|68|67|NJ|Mid-Atlantic|67|64|westwindsor
Sacred Heart|SHU|cd1041|ffffff|62|68|CT|Northeast|76|75|sunkenmeadow
Saint Peter's|PETE|003c71|ffffff|68|67|NJ|Mid-Atlantic|62|59|vcp
Siena|SIE|006b54|fcc917|73|67|NY|Northeast|75|70|bowdoin
@nec|D1
Central Connecticut|CCSU|1a4784|ffffff|71|64|CT|Northeast|60|63|wickham
Chicago State|CHST|006666|ffffff|70|67|IL|Midwest|46|40|stjames
Fairleigh Dickinson|FDU|72293c|ffffff|70|67|NJ|Mid-Atlantic|60|59|vcp
LIU|LIU|69b3e7|000000|70|67|NY|Northeast|63|66|vcp
Le Moyne|LEM|00452a|fff30d|70|67|NY|Northeast|69|65|genesee
Mercyhurst|MERC|0f4f44|ffffff|70|67|PA|Mid-Atlantic|66|61|fredonia
New Haven|NHVN|004b8d|ffc425|70|67|CT|Northeast|70|66|sunkenmeadow
Stonehill|STNH|2f2975|ffffff|70|64|MA|Northeast|76|68|franklin
Wagner|WAG|004331|ffffff|70|67|NY|Northeast|66|61|holmdel
@bigsouth|D1
Charleston Southern|CHSO|002855|a89968|76|71|SC|Southeast|58|58|wingate
Gardner-Webb|GWEB|bb0000|ffffff|69|69|NC|Southeast|60|54|milliken
High Point|HIPT|330072|ffffff|74|78|NC|Southeast|72|71|iveyredmon
Longwood|LONG|002147|ffffff|63|69|VA|Southeast|65|64|panorama
Presbyterian|PRES|0060a9|ffffff|69|69|SC|Southeast|64|51|milliken
Radford|RAD|c2011b|ffffff|67|70|VA|Southeast|57|61|salem
UNC Asheville|UNCA|003da5|ffffff|74|74|NC|Southeast|59|59|milliken
USC Upstate|UPST|00833e|ffffff|66|64|SC|Southeast|57|55|milliken
Winthrop|WIN|660000|f0b323|60|65|SC|Southeast|61|60|mcalpine
@american|D1
Charlotte|CHAR|005035|a49665|77|76|NC|Southeast|68|79|mcalpine
East Carolina|ECU|582c83|ffc72c|74|72|NC|Southeast|64|75|wakemed
Florida Atlantic|FAU|003366|cc0000|74|72|FL|South|68|76|abbey
Memphis|MEM|004991|ffffff|74|72|TN|South|61|67|shelby
North Texas|UNT|00853e|ffffff|74|72|TX|South Central|66|78|cottonwood
South Florida|SFLA|006747|cfc493|74|72|FL|South|78|84|abbey
Temple|TEM|990033|ffffff|74|72|PA|Mid-Atlantic|71|80|belmont
UAB|UAB|1a5632|fdb913|0|72|AL|South|66|74|johnhunt
@socon|D1
Chattanooga|UTC|00386b|e0aa0f|72|71|TN|South|62|68|johnhunt
East Tennessee State|ETSU|00053e|ffc72c|72|71|TN|South|61|67|milliken
Furman|FUR|582c83|ffffff|80|79|SC|Southeast|79|66|milliken
Mercer|MER|000000|cb5307|72|71|GA|South|73|70|apalachee
Samford|SAMF|0c2340|ba0c2f|72|71|AL|South|75|74|johnhunt
Tennessee Tech|TNTC|4f2984|ffdd00|72|71|TN|South|63|67|johnhunt
The Citadel|CIT|002856|7badd3|72|71|SC|Southeast|84|68|wingate
UNC Greensboro|UNCG|0f2044|ffb71b|72|71|NC|Southeast|61|71|iveyredmon
VMI|VMI|ae122a|ffd619|72|71|VA|Southeast|74|64|salem
Western Carolina|WCAR|592c88|b9975b|72|68|NC|Southeast|64|70|milliken
Wofford|WOFF|282829|8a6e4b|72|71|SC|Southeast|81|68|milliken
@horizon|D1
Cleveland State|CLEV|006a4d|ffffff|0|61|OH|Great Lakes|58|65|silvercreek
Detroit Mercy|DETM|a6093d|ffffff|72|69|MI|Great Lakes|74|68|mis
Green Bay|UWGB|006a4d|ffffff|72|66|WI|Great Lakes|56|61|zimmer
IU Indianapolis|IUIN|990000|f1be48|75|70|IN|Great Lakes|61|68|blueriver
Milwaukee|MILW|222222|ffb81c|64|64|WI|Great Lakes|56|68|dannehl
Northern Illinois|NIU|ba0c2f|ffffff|0|68|IL|Midwest|59|64|stjames
Northern Kentucky|NKU|000000|ffc82e|73|66|KY|Southeast|63|65|cedarville
Oakland|OAK|000000|b59a57|68|73|MI|Great Lakes|62|70|forestakers
Purdue Fort Wayne|PFW|000000|c28e0e|69|70|IN|Great Lakes|53|56|mis
Robert Morris|RMU|001e41|aa182c|70|68|PA|Mid-Atlantic|66|65|youthtowne
Wright State|WRST|046a38|cba052|62|66|OH|Great Lakes|52|59|cedarville
Youngstown State|YSU|ce0e2d|ffffff|78|74|OH|Great Lakes|60|65|youthtowne
@meac|D1
Coppin State|COPP|003056|ffc915|68|66|MD|Mid-Atlantic|49|40|oatlands
Delaware State|DSU|d51c28|ffffff|75|72|DE|Mid-Atlantic|60|54|dreampark
Howard|HOW|003a63|e31837|71|78|DC|Mid-Atlantic|78|74|oatlands
Maryland Eastern Shore|UMES|651d32|ffffff|73|67|MD|Mid-Atlantic|49|50|polegreen
Morgan State|MORG|002d74|ff4e00|67|70|MD|Mid-Atlantic|54|60|oatlands
Norfolk State|NORF|007b5e|fab80a|78|75|VA|Southeast|50|54|polegreen
North Carolina Central|NCCU|862633|ffffff|71|71|NC|Southeast|56|61|wakemed
South Carolina State|SCST|900028|ffffff|67|66|SC|Southeast|49|49|wingate
@bigeast|D1
Creighton|CREI|005ca9|00235d|69|66|NE|Midwest|78|76|ames
DePaul|DEP|003da5|ffffff|72|67|IL|Midwest|68|75|stjames
Marquette|MARQ|003366|ffcc00|70|66|WI|Great Lakes|75|77|dannehl
Seton Hall|HALL|0060a9|ffffff|74|73|NJ|Mid-Atlantic|71|71|vcp
St. John's|SJU|c3002f|011e41|0|73|NY|Northeast|69|74|vcp
Xavier|XAV|0c2340|ffffff|70|69|OH|Great Lakes|70|70|cedarville
@a10|D1
Davidson|DAV|d02139|ffffff|71|72|NC|Southeast|93|71|mcalpine
Dayton|DAY|002f87|d70036|69|72|OH|Great Lakes|78|77|cedarville
Duquesne|DUQ|041e42|ba0c2f|71|69|PA|Mid-Atlantic|73|74|youthtowne
Fordham|FOR|72253d|ffffff|69|61|NY|Northeast|79|79|vcp
George Mason|GMU|215732|ffc72c|74|73|VA|Southeast|66|79|oatlands
George Washington|GW|002d62|e4cf9f|77|69|DC|Mid-Atlantic|82|80|oatlands
La Salle|LAS|003057|f1c400|71|78|PA|Mid-Atlantic|63|61|belmont
Loyola Chicago|LUC|582931|fdb913|81|77|IL|Midwest|71|77|stjames
Rhode Island|URI|68abe8|041e42|74|66|RI|Northeast|72|77|harkness
Richmond|RICH|000066|990000|70|75|VA|Southeast|89|73|polegreen
Saint Joseph's|JOES|9e1b32|ffffff|78|69|PA|Mid-Atlantic|76|76|belmont
Saint Louis|SLU|003da5|ffffff|68|70|MO|Midwest|76|77|principia
St. Bonaventure|SBU|4e3227|fdda24|66|56|NY|Northeast|71|65|houghton
VCU|VCU|000000|ffb300|71|69|VA|Southeast|64|77|polegreen
@cusa|D1
Delaware|DEL|00539f|ffd200|0|72|DE|Mid-Atlantic|75|82|dreampark
Florida International|FIU|081e3f|b6862c|73|72|FL|South|77|85|abbey
Jacksonville State|JVST|ca2026|ffffff|73|72|AL|South|58|61|johnhunt
Kennesaw State|KENN|0b1315|fdbb30|73|72|GA|South|59|72|johnhunt
Liberty|LIB|0a254e|b72025|76|80|VA|Southeast|62|82|salem
Middle Tennessee|MTSU|0066cc|ffffff|80|72|TN|South|62|69|johnhunt
Missouri State|MOST|5e0009|ffffff|0|71|MO|Midwest|62|71|rutledge
New Mexico State|NMSU|7e141b|ffffff|75|73|NM|Mountain|59|68|unm
Sam Houston|SHSU|f56423|000000|73|72|TX|South Central|60|71|watts
Western Kentucky|WKU|b01e24|ffffff|72|72|KY|Southeast|60|69|angelmounds
@southland|D1
East Texas A&M|ETAM|0a2846|edac09|74|73|TX|South Central|52|61|cottonwood
Houston Christian|HCU|062f87|fa4d09|74|73|TX|South Central|58|57|watts
Incarnate Word|UIW|cb333b|ffffff|77|73|TX|South Central|59|62|watts
LSU New Orleans|UNO|461d7c|fdd023|74|73|LA|South Central|53|54|choctaw
Lamar|LAM|e31937|ffffff|74|79|TX|South Central|52|58|watts
McNeese|MCN|00529b|ffd204|74|73|LA|South Central|58|59|watts
Nicholls|NICH|c41230|ffffff|74|73|LA|South Central|58|61|choctaw
Northwestern State|NWST|492f92|f78426|74|73|LA|South Central|54|59|choctaw
Southeastern Louisiana|SELA|215732|ffc72c|74|73|LA|South Central|54|63|choctaw
Stephen F. Austin|SFA|5f259f|ffffff|81|73|TX|South Central|60|67|watts
Texas A&M-Corpus Christi|AMCC|0067c5|ffffff|79|78|TX|South Central|51|58|watts
UT Rio Grande Valley|RGV|f05023|ffffff|74|73|TX|South Central|58|74|watts
@ovc|D1
Eastern Illinois|EIU|004c97|ffffff|68|65|IL|Midwest|62|59|lavern
Lindenwood|LIND|000000|b5a36a|69|66|MO|Midwest|66|62|principia
Morehead State|MORE|005eb8|ffcf00|65|59|KY|Southeast|59|59|angelmounds
SIU Edwardsville|SIUE|d81e05|ffffff|69|66|IL|Midwest|60|68|principia
Southeast Missouri State|SEMO|ce1126|ffffff|70|66|MO|Midwest|66|67|osage
Southern Indiana|USI|002856|cf102d|76|74|IN|Great Lakes|58|63|angelmounds
Tennessee State|TNST|171796|ff0504|69|66|TN|South|52|52|johnhunt
UT Martin|UTM|0d223f|f58220|69|66|TN|South|59|61|osage
Western Illinois|WIU|663399|ffcc00|64|58|IL|Midwest|60|59|detweiller
@bigsky|D1
Eastern Washington|EWU|b7142e|ffffff|68|69|WA|West|54|59|spokane
Idaho|IDHO|eaab00|000000|70|76|ID|West|65|68|colfax
Idaho State|IDST|f47920|000000|77|74|ID|Mountain|54|58|slcrac|1
Portland State|PRST|154734|ffffff|64|68|OR|West|58|68|glendoveer
Southern Utah|SUU|e91d2d|ffffff|77|69|UT|Mountain|65|70|timpanogos|1
Utah Tech|UTU|003058|ba1c21|70|73|UT|West|53|58|timpanogos
@pac12|D1
Fresno State|FRES|c41230|13284c|75|71|CA|West|60|74|woodward
San Diego State|SDSU|c41230|ffffff|0|73|CA|West|79|83|balboa
Texas State|TXST|501214|6a5638|75|75|TX|South Central|59|75|watts
@mw|D1
Grand Canyon|GCU|522398|ffffff|72|71|AZ|West|59|78|toka
Hawaii|HAW|024731|ffffff|0|72|HI|West|64|73|ggp
Nevada|NEV|041e42|ffffff|72|68|NV|Mountain|65|72|arcade|1
San Jose State|SJSU|0038a8|ffb81a|69|65|CA|West|67|80|stanfordgc
UNLV|UNLV|cf0a2c|ffffff|0|59|NV|West|56|72|riverside
@b1g|D1
Illinois|ILL|13294b|ff5f05|74|76|IL|Midwest|83|88|lavern
Maryland|MARY|ce1126|ffffff|0|79|MD|Mid-Atlantic|84|88|oatlands
Nebraska|NEB|d00000|ffffff|65|77|NE|Midwest|68|78|rimrock
Northwestern|NW|582c83|ffffff|0|84|IL|Midwest|95|83|stjames
Ohio State|OSU|ba0c2f|ffffff|76|76|OH|Great Lakes|81|91|obetz
Purdue|PUR|000000|cfb991|80|78|IN|Great Lakes|81|88|lavern
Rutgers|RUTG|cf102d|ffffff|78|77|NJ|Mid-Atlantic|80|88|westwindsor
UCLA|UCLA|2774ae|f2a900|77|78|CA|West|92|89|mtsac
USC|USC|9d2235|ffc72c|0|62|CA|West|90|85|mtsac
@summit|D1
Kansas City|UMKC|004b87|ffc72c|66|63|MO|Midwest|63|65|rimrock
North Dakota|UND|009a44|ffffff|76|78|ND|Midwest|65|70|griak
North Dakota State|NDSU|005643|ffc82e|72|72|ND|Midwest|65|73|griak
Omaha|OMA|000000|d71920|0|64|NE|Midwest|58|66|ames
Oral Roberts|ORU|002462|dac792|75|61|OK|Midwest|60|62|osu
South Dakota|SDAK|ad0000|ffffff|67|68|SD|Midwest|62|67|yankton
South Dakota State|SDST|0032a0|ffd100|77|76|SD|Midwest|63|71|yankton
St. Thomas (Minn.)|STTH|500878|ffffff|71|69|MN|Midwest|72|74|griak
@wcc|D1
Loyola Marymount|LMU|ab0c2f|ffffff|0|67|CA|West|80|75|mtsac
Pacific|PAC|000000|f47920|64|71|CA|West|74|69|arcade
Pepperdine|PEPP|00205c|ee7624|72|66|CA|West|78|72|pierce
Portland|PORT|330072|ffffff|82|78|OR|West|75|73|glendoveer
Saint Mary's|SMC|06315b|d80024|74|68|CA|West|69|64|ggp
San Diego|USD|003b70|75bee9|60|62|CA|West|81|75|balboa
San Francisco|USF|00543c|fdbb30|75|80|CA|West|71|68|ggp
Santa Clara|SCLA|862633|ffffff|72|74|CA|West|85|79|stanfordgc
Seattle U|SEAU|aa0000|ffffff|64|66|WA|West|72|70|chamberscreek
`;
