// close opposite/parallel legs
import { OPEN, viewOf } from './structures.mjs';
for (const id of process.argv[2].split(',')) { const v=await viewOf(OPEN.find(c=>c.id===id),{div:'hsB',meters:5000}); const D=v.sc.track.D, tr=v.sc.track; let run=null; const out=[];
 for(let s=0;s<D;s+=2){const a=v.at(s),h=v.hw(s);let b=null;for(let j=0;j<D;j+=2){if(Math.abs(j-s)<60)continue;const c=v.at(j),d=Math.hypot(c.x-a.x,c.y-a.y),t=a.tx*c.tx+a.ty*c.ty;if(Math.abs(t)>.95&&d<h+v.hw(j)+8&&Math.abs((c.x-a.x)*a.tx+(c.y-a.y)*a.ty)<2&&(!b||d<b.d))b={d,g:d-h-v.hw(j),j,t};}
  if(b&&b.d>1){if(run&&s-run.to<=6){run.to=s;run.g.push(b.g);run.je=b.j}else{run&&out.push(run);run={s,to:s,g:[b.g],j:b.j,je:b.j,t:b.t}}}}
 run&&out.push(run);
 console.log(id);for(const r of out)if(r.to-r.s>20&&r.s<r.j)console.log(` ${r.s}-${r.to} ~ ${r.j}-${r.je} ${r.t<0?'opp':'same'} gap ${Math.min(...r.g).toFixed(1)}..${Math.max(...r.g).toFixed(1)} mean ${(r.g.reduce((a,b)=>a+b)/r.g.length).toFixed(1)} hw ${v.hw((r.s+r.to)/2).toFixed(1)} ${tr.terr[tr.idx((r.s+r.to)/2)]} ${tr.sectionAt((r.s+r.to)/2)?.name}`); }
