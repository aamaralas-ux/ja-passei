// Motor da aprendizagem ativa: revisão de 7 dias por questão, revisões de 24 horas e 14 dias por assunto (com sorteio de
// 3 questões), Caderno de Erros, domínio, fila da Fonte e indicadores.
// Uso: node --test testes/aprendizagem.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../src/aprendizagem.js");

// questão incluída (questão e explicação) e concluída num dia
const reg = (id, o = {}) => Object.assign({
  id, disc: "Contabilidade", assunto: "Balanço patrimonial", sub: "", ident: "Q" + id, enunc: "Enunciado " + id,
  correta: "y", acertou: true, criado: "2026-11-01", concl: "2026-11-01", expl: {texto: "explicação " + id}, revs: []}, o);
const porId = (...rs) => Object.fromEntries(rs.map(r => [r.id, r]));
const K = "Contabilidade|Balanço patrimonial";
// gerador previsível para o sorteio
const rngDe = s => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

test("datas: soma dias no calendário, inclusive na virada do mês e do ano", () => {
  assert.equal(A.addDias("2026-11-30", 1), "2026-12-01");
  assert.equal(A.addDias("2026-12-25", 14), "2027-01-08");
});

test("cada questão tem a revisão de 7 dias, contada da conclusão", () => {
  const r = A.revisoes(reg("1", {concl: "2026-11-10"}));
  assert.deepEqual(Object.keys(r), ["d7"]);
  assert.equal(r.d7.venc, "2026-11-17");
  assert.deepEqual(A.revisoes(reg("2", {concl: null})), {}, "sem conclusão não há revisão");
});

test("revisões do assunto: 24 horas e 14 dias contadas do primeiro dia com questão concluída nele", () => {
  const rs = porId(reg("a", {concl: "2026-11-10"}), reg("b", {concl: "2026-11-12"}), reg("c", {concl: null}), reg("d", {assunto: "Estoques", concl: "2026-11-11"}));
  const ts = A.temas(rs, {});
  assert.deepEqual(ts.map(t => t.chave), [K, "Contabilidade|Estoques"]);
  const t = ts[0];
  assert.deepEqual([t.inicio, t.d1.venc, t.d14.venc], ["2026-11-10", "2026-11-11", "2026-11-24"], "a questão incluída depois não muda as datas do assunto");
  assert.deepEqual(t.regs.sort(), ["a", "b"], "só as questões concluídas");
});

test("a data-base do assunto adia as revisões de 24 horas e 14 dias sem mudar o início", () => {
  const rs = porId(reg("a", {concl: "2026-11-13"}), reg("d", {assunto: "Estoques", concl: "2026-11-13"}));
  const est = {[K]: {base: "2026-11-16", revs: [{tipo: "d1", em: "2026-11-17", nota: 1}]}, "Contabilidade|Estoques": {base: "não é data"}};
  const [t, e] = A.temas(rs, est);
  assert.deepEqual([t.inicio, t.d1.venc, t.d14.venc], ["2026-11-13", "2026-11-17", "2026-11-30"]);
  assert.equal(t.d1.feita.em, "2026-11-17", "a revisão feita continua valendo");
  assert.deepEqual([e.d1.venc, e.d14.venc], ["2026-11-14", "2026-11-27"], "data-base inválida é ignorada");
  assert.deepEqual(A.pendentes(rs, "2026-11-16", est).filter(x => x.tema).map(x => x.id), ["Contabilidade|Estoques"], "antes da data-base o assunto não aparece na fila");
  assert.deepEqual(A.registraTema(est[K], "d14", {em: "2026-11-30", nota: 1}).base, "2026-11-16", "registrar a revisão mantém a data-base");
});

test("questão sem assunto não abre revisão de assunto, mas tem a de 7 dias", () => {
  const rs = porId(reg("s", {assunto: "", concl: "2026-11-01"}), reg("a", {concl: "2026-11-01"}));
  assert.deepEqual(A.temas(rs, {}).map(t => t.chave), [K]);
  assert.deepEqual(A.pendentes(rs, "2026-11-09", {}).map(x => x.tipo + ":" + x.id), ["d1:" + K, "d7:a", "d7:s"]);
});

