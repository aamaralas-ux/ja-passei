// Portão do login: decide quando o app roda.
// Sem o bloco nuvem (CFG.nuvem), dentro de um artifact do Claude ou nos testes que pedem, o app roda na hora, como antes.
// Com nuvem: login com nome de usuário e senha no Supabase (contas criadas por quem administra, na tela Pessoas autorizadas),
// guardadas como <usuario>@<dominioUsuarios>, um endereço que só serve de identificador e não recebe e-mail;
// confere a autorização da pessoa, pede uma senha nova no primeiro acesso e só então roda o app,
// entregando em window.JP_NUVEM a conta e um banco com a mesma interface do banco do artifact (doc().get/set/delete/onSnapshot).
(function(){
"use strict";
const N=CFG.nuvem;
const BASE=CFG.id+"-v1";
const KCONTA=BASE+"-conta";
const MSG_REMOVIDO="Seu acesso foi removido. Fale com quem administra o site.";
const MSG_REDE="Sem internet. Conecte-se para entrar.";
const DOM_US=String(N&&N.dominioUsuarios||"").toLowerCase();
// nome de usuário: 3 a 20 caracteres, letras minúsculas, números, ponto, hífen ou sublinhado, começando por letra ou número
const USUARIO_OK=/^[a-z0-9][a-z0-9._-]{2,19}$/;
const emailDe=u=>u+"@"+DOM_US;
const usuarioDe=e=>String(e||"").toLowerCase().split("@")[0];
// senha: pelo menos 6 letras e 2 números
const senhaBoa=s=>(String(s).match(/\p{L}/gu)||[]).length>=6&&(String(s).match(/\d/g)||[]).length>=2;

function iniciaApp(){const fonte=document.getElementById("jpApp");if(!fonte||fonte.dataset.rodou)return;fonte.dataset.rodou="1";
 const s=document.createElement("script");s.textContent=fonte.textContent;document.body.appendChild(s);}

const pedeLogin=!!(N&&N.url&&N.chave)&&!window.JP_SEM_NUVEM&&!window.claude&&window.top===window.self;
if(!pedeLogin){iniciaApp();return;}

// ---------- página de login ----------
try{const t=localStorage.getItem(BASE+"-theme");if(t)document.documentElement.setAttribute("data-theme",t);}catch(e){}
document.body.classList.add("login-on");
const esc=s=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const dado=(()=>{const d=document.querySelector("#bInicio svg");return d?d.outerHTML.replace(/\b(dT|dE|dD)\b/g,"$1L"):"";})();
const tela=document.createElement("section");tela.className="login";tela.id="login";tela.setAttribute("aria-labelledby","loginT");
tela.innerHTML=`<div class="loginCard"><div class="loginDado">${dado}</div><h1 id="loginT">${esc(CFG.titulo)}</h1>
 <p class="loginSub">Seu plano de estudo, salvo na sua conta.</p><div class="loginCorpo" id="loginCorpo"></div>
 <p class="loginMsg" id="loginMsg" role="alert" hidden></p></div>`;
document.body.appendChild(tela);
const corpo=tela.querySelector("#loginCorpo"),msg=tela.querySelector("#loginMsg");
function aviso(t){msg.textContent=t||"";msg.hidden=!t;}
function erroLogin(e){const m=String(e&&(e.message||e.code)||"");
 return ehRede(e)?MSG_REDE:/invalid login|invalid_credentials/i.test(m)?"Usuário ou senha incorretos.":/not confirmed/i.test(m)?"Esta conta ainda não foi ativada. Fale com quem administra o site.":"Não foi possível entrar. Tente de novo.";}
function mostraEntrar(t,sb){
 corpo.innerHTML=`<form class="loginForm" id="loginForm" novalidate>
  <label for="loginUsuario">Usuário</label><input id="loginUsuario" type="text" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false">
  <label for="loginSenha">Senha</label><input id="loginSenha" type="password" autocomplete="current-password">
  <button class="loginBtn prim" id="loginEntrar" type="submit"><span>Entrar</span></button></form>
  <p class="loginDica">Ainda não tem senha ou esqueceu a sua? Peça a quem administra o site.</p>`;aviso(t);
 const f=corpo.querySelector("#loginForm"),btn=corpo.querySelector("#loginEntrar");
 f.onsubmit=async ev=>{ev.preventDefault();aviso("");
  const usuario=corpo.querySelector("#loginUsuario").value.trim().toLowerCase(),senha=corpo.querySelector("#loginSenha").value;
  if(!usuario||!senha){aviso("Preencha o usuário e a senha.");return;}
  if(usuario.includes("@")){aviso("Use o seu nome de usuário, sem @ e sem domínio.");return;}
  btn.disabled=true;
  try{const cli=sb||await cliente();const r=await cli.auth.signInWithPassword({email:emailDe(usuario),password:senha});
   if(r.error||!r.data||!r.data.session)throw r.error||new Error("sem sessão");
   await aposLogin(cli,r.data.session);}
  catch(e){btn.disabled=false;aviso(erroLogin(e));}};}
function mostraRemovido(sb){corpo.innerHTML=`<button class="loginBtn" id="loginOutra" type="button"><span>Entrar com outra conta</span></button>`;aviso(MSG_REMOVIDO);
 corpo.querySelector("#loginOutra").onclick=async()=>{try{await sb.auth.signOut();}catch(e){}apagaSessao();mostraEntrar("",sb);};}
// primeiro acesso, ou senha provisória gerada por quem administra: a pessoa cria a própria senha antes de entrar
function pedeSenhaNova(sb){return new Promise(res=>{
 corpo.innerHTML=`<p class="loginPerg">Primeiro acesso: crie a sua senha. Ela substitui a senha provisória.</p>
  <form class="loginForm" id="novaSenhaForm" novalidate>
  <label for="novaSenha1">Senha nova, com pelo menos 6 letras e 2 números</label><input id="novaSenha1" type="password" autocomplete="new-password">
  <label for="novaSenha2">Repita a senha nova</label><input id="novaSenha2" type="password" autocomplete="new-password">
  <button class="loginBtn prim" id="novaSenhaOk" type="submit"><span>Salvar e entrar</span></button></form>`;aviso("");
 const btn=corpo.querySelector("#novaSenhaOk");
 corpo.querySelector("#novaSenhaForm").onsubmit=async ev=>{ev.preventDefault();aviso("");
  const a=corpo.querySelector("#novaSenha1").value,b=corpo.querySelector("#novaSenha2").value;
  if(!senhaBoa(a)){aviso("A senha precisa ter pelo menos 6 letras e 2 números.");return;}
  if(a!==b){aviso("As duas senhas não são iguais.");return;}
  btn.disabled=true;
  let r;try{r=await sb.auth.updateUser({password:a,data:{trocar_senha:false}});}catch(e){r={error:e};}
  if(r.error){btn.disabled=false;const m=String(r.error.message||"");
   aviso(ehRede(r.error)?MSG_REDE:/different/i.test(m)?"A senha nova precisa ser diferente da provisória.":/weak|least|short/i.test(m)?"Escolha uma senha mais forte, com letras e números.":"Não foi possível salvar a senha. Tente de novo.");return;}
  res();};});}

// ---------- biblioteca e cliente ----------
let CLI=null;
function biblioteca(){
 if(window.JP_SUPABASE_FAKE)return Promise.resolve(window.JP_SUPABASE_FAKE);
 if(window.supabase&&window.supabase.createClient)return Promise.resolve(window.supabase);
 return new Promise((ok,no)=>{const s=document.createElement("script");s.src="vendor/supabase.js";
  s.onload=()=>window.supabase&&window.supabase.createClient?ok(window.supabase):no(new Error("biblioteca"));s.onerror=()=>no(new Error("biblioteca"));document.head.appendChild(s);});}
async function cliente(){if(!CLI){const lib=await biblioteca();CLI=lib.createClient(N.url,N.chave,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});}return CLI;}

const ehRede=e=>{const m=String(e&&((e.name||"")+" "+(e.message||e))||"");return navigator.onLine===false||/fetch|network|load failed|timeout|ERR_|RetryableFetch/i.test(m);};
const ehRls=e=>e&&(e.code==="42501"||/row-level security|permission denied/i.test(String(e.message||"")));
const lerConta=()=>{try{return JSON.parse(localStorage.getItem(KCONTA)||"null");}catch(e){return null;}};
const guardaConta=c=>{try{localStorage.setItem(KCONTA,JSON.stringify(c));}catch(e){}};
// a sessão da biblioteca fica em sb-<projeto>-auth-token; apagá-la garante a saída mesmo quando o servidor não responde
function apagaSessao(){try{Object.keys(localStorage).filter(k=>/^sb-[^-]+-auth-token/.test(k)).forEach(k=>localStorage.removeItem(k));}catch(e){}}

// ---------- banco: mesma interface do banco do artifact ----------
function criaBanco(sb,uid){
 const ouvintes={};let ultima="",timer=null,rodando=false,denovo=false;
 const erro=e=>ehRls(e)?{code:"revoked",message:String(e.message||"")}:{code:"unavailable",message:String(e&&e.message||e||"")};
 const snap=l=>({exists:!!l,data:()=>l?JSON.parse(JSON.stringify(l.dados)):undefined});
 const cam=p=>String(p).replace(/^estado\//,"");
 const marca=ls=>ls.forEach(l=>{if(l.atualizado_em>ultima)ultima=l.atualizado_em;});
 const folga=s=>{const n=Date.parse(s);return isNaN(n)?s:new Date(n-5000).toISOString();};
 const entrega=(c,l)=>(ouvintes[c]||[]).forEach(o=>{o.visto=true;try{o.cb(snap(l));}catch(e){}});
 async function busca(){
  if(rodando){denovo=true;return;}rodando=true;
  try{
   const desde=ultima,novos=Object.keys(ouvintes).filter(c=>ouvintes[c].some(o=>!o.visto));
   if(novos.length){const r=await sb.from("estado").select("caminho,dados,atualizado_em").in("caminho",novos);
    if(r.error)throw r.error;const ls=r.data||[];marca(ls);novos.forEach(c=>entrega(c,ls.find(l=>l.caminho===c)||null));}
   const vistos=Object.keys(ouvintes).filter(c=>!novos.includes(c)&&ouvintes[c].length);
   if(vistos.length){let q=sb.from("estado").select("caminho,dados,atualizado_em").in("caminho",vistos);if(desde)q=q.gt("atualizado_em",folga(desde));const r=await q;
    if(r.error)throw r.error;const ls=r.data||[];marca(ls);ls.forEach(l=>entrega(l.caminho,l));}
  }catch(e){if(ehRls(e))Object.values(ouvintes).forEach(L=>L.forEach(o=>{try{o.errCb&&o.errCb({code:"revoked"});}catch(x){}}));}
  finally{rodando=false;if(denovo){denovo=false;agenda();}}}
 function agenda(){clearTimeout(timer);timer=setTimeout(busca,30);}
 setInterval(busca,60000);
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")busca();});
 addEventListener("online",busca);
 return {doc(p){const c=cam(p);return {
  async get(){let r;try{r=await sb.from("estado").select("caminho,dados,atualizado_em").eq("caminho",c).maybeSingle();}catch(e){throw erro(e);}
   if(r.error)throw erro(r.error);return snap(r.data);},
  async set(o){let r;try{r=await sb.from("estado").upsert({user_id:uid,caminho:c,dados:o});}catch(e){throw erro(e);}if(r.error)throw erro(r.error);},
  async delete(){let r;try{r=await sb.from("estado").delete().eq("caminho",c);}catch(e){throw erro(e);}if(r.error)throw erro(r.error);},
  onSnapshot(cb,errCb){const o={cb,errCb,visto:false};(ouvintes[c]=ouvintes[c]||[]).push(o);agenda();
   return()=>{ouvintes[c]=(ouvintes[c]||[]).filter(x=>x!==o);};}
 };}};}

// ---------- dados de antes do login neste aparelho ----------
// O espaço sem dono (BASE e BASE-<id>) guarda o que foi feito antes do login. Se a conta estiver vazia, a pessoa decide
// se leva esses dados para a conta; a pergunta evita que alguém, entrando primeiro num aparelho alheio, leve os dados de outra pessoa.
const PREFS=new Set([BASE+"-theme",BASE+"-exopen",BASE+"-tb-w",KCONTA]);
function dadosAntigos(){
 const partes={},docs={},cru={};let rasc=null;
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);
  if(k!==BASE&&!(k.startsWith(BASE+"-")&&!PREFS.has(k)))continue;
  let v;try{v=JSON.parse(localStorage.getItem(k));}catch(e){continue;}
  if(!v||typeof v!=="object")continue;
  if(k===BASE)Object.keys(v).forEach(c=>{if(v[c]&&typeof v[c]==="object")partes[c]=v[c];});
  else if(k===BASE+"-disc-rasc")rasc=v;
  else{docs[k.slice(BASE.length+1)]=v;cru[k]=localStorage.getItem(k);}}}catch(e){}
 if(rasc&&Object.keys(rasc).length&&!(partes.drasc&&Object.keys(partes.drasc).length))partes.drasc=rasc;
 const linhas=[];
 Object.keys(partes).forEach(c=>{if(c!=="rel"&&Object.keys(partes[c]).length)linhas.push({caminho:c,dados:partes[c]});});
 Object.keys(docs).forEach(c=>linhas.push({caminho:c,dados:docs[c]}));
 return {partes,cru,linhas,chaves:[BASE,BASE+"-disc-rasc"].concat(Object.keys(cru))};}
