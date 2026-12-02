// Teste de fumaça: abre o site gerado num Chromium sem tela, com o banco e o Claude simulados,
// passa por todas as abas e falha se aparecer erro de JavaScript.
// Uso:  node testes/smoke.js [pasta-dist] [--fotos]
// Requer: npm i -D playwright  (e um Chromium: npx playwright install chromium)
const {chromium} = require("playwright");
const fs = require("fs"), path = require("path");
const DIST = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "dist");
const FOTOS = process.argv.includes("--fotos");

const mock = `(()=>{const docs={};const L={};
const snapOf=p=>({exists:p in docs,data:()=>docs[p]?JSON.parse(JSON.stringify(docs[p])):undefined});
const db={doc:p=>({path:p,get:async()=>snapOf(p),set:async d=>{docs[p]=JSON.parse(JSON.stringify(d));(L[p]||[]).forEach(f=>setTimeout(()=>f(snapOf(p)),0));},
 delete:async()=>{delete docs[p];},onSnapshot:(n)=>{(L[p]=L[p]||[]).push(n);setTimeout(()=>n(snapOf(p)),10);return()=>{};}})};
window.__docs=docs;
const sample=async(input,opts)=>{const text="Nota: 7/10\\nO que você acertou: resposta simulada.";if(opts&&opts.onText)opts.onText({text,delta:text});return {text,modelApplied:"teste"};};
sample.json=async(prompt)=>{
 const me=prompt.match(/Monte (\\d+) questões INÉDITAS de múltipla escolha, com (\\d+) alternativas/);
 if(me)return {itens:[...Array(+me[1])].map((_,i)=>({s:"Questão simulada número "+i+", longa o bastante para validar.",alts:[...Array(+me[2])].map((_,j)=>"Alternativa "+j),g:0,m:"Teste."}))};
 const ce=prompt.match(/Monte (\\d+) itens INÉDITOS/);
 if(ce)return {itens:[...Array(+ce[1])].map((_,i)=>({s:"Item simulado número "+i+", longo o bastante para validar.",a:true,m:"Certo. Teste."}))};
 if(/array JSON/.test(prompt)){const k=(prompt.match(/"k":"([A-Z0-9]+)"/)||prompt.match(/Código ([A-Z0-9]+)/)||[])[1]||"FM01";
  return [{k,s:"Item simulado número um, longo o bastante para passar na validação.",a:true,m:"Certo. Teste."},{k,s:"Item simulado número dois, longo o bastante para passar na validação.",a:false,m:"Errado. Teste."}];}
 return {itens:[],nc:20,ne:2,tl:25,aspectos:[],erros:[],melhorar:[],resumo:"ok",av:[]};};
sample.limits=async()=>({images:{maxCount:4}});
window.claude={use:async k=>k==="db"?db:k==="sample"?sample:null};})();`;

// Com várias provas, faz um simulado de cada e confere a regra de nota: múltipla escolha sem desconto, certo ou errado com desconto.
async function testaSimulados(p) {
  const casos = await p.evaluate(() => {
    if (!CFG.provas.some(x => "data" in x)) return [];
    return CFG.provas.filter(x => x.simulado).map(x => ({id: x.id, me: x.simulado.formato === "ME", n: x.itens,
      max: x.simulado.partes.reduce((a, y) => a + y.materias.reduce((b, m) => b + m.n, 0) * (y.peso || 1), 0),
      d: (SCHED.find(r => r[4] === "Simulado" && r[3].startsWith(x.id)) || [])[1]}));
  });
  let erros = 0;
  for (const c of casos) {
    if (!c.d) { console.log(`  ✗ ${c.id}: sem simulado no cronograma`); erros++; continue; }
    await p.evaluate(h => { location.hash = h; }, "sim-" + c.d);
    await p.waitForSelector("#simGen", {timeout: 5000});
    await p.click("#simGen");
    await p.waitForSelector("#simIni", {timeout: 15000});
    await p.click("#simIni");
    await p.waitForSelector("#simItens .simit", {timeout: 5000});
    // acerta tudo, menos a primeira, que erra de propósito
    const marcadas = await p.evaluate(({me}) => {
      const cards = [...document.querySelectorAll("#simItens .simit")];
      cards.forEach((card, i) => {
        const bs = [...card.querySelectorAll(".simb")];
        const alvo = me ? bs[i === 0 ? 1 : 0] : bs.find(b => b.dataset.v === (i === 0 ? "E" : "C"));
        alvo.click();
      });
      return cards.length;
    }, {me: c.me});
    await p.click("#simFim");
    await p.waitForSelector(".askbox .btn.acc, .askbox button", {timeout: 3000});
    await p.evaluate(() => { const b = [...document.querySelectorAll(".askbox button")].pop(); b.click(); });
    await p.waitForSelector(".simnota", {timeout: 5000});
    const nota = await p.$eval(".snv b", e => e.textContent);
    const v = parseFloat(nota.replace(",", "."));
    const pesoPrimeira = await p.evaluate(id => { const s = CFG.provas.find(x => x.id === id).simulado; return s.partes[0].peso || 1; }, c.id);
    // sem desconto, o erro só deixa de somar; com desconto, tira também o ponto
    const esperado = c.me ? c.max - pesoPrimeira : c.max - 2 * pesoPrimeira;
    const ok = marcadas === c.n && Math.abs(v - esperado) < 0.01;
    console.log(`  ${ok ? "✓" : "✗"} simulado ${c.id}: ${marcadas} itens, nota ${nota} (esperado ${esperado})`);
    if (!ok) erros++;
  }
  return erros;
}

// Página Hoje: sem a contagem de dias, com o resumo de ponta a ponta, que encolhe ao rolar sem fazer a página pular.
async function testaHoje(p, w) {
  const falhas = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  ok((await p.evaluate(() => document.compatMode)) === "CSS1Compat", "a página deve declarar o doctype: sem ele, a rolagem falha em tela estreita");
  await p.evaluate(() => { location.hash = "hoje"; });
  await p.waitForTimeout(800);
  const bc = await p.evaluate(() => { const e = document.querySelector("#bCaderno"); if (!e) return null; const r = e.getBoundingClientRect(), t = document.querySelector("#topo").getBoundingClientRect(); return {vis: r.width > 0 && r.right <= innerWidth, dentro: r.top >= t.top && r.bottom <= t.bottom, topo: t.height, fundo: getComputedStyle(e).backgroundColor, hoje: getComputedStyle(document.querySelector("#bHoje")).backgroundColor, sw: document.documentElement.scrollWidth, janela: innerWidth}; });
  ok(bc, "falta o botão Caderno no topo");
  if (bc) {
    ok(bc.vis && bc.dentro, "o botão Caderno deve aparecer inteiro dentro da barra");
    ok(bc.topo < 60, `a barra não pode quebrar em duas linhas: ${bc.topo} px`);
    ok(bc.fundo !== bc.hoje, "o botão Caderno deve se destacar do botão Hoje");
    ok(bc.sw <= bc.janela, "o botão não pode criar rolagem lateral");
    await p.click("#bCaderno");
    await p.waitForTimeout(800);
    ok((await p.evaluate(() => location.hash)) === "#materias" && /Matérias/.test(await p.textContent("#bCaderno")), "o botão do topo abre Matérias, onde fica o Caderno");
    await p.evaluate(() => { location.hash = "hoje"; });
    await p.waitForTimeout(800);
  }
  const dado = await p.evaluate(() => { const e = document.querySelector("#bInicio"); if (!e) return null; const r = e.getBoundingClientRect(), n = document.querySelector(".brand").getBoundingClientRect(), t = document.querySelector("#topo").getBoundingClientRect(), m = document.querySelector("#sideBtn").getBoundingClientRect(); return {antes: r.right <= n.left, tam: r.width, dentro: r.top >= t.top && r.bottom <= t.bottom, nome: e.getAttribute("aria-label"), desenho: !!e.querySelector("svg"), cabe: m.right <= innerWidth - 4, topo: t.height, sw: document.documentElement.scrollWidth, janela: innerWidth}; });
  ok(dado, "falta o dado antes do nome");
  if (dado) {
    ok(dado.antes && dado.desenho, "o dado deve vir antes do nome");
    ok(dado.dentro && dado.tam >= 24, `o dado deve caber na barra e ser fácil de clicar: ${dado.tam} px`);
    ok(dado.nome, "o dado precisa de nome para leitores de tela");
    ok(dado.cabe && dado.topo < 60 && dado.sw <= dado.janela, "a barra deve continuar em uma linha, sem cortar nada");
    await p.click("#bInicio");
    await p.waitForTimeout(800);
    ok((await p.evaluate(() => location.hash)) === "#inicio" && await p.evaluate(() => { const e = document.querySelector("#tbSvg"); return !!e && e.getClientRects().length > 0; }), "o dado deve levar à página inicial");
    await p.evaluate(() => window.scrollTo(0, 500));
    await p.waitForTimeout(200);
    await p.click("#bInicio");
    await p.waitForTimeout(900);
    ok((await p.evaluate(() => scrollY)) < 5, "já na página inicial, o dado deve voltar ao topo");
    await p.evaluate(() => { location.hash = "hoje"; });
    await p.waitForTimeout(800);
  }
  ok(!(await p.$("#app .count")), "a contagem de dias deve sair da página Hoje");
  ok(!(await p.textContent("#app")).includes("Hoje não há bloco de estudo"), "o texto antigo deve sair");
  const mede = () => p.evaluate(() => {
    const e = document.querySelector("#resumo"), r = e.getBoundingClientRect(), b = e.querySelector(".kpi b");
    return {esq: r.left, larg: r.width, topo: r.top, alt: r.height, fonte: parseFloat(getComputedStyle(b).fontSize), doc: document.documentElement.scrollHeight, barra: document.querySelector("#topo").getBoundingClientRect().bottom, y: scrollY, janela: document.documentElement.clientWidth};
  });
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(200);
  const a = await mede();
  ok(a.esq <= 0 && a.larg >= a.janela, `o resumo deve ir de ponta a ponta: ${a.esq}, ${a.larg} de ${a.janela}`);
  ok(Math.abs(a.topo - a.barra) <= 1, `o resumo deve começar logo abaixo da barra: ${a.topo} x ${a.barra}`);
  await p.evaluate(() => window.scrollTo(0, 260));
  await p.waitForTimeout(300);
  const b = await mede();
  ok(b.y === 260, `a rolagem deve ficar onde o usuário deixou: ${b.y} em vez de 260`);
  const vazio = await p.evaluate(() => document.querySelector("#semana").getBoundingClientRect().top - document.querySelector("#resumo").getBoundingClientRect().bottom);
  ok(vazio < 60, `não pode sobrar vazio entre o resumo e o conteúdo: ${Math.round(vazio)} px`);
  await p.evaluate(() => window.scrollTo(0, 600));
  await p.waitForTimeout(300);
  const f = await mede();
  ok(f.alt < a.alt * .5, `o resumo deve encolher ao rolar: ${a.alt} para ${f.alt}`);
  ok(f.fonte < a.fonte * .55, `os números devem diminuir: ${a.fonte} para ${f.fonte}`);
  ok(Math.abs(f.topo - f.barra) <= 1, "o resumo deve ficar preso logo abaixo da barra");
  ok(f.esq <= 0 && f.larg >= f.janela, "pequeno, ele continua de ponta a ponta");
  ok(Math.abs(f.doc - a.doc) <= 2, `a página não pode pular ao encolher: ${a.doc} x ${f.doc}`);
  const alinhado = await p.evaluate(() => Math.abs(document.querySelector("#resumo .rs-in").getBoundingClientRect().left - document.querySelector("#semana").getBoundingClientRect().left));
  ok(alinhado <= 1, `o conteúdo do resumo deve alinhar com a página: ${alinhado} px`);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(300);
  const c = await mede();
  ok(Math.abs(c.alt - a.alt) <= 1, `de volta ao topo, ele deve voltar ao tamanho: ${a.alt} x ${c.alt}`);
  console.log(`  ${falhas.length ? "✗" : "✓"} hoje: resumo de ponta a ponta, de ${Math.round(a.alt)} para ${Math.round(f.alt)} px ao rolar`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}

// Página inicial: abre no tabuleiro, mostra os dias de cada prova, a evolução entre as curvas, e o botão Hoje leva à página Hoje.
async function testaInicio(p) {
  const falhas = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const vis = s => p.evaluate(x => { const e = document.querySelector(x); return !!e && e.getClientRects().length > 0; }, s);
  await p.evaluate(() => { location.hash = ""; });
  await p.waitForTimeout(700);
  ok(await vis("#tbSvg"), "o site deve abrir no tabuleiro");
  ok(await p.$('#tabs a[data-r="inicio"].on'), "Início deve ficar marcado no menu");
  ok(!(await p.$("#cena")) && !(await p.$("#gl")) && !(await p.$("#tbSim")), "o iceberg e o controle de simulação devem ter saído");
  const d = await p.evaluate(() => {
    const Q = SCHED.filter(r => r[4] === "Questões").length;
    const hoje = new Date(), iso = hoje.getFullYear() + "-" + String(hoje.getMonth() + 1).padStart(2, "0") + "-" + String(hoje.getDate()).padStart(2, "0");
    return {Q, tit: document.querySelector("#tbN").textContent, casas: document.querySelectorAll(".tb-hit").length, peao: !!document.querySelector("#tbPeao svg"),
      marcas: [...document.querySelectorAll(".tb-provas div")].map(e => e.textContent), provas: CFG.provas.map(x => ({n: String(x.nome).replace(/^P\d\s*/, ""), d: x.data})), iso};
  });
  ok(d.tit.endsWith("de " + d.Q), `título deve contar os assuntos: ${d.tit}`);
  ok(d.casas > 10, `faltam casas no caminho: ${d.casas}`);
  ok(d.peao, "falta o dado no caminho");
  const variasProvas = await p.evaluate(() => CFG.provas.some(x => "data" in x));
  for (const x of variasProvas ? d.provas : []) {
    const m = d.marcas.find(s => s.includes(x.n));
    if (x.d && x.d < d.iso) continue;
    ok(m, `falta a marca de ${x.n}`);
    if (!m) continue;
    if (!x.d) ok(m.includes("Sem data"), `${x.n} sem data deve dizer isso`);
    else { const dias = Math.round((new Date(x.d + "T00:00") - new Date(d.iso + "T00:00")) / 864e5); ok(m.includes(dias === 0 ? "É hoje" : String(dias)), `${x.n} deve mostrar ${dias} dias: ${m}`); }
  }
  ok(await p.$("#app .tb-bloco .prow"), "os detalhes da evolução devem estar entre as curvas");
  const sobre = await p.evaluate(() => { const r = e => e.getBoundingClientRect(), bl = [...document.querySelectorAll("#app>.tb-bloco:not(#tbHeroiBloco)")], a = r(document.querySelector("#app")); return {lados: bl.map(b => [r(b).left - a.left > 20, a.right - r(b).right > 20]), sw: document.documentElement.scrollWidth, j: innerWidth}; });
  ok(sobre.lados.some(x => x[0]) && (sobre.lados.length < 2 || sobre.lados.some(x => x[1])), "os blocos devem alternar de lado, abrindo espaço para o caminho");
  ok(sobre.sw <= sobre.j, `o tabuleiro não pode criar rolagem lateral: ${sobre.sw} de ${sobre.j}`);
  await p.click("#sideBtn");
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector("#side")).visibility === "visible"), "Seções deve abrir o menu");
  ok(await p.evaluate(() => { const b = document.querySelector("#sideBtn"), s = b.querySelector("svg"), r = s.getBoundingClientRect(); return getComputedStyle(s).display !== "none" && r.width >= 18 && b.getBoundingClientRect().width <= 44 && getComputedStyle(document.querySelector("#sync")).display === "none"; }), "o menu é um ícone de três linhas e o salvo na nuvem não aparece");
  ok(!(await p.$('#tabs a[data-r="evolucao"]')), "Evolução não deve aparecer duas vezes no menu");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
  const casa = await p.evaluate(() => { const c = document.querySelectorAll(".tb-hit")[3]; c.dispatchEvent(new MouseEvent("click", {bubbles: true})); return c.dataset.d; });
  await p.waitForTimeout(800);
  ok((await p.evaluate(() => location.hash)) === "#cronograma", `a casa de ${casa} deve abrir o cronograma`);
  await p.evaluate(() => { location.hash = "inicio"; });
  await p.waitForTimeout(600);
  await p.click("#bHoje");
  await p.waitForTimeout(800);
  ok((await p.evaluate(() => location.hash)) === "#hoje", "o botão Hoje deve levar à página Hoje");
  ok(!(await vis("#tbSvg")), "o tabuleiro deve sumir fora do Início");
  ok(!(await p.evaluate(() => document.body.classList.contains("tb-on"))), "o estilo do tabuleiro não pode vazar para outras páginas");
  await p.evaluate(() => { location.hash = "evolucao"; });
  await p.waitForTimeout(700);
  ok(await vis("#tbSvg") && await p.$("#app .prow"), "o endereço antigo da Evolução deve abrir o Início");
  await p.evaluate(() => { location.hash = "hoje"; });
  await p.waitForTimeout(500);
  console.log(`  ${falhas.length ? "✗" : "✓"} início: tabuleiro, dias das provas, evolução e botão Hoje`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}