test("pendentes: 7 dias por questão e 24 horas/14 dias por assunto; feita não se repete; atrasada continua", () => {
  const rs = porId(reg("a", {concl: "2026-11-01"}), reg("b", {concl: "2026-11-08"}));
  let est = {};
  let p = A.pendentes(rs, "2026-11-09", est);
  assert.deepEqual(p.map(x => x.tipo + ":" + x.id), ["d1:" + K, "d7:a"], "24 horas do assunto (7 dias de atraso) e 7 dias da questão a");
  assert.equal(p[0].tema, true);
  est = {[K]: A.registraTema(est[K], "d1", {nota: 1, em: "2026-11-09", regs: ["a", "b"]})};
  const deNovo = A.registraTema(est[K], "d1", {nota: 0, em: "2026-11-10"});
  assert.equal(deNovo.revs.length, 1, "a revisão de 24 horas do assunto não se repete");
  p = A.pendentes(rs, "2026-11-16", est);
  assert.deepEqual(p.map(x => [x.tipo, x.id, x.atraso]), [["d7", "a", 8], ["d14", K, 1], ["d7", "b", 1]]);
  const r = A.registraRevisao(rs.a, "d7", {nota: 1, em: "2026-11-16", seg: 40});
  assert.equal(A.registraRevisao(r, "d7", {nota: 0}).revs.length, 1, "a de 7 dias não se repete");
  assert.equal(r.revs[0].seg, 40);
});

test("sorteio: até 3 questões diferentes do assunto; com menos de 3, entram todas", () => {
  const rs = porId(...["1", "2", "3", "4", "5"].map(i => reg(i)), reg("x", {assunto: "Estoques"}), reg("n", {concl: null}));
  const s = A.sorteia(rs, K, 3, rngDe(7));
  assert.equal(s.length, 3);
  assert.equal(new Set(s).size, 3);
  assert.ok(s.every(id => ["1", "2", "3", "4", "5"].includes(id)), "só do assunto e concluídas");
  assert.deepEqual(A.sorteia(rs, K, 3, rngDe(7)), s, "mesma semente, mesmo sorteio");
  assert.ok([1, 2, 3, 4, 5, 6].some(sem => JSON.stringify(A.sorteia(rs, K, 3, rngDe(sem))) !== JSON.stringify(s)), "sorteios diferentes mudam as questões");
  assert.deepEqual(A.sorteia(rs, "Contabilidade|Estoques", 3), ["x"]);
});

test("Feynman: perguntas sobre o assunto; a pergunta 2 é sempre um exemplo prático do dia a dia", () => {
  const t = {disc: "Contabilidade", assunto: "Estoques"};
  const d1 = A.perguntasFeynman(t, "d0"), d14 = A.perguntasFeynman(t, "d14");
  assert.equal(d1.length, 2);
  assert.ok(d1.every(p => p.includes("Estoques")));
  assert.match(d1[1], /exemplo prático do dia a dia/);
  assert.match(d14[1], /exemplo prático do dia a dia/);
  assert.ok(d14.every(p => !d1.includes(p)), "as do reforço de 14 dias são novas");
  assert.ok(!A.perguntasFeynman(Object.assign({}, t, {sub: "ok"}), "d0").some(p => p.includes(" ok")), "o subassunto digitado não entra na pergunta");
});

test("Feynman sem IA: resposta que só repete a pergunta é apontada", () => {
  const p = "Explique com as suas palavras, como se fosse para alguém que nunca estudou Estoques, por que a resposta certa está certa.";
  const tudo = {precisao: true, compreensao: true, clareza: true, propria: true};
  const r = A.avaliaSemIA(p, tudo, "", p);
  assert.equal(r.ok, false);
  assert.ok(r.dicas.some(d => /repete a pergunta/.test(d)));
  assert.equal(A.avaliaSemIA("No PEPS o primeiro estoque que entra é o primeiro que sai, então o custo da venda usa o preço mais antigo, como numa padaria que vende primeiro o pão de ontem.", tudo, "", p).ok, true);
});

test("D+7: entre 15 e 20 questões, vencidas primeiro, completando com as mais difíceis e misturando disciplinas", () => {
  const rs = [];
  for (let i = 0; i < 30; i++) rs.push(reg("r" + i, {concl: i < 8 ? "2026-11-01" : "2026-11-08", disc: i % 2 ? "Contabilidade" : "Direito", assunto: "A" + (i % 3),
    revs: i >= 8 && i < 14 ? [{tipo: "extra", em: "2026-11-21", nota: 0}] : []}));
  const sel = A.selecionaD7(porId(...rs), "2026-11-09");
  assert.ok(sel.length >= 15 && sel.length <= 20, String(sel.length));
  ["r0", "r1", "r2", "r3", "r4", "r5", "r6", "r7"].forEach(id => assert.ok(sel.includes(id), "vencida fora: " + id));
  ["r8", "r9", "r10", "r11", "r12", "r13"].forEach(id => assert.ok(sel.includes(id), "difícil fora: " + id));
  const discs = sel.map(id => rs.find(r => r.id === id).disc);
  assert.ok(discs.slice(0, 4).filter(d => d === discs[0]).length < 4, "quatro seguidas da mesma disciplina");
});

test("D+7: com menos de 15 no histórico, entram todas; sem nenhuma vencida, não há sessão", () => {
  const rs = [reg("a", {concl: "2026-11-01"}), reg("b", {concl: "2026-11-02"}), reg("c", {concl: null})];
  assert.deepEqual(A.selecionaD7(porId(...rs), "2026-11-09").sort(), ["a", "b"]);
  assert.deepEqual(A.selecionaD7(porId(...rs), "2026-11-05"), []);
});