function moveParaConta(uid,d){const U=BASE+"@"+uid;
 try{let atual={};try{atual=JSON.parse(localStorage.getItem(U)||"{}")||{};}catch(e){}
  Object.keys(d.partes).forEach(c=>{if(!atual[c]||!Object.keys(atual[c]).length)atual[c]=d.partes[c];});
  localStorage.setItem(U,JSON.stringify(atual));
  Object.keys(d.cru).forEach(k=>{const n=U+k.slice(BASE.length);if(localStorage.getItem(n)==null)localStorage.setItem(n,d.cru[k]);});
  d.chaves.forEach(k=>localStorage.removeItem(k));}catch(e){}}
async function migraLegado(sb,uid){
 const KM=CFG.id+"-migr@"+uid;
 try{if(localStorage.getItem(KM))return "nada";}catch(e){return "nada";}
 const d=dadosAntigos();if(!d.linhas.length)return "nada";
 let r;try{r=await sb.from("estado").select("caminho").limit(1);}catch(e){return "nada";}
 if(r.error||(r.data&&r.data.length))return "nada";
 return new Promise(res=>{
  corpo.innerHTML=`<p class="loginPerg">Encontrei progresso salvo neste aparelho antes do login. Levar para a sua conta?</p>
   <button class="loginBtn prim" id="migSim" type="button"><span>Levar para a minha conta</span></button>
   <button class="loginBtn" id="migNao" type="button"><span>Não levar</span></button>`;aviso("");
  corpo.querySelector("#migNao").onclick=()=>{try{localStorage.setItem(KM,"recusado");}catch(e){}res("recusado");};
  corpo.querySelector("#migSim").onclick=async()=>{const bs=[...corpo.querySelectorAll("button")];bs.forEach(x=>x.disabled=true);
   let w;try{w=await sb.from("estado").upsert(d.linhas.map(l=>({user_id:uid,caminho:l.caminho,dados:l.dados})));}catch(e){w={error:e};}
   if(w.error){bs.forEach(x=>x.disabled=false);aviso("Não consegui enviar agora. Confira a internet e tente de novo.");return;}
   moveParaConta(uid,d);try{localStorage.setItem(KM,"enviado");}catch(e){}res("enviado");};});}

