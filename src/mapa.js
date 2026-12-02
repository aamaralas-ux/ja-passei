// Mapa mental genérico. Dados em dados/mapa-mental.json (veja o README):
// { "sobretitulo", "titulo", "destaque", "lead", "centro": [linha1, linha2], "introducao": true|false,
//   "prefixoRamo": "CAP.", "fonte": "texto do rodapé (HTML simples)",
//   "ramos": [[rótulo curto, título, subtítulo, árvore], ...] }
// nó da árvore: [texto, detalhe?, flags?, filhos?]  flags: "h" = cai muito, "p" = pegadinha
(function(){
const escH=s=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
window.mapaHTML=function(M){return `
<header>
 <div>
  <div class="eyebrow">${escH(M.sobretitulo||"")}</div>
  <h1>${escH(M.titulo||"Mapa mental")}${M.destaque?` <span>${escH(M.destaque)}</span>`:""}</h1>
  <p class="lead">${escH(M.lead||"Toque num ramo no mapa para ir direto a ele. Em cada ramo, toque num subitem para abrir o conceito e os subitens seguintes, um nível por vez.")}</p>
 </div>
 <div class="tools">
  <button class="tbtn" id="bMemo" aria-pressed="false">Modo memorizar</button>
  <button class="tbtn" id="bCol" aria-pressed="false">Abrir tudo</button>
 </div>
</header>
<div class="legend"><span><i></i>cai muito em prova</span><span><b>PEGADINHA</b>onde a banca costuma trocar</span><span>No modo memorizar, toque na faixa cinza para revelar.</span></div>
<div class="radial"><svg id="rad" viewBox="0 0 1000 640" role="img" aria-label="Mapa radial com ${(M.ramos||[]).length} ramos"></svg><p class="hint">toque num ramo ↓</p></div>
<nav class="chipnav" id="cn" aria-label="Ramos"></nav>
<div class="branches" id="br"></div>
${M.fonte?`<footer>${M.fonte}</footer>`:""}`;};
window.renderMapa=function(M){
const B=M.ramos||[];
const rot=i=>M.introducao&&i===0?"INTRO":(M.prefixoRamo||"RAMO")+" "+(M.introducao?i:i+1);
const num=i=>M.introducao&&i===0?"In":(M.introducao?i:i+1);

const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const count=n=>1+(n[3]||[]).reduce((a,c)=>a+count(c),0);
function li(n){const [t,d,f,ch]=n;const fl=f||"";const ex=!!(d||(ch&&ch.length));
 const lab=`<span class="n${fl.includes("h")?" hot":""}">${esc(t)}</span>`;
 return `<li${ex?' class="mx"':""}>${ex?`<button type="button" class="nt" aria-expanded="false"><span class="cv" aria-hidden="true">▸</span>${lab}${ch&&ch.length?`<span class="nk">${ch.length}</span>`:""}</button>`:lab}${fl.includes("p")?'<span class="pg">pegadinha</span>':""}${d?`<span class="d"><span>${esc(d)}</span></span>`:""}${ch&&ch.length?`<ul>${ch.map(li).join("")}</ul>`:""}</li>`;}
const br=document.getElementById("br");
br.innerHTML=B.map((b,i)=>`<section class="branch" id="r${i}" style="--c:var(--b${i%8})"><div class="bhead"><div class="bnum">${num(i)}</div><div><h2>${esc(b[1])}</h2><p>${esc(b[2])}</p></div><span class="bcount">${b[3].reduce((a,c)=>a+count(c),0)} nós</span></div><ul class="tree">${b[3].map(li).join("")}</ul><div class="bprog" data-b="${i}"></div></section>`).join("");
function prog(sec){const all=sec.querySelectorAll("li.mx").length,op=sec.querySelectorAll("li.mx.open").length;const el=sec.querySelector(".bprog");if(el)el.textContent=op?`${op} de ${all} subitens abertos`:"toque num subitem para abrir";}
function setOpen(li,on){li.classList.toggle("open",on);const b=li.querySelector(":scope>.nt");if(b)b.setAttribute("aria-expanded",on);
 if(!on)li.querySelectorAll("li.open").forEach(x=>{x.classList.remove("open");const bb=x.querySelector(":scope>.nt");if(bb)bb.setAttribute("aria-expanded","false");});}
br.querySelectorAll(".branch").forEach(prog);

// radial
const svg=document.getElementById("rad"),NS="http://www.w3.org/2000/svg",cx=500,cy=320;
let html="";const pos=[];
B.forEach((b,i)=>{const a=-Math.PI/2+i*2*Math.PI/B.length;pos.push([cx+Math.cos(a)*350,cy+Math.sin(a)*235]);});
B.forEach((b,i)=>{const [x,y]=pos[i];const mx=(cx+x)/2+(y-cy)*.12,my=(cy+y)/2-(x-cx)*.12;
 html+=`<path class="edge" d="M${cx},${cy} Q${mx},${my} ${x},${y}" stroke="var(--b${i%8})"/>`;});
html+=`<g class="center"><circle cx="${cx}" cy="${cy}" r="86"/><text x="${cx}" y="${cy-4}" font-size="${(M.centro[0]||"").length>6?30:44}">${esc(M.centro[0]||"")}</text><text x="${cx}" y="${cy+28}" font-size="17" font-weight="600">${esc(M.centro[1]||"")}</text></g>`;
B.forEach((b,i)=>{const [x,y]=pos[i];const words=b[0].split(" ");let lines=[];
 if(b[0].length>13&&words.length>1){const h=Math.ceil(words.length/2);lines=[words.slice(0,h).join(" "),words.slice(h).join(" ")];}else lines=[b[0]];
 const w=Math.max(...lines.map(l=>l.length))*12.6+44,h=lines.length*27+38;
 html+=`<g class="node" tabindex="0" role="link" data-i="${i}" aria-label="${esc(b[1])}"><rect x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" rx="16" stroke="var(--b${i%8})"/>
 <text class="num" x="${x}" y="${y-h/2+24}" text-anchor="middle" fill="var(--b${i%8})">${rot(i)}</text>
 ${lines.map((l,k)=>`<text x="${x}" y="${y-h/2+52+k*27}" text-anchor="middle">${esc(l)}</text>`).join("")}</g>`;});
svg.innerHTML=html;
function go(i){const el=document.getElementById("r"+i);el.scrollIntoView({behavior:"smooth",block:"start"});el.classList.remove("flash");void el.offsetWidth;el.classList.add("flash");}
document.getElementById("cn").innerHTML=B.map((b,i)=>`<button style="--c:var(--b${i%8})" data-i="${i}"><small>${rot(i)}</small>${esc(b[0])}</button>`).join("");
document.querySelectorAll("#cn button").forEach(x=>x.onclick=()=>go(x.dataset.i));
svg.querySelectorAll(".node").forEach(g=>{g.addEventListener("click",()=>go(g.dataset.i));g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go(g.dataset.i);}});});

