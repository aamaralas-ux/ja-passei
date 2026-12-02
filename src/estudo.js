// ---------- Aprendizagem ativa (estudo reverso) ----------
// Entra no motor (src/app.js) pelo build, no lugar de /*{{ESTUDO}}*/, e usa o mesmo estado (S), o mesmo save() e as mesmas telas.
// Busca: "Incluir questão" abre a Bússola, com duas etapas (questão e explicação).
// Revisões: 24 horas e 14 dias do assunto (Feynman sobre 3 questões sorteadas do assunto e o resumo pessoal do assunto);
// 7 dias de cada questão (refazer 15 a 20 misturadas). Fonte: fila por prioridade. Caderno de Erros, Caderno por assunto,
// painel de Evolução, Configurações e ritual de foco. As regras ficam em src/aprendizagem.js (window.JP_APREND).
const AP=window.JP_APREND;
const EA_DIF={facil:"Fácil",medio:"Médio",dificil:"Difícil"};
const EA_SIT={novo:"Em andamento",aprendendo:"Aprendendo",consolidando:"Consolidando",dominado:"Dominado",reforco:"Precisa de reforço"};
const EA_ROT_ERRO={naosabia:"Não sabia o conteúdo",tempo:"Faltou tempo",conceito:"Conceito errado",memoria:"Esqueci o conteúdo",interpretacao:"Interpretei mal o enunciado",atencao:"Falta de atenção",pegadinha:"Pegadinha da banca",calculo:"Erro de cálculo"};
const EA_RES=[["conceito","Conceito principal"],["regra","Regra ou fundamento"],["pessoal","Explicação com as minhas palavras"],["atencao","Ponto de atenção"],["erro","Erro que preciso evitar"],["chave","Palavra-chave ou associação para lembrar"]];
const EA_TIPO={d1:"Revisão do assunto (24 horas)",d7:"Revisão de 7 dias",d14:"Reforço do assunto (14 dias)",reforco:"Baixo acerto",erro:"Caderno de Erros",extra:"Revisão extra",tema:"Revisão do assunto"};
const eaRegs=()=>S.regs||(S.regs={}),eaErros=()=>S.erros||(S.erros={}),eaPrefs=()=>S.prefs||(S.prefs={});
const eaId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const dBR=s=>s?String(s).split("-").reverse().join("/"):"";
const eaNorm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
const eaCurto=s=>{const l=String(s||"").replace(/\s+/g," ").trim();return l.length>90?l.slice(0,88).replace(/\s+\S*$/,"")+"…":l;};
const eaEnuncHTML=r=>r&&r.enunc?`<div class="eaEnunc">${esc(r.enunc)}</div>`:"";
const pctTxt=v=>v==null?"–":v+"%";
const eaBarra=v=>`<span class="eaBarra" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,v||0))}%"></i></span>`;
const eaEnc=k=>encodeURIComponent(k),eaDec=s=>{try{return decodeURIComponent(s);}catch(e){return s;}};
function eaSalvaReg(r){eaRegs()[r.id]=r;save("regs");}
function eaSalvaErro(e){eaErros()[e.id]=e;save("erros");}
function eaAtivo(r){$$("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.r===r));}
const eaFeitos=()=>Object.values(eaRegs()).filter(r=>r&&r.concl);
// estado de cada assunto (revisões de 24 horas e 14 dias e o resumo pessoal). Resumo antigo, escrito numa questão, passa para o assunto.
let EA_MIGROU=false;
function eaTemasEst(){const T=S.temas||(S.temas={});
 if(!EA_MIGROU){EA_MIGROU=true;let mudou=false;eaFeitos().forEach(r=>{const k=r.disc+"|"+r.assunto;if(r.resumo&&r.resumo.conceito&&!(T[k]&&T[k].resumo)){T[k]=Object.assign({},T[k],{resumo:r.resumo});mudou=true;}});if(mudou)save("temas");}
 return T;}
const eaTemas=()=>AP.temas(eaRegs(),eaTemasEst());
const eaTema=k=>eaTemas().find(t=>t.chave===k)||null;
function eaSalvaTema(k,e){eaTemasEst()[k]=e;save("temas");}

// conteúdos do plano: os assuntos do cronograma (matéria e assunto); os subtópicos de cada assunto são os subassuntos
function eaAssuntos(){const vistos=new Set(),out=[];ROWS.filter(r=>r.k&&r.mat).forEach(r=>{const k=r.mat+"|"+r.sub;if(vistos.has(k))return;vistos.add(k);out.push({disc:r.mat,assunto:r.sub,row:r});});return out;}
const eaSubs=a=>{const i=String(a).indexOf(": ");return i<0?[]:String(a).slice(i+2).split(" · ").map(s=>s.trim()).filter(Boolean);};
const eaFeitosCron=()=>new Set(eaAssuntos().filter(a=>isDone(a.row.id)).map(a=>a.disc+"|"+a.assunto));
const eaCiclo=()=>AP.ciclo(eaAssuntos(),eaRegs(),eaFeitosCron());
// disciplinas na ordem do plano; em pré-edital, os conhecimentos básicos vêm primeiro
function eaDiscs(){const ds=[...new Set(eaAssuntos().map(a=>a.disc))];if(CFG.edital!=="pre"||!CFG.grupos)return ds;return ds.filter(d=>CFG.grupos[d]==="basicos").concat(ds.filter(d=>CFG.grupos[d]!=="basicos"));}
const eaFila=()=>AP.filaFonte(eaRegs(),eaErros(),today(),eaTemasEst());

// ---------- IA (só quando o site roda dentro do claude.ai) ----------
const EA_IA=()=>`Você é uma orientadora de aprendizagem ativa e prepara um estudante para ${CFG.concurso||"uma avaliação"}${CFG.banca?" (banca "+CFG.banca+")":""}. Responda em português do Brasil, com linguagem simples, sem títulos em markdown. Se não tiver certeza de algo, diga que não tem.`;
const eaCtx=r=>`Disciplina: ${r.disc}\nAssunto: ${r.assunto}${r.sub?"\nSubassunto: "+r.sub:""}\nEnunciado da questão: ${r.enunc||r.ident||""}\nResposta correta: ${r.correta||""}`;
async function eaIAExplica(r,out,bt){if(!SAMPLE)return;bt.disabled=true;out.value="";
 const p=`${EA_IA()}\n\n${eaCtx(r)}\n\nEscreva uma explicação didática e objetiva, em até 250 palavras: a fundamentação teórica, por que a resposta está correta, as confusões que levam ao erro, um exemplo curto e uma dica para memorizar.`;
 try{const res=await SAMPLE(p,Object.assign({cache:false,onText:({text})=>{out.value=text;}},AIOPT));if(res&&res.text)out.value=res.text;}catch(e){const m=aiErr(e);if(m)toast(m);}bt.disabled=false;}
async function eaIAAvalia(pergunta,resposta,rs){
 const p=`${EA_IA()}\n\n${rs.map((r,i)=>`Questão ${i+1}\n${eaCtx(r)}\nExplicação registrada: ${(r.expl&&r.expl.texto)||""}`).join("\n\n")}\n\nPergunta de recuperação ativa (técnica Feynman), sobre o assunto dessas questões: ${pergunta}\nResposta do estudante, escrita sem consultar as explicações: """${String(resposta).slice(0,3000)}"""\n\nAvalie sem exigir as mesmas palavras. Devolva só um objeto JSON: {"precisao":bool,"compreensao":bool,"clareza":bool,"propria":bool,"lacunas":"o que faltou, em uma frase","melhorar":"o que fazer para melhorar, em uma frase"}. precisao: os conceitos estão certos; compreensao: mostra que entendeu o porquê; clareza: está simples e claro; propria: explica com as próprias palavras, sem repetir a teoria de forma mecânica.`;
 const j=await SAMPLE.json(p,Object.assign({cache:false},AIOPT));
 const marcas={precisao:!!j.precisao,compreensao:!!j.compreensao,clareza:!!j.clareza,propria:!!j.propria};
 const faltou=AP.CRITERIOS.filter(([k])=>!marcas[k]).map(([,t])=>t);
 return {marcas,ok:!faltou.length,faltou,dicas:[j.lacunas,j.melhorar].filter(Boolean).map(String),ia:1};}

// ---------- erros vindos das revisões ----------
function eaErroDaRevisao(r,motivo){const e=Object.values(eaErros()).find(x=>x&&x.reg===r.id&&!x.resolvido);
 if(e)eaSalvaErro(AP.registraErro(e,false,today()));else eaSalvaErro(AP.novoErro(r,{tipo:"outro",motivo},today()));}

// ---------- Busca ----------
function eaRevisoesCard(){
 const p=AP.pendentes(eaRegs(),today(),eaTemasEst()),d1=p.filter(x=>x.tipo==="d1"),d14=p.filter(x=>x.tipo==="d14"),d7=AP.selecionaD7(eaRegs(),today()),er=AP.errosPendentes(eaErros(),today());
 const item=(n,t,href)=>`<a class="eaRev${n?"":" zero"}" href="${href}"><b>${n}</b><span>${t}</span></a>`;
 return `<div class="card"><div class="head"><h3>Revisões programadas</h3><span class="mono muted">memorização 3D</span></div>
  <div class="eaRevs">${item(d1.length,d1.length===1?"assunto na revisão de 24 horas":"assuntos na revisão de 24 horas",d1[0]?"#tema-d1-"+eaEnc(d1[0].id):"#busca")}
  ${item(d7.length,"questões na revisão de 7 dias","#rev-d7")}${item(d14.length,d14.length===1?"assunto no reforço de 14 dias":"assuntos no reforço de 14 dias",d14[0]?"#tema-d14-"+eaEnc(d14[0].id):"#busca")}${item(er.length,"erros para recuperar",er[0]?"#rev-erro-"+er[0].id:"#erros")}</div></div>`;}
let EA_SEL=null;
// ---------- caderno do TecConcursos dentro do assunto (plano.tec: {"matéria|assunto": link do caderno compartilhado}) ----------
// O tamanho automático usa uma cópia fixa do iframe-resizer (vendor/iframeResizer.min.js), não o script baixado do TEC,
// e só aceita mensagens do TEC. Se o caderno não responder, fica a altura fixa com rolagem própria.
// O site não enxerga as respostas dentro do TEC; as feitas e os acertos anotados aqui vão para o mesmo registro do assunto em Hoje.
const eaTecUrl=(d,a)=>{const u=(CFG.tec||{})[d+"|"+a];return /^https:\/\/www\.tecconcursos\.com\.br\/caderno\/[A-Za-z0-9]+$/.test(u||"")?u:null;};
function eaTecHTML(d,a){const u=eaTecUrl(d,a);if(!u)return "";const r=ROWS.find(x=>x.k&&x.mat===d&&x.sub===a),o=r?A(r.id):{};
 return `<div class="card eaTec"><div class="head"><h3>Questões no TEC</h3><span class="mono muted">${r&&r.q?r.q+" questões no plano · "+esc(fmtL(r.d)):""}</span></div>
 <p class="muted eaNota">Resolva aqui mesmo. No fim, anote quantas fez e quantas acertou: é isso que entra na sua evolução. Errou uma importante? Inclua na Bússola logo abaixo.</p>
 <div class="eaTecF"><iframe src="${esc(u)}" title="Caderno do TecConcursos" loading="lazy" allow="fullscreen"></iframe></div>
 ${r?`<div class="eaTecN"><label>Feitas <input class="numin" type="number" min="0" inputmode="numeric" id="tecQ" value="${o.q||""}"></label>
 <label>Acertos <input class="numin" type="number" min="0" inputmode="numeric" id="tecA" value="${o.a||""}"></label>
 <span class="mono" id="tecP">${o.q?Math.round(Math.min(o.a||0,o.q)/o.q*100)+"% de acerto":""}</span>
 <a class="mono" href="${esc(u)}" target="_blank" rel="noopener">abrir no TEC</a></div>`:""}</div>`;}
let EA_TEC_LIB=null;
const eaTecLib=()=>EA_TEC_LIB||(EA_TEC_LIB=new Promise((ok,no)=>{if(window.iFrameResize)return ok(window.iFrameResize);const s=document.createElement("script");s.src="vendor/iframeResizer.min.js";
 s.onload=()=>window.iFrameResize?ok(window.iFrameResize):no(new Error("iframeResizer"));s.onerror=()=>{EA_TEC_LIB=null;no(new Error("iframeResizer"));};document.head.appendChild(s);}));
function eaTecTamanho(){const f=$(".eaTecF iframe");if(!f)return;
 eaTecLib().then(ir=>ir({checkOrigin:["https://www.tecconcursos.com.br"],warningTimeout:0,log:false,onResized:()=>f.closest(".eaTecF").classList.add("auto")},f)).catch(()=>{});}
function eaTecLiga(d,a){eaTecTamanho();const r=ROWS.find(x=>x.k&&x.mat===d&&x.sub===a);if(!r||!$("#tecQ"))return;
 const grava=()=>{const o=Object.assign({},S.aulas[r.id]||{});["q","a"].forEach(f=>{const v=Math.max(0,parseInt($(f==="q"?"#tecQ":"#tecA").value,10)||0);if(v)o[f]=v;else delete o[f];});
  if(o.a&&o.q&&o.a>o.q){o.a=o.q;$("#tecA").value=o.a;}
  if(Object.keys(o).length)S.aulas[r.id]=o;else delete S.aulas[r.id];save("aulas");
  $("#tecP").textContent=o.q?Math.round(Math.min(o.a||0,o.q)/o.q*100)+"% de acerto":"";if(o.q)toast("Questões do TEC registradas.");};
 $("#tecQ").onchange=grava;$("#tecA").onchange=grava;}

// ---------- ficha do assunto: acrescentar anotação ou resumo sem abrir o Caderno (botão flutuante) ----------
async function eaFichaGrava(k,{resumo,txt,fonte}){const id="nota-k-"+k,x=nBase(id);if(!x)return false;
 const d0=await nLoad(id);if(d0===null){toast("Não consegui abrir a ficha agora. Confira a internet e tente de novo.");return false;}
 const doc={r:resumo!=null?String(resumo):d0.r,e:d0.e.slice(),t:d0.t};
 if(txt&&String(txt).trim())doc.e.push({id:"e"+Date.now().toString(36),txt:String(txt).trim(),fonte:String(fonte||""),em:today(),ok:false});
 const r=await nSave(id,doc);nPut(id,Object.assign({},x,{at:Date.now(),c:doc.r.trim().length,n:doc.e.filter(e=>!e.ok).length}));
 if(!r.ok)toast("Não foi possível salvar a ficha.");return r.ok;}

// ---------- botão flutuante da ficha (Busca, Normativos e Simulado): matéria → assunto → criar a ficha ----------
const EA_FAB_ROTAS=/^(busca|normativos|simulados)(-|$)/;
let EA_FAB={m:null,k:null};
function eaFabSync(){let b=document.getElementById("eaFab");
 if(!b){b=document.createElement("button");b.id="eaFab";b.className="eaFab";b.type="button";b.setAttribute("aria-label","Fichas do Caderno");
  b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 14h8M8 18h5"/></svg><span>Ficha</span>`;
  b.onclick=()=>eaFabAbre();document.body.appendChild(b);}
 b.hidden=!EA_FAB_ROTAS.test((location.hash||"").slice(1));if(b.hidden)eaFabFecha();}
function eaFabFecha(){const p=document.getElementById("eaFabPop");if(p)p.remove();document.body.classList.remove("eaFabOn");}
function eaFabAbre(){let p=document.getElementById("eaFabPop");
 if(!p){p=document.createElement("div");p.id="eaFabPop";p.className="eaFabPop";p.setAttribute("role","dialog");p.setAttribute("aria-label","Fichas do Caderno");
  document.body.appendChild(p);document.body.classList.add("eaFabOn");p.addEventListener("keydown",e=>{if(e.key==="Escape")eaFabFecha();});}
 eaFabTela();}
function eaFabTela(){const p=document.getElementById("eaFabPop");if(!p)return;
 const cab=(t,volta)=>`<div class="eaFabCab">${volta?`<button class="btn sm ghost" id="fabVolta" aria-label="Voltar">←</button>`:""}<b>${esc(t)}</b><button class="btn sm ghost" id="fabX" aria-label="Fechar">✕</button></div>`;
 if(EA_FAB.k){const r=BYKEY[EA_FAB.k];if(!r){EA_FAB.k=null;return eaFabTela();}
  p.innerHTML=cab("Ficha do assunto",true)+`<div class="eaFabCorpo"><p class="mono muted">${esc(r.mat)}</p><h3>${esc(r.sub)}</h3>
   <label class="eaTxt">Resumo do assunto<textarea id="fabR" rows="5" placeholder="Carregando…" disabled></textarea></label>
   <label class="eaTxt">Nova anotação<textarea id="fabT" rows="4" placeholder="O que você quer lembrar: regra, exceção, pegadinha, artigo…"></textarea></label>
   <label class="eaTxt">Fonte (opcional)<input class="sel" id="fabF" placeholder="Ex.: questão do TEC, art. 153 da CF"></label>
   <div class="eaAcoes"><button class="btn" id="fabSalva">Salvar a ficha</button><a class="mono" href="#nota-k-${esc(r.k)}">abrir no Caderno</a></div></div>`;
  nLoad("nota-k-"+r.k).then(d=>{const t=$("#fabR");if(!t)return;if(d===null){t.placeholder="Não consegui abrir o resumo agora.";return;}t.value=d.r||"";t.disabled=false;t.placeholder="O essencial do assunto, com as suas palavras";});
  $("#fabSalva").onclick=async()=>{const R=$("#fabR"),T=$("#fabT").value;if(R.disabled&&!T.trim()){toast("Escreva a anotação.");return;}
   if(!T.trim()&&R.value===((NDOC["nota-k-"+r.k]||{}).r||"")){toast("Nada mudou na ficha.");return;}
   $("#fabSalva").disabled=true;if(await eaFichaGrava(r.k,{resumo:R.disabled?null:R.value,txt:T,fonte:$("#fabF").value})){toast("Ficha salva no Caderno.");EA_FAB.k=null;eaFabTela();}else $("#fabSalva").disabled=false;};}
 else if(EA_FAB.m){const as=eaAssuntos().filter(x=>x.disc===EA_FAB.m);
  p.innerHTML=cab(EA_FAB.m,true)+`<ol class="eaFabLista">${as.map(x=>{const st=nStDe(x.row.k);return `<li><span>${esc(x.assunto)}</span><button class="eaFabCria" data-fabk="${esc(x.row.k)}">${st?"editar a ficha":"criar a ficha"} →</button></li>`;}).join("")}</ol>`;
  $$("[data-fabk]",p).forEach(b=>b.onclick=()=>{EA_FAB.k=b.dataset.fabk;eaFabTela();});}
 else{const ms=eaDiscs();p.innerHTML=cab("Fichas do Caderno",false)+`<ul class="eaFabLista">${ms.map(m=>`<li><button class="eaFabMat" data-fabm="${esc(m)}">${esc(m)}<span class="mono muted">${eaAssuntos().filter(x=>x.disc===m).length} assuntos</span></button></li>`).join("")}</ul>`;
  $$("[data-fabm]",p).forEach(b=>b.onclick=()=>{EA_FAB.m=b.dataset.fabm;eaFabTela();});}
 const v=$("#fabVolta",p);if(v)v.onclick=()=>{if(EA_FAB.k)EA_FAB.k=null;else EA_FAB.m=null;eaFabTela();};
 $("#fabX",p).onclick=eaFabFecha;const f=p.querySelector("button,textarea");if(f)f.focus();}
window.addEventListener("hashchange",eaFabSync);setTimeout(eaFabSync,0);

function vBusca(){
 const sel=EA_SEL;EA_SEL=null;
 const c=eaCiclo(),ds=eaDiscs(),regs=Object.values(eaRegs()).filter(Boolean),and=regs.filter(r=>!r.concl).sort((a,b)=>a.criado<b.criado?1:-1),ult=regs.filter(r=>r.concl).sort((a,b)=>a.concl<b.concl?1:-1).slice(0,5);
 const pc=c.total?Math.round(100*c.feitos/c.total):0;
 app.innerHTML=`<div class="head"><h2>Busca</h2><span class="mono muted">${c.feitos}/${c.total} conteúdos</span></div>
 <ol class="eaGuia" aria-label="Como estudar">
  <li><b>Inclua questões.</b> Escolha a disciplina e o assunto e clique em Incluir questão. Na Bússola você registra o enunciado, a resposta correta e a explicação.</li>
  <li><b>24 horas depois:</b> revisão do assunto. O site sorteia 3 questões dele; você responde às perguntas de Feynman e escreve o resumo pessoal do assunto.</li>
  <li><b>7 dias depois:</b> refaça de 15 a 20 questões misturadas, marcando acerto e tempo.</li>
  <li><b>14 dias depois:</b> reforço do assunto, com Feynman de novo e o seu resumo para rever.</li>
  <li><b>Errou?</b> A questão vai para o Caderno de Erros e volta em 14 dias, até você acertar.</li></ol>
 ${eaRevisoesCard()}
 <div id="eaTecBox"></div>
 <div class="card"><div class="head"><h3>Incluir uma questão</h3></div>
  ${CFG.edital==="pre"?`<p class="muted eaNota">Pré-edital: comece pelos conhecimentos básicos, que costumam se repetir no edital.</p>`:""}
  <div class="eaForm"><label>Disciplina<select class="sel" id="eaDisc">${ds.map(d=>`<option>${esc(d)}</option>`).join("")}</select></label>
  <label>Assunto<select class="sel" id="eaAss"></select></label>
  <label id="eaSubL">Subassunto<select class="sel" id="eaSub"></select></label></div>
  <button class="btn" id="eaComecar" ${ds.length?"":"disabled"}>Incluir questão</button></div>
 <div class="card"><div class="head"><h3>Primeiro ciclo</h3><span class="mono">${pc}%</span></div>${eaBarra(pc)}
  <p class="muted" style="margin:8px 0 0">${c.completo?`Ciclo concluído. A <a href="#fonte">Fonte</a> está aberta para consolidar o que você aprendeu.`:`Cada conteúdo do plano precisa de pelo menos uma questão incluída (ou estar concluído no cronograma). Faltam ${c.total-c.feitos}.`}</p></div>
 ${and.length?`<div class="card"><div class="head"><h3>Questões em andamento</h3></div><div class="eaLista">${and.map(r=>`<div class="eaItem"><a href="#trajeto-${r.id}"><b>${esc(r.ident||"Questão sem enunciado")}</b><small>${esc(r.disc)} · ${esc(r.assunto)} · etapa ${Math.min(2,r.etapa||1)} de 2</small></a><button class="btn ghost sm" data-desc="${r.id}">Descartar</button></div>`).join("")}</div></div>`:""}
 ${ult.length?`<div class="card"><div class="head"><h3>Últimas questões incluídas</h3><a href="#resumos" class="mono">ver no Caderno</a></div><div class="eaLista">${ult.map(r=>`<a class="eaItem" href="#resumo-${r.id}"><b>${esc(r.ident)}</b><small>${esc(r.disc)} · ${esc(r.assunto)} · ${dBR(r.concl)} · ${EA_SIT[AP.situacao(r)]}</small></a>`).join("")}</div></div>`:""}`;
 const enche=()=>{const d=$("#eaDisc").value,as=eaAssuntos().filter(a=>a.disc===d);
  $("#eaAss").innerHTML=as.map((a,i)=>`<option value="${i}">${esc(a.assunto.length>90?a.assunto.slice(0,88)+"…":a.assunto)}${eaFeitos().some(r=>r.disc===d&&r.assunto===a.assunto)?" ✓":""}</option>`).join("");
  const sub=()=>{const a=as[+$("#eaAss").value]||{},ss=eaSubs(a.assunto||"");$("#eaSubL").hidden=!ss.length;$("#eaSub").innerHTML=`<option value="">Todos</option>`+ss.map(s=>`<option>${esc(s)}</option>`).join("");
   const tb=$("#eaTecBox");if(tb){tb.innerHTML=eaTecHTML(a.disc,a.assunto);eaTecLiga(a.disc,a.assunto);}};
  $("#eaAss").onchange=sub;sub();return as;};
 let as=ds.length?enche():[];if(ds.length)$("#eaDisc").onchange=()=>{as=enche();};
 $("#eaComecar").onclick=()=>{const a=as[+$("#eaAss").value];if(!a)return;eaNovaQuestao(a.disc,a.assunto,$("#eaSub").value||"");};
 if(sel){const i=sel.indexOf("|"),d=sel.slice(0,i),a=sel.slice(i+1);
  if(ds.includes(d)){$("#eaDisc").value=d;as=enche();const ix=as.findIndex(x=>x.assunto===a);if(ix>=0){$("#eaAss").value=String(ix);$("#eaAss").onchange();}
   const card=$("#eaComecar").closest(".card"),tec=$("#eaTecBox .eaTec");card.classList.add("eaDestaque");setTimeout(()=>tec?tec.scrollIntoView({block:"start"}):card.scrollIntoView({block:"center"}),0);}}
 $$("[data-desc]").forEach(b=>b.onclick=async()=>{if(!await askOk("Descartar esta questão? O que foi escrito nela será apagado.","Descartar"))return;delete eaRegs()[b.dataset.desc];save("regs");vBusca();});}
function eaNovaQuestao(disc,assunto,sub){const r={id:eaId("q"),disc,assunto,sub:sub||"",criado:today(),etapa:1,revs:[],concl:null};eaSalvaReg(r);location.hash="trajeto-"+r.id;}

// ---------- Bússola: incluir a questão em duas etapas ----------
const EA_PASSOS=["Questão","Explicação"];
function vTrajeto(id){const r=eaRegs()[id];
 if(!r){app.innerHTML=`<div class="card empty">Questão não encontrada. <a href="#busca">Voltar para a Busca</a></div>`;return;}
 const et=r.concl?3:Math.min(2,r.etapa||1);
 app.innerHTML=`<div class="head"><h2>Bússola</h2><a class="btn ghost sm" href="#busca">Voltar</a></div>
 <p class="muted eaCtx">${esc(r.disc)} · ${esc(r.assunto)}${r.sub?" · "+esc(r.sub):""}</p>
 <ol class="eaPassos" aria-label="Etapas">${EA_PASSOS.map((n,i)=>`<li class="${i+1===et?"on":i+1<et?"feito":""}" ${!r.concl&&i+1<et?`data-p="${i+1}" role="button" tabindex="0"`:""}><span>${i+1}</span>${n}</li>`).join("")}</ol>
 <div class="card eaEtapa" id="eaEtapa"></div>`;
 $$(".eaPassos li[data-p]").forEach(li=>li.onclick=()=>{r.etapa=+li.dataset.p;eaSalvaReg(r);vTrajeto(id);});
 [eaPasso1,eaPasso2,eaIncluida][et-1](r,$("#eaEtapa"));}
const eaVolta=r=>{eaSalvaReg(r);vTrajeto(r.id);window.scrollTo(0,0);};
function eaPasso1(r,el){
 const ds=eaDiscs(),as=eaAssuntos().filter(a=>a.disc===r.disc),ss=eaSubs(r.assunto);
 el.innerHTML=`<h3>1. Questão</h3><p class="muted">Cole ou escreva o enunciado e registre a resposta certa.</p>
 <label class="eaTxt">Enunciado da questão<textarea id="q1Enunc" rows="6" placeholder="Cole aqui o enunciado (e as alternativas, se houver)">${esc(r.enunc||r.ident||"")}</textarea></label>
 <div class="eaForm">
  <label>Disciplina<select class="sel" id="q1Disc">${ds.map(d=>`<option ${d===r.disc?"selected":""}>${esc(d)}</option>`).join("")}</select></label>
  <label>Assunto<select class="sel" id="q1Ass">${as.map(a=>`<option ${a.assunto===r.assunto?"selected":""}>${esc(a.assunto)}</option>`).join("")}</select></label>
  <label>Subassunto${ss.length?`<select class="sel" id="q1Sub"><option value="">—</option>${ss.map(s=>`<option ${s===r.sub?"selected":""}>${esc(s)}</option>`).join("")}</select>`:`<input id="q1Sub" value="${esc(r.sub||"")}" placeholder="Opcional">`}</label>
  <label>Banca ou instituição<input id="q1Banca" value="${esc(r.banca||CFG.banca||"")}" placeholder="Opcional"></label>
 </div>
 <fieldset class="eaOpc"><legend>Resultado</legend><label><input type="radio" name="q1Res" value="1" ${r.acertou===true?"checked":""}> Acertei</label><label><input type="radio" name="q1Res" value="0" ${r.acertou===false?"checked":""}> Errei</label></fieldset>
 <label class="eaTxt">Resposta correta<textarea id="q1Cor" rows="3" placeholder="A resposta certa e o motivo">${esc(r.correta||"")}</textarea></label>
 <div class="eaAcoes"><button class="btn" id="q1Ok">Salvar e seguir para a explicação</button></div>`;
 $("#q1Disc").onchange=()=>{const as2=eaAssuntos().filter(a=>a.disc===$("#q1Disc").value);$("#q1Ass").innerHTML=as2.map(a=>`<option>${esc(a.assunto)}</option>`).join("");};
 $("#q1Ok").onclick=()=>{const v=s=>($(s)||{}).value||"",res=$('[name="q1Res"]:checked'),enunc=v("#q1Enunc").trim();
  const falta=[!enunc&&"o enunciado da questão",!res&&"se acertou ou errou",!v("#q1Cor").trim()&&"a resposta correta"].filter(Boolean);
  if(falta.length){toast("Falta preencher "+falta.join(", ")+".");return;}
  Object.assign(r,{enunc,ident:eaCurto(enunc),disc:v("#q1Disc"),assunto:v("#q1Ass"),sub:v("#q1Sub").trim(),banca:v("#q1Banca").trim(),acertou:res.value==="1",correta:v("#q1Cor").trim(),etapa:2});
  eaVolta(r);};}
function eaPasso2(r,el){
 el.innerHTML=`<h3>2. Explicação</h3><p class="muted">Uma boa explicação traz a fundamentação, por que a resposta está certa, a confusão que leva ao erro e, se ajudar, um exemplo.</p>
 <div class="eaRef"><b>Resposta correta</b><p>${esc(r.correta)}</p></div>
 <label class="eaTxt">Explicação (edite com as suas palavras)<textarea id="q2Ex" rows="9" placeholder="Fundamentação, por que está certa, confusões comuns, exemplo">${esc((r.expl&&r.expl.texto)||"")}</textarea></label>
 <div class="eaAcoes"><button class="btn ghost ai" id="q2IA">✦ Pedir uma explicação ao Claude</button><button class="btn" id="q2Ok">Salvar a questão</button></div>`;
 $("#q2IA").onclick=()=>eaIAExplica(r,$("#q2Ex"),$("#q2IA"));
 $("#q2Ok").onclick=()=>{const t=$("#q2Ex").value.trim();if(t.length<30){toast("Escreva a explicação (pelo menos uma ou duas frases).");return;}
  r.expl={texto:t,em:today()};eaConclui(r);vTrajeto(r.id);window.scrollTo(0,0);};}
function eaConclui(r){r.concl=r.concl||today();r.etapa=3;
 if(r.acertou===false&&!Object.values(eaErros()).some(e=>e&&e.reg===r.id))eaSalvaErro(AP.novoErro(r,{},today()));
 eaSalvaReg(r);}
function eaIncluida(r,el){const tm=eaTema(r.disc+"|"+r.assunto),rv=AP.revisoes(r).d7;
 const prox=tm&&!tm.d1.feita?`A revisão deste assunto (Feynman com 3 questões sorteadas e o seu resumo pessoal) fica para <b>${dBR(tm.d1.venc)}</b>.`:tm&&!tm.d14.feita?`Ela entra no sorteio do reforço deste assunto em <b>${dBR(tm.d14.venc)}</b>.`:"";
 el.innerHTML=`<div class="eaFim"><h3>✓ Questão incluída</h3><p>${prox}</p>
 <ul class="eaDatas">${tm?`<li><b>${dBR(tm.d1.venc)}</b> revisão do assunto (24 horas)${tm.d1.feita?" · feita":""}</li>`:""}<li><b>${dBR(rv.venc)}</b> esta questão volta na revisão de 7 dias</li>${tm?`<li><b>${dBR(tm.d14.venc)}</b> reforço do assunto (14 dias)${tm.d14.feita?" · feito":""}</li>`:""}</ul>
 ${r.acertou===false?`<p>A questão foi para o <a href="#erros">Caderno de Erros</a> e volta em ${dBR(AP.addDias(r.concl,14))}.</p>`:""}
 <div class="eaAcoes"><button class="btn" id="q5Nova">Incluir outra questão deste assunto</button><a class="btn ghost" href="#busca">Voltar para a Busca</a></div></div>`;
 $("#q5Nova").onclick=()=>eaNovaQuestao(r.disc,r.assunto,r.sub);}

// ---------- Feynman: avaliação e lista do que a resposta precisa ter ----------
function eaAvaliacaoHTML(f){
 if(f.ok)return `<p class="eaOk">✓ Resposta completa.${f.dicas&&f.dicas.length?" "+esc(f.dicas.join(" ")):""}</p>`;
 const itens=[...(f.faltou||[]).map(t=>"Falta: "+t.toLowerCase()+"."),...(f.dicas||[])];
 return itens.length?`<div class="eaFalta"><b>Para melhorar</b><ul>${itens.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>`:"";}
function eaChecklist(i,marcas){return `<fieldset class="eaChk" data-i="${i}"><legend>Compare com as explicações e marque o que a sua resposta tem</legend>${AP.CRITERIOS.map(([k,t])=>`<label><input type="checkbox" data-k="${k}" ${marcas&&marcas[k]?"checked":""}> ${t}</label>`).join("")}</fieldset>`;}
const eaResumoHTML=R=>R&&R.conceito?`<div class="eaResumo">${EA_RES.filter(([k])=>R[k]).map(([k,t])=>`<div><b>${t}</b><p>${esc(R[k])}</p></div>`).join("")}</div>`:`<p class="muted">Ainda sem resumo. Ele é escrito na revisão de 24 horas do assunto.</p>`;

// ---------- revisão do assunto (24 horas e 14 dias): Feynman com 3 questões sorteadas e resumo pessoal ----------
let EA_TS=null;
function vRevTema(tipo,k){k=eaDec(k);const tm=eaTema(k),cab=`<div class="head"><h2>${tipo==="d1"?"Revisão do assunto":"Reforço do assunto"}</h2><a class="btn ghost sm" href="#busca">Voltar</a></div>`;
 if(!tm){app.innerHTML=cab+`<div class="card empty">Este assunto ainda não tem questões incluídas.</div>`;return;}
 const est=eaTemasEst()[k]||{},feita=tm[tipo]&&tm[tipo].feita;
 if(feita&&!(EA_TS&&EA_TS.k===k&&EA_TS.tipo===tipo)){app.innerHTML=cab+`<p class="muted eaCtx">${esc(tm.disc)} · ${esc(tm.assunto)}</p><div class="card">Revisão feita em ${dBR(feita.em)}. <a href="#tema-${eaEnc(k)}">Ver o assunto no Caderno</a></div>`;return;}
 if(!EA_TS||EA_TS.k!==k||EA_TS.tipo!==tipo||EA_TS.dia!==today())EA_TS={k,tipo,dia:today(),ids:AP.sorteia(eaRegs(),k,3),fase:"responder",fey:AP.perguntasFeynman(tm,tipo==="d1"?"d0":"d14").map(p=>({p,r:""}))};
 const E=EA_TS,rs=E.ids.map(id=>eaRegs()[id]).filter(Boolean),R=est.resumo||{};
 const passos=["Feynman","Conferir","Resumo"],at=E.fase==="responder"?0:E.fase==="conferir"?1:2;
 app.innerHTML=cab+`<p class="muted eaCtx">${esc(tm.disc)} · ${esc(tm.assunto)} · ${tipo==="d1"?"24 horas":"14 dias"}</p>
 <ol class="eaPassos">${passos.map((n,i)=>`<li class="${i===at?"on":i<at?"feito":""}"><span>${i+1}</span>${n}</li>`).join("")}</ol>
 <div class="card eaEtapa" id="eaEtapa"></div>`;
 const el=$("#eaEtapa");
 const enunciados=`<h3>Questões sorteadas do assunto</h3>${rs.length<3?`<p class="muted">O assunto tem ${rs.length} ${rs.length===1?"questão":"questões"}; entram todas.</p>`:""}${rs.map((r,i)=>`<div class="eaSort"><b>Questão ${i+1}</b>${r.enunc?eaEnuncHTML(r):`<p>${esc(r.ident)}</p>`}</div>`).join("")}`;
 if(E.fase==="responder"){
  el.innerHTML=`${enunciados}<p class="muted">Responda sem olhar as explicações nem o resumo: explique de um jeito simples, como se ensinasse alguém.</p>
  ${E.fey.map((f,i)=>`<div class="eaFey"><b>Pergunta ${i+1}</b><p>${esc(f.p)}</p><textarea id="tsR${i}" rows="5" aria-label="Resposta da pergunta ${i+1}">${esc(f.r)}</textarea></div>`).join("")}
  <div class="eaAcoes"><button class="btn" id="tsConf">Conferir as respostas</button></div>`;
  $("#tsConf").onclick=async()=>{const v=E.fey.map((f,i)=>$("#tsR"+i).value.trim());if(v.some(x=>!x)){toast("Responda às duas perguntas antes de conferir.");return;}
   E.fey.forEach((f,i)=>{f.r=v[i];});E.fase="conferir";vRevTema(tipo,k);
   if(SAMPLE){for(let i=0;i<2;i++){const box=$("#tsIA"+i);if(box)box.textContent="O Claude está avaliando…";try{Object.assign(E.fey[i],await eaIAAvalia(E.fey[i].p,E.fey[i].r,rs));}catch(e){if(box)box.textContent=aiErr(e)||"";}}vRevTema(tipo,k);}};return;}
 if(E.fase==="conferir"){
  el.innerHTML=`${E.fey.map((f,i)=>`<div class="eaFey"><b>Pergunta ${i+1}</b><p>${esc(f.p)}</p><textarea rows="4" readonly>${esc(f.r)}</textarea>
   <div class="ai eaIAAv" id="tsIA${i}"></div><div class="noai">${eaChecklist(i,f.marcas)}</div>${f.marcas||f.ia?eaAvaliacaoHTML(f):""}</div>`).join("")}
  <h3>Compare com as questões sorteadas</h3>${rs.map((r,i)=>`<details class="eaDet" open><summary>Questão ${i+1}: ${esc(r.ident)}</summary><div class="eaRef"><b>Resposta correta</b><p>${esc(r.correta)}</p><b>Explicação</b><p>${esc((r.expl&&r.expl.texto)||"")}</p></div></details>`).join("")}
  <div class="eaAcoes"><button class="btn ghost" id="tsRe">Reescrever as respostas</button><button class="btn ghost noai" id="tsAv">Ver o que faltou</button><button class="btn" id="tsOk">Seguir para o resumo</button></div>`;
  const marca=()=>{$$(".eaChk",el).forEach(fs=>{const i=+fs.dataset.i;if(E.fey[i].ia)return;const m={};$$("input",fs).forEach(x=>{m[x.dataset.k]=x.checked;});
   Object.assign(E.fey[i],{marcas:m},AP.avaliaSemIA(E.fey[i].r,m,rs.map(r=>((r.expl&&r.expl.texto)||"")+" "+(r.correta||"")).join(" "),E.fey[i].p));});};
  $("#tsRe").onclick=()=>{E.fase="responder";E.fey=E.fey.map(f=>({p:f.p,r:f.r}));vRevTema(tipo,k);};
  $("#tsAv").onclick=()=>{marca();vRevTema(tipo,k);};
  $("#tsOk").onclick=()=>{marca();E.fase="resumo";vRevTema(tipo,k);window.scrollTo(0,0);};return;}
 el.innerHTML=`<h3>Resumo pessoal do assunto</h3><p class="muted">${R.conceito?"Reveja o seu resumo e corrija o que mudou na sua compreensão.":"Escreva você mesmo. O resumo fica no Caderno, ligado a este assunto."}</p>
 ${EA_RES.map(([kk,t])=>`<label class="eaTxt">${t}${["conceito","regra","pessoal"].includes(kk)?"":" <small class=\"muted\">(opcional)</small>"}<textarea id="ts${kk}" rows="${kk==="pessoal"?4:2}">${esc(R[kk]||"")}</textarea></label>`).join("")}
 <div class="eaAcoes"><button class="btn" id="tsSalva">Salvar o resumo e concluir a revisão</button></div>`;
 $("#tsSalva").onclick=()=>{const v={};EA_RES.forEach(([kk])=>{v[kk]=$("#ts"+kk).value.trim();});
  if(!v.conceito||!v.regra||!v.pessoal){toast("Preencha pelo menos o conceito, a regra e a explicação com as suas palavras.");return;}
  const nota=E.fey.filter(f=>f.ok).length/2;
  const novo=AP.registraTema(Object.assign({},est,{resumo:Object.assign({},R,v,{em:R.em||today(),atualizado:today()})}),tipo,{nota,em:today(),regs:E.ids,fey:E.fey});
  eaSalvaTema(k,novo);
  rs.forEach(r=>eaSalvaReg(AP.registraRevisao(r,"tema",{nota,em:today()})));
  EA_TS=null;toast("Revisão do assunto concluída. O resumo está no Caderno.");eaProxima();};}

// depois de uma revisão, vai para a próxima da fila (ou volta para a Busca ou a Fonte)
function eaProxima(){const f=eaFila();location.hash=f.length?eaLink(f[0]):eaCiclo().completo?"fonte":"busca";}
const eaLink=x=>x.tipo==="d1"||x.tipo==="d14"?"tema-"+x.tipo+"-"+eaEnc(x.id):x.tipo==="d7"?"rev-d7":x.tipo==="erro"?"rev-erro-"+x.id:"rev-ref-"+x.id;

// ---------- revisão de 7 dias: 15 a 20 questões misturadas, com acerto e tempo ----------
let EA_D7=null;
function vRevD7(){
 if(!EA_D7||EA_D7.dia!==today())EA_D7={dia:today(),ids:AP.selecionaD7(eaRegs(),today()),i:0,res:[]};
 const S7=EA_D7,cab=`<div class="head"><h2>Revisão de 7 dias</h2><a class="btn ghost sm" href="#busca">Voltar</a></div>`;
 if(!S7.ids.length){app.innerHTML=cab+`<div class="card empty">Nenhuma revisão de 7 dias vencida hoje.</div>`;return;}
 if(S7.i>=S7.ids.length){const ok=S7.res.filter(x=>x.nota===1).length,tm=S7.res.length?Math.round(S7.res.reduce((s,x)=>s+x.seg,0)/S7.res.length):0;
  app.innerHTML=cab+`<div class="card eaFim"><h3>Sessão concluída</h3><div class="kpis"><div class="kpi"><b>${S7.res.length}</b><span>questões</span></div><div class="kpi"><b>${ok}</b><span>acertos</span></div><div class="kpi"><b>${S7.res.length-ok}</b><span>erros</span></div><div class="kpi"><b>${tm}s</b><span>tempo médio</span></div></div>
  <p class="muted">Os erros foram para o Caderno de Erros. A Evolução já mostra o resultado.</p><div class="eaAcoes"><a class="btn" href="#painel">Ver a Evolução</a><a class="btn ghost" href="#busca">Voltar</a></div></div>`;EA_D7=null;return;}
 const r=eaRegs()[S7.ids[S7.i]];if(!r){S7.i++;vRevD7();return;}
 const t0=Date.now();
 app.innerHTML=cab+`<p class="muted eaCtx">Questão ${S7.i+1} de ${S7.ids.length} · assuntos misturados</p>
 <div class="card eaEtapa"><p class="muted">${[r.disc,r.assunto,r.sub,r.banca].filter(Boolean).map(esc).join(" · ")}</p>${r.enunc?eaEnuncHTML(r):`<h3>${esc(r.ident)}</h3>`}
 <p>Resolva esta questão de novo, sem olhar o resumo, e marque o resultado. O tempo conta desde que a questão apareceu.</p>
 <div class="eaAcoes"><button class="btn" id="d7Ok">Acertei</button><button class="btn ghost" id="d7Er">Errei</button></div></div>`;
 const marca=nota=>{const seg=(Date.now()-t0)/1000,rv=AP.revisoes(r).d7,tipo=rv&&!rv.feita&&rv.venc<=today()?"d7":"extra";
  eaSalvaReg(AP.registraRevisao(r,tipo,{nota,em:today(),seg}));if(!nota)eaErroDaRevisao(r,"Errou na revisão de 7 dias");S7.res.push({nota,seg});S7.i++;vRevD7();window.scrollTo(0,0);};
 $("#d7Ok").onclick=()=>marca(1);$("#d7Er").onclick=()=>marca(0);}
// reforço de uma questão com baixo acerto (fila da Fonte): resolver de novo e marcar
function vRevRef(id){const r=eaRegs()[id];if(!r){location.hash="fonte";return;}const t0=Date.now();
 app.innerHTML=`<div class="head"><h2>Reforço</h2><a class="btn ghost sm" href="#fonte">Voltar</a></div><div class="card eaEtapa">${r.enunc?eaEnuncHTML(r):`<h3>${esc(r.ident)}</h3>`}
 <p class="muted">${esc(r.disc)} · ${esc(r.assunto)} · acerto até agora: ${pctTxt(Math.round(100*(AP.taxa(r)||0)))}</p><p>Resolva de novo, sem consultar, e marque o resultado.</p>
 <div class="eaAcoes"><button class="btn" id="rfOk">Acertei</button><button class="btn ghost" id="rfEr">Errei</button></div></div>`;
 const marca=nota=>{eaSalvaReg(AP.registraRevisao(r,"extra",{nota,em:today(),seg:(Date.now()-t0)/1000}));if(!nota)eaErroDaRevisao(r,"Errou no reforço");eaProxima();};
 $("#rfOk").onclick=()=>marca(1);$("#rfEr").onclick=()=>marca(0);}

// ---------- Caderno de Erros ----------
let EA_EF={disc:"",sit:"abertos"};
function vErros(){const hoje=today(),es=Object.values(eaErros()).filter(Boolean),ds=[...new Set(es.map(e=>e.disc))].sort();
 const lista=es.filter(e=>(!EA_EF.disc||e.disc===EA_EF.disc)&&(EA_EF.sit==="todos"||(EA_EF.sit==="abertos"?!e.resolvido:!!e.resolvido))).sort((a,b)=>AP.vencimentoErro(a)<AP.vencimentoErro(b)?-1:1);
 app.innerHTML=`<div class="head"><h2>Caderno de Erros</h2><span class="mono muted">${es.filter(e=>!e.resolvido).length} abertos · ${es.filter(e=>e.resolvido).length} resolvidos</span></div>
 <p class="muted eaLead">Cada erro volta para revisão 14 dias depois. Ele só sai daqui quando você acerta numa nova tentativa, não quando relê a explicação.</p>
 <div class="filters eaFiltros"><select class="sel" id="efSit"><option value="abertos">Abertos</option><option value="resolvidos">Resolvidos</option><option value="todos">Todos</option></select>
  <select class="sel" id="efDisc"><option value="">Todas as disciplinas</option>${ds.map(d=>`<option ${d===EA_EF.disc?"selected":""}>${esc(d)}</option>`).join("")}</select></div>
 ${lista.length?lista.map(e=>{const v=AP.vencimentoErro(e),r=eaRegs()[e.reg];return `<div class="card eaErro"><div class="head"><h3>${esc(e.ident||"Questão")}</h3><span class="chip" style="color:${e.resolvido?"var(--ok)":v<=hoje?"var(--bad)":"var(--muted)"}">${e.resolvido?"resolvido em "+dBR(e.resolvido):v<=hoje?"revisar agora":"revisão em "+dBR(v)}</span></div>
  <p class="muted">${esc(e.disc)} · ${esc(e.assunto)}${e.tipo&&EA_ROT_ERRO[e.tipo]?" · "+EA_ROT_ERRO[e.tipo]:""} · ${dBR(e.em)}${e.reinc&&e.reinc.length?` · <b>${e.reinc.length} ${e.reinc.length===1?"reincidência":"reincidências"}</b>`:""}</p>
  ${e.motivo?`<p><b>Motivo:</b> ${esc(e.motivo)}</p>`:""}
  <details class="eaDet"><summary>Resposta correta e explicação</summary><p>${esc(e.correta)}</p><p class="muted">${esc(e.expl||(r&&r.expl&&r.expl.texto)||"")}</p></details>
  <div class="eaAcoes">${!e.resolvido&&v<=hoje?`<a class="btn sm" href="#rev-erro-${e.id}">Recuperar agora</a>`:""}${r?`<a class="btn ghost sm" href="#resumo-${r.id}">Ver a questão</a>`:""}</div></div>`;}).join(""):`<div class="card empty">${es.length?"Nada com esses filtros.":"Nenhum erro registrado. Quando você errar uma questão na Bússola ou numa revisão, ela aparece aqui."}</div>`}`;
 $("#efSit").value=EA_EF.sit;
 [["#efSit","sit"],["#efDisc","disc"]].forEach(([s,k])=>{$(s).onchange=()=>{EA_EF[k]=$(s).value;vErros();};});}
function vRevErro(id){const e=eaErros()[id];if(!e){location.hash="erros";return;}const r0=eaRegs()[e.reg];
 app.innerHTML=`<div class="head"><h2>Recuperar um erro</h2><a class="btn ghost sm" href="#erros">Voltar</a></div><div class="card eaEtapa">${r0&&r0.enunc?eaEnuncHTML(r0):`<h3>${esc(e.ident)}</h3>`}
 <p class="muted">${esc(e.disc)} · ${esc(e.assunto)}${e.motivo?" · da outra vez: "+esc(e.motivo):""}</p>
 <p>Escreva a resposta certa e o porquê, sem consultar.</p><textarea id="erResp" rows="4"></textarea>
 <div class="eaAcoes"><button class="btn" id="erVer">Conferir</button></div><div id="erRef" hidden></div></div>`;
 $("#erVer").onclick=()=>{if(!$("#erResp").value.trim()){toast("Escreva a sua resposta antes de conferir.");return;}$("#erResp").readOnly=true;$("#erVer").hidden=true;const ref=$("#erRef");ref.hidden=false;
  ref.innerHTML=`<div class="eaRef"><b>Resposta correta</b><p>${esc(e.correta)}</p><b>Explicação</b><p>${esc(e.expl||"")}</p></div><h3>Você acertou desta vez?</h3>
  <div class="eaAcoes"><button class="btn" id="erOk">Acertei</button><button class="btn ghost" id="erNo">Errei de novo</button></div>`;
  const fim=ok=>{eaSalvaErro(AP.registraErro(e,ok,today()));const r=eaRegs()[e.reg];if(r)eaSalvaReg(AP.registraRevisao(r,"erro",{nota:ok?1:0,em:today(),resp:$("#erResp").value.trim()}));
   toast(ok?"Erro resolvido.":"Fica no Caderno de Erros; volta daqui a 14 dias.");eaProxima();};
  $("#erOk").onclick=()=>fim(true);$("#erNo").onclick=()=>fim(false);};}

// ---------- Fonte ----------
function vFonte(){const c=eaCiclo(),f=eaFila();
 const grupos=[[1,"Revisões atrasadas"],[2,"Questões com baixo acerto"],[3,"Agendadas para hoje (assuntos de 24 horas e questões de 7 dias)"],[4,"Reforço dos assuntos (14 dias)"],[5,"Caderno de Erros"]];
 if(!c.completo){app.innerHTML=`<div class="head"><h2>Fonte</h2><span class="mono muted">fechada</span></div>
  <div class="card"><h3>A Fonte abre quando você concluir o primeiro ciclo da Busca</h3>${eaBarra(c.total?100*c.feitos/c.total:0)}
  <p class="muted">${c.feitos} de ${c.total} conteúdos com questão incluída. Na Fonte, a prioridade passa a ser revisar e recuperar o que você aprendeu.</p>
  <p>Enquanto isso, as revisões programadas ficam na <a href="#busca">Busca</a>${f.length?` (${f.length} na fila agora)`:""}.</p></div>`;return;}
 const nome=x=>{if(x.tipo==="d1"||x.tipo==="d14"){const [d,a]=x.id.split("|");return {ident:a,disc:d,assunto:"assunto"};}return (x.tipo==="erro"?eaErros()[x.id]:eaRegs()[x.id])||{};};
 app.innerHTML=`<div class="head"><h2>Fonte</h2><span class="mono muted">${f.length} na fila</span></div>
 <p class="muted eaLead">Consolidação: revise primeiro o que está atrasado e o que você mais erra.</p>
 <div class="kpis eaKpis">${grupos.map(([p,t])=>`<div class="kpi"><b>${f.filter(x=>x.prioridade===p).length}</b><span>${t}</span></div>`).join("")}</div>
 ${f.length?`<div class="eaAcoes"><a class="btn" href="#${eaLink(f[0])}">Começar pela primeira</a></div>`+grupos.filter(([p])=>f.some(x=>x.prioridade===p)).map(([p,t])=>`<div class="card"><div class="head"><h3>${p}. ${t}</h3></div><div class="eaLista">${f.filter(x=>x.prioridade===p).slice(0,20).map(x=>{const o=nome(x);
  return `<a class="eaItem" href="#${eaLink(x)}"><b>${esc(o.ident||"Questão")}</b><small>${esc(o.disc||"")}${o.assunto&&o.assunto!=="assunto"?" · "+esc(o.assunto):""} · ${EA_TIPO[x.tipo]||x.tipo}${x.atraso?` · ${x.atraso} ${x.atraso===1?"dia":"dias"} de atraso`:""}</small></a>`;}).join("")}</div></div>`).join(""):`<div class="card empty">Nada na fila hoje. Volte à <a href="#busca">Busca</a> para incluir questões novas.</div>`}`;}

// ---------- Caderno: resumos dos assuntos e as questões de cada um ----------
function eaCadernoCard(){const n=eaTemas().filter(t=>t.resumo&&t.resumo.conceito).length;return `<a class="card eaCadLink" href="#resumos"><b>Resumos dos assuntos</b><span class="muted">${n} ${n===1?"resumo pessoal":"resumos pessoais"}, com as questões, as explicações, o histórico de revisões e a evolução</span></a>`;}
let EA_RF={q:"",disc:"",de:"",ate:""};
const eaTaxaTema=tm=>{const t=tm.regs.flatMap(id=>AP.tentativas(eaRegs()[id]));return t.length?Math.round(100*t.reduce((s,x)=>s+x.nota,0)/t.length):null;};
function vResumos(){const ts=eaTemas(),ds=[...new Set(ts.map(t=>t.disc))].sort(),q=eaNorm(EA_RF.q).trim();
 const lista=ts.filter(t=>(!EA_RF.disc||t.disc===EA_RF.disc)&&(!EA_RF.de||t.inicio>=EA_RF.de)&&(!EA_RF.ate||t.inicio<=EA_RF.ate)
  &&(!q||eaNorm([t.disc,t.assunto,...Object.values(t.resumo||{}),...t.regs.map(id=>{const r=eaRegs()[id]||{};return [r.enunc||r.ident,r.correta,r.expl&&r.expl.texto].join(" ");})].join(" ")).includes(q))).sort((a,b)=>a.inicio<b.inicio?1:-1);
 app.innerHTML=`<div class="head"><h2>Caderno · resumos dos assuntos</h2><a class="btn ghost sm" href="#caderno">Fichas do Caderno</a></div>
 <p class="muted eaLead">${esc(CFG.concurso||CFG.subtitulo||"")}${CFG.concurso?" · ":""}${ts.length} ${ts.length===1?"assunto":"assuntos"} com questões · ${eaFeitos().length} questões</p>
 <div class="filters eaFiltros"><input class="sel" id="rfQ" placeholder="Pesquisar" value="${esc(EA_RF.q)}">
  <select class="sel" id="rfDisc"><option value="">Todas as disciplinas</option>${ds.map(d=>`<option ${d===EA_RF.disc?"selected":""}>${esc(d)}</option>`).join("")}</select>
  <label class="eaData">de <input type="date" class="sel" id="rfDe" value="${EA_RF.de}"></label><label class="eaData">até <input type="date" class="sel" id="rfAte" value="${EA_RF.ate}"></label></div>
 ${lista.length?`<div class="eaLista">${lista.map(t=>`<a class="card eaItem" href="#tema-${eaEnc(t.chave)}"><b>${esc(t.assunto)}</b><small>${esc(t.disc)} · ${t.regs.length} ${t.regs.length===1?"questão":"questões"} · desde ${dBR(t.inicio)} · acerto ${pctTxt(eaTaxaTema(t))}</small>
  <p>${t.resumo&&t.resumo.conceito?esc(t.resumo.conceito):`<span class="muted">Resumo na revisão de 24 horas (${dBR(t.d1.venc)})</span>`}</p></a>`).join("")}</div>`:`<div class="card empty">${ts.length?"Nada com esses filtros.":"Os assuntos com questões incluídas aparecem aqui."}</div>`}`;
 const liga=(s,kk,ev)=>{const x=$(s);if(x)x[ev||"onchange"]=()=>{EA_RF[kk]=x.value;vResumos();if(kk==="q"){const n=$("#rfQ");n.focus();n.setSelectionRange(n.value.length,n.value.length);}};};
 liga("#rfQ","q","oninput");[["#rfDisc","disc"],["#rfDe","de"],["#rfAte","ate"]].forEach(([s,kk])=>liga(s,kk));}
let EA_EDITA=null;
function vTemaCad(k){k=eaDec(k);const tm=eaTema(k);if(!tm){app.innerHTML=`<div class="card empty">Assunto sem questões. <a href="#resumos">Voltar</a></div>`;return;}
 const est=eaTemasEst()[k]||{},R=est.resumo||{},ed=EA_EDITA==="t:"+k,rs=tm.regs.map(id=>eaRegs()[id]).filter(Boolean),es=Object.values(eaErros()).filter(e=>e&&tm.regs.includes(e.reg));
 app.innerHTML=`<div class="head"><h2>${esc(tm.assunto)}</h2><a class="btn ghost sm" href="#resumos">Voltar</a></div>
 <p class="muted eaCtx">${esc(tm.disc)} · ${rs.length} ${rs.length===1?"questão":"questões"} · desde ${dBR(tm.inicio)}</p>
 <div class="card"><div class="head"><h3>Resumo pessoal do assunto</h3>${R.conceito?`<button class="btn ghost sm" id="tcEd">${ed?"Cancelar":"Editar"}</button>`:""}</div>
  ${ed?EA_RES.map(([kk,t])=>`<label class="eaTxt">${t}<textarea id="tcE${kk}" rows="2">${esc(R[kk]||"")}</textarea></label>`).join("")+`<div class="eaAcoes"><button class="btn" id="tcSalva">Salvar</button></div>`:eaResumoHTML(R)}</div>
 <div class="card"><h3>Questões do assunto</h3><div class="eaLista">${rs.map(r=>`<a class="eaItem" href="#resumo-${r.id}"><b>${esc(r.ident)}</b><small>${dBR(r.concl)} · ${r.acertou?"acertou":"errou"} na primeira tentativa · ${EA_SIT[AP.situacao(r)]}</small></a>`).join("")}</div></div>
 <div class="card"><h3>Revisões do assunto</h3>${(est.revs||[]).length?`<table class="eaTab"><thead><tr><th>Data</th><th>Revisão</th><th>Feynman</th><th>Questões</th></tr></thead><tbody>${est.revs.map(v=>`<tr><td>${dBR(v.em)}</td><td>${v.tipo==="d1"?"24 horas":"14 dias"}</td><td>${v.nota===1?"completo":v.nota>0?"em parte":"a melhorar"}</td><td>${(v.regs||[]).length}</td></tr>`).join("")}</tbody></table>`:""}
  <p class="muted">${["d1","d14"].map(kk=>`${kk==="d1"?"24 horas":"14 dias"}: ${tm[kk].feita?"feita":tm[kk].venc<today()?"atrasada desde "+dBR(tm[kk].venc):dBR(tm[kk].venc)}`).join(" · ")}${(x=>x&&x[1].venc<=today()?` · <a href="#tema-${x[0]}-${eaEnc(k)}">fazer agora</a>`:"")([["d1",tm.d1],["d14",tm.d14]].find(([,v])=>!v.feita))}</p></div>
 <div class="card"><h3>Dificuldades identificadas</h3>${es.length?`<ul>${es.map(e=>`<li>${esc(e.ident)}: no Caderno de Erros desde ${dBR(e.em)}${e.reinc&&e.reinc.length?` · ${e.reinc.length} ${e.reinc.length===1?"reincidência":"reincidências"}`:""}${e.resolvido?" · resolvido em "+dBR(e.resolvido):""}</li>`).join("")}</ul>`:`<p class="muted">Nenhum erro registrado neste assunto.</p>`}</div>
 <div class="card"><h3>Evolução do acerto</h3><p><b>${pctTxt(eaTaxaTema(tm))}</b> em ${rs.reduce((s,r)=>s+AP.tentativas(r).length,0)} tentativas</p></div>`;
 const b=$("#tcEd");if(b)b.onclick=()=>{EA_EDITA=ed?null:"t:"+k;vTemaCad(k);};
 const sv=$("#tcSalva");if(sv)sv.onclick=()=>{const v={};EA_RES.forEach(([kk])=>{v[kk]=$("#tcE"+kk).value.trim();});eaSalvaTema(k,Object.assign({},est,{resumo:Object.assign({},R,v,{atualizado:today()})}));EA_EDITA=null;vTemaCad(k);toast("Resumo atualizado.");};}
function eaSparkHTML(r){const t=AP.tentativas(r);if(t.length<2)return "";let ok=0;const pts=t.map((x,i)=>{ok+=x.nota;return Math.round(100*ok/(i+1));});
 const W=220,H=48,x=i=>8+i*(W-16)/(pts.length-1),y=v=>H-6-v*(H-12)/100;
 return `<svg class="eaSpark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Acerto acumulado: ${pts.join("%, ")}%"><polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${pts.map((v,i)=>x(i)+","+y(v)).join(" ")}"/>${pts.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="var(--accent)"/>`).join("")}</svg>`;}
function vResumo(id){const r=eaRegs()[id];if(!r){app.innerHTML=`<div class="card empty">Questão não encontrada. <a href="#resumos">Voltar</a></div>`;return;}
 const s=AP.situacao(r),t=AP.taxa(r),es=Object.values(eaErros()).filter(e=>e&&e.reg===r.id),k=r.disc+"|"+r.assunto,R=(eaTemasEst()[k]||{}).resumo||{};
 const ed=EA_EDITA===r.id;
 app.innerHTML=`<div class="head"><h2>Questão</h2><a class="btn ghost sm" href="#tema-${eaEnc(k)}">Ver o assunto</a></div>
 <p class="muted eaCtx">${esc(r.disc)} · ${esc(r.assunto)}${r.sub?" · "+esc(r.sub):""} · ${r.concl?"incluída em "+dBR(r.concl):"em andamento"} · <span class="eaSit s-${s}">${EA_SIT[s]}</span></p>
 <div class="card"><div class="head"><h3>1. Resumo pessoal do assunto</h3><a class="btn ghost sm" href="#tema-${eaEnc(k)}">Abrir</a></div>${eaResumoHTML(R)}</div>
 <div class="card"><div class="head"><h3>2. Explicação</h3>${r.concl?`<button class="btn ghost sm" id="rsEd">${ed?"Cancelar":"Editar"}</button>`:""}</div>
  ${ed?`<label class="eaTxt">Explicação<textarea id="rsEx" rows="8">${esc((r.expl&&r.expl.texto)||"")}</textarea></label><div class="eaAcoes"><button class="btn" id="rsSalva">Salvar</button></div>`:`<p class="eaPre">${esc((r.expl&&r.expl.texto)||"—")}</p>`}</div>
 <div class="card"><h3>Mudar de assunto</h3><div class="eaForm"><label>Matéria<select class="sel" id="rsDisc">${eaDiscs().map(d=>`<option ${d===r.disc?"selected":""}>${esc(d)}</option>`).join("")}</select></label>
  <label class="largo">Assunto<select class="sel" id="rsAss"></select></label></div><div class="eaAcoes"><button class="btn sm" id="rsMover">Salvar o assunto</button></div></div>
 <div class="card"><h3>3. Questão de origem</h3>${r.enunc?eaEnuncHTML(r):`<p>${esc(r.ident||"")}</p>`}<p class="muted">${[r.banca,r.ano,EA_DIF[r.dif]].filter(Boolean).map(esc).join(" · ")}${r.banca||r.ano||r.dif?" · ":""}primeira tentativa em ${dBR(r.criado)}: ${r.acertou?"acertou":"errou"}</p>${r.tentativa?`<p class="muted"><b>Minha tentativa:</b> ${esc(r.tentativa)}</p>`:""}</div>
 ${r.fonte&&(r.fonte.link||r.fonte.notion)?`<p class="muted eaFonte">${r.fonte.link?`<a href="${esc(r.fonte.link)}" target="_blank" rel="noopener">abrir a questão</a>`:""}${r.fonte.link&&r.fonte.notion?" · ":""}${r.fonte.notion?`<a href="${esc(r.fonte.notion)}" target="_blank" rel="noopener">ver no Notion</a>`:""}</p>`:""}
 <div class="card"><h3>4. Resposta correta</h3><p class="eaPre">${esc(r.correta||"")}</p></div>
 <div class="card"><h3>5. Histórico de revisões</h3>${(r.revs||[]).length?`<table class="eaTab"><thead><tr><th>Data</th><th>Tipo</th><th>Resultado</th><th>Tempo</th></tr></thead><tbody>${r.revs.map(v=>`<tr><td>${dBR(v.em)}</td><td>${EA_TIPO[v.tipo]||v.tipo}</td><td>${v.nota===1?"acertou":v.nota>0?"em parte":"errou"}</td><td>${v.seg!=null?Math.round(v.seg)+" s":"–"}</td></tr>`).join("")}</tbody></table>`:`<p class="muted">Nenhuma revisão ainda.</p>`}
  ${r.concl?`<p class="muted">Revisão de 7 dias: ${(x=>x.feita?"feita":x.venc<today()?"atrasada desde "+dBR(x.venc):dBR(x.venc))(AP.revisoes(r).d7)}</p>`:""}</div>
 <div class="card"><h3>6. Dificuldades identificadas</h3>${es.length||r.acertou===false?`<ul>${r.acertou===false?`<li>Errou na primeira tentativa.</li>`:""}${es.map(e=>`<li>No Caderno de Erros desde ${dBR(e.em)}${e.reinc&&e.reinc.length?` · ${e.reinc.length} ${e.reinc.length===1?"reincidência":"reincidências"}`:""}${e.resolvido?" · resolvido em "+dBR(e.resolvido):""}</li>`).join("")}</ul>`:`<p class="muted">Nenhuma dificuldade registrada.</p>`}</div>
 <div class="card"><h3>7. Evolução do acerto</h3><p><b>${pctTxt(t==null?null:Math.round(100*t))}</b> em ${AP.tentativas(r).length} ${AP.tentativas(r).length===1?"tentativa":"tentativas"}</p>${eaSparkHTML(r)}</div>`;
 const enche=()=>{const d=$("#rsDisc").value,as=eaAssuntos().filter(a=>a.disc===d);$("#rsAss").innerHTML=`<option value="">Sem assunto</option>`+as.map(a=>`<option ${d===r.disc&&a.assunto===r.assunto?"selected":""}>${esc(a.assunto)}</option>`).join("");};
 enche();$("#rsDisc").onchange=enche;
 $("#rsMover").onclick=()=>{const d=$("#rsDisc").value,a=$("#rsAss").value;if(d===r.disc&&a===r.assunto){toast("A questão já está nesse assunto.");return;}
  const e=Object.values(eaErros()).find(x=>x&&x.reg===r.id);if(e)eaSalvaErro(Object.assign({},e,{disc:d,assunto:a}));
  r.disc=d;r.assunto=a;r.sub="";eaSalvaReg(r);toast(a?"Questão movida para "+a+".":"Questão sem assunto.");vResumo(id);};
 const b=$("#rsEd");if(b)b.onclick=()=>{EA_EDITA=ed?null:r.id;vResumo(id);};
 const sv=$("#rsSalva");if(sv)sv.onclick=()=>{r.expl=Object.assign({},r.expl,{texto:$("#rsEx").value.trim()});EA_EDITA=null;eaSalvaReg(r);vResumo(id);toast("Explicação atualizada.");};}

// ---------- Evolução: painel da aprendizagem ativa ----------
let EA_PF={disc:"",per:"tudo"};
function eaLinha(serie,ks){const W=640,H=180,P=28,n=serie.length;if(n<2)return `<p class="muted">O gráfico aparece a partir da segunda semana com tentativas.</p>`;
 const x=i=>P+i*(W-2*P)/(n-1),y=v=>H-P-(v||0)*(H-2*P)/100,cor={geral:"var(--ink)",primeira:"var(--warn)",revisoes:"var(--accent)"};
 return `<svg class="eaGraf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução semanal do percentual de acertos">${[0,50,100].map(v=>`<line x1="${P}" x2="${W-P}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="4" y="${y(v)+4}" font-size="11" fill="var(--muted)">${v}%</text>`).join("")}
 ${ks.map(k=>{const pts=serie.map((s,i)=>s[k]==null?null:[x(i),y(s[k])]).filter(Boolean);return pts.length?`<polyline fill="none" stroke="${cor[k]}" stroke-width="2.2" points="${pts.map(p=>p.join(",")).join(" ")}"/>${pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${cor[k]}"/>`).join("")}`:"";}).join("")}
 ${serie.map((s,i)=>i%Math.ceil(n/6)===0?`<text x="${x(i)}" y="${H-6}" font-size="11" fill="var(--muted)" text-anchor="middle">${dBR(s.semana).slice(0,5)}</text>`:"").join("")}</svg>
 <div class="legend eaLeg">${ks.map(k=>`<span><i style="background:${cor[k]}"></i>${{geral:"Geral",primeira:"Primeira tentativa",revisoes:"Revisões"}[k]}</span>`).join("")}</div>`;}
function vPainel(){const hoje=today(),de={tudo:"",s7:addD(hoje,-6),s30:addD(hoje,-29),s90:addD(hoje,-89)}[EA_PF.per];
 const I=AP.indicadores(eaRegs(),eaErros(),{hoje,de,disc:EA_PF.disc||undefined,temas:eaTemasEst()}),ds=[...new Set(eaFeitos().map(r=>r.disc))].sort();
 const k=(v,t,c)=>`<div class="kpi"><b ${c?`style="color:${c}"`:""}>${v}</b><span>${t}</span></div>`;
 const barras=o=>Object.keys(o).map(n=>`<div class="eaBar"><span>${esc(n)}</span>${eaBarra(o[n].pct)}<b>${pctTxt(o[n].pct)}</b><small class="muted">${o[n].n}</small></div>`).join("");
 const nome=c=>{const [d,a]=c.split("|");return `${esc(a.length>60?a.slice(0,58)+"…":a)} <small class="muted">${esc(d)}</small>`;};
 app.innerHTML=`<div class="head"><h2>Evolução</h2><a class="mono" href="#evolucao">evolução do cronograma</a></div>
 <p class="muted eaLead">O que você realmente aprendeu: primeira tentativa separada das revisões. Incluir uma questão não torna um conteúdo dominado; contam as recuperações seguintes.</p>
 <div class="filters eaFiltros"><select class="sel" id="pfDisc"><option value="">Todas as disciplinas</option>${ds.map(d=>`<option ${d===EA_PF.disc?"selected":""}>${esc(d)}</option>`).join("")}</select>
  <select class="sel" id="pfPer">${[["tudo","Todo o período"],["s7","Últimos 7 dias"],["s30","Últimos 30 dias"],["s90","Últimos 90 dias"]].map(([v,t])=>`<option value="${v}" ${v===EA_PF.per?"selected":""}>${t}</option>`).join("")}</select></div>
 <div class="kpis">${k(I.estudadas,"questões estudadas")}${k(I.revisadas,"questões revisadas")}${k(pctTxt(I.acerto),"de acertos","var(--ok)")}${k(pctTxt(I.erro),"de erros","var(--bad)")}
  ${k(I.conteudos,"conteúdos concluídos")}${k(I.pendentes,"revisões pendentes",I.pendentes?"var(--warn)":"")}${k(I.dominados,"conteúdos dominados")}${k(I.reforco,"precisam de reforço",I.reforco?"var(--bad)":"")}</div>
 ${I.tentativas?`<div class="grid g2" style="margin-top:12px">
  ${["facil","medio","dificil"].some(d=>I.porDif[d].n)?`<div class="card"><h3>Acerto por nível de dificuldade</h3>${["facil","medio","dificil"].map(d=>`<div class="eaBar"><span>${EA_DIF[d]}</span>${eaBarra(I.porDif[d].pct)}<b>${pctTxt(I.porDif[d].pct)}</b><small class="muted">${I.porDif[d].n}</small></div>`).join("")}</div>`:""}
  <div class="card"><h3>Primeira tentativa e revisões</h3><div class="eaBar"><span>Primeira tentativa</span>${eaBarra(I.primeira.pct)}<b>${pctTxt(I.primeira.pct)}</b><small class="muted">${I.primeira.n}</small></div><div class="eaBar"><span>Revisões</span>${eaBarra(I.revisoes.pct)}<b>${pctTxt(I.revisoes.pct)}</b><small class="muted">${I.revisoes.n}</small></div>
   <p class="muted">${I.primeira.pct!=null&&I.revisoes.pct!=null?(I.revisoes.pct>=I.primeira.pct?`As revisões estão ${I.revisoes.pct-I.primeira.pct} pontos acima da primeira tentativa.`:`As revisões estão ${I.primeira.pct-I.revisoes.pct} pontos abaixo da primeira tentativa: reforce os conteúdos marcados.`):"Faça as revisões para comparar."}</p></div></div>
 <div class="card" style="margin-top:12px"><h3>Evolução do percentual de acertos</h3>${eaLinha(I.serie,["geral","primeira","revisoes"])}</div>
 <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Por disciplina</h3>${barras(I.porDisc)}</div>
  <div class="card"><h3>Erros recorrentes por semana</h3>${I.erros.porSemana.length?I.erros.porSemana.map(s=>`<div class="eaBar"><span>${dBR(s.semana).slice(0,5)}</span>${eaBarra(100*s.n/Math.max(...I.erros.porSemana.map(x=>x.n)))}<b>${s.n}</b></div>`).join(""):`<p class="muted">Nenhum erro no período.</p>`}<p class="muted">${I.erros.abertos} abertos · ${I.erros.resolvidos} resolvidos no <a href="#erros">Caderno de Erros</a></p></div></div>
 <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Melhor desempenho</h3>${I.melhores.length?`<ol class="eaRank">${I.melhores.map(x=>`<li>${nome(x.chave)} <b>${pctTxt(x.pct)}</b></li>`).join("")}</ol>`:`<p class="muted">Precisa de pelo menos duas tentativas por assunto.</p>`}</div>
  <div class="card"><h3>Pior desempenho</h3>${I.piores.length?`<ol class="eaRank">${I.piores.map(x=>`<li>${nome(x.chave)} <b>${pctTxt(x.pct)}</b></li>`).join("")}</ol>`:`<p class="muted">Precisa de pelo menos duas tentativas por assunto.</p>`}</div></div>`
 :`<div class="card empty" style="margin-top:12px">Os gráficos aparecem quando você incluir a primeira questão na <a href="#busca">Busca</a>.</div>`}`;
 $("#pfDisc").onchange=()=>{EA_PF.disc=$("#pfDisc").value;vPainel();};$("#pfPer").onchange=()=>{EA_PF.per=$("#pfPer").value;vPainel();};}

// ---------- Configurações ----------
function vConfig(){const P=eaPrefs(),c=eaCiclo(),pessoal=!!(window.JP_NUVEM&&window.JP_NUVEM.plano);
 app.innerHTML=`<div class="head"><h2>Configurações</h2></div>
 <div class="card"><h3>Ritual de preparação</h3><p class="muted">Respiração guiada e 30 segundos de foco num ponto antes de estudar.</p>
  <label class="eaSw"><input type="checkbox" id="cfRit" ${P.ritual===false?"":"checked"}> Mostrar ao entrar no site</label>
  <div class="eaAcoes"><button class="btn ghost sm" id="cfRitAgora">Fazer o ritual agora</button></div></div>
 <div class="card"><h3>Backup das fichas do Caderno</h3><p class="muted">${DB?"As fichas ficam na nuvem; o backup é uma cópia extra sua.":"Neste endereço, as fichas ficam só neste navegador. Exporte um backup com frequência."} Último backup: ${S.notas&&S.notas.bk?esc(fmt(S.notas.bk)):"nenhum"}.</p>
  <div class="eaAcoes"><button class="btn ghost sm" id="cfExport">Exportar backup</button><label class="btn ghost sm" for="cfImport">Importar backup</label><input id="cfImport" type="file" accept="application/json,.json" class="vh"></div></div>
 <div class="card"><h3>Fase do estudo</h3><p>${c.completo?"<b>Fonte</b>: primeiro ciclo concluído; a prioridade são as revisões.":`<b>Busca</b>: ${c.feitos} de ${c.total} conteúdos com questão incluída.`}</p></div>
 <div class="card"><h3>Avaliação</h3><p>${esc(CFG.concurso||CFG.subtitulo||"")}${CFG.banca?" · "+esc(CFG.banca):""}</p>
  ${pessoal?`<div class="eaForm"><label>Edital<select class="sel" id="cfEd"><option value="pos" ${CFG.edital!=="pre"?"selected":""}>Pós-edital (edital publicado)</option><option value="pre" ${CFG.edital==="pre"?"selected":""}>Pré-edital</option></select></label>
  <label>Data da avaliação<input type="date" class="sel" id="cfData" value="${esc(CFG.dataAvaliacao||"")}"></label></div><div class="eaAcoes"><button class="btn sm" id="cfSalva">Salvar e montar o cronograma de novo</button></div>`
  :`<p class="muted">O tipo de edital e a data da prova deste plano vêm da configuração do site.</p>`}</div>`;
 $("#cfRit").onchange=()=>{P.ritual=$("#cfRit").checked;save("prefs");toast(P.ritual?"O ritual aparece no próximo acesso.":"Ritual desligado.");};
 $("#cfRitAgora").onclick=()=>eaRitual(true);
 $("#cfExport").onclick=nExportar;$("#cfImport").onchange=e=>{const a=e.target.files[0];e.target.value="";if(a)nImportar(a);};
 const sv=$("#cfSalva");if(sv)sv.onclick=async()=>{sv.disabled=true;try{await window.JP_NUVEM.salvaPlano({edital:$("#cfEd").value,dataProva:$("#cfData").value||null});location.reload();}catch(e){sv.disabled=false;toast("Não consegui salvar agora. Confira a internet.");}};}

// ---------- ritual de preparação: respiração guiada, foco num ponto e a frase do dia ----------
const EA_FRASE={txt:"“Somos aquilo que fazemos repetidamente. A excelência, portanto, não é um ato, mas um hábito.”",autor:"— Aristóteles",fim:"Bons estudos!"};
function eaRitual(forca){
 if(document.getElementById("ritual"))return;
 if(!forca){if(eaPrefs().ritual===false)return;try{if(sessionStorage.getItem(PKEY+"-ritual"))return;}catch(e){}if(navigator.webdriver&&!window.__TESTA_RITUAL)return;}
 try{sessionStorage.setItem(PKEY+"-ritual","1");}catch(e){}
 // __RITUAL_ESCALA e __RITUAL_FOCO só existem nos testes, para o ritual não levar um minuto
 const K=window.__RITUAL_ESCALA||1,CIC=3,INS=4000*K,PAU=2000*K,EXP=6000*K,FOCO=window.__RITUAL_FOCO||30,INSTR=4500*K,FRASE=9000*K;
 const w=document.createElement("div");w.id="ritual";w.className="ritual";w.setAttribute("role","dialog");w.setAttribute("aria-modal","true");w.setAttribute("aria-label","Preparação para estudar");
 w.innerHTML=`<div class="rtResp" id="rtResp"><div class="rtCirc" id="rtCirc"></div><p class="rtTxt" id="rtTxt" aria-live="polite">Prepare-se</p><p class="rtCont" id="rtCont"></p></div>
 <div class="rtFoco" id="rtFoco" hidden><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" class="rtAnel"/><circle cx="60" cy="60" r="54" class="rtProg" id="rtProg"/></svg><span class="rtPonto"></span><span class="rtSeg" id="rtSeg"></span>
  <p class="rtInstr" id="rtInstr" aria-live="polite">Olhe fixamente para o ponto no centro da tela e foque até que acabe o tempo!</p></div>
 <div class="rtFrase" id="rtFrase" hidden aria-live="polite"><blockquote>${EA_FRASE.txt}</blockquote><cite>${EA_FRASE.autor}</cite><p class="rtBons">${EA_FRASE.fim}</p></div>
 <button class="rtPular" id="rtPular">Pular</button>`;
 document.body.appendChild(w);document.body.classList.add("ritual-on");
 const tm=[];let fim=false;
 const fecha=()=>{if(fim)return;fim=true;tm.forEach(clearTimeout);w.classList.add("sai");setTimeout(()=>{w.remove();document.body.classList.remove("ritual-on");},800);};
 $("#rtPular",w).onclick=fecha;w.addEventListener("keydown",e=>{if(e.key==="Escape")fecha();});w.tabIndex=-1;w.focus();
 const circ=$("#rtCirc",w),txt=$("#rtTxt",w),cont=$("#rtCont",w);
 const fase=(cls,t,ms)=>{circ.className="rtCirc "+cls;circ.style.transitionDuration=ms+"ms";txt.textContent=t;};
 let t=600*K;
 for(let c=0;c<CIC;c++){const n=c+1;
  tm.push(setTimeout(()=>{cont.textContent=`${n} de ${CIC}`;fase("cresce","Inspire devagar",INS);},t));t+=INS;
  tm.push(setTimeout(()=>fase("cresce","Pausa confortável",PAU),t));t+=PAU;
  tm.push(setTimeout(()=>fase("","Solte o ar devagar",EXP),t));t+=EXP;}
 // foco: primeiro a instrução, depois a contagem de 30 segundos só com o ponto
 tm.push(setTimeout(()=>{$("#rtResp",w).hidden=true;$("#rtFoco",w).hidden=false;w.classList.add("foco");},t));
 t+=INSTR;
 tm.push(setTimeout(()=>{$("#rtInstr",w).classList.add("some");
  const pr=$("#rtProg",w),L=2*Math.PI*54;pr.style.strokeDasharray=L;pr.style.strokeDashoffset=0;pr.getBoundingClientRect();pr.style.transition=`stroke-dashoffset ${FOCO}s linear`;pr.style.strokeDashoffset=L;
  let s=FOCO;const seg=$("#rtSeg",w);seg.textContent=s;
  const tick=()=>{s--;seg.textContent=s>0?s:"";if(s>0)tm.push(setTimeout(tick,1000));else tm.push(setTimeout(frase,400));};tm.push(setTimeout(tick,1000));},t));
 // a frase surge do centro e ocupa a tela; depois, o site
 const frase=()=>{$("#rtFoco",w).hidden=true;const f=$("#rtFrase",w);f.hidden=false;f.getBoundingClientRect();f.classList.add("entra");tm.push(setTimeout(fecha,FRASE));};}

// ---------- Hoje: fila com as revisões de assunto e reforço pela disciplina com menor acerto ----------
function eaFilaHoje(){return AP.pendentes(eaRegs(),today(),eaTemasEst()).filter(x=>x.tema);}
function eaFilaHojeHTML(){const f=eaFilaHoje();
 return `<section class="sec"><div class="card fila eaFilaHoje"><div><span class="stamp ok" style="font-size:10px">Memorização 3D</span><h2 style="margin:10px 0 4px">Fila de hoje: ${f.length} ${f.length===1?"revisão":"revisões"} de assunto</h2>
  <p class="muted" style="margin:0">Revisões de 24 horas e reforços de 14 dias: Feynman com 3 questões sorteadas e o resumo pessoal de cada assunto.</p>
  ${f.length?`<div class="eaLista" style="margin-top:10px">${f.map(x=>{const i=x.id.indexOf("|");return `<a class="eaItem" href="#tema-${x.tipo}-${eaEnc(x.id)}"><b>${esc(x.id.slice(i+1))}</b><small>${esc(x.id.slice(0,i))} · ${x.tipo==="d1"?"revisão de 24 horas":"reforço de 14 dias"}${x.atraso?` · ${x.atraso} ${x.atraso===1?"dia":"dias"} de atraso`:""}</small></a>`;}).join("")}</div>`:""}</div>
  ${f.length?`<a class="btn acc" id="goFila" href="#tema-${f[0].tipo}-${eaEnc(f[0].id)}">Começar a fila</a>`:`<button class="btn acc" id="goFila" disabled>Começar a fila</button>`}</div></section>`;}
HOPEN.add("reforco");
function eaReforcoHTML(){const s=AP.reforcoSugerido(eaRegs(),eaAssuntos());
 const cor=v=>v==null?"var(--muted)":v<60?"var(--bad)":v<80?"var(--warn)":"var(--ok)";
 const body=s?`<div class="card"><p class="muted" style="margin:0 0 8px">Disciplina com menor acerto: <b>${esc(s.disc)}</b> (${pctTxt(s.pct)}). Inclua questões nos assuntos abaixo, começando pelos mais fracos.</p>
  ${s.assuntos.map(a=>`<div class="slot"><div class="h" style="color:${cor(a.pct)}">${a.pct==null?"sem questões":a.pct+"%"}</div><div><a class="t tl" style="font-weight:600" href="#busca-${eaEnc(s.disc+"|"+a.assunto)}">${esc(a.assunto)}</a>${a.n?`<div class="meta"><a class="btn sm ghost" href="#tema-${eaEnc(s.disc+"|"+a.assunto)}">Ver no Caderno</a></div>`:""}</div></div>`).join("")}</div>`
  :`<div class="card empty">O reforço aparece quando você tiver questões incluídas na Busca.</div>`;
 return hsec("reforco","Reforço sugerido",s?s.assuntos.length:0,s?`<span class="mono muted">${esc(s.disc)} · ${pctTxt(s.pct)}</span>`:"",body);}

// ---------- Normativos: leis citadas nas questões incluídas ----------
const EA_SIGLA={"Código Tributário Nacional":"CTN","Lei de Responsabilidade Fiscal":"LRF","Constituição Federal":"CF"};
function eaLeiSeca(n){return (LEI_IDX.find(l=>{const s=String(l.sig).replace(/\./g,"");
 if(n.num)return n.ano?s.includes(n.num+"/"+n.ano):new RegExp("\\b"+n.num+"\\/").test(s);
 return EA_SIGLA[n.rotulo]&&new RegExp("\\b"+EA_SIGLA[n.rotulo]+"\\b").test(s);})||{}).id||null;}
function eaNormasHTML(){const ns=AP.normasDasQuestoes(eaRegs());
 return `<section class="sec"><div class="head"><h3>Leis citadas nas suas questões</h3><span class="mono muted">${ns.length} ${ns.length===1?"norma":"normas"}</span></div>
 ${ns.length?`<div class="eaLista">${ns.map(n=>{const id=eaLeiSeca(n);return `<div class="card eaNorma"><div class="head"><b>${esc(n.rotulo)}</b>${id?`<a class="btn ghost sm" href="#lei-${id}">Abrir a lei seca</a>`:""}</div>
  ${n.artigos.length?`<p class="muted">${n.artigos.length===1?"art.":"arts."} ${n.artigos.map(a=>a+(+a<10?"º":"")).join(", ")}</p>`:""}
  <div class="eaCit"><span class="muted">${n.regs.length} ${n.regs.length===1?"questão":"questões"}:</span>${n.regs.map(rid=>{const r=eaRegs()[rid];return r?`<a href="#resumo-${rid}">${esc(r.ident)}</a>`:"";}).join("")}</div></div>`;}).join("")}</div>`
 :`<div class="card empty">Quando uma questão incluída citar um artigo, uma lei, um decreto ou uma lei complementar, a norma aparece aqui, com as questões em que aparece.</div>`}</section>`;}

// ---------- Cronograma: lista ou calendário ----------
let EA_CMODO="calendario";
addEventListener("hashchange",()=>{if(location.hash==="#cronograma")EA_CMODO="calendario";});
function eaCronModo(){return EA_CMODO;}
function eaModoHTML(at){return `<div class="eaModo" role="group" aria-label="Como ver o cronograma">${[["lista","Lista"],["calendario","Calendário"]].map(([k,t])=>`<button type="button" data-modo="${k}" class="${k===at?"on":""}" aria-pressed="${k===at}">${t}</button>`).join("")}</div>`;}
function eaModoLiga(){$$("[data-modo]",app).forEach(b=>b.onclick=()=>{EA_CMODO=b.dataset.modo;vCron();});}
let EA_MES=null;
function vCronCal(){const t=today();if(!EA_MES)EA_MES=t.slice(0,7);
 const [a,m]=EA_MES.split("-").map(Number),off=(new Date(a,m-1,1).getDay()+6)%7,nd=new Date(a,m,0).getDate();
 const ini=ROWS.length?ROWS[0].d.slice(0,7):EA_MES,fim=ROWS.length?ROWS[ROWS.length-1].d.slice(0,7):EA_MES;
 let cel="";for(let i=0;i<off;i++)cel+=`<span class="ccal-v" aria-hidden="true"></span>`;
 for(let dd=1;dd<=nd;dd++){const d=`${a}-${String(m).padStart(2,"0")}-${String(dd).padStart(2,"0")}`,rs=ROWS.filter(r=>r.d===d);
  const q=rs.filter(r=>r.t==="Questões"||r.t==="Discursiva"),feitos=q.filter(r=>isDone(r.id)).length,atraso=d<t&&feitos<q.length;
  const nomes=[...new Set(rs.map(r=>r.mat||blocoInfo(r).tit))];
  cel+=`<button type="button" class="ccal-d${d===t?" hoje":""}${d<t?" passado":""}${rs.length?"":" livre"}${atraso?" atraso":""}${q.length&&feitos===q.length?" ok":""}" data-dia="${d}" aria-label="${dd} de ${MESES[m-1]}: ${rs.length?nomes.join(", "):"livre"}">
   <b>${dd}</b>${nomes.slice(0,3).map(x=>`<span>${esc(x)}</span>`).join("")}${nomes.length>3?`<small>+${nomes.length-3}</small>`:""}${q.length?`<em>${feitos}/${q.length}</em>`:""}</button>`;}
 const mes=MESES[m-1];
 app.innerHTML=`<div class="head"><h2>Cronograma</h2>${eaModoHTML("calendario")}</div>
 <div class="ccal-top"><button class="btn sm ghost" id="ccAnt" ${EA_MES<=ini?"disabled":""} aria-label="Mês anterior">←</button><b>${mes.charAt(0).toUpperCase()+mes.slice(1)} de ${a}</b><button class="btn sm ghost" id="ccProx" ${EA_MES>=fim?"disabled":""} aria-label="Próximo mês">→</button><button class="btn sm" id="ccHoje">Hoje</button></div>
 <div class="ccal-sem" aria-hidden="true">${["seg","ter","qua","qui","sex","sáb","dom"].map(x=>`<span>${x}</span>`).join("")}</div>
 <div class="ccal">${cel}</div>
 <div class="legend eaLeg"><span><i style="background:var(--ok)"></i>dia feito</span><span><i style="background:var(--bad)"></i>com atraso</span><span><i style="background:var(--accent)"></i>hoje</span><span class="mono muted">clique num dia para ver os blocos</span></div>`;
 eaModoLiga();
 const muda=k=>{const d=new Date(a,m-1+k,1);EA_MES=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");vCronCal();};
 $("#ccAnt").onclick=()=>muda(-1);$("#ccProx").onclick=()=>muda(1);$("#ccHoje").onclick=()=>{EA_MES=null;vCronCal();};
 $$(".ccal-d",app).forEach(b=>b.onclick=()=>{const d=b.dataset.dia;wk=monday(d);cf="todos";EA_CMODO="lista";vCron();
  const el=document.getElementById("cd-"+d);if(el)el.scrollIntoView({block:"start"});});}

// ---------- Matérias com o Caderno dentro: matéria → assunto → caderno do assunto ----------
const eaChaveDe=(disc,assunto)=>{const r=ROWS.find(x=>x.k&&x.mat===disc&&x.sub===assunto);return r?r.k:null;};
function eaAssuntoInfo(k){const r=BYKEY[k],regs=eaFeitos().filter(x=>x.disc===r.mat&&x.assunto===r.sub),ts=regs.flatMap(x=>AP.tentativas(x)),tm=eaTemasEst()[r.mat+"|"+r.sub]||{};
 return {r,aula:isDone(r.id),ficha:nStDe(k)||null,questoes:regs.length,acerto:ts.length?Math.round(100*ts.reduce((s,x)=>s+x.nota,0)/ts.length):null,resumo:!!(tm.resumo&&tm.resumo.conceito),regs};}
let EA_MQ="";
function vMateriasCad(){const q=eaNorm(EA_MQ).trim(),f=nIdx(),ps=gNorm(EA_MQ).trim().split(/\s+/).filter(Boolean);
 // a busca acha pelo nome do assunto e pelo texto das fichas do Caderno
 const casa=t=>{const n=gNorm(t);return ps.every(w=>n.includes(w));};
 const achaK=k=>{const r=BYKEY[k],id="nota-k-"+k;return casa(r.sub+" "+r.mat+" "+k+" "+(f[id]?nTextoBusca(id,f[id]):""));};
 const pcOf=m=>{const k=TKU.find(k=>BYKEY[k].mat===m);return k?BYKEY[k].pc:null;};
 const provas=CFG.provas.map(p=>[p.id,p.id+" · "+(p.descricao||p.nome)+(p.peso!==1?` (peso ${p.peso})`:"")]);
 const tot=TKU.length,done=TKU.filter(k=>isDone(BYKEY[k].id)).length;
 const abertos=Object.values(eaErros()).filter(e=>e&&!e.resolvido).length,venc=AP.errosPendentes(eaErros(),today()).length;
 const acertoDe=m=>{const ts=eaFeitos().filter(x=>x.disc===m).flatMap(x=>AP.tentativas(x));return ts.length?Math.round(100*ts.reduce((s,x)=>s+x.nota,0)/ts.length):null;};
 const linha=k=>{const I=eaAssuntoInfo(k),r=I.r;
  const chips=[I.aula?"✓ aula":"",I.ficha==="pronto"?"ficha pronta":I.ficha==="rascunho"?"ficha em rascunho":"",I.questoes?`${I.questoes} ${I.questoes===1?"questão":"questões"}${I.acerto!=null?" · "+I.acerto+"%":""}`:"",I.resumo?"resumo ✓":""].filter(Boolean);
  return `<li><a href="#assunto-${esc(k)}" data-k="${esc(k)}"><span class="mfn">${esc(k.replace(/^\D+/,""))}</span><span class="mfs">${esc(r.sub)}<small class="mono muted">${chips.length?chips.join(" · "):"ainda não estudado"}</small></span>${I.aula?'<i class="mfok" title="Aula concluída">✓</i>':""}</a></li>`;};
 const pasta=m=>{const ks=TKU.filter(k=>BYKEY[k].mat===m),vis=q?ks.filter(achaK):ks;
  const gerais=Object.keys(f).filter(id=>id.startsWith("nota-g-")&&f[id].m===m&&(!q||casa((f[id].t||"")+" "+nTextoBusca(id,f[id]))));if(q&&!vis.length&&!gerais.length)return "";
  const nd=ks.filter(k=>isDone(BYKEY[k].id)).length,ac=acertoDe(m),soltas=eaFeitos().filter(x=>x.disc===m&&!eaChaveDe(x.disc,x.assunto));
  return `<details class="mpasta"${MPOPEN.has(m)||q?" open":""} data-m="${esc(m)}"><summary><span class="lfold" aria-hidden="true"></span><b>${esc(m)}</b><span class="mono muted">${nd} de ${ks.length} assuntos concluídos${ac!=null?` · ${ac}% de acerto`:""}</span><div class="bar2 mpbar"><i style="width:${ks.length?nd/ks.length*100:0}%;background:var(--accent)"></i></div></summary>
   <ol class="mplist">${vis.map(linha).join("")}</ol>
   ${soltas.length&&!q?`<div class="mtSoltas"><b>Questões sem assunto (${soltas.length})</b><span class="muted">Abra cada uma e escolha o assunto em "Mudar de assunto".</span>${soltas.map(x=>`<a href="#resumo-${x.id}">${esc(x.ident||"Questão")}</a>`).join("")}</div>`:""}
   ${q&&!gerais.length?"":`<div class="mtGerais"><b>Anotações gerais da matéria</b>${gerais.map(id=>`<a href="#${esc(id)}">${esc(f[id].t||"Sem título")}</a>`).join("")||`<span class="muted">Nenhuma.</span>`}
    ${q?"":`<span class="mtNova"><input class="sel" placeholder="Título da anotação geral" data-geral-t="${esc(m)}"><button class="btn sm ghost" data-geral="${esc(m)}">Criar</button></span>`}</div>`}</details>`;};
 app.innerHTML=`<div class="mtTopo"><a class="mtErros" id="mtErros" href="#erros">Caderno de Erros <b>${abertos}</b>${venc?`<small>${venc} para hoje</small>`:""}</a></div>
 <div class="head"><h2>Matérias</h2><span class="mono muted">${MATS.length} matérias · ${tot} assuntos · ${done} concluídos</span></div>
 <p class="muted eaLead">Cada assunto guarda o que você estudou: a ficha do Caderno, as questões incluídas na Busca, o resumo pessoal, as revisões e os erros.</p>
 <details class="card mtRev"><summary><b>Revisão final e cobertura das fichas</b> <span class="muted">· por prova</span></summary><div class="ncob">${PIDS.map(nCobHTML).join("")}</div></details>
 <div class="lrow eaFiltros"><input class="sel" id="mtQ" placeholder="Buscar assunto ou texto das fichas" value="${esc(EA_MQ)}"><button class="btn sm ghost" id="mpAll">Abrir todas</button><button class="btn sm ghost" id="mpNone">Fechar todas</button></div>
 ${provas.map(([pc,tit])=>{const ms=MATS.filter(m=>pcOf(m)===pc),h=ms.map(pasta).join("");if(!h)return "";return `<section class="sec">${provas.length>1?`<h3 style="margin-bottom:10px">${esc(tit)}</h3>`:""}<div class="mpgrid">${h}</div></section>`;}).join("")||`<div class="card empty">Nenhum assunto com esse nome.</div>`}`;
 $$("details.mpasta",app).forEach(d=>d.addEventListener("toggle",()=>{if(q)return;if(d.open)MPOPEN.add(d.dataset.m);else MPOPEN.delete(d.dataset.m);}));
 const qi=$("#mtQ");qi.oninput=()=>{EA_MQ=qi.value;vMateriasCad();const n=$("#mtQ");n.focus();n.setSelectionRange(n.value.length,n.value.length);};
 $("#mpAll").onclick=()=>{MATS.forEach(m=>MPOPEN.add(m));vMateriasCad();};$("#mpNone").onclick=()=>{MPOPEN.clear();vMateriasCad();};
 $$("[data-geral]",app).forEach(b=>b.onclick=()=>{const m=b.dataset.geral,inp=b.parentNode.querySelector("input"),tt=inp.value.trim();
  if(!tt){toast("Dê um título à anotação geral.");inp.focus();return;}
  const id="nota-g-"+Date.now().toString(36),doc=nDocOk(null);NDOC[id]=doc;nPut(id,{m,t:tt,st:"rascunho",em:today(),at:Date.now(),c:0,n:0});nSave(id,doc).finally(()=>{location.hash=id;});});}

// ---------- página do assunto ----------
function vAssunto(k){const r=BYKEY[k];if(!r){app.innerHTML=`<div class="card empty">Assunto não encontrado. <a href="#materias">Voltar para Matérias</a></div>`;return;}
 MPOPEN.add(r.mat);
 const I=eaAssuntoInfo(k),chave=r.mat+"|"+r.sub,est=eaTemasEst()[chave]||{},R=est.resumo||{},tm=eaTema(chave),ed=EA_EDITA==="a:"+k;
 const es=Object.values(eaErros()).filter(e=>e&&I.regs.some(q=>q.id===e.reg));
 const st=x=>x.feita?"feita em "+dBR(x.feita.em):x.venc<=today()?`<a href="#tema-${x===tm.d1?"d1":"d14"}-${eaEnc(chave)}">fazer agora</a>`:"em "+dBR(x.venc);
 const d7=I.regs.map(q=>AP.revisoes(q).d7).filter(x=>x&&!x.feita).map(x=>x.venc).sort()[0];
 app.innerHTML=`<div class="head"><h2>${esc(r.sub)}</h2><a class="btn ghost sm" href="#materias">Voltar para Matérias</a></div>
 <p class="muted eaCtx">${esc(r.mat)} · ${esc(k)} · aula em ${esc(fmt(r.d))}</p>
 <div class="card"><h3>Progresso</h3><div class="kpis eaKpis">
  <div class="kpi"><b style="color:${I.aula?"var(--ok)":"inherit"}">${I.aula?"✓":"–"}</b><span>${I.aula?"aula concluída":"aula pendente"}</span></div>
  <div class="kpi"><b>${I.questoes}</b><span>${I.questoes===1?"questão incluída":"questões incluídas"}</span></div>
  <div class="kpi"><b>${pctTxt(I.acerto)}</b><span>de acerto</span></div>
  <div class="kpi"><b>${I.ficha==="pronto"?"pronta":I.ficha==="rascunho"?"rascunho":"–"}</b><span>ficha do Caderno</span></div></div>
  <p class="muted" style="margin:10px 0 0">${tm?`Revisão do assunto (24 horas): ${st(tm.d1)} · reforço (14 dias): ${st(tm.d14)}${d7?(d7<=today()?` · revisão de 7 dias ${d7<today()?"atrasada desde "+dBR(d7):"hoje"}: <a href="#rev-d7">fazer agora</a>`:` · próxima revisão de 7 dias: ${dBR(d7)}`):""}`:`${I.aula||I.ficha?"":"Ainda não estudado. "}As revisões do assunto começam quando você incluir a primeira questão.`}</p></div>
 <div class="card"><div class="head"><h3>Resumo pessoal</h3>${R.conceito?`<button class="btn ghost sm" id="asEd">${ed?"Cancelar":"Editar"}</button>`:""}</div>
  ${ed?EA_RES.map(([kk,t])=>`<label class="eaTxt">${t}<textarea id="asE${kk}" rows="2">${esc(R[kk]||"")}</textarea></label>`).join("")+`<div class="eaAcoes"><button class="btn" id="asSalva">Salvar</button></div>`:eaResumoHTML(R)}</div>
 <div class="card"><div class="head"><h3>Ficha do Caderno</h3><a class="btn sm${I.ficha?" ghost":""}" href="#nota-k-${esc(k)}">${I.ficha?"Abrir a ficha":"Criar a ficha"}</a></div>
  <div id="asFicha"><p class="muted">${I.ficha?"Carregando…":"Cole o que vier de fora (aulas, PDFs, leis) e escreva o resumo-base com as suas palavras."}</p></div></div>
 <div class="card"><div class="head"><h3>Questões incluídas na Busca</h3><a class="btn sm" href="#busca-${eaEnc(chave)}">Incluir questão</a></div>
  ${I.regs.length?`<div class="eaLista">${I.regs.map(q=>`<a class="eaItem" href="#resumo-${q.id}"><b>${esc(q.ident)}</b><small>${dBR(q.concl)} · ${q.acertou?"acertou":"errou"} na primeira tentativa · ${EA_SIT[AP.situacao(q)]}</small></a>`).join("")}</div>`:`<p class="muted">Nenhuma questão incluída neste assunto.</p>`}</div>
 <div class="card"><h3>Erros deste assunto</h3>${es.length?`<div class="eaLista">${es.map(e=>`<a class="eaItem" href="${!e.resolvido&&AP.vencimentoErro(e)<=today()?"#rev-erro-"+e.id:"#erros"}"><b>${esc(e.ident)}</b><small>${e.resolvido?"resolvido em "+dBR(e.resolvido):"revisão em "+dBR(AP.vencimentoErro(e))}${e.reinc&&e.reinc.length?` · ${e.reinc.length} ${e.reinc.length===1?"reincidência":"reincidências"}`:""}</small></a>`).join("")}</div>`:`<p class="muted">Nenhum erro neste assunto.</p>`}</div>`;
 const b=$("#asEd");if(b)b.onclick=()=>{EA_EDITA=ed?null:"a:"+k;vAssunto(k);};
 const sv=$("#asSalva");if(sv)sv.onclick=()=>{const v={};EA_RES.forEach(([kk])=>{v[kk]=$("#asE"+kk).value.trim();});eaSalvaTema(chave,Object.assign({},est,{resumo:Object.assign({},R,v,{atualizado:today()})}));EA_EDITA=null;vAssunto(k);toast("Resumo atualizado.");};
 if(I.ficha)nLoad("nota-k-"+k).then(d=>{const el=$("#asFicha");if(!el||CUR!=="assunto-"+k)return;const doc=nDocOk(d);
  el.innerHTML=`${doc.r?`<div class="eaPre">${esc(doc.r.length>700?doc.r.slice(0,700)+"…":doc.r)}</div>`:`<p class="muted">Ainda sem resumo-base.</p>`}<p class="muted" style="margin:6px 0 0">${doc.e.length} ${doc.e.length===1?"trecho colado na Entrada":"trechos colados na Entrada"}</p>`;}).catch(()=>{const el=$("#asFicha");if(el)el.innerHTML=`<p class="muted">Abra a ficha para ver o texto.</p>`;});}

// ---------- rotas das telas internas ----------
// rev-d1-<questão> e rev-d14 vêm da versão em que as revisões eram de cada questão: levam para a revisão do assunto
// troca o endereço sem disparar outra navegação (e outra transição de tela) e abre a tela nova
const eaTrocaRota=h=>{history.replaceState(null,"","#"+h);CUR=h;if(!estudoRota(h))(VIEWS[h]||vInicio)();return true;};
function eaRotaAntiga(h){if(h==="caderno"||h==="resumos")return eaTrocaRota("materias");
 let t=h.match(/^tema-(?!d1-|d14-)(.+)$/);if(t){const kk=eaDec(t[1]),i=kk.indexOf("|"),k=eaChaveDe(kk.slice(0,i),kk.slice(i+1));if(k)return eaTrocaRota("assunto-"+k);}
 let m=h.match(/^rev-d1-(.+)$/);if(m){const r=eaRegs()[m[1]];return eaTrocaRota(r?"tema-d1-"+eaEnc(r.disc+"|"+r.assunto):"busca");}
 if(h==="rev-d14"){const p=AP.pendentes(eaRegs(),today(),eaTemasEst()).find(x=>x.tipo==="d14");return eaTrocaRota(p?"tema-d14-"+eaEnc(p.id):"busca");}return false;}
// ---------- Super revisão: grade semanal de questões por caderno (planos com plano.super) ----------
// As fases, a grade, a rotina e a discursiva do dia vêm de plano.super; as questões lançadas aqui são as mesmas de
// "Questões do dia" (estado/ext), por matéria. O cronograma dessas contas é montado pela mesma grade (JP_CRONOGRAMA).
const SUPV=()=>CFG.super||null;
const srDs=t=>(toD(t).getDay()+6)%7; // 0 = segunda
const srFase=t=>{const s=SUPV();return s?(s.fases||[]).findIndex(f=>t>=f.de&&t<=f.ate):-1;};
const srCads=()=>((SUPV()||{}).cadernos||[]).map(c=>Object.assign({mk:MATK[c.materia]||null},c)).filter(c=>c.mk);
const srCad=mk=>srCads().find(c=>c.mk===mk)||null;
const srPct=(a,b)=>b?Math.min(100,Math.round(a/b*100)):0;
const srDur=m=>m<60?m+" min":fmin(m);
function srFeito(mk,d0,d1){const D=(S.ext&&S.ext.dias)||{};let q=0,a=0;Object.keys(D).forEach(d=>{if(d<d0||d>d1)return;const o=(D[d]||{})[mk];if(o){q+=o.q||0;a+=Math.min(o.a||0,o.q||0);}});return {q,a};}
function srFracos(mk){let D=null;try{D=dom();}catch(e){}const M=D&&D.M&&D.M[KMAT[mk]];return M&&M.fracos?M.fracos.map(x=>x.k):[];}
// [[sigla da matéria, questões]] do dia: a grade nas fases "edital" e "fracos"; na reta final, os cadernos com assuntos fracos
function srMeta(t){const s=SUPV(),f=srFase(t);if(!s||f<0)return [];const md=s.fases[f].modo;
 if(md==="edital"||md==="fracos")return ((s.grade||[])[srDs(t)]||[]).map(([m,q])=>[MATK[m],q]).filter(x=>x[0]);
 if(md==="reta"&&t!==s.simuladoFinal){const fr=srCads().filter(c=>srFracos(c.mk).length).slice(0,6);return fr.map(c=>[c.mk,Math.round(100/fr.length)]);}
 return [];}
function srFimMetas(){const s=SUPV(),f=(s.fases||[]).filter(x=>x.modo==="edital"||x.modo==="fracos");return f.length?f[f.length-1].ate:today();}
function srProgHTML(t){const s=SUPV(),s0=addD(t,-srDs(t)),s1=addD(s0,6),fim=srFimMetas(),ini=s.inicio||CFG.inicio;
 const sem=Math.max(1,Math.ceil((diffD(fim,ini)+1)/7));let tw=0,tm=0,tt=0,tmt=0;
 const rows=srCads().map(c=>{const w=srFeito(c.mk,s0,s1),T=srFeito(c.mk,ini,fim);tw+=w.q;tm+=c.meta||0;tt+=T.q;tmt+=(c.meta||0)*sem;
  return `<div class="prow"><div><b class="srCn">${esc(c.curto)}</b><div class="muted srSub">${T.q} desde ${fmt(ini)}${c.banco?` · ${srPct(T.q,c.banco)}% do banco (${c.banco})`:""}</div></div><div class="bar2"><i style="width:${srPct(w.q,c.meta)}%;${w.q>=c.meta?"background:var(--ok)":""}"></i></div><div class="v">${w.q}/${c.meta}</div></div>`;}).join("");
 return `<div class="head"><h2>Semana por caderno</h2><span class="mono muted">${fmtL(s0)} a ${fmtL(s1)}</span></div>
 <div class="card"><div class="kpis srKpis"><div class="kpi"><b>${tw}/${tm}</b><span>questões na semana</span></div><div class="kpi"><b>${srPct(tw,tm)}%</b><span>da meta semanal</span></div><div class="kpi"><b>${tt}</b><span>desde ${fmt(ini)}</span></div><div class="kpi"><b>${srPct(tt,tmt)}%</b><span>da meta até ${fmt(fim)} (${tmt})</span></div></div>${rows}
 <p class="muted srNota">Conta as questões lançadas aqui ou nos detalhes dos assuntos de Hoje (é o mesmo registro).</p></div>`;}
function srHojeHTML(t){const s=SUPV(),f=srFase(t),md=f>=0?s.fases[f].modo:null,day=extDia(t),lista=srMeta(t);
 const extra=Object.keys(day).filter(mk=>srCad(mk)&&!lista.some(x=>x[0]===mk)).map(mk=>[mk,0]);
 const all=lista.concat(extra),meta=lista.reduce((a,x)=>a+x[1],0),feito=all.reduce((a,x)=>a+((day[x[0]]||{}).q||0),0);
 const row=([mk,alvo])=>{const c=srCad(mk),x=day[mk]||{},fr=md&&md!=="edital"?srFracos(mk):[];
  return `<div class="slot" data-mk="${mk}"><div class="h">${alvo?alvo+" questões":"extra"}${alvo?`<br><span class="srMin">≈${srDur(alvo*(s.minPorQuestao||2))}</span>`:""}</div><div class="det srDet">
   <div class="row srLin"><b>${esc(c.materia)}</b><span class="mono muted qpct">${x.q?Math.round(Math.min(x.a||0,x.q)/x.q*100)+"% de acerto":""}</span></div>
   ${fr.length?`<div class="row mono srFoco">Foco: ${fr.map(k=>`<a href="#assunto-${esc(k)}" title="${esc((BYKEY[k]||{}).sub||"")}">${esc(k)}</a>`).join(" · ")}</div>`:""}
   <div class="row"><label for="sr-q-${mk}">Questões</label><input class="numin" id="sr-q-${mk}" type="number" min="0" inputmode="numeric" data-x="q" value="${x.q||""}">
   <label for="sr-a-${mk}">Acertos</label><input class="numin" id="sr-a-${mk}" type="number" min="0" inputmode="numeric" data-x="a" value="${x.a||""}"></div></div></div>`;};
 const rest=srCads().filter(c=>!all.some(x=>x[0]===c.mk)),w=toD(t).getDay();
 const vazio=md==="vespera"?"Véspera: sem questões novas.":t===s.simuladoFinal?"Dia do último simulado.":w===0&&md?"Domingo é dia de simulado. Lance aqui só se fizer questões extras.":t<(s.inicio||"")?`A super revisão começa em ${fmt(s.inicio)}.`:"Sem metas hoje.";
 return `<div class="head"><h2>Questões de hoje no TEC</h2><span class="mono muted" id="srTot">${feito}/${meta} feitas</span></div>
 <div class="card">${all.length?all.map(row).join(""):`<div class="empty srVazio">${vazio}</div>`}
 <div class="srAddL"><select class="sel" id="srAdd" aria-label="Registrar outro caderno"><option value="">+ registrar outro caderno</option>${rest.map(c=>`<option value="${c.mk}">${esc(c.curto)}</option>`).join("")}</select></div></div>`;}
function vSuper(){const s=SUPV();if(!s){app.innerHTML=`<div class="card empty">Este plano não tem super revisão. <a href="#cronograma">Abrir o cronograma</a></div>`;return;}
 const t=today(),f=srFase(t),ds=srDs(t),prova=CFG.dataAvaliacao||PROVA,dias=Math.max(0,diffD(prova,t)),disc=(s.discursivas||[])[ds]||[],md=f>=0?s.fases[f].modo:null;
 const fases=(s.fases||[]).map((x,i)=>`<div class="kpi srFase${i===f?" on":""}"><span class="mono">${fmt(x.de)}${x.ate!==x.de?" a "+fmt(x.ate):""}</span><b>${esc(x.titulo)}</b><span>${esc(x.texto)}</span></div>`).join("");
 const rot=JP_CRONOGRAMA.rotinaDoDia(s,t).map(r=>`<div class="slot"><div class="h">${srDur(r.min)}</div><div>${esc(r.tipo==="disc"&&disc[0]?r.texto+" – "+disc[0]:r.texto)}</div></div>`).join("");
 const DN=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"],nomeC=m=>{const c=srCads().find(c=>c.materia===m);return c?c.curto:m;};
 const grade=DN.map((n,i)=>{const L=(s.grade||[])[i]||[];return `<div class="kpi srGd${i===ds&&(md==="edital"||md==="fracos")?" on":""}"><b>${n} <span class="mono muted">${L.length?L.reduce((a,x)=>a+x[1],0):"simulado"}</span></b>
  <span class="srGl">${L.length?L.map(x=>`<span>${esc(nomeC(x[0]))} <b class="mono">${x[1]}</b></span>`).join(""):"Simulado, correção, discursiva e Feynman"}</span></div>`;}).join("");
 const semanal=(s.grade||[]).reduce((a,L)=>a+(L||[]).reduce((b,x)=>b+x[1],0),0),fEd=(s.fases||[]).filter(x=>x.modo==="edital"||x.modo==="fracos");
 app.innerHTML=`<section class="sec"><div class="srHero"><div class="card"><span class="stamp">${esc(s.titulo||"Super revisão")}</span><h1 class="srT">${esc(f>=0?s.fases[f].titulo:s.titulo||"Super revisão")}</h1>
  <p class="muted srLead">${esc(fmtL(t))} · só questões; teoria apenas no comentário de um erro (até 5 min).</p></div>
  <div class="card srCount"><b>${dias}</b><span>dias até a prova (${fmt(prova)})</span></div></div></section>
 <section class="sec"><div class="grid g4">${fases}</div></section>
 <section class="sec" id="srHoje">${srHojeHTML(t)}</section>
 <section class="sec"><div class="grid g2"><div><div class="head"><h2>Rotina de hoje</h2></div><div class="card" id="srRot">${rot||`<div class="empty srVazio">Sem rotina hoje.</div>`}</div></div>
  <div><div class="head"><h2>Discursiva do dia</h2></div><div class="card note srDisc">${md==="vespera"?"<b>Sem discursiva na véspera.</b><span>Releia as duas melhores que você escreveu.</span>":disc[0]?`<b>${esc(disc[0])}</b><span>${esc(disc[1]||"")}</span><span class="srMin">${ds===5?"Formato longo (situação-problema), 1h30.":"Até 30 linhas: 40 min escrevendo e 20 min de autocorreção."}</span>`:"<span>Sem discursiva hoje.</span>"}</div></div></div></section>
 <section class="sec" id="srProg">${srProgHTML(t)}</section>
 <section class="sec"><div class="head"><h2>Grade semanal</h2><span class="mono muted">${fEd.length?`vale de ${fmt(fEd[0].de)} a ${fmt(fEd[fEd.length-1].ate)} · `:""}≈${semanal} questões por semana</span></div><div class="grid g4">${grade}</div></section>`;
 const box=$("#srHoje");
 box.addEventListener("change",e=>{const ad=e.target.closest("#srAdd");
  if(ad){const mk=ad.value;if(!mk)return;const L=$(".card",box),c=srCad(mk);const sl=document.createElement("div");sl.className="slot";sl.dataset.mk=mk;
   sl.innerHTML=`<div class="h">extra</div><div class="det srDet"><div class="row srLin"><b>${esc(c.materia)}</b><span class="mono muted qpct"></span></div><div class="row"><label for="sr-q-${mk}">Questões</label><input class="numin" id="sr-q-${mk}" type="number" min="0" inputmode="numeric" data-x="q"><label for="sr-a-${mk}">Acertos</label><input class="numin" id="sr-a-${mk}" type="number" min="0" inputmode="numeric" data-x="a"></div></div>`;
   const em=$(".empty",L);if(em)em.remove();L.insertBefore(sl,ad.parentNode);const op=ad.querySelector(`option[value="${mk}"]`);if(op)op.remove();ad.value="";$("input",sl).focus();return;}
  const el=e.target.closest("[data-x]");if(!el)return;const sl=el.closest("[data-mk]"),mk=sl.dataset.mk;
  const o=Object.assign({},extDia(t)[mk]||{}),v=Math.max(0,parseInt(el.value,10)||0);if(v)o[el.dataset.x]=v;else delete o[el.dataset.x];
  if(o.a&&o.q&&o.a>o.q)o.a=o.q;if(o.q&&!o.f)o.f="TEC";
  const bl=ROWS.filter(r=>r.d===t&&r.mat===KMAT[mk]&&r.k).map(r=>r.k);if(bl.length)o.b=bl;else delete o.b;
  extSet(t,mk,o);const pe=$(".qpct",sl);if(pe)pe.textContent=o.q?Math.round(Math.min(o.a||0,o.q)/o.q*100)+"% de acerto":"";
  if(el.dataset.x==="a"&&o.a!==undefined&&String(o.a)!==el.value)el.value=o.a;
  let fe=0;$$("[data-mk]",box).forEach(x=>{fe+=(extDia(t)[x.dataset.mk]||{}).q||0;});const tt=$("#srTot");if(tt)tt.textContent=tt.textContent.replace(/^\d+/,fe);
  $("#srProg").innerHTML=srProgHTML(t);if(o.q)toast("Salvo: "+srCad(mk).curto+".");});}

const EA_ROTAS=[[/^assunto-(.+)$/,"materias",m=>vAssunto(m[1])],[/^busca-(.+)$/,"busca",m=>{EA_SEL=eaDec(m[1]);vBusca();}],[/^trajeto-(.+)$/,"busca",m=>vTrajeto(m[1])],[/^tema-(d1|d14)-(.+)$/,"busca",m=>vRevTema(m[1],m[2])],[/^tema-(.+)$/,"caderno",m=>vTemaCad(m[1])],[/^rev-d7$/,"busca",()=>vRevD7()],
 [/^rev-erro-(.+)$/,"erros",m=>vRevErro(m[1])],[/^rev-ref-(.+)$/,"fonte",m=>vRevRef(m[1])],[/^resumo-(.+)$/,"caderno",m=>vResumo(m[1])],[/^resumos$/,"caderno",()=>vResumos()]];
function estudoRota(h){if(eaRotaAntiga(h))return true;for(const [re,tab,f] of EA_ROTAS){const m=h.match(re);if(m){eaAtivo(tab);f(m);return true;}}return false;}
const estudoSub=h=>/^(assunto-|busca-|trajeto-|rev-|resumo-|resumos$|tema-)/.test(h);
setTimeout(()=>eaRitual(false),50);