// Avanço no tabuleiro, com assuntos realmente marcados: até a metade o dado anda; depois, fica no meio e as casas sobem; no fim, aparece o FIM.
async function testaAvanco(b, html) {
  const p = await b.newPage({viewport: {width: 1200, height: 900}});
  await p.addInitScript("window.JP_SEM_NUVEM = true;");
  await p.route("https://teste.local/**", r => r.fulfill({contentType: "text/html", body: html}));
  await p.goto("https://teste.local/");
  await p.waitForSelector("#tbSvg", {timeout: 5000});
  const falhas = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const ini = await p.evaluate(() => SCHED.map(r => r[1]).sort()[0]);
  const somaDias = n => { const d = new Date(ini + "T12:00"); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const estado = async ate => {
    await p.evaluate(a => { const k = CFG.id + "-v1", aulas = {}; SCHED.filter(r => r[4] === "Questões" && r[1] < a).forEach(r => { aulas[r[0]] = {c: r[1]}; }); localStorage.setItem(k, JSON.stringify({aulas})); localStorage.removeItem(k + "-tb-w"); }, ate);
    await p.reload();
    await p.waitForSelector("#tbSvg", {timeout: 5000});
    await p.waitForTimeout(300);
    return p.evaluate(() => { const s = document.querySelector("#tbSvg"); return {w: +s.dataset.w, v: +s.dataset.v, n: +s.dataset.n, ponta: document.querySelector("#tbIni").textContent, fim: document.querySelector("#tbFim").textContent, mascara: document.querySelector("#tbFade").getAttribute("mask"), dado: document.querySelector("#tbPeao").style.transform, textos: [...document.querySelectorAll("#tbCs text")].map(t => t.textContent), tit: document.querySelector("#tbN").textContent}; });
  };
  const zero = await estado("0000");
  ok(zero.w === 0 && zero.ponta === "INÍCIO", `no começo, a ponta deve dizer INÍCIO: ${zero.ponta}`);
  ok(zero.tit.startsWith("0 de"), "no começo, nenhum assunto concluído");
  if (zero.n > zero.v) {
    const meio = Math.floor(zero.v / 2);
    ok(zero.fim.includes("continua") && !zero.textos.includes("FIM"), "no começo, o fim não aparece");
    const antes = await estado(somaDias(meio - 12));
    ok(antes.w === 0 && antes.dado !== zero.dado, `antes da metade, o dado anda e as casas ficam: janela ${antes.w}`);
    // a subida dura n - v casas; os dois pontos ficam dentro dela, seja o plano longo ou curto
    const sobe = zero.n - zero.v, a1 = await estado(somaDias(meio + Math.max(1, Math.floor(sobe * 0.3)))), a2 = await estado(somaDias(meio + Math.max(2, Math.floor(sobe * 0.75))));
    ok(a1.w > 0 && a2.w > a1.w, `depois da metade, as casas sobem: ${a1.w} e ${a2.w}`);
    ok(a1.dado === a2.dado, `durante a subida, o dado fica no mesmo lugar: ${a1.dado} x ${a2.dado}`);
    ok(a1.ponta === `+${a1.w} DIAS`, `a ponta deve contar os dias que subiram: ${a1.ponta}`);
    const tudo = await estado("9999-12-31");
    ok(tudo.w === tudo.n - tudo.v, `no fim, a janela chega ao último dia: ${tudo.w}`);
    ok(tudo.textos.includes("FIM") && !tudo.fim && !tudo.mascara, "no fim, a casa FIM aparece, sem névoa");
    ok(tudo.dado !== a2.dado, "no trecho final, o dado volta a andar");
  }
  console.log(`  ${falhas.length ? "✗" : "✓"} tabuleiro: dado anda, casas sobem depois da metade e o caminho vai até o FIM (${zero.v} de ${zero.n} casas)`);
  falhas.forEach(m => console.log("   " + m));
  await p.close();
  return falhas.length;
}

// Caderno de anotações: ficha, resumo-base, entrada, revisão final, impressão e backup, com o banco simulado.
async function testaCaderno(p) {
  const falhas = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const vai = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(350); };
  const doc = id => p.evaluate(x => window.__docs["estado/" + x] || null, id);
  const {k, prova} = await p.evaluate(() => { const r = SCHED.find(x => x[4] === "Questões" && x[6]); return {k: r[6], prova: r[8].length ? r[8][0] : r[3].slice(0, 2)}; });
  const id = "nota-k-" + k, TXT = "Resumo-base de teste com <marca> e acentuação";
  await vai(id);
  await p.waitForSelector("#nResumo", {timeout: 5000});
  ok(!(await p.evaluate(x => { const d = window.__docs["estado/notas"]; return d && d.f && d.f[x]; }, id)), "abrir a ficha vazia não pode criar registro");
  await p.fill("#nEnt", "Anotação vinda de outro aplicativo");
  await p.fill("#nEntFonte", "Gran");
  await p.click("#nEntAdd");
  await p.waitForSelector(".nent", {timeout: 3000});
  await p.click('.nent [data-n="levar"]');
  ok((await p.inputValue("#nResumo")).includes("Anotação vinda de outro aplicativo"), "levar ao resumo deve copiar o texto");
  await p.fill("#nResumo", TXT);
  await p.waitForTimeout(1300);
  await p.click('[data-st="pronto"]');
  await p.waitForTimeout(1200);
  const d1 = await doc(id), idx1 = await doc("notas");
  ok(d1 && d1.r === TXT, "o resumo-base deve ser salvo sozinho");
  ok(d1 && d1.e.length === 1 && d1.e[0].ok && d1.e[0].fonte === "Gran", "a entrada deve guardar a origem e ficar marcada como levada");
  ok(idx1 && idx1.f[id] && idx1.f[id].st === "pronto", "a situação deve ficar pronta");
  await vai("materias");
  ok((await p.textContent(".mtRev .ncob")).includes("1 de"), "a cobertura em Matérias deve contar a ficha pronta");
  await p.fill("#mtQ", "acentuação");
  await p.waitForTimeout(500);
  ok(await p.$(`.mplist a[href="#assunto-${k}"]`), "a busca de Matérias deve achar o texto do resumo da ficha");
  await p.fill("#mtQ", "");
  await p.waitForTimeout(300);
  await vai("caderno-rev-" + prova);
  ok(!(await p.textContent("#app")).includes(TXT), "na revisão, o texto começa escondido");
  await p.click('[data-n="mostrar"]');
  await p.waitForTimeout(300);
  ok((await p.textContent("#app")).includes(TXT), "mostrar deve revelar o resumo sem interpretar HTML");
  await p.click('[data-n="revisada"]');
  await p.waitForTimeout(1100);
  ok((await doc("notas")).f[id].nr === 1, "marcar como revisada deve contar a revisão");
  await p.evaluate(() => { window.print = () => { window.__impresso = document.querySelector("#nPrint").textContent; }; });
  await p.click("#nImprimir");
  await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__impresso || "")).includes(TXT), "imprimir deve incluir o resumo");
  await vai("config");
  const [dl] = await Promise.all([p.waitForEvent("download", {timeout: 5000}), p.click("#cfExport")]);
  const arq = await dl.path(), bk = JSON.parse(fs.readFileSync(arq, "utf8"));
  ok(bk.docs && bk.docs[id] && bk.docs[id].r === TXT, "o backup deve trazer o texto da ficha");
  await vai(id);
  await p.waitForSelector("#nDel", {timeout: 3000});
  await p.click("#nDel");
  await p.waitForSelector(".askbg", {timeout: 2000});
  await p.evaluate(() => [...document.querySelectorAll(".askbox button")].pop().click());
  await p.waitForTimeout(1100);
  ok(!(await doc(id)) && !(await doc("notas")).f[id], "apagar deve remover a ficha");
  await vai("config");
  await p.setInputFiles("#cfImport", arq);
  await p.waitForSelector(".askbg", {timeout: 2000});
  await p.evaluate(() => [...document.querySelectorAll(".askbox button")].pop().click());
  await p.waitForTimeout(1200);
  const d2 = await doc(id), idx2 = await doc("notas");
  ok(d2 && d2.r === TXT && idx2.f[id] && idx2.f[id].st === "pronto", "importar o backup deve restaurar a ficha apagada");
  console.log(`  ${falhas.length ? "✗" : "✓"} caderno: ficha, revisão, impressão e backup`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}

// Sem o Claude, como em http://localhost: o texto fica no navegador, e uma falha ao salvar precisa aparecer.
async function testaCadernoLocal(b, html) {
  const p = await b.newPage();
  await p.addInitScript("window.JP_SEM_NUVEM = true;");
  await p.route("https://teste.local/**", r => r.fulfill({contentType: "text/html", body: html}));
  await p.goto("https://teste.local/#nota-k-" + await pegaChave(html));
  await p.waitForSelector("#nResumo", {timeout: 5000});
  await p.fill("#nResumo", "Texto local");
  await p.waitForTimeout(1200);
  await p.reload();
  await p.waitForSelector("#nResumo", {timeout: 5000});
  const falhas = [];
  if ((await p.inputValue("#nResumo")) !== "Texto local") falhas.push("o texto deve continuar depois de recarregar a página");
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("cota"); }; });
  await p.fill("#nResumo", "Texto que não coube");
  await p.waitForTimeout(1200);
  if (!/não salvo/i.test(await p.textContent("#nSt"))) falhas.push("a falha ao salvar deve aparecer na ficha");
  console.log(`  ${falhas.length ? "✗" : "✓"} caderno sem o Claude: salva no navegador e avisa quando falha`);
  falhas.forEach(m => console.log("   " + m));
  await p.close();
  return falhas.length;
}
// A página gerada tem três partes: os dados, o app guardado como texto e, por último, o portão do login, que decide quando o app roda.
function testaMontagem(html) {
  const falhas = [];
  const iDados = html.search(/(?:const|let) CFG=/), iPortao = html.indexOf("// Portão do login"), iApp = html.indexOf('<script type="text/plain" id="jpApp">');
  if (iDados < 0 || iPortao < 0 || iApp < 0) falhas.push(`faltam partes: dados ${iDados >= 0}, portão ${iPortao >= 0}, app em texto ${iApp >= 0}`);
  else if (!(iDados < iApp && iApp < iPortao)) falhas.push("a ordem deve ser dados, app em texto, portão");
  const cfg = JSON.parse(html.match(/(?:const|let) CFG=(.*?);\n/)[1]);
  if (cfg.nuvem && !(cfg.nuvem.url && cfg.nuvem.chave)) falhas.push("o bloco nuvem precisa de url e chave");
  if (cfg.nuvem && !fs.existsSync(path.join(DIST, "vendor", "supabase.js"))) falhas.push("com nuvem, o build deve copiar vendor/supabase.js");
  console.log(`  ${falhas.length ? "✗" : "✓"} montagem: dados, app e portão${cfg.nuvem ? ", com nuvem" : ", sem nuvem"}`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Supabase de mentira para os testes do login: guarda contas, sessão, banco e configuração no localStorage da página,
// imita as regras de acesso (cada pessoa só vê o que é seu, e só se estiver autorizada), a função de contas
// e pode simular falta de rede. A sessão fica na mesma chave que a biblioteca real usa.
const fakeSb = `(()=>{
const K="__sbf_";
const ler=(k,d)=>{try{const v=localStorage.getItem(K+k);return v==null?d:JSON.parse(v);}catch(e){return d;}};
const grava=(k,v)=>localStorage.setItem(K+k,JSON.stringify(v));
const cfg=()=>ler("cfg",{});
const agora=()=>{const t=Math.max(Date.now(),ler("rel",0)+1);grava("rel",t);return new Date(t).toISOString();};
const rede=()=>({message:"TypeError: Failed to fetch"});
let KS="__sbf_sessao";
const sessao=()=>{try{return JSON.parse(localStorage.getItem(KS)||"null");}catch(e){return null;}};
const usuarioDe=email=>String(email||"").trim().toLowerCase().split("@")[0];
const dominioDe=email=>String(email||"").trim().toLowerCase().split("@")[1]||"";
const conta=()=>{const s=sessao();const a=s&&(cfg().autorizados||{})[usuarioDe(s.user.email)];return {autorizado:!!a,admin:!!(a&&a.admin),planoDoSite:!!(a&&a.planoDoSite),podeRecomecar:!!(a&&a.podeRecomecar)};};
const espera=()=>new Promise(r=>setTimeout(r,5));
const sessaoDe=(email,u)=>({access_token:"t",user:{id:u.id,email,user_metadata:{full_name:u.nome||"",trocar_senha:!!u.trocar}}});
function consulta(tabela){
 const q={tabela,op:"select",filtros:[],um:false,dados:null};
 const api={select(){return api;},eq(c,v){q.filtros.push(r=>r[c]===v);return api;},in(c,l){q.filtros.push(r=>l.includes(r[c]));return api;},
  gt(c,v){q.filtros.push(r=>r[c]>v);return api;},order(){return api;},limit(){return api;},maybeSingle(){q.um=true;return api;},
  upsert(o){q.op="upsert";q.dados=o;return api;},insert(o){q.op="insert";q.dados=o;return api;},delete(){q.op="delete";return api;},
  then(ok,no){return executa(q).then(ok,no);}};
 return api;}
async function executa(q){
 await espera();const c=cfg();if(c.offline)return {data:null,error:rede()};
 const s=sessao(),uid=s&&s.user.id,banco=ler("banco",{estado:[]});
 if(q.tabela==="autorizados"){
  const eu=s&&usuarioDe(s.user.email),dom=s&&dominioDe(s.user.email),lista=c.autorizados||{},adm=!!(eu&&lista[eu]&&lista[eu].admin);
  if(q.op==="select")return {data:adm?Object.keys(lista).sort().map(u=>({email:u+"@"+dom,admin:!!lista[u].admin,plano_do_site:!!lista[u].planoDoSite,pode_recomecar:!!lista[u].podeRecomecar,incluido_em:"2026-11-05T10:00:00Z"})):[],error:null};
  if(!adm)return {data:null,error:{code:"42501",message:"new row violates row-level security policy"}};
  if(q.op==="delete"){Object.keys(lista).forEach(u=>{if(u!==eu&&q.filtros.every(f=>f({email:u+"@"+dom})))delete lista[u];});c.autorizados=lista;grava("cfg",c);return {data:null,error:null};}}
 if(q.tabela!=="estado")return {data:null,error:{message:"tabela desconhecida"}};
 if(!uid||!conta().autorizado){if(q.op==="select")return {data:q.um?null:[],error:null};return {data:null,error:{code:"42501",message:"new row violates row-level security policy"}};}
 if(q.op==="upsert"){
  if((c.falhasGravacao||0)>0){c.falhasGravacao--;grava("cfg",c);return {data:null,error:rede()};}
  const lista=Array.isArray(q.dados)?q.dados:[q.dados];
  if(lista.some(d=>d.user_id!==uid))return {data:null,error:{code:"42501",message:"new row violates row-level security policy"}};
  lista.forEach(d=>{const nova={user_id:uid,caminho:d.caminho,dados:JSON.parse(JSON.stringify(d.dados)),atualizado_em:agora()};
   const i=banco.estado.findIndex(r=>r.user_id===uid&&r.caminho===nova.caminho);if(i>=0)banco.estado[i]=nova;else banco.estado.push(nova);});
  grava("banco",banco);return {data:null,error:null};}
 if(q.op==="delete"){banco.estado=banco.estado.filter(r=>!(r.user_id===uid&&q.filtros.every(f=>f(r))));grava("banco",banco);return {data:null,error:null};}
 const ls=banco.estado.filter(r=>r.user_id===uid&&q.filtros.every(f=>f(r))).map(r=>({caminho:r.caminho,dados:r.dados,atualizado_em:r.atualizado_em}));
 return {data:q.um?(ls[0]||null):ls,error:null};}
const httpErro=(status,corpo)=>({data:null,error:{name:"FunctionsHttpError",message:"Edge Function returned a non-2xx status code",context:{status,json:async()=>corpo}}});
window.JP_SUPABASE_FAKE={createClient:(url,chave,op)=>{window.__sbCriado={url,chave,op};KS="sb-"+new URL(url).hostname.split(".")[0]+"-auth-token";return {
 auth:{getSession:async()=>{await espera();if(cfg().sessaoInvalida)return {data:{session:null},error:{message:"Invalid Refresh Token"}};return {data:{session:sessao()},error:null};},
  signInWithPassword:async({email,password})=>{await espera();const c=cfg();if(c.offline)return {data:{session:null,user:null},error:{name:"AuthRetryableFetchError",message:"Failed to fetch",status:0}};
   const e=String(email).trim().toLowerCase(),u=(c.usuarios||{})[usuarioDe(e)];grava("tentativa",{email});
   if(!u||u.senha!==password)return {data:{session:null,user:null},error:{message:"Invalid login credentials",status:400,code:"invalid_credentials"}};
   const s=sessaoDe(e,u);localStorage.setItem(KS,JSON.stringify(s));return {data:{session:s,user:s.user},error:null};},
  updateUser:async({password,data})=>{await espera();const c=cfg(),s=sessao();if(!s)return {data:null,error:{message:"Auth session missing!"}};
   const u=c.usuarios[usuarioDe(s.user.email)];
   if(password){if(password.length<6)return {data:null,error:{message:"Password should be at least 6 characters.",code:"weak_password"}};u.senha=password;}
   if(data&&"trocar_senha" in data)u.trocar=!!data.trocar_senha;grava("cfg",c);
   const n=sessaoDe(s.user.email,u);localStorage.setItem(KS,JSON.stringify(n));return {data:{user:n.user},error:null};},
  signOut:async()=>{await espera();if(cfg().offline)return {error:rede()};localStorage.removeItem(KS);return {error:null};}},
 rpc:async nome=>{await espera();if(cfg().offline)return {data:null,error:rede()};return nome==="minha_conta"?{data:conta(),error:null}:{data:null,error:{message:"rpc desconhecida"}};},
 functions:{invoke:async(nome,op)=>{await espera();const c=cfg();if(c.offline)return {data:null,error:{name:"FunctionsFetchError",message:"Failed to send a request to the Edge Function"}};
  if(nome!=="contas")return httpErro(404,{erro:"funcao"});
  const b=(op&&op.body)||{},u=String(b.usuario||"").trim().toLowerCase();grava("pedido",b);grava("pedidos",ler("pedidos",[]).concat([b]));
  if(b.acao==="recomecar"){const s=sessao(),eu=s&&usuarioDe(s.user.email),a=(c.autorizados||{})[eu];
   if(!a)return httpErro(403,{erro:"so_admin"});if(!a.podeRecomecar)return httpErro(403,{erro:"sem_permissao"});
   const bd=ler("banco",{estado:[]});bd.estado=bd.estado.filter(r=>r.user_id!==s.user.id||r.caminho==="notas"||r.caminho.startsWith("nota-"));
   bd.estado.push({user_id:s.user.id,caminho:"recomeco",dados:{em:agora()},atualizado_em:agora()});grava("banco",bd);a.podeRecomecar=false;grava("cfg",c);return {data:{ok:true},error:null};}
  if(!conta().admin)return httpErro(403,{erro:"so_admin"});
  if(b.acao==="permitirRecomeco"){const a=(c.autorizados||{})[u];if(!a)return httpErro(404,{erro:"sem_conta"});a.podeRecomecar=!!b.valor;grava("cfg",c);return {data:{ok:true},error:null};}
  if(b.acao==="planos"){const bd=ler("banco",{estado:[]}),us=c.usuarios||{},pl={};
   bd.estado.filter(r=>r.caminho==="plano").forEach(r=>{const nome=Object.keys(us).find(k=>us[k].id===r.user_id);if(nome)pl[nome]=true;});return {data:{planos:pl},error:null};}
  if(b.acao==="refazer"){const a=(c.autorizados||{})[u],us=(c.usuarios||{})[u];if(!a||!us)return httpErro(404,{erro:"sem_conta"});
   if(a.planoDoSite)return httpErro(400,{erro:"plano_do_site"});
   const bd=ler("banco",{estado:[]});bd.estado=bd.estado.filter(r=>!(r.user_id===us.id&&r.caminho==="plano"));grava("banco",bd);return {data:{ok:true},error:null};}
  if(!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(u))return httpErro(400,{erro:"invalido"});
  c.autorizados=c.autorizados||{};c.usuarios=c.usuarios||{};c.n=(c.n||0)+1;const senha="provisoria"+c.n+"x";
  if(b.acao==="criar"){if(c.usuarios[u]||c.autorizados[u])return httpErro(409,{erro:"existe"});
   c.autorizados[u]={admin:false};c.usuarios[u]={id:"uid-"+u,senha,nome:"",trocar:true};}
  else if(b.acao==="senha"){if(!c.usuarios[u])return httpErro(404,{erro:"sem_conta"});c.usuarios[u].senha=senha;c.usuarios[u].trocar=true;}
  else return httpErro(400,{erro:"acao"});
  grava("cfg",c);return {data:{usuario:u,senha},error:null};}},
 from:consulta};}};
})();`;
const PA = {uid: "uid-a", usuario: "Pessoa.A", senha: "senhaa12", nome: "Pessoa A"}, PB = {uid: "uid-b", usuario: "pessoa.b", senha: "senhab12", nome: "Pessoa B"};
const usuario = P => ({id: P.uid, senha: P.senha, nome: P.nome});
const chaveDe = P => P.usuario.toLowerCase();
const CFG_NUVEM = {usuarios: {[chaveDe(PA)]: usuario(PA), [chaveDe(PB)]: usuario(PB)}, autorizados: {[chaveDe(PA)]: {admin: false, planoDoSite: true}, [chaveDe(PB)]: {admin: false, planoDoSite: true}}};
const dominioUsuarios = html => JSON.parse(html.match(/(?:const|let) CFG=(.*?);\n/)[1]).nuvem.dominioUsuarios;

async function paginaNuvem(b, html, cfg, errs) {
  const ctx = await b.newContext({viewport: {width: 1200, height: 900}});
  await ctx.addInitScript(fakeSb);
  await ctx.addInitScript(`if(!localStorage.getItem("__sbf_cfg"))localStorage.setItem("__sbf_cfg", ${JSON.stringify(JSON.stringify(cfg))});`);
  await ctx.route("https://teste.local/**", r => {
    const f = decodeURIComponent(new URL(r.request().url()).pathname.slice(1)), fp = path.join(DIST, f);
    if (f.startsWith("vendor/") && fs.existsSync(fp)) return r.fulfill({body: fs.readFileSync(fp), contentType: "text/javascript"});
    return r.fulfill({contentType: "text/html", body: html});
  });
  const p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message));
  return {ctx, p};
}
const chaveSessao = html => "sb-" + new URL(JSON.parse(html.match(/(?:const|let) CFG=(.*?);\n/)[1]).nuvem.url).hostname.split(".")[0] + "-auth-token";
const sbf = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem("__sbf_" + k) || "null"), k);
const mudaCfg = (p, f) => p.evaluate(f => { const c = JSON.parse(localStorage.getItem("__sbf_cfg")); Object.assign(c, f); localStorage.setItem("__sbf_cfg", JSON.stringify(c)); }, f);
const linha = (banco, uid, caminho) => ((banco || {}).estado || []).find(r => r.user_id === uid && r.caminho === caminho);
const visivel = (p, s) => p.isVisible(s).catch(() => false);
const temLogin = p => p.waitForSelector("#loginForm #loginUsuario", {timeout: 5000}).then(() => true).catch(() => false);
async function entrar(p, P, senha) {
  if (!(await temLogin(p))) return false;
  await p.fill("#loginUsuario", P.usuario); await p.fill("#loginSenha", senha || P.senha); await p.click("#loginEntrar");
  return true;
}

