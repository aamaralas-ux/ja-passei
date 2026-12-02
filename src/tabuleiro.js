// ---------- INÍCIO: o tabuleiro ----------
// A Evolução entre as curvas de um caminho em que cada casa é um dia. O caminho mostra uma janela de dias: até a metade, o dado anda;
// depois, ele fica no meio e as casas sobem, trazendo os dias seguintes, até o fim do último edital. No trecho final, o dado volta a andar.
const TB={ro:null,raf:0,anim:0,larg:0,alt:0,dados:null,geo:null,w:null,alvo:0,ligado:false};
const TB_CREME="#F6EFDC",TB_TINTA="#1D1D1F",TB_K=PKEY+"-tb-w",TB_LENTO=matchMedia("(prefers-reduced-motion:reduce)").matches;
const tbCorProva=id=>id==="P1"?"var(--p1)":id==="P2"?"var(--p2)":id==="P3"?"var(--p3)":"var(--accent)";
function tbDados(){
 const t=today(),Q=ROWS.filter(r=>r.t==="Questões").slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:a.h<b.h?-1:1);
 const feito=new Set(Q.filter(r=>isDone(r.id)).map(r=>r.id));
 const provas=MULTI?CFG.provas.map(p=>({id:p.id,nome:nomeFr(p),data:p.data||null})):[{id:"P1",nome:"Prova",data:PROVA}];
 // o caminho vai até o fim do cronograma, que é o fim do último edital, ou até a última prova com data, se ela vier depois
 const fimCron=ROWS.map(r=>r.d).sort().pop()||t,ultProva=provas.map(p=>p.data).filter(Boolean).sort().pop()||fimCron,ate=fimCron>ultProva?fimCron:ultProva;
 const casas=[];for(let d=DOM_INI;d<=ate;d=addD(d,1)){const R=ROWS.filter(r=>r.d===d),qs=R.filter(r=>r.t==="Questões");
  casas.push({d,n:qs.length,f:qs.filter(r=>feito.has(r.id)).length,sim:R.some(r=>r.t==="Simulado"),disc:R.some(r=>r.t==="Discursiva"),rev:R.some(r=>/^Revisão semanal/.test(r.a)),folga:!R.length,prova:provas.find(p=>p.data===d)||null});}
 let peao=casas.findIndex(c=>c.n&&c.f<c.n);if(peao<0)peao=casas.length-1;
 const feitos=feito.size,esperados=Q.filter(r=>r.d<=t).length,falta=diffD(DOM_INI,t),dif=feitos-esperados;
 const ritmo=falta>0&&!feitos?(falta===1?"Sua partida começa amanhã":`Sua partida começa em ${falta} dias`):dif===0?"Em dia com o cronograma":dif<0?`${-dif} ${dif===-1?"assunto":"assuntos"} atrás do cronograma`:`${dif} ${dif===1?"assunto":"assuntos"} à frente do cronograma`;
 const semData=provas.filter(p=>!p.data);
 return {t,total:Q.length,feitos,ritmo,casas,peao,provas,semData,ultimo:(semData[0]||provas[provas.length-1]||{nome:""}).nome};}
function tbHeroiHTML(D){
 return `<div class="tb-heroi"><b class="tb-n" id="tbN">${D.feitos} de ${D.total}</b><span>assuntos concluídos</span><em id="tbR">${esc(D.ritmo)}</em>
 <div class="tb-provas">${D.provas.filter(p=>!p.data||p.data>=D.t).map(p=>{const d=p.data?diffD(p.data,D.t):0;return `<div><small style="color:${tbCorProva(p.id)}">${esc(p.nome)}</small><strong>${!p.data?"Sem data":d===0?"É hoje":d===1?"1 dia":d+" dias"}</strong></div>`;}).join("")}</div></div>`;}
// junta as seções da Evolução em blocos; o caminho corre ao lado de cada bloco e cruza a página entre um e outro
function tbBlocos(){const app=$("#app"),lim=innerWidth<700?760:430,kids=[...app.children],g=[];let cur=null,h=0;
 kids.forEach(e=>{const alt=e.offsetHeight;if(!cur||(h>=lim&&!e.classList.contains("kpis"))){cur=document.createElement("div");cur.className="tb-bloco";g.push(cur);h=0;}cur.appendChild(e);h+=alt;});
 g.forEach(b=>app.appendChild(b));return g;}