test("situação de domínio: incluir a questão não basta; contam as recuperações seguintes", () => {
  assert.equal(A.situacao(reg("1", {concl: null})), "novo");
  assert.equal(A.situacao(reg("1")), "aprendendo");
  assert.equal(A.situacao(reg("1", {revs: [{tipo: "tema", nota: 1}]})), "aprendendo");
  assert.equal(A.situacao(reg("1", {revs: [{tipo: "tema", nota: 1}, {tipo: "d7", nota: 1}]})), "dominado");
  assert.equal(A.situacao(reg("1", {revs: [{tipo: "tema", nota: 0}, {tipo: "d7", nota: 0}]})), "reforco");
  assert.equal(A.situacao(reg("1", {revs: [{tipo: "tema", nota: 0}, {tipo: "d7", nota: 1}]})), "consolidando");
});

test("Caderno de Erros: revisão 14 dias depois e só resolve com nova recuperação certa", () => {
  let e = A.novoErro(reg("1", {acertou: false}), {}, "2026-11-01");
  assert.equal(e.reg, "1");
  assert.equal(A.vencimentoErro(e), "2026-11-15");
  assert.deepEqual(A.errosPendentes({[e.id]: e}, "2026-11-14"), []);
  assert.equal(A.errosPendentes({[e.id]: e}, "2026-11-15").length, 1);
  e = A.registraErro(e, false, "2026-11-15");
  assert.equal(e.resolvido, null);
  assert.equal(A.vencimentoErro(e), "2026-11-29", "errou de novo: mais 14 dias");
  e = A.registraErro(e, true, "2026-11-29");
  assert.equal(e.resolvido, "2026-11-29");
  assert.deepEqual(A.errosPendentes({[e.id]: e}, "2026-12-30"), []);
});

test("Busca → Fonte: abre quando todo assunto do plano tem questão concluída ou está concluído no cronograma", () => {
  const assuntos = [{disc: "Contabilidade", assunto: "Balanço patrimonial"}, {disc: "Contabilidade", assunto: "Estoques"}, {disc: "Direito", assunto: "Atos"}];
  const regs = porId(reg("1"), reg("2", {assunto: "Estoques", concl: null}));
  let c = A.ciclo(assuntos, regs, new Set());
  assert.deepEqual([c.feitos, c.total, c.completo], [1, 3, false]);
  c = A.ciclo(assuntos, regs, new Set(["Contabilidade|Estoques", "Direito|Atos"]));
  assert.deepEqual([c.feitos, c.completo], [3, true]);
});

test("fila da Fonte na ordem pedida: atrasadas, baixo acerto, agendadas para hoje, 14 dias e Caderno de Erros", () => {
  const hoje = "2026-11-15";
  const atrasada = reg("at", {assunto: "A1", concl: "2026-11-01"});                                      // 7 dias venceu em 08/11
  const baixa = reg("bx", {assunto: "A2", concl: "2026-11-14", revs: [{tipo: "tema", nota: 0}, {tipo: "extra", nota: 0}]});
  const sete = reg("s7", {assunto: "A3", concl: "2026-11-08"});                                          // 7 dias vence hoje
  const quatorze = reg("q14", {assunto: "A4", concl: "2026-11-01", revs: [{tipo: "d7", nota: 1}]});      // 14 dias do assunto vence hoje
  const est = {"Contabilidade|A1": {revs: [{tipo: "d1"}]}, "Contabilidade|A2": {revs: [{tipo: "d1"}]}, "Contabilidade|A3": {revs: [{tipo: "d1"}]}, "Contabilidade|A4": {revs: [{tipo: "d1"}]}};
  const e = A.novoErro(reg("x", {acertou: false}), {}, "2026-11-01");
  const f = A.filaFonte(porId(atrasada, baixa, sete, quatorze), {[e.id]: e}, hoje, est);
  assert.deepEqual(f.map(x => x.prioridade + ":" + x.tipo + ":" + x.id),
    ["1:d7:at", "2:reforco:bx", "3:d7:s7", "4:d14:Contabilidade|A1", "4:d14:Contabilidade|A4", "5:erro:" + e.id]);
});