// Login com e-mail e senha e dados na nuvem, com o Supabase de mentira.
async function testaNuvem(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const chave = await pegaChave(html);
  // 1. sem sessão: só a página de login, com e-mail e senha e sem Google
  let {ctx, p} = await paginaNuvem(b, html, CFG_NUVEM, errs);
  await p.goto("https://teste.local/#inicio");
  ok(await temLogin(p) && !!(await p.$("#loginForm #loginSenha")) && !!(await p.$("#loginEntrar")), "sem sessão deve aparecer o formulário de usuário e senha");
  ok(/Usuário/.test(await p.textContent("#loginForm").catch(() => "")) && !/e-mail/i.test(await p.textContent("#loginForm").catch(() => "")), "o formulário pede usuário, não e-mail");
  ok(!/Google/.test(await p.textContent("#login").catch(() => "")), "a página de login não deve falar em Google");
  ok(!(await visivel(p, "header.top")) && !(await p.$("#tbSvg")), "na página de login o topo e o app não aparecem");
  // 2. senha errada
  await entrar(p, PA, "senha-errada");
  await p.waitForSelector("#loginMsg", {state: "visible", timeout: 3000}).catch(() => {});
  ok(/Usuário ou senha incorretos/.test(await p.textContent("#loginMsg").catch(() => "")) && !(await p.$("#tbSvg")), "senha errada deve mostrar Usuário ou senha incorretos e continuar no login");
  if (await p.$("#loginUsuario")) { await p.fill("#loginUsuario", "alguem@gmail.com"); await p.fill("#loginSenha", "qualquer12"); await p.click("#loginEntrar"); await p.waitForTimeout(300); }
  ok(/sem @/.test(await p.textContent("#loginMsg").catch(() => "")), "usuário com @ deve ser recusado com uma explicação");
  // 3. entrar: abre o Início salvando na nuvem
  await entrar(p, PA);
  ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false), "depois de entrar, o Início deve abrir");
  ok(/salvo na nuvem/.test(await p.textContent("#sync").catch(() => "")), "o indicador deve dizer salvo na nuvem");
  ok(((await sbf(p, "tentativa")) || {}).email === "pessoa.a@" + dominioUsuarios(html), "o login usa o usuário em minúsculas no domínio do site: " + JSON.stringify(await sbf(p, "tentativa")));
  if (await p.$("#tbSvg")) {
    // 4. concluir um bloco grava na nuvem; sem a cópia local, o progresso volta da nuvem
    await p.evaluate(() => { location.hash = "hoje"; });
    await p.waitForTimeout(300);
    const ck = await p.$("#blocosHoje .ck, #semana .ck");
    if (ck) { await ck.click(); await p.waitForTimeout(2000); }
    const la = linha(await sbf(p, "banco"), PA.uid, "aulas");
    ok(la && Object.keys(la.dados).length > 0, "concluir um bloco deve gravar a linha aulas na conta de A");
    const base = await p.evaluate(() => CFG.id + "-v1");
    await p.evaluate(b => { Object.keys(localStorage).filter(k => k.startsWith(b + "@")).forEach(k => localStorage.removeItem(k)); location.hash = "inicio"; }, base);
    await p.reload(); await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {}); await p.waitForTimeout(1500);
    const loc = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}"), base + "@" + PA.uid);
    ok(loc.aulas && Object.keys(loc.aulas).length > 0, "sem a cópia local, o progresso deve voltar da nuvem");
    // 5. sessão salva e sem internet: abre com a cópia local
    await mudaCfg(p, {offline: true});
    await p.reload(); await p.waitForTimeout(1500);
    ok(!!(await p.$("#tbSvg")) && !(await p.$("#login")), "sem internet, com sessão salva, o app deve abrir com a cópia local");
    await mudaCfg(p, {offline: false});
    // 6. falha ao gravar uma ficha: avisa e grava depois
    await mudaCfg(p, {falhasGravacao: 1});
    await p.evaluate(h => { location.hash = h; }, "nota-k-" + chave);
    await p.waitForSelector("#nResumo", {timeout: 5000}).catch(() => {});
    if (await p.$("#nResumo")) {
      await p.fill("#nResumo", "Texto da nuvem");
      await p.waitForTimeout(2000);
      ok(/a nuvem falhou/.test(await p.textContent("#nSt")), "a falha na nuvem deve aparecer na ficha");
      await p.waitForTimeout(5000);
      ok(/salvo na nuvem/.test(await p.textContent("#nSt")), "a ficha deve ser gravada na nuvem na nova tentativa");
      const ln = linha(await sbf(p, "banco"), PA.uid, "nota-k-" + chave);
      ok(ln && /Texto da nuvem/.test(JSON.stringify(ln.dados)), "a linha da ficha deve estar na conta de A");
    } else ok(false, "a ficha não abriu");
    // 7. sair e entrar como B no mesmo navegador
    const aulasA = JSON.stringify((linha(await sbf(p, "banco"), PA.uid, "aulas") || {}).dados);
    await p.evaluate(() => window.JP_NUVEM.sair());
    const sobra = await p.waitForSelector("#loginUsuario", {timeout: 5000}).then(() => p.evaluate(() => Object.keys(localStorage).filter(k => k.includes("@uid-a")))).catch(() => ["(o login não voltou)"]);
    ok(sobra.length === 0, "ao sair, a cópia local de A deve ser apagada: " + sobra.join(", "));
    if (await entrar(p, PB)) {
      await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {}); await p.waitForTimeout(1500);
      const locB = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}"), base + "@" + PB.uid);
      ok(!locB.aulas || Object.keys(locB.aulas).length === 0, "B deve começar sem o progresso de A");
      const banco = await sbf(p, "banco");
      ok(!linha(banco, PB.uid, "aulas") || Object.keys(linha(banco, PB.uid, "aulas").dados).length === 0, "nada de A pode ir para a conta de B");
      ok(JSON.stringify((linha(banco, PA.uid, "aulas") || {}).dados) === aulasA, "a conta de A não pode mudar quando B entra");
    } else ok(false, "depois de sair, o formulário de login deve aparecer");
  }
  await ctx.close();
  // 8. sem internet e sem sessão: o login avisa
  ({ctx, p} = await paginaNuvem(b, html, Object.assign({offline: true}, CFG_NUVEM), errs));
  await p.goto("https://teste.local/");
  await entrar(p, PA);
  await p.waitForSelector("#loginMsg", {state: "visible", timeout: 3000}).catch(() => {});
  ok(/Sem internet/.test(await p.textContent("#loginMsg").catch(() => "")), "sem internet, o login deve avisar");
  await ctx.close();
  // 9. sessão de quem foi removido da lista
  ({ctx, p} = await paginaNuvem(b, html, {usuarios: CFG_NUVEM.usuarios, autorizados: {}}, errs));
  await p.goto("https://teste.local/");
  await p.evaluate(([k, s]) => localStorage.setItem(k, s), [chaveSessao(html), JSON.stringify({access_token: "t", user: {id: PA.uid, email: "pessoa.a@" + dominioUsuarios(html), user_metadata: {}}})]);
  await p.reload();
  await p.waitForSelector("#loginMsg", {state: "visible", timeout: 5000}).catch(() => {});
  ok(/Seu acesso foi removido/.test(await p.textContent("#loginMsg").catch(() => "")) && !!(await p.$("#loginOutra")), "quem foi removido vê a mensagem de acesso removido e o botão para entrar com outra conta");
  ok(!(await p.$("#tbSvg")), "quem foi removido não vê o app");
  await ctx.close();
  // 10. sessão inválida volta para o login
  ({ctx, p} = await paginaNuvem(b, html, Object.assign({sessaoInvalida: true}, CFG_NUVEM), errs));
  await p.goto("https://teste.local/");
  await p.evaluate(([k, s]) => localStorage.setItem(k, s), [chaveSessao(html), JSON.stringify({access_token: "t", user: {id: PA.uid, email: "pessoa.a@" + dominioUsuarios(html), user_metadata: {}}})]);
  await p.reload();
  ok(await temLogin(p) && !(await p.$("#tbSvg")), "sessão inválida deve voltar para a página de login");
  await ctx.close();
  // 11. primeiro acesso com senha provisória: a pessoa cria a própria senha antes de entrar
  const PC = {uid: "uid-c", usuario: "pessoa.c", senha: "provisoria9x", nome: ""};
  ({ctx, p} = await paginaNuvem(b, html, {usuarios: {"pessoa.c": Object.assign(usuario(PC), {trocar: true})}, autorizados: {"pessoa.c": {admin: false, planoDoSite: true}}}, errs));
  await p.goto("https://teste.local/");
  await entrar(p, PC);
  const pede = await p.waitForSelector("#novaSenha1", {timeout: 5000}).then(() => true).catch(() => false);
  ok(pede && !(await p.$("#tbSvg")), "com senha provisória, o site pede uma senha nova antes de abrir");
  if (pede) {
    await p.fill("#novaSenha1", "minhasenha12"); await p.fill("#novaSenha2", "outrasenha12"); await p.click("#novaSenhaOk");
    await p.waitForTimeout(300);
    ok(/não são iguais/.test(await p.textContent("#loginMsg").catch(() => "")), "senhas diferentes devem ser recusadas");
    for (const fraca of ["abc12", "semnumeros", "abc12345", "abcdef1"]) {
      await p.fill("#novaSenha1", fraca); await p.fill("#novaSenha2", fraca); await p.click("#novaSenhaOk");
      await p.waitForTimeout(250);
      ok(/pelo menos 6 letras e 2 números/.test(await p.textContent("#loginMsg").catch(() => "")) && !(await p.$("#tbSvg")), "a senha " + fraca + " deve ser recusada pela regra de 6 letras e 2 números");
    }
    await p.fill("#novaSenha1", "minhasenha12"); await p.fill("#novaSenha2", "minhasenha12"); await p.click("#novaSenhaOk");
    ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false), "depois de criar a senha, o app abre");
    const u = ((await sbf(p, "cfg")).usuarios || {})["pessoa.c"] || {};
    ok(u.senha === "minhasenha12" && !u.trocar, "a senha nova deve ser gravada e a provisória deixa de valer");
    await p.reload();
    ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false) && !(await p.$("#novaSenha1")), "depois de trocar, o site não pede a senha de novo");
  }
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} login e nuvem: formulário de usuário, senha errada, usuário com @, entrada, gravação, volta da nuvem, sem internet, falha ao gravar, troca de pessoa, acesso removido, sessão inválida e senha provisória com a regra de 6 letras e 2 números`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}

// Dados de antes do login neste aparelho: a pessoa decide se vão para a conta dela.
async function testaMigracao(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const base = JSON.parse(html.match(/(?:const|let) CFG=(.*?);\n/)[1]).id + "-v1", chave = await pegaChave(html);
  const antigos = {[base]: JSON.stringify({aulas: {"bloco-antigo": {c: "2026-11-01"}}, rel: {x: 1}}),
    [base + "-nota-k-" + chave]: JSON.stringify({t: 1, r: "Resumo antigo"}),
    [base + "-disc-rasc"]: JSON.stringify({"1-1": {t: "rascunho antigo"}}), [base + "-theme"]: "dark", [base + "-tb-w"]: "3"};
  const semeia = (extra) => `if(!localStorage.getItem("__semeado")){const a=${JSON.stringify(antigos)};Object.keys(a).forEach(k=>localStorage.setItem(k,a[k]));
    ${extra || ""};localStorage.setItem("__semeado","1");}`;
  const chaves = p => p.evaluate(() => Object.keys(localStorage));
  const abreEEntra = async p => { await p.goto("https://teste.local/#inicio"); await entrar(p, PA); };
  // 1. conta vazia e "Levar": tudo vai para a conta, menos preferências; o espaço sem dono fica vazio
  let {ctx, p} = await paginaNuvem(b, html, CFG_NUVEM, errs);
  await ctx.addInitScript(semeia());
  await abreEEntra(p);
  const temPergunta = await p.waitForSelector("#migSim", {timeout: 5000}).then(() => true).catch(() => false);
  ok(temPergunta && /Encontrei progresso salvo neste aparelho antes do login\. Levar para a sua conta\?/.test(await p.textContent("#login").catch(() => "")), "com dados antigos e conta vazia, a pergunta deve aparecer");
  if (temPergunta) {
    await p.click("#migSim");
    await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
    const banco = await sbf(p, "banco"), cam = (banco.estado || []).filter(r => r.user_id === PA.uid).map(r => r.caminho);
    ok((linha(banco, PA.uid, "aulas") || {dados: {}}).dados["bloco-antigo"], "o progresso antigo deve ir para a conta: " + cam.join(", "));
    ok(/Resumo antigo/.test(JSON.stringify((linha(banco, PA.uid, "nota-k-" + chave) || {}).dados)), "a ficha antiga deve ir para a conta");
    ok(/rascunho antigo/.test(JSON.stringify((linha(banco, PA.uid, "drasc") || {}).dados)), "o rascunho de discursiva deve ir para a conta como drasc");
    ok(!cam.some(c => /theme|tb-w|^rel$|disc-rasc/.test(c)), "preferências e partes só de leitura não vão para a conta: " + cam.join(", "));
    const ks = await chaves(p);
    ok(!ks.includes(base) && !ks.includes(base + "-nota-k-" + chave) && !ks.includes(base + "-disc-rasc"), "os dados antigos saem do espaço sem dono");
    ok(ks.includes(base + "-theme") && ks.includes(base + "-tb-w"), "as preferências do aparelho ficam");
    const loc = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}"), base + "@" + PA.uid);
    ok(loc.aulas && loc.aulas["bloco-antigo"], "a cópia local da conta já abre com o progresso antigo");
  }
  await ctx.close();
  // 2. "Não levar": nada vai para a conta, os dados ficam, e a pergunta não volta
  ({ctx, p} = await paginaNuvem(b, html, CFG_NUVEM, errs));
  await ctx.addInitScript(semeia());
  await abreEEntra(p);
  if (await p.waitForSelector("#migNao", {timeout: 5000}).then(() => true).catch(() => false)) {
    await p.click("#migNao");
    await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
    await p.waitForTimeout(1200);
    const banco = await sbf(p, "banco");
    ok(!(linha(banco, PA.uid, "aulas") || {dados: {}}).dados["bloco-antigo"], "com Não, o progresso antigo não vai para a conta");
    ok((await chaves(p)).includes(base), "com Não, os dados antigos ficam no aparelho");
    await p.reload();
    ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false) && !(await p.$("#migSim")), "depois de Não, a pergunta não volta");
  } else ok(false, "a pergunta deve aparecer antes do Não");
  await ctx.close();
  // 3. conta já preenchida: não pergunta e não mexe nos dados antigos
  ({ctx, p} = await paginaNuvem(b, html, CFG_NUVEM, errs));
  await ctx.addInitScript(semeia(`localStorage.setItem("__sbf_banco",JSON.stringify({estado:[{user_id:"uid-a",caminho:"aulas",dados:{"bloco-novo":{c:"2026-11-04"}},atualizado_em:"2026-11-04T10:00:00.000Z"}]}))`));
  await abreEEntra(p);
  ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false) && !(await p.$("#migSim")), "com a conta já preenchida, o app abre sem perguntar");
  ok((await chaves(p)).includes(base), "com a conta já preenchida, os dados antigos ficam no aparelho");
  await ctx.close();
  // 4. sem login, o rascunho guardado no espaço antigo passa para a parte drasc
  ctx = await b.newContext(); await ctx.addInitScript("window.JP_SEM_NUVEM = true;"); await ctx.addInitScript(semeia());
  await ctx.route("https://teste.local/**", r => r.fulfill({contentType: "text/html", body: html}));
  p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto("https://teste.local/#inicio"); await p.waitForSelector("#tbSvg", {timeout: 5000}).catch(() => {}); await p.waitForTimeout(300);
  const loc = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}"), base);
  ok(loc.drasc && loc.drasc["1-1"] && loc.drasc["1-1"].t === "rascunho antigo", "sem login, o rascunho antigo deve aparecer em drasc");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} dados antigos do aparelho: levar, não levar, conta já preenchida e rascunhos em drasc`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}