// toggles
const wrap=document.querySelector(".mapa");
const bM=document.getElementById("bMemo"),bC=document.getElementById("bCol");
bM.onclick=()=>{const on=bM.getAttribute("aria-pressed")!=="true";bM.setAttribute("aria-pressed",on);br.classList.toggle("memo",on);br.querySelectorAll(".d.show").forEach(d=>d.classList.remove("show"));};
bC.onclick=()=>{const on=bC.getAttribute("aria-pressed")!=="true";bC.setAttribute("aria-pressed",on);bC.textContent=on?"Fechar tudo":"Abrir tudo";
 br.querySelectorAll("li.mx").forEach(x=>{x.classList.toggle("open",on);const b=x.querySelector(":scope>.nt");if(b)b.setAttribute("aria-expanded",on);});br.querySelectorAll(".branch").forEach(prog);};
br.addEventListener("click",e=>{const b=e.target.closest(".nt");if(!b)return;const li=b.parentElement;setOpen(li,!li.classList.contains("open"));
 if(li.classList.contains("open")){const d=li.querySelector(":scope>.d");if(d&&br.classList.contains("memo"))d.classList.remove("show");}
 const open=br.querySelectorAll("li.mx").length===br.querySelectorAll("li.mx.open").length;bC.setAttribute("aria-pressed",open);bC.textContent=open?"Fechar tudo":"Abrir tudo";prog(li.closest(".branch"));});
br.addEventListener("click",e=>{const d=e.target.closest(".d");if(d&&br.classList.contains("memo"))d.classList.toggle("show");});


};
})();