function tbOnda(x1,x2,y,a){const m=(x1+x2)/2,q=(x2-x1)/4;return `C${x1+q} ${y},${m-q} ${y-a},${m} ${y-a}S${x2-q} ${y},${x2} ${y}`;}
const tbJanela=(peao,n,V)=>n<=V?0:Math.max(0,Math.min(n-V,peao-Math.floor(V/2)));
// geometria do caminho: depende só da página, e não do dia
function tbDesenha(comAnim){const app=$("#app"),svg=$("#tbSvg");if(!svg)return;const D=TB.dados=tbDados(),W=app.clientWidth,peq=W<700;
 const pw=peq?44:72,gap=pw+(peq?40:64),m=peq?1:3,XL=m+pw/2,XR=W-m-pw/2,R=peq?30:60,recuo=pw+m+(peq?10:26);
 const bl=[...app.querySelectorAll(":scope>.tb-bloco:not(#tbHeroiBloco)")],her=$("#tbHeroiBloco"),xa=peq?XL:W*.17,xb=peq?XR:W*.83;
 her.style.marginTop=(gap/2+pw/2+6)+"px";her.style.marginLeft=her.style.marginRight=(xa+pw/2+(peq?8:16))+"px";
 bl.forEach((b,i)=>{b.style.marginTop=gap+"px";b.style.marginLeft=i%2===0?recuo+"px":"0";b.style.marginRight=i%2===0?"0":recuo+"px";});
 const pos=e=>{const a=app.getBoundingClientRect(),r=e.getBoundingClientRect();return {t:r.top-a.top,b:r.bottom-a.top};},h0=pos(her),H=Math.round(pos(bl[bl.length-1]).b+(peq?280:320));
 const yT=h0.t-gap/2,yB=h0.b+gap/2,ond=peq?6:16;
 let d=`M${xa} ${yB-pw*1.25}L${xa} ${yT+R}Q${xa} ${yT} ${xa+R} ${yT}`+tbOnda(xa+R,xb-R,yT,ond)+`Q${xb} ${yT} ${xb} ${yT+R}L${xb} ${yB-R}Q${xb} ${yB} ${xb-R} ${yB}`+tbOnda(xb-R,XL+R,yB,-ond)+`Q${XL} ${yB} ${XL} ${yB+R}`;
 let esq=true;bl.forEach((b,i)=>{const X=esq?XL:XR,O=esq?XR:XL,sn=esq?1:-1,p=pos(b);if(i===bl.length-1){d+=`L${X} ${H}`;return;}const yc=p.b+gap/2;d+=`L${X} ${yc-R}Q${X} ${yc} ${X+sn*R} ${yc}`+tbOnda(X+sn*R,O-sn*R,yc,sn*ond)+`Q${O} ${yc} ${O} ${yc+R}`;esq=!esq;});
 const tmp=document.createElementNS("http://www.w3.org/2000/svg","path");tmp.setAttribute("d",d);const L=tmp.getTotalLength(),s0=pw*1.5,n=D.casas.length;
 // o tamanho da casa é fixo; o número de casas visíveis sai do comprimento do caminho
 const alvoPasso=peq?46:72,V=Math.min(n,Math.max(20,Math.floor((L-s0)/alvoPasso))),passo=(L-s0)/V;
 // tabela de pontos: a animação redesenha as casas a cada quadro
 const tab=[];for(let s=0;s<=L+4;s+=4){const q=tmp.getPointAtLength(s);tab.push(q.x,q.y);}
 const pt=s=>{const k=Math.max(0,Math.min(tab.length/2-2,s/4)),i=Math.floor(k),f=k-i;return {x:tab[2*i]+(tab[2*i+2]-tab[2*i])*f,y:tab[2*i+1]+(tab[2*i+3]-tab[2*i+1])*f};};
 const ang=s=>{const a=pt(s-3),b=pt(s+3);return Math.atan2(b.y-a.y,b.x-a.x);};
 TB.geo={pw,peq,L,s0,V,passo,pt,ang,H,W};
 svg.setAttribute("width",W);svg.setAttribute("height",H+40);
 svg.innerHTML=`<defs><linearGradient id="tbGr" gradientUnits="userSpaceOnUse" x1="0" y1="${H-320}" x2="0" y2="${H-30}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="tbMs" maskUnits="userSpaceOnUse" x="-20" y="-20" width="${W+40}" height="${H+80}"><rect x="-20" y="-20" width="${W+40}" height="${H+80}" fill="url(#tbGr)"/></mask></defs>
 <g id="tbFade" fill="none" stroke-linecap="round"><path d="${d}" stroke="${TB_TINTA}" stroke-width="${pw+5}"/><path d="${d}" stroke="${TB_CREME}" stroke-width="${pw}"/><path d="${d}" stroke="${TB_TINTA}" stroke-opacity=".28" stroke-width="${pw-8}"/><path d="${d}" stroke="${TB_CREME}" stroke-width="${pw-10}"/><path id="tbProg" d="${d}" stroke="var(--accent)" stroke-linecap="butt" stroke-width="${pw-10}"/><g id="tbCs"></g></g>
 <text id="tbFim" x="${W/2}" y="${H-54}" class="tb-t" font-size="${peq?15:19}" font-weight="500" fill="var(--muted)"></text>`;
 TB.alvo=tbJanela(D.peao,n,V);svg.dataset.w=TB.alvo;svg.dataset.v=V;svg.dataset.n=n;
 try{localStorage.setItem(TB_K,String(TB.alvo));}catch(e){}
 TB.larg=W;TB.alt=H;
 cancelAnimationFrame(TB.anim);const de=TB.w==null?TB.alvo:TB.w;
 if(comAnim&&!TB_LENTO&&Math.abs(de-TB.alvo)>.01){const t0=performance.now(),dur=Math.min(1500,350+Math.abs(TB.alvo-de)*45),para=TB.alvo;
  const f=a=>{const k=Math.min(1,Math.max(0,(a-t0)/dur)),e=1-Math.pow(1-k,3);TB.w=de+(para-de)*e;tbCs();if(k<1&&CUR==="inicio")TB.anim=requestAnimationFrame(f);};TB.anim=requestAnimationFrame(f);}
 else{TB.w=TB.alvo;tbCs();}}