// Menu da conta, tela Pessoas autorizadas (só para quem administra), senha provisória e Sair.
async function testaAutorizados(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const ADM = {uid: "uid-adm", usuario: "Admin.Teste", senha: "senhaadm12", nome: ""};
  const cfg = {usuarios: {"admin.teste": usuario(ADM), "pessoa.b": usuario(PB)}, autorizados: {"admin.teste": {admin: true, planoDoSite: true}, "pessoa.b": {admin: false, planoDoSite: true}}};
  let {ctx, p} = await paginaNuvem(b, html, cfg, errs);
  await p.goto("https://teste.local/#inicio"); await entrar(p, ADM);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  ok(/admin\.teste/.test(await p.textContent("#conta").catch(() => "")) && !/@/.test(await p.textContent("#conta").catch(() => "")), "o menu mostra o usuário de quem entrou, sem o domínio");
  ok(!!(await p.$("#conta #contaAut")), "quem administra vê o link Pessoas autorizadas");
  await p.evaluate(() => { location.hash = "autorizados"; });
  await p.waitForSelector(".autItem", {timeout: 5000}).catch(() => {});
  const emails = () => p.$$eval(".autItem", els => els.map(e => e.dataset.usuario));
  const usuarios = async () => (await sbf(p, "cfg")).usuarios || {};
  ok(JSON.stringify(await emails()) === JSON.stringify(["admin.teste", "pessoa.b"]), "a lista mostra os usuários autorizados: " + (await emails()).join(", "));
  ok(!/@/.test(await p.textContent("#autLista").catch(() => "@")), "a lista não mostra o domínio dos usuários");
  ok(!(await p.$('.autItem[data-usuario="admin.teste"] .autRem')) && !(await p.$('.autItem[data-usuario="admin.teste"] .autNova')), "não há botões de remover nem de senha nova no próprio usuário");
  if (!(await p.$("#autForm #autUsuario"))) ok(false, "a tela Pessoas autorizadas deve ter o campo de usuário");
  else {
    // incluir cria a conta com senha provisória
    await p.fill("#autUsuario", "  Fulano.Silva ");
    await p.click("#autForm button[type=submit]");
    await p.waitForSelector("#autSenha:not([hidden])", {timeout: 5000}).catch(() => {});
    const caixa = await p.textContent("#autSenha").catch(() => "");
    const fu = (await usuarios())["fulano.silva"];
    ok(fu && fu.trocar && caixa.includes(fu.senha) && /fulano\.silva/.test(caixa) && ((await sbf(p, "pedidos")) || []).some(x => x.acao === "criar" && x.usuario === "fulano.silva"), "incluir cria a conta e mostra a senha provisória: " + caixa.replace(/\s+/g, " ").slice(0, 120));
    ok((await emails()).includes("fulano.silva"), "o usuário incluído aparece na lista, em minúsculas");
    // usuário repetido: avisa e não gera senha nova
    await p.fill("#autUsuario", "Pessoa.B");
    await p.click("#autForm button[type=submit]");
    await p.waitForTimeout(400);
    ok(/já existe/.test(await p.textContent("#autMsg").catch(() => "")) && (await usuarios())["pessoa.b"].senha === PB.senha, "incluir um usuário que já existe avisa e não muda a senha");
    for (const ruim of ["ab", "com espaço", "alguem@gmail.com", "-traco"]) {
      await p.fill("#autUsuario", ruim);
      await p.click("#autForm button[type=submit]");
      await p.waitForTimeout(250);
      ok(/letras minúsculas, números/.test(await p.textContent("#autMsg").catch(() => "")) && !(await emails()).includes(ruim.toLowerCase()), "o usuário " + JSON.stringify(ruim) + " deve ser recusado com a regra");
    }
    // senha nova para quem esqueceu
    const nova = await p.$('.autItem[data-usuario="pessoa.b"] .autNova');
    if (nova) {
      await nova.click();
      await p.waitForSelector(".askbox", {timeout: 3000}).catch(() => {});
      ok(/pessoa\.b/.test(await p.textContent(".askbox").catch(() => "")), "senha nova pede confirmação com o usuário");
      await p.click('.askbox [data-k="1"]').catch(() => {});
      await p.waitForTimeout(500);
      const ub = (await usuarios())["pessoa.b"];
      ok(ub.senha !== PB.senha && ub.trocar && (await p.textContent("#autSenha").catch(() => "")).includes(ub.senha) && ((await sbf(p, "pedidos")) || []).some(x => x.acao === "senha" && x.usuario === "pessoa.b"), "senha nova troca a senha da pessoa e mostra a provisória");
    } else ok(false, "quem está na lista deve ter o botão Nova senha");
    const rem = await p.$('.autItem[data-usuario="fulano.silva"] .autRem');
    if (rem) {
      await rem.click();
      await p.waitForSelector(".askbox", {timeout: 3000}).catch(() => {});
      ok(/fulano\.silva/.test(await p.textContent(".askbox").catch(() => "")), "remover pede confirmação com o usuário");
      await p.click('.askbox [data-k="1"]').catch(() => {});
      await p.waitForTimeout(500);
      ok(!(await emails()).includes("fulano.silva") && !((await sbf(p, "cfg")).autorizados || {})["fulano.silva"], "confirmar remove o usuário da lista e do banco");
    } else ok(false, "o usuário incluído deve ter botão de remover");
  }
  await p.click("#sideBtn", {timeout: 2000}).catch(() => {}); await p.waitForTimeout(300);
  await p.click("#contaSair", {timeout: 3000}).catch(() => ok(false, "o menu deve ter o botão Sair"));
  ok(await temLogin(p), "Sair volta para a página de login");
  ok((await p.evaluate(() => Object.keys(localStorage).filter(k => k.includes("@uid-adm")))).length === 0, "Sair apaga a cópia local da conta");
  await ctx.close();
  ({ctx, p} = await paginaNuvem(b, html, cfg, errs));
  await p.goto("https://teste.local/#inicio"); await entrar(p, PB);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  ok(!!(await p.$("#conta")) && !(await p.$("#contaAut")), "quem não administra não vê o link Pessoas autorizadas");
  await p.evaluate(() => { location.hash = "autorizados"; }); await p.waitForTimeout(400);
  ok(/só para quem administra/.test(await p.textContent("#app")) && !(await p.$(".autItem")), "a tela avisa que é só para quem administra e não mostra a lista");
  ok((await p.evaluate(() => window.JP_NUVEM && window.JP_NUVEM.criaConta ? window.JP_NUVEM.criaConta("outra.pessoa").then(() => "criou", e => e.code) : "sem criaConta()")) === "revoked", "quem não administra não consegue criar contas");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} conta e pessoas autorizadas: menu, lista de usuários, incluir com senha provisória, repetido, inválidos, senha nova, remover, Sair e acesso de quem não administra`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}

// Revisão final: mudança de outro aparelho não se perde quando outra leitura viu uma gravação mais nova,
// e Sair sem internet sai mesmo assim.
async function testaSincronia(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const chave = await pegaChave(html), base = JSON.parse(html.match(/(?:const|let) CFG=(.*?);\n/)[1]).id + "-v1";
  let {ctx, p} = await paginaNuvem(b, html, CFG_NUVEM, errs);
  await p.goto("https://teste.local/#inicio"); await entrar(p, PA);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {}); await p.waitForTimeout(800);
  // outro aparelho grava o progresso e, 30 segundos depois, uma ficha
  await p.evaluate(({uid, chave}) => {
    const bd = JSON.parse(localStorage.getItem("__sbf_banco") || '{"estado":[]}'), t = Date.now() + 60000;
    const poe = (c, d, ts) => { const i = bd.estado.findIndex(r => r.user_id === uid && r.caminho === c); const n = {user_id: uid, caminho: c, dados: d, atualizado_em: new Date(ts).toISOString()}; if (i >= 0) bd.estado[i] = n; else bd.estado.push(n); };
    poe("aulas", {"bloco-remoto": {c: "2026-11-05"}}, t);
    poe("nota-k-" + chave, {t: t + 30000, r: "Ficha de outro aparelho"}, t + 30000);
    localStorage.setItem("__sbf_banco", JSON.stringify(bd));
  }, {uid: PA.uid, chave});
  // abrir a ficha lê a gravação mais nova; depois, voltar para a aba busca o que mudou
  await p.evaluate(h => { location.hash = h; }, "nota-k-" + chave); await p.waitForTimeout(800);
  await p.evaluate(() => { location.hash = "inicio"; }); await p.waitForTimeout(300);
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.waitForTimeout(1000);
  const loc = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || "{}"), base + "@" + PA.uid);
  ok(loc.aulas && loc.aulas["bloco-remoto"], "o progresso gravado em outro aparelho deve chegar, mesmo depois de abrir uma ficha mais nova");
  // Sair sem internet
  await mudaCfg(p, {offline: true});
  await p.evaluate(() => window.JP_NUVEM && window.JP_NUVEM.sair());
  await p.waitForTimeout(1500);
  ok(await temLogin(p) && !(await p.$("#tbSvg")), "Sair sem internet deve voltar para a página de login");
  ok(!(await p.evaluate(k => localStorage.getItem(k), chaveSessao(html))), "Sair sem internet deve apagar a sessão do aparelho");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} sincronia e saída: mudança de outro aparelho chega e Sair funciona sem internet`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Pessoa nova com o plano dela pronto: o site usa o cronograma, a banca e a avaliação dela, sem o conteúdo da PLANO-EMBUTIDO.