// ---------- plano de cada pessoa ----------
// Quem não usa o plano do site tem o próprio plano em estado/plano. O portão monta o cronograma e troca os dados
// do site (declarados com let pelo build) antes de rodar o app. Sem IA: nada de flashcards, discursivas, leis ou mapa.
const SEM_CONTEUDO = ["flashcards", "discursivas", "mapa", "feynman", "explicacoes"];
let PLANO_ATUAL=null;
function aplicaPlano(plano){
 PLANO_ATUAL=plano;
 const r=JP_CRONOGRAMA.monta(plano);
 const horasSemana=(plano.horas||[]).reduce((s,h)=>s+(Number(h)||0),0);
 const ini=String(plano.inicio||"").split("-").reverse().join("/");
 SCHED=r.linhas;
 CFG=Object.assign({},CFG,{concurso:plano.concurso,cargo:plano.cargo,banca:plano.banca,formato:plano.formato==="ME"?"ME":"CE",
  subtitulo:plano.concurso,inicio:plano.inicio,dataProva:r.fim,super:r.super?plano.super:null,tec:plano.tec&&typeof plano.tec==="object"?plano.tec:{},semIA:true,edital:plano.edital==="pre"?"pre":"pos",dataAvaliacao:plano.dataProva||null,
  grupos:Object.fromEntries((plano.materias||[]).map(m=>[m.nome,m.grupo||"especificos"])),buscaPlaceholder:"Pesquisar no seu plano…",
  rodape:r.super?`Plano de ${plano.concurso}: super revisão com ≈${(plano.super.grade||[]).reduce((s,g)=>s+(g||[]).reduce((a,x)=>a+(Number(x[1])||0),0),0)} questões por semana, desde ${String(plano.super.inicio||plano.inicio||"").split("-").reverse().join("/")}.`:`Plano de ${plano.concurso}: ${horasSemana} h de estudo por semana, desde ${ini}.`,
  provas:[{id:"P1",nome:JP_CRONOGRAMA.prova(plano),descricao:`${plano.concurso} – ${plano.cargo}`,itens:0,peso:1,minimo:0,data:null,banca:plano.banca}]});
 CARDS={};PROVAS=[];DISC={};EXEMPLO=null;LEI_IDX=[];MAPA=null;
 const sm=document.querySelector(".brand small");if(sm)sm.textContent=plano.concurso;
 const ft=document.querySelector(".wrap>footer");if(ft)ft.textContent=CFG.rodape;
 const gq=document.getElementById("gq");if(gq)gq.placeholder=CFG.buscaPlaceholder;}
