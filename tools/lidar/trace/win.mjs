const R='/home/user/Xc-game/js/';const {courseById,raceDistance,courseStats}=await import(R+'data/courses.js');const {RNG}=await import(R+'util.js');
import fs from 'node:fs';const t=fs.readFileSync('/home/user/Xc-game/tests/courses.test.js','utf8');
const im=[...t.matchAll(/^const \{[^\n]*await import[^\n]*/gm)].map(m=>m[0].replace("'../js/","'/home/user/Xc-game/js/"));
const fn=t.match(/function champWinner[\s\S]*?\n}\n/)[0];fs.writeFileSync('/tmp/harrier-work/work/win_.mjs',"import fs from 'node:fs';\n"+im.join('\n')+'\n'+fn+'\nexport {champWinner};');
const {champWinner:w}=await import('/tmp/harrier-work/work/win_.mjs');
const f=s=>`${Math.floor(s/60)}:${(s%60).toFixed(1).padStart(4,'0')}`;
for(const a of process.argv.slice(2)){const [id,div,lv,D]=a.split(',');const c=courseById(id);console.log(id,div,lv,D||raceDistance(c,div),f(w(id,div,D?+D:null,+lv)),JSON.stringify(courseStats(c)));}