async function testaPlanoPessoal(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const {monta} = require(path.join(__dirname, "..", "src", "cronograma-pessoal.js"));
  const d0 = new Date(), hoje = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
  const plano = {versao: 1, concurso: "TJ-XX 2027", cargo: "Analista Judiciário", banca: "FGV", formato: "ME", inicio: hoje, horaInicio: "19:00", horas: [2, 2, 2, 2, 2, 0, 3],
    materias: [{nome: "Direito Administrativo", horas: 40, assuntos: ["Atos administrativos", "Licitações", "Agentes públicos"]},
               {nome: "Língua Portuguesa", horas: 30, assuntos: ["Crase", "Concordância", "Regência"]}], prontoEm: hoje};
  const linhas = monta(plano).linhas, atos = linhas.find(r => r[5] === "Direito Administrativo 01 – Atos administrativos"), sim = linhas.find(r => r[4] === "Simulado");
  const PP = {uid: "uid-p", usuario: "pessoa.p", senha: "senhapp12", nome: ""}, AM = {uid: "uid-am", usuario: "admin", senha: "senhaam12", nome: ""};
  const cfg = {usuarios: {"pessoa.p": usuario(PP), "admin": usuario(AM)}, autorizados: {"pessoa.p": {admin: false}, "admin": {admin: true, planoDoSite: true}}};
  const banco = {estado: [{user_id: "uid-p", caminho: "plano", dados: plano, atualizado_em: "2026-11-06T10:00:00.000Z"},
                          {user_id: "uid-p", caminho: "aulas", dados: {[atos[0]]: {c: hoje, q: 10, a: 7}}, atualizado_em: "2026-11-06T10:00:01.000Z"}]};
  let {ctx, p} = await paginaNuvem(b, html, cfg, errs);
  await ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco"))localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(banco))});`);
  await p.goto("https://teste.local/#inicio"); await entrar(p, PP);
  ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false), "com o plano pronto, a pessoa entra direto no Início");
  const st = await p.evaluate(() => ({sub: CFG.subtitulo, semIA: !!CFG.semIA, formato: CFG.formato, banca: CFG.banca, n: SCHED.length, marca: (document.querySelector(".brand small") || {}).textContent,
    tem: SCHED.some(r => r[5] === "Direito Administrativo 01 – Atos administrativos"), sefaz: SCHED.some(r => /SEFAZ/.test(r[3]))}));
  ok(st.sub === "TJ-XX 2027" && st.semIA && st.formato === "ME" && st.banca === "FGV" && st.marca === "TJ-XX 2027", "o site usa o concurso, a banca e o formato da pessoa: " + JSON.stringify(st));
  ok(st.tem && !st.sefaz && st.n === linhas.length, "o cronograma é o da pessoa, sem a PLANO-EMBUTIDO");
  const menu = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#tabs a[data-r]")].map(a => [a.dataset.r, !a.hidden && getComputedStyle(a).display !== "none"])));
  ok(["flashcards", "discursivas", "mapa", "feynman", "explicacoes", "revisoes"].every(r => menu[r] === false), "seções paradas ficam fora do menu: " + JSON.stringify(menu));
  ok(["hoje", "cronograma", "simulados", "materias", "normativos"].every(r => menu[r] === true) && menu.caderno === false && menu.erros === false, "as seções do plano continuam no menu; Caderno e Caderno de Erros ficam dentro de Matérias");
  await p.evaluate(() => { location.hash = "materias"; }); await p.waitForTimeout(400);
  ok(/Direito Administrativo/.test(await p.textContent("#app")), "a lista de matérias é a do plano da pessoa");
  // a nota por matéria fica no domínio por matéria, na Evolução do Início
  await p.evaluate(() => { location.hash = "inicio"; }); await p.waitForTimeout(600);
  const mats = await p.textContent("#app");
  ok(/acerto FGV 70%/.test(mats) && !/líquido/.test(mats), "na múltipla escolha, 7 de 10 aparece como 70% de acerto: " + ((mats.match(/(acerto|líquido)[^·]{0,20}/) || [""])[0] || mats.replace(/\s+/g, " ").slice(0, 300)));
  if (sim) {
    await p.evaluate(h => { location.hash = h; }, "sim-" + sim[1]); await p.waitForTimeout(500);
    if (await p.$("#simManual")) {
      await p.fill("#simOk", "30"); await p.fill("#simEr", "10"); await p.fill("#simBl", "5"); await p.click("#simSalvar"); await p.waitForTimeout(400);
      const txt = await p.textContent("#app");
      ok(/30 certos · 10 errados · 5 em branco/.test(txt) && /67%/.test(txt), "o simulado registrado mostra a nota de múltipla escolha (30 de 45 = 67%)");
      const r = await p.evaluate(d => { const o = JSON.parse(localStorage.getItem(CFG.id + "-v1@uid-p") || "{}"); return (o.simres || {})[d]; }, sim[1]);
      ok(r && r.liq === 30 && r.max === 45, "o resultado do simulado fica guardado: " + JSON.stringify(r));
    } else ok(false, "o simulado da pessoa deve abrir o registro de certos, errados e brancos");
  } else ok(false, "o plano de teste deveria ter um simulado");
  await ctx.close();
  // quem usa o plano do site continua com a PLANO-EMBUTIDO
  ({ctx, p} = await paginaNuvem(b, html, cfg, errs));
  await p.goto("https://teste.local/#inicio"); await entrar(p, AM);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  const am = await p.evaluate(() => ({sub: CFG.subtitulo, semIA: !!CFG.semIA, n: SCHED.length, fc: !!LEI_IDX.length && !document.querySelector('#tabs a[data-r="normativos"]').hidden}));
  ok(am.sub === "PLANO-EMBUTIDO" && !am.semIA && am.n > 300 && am.fc, "admin continua com a PLANO-EMBUTIDO e a lei seca: " + JSON.stringify(am));
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} plano de cada pessoa: cronograma, banca e avaliação dela, menu sem seções vazias, simulado registrado à mão e admin com o PLANO-EMBUTIDO`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Primeiro acesso de uma pessoa nova: perguntas em abas, edital lido sem IA, ampulheta e cronograma dela.
async function testaAssistente(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const PN = {uid: "uid-n", usuario: "pessoa.n", senha: "senhann12", nome: ""};
  const cfg = {usuarios: {"pessoa.n": usuario(PN)}, autorizados: {"pessoa.n": {admin: false}}};
  const ED = path.join(__dirname, "editais");
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const hoje = new Date(), ontem = new Date(Date.now() - 864e5), amanha = new Date(Date.now() + 864e5);
  const passo = p => p.evaluate(() => (document.querySelector(".aPassos .on") || {}).dataset ? document.querySelector(".aPassos .on").dataset.passo : null);
  const segue = async p => { await p.click("#aProx"); await p.waitForTimeout(150); };
  const ate = async (p, nome) => { for (let i = 0; i < 10 && (await passo(p)) !== nome; i++) await p.waitForTimeout(100); return (await passo(p)) === nome; };
  let {ctx, p} = await paginaNuvem(b, html, cfg, errs);
  await p.goto("https://teste.local/#inicio"); await entrar(p, PN);
  ok(await p.waitForSelector("#assistente #aConcurso", {timeout: 8000}).then(() => true).catch(() => false), "sem plano, a pessoa vê o assistente na aba Concurso");
  ok(!(await p.$("#tbSvg")) && !(await visivel(p, "header.top")), "no assistente, o app não aparece");
  // PDF de várias páginas com cabeçalho em todas: o leitor do navegador separa as páginas e o cabeçalho não entra nos assuntos
  const pdf64 = fs.readFileSync(path.join(ED, "edital-paginas.pdf")).toString("base64");
  const lido = await p.evaluate(async b64 => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const t = await window.JP_ASSISTENTE.textoDoPdf({arrayBuffer: async () => bin.buffer}); return {pag: t.split("\f").length, r: window.JP_EDITAL.leEdital(t, "Contabilidade")}; }, pdf64).catch(e => ({erro: String(e)}));
  const cg = ((lido.r || {}).materias || []).find(m => m.nome === "Contabilidade Geral");
  ok(lido.pag === 3 && cg && cg.assuntos.length === 7 && !JSON.stringify(lido.r.materias).match(/Página|ÓRGÃO|EDITAL Nº|Realização/), "o PDF é lido por página e o cabeçalho fica de fora: " + JSON.stringify(lido).slice(0, 200));
  if (await p.$("#aConcurso")) {
    // 1. concurso: não avança vazio
    await segue(p);
    ok((await passo(p)) === "concurso" && /Preencha/.test(await p.textContent("#loginMsg").catch(() => "")), "sem o concurso, o assistente não avança");
    await p.fill("#aConcurso", "SEFAZ-XY 2026"); await segue(p);
    // 2. cargo
    ok(await ate(p, "cargo"), "depois do concurso vem o cargo");
    await p.fill("#aCargo", "auditor fiscal da receita estadual"); await segue(p);
    // 3. banca: FGV é múltipla escolha
    ok(await ate(p, "banca"), "depois do cargo vem a banca");
    await p.selectOption("#aBanca", "FGV");
    ok(await p.isChecked("#aFormatoME"), "FGV vem marcada como múltipla escolha");
    await p.selectOption("#aBanca", "Cebraspe");
    ok(await p.isChecked("#aFormatoCE"), "Cebraspe vem marcada como certo ou errado");
    await p.selectOption("#aBanca", "FGV"); await segue(p);
    // 3b. edital publicado ou pré-edital, e a data da avaliação (opcional)
    ok(await ate(p, "situacao"), "depois da banca vem a pergunta sobre o edital");
    ok(/edital publicado ou em pré-edital/.test(await p.textContent("#assistente").catch(() => "")), "a pergunta é: edital publicado ou pré-edital");
    await segue(p);
    ok((await passo(p)) === "situacao", "sem responder, não avança");
    await p.check("#aSitPos"); await p.fill("#aDataProva", "2030-03-15"); await segue(p);
    // 4. data de início no calendário: dia passado fica desligado
    ok(await ate(p, "inicio"), "depois do edital vem a data de início");
    ok(await p.$eval(`.aCal button[data-dia="${iso(ontem)}"]`, e => e.disabled).catch(() => true), "dia passado não pode ser escolhido");
    await segue(p);
    ok((await passo(p)) === "inicio", "sem escolher o dia, não avança");
    if (iso(amanha).slice(0, 7) !== iso(hoje).slice(0, 7)) await p.click("#aMesProx");
    await p.click(`.aCal button[data-dia="${iso(amanha)}"]`);
    ok(/selecionado|on/.test(await p.$eval(`.aCal button[data-dia="${iso(amanha)}"]`, e => e.className)), "o dia clicado fica marcado");
    await segue(p);
    // 5. horas por dia
    ok(await ate(p, "horas"), "depois da data vêm as horas");
    await segue(p);
    ok((await passo(p)) === "horas", "sem nenhuma hora na semana, não avança");
    for (const [i, h] of [2, 2, 2, 2, 0, 0, 4].entries()) await p.fill("#aH" + i, String(h));
    await p.fill("#aHora", "19:00");
    ok(/12 h por semana/.test(await p.textContent("#assistente")), "o total da semana aparece");
    await segue(p);
    // 6. edital em PDF: o site lê, acha o cargo e lista as matérias para conferir
    ok(await ate(p, "edital"), "depois das horas vem o edital");
    await p.setInputFiles("#aPdf", path.join(ED, "edital-teste.pdf"));
    await p.waitForSelector(".aMat", {timeout: 10000}).catch(() => {});
    const nomes = await p.$$eval(".aMat .aMatNome", els => els.map(e => e.value));
    ok(JSON.stringify(nomes) === JSON.stringify(["Língua Portuguesa", "Noções de Direito Constitucional", "Contabilidade Geral", "Direito Tributário"]), "o PDF vira a lista de matérias do cargo: " + nomes.join(", "));
    ok(/AUDITOR FISCAL DA RECEITA ESTADUAL/.test(await p.textContent("#aEditalSt").catch(() => "")), "o assistente diz qual cargo achou");
    if (nomes.length === 4) {
      await p.click('.aMat:nth-of-type(2) .aMatRem');
      await p.fill('.aMat:nth-of-type(2) .aMatNome', "Contabilidade");
      const ta = '.aMat:nth-of-type(3) .aMatAss';
      await p.fill(ta, (await p.inputValue(ta)) + "\nProcesso administrativo fiscal");
      // subtópicos: linha recuada ou que começa com o número fica dentro do assunto de cima
      const ta2 = '.aMat:nth-of-type(2) .aMatAss';
      await p.fill(ta2, (await p.inputValue(ta2)) + "\nDemonstrações contábeis\n   1.1 Fluxos de caixa\n1.2 Balanço patrimonial");
    }
    await segue(p);
    // 7. ampulheta: horas de cada matéria
    ok(await ate(p, "ampulheta"), "depois do edital vem a ampulheta");
    const amps = await p.$$eval(".aAmp", els => els.map(e => [e.dataset.materia, e.querySelector(".aAmpH").value, !!e.querySelector("svg")]));
    ok(amps.length === 3 && amps.every(a => +a[1] > 0 && a[2]), "cada matéria tem uma ampulheta com horas: " + JSON.stringify(amps));
    ok(/5 assuntos · 2 subtópicos/.test(await p.textContent('.aAmp[data-materia="Contabilidade"]').catch(() => "")), "a ampulheta conta assuntos e subtópicos");
    const antes = +(await p.inputValue('.aAmp[data-materia="Contabilidade"] .aAmpH').catch(() => "0"));
    await p.click('.aAmp[data-materia="Contabilidade"] .aAmpMais');
    ok(+(await p.inputValue('.aAmp[data-materia="Contabilidade"] .aAmpH').catch(() => "0")) === antes + 1, "o + da ampulheta soma uma hora");
    await p.fill('.aAmp[data-materia="Direito Tributário"] .aAmpH', "20");
    await segue(p);
    // 8. resumo e gerar
    ok(await ate(p, "resumo"), "por último vem o resumo");
    const res = await p.textContent("#assistente");
    ok(/SEFAZ-XY 2026/.test(res) && /FGV/.test(res) && /12 h por semana/.test(res) && /3 matérias/.test(res) && /primeira passada termina em/.test(res), "o resumo mostra as respostas e quando o plano termina");
    await p.click("#aGerar");
    ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false), "gerar leva ao Início com o plano da pessoa");
    const pl = (linha(await sbf(p, "banco"), PN.uid, "plano") || {}).dados || {};
    ok(pl.prontoEm && pl.banca === "FGV" && pl.formato === "ME" && pl.inicio === iso(amanha) && pl.horaInicio === "19:00" && JSON.stringify(pl.horas) === "[2,2,2,2,0,0,4]", "o plano fica gravado na conta: " + JSON.stringify(pl).slice(0, 200));
    ok(pl.edital === "pos" && pl.dataProva === "2030-03-15" && (pl.materias || []).every(m => m.grupo === "basicos" || m.grupo === "especificos"), "o tipo de edital, a data da avaliação e o grupo de cada matéria ficam no plano");
    const mats = (pl.materias || []).map(m => m.nome + ":" + m.horas + ":" + m.assuntos.length);
    ok(JSON.stringify(mats) === JSON.stringify(["Língua Portuguesa:" + (pl.materias || [{}])[0].horas + ":4", "Contabilidade:" + (antes + 1) + ":5", "Direito Tributário:20:5"]), "as matérias, horas e assuntos conferidos entram no plano: " + mats.join(" · "));
    ok(await p.evaluate(() => CFG.subtitulo === "SEFAZ-XY 2026" && SCHED.some(r => r[5] === "Direito Tributário 05 – Processo administrativo fiscal")), "o cronograma tem o assunto incluído na conferência");
    ok((pl.materias || [])[1] && pl.materias[1].assuntos[4] === "Demonstrações contábeis. 1.1 Fluxos de caixa. 1.2 Balanço patrimonial", "os subtópicos ficam dentro do assunto no plano: " + JSON.stringify(((pl.materias || [])[1] || {}).assuntos));
    ok(await p.evaluate(() => ["1.1 Fluxos de caixa", "1.2 Balanço patrimonial"].every(s => SCHED.filter(r => r[4] === "Questões" && /^Contabilidade \d\d – Demonstrações contábeis: /.test(r[5]) && r[5].includes(s)).length === 1)),
      "cada subtópico vira estudo próprio no cronograma");
    await p.reload();
    ok(await p.waitForSelector("#tbSvg", {timeout: 8000}).then(() => true).catch(() => false) && !(await p.$("#assistente")), "depois de pronto, o assistente não volta");
  }
  await ctx.close();
  // rascunho: recarregar no meio continua de onde parou
  ({ctx, p} = await paginaNuvem(b, html, cfg, errs));
  await p.goto("https://teste.local/#inicio"); await entrar(p, PN);
  if (await p.waitForSelector("#aConcurso", {timeout: 8000}).then(() => true).catch(() => false)) {
    await p.fill("#aConcurso", "TJ-ZZ"); await segue(p); await p.fill("#aCargo", "Analista"); await segue(p);
    await p.reload();
    ok(await p.waitForSelector("#aBanca", {timeout: 8000}).then(() => true).catch(() => false), "recarregar no meio volta para a aba em que a pessoa estava");
    await p.click("#aVoltar"); await p.waitForTimeout(150);
    ok((await p.inputValue("#aCargo").catch(() => "")) === "Analista", "as respostas anteriores continuam lá");
  } else ok(false, "o assistente deve abrir para o teste do rascunho");
  await ctx.close();
  // PDF sem texto e cargo que não está no edital: colar o texto e escolher o cargo
  ({ctx, p} = await paginaNuvem(b, html, cfg, errs));
  await p.goto("https://teste.local/#inicio"); await entrar(p, PN);
  if (await p.waitForSelector("#aConcurso", {timeout: 8000}).then(() => true).catch(() => false)) {
    await p.fill("#aConcurso", "DPE-Z"); await segue(p); await p.fill("#aCargo", "Defensor Público"); await segue(p);
    await p.selectOption("#aBanca", "FCC"); await segue(p); await p.check("#aSitPre"); await segue(p);
    if (iso(amanha).slice(0, 7) !== iso(hoje).slice(0, 7)) await p.click("#aMesProx");
    await p.click(`.aCal button[data-dia="${iso(amanha)}"]`); await segue(p);
    await p.fill("#aH6", "3"); await segue(p);
    await p.setInputFiles("#aPdf", path.join(ED, "sem-texto.pdf"));
    await p.waitForSelector("#aTexto", {state: "visible", timeout: 10000}).catch(() => {});
    ok(/Não encontrei texto/.test(await p.textContent("#aEditalSt").catch(() => "")) && await visivel(p, "#aTexto"), "PDF sem texto avisa e abre o campo para colar o conteúdo");
    await p.fill("#aTexto", fs.readFileSync(path.join(ED, "fcc.txt"), "utf8")); await p.click("#aLer");
    await p.waitForSelector(".aCargoOp", {timeout: 5000}).catch(() => {});
    const ops = await p.$$eval(".aCargoOp", els => els.map(e => e.textContent.trim()));
    ok(ops.includes("OFICIAL DE DEFENSORIA PÚBLICA"), "cargo não achado mostra os cargos do edital: " + ops.join(", "));
    if (ops.length) {
      await p.click('.aCargoOp:has-text("OFICIAL DE DEFENSORIA PÚBLICA")');
      await p.waitForSelector(".aMat", {timeout: 5000}).catch(() => {});
      ok((await p.$$(".aMat")).length === 4, "escolher o cargo lista as matérias dele");
    }
  } else ok(false, "o assistente deve abrir para o teste do texto colado");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} primeiro acesso: abas com validação, calendário, horas, edital em PDF, conferência, ampulheta, resumo, rascunho, PDF sem texto e cargo escolhido da lista`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Quem administra vê quem já montou o plano e libera a pessoa para responder às perguntas de novo.