const KPLANO=uid=>BASE+"@"+uid+"-plano";
const KRECOMECO=uid=>BASE+"@"+uid+"-recomeco";
// depois de um recomeço feito em outro aparelho, a cópia local antiga é apagada antes de o app rodar,
// para não voltar para a nuvem como se fosse progresso novo
async function confereRecomeco(sb,uid){
 let r;try{r=await sb.from("estado").select("dados").eq("caminho","recomeco").maybeSingle();}catch(e){return;}
 const em=r&&!r.error&&r.data&&r.data.dados&&r.data.dados.em;if(!em)return;
 try{if(em>(localStorage.getItem(KRECOMECO(uid))||"")){Object.keys(localStorage).filter(k=>k.startsWith(BASE+"@"+uid)).forEach(k=>localStorage.removeItem(k));localStorage.setItem(KRECOMECO(uid),em);}}catch(e){}}
async function carregaPlano(sb,uid){
 let r;try{r=await sb.from("estado").select("dados").eq("caminho","plano").maybeSingle();}catch(e){r={error:e};}
 if(r.error){try{return JSON.parse(localStorage.getItem(KPLANO(uid))||"null");}catch(e){return null;}}
 const p=r.data&&r.data.dados;
 try{if(p)localStorage.setItem(KPLANO(uid),JSON.stringify(p));else localStorage.removeItem(KPLANO(uid));}catch(e){}
 return p||null;}
