globalThis.localStorage={getItem(){return null},setItem(){},removeItem(){}};const R='/home/user/Xc-game/';
const {readdirSync}=await import('node:fs');const {viewOf}=await import(R+'tools/groundcheck.mjs'),{courseById}=await import(R+'js/data/courses.js'),{loadLidar,lidarPending,lidarOf}=await import(R+'js/render/lidar.js'),{inWater}=await import(R+'js/render/chaseRoads.js'),{ChaseScenery}=await import(R+'js/render/chaseScenery.js');const {rnd:H1}=await import(R+'js/render/pixelGround.js');
let tot=[0,0,0];
for(const f of readdirSync(R+'js/data/osm')){const id=f.slice(0,-3),{OSM}=await import(R+'js/data/osm/'+f);if(!OSM.water)continue;loadLidar(id);for(let k=0;k<200&&lidarPending(id);k++)await new Promise(r=>setTimeout(r,20));const {cv,tr}=viewOf(courseById(id),false);const D=tr.D;
let run=0,edge=1e9;for(let p=0;p<cv.lap;p++){const hw=cv.hwL[p];if([0,-hw,hw].some(o=>{const L=Math.hypot(cv.TX[p],cv.TY[p])||1;return inWater(OSM.water,cv.X[p]+cv.TY[p]/L*o,cv.Y[p]-cv.TX[p]/L*o)}))run++}
const link=cv.link;let ln=0;if(link?.X)for(let k=0;k<link.X.length;k++)if(inWater(OSM.water,link.X[k],link.Y[k]))ln++;
// fans and stakes
const wet0=cv.wetAt;const cnt=()=>{cv._fanM=undefined;let n=0,wet=0;for(let mm=5;mm<D+30;mm++)for(let r=0;r<4;r++){const [side,off]=r?[H1(mm*5+r,723)<.5?-1:1,1.2+r*.8+H1(mm*5+r,724)*.5]:[H1(mm,31)<.5?-1:1,1.1+H1(mm,22)*2.2];if(cv.fanOK(mm,side,off)){n++;const [x,y]=cv.side(cv.at(mm),side*(cv.hw(mm)+off));if(inWater(OSM.water,x,y))wet++}}return[n,wet]};
const scn=Object.create(ChaseScenery.prototype);Object.assign(scn,{cv,sc:cv.sc,th:courseById(id).theme,seed:7});const th=()=>{scn.things=undefined;const T=scn.dayThings();return[T.length,T.filter(t=>inWater(OSM.water,t.x,t.y,2)).length]};
cv.builtAt??=()=>false;const a=cnt(),b=th();cv.wetAt=()=>false;const a0=cnt(),b0=th();let st=0;for(let mm=0;mm<D;mm+=1)for(const s of[-1,1]){const [x,y]=cv.side(cv.at(mm),s*(cv.hw(mm)+.2));if(inWater(OSM.water,x,y,.35))st++}
tot[0]+=a0[1];tot[1]+=b0[1];
console.log(id.padEnd(14),'course in water',run,'m link',ln,'| rope',st,'| fans',a0[1],'->',a[1],'| tents',b0[1],'->',b[1])}
console.log(tot)
