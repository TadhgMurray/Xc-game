// hsw.mjs id d1 d2 ... : m2 of mapped water within the course's width for a race of each distance, 84 and 220 runners
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const R='/home/user/Xc-game/';const { COURSES } = await import(R+'js/data/courses.js'), { Track } = await import(R+'js/sim/track.js');
const { buildPlan } = await import(R+'js/sim/plan.js'), { startOf } = await import(R+'js/sim/startWidth.js');
const [id,...ds]=process.argv.slice(2);const c=COURSES.find(c=>c.id==id);const O=(await import(R+`js/data/osm/${id}.js`)).OSM;
const W=O.water;const ins=(x,y,r)=>{let k=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[d,e]=r[j];if((b>y)!=(e>y)&&x<(d-a)*(y-b)/(e-b)+a)k=!k}return k};
const rings=W.map(w=>{const n=w[1],r=[];for(let i=0;i<n;i++)r.push([w[2+2*i],w[3+2*i]]);return r});
for(const D of ds)for(const n of[84,220]){const p=buildPlan(c,new Track(c,+D,{startWidth:startOf(n)}));const H=new Set();for(let i=0;i<p.X.length;i+=2){const h=p.hwL[i];for(let u=-h;u<=h;u+=1)for(let v=-h;v<=h;v+=1){const x=Math.round(p.X[i]+u),y=Math.round(p.Y[i]+v);if(Math.hypot(x-p.X[i],y-p.Y[i])<=h)H.add(x*1e5+y)}}
let k=0;for(const q of H){const y=((q%1e5)+1.5e5)%1e5-5e4,x=Math.round((q-y)/1e5);if(rings.some(r=>ins(x,y,r)))k++}console.log(id,D,n,'cells in water',k)}