async function entraComPlano(sb,conta){
 await confereRecomeco(sb,conta.uid);
 if(conta.planoDoSite){entra(sb,conta);return;}
 const plano=await carregaPlano(sb,conta.uid);
 if(plano&&plano.prontoEm){aplicaPlano(plano);entra(sb,conta);return;}
 // primeiro acesso: as perguntas, o edital e a ampulheta montam o plano, gravado em estado/plano
 aviso("");tela.classList.add("assistOn");
 const sub=tela.querySelector(".loginSub");if(sub)sub.textContent="Vamos montar o seu plano de estudo. Leva uns minutos.";
 const novo=await JP_ASSISTENTE.abre({el:corpo,aviso,chave:BASE+"@"+conta.uid+"-rascunho",
  salva:async p=>{const r=await sb.from("estado").upsert({user_id:conta.uid,caminho:"plano",dados:p});if(r.error)throw r.error;
   try{localStorage.setItem(KPLANO(conta.uid),JSON.stringify(p));}catch(e){}}});
 tela.classList.remove("assistOn");aplicaPlano(novo);entra(sb,conta);}

// ---------- entrada ----------
// erros da lista e da função de contas, com nomes que a tela entende
const erroAut=e=>e&&e.code==="23505"?{code:"duplicado"}:e&&e.code==="23514"?{code:"invalido"}:ehRls(e)?{code:"revoked"}:ehRede(e)?{code:"unavailable"}:{code:"erro",message:String(e&&e.message||e||"")};
function menuConta(conta){const side=document.getElementById("side");if(!side)return;
 const ini=(conta.nome||conta.usuario||"?").trim().charAt(0).toUpperCase();
 const el=document.createElement("div");el.className="conta";el.id="conta";
 el.innerHTML=`<div class="contaTopo"><span class="contaFoto" aria-hidden="true">${conta.foto?`<img src="${esc(conta.foto)}" alt="" referrerpolicy="no-referrer">`:esc(ini)}</span>
  <div class="contaTxt"><b>${esc(conta.nome)}</b>${conta.nome!==conta.usuario?`<small>${esc(conta.usuario)}</small>`:""}</div></div>
  <div class="contaAcoes">${conta.admin?'<a href="#autorizados" id="contaAut">Pessoas autorizadas</a>':""}${conta.podeRecomecar?'<button type="button" class="contaRecomecar" id="contaRecomecar">Recomeçar do zero</button>':""}<button type="button" class="contaSair" id="contaSair">Sair</button></div>
  <p class="contaMsg" id="contaMsg" hidden></p>`;
 const img=el.querySelector("img");if(img)img.onerror=()=>{img.parentNode.textContent=ini;};
 el.querySelector("#contaSair").onclick=()=>window.JP_NUVEM.sair();
 const rc=el.querySelector("#contaRecomecar");
 if(rc)rc.onclick=async()=>{
  const ok=typeof window.askOk==="function"?await window.askOk("Recomeçar do zero apaga todo o seu progresso, o seu plano e o cronograma. Só as fichas do Caderno de anotações ficam. Não dá para desfazer. Quer recomeçar?","Recomeçar do zero"):confirm("Recomeçar do zero? Não dá para desfazer.");
  if(!ok)return;rc.disabled=true;
  try{await window.JP_NUVEM.recomecar();location.replace(location.pathname);}
  catch(e){rc.disabled=false;const m=el.querySelector("#contaMsg");m.hidden=false;m.textContent=e&&e.code==="sem_permissao"?"A permissão para recomeçar foi cancelada.":"Não consegui recomeçar agora. Confira a internet e tente de novo.";}};
 const hd=side.querySelector(".sidehd");if(hd)hd.after(el);else side.prepend(el);}
