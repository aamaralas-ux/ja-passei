// Motor do site de estudos. Recebe do build: CFG, SCHED, CARDS, PROVAS, DISC, EXEMPLO, LEI_IDX, MAPA.
// Técnicas: repetição espaçada com grau de certeza, critérios de domínio, revisões do assunto,
// Feynman, discursivas, leitura ativa de normas, simulados C/E, explicações e Evolução.
function askOk(msg,okL){return new Promise(res=>{const w=document.createElement("div");w.className="askbg";w.innerHTML='<div class="card askbox" role="dialog" aria-modal="true"><p style="margin:0;line-height:1.5"></p><div class="lrow" style="justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap"><button type="button" class="btn ghost" data-k="0">Cancelar</button><button type="button" class="btn acc" data-k="1"></button></div></div>';w.querySelector("p").textContent=msg;w.querySelector('[data-k="1"]').textContent=okL||"Confirmar";const end=v=>{w.remove();removeEventListener("keydown",kd);res(v);};const kd=e=>{if(e.key==="Escape")end(false);};addEventListener("keydown",kd);w.addEventListener("click",e=>{const b=e.target.closest("[data-k]");if(b)end(b.dataset.k==="1");else if(e.target===w)end(false);});document.body.appendChild(w);w.querySelector('[data-k="1"]').focus();});}
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const app=$("#app");
const esc=s=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
// com login (src/nuvem.js), os dados deste aparelho ficam num espaço por pessoa; preferências do aparelho usam PKEY
const PKEY=CFG.id+"-v1";
const LKEY=PKEY+(window.JP_NUVEM&&window.JP_NUVEM.conta?"@"+window.JP_NUVEM.conta.uid:"");
let PROVA=CFG.dataProva;
const MESES=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const DSEM=["domingo","segunda","terça","quarta","quinta","sexta","sábado"];
const ETIPOS=CFG.tiposErro;
const CONF={c:"Certeza",a:"Acho",x:"Chute"};
const IV=CFG.srs.intervalos;
const NOVOS_DIA=CFG.srs.novosPorDia;
const CRI=CFG.criterios;
const BANCA=CFG.banca;
// avaliação pela banca: CE (certo ou errado, cada erro anula um acerto) ou ME (múltipla escolha, porcentagem de acerto)
const FORMATO=CFG.formato==="ME"?"ME":"CE";
const NOTA_ROT=FORMATO==="ME"?"acerto":"líquido";
const PIDS=CFG.provas.map(p=>p.id);

// ---------- dados ----------
const ROWS=SCHED.map(r=>{const [id,d,h,p,t,a,k,dn,provas,extra]=r;
 const pc=p.startsWith("P1")?"P1":p.startsWith("P2")?"P2":p.startsWith("P3")?"P3":p==="Discursiva"?"D":"R";
 const m=a.match(/^(.+?) \d\d – (.*)$/)||[a,a.split(" – ")[0],a];
 // ps: provas que o bloco cobre (marcadores e filtro); pc segue sendo a prova principal, usada no tempo planejado e no calendário
 // extra.q: meta de questões do bloco (cronograma da super revisão)
 return {id,d,h,p,pc,ps:provas&&provas.length?provas:[pc],t,a,k,dn,mat:k?m[1]:null,sub:k?m[2]:a,q:(extra&&+extra.q)||0};});
const BYID={};ROWS.forEach(r=>BYID[r.id]=r);
const BYKEY={};ROWS.forEach(r=>{if(r.k)BYKEY[r.k]=r;});
const DISCROW={};ROWS.forEach(r=>{if(r.dn)DISCROW[r.dn]=r;});
const MATS=[...new Set(ROWS.filter(r=>r.mat).map(r=>r.mat))];
const TOPK=ROWS.filter(r=>r.k).map(r=>r.k);
// questões do dia por matéria (entram no status dos assuntos marcados como blocos e na Evolução)
const MATK={},KMAT={};ROWS.forEach(r=>{if(r.mat&&r.k&&!MATK[r.mat]){const c=r.k.replace(/\d+$/,"");MATK[r.mat]=c;KMAT[c]=r.mat;}});
const FONTES=CFG.fontes;
const PCOL={P1:"var(--p1)",P2:"var(--p2)",P3:"var(--p3)",D:"var(--pd)",R:"var(--pr)"};
const PNOME=Object.assign({D:"Discursiva",R:"Revisão"},...CFG.provas.map(p=>({[p.id]:p.nome})));

// ---------- datas ----------
const today=()=>{const n=new Date();return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2,"0")+"-"+String(n.getDate()).padStart(2,"0");};
const toD=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};
const fromD=dt=>dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0");
const addD=(s,n)=>{const d=toD(s);d.setDate(d.getDate()+n);return fromD(d);};
const diffD=(a,b)=>Math.round((toD(a)-toD(b))/864e5);
const fmt=s=>{const d=toD(s);return d.getDate()+" "+MESES[d.getMonth()];};
const fmtL=s=>{const d=toD(s);return DSEM[d.getDay()]+", "+d.getDate()+" de "+MESES[d.getMonth()];};
const monday=s=>{const d=toD(s);const w=(d.getDay()+6)%7;d.setDate(d.getDate()-w);return fromD(d);};
const pct=x=>Math.round(x*100)+"%";
// várias provas no mesmo site: cada item de CFG.provas pode trazer "data" (null = sem data) e "simulado" próprios
const MULTI=CFG.provas.some(p=>"data" in p);
const proxFrente=t=>CFG.provas.filter(p=>p.data&&p.data>=t).sort((a,b)=>a.data<b.data?-1:1)[0]||null;
const nomeFr=p=>String(p.nome).replace(/^P\d\s*/,"");
if(MULTI){const pf=proxFrente(today());PROVA=pf?pf.data:addD(today(),60);}

// ---------- estado ----------
const PARTS=["aulas","cards","disc","hist","gen","caderno","ext","fey","leimem","leianot","simres","qidx","pq","notas","drasc","regs","erros","prefs","temas"];
const ROPARTS=["rel"];
let S={aulas:{},cards:{},disc:{},hist:{},gen:{},caderno:{},rel:{},ext:{},fey:{},leimem:{},leianot:{},simres:{},qidx:{},pq:{},notas:{},drasc:{},regs:{},erros:{},prefs:{},temas:{}};
try{const raw=localStorage.getItem(LKEY);if(raw){const o=JSON.parse(raw);PARTS.concat(ROPARTS).forEach(k=>{if(o[k]&&typeof o[k]==="object")S[k]=o[k];});}}catch(e){}
let THEME=null;try{THEME=localStorage.getItem(PKEY+"-theme");}catch(e){}
const applyTheme=()=>{if(THEME)document.documentElement.setAttribute("data-theme",THEME);else document.documentElement.removeAttribute("data-theme");};
applyTheme();
$("#themeBtn").onclick=()=>{const dark=THEME?THEME==="dark":matchMedia("(prefers-color-scheme: dark)").matches;THEME=dark?"light":"dark";applyTheme();try{localStorage.setItem(PKEY+"-theme",THEME);}catch(e){}};
function cacheLocal(){try{localStorage.setItem(LKEY,JSON.stringify(S));}catch(e){}}

// cartões (lotes fixos + gerados pelo Claude)
let ALLC=[],CBYK={},CBYID={};
function rebuildCards(){ALLC=[];Object.keys(CARDS).forEach(k=>CARDS[k].forEach((c,i)=>ALLC.push({id:k+"-"+i,k,s:c[0],a:c[1],m:c[2],h:c[3]?1:0})));
 const g=(S.gen&&S.gen.items)||{};Object.keys(g).forEach(id=>{const x=g[id];if(x&&x.k&&x.s&&BYKEY[x.k])ALLC.push({id,k:x.k,s:String(x.s),a:x.a?1:0,m:String(x.m||""),gen:1,d:x.d?1:0});});
 const P=(S.pq&&S.pq.it)||{};Object.keys(P).forEach(id=>{const x=P[id];if(x&&x.t==="CE"&&x.k&&BYKEY[x.k]&&(x.g==="C"||x.g==="E")&&x.s)ALLC.push({id:x.k+"-p"+id,k:x.k,s:String(x.s),a:x.g==="C"?1:0,m:String(x.m||""),pq:1});});
 CBYK={};CBYID={};ALLC.forEach(c=>{(CBYK[c.k]=CBYK[c.k]||[]).push(c);CBYID[c.id]=c;});}
rebuildCards();

let DB=null,DBWAIT=true;const timers={},writing={},again={},LOCALT={};let snapT=null;
function save(part){cacheLocal();LOCALT[part]=Date.now();
 if(["aulas","cards","disc","ext"].includes(part)){clearTimeout(snapT);snapT=setTimeout(()=>{snapshot();syncCaderno();},1200);}
 if(!DB)return;clearTimeout(timers[part]);timers[part]=setTimeout(()=>flush(part),700);}
async function flush(part){if(ROPARTS.includes(part))return;if(writing[part]){again[part]=true;return;}writing[part]=true;
 try{await DB.doc("estado/"+part).set(JSON.parse(JSON.stringify(S[part])));}catch(e){if(e&&e.code==="unavailable"){setTimeout(()=>flush(part),1500+Math.random()*1500);}else if(e&&e.code==="quota_exceeded"){toast("Limite de armazenamento atingido.");}}
 writing[part]=false;if(again[part]){again[part]=false;flush(part);}}
function setSync(on){const el=$("#sync");el.classList.toggle("on",on);$("span",el).textContent=on?"salvo na nuvem":"só neste aparelho";}
async function waitClaude(){for(let i=0;i<150&&!(window.claude&&window.claude.use);i++)await new Promise(r=>setTimeout(r,100));return !!(window.claude&&window.claude.use);}
// banco: o da nuvem (login com e-mail e senha, src/nuvem.js) ou o do artifact do Claude
async function obtemDB(){if(window.JP_NUVEM&&window.JP_NUVEM.db)return window.JP_NUVEM.db;
 if(!await waitClaude())return null;try{return await window.claude.use("db");}catch(e){return null;}}
(async()=>{
 const db=await obtemDB();
 DBWAIT=false;if(!db){if(CUR.startsWith("sim-"))vSim(CUR.slice(4));return;}DB=db;setSync(true);
 setTimeout(()=>{try{Object.keys(SIM).forEach(d=>{if(SIMLOCAL.has(d)&&!SIM[d].ini){delete SIM[d];SIMLOCAL.delete(d);}});if(CUR.startsWith("sim-"))vSim(CUR.slice(4));}catch(e){}},0);
 PARTS.concat(ROPARTS).forEach(part=>{let first=true;const ro=ROPARTS.includes(part);
  db.doc("estado/"+part).onSnapshot(snap=>{
   if(snap.exists){const d=snap.data()||{};const cur=JSON.stringify(S[part]);const nw=JSON.stringify(d);
    if(!ro&&first&&Object.keys(S[part]).length&&!Object.keys(d).length){first=false;flush(part);return;}
    if(cur!==nw&&!ro&&!first&&(writing[part]||Date.now()-(LOCALT[part]||0)<3000)){first=false;return;}
    if(cur!==nw){S[part]=JSON.parse(nw);cacheLocal();
     if(part==="gen"||part==="pq")rebuildCards();
     if(part==="rel"){syncCaderno();softRender();}
     else if(part!=="hist"&&part!=="caderno")softRender();}}
   else if(!ro&&first&&Object.keys(S[part]).length){flush(part);}
   first=false;
  },err=>{if(err&&err.code==="revoked"){DB=null;setSync(false);}});
 });
})();

// Claude dentro do site
let SAMPLE=null,AILIM=null;
const AIOPT={model:CFG.claude.modelo,modelTier:"default",effort:CFG.claude.esforco};
(async()=>{
 if(!await waitClaude())return;
 try{SAMPLE=await window.claude.use("sample");}catch(e){}
 if(!SAMPLE)return;document.documentElement.classList.add("ai-on");if(CUR==="feynman"&&typeof vFey==="function"&&!FEY_RUN)vFey();
 try{AILIM=await SAMPLE.limits();}catch(e){}
 if(AILIM&&AILIM.images)document.documentElement.classList.add("ai-img");
})();
function aiErr(e){const c=e&&e.code;if(c==="cancelled")return "";
 const M={not_granted:"Você não autorizou o Claude neste site. Libere no menu de permissões do artifact.",sampling_disabled:"O Claude não está disponível nesta conta.",rate_limited:"Muitas perguntas seguidas ou limite de uso atingido. Tente de novo daqui a pouco.",session_expired:"Sua sessão expirou. Entre de novo no Claude.",refused:"O Claude não respondeu a esse pedido. Reformule e tente de novo.",image_rejected:"Não consegui usar essa imagem. Tente outra foto em JPG ou PNG.",images_unavailable:"Envio de fotos indisponível nesta visualização. Cole o texto digitado.",invalid_json:"A resposta veio fora do formato. Tente de novo.",empty_completion:"O Claude não devolveu texto. Tente de novo.",prompt_too_large:"Texto grande demais para enviar de uma vez."};
 return M[c]||"Falhou a conexão com o Claude. Tente de novo.";}
const modelNote=res=>res&&res.modelApplied?CFG.claude.rotulo:"respondido pelo modelo disponível no seu plano";
const PROF=`Você é uma professora especialista em concursos da banca ${BANCA} e prepara uma candidata ao cargo de ${CFG.cargo} (${CFG.concurso}). Responda em português do Brasil, em linguagem simples e direta, sem títulos em markdown. ${CFG.claude.normasReferencia?"Baseie-se nas normas do edital ("+CFG.claude.normasReferencia+"). ":"Baseie-se nas normas do edital. "}Se não tiver certeza de um número de artigo ou prazo, diga que vale conferir na norma em vez de inventar.`;

function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("on"),2400);}

// ---------- lógica ----------
const A=id=>S.aulas[id]||{};
const isDone=id=>!!(S.aulas[id]&&S.aulas[id].c);
function setDone(id,on){const o=Object.assign({},S.aulas[id]||{});if(on){o.c=today();}else{delete o.c;REVS.forEach(([f])=>delete o[f]);}
 if(Object.keys(o).length)S.aulas[id]=o;else delete S.aulas[id];save("aulas");}
const REVS=CFG.revisoesAssunto.map(([n,lab])=>["r"+n,n,lab]);
function reviews(){const out=[];const t=today();
 for(const id in S.aulas){const o=S.aulas[id];const r=BYID[id];if(!o.c||!r||r.t!=="Questões")continue;
  for(const [f,n,lab] of REVS){if(o[f])continue;const due=addD(o.c,n);out.push({id,r,f,lab,due,late:due<t,today:due===t});}}
 return out.sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:0);}
function cardStats(list){let n=0,ok=0;list.forEach(c=>{const s=S.cards[c.id];if(s&&s.n){n+=s.n;ok+=s.ok||0;}});return {n,ok};}
const qcLink=r=>!CFG.bancoQuestoes||!CFG.bancoQuestoes.url?"":CFG.bancoQuestoes.url.replace("{q}",encodeURIComponent(r.sub.replace(/^[\d.]+[a-z]?\s*/,"").replace(/\(parte \d\)\s*/,"").split(/[;:]/)[0].trim()));
const lateRows=()=>{const t=today();return ROWS.filter(r=>r.d<t&&(r.t==="Questões"||r.t==="Discursiva")&&!isDone(r.id));};

const extDia=d=>((S.ext&&S.ext.dias)||{})[d]||{};
function extSet(d,mk,o){const dias=Object.assign({},(S.ext&&S.ext.dias)||{});const day=Object.assign({},dias[d]||{});
 if(o&&(o.q||o.a))day[mk]=o;else delete day[mk];if(Object.keys(day).length)dias[d]=day;else delete dias[d];S.ext={dias};save("ext");}
function extTot(f){let q=0,a=0;const D=(S.ext&&S.ext.dias)||{};Object.keys(D).forEach(d=>{Object.keys(D[d]||{}).forEach(mk=>{const o=D[d][mk];if(!o||(f&&!f(d,mk)))return;q+=o.q||0;a+=Math.min(o.a||0,o.q||0);});});return {q,a};}
// critérios: ≥80 dominado · 60–79 atenção · <60 reforço · <20 itens = amostra pequena
// objetivas (banco + questões do dia/cronograma + itens dos PDFs + simulados) valem 1; flashcards valem 0,5 enquanto o assunto tiver < 20 objetivas
// Feynman e discursiva são eixos próprios; Feynman < 6/10 rebaixa "Dominado" para "Atenção"
const STL={dom:"Dominado",aten:"Atenção",ref:"Reforço",pouco:"Amostra pequena",nao:"Não iniciado"};
const DOM_INI=CFG.inicio||(ROWS[0]?ROWS[0].d:today()),FEY_MIN=CFG.feynman.corte;
let _DM=null,_DMt=0;
function extDup(d,o){return (o.b||[]).some(k=>{const r=BYKEY[k];if(!r)return false;const x=A(r.id);return x.c===d&&x.q===o.q&&(x.a||0)===(o.a||0);});}
function objItens(){const L=[];
 ROWS.filter(r=>r.k).forEach(r=>{const o=A(r.id);if(o.q)L.push({d:o.c||r.d,k:r.k,mat:r.mat,n:o.q,ok:Math.min(o.a||0,o.q),src:"banco"});});
 const D=(S.ext&&S.ext.dias)||{};Object.keys(D).forEach(d=>Object.keys(D[d]||{}).forEach(mk=>{const o=D[d][mk];if(!o||!o.q||extDup(d,o))return;const mat=KMAT[mk];if(!mat)return;
  const b=(o.b||[]).filter(k=>BYKEY[k]);const a=Math.min(o.a||0,o.q);
  if(b.length)b.forEach(k=>L.push({d,k,mat,n:o.q/b.length,ok:a/b.length,src:"dia"}));else L.push({d,k:null,mat,n:o.q,ok:a,src:"dia"});}));
 const P=(S.pq&&S.pq.it)||{},F=(S.pq&&S.pq.arq)||{};Object.keys(P).forEach(id=>{const x=P[id];if(!x||x.t!=="CE"||!(x.g==="C"||x.g==="E")||!(x.mc==="C"||x.mc==="E"))return;
  const r=BYKEY[x.k],ar=F[x.f]||{};const mat=r?r.mat:KMAT[ar.mk];if(!mat)return;L.push({d:ar.em||DOM_INI,k:r?x.k:null,mat,n:1,ok:x.mc===x.g?1:0,src:"pdf"});});
 let R={};try{R=simRes();}catch(e){}Object.keys(R).forEach(d=>{if(!R[d]||!R[d].fim)return;const o=SIM[d];if(!o||!Array.isArray(o.itens))return;
  o.itens.forEach((it,i)=>{const v=o.resp[i];if(v==null||v==="B")return;L.push({d,k:null,mat:it.m,n:1,ok:simAcerto(it,v)?1:0,src:"sim"});});});
 return L;}
function feyNotas(){const L=[];const D=(S.fey&&S.fey.dias)||{};
 Object.keys(D).forEach(d=>{const o=D[d];if(!o||!Array.isArray(o.qs))return;(o.av||[]).forEach((a,i)=>{const q=o.qs[i];if(!a||!q||typeof a.nota!=="number")return;
  L.push({d,k:q.k,nota:a.nota,p:q.p||"",faltou:Array.isArray(a.faltou)?a.faltou:[],erros:Array.isArray(a.erros)?a.erros:[]});});});
 // revisões espaçadas guardam a nota em f.av.nota; a segunda chance (a.sc) fica gravada, mas não entra na média de compreensão
 const RV=(S.fey&&S.fey.rev)||{};Object.values(RV).forEach(r=>(r&&Array.isArray(r.feitas)?r.feitas:[]).forEach(f=>{if(!f||!r.q)return;const av=f.av||f;if(typeof av.nota!=="number")return;
  L.push({d:f.d||r.d,k:r.q.k,nota:av.nota,p:r.q.p||"",faltou:Array.isArray(av.faltou)?av.faltou:[],erros:Array.isArray(av.erros)?av.erros:[]});}));
 return L.sort((a,b)=>a.d<b.d?-1:1);}
function discNotas(){const L=[];Object.keys(S.disc||{}).forEach(n=>{const P=DISC[n];if(!P)return;usaFmt(n);qsDe().forEach(qi=>{const o=dq(n,qi);const ia=o.ia||{};
  const nc=o.nc!=null?o.nc:ia.nc,ne=o.ne!=null?o.ne:ia.ne,tl=o.tl!=null?o.tl:ia.tl;let nota=o.nota;if(nota==null&&nc!=null)nota=notaDe(qi,+nc,+ne||0,+tl||1);if(nota==null)return;
  const max=QX[qi].max,q=P["q"+qi]||{};L.push({n:+n,qi,d:o.d||ia.d||(S.disc[n]||{}).done||"",mat:q.tema||"",nota,max,p:nota/max,cont:nc!=null?Math.min(max,+nc)/max:null,ne:+ne||0,tl:+tl||0,
   melhorar:Array.isArray(ia.melhorar)?ia.melhorar:[],resumo:ia.resumo||""});});});return L.sort((a,b)=>a.d<b.d?-1:1);}
const _liq=(n,ok)=>n?(FORMATO==="ME"?ok/n:(2*ok-n)/n):null;
function _st(on,ok,cn,cok,feito){let n,p;if(on>=CRI.amostra){n=on;p=ok/on;}else{n=on+cn*CRI.pesoProprios;p=n?(ok+cok*CRI.pesoProprios)/n:0;}
 const st=!feito&&n===0?"nao":n<CRI.amostra?"pouco":p>=CRI.dominado?"dom":p>=CRI.atencao?"aten":"ref";return {n,p,st};}
function dom(){const now=Date.now();if(_DM&&now-_DMt<500)return _DM;
 const t=today(),w0=addD(t,-6),w1=addD(t,-13);const OI=objItens(),FN=feyNotas();let DN=[];try{DN=discNotas();}catch(e){}
 const ans=(S.aud&&S.aud.ans)||{};const T={};
 TOPK.forEach(k=>{const r=BYKEY[k];const o=A(r.id);
  let cn=0,cok=0;(CBYK[k]||[]).forEach(c=>{const s=S.cards[c.id];if(s&&s.n){cn+=s.n;cok+=s.ok||0;}});
  Object.keys(ans).forEach(id=>{if(id.startsWith(k+"-")){cn++;if(ans[id].ok)cok++;}});
  const it=OI.filter(x=>x.k===k);const on=it.reduce((a,x)=>a+x.n,0),ok=it.reduce((a,x)=>a+x.ok,0);
  const se=it.filter(x=>x.d>=w0),sa=it.filter(x=>x.d>=w1&&x.d<w0);const sum=(L,f)=>L.reduce((a,x)=>a+x[f],0);
  const s=_st(on,ok,cn,cok,isDone(r.id));const fn=FN.filter(x=>x.k===k);const f3=fn.slice(-3);const fey=f3.length?f3.reduce((a,x)=>a+x.nota,0)/f3.length:null;
  const fl=[];let st=s.st;
  if(fey!=null&&fey<FEY_MIN){fl.push("fey");if(st==="dom")st="aten";}
  if(cn>=6&&cok/cn>=.8&&on>=10&&ok/on<.6)fl.push("falsa");
  const ne=sum(se,"n"),na=sum(sa,"n");const tr=ne>=10&&na>=10?(sum(se,"ok")/ne-sum(sa,"ok")/na):null;if(tr!=null&&tr<=-.15)fl.push("queda");
  T[k]={k,mat:r.mat,sub:r.sub,d:r.d,q:o.q||0,a:o.a||0,on,ook:ok,cn,cok,n:s.n,p:s.p,st,liq:_liq(on,ok),fey,feyN:fn.length,faltou:fn.length?fn[fn.length-1].faltou:[],fl,tr};});
 let SM=[];try{SM=Object.keys(SIM_DIST).flatMap(p=>SIM_DIST[p].map(x=>x[0]));}catch(e){}
 const M={};MATS.concat(SM).forEach(m=>{if(M[m])return;
  const ts=Object.values(T).filter(x=>x.mat===m);const it=OI.filter(x=>x.mat===m);const sum=(L,f)=>L.reduce((a,x)=>a+x[f],0);
  const on=sum(it,"n"),ok=sum(it,"ok"),cn=sum(ts,"cn"),cok=sum(ts,"cok");const se=it.filter(x=>x.d>=w0),sa=it.filter(x=>x.d>=w1&&x.d<w0);
  const ne=sum(se,"n"),na=sum(sa,"n");const tr=ne>=10&&na>=10?(sum(se,"ok")/ne-sum(sa,"ok")/na):null;
  const fs=ts.filter(x=>x.fey!=null);const fey=fs.length?fs.reduce((a,x)=>a+x.fey,0)/fs.length:null;
  const dn=DN.filter(x=>x.mat===m);const d3=dn.slice(-3);const esc_=d3.length?d3.reduce((a,x)=>a+x.p,0)/d3.length:null;
  const s=_st(on,ok,cn,cok,ts.some(x=>isDone(BYKEY[x.k].id)));
  const ord={ref:0,aten:1,pouco:2,dom:3,nao:4};
  const fracos=ts.filter(x=>x.st==="ref"||x.st==="aten"||x.fl.length||(x.st==="pouco"&&x.n>0&&x.p<.6)).sort((a,b)=>(ord[a.st]-ord[b.st])||(b.fl.length-a.fl.length)||(a.p-b.p)).slice(0,4);
  M[m]={m,on,ok,cn,cok,n:s.n,p:s.p,st:s.st,liq:_liq(on,ok),obj:on?ok/on:null,fc:cn?cok/cn:null,fey,feyN:fs.length,esc:esc_,escN:dn.length,disc:dn,tr,se:{n:ne,ok:sum(se,"ok")},sa:{n:na,ok:sum(sa,"ok")},
   src:{banco:sum(it.filter(x=>x.src==="banco"),"n"),dia:sum(it.filter(x=>x.src==="dia"),"n"),pdf:sum(it.filter(x=>x.src==="pdf"),"n"),sim:sum(it.filter(x=>x.src==="sim"),"n")},fracos,nt:ts.length,
   cnt:ts.reduce((a,x)=>(a[x.st]=(a[x.st]||0)+1,a),{})};});
 _DM={T,M,OI,FN,DN,t};_DMt=now;return _DM;}
function topicStat(k){const D=dom();return D.T[k]||{k,q:0,a:0,on:0,ook:0,n:0,p:0,st:"nao",fl:[]};}
const stChip=st=>`<span class="stc st-${st.st}" title="${st.n?pct(st.p)+" em "+(Math.round(st.n*10)/10)+" itens ponderados":"sem itens"}">${STL[st.st]}${st.n&&st.st!=="nao"?" · "+pct(st.p):""}</span>`;

// repetição espaçada por item
function dueOf(s){if(!s)return null;if(s.due)return s.due;if(!s.t)return null;return s.last===0?s.t:addD(s.t,s.ok===s.n?3:1);}
function schedule(o,res,conf){let b=o.box==null?-1:o.box;
 if(res!==1||conf==="x")b=0;else if(conf==="c")b=Math.max(1,b+1);else b=Math.max(0,b);
 b=Math.min(b,IV.length-1);o.box=b;o.due=addD(today(),IV[b]);}
function queue(){const t=today();
 const due=ALLC.filter(c=>{const s=S.cards[c.id];const d=dueOf(s);return d&&d<=t;});
 const seenNew=Object.values(S.cards).filter(s=>s.f===t).length;
 const novos=ALLC.filter(c=>!S.cards[c.id]&&BYKEY[c.k]&&isDone(BYKEY[c.k].id)).sort((a,b)=>(b.h||0)-(a.h||0)).slice(0,Math.max(0,NOVOS_DIA-seenNew));
 const ids=new Set(due.concat(novos).map(c=>c.id));
 const extra=[];reviews().filter(x=>x.f===REVS[0][0]&&x.due<=t&&x.r.k).forEach(x=>{if(topicStat(x.r.k).st!=="aten")return;
  (CBYK[x.r.k]||[]).filter(c=>!ids.has(c.id)).sort((a,b)=>((S.cards[a.id]||{}).t||"")<((S.cards[b.id]||{}).t||"")?-1:1).slice(0,CFG.srs.extrasAtencao).forEach(c=>{ids.add(c.id);extra.push(c);});});
 return {due,novos,extra,all:shuffle(due.concat(novos,extra))};}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

// histórico diário (base da aba Evolução)
function snapshot(){const t=today();const Q=ROWS.filter(r=>r.t==="Questões");
 let bq=0,ba=0;Q.forEach(r=>{const o=A(r.id);bq+=o.q||0;ba+=o.a||0;});
 let cn=0,cok=0,cb=0;Object.values(S.cards).forEach(s=>{cn+=s.n||0;cok+=s.ok||0;cb+=s.bl||0;});
 const ans=(S.aud&&S.aud.ans)||{};const an=Object.keys(ans).length,aok=Object.values(ans).filter(x=>x&&x.ok).length;
 const snap={qd:Q.filter(r=>isDone(r.id)).length,exp:Q.filter(r=>r.d<=t).length,late:lateRows().length,bq,ba,cn,cok,cb,an,aok,dd:ROWS.filter(r=>r.dn&&isDone(r.id)).length};const et=extTot();snap.eq=et.q;snap.ea=et.a;
 const d=Object.assign({},(S.hist&&S.hist.dias)||{});if(JSON.stringify(d[t])!==JSON.stringify(snap)){d[t]=snap;S.hist={dias:d};save("hist");}}
// erros de assuntos em reforço → fila para o Caderno de Erros (a verificação diária envia ao Notion)
function syncCaderno(){const env=new Set((S.rel&&S.rel.enviados)||[]);const pend={};
 ALLC.forEach(c=>{const s=S.cards[c.id];if(!s||s.last!==0||env.has(c.id))return;const st=topicStat(c.k);if(st.st!=="ref")return;
  pend[c.id]={k:c.k,s:c.s,a:c.a,m:c.m,et:s.et||"Não sabia",d:s.t||today()};});
 const nw={pend};if(JSON.stringify(nw)!==JSON.stringify(S.caderno)){S.caderno=nw;save("caderno");}}

// ---------- componentes ----------
const pRot=p=>MULTI&&PNOME[p]?nomeFr({nome:PNOME[p]}):p;
function chip(r){if(r.t==="Questões"&&PIDS.includes(r.pc))return r.ps.map(p=>`<span class="chip c-${p}">${pRot(p)}</span>`).join("");return `<span class="chip c-${r.pc}">${r.pc==="D"?"Discursiva":r.pc==="R"?(r.t==="Simulado"?"Simulado":"Revisão"):(r.t==="Simulado"?"Simulado "+pRot(r.pc):pRot(r.pc))}</span>`;}
function itemHTML(r,o={}){
 const done=isDone(r.id),t=today(),late=!done&&r.d<t&&(r.t==="Questões"||r.t==="Discursiva");
 const st=r.k?topicStat(r.k):null;
 return `<div class="item ${done?"done":""}" data-id="${r.id}">
  <button class="ck ${done?"on":""}" data-act="ck" aria-pressed="${done}" aria-label="${done?"Desmarcar":"Marcar como concluída"}">✓</button>
  <div class="body">${o.link?`<a class="t tl" href="${wkLink({rows:[r],pc:r.pc},r.d)}">${esc(r.a)}</a>`:`<div class="t">${esc(r.a)}</div>`}
   <div class="meta">${chip(r)}${r.q?`<span class="mono muted qmeta">${r.q} ${r.q===1?"questão":"questões"}</span>`:""}${r.k&&eaTecUrl(r.mat,r.sub)?`<a class="mono qmeta qtec" href="#busca-${eaEnc(r.mat+"|"+r.sub)}">▶ TEC</a>`:""}${st&&st.st!=="nao"?stChip(st):""}${o.date?`<span class="mono muted">${fmt(r.d)}</span>`:""}${late?`<span class="late">ATRASADA · ${diffD(t,r.d)}d</span>`:""}
   ${o.cad&&r.k?`<a class="more" href="#assunto-${esc(r.k)}">Caderno${nStDe(r.k)==="pronto"?" ✓":""}</a>`:r.t==="Questões"||r.dn?`<button class="more" data-act="more">detalhes</button>`:""}</div>
   <div class="det" hidden></div></div></div>`;}
function detHTML(r,noQ){
 if(r.dn){const dd=S.disc[r.dn]||{};return `<div class="row"><a class="btn sm acc" href="#d-${r.dn}">Abrir a prova</a>${dd.nota!=null?(usaFmt(r.dn),`<span class="mono">nota ${dd.nota.toFixed(1)}/${DCF.max}</span>`):""}</div>`;}
 const o=A(r.id),nc=r.k&&CBYK[r.k]?CBYK[r.k].length:0,st=topicStat(r.k);
 const revs=o.c?REVS.map(([f,n,lab])=>{const due=addD(o.c,n);const cls=o[f]?"on":due<=today()?"due":"";return `<button class="rv ${cls}" data-act="rv" data-f="${f}">${lab} · ${fmt(due)}</button>`;}).join(""):"";
 return `${noQ?"":`<div class="row"><label>Questões <input class="numin" type="number" min="0" inputmode="numeric" data-f="q" value="${o.q||""}" id="q-${r.id}"></label>
  <label>Acertos <input class="numin" type="number" min="0" inputmode="numeric" data-f="a" value="${o.a||""}" id="a-${r.id}"></label>
  ${o.q?`<span class="mono">${Math.round((o.a||0)/o.q*100)}%</span>`:""}</div>`}
  ${(()=>{const mk=MATK[r.mat],x=mk?extDia(r.d)[mk]:null;return x&&x.q?`<div class="row mono muted" style="font-size:12px">Questões do dia (${esc(r.mat)}): ${x.q} · ${Math.round(Math.min(x.a||0,x.q)/x.q*100)}%${x.f?" · "+esc(x.f):""} <span>entram no critério dos assuntos marcados como blocos</span></div>`:"";})()}
  ${revs?`<div class="revs">${revs}</div>`:""}
  <div class="row"><button class="btn sm ghost" data-act="expl">Explicação</button>${r.k?`<a class="btn sm ghost" href="#nota-k-${esc(r.k)}">Caderno${nStDe(r.k)==="pronto"?" ✓":""}</a>`:""}
  ${nc?`<button class="btn sm acc" data-act="fc">Flashcards · ${nc}</button>`:`<span class="mono muted">flashcards deste assunto: próximo lote</span>`}
  <button class="btn sm ghost ai" data-act="gen">✦ Gerar itens</button></div>`;}
function bindItems(root){
 $$(".item",root).forEach(el=>{if(el._bound)return;el._bound=1;const id=el.dataset.id,r=BYID[id],nq=!!el.closest("#blocosHoje,#semana");
  el.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const act=b.dataset.act;
   if(act==="ck"){const on=!isDone(id);setDone(id,on);if(r.dn){const dd=Object.assign({},S.disc[r.dn]||{});if(on)dd.done=today();else delete dd.done;S.disc[r.dn]=dd;save("disc");}
    el.classList.toggle("done",on);b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);
    const lt=$(".late",el);if(lt&&on)lt.remove();
    if(on)toast(r.t==="Questões"?"Concluída. Revisões em "+REVS.map(x=>x[2]).join(", ")+" agendadas, e os itens entram na sua fila.":"Concluída.");
    const det=$(".det",el);if(!det.hidden)det.innerHTML=detHTML(r,nq);updateBadge();}
   if(act==="more"){const det=$(".det",el);det.hidden=!det.hidden;if(!det.hidden)det.innerHTML=detHTML(r,nq);}
   if(act==="rv"){const o=Object.assign({},S.aulas[id]);o[b.dataset.f]=!o[b.dataset.f];S.aulas[id]=o;save("aulas");$(".det",el).innerHTML=detHTML(r,nq);updateBadge();}
   if(act==="expl"){XFROM=location.hash||"#hoje";XAUTO=true;location.hash="x-"+r.k;}
   if(act==="fc"){startSession(CBYK[r.k].slice(),r.k);location.hash="flashcards";}
   if(act==="gen"){GENK=r.k;location.hash="flashcards";setTimeout(()=>{const g=$("#genbox");if(g)g.scrollIntoView({behavior:"smooth"});},150);}
  });
  el.addEventListener("change",e=>{const inp=e.target.closest("input[data-f]");if(!inp)return;const o=Object.assign({},S.aulas[id]||{});const v=Math.max(0,parseInt(inp.value,10)||0);
   if(v)o[inp.dataset.f]=v;else delete o[inp.dataset.f];if(o.a&&o.q&&o.a>o.q){o.a=o.q;}
   if(Object.keys(o).length)S.aulas[id]=o;else delete S.aulas[id];save("aulas");$(".det",el).innerHTML=detHTML(r,nq);});
 });}
function updateBadge(){const n=reviews().filter(x=>x.due<=today()).length;const a=$('#tabs a[data-r="revisoes"]');a.innerHTML="Revisões"+(n?`<b>${n}</b>`:"");
 const q=queue().all.length;const f=$('#tabs a[data-r="flashcards"]');f.innerHTML="Flashcards"+(q?`<b class="q">${q}</b>`:"");
 const nl=$('#tabs a[data-r="normativos"]');if(nl){const n=leiDue().length;nl.innerHTML="Normativos"+(n?`<b class="q">${n}</b>`:"");}
 const fy=$('#tabs a[data-r="feynman"]');if(fy){const o=((S.fey&&S.fey.dias)||{})[today()];const ok=o&&Array.isArray(o.qs)&&o.qs.filter((x,i)=>(o.av||[])[i]).length>=Math.min(5,o.qs.length);const nr=feyRevDue().length;fy.innerHTML="Feynman"+(ok?(nr?`<b class="q">${nr}</b>`:""):`<b class="q">${5+nr}</b>`);}}
function lastRel(){const d=(S.rel&&S.rel.dias)||{};const ks=Object.keys(d).sort();return ks.length?Object.assign({data:ks[ks.length-1]},d[ks[ks.length-1]]):null;}

// ---------- HOJE ----------
// resumo do topo: grande ao abrir, pequeno ao rolar; o espaçador compensa a altura, para a página não pular
let rsEl=null,rsH0=0,rsDist=200,rsQ=0;
function rsAplica(){rsQ=0;if(!rsEl||!rsEl.isConnected)return;const k=Math.min(1,Math.max(0,scrollY/rsDist));rsEl.style.setProperty("--k",k.toFixed(3));rsEl.classList.toggle("linha",k>=.8);const e=$("#rsEsp");if(e)e.style.height=(rsH0-rsEl.offsetHeight)+"px";}
function rsInicia(){rsEl=$("#resumo");if(!rsEl)return;const b=$("#topo"),alt=b?b.offsetHeight:53;document.documentElement.style.setProperty("--topo",alt+"px");rsEl.style.setProperty("--k","1");rsEl.classList.add("linha");const hMin=rsEl.offsetHeight;rsEl.style.setProperty("--k","0");rsEl.classList.remove("linha");const ap=$("#app");rsEl.style.marginTop=(alt-(ap.getBoundingClientRect().top+scrollY+parseFloat(getComputedStyle(ap).paddingTop)))+"px";rsH0=rsEl.offsetHeight;rsDist=Math.max(80,rsH0-hMin);rsAplica();}
addEventListener("scroll",()=>{if(rsEl&&!rsQ)rsQ=requestAnimationFrame(rsAplica);},{passive:true});
addEventListener("resize",()=>{if(rsEl&&rsEl.isConnected)rsInicia();});
function vHoje(){
 const t=today(),rowsT=ROWS.filter(r=>r.d===t).sort((a,b)=>a.h<b.h?-1:1);
 const Q=ROWS.filter(r=>r.t==="Questões"),qd=Q.filter(r=>isDone(r.id)).length,exp=Q.filter(r=>r.d<=t).length;
 const due=reviews().filter(x=>x.due<=t),late=lateRows();
 const fila=queue();const cs=cardStats(ALLC);
 const reforco=TOPK.map(topicStat).filter(s=>s.st==="ref");
 const rel=lastRel();
 let next=null;if(!rowsT.length){next=ROWS.find(r=>r.d>t);}
 const groups={};rowsT.forEach(r=>(groups[r.h]=groups[r.h]||[]).push(r));
 app.innerHTML=`
 <section class="hero resumo" id="resumo"><div class="rs-in">
  <div class="rs-corpo"><div class="rs-cab"><span class="rs-data">${esc(fmtL(t))}</span>
   ${rowsT.length?`<h1>Hoje: <span class="hl">${(n=>n+(n===1?" assunto":" assuntos"))(rowsT.filter(r=>r.t==="Questões").length)}</span>${rowsT.some(r=>r.dn)?" + discursiva":""}</h1><p class="rs-dica muted">Clique no assunto do dia para incluir questões na Busca. Depois, faça a fila de hoje: as revisões de 24 horas e 14 dias dos assuntos.</p>`:next?`<p class="rs-prox">Próximo bloco: ${esc(fmtL(next.d))}.</p>`:""}</div>
   <div class="kpis">
    <div class="kpi"><b>${qd}/${Q.length}</b><span><span class="lg">assuntos concluídos</span><span class="cp">assuntos</span></span></div>
    <div class="kpi"><b style="color:${late.length?"var(--bad)":"inherit"}">${late.length}</b><span>atrasados</span></div>
    <div class="kpi"><b style="color:${eaFilaHoje().length?"var(--warn)":"inherit"}">${eaFilaHoje().length}</b><span><span class="lg">revisões de assunto</span><span class="cp">revisões</span></span></div>
    <div class="kpi"><b>${pctTxt(AP.indicadores(eaRegs(),eaErros(),{}).acerto)}</b><span><span class="lg">acerto nas questões</span><span class="cp">acerto</span></span></div>
   </div></div>
   <div class="rs-bar"><div class="bar2" title="concluído x previsto até hoje"><i style="width:${Q.length?qd/Q.length*100:0}%"></i><em style="left:${Q.length?exp/Q.length*100:0}%"></em></div>
   <div class="legend rs-leg"><span><i style="background:var(--accent)"></i>concluído</span><span><i style="background:var(--stamp)"></i>onde o cronograma esperava você hoje (${exp})</span></div></div>
 </div></section><div id="rsEsp"></div>
 ${rgHTML()}
 <section class="sec" id="semana">${semanaHTML()}</section>
 ${eaFilaHojeHTML()}

 <section class="sec" id="qdia">${qdiaHTML(t,rowsT)}</section>
 ${eaReforcoHTML()}
 ${hsec("atrasados","Atrasados",late.length,`<a class="btn sm ghost" href="#cronograma">Abrir cronograma</a>`,`<div class="card">${late.length?late.slice(0,6).map(r=>`<div class="slot"><div class="h">${fmt(r.d)}</div>${itemHTML(r,{cad:1})}</div>`).join("")+(late.length>6?`<p class="mono muted">+ ${late.length-6} no cronograma (filtro "Atrasados").</p>`:""):`<div class="empty">Nada atrasado.</div>`}</div>`)}`;
 rsInicia();
 bindItems(app);bindRevs(app);bindSemana();bindQdia(t,rowsT);
 {const g=$("#goRG");if(g)g.onclick=rgIniciar;}
 $$("[data-gen]",app).forEach(b=>b.onclick=()=>{GENK=b.dataset.gen;location.hash="flashcards";});
 $$("[data-fck]",app).forEach(b=>b.onclick=()=>{startSession(CBYK[b.dataset.fck].slice(),b.dataset.fck);location.hash="flashcards";});
 $$("details.hsec",app).forEach(d=>d.addEventListener("toggle",()=>{if(d.open)HOPEN.add(d.dataset.s);else HOPEN.delete(d.dataset.s);}));
}
const HOPEN=new Set();
function hsec(id,tit,n,extra,body){return `<details class="sec hsec" data-s="${id}"${HOPEN.has(id)?" open":""}><summary class="head"><span class="hsl"><svg class="hchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg><h2>${tit}</h2><span class="hcnt${n?"":" z"}">${n}</span></span>${extra||""}</summary><div class="hbody">${body}</div></details>`;}
// ---------- questões do dia por matéria ----------
function qdiaHTML(t,rowsT){const day=extDia(t);
 const mats=[...new Set(rowsT.filter(r=>r.t==="Questões"&&r.mat&&MATK[r.mat]).map(r=>r.mat))];
 Object.keys(day).forEach(mk=>{const m=KMAT[mk];if(m&&!mats.includes(m))mats.push(m);});
 const rest=MATS.filter(m=>MATK[m]&&!mats.includes(m));
 const row=m=>{const mk=MATK[m],x=day[mk]||{},bl=rowsT.filter(r=>r.mat===m&&r.k).map(r=>r.k);
  return `<div class="slot" data-mk="${mk}"><div class="h">${esc(m)}</div><div class="det" style="margin-top:0">
   <div class="row mono muted" style="font-size:12px">${bl.length?"Vale para os blocos de hoje: "+bl.join(" + "):"Sem bloco desta matéria hoje"}</div>
   <div class="row"><label>Questões <input class="numin" type="number" min="0" inputmode="numeric" data-x="q" value="${x.q||""}"></label>
   <label>Acertos <input class="numin" type="number" min="0" inputmode="numeric" data-x="a" value="${x.a||""}"></label>
   <label>Fonte <select class="sel" data-x="f"><option value="">–</option>${FONTES.map(f=>`<option ${x.f===f?"selected":""}>${f}</option>`).join("")}</select></label>
   <span class="mono qpct">${x.q?Math.round(Math.min(x.a||0,x.q)/x.q*100)+"%":""}</span></div>${pqSlotHTML(mk)}</div></div>`;};
 return `<div class="head"><h2>Questões do dia</h2><span class="mono muted">por matéria · contam no status dos assuntos marcados</span></div>
  <div class="card">${mats.length?mats.map(row).join(""):`<div class="empty" style="padding:10px">Sem blocos de questões hoje.</div>`}
  ${rest.length?`<div class="row" style="margin-top:10px"><select class="sel" id="qdiaAdd"><option value="">+ registrar outra matéria</option>${rest.map(m=>`<option value="${MATK[m]}">${esc(m)}</option>`).join("")}</select></div>`:""}</div>`;}
function bindQdia(t,rowsT){const box=$("#qdia");if(!box)return;pqBind(box);
 box.addEventListener("change",e=>{const add=e.target.closest("#qdiaAdd");
  if(add){const mk=add.value;if(!mk)return;
   const m=KMAT[mk];setTimeout(()=>{box.innerHTML=qdiaHTML(t,rowsT.concat([{t:"Questões",mat:m,k:null}]));const n=$(`[data-mk="${mk}"] [data-x=q]`,box);if(n)n.focus();},0);return;}
  const el=e.target.closest("[data-x]");if(!el)return;const sl=el.closest("[data-mk]");const mk=sl.dataset.mk;
  const o=Object.assign({},extDia(t)[mk]||{});
  if(el.dataset.x==="f"){if(el.value)o.f=el.value;else delete o.f;}
  else{const v=Math.max(0,parseInt(el.value,10)||0);if(v)o[el.dataset.x]=v;else delete o[el.dataset.x];}
  if(o.a&&o.q&&o.a>o.q)o.a=o.q;
  o.b=rowsT.filter(r=>r.mat===KMAT[mk]&&r.k).map(r=>r.k);if(!o.b.length)delete o.b;
  extSet(t,mk,o);const pe=$(".qpct",sl);if(pe)pe.textContent=o.q?Math.round(Math.min(o.a||0,o.q)/o.q*100)+"%":"";
  if(el.dataset.x==="a"&&o.a!==undefined&&String(o.a)!==el.value)el.value=o.a;
  if(o.q)toast("Questões do dia salvas em "+KMAT[mk]+".");});}
// ---------- semana na tela inicial: só horário e matéria ----------
let HWK=null;
const hm=s=>{const m=String(s).match(/^(\d\d):(\d\d)$/);if(!m)return s;return (+m[1])+"h"+(m[2]==="00"?"":m[2]);};
const spanOf=h=>{const m=String(h).match(/^(\d\d:\d\d)–(\d\d:\d\d)$/);return m?{a:m[1],b:m[2]}:null;};
const minOf=s=>{const [h,m]=s.split(":").map(Number);return h*60+m;};
const fmin=m=>Math.floor(m/60)+"h"+(m%60?String(m%60).padStart(2,"0"):"");
function blocoInfo(r){const parts=r.a.split(" – ");
 if(r.t==="Questões")return {tag:r.pc,tit:r.mat||parts[0],sub:""};
 if(r.pc==="D")return {tag:"Disc.",tit:"Discursiva",sub:[(parts[1]||"").split(" ")[0],parts[3]].filter(Boolean).join(" · ")};
 if(r.t==="Simulado")return {tag:"Sim.",tit:"Simulado",sub:(parts[1]||"").replace(/^./,c=>c.toUpperCase())};
 return {tag:"Rev.",tit:parts[0].replace(/\s+\d+$/,""),sub:""};}
function blocosDia(d){const out=[];
 ROWS.filter(r=>r.d===d).sort((a,b)=>a.h<b.h?-1:a.h>b.h?1:0).forEach(r=>{const inf=blocoInfo(r),sp=spanOf(r.h),key=r.pc+"|"+inf.tit+"|"+inf.sub,L=out[out.length-1];
  if(L&&sp&&L.sp&&L.key===key&&minOf(sp.a)<=minOf(L.sp.b)){if(minOf(sp.b)>minOf(L.sp.b))L.sp.b=sp.b;L.rows.push(r);return;}
  out.push({key,pc:r.pc,inf,sp:sp?{a:sp.a,b:sp.b}:null,h:r.h,rows:[r]});});
 return out;}
function wkLink(b,d){const R=b.rows;const dr=R.find(r=>r.dn);if(dr)return "#d-"+dr.dn;
 if(R.some(r=>r.t==="Simulado"))return SIM_DIAS().some(x=>x[0]===d)?"#sim-"+d:"#simulados";
 const ks=R.filter(r=>r.k);if(ks.length){const r=ks.find(r=>!isDone(r.id))||ks[0];return "#busca-"+eaEnc(r.mat+"|"+r.sub);}
 const a=(R[0].a||"");if(/^Abertura/.test(a))return "#flashcards";if(/^Feynman/.test(a))return "#feynman";if(/^(Segunda passada|Reforço)/.test(a))return "#evolucao";
 if(b.pc==="R"||R[0].t==="Revisão")return "#revisoes";return "#cronograma";}
function semanaHTML(){const t=today();if(!ROWS.length)return `<div class="head"><h2>Semana</h2></div><div class="card empty">Seu cronograma está vazio. Preencha <span class="mono">dados/cronograma.json</span> e gere o site de novo.</div>`;const first=ROWS[0].d,last=ROWS[ROWS.length-1].d;
 if(!HWK){HWK=t<first?first:t>last?addD(last,-2):t;}
 const days=[0,1,2].map(i=>addD(HWK,i)),tot={};
 const cols=days.map(d=>{const rs=ROWS.filter(r=>r.d===d).sort((a,b)=>a.h<b.h?-1:a.h>b.h?1:0),dt=toD(d);
  blocosDia(d).forEach(b=>{if(b.sp)tot[b.pc]=(tot[b.pc]||0)+minOf(b.sp.b)-minOf(b.sp.a);});
  const g={};rs.forEach(r=>(g[r.h]=g[r.h]||[]).push(r));const cnt=rs.filter(r=>r.t==="Questões"||r.t==="Discursiva"),dn=cnt.filter(r=>isDone(r.id)).length;
  return `<div class="card wk3d${d===t?" hoje":""}${d<t?" passado":""}"><div class="wk3h"><span>${DSEM[dt.getDay()]}</span><b>${dt.getDate()} de ${MESES[dt.getMonth()]}</b>${d===t?"<em>hoje</em>":""}${cnt.length?`<span class="mono muted wk3c">${dn}/${cnt.length} feitos</span>`:""}</div>
   ${rs.length?Object.keys(g).map(h=>`<div class="slot"><div class="h">${esc(h)}</div><div class="grid">${g[h].map(r=>itemHTML(r,{link:1,cad:1})).join("")}</div></div>`).join(""):`<div class="empty">Dia livre.</div>`}</div>`;}).join("");
 const resumo=(MULTI?PIDS:PIDS.slice().reverse()).concat(["D","R"]).filter(p=>tot[p]).map(p=>`<span><i style="background:${PCOL[p]}"></i>${p==="D"?"Discursiva":p==="R"?"Revisão":pRot(p)} ${fmin(tot[p])}</span>`).join("");
 const a=toD(days[0]),b=toD(days[2]);const lab=a.getMonth()===b.getMonth()?`${a.getDate()} a ${b.getDate()} de ${MESES[b.getMonth()]}`:`${fmt(days[0])} a ${fmt(days[2])}`;
 return `<div class="head"><div><h2>Semana</h2><span class="mono muted">${esc(lab)} · 3 dias por vez</span></div>
  <div class="wk-nav"><button class="btn sm ghost" data-wk="-1" aria-label="3 dias antes" ${HWK<=first?"disabled":""}>‹</button><button class="btn sm ghost" data-wk="0" ${HWK===t?"disabled":""}>Hoje</button><button class="btn sm ghost" data-wk="1" aria-label="3 dias depois" ${addD(HWK,2)>=last?"disabled":""}>›</button></div></div>
  <div class="wk3">${cols}</div>${resumo?`<div class="legend wk-r"><span class="mono">Tempo planejado:</span>${resumo}</div>`:""}`;}
function bindSemana(){const el=$("#semana");if(!el)return;bindItems(el);el.onclick=e=>{const b=e.target.closest("[data-wk]");if(!b||b.disabled)return;const v=+b.dataset.wk;HWK=v===0?null:addD(HWK,3*v);el.innerHTML=semanaHTML();bindItems(el);};}
function revRow(x){return `<div class="slot" data-rid="${x.id}" data-f="${x.f}"><div class="h" style="color:${x.late?"var(--bad)":"var(--warn)"}">${x.lab} · ${fmt(x.due)}</div>
 <div class="item"><button class="ck" data-act="rvd" aria-label="Marcar revisão feita">✓</button><div class="body"><div class="t">${esc(x.r.a)}</div><div class="meta">${chip(x.r)}${x.late?`<span class="late">atrasada ${diffD(today(),x.due)}d</span>`:""}${x.r.k&&CBYK[x.r.k]?`<button class="more" data-act="rvfc">revisar com itens C/E</button>`:""}</div></div></div></div>`;}
function bindRevs(root){$$("[data-rid]",root).forEach(el=>el.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const id=el.dataset.rid;
 if(b.dataset.act==="rvd"){const o=Object.assign({},S.aulas[id]);o[el.dataset.f]=true;S.aulas[id]=o;save("aulas");el.style.opacity=".4";b.classList.add("on");toast("Revisão registrada.");updateBadge();}
 if(b.dataset.act==="rvfc"){startSession(CBYK[BYID[id].k].slice(),BYID[id].k);location.hash="flashcards";}}));}

// ---------- CRONOGRAMA ----------
let wk=null,cf="todos";
function vCron(){
 if(eaCronModo()==="calendario"){vCronCal();return;}
 const t=today();if(!ROWS.length){app.innerHTML=`<div class="head"><h2>Cronograma</h2></div><div class="card empty" style="margin-top:12px">Nenhum bloco no cronograma. Preencha <span class="mono">dados/cronograma.json</span> (veja o README) e gere o site de novo.</div>`;return;}
 if(!wk)wk=monday(t<ROWS[0].d?ROWS[0].d:t);
 const first=monday(ROWS[0].d),last=monday(ROWS[ROWS.length-1].d);
 let body="";
 if(cf==="atrasados"){const L=lateRows();body=`<div class="card">${L.length?L.map(r=>`<div class="slot"><div class="h">${fmt(r.d)}<br>${esc(r.h)}</div>${itemHTML(r)}</div>`).join(""):`<div class="empty">Nada atrasado. Excelente.</div>`}</div>`;}
 else{const days=[...Array(7)].map((_,i)=>addD(wk,i));
  body=days.map(d=>{let rs=ROWS.filter(r=>r.d===d);if(cf==="pendentes")rs=rs.filter(r=>!isDone(r.id));if(PIDS.concat(["D"]).includes(cf))rs=rs.filter(r=>r.ps.includes(cf));
   if(!rs.length&&cf!=="todos")return "";
   const g={};rs.sort((a,b)=>a.h<b.h?-1:1).forEach(r=>(g[r.h]=g[r.h]||[]).push(r));
   return `<div class="cday ${d===t?"today":""}" id="cd-${d}"><h3>${esc(fmtL(d).replace(/^./,c=>c.toUpperCase()))}${d===t?` <span class="stamp" style="font-size:10px">hoje</span>`:""}<small>${rs.length?rs.filter(r=>isDone(r.id)).length+"/"+rs.length:""}</small></h3>
   <div class="card">${rs.length?Object.keys(g).map(h=>`<div class="slot"><div class="h">${esc(h)}</div><div class="grid">${g[h].map(r=>itemHTML(r)).join("")}</div></div>`).join(""):`<div class="empty" style="padding:8px">Livre</div>`}</div></div>`;}).join("")||`<div class="card empty">Nada com esse filtro nesta semana.</div>`;}
 app.innerHTML=`<div class="head"><h2>Cronograma</h2>${eaModoHTML("lista")}
  ${cf!=="atrasados"?`<div class="wknav"><button class="btn sm ghost" id="wp" ${wk<=first?"disabled":""} aria-label="Semana anterior">←</button><span class="mono">${fmt(wk)} – ${fmt(addD(wk,6))}</span><button class="btn sm ghost" id="wn" ${wk>=last?"disabled":""} aria-label="Próxima semana">→</button><button class="btn sm" id="wt">Hoje</button></div>`:""}</div>
  <div class="filters" style="margin:12px 0 4px">${[["todos","Tudo"],["pendentes","Pendentes"],["atrasados","Atrasados ("+lateRows().length+")"]].concat((MULTI?PIDS:PIDS.slice().reverse()).map(p=>[p,pRot(p)]),[["D","Discursivas"]]).map(([k,l])=>`<button data-f="${k}" class="${cf===k?"on":""}">${l}</button>`).join("")}</div>
  ${body}`;
 bindItems(app);eaModoLiga();
 $$(".filters button",app).forEach(b=>b.onclick=()=>{cf=b.dataset.f;vCron();});
 const p=$("#wp"),n=$("#wn"),w=$("#wt");if(p)p.onclick=()=>{wk=addD(wk,-7);vCron();};if(n)n.onclick=()=>{wk=addD(wk,7);vCron();};if(w)w.onclick=()=>{wk=monday(t);vCron();};
}

// ---------- REVISÕES ----------
function vRev(){
 const t=today(),R=reviews(),late=R.filter(x=>x.late),hj=R.filter(x=>x.today),prox=R.filter(x=>x.due>t&&diffD(x.due,t)<=7);
 const blk=(tit,L,empty)=>`<section class="sec"><h2>${tit} <span class="mono muted">${L.length}</span></h2><div class="card">${L.length?L.map(revRow).join(""):`<div class="empty">${empty}</div>`}</div></section>`;
 app.innerHTML=`<h2>Revisões espaçadas</h2><p class="muted" style="margin:6px 0 0;max-width:62ch">Cada assunto concluído gera ${REVS.length} revisões: ${REVS.map(x=>x[2]).join(", ").replace(/, ([^,]*)$/," e $1")} depois. Em assunto marcado como "Atenção", a primeira revisão já vem com ${CFG.srs.extrasAtencao} itens extras na fila de flashcards.</p>
 ${Object.keys(S.aulas).some(id=>S.aulas[id].c)?"":`<div class="card empty" style="margin-top:16px">Ainda não há revisões. Elas aparecem quando você marca um assunto como concluído.</div>`}
 ${blk("Atrasadas",late,"Nenhuma revisão atrasada.")}${blk("Hoje",hj,"Nada para hoje.")}${blk("Próximos 7 dias",prox,"Nada programado nos próximos 7 dias.")}`;
 bindRevs(app);}

// ---------- FLASHCARDS ----------
let SES=null,GENK="auto";
function startSession(list,label){SES={list:shuffle(list).slice(0,Math.min(list.length,40)),i:0,res:[],phase:"ask",label};}
let fsrc="fila",fmat=MATS[0],fn=20;
function poolFor(src){const t=today();
 if(src==="fila")return queue().all;
 if(src==="concluidos")return ALLC.filter(c=>BYKEY[c.k]&&isDone(BYKEY[c.k].id));
 if(src==="errados")return ALLC.filter(c=>S.cards[c.id]&&S.cards[c.id].last===0);
 if(src==="ineditos")return ALLC.filter(c=>!S.cards[c.id]&&BYKEY[c.k]&&BYKEY[c.k].d<=addD(t,1));
 if(src==="gerados")return ALLC.filter(c=>c.gen);
 if(src==="pdf")return ALLC.filter(c=>c.pq);
 if(src==="dificeis")return ALLC.filter(c=>c.h||(c.gen&&c.d));
 if(src==="materia")return ALLC.filter(c=>BYKEY[c.k]&&BYKEY[c.k].mat===fmat);
 return ALLC;}
function vFc(){
 if(SES&&SES.i<SES.list.length)return renderCard();
 if(SES&&SES.i>=SES.list.length&&SES.list.length)return renderEnd();
 const srcs=[["fila","Fila de hoje"],["concluidos","Assuntos que concluí"],["ineditos","Ainda não vistos"],["errados","Só os que errei"],["dificeis","Nível difícil"],["pdf","Minhas questões (PDF)"],["gerados","Criados pelo Claude"],["materia","Por matéria"]];
 const pool=poolFor(fsrc);const cs=cardStats(ALLC);
 const matsWith=MATS.filter(m=>ALLC.some(c=>BYKEY[c.k]&&BYKEY[c.k].mat===m));
 const concl=TOPK.filter(k=>isDone(BYKEY[k].id));
 const topOpts=k=>`<option value="${k}" ${GENK===k?"selected":""}>${esc(BYKEY[k].mat+" · "+BYKEY[k].sub)}</option>`;
 app.innerHTML=`<div class="fcx"><h2>Flashcards Certo ou Errado</h2>
 <p class="muted" style="margin:6px 0 14px">Responda, diga sua certeza e veja a motivação. Cada item volta no dia certo: errou ou chutou, volta amanhã; acertou com certeza, o intervalo cresce (${IV.join(", ")} dias).</p>
 <div class="card"><div class="filters">${srcs.map(([k,l])=>`<button data-s="${k}" class="${fsrc===k?"on":""}">${l}</button>`).join("")}</div>
  ${fsrc==="materia"?`<div style="margin-top:10px"><select class="sel" id="fmat" aria-label="Matéria">${matsWith.map(m=>`<option ${m===fmat?"selected":""}>${esc(m)}</option>`).join("")}</select></div>`:""}
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:14px"><span class="mono">${pool.length} itens disponíveis</span><span class="sp"></span>
  ${fsrc==="fila"?"":`<label class="mono muted">por rodada <select class="sel" id="fn">${[10,20,40].map(n=>`<option ${n===fn?"selected":""}>${n}</option>`).join("")}</select></label>`}
  <button class="btn acc" id="go" ${pool.length?"":"disabled"}>Começar</button></div>
  ${!pool.length&&fsrc==="fila"?`<p class="muted" style="margin:10px 0 0">Fila zerada. Conclua um assunto no cronograma para liberar itens novos, ou escolha outra fonte.</p>`:""}</div>
 <div class="card ai" style="margin-top:12px" id="genbox"><div class="head"><h3>✦ Criar itens novos com o Claude</h3><span class="mono muted">${esc(CFG.claude.rotuloCurto)}</span></div>
  <p class="muted" style="margin:6px 0 10px">O Claude escreve itens inéditos no nível difícil do ${BANCA} sobre o assunto escolhido (situações-problema e normas misturadas), com a motivação de cada um. Eles entram na sua fila.</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select class="sel" id="genk" aria-label="Assunto" style="flex:1 1 260px"><option value="auto" ${GENK==="auto"?"selected":""}>Meus pontos fracos (automático)</option>${concl.map(topOpts).join("")}${TOPK.filter(k=>!isDone(BYKEY[k].id)&&BYKEY[k].d<=addD(today(),3)).map(topOpts).join("")}</select>
  <select class="sel" id="genn" aria-label="Quantidade">${[6,10,15].map(n=>`<option>${n}</option>`).join("")}</select><button class="btn acc" id="genGo">Criar itens</button><button class="btn ghost" id="genStop" hidden>Parar</button></div>
  <div class="aiout" id="genOut" hidden></div></div>
 <div class="card ai" style="margin-top:12px"><div class="head"><h3>✦ Explique em 1 minuto</h3><span class="mono muted">técnica de Feynman</span></div>
  <p class="muted" style="margin:6px 0 10px">Explique o assunto com suas palavras, como se fosse para alguém leigo. O Claude dá uma nota e aponta o que faltou.</p>
  <select class="sel" id="exk" aria-label="Assunto" style="width:100%">${(concl.length?concl:TOPK.filter(k=>BYKEY[k].d<=today())).map(k=>`<option value="${k}">${esc(BYKEY[k].mat+" · "+BYKEY[k].sub)}</option>`).join("")}</select>
  <textarea class="ta" id="exTxt" placeholder="Em até 5 frases: o que é, para que serve, o que a banca troca..." style="margin-top:8px"></textarea>
  <div style="display:flex;gap:8px;margin-top:8px"><button class="btn acc" id="exGo">Avaliar minha explicação</button><button class="btn ghost" id="exStop" hidden>Parar</button></div>
  <div class="aiout" id="exOut" hidden></div></div>
 <div class="card" style="margin-top:12px"><div class="head"><h3>Seu desempenho</h3><button class="btn sm ghost" id="cpy">Copiar erros</button></div>
  <div class="kpis"><div class="kpi"><b>${Object.keys(S.cards).length}/${ALLC.length}</b><span>itens já vistos</span></div><div class="kpi"><b>${cs.n}</b><span>respostas</span></div><div class="kpi"><b>${cs.n?Math.round(cs.ok/cs.n*100)+"%":"–"}</b><span>de acerto</span></div><div class="kpi"><b>${ALLC.filter(c=>S.cards[c.id]&&S.cards[c.id].last===0).length}</b><span>para refazer</span></div></div>
  <p class="mono muted" style="margin:12px 0 0">${ALLC.filter(c=>!c.gen).length} itens fixos em ${Object.keys(CARDS).length} assuntos + ${ALLC.filter(c=>c.gen).length} criados pelo Claude. Calibração e tipos de erro estão na Evolução, na página inicial.</p></div></div>`;
 $$(".filters button",app).forEach(b=>b.onclick=()=>{fsrc=b.dataset.s;vFc();});
 const fm=$("#fmat");if(fm)fm.onchange=()=>{fmat=fm.value;vFc();};
 const fnn=$("#fn");if(fnn)fnn.onchange=e=>{fn=+e.target.value;};
 $("#go").onclick=()=>{SES={list:fsrc==="fila"?pool:shuffle(pool).slice(0,fn),i:0,res:[],phase:"ask",label:fsrc};vFc();};
 $("#cpy").onclick=()=>copyErr(ALLC.filter(c=>S.cards[c.id]&&S.cards[c.id].last===0));
 $("#genk").onchange=e=>{GENK=e.target.value;};
 $("#genGo").onclick=gerarItens;
 $("#exGo").onclick=explicar;
}
function renderCard(){
 const c=SES.list[SES.i],r=BYKEY[c.k],st=S.cards[c.id];
 app.innerHTML=`<div class="fcx"><div class="head"><span class="mono muted">${SES.i+1} de ${SES.list.length}${SES.label==="fila"?" · fila de hoje":""}</span><button class="btn sm ghost" id="quit">Encerrar rodada</button></div>
 <div class="pbar">${SES.list.map((x,i)=>`<i class="${i<SES.res.length?(SES.res[i]===1?"ok":SES.res[i]===0?"no":"bl"):""} ${i===SES.i?"cur":""}"></i>`).join("")}</div>
 <div class="fcard" style="margin-top:12px"><div class="tp">${r?esc(r.mat+" · "+r.sub):esc(c.k)}${c.h||(c.gen&&c.d)?" · nível difícil":""}${c.pq?" · do seu PDF":""}${c.gen?" · ✦ criado pelo Claude":""}${st&&st.n?` · já respondido ${st.n}x`:""}</div>
  <div class="st">${esc(c.s)}</div>
  <div id="zone"></div></div></div>`;
 $("#quit").onclick=()=>{SES.list=SES.list.slice(0,SES.res.length);SES.i=SES.list.length;vFc();};
 drawZone();}
function drawZone(){const z=$("#zone"),c=SES.list[SES.i];if(!z)return;
 if(SES.phase==="ask"){z.innerHTML=`<div class="fans"><button class="C" data-v="1">Certo</button><button class="E" data-v="0">Errado</button><button class="B" data-v="b">Em branco</button></div><p class="mono muted" style="margin:8px 0 0">Teclado: C, E ou B.</p>`;
  $$(".fans button",z).forEach(b=>b.onclick=()=>pick(b.dataset.v));}
 else if(SES.phase==="conf"){z.innerHTML=`<p style="margin:0 0 8px;font-weight:700">Você marcou ${SES.pick===1?"CERTO":"ERRADO"}. Qual a sua certeza?</p><div class="conf"><button data-c="c">Certeza</button><button data-c="a">Acho</button><button data-c="x">Chute</button></div><p class="mono muted" style="margin:8px 0 0">Teclado: 1, 2 ou 3. Isso calibra quando vale responder e quando vale deixar em branco.</p>`;
  $$(".conf button",z).forEach(b=>b.onclick=()=>answer(SES.pick,b.dataset.c));}
 else{z.innerHTML=verdict(c);bindVerdict(c);}}
function pick(v){if(SES.phase!=="ask")return;if(v==="b"){answer(-1,null);return;}SES.pick=+v;SES.phase="conf";drawZone();}
function verdict(c){const res=SES.res[SES.i],s=S.cards[c.id]||{};
 const head=res===1?"Acertou":res===0?"Errou":"Em branco";
 return `<div class="verdict ${res===1?"ok":res===0?"no":"bl"}"><b>${head} · gabarito: ${c.a?"CERTO":"ERRADO"}${SES.conf?` · você disse "${CONF[SES.conf]}"`:""}</b><p>${esc(c.m)}</p></div>
 ${res===0?`<div class="etype"><span class="mono muted">Por que você errou?</span><div class="filters">${ETIPOS.map(t=>`<button data-et="${t}" class="${s.et===t?"on":""}">${t}</button>`).join("")}</div></div>`:""}
 <div class="aibox ai"><button class="btn sm ghost" id="aiWhy">✦ ${res===1?"Explique melhor":"Por que errei?"}</button><button class="btn sm ghost" id="aiStop" hidden>Parar</button>
  <div class="aiout" id="aiOut" hidden></div>
  <form class="aiask" id="aiAsk" hidden><input class="aiin" id="aiQ" placeholder="Pergunte mais sobre este item…" aria-label="Pergunta para o Claude" autocomplete="off"><button class="btn sm acc">Perguntar</button></form></div>
 <div class="fcbar"><span class="mono muted">${s.due?"Volta em "+fmt(s.due):""}</span><button class="btn acc" id="nx">${SES.i+1<SES.list.length?"Próximo →":"Ver resultado"}</button></div>`;}
function bindVerdict(c){
 $$(".etype button",app).forEach(b=>b.onclick=()=>{const o=Object.assign({},S.cards[c.id]);const prev=o.et;o.et=b.dataset.et;const ets=Object.assign({},o.ets||{});if(prev&&ets[prev])ets[prev]--;ets[o.et]=(ets[o.et]||0)+1;o.ets=ets;S.cards[c.id]=o;save("cards");
  $$(".etype button",app).forEach(x=>x.classList.toggle("on",x===b));});
 const ctx={turns:null,ctl:null};
 const run=async(question)=>{if(!SAMPLE){toast("O Claude não está disponível aqui.");return;}
  const out=$("#aiOut"),stop=$("#aiStop"),why=$("#aiWhy");out.hidden=false;out.innerHTML=`<span class="muted">Pensando…</span>`;stop.hidden=false;why.disabled=true;
  const res=SES.res[SES.i],s=S.cards[c.id]||{};
  if(!ctx.turns){const base=`${PROF}\n\nItem (julgue certo ou errado): "${c.s}"\nGabarito: ${c.a?"CERTO":"ERRADO"}.\nExplicação de referência: ${c.m}\nA candidata ${res===-1?"deixou em branco":"marcou "+(SES.pick===1?"CERTO":"ERRADO")+" com o nível de certeza \""+CONF[SES.conf]+"\""}${s.et&&res===0?` e disse que o motivo do erro foi "${s.et}"`:""}.\n\n${res===1?"Explique em até 150 palavras por que o item está certo, aprofundando o ponto que a banca testa, e dê uma dica de memorização.":"Explique em até 150 palavras onde o raciocínio falhou, qual detalhe a banca usou para tornar o item "+(c.a?"certo":"errado")+", e dê uma dica concreta para não errar de novo."}`;
   ctx.turns=[{role:"user",content:base}];}
  else ctx.turns.push({role:"user",content:question});
  ctx.ctl=new AbortController();
  try{const r=await SAMPLE(ctx.turns,Object.assign({cache:false,signal:ctx.ctl.signal,onText:({text})=>{out.textContent=text;}},AIOPT));
   ctx.turns.push({role:"assistant",content:r.text});out.textContent=r.text;
   const m=document.createElement("div");m.className="mono muted ainote";m.textContent=modelNote(r)+(r.truncated?" · resposta cortada":"");out.appendChild(m);$("#aiAsk").hidden=false;}
  catch(e){const t=e&&e.text?e.text+"\n\n":"";const msg=aiErr(e);out.textContent=t+msg;if(!msg&&!t)out.hidden=true;if(ctx.turns.length<=1)ctx.turns=null;else if(ctx.turns[ctx.turns.length-1].role==="user")ctx.turns.pop();}
  finally{stop.hidden=true;why.disabled=false;}};
 $("#aiWhy").onclick=()=>run(null);
 $("#aiStop").onclick=()=>{if(ctx.ctl)ctx.ctl.abort();};
 $("#aiAsk").onsubmit=e=>{e.preventDefault();const q=$("#aiQ").value.trim();if(!q)return;$("#aiQ").value="";run(q);};
 const nx=$("#nx");nx.onclick=next;nx.focus({preventScroll:true});}
function answer(v,conf){const c=SES.list[SES.i];const res=v===-1?-1:(v===c.a?1:0);SES.res[SES.i]=res;SES.phase="shown";SES.conf=conf;
 const t=today();const o=Object.assign({n:0,ok:0},S.cards[c.id]);if(!o.f)o.f=t;
 if(res===-1){o.bl=(o.bl||0)+1;o.last=-1;}else{o.n++;if(res===1)o.ok++;o.last=res;
  const cf=Object.assign({},o.cf||{});const arr=(cf[conf]||[0,0]).slice();arr[0]++;if(res===1)arr[1]++;cf[conf]=arr;o.cf=cf;}
 o.t=t;schedule(o,res,conf);S.cards[c.id]=o;save("cards");
 const bars=$$(".pbar i",app);if(bars[SES.i])bars[SES.i].className=(res===1?"ok":res===0?"no":"bl")+" cur";
 drawZone();}

// ---------- REVISÃO GERAL (só no dia CFG.revisaoGeral): 3 itens C/E por revisão vencida ----------
const RG_DIA=CFG.revisaoGeral||"";
function rgPend(){const t=today();return reviews().filter(x=>x.due<=t&&x.r.k);}
function rgFeitos(k,t){return (CBYK[k]||[]).filter(c=>(S.cards[c.id]||{}).t===t);}
function rgSync(){const t=today(),porK={};rgPend().forEach(x=>{(porK[x.r.k]=porK[x.r.k]||[]).push(x);});let mud=0;
 Object.keys(porK).forEach(k=>{const q=Math.min((CBYK[k]||[]).length,3*porK[k].length);if(q>0&&rgFeitos(k,t).length>=q){porK[k].forEach(x=>{const o=Object.assign({},S.aulas[x.id]);o[x.f]=true;S.aulas[x.id]=o;});mud++;}});
 if(mud)save("aulas");return mud;}
function rgMonta(){const t=today();rgSync();const P=rgPend(),porK={};P.forEach(x=>{porK[x.r.k]=(porK[x.r.k]||0)+1;});
 let list=[],feitos=0;const falta=[];Object.keys(porK).forEach(k=>{const pool=CBYK[k]||[];const q=Math.min(pool.length,3*porK[k]);const f=rgFeitos(k,t).length;feitos+=Math.min(f,q);
  if(!q)falta.push(k);const rest=shuffle(pool.filter(c=>(S.cards[c.id]||{}).t!==t));list=list.concat(rest.slice(0,Math.max(0,q-f)));});
 feitos=Object.values(S.cards).filter(s=>s&&s.t===t).length;return {P,porK,list:shuffle(list),falta,feitos};}
function rgHTML(){const t=today();if(!RG_DIA||t!==RG_DIA)return "";const m=rgMonta();
 if(!m.P.length)return `<section class="sec"><div class="card fila"><div><span class="stamp ok" style="font-size:10px">Revisão geral · só hoje</span><h2 style="margin:10px 0 4px">Revisões atrasadas concluídas</h2><p class="muted" style="margin:0">Todas as revisões vencidas foram registradas.</p></div></div></section>`;
 const nk=Object.keys(m.porK).length;
 return `<section class="sec"><div class="card fila" style="border-left-color:var(--stamp)"><div><span class="stamp" style="font-size:10px">Revisão geral · só hoje</span><h2 style="margin:10px 0 4px">Revisão geral: ${m.P.length} revisões pendentes</h2>
  <p class="muted" style="margin:0">Faltam <b>${m.list.length} itens</b> C/E (3 por revisão, de ${nk} assuntos, misturados)${m.feitos?` · ${m.feitos} itens já respondidos hoje`:""}. O que você responde sai da lista e cada assunto é dado como revisado quando completa os itens dele, então pode parar e voltar depois.${m.falta.length?` Sem itens: ${esc(m.falta.join(", "))}.`:""}</p></div>
  <button class="btn acc" id="goRG" ${m.list.length?"":"disabled"}>Começar revisão geral</button></div></section>`;}
function rgIniciar(){const m=rgMonta();if(!m.list.length)return;const last={};m.list.forEach((c,i)=>{last[c.k]=i;});
 SES={list:m.list,i:0,res:[],phase:"ask",label:"revisão geral",rg:{last,feitos:{}}};location.hash="flashcards";if(CUR==="flashcards")vFc();}
function rgMarca(){if(!SES||!SES.rg)return;rgSync();if(SES.i>=SES.list.length)toast("Rodada da revisão geral concluída.");}
function next(){SES.i++;rgMarca();SES.phase="ask";SES.pick=null;SES.conf=null;vFc();updateBadge();}
function renderEnd(){const n=SES.res.length,ok=SES.res.filter(x=>x===1).length,er=SES.res.filter(x=>x===0).length,bl=n-ok-er,wrong=SES.list.filter((c,i)=>SES.res[i]===0);
 const liq=ok-er,base=ok+er;
 app.innerHTML=`<div class="fcx"><div class="card" style="text-align:center"><span class="stamp ${base&&ok/base>=.7?"ok":""} pop">${base&&ok/base>=.7?"Conferido":"Revisar"}</span>
 <h1 style="margin:14px 0 4px">${ok} certos · ${er} errados · ${bl} em branco</h1><p class="muted" style="margin:0">nota líquida ${BANCA} (certos − errados): <b style="color:var(--ink)">${liq}</b> de ${n}</p>
 <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px">${wrong.length?`<button class="btn acc" id="redo">Refazer os ${wrong.length} errados</button><button class="btn ghost" id="cpy">Copiar erros</button>`:""}<button class="btn ${wrong.length?"ghost":"acc"}" id="new">Voltar</button></div></div>
 ${wrong.length?`<section class="sec"><h3 style="margin-bottom:8px">Os que você errou</h3>${wrong.map(c=>`<div class="card" style="margin-bottom:8px"><div class="mono muted">${esc(BYKEY[c.k]?BYKEY[c.k].mat:c.k)}${S.cards[c.id]&&S.cards[c.id].et?" · "+esc(S.cards[c.id].et):""}</div><p style="font-family:var(--f-txt);margin:6px 0">${esc(c.s)}</p><div class="verdict no"><b>Gabarito: ${c.a?"CERTO":"ERRADO"}</b><p>${esc(c.m)}</p></div></div>`).join("")}</section>`:""}</div>`;
 const rd=$("#redo");if(rd)rd.onclick=()=>{SES={list:shuffle(wrong),i:0,res:[],phase:"ask",label:"redo"};vFc();};
 const cp=$("#cpy");if(cp)cp.onclick=()=>copyErr(wrong);
 $("#new").onclick=()=>{SES=null;vFc();};}
function copyErr(list){if(!list.length){toast("Nenhum erro registrado.");return;}
 const txt=list.map(c=>{const r=BYKEY[c.k];const s=S.cards[c.id]||{};return `[${r?r.mat+" – "+r.sub:c.k}]${s.et?" ("+s.et+")":""}\nItem: ${c.s}\nGabarito: ${c.a?"CERTO":"ERRADO"}. ${c.m}\n`;}).join("\n");
 const done=()=>toast("Copiado.");
 const fb=()=>{const ta=document.createElement("textarea");ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand("copy");done();}catch(e){toast("Não consegui copiar.");}ta.remove();};
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(done,fb);else fb();}
document.addEventListener("keydown",e=>{if(location.hash!=="#flashcards"||!SES||SES.i>=SES.list.length||e.target.closest("input,select,textarea"))return;
 const k=e.key.toLowerCase();
 if(SES.phase==="ask"){if(k==="c")pick("1");if(k==="e")pick("0");if(k==="b")pick("b");}
 else if(SES.phase==="conf"){if(k==="1")answer(SES.pick,"c");if(k==="2")answer(SES.pick,"a");if(k==="3")answer(SES.pick,"x");}
 else if(e.key==="Enter"&&!e.target.closest("button")){e.preventDefault();next();}});

// Claude: criar itens
let genCtl=null;
async function gerarItens(){if(!SAMPLE){toast("O Claude não está disponível aqui.");return;}
 const out=$("#genOut"),go=$("#genGo"),stop=$("#genStop");const n=+$("#genn").value;
 let alvo=[];
 if(GENK==="auto"){const fracos=TOPK.map(topicStat).filter(s=>s.st==="ref"||s.st==="aten").map(s=>s.k);
  const errs=ALLC.filter(c=>S.cards[c.id]&&S.cards[c.id].last===0);const ks=[...new Set(errs.map(c=>c.k).concat(fracos))].slice(0,4);
  alvo=ks.map(k=>({k,errs:errs.filter(c=>c.k===k).slice(0,3)}));}
 else alvo=[{k:GENK,errs:ALLC.filter(c=>c.k===GENK&&S.cards[c.id]&&S.cards[c.id].last===0).slice(0,3)}];
 if(!alvo.length){toast("Ainda não há erros ou assuntos fracos. Escolha um assunto na lista.");return;}
 const ref=alvo.map(x=>{const r=BYKEY[x.k];const ex=(CBYK[x.k]||[]).filter(c=>!c.gen).slice(0,3);
  return `- Código ${x.k}: ${r.mat} – ${r.sub}\n${x.errs.length?"  Itens que ela ERROU:\n"+x.errs.map(c=>`   • "${c.s}" (gabarito ${c.a?"C":"E"}; ${c.m})`).join("\n"):""}${ex.length?"\n  Exemplos de itens já existentes (não repita):\n"+ex.map(c=>`   • "${c.s}"`).join("\n"):""}`;}).join("\n");
 const prompt=`${PROF}\n\nCrie ${n} itens INÉDITOS no estilo ${BANCA} (a candidata julga certo ou errado) para treinar os pontos abaixo, distribuídos entre os códigos listados. NÍVEL: DIFÍCIL, ${CFG.claude.nivel}. A candidata já domina a letra básica; itens de definição literal são fáceis demais e NÃO servem. Regras: sempre uma afirmação para julgar (padrão ${BANCA}, nunca pergunta nem múltipla escolha); metade certos e metade errados. Cerca de metade dos itens traz uma SITUAÇÃO-PROBLEMA curta e concreta (órgão fictício, agente público, números ou datas) seguida de "Nessa situação, ..." pedindo para aplicar ou classificar o conceito. A outra metade MISTURA DOIS NORMATIVOS de referência${CFG.claude.paresNormas?" (ex.: "+CFG.claude.paresNormas+")":""}, de modo que errar uma das partes torna o item errado. Use as técnicas do nível difícil da banca: item meio certo (início correto e detalhe final errado: competência, prazo, órgão, "deve" x "pode"); troca de conceitos vizinhos${CFG.claude.conceitosVizinhos?" ("+CFG.claude.conceitosVizinhos+")":""}; conectivos que mudam a lógica ("porque", "embora", "desde que", "salvo"); exceção como regra; e itens CERTOS que parecem errados por serem incompletos ou contraintuitivos (para a banca, incompleto não é errado). Cada item precisa ter gabarito inequívoco. Até 700 caracteres por item. Priorize o que ela errou. A motivação começa com "Certo." ou "Errado." e diz em até 3 frases exatamente qual detalhe a banca testou, citando a norma.\n\nPontos:\n${ref}\n\nResponda somente com um array JSON no formato [{"k":"<código>","s":"<item>","a":true,"m":"<motivação>"}], onde "a" é true quando o item é CERTO.`;
 out.hidden=false;out.innerHTML=`<span class="muted">Pensando… costuma levar de 20 a 60 segundos.</span>`;go.disabled=true;stop.hidden=false;
 genCtl=new AbortController();stop.onclick=()=>genCtl.abort();
 try{const data=await SAMPLE.json(prompt,Object.assign({cache:false,signal:genCtl.signal},AIOPT));
  const allowed=new Set(alvo.map(x=>x.k));const items=Array.isArray(data)?data:(data&&Array.isArray(data.items)?data.items:[]);
  const ok=items.filter(x=>x&&allowed.has(String(x.k))&&typeof x.s==="string"&&x.s.length>=20&&x.s.length<=1100&&typeof x.a==="boolean");
  if(!ok.length){out.textContent="O Claude não devolveu itens válidos. Tente de novo.";return;}
  const g=Object.assign({},(S.gen&&S.gen.items)||{});const stamp=Date.now().toString(36);const novos=[];
  ok.slice(0,n).forEach((x,i)=>{const id="G"+stamp+i;g[id]={k:String(x.k),s:x.s.trim(),a:x.a,m:String(x.m||"").trim().slice(0,700),t:today(),d:1};novos.push(id);});
  const ks=Object.keys(g);if(ks.length>800)ks.sort().slice(0,ks.length-800).forEach(id=>delete g[id]);
  S.gen={items:g};save("gen");rebuildCards();
  out.innerHTML=`<b>${novos.length} itens criados.</b> Eles entram na sua fila (quando o assunto estiver concluído) e ficam no filtro "Criados pelo Claude". <button class="btn sm acc" id="genPlay">Responder agora</button>`;
  $("#genPlay").onclick=()=>{SES={list:shuffle(novos.map(id=>CBYID[id]).filter(Boolean)),i:0,res:[],phase:"ask",label:"gerados"};vFc();};
  updateBadge();}
 catch(e){out.textContent=aiErr(e);if(!out.textContent)out.hidden=true;}
 finally{go.disabled=false;stop.hidden=true;}}
// Claude: explique em 1 minuto
let exCtl=null;
async function explicar(){if(!SAMPLE){toast("O Claude não está disponível aqui.");return;}
 const k=$("#exk").value,txt=$("#exTxt").value.trim(),out=$("#exOut"),go=$("#exGo"),stop=$("#exStop");
 if(txt.length<40){toast("Escreva pelo menos duas frases.");return;}
 const r=BYKEY[k];const ref=(CBYK[k]||[]).filter(c=>!c.gen).slice(0,6).map(c=>`• ${c.s} → ${c.m}`).join("\n");
 const prompt=`${PROF}\n\nAssunto: ${r.mat} – ${r.sub}.\nPontos de referência (itens e motivações do material dela):\n${ref||"(sem itens de referência; use a norma)"}\n\nExplicação escrita pela candidata, com as palavras dela:\n"""${txt.slice(0,3000)}"""\n\nAvalie como uma examinadora exigente e gentil. Formato: primeira linha "Nota: X/10". Depois três partes curtas, cada uma começando com o rótulo: "O que você acertou:", "O que faltou ou está impreciso:", "Como eu diria em uma frase:". No máximo 180 palavras.`;
 out.hidden=false;out.innerHTML=`<span class="muted">Pensando…</span>`;go.disabled=true;stop.hidden=false;exCtl=new AbortController();stop.onclick=()=>exCtl.abort();
 try{const res=await SAMPLE(prompt,Object.assign({cache:false,signal:exCtl.signal,onText:({text})=>{out.textContent=text;}},AIOPT));
  out.textContent=res.text;const m=document.createElement("div");m.className="mono muted ainote";m.textContent=modelNote(res);out.appendChild(m);}
 catch(e){out.textContent=(e&&e.text?e.text+"\n\n":"")+aiErr(e);}
 finally{go.disabled=false;stop.hidden=true;}}

// ---------- DISCURSIVAS ----------
// Cada sessão do cronograma é uma prova completa (Q1 + Q2), como no edital. "foco" = questão indicada para aquela sessão.
let DCF=CFG.discursiva;
let QX=DCF.questoes;
let MODOS=DCF.modos;
// vários formatos de discursiva: cada prova de discursivas.json aponta para um deles em "formato"
const DFMT=CFG.discursiva.formatos||null;
function usaFmt(n){if(!DFMT)return;const P=DISC[n];const f=P&&DFMT[P.formato];if(f){DCF=f;QX=f.questoes;MODOS=f.modos;}}
const qsDe=()=>Object.keys(QX).map(Number).sort((a,b)=>a-b);
const durTxt=m=>m>=60?Math.floor(m/60)+"h"+(m%60?String(m%60).padStart(2,"0"):""):m+" min";
const LETRA=i=>String.fromCharCode(97+i);
const nf=(v,d=1)=>Number(v).toFixed(d).replace(".",",");
const mmss=sec=>{sec=Math.max(0,Math.round(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (h?h+":"+String(m).padStart(2,"0"):String(m).padStart(2,"0"))+":"+String(s).padStart(2,"0");};
const somaAsp=Q=>Q.asp.reduce((s,a)=>s+a.pts,0);
const estLinhas=t=>String(t||"").split(/\n/).reduce((s,p)=>s+(p.trim()?Math.max(1,Math.ceil(p.length/70)):0),0);
const palavras=t=>(String(t||"").trim().match(/\S+/g)||[]).length;
// rascunhos e folha digitada: ficam só neste aparelho
// rascunhos das discursivas: parte drasc de S, salva e levada para a nuvem como as outras; o espaço antigo é lido uma vez
const DKEY=LKEY+"-disc-rasc";
if(!Object.keys(S.drasc).length){try{const o=JSON.parse(localStorage.getItem(DKEY)||"null");if(o&&typeof o==="object"&&Object.keys(o).length){S.drasc=o;cacheLocal();}}catch(e){}}
const dtGet=(n,qi,f)=>(S.drasc[n+"-"+qi]||{})[f];
function dtSet(n,qi,f,v){const k=n+"-"+qi,d=Object.assign({},S.drasc);d[k]=Object.assign({},d[k]||{});if(v==null||v==="")delete d[k][f];else d[k][f]=v;S.drasc=d;save("drasc");}
// notas: S.disc[n] = {done, q1:{nc,ne,tl,nota,ia,obs}, q2:{...}, nota (soma, só com as duas)}
function dq(n,qi){const s=S.disc[n]||{};if(s["q"+qi])return s["q"+qi];const P=DISC[n];
 if(P&&P.foco===qi&&!s.q1&&!s.q2&&s.nota!=null)return {nc:s.nc,ne:s.ne,tl:s.tl,nota:s.nota,ia:s.ia,obs:s.obs};return {};}
function setDq(n,qi,o){const s=Object.assign({},S.disc[n]||{});const P=DISC[n];
 if(!s.q1&&!s.q2&&s.nota!=null&&P){s["q"+P.foco]={nc:s.nc,ne:s.ne,tl:s.tl,nota:s.nota,ia:s.ia,obs:s.obs};}
 ["nc","ne","tl","ia","obs"].forEach(k=>delete s[k]);
 Object.keys(o).forEach(k=>{if(o[k]==null||o[k]==="")delete o[k];});s["q"+qi]=o;
 usaFmt(n);const qs=qsDe();if(qs.every(q=>s["q"+q]&&s["q"+q].nota!=null))s.nota=qs.reduce((a,q)=>a+s["q"+q].nota,0);else delete s.nota;
 S.disc[n]=s;save("disc");}
const notaDe=(qi,nc,ne,tl)=>Math.max(0,Math.min(QX[qi].max,nc)-QX[qi].k*(ne||0)/Math.max(1,tl));
const durMin=h=>{const m=String(h||"").match(/(\d\d):(\d\d)\D+(\d\d):(\d\d)/);if(!m)return 0;return (+m[3]*60+ +m[4])-(+m[1]*60+ +m[2]);};
function tabHTML(t){return `<div class="tblw ptab"><table class="tbx">${t.tit?`<caption>${esc(t.tit)}</caption>`:""}<thead><tr>${t.cols.map(c=>`<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;}

// ---------- PROVA MODELO COMENTADA ----------
let EXQ=1,EXOPEN=true;try{EXOPEN=localStorage.getItem(PKEY+"-exopen")!=="0";}catch(e){}
const EXP=EXEMPLO?{q1:EXEMPLO.q1,q2:EXEMPLO.q2}:null;
const exMark=t=>esc(t).replace(/==(.+?)==/g,'<mark class="y">$1</mark>').replace(/\+\+(.+?)\+\+/g,'<mark class="g">$1</mark>').replace(/~~(.+?)~~/g,'<u class="cx">$1</u>');
const exPlain=t=>String(t).replace(/==|\+\+|~~/g,"");
function exBody(qi){const Q=EXEMPLO["q"+qi],X=QX[qi];let ln=0;
 const rows=Q.resp.map(p=>{const L=Math.ceil(exPlain(p.txt).length/70),a=ln+1;ln+=L;
  return `<div class="exp"><div class="exl"><span class="mono muted">linhas ${a}–${ln}</span><p>${exMark(p.txt)}</p></div>
   <aside class="exn"><span class="chip c-D">${esc(p.tag)}</span><dl><dt>O que foi feito</dt><dd>${esc(p.feito)}</dd><dt>Como</dt><dd>${esc(p.como)}</dd><dt>Exigência do ${BANCA}</dt><dd>${esc(p.banca)}</dd></dl></aside></div>`;}).join("");
 const nc=X.max,tl=ln;
 return `<div class="exstep"><h3><span class="exn1">1</span>O enunciado</h3>${qHTML(EXP,qi)}</div>
 <div class="exstep"><h3><span class="exn1">2</span>Leitura do comando: o que a banca está pedindo</h3><div class="card"><dl class="exlei">${Q.leitura.map(([a,b])=>`<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl></div></div>
 <div class="exstep"><h3><span class="exn1">3</span>Esqueleto antes de escrever</h3><div class="card tblw"><table class="tbx"><thead><tr><th>Bloco</th><th>Linhas</th><th>O que entra</th></tr></thead><tbody>${Q.plano.map(r=>`<tr><td><b>${esc(r[0])}</b></td><td class="mono">${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table>
  <p class="mono muted" style="margin:8px 0 0">${qi===1?"Na Q1, cerca de 8 minutos de esqueleto poupam reescrita.":"Na Q2, o esqueleto leva de 20 a 25 minutos: é nele que os dados do caso são distribuídos entre os aspectos."}</p></div></div>
 <div class="exstep"><h3><span class="exn1">4</span>Resposta modelo comentada</h3>
  <div class="legend exleg"><span><mark class="y">termo técnico</mark> conceito que o padrão de resposta procura</span>${qi===2?`<span><mark class="g">dado do caso</mark> aplicação à situação-problema</span>`:""}<span><u class="cx">conectivo</u> coesão entre ideias e parágrafos</span></div>
  <div class="card exresp">${rows}<p class="mono muted" style="margin:12px 0 0">≈ ${tl} de ${X.lines} linhas (estimativa de 70 caracteres por linha manuscrita) · ${exPlain(Q.resp.map(p=>p.txt).join(" ")).split(/\s+/).length} palavras</p></div></div>
 <div class="exstep"><h3><span class="exn1">5</span>Como a banca pontuaria</h3><div class="card tblw"><table class="tbx"><thead><tr><th>Quesito</th><th>Pontos</th><th>Onde o texto garante a nota</th></tr></thead><tbody>${Q.pontos.map(r=>`<tr><td><b>${esc(r[0])}</b></td><td class="mono">${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table>
  <p style="margin:10px 0 0">Com NC = ${nc}, NE = 0 e TL = ${tl}: nota = ${nc} − ${X.k} × 0 ÷ ${tl} = <b>${nc}</b>. Cada erro de português custaria ${nf(X.k/tl,2)} ponto neste texto.</p></div></div>`;}
function exHTML(){if(!EXEMPLO)return "";
 return `<section class="sec ex" id="exemplo"><div class="head"><h2>Prova modelo comentada</h2><button class="btn ghost sm" id="exTg" aria-expanded="${EXOPEN}">${EXOPEN?"Recolher":"Abrir o modelo"}</button></div>
 <p class="muted" style="margin:6px 0 0;max-width:75ch">Uma Q1 e uma Q2 resolvidas do jeito que o ${BANCA} pontua. Cada parágrafo mostra o que foi feito, como foi feito e qual exigência da banca ele atende. Use como molde de forma nas suas missões; o conteúdo muda a cada prova, o método não.</p>
 <div id="exWrap" ${EXOPEN?"":"hidden"}>
  <div class="filters" role="tablist" style="margin-top:12px">${[1,2].map(q=>`<button role="tab" data-exq="${q}" aria-selected="${q===EXQ}" class="${q===EXQ?"on":""}">${q===1?`Q1 · ${QX[1].lines} linhas · ${QX[1].max} pontos`:`Q2 · situação-problema · ${QX[2].lines} linhas · ${QX[2].max} pontos`}</button>`).join("")}</div>
  <div id="exBody">${exBody(EXQ)}</div>
  <div class="card exchk"><h3>Exigências do ${BANCA} que os dois textos cumprem</h3><ol>
   <li><b>Todos os aspectos, na ordem do comando.</b> Cada aspecto é um quesito com pontuação própria; aspecto esquecido vale zero.</li>
   <li><b>Termos técnicos da norma.</b> O padrão de resposta lista conceitos; o corretor procura essas palavras.</li>
   <li><b>Aplicação ao caso na Q2.</b> Cada conceito vem com os dados do enunciado, e o fato regular (o distrator) é afastado, não somado ao achado.</li>
   <li><b>Posicionamento.</b> Quando o comando pede “análise”, o texto diz se procede e por quê.</li>
   <li><b>Encaminhamento proporcional.</b> Proposta que ataca a causa, respeita as etapas e garantias previstas na norma e diz quem acompanha o resultado.</li>
   <li><b>Estrutura.</b> Introdução curta, um parágrafo por aspecto, conclusão sem ideia nova.</li>
   <li><b>Coesão e registro.</b> Conectivos entre as ideias, terceira pessoa, frases de até três linhas.</li>
   <li><b>Limite de linhas.</b> O que passar do limite não é lido. Os modelos ficam abaixo de ${QX[1].lines} e de ${QX[2].lines}.</li>
   <li><b>Sem identificação.</b> Nenhum nome, assinatura ou marca: texto identificado fora do local próprio é zerado.</li>
   <li><b>Português.</b> Cada erro desconta k ÷ TL (${QX[1].k} na Q1, ${QX[2].k} na Q2). Na folha manuscrita, letra legível, margens e recuo de parágrafo.</li></ol></div>
 </div></section>`;}
function bindEx(){const tg=$("#exTg");if(!tg)return;
 tg.onclick=()=>{EXOPEN=!EXOPEN;try{localStorage.setItem(PKEY+"-exopen",EXOPEN?"1":"0");}catch(e){}$("#exWrap").hidden=!EXOPEN;tg.textContent=EXOPEN?"Recolher":"Abrir o modelo";tg.setAttribute("aria-expanded",EXOPEN);};
 $$("[data-exq]").forEach(b=>b.onclick=()=>{EXQ=+b.dataset.exq;$$("[data-exq]").forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-selected",on);});$("#exBody").innerHTML=exBody(EXQ);});}

function vDiscF(){const t=today();const linhas=ROWS.filter(r=>r.t==="Discursiva");const feitas=PROVAS.filter(p=>(S.disc[p.n]||{}).done).length;
 const faixa=(fq)=>Object.keys(fq).map(Number).sort((a,b)=>a-b);
 app.innerHTML=`<div class="head"><h2>Discursivas</h2><span class="mono muted">${feitas}/${linhas.length} sessões feitas</span></div>
  ${Object.keys(DFMT).map(f=>{const F=DFMT[f],qs=faixa(F.questoes);return `<div class="card anat" style="margin-top:12px"><h3>${esc(F.rotulo)}</h3>
   <div class="anat-bar" aria-label="Distribuição dos ${F.max} pontos" style="grid-template-columns:${qs.map(q=>F.questoes[q].max+"fr").join(" ")}">${qs.map(q=>`<div class="a${q===1?1:2}"><span>${esc(F.questoes[q].curto)}</span><span>${F.questoes[q].max} pts</span></div>`).join("")}</div>
   <p style="margin:10px 0 0">${esc(F.resumo||"")} Duração: <b>${durTxt(F.modos.full.min)}${F.turno?" "+esc(F.turno):""}</b>. ${F.minimos?F.minimos.map(x=>`${esc(x.rot)}: mínimo ${x.min}`).join(" · "):`Mínimo: ${F.minimo} de ${F.max}`}. Desconto por erro de língua: ${[...new Set(qs.map(q=>F.questoes[q].k))].map(k=>`NC − ${k} × NE ÷ TL`).join(" ou ")}.</p></div>`;}).join("")}
 <section class="sec"><h3 style="margin-bottom:10px">Método</h3><div class="metodo">
  <details class="card"><summary>Como montar cada texto</summary><ol>
   <li><b>Leia o comando antes de tudo</b> e numere os aspectos: eles são os quesitos de nota.</li>
   <li><b>Faça o esqueleto:</b> introdução curta, um parágrafo por aspecto e conclusão. A primeira frase de cada parágrafo já responde o aspecto.</li>
   <li><b>Defina antes de distinguir</b> e use o termo exato da norma. Em caso prático: fundamento, aplicação aos dados, conclusão.</li>
   <li><b>Respeite as linhas:</b> o que passa do limite não é lido.</li></ol></details>
  <details class="card"><summary>Português: o que mais desconta</summary><ul>
   <li>Vírgula entre sujeito e verbo.</li><li>Crase: "à medida que"; nunca antes de verbo ou de palavra masculina.</li>
   <li>Concordância com sujeito posposto e com "haver" impessoal.</li><li>"Onde" só para lugar; para normas e processos, "em que".</li>
   <li>Períodos de no máximo três linhas. Frase curta erra menos.</li></ul></details>
 </div></section>
 <section class="sec"><div class="head"><h3>Sessões do cronograma</h3></div>
 <div class="dlist">${linhas.map(r=>{const P=DISC[r.dn],s=S.disc[r.dn]||{};const late=r.d<t&&!s.done;const tit=(r.a.split(" – ")[1]||r.a);
  return P?`<a class="drow" href="#d-${r.dn}"><span class="n">${String(r.dn).padStart(2,"0")}</span><span class="tt"><b>${esc(tit)}</b><span>${esc(fmtL(r.d)+" · "+r.h)}${late?' · <span class="late">ATRASADA</span>':""}</span></span><span class="sc">${s.nota!=null?nf(s.nota):s.done?"✓":""}</span></a>`
   :`<div class="drow"><span class="n">${String(r.dn).padStart(2,"0")}</span><span class="tt"><b>${esc(tit)}</b><span>${esc(fmtL(r.d)+" · "+r.h)} · enunciado ainda não preparado</span></span></div>`;}).join("")||`<div class="card empty">Nenhuma sessão no cronograma.</div>`}</div></section>`;}
function vDisc(){if(DFMT)return vDiscF();
 const t=today();const feitas=PROVAS.filter(p=>(S.disc[p.n]||{}).done).length;
 const md={1:[],2:[]};PROVAS.forEach(p=>[1,2].forEach(qi=>{const o=dq(p.n,qi);if(o.nota!=null)md[qi].push(o.nota/QX[qi].max);}));
 const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
 const tots=PROVAS.map(p=>(S.disc[p.n]||{}).nota).filter(v=>v!=null);
 const prox=PROVAS.find(p=>!(S.disc[p.n]||{}).done);const pr=prox&&DISCROW[prox.n];
 const kpi=(v,l)=>`<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
 app.innerHTML=`<div class="head"><h2>Discursivas${DCF.rotulo&&DCF.rotulo!=="Discursiva"?` (${esc(DCF.rotulo)})`:""}</h2><span class="mono muted">${feitas}/${PROVAS.length} sessões feitas</span></div>
  <div class="card anat" style="margin-top:12px">
   <div class="anat-bar" aria-label="Distribuição dos ${DCF.max} pontos da ${esc(DCF.rotulo)}" style="grid-template-columns:${QX[1].max}fr ${QX[2].max}fr"><div class="a1"><span>Q1</span><span>${QX[1].max} pts</span></div><div class="a2"><span>Q2 · situação-problema</span><span>${QX[2].max} pts</span></div></div>
   <div class="qspec" style="grid-template-columns:${QX[1].max}fr ${QX[2].max}fr">
    <div><h3>Questão 1</h3><p class="muted">${esc(QX[1].descricao)}</p>
     <dl><dt>Extensão</dt><dd>até ${QX[1].lines} linhas</dd><dt>Desconto</dt><dd class="mono">NC − ${QX[1].k} × NE ÷ TL</dd><dt>Tempo sugerido</dt><dd>${durTxt(MODOS.q1.min)}</dd></dl></div>
    <div><h3>Questão 2</h3><p class="muted">${esc(QX[2].descricao)}</p>
     <dl><dt>Extensão</dt><dd>até ${QX[2].lines} linhas</dd><dt>Desconto</dt><dd class="mono">NC − ${QX[2].k} × NE ÷ TL</dd><dt>Tempo sugerido</dt><dd>${durTxt(MODOS.q2.min)}</dd></dl></div>
   </div>
  <p style="margin:0">As duas questões vêm juntas, em <b>${durTxt(MODOS.full.min)}${DCF.turno?" "+esc(DCF.turno):""}</b>. Você é aprovada na ${esc(DCF.rotulo)} com <b>${DCF.minimo} dos ${DCF.max} pontos</b>, somando Q1 e Q2. O edital avalia domínio do conteúdo, organização, coerência, coesão e uso da língua. Com ${QX[2].lines} linhas escritas, cada erro de português custa ${nf(QX[2].k/QX[2].lines,2)} ponto na Q2; com ${Math.round(QX[2].lines*2/3)} linhas, ${nf(QX[2].k/Math.round(QX[2].lines*2/3),2)}.</p>
  </div>
 <div class="grid g2" style="margin-top:12px">
  <div class="card nxt">${prox?`<span class="mono muted">Próxima sessão</span><h3>Prova ${String(prox.n).padStart(2,"0")} · ${esc(prox.q2.titulo)}</h3>
   <p class="muted" style="margin:0">${pr?esc(fmtL(pr.d)+" · "+pr.h)+" · ":""}foco na ${QX[prox.foco].curto}${pr&&pr.d<t?' · <span class="late">ATRASADA</span>':""}</p>
   <a class="btn acc" href="#d-${prox.n}">Abrir a prova</a>`:`<h3>Todas as sessões feitas</h3><p class="muted" style="margin:0">Refaça as provas com nota mais baixa na semana da prova.</p>`}</div>
  <div class="kpis" style="margin-top:0">${kpi(md[1].length?pct(avg(md[1])):"–","média na Q1 ("+md[1].length+")")}${kpi(md[2].length?pct(avg(md[2])):"–","média na Q2 ("+md[2].length+")")}${kpi(tots.length?nf(Math.max(...tots)):"–","melhor prova completa")}${kpi(tots.length,"provas com Q1 e Q2")}</div>
 </div>
 <section class="sec"><h3 style="margin-bottom:10px">Método</h3><div class="metodo">
  <details class="card"><summary>Q1 em ${QX[1].lines} linhas: como montar</summary><ol>
   <li><b>Introdução (3 a 4 linhas).</b> Apresente o tema com o termo da norma e anuncie os aspectos. Não comente o texto motivador nem copie trechos dele.</li>
   <li><b>Um parágrafo por aspecto (7 a 8 linhas cada)</b>, na ordem do comando. A primeira frase de cada parágrafo já responde o aspecto; as seguintes explicam e dão um exemplo.</li>
   <li><b>Conclusão (2 a 3 linhas)</b> que amarre os aspectos. Nada de ideia nova no fim.</li>
   <li>Defina antes de distinguir: a banca pontua o conceito e depois a diferença.</li></ol></details>
  <details class="card"><summary>Q2 situação-problema em ${QX[2].lines} linhas: como resolver</summary><ol>
   <li><b>Leia o comando antes do caso</b> e numere os aspectos. Eles são os quesitos de nota.</li>
   <li><b>Marque no caso</b> fatos, números, prazos e falas do gestor. Todo caso tem um distrator: nem todo dado é irregularidade.</li>
   <li><b>Para cada aspecto:</b> fundamento (conceito ou norma) → aplicação ao caso com os dados do enunciado → conclusão ou encaminhamento. Texto que só define, sem usar o caso, perde a maior parte do quesito.</li>
   <li><b>Escreva no papel que o comando dá</b> (servidor, membro da equipe, parecerista): "constatou-se", "recomenda-se". Sem "eu acho" e sem julgar culpados fora da sua competência.</li>
   <li><b>Encaminhamento proporcional:</b> proposta à instância competente, que ataque a causa, com prazo e acompanhamento. Indício de dano ou ilícito vai para quem tem competência de apurar.</li>
   <li>Se o comando pedir relatório ou nota técnica, siga a estrutura (introdução, análise, conclusão), mas não assine nem ponha nome: texto identificado fora do local próprio é zerado.</li></ol></details>
   <details class="card"><summary>Gestão das ${durTxt(MODOS.full.min)}</summary><ol>
    ${MODOS.full.fases.map(f=>`<li><b>${esc(f[0])}:</b> ${f[1]} min.</li>`).join("")}
    <li>Comece pela questão que vale mais. Texto fora da folha de texto definitivo não é corrigido, e linhas além do limite são desconsideradas.</li>
    <li>O cronômetro de cada prova já traz essas fases e avisa quando muda de fase.</li></ol></details>
  <details class="card"><summary>Português: o que mais desconta</summary><ul>
   <li>Vírgula entre sujeito e verbo ("A comissão responsável, deve…").</li>
   <li>Crase: "à medida que", "em relação à gestão"; nunca antes de verbo ou de palavra masculina.</li>
   <li>Concordância com sujeito posposto ("Foram constatadas falhas") e com "haver" impessoal ("houve falhas").</li>
   <li>"Onde" só para lugar; para processos e normas use "em que" ou "no qual".</li>
   <li>Regência: "visar a", "implicar algo", "proceder a", "ater-se a".</li>
   <li>Siglas por extenso na primeira vez: Nome Completo do Órgão (SIGLA).</li>
   <li>Períodos de no máximo três linhas. Frase curta erra menos.</li></ul></details>
   <details class="card"><summary>Provas reais para comparar</summary><ul>
    ${(DCF.provasReais||[]).map(x=>`<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.nome)} ↗</a>${x.nota?": "+esc(x.nota):""}</li>`).join("")}
    <li>Na página de cada concurso no site da banca saem o padrão de resposta e as notas por quesito. Escreva primeiro, compare depois.</li></ul></details>
 </div></section>
 <section class="sec"><div class="head"><h3>As ${PROVAS.length} provas</h3><span class="mono muted">Q1 /${QX[1].max} · Q2 /${QX[2].max} · total /${DCF.max}</span></div>
 <div class="dlist">${PROVAS.map(p=>{const r=DISCROW[p.n],s=S.disc[p.n]||{};const late=r&&r.d<t&&!s.done;const a=dq(p.n,1),b=dq(p.n,2);
  const cel=(o,qi)=>`<span class="qn ${o.nota!=null?(o.nota/QX[qi].max>=.5?"ok":"no"):""}">${QX[qi].curto} ${o.nota!=null?nf(o.nota):"–"}</span>`;
  return `<a class="drow" href="#d-${p.n}"><span class="n">${String(p.n).padStart(2,"0")}</span><span class="tt"><b>${esc(p.q2.titulo)}</b><span>${r?esc(fmtL(r.d)+" · "+r.h)+" · ":""}foco ${QX[p.foco].curto} · Q1: ${esc(p.q1.tema)} · Q2: ${esc(p.q2.tema)}${late?' · <span class="late">ATRASADA</span>':""}</span></span>
   <span class="qns">${cel(a,1)}${cel(b,2)}</span><span class="sc">${s.nota!=null?nf(s.nota):s.done?"✓":""}</span></a>`;}).join("")}</div></section>`;
 app.querySelector(".head").insertAdjacentHTML("afterend",exHTML());bindEx();}

let TM={n:null,modo:null,left:0,run:false,h:null,fase:-1},dcCtl=null,DTAB={},DVIEW={};
function faseAt(modo,ela){const F=MODOS[modo].fases;let acc=0;for(let i=0;i<F.length;i++){acc+=F[i][1]*60;if(ela<acc)return {i,rest:acc-ela};}return {i:F.length,rest:0};}
function tmPaint(){const el=$("#tm");if(!el||!TM.modo)return;const M=MODOS[TM.modo],tot=M.min*60,ela=tot-TM.left;
 el.textContent=(TM.left<0?"+":"")+mmss(Math.abs(TM.left));el.classList.toggle("over",TM.left<0);
 const f=faseAt(TM.modo,ela);const fl=$("#tmf");if(fl)fl.textContent=f.i<M.fases.length?`${M.fases[f.i][0]} · ${mmss(f.rest)} nesta fase`:"Tempo esgotado. Feche o texto e confira as linhas.";
 $$(".fz").forEach((z,i)=>{z.classList.toggle("on",i===f.i);z.classList.toggle("ok",i<f.i);});
 const pb=$("#tmp");if(pb)pb.style.width=Math.min(100,ela/tot*100)+"%";
 if(f.i!==TM.fase){if(TM.run&&TM.fase>=0)toast(f.i<M.fases.length?"Agora: "+M.fases[f.i][0]:"Tempo esgotado.");TM.fase=f.i;}}
function tmReset(n,modo){clearInterval(TM.h);TM={n,modo,left:MODOS[modo].min*60,run:false,h:null,fase:-1};}

function qHTML(P,qi){usaFmt(P.n);const Q=P["q"+qi],X=QX[qi];
 return `<article class="pq" id="pq${qi}"><header class="pqh"><span class="pqn">${X.curto}</span><div><b>${X.nome}</b><span class="mono muted">até ${X.lines} linhas · ${X.max} pontos · ${esc(Q.tema)}</span></div></header>
 <div class="prompt">${!Q.caso?(Q.txt?`<blockquote class="motiv">${esc(Q.txt)}</blockquote>`:""):`<p class="mono muted cas">${esc(Q.titulo||"")}</p>${Q.caso.map(x=>`<p>${esc(x)}</p>`).join("")}${Q.tabela?tabHTML(Q.tabela):""}`}
 <p class="cmd">${esc(Q.cmd)}</p><ol type="a">${Q.asp.map(a=>`<li>${esc(a.t)}</li>`).join("")}</ol></div></article>`;}

function tbody(n,P,qi,tab){usaFmt(n);const Q=P["q"+qi],X=QX[qi],o=dq(n,qi),soma=somaAsp(Q),apres=X.max-soma,txtQ=!Q.caso;
 if(tab==="esq"){const disp=X.lines-(txtQ?6:8);
  const fld=(id,lab,ph)=>`<label class="esqi"><span class="mono muted">${lab}</span><textarea class="ta" id="${id}" data-dt="${id.split("-").pop()}" placeholder="${esc(ph)}">${esc(dtGet(n,qi,id.split("-").pop())||"")}</textarea></label>`;
  return `<p class="muted tip">Monte o plano antes de escrever: uma linha de ideias por bloco. As linhas sugeridas seguem o peso de cada aspecto.</p><div class="esq">
   ${fld(`sk-${n}-${qi}-ski`,`Introdução · ≈ ${txtQ?3:4} linhas`,txtQ?"tema + conceito central com o termo da norma":"contexto do trabalho + problema central do caso")}
   ${Q.asp.map((a,i)=>fld(`sk-${n}-${qi}-sk${i}`,`${LETRA(i)}) ≈ ${Math.max(4,Math.round(disp*a.pts/soma))} linhas · ${esc(a.t.replace(/[;.]$/,""))}`,txtQ?"conceito → explicação → exemplo":"fundamento → aplicação ao caso (dados) → conclusão ou encaminhamento")).join("")}
   ${fld(`sk-${n}-${qi}-skc`,`Conclusão · ≈ ${txtQ?3:4} linhas`,txtQ?"amarração dos aspectos":"síntese + encaminhamentos e monitoramento")}</div>`;}
 if(tab==="fol"){const txt=dtGet(n,qi,"txt")||"";
  return `<p class="muted tip">Na prova você escreve à mão. Use a folha para treinar digitando ou para mandar o texto à correção. O corretor ortográfico fica desligado, como na prova. O texto fica salvo só neste aparelho.</p>
   <div class="folhaw"><textarea class="folha" id="fl-${n}-${qi}" data-dt="txt" spellcheck="false" autocapitalize="sentences" placeholder="Escreva aqui. Um parágrafo por bloco do esqueleto.">${esc(txt)}</textarea></div>
   <div class="flc mono" id="flc${qi}"></div>`;}
 if(tab==="esp"){if(!dtGet(n,qi,"open"))return `<div class="lock"><p style="margin:0"><b>Escreva antes de abrir.</b> Ler o padrão primeiro transforma o treino em leitura. Depois de escrever, use as palavras-chave para se autoavaliar.</p><button class="btn acc" data-act="open">Já escrevi: mostrar o padrão</button></div>`;
  const chk=dtGet(n,qi,"chk")||{};let est=0;
  const blocos=Q.asp.map((a,i)=>{const E=Q.esp[i]||{chaves:[]};const ch=E.chaves||[];const got=ch.filter((c,j)=>chk[i+"-"+j]).length;const v=ch.length?a.pts*got/ch.length:0;est+=v;
   return `<div class="espb"><div class="head"><b>${LETRA(i)}) ${esc(a.t.replace(/[;.]$/,""))}</b><span class="mono">${nf(v)} / ${nf(a.pts)}</span></div>
    <p class="law">${esc(E.esperado||"")}</p>
    <div class="kcs" role="group" aria-label="Conceitos que seu texto trouxe">${ch.map((c,j)=>`<button class="kc" data-act="kc" data-k="${i}-${j}" aria-pressed="${!!chk[i+"-"+j]}">${esc(c)}</button>`).join("")}</div>
    ${E.erro?`<p class="erro"><b>Erro comum:</b> ${esc(E.erro)}</p>`:""}</div>`;}).join("");
  return `<p class="muted tip">Toque nos conceitos que o seu texto trouxe com clareza. A estimativa reparte os pontos de cada aspecto pelos conceitos marcados.</p>${blocos}
   <div class="espb"><div class="head"><b>Apresentação e estrutura textual</b><span class="mono">até ${nf(apres)}</span></div><p class="muted" style="margin:0">Parágrafos, margens, letra legível, introdução e conclusão. Sem texto estruturado, perde-se também nos aspectos.</p></div>
   ${Q.normas&&Q.normas.length?`<p class="mono muted" style="margin:12px 0 4px">Normas de apoio</p><ul class="normas">${Q.normas.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
   <div class="autoav"><span>Conteúdo estimado: <b class="mono">${nf(est)} + até ${nf(apres)}</b> de ${X.max}</span><button class="btn sm acc" data-act="usarest" data-v="${(est+apres).toFixed(1)}">Levar ${nf(est+apres)} para a nota</button></div>`;}
 // nota
 const ia=o.ia;
 return `<div class="ai aibox"><div class="head" style="width:100%"><b>✦ Corrigir com o Claude</b><span class="mono muted">${esc(CFG.claude.rotuloCurto)} · usa o padrão de resposta</span></div>
   <p class="muted" style="margin:0">Envie a foto da folha manuscrita ou use o texto da Folha. A correção segue o ${esc(DCF.banca||BANCA)}: conteúdo por aspecto, erros e linhas.</p>
   <div class="aiimg"><label class="btn ghost sm" for="dcFile${qi}">Escolher fotos</label><input id="dcFile${qi}" type="file" accept="image/jpeg,image/png,image/webp" multiple class="vh"><span class="mono muted" id="dcFn${qi}">nenhuma foto escolhida</span></div>
   <textarea class="ta" id="dcTxt${qi}" placeholder="Ou cole o texto aqui. Se ficar vazio, uso o que está na Folha.">${""}</textarea>
   <div style="display:flex;gap:8px"><button class="btn acc" data-act="ia">Corrigir a ${X.curto}</button><button class="btn ghost" data-act="iastop" hidden>Parar</button></div>
   <div class="aiout" id="dcOut${qi}" ${ia?"":"hidden"}>${ia?iaHTML(ia,X.max):""}</div></div>
  <div class="calc" style="margin-top:14px">
   <label>Conteúdo (NC, máx. ${X.max})<input class="numin" id="nc${qi}" type="number" min="0" max="${X.max}" step="0.5" value="${o.nc!=null?o.nc:""}"></label>
   <label>Erros (NE)<input class="numin" id="ne${qi}" type="number" min="0" value="${o.ne!=null?o.ne:""}"></label>
   <label>Linhas escritas (TL)<input class="numin" id="tl${qi}" type="number" min="1" max="${X.lines}" value="${o.tl!=null?o.tl:""}"></label>
   <div><div class="mono muted">nota = NC − ${X.k} × NE ÷ TL</div><div class="timer" style="font-size:28px" id="nt${qi}">${o.nota!=null?nf(o.nota,2):"–"}</div></div></div>
  <label style="display:block;margin-top:12px;font-size:13px;color:var(--muted)">Anotações: o que faltou, termos a decorar<textarea class="ta" id="obs${qi}">${esc(o.obs||"")}</textarea></label>
  <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center"><button class="btn acc" data-act="salvar">Salvar nota da ${X.curto}</button>${o.nota!=null?`<span class="stamp ok">${X.curto} · ${nf(o.nota,2)}</span>`:""}</div>`;}

function toolsHTML(n,P,qi){usaFmt(n);const tab=DTAB[qi]||"esq",o=dq(n,qi);
 const T=[["esq","Esqueleto"],["fol","Folha"],["esp","Padrão de resposta"],["nota","Nota"+(o.nota!=null?" ✓":"")]];
 return `<div class="tools card" data-q="${qi}"><div class="filters" role="tablist" aria-label="Ferramentas da ${QX[qi].curto}">${T.map(([k,l])=>`<button role="tab" data-tab="${k}" aria-selected="${k===tab}" class="${k===tab?"on":""}">${l}</button>`).join("")}</div><div class="tbody">${tbody(n,P,qi,tab)}</div></div>`;}

function vD(n){
 const P=DISC[n];if(!P)return vDisc();usaFmt(n);const r=DISCROW[n],s=S.disc[n]||{};
 const dur=r?durMin(r.h):0,QS=qsDe();
 if(!DVIEW[n])DVIEW[n]=dur>=MODOS.full.min?"full":"q"+P.foco;
 const modo=DVIEW[n];if(TM.n!==n||TM.modo!==modo)tmReset(n,modo);
 const M=MODOS[modo],show=modo==="full"?QS:[+modo.slice(1)],outras=modo==="full"?[]:QS.filter(q=>q!==show[0]);
 const notas=QS.map(q=>dq(n,q)),tot=notas.reduce((x,o)=>x+(o.nota||0),0),both=notas.every(o=>o.nota!=null);
 const eixos=(DCF.minimos||[]).map(x=>{const v=x.qs.reduce((y,q)=>y+(dq(n,q).nota||0),0);return {rot:x.rot,min:x.min,v,ok:v>=x.min};}),okProva=tot>=DCF.minimo&&eixos.every(x=>x.ok);
 app.innerHTML=`<a class="mono" href="#discursivas" style="color:var(--muted);text-decoration:none">← Discursivas</a>
 <div class="head" style="margin-top:8px"><h2>Prova discursiva ${String(n).padStart(2,"0")}</h2>${r?`<span class="mono muted">${esc(fmtL(r.d)+" · "+r.h)}</span>`:""}</div>
 <p class="muted" style="margin:6px 0 0">${dur?`Sessão de ${dur>=60?Math.floor(dur/60)+"h"+(dur%60?String(dur%60).padStart(2,"0"):""):dur+" min"} no cronograma, com foco na ${QX[P.foco].curto}. `:""}Quando tiver ${durTxt(MODOS.full.min)}, faça a prova completa: é o formato do dia da prova${DFMT?"":` (${fmt(PROVA)})`}.${EXEMPLO?` <a href="#discursivas" style="color:var(--accent)">Ver a prova modelo comentada</a>`:""}</p>
 <div class="modos filters" role="group" aria-label="Formato do treino" style="margin-top:12px">${Object.keys(MODOS).map(k=>`<button data-modo="${k}" class="${k===modo?"on":""}" aria-pressed="${k===modo}">${MODOS[k].lab} · ${MODOS[k].min>=60?Math.floor(MODOS[k].min/60)+"h"+(MODOS[k].min%60?String(MODOS[k].min%60).padStart(2,"0"):""):MODOS[k].min+"min"}</button>`).join("")}</div>
 <div class="tmbar card"><div class="tmrow"><div class="timer" id="tm" aria-live="off">--:--</div><div class="tmi"><b id="tmf"></b><div class="fzs">${M.fases.map(f=>`<span class="fz" style="flex:${f[1]}" title="${esc(f[0])} · ${f[1]} min"></span>`).join("")}</div></div>
  <div class="tmb"><button class="btn acc sm" id="ts">${TM.run?"Pausar":"Iniciar"}</button><button class="btn ghost sm" id="tr">Zerar</button></div></div></div>
 ${show.map(qi=>`<section class="sec">${qHTML(P,qi)}${toolsHTML(n,P,qi)}</section>`).join("")}
 ${outras.map(other=>`<details class="card outra"><summary>Ver a ${QX[other].nome.toLowerCase()} desta prova</summary>${qHTML(P,other)}${toolsHTML(n,P,other)}</details>`).join("")}
 <section class="sec"><div class="card res"><div class="head"><h3>Resultado da prova</h3><span class="mono muted">aprovação: ${DCF.minimo} de ${DCF.max}</span></div>
  <div class="resg">${QS.map(q=>{const o=dq(n,q);return `<div class="kpi"><b>${o.nota!=null?nf(o.nota):"–"}<small>/${QX[q].max}</small></b><span>${esc(QX[q].curto)}</span></div>`;}).join("")}<div class="kpi"><b style="color:${both?(okProva?"var(--ok)":"var(--bad)"):"inherit"}">${both?nf(tot):"–"}<small>/${DCF.max}</small></b><span>${both?(okProva?"acima do mínimo":"abaixo do mínimo"):"total com todas"}</span></div></div>
  ${eixos.length?`<p class="mono muted" style="margin:8px 0 0">${eixos.map(x=>`${esc(x.rot)}: ${nf(x.v)} (mínimo ${x.min})`).join(" · ")}</p>`:""}
  <div class="bar2" style="margin-top:12px"><i style="width:${Math.min(100,tot/DCF.max*100)}%;background:${tot>=DCF.minimo?"var(--ok)":"var(--warn)"}"></i><em style="left:${DCF.minimo/DCF.max*100}%"></em></div>
  <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center">${s.done?`<span class="stamp ok">Sessão feita em ${fmt(s.done)}</span><button class="btn ghost sm" data-act="desfeita">Desmarcar</button>`:`<button class="btn acc" data-act="feita">Marcar sessão como feita</button>`}</div></div></section>`;
 tmPaint();
 const tick=()=>{TM.left--;tmPaint();};
 if(TM.run&&!TM.h)TM.h=setInterval(tick,1000);
 $("#ts").onclick=e=>{TM.run=!TM.run;if(TM.run){TM.h=setInterval(tick,1000);}else{clearInterval(TM.h);TM.h=null;}e.target.textContent=TM.run?"Pausar":"Iniciar";tmPaint();};
 $("#tr").onclick=()=>{tmReset(n,modo);$("#ts").textContent="Iniciar";tmPaint();};
 $$("[data-modo]").forEach(bt=>bt.onclick=()=>{if(TM.run){toast("Pause o cronômetro antes de trocar o formato.");return;}DVIEW[n]=bt.dataset.modo;vD(n);});
 const paintFl=qi=>{const ta=$("#fl-"+n+"-"+qi),c=$("#flc"+qi);if(!ta||!c)return;const L=estLinhas(ta.value),X=QX[qi];
  c.innerHTML=`≈ <b class="${L>X.lines?"late":""}">${L}/${X.lines}</b> linhas · ${palavras(ta.value)} palavras${L>X.lines?" · o que passar do limite não é lido":""}`;};
 const rebox=box=>{const tp=document.createElement("div");tp.innerHTML=toolsHTML(n,P,+box.dataset.q);const nb=tp.firstElementChild;box.replaceWith(nb);bindTools(nb);return nb;};
 const bindTools=box=>{const qi=+box.dataset.q,Q=P["q"+qi],X=QX[qi];
  $$("textarea[data-dt]",box).forEach(ta=>ta.addEventListener("input",()=>{dtSet(n,qi,ta.dataset.dt,ta.value);if(ta.classList.contains("folha"))paintFl(qi);}));
  paintFl(qi);
  const calc=()=>{const nc=parseFloat($("#nc"+qi,box)?.value),ne=parseFloat($("#ne"+qi,box)?.value)||0,tl=parseFloat($("#tl"+qi,box)?.value);const out=$("#nt"+qi,box);if(!out)return null;
   if(isNaN(nc)||!tl){out.textContent="–";return null;}const v=notaDe(qi,nc,ne,tl);out.textContent=nf(v,2);return v;};
  ["nc","ne","tl"].forEach(k=>{const el=$("#"+k+qi,box);if(el)el.addEventListener("input",calc);});
  const fi=$("#dcFile"+qi,box);if(fi)fi.onchange=()=>{const c=fi.files.length;$("#dcFn"+qi,box).textContent=c?c+" foto(s) escolhida(s)":"nenhuma foto escolhida";};
  box.addEventListener("click",async e=>{const tb=e.target.closest("[data-tab]");
   if(tb){DTAB[qi]=tb.dataset.tab;const nb=rebox(box);const f=$('[data-tab="'+DTAB[qi]+'"]',nb);if(f)f.focus();return;}
   const bt=e.target.closest("[data-act]");if(!bt)return;const act=bt.dataset.act;
   if(act==="open"){dtSet(n,qi,"open",1);$(".tbody",box).innerHTML=tbody(n,P,qi,"esp");return;}
   if(act==="kc"){const chk=Object.assign({},dtGet(n,qi,"chk")||{});const k=bt.dataset.k;if(chk[k])delete chk[k];else chk[k]=1;dtSet(n,qi,"chk",chk);const y=window.scrollY;$(".tbody",box).innerHTML=tbody(n,P,qi,"esp");window.scrollTo(0,y);return;}
   if(act==="usarest"){DTAB[qi]="nota";const nb=rebox(box);
    const ncI=$("#nc"+qi,nb);ncI.value=bt.dataset.v;ncI.dispatchEvent(new Event("input"));ncI.focus();toast("Conteúdo estimado levado para a nota. Preencha erros e linhas.");return;}
   if(act==="salvar"){const nc=parseFloat($("#nc"+qi,box).value),ne=parseFloat($("#ne"+qi,box).value),tl=parseFloat($("#tl"+qi,box).value);
    if(isNaN(nc)||!tl){toast("Preencha o conteúdo (NC) e as linhas (TL).");return;}
    const o=Object.assign({},dq(n,qi));o.nc=Math.min(X.max,nc);o.ne=isNaN(ne)?0:ne;o.tl=Math.min(X.lines,tl);o.nota=notaDe(qi,o.nc,o.ne,o.tl);o.obs=$("#obs"+qi,box).value.slice(0,4000);o.d=today();setDq(n,qi,o);
    if(qi===P.foco||modo==="full"){const s2=Object.assign({},S.disc[n]);if(!s2.done){s2.done=today();S.disc[n]=s2;save("disc");if(r&&!isDone(r.id))setDone(r.id,true);}}
    toast(X.curto+" salva: "+nf(o.nota,2)+" de "+X.max+".");const y=window.scrollY;vD(n);window.scrollTo(0,y);return;}
   if(act==="iastop"){if(dcCtl)dcCtl.abort();return;}
   if(act==="ia"){if(!SAMPLE){toast("O Claude não está disponível aqui.");return;}
    const files=[...(fi?fi.files:[])];let txt=$("#dcTxt"+qi,box).value.trim();if(!files.length&&!txt)txt=String(dtGet(n,qi,"txt")||"").trim();
    if(!files.length&&txt.length<200){toast("Escolha a foto da folha, escreva na Folha ou cole o texto (mínimo de algumas linhas).");return;}
    if(files.length&&!(AILIM&&AILIM.images)){toast("Envio de fotos indisponível aqui. Use a Folha ou cole o texto.");return;}
    const maxc=AILIM&&AILIM.images?AILIM.images.maxCount:0,soma=somaAsp(Q),apres=X.max-soma;
    const out=$("#dcOut"+qi,box),stop=$('[data-act="iastop"]',box);
    const enun=!Q.caso?`Texto de apoio: ${Q.txt||""}`:`Situação hipotética (${Q.titulo||""}):\n${Q.caso.join("\n")}${Q.tabela?`\nTabela ${Q.tabela.tit||""}: ${Q.tabela.cols.join(" | ")}\n${Q.tabela.rows.map(x=>x.join(" | ")).join("\n")}`:""}`;
    const pad=Q.asp.map((x,i)=>{const E=Q.esp[i]||{};return `${LETRA(i)}) [${x.pts} pontos] ${x.t}\n   Padrão esperado: ${E.esperado||""}\n   Conceitos-chave: ${(E.chaves||[]).join("; ")}`;}).join("\n");
    const prompt=`Você é examinadora da banca ${DCF.banca||BANCA} corrigindo a prova discursiva do concurso ${CFG.concurso}, cargo ${CFG.cargo}. Corrija com o rigor da banca, em português do Brasil.\n\n${X.nome}: ${X.tipo} de até ${X.lines} linhas, nota de conteúdo NC de 0 a ${X.max} (${soma} pontos nos aspectos e ${apres} em apresentação e estrutura textual).\n\n${enun}\n\nComando: ${Q.cmd}\n\nAspectos, pontuação e padrão de resposta:\n${pad}\ne) [${apres} pontos] Apresentação e estrutura textual (parágrafos, introdução e conclusão, coesão, legibilidade).\n\n${files.length?"As imagens são a folha manuscrita da candidata; leia todas, na ordem.":""}${txt?`\nTexto da candidata:\n"""${txt.slice(0,12000)}"""`:""}\n\nRegras: dê a cada aspecto uma nota de 0 até o máximo, conforme o texto realmente trouxe do padrão (conceito correto, aplicação ao caso, encaminhamento). Conteúdo genérico que não usa os dados do caso vale no máximo metade do aspecto na Q2. Não invente conteúdo que não está no texto. NE = número de erros de grafia, morfossintaxe e propriedade vocabular (liste-os). TL = linhas efetivamente escritas (${files.length?"conte na folha":"estime com cerca de 70 caracteres por linha"}, máximo ${X.lines}). NC = soma dos aspectos, incluindo apresentação.\n\nResponda somente com JSON no formato {"nc":número,"ne":inteiro,"tl":inteiro,"aspectos":[{"aspecto":"a","nota":número,"max":número,"comentario":"o que entregou e o que faltou"}],"erros":["forma errada → correta"],"melhorar":["ação concreta"],"resumo":"2 frases"}.`;
    out.hidden=false;out.innerHTML=`<span class="muted">Corrigindo… pode levar até um minuto.</span>`;bt.disabled=true;stop.hidden=false;dcCtl=new AbortController();
    try{const opt=Object.assign({cache:false,signal:dcCtl.signal},AIOPT);if(files.length)opt.images=files.slice(0,maxc||files.length);
     const j=await SAMPLE.json(prompt,opt);
     const nc=Math.max(0,Math.min(X.max,Number(j&&j.nc)||0)),ne=Math.max(0,Math.round(Number(j&&j.ne)||0)),tl=Math.max(1,Math.min(X.lines,Math.round(Number(j&&j.tl)||1)));
     const iaO={nc,ne,tl,aspectos:Array.isArray(j.aspectos)?j.aspectos.slice(0,6).map(x=>({aspecto:String(x.aspecto||""),nota:Number(x.nota)||0,max:Number(x.max)||0,comentario:String(x.comentario||"").slice(0,600)})):[],erros:Array.isArray(j.erros)?j.erros.slice(0,30).map(String):[],melhorar:Array.isArray(j.melhorar)?j.melhorar.slice(0,6).map(String):[],resumo:String(j.resumo||"").slice(0,600),d:today()};
     $("#nc"+qi,box).value=nc;$("#ne"+qi,box).value=ne;$("#tl"+qi,box).value=tl;calc();
     const o=Object.assign({},dq(n,qi));o.ia=iaO;setDq(n,qi,o);
     out.innerHTML=iaHTML(iaO,X.max)+`<p class="mono muted" style="margin:8px 0 0">Os campos da nota foram preenchidos. Confira e clique em "Salvar nota da ${X.curto}".</p>`;}
    catch(err){out.textContent=aiErr(err);if(!out.textContent)out.hidden=true;}
    finally{bt.disabled=false;stop.hidden=true;}}
  });};
 $$(".tools").forEach(bindTools);
 $$('.res [data-act]').forEach(bt=>bt.onclick=()=>{const s2=Object.assign({},S.disc[n]||{});
  if(bt.dataset.act==="feita"){s2.done=today();if(r&&!isDone(r.id))setDone(r.id,true);}else{delete s2.done;if(r&&isDone(r.id))setDone(r.id,false);}
  S.disc[n]=s2;save("disc");const y=window.scrollY;vD(n);window.scrollTo(0,y);});
}
function iaHTML(ia,max){const qx=Object.values(QX).find(x=>x.max===max)||QX[2];const k=qx.k;const nota=Math.max(0,ia.nc-k*ia.ne/Math.max(1,ia.tl));
 return `<div class="iares"><div class="kpis" style="margin-top:0"><div class="kpi"><b>${ia.nc}/${max}</b><span>conteúdo (NC)</span></div><div class="kpi"><b>${ia.ne}</b><span>erros (NE)</span></div><div class="kpi"><b>${ia.tl}</b><span>linhas (TL)</span></div><div class="kpi"><b style="color:${nota/max>=.5?"var(--ok)":"var(--bad)"}">${nf(nota,2)}</b><span>nota estimada</span></div></div>
 ${ia.resumo?`<p style="margin:12px 0 6px"><b>${esc(ia.resumo)}</b></p>`:""}
 ${ia.aspectos.length?`<div class="tblw"><table class="tbx"><thead><tr><th>Aspecto</th><th>Nota</th><th>Comentário</th></tr></thead><tbody>${ia.aspectos.map(a=>`<tr><td>${esc(a.aspecto)}</td><td class="mono">${a.nota}/${a.max}</td><td>${esc(a.comentario)}</td></tr>`).join("")}</tbody></table></div>`:""}
 ${ia.erros.length?`<p style="margin:10px 0 4px"><b>Erros de português</b></p><p class="mono" style="margin:0;font-size:13px">${ia.erros.map(esc).join(" · ")}</p>`:""}
 ${ia.melhorar.length?`<p style="margin:10px 0 4px"><b>Para melhorar</b></p><ul style="margin:0;padding-left:20px">${ia.melhorar.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}
 <p class="mono muted ainote">Correção estimada pelo Claude em ${fmt(ia.d||today())}. A banca pode divergir.</p></div>`;}

// ---------- EVOLUÇÃO ----------
function lineChart(o){const W=640,H=230,L=40,R=86,T=14,B=28,pw=W-L-R,ph=H-T-B;const n=o.x.length;
 const X=i=>L+(n<=1?pw/2:i*pw/(n-1)),Y=v=>T+ph-(v/o.ymax)*ph;
 let g="";o.yt.forEach(v=>{g+=`<line x1="${L}" x2="${L+pw}" y1="${Y(v)}" y2="${Y(v)}" class="cg"/><text x="${L-6}" y="${Y(v)+4}" class="ct" text-anchor="end">${o.yf(v)}</text>`;});
 (o.refs||[]).forEach(rf=>{g+=`<line x1="${L}" x2="${L+pw}" y1="${Y(rf.y)}" y2="${Y(rf.y)}" class="cref"/><text x="${L+6}" y="${Y(rf.y)-5}" class="ct">${rf.label}</text>`;});
 o.xt.forEach(i=>{g+=`<text x="${X(i)}" y="${H-8}" class="ct" text-anchor="middle">${o.x[i].lab}</text>`;});
 o.series.forEach(s=>{const pts=s.pts.filter(p=>p[1]!=null);if(!pts.length)return;
  g+=`<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p=>X(p[0])+","+Y(p[1])).join(" ")}"/>`;
  const last=pts[pts.length-1];g+=`<circle cx="${X(last[0])}" cy="${Y(last[1])}" r="4" fill="${s.color}" stroke="var(--card)" stroke-width="2"/><text x="${X(last[0])+8}" y="${Y(last[1])+4}" class="cl" fill="var(--ink)">${s.name}</text>`;
  pts.forEach(p=>{g+=`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="9" fill="transparent" class="hit"><title>${o.x[p[0]].full}: ${s.name} ${o.yf(p[1])}${s.tip?s.tip(p):""}</title></circle>`;});});
 return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria)}">${g}</svg></div>`;}
function vEvo(){
 const t=today(),Q=ROWS.filter(r=>r.t==="Questões"),rel=lastRel();
 // ritmo: previsto x concluído acumulado
 const d0=DOM_INI,dLast=ROWS.filter(r=>r.t==="Questões").map(r=>r.d).sort().pop()||t;const dEnd=addD(t,21)<dLast?addD(t,21):dLast;const days=[];for(let d=d0;d<=dEnd;d=addD(d,1))days.push(d);if(!days.length)days.push(t);
 const ti=days.indexOf(t);
 const prev=days.map((d,i)=>[i,Q.filter(r=>r.d<=d).length]);
 const conc=days.map((d,i)=>[i,d<=t?Q.filter(r=>{const c=A(r.id).c;return c&&c<=d;}).length:null]);
 const xs=days.map(d=>({lab:fmt(d),full:fmtL(d)}));const xt=days.map((d,i)=>i).filter(i=>i%7===0);
 const pmax=prev[prev.length-1][1];const step=pmax>120?40:pmax>60?20:10;const ymax=Math.max(step,Math.ceil(pmax/step)*step);const yts=[];for(let v=0;v<=ymax;v+=step)yts.push(v);
 const ch1=lineChart({x:xs,xt,ymax,yt:yts,yf:v=>String(Math.round(v)),aria:"Assuntos concluídos acumulados comparados ao previsto",series:[{name:"Previsto",color:"var(--s2)",pts:prev},{name:"Concluído",color:"var(--s1)",pts:conc}]});
 // acerto por dia (a partir das fotos diárias)
 const H=(S.hist&&S.hist.dias)||{};const hd=Object.keys(H).sort();
 const _OI=objItens();const ac=[];for(let i=0;i<hd.length;i++){const c=H[hd[i]],p=i?H[hd[i-1]]:{bq:0,ba:0,cn:0,cok:0,an:0,aok:0};
  const dn=(c.cn-p.cn)+(c.an-p.an),dok=(c.cok-p.cok)+(c.aok-p.aok),bn=c.bq-p.bq,bok=c.ba-p.ba;
  const _o=_OI.filter(x=>x.d===hd[i]);const xd={q:_o.reduce((a,x)=>a+x.n,0),a:_o.reduce((a,x)=>a+x.ok,0)};
  ac.push({d:hd[i],it:dn>0?dok/dn*100:null,itn:dn,bq:bn>0?bok/bn*100:null,bqn:bn,ex:xd.q>0?xd.a/xd.q*100:null,exn:xd.q});}
 // flashcards respondidos por dia (diferença entre as fotos diárias; hoje usa o valor ao vivo)
 const fcLive=(()=>{let n=0,ok=0,b=0;Object.values(S.cards).forEach(s=>{n+=s.n||0;ok+=s.ok||0;b+=s.bl||0;});return {cn:n,cok:ok,cb:b};})();
 const fcH=Object.assign({},H);fcH[t]=Object.assign({},fcH[t]||{},fcLive);const fcK=Object.keys(fcH).filter(d=>d<=t).sort();
 const fcd=[];if(fcK.length){let last={cn:0,cok:0,cb:0};for(let d=fcK[0];d<=t;d=addD(d,1)){const c=fcH[d];
  if(!c){fcd.push({d,n:0,ok:0,bl:0});continue;}
  const ok=Math.max(0,(c.cok||0)-(last.cok||0)),n=Math.max(0,(c.cn||0)-(last.cn||0)),bl=Math.max(0,(c.cb||0)-(last.cb||0));
  fcd.push({d,n:n+bl,ok,er:Math.max(0,n-ok),bl,first:d===fcK[0]});last=c;}}
 const fcV=fcd.slice(-21);const fcMax=Math.max(5,...fcV.map(x=>x.n));const fcStep=fcMax>200?50:fcMax>80?20:fcMax>40?10:5;const fcTop=Math.ceil(fcMax/fcStep)*fcStep;
 const fcHoje=(fcd.find(x=>x.d===t)||{n:0}).n,fcOntem=(fcd.find(x=>x.d===addD(t,-1))||{n:0}).n;
 const fc7=fcd.filter(x=>x.d>=addD(t,-6));const fcSem=fc7.reduce((a,x)=>a+x.n,0);const fcDias=fc7.filter(x=>x.n>0).length;
 const ch3=fcV.some(x=>x.n)?(()=>{const Wd=640,Hd=230,L=40,R=12,T=14,B=28,pw=Wd-L-R,ph=Hd-T-B,bw=pw/fcV.length;const Y=v=>T+ph-(v/fcTop)*ph;let g="";
  for(let v=0;v<=fcTop;v+=fcStep)g+=`<line x1="${L}" x2="${L+pw}" y1="${Y(v)}" y2="${Y(v)}" class="cg"/><text x="${L-6}" y="${Y(v)+4}" class="ct" text-anchor="end">${v}</text>`;
  const ev=Math.ceil(fcV.length/10);
  fcV.forEach((x,i)=>{const x0=L+i*bw+bw*.18,w=bw*.64;let y=T+ph;
   [["ok","var(--ok)"],["er","var(--bad)"],["bl","var(--muted)"]].forEach(([f,col])=>{const v=x[f]||0;if(!v)return;const h=v/fcTop*ph;y-=h;g+=`<rect x="${x0}" y="${y}" width="${w}" height="${h}" fill="${col}" rx="2"/>`;});
   if(x.n)g+=`<text x="${x0+w/2}" y="${y-4}" class="ct" text-anchor="middle">${x.n}</text>`;
   if(i%ev===0||i===fcV.length-1)g+=`<text x="${x0+w/2}" y="${Hd-8}" class="ct" text-anchor="middle"${x.d===t?' style="font-weight:700;fill:var(--ink)"':""}>${x.d===t?"hoje":fmt(x.d)}</text>`;
   g+=`<rect x="${L+i*bw}" y="${T}" width="${bw}" height="${ph}" fill="transparent" class="hit"><title>${fmtL(x.d)}: ${x.n} respondidos · ${x.ok||0} certos · ${x.er||0} errados · ${x.bl||0} em branco${x.first?" (inclui respostas anteriores ao início do registro)":""}</title></rect>`;});
  return `<div class="chart"><svg viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="Flashcards respondidos por dia">${g}</svg></div>`;})():`<div class="empty">Responda flashcards para ver a contagem diária aqui.</div>`;
 const ch2=ac.length>=2?lineChart({x:ac.map(a=>({lab:fmt(a.d),full:fmtL(a.d)})),xt:ac.map((a,i)=>i).filter(i=>ac.length<=10||i%Math.ceil(ac.length/8)===0),ymax:100,yt:[0,25,50,75,100],yf:v=>Math.round(v)+"%",refs:[{y:80,label:"80% domínio"},{y:60,label:"60% atenção"}],aria:"Acerto diário",series:[{name:"Itens C/E",color:"var(--s1)",pts:ac.map((a,i)=>[i,a.it]),tip:p=>` (${ac[p[0]].itn} itens)`},{name:"Banco",color:"var(--s2)",pts:ac.map((a,i)=>[i,a.bq]),tip:p=>` (${ac[p[0]].bqn} questões)`},{name:"Objetivas",color:"var(--b3)",pts:ac.map((a,i)=>[i,a.ex]),tip:p=>` (${Math.round(ac[p[0]].exn)} questões)`}]}):`<div class="empty">O gráfico de acerto diário aparece a partir do segundo dia de estudo registrado (${hd.length?"1 dia salvo até agora":"nenhum dia salvo ainda"}).</div>`;
 // critérios por assunto
 const stats=TOPK.map(topicStat);const cnt={dom:0,aten:0,ref:0,pouco:0,nao:0};stats.forEach(s=>cnt[s.st]++);
 // calibração
 const cal={c:[0,0],a:[0,0],x:[0,0]};let blanks=0;const ets={};
 Object.values(S.cards).forEach(s=>{if(s.cf)Object.keys(s.cf).forEach(k=>{if(cal[k]){cal[k][0]+=s.cf[k][0];cal[k][1]+=s.cf[k][1];}});blanks+=s.bl||0;if(s.ets)Object.keys(s.ets).forEach(k=>{ets[k]=(ets[k]||0)+s.ets[k];});});
 const rec=(n,ok)=>{if(n<10)return `<span class="muted">poucos dados (${n})</span>`;const p=ok/n;return p>=.7?`<span style="color:var(--ok)">Responda</span>`:p>=.55?`<span style="color:var(--warn)">Responda com cuidado</span>`:`<span style="color:var(--bad)">Deixe em branco</span>`;};
 const etMax=Math.max(1,...Object.values(ets));
 // números gerais
 let bq=0,ba=0;Q.forEach(r=>{const o=A(r.id);bq+=o.q||0;ba+=o.a||0;});const cs=cardStats(ALLC);
 const ex=extTot(),w0=addD(t,-6),w1=addD(t,-13);
 const exm=MATS.filter(m=>MATK[m]).map(m=>{const mk=MATK[m];const all=extTot((d,k)=>k===mk),se=extTot((d,k)=>k===mk&&d>=w0&&d<=t),sa=extTot((d,k)=>k===mk&&d>=w1&&d<w0);
  let bq2=0,ba2=0;Q.filter(r=>r.mat===m).forEach(r=>{const o=A(r.id);bq2+=o.q||0;ba2+=o.a||0;});return {m,all,se,sa,bq:bq2,ba:ba2};});
 const exHTML=ex.q?`<div class="tblw"><table class="tbx"><thead><tr><th>Matéria</th><th>Questões do dia</th><th>Acerto</th><th>Últimos 7 dias</th><th>7 dias antes</th><th>Banco + do dia</th></tr></thead><tbody>${exm.filter(x=>x.all.q||x.bq).map(x=>`<tr><td>${esc(x.m)}</td><td class="mono">${x.all.q}</td><td class="mono">${x.all.q?pct(x.all.a/x.all.q):"–"}</td><td class="mono">${x.se.q?x.se.q+" · "+pct(x.se.a/x.se.q):"–"}</td><td class="mono">${x.sa.q?x.sa.q+" · "+pct(x.sa.a/x.sa.q):"–"}</td><td class="mono">${x.all.q+x.bq?(x.all.q+x.bq)+" · "+pct((x.all.a+x.ba)/(x.all.q+x.bq)):"–"}</td></tr>`).join("")}</tbody></table></div><p class="mono muted" style="margin:8px 0 0">Registradas na tela Hoje, por matéria. Não entram no status dos tópicos.</p>`:`<div class="empty">Registre as questões do dia na tela Hoje, logo abaixo dos blocos.</div>`;
 let tot=0,okk=0,err=0;Object.values(S.cards).forEach(s=>{tot+=(s.n||0)+(s.bl||0);okk+=s.ok||0;err+=(s.n||0)-(s.ok||0);});
 const provas=PIDS.slice().reverse().map(pc=>{const L=Q.filter(r=>r.ps.includes(pc));return {pc,tot:L.length,done:L.filter(r=>isDone(r.id)).length,exp:L.filter(r=>r.d<=t).length};});
 const DR=ROWS.filter(r=>r.dn);const dd=DR.filter(r=>isDone(r.id)).length,dexp=DR.filter(r=>r.d<=t).length;
 const bar=(done,tot,exp,col)=>`<div class="bar2"><i style="width:${tot?done/tot*100:0}%;background:${col}"></i>${exp!=null?`<em style="left:${tot?exp/tot*100:0}%"></em>`:""}</div>`;
 const notas=[];PROVAS.forEach(p=>{usaFmt(p.n);qsDe().forEach(qi=>{const o=dq(p.n,qi);if(o.nota!=null)notas.push({n:p.n,q:qi,v:o.nota,pct:o.nota/QX[qi].max});});});
 // ---------- domínio (todas as fontes) ----------
 const D=dom();
 {const pend=Object.keys(simRes()).filter(d=>simRes()[d]&&simRes()[d].fim&&!SIM[d]);if(pend.length&&!vEvo._sl){vEvo._sl=1;Promise.all(pend.map(d=>simLoad(d).catch(()=>null))).then(()=>{_DM=null;if(CUR==="evolucao")vEvo();});}}
 const sumF=(L,f)=>L.reduce((a,x)=>a+(x[f]||0),0);
 const oiSe=D.OI.filter(x=>x.d>=w0&&x.d<=t),oiSa=D.OI.filter(x=>x.d>=w1&&x.d<w0);
 const oN=sumF(D.OI,"n"),oK=sumF(D.OI,"ok"),seN=sumF(oiSe,"n"),seK=sumF(oiSe,"ok"),saN=sumF(oiSa,"n"),saK=sumF(oiSa,"ok");
 const fcPrev=fcd.filter(x=>x.d>=addD(t,-13)&&x.d<addD(t,-6)).reduce((a,x)=>a+x.n,0);
 const fyS=D.FN.filter(x=>x.d>=w0),fyA=D.FN.filter(x=>x.d>=w1&&x.d<w0);const avg=L=>L.length?L.reduce((a,x)=>a+x.nota,0)/L.length:null;
 const fyAll=avg(D.FN),fySe=avg(fyS),fySa=avg(fyA);
 const dnL=D.DN,dnU=dnL.length?dnL[dnL.length-1]:null,dnP=dnL.length>1?dnL[dnL.length-2]:null;
 const R=simRes(),simF=SIM_DIAS().filter(([d])=>R[d]&&R[d].fim).map(([d])=>Object.assign({d},R[d]));const simU=simF.length?simF[simF.length-1]:null;
 const r1=x=>Math.round(x*10)/10;
 const arrow=(v,unit,inv)=>{if(v==null||!isFinite(v))return `<i class="tr0">sem comparação</i>`;const r=unit==="pts"?Math.round(v*100):unit==="n"?Math.round(v):r1(v);if(!r)return `<i class="tr0">→ estável</i>`;
  const up=r>0;return `<i class="${up!==!!inv?"trup":"trdn"}">${up?"▲":"▼"} ${up?"+":""}${r}${unit==="pts"?" pts":unit==="n"?"":""}</i>`;};
 // meta semanal (20 questões por assunto de Questões previsto na semana) e projeção
 const semanas=[];for(let i=3;i>=0;i--){const ini=addD(monday(t),-7*i),fim=addD(ini,6);const prev=Q.filter(r=>r.d>=ini&&r.d<=fim).length;const L=D.OI.filter(x=>x.d>=ini&&x.d<=fim);
  semanas.push({ini,fim,meta:prev*20,real:Math.round(sumF(L,"n")),ok:sumF(L,"ok"),cur:i===0});}
 const wl=[];{const byW={};D.OI.forEach(x=>{const w=monday(x.d);(byW[w]=byW[w]||{n:0,ok:0});byW[w].n+=x.n;byW[w].ok+=x.ok;});Object.keys(byW).sort().forEach(w=>{const o=byW[w];if(o.n>=20)wl.push({w,liq:_liq(o.n,o.ok)});});}
 let proj=null,slope=null;if(wl.length>=2){const xs_=wl.map(o=>(toD(o.w)-toD(wl[0].w))/6048e5),ys=wl.map(o=>o.liq);const mx=xs_.reduce((a,b)=>a+b,0)/xs_.length,my=ys.reduce((a,b)=>a+b,0)/ys.length;
  const sxx=xs_.reduce((a,x)=>a+(x-mx)**2,0);slope=sxx?xs_.reduce((a,x,i)=>a+(x-mx)*(ys[i]-my),0)/sxx:0;const xp=(toD(monday(PROVA))-toD(wl[0].w))/6048e5;proj=Math.max(-1,Math.min(1,my+slope*(xp-mx)));}
 const semMax=Math.max(1,...semanas.map(s=>Math.max(s.meta,s.real)));
 // atividade por dia (últimos 14 dias)
 const dias14=[];for(let i=13;i>=0;i--)dias14.push(addD(t,-i));
 const atv=[["Questões",d=>Math.round(sumF(D.OI.filter(x=>x.d===d&&x.src!=="sim"),"n")),"var(--s1)"],["Flashcards",d=>(fcd.find(x=>x.d===d)||{n:0}).n,"var(--ok)"],["Feynman",d=>D.FN.filter(x=>x.d===d).length,"var(--b3)"],["Discursiva",d=>D.DN.filter(x=>x.d===d).length,"var(--pd)"],["Simulado",d=>R[d]&&R[d].fim?1:0,"var(--stamp)"]];
 const atvHTML=`<div class="atv" style="--nd:${dias14.length}"><span></span>${dias14.map(d=>`<span class="atvh${d===t?" hj":""}">${d===t?"hoje":toD(d).getDate()}</span>`).join("")}
  ${atv.map(([lab,f,col])=>{const vs=dias14.map(f);const mx=Math.max(1,...vs);return `<span class="atvl">${lab}</span>${vs.map((v,i)=>`<span class="atvc" style="background:${v?`color-mix(in srgb,${col} ${Math.round(25+75*v/mx)}%,var(--card))`:"var(--soft)"}" title="${esc(fmtL(dias14[i]))}: ${v} ${lab.toLowerCase()}">${v||""}</span>`).join("")}`;}).join("")}</div>`;
 // cartões por matéria
 const mats=MATS.filter(m=>D.M[m]&&(D.M[m].n>0||D.M[m].feyN||D.M[m].escN));
 const FLB={fey:["Feynman < 6","Explicação fraca: a compreensão não acompanha as questões"],falsa:["Falsa segurança","Flashcards vão bem, mas as questões vão mal"],queda:["Em queda","Acerto caiu 15 pts ou mais em 7 dias"]};
 const flg=fl=>fl.map(f=>`<span class="flg flg-${f}" title="${FLB[f][1]}">${FLB[f][0]}</span>`).join("");
 const dimBar=(lab,v,txt,corte)=>`<div class="dim"><span>${lab}</span><div class="bar2">${v!=null?`<i style="width:${Math.max(2,Math.min(100,v*100))}%;background:${v>=CRI.dominado?"var(--ok)":v>=CRI.atencao?"var(--warn)":"var(--bad)"}"></i>`:""}${corte?`<em style="left:${corte*100}%"></em>`:""}</div><b>${txt}</b></div>`;
 const matHTML=mats.map(m=>{const x=D.M[m];const why=s=>{const p=[];if(s.on)p.push(`questões ${pct(s.ook/s.on)} (${Math.round(s.on)})`);if(s.cn)p.push(`flashcards ${pct(s.cok/s.cn)}`);if(s.fey!=null)p.push(`Feynman ${r1(s.fey)}/10`);return p.join(" · ");};
  const ms=MOPEN[m]||{};const nota=[];if(x.tr!=null&&x.tr<=-.15)nota.push({t:`Acerto caiu ${Math.round(-x.tr*100)} pts nos últimos 7 dias`});
  if(x.esc!=null&&x.esc<DCF.minimo/DCF.max)nota.push({t:`Escrita em ${pct(x.esc)} (mínimo da ${DCF.rotulo}: ${Math.round(DCF.minimo/DCF.max*100)}%)`});if(x.fey!=null&&x.fey<FEY_MIN)nota.push({t:`Compreensão (Feynman) em ${r1(x.fey)}/10`});
  x.fracos.forEach(s=>nota.push({k:s.k,href:"#x-"+s.k,t:`${s.k} · ${s.sub}`,st:s.st,w:why(s),fl:s.fl}));
  const notaHTML=nota.length?`<ul class="mnl">${nota.map(n=>n.k?`<li><a href="${n.href}"><span class="stc st-${n.st}">${STL[n.st]}</span><span class="ft"><b>${esc(n.t)}</b><span>${esc(n.w)}</span>${n.fl.length?`<span class="flgs">${flg(n.fl)}</span>`:""}</span></a></li>`:`<li class="mnx">${esc(n.t)}</li>`).join("")}</ul>`:`<p class="muted" style="margin:0;font-size:13.5px">Nada para notar por enquanto.</p>`;
  return `<div class="card mcard${ms.n?" on-n":""}${ms.f?" on-f":""}" data-m="${esc(m)}"><div class="mch"><button class="mtog" data-mt="n" aria-expanded="${!!ms.n}" aria-label="Mostrar o que notar em ${esc(m)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="mct" data-mt="n"><h3>${esc(m)}</h3><span class="stc st-${x.st}">${STL[x.st]}${x.n&&x.st!=="nao"?" · "+pct(x.p):""}</span>${x.tr!=null?arrow(x.tr,"pts"):""}</div><button class="mplus" data-mt="f" aria-expanded="${!!ms.f}" aria-label="Ver todos os detalhes de ${esc(m)}" title="Todos os detalhes">${ms.f?"−":"+"}</button></div>
  <div class="mnote">${notaHTML}</div>
  <div class="mfull"><div class="dims">${dimBar("Questões",x.obj,x.on?`${pct(x.obj)} · ${Math.round(x.on)}`:"–")}${dimBar("Flashcards",x.fc,x.cn?`${pct(x.fc)} · ${x.cn}`:"–")}${dimBar("Compreensão",x.fey!=null?x.fey/10:null,x.fey!=null?`${r1(x.fey)}/10`:"–",.6)}${dimBar("Escrita",x.esc,x.esc!=null?pct(x.esc):"–",.5)}</div>
  <p class="mono muted msrc">${x.on?`${NOTA_ROT} ${BANCA} ${Math.round(x.liq*100)}% · banco ${Math.round(x.src.banco)} · cronograma ${Math.round(x.src.dia)} · PDF ${x.src.pdf} · simulado ${x.src.sim}`:"sem questões objetivas ainda"}</p>
  ${x.fracos.length?`<div class="fracos"><b>Onde está faltando</b>${x.fracos.map(s=>`<a class="fraco" href="#x-${s.k}"><span class="stc st-${s.st}">${STL[s.st]}</span><span class="ft"><b>${esc(s.k)} · ${esc(s.sub)}</b><span>${esc(why(s))}</span>${s.fl.length?`<span class="flgs">${flg(s.fl)}</span>`:""}</span></a>`).join("")}</div>`:x.nt?`<p class="muted" style="margin:8px 0 0;font-size:13.5px">Nenhum assunto fraco por enquanto.</p>`:""}
  </div></div>`;}).join("");
 const stats2=TOPK.map(k=>D.T[k]);const cnt2={dom:0,aten:0,ref:0,pouco:0,nao:0};stats2.forEach(s=>cnt2[s.st]++);const nfl={fey:0,falsa:0,queda:0};stats2.forEach(s=>s.fl.forEach(f=>nfl[f]++));
 // melhorias: o que faltou (Feynman < 6) e escrita
 const falt=D.FN.filter(x=>x.nota<FEY_MIN&&x.d>=addD(t,-14)).slice(-6).reverse();
 const kpi=(v,lab,tr)=>`<div class="kpi kv"><b>${v}</b><span>${lab}</span>${tr||""}</div>`;
 app.innerHTML=`<div class="head"><h2>Sua evolução</h2><span class="mono muted">todas as fontes · tendência = últimos 7 dias × 7 anteriores</span></div>
 <div class="kpis evk">
  ${kpi(oN?pct(oK/oN):"–",`acerto nas questões (${Math.round(oN)})`,seN&&saN?arrow(seK/seN-saK/saN,"pts"):"")}
  ${kpi(oN?Math.round(_liq(oN,oK)*100)+"%":"–",(FORMATO==="ME"?"acerto ":"nota líquida ")+BANCA,seN&&saN?arrow(_liq(seN,seK)-_liq(saN,saK),"pts"):"")}
  ${kpi(fcSem,"flashcards em 7 dias",fcPrev?arrow(fcSem-fcPrev,"n"):"")}
  ${kpi(fyAll!=null?r1(fyAll)+"/10":"–",`Feynman (${D.FN.length} respostas)`,fySe!=null&&fySa!=null?arrow(fySe-fySa,""):"")}
  ${kpi(dnU?pct(dnU.p):"–",`última discursiva${dnU?" · Q"+dnU.qi:""}`,dnU&&dnP?arrow(dnU.p-dnP.p,"pts"):"")}
  ${kpi(simU?Math.round(simU.liq/simU.max*100)+"%":"–",simU?"último simulado (líquido)":"simulados: nenhum feito","")}
 </div>
 <section class="sec"><div class="head"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h3>Domínio por matéria</h3><button class="btn sm ghost" id="mAll">${mats.every(m=>(MOPEN[m]||{}).n)?"Recolher tudo":"Abrir tudo"}</button></div><div class="legend" style="margin:0"><span><i style="background:var(--ok)"></i>≥ 80%</span><span><i style="background:var(--warn)"></i>60–79%</span><span><i style="background:var(--bad)"></i>&lt; 60%</span><span><i style="background:var(--stamp);width:2px"></i>corte</span></div></div>
  ${mats.length?`<div class="mgrid">${matHTML}</div>`:`<div class="card empty">Registre questões, flashcards ou um Feynman para ver o domínio por matéria.</div>`}</section>
 <section class="sec"><div class="head"><h3>Atividade dos últimos 14 dias</h3><span class="mono muted">quanto mais forte a cor, mais itens</span></div><div class="card">${atvHTML}</div></section>
 <section class="sec"><div class="grid g2">
  <div class="card"><h3>Meta semanal de questões</h3><p class="muted" style="margin:4px 0 10px;font-size:13.5px">Meta: 20 questões por assunto de questões previsto na semana.</p>
   ${semanas.map(s=>`<div class="wrow${s.cur?" cur":""}"><span class="mono">${esc(fmt(s.ini))}${s.cur?" · atual":""}</span><div class="wbar"><i style="width:${s.real/semMax*100}%;background:${s.meta&&s.real>=s.meta?"var(--ok)":"var(--s1)"}"></i>${s.meta?`<em style="left:${s.meta/semMax*100}%"></em>`:""}</div><b class="mono">${s.real}/${s.meta||"–"}</b></div>`).join("")}
   <div class="legend"><span><i style="background:var(--s1)"></i>feitas</span><span><i style="background:var(--stamp);width:2px"></i>meta</span></div></div>
  <div class="card"><h3>Projeção para ${fmt(PROVA)}</h3>
   ${proj!=null?`<div class="proj"><b style="color:${proj>=.6?"var(--ok)":proj>=.4?"var(--warn)":"var(--bad)"}">${Math.round(proj*100)}%</b><span>nota líquida estimada nas objetivas</span></div>
   <p class="muted" style="margin:8px 0 0;font-size:13.5px">Tendência de ${slope>=0?"+":""}${Math.round(slope*100)} pts por semana, a partir de ${wl.length} semanas com 20+ questões. É só uma estimativa: muda conforme o ritmo.</p>`
   :`<p class="muted" style="margin:6px 0 0;font-size:14px">A projeção aparece quando houver 2 semanas com pelo menos 20 questões objetivas cada (${wl.length} até agora).</p>`}
   ${simF.length?`<div style="margin-top:10px">${simF.map(s=>`<div class="prow"><span>Simulado ${esc(fmt(s.d))}</span><div class="bar2"><i style="width:${Math.max(0,s.liq)/s.max*100}%;background:var(--accent)"></i></div><span class="v">${Math.round(s.liq/s.max*100)}%</span></div>`).join("")}</div>`:""}</div></div></section>
 <section class="sec"><div class="head"><h3>Mapa de domínio do edital</h3><span class="mono muted">cada quadrado é um assunto · borda = alerta</span></div>
  <div class="card"><div class="legend" style="margin:0 0 10px">${["dom","aten","ref","pouco","nao"].map(k=>`<span><i class="st-${k} sw"></i>${STL[k]} (${cnt2[k]})</span>`).join("")}${nfl.falsa?`<span><i class="sw fs-sw"></i>Falsa segurança (${nfl.falsa})</span>`:""}${nfl.queda?`<span><i class="sw qd-sw"></i>Em queda (${nfl.queda})</span>`:""}${nfl.fey?`<span><i class="sw fy-sw"></i>Feynman &lt; 6 (${nfl.fey})</span>`:""}</div>
  ${MATS.map(m=>`<div class="dmrow"><span class="dmlab">${esc(m)}</span><div class="dmcells">${stats2.filter(s=>s.mat===m).map(s=>`<a class="dm st-${s.st}${s.fl.length?" fl-"+s.fl[0]:""}" href="#cronograma" data-wk="${monday(s.d)}" title="${esc(s.k+" · "+s.sub)} · ${STL[s.st]}${s.n?" · "+pct(s.p):""}${s.fl.length?" · "+s.fl.map(f=>FLB[f][0]).join(", "):""}"></a>`).join("")}</div></div>`).join("")}</div></section>
 <section class="sec"><div class="head"><h3>Acerto por dia</h3><span class="mono muted">flashcards, banco e todas as questões objetivas</span></div><div class="card">${ch2}</div></section>
 <section class="sec"><div class="head"><h3>Flashcards respondidos por dia</h3><span class="mono muted">prontos e gerados</span></div><div class="card">
  <div class="kpis" style="margin:0 0 12px;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))"><div class="kpi"><b>${fcHoje}</b><span>hoje</span></div><div class="kpi"><b>${fcOntem}</b><span>ontem</span></div><div class="kpi"><b>${fcSem}</b><span>últimos 7 dias (${fcDias} ${fcDias===1?"dia":"dias"} com estudo)</span></div><div class="kpi"><b>${fcDias?Math.round(fcSem/7):0}</b><span>média por dia na semana</span></div></div>
  ${ch3}<div class="legend"><span><i style="background:var(--ok)"></i>certos</span><span><i style="background:var(--bad)"></i>errados</span><span><i style="background:var(--muted)"></i>em branco</span></div></div></section>
 <section class="sec"><div class="head"><h3>Ritmo: concluído × previsto</h3><span class="mono muted">assuntos acumulados · até 3 semanas à frente</span></div><div class="card">${ch1}</div></section>
 <section class="sec"><div class="grid g2">
  <div class="card"><h3>Calibração da certeza</h3><p class="muted" style="margin:4px 0 10px;font-size:14px">No ${BANCA}, um erro anula um acerto. Responder só compensa quando você acerta mais da metade naquele nível de certeza.</p>
   <table class="tbx"><thead><tr><th>Certeza</th><th>Itens</th><th>Acerto</th><th>Na prova</th></tr></thead><tbody>${["c","a","x"].map(k=>`<tr><td>${CONF[k]}</td><td class="mono">${cal[k][0]}</td><td class="mono">${cal[k][0]?pct(cal[k][1]/cal[k][0]):"–"}</td><td>${rec(cal[k][0],cal[k][1])}</td></tr>`).join("")}<tr><td>Em branco</td><td class="mono">${blanks}</td><td class="mono">–</td><td class="muted">0 ponto</td></tr></tbody></table></div>
  <div class="card"><h3>Por que você erra</h3>
   ${Object.keys(ets).length?ETIPOS.map(k=>`<div class="prow"><span>${k}</span><div class="bar2"><i style="width:${(ets[k]||0)/etMax*100}%;background:var(--s1)"></i></div><span class="v">${ets[k]||0}</span></div>`).join(""):`<div class="empty">Nenhum erro classificado ainda.</div>`}</div></div></section>
 <section class="sec"><div class="grid g2">
  <div class="card"><h3>Por prova</h3>${provas.map(p=>`<div class="prow"><span><span class="chip c-${p.pc}">${p.pc}</span> ${PNOME[p.pc].slice(3)}</span>${bar(p.done,p.tot,p.exp,PCOL[p.pc])}<span class="v">${p.done}/${p.tot}</span></div>`).join("")}
   <div class="prow"><span><span class="chip c-D">${esc(DCF.rotulo)}</span> Discursiva</span>${bar(dd,DR.length,dexp,PCOL.D)}<span class="v">${dd}/${DR.length}</span></div>${Q.some(r=>r.ps.length>1)?`<p class="mono muted" style="margin:8px 0 0">Assunto compartilhado conta em cada prova que cobre.</p>`:""}</div>
  <div class="card"><h3>Discursivas</h3>${dnL.length?dnL.map(x=>`<div class="prow"><span>D${String(x.n).padStart(2,"0")} · Q${x.qi} <span class="mono muted">${esc(x.mat)}</span></span><div class="bar2"><i style="width:${x.p*100}%;background:${x.p>=.5?"var(--ok)":"var(--bad)"}"></i><em style="left:50%"></em></div><span class="v">${x.nota.toFixed(1)}</span></div><p class="mono muted" style="margin:0 0 4px">conteúdo ${x.cont!=null?pct(x.cont):"–"} · ${x.ne} erros de língua em ${x.tl} linhas</p>`).join("")+`<p class="mono muted" style="margin:8px 0 0">Marca: ${Math.round(DCF.minimo/DCF.max*100)}%, o mínimo para não ser eliminada na ${esc(DCF.rotulo)}.</p>`:`<div class="empty">Corrija uma discursiva para acompanhar aqui.</div>`}</div></div></section>
 <details class="card melh" id="melhorias"><summary><span class="btn acc">Melhorias</span><span class="muted">${rel?"verificação de "+esc(fmt(rel.data))+(rel.hora?" às "+esc(rel.hora):""):"texto da verificação diária"}</span></summary>
  <div class="melb">${rel?`<p style="margin:0;white-space:pre-line">${esc(rel.texto||"")}</p>${Array.isArray(rel.focos)&&rel.focos.length?`<h3 style="margin:14px 0 6px">Focos de amanhã</h3><ol style="margin:0;padding-left:20px">${rel.focos.map(f=>`<li>${esc(f)}</li>`).join("")}</ol>`:""}`:`<p class="muted" style="margin:0">O texto aparece aqui depois da verificação diária (19h52).</p>`}
  ${falt.length?`<h3 style="margin:16px 0 6px">O que faltou no Feynman (nota &lt; 6)</h3><ul class="faltl">${falt.map(x=>`<li><b>${esc(x.k)} · ${x.nota}/10</b> ${esc((x.faltou||[]).slice(0,2).join(" · ")||"sem detalhes")}</li>`).join("")}</ul>`:""}
  ${dnU&&dnU.melhorar.length?`<h3 style="margin:16px 0 6px">Escrita: o que melhorar (D${String(dnU.n).padStart(2,"0")})</h3><ul class="faltl">${dnU.melhorar.slice(0,4).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}</div></details>`;
 $$(".dm",app).forEach(a=>a.addEventListener("click",()=>{wk=a.dataset.wk;cf="todos";}));
 const mg=$(".mgrid",app);if(mg)mg.addEventListener("click",e=>{const b=e.target.closest("[data-mt]");if(!b)return;const c=b.closest(".mcard"),m=c.dataset.m,k=b.dataset.mt;const o=MOPEN[m]=Object.assign({},MOPEN[m]);o[k]=!o[k];
  c.classList.toggle("on-"+k,o[k]);const bt=$(`button[data-mt="${k}"]`,c);bt.setAttribute("aria-expanded",o[k]);if(k==="f")bt.textContent=o[k]?"−":"+";});
 const ma=$("#mAll",app);if(ma)ma.onclick=()=>{const abrir=!mats.every(m=>(MOPEN[m]||{}).n);mats.forEach(m=>{MOPEN[m]=Object.assign({},MOPEN[m],{n:abrir});});
  $$(".mcard",app).forEach(c=>{c.classList.toggle("on-n",abrir);$('button[data-mt="n"]',c).setAttribute("aria-expanded",abrir);});ma.textContent=abrir?"Recolher tudo":"Abrir tudo";};
}
const MOPEN={};
// ---------- rotas ----------
let CUR="";
// ---------- explicação do subtema (gerada pelo Claude só ao clicar; fica salva) ----------
let XFROM="#hoje",XCTL=null;const XRUN={};
const xKey=k=>"x-"+k;
async function xLoad(k){if(DB){try{const sn=await DB.doc("estado/"+xKey(k)).get();if(sn.exists)return sn.data();}catch(e){}}
 try{const raw=localStorage.getItem(LKEY+"-"+xKey(k));if(raw)return JSON.parse(raw);}catch(e){}return null;}
async function xSave(k,o){try{localStorage.setItem(LKEY+"-"+xKey(k),JSON.stringify(o));}catch(e){}
 if(DB){try{await DB.doc("estado/"+xKey(k)).set(JSON.parse(JSON.stringify(o)));}catch(e){}}}
const xs=(v,n)=>String(v==null?"":v).trim().slice(0,n||1500);
const xa=(v,n)=>Array.isArray(v)?v.filter(x=>x&&typeof x==="object").slice(0,n||12):[];
const xArmTxt=x=>`Como cai na prova: ${xs(x.banca,600)}${x.correto?` Correto: ${xs(x.correto,700)}`:""}`;
const cfTag=x=>x&&x.conferir?`<span class="cf" title="O Claude não tem certeza da referência exata: confira na fonte">conferir</span>`:"";
function xBody(d){
 const sec=(t,html)=>html?`<section class="card"><h3>${t}</h3>${html}</section>`:"";
 const conc=xa(d.conceitos,14).map(x=>`<div class="xi"><div class="xr">${esc(xs(x.termo,120))}</div><p>${esc(xs(x.explicacao))}</p></div>`).join("");
 const norm=xa(d.normativos,16).map(x=>`<div class="xi"><div class="xr">${esc(xs(x.norma,160))}${x.dispositivo?" · "+esc(xs(x.dispositivo,120)):""}${cfTag(x)}</div><p>${esc(xs(x.conteudo))}</p></div>`).join("");
 const jur=xa(d.jurisprudencia,12).map(x=>`<div class="xi"><div class="xr">${esc(xs(x.orgao,60))}${x.referencia?" · "+esc(xs(x.referencia,160)):""}${cfTag(x)}</div><p>${esc(xs(x.tese))}</p></div>`).join("");
 const dout=xa(d.doutrina,12).map(x=>`<div class="xi"><div class="xr">${esc(xs(x.autor,120))}${x.obra?" · <i>"+esc(xs(x.obra,200))+"</i>":""}${cfTag(x)}</div><p>${esc(xs(x.ideia))}</p></div>`).join("");
 const peg=xa(d.pegadinhas,10).map(x=>`<div class="xi"><div class="xr"><span class="gab ${x.gabarito==="C"?"C":"E"}">${x.gabarito==="C"?"CERTO":"ERRADO"}</span></div><p>${esc(xs(x.item,600))}</p><p class="muted" style="font-size:14.5px">${esc(xs(x.porque,600))}</p></div>`).join("");
 const con=Array.isArray(d.conexoes)?d.conexoes.slice(0,8).map(x=>`<li>${esc(xs(x,400))}</li>`).join(""):"";
 const arm=xa(d.armadilhas,10).map(x=>`<div class="xi"><div class="xr">Pegadinha${x.tipo?" · "+esc(xs(x.tipo,80)):""}${cfTag(x)}</div><p>${esc(xArmTxt(x))}</p></div>`).join("");
 return `${sec("Visão geral",d.resumo||arm?`${d.resumo?`<p style="margin:0;white-space:pre-line">${esc(xs(d.resumo,9000))}</p>`:""}${arm}`:"")}
  ${sec("Conceitos",conc)}${sec("Normativos",norm)}${sec("Jurisprudência",jur||("jurisprudencia" in d?`<p class="muted" style="margin:0">Sem jurisprudência específica apontada.</p>`:""))}
  ${sec("Doutrina, livros e documentos",dout||("doutrina" in d?`<p class="muted" style="margin:0">Sem referência doutrinária específica apontada.</p>`:""))}
  ${sec("Como a banca cobra",peg?`<p class="muted" style="margin:0">${xa(d.pegadinhas,10).length} itens no estilo da banca prontos: eles vão para os flashcards deste assunto.</p>`:"")}${sec("Conexões com outros temas",con?`<ul>${con}</ul>`:"")}`;}
// ---------- Técnica de Feynman (treino diário, perguntas geradas pelo Claude Sonnet 5.5) ----------
// A candidata escolhe só as matérias; o site escolhe os assuntos por vagas (Refazer, Falsa segurança, Nunca feito),
// divide as perguntas entre as matérias (a sobra vai para a mais fraca), marca perguntas de contraste e mostra etiquetas.
let FEY_RUN=null,FEY_CTL=null,FEY_MATS=null,FEY_VAGAS=["auto"],FEY_N=5,FEY_MSG="";
const FEY_VL={auto:"Automático",refazer:"Refazer",falsa:"Falsa segurança",nunca:"Nunca feito",menor:"Menor domínio"};
const FEY_VD={auto:"mistura as três vagas",refazer:"assuntos com nota abaixo de "+CFG.feynman.corte,falsa:"flashcard alto e questão baixa",nunca:"aulas estudadas, ainda sem Feynman"};
const feyDias=()=>(S.fey&&S.fey.dias)||{};
function feyPut(d,o){const dias=Object.assign({},feyDias());if(o)dias[d]=o;else delete dias[d];
 const ks=Object.keys(dias).sort();if(ks.length>90)ks.slice(0,ks.length-90).forEach(k=>delete dias[k]);S.fey={dias,rev:feyRev()};save("fey");}
function feyTemas(){const t=today(),y=addD(t,-1);
 let ks=ROWS.filter(r=>r.k&&(A(r.id).c===y||(r.d===y&&r.t==="Questões"))).map(r=>r.k);let base="ontem";
 if(!ks.length){const cs=ROWS.filter(r=>r.k&&A(r.id).c&&A(r.id).c<t).map(r=>A(r.id).c).sort();const last=cs.pop();
  if(last){ks=ROWS.filter(r=>r.k&&A(r.id).c===last).map(r=>r.k);base=fmtL(last);}}
 return {ks:[...new Set(ks)],base};}
const feyFeito=o=>o&&Array.isArray(o.qs)&&o.qs.length&&o.qs.filter((q,i)=>(o.av||[])[i]).length>=Math.min(5,o.qs.length);
function feySeq(){const D=feyDias();let n=0,d=today();if(!feyFeito(D[d]))d=addD(d,-1);while(feyFeito(D[d])){n++;d=addD(d,-1);}return n;}
// ----- escolha dos assuntos -----
const feyFeitos=m=>TOPK.filter(k=>BYKEY[k].mat===m&&isDone(BYKEY[k].id));
function feyUlt(k,antes){const L=dom().FN.filter(x=>x.k===k&&(!antes||x.d<antes));return L.length?L[L.length-1]:null;}
function feyMatScore(m){const x=dom().M[m];if(!x)return 0;return x.fey!=null?x.fey/10:(x.p||0);}
function feyMatsIni(){const {ks}=feyTemas();let ms=[...new Set(ks.map(k=>BYKEY[k]&&BYKEY[k].mat).filter(Boolean))].filter(m=>feyFeitos(m).length);
 if(!ms.length){const ok=MATS.filter(m=>feyFeitos(m).length).sort((a,b)=>feyMatScore(a)-feyMatScore(b));ms=ok.slice(0,1);}return ms;}
// material da candidata para o recorte e para os pares de contraste: Caderno de Erros, flashcards errados, itens de PDF errados e, depois, itens estudados
function feyMaterial(k){const out=[];const seen=new Set();let nErr=0;
 const add=(s,a,m,err)=>{s=String(s||"").trim();if(!s||seen.has(s)||out.length>=6)return;seen.add(s);if(err)nErr++;out.push(`   • ${s} (${a?"C":"E"})${m?" → "+String(m).trim():""}${err?" [ela errou]":""}`);};
 Object.values((S.caderno&&S.caderno.pend)||{}).forEach(x=>{if(x&&x.k===k)add(x.s,x.a,x.m,true);});
 (CBYK[k]||[]).forEach(c=>{const s=S.cards[c.id];if(s&&s.n&&(s.ok||0)<s.n)add(c.s,c.a,c.m,true);});
 Object.values((S.pq&&S.pq.it)||{}).forEach(x=>{if(x&&x.k===k&&x.t==="CE"&&(x.g==="C"||x.g==="E")&&(x.mc==="C"||x.mc==="E")&&x.mc!==x.g)add(x.s,x.g==="C",x.m,true);});
 (CBYK[k]||[]).filter(c=>!c.gen).forEach(c=>add(c.s,c.a,c.m,false));
 return {lin:out,nErr};}
function feyCands(m){const D=dom(),lim=addD(today(),-2);const ts=feyFeitos(m).map(k=>D.T[k]).filter(Boolean);
 const ref=ts.filter(x=>x.fey!=null&&x.fey<FEY_MIN).map(x=>({k:x.k,v:"refazer",u:feyUlt(x.k)}))
  .sort((a,b)=>((a.u&&a.u.d>lim?1:0)-(b.u&&b.u.d>lim?1:0))||(D.T[a.k].fey-D.T[b.k].fey));
 const qa=x=>x.on?x.ook/x.on:0;
 const fal=ts.filter(x=>x.fl.includes("falsa")).sort((a,b)=>qa(a)-qa(b)).map(x=>({k:x.k,v:"falsa"}));
 const nun=ts.filter(x=>!x.feyN).sort((a,b)=>(a.p-b.p)||(a.d<b.d?-1:1)).map(x=>({k:x.k,v:"nunca"}));
 const men=ts.slice().sort((a,b)=>(a.fey!=null?a.fey/10:a.p)-(b.fey!=null?b.fey/10:b.p)).map(x=>({k:x.k,v:"menor"}));
 return {refazer:ref,falsa:fal,nunca:nun,menor:men,n:ts.length};}
function feyPlano(mats,N,vagas){const D=dom();const avisos=[];
 const ms=mats.filter(m=>feyFeitos(m).length);if(!ms.length||!N)return {slots:[],avisos,dist:{}};
 const ord=ms.slice().sort((a,b)=>feyMatScore(a)-feyMatScore(b));
 const base=Math.floor(N/ms.length);let r=N-base*ms.length;const dist={};ms.forEach(m=>dist[m]=base);ord.forEach(m=>{if(r>0){dist[m]++;r--;}});
 // matéria com menos aulas concluídas do que perguntas: a sobra vai para a próxima mais fraca que ainda tenha assunto novo
 const cap={};ms.forEach(m=>cap[m]=feyFeitos(m).length);let sobra=0;
 ms.forEach(m=>{if(dist[m]>cap[m]){const x=dist[m]-cap[m];sobra+=x;dist[m]=cap[m];avisos.push(`${m} tem só ${cap[m]} aula${cap[m]>1?"s":""} concluída${cap[m]>1?"s":""}; ${x>1?"as perguntas extras foram":"a pergunta extra foi"} para outra matéria.`);}});
 while(sobra>0){const m=ord.find(m=>dist[m]<cap[m]);if(!m)break;dist[m]++;sobra--;}
 if(sobra>0){ord.forEach(m=>{if(sobra>0){dist[m]++;sobra--;}});}
 ms.forEach(m=>{if(!dist[m])avisos.push(`${m} ficou sem pergunta: aumente o número de perguntas ou escolha menos matérias.`);});
 const auto=!vagas.length||vagas.includes("auto");const pref=auto?["refazer","falsa","nunca"]:["refazer","falsa","nunca"].filter(v=>vagas.includes(v));
 const fb=pref.concat(["refazer","falsa","nunca","menor"].filter(v=>!pref.includes(v)));const slots=[];const vaz={};
 ms.forEach(m=>{const c=feyCands(m);const used=new Set();
  if(!auto&&dist[m])pref.forEach(v=>{if(!(c[v]||[]).length)(vaz[v]=vaz[v]||[]).push(m);});
  const pick=v=>{const x=(c[v]||[]).find(y=>!used.has(y.k));if(x){used.add(x.k);return x;}return null;};
  for(let j=0;j<dist[m];j++){const v=pref[j%pref.length];let x=pick(v);
   if(!x){for(const w of fb){x=pick(w);if(x)break;}}
   if(!x){const mm=c.menor[j%c.menor.length];x={k:mm.k,v:"menor"};}
   slots.push({m,k:x.k,v:x.v});}
  });
 const lst=a=>a.length>1?a.slice(0,-1).join(", ")+" e "+a[a.length-1]:a[0];
 Object.keys(vaz).forEach(v=>avisos.push(`Sem assunto em ${FEY_VL[v]}: ${lst(vaz[v])}. Completei com ${lst(fb.filter(w=>w!==v&&w!=="menor").map(w=>FEY_VL[w]))}.`));
 slots.forEach(s=>{const x=D.T[s.k]||{};const u=feyUlt(s.k);s.ant=u?u.nota:null;
  s.tag=s.v==="refazer"?`Refazer · nota anterior ${u?u.nota:"–"}`:s.v==="falsa"?`Falsa segurança · ${x.cn?pct(x.cok/x.cn):"–"} flashcard / ${x.on?pct(x.ook/x.on):"–"} questão`:s.v==="nunca"?"Nunca feito":`Menor domínio · ${x.fey!=null?(Math.round(x.fey*10)/10)+"/10 no Feynman":pct(x.p||0)}`;
  const mt=feyMaterial(s.k);s.mat=mt.lin;s.nErr=mt.nErr;s.tipo=s.v==="falsa"&&mt.lin.length>=2?"contraste":"normal";});
 slots.forEach((s,i)=>{if(s.tipo==="normal"&&s.mat.length>=2&&i%3===2)s.tipo="contraste";});
 if(slots.length&&!slots.some(s=>s.tipo==="contraste")){const s=slots.slice().sort((a,b)=>b.nErr-a.nErr).find(s=>s.mat.length>=2);if(s)s.tipo="contraste";}
 return {slots,avisos,dist,ord};}
async function feyGerar(){const t=today();const mats=(FEY_MATS||feyMatsIni()).filter(m=>feyFeitos(m).length);
 if(!mats.length){toast("Escolha pelo menos uma matéria com aula concluída.");return;}if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const P=feyPlano(mats,FEY_N,FEY_VAGAS);if(!P.slots.length){toast("Não encontrei assuntos para essas matérias.");return;}
 const lista=P.slots.map((s,i)=>{const r=BYKEY[s.k];return `### Vaga ${i} · código ${s.k}: ${r.mat} – ${r.sub}\nFormato: ${s.tipo==="contraste"?"CONTRASTE":"NORMAL"} · motivo da escolha: ${s.tag}${s.mat.length?"\nMaterial da candidata (dá o recorte"+(s.tipo==="contraste"?"; monte o par de contraste a partir daqui":"")+"):\n"+s.mat.join("\n"):""}`;}).join("\n\n");
 const prompt=`${PROF}

Vamos treinar a TÉCNICA DE FEYNMAN. Crie exatamente ${P.slots.length} perguntas abertas, uma para cada vaga abaixo, na mesma ordem. Cada pergunta pede que a candidata EXPLIQUE com as próprias palavras, como se falasse com um amigo que não estuda para concursos (sem jargão, com exemplo do dia a dia). Mire nos pontos que o ${BANCA} mais cobra.

Formato NORMAL: varie entre "explique o que é", "por que existe", "dê um exemplo concreto" e "o que aconteceria se".
Formato CONTRASTE: a pergunta pede a diferença entre duas regras, prazos, conceitos ou competências parecidos que o ${BANCA} costuma trocar ("qual a diferença entre X e Y", "por que X e não Y"). Monte o par SOMENTE a partir do material listado na vaga (de preferência um item que ela errou) e não crie diferença que o material não sustente. Os pontos-chave devem cobrir os dois lados e a diferença entre eles. Informe o par em "par": ["X","Y"] (2 a 6 palavras cada).

${lista}

Para cada pergunta, traga: "i" (o número da vaga), "k" (o código), "p" (a pergunta, 1 a 2 frases, começando por algo como "Explique para um amigo…"), "dica" (uma pista curta de por onde começar), "pc" (3 a 5 pontos-chave que uma boa explicação deve conter, frases curtas) e, só no contraste, "par". Nunca invente número de artigo ou norma; se citar norma, só as que tiver certeza.

Responda somente com um objeto JSON: {"qs":[{"i":0,"k":"AG01","p":"...","dica":"...","pc":["...","..."],"par":["...","..."]}]}`;
 FEY_RUN="gen";FEY_MSG="";FEY_CTL=new AbortController();if(CUR==="feynman")vFey();
 try{const d=await SAMPLE.json(prompt,Object.assign({cache:false,signal:FEY_CTL.signal},AIOPT));
  const arr=(d&&Array.isArray(d.qs)?d.qs:Array.isArray(d)?d:[]).filter(q=>q&&typeof q.p==="string"&&q.p.length>10);
  const usados=new Set();const qs=[];
  P.slots.forEach((s,i)=>{let q=arr.find(x=>+x.i===i&&!usados.has(x));if(!q)q=arr.find(x=>String(x.k)===s.k&&!usados.has(x));if(!q)return;usados.add(q);
   const par=s.tipo==="contraste"&&Array.isArray(q.par)?q.par.slice(0,2).map(x=>String(x).trim().slice(0,80)).filter(Boolean):[];
   qs.push({k:s.k,p:q.p.trim().slice(0,600),dica:String(q.dica||"").trim().slice(0,300),pc:(Array.isArray(q.pc)?q.pc:[]).slice(0,6).map(x=>String(x).slice(0,240)),
    v:s.v,tag:s.tag,ant:s.ant,tipo:s.tipo==="contraste"&&par.length===2?"contraste":"normal",par:par.length===2?par:undefined});});
  if(qs.length<Math.min(5,P.slots.length)){FEY_MSG="O Claude não devolveu perguntas suficientes. Tente de novo.";}
  else feyPut(t,{ks:[...new Set(qs.map(q=>q.k))],mats,vagas:FEY_VAGAS.slice(),dist:P.dist,avisos:P.avisos,qs,resp:[],av:[],em:t,modelo:d&&d.__model||""});}
 catch(e){FEY_MSG=aiErr(e)||"Geração cancelada.";}
 finally{FEY_RUN=null;if(CUR==="feynman")vFey();}}
const feyFmtQ=q=>q&&q.tipo==="contraste"&&q.par?`\nFormato: CONTRASTE (${q.par[0]} × ${q.par[1]}). Só dê nota 7 ou mais se ela explicou os dois lados e a diferença entre eles.`:"";
async function feyAvaliar(idx){const t=today(),o=feyDias()[t];if(!o)return;const alvo=idx.filter(i=>(o.resp[i]||"").trim().length>=20);
 if(!alvo.length){toast("Escreva pelo menos algumas frases antes de pedir a avaliação.");return;}if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const blocos=alvo.map(i=>{const q=o.qs[i],r=BYKEY[q.k];return `### Pergunta ${i} (${q.k} – ${r?r.sub:""})\n${q.p}${feyFmtQ(q)}\nPontos-chave esperados: ${q.pc.join(" | ")}\nExplicação da candidata:\n"""${String(o.resp[i]).slice(0,4000)}"""`;}).join("\n\n");
 const prompt=`${PROF}

Você está corrigindo um treino pela TÉCNICA DE FEYNMAN: a candidata explicou cada conceito como se falasse com um amigo leigo. Para cada pergunta, avalie com franqueza e carinho: (1) se o conteúdo está correto segundo as normas; (2) se cobriu os pontos-chave; (3) se ficou simples e claro para um leigo (aponte jargões que ela usou sem explicar); (4) onde a explicação "travou" ou ficou vaga — é ali que está a lacuna de estudo.

${blocos}

Para cada pergunta devolva: "i" (o número), "nota" (0 a 10), "veredito" (1 frase), "acertou" (lista curta do que ficou bom), "faltou" (pontos-chave ausentes ou vagos), "erros" (afirmações incorretas, com a correção; lista vazia se não houver), "jargao" (termos técnicos usados sem explicar), "simples" (uma versão modelo da explicação em 3 a 5 frases simples, com um exemplo). Não invente número de artigo; se não tiver certeza, diga para conferir na norma.

Responda somente com um objeto JSON: {"av":[{"i":0,"nota":7,"veredito":"...","acertou":["..."],"faltou":["..."],"erros":["..."],"jargao":["..."],"simples":"..."}]}`;
 FEY_RUN="av";FEY_MSG="";FEY_CTL=new AbortController();if(CUR==="feynman")vFey();
 try{const d=await SAMPLE.json(prompt,Object.assign({cache:false,signal:FEY_CTL.signal},AIOPT));
  const arr=d&&Array.isArray(d.av)?d.av:[];const cur=Object.assign({},feyDias()[t]);const av=(cur.av||[]).slice();
  arr.forEach(a=>{const i=+a.i;if(!alvo.includes(i))return;const old=av[i];av[i]=Object.assign(feyAvNorm(a),{resp:String(cur.resp[i]||"")});if(old&&old.sc)av[i].sc=old.sc;if(old&&old.scs)av[i].scs=old.scs;});
  for(let i=0;i<av.length;i++)if(av[i]===undefined)av[i]=null;
  if(!arr.length)FEY_MSG="O Claude não devolveu a avaliação. Tente de novo.";
  cur.av=av;feyPut(t,cur);feyRevSync();const nb=av.filter(x=>x&&x.nota<FEY_CORTE&&!feyScs(x).length).length;if(nb)toast(`${nb} pergunta${nb>1?"s":""} abaixo de ${FEY_CORTE}: use a segunda chance agora. Elas também voltam em 3, 7, 10 e 14 dias.`);}
 catch(e){FEY_MSG=aiErr(e)||"Avaliação cancelada.";}
 finally{FEY_RUN=null;feyRender();}}
// redesenha o Feynman sem apagar o que está sendo digitado ou ditado em outra caixa
let FEY_DEFER=false;
function feyRender(){if(CUR.startsWith("feyrev-")){const ae=document.activeElement;if(VOZ||(ae&&ae.closest&&ae.closest("textarea")&&app.contains(ae)&&!FEYREV_JUST)){FEY_DEFER=true;return;}FEY_DEFER=false;vFeyRevPag(CUR.slice(7));return;}if(CUR!=="feynman")return;const ae=document.activeElement;if(VOZ||(ae&&ae.closest&&ae.closest("textarea")&&app.contains(ae))){FEY_DEFER=true;return;}FEY_DEFER=false;vFey();}
document.addEventListener("focusout",()=>{if(FEY_DEFER)setTimeout(()=>{if(FEY_DEFER)feyRender();},200);});
// ----- segunda chance na hora: nota < 6 → explicar de novo, em 2 ou 3 frases, só o que faltou; as duas notas ficam gravadas -----
const FEYSC_RUN={};
const FEY_SC_MAX=3;
const feyScs=a=>a?(Array.isArray(a.scs)&&a.scs.length?a.scs:(a.sc?[a.sc]:[])):[];
const feyScPode=a=>!!a&&a.nota<FEY_CORTE&&(()=>{const L=feyScs(a);return !L.length||(L.length<FEY_SC_MAX&&L[L.length-1].nota<FEY_CORTE);})();
async function feyScCorrigir(i){const t=today(),o=feyDias()[t];if(!o)return;const a=(o.av||[])[i],q=o.qs[i];if(!feyScPode(a)||!q)return;
 const ta=document.getElementById("fysc-"+i);const resp=String((ta&&ta.value)||(o.scr||[])[i]||"").trim();
 if(resp.length<15){toast("Escreva 2 ou 3 frases antes de corrigir.");return;}if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const L=feyScs(a),ult=L.length?L[L.length-1]:a,n=L.length+1;
 const r=BYKEY[q.k];FEYSC_RUN[i]=1;feyRender();
 const prompt=`${PROF}

Treino pela TÉCNICA DE FEYNMAN, ${n===1?"SEGUNDA CHANCE":"NOVA TENTATIVA ("+(n+1)+"ª)"}. A candidata tirou ${a.nota}/10 na primeira explicação${L.length?" e "+L.map(x=>x.nota).join(", depois ")+" nas tentativas seguintes":""}. Ela leu o que faltou e explicou de novo, em poucas frases, só essa parte. Avalie apenas se a nova explicação cobre, com correção e em linguagem simples, o que faltou e se corrige os erros apontados. Não exija de novo o que ela já tinha acertado.

Pergunta (${q.k} – ${r?r.sub:""}): ${q.p}${feyFmtQ(q)}
Pontos-chave esperados: ${(q.pc||[]).join(" | ")||"(não informados)"}
O que ainda faltava: ${(ult.faltou||[]).join(" | ")||"(não informado)"}
Erros apontados: ${(ult.erros||[]).join(" | ")||"nenhum"}
Nova explicação da candidata:
"""${resp.slice(0,2000)}"""

Devolva "nota" (0 a 10), "veredito" (1 frase), "acertou" (o que ela recuperou), "faltou" (o que ainda falta), "erros" (afirmações incorretas, com a correção; lista vazia se não houver), "jargao" (lista, pode ser vazia) e "simples": a RESPOSTA CERTA e completa da parte que faltou, em 3 a 6 frases simples, com um exemplo concreto, escrita como ela deveria ter explicado (é isso que ela vai estudar). Não invente número de artigo; se não tiver certeza, diga para conferir na norma.

Responda somente com um objeto JSON: {"nota":7,"veredito":"...","acertou":["..."],"faltou":["..."],"erros":[],"jargao":[],"simples":"..."}`;
 try{const d=await SAMPLE.json(prompt,Object.assign({cache:false},AIOPT));const x=d&&d.av&&d.av[0]?d.av[0]:d;
  if(!x||x.nota==null)throw {code:"invalid_json"};
  const cur=Object.assign({},feyDias()[t]);const av=(cur.av||[]).slice();if(!av[i])return;
  const nv=Object.assign(feyAvNorm(x),{d:t,resp});const scs=feyScs(av[i]).concat([nv]);
  av[i]=Object.assign({},av[i],{sc:nv,scs});cur.av=av;const scr=(cur.scr||[]).slice();scr[i]="";for(let j=0;j<scr.length;j++)if(scr[j]==null)scr[j]="";cur.scr=scr;feyPut(t,cur);
  const seqN=[a.nota].concat(scs.map(y=>y.nota)).join(" → ");
  toast(nv.nota>=FEY_CORTE?`Corrigida: ${seqN}. A resposta certa está logo abaixo.`:scs.length<FEY_SC_MAX?`Corrigida: ${seqN}. Leia a resposta certa abaixo e tente de novo.`:`Corrigida: ${seqN}. Leia a resposta certa abaixo; a pergunta volta nas revisões.`);}
 catch(e){toast(aiErr(e)||"Correção cancelada.");}
 finally{delete FEYSC_RUN[i];feyRender();}}
// ---------- Feynman: revisões espaçadas (nota < 6 volta em 3, 7, 10 e 14 dias) e histórico ----------
const FEY_OFF=CFG.feynman.revisoes,FEY_CORTE=CFG.feynman.corte;
const feyRev=()=>(S.fey&&S.fey.rev&&typeof S.fey.rev==="object")?S.fey.rev:{};
function feyRevPut(rev){S.fey={dias:feyDias(),rev};save("fey");}
function feyRevSync(){const D=feyDias(),rev=Object.assign({},feyRev());let mud=false;
 Object.keys(D).forEach(d=>{const o=D[d];if(!o||!Array.isArray(o.qs))return;(o.av||[]).forEach((a,i)=>{if(!a)return;const id=d+"_"+i;const r=rev[id];
  if(a.nota<FEY_CORTE){if(!r){rev[id]={d,i,q:o.qs[i],nota0:a.nota,feitas:[]};mud=true;}else if(r.nota0!==a.nota&&!r.feitas.length){rev[id]=Object.assign({},r,{nota0:a.nota});mud=true;}}
  else if(r&&!(r.feitas||[]).length){delete rev[id];mud=true;}});});
 const lim=addD(today(),-60);Object.keys(rev).forEach(id=>{const r=rev[id];if((r.feitas||[]).length>=FEY_OFF.length&&r.d<lim){delete rev[id];mud=true;}});
 if(mud)feyRevPut(rev);return rev;}
function feyRevNext(r){const s=(r.feitas||[]).length;if(s>=FEY_OFF.length)return null;let due=addD(r.d,FEY_OFF[s]);
 const ult=s?r.feitas[s-1].d:null;if(ult&&due<=ult)due=addD(ult,1);return {s,due};}
function feyRevDue(){const t=today();return Object.entries(feyRevSync()).map(([id,r])=>{const n=feyRevNext(r);return n&&n.due<=t?Object.assign({id},r,n):null;}).filter(Boolean).sort((a,b)=>a.due<b.due?-1:1);}
const feyCorPrompt=itens=>`${PROF}
Você está corrigindo um treino pela TÉCNICA DE FEYNMAN: a candidata explicou cada conceito como se falasse com um amigo leigo. Para cada pergunta, avalie com franqueza e carinho: (1) se o conteúdo está correto segundo as normas; (2) se cobriu os pontos-chave; (3) se ficou simples e claro para um leigo (aponte jargões que ela usou sem explicar); (4) onde a explicação "travou" ou ficou vaga — é ali que está a lacuna de estudo.
${itens.map(x=>{const r=BYKEY[x.q.k];return `### Pergunta ${x.i} (${x.q.k} – ${r?r.sub:""})\n${x.q.p}${feyFmtQ(x.q)}\nPontos-chave esperados: ${(x.q.pc||[]).join(" | ")}\nExplicação da candidata:\n"""${String(x.resp).slice(0,4000)}"""`;}).join("\n\n")}
Para cada pergunta devolva: "i" (o número), "nota" (0 a 10), "veredito" (1 frase), "acertou" (lista curta do que ficou bom), "faltou" (pontos-chave ausentes ou vagos), "erros" (afirmações incorretas, com a correção; lista vazia se não houver), "jargao" (termos técnicos usados sem explicar), "simples" (uma versão modelo da explicação em 3 a 5 frases simples, com um exemplo). Não invente número de artigo; se não tiver certeza, diga para conferir na norma.
Responda somente com um objeto JSON: {"av":[{"i":0,"nota":7,"veredito":"...","acertou":["..."],"faltou":["..."],"erros":["..."],"jargao":["..."],"simples":"..."}]}`;
const feyAvNorm=a=>{const L=(x,n)=>(Array.isArray(x)?x:[]).slice(0,n||6).map(v=>String(v).slice(0,400));return {nota:Math.max(0,Math.min(10,Math.round(+a.nota||0))),veredito:String(a.veredito||"").slice(0,400),acertou:L(a.acertou),faltou:L(a.faltou),erros:L(a.erros),jargao:L(a.jargao,8),simples:String(a.simples||"").slice(0,1500)};};
function feyAvHTML(a,abre,rot){return `<div class="verdict ${a.nota>=7?"ok":a.nota>=FEY_CORTE?"bl":"no"}" style="margin-top:10px"><b>${a.nota}/10 · ${esc(a.veredito)}</b>
 ${a.acertou&&a.acertou.length?`<p><b style="display:inline;font-size:14px">Ficou bom:</b> ${a.acertou.map(esc).join("; ")}</p>`:""}
 ${a.faltou&&a.faltou.length?`<p style="margin-top:6px"><b style="display:inline;font-size:14px">Faltou ou ficou vago:</b> ${a.faltou.map(esc).join("; ")}</p>`:""}
 ${a.erros&&a.erros.length?`<p style="margin-top:6px;color:var(--bad)"><b style="display:inline;font-size:14px">Erros:</b> ${a.erros.map(esc).join("; ")}</p>`:""}
 ${a.jargao&&a.jargao.length?`<p style="margin-top:6px"><b style="display:inline;font-size:14px">Jargão sem explicar:</b> ${a.jargao.map(esc).join(", ")}</p>`:""}
 ${a.simples?`<details style="margin-top:8px"${abre?" open":""}><summary style="cursor:pointer;font-weight:600">${rot||"Ver uma explicação modelo"}</summary><p style="margin-top:6px">${esc(a.simples)}</p></details>`:""}</div>`;}
// etiquetas: por que o assunto foi escolhido (antes) e o que mudou (depois)
function feyTagsHTML(q){const t=[];if(q.tag)t.push(`<span class="fytag fv-${esc(q.v||"menor")}">${esc(q.tag)}</span>`);
 if(q.tipo==="contraste")t.push(`<span class="fytag fv-ct">Contraste · ${q.par?esc(q.par[0])+" × "+esc(q.par[1]):"par montado do seu material"}</span>`);
 return t.length?`<div class="fytags">${t.join("")}</div>`:"";}
function feyDepoisHTML(q,a,rid){if(!a)return "";const n=a.nota,ant=q.ant;const p=[];let cls="";
 if(!("ant" in q))p.push(`nota ${n}`);else if(ant==null)p.push(`primeira nota neste assunto: ${n}`);else if(n>ant){p.push(`subiu de ${ant} para ${n}`);cls="fv-up";}else if(n<ant){p.push(`caiu de ${ant} para ${n}`);cls="fv-dn";}else p.push(`manteve ${n}`);
 const out=[`<span class="fytag ${cls}">${esc(p.join(""))}</span>`];
 if(n<FEY_CORTE){const r=feyRev()[rid];const nx=r?feyRevNext(r):null;out.push(`<span class="fytag fv-dn">${ant!=null&&ant<FEY_CORTE?"continua abaixo de 6":"abaixo de 6"}${nx?" · volta em "+esc(fmt(nx.due)):""}</span>`);}
 const L=feyScs(a);if(L.length)out.push(`<span class="fytag ${L[L.length-1].nota>n?"fv-up":""}">${L.length>1?"tentativas":"segunda chance"}: ${[n].concat(L.map(x=>x.nota)).join(" → ")}</span>`);
 return `<div class="fytags">${out.join("")}</div>`;}
function feyScLeitura(a){const L=feyScs(a);if(!L.length)return "";
 return L.map((s,j)=>`<div class="fysc"><div class="mono muted">${j?(j+2)+"ª tentativa":"Segunda chance"} em ${esc(fmt(s.d))} · nota ${s.nota} (antes: ${j?L[j-1].nota:a.nota})</div><div class="fyresp"><span class="ltag">Sua resposta</span>${esc(s.resp).replace(/\n/g,"<br>")}</div>${feyAvHTML(s,j===L.length-1,"Resposta certa do que faltou")}</div>`).join("");}
// ----- ditado por voz (reconhecimento de fala do navegador, quando a visualização permitir) -----
const SRV=window.SpeechRecognition||window.webkitSpeechRecognition;let VOZ=null,VOZ_OFF=false;
const MIC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const vozBtn=sel=>SRV&&!VOZ_OFF?`<button type="button" class="btn sm ghost fymic" data-sel="${esc(sel)}" aria-pressed="false">${MIC}<span>Ditar</span></button>`:"";
function vozParar(){if(VOZ){try{VOZ.rec.stop();}catch(e){}}}
function vozBind(){$$(".fymic",app).forEach(b=>b.onclick=()=>{const ta=$(b.dataset.sel,app);if(!ta)return;
 if(VOZ&&VOZ.btn===b){vozParar();return;}vozParar();
 let rec;try{rec=new SRV();}catch(e){VOZ_OFF=true;toast("O ditado não está disponível neste navegador. Use o microfone do teclado do celular.");vFey();return;}
 rec.lang="pt-BR";rec.continuous=true;rec.interimResults=true;const base=ta.value.replace(/\s+$/,"");let fin="";
 VOZ={rec,btn:b};b.setAttribute("aria-pressed","true");$("span",b).textContent="Ouvindo… toque para parar";
 rec.onresult=e=>{let tmp="";for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)fin+=r[0].transcript;else tmp+=r[0].transcript;}
  const txt=(fin+tmp).trim();ta.value=base+(base&&txt?" ":"")+txt;ta.dispatchEvent(new Event("input",{bubbles:true}));};
 rec.onerror=e=>{if(["not-allowed","service-not-allowed","audio-capture"].includes(e.error)){VOZ_OFF=true;toast("O microfone não está liberado nesta visualização. Use o microfone do teclado do celular para ditar.");}
  else if(e.error==="no-speech")toast("Não ouvi nada. Toque em Ditar e fale de novo.");};
 rec.onend=()=>{if(VOZ&&VOZ.rec===rec)VOZ=null;if(FEY_DEFER)setTimeout(feyRender,200);b.setAttribute("aria-pressed","false");const sp=$("span",b);if(sp)sp.textContent="Ditar";if(VOZ_OFF)$$(".fymic",app).forEach(x=>x.hidden=true);};
 try{rec.start();}catch(e){VOZ=null;b.setAttribute("aria-pressed","false");$("span",b).textContent="Ditar";}});}
const FEYREV_RUN={};
async function feyRevCorrigir(id){const rev=feyRev();const r=rev[id];if(!r)return;const resp=String(r.rasc||"").trim();
 if(resp.length<20){toast("Escreva pelo menos algumas frases antes de pedir a correção.");return;}if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const n=feyRevNext(r);if(!n)return;FEYREV_RUN[id]=1;if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();feyRender();
 try{const d=await SAMPLE.json(feyCorPrompt([{i:0,q:r.q,resp}]),Object.assign({cache:false},AIOPT));const a=d&&Array.isArray(d.av)&&d.av[0];
  if(!a)throw {code:"invalid_json"};const cur=Object.assign({},feyRev());const x=Object.assign({},cur[id]);x.feitas=(x.feitas||[]).concat([{d:today(),resp,av:feyAvNorm(a)}]);delete x.rasc;delete FEYREV_OPEN[id];cur[id]=x;feyRevPut(cur);FEYREV_JUST=id;if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  const nx=feyRevNext(x);toast(nx?`Corrigida. Esta pergunta volta em ${fmt(nx.due)}.`:"Corrigida. Esta pergunta completou as 4 revisões.");}
 catch(e){toast(aiErr(e)||"Correção cancelada.");}
 finally{delete FEYREV_RUN[id];feyRender();}}
function feyRevHTML(){const due=feyRevDue();const prox=Object.entries(feyRev()).map(([id,r])=>feyRevNext(r)).filter(n=>n&&n.due>today()).length;
 if(!due.length)return prox?`<p class="mono muted" style="margin:0 0 14px">${prox} pergunta${prox>1?"s":""} com nota abaixo de ${FEY_CORTE} na fila de revisão; nenhuma vence hoje.</p>`:"";
 return `<section class="sec" style="margin-top:0"><div class="head"><h3>Revisões para hoje</h3><span class="mono muted">notas abaixo de ${FEY_CORTE} voltam em ${FEY_OFF.join(", ").replace(/, ([^,]*)$/," e $1")} dias</span></div><div class="grid" style="gap:12px">${due.map(r=>{const rb=BYKEY[r.q.k];const ult=r.feitas.length?r.feitas[r.feitas.length-1]:null;
  return `<div class="card fyrev" data-rid="${esc(r.id)}"><div class="mono muted">Revisão ${r.s+1} de ${FEY_OFF.length} · pergunta de ${esc(fmt(r.d))} · nota original ${r.nota0}${ult?` · última ${ult.av.nota}`:""} · ${esc(r.q.k)}${rb?" · "+esc(rb.mat):""}</div>
   ${feyTagsHTML(r.q)}<p style="margin:6px 0 4px;font-weight:650;font-size:16px">${esc(r.q.p)}</p>${r.q.dica?`<details><summary class="mono muted" style="cursor:pointer">dica</summary><p class="muted" style="margin:4px 0 0">${esc(r.q.dica)}</p></details>`:""}
   ${(r.rasc||"").trim()?`<p class="mono muted" style="margin:8px 0 0">rascunho salvo · ${(r.rasc||"").trim().split(/\s+/).length} palavras</p>`:""}
   <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><button class="btn sm acc fyrc" ${FEYREV_RUN[r.id]?"disabled":""}>${FEYREV_RUN[r.id]?"Corrigindo…":"Corrigir"}</button><a class="btn sm ghost" href="#feyq-${esc(r.d+"_"+r.i)}">Ver o treino original</a><a class="btn sm ghost fyro" href="#feyrev-${esc(r.id)}">Responder agora</a></div></div>`;}).join("")}</div></section>`;}
const FEYREV_OPEN={};
function feyRevAbrir(id){location.hash="#feyrev-"+id;}
function feyRevBind(){$$(".fyrev",app).forEach(c=>{const id=c.dataset.rid;const ta=$(".fyrt",c);
 $(".fyrc",c).onclick=()=>{const r=feyRev()[id];if(!ta&&!(r&&(r.rasc||"").trim().length>=20)){feyRevAbrir(id);toast("Escreva sua explicação e toque em Corrigir.");return;}feyRevCorrigir(id);};
 if(ta)ta.addEventListener("input",()=>{const cur=Object.assign({},feyRev());if(!cur[id])return;cur[id]=Object.assign({},cur[id],{rasc:ta.value});feyRevPut(cur);});
});}
function vFeyRevPag(id){vozParar();const t=today();const r=feyRev()[id];
 if(!r||!r.q){app.innerHTML=`<div class="card empty">Revisão não encontrada. <a href="#feynman">Voltar ao Feynman</a></div>`;return;}
 const n=feyRevNext(r),rb=BYKEY[r.q.k],F=r.feitas||[],ult=F.length?F[F.length-1]:null;const pend=n&&n.due<=t;const fezHoje=ult&&ult.d===t;
 const o=feyDias()[r.d],a0=o&&o.av?o.av[r.i]:null,resp0=o&&o.resp?String(o.resp[r.i]||"").trim():"";
 const txt=(tit,resp,av,abre)=>`<div class="card"><div class="mono muted">${tit}${av?" · nota "+av.nota:""}</div><div class="fyresp" style="margin-top:8px"><span class="ltag">Seu texto</span>${resp?esc(resp).replace(/\n/g,"<br>"):`<span class="muted">Sem texto.</span>`}</div>${av?feyAvHTML(av,abre,abre?"Resposta modelo":""):""}</div>`;
 let hist="";
 if(fezHoje){const L=[];
  L.push(txt(`Treino de ${esc(fmt(r.d))} · primeira explicação`,resp0,a0,false));
  feyScs(a0).forEach((x,j)=>L.push(txt(`${j?(j+2)+"ª tentativa":"Segunda chance"} em ${esc(fmt(x.d||r.d))}`,x.resp,x,false)));
  F.forEach((f,j)=>L.push(txt(`Revisão ${j+1} em ${esc(fmt(f.d))}${j===F.length-1?" · agora":""}`,f.resp,f.av,j===F.length-1)));
  const notas=[r.nota0].concat(F.map(f=>f.av.nota)).join(" → ");
  hist=`<section class="sec"><div class="head"><h3>Todos os seus textos</h3><span class="mono muted">notas: ${esc(notas)}</span></div><div class="grid" style="gap:12px">${L.reverse().join("")}</div></section>`;}
 const corpo=pend?`<textarea class="ta fyrt" id="fyrt-${esc(id)}" rows="8" placeholder="Explique de novo, sem olhar a resposta anterior." style="margin-top:12px">${esc(r.rasc||"")}</textarea>
   <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><button class="btn acc fyrc" ${FEYREV_RUN[id]?"disabled":""}>${FEYREV_RUN[id]?"Corrigindo…":"Corrigir"}</button><span class="mono muted fyrw">${(r.rasc||"").trim().split(/\s+/).filter(Boolean).length} palavras</span></div>`
  :`<p class="note" style="margin:12px 0 0">${fezHoje?"Revisão corrigida.":"Esta revisão não vence hoje."} ${n?"A próxima é em "+esc(fmt(n.due))+".":"As 4 revisões foram feitas."}</p>`;
 app.innerHTML=`<div class="lrow" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm ghost" href="#feynman">← Feynman</a><a class="btn sm ghost" href="#feyq-${esc(r.d+"_"+r.i)}">Ver o treino original</a></div>
 <div class="card" style="margin-top:12px"><div class="mono muted">${fezHoje&&!pend?"Revisão "+F.length+" de "+FEY_OFF.length+" feita":"Revisão "+(n?n.s+1:FEY_OFF.length)+" de "+FEY_OFF.length} · pergunta de ${esc(fmt(r.d))} · nota original ${r.nota0}${ult?` · última ${ult.av.nota}`:""} · ${esc(r.q.k)}${rb?" · "+esc(rb.mat):""}</div>
  ${feyTagsHTML(r.q)}<p style="margin:6px 0 4px;font-weight:650;font-size:17px">${esc(r.q.p)}</p>${r.q.dica?`<details><summary class="mono muted" style="cursor:pointer">dica</summary><p class="muted" style="margin:4px 0 0">${esc(r.q.dica)}</p></details>`:""}
  ${corpo}</div>${FEYREV_RUN[id]?`<div class="card" style="margin-top:12px"><span class="spin"></span>Corrigindo sua explicação… costuma levar de 30 a 90 segundos.</div>`:""}${hist}`;
 const ta=$(".fyrt",app);if(ta){ta.addEventListener("input",()=>{const cur=Object.assign({},feyRev());if(!cur[id])return;cur[id]=Object.assign({},cur[id],{rasc:ta.value});feyRevPut(cur);const w=$(".fyrw",app);if(w)w.textContent=ta.value.trim().split(/\s+/).filter(Boolean).length+" palavras";});
  $(".fyrc",app).onclick=()=>{const cur=Object.assign({},feyRev());if(cur[id]){cur[id]=Object.assign({},cur[id],{rasc:ta.value});feyRevPut(cur);}feyRevCorrigir(id);};}
 if(fezHoje&&!pend){const h=$(".sec",app);if(h&&FEYREV_JUST===id){FEYREV_JUST=null;setTimeout(()=>h.scrollIntoView({behavior:"smooth",block:"start"}),60);}}}
let FEYREV_JUST=null;
// só uma questão: todas as correções dela, da mais recente para a mais antiga
function vFeyQ(id){vozParar();const m=/^(\d{4}-\d{2}-\d{2})_(\d+)$/.exec(id||"");const d=m?m[1]:"",i=m?+m[2]:-1;
 const o=feyDias()[d],r=feyRev()[id];const q=(o&&o.qs&&o.qs[i])||(r&&r.q);
 if(!q){app.innerHTML=`<div class="card empty">Questão não encontrada (o site guarda os últimos 90 dias). <a href="#feynman">Voltar ao Feynman</a></div>`;return;}
 const rb=BYKEY[q.k],a0=o&&o.av?o.av[i]:null,resp0=o&&o.resp?String(o.resp[i]||"").trim():"";const F=(r&&r.feitas)||[];
 const L=[];L.push({t:`Treino de ${fmt(d)} · primeira explicação`,resp:resp0,av:a0});
 feyScs(a0).forEach((x,j)=>L.push({t:`${j?(j+2)+"ª tentativa":"Segunda chance"} em ${fmt(x.d||d)}`,resp:x.resp,av:x}));
 F.forEach((f,j)=>L.push({t:`Revisão ${j+1} de ${FEY_OFF.length} em ${fmt(f.d)}`,resp:f.resp,av:f.av}));
 const notas=L.filter(x=>x.av).map(x=>x.av.nota).join(" → ");const nx=r?feyRevNext(r):null;const pend=nx&&nx.due<=today();
 const cards=L.slice().reverse().map((x,j)=>`<div class="card"><div class="mono muted">${esc(x.t)}${x.av?" · nota "+x.av.nota:""}${j===0?" · mais recente":""}</div><div class="fyresp" style="margin-top:8px"><span class="ltag">Seu texto</span>${x.resp?esc(x.resp).replace(/\n/g,"<br>"):`<span class="muted">Sem texto.</span>`}</div>${x.av?feyAvHTML(x.av,j===0,j===0?"Resposta modelo":""):`<p class="muted" style="margin:8px 0 0;font-size:14px">Não corrigida.</p>`}</div>`).join("");
 app.innerHTML=`<div class="lrow" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm ghost" href="#feynman">← Feynman</a>${pend?`<a class="btn sm acc" href="#feyrev-${esc(id)}">Responder agora</a>`:""}</div>
 <div class="card" style="margin-top:12px"><div class="mono muted">${esc(q.k)}${rb?" · "+esc(rb.mat):""} · pergunta de ${esc(fmt(d))}${notas?" · notas: "+esc(notas):""}${nx?(pend?" · revisão "+(nx.s+1)+" pendente":" · próxima revisão "+esc(fmt(nx.due))):r?" · 4 revisões feitas":""}</div>
  ${feyTagsHTML(q)}<p style="margin:6px 0 0;font-weight:650;font-size:17px">${esc(q.p)}</p></div>
 <section class="sec"><div class="head"><h3>Últimas correções desta questão</h3><span class="mono muted">${L.length} texto${L.length>1?"s":""}</span></div><div class="grid" style="gap:12px">${cards}</div></section>`;}
function vFeyDia(d){const o=feyDias()[d];const rev=feyRev();
 if(!o||!Array.isArray(o.qs)){app.innerHTML=`<div class="card empty">Treino não encontrado (o site guarda os últimos 90 dias). <a href="#feynman">Voltar</a></div>`;return;}
 const m=(()=>{const v=(o.av||[]).filter(Boolean).map(x=>x.nota);return v.length?(v.reduce((s,x)=>s+x,0)/v.length).toFixed(1):null;})();
 const tit=o.mats&&o.mats.length?o.mats.join(" | "):(o.ks||[]).map(k=>BYKEY[k]?k+" · "+BYKEY[k].sub.replace(/^[\d.]+[a-z]?\s*/,"").slice(0,50):k).join(" | ");
 app.innerHTML=`<div class="xp"><div class="lrow"><a class="btn sm ghost" href="#feynman">← Feynman</a></div>
 <div><span class="mono muted">Treino de ${esc(fmtL(d))}${m?" · média "+m:""}</span><h2 style="margin-top:6px">${esc(tit)}</h2></div>
 <div class="grid" style="gap:12px">${o.qs.map((q,i)=>{const a=(o.av||[])[i];const resp=((o.resp||[])[i]||"").trim();const r=rev[d+"_"+i];const nx=r?feyRevNext(r):null;
  return `<div class="card"><div class="mono muted">${i+1}/${o.qs.length} · ${esc(q.k)}${BYKEY[q.k]?" · "+esc(BYKEY[q.k].mat)+" · "+esc(BYKEY[q.k].sub.replace(/^[\d.]+[a-z]?\s*/,"").slice(0,60)):""}</div>
   ${feyTagsHTML(q)}<p style="margin:6px 0 8px;font-weight:650;font-size:16px">${esc(q.p)}</p>
   <div class="fyresp"><span class="ltag">Sua resposta</span>${resp?esc(resp).replace(/\n/g,"<br>"):`<span class="muted">Sem resposta.</span>`}</div>
   ${a?feyAvHTML(a)+feyDepoisHTML(q,a,d+"_"+i)+feyScLeitura(a):`<p class="muted" style="margin:8px 0 0;font-size:14px">Não corrigida.</p>`}
   ${r?`<div class="fyrst"><b>Revisões</b> ${r.feitas.map((f,j)=>`<details><summary>Revisão ${j+1} em ${esc(fmt(f.d))} · nota ${f.av.nota}</summary><div class="fyresp" style="margin-top:6px"><span class="ltag">Sua resposta</span>${esc(f.resp).replace(/\n/g,"<br>")}</div>${feyAvHTML(f.av)}</details>`).join("")}<p class="mono muted" style="margin:6px 0 0">${nx?`Revisão ${nx.s+1} de ${FEY_OFF.length} em ${esc(fmt(nx.due))}`:"As 4 revisões foram feitas."}</p></div>`:""}</div>`;}).join("")}</div></div>`;}
function feyPlanoHTML(mats){const P=feyPlano(mats,FEY_N,FEY_VAGAS);if(!P.slots.length)return "";
 const by={};P.slots.forEach(s=>(by[s.m]=by[s.m]||[]).push(s));
 const N0=Object.keys(P.dist).length?Math.floor(FEY_N/Object.keys(P.dist).length):0;
 return `<div class="fyplan"><div class="smhd" style="padding:0">Prévia: o que o site vai perguntar</div>${Object.keys(by).map(m=>`<div class="fypm"><b>${esc(m)} · ${by[m].length} pergunta${by[m].length>1?"s":""}${by[m].length>N0&&Object.keys(P.dist).length>1?` <span class="mono muted">(ganhou pergunta extra: está mais fraca)</span>`:""}</b>
  <ul>${by[m].map(s=>`<li><span class="fypk">${esc(s.k)} · ${esc((t=>t.length>72?t.slice(0,70).replace(/\s+\S*$/,"")+"…":t)(BYKEY[s.k].sub.replace(/^[\d.]+[a-z]?\s*/,"")))}</span>${feyTagsHTML({v:s.v,tag:s.tag,tipo:s.tipo})}</li>`).join("")}</ul></div>`).join("")}
  ${P.avisos.length?`<ul class="fyav">${P.avisos.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}</div>`;}
function vFey(){vozParar();const t=today(),o=feyDias()[t];const mats=FEY_MATS||(o&&o.mats)||feyMatsIni();
 const hist=Object.keys(feyDias()).sort().reverse().filter(d=>d!==t);const seq=feySeq();const D=dom();
 const media=a=>{const v=(a||[]).filter(Boolean).map(x=>x.nota);return v.length?(v.reduce((s,x)=>s+x,0)/v.length):null;};
 const busy=FEY_RUN?`<div class="card" style="margin-top:12px"><span class="spin"></span>${FEY_RUN==="gen"?"Criando as perguntas… costuma levar de 20 a 60 segundos.":"Corrigindo suas explicações… costuma levar de 30 a 90 segundos."} <button class="btn sm ghost" id="feyStop" style="margin-left:8px">Cancelar</button></div>`:"";
 const msg=FEY_MSG?`<p class="erro" style="margin:10px 0 0">${esc(FEY_MSG)}</p>`:"";
 let temas;
 if(o){temas=`<div class="card"><div class="head"><h3>Treino de hoje</h3><span class="mono muted">${o.vagas?"vagas: "+esc(o.vagas.map(v=>FEY_VL[v]).join(", ")):""}</span></div>
  <p style="margin:8px 0 0">${esc((o.mats||[...new Set((o.ks||[]).map(k=>BYKEY[k]&&BYKEY[k].mat).filter(Boolean))]).map(m=>o.dist&&o.dist[m]!=null?m+" ("+o.dist[m]+")":m).join(" · "))}</p>${o.avisos&&o.avisos.length?`<details class="fyavd"><summary class="mono muted">${o.avisos.length} observaç${o.avisos.length>1?"ões":"ão"} da escolha dos assuntos</summary><ul class="fyav">${o.avisos.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></details>`:""}${msg}</div>`;}
 else{const cnt=v=>mats.reduce((s,m)=>s+(feyCands(m)[v]||[]).length,0);
  temas=`<div class="card"><div class="head"><h3>Matérias do treino</h3><span class="mono muted">você escolhe a matéria; o site escolhe o assunto</span></div>
  <div class="kcs" style="margin-top:10px">${MATS.map(m=>{const n=feyFeitos(m).length;const x=D.M[m];const fy=x&&x.fey!=null?(Math.round(x.fey*10)/10)+"/10":"sem Feynman";
   return `<button class="kc fym" data-m="${esc(m)}" aria-pressed="${mats.includes(m)}" ${n?"":"disabled"} title="${n?n+" aula"+(n>1?"s":"")+" concluída"+(n>1?"s":""):"nenhuma aula concluída"}">${esc(m)} <span class="mono" style="font-weight:500;opacity:.8">· ${n?fy:"sem aula"}</span></button>`;}).join("")}</div>
  <div class="smhd" style="padding:14px 0 6px">Vagas</div>
  <div class="kcs">${["auto","refazer","falsa","nunca"].map(v=>`<button class="kc fyv" data-v="${v}" aria-pressed="${FEY_VAGAS.includes(v)}" title="${esc(FEY_VD[v])}">${FEY_VL[v]}${v==="auto"?"":` <span class="mono" style="font-weight:500;opacity:.8">· ${cnt(v)}</span>`}</button>`).join("")}</div>
  <p class="mono muted" style="margin:6px 0 0;font-size:11.5px">${esc(FEY_VAGAS.map(v=>FEY_VL[v]+": "+FEY_VD[v]).join(" · "))}. Se a vaga não tiver assunto, o site avisa e completa com a próxima.</p>
  <div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">
   <label class="mono muted">Perguntas <select class="sel" id="feyN">${[5,6,8,10,12].map(n=>`<option ${n===FEY_N?"selected":""}>${n}</option>`).join("")}</select></label>
   <button class="btn acc" id="feyGo" ${FEY_RUN||!mats.length?"disabled":""}>Gerar perguntas</button></div>
  ${mats.length?feyPlanoHTML(mats):`<p class="muted" style="margin:10px 0 0">Escolha pelo menos uma matéria.</p>`}${msg}</div>`;}
 let corpo="";
 if(o){const feitas=o.qs.filter((q,i)=>(o.av||[])[i]).length;const m=media(o.av);
  corpo=`<div class="head" style="margin-top:22px"><h3>Perguntas</h3><span class="mono muted">${feitas}/${o.qs.length} corrigidas${m!=null?" · média "+m.toFixed(1):""}</span></div>
  <div class="grid" style="gap:12px">${o.qs.map((q,i)=>{const a=(o.av||[])[i];const r=BYKEY[q.k];
   const nsc=feyScs(a).length;const sc=a&&a.nota<FEY_CORTE?feyScLeitura(a)+(!feyScPode(a)?"":`<div class="fysc"><b>${nsc?"Tentar de novo ("+(nsc+2)+"ª tentativa)":"Segunda chance"}</b><p class="muted" style="margin:0;font-size:14px">${nsc?"Leia a resposta certa acima e explique de novo, com suas palavras, o que ainda faltou.":"Explique de novo, em 2 ou 3 frases, só o que faltou."} Todas as notas ficam gravadas (até ${FEY_SC_MAX} tentativas extras).</p>
    <textarea class="ta fsr" id="fysc-${i}" data-i="${i}" rows="3" placeholder="Sem copiar a explicação modelo: diga com suas palavras o que faltou.">${esc((o.scr||[])[i]||"")}</textarea>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn sm acc fsc" data-i="${i}" ${FEYSC_RUN[i]?"disabled":""}>${FEYSC_RUN[i]?"Corrigindo…":nsc?"Corrigir nova tentativa":"Corrigir segunda chance"}</button>${vozBtn("#fysc-"+i)}</div></div>`):"";
   return `<div class="card"><div class="mono muted">${i+1}/${o.qs.length} · ${esc(q.k)}${r?" · "+esc(r.mat)+" · "+esc(r.sub.replace(/^[\d.]+[a-z]?\s*/,"").slice(0,60)):""}</div>
    ${feyTagsHTML(q)}<p style="margin:6px 0 4px;font-weight:650;font-size:16px">${esc(q.p)}</p>${q.dica?`<details><summary class="mono muted" style="cursor:pointer">dica</summary><p class="muted" style="margin:4px 0 0">${esc(q.dica)}</p></details>`:""}
    <textarea class="ta fr" id="fyr-${i}" data-i="${i}" rows="5" placeholder="Explique com suas palavras, como se fosse para um amigo. Use um exemplo." style="margin-top:10px">${esc((o.resp||[])[i]||"")}</textarea>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><button class="btn sm ${a?"ghost":"acc"} fav" data-i="${i}" ${FEY_RUN?"disabled":""}>${a?"Corrigir de novo":"Corrigir esta"}</button>${vozBtn("#fyr-"+i)}<span class="mono muted fcnt" data-i="${i}">${((o.resp||[])[i]||"").trim().split(/\s+/).filter(Boolean).length} palavras</span></div>
    ${a?feyAvHTML(a)+feyDepoisHTML(q,a,t+"_"+i):""}${sc}</div>`;}).join("")}</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn acc" id="feyAll" ${FEY_RUN?"disabled":""}>Corrigir todas as respondidas</button><button class="btn ghost" id="feyReset" ${FEY_RUN?"disabled":""}>Novo treino hoje</button></div>`;}
 const histH=hist.length?`<section class="sec"><h3 style="margin-bottom:10px">Treinos anteriores</h3><div class="card">${hist.map(d=>{const x=feyDias()[d];const m=media(x.av);const n=(x.av||[]).filter(Boolean).length;
  return `<a class="prow fyh" href="#fey-${esc(d)}"><span>${esc(fmtL(d))} <span class="mono muted">${esc((x.mats&&x.mats.length?x.mats:(x.ks||[])).join(", "))}</span></span><div class="bar2"><i style="width:${m!=null?m*10:0}%;background:${m!=null&&m>=7?"var(--ok)":m!=null&&m>=5?"var(--warn)":"var(--bad)"}"></i></div><span class="v">${m!=null?m.toFixed(1):"–"} · ${n}</span></a>`;}).join("")}</div><p class="mono muted" style="margin:8px 2px 0">Toque num treino para rever as perguntas, as suas respostas e as correções.</p></section>`:"";
 app.innerHTML=`<h2>Técnica de Feynman</h2>
 <p class="muted" style="margin:6px 0 14px;max-width:70ch">Todo dia, pelo menos 5 perguntas. Você escolhe as matérias e as vagas; o site escolhe os assuntos (os que você nunca fez e os de menor domínio) e divide as perguntas entre as matérias, com a sobra indo para a mais fraca. Responda como se explicasse para um amigo que não estuda para concursos. Nota abaixo de ${FEY_CORTE} ganha uma segunda chance na hora e volta em ${FEY_OFF.join(", ").replace(/, ([^,]*)$/," e $1")} dias. Para falar em vez de digitar, use o botão Ditar ou o microfone do teclado do celular.</p>
 <div class="kpis" style="margin:0 0 14px;grid-template-columns:repeat(auto-fit,minmax(130px,1fr))"><div class="kpi"><b>${o?o.qs.filter((q,i)=>(o.av||[])[i]).length+"/"+o.qs.length:"0/5"}</b><span>corrigidas hoje</span></div><div class="kpi"><b>${seq}</b><span>${seq===1?"dia seguido":"dias seguidos"} com 5 ou mais</span></div><div class="kpi"><b>${o&&media(o.av)!=null?media(o.av).toFixed(1):"–"}</b><span>nota média hoje</span></div></div>
 ${SAMPLE?"":`<div class="note noai" style="margin-bottom:12px">O Claude não está disponível nesta visualização. Abra o site no claude.ai e autorize o Claude para gerar e corrigir as perguntas.</div>`}
 ${feyRevHTML()}${temas}${busy}${corpo}${histH}`;
 feyRevBind();vozBind();
 $$(".fym",app).forEach(b=>b.onclick=()=>{const cur=(FEY_MATS||mats).slice();const m=b.dataset.m;const i=cur.indexOf(m);if(i>=0)cur.splice(i,1);else cur.push(m);FEY_MATS=cur;vFey();});
 $$(".fyv",app).forEach(b=>b.onclick=()=>{const v=b.dataset.v;let cur=FEY_VAGAS.filter(x=>x!=="auto");
  if(v==="auto")cur=["auto"];else{const i=cur.indexOf(v);if(i>=0)cur.splice(i,1);else cur.push(v);if(!cur.length)cur=["auto"];}FEY_VAGAS=cur;vFey();});
 const nn=$("#feyN");if(nn)nn.onchange=()=>{FEY_N=+nn.value||5;vFey();};
 const go=$("#feyGo");if(go)go.onclick=feyGerar;
 const st=$("#feyStop");if(st)st.onclick=()=>FEY_CTL&&FEY_CTL.abort();
 $$(".fr",app).forEach(ta=>ta.addEventListener("input",()=>{const i=+ta.dataset.i;const cur=Object.assign({},feyDias()[t]);const r=(cur.resp||[]).slice();r[i]=ta.value;for(let j=0;j<r.length;j++)if(r[j]==null)r[j]="";cur.resp=r;feyPut(t,cur);
  const c=$(`.fcnt[data-i="${i}"]`,app);if(c)c.textContent=ta.value.trim().split(/\s+/).filter(Boolean).length+" palavras";}));
 $$(".fsr",app).forEach(ta=>ta.addEventListener("input",()=>{const i=+ta.dataset.i;const cur=Object.assign({},feyDias()[t]);const r=(cur.scr||[]).slice();r[i]=ta.value;for(let j=0;j<r.length;j++)if(r[j]==null)r[j]="";cur.scr=r;feyPut(t,cur);}));
 $$(".fav",app).forEach(b=>b.onclick=()=>feyAvaliar([+b.dataset.i]));
 $$(".fsc",app).forEach(b=>b.onclick=()=>feyScCorrigir(+b.dataset.i));
 const all=$("#feyAll");if(all)all.onclick=()=>feyAvaliar(o.qs.map((q,i)=>i));
 const rs=$("#feyReset");if(rs)rs.onclick=()=>{askOk("Começar um novo treino hoje? As perguntas e respostas de hoje serão apagadas.","Começar novo").then(ok=>{if(ok){feyPut(t,null);FEY_MATS=null;vFey();}});};
}
const LEI_METODO="<div class=\"lmetb\"><ol>\n<li><b>Teste em vez de reler.</b> Tentar lembrar o texto fixa muito mais do que relê-lo (efeito de testagem, Roediger e Karpicke, 2006). Na revisão de técnicas de estudo de Dunlosky e colegas (2013), reler e grifar ficaram entre as de menor utilidade quando usadas sozinhas. Por isso, aqui o grifo vira lacuna: use o <b>Modo lacunas</b> e a fila de revisão.</li>\n<li><b>Espace as revisões.</b> O esquecimento é rápido nos primeiros dias (curva de Ebbinghaus). Revisões com intervalos crescentes fixam com menos tempo total (Cepeda e colegas, 2006). O botão \"Memorizar\" agenda o dispositivo em intervalos crescentes (veja a configuração).</li>\n<li><b>Grife pouco e com função.</b> No máximo um ou dois trechos por artigo: a palavra que a banca troca, o prazo, quem é competente, a exceção. As quatro cores têm significado fixo, e isso ajuda a lembrar pelo tipo de informação.</li>\n<li><b>Explique o porquê.</b> Perguntar \"por que essa regra existe?\" liga o texto ao que você já sabe (interrogação elaborativa). Escreva a resposta, com suas palavras, em \"Minha explicação\".</li>\n<li><b>Treine a troca da banca.</b> A banca cobra lei seca trocando deve por pode, prazos, competências, \"somente\" e exceções. Gere pegadinhas no próprio artigo e guarde em \"Contextos\" as que você errar.</li>\n<li><b>Fale em voz alta.</b> Ler e responder em voz alta melhora a lembrança em relação à leitura silenciosa (efeito de produção, MacLeod e colegas).</li>\n<li><b>Imagem e palavra juntas.</b> Prazos, graus e listas ficam melhores em tabela ou esquema (codificação dupla, Paivio). Anote o esquema como contexto do tipo \"Mnemônico\".</li>\n<li><b>Misture as normas.</b> Na fila, dispositivos de normas diferentes aparecem intercalados. Isso treina distinguir regras parecidas, que é exatamente o que a prova cobra (prática intercalada).</li>\n<li><b>Durma.</b> A memória se consolida durante o sono. Uma revisão curta de lacunas antes de dormir e outra na manhã seguinte rendem mais do que uma hora seguida.</li>\n</ol><p class=\"muted\" style=\"margin:6px 0 0;font-size:14px\">Rotina sugerida: 15 a 20 minutos por dia na fila de lacunas, mais a leitura ativa do normativo ligado ao assunto do dia, grifando e marcando \"Memorizar\" só no que é cobrável.</p></div>";
// ---------- Normativos: lei seca com grifos, contextos, explicação própria e memorização ----------
const LCORES=[["y","Importante"],["g","Conceito"],["r","Exceção / pegadinha"],["b","Prazo / número / competência"]];
const LCTX=["Pegadinha "+BANCA,"Jurisprudência","Exemplo prático","Conexão com outra norma","Doutrina / professor","Mnemônico"];
const LIV=CFG.normas.intervalos;
const LDATA={},LANO={},LLOAD={},LSAVE={};let LVIEW={id:null,from:0,filtro:"tudo",q:"",lac:false,open:null,lit:new Set(),dic:new Set()};
function leiAno(id){if(!S.leianot||typeof S.leianot!=="object")S.leianot={};const o=S.leianot[id]||(S.leianot[id]={});["g","ctx","ex"].forEach(k=>{if(!o[k]||typeof o[k]!=="object")o[k]={};});if(typeof o.geral!=="string")o.geral="";
 return o;}
const LFETCH={};
async function leiData(id){if(LDATA[id])return LDATA[id];const el=document.getElementById("nd-"+id);if(el){LDATA[id]=JSON.parse(el.textContent);return LDATA[id];}
 if(!LFETCH[id])LFETCH[id]=fetch("normas/"+encodeURIComponent(id)+".json").then(r=>{if(!r.ok)throw new Error("arquivo");return r.json();}).then(d=>{LDATA[id]=d;return d;}).catch(e=>{delete LFETCH[id];throw e;});
 return LFETCH[id];}
const leiTO=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),ms))]);
async function leiAnoLoad(id){return leiAno(id);}
function leiSave(id){const o=leiAno(id);o.t=Date.now();save("leianot");}
async function leiSaveNow(id,st){const o=leiAno(id);o.t=Date.now();cacheLocal();clearTimeout(timers.leianot);if(st)st.textContent="salvando…";
 const h=new Date().toTimeString().slice(0,5);
 if(!DB){if(st)st.textContent="salvo neste aparelho às "+h;toast("Explicação salva neste aparelho.");return;}
 try{await DB.doc("estado/leianot").set(JSON.parse(JSON.stringify(S.leianot)));if(st)st.textContent="✓ salvo na nuvem às "+h;toast("Explicação salva.");}
 catch(e){if(st)st.textContent="não consegui salvar na nuvem; tente de novo";toast("Não consegui salvar. Tente de novo.");}}
const leiMem=()=>(S.leimem&&typeof S.leimem==="object")?S.leimem:{};
function leiMemSet(id,i,v){const m=JSON.parse(JSON.stringify(leiMem()));m[id]=m[id]||{};if(v)m[id][i]=v;else delete m[id][i];if(!Object.keys(m[id]).length)delete m[id];S.leimem=m;save("leimem");updateBadge();}
function leiDue(){const t=today(),out=[];const m=leiMem();Object.keys(m).forEach(id=>Object.keys(m[id]).forEach(i=>{const s=m[id][i];if(s&&s.due<=t)out.push({id,i:+i,s});}));return out.sort((a,b)=>a.s.due<b.s.due?-1:1);}
// grifos: lista de [ini,fim,cor] por bloco
function leiHlv(t){t=String(t||"").trim();return /^(PARTE|LIVRO)\b/i.test(t)?0:/^T[ÍI]TULO\b/i.test(t)?1:/^CAP[ÍI]TULO\b/i.test(t)?2:/^SUBSE[ÇC][ÃA]O\b/i.test(t)?4:/^SE[ÇC][ÃA]O\b/i.test(t)?3:2;}
function leiMarks(txt,sp,lac,st){if((!sp||!sp.length)&&(!st||!st.length))return lac?leiAuto(txt):esc(txt);sp=sp||[];st=st||[];
 const pts=new Set([0,txt.length]);sp.concat(st).forEach(([a,b])=>{pts.add(Math.max(0,a));pts.add(Math.min(txt.length,b));});const P=[...pts].sort((a,b)=>a-b);let h="";
 for(let k=0;k<P.length-1;k++){const a=P[k],b=P[k+1];if(a>=b)continue;const seg=txt.slice(a,b);const c=sp.filter(s=>s[0]<=a&&s[1]>=b).map(s=>s[2]).pop();const sk=st.some(s=>s[0]<=a&&s[1]>=b);
  let x=c?(lac&&!sk?`<button class="lgap" type="button" data-w="${esc(seg)}">${"_".repeat(Math.min(18,Math.max(4,seg.length/2|0)))}</button>`:`<mark class="lm-${c}">${esc(seg)}</mark>`):(lac&&!sk?leiAuto(seg):esc(seg));
  h+=sk?`<s class="lst">${x}</s>`:x;}
 return h;}
const LAUTO=/(\b\d+(?:[.,]\d+)*\s*(?:%|dias?|anos?|meses|horas?|úteis|salários?)?|\b(?:não|vedad[oa]s?|proibid[oa]s?|poderá|poderão|deverá|deverão|pode|deve|devem|somente|apenas|exclusiv\w*|privativ\w*|salvo|exceto|ressalvad\w*|independentemente|obrigatóri\w*|facultativ\w*|sempre|nunca|vinte e cinco|quinze|cinco|dez|trinta|sessenta|noventa)\b)/gi;
function leiAuto(txt){let h="",last=0;txt.replace(LAUTO,(m,_g,off)=>{h+=esc(txt.slice(last,off))+`<button class="lgap" type="button" data-w="${esc(m)}">${"_".repeat(Math.max(4,Math.min(14,m.length)))}</button>`;last=off+m.length;return m;});return h+esc(txt.slice(last));}
function leiOffset(root,node,off){let n=0;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(w.nextNode()){if(w.currentNode===node)return n+off;n+=w.currentNode.nodeValue.length;}return n;}
function leiAddMark(id,i,a,b,c){const o=leiAno(id);let sp=(o.g[i]||[]).filter(s=>s[1]<=a||s[0]>=b).concat(c?[[a,b,c]]:[]);
 const cut=(o.g[i]||[]).filter(s=>!(s[1]<=a||s[0]>=b));cut.forEach(s=>{if(s[0]<a)sp.push([s[0],a,s[2]]);if(s[1]>b)sp.push([b,s[1],s[2]]);});
 sp=sp.filter(s=>s[1]>s[0]).sort((x,y)=>x[0]-y[0]);if(sp.length)o.g[i]=sp;else delete o.g[i];leiSave(id);}
function leiCounts(id){const o=(S.leianot||{})[id];const m=(leiMem()[id])||{};const t=today();
 return {g:o?Object.keys(o.g).length:0,n:o?Object.keys(o.ctx).filter(k=>(o.ctx[k]||[]).length).length+Object.keys(o.ex).filter(k=>o.ex[k]).length:0,m:Object.keys(m).length,d:Object.values(m).filter(s=>s.due<=t).length};}

// lista de pastas
function vNormas(){const due=leiDue();const grupos=[...new Set(LEI_IDX.map(x=>x.g))];
 app.innerHTML=`<div class="head"><h2>Normativos</h2><span class="mono muted">${LEI_IDX.length?LEI_IDX.length+" pastas · lei seca do edital · ":""}leis citadas nas questões</span></div>
 ${eaNormasHTML()}
 ${LEI_IDX.length?`<div class="grid g2" style="margin-top:12px"><div class="card fila"><div><b style="font-size:17px">${due.length?`${due.length} dispositivo${due.length>1?"s":""} para revisar hoje`:"Nenhum dispositivo para revisar hoje"}</b><div class="muted" style="font-size:14px">Marque "Memorizar" num artigo e ele volta em ${LIV.join(", ").replace(/, ([^,]*)$/," e $1")} dias, em forma de lacuna.</div></div><a class="btn ${due.length?"acc":"ghost"}" href="#lei-revisar">${due.length?"Revisar agora":"Ver a fila"}</a></div>
 <details class="card lmet"><summary><b>Como memorizar lei seca</b> <span class="muted">· o método por trás desta aba</span></summary>${LEI_METODO}</details></div>`:""}
 ${grupos.map(g=>`<section class="sec"><h3 style="margin-bottom:10px">${esc(g)}</h3><div class="lgrid">${LEI_IDX.filter(x=>x.g===g).map(x=>{const c=leiCounts(x.id);
  return `<a class="lpasta" href="#lei-${x.id}"><span class="lfold" aria-hidden="true"></span><b>${esc(x.sig)}</b><span class="muted">${esc(x.tit)}</span>
   <span class="mono muted lst">${x.n} blocos${c.g?` · ${c.g} grifados`:""}${c.n?` · ${c.n} anotados`:""}${c.m?` · ${c.m} memorizando`:""}${c.d?` · <b style="color:var(--stamp)">${c.d} hoje</b>`:""}</span></a>`;}).join("")}</div></section>`).join("")}`;
}

// pasta de um normativo
async function vLei(id){const meta=LEI_IDX.find(x=>x.id===id);if(!meta){app.innerHTML=`<div class="card empty">Normativo não encontrado. <a href="#normativos">Voltar</a></div>`;return;}
 if(LVIEW.id!==id)LVIEW={id,from:0,filtro:"tudo",q:"",lac:false,open:null,lit:new Set(),dic:new Set(),fech:new Set()};
 if(!LDATA[id])app.innerHTML=`<div class="card"><span class="spin"></span>Abrindo ${esc(meta.sig)}…</div>`;
 let d;try{[d]=await Promise.all([leiData(id),leiAnoLoad(id)]);}catch(e){app.innerHTML=`<div class="card empty">Não consegui abrir o texto deste normativo. Recarregue a página.</div>`;return;}
 if(CUR!=="lei-"+id)return;leiRender();}
function leiRender(){const id=LVIEW.id,meta=LEI_IDX.find(x=>x.id===id),d=LDATA[id],o=leiAno(id),m=leiMem()[id]||{};const B=d.b;
 const q=LVIEW.q.trim().toLowerCase();
 let idx=B.map((b,i)=>i);
 if(LVIEW.filtro==="grif")idx=idx.filter(i=>o.g[i]);else if(LVIEW.filtro==="anot")idx=idx.filter(i=>(o.ctx[i]||[]).length||o.ex[i]);else if(LVIEW.filtro==="mem")idx=idx.filter(i=>m[i]);else if(LVIEW.filtro==="dicas")idx=idx.filter(i=>(o.ctx[i]||[]).length);
 if(q)idx=idx.filter(i=>B[i][1].toLowerCase().includes(q));
 if(!LVIEW.fech)LVIEW.fech=new Set();const CAP=[],ANC=[],CNT={},HL={};{let st=[];B.forEach((b,i)=>{if(b[0]==="h"){const l=leiHlv(b[1]);st=st.filter(x=>x[1]<l);ANC[i]=st.map(x=>x[0]);st.push([i,l]);HL[i]=l;}else ANC[i]=st.map(x=>x[0]);ANC[i].forEach(j=>CNT[j]=(CNT[j]||0)+1);CAP[i]=st.length?st[st.length-1][0]:-1;});}LVIEW.cap=CAP;LVIEW.anc=ANC;LVIEW.cnt=CNT;LVIEW.hl=HL;const temCap=B.some(b=>b[0]==="h");
 if(LVIEW.filtro==="tudo"&&!q&&LVIEW.fech.size)idx=idx.filter(i=>!ANC[i].some(c=>LVIEW.fech.has(c)));
 const PG=150;if(LVIEW.goto!=null){const g=LVIEW.goto;LVIEW.goto=null;LVIEW.from=Math.max(0,idx.indexOf(g));LVIEW.jump=g;}const from=Math.min(LVIEW.from,Math.max(0,idx.length-1));const show=idx.slice(from,from+PG);
 const heads=[];{const vis=new Set();B.forEach((b,i)=>{if(b[0][0]==="h")heads.push([[b[0],(b[0]==="h2"?"\u00a0\u00a0↳ ":"")+b[1]],i]);else{const q=b[2]&&b[2].q;const m=b[2]&&(b[2].lv===0||q)&&b[1].match(/^“?Art\. ([0-9]+[ºo°]?(?:-[A-Z])?)/);const key=(q?"q":"")+(m?m[1]:"");if(m&&!vis.has(key)){vis.add(key);heads.push([["a",(q?"\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0↳ “Art. "+m[1]+"”":"\u00a0\u00a0\u00a0\u00a0Art. "+m[1])],i]);}}});}
 app.innerHTML=`<div class="lei">
 <div class="lhead"><a class="btn sm ghost" href="#normativos">← Normativos</a><div style="min-width:0"><span class="mono muted">${esc(meta.g)}</span><h2 style="margin-top:4px">${esc(meta.sig)}</h2><p class="muted" style="margin:2px 0 0">${esc(meta.tit)}</p></div></div>
 <div class="card ltools">
  <div class="lrow"><input class="aiin" id="lq" type="search" placeholder="Buscar no texto: prazo, sigilo, art. 7…" value="${esc(LVIEW.q)}">${heads.length?`<select class="sel" id="lsum"><option value="">Sumário…</option>${heads.map(([b,i])=>`<option value="${i}">${esc(b[1].slice(0,80))}</option>`).join("")}</select>`:""}</div>
  <div class="lrow"><div class="filters">${[["tudo","Tudo"],["grif","Grifados"],["anot","Com anotações"],["mem","Memorizar"],["dicas","Dicas"]].map(([k,l])=>`<button data-f="${k}" class="${LVIEW.filtro===k?"on":""}">${l}</button>`).join("")}</div>
   ${temCap?`<button class="tbtn2" id="lcapall">${B.some((b,i)=>b[0]==="h"&&!LVIEW.fech.has(i))?"Recolher tudo":"Abrir tudo"}</button>`:""}<button class="tbtn2" id="llac" aria-pressed="${LVIEW.lac}">Modo lacunas</button></div>
  <div class="legend" style="margin:0">${LCORES.map(([c,l])=>`<span><i class="lsw lm-${c}"></i>${l}</span>`).join("")}<span>Selecione um trecho para grifar.</span></div>
 </div>
 <details class="card" ${o.geral?"":""}><summary style="cursor:pointer;font-weight:700">Minha explicação geral deste normativo</summary><textarea class="ta" id="lger" rows="5" style="margin-top:10px" placeholder="Para que serve, a quem se aplica, a estrutura, o que mais cai…">${esc(o.geral||"")}</textarea><div class="lrow" style="margin-top:6px"><button class="btn sm acc" id="lgersv">Salvar explicação</button><span class="mono muted lsv" id="lgerst"></span></div></details>
 <p class="mono muted" style="margin:12px 2px">${idx.length===B.length?`${B.length} blocos`:`${idx.length} de ${B.length} blocos`}${idx.length>PG?` · mostrando ${from+1}–${Math.min(from+PG,idx.length)}`:""}</p>
 <div class="ltext${LVIEW.lac?" lac":""}" id="ltext">${show.map(i=>leiBloco(id,i)).join("")||`<div class="card empty">Nada encontrado com esse filtro.</div>`}</div>
 ${idx.length>PG?`<div class="lrow" style="justify-content:center;margin-top:12px">${from>0?`<button class="btn ghost" id="lprev">← Anteriores</button>`:""}${from+PG<idx.length?`<button class="btn ghost" id="lnext">Próximos →</button>`:""}</div>`:""}
 </div><div class="lbar" id="lbar" hidden>${LCORES.map(([c,l])=>`<button class="lm-${c}" data-c="${c}" title="${l}" aria-label="Grifar: ${l}"></button>`).join("")}<button data-c="" class="lclr">Apagar grifo</button></div>`;
 const tx=$("#ltext");
 $("#lq").addEventListener("input",e=>{LVIEW.q=e.target.value;LVIEW.from=0;clearTimeout(LVIEW._t);LVIEW._t=setTimeout(()=>{leiRender();const el=$("#lq");el.focus();el.setSelectionRange(el.value.length,el.value.length);},350);});
 const sm=$("#lsum");if(sm)sm.onchange=()=>{const i=+sm.value;if(isNaN(i)||sm.value==="")return;LVIEW.filtro="tudo";LVIEW.q="";if(LVIEW.anc&&LVIEW.anc[i])LVIEW.anc[i].forEach(c=>LVIEW.fech.delete(c));if(LVIEW.cap&&LVIEW.cap[i]>=0)LVIEW.fech.delete(LVIEW.cap[i]);LVIEW.goto=i;leiRender();scrollTo(0,0);};
 $$(".ltools [data-f]").forEach(b=>b.onclick=()=>{LVIEW.filtro=b.dataset.f;LVIEW.from=0;leiRender();});
 $("#llac").onclick=()=>{LVIEW.lac=!LVIEW.lac;leiRender();};
 const ca=$("#lcapall");if(ca)ca.onclick=()=>{const abertos=B.map((b,i)=>b[0]==="h"?i:-1).filter(i=>i>=0&&!LVIEW.fech.has(i));if(abertos.length)abertos.forEach(i=>LVIEW.fech.add(i));else LVIEW.fech.clear();LVIEW.from=0;leiRender();};
 $("#lger").addEventListener("input",e=>{o.geral=e.target.value;leiSave(id);$("#lgerst").textContent="alterações ainda não salvas";});
 $("#lgersv").onclick=()=>{o.geral=$("#lger").value;leiSaveNow(id,$("#lgerst"));};
 const pv=$("#lprev");if(pv)pv.onclick=()=>{LVIEW.from=Math.max(0,from-PG);leiRender();scrollTo(0,0);};
 const nx=$("#lnext");if(nx)nx.onclick=()=>{LVIEW.from=from+PG;leiRender();scrollTo(0,0);};
 tx.addEventListener("click",e=>{const hc=e.target.closest(".lcap");if(hc&&!e.target.closest(".lact")){const ci=+hc.dataset.i;if(LVIEW.fech.has(ci))LVIEW.fech.delete(ci);else LVIEW.fech.add(ci);const y=hc.getBoundingClientRect().top;LVIEW.jump=null;leiRender();const el=$(`#ltext .lb[data-i="${ci}"]`);if(el)scrollBy(0,el.getBoundingClientRect().top-y);return;}
  const g=e.target.closest(".lgap");if(g){g.outerHTML=`<span class="lrev">${esc(g.dataset.w)}</span>`;return;}
  const b=e.target.closest("[data-a]");if(!b)return;const i=+b.closest(".lb").dataset.i;const a=b.dataset.a;
  if(a==="open"){const prev=LVIEW.open;LVIEW.open=prev===i?null:i;if(prev!=null&&prev!==i)leiReb(prev);leiReb(i);}
  else if(a==="mem"){const cur=(leiMem()[id]||{})[i];leiMemSet(id,i,cur?null:{box:0,due:addD(today(),1),n:0,ok:0});leiReb(i);toast(cur?"Saiu da fila de memorização.":"Entrou na fila: volta amanhã em forma de lacuna.");}
  else if(a==="addctx"){const box=b.closest(".lpan");const tp=$("select",box).value,x=$("textarea.lctxin",box).value.trim();if(!x)return;o.ctx[i]=(o.ctx[i]||[]).concat([{t:tp,x,em:today()}]);leiSave(id);leiReb(i);}
  else if(a==="delctx"){const k=+b.dataset.k;askOk("Apagar este contexto?","Apagar").then(ok=>{if(!ok)return;o.ctx[i].splice(k,1);if(!o.ctx[i].length)delete o.ctx[i];leiSave(id);leiReb(i);});}
  else if(a==="lit"||a==="dic"){const S2=LVIEW[a];if(S2.has(i))S2.delete(i);else S2.add(i);leiReb(i);}
  else if(a==="saveex"){const lb=b.closest(".lb");const v=$(".lexin",lb).value;if(v.trim())o.ex[i]=v;else delete o.ex[i];leiSaveNow(id,$(".lsv",lb));}
  else if(a==="ai-peg"||a==="ai-exp")leiIA(id,i,a);});
 tx.addEventListener("input",e=>{const t=e.target;if(t.classList.contains("lexin")){const i=+t.closest(".lb").dataset.i;if(t.value.trim())o.ex[i]=t.value;else delete o.ex[i];leiSave(id);const st=$(".lsv",t.closest(".lb"));if(st)st.textContent="alterações ainda não salvas";}});
 leiSel(tx);
 if(LVIEW.jump!=null){const j=LVIEW.jump;LVIEW.jump=null;const el=$(`#ltext .lb[data-i="${j}"]`);if(el){el.classList.add("gflash");setTimeout(()=>el.scrollIntoView({block:"center"}),80);}}}
function leiBloco(id,i){const d=LDATA[id],o=leiAno(id),[k,txt,bm]=d.b[i];const M=bm||{},hd=k[0]==="h";const mm=(leiMem()[id]||{})[i];const ctx=o.ctx[i]||[];const nc=ctx.length+(o.ex[i]?1:0);const op=LVIEW.open===i;
 const av=LVIEW.filtro==="anot"&&!hd,dv=LVIEW.filtro==="dicas"&&!hd;const lit=LVIEW.lit.has(i),dic=LVIEW.dic.has(i);
 let lh=leiMarks(txt,o.g[i],LVIEW.lac&&!hd,M.s);if(k==="h"){const fe=LVIEW.fech&&LVIEW.fech.has(i);const n=(LVIEW.cnt||{})[i]||0;lh=`<span class="lcapv${fe?"":" on"}" aria-hidden="true">▾</span>${lh}${fe&&n>0?` <span class="lcapn">${n} blocos</span>`:""}`;}if(M.lv===0||M.q)lh=lh.replace(/^((?:<[^>]+>)*“?)(Art\. [0-9]+[ºo°]?(?:-[A-Z])?\.?)/,'$1<b class="lartn">$2</b>');
 const lt=`<div class="lt">${lh}</div>`;
 const listaD=`${ctx.length?`<ul class="lctx" style="margin:0">${ctx.map(c=>`<li><span class="ltag">${esc(c.t)}</span> ${esc(c.x).replace(/\n/g,"<br>")}</li>`).join("")}</ul>`:""}`;
 const corpo=dv?`${listaD}${lit?`<div class="llit"><span class="ltag">Literalidade</span>${lt}</div>`:""}`:av?`<div class="lexv">${o.ex[i]?esc(o.ex[i]).replace(/\n/g,"<br>"):`<span class="muted">Sem explicação ainda. Toque em "Anotar" para escrever a sua.</span>`}</div>${lit?`<div class="llit"><span class="ltag">Literalidade</span>${lt}</div>`:""}`:lt;
 const dicas=av&&dic?`<div class="ldic"><b>Dicas</b>${ctx.length?`<ul class="lctx">${ctx.map(c=>`<li><span class="ltag">${esc(c.t)}</span> ${esc(c.x).replace(/\n/g,"<br>")}</li>`).join("")}</ul>`:`<p class="muted" style="margin:4px 0 0;font-size:14px">Nenhuma dica incluída neste dispositivo.</p>`}</div>`:"";
 return `<div class="lb ${hd?"lh":""}${k==="h"?" lcap lhl"+((LVIEW.hl||{})[i]||2):""}${k==="h2"?" lh2":""}${M.lv!=null?" lv"+M.lv:""}${M.x?" lx":""}${M.s&&M.s.length?" lsk":""}${op?" lopen":""}${av?" lav":""}" data-i="${i}">${corpo}
 ${hd?"":`<div class="lact"><button data-a="open" class="lchip${nc?" on":""}">${op?"Fechar":"Anotar"}${nc?` · ${nc}`:""}</button><button data-a="mem" class="lchip${mm?" mem":""}">${mm?"Memorizando":"Memorizar"}</button>${dv?`<button data-a="lit" class="lchip${lit?" on":""}" aria-pressed="${lit}">Literalidade</button>`:""}${av?`<button data-a="lit" class="lchip${lit?" on":""}" aria-pressed="${lit}">Literalidade</button><button data-a="dic" class="lchip${dic?" on":""}" aria-pressed="${dic}">Dicas${ctx.length?` · ${ctx.length}`:""}</button>`:""}</div>`}
 ${dicas}${op?leiPainel(id,i):""}</div>`;}
function leiPainel(id,i){const o=leiAno(id);const L=o.ctx[i]||[];
 return `<div class="lpan"><div><b>Contextos</b>${L.length?`<ul class="lctx">${L.map((c,k)=>`<li><span class="ltag">${esc(c.t)}</span> ${esc(c.x).replace(/\n/g,"<br>")} <button class="more" data-a="delctx" data-k="${k}" aria-label="Apagar">apagar</button></li>`).join("")}</ul>`:`<p class="muted" style="margin:4px 0 0;font-size:14px">Jurisprudência, pegadinha da banca, exemplo, conexão com outra norma.</p>`}</div>
 <div class="lrow"><select class="sel">${LCTX.map(t=>`<option>${t}</option>`).join("")}</select><textarea class="ta lctxin" rows="2" placeholder="Escreva o contexto…" style="min-height:44px;flex:1;min-width:200px"></textarea><button class="btn sm acc" data-a="addctx">Adicionar</button></div>
 <div><b>Minha explicação</b><textarea class="ta lexin" rows="3" placeholder="Com suas palavras, como se explicasse para um amigo.">${esc(o.ex[i]||"")}</textarea><div class="lrow" style="margin-top:6px"><button class="btn sm acc" data-a="saveex">Salvar explicação</button><span class="mono muted lsv"></span></div></div>
 <div class="lrow ai"><button class="btn sm ghost" data-a="ai-exp">Claude: explicar simples</button><button class="btn sm ghost" data-a="ai-peg">Claude: criar pegadinhas ${BANCA}</button><span class="mono muted lai"></span></div></div>`;}
function leiReb(i){const el=$(`#ltext .lb[data-i="${i}"]`);if(el)el.outerHTML=leiBloco(LVIEW.id,i);}
function leiSel(tx){const bar=$("#lbar");let cur=null;
 const upd=()=>{const s=getSelection();if(!s||s.isCollapsed||!s.rangeCount){bar.hidden=true;cur=null;return;}
  const r=s.getRangeAt(0);const lt=r.commonAncestorContainer.nodeType===1?r.commonAncestorContainer.closest&&r.commonAncestorContainer.closest(".lt"):r.commonAncestorContainer.parentElement.closest(".lt");
  if(!lt||!tx.contains(lt)||LVIEW.lac){bar.hidden=true;cur=null;return;}
  const a=leiOffset(lt,r.startContainer,r.startOffset),b=leiOffset(lt,r.endContainer,r.endOffset);if(b-a<1){bar.hidden=true;return;}
  cur={i:+lt.closest(".lb").dataset.i,a:Math.min(a,b),b:Math.max(a,b)};bar.hidden=false;};
 document.onselectionchange=()=>{if(!document.contains(tx)){document.onselectionchange=null;return;}clearTimeout(bar._t);bar._t=setTimeout(upd,120);};
 bar.addEventListener("mousedown",e=>e.preventDefault());
 bar.onclick=e=>{const b=e.target.closest("[data-c]");if(!b||!cur)return;leiAddMark(LVIEW.id,cur.i,cur.a,cur.b,b.dataset.c);getSelection().removeAllRanges();bar.hidden=true;leiReb(cur.i);cur=null;};}
async function leiIA(id,i,a){const el=$(`#ltext .lb[data-i="${i}"] .lai`);if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const meta=LEI_IDX.find(x=>x.id===id),txt=LDATA[id].b[i][1];if(el)el.innerHTML=`<span class="spin"></span>pensando…`;
 const pr=a==="ai-peg"?`${PROF}\n\nDispositivo de ${meta.sig} (texto literal):\n"""${txt}"""\n\nCrie 3 itens no estilo ${BANCA} (certo/errado) sobre ESTE dispositivo, usando as trocas que a banca mais faz em lei seca (deve/pode, prazo, competência, "somente", exceção virando regra, sujeito trocado). Pelo menos 2 devem ser ERRADOS. Para cada um: "s" (o item), "a" (true se certo), "m" (em 1 frase, onde está a troca). Responda só com JSON: {"itens":[{"s":"...","a":false,"m":"..."}]}`
  :`${PROF}\n\nDispositivo de ${meta.sig} (texto literal):\n"""${txt}"""\n\nExplique este dispositivo como para um amigo que não estuda Direito: o que ele diz, por que existe e um exemplo concreto do serviço público. Depois diga a palavra ou o detalhe que a banca mais costuma trocar nele. No máximo 6 frases, sem markdown. Responda só com JSON: {"exp":"...","detalhe":"..."}`;
 try{const r=await SAMPLE.json(pr,Object.assign({cache:false},AIOPT));const o=leiAno(id);let add=[];
  if(a==="ai-peg")add=((r&&r.itens)||[]).filter(x=>x&&x.s).slice(0,3).map(x=>({t:"Pegadinha "+BANCA,x:`${x.a?"CERTO":"ERRADO"} – ${String(x.s).slice(0,500)}\n${String(x.m||"").slice(0,300)}`,em:today(),ia:1}));
  else if(r&&r.exp)add=[{t:"Explicação do Claude",x:String(r.exp).slice(0,1200)+(r.detalhe?`\nDetalhe que a banca troca: ${String(r.detalhe).slice(0,300)}`:""),em:today(),ia:1}];
  if(!add.length)throw {code:"invalid_json"};o.ctx[i]=(o.ctx[i]||[]).concat(add);leiSave(id);LVIEW.open=i;if(CUR==="lei-"+id)leiReb(i);}
 catch(e){if(el)el.textContent=aiErr(e)||"";}}

// revisão espaçada dos dispositivos marcados
let LREV=null;
async function vLeiRev(){const due=leiDue();
 if(!LREV||LREV.done){LREV={list:due.slice(0,40),k:0,show:false,res:[]};}
 if(!LREV.list.length){app.innerHTML=`<div class="lhead"><a class="btn sm ghost" href="#normativos">← Normativos</a></div><div class="card empty" style="margin-top:12px">Nada para revisar hoje. Abra um normativo e toque em "Memorizar" nos artigos que mais caem.</div>`;LREV=null;return;}
 if(LREV.k>=LREV.list.length){const ok=LREV.res.filter(x=>x>0).length;app.innerHTML=`<div class="lhead"><a class="btn sm ghost" href="#normativos">← Normativos</a></div><div class="card" style="margin-top:12px"><h3>Revisão concluída</h3><p>${ok} de ${LREV.res.length} lembrados. Os que você errou voltam amanhã.</p><a class="btn acc" href="#normativos">Voltar aos normativos</a></div>`;LREV.done=true;return;}
 const it=LREV.list[LREV.k];const meta=LEI_IDX.find(x=>x.id===it.id);
 app.innerHTML=`<div class="card"><span class="spin"></span>Carregando…</div>`;
 try{await Promise.all([leiData(it.id),leiAnoLoad(it.id)]);}catch(e){app.innerHTML=`<div class="card empty">Não consegui abrir o texto.</div>`;return;}
 if(CUR!=="lei-revisar")return;
 const txt=LDATA[it.id].b[it.i][1],o=leiAno(it.id);const ctx=(o.ctx[it.i]||[]);
 app.innerHTML=`<div class="lhead"><a class="btn sm ghost" href="#normativos">← Normativos</a><span class="mono muted">${LREV.k+1}/${LREV.list.length} · caixa ${it.s.box+1}</span></div>
 <div class="fcx" style="margin-top:12px"><div class="fcard"><span class="tp">${esc(meta.sig)} · bloco ${it.i+1}</span>
  <div class="st ltext lac" style="font-family:var(--f-law)">${LREV.show?leiMarks(txt,o.g[it.i],false):leiMarks(txt,o.g[it.i],true)}</div>
  ${LREV.show?`${o.ex[it.i]?`<div class="note"><b>Sua explicação:</b> ${esc(o.ex[it.i])}</div>`:""}${ctx.length?`<ul class="lctx">${ctx.slice(0,4).map(c=>`<li><span class="ltag">${esc(c.t)}</span> ${esc(c.x).replace(/\n/g,"<br>")}</li>`).join("")}</ul>`:""}
   <div class="fans"><button class="E" data-r="0">Errei</button><button class="B" data-r="1">Lembrei com esforço</button><button class="C" data-r="2">Lembrei fácil</button></div>`
  :`<p class="muted" style="margin:0;font-size:14px">Tente dizer em voz alta o que falta em cada lacuna (os seus grifos, ou números, prazos e palavras-chave). Depois confira.</p><button class="btn acc" id="lshow">Mostrar o texto</button>`}
 </div></div>`;
 const sb=$("#lshow");if(sb)sb.onclick=()=>{LREV.show=true;vLeiRev();};
 $$(".fans [data-r]").forEach(b=>b.onclick=()=>{const r=+b.dataset.r;const s=Object.assign({},it.s);s.n=(s.n||0)+1;
  if(r===0){s.box=0;s.due=addD(today(),1);}else{s.ok=(s.ok||0)+1;s.box=Math.min(LIV.length-1,s.box+(r===2?1:0)+(r===1&&s.box===0?1:0));s.due=addD(today(),r===1?Math.max(1,Math.round(LIV[s.box]/2)):LIV[s.box]);}
  s.last=today();leiMemSet(it.id,it.i,s);LREV.res.push(r);LREV.k++;LREV.show=false;vLeiRev();});
 $$(".lgap",app).forEach(g=>g.onclick=()=>{g.outerHTML=`<span class="lrev">${esc(g.dataset.w)}</span>`;});}

// ---------- Simulados (formato da prova vem de CFG.provas; os dias são os blocos "Simulado" do cronograma) ----------
// SIM_DIAS(): [data, nº da discursiva do mesmo dia ou null]
const SIM_DIAS=()=>{const ds=[...new Set(ROWS.filter(r=>r.t==="Simulado").map(r=>r.d))].sort();return ds.map(d=>{const x=ROWS.find(r=>r.d===d&&r.dn);return [d,x?x.dn:null];});};
// distribuição dos itens por matéria: CFG.simulados.distribuicao ou, se vazia, proporcional ao número de assuntos de cada matéria no cronograma
const SIM_DIST=(()=>{if(MULTI){const D={};CFG.provas.forEach(p=>{if(p.simulado)D[p.id]=p.simulado.partes.flatMap(x=>x.materias.map(m=>[m.m,m.n]));});return D;}
 if(CFG.simulados&&CFG.simulados.distribuicao)return CFG.simulados.distribuicao;const D={};
 CFG.provas.forEach(p=>{const ms={};ROWS.filter(r=>r.pc===p.id&&r.k&&r.mat).forEach(r=>{ms[r.mat]=(ms[r.mat]||0)+1;});const tot=Object.values(ms).reduce((a,b)=>a+b,0);if(!tot)return;
  const L=Object.keys(ms).map(m=>{const x=p.itens*ms[m]/tot;return [m,Math.floor(x),x-Math.floor(x)];});let falta=p.itens-L.reduce((a,x)=>a+x[1],0);
  L.slice().sort((a,b)=>b[2]-a[2]).forEach(x=>{if(falta>0){x[1]++;falta--;}});D[p.id]=L.filter(x=>x[1]>0).map(x=>[x[0],x[1]]);});return D;})();
const SIM_PESO=Object.assign({},...CFG.provas.map(p=>({[p.id]:p.peso})));
// regra C/E: item vale o peso se concorda com o gabarito, menos o peso se discorda, 0 em branco
const SIM_ED=Object.assign({tot:{max:CFG.provas.reduce((a,p)=>a+p.itens*p.peso,0),min:CFG.minimoObjetivas}},...CFG.provas.map(p=>({[p.id]:{n:p.itens,max:p.itens*p.peso,min:p.minimo}})));
// a prova do simulado vem do bloco do dia; sem "simulado" na prova, vale o formato único acima
const simFr=d=>{if(!MULTI)return null;const r=ROWS.find(x=>x.d===d&&x.t==="Simulado");const p=r&&CFG.provas.find(x=>x.id===r.pc);return p&&p.simulado?p:null;};
const simDist=d=>{const fr=simFr(d);if(!fr)return SIM_DIST;const D={};fr.simulado.partes.forEach(x=>D[x.id]=x.materias.map(m=>[m.m,m.n]));return D;};
const simDur=d=>{const fr=simFr(d);return fr?fr.simulado.duracaoMin:CFG.duracaoObjetivasMin;};
function simNotaEd(N,d){const fr=d?simFr(d):null;
 if(fr){const P={};let tot=0,totMax=0;fr.simulado.partes.forEach(x=>{const r=N.R[x.id],pe=x.peso||1,ed=x.materias.reduce((a,m)=>a+m.n,0)*pe,mx=r.n*pe,pts=r.liq*pe,e=mx?pts*ed/mx:0;P[x.id]={pts,mx,esc:e,ok:e>=(x.minimo||0),min:x.minimo||0,max:ed};tot+=e;totMax+=ed;});
  const fora=Object.keys(P).filter(p=>!P[p].ok),totMin=fr.simulado.minimoTotal||0,okTot=tot>=totMin;return {P,tot,ok:!fora.length&&okTot,fora,okTot,ajuste:N.max!==totMax,totMax,totMin};}
 const P={};let tot=0;PIDS.forEach(p=>{const r=N.R[p],e=SIM_ED[p];const pts=r.liq*SIM_PESO[p];const mx=r.n*SIM_PESO[p];
  const esc_=mx?pts*e.max/mx:0;P[p]={pts,mx,esc:esc_,ok:esc_>=e.min,min:e.min,max:e.max};tot+=esc_;});
 const fora=PIDS.filter(p=>!P[p].ok);const okTot=tot>=SIM_ED.tot.min;return {P,tot,ok:!fora.length&&okTot,fora,okTot,ajuste:N.max!==SIM_ED.tot.max,totMax:SIM_ED.tot.max,totMin:SIM_ED.tot.min};}
const nf1=x=>(Math.round(x*10)/10).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1});
const SIM={},SIMRUN={},SIMLOCAL=new Set();let SIMT=null;
const simKey=d=>"sim-"+d.replace(/-/g,"");
const simRes=()=>(S.simres&&typeof S.simres==="object")?S.simres:{};
async function simLoad(d){if(SIM[d])return SIM[d];let o=null;try{const raw=localStorage.getItem(LKEY+"-"+simKey(d));if(raw)o=JSON.parse(raw);}catch(e){}
 if(DB){try{const sn=await leiTO(DB.doc("estado/"+simKey(d)).get(),4000);if(sn&&sn.exists){const c=sn.data();if(c&&(!o||(c.t||0)>=(o.t||0)))o=c;}}catch(e){}}
 if(!DB)SIMLOCAL.add(d);else SIMLOCAL.delete(d);
 SIM[d]=o||{itens:[],resp:{},gerado:{}};if(!SIM[d].resp)SIM[d].resp={};if(!SIM[d].gerado)SIM[d].gerado={};return SIM[d];}
function simSave(d,now){const o=SIM[d];o.t=Date.now();try{localStorage.setItem(LKEY+"-"+simKey(d),JSON.stringify(o));}catch(e){}
 clearTimeout(SIMRUN["s"+d]);const go=async()=>{if(DB){try{await DB.doc("estado/"+simKey(d)).set(JSON.parse(JSON.stringify(o)));}catch(e){}}};if(now)return go();SIMRUN["s"+d]=setTimeout(go,1500);}
const simTot=d=>Object.values(simDist(d)).reduce((a,L)=>a+L.reduce((b,x)=>b+x[1],0),0);
// o item de múltipla escolha traz "alts" e "g" (índice da correta); o de certo ou errado traz "a"
function simAcerto(it,v){return it.alts?+v===it.g:(v==="C")===!!it.a;}
function simNota(o,d){const fr=d?simFr(d):null;const ids=fr?fr.simulado.partes.map(x=>x.id):PIDS;const desc=fr?fr.simulado.desconto!==false:true;
 const peso=id=>fr?(fr.simulado.partes.find(x=>x.id===id).peso||1):SIM_PESO[id];
 const R={};ids.forEach(p=>R[p]={c:0,e:0,b:0,n:0});
 o.itens.forEach((it,i)=>{const r=R[it.p];if(!r)return;r.n++;const v=o.resp[i];if(v==null||v==="B")r.b++;else if(simAcerto(it,v))r.c++;else r.e++;});
 let liq=0,max=0;Object.keys(R).forEach(p=>{R[p].liq=desc?R[p].c-R[p].e:R[p].c;liq+=R[p].liq*peso(p);max+=R[p].n*peso(p);});return {R,liq,max};}
// gerar os itens do simulado com o Claude (um lote por matéria)
async function simGerar(d){if(!SAMPLE){toast("O Claude não está disponível nesta visualização. Abra o site no claude.ai.");return;}
 const o=await simLoad(d);if(SIMRUN[d])return;SIMRUN[d]=1;
 const DIST=simDist(d),fr=simFr(d),SF=fr&&fr.simulado,ME=!!(SF&&SF.formato==="ME"),KA=ME?SF.alternativas:0;
 const lotes=[];Object.keys(DIST).forEach(p=>DIST[p].forEach(([m,n])=>{if(!o.gerado[p+"|"+m])lotes.push([p,m,n]);}));
 const um=async([p,m,n])=>{const ent=fr?fr.simulado.partes.find(x=>x.id===p).materias.find(x=>x.m===m):null;const fontes=(ent&&ent.fontes)||[m];
  const subs=ent&&ent.temas?ent.temas:ROWS.filter(r=>fontes.includes(r.mat)&&r.t==="Questões"&&!(ent&&ent.excluir&&r.sub.includes(ent.excluir))).map(r=>"- "+r.sub.replace(/\s*\(CRC\)$/,"")).join("\n");
  const bcS=fr?(fr.banca||BANCA):BANCA,cargoS=fr?(fr.descricao||fr.nome):`concurso ${CFG.concurso}, cargo ${CFG.cargo}`;
  const prompt=ME?`${PROF}\n\nMonte ${n} questões INÉDITAS de múltipla escolha, com ${KA} alternativas e uma só correta, no estilo ${bcS}, para um SIMULADO de ${cargoS}, parte "${p}", matéria "${m}". Distribua as questões pelos tópicos abaixo, como a banca faria, com dificuldade de prova real: enunciado de 1 a 4 frases, alternativas plausíveis e de tamanho parecido, sem "todas as anteriores", e a correta em posições variadas. Algumas questões podem trazer uma situação hipotética ou um pequeno cálculo.\nTópicos:\n${subs}\n\nREGRA DE HONESTIDADE: não invente número de artigo, acórdão ou prazo; se não tiver certeza, não use o número.\nPara cada questão: "s" (o enunciado), "alts" (lista com exatamente ${KA} alternativas, sem letras na frente), "g" (índice da correta, começando em 0), "m" (justificativa em até 2 frases).\nResponda somente com JSON: {"itens":[{"s":"...","alts":["..."],"g":0,"m":"..."}]}`:`${PROF}\n\nMonte ${n} itens INÉDITOS de prova objetiva no estilo ${bcS} (julgar CERTO ou ERRADO) para um SIMULADO de ${cargoS}, prova ${p}, matéria "${m}". Distribua os itens pelos tópicos abaixo, como a banca faria (mais itens nos tópicos mais cobrados), com dificuldade de prova real: afirmações de 1 a 3 frases, cerca de metade certos e metade errados, erros sutis típicos da banca (troca de prazo, competência, órgão, exceção como regra, "sempre/somente", conceitos invertidos). Alguns itens podem trazer uma situação hipotética curta antes da afirmação.\nTópicos:\n${subs}\n\nREGRA DE HONESTIDADE: não invente número de artigo, acórdão ou prazo; se não tiver certeza, não use o número.\nPara cada item: "s" (o item), "a" (true se CERTO), "m" (justificativa em até 2 frases, começando por "Certo." ou "Errado.").\nResponda somente com JSON: {"itens":[{"s":"...","a":true,"m":"..."}]}`;
  const r=await SAMPLE.json(prompt,Object.assign({cache:false},AIOPT));
  const base=(r&&r.itens)||(Array.isArray(r)?r:[]);
  const L=ME?base.filter(x=>x&&typeof x.s==="string"&&x.s.length>15&&Array.isArray(x.alts)&&x.alts.length===KA&&Number.isInteger(x.g)&&x.g>=0&&x.g<KA).slice(0,n)
    .map(x=>({p,m,s:x.s.trim().slice(0,1200),alts:x.alts.map(a=>String(a).trim().slice(0,500)),g:x.g,c:String(x.m||"").trim().slice(0,600)}))
   :base.filter(x=>x&&typeof x.s==="string"&&x.s.length>15&&typeof x.a==="boolean").slice(0,n)
    .map(x=>({p,m,s:x.s.trim().slice(0,900),a:x.a?1:0,c:String(x.m||"").trim().slice(0,600)}));
  if(L.length<Math.min(n,Math.ceil(n*0.7)))throw {code:"invalid_json"};
  const cur=SIM[d];cur.gerado[p+"|"+m]=L;simSave(d);if(CUR==="sim-"+d)vSim(d);};
 try{let k=0;const fila=lotes.slice();const work=async()=>{while(fila.length){const l=fila.shift();try{await um(l);}catch(e){try{await um(l);}catch(e2){SIMRUN.err=aiErr(e2)||"Falhou um lote.";}}k++;}};
  await Promise.all([work(),work(),work()]);}
 finally{SIMRUN[d]=0;const cur=SIM[d];const ok=Object.keys(DIST).every(p=>DIST[p].every(([m])=>cur.gerado[p+"|"+m]));
  if(ok&&!cur.itens.length){cur.itens=[];(fr?Object.keys(DIST):PIDS.filter(p=>DIST[p])).forEach(p=>DIST[p].forEach(([m])=>cur.itens.push(...cur.gerado[p+"|"+m])));}
  await simSave(d,true);if(CUR==="sim-"+d)vSim(d);else if(CUR==="simulados")vSimulado();}}
function vSimulado(){const t=today(),R=simRes();const SD=SIM_DIAS();
 app.innerHTML=`<div class="head"><h2>Simulados</h2><span class="mono muted">${SD.length} simulados no cronograma</span></div>
 <div class="card" style="margin-top:12px"><div class="grid g4" style="gap:8px">
  ${MULTI?CFG.provas.filter(p=>p.simulado).map(p=>`<div class="kpi"><b>${p.itens}</b><span>${esc(nomeFr(p))} · ${p.simulado.formato==="ME"?p.simulado.alternativas+" alternativas":"certo ou errado"} · ${durTxt(p.simulado.duracaoMin)}</span></div>`).join(""):`${CFG.provas.map(p=>`<div class="kpi"><b>${p.itens}</b><span>${esc(p.nome)}${p.peso!==1?` (peso ${p.peso})`:""}</span></div>`).join("")}<div class="kpi"><b>${durTxt(CFG.duracaoObjetivasMin)}</b><span>objetivas</span></div><div class="kpi"><b>2 questões</b><span>discursiva, ${durTxt(MODOS.full.min)}</span></div>`}</div>
  <p class="muted" style="margin:10px 0 0;font-size:14px">${MULTI?CFG.provas.filter(p=>p.simulado).map(p=>`<b>${esc(nomeFr(p))}:</b> ${esc(p.simulado.regra||"")}`).join("<br>")+"<br>":`Itens de certo ou errado: cada acerto soma 1, cada erro tira 1 e branco vale 0 (regra ${BANCA}). `}Os itens são criados pelo Claude a partir dos tópicos do cronograma, uma vez por simulado, e ficam salvos. Gere o simulado na véspera para não perder tempo no dia.</p>${SD.length?"":`<p class="muted" style="margin:10px 0 0;font-size:14px">Para ter simulados, crie blocos do tipo <b>Simulado</b> no cronograma.</p>`}</div>
 <section class="sec"><div class="dlist">${SD.map(([d,dn],i)=>{const r=R[d];const fut=d>t;
  return `<a class="drow" href="#sim-${d}"><span class="n">S${i+1}</span><span class="tt"><b>${esc(fmtL(d))}${simFr(d)?" · "+esc(nomeFr(simFr(d))):""}</b><span>${r&&r.fim?`objetivas: ${r.liq} de ${r.max} pontos · ${Object.keys(r.R||{}).map(p=>`${esc(p)} ${r.R[p].liq}/${r.R[p].n}`).join(" · ")}`:r&&r.ini?"em andamento":d===t?"é hoje":fut?"a fazer":"não feito"}${dn?` · discursiva: prova ${dn}`:""}</span></span><span class="sc">${r&&r.fim?Math.round(r.liq/r.max*100)+"%":""}</span></a>`;}).join("")}</div></section>
 ${Object.values(R).some(r=>r.fim)?`<section class="sec"><h3 style="margin-bottom:10px">Evolução nos simulados</h3><div class="card">${SD.filter(([d])=>R[d]&&R[d].fim).map(([d])=>{const r=R[d];return `<div class="prow"><span>${esc(fmt(d))}</span><div class="bar2"><i style="width:${Math.max(0,r.liq)/r.max*100}%;background:var(--accent)"></i></div><span class="v">${Math.round(r.liq/r.max*100)}%</span></div>`;}).join("")}</div></section>`:""}`;}
// sem IA (plano de cada pessoa): o simulado é feito num banco de questões e o resultado é registrado aqui
function vSimManual(d){const r=simRes()[d],m=(r&&r.manual)||{};
 const res=x=>{const n=x.ok+x.er+x.bl,pts=FORMATO==="ME"?x.ok:x.ok-x.er;return `<div class="card simRes"><h3 style="margin:0 0 6px">${x.ok} certos · ${x.er} errados · ${x.bl} em branco</h3><p class="muted" style="margin:0">${FORMATO==="ME"?"Acerto":"Nota líquida"} ${esc(BANCA)}: <b style="color:var(--ink)">${Math.round(pts/n*100)}%</b> (${pts} de ${n} pontos)</p></div>`;};
 app.innerHTML=`<div class="head"><h2>Simulado de ${esc(fmtL(d))}</h2><span class="mono muted">${esc(BANCA)} · ${FORMATO==="ME"?"múltipla escolha":"certo ou errado"}</span></div>
 <p class="muted" style="max-width:70ch">Faça o simulado no banco de questões que preferir, com questões da ${esc(BANCA)}, e registre o resultado aqui. ${FORMATO==="ME"?"A nota é a porcentagem de acerto.":"Cada erro anula um acerto, como na prova."}</p>
 <form class="card simMan" id="simManual" novalidate><div class="lrow">
  <label>Certos <input id="simOk" type="number" min="0" inputmode="numeric" value="${m.ok??""}"></label>
  <label>Errados <input id="simEr" type="number" min="0" inputmode="numeric" value="${m.er??""}"></label>
  <label>Em branco <input id="simBl" type="number" min="0" inputmode="numeric" value="${m.bl??""}"></label>
  <button class="btn acc" id="simSalvar" type="submit">Salvar</button></div></form>
 <div id="simResultado" style="margin-top:12px">${r&&r.manual?res(r.manual):""}</div>`;
 $("#simManual").onsubmit=ev=>{ev.preventDefault();const v=id=>Math.max(0,Math.floor(Number($(id).value)||0));const x={ok:v("#simOk"),er:v("#simEr"),bl:v("#simBl")},n=x.ok+x.er+x.bl;
  if(!n){toast("Informe quantas questões você fez.");return;}
  const pts=FORMATO==="ME"?x.ok:x.ok-x.er,R=Object.assign({},simRes());
  R[d]={ini:Date.now(),fim:Date.now(),liq:pts,max:n,R:{P1:{liq:pts,n}},manual:x};S.simres=R;save("simres");
  $("#simResultado").innerHTML=res(x);toast("Simulado registrado.");};}
async function vSim(d){if(CFG.semIA){vSimManual(d);return;}const SD=SIM_DIAS();const idx=SD.findIndex(x=>x[0]===d);if(idx<0){app.innerHTML=`<div class="card empty">Simulado não encontrado. <a href="#simulados">Voltar</a></div>`;return;}
 const dn=SD[idx][1];if(!SIM[d])app.innerHTML=`<div class="card"><span class="spin"></span>Abrindo o simulado…</div>`;
 const o=await simLoad(d);if(CUR!=="sim-"+d)return;const R=simRes()[d]||{};
 const fr=simFr(d),SF=fr&&fr.simulado,ME=!!(SF&&SF.formato==="ME"),rotS=fr?esc(nomeFr(fr)):PIDS.join(" + "),durS=simDur(d),SIM_HORAS=durS/60,nomeIt=ME?"questões":"itens";
 const nG=Object.values(o.gerado).reduce((a,L)=>a+L.length,0),tot=simTot(d);
 const top=`<div class="lhead"><a class="btn sm ghost" href="#simulados">← Simulados</a><div><span class="mono muted">Simulado S${idx+1}${fr?" · "+rotS:""}</span><h2 style="margin-top:4px">${esc(fmtL(d))}</h2></div></div>`;
 const disc=dn?`<div class="card" style="margin-top:12px"><div class="head"><h3>Discursiva (${esc(DCF.rotulo)})</h3><span class="mono muted">${durTxt(MODOS.full.min)}</span></div><p style="margin:6px 0 10px">Faça a prova discursiva ${dn} completa, no modo "Prova completa".</p><a class="btn acc" href="#d-${dn}">Abrir a discursiva ${dn}</a></div>`:"";
 if(!o.itens.length&&!DB&&DBWAIT){app.innerHTML=`${top}<div class="card" style="margin-top:12px"><span class="spin"></span>Conectando à nuvem para abrir o simulado salvo…</div>${disc}`;return;}
 if(!o.itens.length){app.innerHTML=`${top}<div class="card" style="margin-top:12px"><h3>Objetivas (${rotS})</h3>
  ${SF&&SF.regra?`<p class="muted" style="margin:6px 0 0;font-size:14px">${esc(SF.regra)}</p>`:""}
  <p style="margin:6px 0 10px">${nG?`${nG} de ${tot} ${nomeIt} prontos.`:`O simulado ainda não foi gerado.`} ${SIMRUN[d]?"Gerando… pode levar alguns minutos; você pode sair desta tela.":""}</p>
  ${SIMRUN.err?`<p class="erro">${esc(SIMRUN.err)}</p>`:""}
  <button class="btn acc" id="simGen" ${SIMRUN[d]?"disabled":""}>${nG?"Continuar a gerar":`Gerar ${ME?"as":"os"} ${tot} ${nomeIt}`}</button></div>${disc}`;
  const g=$("#simGen");if(g)g.onclick=()=>{SIMRUN.err="";simGerar(d);vSim(d);};return;}
 const done=!!o.fim;const N=simNota(o,d);
 if(!o.ini){app.innerHTML=`${top}<div class="card" style="margin-top:12px"><h3>Objetivas (${rotS})</h3><p style="margin:6px 0 10px">${o.itens.length} ${ME?`questões de múltipla escolha, com ${SF.alternativas} alternativas`:"itens de certo ou errado"}. Tempo: ${durTxt(durS)}. Faça de uma vez, sem consultar nada, como no dia da prova${fr?(fr.data?` (${fmt(fr.data)})`:""):` (${fmt(PROVA)})`}. Na prova real, reserve os últimos 20 minutos para passar o gabarito.</p><button class="btn acc" id="simIni">Começar (${durTxt(durS)})</button></div>${disc}`;
  $("#simIni").onclick=e=>{const b=e.currentTarget;b.disabled=true;b.textContent="Começando…";
   try{o.ini=Date.now();const r=Object.assign({},simRes());r[d]=Object.assign({},r[d]||{},{ini:o.ini});S.simres=r;save("simres");
    Promise.resolve(simSave(d,true)).catch(()=>{});if(!DB)toast("Começou. Sem conexão com a nuvem agora: o andamento fica só neste aparelho.");vSim(d);}
   catch(err){b.disabled=false;b.textContent="Começar ("+durTxt(durS)+")";toast("Não consegui começar o simulado. Recarregue a página e tente de novo.");}};return;}
 const pz=!done&&!!o.pausa;const fim=o.ini+SIM_HORAS*3600*1000+(o.pausado||0);
 app.innerHTML=`${top}
 <div class="card tmbar"><div class="tmrow"><span class="timer" id="simTm">--:--:--</span><div class="tmi"><b>${done?"Simulado entregue":pz?"Simulado pausado":"Objetivas em andamento"}</b><span class="mono muted">${Object.keys(o.resp).filter(k=>o.resp[k]&&o.resp[k]!=="B").length} de ${o.itens.length} marcados</span></div>
  ${done?"":`<div class="lrow" style="margin-left:auto;gap:8px">${pz?`<button class="btn acc" id="simRet">Retomar</button><a class="btn ghost" href="#simulados">Sair</a>`:`<button class="btn ghost" id="simPau">Pausar</button><button class="btn acc" id="simFim">Entregar</button>`}<button class="btn ghost" id="simDes">Desistir</button></div>`}</div></div>
 ${pz?`<div class="card" style="margin-top:12px"><h3>Simulado pausado</h3><p style="margin:6px 0 0">O cronômetro está parado e as suas respostas estão salvas. Você pode sair e voltar quando quiser; os itens ficam ocultos até você retomar.</p></div>`:""}
 ${done?`<div class="card" style="margin-top:12px"><h3>Resultado</h3>${(()=>{const E=simNotaEd(N,d);
  return `<div class="simnota${E.ok?"":" off"}"><div class="snv"><span class="snl">Nota</span><b>${nf1(E.tot)}</b><span class="snm">de ${E.totMax} pontos · ${Math.round(E.tot/E.totMax*100)}%</span></div>
   <div class="snd"><span class="snst">${E.ok?"Passaria nas objetivas":"Seria eliminada nas objetivas"}</span>
   <div class="snps">${Object.keys(E.P).map(p=>{const x=E.P[p];return `<span class="snp ${x.ok?"ok":"no"}">${esc(p)} ${nf1(x.esc)}/${x.max} <i>mín. ${x.min}</i></span>`;}).join("")}<span class="snp ${E.okTot?"ok":"no"}">Total mín. ${E.totMin}</span></div>
   <span class="snx">${SF?esc(SF.regra||""):`Regra ${BANCA} do edital: cada item vale o peso da prova (${CFG.provas.map(p=>p.id+" peso "+p.peso).join(", ")}). Acerto soma, erro desconta o mesmo valor, branco vale zero.`}${E.ajuste?` Este simulado teve ${o.itens.length} ${nomeIt} (${N.max} pontos possíveis); a nota foi convertida proporcionalmente para a escala de ${E.totMax}.`:""}</span></div></div>`;})()}<div class="grid g4" style="gap:8px;margin-top:8px">${Object.keys(N.R).map(p=>{const r=N.R[p];return `<div class="kpi"><b>${r.liq}<small>/${r.n}</small></b><span>${esc(p)}: ${r.c} certos, ${r.e} errados, ${r.b} em branco</span></div>`;}).join("")}<div class="kpi"><b>${N.liq}<small>/${N.max}</small></b><span>total ${SF&&SF.desconto===false?"em pontos":"líquido"} (com pesos)</span></div></div>
  <div class="filters" style="margin-top:12px">${[["tudo","Todos"],["err","Só os que errei"],["bl","Em branco"]].map(([k,l])=>`<button data-sf="${k}" class="${(o.vf||"tudo")===k?"on":""}">${l}</button>`).join("")}</div></div>`:""}
 <div class="grid" style="gap:10px;margin-top:12px${pz?";display:none":""}" id="simItens">${pz?"":o.itens.map((it,i)=>{const v=o.resp[i];const ok=v!=null&&v!=="B"&&simAcerto(it,v);const vf=o.vf||"tudo";
  if(done&&vf==="err"&&!(v&&v!=="B"&&!ok))return "";if(done&&vf==="bl"&&v&&v!=="B")return "";
  const head=i===0||o.itens[i-1].p!==it.p?`<h3 style="margin:14px 0 2px">${esc(PNOME[it.p]||it.p)}</h3>`:"";
  return `${head}<div class="card simit${done?(v&&v!=="B"?(ok?" ok":" no"):" bl"):""}" data-i="${i}"><div class="mono muted">${i+1} · ${esc(it.m)}</div><p style="margin:6px 0 10px;font-family:var(--f-txt);font-size:16px;line-height:1.6">${esc(it.s)}</p>
   ${it.alts?`<div class="simalts">${it.alts.map((al,j)=>`<button class="simb alt${String(v)===String(j)?" on":""}" data-v="${j}" ${done?"disabled":""}><b>${LETRA(j).toUpperCase()})</b> ${esc(al)}</button>`).join("")}</div>`:`<div class="lrow">${["C","E","B"].map(x=>`<button class="simb${v===x?" on":""}" data-v="${x}" ${done?"disabled":""}>${x==="C"?"Certo":x==="E"?"Errado":"Em branco"}</button>`).join("")}</div>`}
   ${done?`<div class="verdict ${v&&v!=="B"?(ok?"ok":"no"):"bl"}" style="margin-top:10px"><b>Gabarito: ${it.alts?LETRA(it.g).toUpperCase()+") "+esc(it.alts[it.g]):it.a?"CERTO":"ERRADO"}${v&&v!=="B"?(ok?" · você acertou":" · você errou"):" · em branco"}</b><p>${esc(it.c)}</p></div>`:""}</div>`;}).join("")}</div>
 ${done||pz?"":`<div class="lrow" style="justify-content:center;margin-top:16px"><button class="btn acc" id="simFim2">Entregar o simulado</button></div>`}${disc}`;
 clearInterval(SIMT);const tm=$("#simTm");const tick=()=>{if(!document.contains(tm)){clearInterval(SIMT);return;}const ms=done?(o.fim-o.ini-(o.pausado||0)):fim-(pz?o.pausa:Date.now());const a=Math.abs(ms)/1000|0;tm.textContent=(ms<0&&!done?"-":"")+[a/3600|0,(a%3600)/60|0,a%60].map(x=>String(x).padStart(2,"0")).join(":");tm.classList.toggle("over",ms<0&&!done);};tick();if(!done&&!pz)SIMT=setInterval(tick,1000);
 const bP=$("#simPau");if(bP)bP.onclick=()=>{o.pausa=Date.now();simSave(d,true);scrollTo(0,0);vSim(d);};
 const bR=$("#simRet");if(bR)bR.onclick=()=>{o.pausado=(o.pausado||0)+Math.max(0,Date.now()-o.pausa);delete o.pausa;simSave(d,true);vSim(d);};
 const bD=$("#simDes");if(bD)bD.onclick=async()=>{if(!await askOk("Desistir deste simulado? As respostas e o tempo serão apagados e ele volta para o início. Os itens gerados continuam salvos para quando você quiser fazer de verdade.","Desistir"))return;
  clearInterval(SIMT);delete o.ini;delete o.fim;delete o.pausa;delete o.pausado;delete o.vf;o.resp={};simSave(d,true);const r=Object.assign({},simRes());delete r[d];S.simres=r;save("simres");scrollTo(0,0);vSim(d);};
 const entregar=async()=>{const nb=o.itens.length-Object.keys(o.resp).filter(k=>o.resp[k]&&o.resp[k]!=="B").length;if(!await askOk(`Entregar o simulado?${nb?` ${nb} itens ficarão em branco.`:""}`,"Entregar"))return;
  if(o.pausa){o.pausado=(o.pausado||0)+Math.max(0,Date.now()-o.pausa);delete o.pausa;}o.fim=Date.now();simSave(d,true);const n=simNota(o,d);const r=Object.assign({},simRes());r[d]={ini:o.ini,fim:o.fim,liq:n.liq,max:n.max,R:n.R};S.simres=r;save("simres");scrollTo(0,0);vSim(d);};
 ["#simFim","#simFim2"].forEach(s=>{const b=$(s);if(b)b.onclick=entregar;});
 $$("[data-sf]",app).forEach(b=>b.onclick=()=>{o.vf=b.dataset.sf;vSim(d);});
 $("#simItens").addEventListener("click",e=>{const b=e.target.closest(".simb");if(!b||done)return;const i=+b.closest(".simit").dataset.i;const v=b.dataset.v;
  if(String(o.resp[i])===v)delete o.resp[i];else o.resp[i]=v;simSave(d);$$(".simb",b.parentElement).forEach(x=>x.classList.toggle("on",String(o.resp[i])===x.dataset.v));
  const c=$(".tmi .mono",app);if(c)c.textContent=`${Object.keys(o.resp).filter(k=>o.resp[k]&&o.resp[k]!=="B").length} de ${o.itens.length} marcados`;});}

// NOVO
// ---------- Explicações salvas (subtemas e pesquisas), com grifos e dicas ----------
const qIdx=()=>(S.qidx&&S.qidx.items&&typeof S.qidx.items==="object")?S.qidx.items:{};
function qIdxSet(id,v){const it=Object.assign({},qIdx());if(v)it[id]=v;else delete it[id];S.qidx={items:it};save("qidx");renderSideMats();}
async function eLoad(id){if(DB){try{const sn=await leiTO(DB.doc("estado/"+id).get(),6000);if(sn&&sn.exists){const d=sn.data();if(d&&d.d)return d;}}catch(e){}}
 try{const raw=localStorage.getItem(LKEY+"-"+id);if(raw){const d=JSON.parse(raw);if(d&&d.d)return d;}}catch(e){}return null;}
async function eLoad2(id,cb){let loc=null;try{const raw=localStorage.getItem(LKEY+"-"+id);if(raw){const d=JSON.parse(raw);if(d&&d.d)loc=d;}}catch(e){}
 const net=DB?leiTO(DB.doc("estado/"+id).get(),8000).then(sn=>sn&&sn.exists?sn.data():null).catch(()=>null):Promise.resolve(null);
 const keep=n=>{try{localStorage.setItem(LKEY+"-"+id,JSON.stringify(n));}catch(e){}};
 if(loc){net.then(n=>{if(n&&n.d&&(n.t||0)>(loc.t||0)){keep(n);if(cb)cb(n);}});return loc;}
 const n=await net;if(n&&n.d){keep(n);return n;}return null;}
async function eSave(id,o){o.t=Date.now();try{localStorage.setItem(LKEY+"-"+id,JSON.stringify(o));}catch(e){}
 if(!DB)return true;try{await DB.doc("estado/"+id).set(JSON.parse(JSON.stringify(o)));return true;}catch(e){return false;}}
async function eDel(id){try{localStorage.removeItem(LKEY+"-"+id);}catch(e){}if(DB){try{await DB.doc("estado/"+id).delete();}catch(e){}}qIdxSet(id,null);}
const XANO=o=>{if(!o.an||typeof o.an!=="object")o.an={};["g","ctx","ex"].forEach(k=>{if(!o.an[k]||typeof o.an[k]!=="object")o.an[k]={};});return o.an;};
function xBlocks(d){const B=[];const add=(sec,lab,t)=>{t=xs(t,3000);if(t)B.push({sec,lab,t});};
 String(d.resumo||"").split(/\n+/).forEach(p=>add("Visão geral","",p));
 xa(d.armadilhas,10).forEach(x=>add("Visão geral","Pegadinha"+(x.tipo?" · "+esc(xs(x.tipo,80)):"")+cfTag(x),xArmTxt(x)));
 xa(d.conceitos,14).forEach(x=>add("Conceitos",esc(xs(x.termo,120)),x.explicacao));
 xa(d.normativos,16).forEach(x=>add("Normativos",esc(xs(x.norma,160))+(x.dispositivo?" · "+esc(xs(x.dispositivo,120)):"")+cfTag(x),x.conteudo));
 xa(d.jurisprudencia,12).forEach(x=>add("Jurisprudência",esc(xs(x.orgao,60))+(x.referencia?" · "+esc(xs(x.referencia,160)):"")+cfTag(x),x.tese));
 xa(d.doutrina,12).forEach(x=>add("Doutrina, livros e documentos",esc(xs(x.autor,120))+(x.obra?" · <i>"+esc(xs(x.obra,200))+"</i>":"")+cfTag(x),x.ideia));
 xa(d.pegadinhas,10).forEach(x=>{const C=x.gabarito==="C";add("Como a banca cobra",`<span class="gab ${C?"C":"E"}">${C?"CERTO":"ERRADO"}</span>`,x.item);add("Como a banca cobra","Por quê",x.porque);});
 (Array.isArray(d.conexoes)?d.conexoes.slice(0,8):[]).forEach(x=>add("Conexões com outros temas","",x));
 return B;}
let XV=null,XAUTO=false,XSAVT=null;
function xpSaveSoon(){clearTimeout(XSAVT);const v=XV;XSAVT=setTimeout(()=>{if(v)eSave(v.id,v.o);},700);}
async function xpSaveNow(st){clearTimeout(XSAVT);if(!XV)return;if(st)st.textContent="salvando…";const ok=await eSave(XV.id,XV.o);const h=new Date().toTimeString().slice(0,5);
 if(st)st.textContent=ok?(DB?"✓ salvo na nuvem às ":"salvo neste aparelho às ")+h:"não consegui salvar na nuvem; tente de novo";}
function xpAddMark(i,a,b,c){const an=XANO(XV.o);const old=an.g[i]||[];let sp=old.filter(s=>s[1]<=a||s[0]>=b).concat(c?[[a,b,c]]:[]);
 old.filter(s=>!(s[1]<=a||s[0]>=b)).forEach(s=>{if(s[0]<a)sp.push([s[0],a,s[2]]);if(s[1]>b)sp.push([b,s[1],s[2]]);});
 sp=sp.filter(s=>s[1]>s[0]).sort((x,y)=>x[0]-y[0]);if(sp.length)an.g[i]=sp;else delete an.g[i];xpSaveSoon();}
function xpBloco(i){const b=XV.B[i],an=XANO(XV.o);const ctx=an.ctx[i]||[];const nc=ctx.length+(an.ex[i]?1:0);const op=XV.open===i;
 const dic=(ctx.length||an.ex[i])&&!op?`<div class="ldic">${an.ex[i]?`<p class="xmy"><span class="ltag">Minha explicação</span>${esc(an.ex[i]).replace(/\n/g,"<br>")}</p>`:""}${ctx.length?`<ul class="lctx">${ctx.map(c=>`<li><span class="ltag">${esc(c.t)}</span> ${esc(c.x).replace(/\n/g,"<br>")}</li>`).join("")}</ul>`:""}</div>`:"";
 return `<div class="lb${op?" lopen":""}" data-i="${i}">${b.lab?`<div class="xr">${b.lab}</div>`:""}<div class="lt">${leiMarks(b.t,an.g[i],false)}</div>${dic}
 <div class="lact"><button data-a="open" class="lchip${nc?" on":""}">${op?"Fechar":"Anotar"}${nc?` · ${nc}`:""}</button></div>${op?xpPainel(i):""}</div>`;}
function xpPainel(i){const an=XANO(XV.o);const L=an.ctx[i]||[];
 return `<div class="lpan"><div><b>Dicas e contextos</b>${L.length?`<ul class="lctx">${L.map((c,k)=>`<li><span class="ltag">${esc(c.t)}</span> ${esc(c.x).replace(/\n/g,"<br>")} <button class="more" data-a="delctx" data-k="${k}" aria-label="Apagar">apagar</button></li>`).join("")}</ul>`:`<p class="muted" style="margin:4px 0 0;font-size:14px">Pegadinha da banca, jurisprudência, exemplo, conexão com outra norma, mnemônico.</p>`}</div>
 <div class="lrow"><select class="sel">${LCTX.map(t=>`<option>${t}</option>`).join("")}</select><textarea class="ta lctxin" rows="2" placeholder="Escreva a dica…" style="min-height:44px;flex:1;min-width:200px"></textarea><button class="btn sm acc" data-a="addctx">Adicionar</button></div>
 <div><b>Minha explicação</b><textarea class="ta lexin" rows="3" placeholder="Com suas palavras, como se explicasse para um amigo.">${esc(an.ex[i]||"")}</textarea><div class="lrow" style="margin-top:6px"><button class="btn sm acc" data-a="saveex">Salvar</button><span class="mono muted lsv"></span></div></div></div>`;}
function xpReb(i){const el=$(`#xBox .lb[data-i="${i}"]`);if(el)el.outerHTML=xpBloco(i);}
function xpRender(){const box=$("#xBox");if(!box||!XV)return;const an=XANO(XV.o);const B=XV.B=xBlocks(XV.o.d);
 let idx=B.map((b,i)=>i).filter(i=>B[i].sec!=="Como a banca cobra");if(XV.f==="grif")idx=idx.filter(i=>an.g[i]);else if(XV.f==="dicas")idx=idx.filter(i=>(an.ctx[i]||[]).length||an.ex[i]);
 const secs=[];idx.forEach(i=>{let g=secs.find(x=>x.s===B[i].sec);if(!g)secs.push(g={s:B[i].sec,is:[]});g.is.push(i);});
 if(XV.f==="tudo"&&/^x-/.test(XV.id)&&!secs.some(g=>g.s==="Como a banca cobra")){const j=secs.findIndex(g=>g.s==="Conexões com outros temas");secs.splice(j<0?secs.length:j,0,{s:"Como a banca cobra",is:[]});}
 const ng=Object.keys(an.g).length,nd=Object.keys(an.ctx).filter(k=>(an.ctx[k]||[]).length).length+Object.keys(an.ex).filter(k=>an.ex[k]).length;
 box.innerHTML=`<div class="card ltools" style="margin:0"><div class="filters">${[["tudo","Tudo"],["grif","Grifados"+(ng?` · ${ng}`:"")],["dicas","Dicas e anotações"+(nd?` · ${nd}`:"")]].map(([k,l])=>`<button data-xf="${k}" class="${XV.f===k?"on":""}">${l}</button>`).join("")}</div>
  <div class="legend" style="margin:0">${LCORES.map(([c,l])=>`<span><i class="lsw lm-${c}"></i>${l}</span>`).join("")}<span>Selecione um trecho para grifar. "Anotar" inclui dicas e a sua explicação.</span></div></div>
 ${secs.length?secs.map(g=>`<section class="card"><h3>${esc(g.s)}</h3>${g.s==="Visão geral"&&/^x-/.test(XV.id)&&!XV.o.d.armadilhas?`<div class="xamp ai"><span>Esta visão geral é da versão curta. A nova traz todos os conceitos do tema e as pegadinhas que mais caem.</span><button class="btn sm acc" data-xamp>Ampliar visão geral</button></div>`:""}${g.is.length?`<div class="ltext xtext">${g.is.map(xpBloco).join("")}</div>`:""}${g.s==="Como a banca cobra"&&/^x-/.test(XV.id)?xTreinoHTML(XV.id.slice(2)):""}</section>`).join(""):`<div class="card empty">Nada com esse filtro ainda.</div>`}
 ${XV.foot||""}<div class="lbar" id="lbar" hidden>${LCORES.map(([c,l])=>`<button class="lm-${c}" data-c="${c}" title="${l}" aria-label="Grifar: ${l}"></button>`).join("")}<button data-c="" class="lclr">Apagar grifo</button></div>`;
 $$("[data-xf]",box).forEach(b=>b.onclick=()=>{XV.f=b.dataset.xf;XV.open=null;xpRender();});
 const xt=$("[data-xtrain]",box);if(xt)xt.onclick=()=>xTreinar(XV.id.slice(2),xt);
 const xm=$("[data-xamp]",box);if(xm)xm.onclick=()=>askOk("Ampliar a visão geral? Grifos e anotações da visão geral atual serão perdidos; os das outras seções ficam.","Ampliar").then(ok=>{if(ok)xAmpliar(XV.id.slice(2),xm);});
 if(XV.bind)XV.bind(box);
 box.onclick=e=>{const b=e.target.closest("[data-a]");if(!b||!b.closest(".lb"))return;const i=+b.closest(".lb").dataset.i;const a=b.dataset.a;const an=XANO(XV.o);
  if(a==="open"){const prev=XV.open;XV.open=prev===i?null:i;if(prev!=null&&prev!==i)xpReb(prev);xpReb(i);}
  else if(a==="addctx"){const p=b.closest(".lpan");const tp=$("select",p).value,x=$("textarea.lctxin",p).value.trim();if(!x)return;an.ctx[i]=(an.ctx[i]||[]).concat([{t:tp,x,em:today()}]);xpSaveSoon();xpReb(i);}
  else if(a==="delctx"){const k=+b.dataset.k;askOk("Apagar esta dica?","Apagar").then(ok=>{if(!ok)return;an.ctx[i].splice(k,1);if(!an.ctx[i].length)delete an.ctx[i];xpSaveSoon();xpReb(i);});}
  else if(a==="saveex"){const lb=b.closest(".lb");const v=$(".lexin",lb).value;if(v.trim())an.ex[i]=v;else delete an.ex[i];xpSaveNow($(".lsv",lb));}};
 box.oninput=e=>{const t=e.target;if(!t.classList.contains("lexin"))return;const i=+t.closest(".lb").dataset.i;const an=XANO(XV.o);if(t.value.trim())an.ex[i]=t.value;else delete an.ex[i];xpSaveSoon();const st=$(".lsv",t.closest(".lb"));if(st)st.textContent="salvando automaticamente…";};
 const bar=$("#lbar",box);let cur=null;
 const upd=()=>{const s=getSelection();if(!s||s.isCollapsed||!s.rangeCount){bar.hidden=true;cur=null;return;}
  const r=s.getRangeAt(0);const n=r.commonAncestorContainer;const lt=(n.nodeType===1?n:n.parentElement).closest(".lt");
  if(!lt||!box.contains(lt)){bar.hidden=true;cur=null;return;}
  const a=leiOffset(lt,r.startContainer,r.startOffset),b=leiOffset(lt,r.endContainer,r.endOffset);if(Math.abs(b-a)<1){bar.hidden=true;return;}
  cur={i:+lt.closest(".lb").dataset.i,a:Math.min(a,b),b:Math.max(a,b)};bar.hidden=false;};
 document.onselectionchange=()=>{if(!document.contains(box)){document.onselectionchange=null;return;}clearTimeout(bar._t);bar._t=setTimeout(upd,120);};
 bar.addEventListener("mousedown",e=>e.preventDefault());
 bar.onclick=e=>{const b=e.target.closest("[data-c]");if(!b||!cur)return;xpAddMark(cur.i,cur.a,cur.b,b.dataset.c);getSelection().removeAllRanges();bar.hidden=true;xpReb(cur.i);cur=null;};}
function xTreinoHTML(k){const n=(CBYK[k]||[]).length;const pg=0;
 const er=(CBYK[k]||[]).filter(c=>S.cards[c.id]&&S.cards[c.id].last===0).length;
 return `<div class="xtrain"><div><b>Treinar agora nos flashcards</b><span class="muted">${Math.max(XTMIN,Math.min(n+pg,XTMAX))} itens deste assunto, começando pelos que você errou${er?` (${er})`:""}. ${n<XTMIN?"O Claude completa o que faltar para chegar a 10.":"Os itens da banca desta explicação já estão no banco de flashcards."}</span></div><button class="btn acc" data-xtrain>Treinar ${Math.max(XTMIN,Math.min(n+pg,XTMAX))} flashcards</button></div>`;}
function xpShow(id,o,foot,bind){XV={id,o,f:"tudo",open:null,foot,bind};xpRender();}
// explicação de um subtema (x-<código>)
async function vExpl(k,pre){const r=BYKEY[k];
 if(!r){app.innerHTML=`<div class="card empty">Subtema não encontrado. <a href="#hoje">Voltar</a></div>`;return;}
 const nc=(CBYK[k]||[]).length;
 app.innerHTML=`<div class="xp"><div class="lrow"><a class="btn sm ghost" href="${esc(XFROM)}">← Voltar</a><a class="btn sm ghost" href="#cronograma" id="xCron">Ver no cronograma</a>${nc?`<button class="btn sm ghost" id="xFc">Flashcards do assunto (${nc})</button>`:""}</div>
  <div><span class="mono muted">${esc(r.mat)} · ${esc(k)} · ${esc(r.ps.map(pRot).join(" + "))} · aula em ${esc(fmt(r.d))}${isDone(r.id)?" · concluída":""}</span><h2 style="margin-top:6px">${esc(r.sub)}</h2><a class="btn sm ghost" href="#nota-k-${esc(k)}" style="margin-top:8px">Minha ficha no caderno</a></div>
  <div id="xBox" class="xp"><div class="card"><span class="spin"></span>Carregando…</div></div></div>`;
 $("#xCron").onclick=()=>{wk=monday(r.d);cf="todos";};const fb=$("#xFc");if(fb)fb.onclick=()=>{startSession(CBYK[k].slice(),k);location.hash="flashcards";};
 const box=$("#xBox");const o=pre||await eLoad2(xKey(k),n=>{if(CUR===xKey(k)&&!(XV&&XV.open!=null))vExpl(k,n);});if(CUR!==xKey(k))return;
 if(o&&o.d){xImportPeg(k,o.d);if(!qIdx()[xKey(k)])qIdxSet(xKey(k),{t:r.mat+" · "+r.sub,tipo:"x",em:o.em||today()});
  xpShow(xKey(k),o,`<p class="mono muted" style="margin:0">Gerada pelo Claude em ${esc(fmt(o.em))}. Fica salva até você apagar. Referências marcadas com "conferir" precisam ser checadas na fonte. <button class="btn sm ghost ai" id="xNew" style="margin-left:6px">Gerar de novo</button> <button class="btn sm ghost" id="xDel">Apagar explicação</button></p>`,
   bx=>{$("#xNew",bx).onclick=()=>askOk("Gerar uma nova explicação? A atual, com seus grifos e dicas, será substituída.","Gerar de novo").then(ok=>{if(ok)xGerar(k,box);});
    $("#xDel",bx).onclick=()=>askOk("Apagar esta explicação, com seus grifos e dicas? Não dá para desfazer.","Apagar").then(async ok=>{if(!ok)return;await eDel(xKey(k));toast("Explicação apagada.");vExpl(k);});});return;}
 if(XAUTO||XRUN[k]){XAUTO=false;xGerar(k,box);return;}
 box.innerHTML=`<div class="card"><p style="margin:0 0 10px">Ainda não há explicação salva para este subtema. O Claude monta uma explicação completa (conceitos, normas, jurisprudência, como a banca cobra) e ela fica salva aqui, com grifos e dicas, até você apagar.</p><button class="btn acc ai" id="xGo">✦ Gerar explicação</button></div>`;
 $("#xGo").onclick=()=>xGerar(k,box);}
// explicação de uma pesquisa livre (q-<id>)
let QPEND=null;const QRUN={},QTIT={};
// geração em 3 partes paralelas, com a tela mostrando cada parte assim que chega
const XVISAO=`1. resumo: visão geral ROBUSTA, em 6 a 9 parágrafos (separe com quebra de linha), que cubra TODOS os conceitos do subtema que caem em prova: definição e finalidade; elementos ou requisitos; quem faz o quê (competências); prazos, limites e números; exceções; e as distinções com os conceitos vizinhos. Em cada parágrafo, diga onde o ${BANCA} costuma armar a pegadinha (o que a banca troca, generaliza, omite ou inverte) e qual é a regra correta, com a norma quando tiver certeza. Escreva para quem vai fazer a prova: direto, sem introdução genérica.\n2. armadilhas: de 6 a 10 pegadinhas clássicas deste subtema, cada uma com "tipo" (troca de conceito vizinho, prazo, competência, "deve" x "pode", exceção como regra, generalização com "sempre"/"somente", item incompleto que é certo etc.), "banca" (como a afirmação costuma aparecer na prova, em uma frase) e "correto" (a regra certa, em até 2 frases).`;
const XPARTS=[
 {k:["resumo","armadilhas"],t:"Visão geral e pegadinhas",pede:XVISAO,fmt:`{"resumo":"...","armadilhas":[{"tipo":"...","banca":"...","correto":"...","conferir":false}]}`},
 {k:["conceitos"],t:"Conceitos",pede:`1. conceitos: até 8 conceitos-chave, com explicação clara, um exemplo prático e, quando houver, o conceito vizinho com que a banca costuma confundir.`,fmt:`{"conceitos":[{"termo":"...","explicacao":"..."}]}`},
 {k:["normativos","jurisprudencia","doutrina"],t:"Normas, jurisprudência e doutrina",pede:`1. normativos: até 6 normas aplicáveis, com dispositivo e o que dizem.\n2. jurisprudencia: até 4 ${CFG.claude.jurisprudencia}.\n3. doutrina: até 4 ${CFG.claude.doutrina} e a ideia principal de cada um.`,fmt:`{"normativos":[{"norma":"...","dispositivo":"...","conteudo":"...","conferir":false}],"jurisprudencia":[{"orgao":"...","referencia":"...","tese":"...","conferir":false}],"doutrina":[{"autor":"...","obra":"...","ideia":"...","conferir":false}]}`},
 {k:["pegadinhas","conexoes"],t:"Como a banca cobra",pede:`1. pegadinhas: 6 itens no nível difícil do ${BANCA} (situação-problema ou normas misturadas), com gabarito ("C" ou "E") e o porquê em até 2 frases.\n2. conexoes: até 5 ligações com outros tópicos do edital.`,fmt:`{"pegadinhas":[{"item":"...","gabarito":"C","porque":"..."}],"conexoes":["..."]}`}];
const XHONEST=`REGRAS DE HONESTIDADE (obrigatórias): nunca invente número de acórdão, artigo, item, página, autor ou título. Se não tiver certeza do número ou da referência exata, descreva a ideia, deixe a referência genérica e marque "conferir": true. Prefira menos referências e certas a muitas e duvidosas. Listas vazias são aceitáveis. Seja direta: frases curtas, sem repetir.`;
const EXPBOX={},EXPDRAW={};
async function expGerar(id,ctx,ctl){const d={};const st=XPARTS.map(()=>"run");let err=null;
 const draw=EXPDRAW[id]=()=>{const box=EXPBOX[id];if(!box||!document.contains(box))return;const n=st.filter(x=>x!=="run").length;
  box.innerHTML=`<div class="card"><span class="spin"></span>Montando a explicação em ${XPARTS.length} partes ao mesmo tempo · ${n} de ${XPARTS.length} prontas. Pode sair desta tela: ela fica salva quando terminar. <button class="btn sm ghost" data-xstop style="margin-left:6px">Cancelar</button></div>`
   +(Object.keys(d).length?xBody(d):"")+XPARTS.map((p,i)=>st[i]==="run"?`<div class="card muted"><span class="spin"></span>${p.t}…</div>`:st[i]==="err"?`<div class="card muted">${p.t}: não veio desta vez.</div>`:"").join("");
  const s=box.querySelector("[data-xstop]");if(s)s.onclick=()=>ctl.abort();};
 draw();
 await Promise.all(XPARTS.map(async(p,i)=>{
  try{const r=await SAMPLE.json(`${PROF}\n\n${ctx}\n\nNesta parte, traga somente:\n${p.pede}\n\n${XHONEST}\n\nResponda somente com um objeto JSON neste formato:\n${p.fmt}`,Object.assign({cache:false,signal:ctl.signal},AIOPT));
   const ok=r&&typeof r==="object"&&p.k.some(k=>r[k]!=null);if(ok)p.k.forEach(k=>{if(r[k]!=null)d[k]=r[k];});st[i]=ok?"ok":"err";}
  catch(e){st[i]="err";if(!err||(e&&e.code==="cancelled"))err=e;}
  draw();}));
 delete EXPDRAW[id];
 if(!d.resumo)throw err||{code:"invalid_json"};
 return d;}
function xCtx(k){const r=BYKEY[k];const itens=(CBYK[k]||[]).filter(c=>!c.gen).slice(0,6).map(c=>`• ${c.s} (${c.a?"C":"E"}) → ${c.m}`).join("\n");
 return `Você está montando uma explicação de estudo sobre um subtema do edital do concurso ${CFG.concurso} (cargo ${CFG.cargo}, banca ${BANCA}), com profundidade de prova.\nMatéria: ${r.mat}\nSubtema: ${r.sub}\n${itens?"Itens já estudados pela candidata neste subtema (dão o recorte; não repita):\n"+itens:""}`;}
// ampliar só a visão geral de uma explicação já salva, mantendo grifos e anotações das outras seções
async function xAmpliar(k,btn){const id=xKey(k);if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const o=XV&&XV.id===id?XV.o:await eLoad(id);if(!o||!o.d)return;
 btn.disabled=true;btn.textContent="Ampliando… de 30 a 90 segundos";
 try{const p=XPARTS[0];const r=await SAMPLE.json(`${PROF}\n\n${xCtx(k)}\n\nNesta parte, traga somente:\n${p.pede}\n\n${XHONEST}\n\nResponda somente com um objeto JSON neste formato:\n${p.fmt}`,Object.assign({cache:false},AIOPT));
  if(!r||typeof r.resumo!=="string"||r.resumo.length<200)throw {code:"invalid_json"};
  const oldB=xBlocks(o.d);const nd=Object.assign({},o.d,{resumo:r.resumo,armadilhas:Array.isArray(r.armadilhas)?r.armadilhas:[]});const newB=xBlocks(nd);
  const used=new Set();const map={};oldB.forEach((b,i)=>{const j=newB.findIndex((c,jj)=>!used.has(jj)&&c.sec===b.sec&&c.lab===b.lab&&c.t===b.t);if(j>=0){used.add(j);map[i]=j;}});
  const an=XANO(o);const na={g:{},ctx:{},ex:{}};["g","ctx","ex"].forEach(f=>Object.keys(an[f]).forEach(i=>{if(map[i]!=null)na[f][map[i]]=an[f][i];}));
  o.an=na;o.d=nd;o.amp=today();const ok=await eSave(id,o);toast(ok?"Visão geral ampliada e salva.":"Ampliada, mas não consegui salvar na nuvem.");if(CUR===id)vExpl(k,o);}
 catch(e){toast(aiErr(e)||"Não consegui ampliar agora.");btn.disabled=false;btn.textContent="Ampliar visão geral";}}
// "Como a banca cobra" → treinar no mínimo 10 flashcards do assunto
const XTMIN=10,XTMAX=20;const nrmS=s=>String(s||"").toLowerCase().replace(/\s+/g," ").trim();
const hS=s=>{let h=5381;for(const ch of nrmS(s))h=((h*33)^ch.codePointAt(0))>>>0;return h.toString(36);};
// os itens de "Como a banca cobra" de cada explicação entram no banco de flashcards do assunto (id fixo: não duplica)
function xImportPeg(k,d){if(!d||!BYKEY[k])return 0;const have=new Set((CBYK[k]||[]).map(c=>nrmS(c.s)));const g=Object.assign({},(S.gen&&S.gen.items)||{});let n=0;
 xa(d.pegadinhas,10).forEach(x=>{const s0=xs(x.item,1100);if(s0.length<20||!(x.gabarito==="C"||x.gabarito==="E"))return;const id="X"+k+"-"+hS(s0);if(g[id]||have.has(nrmS(s0)))return;have.add(nrmS(s0));
  g[id]={k,s:s0,a:x.gabarito==="C",m:(x.gabarito==="C"?"Certo. ":"Errado. ")+xs(x.porque,690),t:today(),d:1,x:1};n++;});
 if(n){S.gen={items:g};save("gen");rebuildCards();}return n;}
async function xGenCards(k,n){const r=BYKEY[k];const ex=(CBYK[k]||[]).slice(0,12).map(c=>`   • "${c.s}"`).join("\n");
 const errs=(CBYK[k]||[]).filter(c=>S.cards[c.id]&&S.cards[c.id].last===0).slice(0,3).map(c=>`   • "${c.s}" (gabarito ${c.a?"C":"E"}; ${c.m})`).join("\n");
 const prompt=`${PROF}\n\nCrie ${n} itens INÉDITOS no estilo ${BANCA} (a candidata julga certo ou errado) sobre o subtema abaixo. NÍVEL: DIFÍCIL, ${CFG.claude.nivel}; itens de definição literal são fáceis demais. Regras: sempre uma afirmação para julgar; metade certos e metade errados; cerca de metade com uma SITUAÇÃO-PROBLEMA curta (órgão fictício, agente público, números ou datas) seguida de "Nessa situação, ..."; use as técnicas da banca: item meio certo (detalhe final errado: competência, prazo, órgão, "deve" x "pode"), troca de conceitos vizinhos, conectivos que mudam a lógica, exceção como regra e itens CERTOS que parecem errados por serem incompletos. Gabarito inequívoco. Até 700 caracteres por item. A motivação começa com "Certo." ou "Errado." e diz em até 3 frases qual detalhe a banca testou, citando a norma só quando tiver certeza.\n\nSubtema: ${k} – ${r.mat} – ${r.sub}\n${errs?"Itens que ela ERROU (priorize esses pontos):\n"+errs+"\n":""}${ex?"Itens que já existem (não repita):\n"+ex:""}\n\nResponda somente com um array JSON no formato [{"k":"${k}","s":"<item>","a":true,"m":"<motivação>"}], onde "a" é true quando o item é CERTO.`;
 const data=await SAMPLE.json(prompt,Object.assign({cache:false},AIOPT));const items=Array.isArray(data)?data:(data&&Array.isArray(data.items)?data.items:[]);
 const have=new Set((CBYK[k]||[]).map(c=>nrmS(c.s)));const g=Object.assign({},(S.gen&&S.gen.items)||{});const stamp=Date.now().toString(36);let n0=0;
 items.forEach((x,i)=>{if(!x||typeof x.s!=="string"||x.s.length<20||x.s.length>1100||typeof x.a!=="boolean"||have.has(nrmS(x.s)))return;have.add(nrmS(x.s));g["G"+stamp+i]={k,s:x.s.trim(),a:x.a,m:String(x.m||"").trim().slice(0,700),t:today(),d:1};n0++;});
 if(n0){const ks=Object.keys(g);if(ks.length>800)ks.sort().slice(0,ks.length-800).forEach(id=>delete g[id]);S.gen={items:g};save("gen");rebuildCards();}return n0;}
async function xTreinar(k,btn){const r=BYKEY[k];if(!r)return;const id=xKey(k);const d=XV&&XV.id===id?XV.o.d:null;
 xImportPeg(k,d);
 let pool=CBYK[k]||[];const lab=btn.textContent;
 if(pool.length<XTMIN&&SAMPLE){btn.disabled=true;btn.textContent=`Criando ${XTMIN-pool.length} flashcards… de 20 a 60 segundos`;
  try{await xGenCards(k,XTMIN-pool.length+2);}catch(e){toast(aiErr(e)||"Não consegui criar os flashcards que faltavam.");}
  btn.disabled=false;btn.textContent=lab;pool=CBYK[k]||[];}
 if(!pool.length){toast("Ainda não há flashcards deste assunto. Abra o site no claude.ai para o Claude criar.");return;}
 if(pool.length<XTMIN)toast(`Este assunto tem só ${pool.length} flashcards por enquanto.`);
 const t=today();const rank=c=>{const st=S.cards[c.id];if(st&&st.last===0)return 0;const du=dueOf(st);if(du&&du<=t)return 1;if(!st)return 2;return 3;};
 const list=shuffle(pool).sort((a,b)=>rank(a)-rank(b)).slice(0,Math.max(XTMIN,Math.min(pool.length,XTMAX)));
 startSession(list,k);location.hash="flashcards";}
async function xGerar(k,box){const r=BYKEY[k];if(!SAMPLE){box.innerHTML=`<div class="card empty">O Claude não está disponível nesta visualização, então não dá para gerar a explicação agora. Abra o site no claude.ai e clique de novo.</div>`;return;}
 const id=xKey(k);EXPBOX[id]=box;if(XRUN[k]){if(EXPDRAW[id])EXPDRAW[id]();return;}XRUN[k]=1;
 const ctx=xCtx(k);
 const ctl=XCTL=new AbortController();
 try{const d=await expGerar(id,ctx,ctl);const o={k,sub:r.sub,em:today(),modelo:"",d};await xSave(k,o);xImportPeg(k,d);XRUN[k]=0;qIdxSet(id,{t:r.mat+" · "+r.sub,tipo:"x",em:today()});toast("Explicação salva.");
  if(CUR===id)vExpl(k,o);}
 catch(e){XRUN[k]=0;const m=aiErr(e);const bx=EXPBOX[id];if(CUR===id&&bx&&document.contains(bx)){bx.innerHTML=`<div class="card"><p style="margin:0 0 10px">${esc(m||"Geração cancelada.")}</p><button class="btn sm acc" id="xRetry">Tentar de novo</button></div>`;$("#xRetry").onclick=()=>xGerar(k,bx);}}
 finally{XRUN[k]=0;}}
async function qGerar(id,q,box){if(!SAMPLE){box.innerHTML=`<div class="card empty">O Claude não está disponível nesta visualização. Abra o site no claude.ai e tente de novo.</div>`;return;}
 EXPBOX[id]=box;if(QRUN[id]){if(EXPDRAW[id])EXPDRAW[id]();return;}QRUN[id]=1;
 let H={lei:[],cards:[],subs:[]};try{H=gBusca(q);}catch(e){}
 const refs=H.lei.slice(0,5).map(h=>`• ${h.sig} – "${h.txt.slice(0,500)}"`).join("\n");
 const its=H.cards.slice(0,3).map(h=>`• ${h.c.s} (${h.c.a?"C":"E"}) → ${h.c.m}`).join("\n");
 const subs=H.subs.slice(0,4).map(h=>`• ${h.r.mat} – ${h.r.sub}`).join("\n");
 const ctx=`A candidata pesquisou no material de estudo: "${q}".\nVocê está montando uma explicação de estudo sobre esse termo, nome ou regra, no recorte do edital do concurso ${CFG.concurso} (cargo ${CFG.cargo}, banca ${BANCA}), com profundidade de prova. Se o termo for ambíguo, use o sentido mais provável para esse concurso e mencione os outros em uma frase.\n${refs?"Trechos literais das normas do material dela que mencionam o termo (use como base e cite):\n"+refs+"\n":""}${its?"Itens do material dela sobre o tema:\n"+its+"\n":""}${subs?"Subtemas do edital relacionados:\n"+subs:""}`;
 const ctl=new AbortController();
 try{const d=await expGerar(id,ctx,ctl);const o={q,em:today(),d};await eSave(id,o);QRUN[id]=0;qIdxSet(id,{t:q,tipo:"q",em:today()});toast("Explicação salva.");
  if(CUR===id)vQ(id,o);}
 catch(e){QRUN[id]=0;const m=aiErr(e);const bx=EXPBOX[id];if(CUR===id&&bx&&document.contains(bx)){bx.innerHTML=`<div class="card"><p style="margin:0 0 10px">${esc(m||"Geração cancelada.")}</p><button class="btn sm acc" id="qRetry">Tentar de novo</button></div>`;$("#qRetry").onclick=()=>qGerar(id,q,bx);}}
 finally{QRUN[id]=0;}}

async function vQ(id,pre){
 app.innerHTML=`<div class="xp"><div class="lrow"><a class="btn sm ghost" href="#explicacoes">← Explicações salvas</a></div><div id="qHead"></div><div id="xBox" class="xp"><div class="card"><span class="spin"></span>Carregando…</div></div></div>`;
 const head=q=>{$("#qHead").innerHTML=`<span class="mono muted">Pesquisa</span><h2 style="margin-top:6px">${esc(q)}</h2>`;};
 const box=$("#xBox");
 if(QPEND&&QPEND.id===id){const q=QPEND.q;QPEND=null;QTIT[id]=q;head(q);qGerar(id,q,box);return;}
 if(!pre&&QRUN[id]){head((qIdx()[id]||{}).t||QTIT[id]||"…");EXPBOX[id]=box;if(EXPDRAW[id])EXPDRAW[id]();return;}
 const o=pre||await eLoad2(id,n=>{if(CUR===id&&!(XV&&XV.open!=null))vQ(id,n);});if(CUR!==id)return;
 if(!o){head((qIdx()[id]||{}).t||"Explicação");box.innerHTML=`<div class="card empty">Esta explicação não existe mais. <a href="#explicacoes">Ver as salvas</a></div>`;return;}
 head(o.q);if(!qIdx()[id])qIdxSet(id,{t:o.q,tipo:"q",em:o.em||today()});
 xpShow(id,o,`<p class="mono muted" style="margin:0">Gerada pelo Claude em ${esc(fmt(o.em))}. Fica salva até você apagar. Referências marcadas com "conferir" precisam ser checadas na fonte. <button class="btn sm ghost" id="qDel">Apagar explicação</button></p>`,
  bx=>{$("#qDel",bx).onclick=()=>askOk("Apagar esta explicação, com seus grifos e dicas? Não dá para desfazer.","Apagar").then(async ok=>{if(!ok)return;await eDel(id);toast("Explicação apagada.");location.hash="explicacoes";});});}
function vExplicacoes(){const ix=qIdx();const ids=Object.keys(ix).sort((a,b)=>((ix[b].em||"")+b).localeCompare((ix[a].em||"")+a));
 const grp=(tipo,tit,vazio)=>{const L=ids.filter(id=>ix[id].tipo===tipo);return `<section class="sec"><h3 style="margin-bottom:10px">${tit} <span class="mono muted">${L.length}</span></h3>${L.length?`<div class="dlist">${L.map(id=>`<div class="drow xrow"><a href="#${esc(id)}" data-x="${esc(id)}" class="tt"><b>${esc(ix[id].t)}</b><span>salva em ${esc(fmt(ix[id].em||today()))}</span></a><button class="btn sm ghost" data-del="${esc(id)}">Apagar</button></div>`).join("")}</div>`:`<div class="card empty">${vazio}</div>`}</section>`;};
 app.innerHTML=`<div class="head"><h2>Explicações salvas</h2><span class="mono muted">ficam salvas até você apagar</span></div>
 <p class="muted" style="margin:6px 0 0">Nas explicações você grifa com as mesmas cores dos normativos e inclui dicas e a sua própria explicação em cada trecho.</p>
 ${grp("q","Pesquisas",`Nenhuma ainda. Use o campo "Pesquisar" na barra lateral; quando não houver fonte no site, o Claude gera a explicação.`)}
 ${grp("x","Subtemas",`Nenhuma ainda. Abra um subtema em "Matérias" na barra lateral e toque em "Gerar explicação".`)}`;
 $$("[data-x]",app).forEach(a=>a.addEventListener("click",()=>{XFROM="#explicacoes";}));
 $$("[data-del]",app).forEach(b=>b.onclick=()=>askOk(`Apagar a explicação "${ix[b.dataset.del].t}", com seus grifos e dicas?`,"Apagar").then(async ok=>{if(!ok)return;await eDel(b.dataset.del);toast("Explicação apagada.");vExplicacoes();}));}
// ---------- CADERNO DE ANOTAÇÕES ----------
// Uma ficha por assunto, ou ficha geral da matéria. S.notas guarda o índice (f), o início da rodada de revisão por prova (rod) e a data do último backup (bk).
// O texto de cada ficha ({r: resumo-base, e: entradas, t}) fica no documento próprio nota-<id>, como as explicações, porque são textos longos.
const NSIT={rascunho:"Rascunho",pronto:"Pronto"};
const NID=/^nota-(k-[A-Za-z0-9]+|g-[a-z0-9]+)$/;
const NDOC={},NF={sit:"todas",prova:"todas",mat:"",q:""},NVISTO=new Set();
let NC=null,NSUJO=false,NDEB=null,NEDIT=null,NREVF="pendentes",NSEL={m:"",k:null,t:""},NALL=null;
const nIdx=()=>(S.notas&&S.notas.f)||{};
// nos seletores, ordem alfabética: são muitas matérias, e a ordem do cronograma não ajuda a achar
const NMATS=MATS.slice().sort((a,b)=>a.localeCompare(b,"pt"));
const nTit=x=>x.k&&BYKEY[x.k]?BYKEY[x.k].sub:(x.t||"Sem título");
const nPs=x=>x.k&&BYKEY[x.k]?BYKEY[x.k].ps:PIDS.filter(p=>ROWS.some(r=>r.mat===x.m&&r.ps.includes(p)));
const nChips=ps=>ps.map(p=>`<span class="chip c-${p}">${esc(pRot(p))}</span>`).join("");
const nDia=ms=>{const d=new Date(ms);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};
const nHora=()=>{const d=new Date();return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");};
const nOrdem=(a,b)=>{const f=nIdx(),x=f[a],y=f[b],ma=MATS.indexOf(x.m),mb=MATS.indexOf(y.m);if(ma!==mb)return (ma<0?999:ma)-(mb<0?999:mb);return (x.k||"zz").localeCompare(y.k||"zz")||nTit(x).localeCompare(nTit(y));};
function nPut(id,v){const f=Object.assign({},nIdx());if(v)f[id]=Object.assign({},f[id],v);else delete f[id];S.notas=Object.assign({},S.notas,{f});save("notas");}
function nConf(v){S.notas=Object.assign({},S.notas,v);save("notas");}
function nBase(id){const x=nIdx()[id];if(x)return x;if(id.startsWith("nota-k-")){const k=id.slice(7),r=BYKEY[k];if(r)return {m:r.mat,k,t:r.sub,st:"rascunho",em:today()};}return null;}
const nDataOk=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s))?String(s):today();
const nDocOk=d=>({r:String((d&&d.r)||""),e:(Array.isArray(d&&d.e)?d.e:[]).filter(x=>x&&typeof x==="object"&&x.txt).map((x,i)=>({id:String(x.id||"e"+i),txt:String(x.txt),fonte:String(x.fonte||""),em:nDataOk(x.em),ok:!!x.ok})),t:+(d&&d.t)||0});
// devolve null se o índice conhece a ficha e o texto não veio: abrir vazio poderia apagar o que está salvo
async function nLoad(id){const x=nIdx()[id];if(NDOC[id]&&(!x||NDOC[id].t>=(x.at||0)))return NDOC[id];
 let loc=null,net=null;try{const raw=localStorage.getItem(LKEY+"-"+id);if(raw)loc=nDocOk(JSON.parse(raw));}catch(e){}
 if(DB){try{const sn=await leiTO(DB.doc("estado/"+id).get(),8000);if(sn&&sn.exists)net=nDocOk(sn.data());}catch(e){}}
 const d=net&&(!loc||net.t>=loc.t)?net:loc;
 if(d){NDOC[id]=d;if(d===net){try{localStorage.setItem(LKEY+"-"+id,JSON.stringify(d));}catch(e){}}return d;}
 return x?null:nDocOk(null);}
function nLoadAll(){if(!NALL)NALL=Promise.all(Object.keys(nIdx()).map(id=>nLoad(id).catch(()=>null))).finally(()=>{NALL=null;});return NALL;}
async function nSave(id,doc){doc.t=Date.now();NDOC[id]=doc;const txt=JSON.stringify(doc);let local=true,nuvem=null;
 try{localStorage.setItem(LKEY+"-"+id,txt);}catch(e){local=false;}
 if(DB){try{await DB.doc("estado/"+id).set(JSON.parse(txt));nuvem=true;}catch(e){nuvem=false;}}
 return {ok:local||nuvem===true,local,nuvem};}
function nStatus(r){const el=$("#nSt");if(!el)return;
 if(!r.ok){el.textContent="NÃO SALVO: copie o texto e exporte um backup";el.classList.add("late");toast("Não foi possível salvar a ficha.");return;}
 el.classList.remove("late");el.textContent=r.nuvem===true?`salvo na nuvem às ${nHora()}`:r.nuvem===false?`salvo só neste aparelho às ${nHora()}; a nuvem falhou`:`salvo neste navegador às ${nHora()}`;}
async function nGrava(id,doc,tent){const r=await nSave(id,doc);if(NC&&NC.id===id)nStatus(r);
 if(r.nuvem===false&&(tent||0)<3)setTimeout(()=>{if(NDOC[id]===doc)nGrava(id,doc,(tent||0)+1);},4000);return r;}
function nRastroTxt(x){if(!x||!x.at)return "";return `criada em ${fmt(x.em)} · atualizada em ${fmt(nDia(x.at))}${x.nr?` · revisada ${x.nr} ${x.nr===1?"vez":"vezes"}, a última em ${fmt(nDia(x.rv))}`:" · ainda não revisada"}`;}
function nCommit(){clearTimeout(NDEB);NSUJO=false;if(!NC)return Promise.resolve();const {id,doc}=NC,x=nBase(id);if(!x)return Promise.resolve();
 const c=doc.r.trim().length,st=x.st==="pronto"&&!c?"rascunho":x.st;
 nPut(id,Object.assign({},x,{st,at:Date.now(),c,n:doc.e.filter(e=>!e.ok).length}));
 // sem o banco, o índice mora no navegador: se ele não couber, a ficha sumiria da lista ao recarregar
 let idxOk=true;if(!DB){try{localStorage.setItem(LKEY,JSON.stringify(S));}catch(e){idxOk=false;}}
 const rast=$("#nRastro");if(rast)rast.textContent=nRastroTxt(nIdx()[id]);
 $$("[data-st]",app).forEach(b=>{const on=b.dataset.st===st;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);});
 return nGrava(id,doc).then(r=>{if(!idxOk&&NC&&NC.id===id)nStatus({ok:false});return r;});}
function nFlush(){if(NSUJO)nCommit();}
addEventListener("pagehide",nFlush);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")nFlush();});
const nVoltarDe=id=>{const k=id&&String(id).startsWith("nota-k-")?String(id).slice(7):null,r=k&&BYKEY[k];return `<a class="mono" href="#${r?"assunto-"+esc(k):"materias"}" style="color:var(--muted);text-decoration:none">← ${r?esc(r.sub):"Matérias"}</a>`;};

// ---- ficha ----
async function vNota(id){NC=null;NEDIT=null;
 if(NID.test(id)&&!nBase(id)&&DBWAIT){app.innerHTML=`${nVoltarDe(typeof id==="string"?id:null)}<div class="card empty" style="margin-top:12px">Abrindo a ficha…</div>`;
  const h=setInterval(()=>{if(CUR!==id){clearInterval(h);return;}if(!DBWAIT){clearInterval(h);setTimeout(()=>{if(CUR===id)vNota(id);},800);}},300);return;}
 if(!NID.test(id)||!nBase(id)){app.innerHTML=`${nVoltarDe(typeof id==="string"?id:null)}<div class="card empty" style="margin-top:12px">Ficha não encontrada.</div>`;return;}
 app.innerHTML=`${nVoltarDe(typeof id==="string"?id:null)}<div class="card empty" style="margin-top:12px">Abrindo a ficha…</div>`;
 const doc=await nLoad(id);if(CUR!==id)return;
 if(!doc){app.innerHTML=`${nVoltarDe(typeof id==="string"?id:null)}<div class="card empty" style="margin-top:12px"><p>Não consegui carregar o texto desta ficha. Recarregue a página para tentar de novo, ou importe um backup.</p><button class="btn sm ghost" id="nVazia">Recomeçar esta ficha do zero</button></div>`;
  $("#nVazia").onclick=()=>askOk("Recomeçar esta ficha do zero? O texto salvo dela será substituído na próxima gravação.","Recomeçar").then(ok=>{if(!ok)return;NC={id,doc:nDocOk(null)};nPaint();});return;}
 NC={id,doc};nPaint();nAposDB(id);}
// o banco pode chegar depois da abertura: traz a versão mais nova, ou envia a daqui se ela for a mais nova
function nAposDB(id){if(!DBWAIT)return;const h=setInterval(async()=>{if(!NC||NC.id!==id){clearInterval(h);return;}if(DBWAIT)return;clearInterval(h);if(!DB)return;
 const sn=await leiTO(DB.doc("estado/"+id).get(),8000).catch(()=>null);if(!sn||!NC||NC.id!==id)return;
 const n=sn.exists?nDocOk(sn.data()):null;
 if(n&&n.t>NC.doc.t){if(NSUJO||NC.doc.t){toast("Há uma versão desta ficha na nuvem. A sua continua aqui e será gravada na próxima edição.");return;}NC.doc=n;NDOC[id]=n;nPaint();}
 else if(NC.doc.t&&(!n||NC.doc.t>n.t))nGrava(id,NC.doc);},300);}
function nEntHTML(){const L=NC.doc.e.slice().reverse();if(!L.length)return `<p class="muted" style="margin:12px 0 0">Nada na entrada ainda.</p>`;
 return L.map(e=>`<div class="nent ${e.ok?"ok":""}" data-e="${esc(e.id)}"><div class="mono muted">${esc(fmt(e.em))}${e.fonte?" · "+esc(e.fonte):""}${e.ok?" · levada ao resumo":""}</div>
  ${NEDIT===e.id?`<textarea class="ta" data-n="edtxt" aria-label="Editar a anotação">${esc(e.txt)}</textarea><div class="nrow"><button class="btn sm acc" data-n="edok">Salvar</button><button class="btn sm ghost" data-n="edno">Cancelar</button></div>`
  :`<p class="ntxt">${esc(e.txt)}</p><div class="nrow"><button class="btn sm ghost" data-n="levar">${e.ok?"Levar de novo":"Levar ao resumo"}</button><button class="btn sm ghost" data-n="ed">Editar</button><button class="btn sm ghost" data-n="del">Apagar</button></div>`}</div>`).join("");}
function nPaint(){const {id,doc}=NC,x=nBase(id),salva=nIdx()[id];
 const nCont=()=>{const c=$("#nCont");if(c)c.textContent=`${doc.r.length} caracteres`;};
 app.innerHTML=`${nVoltarDe(typeof id==="string"?id:null)}
 <div class="head" style="margin-top:8px"><h2 id="nH">${esc(nTit(x))}</h2><span class="mono muted" id="nSt" role="status">${salva?"":"salva quando você escrever"}</span></div>
 <div class="nmeta">${nChips(nPs(x))}<span class="mono muted">${esc(x.m)}${x.k?" · "+esc(x.k):" · ficha geral"}</span></div>
 <p class="mono muted" id="nRastro" style="margin:6px 0 0">${esc(nRastroTxt(salva))}</p>
 ${x.k?"":`<label class="nlab" style="margin-top:12px">Título da ficha<input class="nin" id="nTitEd" value="${esc(x.t||"")}"></label>`}
 <div class="filters" role="group" aria-label="Situação da ficha" style="margin-top:12px">${Object.keys(NSIT).map(s=>`<button data-st="${s}" class="${x.st===s?"on":""}" aria-pressed="${x.st===s}">${NSIT[s]}</button>`).join("")}</div>
 <section class="sec"><div class="card"><div class="head"><h3>Resumo-base</h3><span class="mono muted" id="nCont"></span></div>
  <p class="muted" style="margin:6px 0 10px">Escreva com as suas palavras. É este texto que entra na revisão final.</p>
  <label class="vh" for="nResumo">Resumo-base</label><textarea class="ta nres" id="nResumo">${esc(doc.r)}</textarea></div></section>
 <section class="sec"><div class="card"><h3>Entrada</h3>
  <p class="muted" style="margin:6px 0 10px">Cole aqui o que veio de outros aplicativos, sem se preocupar com a organização. Depois, leve ao resumo-base o que valer.</p>
  <label class="vh" for="nEnt">Nova anotação</label><textarea class="ta" id="nEnt" placeholder="Anotação, explicação ou trecho de resumo"></textarea>
  <div class="nrow"><label class="vh" for="nEntFonte">Origem</label><input class="nin nfonte" id="nEntFonte" list="nFontes" placeholder="Origem (opcional)"><datalist id="nFontes">${FONTES.map(f=>`<option value="${esc(f)}">`).join("")}</datalist><button class="btn sm acc" id="nEntAdd">Adicionar</button></div>
  <div id="nEntLista">${nEntHTML()}</div></div></section>
 <section class="sec"><div class="nrow">${x.k?`<a class="btn sm ghost" href="#x-${esc(x.k)}">Explicação do assunto</a>`:""}<button class="btn sm ghost" id="nDel">Apagar ficha</button></div></section>`;
 nCont();
 $("#nResumo").addEventListener("input",e=>{doc.r=e.target.value;nCont();NSUJO=true;clearTimeout(NDEB);NDEB=setTimeout(nCommit,800);});
 const tit=$("#nTitEd");if(tit)tit.addEventListener("change",()=>{const t=tit.value.trim()||"Sem título";nPut(id,{t});$("#nH").textContent=t;nCommit();});
 $$("[data-st]",app).forEach(b=>b.onclick=()=>{if(b.dataset.st==="pronto"&&!doc.r.trim()){toast("Escreva o resumo-base antes de marcar como pronto.");return;}nPut(id,Object.assign({},nBase(id),{st:b.dataset.st}));nCommit();});
 const lista=()=>{$("#nEntLista").innerHTML=nEntHTML();};
 $("#nEntAdd").onclick=()=>{const t=$("#nEnt"),txt=t.value.trim();if(!txt){toast("Cole ou escreva a anotação primeiro.");t.focus();return;}
  doc.e.push({id:Date.now().toString(36),txt,fonte:$("#nEntFonte").value.trim(),em:today(),ok:false});t.value="";lista();nCommit();};
 $("#nEntLista").addEventListener("click",e=>{const b=e.target.closest("[data-n]"),w=e.target.closest("[data-e]");if(!b||!w)return;const ent=doc.e.find(x=>x.id===w.dataset.e);if(!ent)return;const a=b.dataset.n;
  if(a==="levar"){doc.r=doc.r.trim()?doc.r.trimEnd()+"\n\n"+ent.txt:ent.txt;ent.ok=true;$("#nResumo").value=doc.r;nCont();lista();nCommit();toast("Levada ao resumo-base.");}
  else if(a==="ed"){NEDIT=ent.id;lista();}
  else if(a==="edno"){NEDIT=null;lista();}
  else if(a==="edok"){const v=$("[data-n=edtxt]",w).value.trim();if(!v){toast("O texto não pode ficar vazio.");return;}ent.txt=v;NEDIT=null;lista();nCommit();}
  else if(a==="del")askOk("Apagar esta anotação da entrada?","Apagar").then(ok=>{if(!ok)return;doc.e=doc.e.filter(x=>x!==ent);lista();nCommit();});});
 $("#nDel").onclick=()=>askOk(`Apagar a ficha "${nTit(x)}", com o resumo-base e as entradas? Isso não pode ser desfeito.`,"Apagar").then(async ok=>{if(!ok)return;
  clearTimeout(NDEB);NSUJO=false;NC=null;delete NDOC[id];try{localStorage.removeItem(LKEY+"-"+id);}catch(e){}if(DB){try{await DB.doc("estado/"+id).delete();}catch(e){}}nPut(id,null);toast("Ficha apagada.");location.hash="caderno";});}

// ---- aba: cobertura, abrir ficha, lista e backup ----
const nRowsProva=P=>ROWS.filter(r=>r.t==="Questões"&&r.k&&(P==="todas"||r.ps.includes(P)));
const nStDe=k=>(nIdx()["nota-k-"+k]||{}).st;
function nCobHTML(P){const L=nRowsProva(P),pr=L.filter(r=>nStDe(r.k)==="pronto").length,ra=L.filter(r=>nStDe(r.k)==="rascunho").length,fa=L.filter(r=>isDone(r.id)&&nStDe(r.k)!=="pronto").length;
 return `<div class="card"><div class="head"><span class="chip c-${P}">${esc(pRot(P))}</span><a class="btn sm ghost" href="#caderno-rev-${P}">Revisão final</a></div>
  <div class="bar2" style="margin-top:10px"><i style="width:${L.length?pr/L.length*100:0}%;background:${PCOL[P]}"></i></div>
  <p style="margin:8px 0 0"><b>${pr} de ${L.length}</b> assuntos com resumo pronto</p>
  <p class="mono muted" style="margin:4px 0 0">${ra} em rascunho${fa?` · <button class="more" data-nfalta="${P}">${fa} ${fa===1?"concluído":"concluídos"} sem resumo</button>`:" · nenhum concluído sem resumo"}</p></div>`;}
function nFormHTML(){const L=ROWS.filter(r=>r.t==="Questões"&&r.k&&r.mat===NSEL.m);if(NSEL.k===null||(NSEL.k&&!L.some(r=>r.k===NSEL.k)))NSEL.k=L.length?L[0].k:"";
 const marca=k=>{const s=nStDe(k);return s==="pronto"?"✓ ":s==="rascunho"?"• ":"";};const tem=NSEL.k&&nIdx()["nota-k-"+NSEL.k];
 return `<label class="nlab">Matéria<select class="sel" id="nMat">${NMATS.map(m=>`<option value="${esc(m)}" ${m===NSEL.m?"selected":""}>${esc(m)}</option>`).join("")}</select></label>
 <label class="nlab">Assunto<select class="sel" id="nAss">${L.map(r=>`<option value="${esc(r.k)}" ${r.k===NSEL.k?"selected":""}>${marca(r.k)}${esc(r.sub)}</option>`).join("")}<option value="" ${NSEL.k===""?"selected":""}>Geral da matéria (título livre)</option></select></label>
 ${NSEL.k===""?`<label class="nlab">Título da ficha<input class="nin" id="nTit" value="${esc(NSEL.t)}" placeholder="Ex.: quadro comparativo"></label>`:""}
 <button class="btn acc" id="nAbrir">${tem?"Abrir ficha":"Criar ficha"}</button>`;}
const nTextoBusca=(id,x)=>{const d=NDOC[id];return nTit(x)+" "+x.m+" "+(x.k||"")+(d?" "+d.r+" "+d.e.map(e=>e.txt+" "+e.fonte).join(" "):"");};
function nListaHTML(){const f=nIdx(),q=gNorm(NF.q).trim().split(/\s+/).filter(Boolean),casa=t=>{const n=gNorm(t);return q.every(w=>n.includes(w));};
 if(NF.sit==="falta"){const L=nRowsProva(NF.prova).filter(r=>isDone(r.id)&&nStDe(r.k)!=="pronto"&&(!NF.mat||r.mat===NF.mat)&&casa(r.sub+" "+r.mat+" "+r.k));
  if(!L.length)return `<div class="card empty">Nenhum assunto concluído sem resumo neste filtro.</div>`;
  return `<div class="dlist">${L.map(r=>`<a class="drow" href="#nota-k-${esc(r.k)}"><span class="tt"><b>${esc(r.sub)}</b><span>${esc(r.mat)} · ${esc(r.k)} · ${nStDe(r.k)==="rascunho"?"em rascunho":"sem ficha"}</span></span><span class="nmeta" style="margin:0">${nChips(r.ps)}</span></a>`).join("")}</div>`;}
 const ids=Object.keys(f).filter(id=>{const x=f[id];return (NF.sit==="todas"||x.st===NF.sit)&&(NF.prova==="todas"||nPs(x).includes(NF.prova))&&(!NF.mat||x.m===NF.mat)&&casa(nTextoBusca(id,x));}).sort(nOrdem);
 if(!ids.length)return `<div class="card empty">${Object.keys(f).length?"Nenhuma ficha neste filtro.":"Nenhuma ficha ainda. Escolha a matéria acima para criar a primeira."}</div>`;
 const grupos=[...new Set(ids.map(id=>f[id].m))];
 return grupos.map(m=>`<h4 class="ngrp">${esc(m)}</h4><div class="dlist">${ids.filter(id=>f[id].m===m).map(id=>{const x=f[id];return `<a class="drow" href="#${esc(id)}"><span class="tt"><b>${esc(nTit(x))}</b><span>${x.k?esc(x.k)+" · ":"Geral · "}${esc(NSIT[x.st]||"")}${x.at?" · atualizada em "+esc(fmt(nDia(x.at))):""}${x.n?` · ${x.n} na entrada`:""}${x.nr?` · revisada ${x.nr} ${x.nr===1?"vez":"vezes"}`:""}</span></span><span class="nmeta" style="margin:0">${nChips(nPs(x))}</span></a>`;}).join("")}</div>`).join("");}
function vCaderno(){NC=null;const f=nIdx(),ids=Object.keys(f),pr=ids.filter(i=>f[i].st==="pronto").length;if(!MATS.includes(NSEL.m))NSEL.m=NMATS[0]||"";
 const bk=S.notas&&S.notas.bk,atras=ids.length&&(!bk||diffD(today(),bk)>=7);
 const sits=[["todas","Todas"],["rascunho","Rascunho"],["pronto","Pronto"],["falta","Falta resumo"]];
 app.innerHTML=`<div class="head"><h2>Caderno de anotações</h2><span class="mono muted">${ids.length} ${ids.length===1?"ficha":"fichas"} · ${pr} ${pr===1?"pronta":"prontas"}</span></div>${eaCadernoCard()}
 <p class="muted" style="margin:6px 0 0;max-width:75ch">Cole o que vier de fora na Entrada e escreva o resumo-base com as suas palavras. Só o que estiver pronto entra na revisão final.</p>
 <section class="sec"><h3 style="margin-bottom:10px">Cobertura</h3><div class="ncob" id="nCob">${PIDS.map(nCobHTML).join("")}</div></section>
 <section class="sec"><div class="card"><h3 style="margin-bottom:10px">Abrir uma ficha</h3><div class="nform" id="nForm">${nFormHTML()}</div></div></section>
 <section class="sec"><h3 style="margin-bottom:10px">Fichas</h3>
  <div class="filters" id="nFS">${sits.map(([k,l])=>`<button data-sit="${k}" class="${NF.sit===k?"on":""}" aria-pressed="${NF.sit===k}">${l}</button>`).join("")}</div>
  <div class="nform" style="margin:10px 0 12px"><label class="nlab">Prova<select class="sel" id="nFP"><option value="todas">Todas</option>${PIDS.map(p=>`<option value="${p}" ${NF.prova===p?"selected":""}>${esc(pRot(p))}</option>`).join("")}</select></label>
  <label class="nlab">Matéria<select class="sel" id="nFM"><option value="">Todas</option>${NMATS.map(m=>`<option value="${esc(m)}" ${NF.mat===m?"selected":""}>${esc(m)}</option>`).join("")}</select></label>
  <label class="nlab">Buscar no caderno<input class="nin" id="nBusca" value="${esc(NF.q)}" placeholder="Palavra do título ou do texto"></label></div>
  <div id="nLista">${nListaHTML()}</div></section>
 <section class="sec"><div class="card"><h3>Backup</h3>
  <p class="${atras?"":"muted"}" style="margin:6px 0 10px">${DB?"As fichas ficam na nuvem; o backup é uma cópia extra sua.":"Neste endereço, as fichas ficam só neste navegador: limpar os dados do navegador apaga tudo. Exporte um backup com frequência."} Último backup: ${bk?esc(fmt(bk)):"nenhum"}.</p>
  <div class="nrow"><button class="btn sm ghost" id="nExport">Exportar backup</button><label class="btn sm ghost" for="nImport">Importar backup</label><input id="nImport" type="file" accept="application/json,.json" class="vh"></div></div></section>`;
 const listar=()=>{$("#nLista").innerHTML=nListaHTML();};
 const form=()=>{$("#nForm").innerHTML=nFormHTML();ligaForm();};
 const ligaForm=()=>{$("#nMat").onchange=e=>{NSEL.m=e.target.value;NSEL.k=null;form();};$("#nAss").onchange=e=>{NSEL.k=e.target.value;form();};
  const t=$("#nTit");if(t)t.oninput=()=>{NSEL.t=t.value;};
  $("#nAbrir").onclick=()=>{if(NSEL.k){location.hash="nota-k-"+NSEL.k;return;}const tt=NSEL.t.trim();if(!tt){toast("Dê um título à ficha geral.");if(t)t.focus();return;}
   const id="nota-g-"+Date.now().toString(36),doc=nDocOk(null);NSEL.t="";NDOC[id]=doc;nPut(id,{m:NSEL.m,t:tt,st:"rascunho",em:today(),at:Date.now(),c:0,n:0});nSave(id,doc).finally(()=>{location.hash=id;});};};
 ligaForm();
 $$("[data-sit]",app).forEach(b=>b.onclick=()=>{NF.sit=b.dataset.sit;$$("[data-sit]",app).forEach(x=>{const on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-pressed",on);});listar();});
 $$("[data-nfalta]",app).forEach(b=>b.onclick=()=>{NF.sit="falta";NF.prova=b.dataset.nfalta;NF.mat="";NF.q="";vCaderno();const l=$("#nFS");if(l)l.scrollIntoView({block:"start"});});
 $("#nFP").onchange=e=>{NF.prova=e.target.value;listar();};$("#nFM").onchange=e=>{NF.mat=e.target.value;listar();};
 $("#nBusca").oninput=e=>{NF.q=e.target.value;listar();if(NF.q.trim())nLoadAll().then(()=>{if(CUR==="caderno"&&$("#nLista"))listar();});};
 $("#nExport").onclick=nExportar;
 $("#nImport").onchange=e=>{const a=e.target.files[0];e.target.value="";if(a)nImportar(a);};}

// ---- backup ----
const NBK="caderno-anotacoes";
async function nExportar(){const f=nIdx(),ids=Object.keys(f);if(!ids.length){toast("Ainda não há fichas para exportar.");return;}
 const lidos=await Promise.all(ids.map(id=>nLoad(id).catch(()=>null)));if(lidos.some(d=>!d)){toast("Não consegui carregar todas as fichas. O backup não foi gerado; tente de novo.");return;}
 const docs={};ids.forEach((id,i)=>{docs[id]=lidos[i];});
 const url=URL.createObjectURL(new Blob([JSON.stringify({app:NBK,v:1,em:new Date().toISOString(),f,docs},null,1)],{type:"application/json"}));
 const a=document.createElement("a");a.href=url;a.download=`caderno-${CFG.id||"estudos"}-${today()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
 nConf({bk:today()});toast(`Backup gerado com ${ids.length} ${ids.length===1?"ficha":"fichas"}.`);if(CUR==="caderno")vCaderno();}
function nMetaOk(id,x){if(!NID.test(id)||!x||typeof x!=="object"||typeof x.m!=="string"||!x.m)return null;const k=id.startsWith("nota-k-")?id.slice(7):null;
 const o={m:x.m,t:String(x.t||""),st:NSIT[x.st]?x.st:"rascunho",em:nDataOk(x.em),at:+x.at||Date.now(),c:+x.c||0,n:+x.n||0};if(k)o.k=k;if(+x.rv)o.rv=+x.rv;if(+x.nr)o.nr=+x.nr;return o;}
async function nImportar(arq){let d=null;try{d=JSON.parse(await arq.text());}catch(e){}
 if(!d||d.app!==NBK||!d.f||typeof d.f!=="object"||!d.docs||typeof d.docs!=="object"){toast("Este arquivo não é um backup do caderno.");return;}
 const cur=nIdx(),novas=[],trocas=[];let iguais=0;
 Object.keys(d.f).forEach(id=>{const x=nMetaOk(id,d.f[id]);if(!x||!d.docs[id])return;if(!cur[id])novas.push([id,x]);else if(x.at>(cur[id].at||0))trocas.push([id,x]);else iguais++;});
 if(!novas.length&&!trocas.length){toast(iguais?"O caderno já está igual ou mais novo que este backup.":"Nenhuma ficha válida neste arquivo.");return;}
 const ok=await askOk(`Importar este backup? ${novas.length} ${novas.length===1?"ficha nova":"fichas novas"}; ${trocas.length} ${trocas.length===1?"mais recente substitui a daqui":"mais recentes substituem as daqui"}; ${iguais} ${iguais===1?"fica":"ficam"} como ${iguais===1?"está":"estão"}.`,"Importar");if(!ok)return;
 const L=novas.concat(trocas),f=Object.assign({},nIdx());L.forEach(([id,x])=>{f[id]=x;});S.notas=Object.assign({},S.notas,{f});save("notas");
 const rs=await Promise.all(L.map(([id])=>nSave(id,nDocOk(d.docs[id]))));
 toast(rs.every(r=>r.ok)?`${L.length} ${L.length===1?"ficha importada":"fichas importadas"}.`:"Algumas fichas não couberam no armazenamento.");if(CUR==="caderno")vCaderno();}

// ---- revisão final ----
function nProntas(P){const f=nIdx();return Object.keys(f).filter(id=>f[id].st==="pronto"&&nPs(f[id]).includes(P)).sort(nOrdem);}
function vNotaRev(P){NC=null;if(!PIDS.includes(P)){location.hash="caderno";return;}
 const f=nIdx(),rod=((S.notas&&S.notas.rod)||{})[P]||0,L=nProntas(P),feita=id=>(f[id].rv||0)>rod,nf=L.filter(feita).length;
 const faltam=nRowsProva(P).filter(r=>nStDe(r.k)!=="pronto").length,vis=NREVF==="pendentes"?L.filter(id=>!feita(id)):L;
 const grupos=[...new Set(vis.map(id=>f[id].m))];
 app.innerHTML=`${nVoltarDe(typeof id==="string"?id:null)}<div class="head" style="margin-top:8px"><h2>Revisão final · ${esc(pRot(P))}</h2><span class="mono muted">${nf} de ${L.length} ${L.length===1?"revisada":"revisadas"} nesta rodada</span></div>
 <div class="bar2" style="margin-top:10px"><i style="width:${L.length?nf/L.length*100:0}%;background:${PCOL[P]}"></i></div>
 <p class="muted" style="margin:10px 0 0;max-width:75ch">Tente lembrar antes de abrir cada resumo. Reler sem tentar lembrar rende bem menos.${faltam?` Ainda ${faltam===1?"falta":"faltam"} ${faltam} ${faltam===1?"assunto":"assuntos"} desta prova sem resumo pronto.`:""}</p>
 <div class="nrow" style="margin-top:12px"><div class="filters">${[["pendentes","Pendentes"],["todas","Todas"]].map(([k,l])=>`<button data-rf="${k}" class="${NREVF===k?"on":""}" aria-pressed="${NREVF===k}">${l}</button>`).join("")}</div>
  <button class="btn sm ghost" id="nImprimir">Imprimir</button><button class="btn sm ghost" id="nRodada">Nova rodada</button></div>
 <div style="margin-top:12px">${vis.length?grupos.map(m=>`<h4 class="ngrp">${esc(m)}</h4>${vis.filter(id=>f[id].m===m).map(id=>{const x=f[id],ab=NVISTO.has(id);return `<div class="card nrev" data-id="${esc(id)}"><div class="head"><b>${esc(nTit(x))}</b>${feita(id)?`<span class="stamp ok">Revisada</span>`:""}</div>
  ${ab?`<p class="ntxt" style="margin:10px 0 0">${esc((NDOC[id]||{}).r||"")}</p><div class="nrow"><button class="btn sm acc" data-n="revisada">Marcar como revisada</button><button class="btn sm ghost" data-n="ocultar">Esconder</button><a class="btn sm ghost" href="#${esc(id)}">Editar ficha</a></div>`
  :`<div class="nrow"><button class="btn sm acc" data-n="mostrar">Mostrar resumo</button></div>`}</div>`;}).join("")}`).join(""):`<div class="card empty">${L.length?"Você revisou todas as fichas prontas desta rodada.":"Nenhuma ficha pronta para esta prova ainda."}</div>`}</div>`;
 const y=()=>window.scrollY;
 $$("[data-rf]",app).forEach(b=>b.onclick=()=>{NREVF=b.dataset.rf;vNotaRev(P);});
 $("#nImprimir").onclick=()=>nImprimir(P,L);
 $("#nRodada").onclick=()=>askOk(`Começar uma nova rodada de revisão de ${pRot(P)}? As fichas voltam a aparecer como pendentes; a contagem de revisões continua.`,"Começar").then(ok=>{if(!ok)return;nConf({rod:Object.assign({},(S.notas&&S.notas.rod)||{},{[P]:Date.now()})});NVISTO.clear();vNotaRev(P);});
 $$(".nrev",app).forEach(c=>c.addEventListener("click",async e=>{const b=e.target.closest("[data-n]");if(!b)return;const id=c.dataset.id,a=b.dataset.n,p=y();
  if(a==="mostrar"){b.disabled=true;const d=await nLoad(id).catch(()=>null);if(CUR!=="caderno-rev-"+P)return;if(!d){b.disabled=false;toast("Não consegui carregar este resumo. Tente de novo.");return;}NVISTO.add(id);}
  else if(a==="ocultar")NVISTO.delete(id);
  else if(a==="revisada"){const x=nIdx()[id];nPut(id,{rv:Date.now(),nr:(x.nr||0)+1});NVISTO.delete(id);toast("Revisão registrada.");}
  vNotaRev(P);window.scrollTo(0,p);}));}
async function nImprimir(P,L){if(!L.length){toast("Nenhuma ficha pronta para imprimir.");return;}
 const lidos=await Promise.all(L.map(id=>nLoad(id).catch(()=>null)));if(lidos.some(d=>!d)){toast("Não consegui carregar todas as fichas. Tente de novo.");return;}
 const f=nIdx(),antigo=$("#nPrint");if(antigo)antigo.remove();const box=document.createElement("div");box.id="nPrint";
 const grupos=[...new Set(L.map(id=>f[id].m))];
 box.innerHTML=`<h1>Revisão final · ${esc(pRot(P))}</h1>${grupos.map(m=>`<h2>${esc(m)}</h2>${L.map((id,i)=>f[id].m===m?`<section><h3>${esc(nTit(f[id]))}</h3><p class="ntxt">${esc(lidos[i].r)}</p></section>`:"").join("")}`).join("")}`;
 document.body.appendChild(box);const fim=()=>{box.remove();removeEventListener("afterprint",fim);};addEventListener("afterprint",fim);window.print();}

/*{{TABULEIRO}}*/
// ---------- Matérias na barra lateral ----------
const SIDEOPEN=new Set();const TKU=[...new Set(TOPK)].sort();
const PORD={P1:0,P2:1,P3:2};
function renderSideMats(){const el=$("#smatList");if(!el)return;const ix=qIdx();
 const pcOf=m=>BYKEY[TKU.find(k=>BYKEY[k].mat===m)].pc;const mats=MATS.slice().sort((a,b)=>(PORD[pcOf(a)]??9)-(PORD[pcOf(b)]??9));
 const html=mats.map(m=>{const ks=TKU.filter(k=>BYKEY[k].mat===m);const nd=ks.filter(k=>isDone(BYKEY[k].id)).length;
  return `<details class="mfold"${SIDEOPEN.has(m)?" open":""} data-m="${esc(m)}"><summary><span class="mfi" aria-hidden="true"></span><span class="mft">${esc(m)}</span><span class="mono mfc">${pcOf(m)} · ${nd}/${ks.length}</span></summary><ol class="mfl">${ks.map(k=>{const r=BYKEY[k];
   return `<li><a href="#x-${k}" data-k="${k}"${CUR==="x-"+k?' class="on"':""}><span class="mfn">${esc(k.replace(/^\D+/,""))}</span><span class="mfs">${esc(r.sub)}</span>${isDone(r.id)?'<i class="mfok" title="Aula concluída">✓</i>':""}${ix[xKey(k)]?'<i class="mfx" title="Explicação salva"></i>':""}</a></li>`;}).join("")}</ol></details>`;}).join("");
 if(el._h!==html){el.innerHTML=html;el._h=html;}}
(()=>{const el=$("#smatList");if(!el)return;
 el.addEventListener("toggle",e=>{const d=e.target;if(!d.matches||!d.matches("details.mfold"))return;if(d.open)SIDEOPEN.add(d.dataset.m);else SIDEOPEN.delete(d.dataset.m);el._h=null;},true);
 el.addEventListener("click",e=>{const a=e.target.closest("a[data-k]");if(a){XFROM=location.hash&&!location.hash.startsWith("#x-")?location.hash:XFROM;XAUTO=false;}});
 addEventListener("hashchange",()=>setTimeout(()=>{const k=(location.hash.match(/^#x-(.+)$/)||[])[1];if(k&&BYKEY[k])SIDEOPEN.add(BYKEY[k].mat);el._h=null;renderSideMats();},0));
 renderSideMats();})();
// ---------- Pesquisa global ----------
const gNorm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
let GLEI=null,GLOAD=null,GDONE=false;
function gLeiAll(){if(!GLOAD)GLOAD=Promise.all(LEI_IDX.map(m=>leiData(m.id).catch(()=>null))).then(()=>{GLEI=null;GDONE=true;});return GLOAD;}
function gLeiIdx(){if(GLEI)return GLEI;const idx=[];let falta=0;
 LEI_IDX.forEach(m=>{const d=LDATA[m.id];if(!d){falta++;return;}d.b.forEach(([k,t],i)=>{if(k[0]!=="h"&&t)idx.push({id:m.id,sig:m.sig,i,txt:t,n:gNorm(t)});});});
 if(!falta||GDONE)GLEI=idx;else gLeiAll().then(()=>{const q=$("#gq"),r=$("#gres");if(q&&r&&!r.hidden&&q.value.trim().length>1)gRender(q.value);});
 return idx;}
function gBusca(q){const nq=gNorm(q).trim();const T=nq.split(/\s+/).filter(w=>w.length>1||/\d/.test(w));
 const out={subs:[],lei:[],cards:[],exps:[],notas:[]};if(!T.length)return out;
 const sc=n=>{if(!T.every(w=>n.includes(w)))return 0;let s=1;if(n.includes(nq))s+=3;T.forEach(w=>{if(new RegExp("(^|[^a-z0-9])"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)").test(n))s+=1;});return s;};
 TKU.forEach(k=>{const r=BYKEY[k];const s=sc(gNorm(k+" "+r.mat+" "+r.sub));if(s)out.subs.push({s,k,r});});
 const nx=nIdx();Object.keys(nx).forEach(id=>{const s=sc(gNorm(nTextoBusca(id,nx[id])));if(s)out.notas.push({s,id,t:nTit(nx[id]),m:nx[id].m,txt:NDOC[id]?NDOC[id].r:""});});
 const ix=qIdx();Object.keys(ix).forEach(id=>{const s=sc(gNorm(ix[id].t));if(s)out.exps.push({s,id,t:ix[id].t});});
 ALLC.forEach(c=>{const s=sc(gNorm(c.s+" "+c.m));if(s)out.cards.push({s,c});});
 gLeiIdx().forEach(b=>{const s=sc(b.n);if(s)out.lei.push(Object.assign({s:s+(b.txt.length<400?0.5:0)},b));});
 Object.values(out).forEach(L=>L.sort((a,b)=>b.s-a.s));
 const cnt={},first=[],rest=[];out.lei.forEach(h=>{cnt[h.id]=(cnt[h.id]||0)+1;(cnt[h.id]<=2?first:rest).push(h);});out.lei=first.concat(rest);return out;}
function gSnip(txt,q){const T=gNorm(q).split(/\s+/).filter(Boolean);const n=gNorm(txt);let p=-1;T.some(w=>{p=n.indexOf(w);return p>=0;});
 const a=Math.max(0,p-60),s=(a?"…":"")+txt.slice(a,a+190)+(a+190<txt.length?"…":"");
 const ns=gNorm(s);let out="",last=0;const marks=[];T.forEach(w=>{if(w.length<2)return;let i=ns.indexOf(w);while(i>=0){marks.push([i,i+w.length]);i=ns.indexOf(w,i+w.length);}});
 marks.sort((x,y)=>x[0]-y[0]);marks.forEach(([x,y])=>{if(x<last)return;out+=esc(s.slice(last,x))+"<mark>"+esc(s.slice(x,y))+"</mark>";last=y;});return out+esc(s.slice(last));}
let GRES=null;
function gRender(q){const box=$("#gres");if(!box)return;q=q.trim();if(q.length<2){box.hidden=true;box.innerHTML="";GRES=null;return;}
 const H=GRES=gBusca(q);const carregando=!GDONE&&!GLEI;const tot=H.subs.length+H.lei.length+H.cards.length+H.exps.length+H.notas.length;
 const sec=(tit,n,rows)=>n?`<div class="gsec"><div class="gst">${tit}<span class="mono">${n}</span></div>${rows}</div>`:"";
 const gen=`<button class="ggen" data-g="gen"><b>✦ Gerar explicação sobre “${esc(q)}”</b><span>${tot?"O Claude explica usando as fontes acima. Fica salva até você apagar.":"Nada encontrado no site. O Claude explica e a explicação fica salva até você apagar."}</span></button>`;
 box.innerHTML=(carregando?`<p class="gnone"><span class="spin"></span>Carregando o texto dos normativos…</p>`:"")+(tot||carregando?"":`<p class="gnone">Nenhuma fonte no site para “${esc(q)}”.</p>`)+(tot||carregando?"":gen)
  +sec("Caderno",H.notas.length,H.notas.slice(0,5).map((h,j)=>`<button class="gr" data-g="nota" data-j="${j}"><b>${esc(h.t)}</b><span>${h.txt?gSnip(h.txt,q):esc(h.m)}</span></button>`).join(""))
  +sec("Explicações salvas",H.exps.length,H.exps.slice(0,5).map((h,j)=>`<button class="gr" data-g="exp" data-j="${j}"><b>${esc(h.t)}</b></button>`).join(""))
  +sec("Matérias e subtemas",H.subs.length,H.subs.slice(0,6).map((h,j)=>`<button class="gr" data-g="sub" data-j="${j}"><b>${esc(h.r.sub)}</b><span>${esc(h.r.mat)} · ${esc(h.k)}</span></button>`).join(""))
  +sec("Normativos",H.lei.length,H.lei.slice(0,8).map((h,j)=>`<button class="gr" data-g="lei" data-j="${j}"><b>${esc(h.sig)}</b><span>${gSnip(h.txt,q)}</span></button>`).join(""))
  +sec("Flashcards",H.cards.length,H.cards.slice(0,6).map((h,j)=>`<button class="gr" data-g="card" data-j="${j}"><b>${esc(BYKEY[h.c.k]?BYKEY[h.c.k].mat+" · "+h.c.k:h.c.k)}${h.c.h?" · nível difícil":""}</b><span>${gSnip(h.c.s,q)}</span></button>`).join(""))
  +(tot?gen:"");
 box.hidden=false;}
function gIr(g,j,q){const H=GRES;if(!H&&g!=="gen")return;
 if(g==="gen"){const id="q-"+Date.now().toString(36);QPEND={id,q};location.hash=id;return;}
 if(g==="nota"){location.hash=H.notas[j].id;return;}
 if(g==="exp"){const h=H.exps[j];XFROM=location.hash||"#hoje";location.hash=h.id;return;}
 if(g==="sub"){const h=H.subs[j];XFROM=location.hash&&!location.hash.startsWith("#x-")?location.hash:"#hoje";XAUTO=false;location.hash="x-"+h.k;return;}
 if(g==="lei"){const h=H.lei[j];LVIEW={id:h.id,from:h.i,filtro:"tudo",q:"",lac:false,open:null,lit:new Set(),dic:new Set(),jump:h.i};
  if(location.hash==="#lei-"+h.id)vLei(h.id);else location.hash="lei-"+h.id;return;}
 if(g==="card"){const h=H.cards[j];SES={list:[h.c],i:0,res:[],phase:"ask",label:"busca"};if(location.hash==="#flashcards")vFc();else location.hash="flashcards";}}
(()=>{const inp=$("#gq"),box=$("#gres");if(!inp)return;let t=null;
 inp.addEventListener("focus",()=>{gLeiAll();nLoadAll();},{once:true});
 inp.addEventListener("input",()=>{clearTimeout(t);t=setTimeout(()=>gRender(inp.value),220);});
 inp.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();clearTimeout(t);gRender(inp.value);const f=$("#gres .gr, #gres .ggen");if(f)f.focus();}});
 const fechar=()=>{box.hidden=true;};
 box.addEventListener("click",e=>{const b=e.target.closest("[data-g]");if(!b)return;gIr(b.dataset.g,+b.dataset.j,inp.value.trim());fechar();inp.blur();});
 document.addEventListener("pointerdown",e=>{if(!e.target.closest("#gwrap"))fechar();});
 inp.addEventListener("focus",()=>{if(inp.value.trim().length>1)gRender(inp.value);});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!box.hidden&&!document.querySelector(".askbg")){fechar();inp.blur();}});
 document.addEventListener("keydown",e=>{if(e.key==="/"&&!e.target.closest("input,textarea,select,[contenteditable]")){e.preventDefault();inp.focus();}});
 const x=$("#gqx");if(x)x.onclick=()=>{inp.value="";gRender("");inp.focus();};})();

// ---------- página Matérias ----------
const MPOPEN=new Set();
function vMaterias(){const ix=qIdx();const pcOf=m=>BYKEY[TKU.find(k=>BYKEY[k].mat===m)].pc;
 const provas=CFG.provas.map(p=>[p.id,p.id+" · "+(p.descricao||p.nome)+(p.peso!==1?` (peso ${p.peso})`:"")]);
 const tot=TKU.length,done=TKU.filter(k=>isDone(BYKEY[k].id)).length;
 app.innerHTML=`<div class="head"><h2>Matérias</h2><span class="mono muted">${MATS.length} matérias · ${tot} subtemas · ${done} concluídos</span></div>
 <div class="lrow" style="margin:10px 0 0"><button class="btn sm ghost" id="mpAll">Abrir todas</button><button class="btn sm ghost" id="mpNone">Fechar todas</button></div>
 ${provas.map(([pc,tit])=>{const ms=MATS.filter(m=>pcOf(m)===pc);if(!ms.length)return "";
  return `<section class="sec"><h3 style="margin-bottom:10px">${tit}</h3><div class="mpgrid">${ms.map(m=>{const ks=TKU.filter(k=>BYKEY[k].mat===m);const nd=ks.filter(k=>isDone(BYKEY[k].id)).length;const nx=ks.filter(k=>ix[xKey(k)]).length;
   return `<details class="mpasta"${MPOPEN.has(m)?" open":""} data-m="${esc(m)}"><summary><span class="lfold" aria-hidden="true"></span><b>${esc(m)}</b><span class="mono muted">${ks.length} subtemas · ${nd} concluídos${nx?` · ${nx} com explicação`:""}</span><div class="bar2 mpbar"><i style="width:${ks.length?nd/ks.length*100:0}%;background:var(--accent)"></i></div></summary>
    <ol class="mplist">${ks.map(k=>{const r=BYKEY[k];return `<li><a href="#x-${k}" data-k="${k}"><span class="mfn">${esc(k.replace(/^\D+/,""))}</span><span class="mfs">${esc(r.sub)}<small class="mono muted">aula em ${esc(fmt(r.d))}${(CBYK[k]||[]).length?` · ${(CBYK[k]||[]).length} flashcards`:""}</small></span>${isDone(r.id)?'<i class="mfok" title="Aula concluída">✓</i>':""}${ix[xKey(k)]?'<i class="mfx" title="Explicação salva"></i>':""}</a></li>`;}).join("")}</ol></details>`;}).join("")}</div></section>`;}).join("")}`;
 app.addEventListener("toggle",e=>{const d=e.target;if(!d.matches||!d.matches("details.mpasta"))return;if(d.open)MPOPEN.add(d.dataset.m);else MPOPEN.delete(d.dataset.m);},true);
 $$(".mplist a",app).forEach(a=>a.addEventListener("click",()=>{XFROM="#materias";XAUTO=false;}));
 $("#mpAll").onclick=()=>{MATS.forEach(m=>MPOPEN.add(m));vMaterias();};$("#mpNone").onclick=()=>{MPOPEN.clear();vMaterias();};}

// ---------- PDF de questões próprias: leitura, correção Cebraspe e explicações ----------
const PQ=()=>{if(!S.pq||typeof S.pq!=="object")S.pq={};if(!S.pq.arq||typeof S.pq.arq!=="object")S.pq.arq={};if(!S.pq.it||typeof S.pq.it!=="object")S.pq.it={};return S.pq;};
const PQRUN={};let PDFJS=null;
function pdfLib(){if(PDFJS)return PDFJS;
 const load=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("script"));document.head.appendChild(s);});
 const BASE=CFG.pdfjsBase||"vendor/";
 PDFJS=(async()=>{if(!window.pdfjsLib)await load(BASE+"pdf.min.js");const L=window.pdfjsLib;if(!L)throw new Error("pdfjs");
  L.GlobalWorkerOptions.workerSrc=BASE+"pdf.worker.min.js";
  // de outro domínio não dá para abrir um Worker: o leitor roda na própria página
  if(CFG.pdfjsBase){if(!window.pdfjsWorker)await load(BASE+"pdf.worker.min.js");}
  else{try{const w=new Worker(BASE+"pdf.worker.min.js");w.terminate();}catch(e){if(!window.pdfjsWorker)await load(BASE+"pdf.worker.min.js");}}
  return L;})();PDFJS.catch(()=>{PDFJS=null;});return PDFJS;}
const pqStat=fid=>{const L=Object.values(PQ().it).filter(x=>x.f===fid);let c=0,e=0,b=0,ce=0,ceC=0,ceE=0;
 L.forEach(x=>{const r=!x.mc?"b":(x.mc===x.g?"c":"e");if(r==="c")c++;else if(r==="e")e++;else b++;if(x.t==="CE"){ce++;if(r==="c")ceC++;if(r==="e")ceE++;}});
 return {n:L.length,c,e,b,pct:c+e?Math.round(c/(c+e)*100):null,liq:ceC-ceE,ce,low:L.filter(x=>x.ct==="baixa").length,pdf:L.filter(x=>x.gf==="pdf").length};};
const pqItens=fid=>Object.entries(PQ().it).filter(([id,x])=>x.f===fid).sort((a,b)=>(a[1].o||0)-(b[1].o||0));
function pqSave(){S.pq=Object.assign({},PQ());save("pq");}
// liga a área "Questões do dia"
function pqSlotHTML(mk){const A=Object.entries(PQ().arq).filter(([f,a])=>a.mk===mk).sort((a,b)=>(b[1].ts||0)-(a[1].ts||0));
 return `<div class="row pqrow"><button class="btn sm ghost pqbtn" data-pdf="${mk}" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 12.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/></svg>Anexar PDF de questões</button>
  ${A.slice(0,4).map(([f,a])=>{const s=pqStat(f);return `<a class="pqchip" href="#pdf-${f}"><b>${esc(a.nome.length>28?a.nome.slice(0,26)+"…":a.nome)}</b><span>${PQRUN[f]?"analisando…":s.pct!=null?s.pct+"% · "+s.n+" questões":s.n+" questões"}</span></a>`;}).join("")}${A.length>4?`<a class="pqchip" href="#pdf-${A[4][0]}"><span>+${A.length-4}</span></a>`:""}</div>`;}
function pqBind(box){if(!box||box._pq)return;box._pq=1;
 box.addEventListener("click",e=>{const b=e.target.closest("[data-pdf]");if(!b)return;const inp=document.createElement("input");inp.type="file";inp.accept="application/pdf,.pdf";
  inp.onchange=()=>{const f=inp.files&&inp.files[0];if(f)pqNovo(f,b.dataset.pdf);};inp.click();});}
async function pqNovo(file,mk){if(!/\.pdf$/i.test(file.name)&&file.type!=="application/pdf"){toast("Escolha um arquivo PDF.");return;}
 if(file.size>40*1024*1024){toast("O PDF passa de 40 MB. Divida em partes menores.");return;}
 const fid="f"+Date.now().toString(36);const P=PQ();P.arq[fid]={nome:file.name.replace(/\.pdf$/i,""),mk,em:today(),ts:Date.now(),st:"lendo"};pqSave();
 PQRUN[fid]={fase:"Abrindo o PDF…",pag:0,tot:0,lotes:0,feitos:0,err:""};location.hash="pdf-"+fid;
 try{await pqProcessa(fid,file,mk);}catch(e){const c=e&&e.code;const M={pq_pag:"o PDF tem mais de 80 páginas; divida em partes menores",pq_vazio:"não encontrei questões nas páginas lidas",images_unavailable:"esta visualização não permite enviar as páginas ao Claude; abra o site no claude.ai",sampling_disabled:"o Claude não está disponível nesta visualização; abra o site no claude.ai"};
  const msg=M[c]||(c?aiErr(e):"")||"confira se o arquivo abre normalmente e tente de novo";if(P.arq[fid]){P.arq[fid].st=pqItens(fid).length?"parcial":"erro";P.arq[fid].err=msg;pqSave();}}
 finally{delete PQRUN[fid];if(CUR==="pdf-"+fid)vPdf(fid);}}
function pqTexto(tc){let t="";tc.items.forEach(it=>{t+=it.str+(it.hasEOL?"\n":" ");});return t.replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();}
async function pqProcessa(fid,file,mk){const run=PQRUN[fid],m=KMAT[mk];const draw=()=>{if(CUR==="pdf-"+fid)pqProg(fid);};
 if(!SAMPLE)throw {code:"sampling_disabled"};
 let lim=null;try{lim=await SAMPLE.limits();}catch(e){}
 if(!lim||!lim.images)throw {code:"images_unavailable"};
 const L=await pdfLib();const buf=await file.arrayBuffer();
 const doc=await L.getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise;const N=doc.numPages;run.tot=N;
 if(N>80)throw {code:"pq_pag"};
 // 1) texto de todas as páginas (rápido) e grifos anotados
 const TX=[],HL=[];
 for(let i=1;i<=N;i++){const pg=await doc.getPage(i);const tc=await pg.getTextContent();TX[i]=pqTexto(tc);
  try{const an=await pg.getAnnotations();const hs=an.filter(a=>/^(Highlight|Underline|Squiggly|StrikeOut)$/.test(a.subtype)&&a.rect);
   HL[i]=hs.map(a=>{const [x1,y1,x2,y2]=a.rect;return tc.items.filter(it=>{const x=it.transform[4],y=it.transform[5];return x+it.width>=x1-1&&x<=x2+1&&y>=y1-3&&y<=y2+3;}).map(it=>it.str).join(" ").trim();}).filter(Boolean);}catch(e){HL[i]=[];}
  run.fase=`Lendo o texto · página ${i} de ${N}`;if(i%3===0||i===N)draw();}
 let gab="";for(let i=N;i>=Math.max(1,N-4)&&!gab;i--){const t=TX[i];const p=t.search(/gabarito/i);if(p>=0)gab=t.slice(p,p+3500);}
 // 2) lotes de páginas enviados em paralelo enquanto as próximas são desenhadas
 const per=Math.max(1,Math.min(2,lim.images.maxCount||1));const lotes=[];for(let i=1;i<=N;i+=per)lotes.push([i,Math.min(N,i+per-1)]);run.lotes=lotes.length;
 const subs=TKU.filter(k=>BYKEY[k].mat===m).map(k=>`${k}: ${BYKEY[k].sub}`).join("\n");
 const maxB=(lim.images.maxInputBytes||4e6)*0.9;
 const img=async i=>{const pg=await doc.getPage(i);const v0=pg.getViewport({scale:1});const sc=Math.min(2.2,1500/v0.width);const v=pg.getViewport({scale:sc});
  const c=document.createElement("canvas");c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);const cx=c.getContext("2d");cx.fillStyle="#fff";cx.fillRect(0,0,c.width,c.height);
  await pg.render({canvasContext:cx,viewport:v}).promise;let q=.82,b=await new Promise(r=>c.toBlob(r,"image/jpeg",q));
  while(b&&b.size>maxB&&q>.4){q-=.15;b=await new Promise(r=>c.toBlob(r,"image/jpeg",q));}c.width=c.height=0;pg.cleanup();return b;};
 const res=[];let ativos=0,ix=0,falhas=0;
 const umLote=async(li)=>{const [a,b]=lotes[li];const ims=[];for(let i=a;i<=b;i++)ims.push(await img(i));
  const txt=[];for(let i=a;i<=b;i++)txt.push(`--- página ${i} ---\n${TX[i].slice(0,9000)}`);const hl=[];for(let i=a;i<=b;i++)(HL[i]||[]).forEach(h=>hl.push(`p.${i}: "${h.slice(0,200)}"`));
  const prompt=`${PROF}

Você vai ler ${ims.length===1?"a página":"as páginas"} ${a}${b>a?" e "+b:""} (de ${N}) de um PDF de questões que a candidata resolveu. Matéria: ${m}.
Nas imagens, o trecho GRIFADO (marca-texto, cor de fundo, destaque ou sublinhado colorido) em cada questão é a RESPOSTA QUE ELA MARCOU. Use as imagens como fonte principal; o texto abaixo foi extraído do arquivo e pode ter quebras erradas.
${txt.join("\n").slice(0,30000)}
${hl.length?"Grifos registrados como anotação no arquivo:\n"+hl.join("\n")+"\n":""}${gab?"O PDF traz este gabarito; use-o como gabarito oficial quando o número da questão bater:\n"+gab+"\n":""}
Subtemas da matéria (use o código do mais próximo de cada questão):
${subs}

Liste CADA questão que COMEÇA nestas páginas. Ignore a continuação de uma questão iniciada antes da página ${a}. Ignore páginas que só têm gabarito ou comentários.
Para cada questão:
- "n": número da questão como aparece no PDF (texto)
- "t": "CE" (certo ou errado) ou "ME" (múltipla escolha)
- "s": o item a julgar, completo e fiel ao PDF; se houver texto-base, resuma o essencial em até 2 frases antes do item; em ME inclua as alternativas
- "mc": a resposta grifada: "C" ou "E" em CE, a letra em ME; null se nada estiver grifado na questão
- "g": o gabarito correto. Use o gabarito do PDF quando houver ("gf":"pdf"); se não houver, julgue como examinadora do ${BANCA} ("gf":"claude")
- "ct": sua certeza sobre o gabarito: "alta", "media" ou "baixa"
- "k": código do subtema
- "m": por que esse é o gabarito, em 1 ou 2 frases, citando a norma só quando tiver certeza (nunca invente número de artigo)
Responda somente com JSON: {"questoes":[{"n":"1","t":"CE","s":"...","mc":"C","g":"E","gf":"claude","ct":"alta","k":"${TKU.find(k=>BYKEY[k].mat===m)||""}","m":"..."}]}`;
  let r=null;try{r=await SAMPLE.json(prompt,Object.assign({cache:false,images:ims.filter(Boolean)},AIOPT));}
  catch(e){if(e&&(e.code==="not_granted"||e.code==="images_unavailable"||e.code==="sampling_disabled"))throw e;try{r=await SAMPLE.json(prompt,Object.assign({cache:false,images:ims.filter(Boolean)},AIOPT));}catch(e2){falhas++;run.err=aiErr(e2)||"";}}
  const Q=((r&&r.questoes)||(Array.isArray(r)?r:[])).filter(x=>x&&typeof x.s==="string"&&x.s.trim().length>8);
  Q.forEach((x,j)=>res.push({li,j,x}));pqJunta(fid,mk,res);run.feitos++;run.fase=`Analisando com o Claude · ${run.feitos} de ${lotes.length} partes`;draw();};
 run.fase=`Analisando com o Claude · 0 de ${lotes.length} partes`;draw();
 await new Promise((ok,no)=>{let fim=false;const next=()=>{if(fim)return;if(ix>=lotes.length&&ativos===0){fim=true;ok();return;}
   while(ativos<3&&ix<lotes.length){const li=ix++;ativos++;umLote(li).then(()=>{ativos--;next();},e=>{fim=true;no(e);});}};next();});
 doc.destroy();
 const P=PQ();P.arq[fid].st=falhas?"parcial":"ok";P.arq[fid].pags=N;if(falhas)P.arq[fid].falhas=falhas;pqSave();
 if(!pqItens(fid).length)throw {code:"pq_vazio"};}
const pqN=s=>String(s==null?"":s).replace(/\D+/g,"")||String(s||"").trim();
function pqJunta(fid,mk,res){const P=PQ();const m=KMAT[mk];const seen={};const out=[];
 res.slice().sort((a,b)=>a.li-b.li||a.j-b.j).forEach(({x})=>{const n=pqN(x.n);const t=x.t==="ME"?"ME":"CE";
  const norm=v=>{v=String(v==null?"":v).trim().toUpperCase();if(!v||v==="NULL")return null;if(t==="CE"){if(/^C/.test(v))return "C";if(/^E/.test(v))return "E";return null;}return /^[A-E]$/.test(v[0])?v[0]:null;};
  const it={f:fid,n:String(x.n||n||"").slice(0,12),t,s:x.s.trim().slice(0,2500),mc:norm(x.mc),g:norm(x.g),gf:x.gf==="pdf"?"pdf":"claude",ct:["alta","media","baixa"].includes(x.ct)?x.ct:"media",k:BYKEY[x.k]&&BYKEY[x.k].mat===m?x.k:null,m:String(x.m||"").trim().slice(0,700)};
  if(!it.g)return;const key=n||it.s.slice(0,60);
  if(seen[key]!=null){const o=out[seen[key]];if(it.s.length>o.s.length)out[seen[key]]=Object.assign(it,{mc:it.mc||o.mc});return;}seen[key]=out.length;out.push(it);});
 const ids=new Set();out.forEach((it,i)=>{const n=pqN(it.n);const id=fid+"_"+(n&&/^\d+$/.test(n)?"n"+n:"i"+i);ids.add(id);it.o=i;const old=P.it[id];if(old&&old.ed){old.o=i;return;}P.it[id]=it;});
 Object.keys(P.it).forEach(id=>{if(P.it[id].f===fid&&!ids.has(id)&&!P.it[id].ed)delete P.it[id];});pqSave();rebuildCards();}
function pqProg(fid){const r=PQRUN[fid];const box=$("#pqBox");if(!box||!r)return;
 box.innerHTML=`<div class="card"><span class="spin"></span>${esc(r.fase)}${r.err?` <span class="muted">· ${esc(r.err)}</span>`:""}<div class="bar2" style="margin-top:10px"><i style="width:${r.lotes?Math.round(r.feitos/r.lotes*100):r.tot?Math.round(r.pag/r.tot*20):3}%;background:var(--accent)"></i></div><p class="muted" style="margin:8px 0 0;font-size:14px">Pode sair desta tela; o resultado fica salvo. As questões aparecem abaixo conforme cada parte fica pronta.</p></div>${pqLista(fid,true)}`;}
let PQF="tudo";const PQOPEN=new Set();
function pqLista(fid,parcial){const L=pqItens(fid);if(!L.length)return parcial?"":`<div class="card empty">Nenhuma questão encontrada.</div>`;
 const vis=L.filter(([id,x])=>PQF==="tudo"||(PQF==="err"&&x.mc&&x.mc!==x.g)||(PQF==="bl"&&!x.mc)||(PQF==="low"&&x.ct==="baixa"));
 return `<div class="grid" style="gap:10px;margin-top:12px">${vis.map(([id,x])=>pqItem(id,x)).join("")||`<div class="card empty">Nada com esse filtro.</div>`}</div>`;}
function pqItem(id,x){const r=!x.mc?"bl":(x.mc===x.g?"ok":"no");const op=PQOPEN.has(id);const ops=x.t==="CE"?["C","E"]:["A","B","C","D","E"];const lab=v=>x.t==="CE"?(v==="C"?"Certo":"Errado"):v;
 return `<div class="card simit pqit ${r}" data-q="${esc(id)}"><div class="lrow" style="justify-content:space-between"><span class="mono muted">Questão ${esc(x.n)}${x.k&&BYKEY[x.k]?" · "+esc(x.k):""}</span><span class="verdict-chip ${r}">${r==="ok"?"Acertou":r==="no"?"Errou":"Em branco"}</span></div>
  <p class="pqs">${esc(x.s).replace(/\n/g,"<br>")}</p>
  <div class="lrow pqans"><span class="mono muted">Sua resposta</span>${ops.map(v=>`<button class="simb${x.mc===v?" on":""}" data-mc="${v}">${lab(v)}</button>`).join("")}<button class="simb${!x.mc?" on":""}" data-mc="">Em branco</button></div>
  <div class="lrow"><span class="mono">Gabarito: <b>${lab(x.g)}</b> · ${x.gf==="pdf"?"do PDF":"avaliado pelo Claude"}${x.gf==="claude"?`, certeza ${x.ct}`:""}</span><span class="sp"></span><button class="btn sm ${op?"acc":"ghost"}" data-a="exp">${op?"Fechar explicação":"Ver explicação"}</button></div>
  ${op?`<div class="verdict ${r==="bl"?"bl":r}" style="margin-top:4px"><b>Por que o gabarito é ${lab(x.g)}</b><p>${esc(x.m||"Sem motivo registrado.")}</p>${x.ex?`<p style="white-space:pre-line">${esc(x.ex)}</p>`:""}
   <div class="lrow ai" style="margin-top:8px">${x.ex?"":`<button class="btn sm ghost" data-a="mais">✦ Explicação completa</button>`}${x.t==="CE"?`<button class="btn sm ghost" data-a="inv">O gabarito está errado? Inverter</button>`:""}<span class="mono muted pqai"></span></div></div>`:""}</div>`;}
function pqReb(id){const el=$(`.pqit[data-q="${CSS.escape(id)}"]`);const x=PQ().it[id];if(el&&x)el.outerHTML=pqItem(id,x);}
function pqResumo(fid){const s=pqStat(fid),a=PQ().arq[fid];
 return `<div class="card"><div class="grid g4" style="gap:8px">
  <div class="kpi"><b>${s.pct!=null?s.pct+"%":"–"}</b><span>de acerto nas respondidas</span></div>
  <div class="kpi"><b>${s.c}<small> certas</small></b><span>${s.e} erradas · ${s.b} em branco · ${s.n} no total</span></div>
  <div class="kpi"><b>${s.ce?s.liq:"–"}<small>${s.ce?" / "+s.ce:""}</small></b><span>nota líquida ${BANCA} (certas − erradas, itens C/E)</span></div>
  <div class="kpi"><b>${s.pdf}<small>/${s.n}</small></b><span>gabaritos do próprio PDF${s.low?` · ${s.low} com certeza baixa`:""}</span></div></div>
  ${a.falhas?`<p class="erro" style="margin:10px 0 0">${a.falhas} parte(s) do PDF não foram lidas. Anexe o arquivo de novo para tentar completar.</p>`:a.st==="parcial"&&a.err?`<p class="erro" style="margin:10px 0 0">A leitura parou antes do fim: ${esc(a.err)}.</p>`:""}
  <div class="filters" style="margin-top:12px">${[["tudo","Todas"],["err","Erradas"],["bl","Em branco"],["low","Certeza baixa"]].map(([k,l])=>`<button data-pf="${k}" class="${PQF===k?"on":""}">${l}</button>`).join("")}</div>
  <div class="lrow" style="margin-top:12px"><button class="btn sm acc" id="pqLanc">${a.lanc?"Lançado em "+esc(fmt(a.lanc))+" · lançar de novo":"Lançar no registro de hoje"}</button>${s.e?`<button class="btn sm ghost" id="pqFc">Treinar as erradas nos flashcards</button>`:""}<button class="btn sm ghost" id="pqDel">Apagar este PDF</button></div></div>`;}
function vPdf(fid){const a=PQ().arq[fid];
 if(!a){app.innerHTML=`<div class="card empty">PDF não encontrado. <a href="#hoje">Voltar</a></div>`;return;}
 app.innerHTML=`<div class="xp"><div class="lrow"><a class="btn sm ghost" href="#hoje">← Hoje</a></div><div><span class="mono muted">${esc(KMAT[a.mk]||"")} · anexado em ${esc(fmt(a.em))}${a.pags?" · "+a.pags+" páginas":""}</span><h2 style="margin-top:6px">${esc(a.nome)}</h2>
  <p class="muted" style="margin:6px 0 0;font-size:14px">O trecho grifado em cada questão conta como a sua resposta. Se a leitura errou, toque na resposta certa para corrigir.</p></div><div id="pqBox"></div></div>`;
 if(PQRUN[fid]){pqProg(fid);return;}
 const box=$("#pqBox");
 if(a.st==="erro"&&!pqItens(fid).length){box.innerHTML=`<div class="card"><p class="erro" style="margin:0 0 10px">Não consegui analisar este PDF${a.err?": "+esc(a.err):""}.</p><button class="btn sm ghost" id="pqDel">Apagar</button></div>`;$("#pqDel").onclick=()=>pqApagar(fid);return;}
 box.innerHTML=pqResumo(fid)+pqLista(fid);
 $$("[data-pf]",box).forEach(b=>b.onclick=()=>{PQF=b.dataset.pf;vPdf(fid);});
 $("#pqLanc").onclick=()=>{const s=pqStat(fid);const resp=s.c+s.e;if(!resp){toast("Nenhuma questão respondida neste PDF.");return;}const t=today();
  askOk(`Somar ${resp} questões e ${s.c} acertos ao registro de hoje em ${KMAT[a.mk]}?`,"Lançar").then(ok=>{if(!ok)return;const o=Object.assign({},extDia(t)[a.mk]||{});o.q=(o.q||0)+resp;o.a=Math.min(o.q,(o.a||0)+s.c);if(!o.f)o.f="Outro";extSet(t,a.mk,o);PQ().arq[fid].lanc=t;pqSave();toast("Lançado nas questões do dia.");vPdf(fid);});};
 const fb=$("#pqFc");if(fb)fb.onclick=()=>{const L=pqItens(fid).filter(([id,x])=>x.mc&&x.mc!==x.g&&x.t==="CE"&&x.k).map(([id,x])=>CBYID[x.k+"-p"+id]).filter(Boolean);if(!L.length){toast("As erradas deste PDF não são de certo ou errado.");return;}SES={list:shuffle(L),i:0,res:[],phase:"ask",label:"pdf"};location.hash="flashcards";};
 $("#pqDel").onclick=()=>pqApagar(fid);
 box.onclick=e=>{const it=e.target.closest(".pqit");if(!it)return;const id=it.dataset.q;const x=PQ().it[id];if(!x)return;
  const mc=e.target.closest("[data-mc]");if(mc){x.mc=mc.dataset.mc||null;x.ed=1;pqSave();const y=scrollY;vPdf(fid);scrollTo(0,y);return;}
  const b=e.target.closest("[data-a]");if(!b)return;
  if(b.dataset.a==="exp"){if(PQOPEN.has(id))PQOPEN.delete(id);else PQOPEN.add(id);pqReb(id);}
  else if(b.dataset.a==="inv"){askOk("Inverter o gabarito desta questão? Use quando tiver certeza de que o gabarito está errado.","Inverter").then(ok=>{if(!ok)return;x.g=x.g==="C"?"E":"C";x.gf="voce";x.ed=1;x.m="Gabarito corrigido por você. "+(x.m||"");delete x.ex;pqSave();rebuildCards();vPdf(fid);});}
  else if(b.dataset.a==="mais")pqMais(id,b);};}
async function pqMais(id,b){const x=PQ().it[id];if(!SAMPLE){toast("O Claude não está disponível nesta visualização.");return;}
 const el=b.parentElement.querySelector(".pqai");b.disabled=true;if(el)el.innerHTML=`<span class="spin"></span>pensando…`;
 const lab=v=>x.t==="CE"?(v==="C"?"CERTO":"ERRADO"):v;
 const prompt=`${PROF}\n\nQuestão (banca ${BANCA}):\n"""${x.s}"""\nGabarito: ${lab(x.g)}. Motivo resumido: ${x.m}\nA candidata ${x.mc?"marcou "+lab(x.mc):"deixou em branco"}.\n\nExplique em até 170 palavras, sem markdown: por que o gabarito é ${lab(x.g)}, qual detalhe a banca usou${x.mc&&x.mc!==x.g?", onde o raciocínio dela provavelmente falhou":""} e uma dica para não errar de novo. Cite a norma só com certeza; nunca invente número de artigo.`;
 try{const r=await SAMPLE(prompt,Object.assign({cache:false,onText:({text})=>{if(el)el.textContent=text.slice(-160);}},AIOPT));x.ex=String(r.text||"").trim().slice(0,2500);pqSave();PQOPEN.add(id);pqReb(id);}
 catch(e){if(el)el.textContent=aiErr(e)||"";b.disabled=false;}}
function pqApagar(fid){askOk("Apagar este PDF e as questões lidas dele? As explicações geradas também saem.","Apagar").then(ok=>{if(!ok)return;const P=PQ();delete P.arq[fid];Object.keys(P.it).forEach(id=>{if(P.it[id].f===fid)delete P.it[id];});pqSave();rebuildCards();toast("PDF apagado.");location.hash="hoje";});}

// ---------- pessoas autorizadas: só para quem administra ----------
// Incluir um nome de usuário cria a conta com uma senha provisória; Nova senha gera outra para quem esqueceu.
// A senha aparece uma vez só, para quem administra passar à pessoa; no primeiro acesso, ela cria a própria senha.
function vAutorizados(){const N=window.JP_NUVEM;
 if(!N||!N.conta||!N.conta.admin){app.innerHTML=`<div class="head"><h2>Pessoas autorizadas</h2></div><div class="card empty">Esta tela é só para quem administra o site.</div>`;return;}
 const REGRA="Use de 3 a 20 letras minúsculas, números, ponto, hífen ou sublinhado, começando por letra ou número.";
 app.innerHTML=`<div class="head"><h2>Pessoas autorizadas</h2><span class="mono muted" id="autN"></span></div>
 <p class="muted autLead">Só estes usuários entram no site, e cada nome de usuário é único. Incluir um usuário cria a conta com uma senha provisória; tirar da lista corta o acesso na hora.</p>
 <form class="card autForm" id="autForm" novalidate><label for="autUsuario">Nome de usuário</label>
  <div class="lrow"><input id="autUsuario" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="ex.: maria.souza"><button class="btn acc" type="submit">Incluir</button></div>
  <p class="autMsg" id="autMsg" role="status">${REGRA}</p></form>
 <div class="card autSenha" id="autSenha" hidden></div>
 <div class="card autLista" id="autLista"><div class="empty"><span class="spin"></span>Carregando…</div></div>`;
 let LISTA=[];
 const falha=e=>e&&e.code==="duplicado"?"Este nome de usuário já existe. Escolha outro.":e&&e.code==="invalido"?REGRA:e&&e.code==="sem_conta"?"Este usuário ainda não tem conta.":e&&e.code==="revoked"?"Sua conta não pode mais alterar a lista.":"Não consegui falar com o banco. Confira a internet e tente de novo.";
 function mostraSenha(r,nova){const box=$("#autSenha");
  box.innerHTML=`<p class="autSenhaT">${nova?"Senha nova":"Conta criada"} para <b>${esc(r.usuario)}</b></p>
   <div class="lrow"><code class="autSenhaTxt" id="autSenhaTxt">${esc(r.senha)}</code><button type="button" class="btn ghost sm" id="autCopiar">Copiar</button></div>
   <p class="muted autSenhaDica">Passe o usuário e esta senha provisória para a pessoa, de preferência pessoalmente ou por mensagem direta. No primeiro acesso, ela cria a própria senha, com pelo menos 6 letras e 2 números. Esta senha não aparece de novo.</p>`;
  box.hidden=false;
  $("#autCopiar").onclick=async()=>{try{await navigator.clipboard.writeText(r.senha);toast("Senha copiada.");}catch(e){toast("Não consegui copiar; selecione a senha e copie.");}};}
 async function pinta(){let L;try{L=await N.lista();}catch(e){if(CUR==="autorizados")$("#autLista").innerHTML=`<div class="empty">${esc(falha(e))}</div>`;return;}
  if(CUR!=="autorizados")return;LISTA=L;
  $("#autN").textContent=L.length+(L.length===1?" usuário":" usuários");
  let PL=null;try{PL=await N.planos();}catch(e){}
  const sit=x=>[x.planoDoSite?"plano do site":PL===null?"":PL[x.usuario]?"plano pronto":"sem plano",x.podeRecomecar?"pode recomeçar do zero":""].filter(Boolean).join(" · ");
  $("#autLista").innerHTML=L.map(x=>`<div class="autItem" data-usuario="${esc(x.usuario)}"><span class="autE">${esc(x.usuario)}<small class="autPlano">${sit(x)}</small></span>${x.admin?'<span class="autAdm">administra</span>':""}${x.usuario===N.conta.usuario?'<span class="muted autVoce">você</span>':`${!x.planoDoSite&&PL&&PL[x.usuario]?'<button type="button" class="btn ghost sm autRefazer">Liberar para refazer</button>':""}<button type="button" class="btn ghost sm autRecomeco">${x.podeRecomecar?"Cancelar permissão":"Permitir recomeçar"}</button><button type="button" class="btn ghost sm autNova">Nova senha</button><button type="button" class="btn ghost sm autRem">Remover</button>`}</div>`).join("")||'<div class="empty">Nenhum usuário na lista.</div>';
  $$(".autRecomeco",$("#autLista")).forEach(bt=>bt.onclick=async()=>{const u=bt.closest(".autItem").dataset.usuario,x=L.find(y=>y.usuario===u);
   bt.disabled=true;try{await N.permitirRecomeco(u,!x.podeRecomecar);toast(x.podeRecomecar?"Permissão cancelada.":`Pronto: ${u} vê Recomeçar do zero no menu e decide quando usar.`);}catch(e){toast(falha(e));}pinta();});
  $$(".autRefazer",$("#autLista")).forEach(bt=>bt.onclick=async()=>{const u=bt.closest(".autItem").dataset.usuario;
   if(!await askOk(`Liberar ${u} para responder às perguntas de novo? O plano atual dessa pessoa é apagado e, no próximo acesso, ela monta outro. O progresso dos assuntos que voltarem com o mesmo nome continua valendo.`,"Liberar"))return;
   bt.disabled=true;try{await N.refazer(u);toast("Pronto: no próximo acesso, a pessoa responde às perguntas de novo.");}catch(x){toast(falha(x));}pinta();});
  $$(".autNova",$("#autLista")).forEach(bt=>bt.onclick=async()=>{const u=bt.closest(".autItem").dataset.usuario;
   if(!await askOk(`Gerar uma senha nova para ${u}? A senha atual dessa pessoa deixa de valer.`,"Gerar senha"))return;
   bt.disabled=true;try{mostraSenha(await N.novaSenha(u),true);}catch(x){toast(falha(x));}bt.disabled=false;});
  $$(".autRem",$("#autLista")).forEach(bt=>bt.onclick=async()=>{const u=bt.closest(".autItem").dataset.usuario;
   if(!await askOk(`Remover ${u}? A pessoa perde o acesso ao site na hora.`,"Remover"))return;
   try{await N.remove(u);toast("Usuário removido.");}catch(x){toast(falha(x));}pinta();});}
 $("#autForm").onsubmit=async ev=>{ev.preventDefault();const inp=$("#autUsuario"),bt=$("#autForm button"),u=inp.value.trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(u)){$("#autMsg").textContent=REGRA;return;}
  if(LISTA.some(x=>x.usuario===u)){$("#autMsg").textContent=falha({code:"duplicado"})+" Para gerar uma senha nova, use Nova senha.";return;}
  bt.disabled=true;$("#autMsg").textContent="";
  try{const r=await N.criaConta(u);inp.value="";await pinta();mostraSenha(r,false);$("#autMsg").textContent=REGRA;}
  catch(x){$("#autMsg").textContent=falha(x);}bt.disabled=false;};
 pinta();}
/*{{ESTUDO}}*/
const VIEWS={super:vSuper,materias:vMateriasCad,busca:vBusca,fonte:vFonte,erros:vErros,painel:vPainel,config:vConfig,autorizados:vAutorizados,inicio:vInicio,caderno:vCaderno,explicacoes:vExplicacoes,simulados:vSimulado,normativos:vNormas,feynman:vFey,hoje:vHoje,cronograma:vCron,revisoes:vRev,flashcards:vFc,discursivas:vDisc,evolucao:vEvo,progresso:vEvo};
function route(){nFlush();let h=(location.hash||"#inicio").slice(1);const irDet=h==="progresso"||h==="evolucao";if(irDet||h==="tabuleiro")h="inicio";CUR=h;
 document.body.classList.toggle("tb-on",h==="inicio");
 if(irDet)setTimeout(()=>{const a=$("#app>.tb-bloco:not(#tbHeroiBloco)");if(a)window.scrollTo(0,a.getBoundingClientRect().top+scrollY-70);},0);
 if(h==="mapa"){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="mapa"));if(!MAPA){app.innerHTML=`<div class="card empty">Nenhum mapa mental configurado. Preencha <span class="mono">dados/mapa-mental.json</span>.</div>`;}else{app.innerHTML=`<div class="mapa">${window.mapaHTML(MAPA)}</div>`;window.renderMapa(MAPA);}window.scrollTo(0,0);updateBadge();return;}
 if(h.startsWith("sim-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="simulados"));vSim(h.slice(4));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("feyq-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="feynman"));vFeyQ(h.slice(5));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("feyrev-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="feynman"));vFeyRevPag(h.slice(7));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("fey-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="feynman"));vFeyDia(h.slice(4));updateBadge();window.scrollTo(0,0);return;}
 if(h==="lei-revisar"){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="normativos"));vLeiRev();updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("lei-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="normativos"));vLei(h.slice(4));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("nota-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="caderno"));vNota(h);updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("caderno-rev-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="caderno"));vNotaRev(h.slice(12));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("x-")){$$("#tabs a").forEach(a=>a.classList.remove("on"));vExpl(h.slice(2));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("pdf-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="hoje"));vPdf(h.slice(4));updateBadge();window.scrollTo(0,0);return;}
 if(h.startsWith("q-")){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r==="explicacoes"));vQ(h);updateBadge();window.scrollTo(0,0);return;}
 if(estudoRota(h)){updateBadge();window.scrollTo(0,0);return;}
 const tab=h.startsWith("d-")?"discursivas":h;
 $$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r===tab));
 if(h!=="flashcards"&&SES&&SES.i>=SES.list.length)SES=null;
 (VIEWS[h]||(h.startsWith("d-")?()=>vD(+h.slice(2)):vInicio))();
 updateBadge();window.scrollTo(0,0);}
function softRender(){if(estudoSub(CUR))return;if(CUR==="mapa"||CUR.startsWith("lei-")||CUR.startsWith("sim-")||CUR.startsWith("nota-")||CUR.startsWith("caderno-rev-"))return;if(document.activeElement&&document.activeElement.closest("input,textarea,select"))return;
 if(CUR==="flashcards"&&SES&&SES.i<SES.list.length)return;if(CUR.startsWith("d-")||CUR.startsWith("x-")||CUR.startsWith("q-")||CUR.startsWith("pdf-"))return;if(CUR==="feynman"&&document.activeElement&&document.activeElement.closest(".fyrt"))return;
 if($(".aiout:not([hidden])"))return;
 const y=window.scrollY;const h=CUR;if(h.startsWith("feyrev-")){vFeyRevPag(h.slice(7));window.scrollTo(0,y);return;}if(h.startsWith("feyq-")){vFeyQ(h.slice(5));window.scrollTo(0,y);return;}if(h.startsWith("fey-")){vFeyDia(h.slice(4));window.scrollTo(0,y);return;}(VIEWS[h]||vHoje)();updateBadge();window.scrollTo(0,y);}
// abertura das seções; sem suporte a View Transitions, ou com animação reduzida, só troca a página
const SEM_ANIM=matchMedia("(prefers-reduced-motion:reduce)").matches;
$("#bInicio").addEventListener("click",()=>{if(CUR==="inicio")window.scrollTo({top:0,behavior:SEM_ANIM?"auto":"smooth"});});
addEventListener("hashchange",()=>{if(SEM_ANIM||!document.startViewTransition||document.hidden){route();return;}try{document.startViewTransition(route);}catch(e){route();}});window.__centralRoute=route;
setTimeout(()=>{syncCaderno();},2500);
})();

