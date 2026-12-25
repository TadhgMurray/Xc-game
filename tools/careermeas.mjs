// What a career's choices do, with no page: node tools/careermeas.mjs summer|choice
globalThis.localStorage={s:{},getItem(k){return this.s[k]??null},setItem(k,v){this.s[k]=String(v)},removeItem(k){delete this.s[k]}};
const R=new URL('../js/',import.meta.url).href;const M=await import(R+'game/manager.js'),{RNG}=await import(R+'util.js'),{HS_TEAMS,COLLEGES}=await import(R+'data/names.js');
const K=await import(R+'game/career.js'),W=await import(R+'game/workouts.js'),A=await import(R+'sim/athlete.js'),T=await import(R+'game/track.js');
const mode=process.argv[2];const seeded=(s,f)=>{const k=Math.random,r=new RNG(s);Math.random=()=>r.next();try{return f()}finally{Math.random=k}};
if(mode==='summer'){for(const tier of ['hs','college']){let hit=0,n=0,sore=0,out=0,quit=0;for(let s=1;s<=25;s++){const d=seeded(s,()=>M.newDynasty({tier,sex:s%2?'M':'F',region:'Northeast',team:tier==='hs'?HS_TEAMS.Northeast[s%8]:COLLEGES[s],build:'contender',coach:'T'}));const n0=d.roster.length;const S=new Set();
 while(M.inSummer(d)){const r=M.advanceWeek(d);for(const a of [...r.sore,...r.injuries])S.add(a.id);quit+=r.quit.length;M.nextWeek(d);}
 n+=n0;hit+=S.size;sore+=d.roster.filter(a=>a.sore).length;out+=d.roster.filter(a=>a.injury).length;}
 console.log(tier,'runners',n/25,'sore or hurt in the summer',(hit/n*100).toFixed(0)+'%','still sore at week 1',(sore/n*100).toFixed(0)+'%','injured',(out/n*100).toFixed(0)+'%','quit per summer',quit/25);}}
if(mode==='choice'){const pol={auto:(c)=>{},base:(c)=>{c.plan.auto=false;c.plan.focus='base'},thresh:(c)=>{c.plan.auto=false;c.plan.focus='threshold'},intervals:(c)=>{c.plan.auto=false;c.plan.focus='intervals'},low:(c)=>{c.plan.auto=false;c.plan.miles=20},high:(c)=>{c.plan.auto=false;c.plan.miles=60},
 yes:(c)=>{const e=W.weekDecision(c,K.thisWeek(c));if(e?.id){const o=Object.keys(W.DECISIONS[e.id].opts)[0];W.choose(c,o)}}, no:(c)=>{const e=W.weekDecision(c,K.thisWeek(c));if(e?.id){const o=Object.keys(W.DECISIONS[e.id].opts)[1];W.choose(c,o)}}};
 for(const [k,f] of Object.entries(pol)){let o=0,sh=0,inj=0,N=12;for(let s=1;s<=N;s++){const c=seeded(s,()=>K.newCareer({sex:'M',talent:'prospect',archetype:'balanced',tactic:'pack',region:'Northeast',school:HS_TEAMS.Northeast[0],seed:s*77}));
  for(let y=0;y<4;y++){while(c.wi<c.sched.length){f(c);if(c.ath.body.flare)K.setNiggleMode(c,'cross');if(c.ath.injury>0){inj++;if(c.ath.body.inj&&!c.ath.body.inj.chosen)K.setRehab(c,'physio');}K.advanceWeek(c);K.nextWeek(c);}if(y<3)K.endSeason(c);}
  o+=A.ovr(c.ath.a);sh+=W.shape5k(c.ath);}
  console.log(k.padEnd(10),'OVR',(o/N).toFixed(1),'5K shape',(sh/N).toFixed(0)+'s','weeks hurt',(inj/N).toFixed(1));}}