test("indicadores: totais, primeira tentativa contra revisões, período e pendentes com os assuntos", () => {
  const rs = porId(
    reg("1", {acertou: true, revs: [{tipo: "tema", nota: 1, em: "2026-11-02"}]}),
    reg("2", {dif: "dificil", acertou: false, revs: [{tipo: "tema", nota: 1, em: "2026-11-02"}, {tipo: "d7", nota: 1, em: "2026-11-08"}]}),
    reg("3", {acertou: false, concl: null}));
  const i = A.indicadores(rs, {}, {hoje: "2026-11-10", temas: {}});
  assert.equal(i.estudadas, 2);
  assert.equal(i.revisadas, 2);
  assert.equal(i.primeira.pct, 50);
  assert.equal(i.revisoes.pct, 100);
  assert.equal(i.acerto, 80);
  assert.equal(i.erro, 20);
  assert.equal(i.porDif.dificil.pct, 67, "questões antigas com dificuldade continuam contando");
  assert.equal(i.pendentes, 2, "24 horas do assunto e 7 dias da questão 1");
  assert.equal(A.indicadores(rs, {}, {hoje: "2026-11-10", de: "2026-11-05"}).acerto, 100, "no período só entra o D+7 de 08/11");
});

// Normativos: citações de lei nas questões (enunciado, resposta correta e explicação)
const rot = cs => cs.map(c => c.rotulo + (c.artigos.length ? " [" + c.artigos.join(",") + "]" : "")).sort((a, b) => a.localeCompare(b, "pt"));
test("citações: lei, lei complementar, decreto, decreto-lei, emenda, constituição e artigos ligados à norma", () => {
  assert.deepEqual(rot(A.citacoes("Conforme o art. 37 da Constituição Federal e a Lei nº 8.112/1990, o servidor...")),
    ["Constituição Federal [37]", "Lei nº 8.112/1990"]);
  assert.deepEqual(rot(A.citacoes("A LC 101/2000, art. 1º, § 1º, trata da responsabilidade. Veja o Decreto Distrital nº 32.598/2010.")),
    ["Decreto nº 32.598/2010", "Lei Complementar nº 101/2000 [1]"]);
  assert.deepEqual(rot(A.citacoes("O Decreto-Lei nº 2.848/1940 e a EC 132/2023 mudaram o sistema; ver também a MP 1.202/2023.")),
    ["Decreto-Lei nº 2.848/1940", "Emenda Constitucional nº 132/2023", "Medida Provisória nº 1.202/2023"]);
  assert.deepEqual(rot(A.citacoes("arts. 114 a 116 da LODF; artigo 5º, LXIX, CF/88; art. 150 do CTN")),
    ["Código Tributário Nacional [150]", "Constituição Federal [5]", "Lei Orgânica do Distrito Federal [114,116]"]);
  assert.deepEqual(rot(A.citacoes("O art. 3º trata do tema, sem dizer a norma.")), ["Artigo sem norma indicada [3]"]);
  assert.deepEqual(A.citacoes("Questão sobre balanço patrimonial, sem lei nenhuma. Valor de R$ 1.500,00 em 2024."), []);
});

test("citações: a mesma lei com e sem o ano vira uma só, e as das várias questões se juntam", () => {
  const rs = {a: {id: "a", concl: "2026-11-01", enunc: "Segundo a Lei 8.112, art. 5º...", correta: "", expl: {texto: "Lei nº 8.112/1990, art. 20"}},
    b: {id: "b", concl: "2026-11-02", enunc: "A Lei n. 8.112/90 diz", correta: "", expl: {texto: ""}}, c: {id: "c", concl: null, enunc: "Lei 9.999/2020"}};
  const n = A.normasDasQuestoes(rs);
  assert.equal(n.length, 1, JSON.stringify(n.map(x => x.rotulo)));
  assert.equal(n[0].rotulo, "Lei nº 8.112/1990");
  assert.deepEqual(n[0].artigos, ["5", "20"]);
  assert.deepEqual(n[0].regs.sort(), ["a", "b"]);
});

test("reforço sugerido: os assuntos da disciplina com menor acerto, os mais fracos primeiro", () => {
  const rs = porId(
    reg("1", {disc: "Contabilidade", assunto: "Estoques", acertou: false, revs: [{tipo: "d7", nota: 0}]}),
    reg("2", {disc: "Contabilidade", assunto: "Balanço patrimonial", acertou: true, revs: [{tipo: "d7", nota: 0}]}),
    reg("3", {disc: "Direito", assunto: "Atos", acertou: true, revs: [{tipo: "d7", nota: 1}]}));
  const plano = [{disc: "Contabilidade", assunto: "Balanço patrimonial"}, {disc: "Contabilidade", assunto: "Estoques"}, {disc: "Contabilidade", assunto: "Ativo"}, {disc: "Direito", assunto: "Atos"}];
  const s = A.reforcoSugerido(rs, plano);
  assert.equal(s.disc, "Contabilidade");
  assert.equal(s.pct, 25);
  assert.deepEqual(s.assuntos.map(a => a.assunto + ":" + a.pct), ["Estoques:0", "Balanço patrimonial:50", "Ativo:null"]);
  assert.equal(A.reforcoSugerido({}, plano), null, "sem questões, não há reforço");
});
