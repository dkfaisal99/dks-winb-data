// What every player did in his team's last 50 matches and where on the pitch: one small file a team, so that the app reads two files instead of a few hundred pages.
// node players.js   works for PLAYER_MINUTES, teams that play soon first. A finished match is asked only once, ever. Numbers only.
const fs=require('fs'),path=require('path'),zlib=require('zlib'),C=require('./parse.js'),IN=process.env.OUT||'out',TO=process.env.TEAMS||'teams',DAY=864e5,now=Date.now(),END=now+(+process.env.PLAYER_MINUTES||13)*6e4;
const ES='https://site.api.espn.com/apis/site/v2/sports/soccer/',CORE='https://sports.core.api.espn.com/v2/sports/soccer/leagues/',ALL=50,NEAR=15,nap=ms=>new Promise(z=>setTimeout(z,ms));
const read=(d,f)=>{try{return JSON.parse(fs.readFileSync(path.join(d,f),'utf8'));}catch(e){return null;}};fs.mkdirSync(path.join(TO,'t'),{recursive:true});
let asked=0,bad=0,halt='',rate=8,next=0;
/** Never more than a few pages a second. After a refusal the next runs go at half the speed, and slowly faster again. */
const turn=async()=>{const t=Math.max(Date.now(),next);next=t+1000/rate;if(t>Date.now())await nap(t-Date.now());};
/** null: the page does not exist. Throws when there was no answer. At the first refusal the whole run ends. */
async function get(u){for(let k=0;k<3;k++){await turn();if(halt)throw new Error(halt);try{asked++;const r=await fetch(u,{headers:{'user-agent':'DKSWinB-helper/1.0 (personal football app)',accept:'application/json'},signal:AbortSignal.timeout(30000)});if(r.ok){const j=await r.json();bad=0;return j;}if(r.status===404||r.status===400)return null;if(r.status===429||r.status===403){halt='the source asked to slow down ('+r.status+')';throw new Error(halt);}}catch(e){if(halt)throw e;}await nap(1500*(k+1));}if(++bad>25)halt='too many pages without an answer';throw new Error('no answer');}
const pool=async(L,n,f)=>{let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<L.length)await f(L[i++]);}));};
const slug=m=>m.sg||(m.l[0]==='o'?'':m.l),small=m=>({id:m.id,l:m.l,t:m.t,st:'post',sn:m.sn,ck:'',h:m.h,a:m.a,hs:m.hs,as:m.as,...(m.ln?{ln:m.ln}:{}),...(m.sg?{sg:m.sg}:{})});
(async()=>{
 const nw=read(IN,'now.json'),se=(read(IN,'season.json')||{}).m||{},ix=read(TO,'i.json')||{},np=ix.np||{};rate=+process.env.PAGES_A_SECOND||Math.min(8,ix.rate||8);if(!nw)throw new Error('no matches yet');
 const noPl=m=>{const q=np[slug(m)];return!!(q&&q[0]>3&&now-q[1]<30*DAY&&m.t<=q[2]);};   // four matches in a row without places: only newer ones are tried
 const F={},HOME=C.LG.filter(l=>!l.cup&&l.k!=='mar.1').map(l=>l.k),CAL=new Set(C.CAL),soon={},fresh={},changed=new Set();
 HOME.forEach((l,li)=>{const T=new Set((nw.tabs[l]||[]).flatMap(g=>g.E.map(r=>r.id)));(se[l]||[]).forEach(m=>{if(m.t>now-120*DAY||!T.size){T.add(m.h.id);T.add(m.a.id);}});T.forEach(t=>{if(/^\d+$/.test(t)&&!F[t])F[t]=Object.assign({v:1,t:0,id:t,l,s:0,M:[],ok:{},P:{},L:{}},read(TO,'t/'+t+'.json'),{l,li});});});
 const every=(nw.m||[]).concat(...Object.values(se));every.forEach(m=>{for(const t of [m.h.id,m.a.id]){if(!F[t])continue;if(m.st==='pre'&&!m.off&&m.t>now-36e5&&m.t<now+3*DAY)soon[t]=1;if(m.st==='post'&&!m.off&&m.hs!=null)fresh[t]=Math.max(fresh[t]||0,m.t);}});
 // 1. which 50 matches
 const T=Object.values(F).sort((a,b)=>(soon[b.id]||0)-(soon[a.id]||0)||a.li-b.li),stop=()=>halt||Date.now()>END;
 await pool(T,6,async f=>{const top=f.M[0]?f.M[0].t:0;const D=new Date(now),Y=D.getUTCFullYear()-(!CAL.has(f.l)&&D.getUTCMonth()<6?1:0)-1;if(stop()||!(now-f.s>5*DAY||(f.M.length<ALL&&f.y!=='a'+Y)||(fresh[f.id]||0)>top+36e5))return;try{const add=j=>((j||{}).events||[]).map(e=>{const g=e.league||{},m=C.parseEvent(e,C.LG.some(x=>x.k===g.slug)?g.slug:'o:'+(g.id||''));m.ln=g.name||'Match';m.sg=g.slug||'';return m;});
   let L=add(await get(ES+'all/teams/'+f.id+'/schedule'));const own=(se[f.l]||[]).filter(m=>m.h.id===f.id||m.a.id===f.id),good=m=>m.st==='post'&&!m.off&&m.hs!=null&&m.h.id&&m.a.id&&m.t&&!/friendly/.test(m.sg||'');L=L.concat(own,f.M).filter(good);
   if(new Set(L.map(m=>m.id)).size<ALL&&f.y!=='a'+Y){L=L.concat(add(await get(ES+'all/teams/'+f.id+'/schedule?season='+Y)).filter(good));f.y='a'+Y;}
   const seen={};f.M=L.filter(m=>!seen[m.id]&&(seen[m.id]=1)).sort((a,b)=>b.t-a.t).slice(0,ALL).map(small);f.s=now;for(const k of ['ok','P','L'])for(const id in f[k])if(!f.M.some(m=>m.id===id))delete f[k][id];changed.add(f.id);}catch(e){}});
 // 2. what is still missing, the most useful first
 const W=[],PQ={},OQ={};T.forEach(f=>f.M.forEach((m,i)=>{const b=(soon[f.id]?0:1e6)+f.li*100+i;if(!f.ok[m.id]){if(i<NEAR)W.push({k:'D',f,m,o:b+3e5});else{const x=OQ[m.id];if(!x)W.push(OQ[m.id]={k:'O',m,o:b+1e5});else x.o=Math.min(x.o,b+1e5);}}
  if(f.L[m.id]===undefined&&slug(m)&&!noPl(m)){const v=b+(i<NEAR?0:2e5),x=PQ[m.id];if(!x)W.push(PQ[m.id]={k:'P',m,o:v});else x.o=Math.min(x.o,v);}}));W.sort((a,b)=>a.o-b.o);
 const LU={},lu=m=>LU[m.id]=LU[m.id]||get(ES+(m.l[0]==='o'?'all':m.l)+'/summary?event='+m.id).then(j=>j?C.parseSummary(j,m).lu:[null,null]),mine=(m,t)=>F[t]&&F[t].M.some(x=>x.id===m.id)?F[t]:null,did={D:0,O:0,P:0};
 const lines=(f,m,x,code)=>{const L=x?x.L.filter(p=>p.st||p.in):[],o=f.P[m.id]=f.P[m.id]||{};L.forEach(p=>o[p.i]=C.statOf(p));f.ok[m.id]=L.length?code:3;changed.add(f.id);};
 const DO={
  async D({f,m}){const k=m.h.id===f.id?0:1,x=(await lu(m))[k],L=x?x.L.filter(p=>p.st||p.in):[],s=slug(m);if(!L.length||!s)return lines(f,m,x,2);const one=async p=>{const j=await get(CORE+s+'/events/'+m.id+'/competitions/'+m.id+'/competitors/'+f.id+'/roster/'+p.i+'/statistics/0');return j&&C.parseStat(j);},mid=L.find(p=>p.st&&p.po!=='G')||L[0],a=await one(mid);if(!a)return lines(f,m,x,2);const o={[mid.i]:a};await pool(L.filter(p=>p!==mid),4,async p=>{o[p.i]=await one(p)||C.statOf(p);});f.P[m.id]=o;f.ok[m.id]=1;changed.add(f.id);},
  async O({m}){const x=await lu(m);[m.h.id,m.a.id].forEach((t,k)=>{const f=mine(m,t);if(f&&!f.ok[m.id])lines(f,m,x[k],4);});},
  async P({m}){if(noPl(m))return;const s=slug(m),u=CORE+s+'/events/'+m.id+'/competitions/'+m.id+'/plays?limit=1000&page=',a=await get(u+1),I=a?(a.items||[]).slice():[];for(let i=2;a&&i<=Math.min(4,a.pageCount||1);i++)I.push(...((await get(u+i)||{}).items||[]));const M=C.parsePlaces(I);{const q=np[s]||[0,0,0];np[s]=M?[0,now,q[2]||0]:[q[0]+1,now,Math.max(q[2]||0,m.t)];}
   for(const t of [m.h.id,m.a.id]){const f=mine(m,t);if(!f)continue;if(M){const P={};for(const i in M.P)if(M.P[i][0]===t)P[i]=M.P[i][1];f.L[m.id]=[M.N,P,M.S.filter(z=>z[1]===t)];}else f.L[m.id]=0;changed.add(f.id);}}};
 let left=0;await pool(W,4,async w=>{if(stop()){left++;return;}try{await DO[w.k](w);did[w.k]++;}catch(e){left++;}});
 // 3. write what is new
 let size=0;for(const t of changed){const f={...F[t],t:now};delete f.li;const s=JSON.stringify(f);fs.writeFileSync(path.join(TO,'t',t+'.json'),s);size+=zlib.gzipSync(s).length;}
 for(const n of fs.readdirSync(path.join(TO,'t')))if(!F[n.slice(0,-5)])fs.unlinkSync(path.join(TO,'t',n));
 const O={};let nd=0,npl=0;T.forEach(f=>{if(!f.M.length)return;const d=Object.values(f.ok).filter(x=>x===1).length,p=Object.values(f.L).filter(Boolean).length;if(d)nd++;if(p)npl++;O[f.id]=[f.M[0].t,Object.keys(f.ok).length,d,p];});fs.writeFileSync(path.join(TO,'i.json'),JSON.stringify({v:1,t:now,T:O,np,rate:halt?Math.max(1.5,rate/2):Math.min(8,rate+1)}));
 console.log('teams',Object.keys(O).length,'| with all numbers',nd,'| with places',npl,'| done now: detailed',did.D,'older',did.O,'places',did.P,'| still to do',left,'| pages asked',asked,'at most',rate,'a second','| files changed',changed.size,changed.size?'| about '+Math.round(size/changed.size/1e3)+' KB each to download':'',halt?'| stopped: '+halt:'');
 fs.writeFileSync(path.join(TO,'..','players.left'),String(halt?0:left));
})().catch(e=>{console.error(String(e.stack||e));process.exit(1);});