function entra(sb,conta){
 window.JP_NUVEM={conta,db:criaBanco(sb,conta.uid),plano:PLANO_ATUAL,
  // Configurações: muda o tipo de edital ou a data da prova do plano da pessoa (o cronograma é montado de novo ao recarregar)
  async salvaPlano(m){if(!PLANO_ATUAL)throw {code:"plano_do_site"};const p=Object.assign({},PLANO_ATUAL,m);
   const r=await sb.from("estado").upsert({user_id:conta.uid,caminho:"plano",dados:p});if(r.error)throw r.error;
   try{localStorage.setItem(KPLANO(conta.uid),JSON.stringify(p));}catch(e){}PLANO_ATUAL=p;},
  async sair(){try{await sb.auth.signOut();}catch(e){}
   apagaSessao();
   try{Object.keys(localStorage).filter(k=>k.startsWith(BASE+"@"+conta.uid)).forEach(k=>localStorage.removeItem(k));localStorage.removeItem(KCONTA);}catch(e){}
   location.replace(location.pathname);},
  async lista(){let r;try{r=await sb.from("autorizados").select("email,admin,plano_do_site,pode_recomecar,incluido_em").order("email");}catch(e){throw erroAut(e);}
   if(r.error)throw erroAut(r.error);return (r.data||[]).map(x=>({usuario:usuarioDe(x.email),admin:!!x.admin,planoDoSite:!!x.plano_do_site,podeRecomecar:!!x.pode_recomecar,incluido_em:x.incluido_em}));},
  // recomeçar do zero: quem administra libera ou cancela; a pessoa liberada decide quando usar
  permitirRecomeco(usuario,valor){return contas(usuario,"permitirRecomeco",{valor:!!valor});},
  async recomecar(){const r=await contas("","recomecar");
   try{Object.keys(localStorage).filter(k=>k.startsWith(BASE+"@"+conta.uid)).forEach(k=>localStorage.removeItem(k));if(r.em)localStorage.setItem(KRECOMECO(conta.uid),r.em);}catch(e){}
   return r;},
  // quem já montou o próprio plano, e liberar alguém para responder às perguntas de novo (só quem administra)
  async planos(){return ((await contas("", "planos"))||{}).planos||{};},
  refazer(usuario){return contas(usuario,"refazer");},
  // cria a conta (o usuário não pode existir) ou gera uma senha provisória nova para quem já tem conta
  criaConta(usuario){return contas(usuario,"criar");},
  novaSenha(usuario){return contas(usuario,"senha");},
  async remove(usuario){const u=String(usuario||"").trim().toLowerCase();if(u===conta.usuario)throw {code:"proprio"};
   let r;try{r=await sb.from("autorizados").delete().eq("email",emailDe(u));}catch(x){throw erroAut(x);}if(r.error)throw erroAut(r.error);}};
 async function contas(usuario,acao,extra){const u=String(usuario||"").trim().toLowerCase();if(acao!=="planos"&&acao!=="recomecar"&&!USUARIO_OK.test(u))throw {code:"invalido"};
  let r;try{r=await sb.functions.invoke("contas",{body:Object.assign({usuario:u,acao},extra||{})});}catch(x){throw erroAut(x);}
  if(r.error){let c=null;try{const ctx=r.error.context;if(ctx&&typeof ctx.json==="function")c=((await ctx.json())||{}).erro;}catch(x){}
   throw c==="so_admin"?{code:"revoked"}:c==="invalido"?{code:"invalido"}:c==="existe"?{code:"duplicado"}:c==="sem_conta"?{code:"sem_conta"}:c==="plano_do_site"?{code:"plano_do_site"}:c==="sem_permissao"?{code:"sem_permissao"}:ehRede(r.error)||/FunctionsFetchError|FunctionsRelayError/.test(String(r.error.name||""))?{code:"unavailable"}:{code:"erro"};}
  if(acao!=="criar"&&acao!=="senha")return r.data||{};
  if(!r.data||!r.data.senha)throw {code:"erro"};return {usuario:r.data.usuario||u,senha:r.data.senha};}
 tela.remove();document.body.classList.remove("login-on");menuConta(conta);
 if(CFG.semIA)SEM_CONTEUDO.forEach(r=>{const a=document.querySelector(`#tabs a[data-r="${r}"]`);if(a)a.hidden=true;});
 const sr=document.querySelector('#tabs a[data-r="super"]');if(sr)sr.hidden=!CFG.super;
 iniciaApp();}

