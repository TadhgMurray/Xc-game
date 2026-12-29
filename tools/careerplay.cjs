// Play a career as a player would, click by click, and count the clicks: runner or coach, on a phone or a desktop.
//   node tools/careerplay.cjs --mode runner|coach --vp phone|desk --tier hs|college --sex M|F --talent prospect --seed 1 --max 200 --out dir
// Every race is simulated. Saves in --out: a picture and the saved games (NNN.save.json) a step, log.txt and sum.json.
const { chromium } = require('playwright');const fs=require('fs');
const { serve } = require('./pagekit.cjs');
// node drive.cjs --mode runner|coach --vp phone|desk --sex M --talent prospect --max 900 --out dir --tier hs --seasons N
const A={};process.argv.slice(2).forEach((x,i,a)=>{if(x.startsWith('--'))A[x.slice(2)]=a[i+1];});
const o={mode:'runner',vp:'phone',sex:'M',talent:'prospect',max:'900',out:'out',tier:'hs',seasons:'99',root:require('path').join(__dirname,'..'),cpu:'1',...A};
(async()=>{
 const S=await serve(o.root),b=await chromium.launch();
 const phone=o.vp==='phone';
 const ctx=await b.newContext(phone?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1366,height:768},deviceScaleFactor:1});
 const pg=await ctx.newPage();fs.mkdirSync(o.out,{recursive:true});
 const log=fs.createWriteStream(o.out+'/log.txt'),errs=[];
 pg.on('pageerror',e=>{errs.push('PAGEERR '+e.message+' '+(e.stack||'').split('\n')[1]);log.write('PAGEERR '+e.stack+'\n');});
 pg.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|404/.test(m.text())){errs.push(m.text().slice(0,300));log.write('CONSOLE '+m.text()+'\n');}});
 await pg.route(/googleapis|gstatic/,x=>x.abort());
 await pg.addInitScript((s)=>{let a=s>>>0;Math.random=()=>{a=(a+0x6d2b79f5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};},+(o.seed??7));
 await pg.goto(S.url);await pg.waitForSelector('[data-go]');
 if(+o.cpu>1){const cdp=await ctx.newCDPSession(pg);await cdp.send('Emulation.setCPUThrottlingRate',{rate:+o.cpu});}
 let clicks=0,shots=0,times=[];
 const VP=pg.viewportSize();const shot=async(n)=>{const H=await pg.evaluate(()=>{let m=0;for(const e of document.querySelectorAll('#scr-page,#scr-page *,.screen.on'))if(e.scrollHeight>e.clientHeight+4&&/auto|scroll/.test(getComputedStyle(e).overflowY))m=Math.max(m,e.scrollHeight);return Math.max(m,document.documentElement.scrollHeight);});
  log.write(`   shot ${n} height ${H} = ${(H/VP.height).toFixed(1)} screens\n`);
  fs.writeFileSync(`${o.out}/${String(shots+1).padStart(3,'0')}.save.json`,JSON.stringify(await pg.evaluate(()=>({...localStorage}))));
  if(H>VP.height)await pg.setViewportSize({width:VP.width,height:Math.min(H,6000)});await pg.waitForTimeout(80);await pg.screenshot({path:`${o.out}/${String(++shots).padStart(3,'0')}-${n}.png`,fullPage:true});if(H>VP.height)await pg.setViewportSize(VP);};
 const click=async(sel,name)=>{clicks++;
  const r=await pg.evaluate(async(sel)=>{const e=document.querySelector(sel);if(!e)return null;const t0=performance.now();e.click();const h=performance.now()-t0;await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return{h,d:performance.now()-t0,t:e.textContent.trim().slice(0,50)};},sel);
  if(r){times.push([r.d,r.h,name||r.t]);log.write(`   > click ${sel} "${r.t}" ${r.d.toFixed(0)}ms\n`);}return r;};
 const text=(sel='#scr-page')=>pg.evaluate(s=>document.querySelector(s)?.innerText??'',sel);
 const has=(sel)=>pg.evaluate(s=>{const e=document.querySelector(s);return !!e&&!e.disabled&&e.offsetParent!==null;},sel);
 await shot('menu');
 await click(`[data-go=${o.mode==='runner'?'career':'manager'}]`);
 await pg.waitForSelector('#c-go,#m-go');await shot('create');
 if(o.mode==='runner'){ await click(`[data-k=sex] [data-v=${o.sex}]`);await click(`[data-talent=${o.talent}]`);await click('#c-go'); }
 else { await click(`[data-k=tier] [data-v=${o.tier}]`);await click(`[data-k=sex] [data-v=${o.sex}]`);if(o.build)await click(`[data-build=${o.build}]`);await shot('create2');await click('#m-go'); }
 await pg.waitForTimeout(500);
 let step=0,seen={},season=0,seasonClicks=[],c0=clicks,last='',same=0;
 const key=()=>pg.evaluate(()=>{const p=document.querySelector('#scr-page');return (p?.querySelector('h2')?.innerText||'')+'|'+(p?.querySelector('.crumbs')?.innerText||'').replace(/\n/g,' ');});
 const ORDER=['#modal [data-x=yes]','#modal .btn.go','.modal .btn.go'];
 while(step<+o.max){step++;
  const k=await key();
  const tx=await text();
  if(k+tx.length===last){same++;if(same>4){log.write('STUCK '+k+'\n');await shot('stuck');break;}}else same=0;last=k+tx.length;
  log.write(`\n=== ${step} [clicks ${clicks}] ${k}\n`);
  const flash=await text('#flash');if(flash)log.write('FLASH '+flash.replace(/\n+/g,'\n  ')+'\n');
  const dec=await pg.evaluate(()=>[...document.querySelectorAll('.decide:not(.warm)')].map(x=>x.innerText.replace(/\n+/g,' / ')));
  if(dec.length)log.write('DECIDE '+dec.join('\n  ')+'\n');
  await pg.waitForFunction(()=>!document.querySelector('[data-lock]'),null,{timeout:60000}).catch(()=>{}); // (a race being run out: nothing behind its card can be pressed)
  const modal=await pg.evaluate(()=>{const m=document.querySelector('#modal');return m&&!m.hidden?m.innerText:'';});
  if(modal){log.write('MODAL '+modal+'\n');}
  const kind=k.replace(/[0-9]+/g,'#').slice(0,60);
  const nk=(await pg.evaluate(()=>document.querySelector('#scr-page')?.dataset.screen||document.body.dataset.screen||''))+'|'+kind.split('|')[0]+(flash?'F':'')+(dec.length?'D':'');
  seen[nk]=(seen[nk]||0)+1;if(seen[nk]<=1||step%60===0)await shot(nk.replace(/[^a-zA-Z0-9]+/g,'_').slice(0,50));
  // decisions
  let done=false;
  if(await pg.evaluate(()=>{const e=document.querySelector('[data-tut-x=skip]');if(e){e.click();return true;}})){clicks++;}
  if(modal){const r=await click('#modal .btn.go')||await click('#modal [data-x]')||await click('#modal button');if(r)continue;}
  const pick=[
   '[data-tour=skip]','[data-tut=skip]','[data-tut=no]',
   '[data-niggle=cross]','[data-rehab=physio]',
   '#s-indoor','#s-track','#s-next','[data-sign]','[data-x=stay]','[data-stay]','[data-job]','[data-x=pro]','[data-x=yes]',
   '[data-act=train-to]','[data-act=train]','[data-act=summer]','[data-act=sim]','[data-act=t-sim]','[data-act=t-rest]','[data-act=simmeet]'];
  const list=o.mode==='coach'?pick.map(x=>x):pick;
  if(o.mode==='coach'&&await has('[data-act=summer]')){await click('[data-act=summer]');done=true;}
  if(!done)for(const p of list){
    if((p.startsWith('[data-niggle')||p.startsWith('[data-rehab'))&&!(await pg.evaluate(()=>!!document.querySelector('.btn-row.pending button[disabled]'))))continue;
    if(p==='#s-next'&&await has(p)){season++;seasonClicks.push(clicks-c0);c0=clicks;log.write(`##### SEASON ${season} END clicks this season ${seasonClicks.at(-1)}\n`);await shot('seasonend');if(season>=+o.seasons){step=1e9;break;}}
    if(await has(p)){await click(p);done=true;break;}}
  if(step>1e8)break;
  if(!done){
    // whatever continue is there
    const g=await pg.evaluate(()=>{const v=[...document.querySelectorAll('button')].filter(e=>e.offsetParent!==null&&!e.disabled);const m=v.filter(e=>e.closest('.modal,#modal,.overlay'));const L=(m.length?m:v);const x=L.find(e=>/^(simulate it|simulate|simulate the)/i.test(e.textContent.trim()))||L.find(e=>/skip|not now|no thanks/i.test(e.textContent))||L.find(e=>e.classList.contains('go'))||L.find(e=>/continue|back to|done|next|start/i.test(e.textContent));if(!x)return null;document.querySelectorAll('[data-zz]').forEach(e=>e.removeAttribute('data-zz'));x.setAttribute('data-zz','1');return x.textContent.trim();});
    if(!g){log.write('NOTHING '+tx.slice(0,1500));await shot('nothing');break;}
    await click('[data-zz]');
  }
  
  if(/retire|Career complete/i.test(k)&&/Career complete/.test(k)){await shot('complete');log.write(tx);break;}
 }
 times.sort((a,b)=>b[0]-a[0]);
 const sum={mode:o,steps:step>1e8?'ok':step,clicks,seasonClicks,errs,slow:times.slice(0,15).map(t=>t[0].toFixed(0)+' '+t[2])};
 fs.writeFileSync(o.out+'/sum.json',JSON.stringify(sum,null,1));console.log(JSON.stringify(sum,null,1));
 fs.writeFileSync(o.out+'/save.json',JSON.stringify(await pg.evaluate(()=>({...localStorage}))));
 await b.close();S.close();log.end();
})().catch(e=>{console.error(e);process.exit(1);});