// casas, placas e dado na posição atual da janela
function tbCs(){const G=TB.geo,D=TB.dados,gr=$("#tbCs");if(!G||!gr)return;const {pw,peq,L,s0,V,passo,pt,ang,H}=G,w=TB.w,n=D.casas.length,fim=w>=n-V-.001;
 const upr=a=>{let g=a*180/Math.PI;if(g>90)g-=180;if(g<-90)g+=180;return g;},f1=v=>v.toFixed(1),rNum=peq?28:46;
 const MS=["JANEIRO","FEVEREIRO","MARÇO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"],SEM=["dom","seg","ter","qua","qui","sex","sáb"];
 const sDe=i=>s0+passo*(i-w);let casas="",placas="";
 for(let i=Math.max(0,Math.floor(w)-1);i<n&&sDe(i)<L;i++){const c=D.casas[i],s=sDe(i),mid=s+passo/2;if(mid<s0+passo*.2)continue;
  const p=pt(s),a=ang(s),nx=-Math.sin(a)*pw/2,ny=Math.cos(a)*pw/2,cm=pt(mid),am=ang(mid),rot=upr(am),dt=toD(c.d),dia=dt.getDate(),feita=i<D.peao||(c.n&&c.f>=c.n),seg=dt.getDay()===1;
  if(s>=s0-.5)casas+=`<line x1="${f1(p.x+nx)}" y1="${f1(p.y+ny)}" x2="${f1(p.x-nx)}" y2="${f1(p.y-ny)}" stroke="${TB_TINTA}" stroke-opacity="${seg?.9:.32}" stroke-width="${seg?2:1}"/>`;
  const cor=feita?"#fff":TB_TINTA,g=`transform="translate(${f1(cm.x)} ${f1(cm.y)}) rotate(${f1(rot)})"`,tam=peq?Math.min(13,passo*.42):Math.min(19,passo*.34);
  const marca=c.sim?"★":c.disc?"✎":c.rev?"↻":"";
  if(dia<=2&&!c.prova&&i>0&&i<n-1){if(dia===1){const q=pt(s+passo);if(s+passo>s0)casas+=`<g transform="translate(${f1(q.x)} ${f1(q.y)}) rotate(${f1(upr(ang(s+passo)))})"><rect x="${-passo*.96}" y="${-pw*.26}" width="${passo*1.92}" height="${pw*.52}" rx="3" fill="#fff" stroke="${TB_TINTA}" stroke-width="1.6"/><text class="tb-t" font-size="${peq?10:Math.min(16,passo*.26)}" font-weight="700" fill="${TB_TINTA}">${peq?MS[dt.getMonth()].slice(0,3):MS[dt.getMonth()]}</text></g>`;}}
  else if(!c.prova&&i<n-1){casas+=`<g ${g} fill="${cor}"><text class="tb-t" y="${peq?0:-pw*.14}" font-size="${tam}" font-weight="${seg?700:500}" opacity="${c.folga?.45:1}">${dia}</text>${peq?"":`<text class="tb-t" y="${pw*.2}" font-size="${marca?15:Math.min(11.5,passo*.2)}" opacity="${marca?1:.62}">${marca||(c.folga?"folga":SEM[dt.getDay()])}</text>`}</g>`;
   if(peq&&marca)casas+=`<g ${g} fill="${cor}"><text class="tb-t" y="${pw*.3}" font-size="10">${marca}</text></g>`;}
  casas+=`<g transform="translate(${f1(cm.x)} ${f1(cm.y)}) rotate(${f1(am*180/Math.PI)})"><rect class="tb-hit" data-d="${c.d}" x="${-passo/2}" y="${-pw/2}" width="${passo}" height="${pw}"><title>${esc(fmtL(c.d))}${c.n?` · ${c.f} de ${c.n} ${c.n===1?"assunto":"assuntos"}`:c.folga?" · folga":""}${c.sim?" · simulado":""}${c.disc?" · discursiva":""}</title></rect></g>`;
  if(c.d===D.t)casas+=`<g transform="translate(${f1(cm.x)} ${f1(cm.y)}) rotate(${f1(am*180/Math.PI)})"><rect x="${-passo/2+1.5}" y="${-pw/2+1.5}" width="${passo-3}" height="${pw-3}" rx="3" fill="none" stroke="var(--stamp)" stroke-width="3"/></g>`;
  // prova dentro da janela: placa no próprio dia
  if(c.prova){const dd=diffD(c.d,D.t);placas+=`<g transform="translate(${f1(cm.x)} ${f1(cm.y)})"><circle r="${rNum}" fill="${TB_TINTA}" stroke="${TB_CREME}" stroke-width="3"/><circle r="${rNum-5}" fill="none" stroke="${tbCorProva(c.prova.id)}" stroke-width="3"/><text class="tb-t" y="${-rNum*.22}" fill="#fff" font-size="${peq?18:30}" font-weight="700">${dd<0?"✓":dd===0?"Hoje":dd}</text><text class="tb-t" y="${rNum*.42}" fill="#fff" font-size="${peq?10:14}" font-weight="600">${esc(c.prova.nome)}</text></g>`;}
  if(i===n-1)placas+=`<g transform="translate(${f1(cm.x)} ${f1(cm.y)})"><circle r="${rNum}" fill="${TB_TINTA}" stroke="${TB_CREME}" stroke-width="3"/><circle r="${rNum-5}" fill="none" stroke="var(--accent)" stroke-width="3"/><text class="tb-t" y="${-rNum*.2}" fill="#fff" font-size="${peq?14:24}" font-weight="700">FIM</text><text class="tb-t" y="${rNum*.42}" fill="#fff" font-size="${peq?10:14}" font-weight="600">${esc(D.ultimo)}</text></g>`;}
 // o que ainda está além da janela aparece como placa tracejada perto do fim visível do caminho
 if(!fim){const alem=D.provas.filter(p=>!p.data||D.casas.findIndex(c=>c.d===p.data)>=w+V).filter(p=>!p.data||p.data>=D.t).sort((a,b)=>(a.data||"9")<(b.data||"9")?-1:1);
  alem.forEach((p,k)=>{const q=pt(L-360-(alem.length-1-k)*rNum*2.7);placas+=`<g transform="translate(${f1(q.x)} ${f1(q.y)})"><circle r="${rNum}" fill="${TB_TINTA}" stroke="${TB_CREME}" stroke-width="3" stroke-dasharray="6 5"/><text class="tb-t" y="${-rNum*.22}" fill="#fff" font-size="${peq?18:30}" font-weight="700">${p.data?diffD(p.data,D.t):"?"}</text><text class="tb-t" y="${rNum*.42}" fill="#fff" font-size="${peq?10:14}" font-weight="600">${esc(p.nome)}</text></g>`;});}
 // ponta do caminho: o início, ou os dias que já subiram
 const qi=pt(s0*.42),gi=upr(ang(s0*.42)),rot=Math.round(w);
 gr.innerHTML=casas+placas+`<g transform="translate(${f1(qi.x)} ${f1(qi.y)}) rotate(${f1(gi)})"><text id="tbIni" class="tb-t" font-size="${peq?(rot?10:11):(rot?13:15)}" font-weight="700" fill="${TB_TINTA}">${rot?`+${rot} DIAS`:"INÍCIO"}</text></g>`;
 const fp=s0+passo*(D.peao-w),prog=$("#tbProg");prog.setAttribute("stroke-dasharray",`0 ${f1(s0)} ${f1(Math.max(0,fp-s0))} ${f1(L+10)}`);
 $("#tbFade").setAttribute("mask",fim?"":"url(#tbMs)");$("#tbFim").textContent=fim?"":"O caminho continua…";
 const pp=pt(fp+passo/2),tam=peq?42:54,pe=$("#tbPeao");pe.style.transform=`translate(${f1(pp.x-tam/2)}px,${f1(pp.y-tam*.72)}px)`;}
