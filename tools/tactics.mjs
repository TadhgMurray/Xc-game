// How each team plan does over many races: team score against everybody running their own race (lower is better), for three kinds of teams.
// node tools/tactics.mjs college 24 lehigh,mtsac            every plan
// node tools/tactics.mjs hs 16 vcp own,front1,with,pull,late   one job with the rest on their own; own,own+up,own+go@.8   a shout, at a part of the way
globalThis.localStorage={getItem(){return null},setItem(){},removeItem(){},key(){},length:0};
let _q=12345;Math.random=()=>{_q=(_q*1103515245+12345)%2147483648;return _q/2147483648};
const R=new URL('../js/',import.meta.url).href;
const D=await import(R+'game/manager.js'),{Race}=await import(R+'sim/race.js'),{COLLEGE_ROWS}=await import(R+'game/programs.js');
const {HS_TEAMS}=await import(R+'data/names.js');
const tier=process.argv[2]||'college', N=+process.argv[3]||24, courses=(process.argv[4]||'').split(',').filter(Boolean);
const PL=(process.argv[5]||'own,pack,out,sit,mark').split(',');
const team=tier==='hs'?HS_TEAMS.Northeast[0]:COLLEGE_ROWS.find(c=>c[0]==='Michigan');
const T0=Date.now();
const kinds={ tight:(x)=>x.forEach((a,i)=>a.pers=['worrier','steady','leader','steady','worrier','grinder','leader'][i]), bold:(x)=>x.forEach((a,i)=>a.pers=['racer','free','racer','grinder','free','racer','steady'][i]), spread:(x)=>x.forEach((a,i)=>{a.pers=['racer','leader','steady','worrier','grinder','free','steady'][i];for(const k of['end','kck','spd'])a.a[k]+=(3-i)*2.2;}), };
for(const c of courses) for(const [kn,f] of Object.entries(kinds)){
  const sum={},ind={};let base=[];
  for(let s=0;s<N;s++){
    const d=D.newDynasty({tier,sex:s%2?'M':'F',region:'Northeast',team,build:'contender',coach:'R'});
    d.seed=1000+s*77; const e={meet:d.sched.filter(x=>x.type==='meet').map(x=>x.meet).find(m=>m.nTeams>14)??d.sched.find(x=>x.type==='meet').meet}; 
    const seven=d.lineup.map(id=>d.roster.find(a=>a.id===id)); const mean=seven.reduce((t,a)=>t+a.a.end,0)/7;
    if(kn!=='spread')for(const a of seven)a.a.end+=(mean-a.a.end)*.7; 
    for(const a of seven)a.buy=.75; f(seven);
    const m={...e.meet,course:c}; const cfg=D.meetSetup(d,m); delete cfg.easy;
    const teams=[...new Set(cfg.entrants.map(x=>x.teamId))].filter(t=>t!==d.team.id);
    const str=t=>cfg.entrants.filter(x=>x.teamId===t).map(x=>D.ovr(x.ath.a)).sort((a,b)=>b-a).slice(0,5).reduce((p,q)=>p+q,0);
    const mine=str(d.team.id), rival=teams.sort((a,b)=>Math.abs(str(a)-mine-4)-Math.abs(str(b)-mine-4))[0];
    for(const k0 of PL){ const [k,s0]=k0.split('+'),[sh,at]=(s0??'').split('@');
      const jobs={}; if(k==='front1')jobs[seven[0].id]={k:'front'}; if(k==='with')seven.slice(4).forEach(a=>jobs[a.id]={k:'with',who:seven[3].id}); if(k==='pull')jobs[seven[2].id]={k:'pull'}; if(k==='late')seven.slice(3).forEach(a=>jobs[a.id]={k:'late'});
      const pk=['front1','with','pull','late'].includes(k)?'own':k;
      const r=new Race({...structuredClone(cfg),seed:5000+s*13,plan:{teamId:d.team.id,k:pk,rival,jobs,shout:sh?{k:sh,at:r0(cfg.distance*(+at||.55)),always:true}:null}}); r.simulateToEnd(.4);
      const ts=r.teamScores().find(t=>t.teamId===d.team.id); (sum[k0]??=[]).push(ts?.score??NaN);
      (ind[k0]??=[]).push(r.runners.filter(x=>x.teamId===d.team.id).reduce((p,x)=>p+x.time,0)/7);
    }}
  const av=a=>a.reduce((p,q)=>p+q,0)/a.length;
  console.log(c.padEnd(18),kn.padEnd(7),PL.map(k=>{const diff=sum[k].map((x,i)=>x-sum[PL[0]][i]);const m=av(diff),se=Math.sqrt(av(diff.map(x=>(x-m)**2))/N);return `${k} ${av(sum[k]).toFixed(0)}(${m>=0?'+':''}${m.toFixed(1)}±${se.toFixed(1)}, ${(av(ind[k])-av(ind[PL[0]])).toFixed(1)}s)`}).join('  '),((Date.now()-T0)/1000).toFixed(0)+'s');
}
function r0(x){return Math.round(x)}
