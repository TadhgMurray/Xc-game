src0=open('/tmp/harrier-work/bin/meta4.py').read()
exec(src0[:src0.index("M={\n")])
C8="{ hs: 5000, colM: 8000, colW: 6000, proM: 8000, proW: 6000 }"
C10="{ hs: 5000, colM: 10000, colW: 6000, proM: 10000, proW: 6000 }"
CM='{ hs: 4023, colM: 8000, colW: 6000, proM: 8000, proW: 6000 }'
M={
'fortvan':dict(lat=45.6268,lon=-122.6600,name='Fort Vancouver',place='Vancouver, Washington',country='USA',region='West',
 blurb="Four laps of an old army post above the Columbia River. Down the parade ground in front of Officers Row, over the park road and across the east lawn, then along Fifth Street and back up through the firs to the barracks. Soft grass, a few short slopes, and usually rain.",
 meets='NAIA National Championships 2026 · 2023 · 2019',
 note=W("the 8K of the 2026 NAIA National Championships, four laps from the course map in the championship packet (the route on an aerial photo), registered on the NAIP photo to 0.9 m. That line is drawn wide, 5% longer than the race, so the corners are cut in by up to 25 m to meet the packet's table of measured distances: its nine points fall within 60 m of where it says, and the 8K is 7880 m as traced, stretched 1.5%. The line bends a few meters around trees. The laser scan is from 2005, so trees stand as they did then. "+Q%8),
 dist=C8,rough=1.04,mud=.45,temp=9,weather='overcast',z=20,
 src="2026 NAIA National Championships packet's course map and distance table, traced on the NAIP photo",
 theme=th('firs',"['#8fa4b6', '#dfe2de']","[0.6, 0.22, '#f0ead8']",'#5d7566','conifer','#6b9a48','#84964f','#86694b','')),
'harkness':dict(lat=41.3035,lon=-72.1160,name='Harkness Memorial State Park',place='Waterford, Connecticut',country='USA',region='Northeast',
 blurb="A seaside estate on Long Island Sound. Across the great lawn to the water, up the shore hedge and around the hedgerow, past the carriage house and over the long meadow, then home by the beach road. Open to the wind the whole way.",
 meets='NCAA Division III Mideast Regional 2024 · Connecticut College Invitational',
 note=W("the 8K of the 2024 NCAA Division III Mideast Regional, from Connecticut College's course map (the route on an aerial photo) and its written course description, registered on the NAIP photo to 1 m and traced along the painted line, bent a few meters around trees that the laser scan shows. It is 7884 m as traced, stretched 1.5% to 8 km, and the map's 1, 3 and 4 km marks and the first mile fall within 30 m of where they should. "+Q%8),
 dist=C8,rough=1.02,mud=.25,temp=8,weather='clear',z=8,
 src="Connecticut College's Harkness Park course map and course description, traced on the NAIP photo",
 theme=th('rolling',"['#7fa6cc', '#e2e2d6']","[0.6, 0.24, '#f6ecd4']",'#7c8a7c','autumn','#769a4c','#63834f','#8a7050',', leaves: true')),
'sandersferry':dict(lat=36.2526,lon=-86.6050,name='Sanders Ferry Park',place='Hendersonville, Tennessee',country='USA',region='Southeast',
 blurb="A grass peninsula in Old Hickory Lake. Two laps through the gaps in the tree lines, down to the south field and back along the shore, around the big woodlot and out to the point. Gentle swells all the way, and a long straight finish.",
 meets='Tennessee State Championships 2020 to 2024',
 note=W("the 5K of the 2024 Tennessee state championships (TSSAA), two laps from the team packet's course map, straight arrows on a slightly tilted aerial photo, registered on the NAIP photo to 4 m, up to 9 m by the cove. The line runs midway between the arrows of the two laps, bent a few meters around trees that the laser scan shows. It is 4900 m as traced, stretched 2.0% to 5 km, and the map's two mile marks fall within 60 m of where they should. "+Q%5),
 dist='{ hs: 5000, colM: 5000, colW: 5000, proM: 5000, proW: 5000 }',rough=1.02,mud=.25,temp=11,weather='clear',z=137,
 src="2024 TSSAA state championships team packet's course map, traced on the NAIP photo",
 theme=th('rolling',"['#7fa8d2', '#e8dfca']","[0.6, 0.24, '#f8ecce']",'#7f7450','autumn','#70984a','#788052','#8a7050',', leaves: true')),
'ridges':dict(lat=44.3560,lon=-89.7940,name='The Ridges',place='Wisconsin Rapids, Wisconsin',country='USA',region='Midwest',
 blurb="The Wisconsin state meet, on a golf course cut through the pines. Flat and fast along the top, then off the ridge into the valley, back up, down again to the creek, and a long climb home. Everything is decided on the last hill.",
 meets='Wisconsin State Championships',
 note=W("the 5K of the Wisconsin state championships (WIAA), from the 2024 course map that Mid-State Technical College surveyed (the route on an aerial photo), registered on the NAIP photo to 0.8 m and traced along the painted line, bent a few meters around trees that the laser scan shows. It is 4969 m as traced, stretched 0.6% to 5 km, and the map's ten kilometer and mile marks fall within 25 m of where they should. "+Q%5),
 dist='{ hs: 5000, colM: 5000, colW: 5000, proM: 5000, proW: 5000 }',rough=1.03,mud=.2,temp=6,weather='clear',z=310,
 src="WIAA state championships course map of 2024, surveyed by Mid-State Technical College, traced on the NAIP photo",
 theme=th('pines',"['#7ba4ce', '#e6dfcf']","[0.6, 0.23, '#f8ecd0']",'#6a7a58','conifer','#6a9a46','#86984f','#a08a62','')),
}
LP={'sandersferry':5216};CLEAR={}
exec(src0[src0.index("for i,m in M.items():"):])

p=S+'fortvan.meta.json';m=json.load(open(p));m['elev']='NOAA Digital Coast lidar (Puget Sound Lidar Consortium, 2005)';json.dump(m,open(p,'w'),ensure_ascii=False)
