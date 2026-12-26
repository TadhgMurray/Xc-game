globalThis.localStorage={getItem(){return null},setItem(){}};
const R='/home/user/Xc-game/js/';const {PAVED}=await import(R+'data/paved.js'),{courseById}=await import(R+'data/courses.js'),{ROUTES}=await import(R+'data/routes.js'),{buildPlan}=await import(R+'sim/plan.js'),{Track}=await import(R+'sim/track.js');
const hit=(a,b,c,d)=>{const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0};
for(const id of process.argv[2]?process.argv[2].split(','):Object.keys(PAVED)){const c=courseById(id);if(!c)continue;const p=buildPlan(c,new Track(c,c.lap,{startWidth:50})),{k,ox,oy}=p.placed;
 const L=[['lap',Array.from({length:p.lap},(_,i)=>[p.X[i],p.Y[i],i])]];for(const q of ROUTES[id]?.pieces??[]){const w=[];for(let i=0;i<q[3].length;i+=2)w.push([q[3][i]*k+ox,-q[3][i+1]*k+oy,i/2]);L.push([q[0],w])}
 const terr=(m)=>c.s.find(s=>m>=s[0]&&m<s[1])?.[3];
 for(const g of PAVED[id].ground??[]){if(!g.way||g.over)continue;for(let i=1;i<g.way.length;i++)for(const [n,W] of L){let last=-99;for(let j=1;j<W.length;j++)if(hit(g.way[i-1],g.way[i],W[j-1],W[j])){if(j-last>20)console.log(id,g.surf,n,'at',Math.round(W[j][2]*(n==='lap'?c.lap/p.lap:1)),n==='lap'?terr(j):'',g.way[0].slice(0,2).join());last=j}}}}