function tbAgenda(){if(TB.raf)return;TB.raf=requestAnimationFrame(()=>{TB.raf=0;if(CUR==="inicio")tbDesenha(false);});}
function vInicio(){
 if(!TB.ligado){TB.ligado=true;$("#app").addEventListener("click",e=>{const r=e.target.closest&&e.target.closest(".tb-hit");if(!r)return;if(r.dataset.d===today()){location.hash="hoje";return;}wk=monday(r.dataset.d);location.hash="cronograma";});}
 vEvo();const D=tbDados(),app=$("#app");tbBlocos();
 const her=document.createElement("div");her.className="tb-bloco";her.id="tbHeroiBloco";her.innerHTML=tbHeroiHTML(D);app.insertBefore(her,app.firstChild);
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.id="tbSvg";svg.setAttribute("class","tb-svg");svg.setAttribute("aria-hidden","true");app.insertBefore(svg,app.firstChild);
 const pe=document.createElement("div");pe.id="tbPeao";pe.className="tb-peao";pe.innerHTML=$("#bInicio svg").outerHTML;app.appendChild(pe);
 // ao abrir, as casas sobem do ponto em que estavam na última visita até o dia de hoje
 if(TB.w==null){let u=null;try{u=parseFloat(localStorage.getItem(TB_K));}catch(e){}if(u>=0)TB.w=u;}
 tbDesenha(true);
 if(TB.ro)TB.ro.disconnect();
 TB.ro=new ResizeObserver(()=>{if(CUR!=="inicio"||!TB.geo)return;const a=$("#app");if(!a)return;const bl=[...a.querySelectorAll(":scope>.tb-bloco")],ult=bl[bl.length-1];if(!ult)return;const H=Math.round(ult.getBoundingClientRect().bottom-a.getBoundingClientRect().top+(TB.geo.peq?280:320));if(a.clientWidth!==TB.larg||Math.abs(H-TB.alt)>2)tbAgenda();});TB.ro.observe(app);}
