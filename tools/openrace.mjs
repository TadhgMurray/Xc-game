// The trial of starts no wider than the open ground: the same races run with it and without it, and with every runner
// 2 cm to one side for what luck alone does. node tools/openrace.mjs <course> <meters> <division> <races>
import {COURSES} from '../js/data/courses.js';import {Race} from '../js/sim/race.js';import {makeField,scoringFor} from '../js/game/fields.js';import {RNG} from '../js/util.js';import {startOf} from '../js/sim/startWidth.js';
globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};
const [id,D,div,N]=process.argv.slice(2);const C=COURSES.find(c=>c.id===id);
function run(seed,mode){globalThis.OPEN_TRIAL=mode==='open';const f=makeField(new RNG(seed),{divKey:div,nTeams:30});
 const r=new Race({course:C,divKey:div,distance:+D,entrants:f.entrants,teams:f.teams,scoring:scoringFor('college'),seed});
 if(mode==='nudge')for(const q of r.runners)q.l+=0.02;
 const w=r.track.width[0];let a60,a200=r.runners.map(()=>0);
 while(!r.done){r.step(0.1);if(!a60&&r.t>=60)a60=r.runners.map(q=>q.s);r.runners.forEach((q,i)=>{if(!a200[i]&&q.s>=200)a200[i]=r.t})}
 const T=new Map(r.results().map(x=>[x.r.idx,[x.place,x.r.time]]));return{w,a60,a200,ids:r.runners.map(q=>q.idx),T,n:r.runners.length}}
const med=v=>{v=[...v].sort((a,b)=>a-b);return v[v.length>>1]},mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const o={};for(let s=1;s<=+N;s++){const A=run(s,'off');for(const m of['open','nudge']){const B=run(s,m),R=(o[m]??={});const p=(k,v)=>(R[k]??=[]).push(v);
 p('w',B.w);p('w0',A.w);const rk=v=>{const i=v.map((x,j)=>[x,j]).sort((a,b)=>a[0]-b[0]);const q=[];i.forEach(([,j],k)=>q[j]=k);return q};
 p('t200first',Math.min(...B.a200)-Math.min(...A.a200));p('t200med',med(B.a200)-med(A.a200));p('t200last',Math.max(...B.a200)-Math.max(...A.a200));
 const r1=rk(A.a200),r2=rk(B.a200);p('pl200',mean(r1.map((x,i)=>Math.abs(x-r2[i]))));p('gap60med',(Math.max(...B.a60)-med(B.a60))-(Math.max(...A.a60)-med(A.a60)));p('gap60_0',Math.max(...A.a60)-med(A.a60));
 const f=k=>A.ids.map(i=>[A.T.get(i),B.T.get(i)]).filter(x=>x[0]?.[1]&&x[1]?.[1]);const F=f();p('plfin',mean(F.map(([a,b])=>Math.abs(a[0]-b[0]))));
 p('win',Math.min(...F.map(x=>x[1][1]))-Math.min(...F.map(x=>x[0][1])));p('medT',med(F.map(x=>x[1][1]))-med(F.map(x=>x[0][1])));p('lastT',Math.max(...F.map(x=>x[1][1]))-Math.max(...F.map(x=>x[0][1])));p('n',A.n)}}
for(const m in o)console.log(id,D,m,Object.entries(o[m]).map(([k,v])=>k+' '+mean(v).toFixed(1)).join('  '));