async function testaRefazer(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const ADM = {uid: "uid-adm", usuario: "admin.teste", senha: "senhaadm12", nome: ""}, PR = {uid: "uid-r", usuario: "pessoa.r", senha: "senharr12", nome: ""};
  const d0 = new Date(), hoje = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
  const plano = {versao: 1, concurso: "TJ-RR", cargo: "Técnico", banca: "FCC", formato: "ME", inicio: hoje, horaInicio: "08:00", horas: [1, 1, 1, 1, 1, 0, 0],
    materias: [{nome: "Português", horas: 4, assuntos: ["Crase", "Vírgula"]}], prontoEm: hoje};
  const cfg = {usuarios: {"admin.teste": usuario(ADM), "pessoa.r": usuario(PR), "pessoa.s": {id: "uid-s", senha: "senhass12", nome: ""}},
    autorizados: {"admin.teste": {admin: true, planoDoSite: true}, "pessoa.r": {admin: false}, "pessoa.s": {admin: false}}};
  const banco = {estado: [{user_id: "uid-r", caminho: "plano", dados: plano, atualizado_em: "2026-11-06T10:00:00.000Z"}]};
  let {ctx, p} = await paginaNuvem(b, html, cfg, errs);
  await ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco"))localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(banco))});`);
  await p.goto("https://teste.local/#inicio"); await entrar(p, ADM);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  await p.evaluate(() => { location.hash = "autorizados"; });
  await p.waitForSelector('.autItem[data-usuario="pessoa.r"] .autPlano', {timeout: 5000}).catch(() => {});
  await p.waitForTimeout(400);
  const sit = u => p.textContent(`.autItem[data-usuario="${u}"] .autPlano`).catch(() => "");
  ok(/plano pronto/.test(await sit("pessoa.r")) && /sem plano/.test(await sit("pessoa.s")) && /plano do site/.test(await sit("admin.teste")), "a lista mostra a situação do plano de cada pessoa: " + [await sit("pessoa.r"), await sit("pessoa.s"), await sit("admin.teste")].join(" | "));
  ok(!!(await p.$('.autItem[data-usuario="pessoa.r"] .autRefazer')) && !(await p.$('.autItem[data-usuario="pessoa.s"] .autRefazer')) && !(await p.$('.autItem[data-usuario="admin.teste"] .autRefazer')), "Liberar para refazer só aparece para quem já montou o próprio plano");
  const bt = await p.$('.autItem[data-usuario="pessoa.r"] .autRefazer');
  if (bt) {
    await bt.click();
    await p.waitForSelector(".askbox", {timeout: 3000}).catch(() => {});
    ok(/pessoa\.r/.test(await p.textContent(".askbox").catch(() => "")), "liberar pede confirmação com o usuário");
    await p.click('.askbox [data-k="1"]').catch(() => {});
    await p.waitForTimeout(600);
    ok(!linha(await sbf(p, "banco"), "uid-r", "plano"), "liberar apaga o plano da pessoa no banco");
    ok(/sem plano/.test(await sit("pessoa.r")), "depois de liberar, a pessoa aparece sem plano");
  }
  await p.click("#sideBtn", {timeout: 2000}).catch(() => {}); await p.waitForTimeout(300);
  await p.click("#contaSair", {timeout: 3000}).catch(() => {});
  await entrar(p, PR);
  ok(await p.waitForSelector("#assistente #aConcurso", {timeout: 8000}).then(() => true).catch(() => false), "no próximo acesso, a pessoa liberada responde às perguntas de novo");
  ok((await p.evaluate(() => window.JP_NUVEM ? "tem" : "sem")) === "sem", "o assistente aparece antes de o site abrir");
  await ctx.close();
  // quem não administra não consegue liberar ninguém
  ({ctx, p} = await paginaNuvem(b, html, cfg, errs));
  await ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco"))localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(banco))});`);
  await p.goto("https://teste.local/#inicio"); await entrar(p, PR);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  ok((await p.evaluate(() => window.JP_NUVEM && window.JP_NUVEM.refazer ? window.JP_NUVEM.refazer("pessoa.s").then(() => "liberou", e => e.code) : "sem refazer()")) === "revoked", "quem não administra não consegue liberar ninguém");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} liberar para refazer: situação do plano na lista, botão só para quem tem plano, confirmação, assistente de volta e bloqueio para quem não administra`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Recomeçar do zero: quem administra libera; a pessoa decide quando. Apaga progresso, plano e cronograma; ficam as fichas do Caderno.
async function testaRecomeco(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const {monta} = require(path.join(__dirname, "..", "src", "cronograma-pessoal.js"));
  const base = JSON.parse(html.match(/(?:const|let) CFG=(.*?);\n/)[1]).id + "-v1";
  const d0 = new Date(), hoje = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
  const plano = {versao: 1, concurso: "TJ-ZZ", cargo: "Analista", banca: "FGV", formato: "ME", inicio: hoje, horaInicio: "08:00", horas: [2, 2, 2, 2, 2, 0, 2],
    materias: [{nome: "Direito Administrativo", horas: 6, assuntos: ["Atos administrativos", "Licitações"]}], prontoEm: hoje};
  const atos = monta(plano).linhas.find(r => r[5] === "Direito Administrativo 01 – Atos administrativos");
  const ADM = {uid: "uid-adm", usuario: "admin.teste", senha: "senhaadm12", nome: ""}, PZ = {uid: "uid-z", usuario: "pessoa.z", senha: "senhazz12", nome: ""};
  const cfg = {usuarios: {"admin.teste": usuario(ADM), "pessoa.z": usuario(PZ)}, autorizados: {"admin.teste": {admin: true, planoDoSite: true}, "pessoa.z": {admin: false}}};
  const banco = {estado: [{user_id: "uid-z", caminho: "plano", dados: plano, atualizado_em: "2026-11-06T10:00:00.000Z"},
    {user_id: "uid-z", caminho: "aulas", dados: {[atos[0]]: {c: hoje, q: 10, a: 7}}, atualizado_em: "2026-11-06T10:00:01.000Z"},
    {user_id: "uid-z", caminho: "simres", dados: {[hoje]: {liq: 5, max: 10}}, atualizado_em: "2026-11-06T10:00:02.000Z"}]};
  let {ctx, p} = await paginaNuvem(b, html, cfg, errs);
  await ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco"))localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(banco))});`);
  // a pessoa sem permissão não vê o botão e não consegue recomeçar
  await p.goto("https://teste.local/#inicio"); await entrar(p, PZ);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  ok(!(await p.$("#contaRecomecar")), "sem a sua liberação, o menu da pessoa não tem Recomeçar do zero");
  ok((await p.evaluate(() => window.JP_NUVEM && window.JP_NUVEM.recomecar ? window.JP_NUVEM.recomecar().then(() => "recomeçou", e => e.code) : "sem recomecar()")) === "sem_permissao", "sem a liberação, recomeçar é recusado");
  // a pessoa escreve uma ficha no Caderno, que deve sobreviver ao recomeço
  await p.evaluate(h => { location.hash = h; }, "nota-k-" + atos[6]);
  await p.waitForSelector("#nResumo", {timeout: 5000}).catch(() => {});
  if (await p.$("#nResumo")) { await p.fill("#nResumo", "Resumo que fica"); await p.waitForTimeout(2500); }
  ok(!!linha(await sbf(p, "banco"), "uid-z", "nota-k-" + atos[6]), "a ficha do Caderno foi gravada");
  await p.evaluate(() => window.JP_NUVEM.sair()); await temLogin(p);
  // quem administra libera e pode cancelar
  await entrar(p, ADM); await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  await p.evaluate(() => { location.hash = "autorizados"; });
  await p.waitForSelector('.autItem[data-usuario="pessoa.z"] .autRecomeco', {timeout: 5000}).catch(() => {});
  const btR = '.autItem[data-usuario="pessoa.z"] .autRecomeco', flag = async () => !!(((await sbf(p, "cfg")).autorizados || {})["pessoa.z"] || {}).podeRecomecar;
  ok(/Permitir recomeçar/.test(await p.textContent(btR).catch(() => "")) && !(await p.$('.autItem[data-usuario="admin.teste"] .autRecomeco')), "cada pessoa tem Permitir recomeçar, menos você");
  await p.click(btR).catch(() => {}); await p.waitForTimeout(500);
  ok(await flag() && /pode recomeçar do zero/.test(await p.textContent('.autItem[data-usuario="pessoa.z"]').catch(() => "")), "permitir libera a pessoa e a lista mostra isso");
  ok(/Cancelar permissão/.test(await p.textContent(btR).catch(() => "")), "o botão vira Cancelar permissão");
  await p.click(btR).catch(() => {}); await p.waitForTimeout(500);
  ok(!(await flag()), "cancelar tira a permissão");
  await p.click(btR).catch(() => {}); await p.waitForTimeout(500);
  await p.evaluate(() => window.JP_NUVEM.sair()); await temLogin(p);
  // a pessoa liberada recomeça: confirma, tudo some menos o Caderno, e as perguntas do primeiro acesso voltam
  await entrar(p, PZ); await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
  await p.click("#sideBtn", {timeout: 2000}).catch(() => {}); await p.waitForTimeout(300);
  ok(!!(await p.$("#contaRecomecar")), "com a sua liberação, o menu da pessoa tem Recomeçar do zero");
  if (await p.$("#contaRecomecar")) {
    await p.click("#contaRecomecar");
    await p.waitForSelector(".askbox", {timeout: 3000}).catch(() => {});
    ok(/Caderno/.test(await p.textContent(".askbox").catch(() => "")) && /não dá para desfazer/i.test(await p.textContent(".askbox").catch(() => "")), "a confirmação diz o que fica e que não dá para desfazer");
    await p.click('.askbox [data-k="1"]').catch(() => {});
    ok(await p.waitForSelector("#assistente #aConcurso", {timeout: 8000}).then(() => true).catch(() => false), "depois de recomeçar, as perguntas do primeiro acesso voltam");
    const rows = ((await sbf(p, "banco")).estado || []).filter(r => r.user_id === "uid-z").map(r => r.caminho).sort();
    ok(JSON.stringify(rows) === JSON.stringify(["nota-k-" + atos[6], "notas", "recomeco"]), "no banco ficam só as fichas do Caderno: " + rows.join(", "));
    ok(!(await flag()), "depois de usado, o botão some até você liberar de novo");
    const loc = await p.evaluate(b => Object.keys(localStorage).filter(k => k.startsWith(b + "@uid-z") && !k.includes("rascunho")), base);
    ok(loc.every(k => /-nota-|-recomeco$/.test(k) || k === base + "@uid-z"), "a cópia local de progresso some do aparelho: " + loc.join(", "));
  }
  await ctx.close();
  // outro aparelho da mesma pessoa, com a cópia antiga: não devolve o progresso apagado para a nuvem
  const depois = {estado: [{user_id: "uid-z", caminho: "plano", dados: plano, atualizado_em: "2026-11-07T10:00:00.000Z"},
    {user_id: "uid-z", caminho: "recomeco", dados: {em: "2026-11-07T09:00:00.000Z"}, atualizado_em: "2026-11-07T09:00:00.000Z"}]};
  ({ctx, p} = await paginaNuvem(b, html, cfg, errs));
  await ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco")){localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(depois))});
    localStorage.setItem(${JSON.stringify(base + "@uid-z")}, ${JSON.stringify(JSON.stringify({aulas: {[atos[0]]: {c: hoje, q: 10, a: 7}}}))});}`);
  await p.goto("https://teste.local/#inicio"); await entrar(p, PZ);
  await p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {}); await p.waitForTimeout(2000);
  ok(!linha(await sbf(p, "banco"), "uid-z", "aulas"), "o aparelho com a cópia antiga não devolve o progresso apagado");
  const aulas = await p.evaluate(k => Object.keys((JSON.parse(localStorage.getItem(k) || "{}").aulas) || {}).length, base + "@uid-z");
  ok(aulas === 0, "a cópia antiga do aparelho também é apagada");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} recomeçar do zero: liberar e cancelar, botão no menu só com liberação, confirmação, Caderno preservado, assistente de volta e outro aparelho sem a cópia antiga`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Aprendizagem ativa: Busca e Bússola (questão e explicação), revisão do assunto (Feynman com 3 questões sorteadas e resumo
// pessoal), revisão de 7 dias, Caderno por assunto, Caderno de Erros, Fonte, Evolução, Configurações e ritual.
async function testaAtiva(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const br = s => s.split("-").reverse().join("/"), hoje = dia(0);
  const plano = {versao: 1, concurso: "OAB 2027", cargo: "", banca: "FGV", formato: "ME", inicio: hoje, horaInicio: "08:00", horas: [2, 2, 2, 2, 2, 2, 2], prontoEm: hoje,
    materias: [{nome: "Direito Administrativo", horas: 4, assuntos: ["Atos administrativos", "Licitações"]},
               {nome: "Contabilidade", horas: 4, assuntos: ["Balanço patrimonial. 1.1 Ativo. 1.2 Passivo", "Estoques"]}]};
  const PE = {uid: "uid-e", usuario: "pessoa.e", senha: "senhaee12", nome: ""};
  const cfg = {usuarios: {"pessoa.e": usuario(PE)}, autorizados: {"pessoa.e": {admin: false}}};
  const reg = (id, disc, assunto, concl, o) => Object.assign({id, disc, assunto, sub: "", ident: "Questão " + id, enunc: "Enunciado da questão " + id, dif: "medio", correta: "certa " + id, acertou: true,
    criado: concl, concl, etapa: 3, expl: {texto: "Explicação de teste " + id}, revs: []}, o || {});
  const base = {estado: [{user_id: "uid-e", caminho: "plano", dados: plano, atualizado_em: "2026-11-06T10:00:00.000Z"}]};
  const abre = async (banco, extra) => {
    const r = await paginaNuvem(b, html, cfg, errs);
    await r.ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco"))localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(banco))});${extra || ""}`);
    await r.p.goto("https://teste.local/#busca"); await entrar(r.p, PE);
    await r.p.waitForSelector("#eaComecar, .eaEtapa, #ritual", {timeout: 8000}).catch(() => {});
    return r;
  };
  const texto = (p, s) => p.textContent(s || "#app").catch(() => "");
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const vai = async (p, h, ms) => { await p.evaluate(h => { location.hash = h; }, h); await espera(ms || 350); };
  const enc = k => encodeURIComponent(k);
  const dados = async (p, caminho) => ((linha(await sbf(p, "banco"), "uid-e", caminho) || {}).dados || {});

  // 1. Busca e Bússola: incluir questão em duas etapas (questão e explicação)
  let {ctx, p} = await abre(base);
  ok(/0\/5 conteúdos/.test(await texto(p, ".head")), "a Busca mostra o primeiro ciclo: " + (await texto(p, ".head")));
  ok((await p.$$eval("#tabs a:not([hidden])", as => as.map(a => a.dataset.r).join(","))) === "inicio,hoje,busca,cronograma,painel,fonte,materias,normativos,simulados,config", "o menu: Início, Hoje, o resto em ordem alfabética e Configurações por último, sem Caderno e Caderno de Erros");
  ok(await p.$('#tabs a[data-r="cronograma"]') !== null, "as seções antigas continuam no menu");
  ok((await p.$$(".eaGuia li")).length === 5 && /Bússola/.test(await texto(p, ".eaGuia")) && /3 questões/.test(await texto(p, ".eaGuia")), "a Busca mostra o passo a passo de como estudar e revisar");
  ok((await texto(p, "#eaComecar")).trim() === "Incluir questão", "o botão se chama Incluir questão");
  await p.selectOption("#eaDisc", "Direito Administrativo").catch(() => {});
  await p.selectOption("#eaAss", {label: "Atos administrativos"}).catch(() => {});
  await p.click("#eaComecar").catch(() => {});
  await p.waitForSelector("#q1Enunc", {timeout: 4000}).catch(() => {});
  const id = (await p.evaluate(() => location.hash)).replace("#trajeto-", "");
  ok(/^Bússola$/.test((await texto(p, "#app h2")).trim()), "a tela de incluir questão se chama Bússola");
  ok((await p.$$eval(".eaPassos li", ls => ls.map(l => l.textContent.replace(/^\d/, "")).join(","))) === "Questão,Explicação", "a Bússola tem só as etapas Questão e Explicação");
  await p.click("#q1Ok").catch(() => {});
  ok(await visivel(p, "#q1Enunc"), "sem preencher, a etapa da questão não avança");
  ok(!(await p.$("#q1Tent")) && !(await p.$("#q1Ano")) && !(await p.$('[name="q1Dif"]')) && !(await p.$("#q1ETipo")) && !(await p.$("#q1EMot")), "a etapa da questão não pede tentativa, ano, dificuldade, tipo de erro nem por que errou");
  ok(/Resposta correta\s*$/.test(await p.$eval("#q1Cor", e => e.parentNode.firstChild.textContent).catch(() => "")), "o campo se chama Resposta correta");
  const ENUNC = "FGV 2025, questão 12. O Poder Judiciário pode revogar ato administrativo discricionário por inconveniência?\n(A) Sim (B) Não";
  await p.fill("#q1Enunc", ENUNC); await p.check('[name="q1Res"][value="0"]');
  await p.fill("#q1Cor", "B. O Judiciário anula atos ilegais; só a Administração revoga por conveniência");
  await p.click("#q1Ok");
  await p.waitForSelector("#q2Ex", {timeout: 3000}).catch(() => {});
  await p.fill("#q2Ex", "curta"); await p.click("#q2Ok");
  ok(await visivel(p, "#q2Ex"), "explicação curta demais não avança");
  const EXPL = "EXPLICACAO-SECRETA: a revogação é controle de mérito, privativo da Administração; a anulação é controle de legalidade, que o Judiciário também faz.";
  await p.fill("#q2Ex", EXPL); await p.click("#q2Ok");
  await p.waitForSelector(".eaFim", {timeout: 3000}).catch(() => {});
  const fim = await texto(p);
  ok(/Questão incluída/.test(fim) && fim.includes(br(dia(1))) && fim.includes(br(dia(7))) && fim.includes(br(dia(14))) && /3 questões sorteadas/.test(fim), "ao salvar, mostra a revisão do assunto em 24 horas, os 7 e os 14 dias: " + fim.slice(0, 220));
  ok(!(await p.$("#q3R0")) && !(await p.$("#q4conceito")), "Feynman e resumo não ficam mais na Bússola");
  await espera(1600);
  const r1 = (await dados(p, "regs"))[id] || {};
  ok(r1.concl === hoje && r1.acertou === false && r1.enunc === ENUNC && r1.expl && r1.expl.texto === EXPL && !r1.fey && !r1.resumo, "a questão fica gravada com enunciado, resposta e explicação: " + JSON.stringify(r1).slice(0, 160));
  const er = Object.values(await dados(p, "erros"));
  ok(er.length === 1 && er[0].reg === id, "o erro vai para o Caderno de Erros");
  await p.click("#q5Nova").catch(() => {});
  await p.waitForSelector("#q1Enunc", {timeout: 3000}).catch(() => {});
  ok(/Atos administrativos/.test(await texto(p, ".eaCtx")), "Incluir outra questão abre a Bússola no mesmo assunto");
  await p.fill("#q1Enunc", "Segunda questão sobre atos administrativos"); await p.check('[name="q1Res"][value="1"]'); await p.fill("#q1Cor", "Certo");
  await p.click("#q1Ok"); await p.waitForSelector("#q2Ex", {timeout: 3000}).catch(() => {});
  await p.fill("#q2Ex", "Explicação da segunda questão, com uma frase completa sobre o tema."); await p.click("#q2Ok"); await espera(1500);
  // Matérias: o assunto aparece com as questões incluídas; o resumo é escrito na revisão de 24 horas
  const kA = await p.evaluate(() => (SCHED.find(r => r[4] === "Questões" && / – Atos administrativos$/.test(r[5])) || [])[6]);
  await vai(p, "materias");
  ok(/2 questões/.test(await texto(p, `.mplist a[href="#assunto-${kA}"]`)), "em Matérias, a linha do assunto mostra as questões incluídas na Busca");
  await vai(p, "tema-" + enc("Direito Administrativo|Atos administrativos"));
  ok((await p.evaluate(() => location.hash)) === "#assunto-" + kA && /Ainda sem resumo/.test(await texto(p)) && /Questões incluídas na Busca/.test(await texto(p)) && !/fazer agora/.test(await texto(p)), "a página do assunto mostra as questões e que ainda não há resumo");
  await vai(p, "resumo-" + id);
  const rs = await texto(p);
  ok(rs.includes("(A) Sim (B) Não") && ["1. Resumo pessoal do assunto", "2. Explicação", "3. Questão de origem", "4. Resposta correta", "5. Histórico de revisões", "6. Dificuldades identificadas", "7. Evolução do acerto"].every(t => rs.includes(t)), "a questão no Caderno mostra o enunciado e os sete blocos");
  await vai(p, "erros");
  ok(/revisão em/.test(await texto(p, ".eaErro")) && (await texto(p, ".eaErro")).includes(br(dia(14))), "o Caderno de Erros agenda o erro para 14 dias");
  await vai(p, "fonte");
  ok(/A Fonte abre quando você concluir o primeiro ciclo/.test(await texto(p)) && /1 de 5/.test(await texto(p)), "a Fonte fica fechada até o fim do primeiro ciclo");
  await vai(p, "config"); await p.waitForSelector("#cfRit", {timeout: 3000}).catch(() => {});
  await p.uncheck("#cfRit").catch(() => {}); await espera(1500);
  ok((await dados(p, "prefs")).ritual === false, "desligar o ritual fica gravado na conta");
  ok(await visivel(p, "#cfEd") && await visivel(p, "#cfData"), "Configurações mostra o tipo de edital e a data da avaliação");
  await ctx.close();

  // 2. revisões: 24 horas do assunto (3 sorteadas, Feynman sem ver, resumo), 7 dias, Fonte, Caderno, Evolução e celular
  const regs = {};
  const conts = [["Direito Administrativo", "Atos administrativos"], ["Direito Administrativo", "Licitações"], ["Contabilidade", "Balanço patrimonial: 1.1 Ativo"], ["Contabilidade", "Balanço patrimonial: 1.2 Passivo"], ["Contabilidade", "Estoques"]];
  for (let i = 0; i < 17; i++) { const [d, a] = conts[i % 5]; regs["v" + i] = reg("v" + i, d, a, dia(-8 - (i % 3)), {dif: ["facil", "medio", "dificil"][i % 3], acertou: i % 4 !== 0}); }
  regs.v0.enunc = "Segundo o art. 37 da CF/88 e a Lei nº 8.112/1990, julgue o item.";
  regs.solta = reg("solta", "Contabilidade", "", dia(-8), {enunc: "Questão importada sem assunto sobre estoques", ident: "Questão importada sem assunto"});
  const bancoRev = {estado: base.estado.concat([{user_id: "uid-e", caminho: "regs", dados: regs, atualizado_em: "2026-11-06T10:00:01.000Z"}])};
  ({ctx, p} = await abre(bancoRev));
  await p.waitForFunction(() => /5\/5/.test((document.querySelector("#app .head") || {}).textContent || ""), null, {timeout: 8000}).catch(() => {});
  ok(/5\/5 conteúdos/.test(await texto(p, ".head")) && /Ciclo concluído/.test(await texto(p)), "com todos os conteúdos estudados, o primeiro ciclo fecha");
  ok(/5\s*assuntos na revisão de 24 horas/.test(await texto(p, ".eaRevs")), "as revisões de 24 horas são por assunto: " + (await texto(p, ".eaRevs")));
  const K1 = "Direito Administrativo|Atos administrativos";
  await vai(p, "tema-d1-" + enc(K1)); await p.waitForSelector("#tsR0", {timeout: 4000}).catch(() => {});
  const t1 = await texto(p);
  ok((await p.$$(".eaSort")).length === 3 && /Questões sorteadas do assunto/.test(t1), "a revisão do assunto sorteia 3 questões e mostra os enunciados");
  ok(!/Explicação de teste/.test(t1) && !/certa v/.test(t1), "as explicações e as respostas ficam escondidas enquanto a pessoa responde");
  ok((await p.$$(".eaFey")).length === 2 && /exemplo prático do dia a dia/.test(await texto(p, ".eaFey:nth-of-type(2), .eaFey + .eaFey")), "duas perguntas de Feynman; a segunda pede um exemplo do dia a dia");
  await p.click("#tsConf"); ok(await visivel(p, "#tsR0"), "sem responder as duas, não confere");
  await p.fill("#tsR0", "O ato administrativo nasce com presunção de legitimidade e só a Administração pode revogá-lo por conveniência; o juiz controla só a legalidade.");
  await p.fill("#tsR1", "Curta");
  await p.click("#tsConf"); await p.waitForSelector(".eaChk", {timeout: 3000}).catch(() => {});
  ok(/Explicação de teste/.test(await texto(p)), "depois de conferir, as explicações das 3 questões aparecem para comparar");
  for (const k of ["precisao", "compreensao", "clareza", "propria"]) await p.check(`.eaChk[data-i="0"] [data-k="${k}"]`).catch(() => {});
  await p.click("#tsAv"); await p.waitForSelector(".eaFalta", {timeout: 3000}).catch(() => {});
  ok(/Resposta completa/.test(await texto(p)) && /curta/i.test(await texto(p, ".eaFalta")), "a resposta incompleta mostra o que melhorar");
  await p.click("#tsOk"); await p.waitForSelector("#tsconceito", {timeout: 3000}).catch(() => {});
  await p.click("#tsSalva"); ok(await visivel(p, "#tsconceito"), "sem o resumo, a revisão não fecha");
  await p.fill("#tsconceito", "Atos administrativos"); await p.fill("#tsregra", "Revogação é mérito; anulação é legalidade."); await p.fill("#tspessoal", "Revogar é desistir de algo legal.");
  await p.click("#tsSalva"); await espera(1600);
  const est = (await dados(p, "temas"))[K1] || {};
  const rv1 = (est.revs || [])[0] || {};
  ok(rv1.tipo === "d1" && rv1.nota === 0.5 && (rv1.regs || []).length === 3 && est.resumo && est.resumo.conceito === "Atos administrativos", "a revisão de 24 horas e o resumo ficam gravados no assunto: " + JSON.stringify(est).slice(0, 160));
  const comTema = Object.values(await dados(p, "regs")).filter(r => (r.revs || []).some(x => x.tipo === "tema"));
  ok(comTema.length === 3 && comTema.every(r => r.disc === "Direito Administrativo" && r.assunto === "Atos administrativos"), "as 3 questões sorteadas ganham a revisão no histórico");
  await vai(p, "tema-d1-" + enc(K1));
  ok(/Revisão feita em/.test(await texto(p)), "a revisão de 24 horas do assunto não se repete");
  await vai(p, "tema-" + enc(K1));
  ok(/Revisão do assunto \(24 horas\): feita em/.test(await texto(p)) && /Revogação é mérito/.test(await texto(p)), "a página do assunto mostra o resumo e a revisão feita");
  await vai(p, "rev-d7"); await p.waitForSelector("#d7Ok", {timeout: 3000}).catch(() => {});
  const m = (await texto(p)).match(/Questão 1 de (\d+)/);
  ok(m && +m[1] >= 15 && +m[1] <= 20 && /Enunciado da questão v/.test(await texto(p)), "a revisão de 7 dias traz entre 15 e 20 questões, com o enunciado: " + (m && m[1]));
  await espera(1100); await p.click("#d7Er"); await espera(1500);
  const comD7 = Object.values(await dados(p, "regs")).filter(r => (r.revs || []).some(x => x.tipo === "d7"));
  ok(comD7.length === 1 && comD7[0].revs.find(x => x.tipo === "d7").nota === 0 && comD7[0].revs.find(x => x.tipo === "d7").seg >= 1, "o erro na revisão de 7 dias fica com o tempo de resposta");
  ok(Object.values(await dados(p, "erros")).some(e => e.reg === comD7[0].id), "o erro da revisão vai para o Caderno de Erros");
  await vai(p, "fonte", 450);
  ok(!/A Fonte abre quando/.test(await texto(p)) && /1\. Revisões atrasadas/.test(await texto(p)) && /Começar pela primeira/.test(await texto(p)), "com o ciclo concluído, a Fonte abre com as atrasadas primeiro");
  await vai(p, "painel", 450);
  const painel = await texto(p);
  ok(/questões estudadas/.test(painel) && /Primeira tentativa e revisões/.test(painel) && /Acerto por nível de dificuldade/.test(painel), "a Evolução mostra indicadores e primeira tentativa contra revisões");
  ok(/18/.test(await texto(p, ".kpis .kpi:first-child")), "a Evolução conta as questões estudadas: " + (await texto(p, ".kpis .kpi:first-child")));
  // Hoje: fila com as revisões de assunto, reforço pela disciplina mais fraca e o assunto do dia abrindo a Busca
  await vai(p, "hoje", 500);
  if (process.env.FOTOS_DIR) await p.screenshot({path: path.join(process.env.FOTOS_DIR, "tela-hoje.png"), fullPage: true});
  const th = await texto(p);
  ok(/Fila de hoje: \d+ revisões de assunto/.test(th) && !/Blocos de hoje/.test(th) && !/Revisões para hoje/.test(th), "o Hoje tem a fila de revisões de assunto e não tem mais blocos e revisões para hoje");
  ok(/^#tema-d1-/.test(await p.getAttribute("#goFila", "href").catch(() => "")), "Começar a fila abre a revisão do assunto");
  ok(!(await p.$('#semana [data-act="more"]')) && !!(await p.$('#semana a.more[href^="#assunto-"]')) && !/detalhes/.test(await texto(p, "#semana")), "no Hoje, no lugar de detalhes, um link para a ficha do assunto no Caderno");
  ok(/Disciplina com menor acerto/.test(await texto(p, '[data-s="reforco"]')), "o reforço sugerido vem da disciplina com menor acerto");
  const link = await p.getAttribute('#semana a.tl[href^="#busca-"]', "href").catch(() => null);
  ok(!!link, "o assunto do dia na semana leva para a Busca");
  if (link) {
    await p.click('#semana a.tl[href^="#busca-"]'); await espera(500);
    const [d, a] = decodeURIComponent(link.replace("#busca-", "")).split("|");
    ok((await p.inputValue("#eaDisc").catch(() => "")) === d && (await p.$eval("#eaAss", s => s.options[s.selectedIndex].text).catch(() => "")).startsWith(a.slice(0, 40)), "a Busca abre com a disciplina e o assunto do dia escolhidos: " + d + " · " + a);
  }
  // Início: a casa de hoje no tabuleiro leva para Hoje
  await vai(p, "inicio", 900);
  await p.$eval(`.tb-hit[data-d="${hoje}"]`, e => e.dispatchEvent(new MouseEvent("click", {bubbles: true}))).catch(() => {});
  await espera(400);
  ok((await p.evaluate(() => location.hash)) === "#hoje", "clicar na casa de hoje no Início abre o Hoje");
  // Cronograma: datas presas no alto ao rolar e visão de calendário
  await vai(p, "cronograma", 500);
  if (process.env.FOTOS_DIR) await p.screenshot({path: path.join(process.env.FOTOS_DIR, "tela-calendario.png"), fullPage: true});
  ok((await p.$$(".ccal-d")).length >= 28 && !!(await p.$(".ccal-d.hoje")), "o cronograma abre no calendário do mês, com hoje marcado");
  await p.click(".ccal-d.hoje"); await espera(400);
  ok(!!(await p.$(`#cd-${hoje}`)) && !(await p.$(".ccal")), "clicar num dia do calendário abre a lista naquele dia");
  ok((await p.$eval(".cday h3", e => getComputedStyle(e).position).catch(() => "")) === "sticky", "no cronograma em lista, a data fica presa no alto ao rolar");
  await vai(p, "hoje", 300); await vai(p, "cronograma", 400);
  ok(!!(await p.$(".ccal")), "ao voltar para o Cronograma, a entrada é de novo o calendário");
  // Normativos: leis citadas nas questões incluídas
  await vai(p, "normativos", 500);
  const tn = await texto(p);
  ok(/Leis citadas nas suas questões/.test(tn) && /Constituição Federal/.test(tn) && /Lei nº 8\.112\/1990/.test(tn) && !!(await p.$('.eaNorma a[href="#resumo-v0"]')), "os Normativos mostram as leis citadas nas questões, com a questão: " + tn.slice(0, 200));
  // Matérias com o Caderno dentro: botão vermelho do Caderno de Erros, pastas com progresso, página do assunto e endereços antigos
  await vai(p, "materias", 500);
  const be = await p.$eval("#mtErros", e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number), h = document.querySelector("#app .head").getBoundingClientRect();
    return {txt: e.textContent, meio: Math.abs(r.left + r.width / 2 - innerWidth / 2) < 30, vermelho: c[0] > 150 && c[1] < 90 && c[2] < 90, alto: r.top < h.top}; }).catch(() => ({}));
  ok(/Caderno de Erros/.test(be.txt || "") && /1/.test(be.txt || "") && be.meio && be.vermelho && be.alto, "o Caderno de Erros é um botão vermelho, centralizado, no alto de Matérias, com os erros abertos: " + JSON.stringify(be));
  ok(/\d+ de \d+ assuntos concluídos · \d+% de acerto/.test(await texto(p, ".mpasta summary")), "cada matéria mostra o progresso e o acerto nas questões");
  const kAtos = await p.evaluate(() => (SCHED.find(r => r[4] === "Questões" && / – Atos administrativos$/.test(r[5])) || [])[6]);
  ok(/\d+ questões · \d+%/.test(await texto(p, `.mplist a[href="#assunto-${kAtos}"]`)), "a linha do assunto mostra as questões incluídas e o acerto");
  await p.click(`.mplist a[href="#assunto-${kAtos}"]`).catch(() => {}); await espera(400);
  const ta = await texto(p);
  ok((await p.evaluate(() => location.hash)) === "#assunto-" + kAtos && ["Progresso", "Resumo pessoal", "Ficha do Caderno", "Questões incluídas na Busca", "Erros deste assunto"].every(s => ta.includes(s)), "o assunto abre uma página com progresso, resumo, ficha, questões e erros");
  ok(/Revogação é mérito/.test(ta) && !!(await p.$('a[href^="#busca-"]')) && !!(await p.$(`a[href="#nota-k-${kAtos}"]`)), "a página do assunto traz o resumo pessoal, Incluir questão e a ficha do Caderno");
  await vai(p, "materias", 400); await p.click("#mpAll"); await espera(300);
  await p.fill('[data-geral-t="Contabilidade"]', "Plano de contas"); await p.click('[data-geral="Contabilidade"]'); await espera(900);
  ok(/^#nota-g-/.test(await p.evaluate(() => location.hash)), "Criar abre a anotação geral da matéria");
  await vai(p, "materias", 400);
  ok(/Plano de contas/.test(await texto(p, '.mpasta[data-m="Contabilidade"] .mtGerais')), "a anotação geral fica dentro da matéria");
  ok(/Questões sem assunto \(1\)/.test(await texto(p, '.mpasta[data-m="Contabilidade"] .mtSoltas')) && /Questão importada sem assunto/.test(await texto(p, '.mpasta[data-m="Contabilidade"] .mtSoltas')), "a questão sem assunto aparece dentro da matéria");
  await vai(p, "resumo-solta", 400);
  await p.selectOption("#rsAss", "Estoques").catch(() => {}); await p.click("#rsMover").catch(() => {}); await espera(1500);
  ok((((await dados(p, "regs")).solta) || {}).assunto === "Estoques", "Mudar de assunto grava o novo assunto da questão");
  await vai(p, "materias", 400);
  ok(!(await p.$('.mpasta[data-m="Contabilidade"] .mtSoltas')), "depois de movida, a questão sai de Questões sem assunto");
  await vai(p, "caderno", 400); const h1 = await p.evaluate(() => location.hash);
  await vai(p, "resumos", 400); const h2 = await p.evaluate(() => location.hash);
  await vai(p, "tema-" + enc(K1), 400); const h3 = await p.evaluate(() => location.hash);
  ok(h1 === "#materias" && h2 === "#materias" && h3 === "#assunto-" + kAtos, "os endereços antigos do Caderno levam para Matérias e para a página do assunto: " + [h1, h2, h3].join(" "));
  await vai(p, "config", 300);
  ok(!!(await p.$("#cfExport")) && !!(await p.$("#cfImport")), "o backup das fichas fica em Configurações");
  await vai(p, "rev-d1-v1");
  ok(/tema-d1-/.test(await p.evaluate(() => location.hash)), "o endereço antigo da revisão de 24 horas leva para a revisão do assunto");
  await p.setViewportSize({width: 390, height: 844});
  for (const h of ["materias", "assunto-" + kAtos, "hoje", "cronograma", "normativos", "busca", "fonte", "erros", "resumos", "tema-" + enc(K1), "resumo-v1", "painel", "config", "rev-d7", "tema-d1-" + enc("Contabilidade|Estoques")]) {
    await vai(p, h);
    const larg = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    ok(larg[0] <= larg[1], `#${h} cabe em 390 px sem rolagem lateral: ${larg.join(" > ")}`);
    if (process.env.FOTOS_DIR) await p.screenshot({path: path.join(process.env.FOTOS_DIR, "celular-" + h.replace(/[^a-z0-9-]/gi, "_").slice(0, 40) + ".png"), fullPage: true});
  }
  await ctx.close();

  // 2b. reforço de 14 dias do assunto (perguntas novas e o resumo para rever) e recuperação de um erro
  const fraca = reg("f14", "Contabilidade", "Estoques", dia(-15), {acertou: false, revs: [{tipo: "tema", em: dia(-14), nota: 0}, {tipo: "d7", em: dia(-8), nota: 0}]});
  const K2 = "Contabilidade|Estoques";
  const erroV = {id: "eV", reg: "f14", disc: "Contabilidade", assunto: "Estoques", sub: "", ident: "Questão f14", tipo: "outro", motivo: "", correta: "certa f14", expl: "", em: dia(-15), reinc: [], resolvido: null};
  const banco14 = {estado: base.estado.concat([{user_id: "uid-e", caminho: "regs", dados: {f14: fraca}, atualizado_em: "2026-11-06T10:00:01.000Z"},
    {user_id: "uid-e", caminho: "temas", dados: {[K2]: {resumo: {conceito: "PEPS e UEPS", regra: "Custo pelo mais antigo", pessoal: "Padaria"}, revs: [{tipo: "d1", em: dia(-14), nota: 0, regs: ["f14"]}]}}, atualizado_em: "2026-11-06T10:00:01.000Z"},
    {user_id: "uid-e", caminho: "erros", dados: {eV: erroV}, atualizado_em: "2026-11-06T10:00:01.000Z"}])};
  ({ctx, p} = await abre(banco14));
  await p.waitForFunction(() => /1/.test((document.querySelectorAll(".eaRev b")[2] || {}).textContent || ""), null, {timeout: 8000}).catch(() => {});
  await vai(p, "tema-d14-" + enc(K2)); await p.waitForSelector("#tsR0", {timeout: 4000}).catch(() => {});
  const t14 = await texto(p);
  ok(/Reforço do assunto/.test(t14) && /Estoques/.test(t14) && /novo exemplo prático do dia a dia/.test(t14) && !t14.includes("PEPS e UEPS"), "o reforço de 14 dias traz perguntas novas, sem mostrar o resumo antes");
  await p.fill("#tsR0", "Não lembro direito"); await p.fill("#tsR1", "Também não"); await p.click("#tsConf");
  await p.waitForSelector("#tsOk", {timeout: 3000}).catch(() => {}); await p.click("#tsOk");
  await p.waitForSelector("#tsconceito", {timeout: 3000}).catch(() => {});
  ok((await p.inputValue("#tsconceito").catch(() => "")) === "PEPS e UEPS" && /Reveja o seu resumo/.test(await texto(p)), "no reforço, o resumo do assunto aparece para rever e corrigir");
  await p.fill("#tsregra", "Custo pelo mais antigo, corrigido"); await p.click("#tsSalva"); await espera(1500);
  const e14 = (await dados(p, "temas"))[K2] || {};
  ok((e14.revs || []).some(x => x.tipo === "d14" && x.nota === 0) && e14.resumo.regra === "Custo pelo mais antigo, corrigido", "o reforço de 14 dias e o resumo corrigido ficam no assunto");
  await vai(p, "rev-erro-eV"); await p.waitForSelector("#erResp", {timeout: 3000}).catch(() => {});
  ok(!(await texto(p)).includes("certa f14") && /Enunciado da questão f14/.test(await texto(p)), "na recuperação do erro, o enunciado aparece e a resposta certa fica escondida");
  await p.click("#erVer"); ok(!(await visivel(p, "#erRef")), "sem tentar, não mostra a resposta");
  await p.fill("#erResp", "PEPS: primeiro que entra, primeiro que sai"); await p.click("#erVer"); await p.click("#erOk"); await espera(1500);
  ok(((await dados(p, "erros")).eV || {}).resolvido === hoje, "o erro só se resolve com a nova tentativa certa");
  await ctx.close();

  // 3. ritual: respiração guiada, foco de 30 segundos (encurtados no teste), pular e não repetir no mesmo acesso
  ({ctx, p} = await abre(base, "window.__TESTA_RITUAL=true;window.__RITUAL_ESCALA=0.05;window.__RITUAL_FOCO=2;"));
  ok(await p.waitForSelector("#ritual .rtCirc", {timeout: 6000}).then(() => true).catch(() => false), "ao entrar, aparece a respiração guiada");
  ok((await p.$eval("#rtCirc", e => getComputedStyle(e).backgroundImage).catch(() => "")).includes("255, 255, 255") && (await p.$eval("#rtCirc", e => getComputedStyle(e).backgroundImage).catch(() => "")).includes("196, 0, 26"), "a bola da respiração é branca e vermelha");
  ok(/Inspire devagar|Pausa|Solte o ar|Prepare-se/.test(await texto(p, "#ritual")), "a respiração tem instruções simples");
  ok(await p.waitForSelector("#ritual.foco #rtFoco:not([hidden])", {timeout: 6000}).then(() => true).catch(() => false), "depois da respiração, só um ponto no centro");
  ok(!(await visivel(p, "#rtResp")), "no foco, as instruções da respiração somem");
  ok(/Olhe fixamente para o ponto no centro da tela e foque até que acabe o tempo!/.test(await texto(p, "#rtInstr")), "antes da contagem, aparece a instrução para olhar o ponto");
  ok(await p.waitForSelector("#rtFrase.entra", {timeout: 8000}).then(() => true).catch(() => false), "depois do foco, a frase surge do centro");
  const fr = await texto(p, "#rtFrase");
  ok(/Somos aquilo que fazemos repetidamente\. A excelência, portanto, não é um ato, mas um hábito\./.test(fr) && /Aristóteles/.test(fr) && /Bons estudos!/.test(fr), "a frase de Aristóteles e o Bons estudos! aparecem: " + fr);
  ok((await p.$eval("#ritual", e => getComputedStyle(e).backgroundColor).catch(() => "")) === "rgb(0, 0, 0)", "o ritual fica em tela preta");
  ok(await p.waitForSelector("#ritual", {state: "detached", timeout: 8000}).then(() => true).catch(() => false), "no fim da frase, o site aparece");
  await p.reload(); await espera(1500);
  ok(!(await p.$("#ritual")), "recarregar a página no mesmo acesso não repete o ritual");
  await ctx.close();
  ({ctx, p} = await abre(base, "window.__TESTA_RITUAL=true;"));
  ok(await p.waitForSelector("#ritual", {timeout: 6000}).then(() => true).catch(() => false), "num novo acesso o ritual volta");
  await p.click("#rtPular").catch(() => {});
  ok(await p.waitForSelector("#ritual", {state: "detached", timeout: 3000}).then(() => true).catch(() => false), "dá para pular o ritual");
  await ctx.close();
  const comPref = {estado: base.estado.concat([{user_id: "uid-e", caminho: "prefs", dados: {ritual: false}, atualizado_em: "2026-11-06T10:00:02.000Z"}])};
  ({ctx, p} = await abre(comPref, "window.__TESTA_RITUAL=true;"));
  await espera(1200);
  ok(!(await p.$("#ritual")), "com o ritual desligado nas Configurações, ele não aparece");
  await ctx.close();

  if (errs.length) falhas.push("erros de JavaScript: " + [...new Set(errs)].join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} aprendizagem ativa: Busca e Bússola, revisão do assunto com 3 questões sorteadas e resumo, 7 dias, 14 dias, Caderno, Caderno de Erros, Fonte, Evolução, Configurações e ritual`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
// Super revisão: plano com grade semanal de questões por caderno (cronograma, página, metas e lançamento das questões).
async function testaSuper(b, html) {
  const falhas = [], errs = [];
  const ok = (cond, msg) => { if (!cond) falhas.push(msg); };
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const hoje = dia(0), ds = (new Date().getDay() + 6) % 7;
  const A = "Direito Administrativo", C = "Contabilidade";
  const sup = {titulo: "Super revisão", inicio: hoje, minPorQuestao: 2, simuladoFinal: dia(24),
    fases: [{de: dia(-7), ate: dia(13), modo: "edital", titulo: "Passar pelo edital", texto: "Na ordem do edital."}, {de: dia(14), ate: dia(20), modo: "fracos", titulo: "Pontos fracos", texto: "Só os fracos."},
      {de: dia(21), ate: dia(25), modo: "reta", titulo: "Reta final", texto: "100 por dia."}, {de: dia(26), ate: dia(26), modo: "vespera", titulo: "Véspera", texto: "Leve."}],
    cadernos: [{materia: A, curto: "Administrativo", banco: 800, meta: 210}, {materia: C, curto: "Contábil", banco: 600, meta: 140}],
    grade: [0, 1, 2, 3, 4, 5, 6].map(() => [[A, 30], [C, 20]]), discursivas: [0, 1, 2, 3, 4, 5, 6].map(i => ["Tema " + i, "Detalhe " + i]),
    rotina: {util: [[50, "rev", "Revisão: Caderno de Erros"], [0, "q", "Questões em blocos"], [60, "disc", "Discursiva"]], sabado: [[60, "rev", "Revisão: Caderno de Erros"], [0, "q", "Questões em blocos"], [90, "disc", "Discursiva longa"]],
      domingo: [[60, "rev", "Revisão"], [240, "sim", "Simulado"]], reta: [[50, "rev", "Caderno de Erros"], [210, "rev", "≈100 questões dos fracos"]], simuladoFinal: [[240, "sim", "Último simulado"]], vespera: [[180, "rev", "Reler o Caderno de Erros"]]}};
  const plano = {versao: 1, concurso: "CGU 2026", cargo: "Auditor", banca: "Cebraspe", formato: "CE", inicio: dia(-3), dataProva: dia(27), horaInicio: "08:00", horas: [5, 5, 5, 5, 5, 5, 5], prontoEm: hoje,
    materias: [{nome: A, horas: 10, assuntos: ["Atos administrativos", "Licitações", "Agentes públicos", "Controle"]}, {nome: C, horas: 8, assuntos: ["Balanço patrimonial", "Estoques", "DRE"]}], super: sup};
  const PS = {uid: "uid-s", usuario: "pessoa.s", senha: "senhass12", nome: ""}, PP = {uid: "uid-q", usuario: "pessoa.q", senha: "senhaqq12", nome: ""};
  const cfg = {usuarios: {"pessoa.s": usuario(PS), "pessoa.q": usuario(PP)}, autorizados: {"pessoa.s": {admin: false}, "pessoa.q": {admin: false}}};
  const comum = Object.assign({}, plano); delete comum.super;
  const banco = {estado: [{user_id: "uid-s", caminho: "plano", dados: plano, atualizado_em: "2026-11-06T10:00:00.000Z"}, {user_id: "uid-q", caminho: "plano", dados: comum, atualizado_em: "2026-11-06T10:00:00.000Z"}]};
  const abre = async P => {
    const r = await paginaNuvem(b, html, cfg, errs);
    await r.ctx.addInitScript(`if(!localStorage.getItem("__sbf_banco"))localStorage.setItem("__sbf_banco", ${JSON.stringify(JSON.stringify(banco))});`);
    await r.p.goto("https://teste.local/#inicio"); await entrar(r.p, P);
    await r.p.waitForSelector("#tbSvg", {timeout: 8000}).catch(() => {});
    return r;
  };
  const vis = (p, r) => p.evaluate(r => { const a = document.querySelector(`#tabs a[data-r="${r}"]`); return !!a && !a.hidden && getComputedStyle(a).display !== "none"; }, r);
  let {ctx, p} = await abre(PS);
  const st = await p.evaluate(() => ({sup: !!CFG.super, sim: SCHED.filter(r => r[4] === "Simulado").length, q: SCHED.filter(r => r[4] === "Questões").length, meta: SCHED.filter(r => r[9] && r[9].q).length, fim: CFG.dataProva}));
  ok(st.sup && st.q === 7 && st.meta >= 7, "o cronograma da pessoa segue a grade da super revisão: " + JSON.stringify(st));
  ok(await vis(p, "super"), "a Super revisão aparece no menu de quem tem a grade");
  await p.evaluate(() => { location.hash = "super"; }); await p.waitForTimeout(500);
  const txt = (await p.textContent("#app").catch(() => "")).replace(/\s+/g, " ");
  ok(/Passar pelo edital/.test(txt) && /dias até a prova/.test(txt), "a página mostra a fase de hoje e a contagem: " + txt.slice(0, 200));
  ok(/Questões de hoje no TEC/.test(txt) && /0\/50 feitas/.test(txt) && (await p.$$("#srHoje [data-mk]")).length === 2, "hoje aparecem os dois cadernos da grade, com a meta de 50: " + (txt.match(/\d+\/\d+ feitas/) || [""])[0]);
  ok(/Rotina de hoje/.test(txt) && /Questões em blocos/.test(txt) && new RegExp("Tema " + ds).test(txt), "rotina e discursiva do dia");
  ok(/Semana por caderno/.test(txt) && /Grade semanal/.test(txt) && /Administrativo/.test(txt), "progresso da semana e grade semanal");
  const mk = await p.getAttribute("#srHoje [data-mk]", "data-mk", {timeout: 3000}).catch(() => null);
  if (!mk) { ok(false, "a página da super revisão não mostrou os cadernos de hoje"); } else {
  await p.fill(`#sr-q-${mk}`, "30"); await p.dispatchEvent(`#sr-q-${mk}`, "change");
  await p.fill(`#sr-a-${mk}`, "24"); await p.dispatchEvent(`#sr-a-${mk}`, "change"); await p.waitForTimeout(300);
  const ext = await p.evaluate(([d, mk]) => { const o = JSON.parse(localStorage.getItem(CFG.id + "-v1@uid-s") || "{}"); return ((((o.ext || {}).dias) || {})[d] || {})[mk]; }, [hoje, mk]);
  ok(ext && ext.q === 30 && ext.a === 24 && ext.f === "TEC", "as questões lançadas vão para o registro do dia: " + JSON.stringify(ext));
  ok(/30\/50 feitas/.test(await p.textContent("#srTot").catch(() => "")) && /80% de acerto/.test(await p.textContent("#srHoje").catch(() => "")), "a meta do dia e o acerto se atualizam");
  ok(/30\/350/.test(await p.textContent("#srProg").catch(() => "")), "a semana por caderno soma o lançamento");
  }
  await p.evaluate(() => { location.hash = "hoje"; }); await p.waitForTimeout(500);
  ok(/\d+ questões/.test(await p.textContent("#app").catch(() => "")), "em Hoje, cada assunto mostra a meta de questões");
  await ctx.close();
  ({ctx, p} = await abre(PP));
  ok(!(await vis(p, "super")), "quem não tem a grade não vê a Super revisão no menu");
  await ctx.close();
  if (errs.length) falhas.push("erros de JavaScript: " + errs.join(" | "));
  console.log(`  ${falhas.length ? "✗" : "✓"} super revisão: cronograma pela grade, página com fase, metas do dia, rotina, discursiva, semana por caderno e menu só para quem tem`);
  falhas.forEach(m => console.log("   " + m));
  return falhas.length;
}
const pegaChave = html => { const m = html.match(/"Questões", "[^"]*", "([A-Z0-9]+)"/) || html.match(/"Questões","[^"]*","([A-Z0-9]+)"/); return m[1]; };

(async () => {
  const html = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
  const b = await chromium.launch();
  let falhas = testaMontagem(html);
  // SO=nuvem roda só os testes do login (mais rápido enquanto se mexe no portão)
  if (process.env.SO === "ativa") { falhas += await testaAtiva(b, html); await b.close(); process.exit(falhas ? 1 : 0); }
  if (process.env.SO === "super") { falhas += await testaSuper(b, html); await b.close(); process.exit(falhas ? 1 : 0); }
  if (process.env.SO === "nuvem") { falhas += await testaNuvem(b, html); falhas += await testaMigracao(b, html); falhas += await testaAutorizados(b, html); falhas += await testaSincronia(b, html); falhas += await testaPlanoPessoal(b, html); falhas += await testaSuper(b, html); falhas += await testaAssistente(b, html); falhas += await testaRefazer(b, html); falhas += await testaRecomeco(b, html); falhas += await testaAtiva(b, html); await b.close(); process.exit(falhas ? 1 : 0); }
  for (const [w, cs] of [[1200, "light"], [390, "dark"]]) {
    const p = await b.newPage({viewport: {width: w, height: 900}, colorScheme: cs});
    const errs = [];
    p.on("pageerror", e => errs.push(e.message));
    p.on("console", m => { if (m.type() === "error" && !/favicon|fonts\.g/.test(m.text())) errs.push("console: " + m.text()); });
    await p.addInitScript(mock);
    await p.route("https://teste.local/**", r => {
      const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.slice(1)) || "index.html";
      if (f === "index.html") return r.fulfill({contentType: "text/html", body: html});
      const fp = path.join(DIST, f);
      if (fs.existsSync(fp)) return r.fulfill({body: fs.readFileSync(fp), contentType: f.endsWith(".json") ? "application/json" : "text/javascript"});
      return r.fulfill({status: 404, body: ""});
    });
    await p.goto("https://teste.local/");
    await p.waitForTimeout(500);
    falhas += await testaInicio(p);
    falhas += await testaHoje(p, w);
    const cfg = await p.evaluate(() => ({sim: (typeof SCHED !== "undefined" ? SCHED : []).filter(r => r[4] === "Simulado").map(r => r[1]),
      lei: (typeof LEI_IDX !== "undefined" ? LEI_IDX : []).map(x => x.id), k: (typeof SCHED !== "undefined" ? SCHED : []).find(r => r[6]), d: (typeof PROVAS !== "undefined" && PROVAS[0]) ? PROVAS[0].n : null}));
    const rotas = ["inicio", "hoje", "cronograma", "revisoes", "caderno", "flashcards", "feynman", "discursivas", "normativos", "lei-revisar", "mapa", "evolucao", "simulados", "materias", "explicacoes"];
    (await p.evaluate(() => (typeof PROVAS !== "undefined" ? PROVAS : []).map(x => x.n))).forEach(n => rotas.push("d-" + n));
    cfg.lei.forEach(id => rotas.push("lei-" + id));
    cfg.sim.slice(0, 1).forEach(d => rotas.push("sim-" + d));
    if (cfg.k) rotas.push("x-" + cfg.k[6]);
    for (const r of rotas) {
      await p.evaluate(h => { location.hash = h; }, r);
      await p.waitForTimeout(250);
      // páginas de lei com títulos já passaram da largura da tela no celular
      if (r.startsWith("lei-")) { const lw = await p.evaluate(() => document.documentElement.scrollWidth); if (lw > w + 1) { console.log(`  ✗ rolagem horizontal em #${r}: ${lw}px`); falhas++; } }
      if (FOTOS) await p.screenshot({path: `testes/fotos/${w}-${r}.png`, fullPage: true});
    }
    // fluxo principal: concluir o primeiro bloco de hoje, responder um item com certeza
    await p.evaluate(() => { location.hash = "hoje"; });
    await p.waitForTimeout(250);
    const ck = await p.$("#blocosHoje .ck, #semana .ck");
    if (ck) { await ck.click(); await p.waitForTimeout(1500); }
    await p.evaluate(() => { location.hash = "flashcards"; });
    await p.waitForTimeout(250);
    const go = await p.$("#go:not([disabled])");
    if (go) {
      await go.click(); await p.waitForTimeout(200);
      const c = await p.$(".fans button"); if (c) { await c.click(); await p.waitForTimeout(150); }
      const cf = await p.$(".conf button"); if (cf) { await cf.click(); await p.waitForTimeout(1200); }
    }
    // bloco que cobre mais de uma prova mostra um marcador para cada uma
    await p.evaluate(() => { location.hash = "cronograma"; });
    await p.waitForTimeout(250);
    const marc = await p.evaluate(() => [...document.querySelectorAll(".item")].map(el => {
      const t = el.querySelector(".t"), r = t && SCHED.find(x => x[4] === "Questões" && x[5] === t.textContent);
      return r && r[8].length ? {tit: r[5], provas: r[8].length, marcadores: el.querySelectorAll(".meta .c-P1, .meta .c-P2, .meta .c-P3").length} : null;
    }).filter(Boolean));
    const ruins = marc.filter(x => x.marcadores !== x.provas);
    console.log(`  ${ruins.length ? "✗" : "✓"} marcadores: ${marc.length} blocos conferidos, ${marc.filter(x => x.provas > 1).length} com mais de uma prova`);
    if (ruins.length) { console.log("   " + ruins.map(x => `${x.tit}: ${x.marcadores} de ${x.provas}`).join("\n   ")); falhas++; }
    // "Por prova" conta cada assunto em todas as provas que ele cobre
    await p.evaluate(() => { location.hash = "evolucao"; });
    await p.waitForTimeout(250);
    const porProva = await p.evaluate(() => CFG.provas.map(x => {
      const esperado = SCHED.filter(r => r[4] === "Questões" && (r[8].length ? r[8].includes(x.id) : r[3].startsWith(x.id))).length;
      const linha = [...document.querySelectorAll(".prow")].find(l => l.querySelector(".chip.c-" + x.id));
      return {id: x.id, esperado, visto: linha ? +linha.querySelector(".v").textContent.split("/")[1] : null};
    }));
    const pp = porProva.filter(x => x.visto !== x.esperado);
    console.log(`  ${pp.length ? "✗" : "✓"} por prova: ${porProva.map(x => `${x.id} ${x.visto}/${x.esperado}`).join(" · ")}`);
    if (pp.length) falhas++;
    falhas += await testaCaderno(p);
    falhas += await testaSimulados(p);
    const docs = await p.evaluate(() => Object.keys(window.__docs || {}));
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    console.log(`${w}px ${cs}: ${rotas.length} telas · documentos salvos: ${docs.join(", ") || "nenhum"} · largura ${sw}px`);
    if (sw > w + 1) { console.log("  ✗ rolagem horizontal"); falhas++; }
    if (errs.length) { console.log("  ✗ erros:\n   " + errs.join("\n   ")); falhas++; } else console.log("  ✓ sem erros");
    await p.close();
  }
  falhas += await testaCadernoLocal(b, html);
  falhas += await testaAvanco(b, html);
  if (/"nuvem":\{"/.test(html)) { falhas += await testaNuvem(b, html); falhas += await testaMigracao(b, html); falhas += await testaAutorizados(b, html); falhas += await testaSincronia(b, html); falhas += await testaPlanoPessoal(b, html); falhas += await testaSuper(b, html); falhas += await testaAssistente(b, html); falhas += await testaRefazer(b, html); falhas += await testaRecomeco(b, html); falhas += await testaAtiva(b, html); }
  else console.log("  · sem bloco nuvem: login não testado");
  await b.close();
  process.exit(falhas ? 1 : 0);
})();
