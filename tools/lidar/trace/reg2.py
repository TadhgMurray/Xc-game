import re,json
R='/home/user/Xc-game/';S='/tmp/harrier-work/'
def ed(p,*subs):
    s=open(p).read()
    for a,b in subs:
        if b in s and a not in b: continue
        assert a in s,(p,a[:70]); s=s.replace(a,b,1)
    open(p,'w').write(s)
old="home of the Roy Griak Invitational until the course closed in 2025"; new="home of the Roy Griak Invitational for 39 years, until the meet moved in 2026"
ed(R+'js/data/xcCourses2.js',(old,new)); ed(S+'tr/griak.meta.json',(old,new),('"rough": 1.0','"rough": 1.02'))
s=open(R+'js/data/xcCourses2.js').read(); i=s.index("id: 'griak'"); s=s[:i]+s[i:].replace('rough: 1,','rough: 1.02,',1).replace('rough: 1.0,','rough: 1.02,',1); open(R+'js/data/xcCourses2.js','w').write(s)
ed(R+'js/game/schedule.js',
 ("courses: ['zimmer', 'rimrock', 'dannehl']","courses: ['zimmer', 'rimrock', 'dannehl', 'griak']"),
 ("big: 'zimmer', conf: 'rimrock'","big: 'griak', conf: 'rimrock'"),
 ("watts: 'Brazos Valley Invitational',\n","watts: 'Brazos Valley Invitational',\n  griak: 'Twin Cities Invitational',\n"),
 ("'ganscreek', 'detweiller', 'obetz']","'ganscreek', 'detweiller', 'obetz', 'mis']"),
 ("invite: 'ganscreek', big: 'lavern'","invite: 'mis', big: 'lavern'"),
 ("Heartland at Madison, Lawrence and","Heartland at Madison, the Twin Cities, Lawrence and"),
 ("the Midwest's state meet at\n// Obetz","the Midwest's opener at Michigan\n// International Speedway, its state meet at Obetz"))
ed(R+'js/game/records.js',("  ['mandria', 'proM'","""  ['mis', 'hsB', 5000, 850.4, 'Dathan Ritzenhein (Rockford)', 'MHSAA Finals record, 2000'],
  ['mis', 'hsG', 5000, 969.5, 'Natasza Dudek (Ann Arbor Pioneer)', 'MHSAA Finals record, 2025'],
  ['griak', 'colM', 8000, 1416.4, 'Habtom Samuel (New Mexico)', 'Winning time, 2023 Roy Griak Invitational'],
  ['griak', 'colW', 6000, 1227.6, 'Greta Karinauskaite (California Baptist)', 'Winning time, 2023 Roy Griak Invitational'],
  ['mandria', 'proM'"""))
