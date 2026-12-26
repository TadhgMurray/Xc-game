// barriers, km boards, start arch, houses, venue blocks and landmarks standing in open water, every course
globalThis.localStorage={getItem(){return null},setItem(){},removeItem(){}};const R='/home/user/Xc-game/';
const {readdirSync}=await import('node:fs');const {viewOf}=await import(R+'tools/groundcheck.mjs'),{courseById}=await import(R+'js/data/courses.js'),{loadLidar,lidarPending}=await import(R+'js/render/lidar.js'),{inWater}=await import(R+'js/render/chaseRoads.js'),{placeLandmarks}=await import(R+'js/render/landmarks.js'),{AERIALS}=await import(R+'js/data/aerials.js').catch(()=>({AERIALS:{}}));
const inP=(p,x,y)=>{let c=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])c=!c;return c};
const share=(W,p)=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<p.length;i+=2){x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])}let n=0,w=0;for(let a=.5;a<20;a++)for(let b=.5;b<20;b++){const x=x0+(x1-x0)*a/20,y=y0+(y1-y0)*b/20;if(inP(p,x,y)){n++;if(inWater(W,x,y))w++}}return[w/(n||1),(x0+x1)/2,(y0+y1)/2,(x1-x0),(y1-y0)]};
let N=0;for(const f of readdirSync(R+'js/data/osm')){const id=f.slice(0,-3),{OSM}=await import(R+'js/data/osm/'+f);if(!OSM.water)continue;N++;const c=courseById(id);loadLidar(id);for(let k=0;k<200&&lidarPending(id);k++)await new Promise(r=>setTimeout(r,20));
const {cv,tr}=viewOf(c,false),D=tr.D,W=OSM.water;let bar=0,km=0,arch=0;
for(let m=D-150;m<D+25;m+=.5)for(const s of[-1,1]){const [x,y]=cv.side(cv.at(m),s*(cv.hw(m)+.2));if(inWater(W,x,y))bar++}
for(let m=1000;m<D;m+=1000)for(const s of[-1,1]){const [x,y]=cv.side(cv.at(m),s*(cv.hw(m)+1.2));if(inWater(W,x,y))km++}
for(const s of[-1,1]){const [x,y]=cv.side(cv.at(0),s*(cv.hw(-.5)+.7));if(inWater(W,x,y))arch++}
const lm=placeLandmarks(c,cv).filter(l=>inWater(W,l.x,l.y)).map(l=>l.kind);
const near=p=>{let b=1e9;for(let q=0;q<cv.lap;q+=5)b=Math.min(b,Math.hypot(cv.X[q]-p[1],cv.Y[q]-p[2]));return b};
const bl=(OSM.blds??[]).map(b=>share(W,b.slice(1,1+2*((b.length-1)>>1)))).filter(s=>s[0]>.05).map(s=>`${(s[0]*100).toFixed(0)}% @${s[1].toFixed(0)},${s[2].toFixed(0)} ${s[3].toFixed(0)}x${s[4].toFixed(0)}m, ${near(s).toFixed(0)} m off`);
if(bar||km||arch||lm.length||bl.length)console.log(id,'barrier',bar,'km',km,'arch',arch,'landmarks',lm.join(),'| houses',bl.length,bl.slice(0,8).join(' ; '))}
console.log(N,'courses with water checked');