async function aposLogin(sb,sessao){
 const u=sessao.user||{},md=u.user_metadata||{};
 const usuario=usuarioDe(u.email);
 const conta={uid:u.id,usuario,email:String(u.email||"").toLowerCase(),nome:md.full_name||md.name||usuario,foto:md.avatar_url||md.picture||null,admin:false};
 let mc;try{mc=await sb.rpc("minha_conta");}catch(e){mc={error:e};}
 if(mc.error){
  if(ehRede(mc.error)){const g=lerConta();if(g&&g.uid===conta.uid){conta.admin=!!g.admin;conta.planoDoSite=!!g.planoDoSite;}await entraComPlano(sb,conta);return;}
  mostraEntrar("Não foi possível conferir o seu acesso. Tente de novo.",sb);return;}
 if(!mc.data||!mc.data.autorizado){mostraRemovido(sb);return;}
 conta.admin=!!mc.data.admin;conta.planoDoSite=!!mc.data.planoDoSite;conta.podeRecomecar=!!mc.data.podeRecomecar;guardaConta(conta);
 if(md.trocar_senha)await pedeSenhaNova(sb);
 // os dados de antes do login são do plano do site: só vão para quem usa esse plano
 if(conta.planoDoSite)await migraLegado(sb,conta.uid);
 await entraComPlano(sb,conta);}

(async()=>{
 let sb;
 try{sb=await cliente();}
 catch(e){mostraEntrar(navigator.onLine===false?MSG_REDE:"Não foi possível carregar o login. Recarregue a página.");return;}
 let r;try{r=await sb.auth.getSession();}catch(e){r={error:e};}
 const sessao=r&&!r.error&&r.data&&r.data.session;
 if(!sessao){mostraEntrar("",sb);return;}
 await aposLogin(sb,sessao);
})();
})();
