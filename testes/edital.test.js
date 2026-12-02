// Leitura do edital sem IA: acha o cargo, separa conhecimentos básicos e específicos e lista matérias e assuntos.
// Uso: node --test testes/edital.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const {leEdital, normaliza} = require("../src/edital.js");
const texto = n => fs.readFileSync(path.join(__dirname, "editais", n + ".txt"), "utf8");
const resumo = r => r.materias.map(m => `${m.grupo}|${m.nome}|${m.assuntos.length}`);

test("normaliza tira acento, maiúscula, travessão e espaços repetidos", () => {
  assert.equal(normaliza("  Analista  Judiciário – Área\nAdministrativa "), "analista judiciario - area administrativa");
});

test("Cebraspe: acha o cargo no anexo, mesmo com o nome quebrado em duas linhas", () => {
  const r = leEdital(texto("cebraspe"), "auditor fiscal da receita estadual");
  assert.equal(r.ok, true);
  assert.match(r.cargo, /AUDITOR FISCAL DA RECEITA ESTADUAL/);
  assert.deepEqual(resumo(r), [
    "basicos|Língua Portuguesa|4",
    "basicos|Noções de Direito Constitucional|3",
    "especificos|Contabilidade Geral|4",
    "especificos|Direito Tributário|4"]);
  const lp = r.materias[0].assuntos;
  assert.equal(lp[0], "Compreensão e interpretação de textos de gêneros variados");
  assert.equal(lp[3], "Domínio dos mecanismos de coesão textual. 4.1 Emprego de elementos de referenciação");
  assert.equal(r.materias[3].assuntos[2], "Obrigação tributária; fato gerador");
  assert.ok(!r.materias.some(m => /Engenharia de Software/i.test(m.nome)), "não traz matéria de outro cargo");
});

test("FGV: matéria em linha própria, assuntos separados por ponto, cargo digitado com hífen comum", () => {
  const r = leEdital(texto("fgv"), "Analista Judiciario - Area Administrativa");
  assert.equal(r.ok, true);
  assert.deepEqual(resumo(r), [
    "basicos|Língua Portuguesa|4",
    "basicos|Raciocínio Lógico|2",
    "especificos|Direito Administrativo|3",
    "especificos|Administração Pública|3"]);
  assert.equal(r.materias[0].assuntos[2], "Ortografia e acentuação gráfica");
  assert.equal(r.materias[2].assuntos[2], "Licitações e contratos (Lei nº 14.133/2021)");
});

test("FCC: conhecimentos gerais dentro do cargo e assuntos com ponto e vírgula", () => {
  const r = leEdital(texto("fcc"), "Oficial de Defensoria Pública");
  assert.equal(r.ok, true);
  assert.deepEqual(resumo(r), [
    "basicos|Língua Portuguesa|4",
    "basicos|Raciocínio Lógico-Matemático|3",
    "especificos|Direito Constitucional|3",
    "especificos|Direito Civil|3"]);
  assert.equal(r.materias[2].assuntos[2], "Da organização do Estado");
});

test("cargo que não está no edital devolve os cargos encontrados", () => {
  const r = leEdital(texto("fcc"), "Defensor Público");
  assert.equal(r.ok, false);
  assert.deepEqual(r.cargos, ["OFICIAL DE DEFENSORIA PÚBLICA", "AGENTE DE DEFENSORIA PÚBLICA"]);
  const c = leEdital(texto("cebraspe"), "Fiscal de Rendas");
  assert.equal(c.ok, false);
  assert.ok(c.cargos.includes("AUDITOR FISCAL DA RECEITA ESTADUAL") && c.cargos.includes("ANALISTA DE SISTEMAS"), c.cargos.join(" | "));
});

test("texto vazio ou sem conteúdo programático não quebra", () => {
  assert.deepEqual(leEdital("", "Qualquer"), {ok: false, cargo: null, materias: [], cargos: []});
  const r = leEdital("Um texto qualquer sem edital.", "Qualquer");
  assert.equal(r.ok, false);
});

test("conteúdo colado sem cargo: lê as matérias do texto inteiro", () => {
  const r = leEdital("DIREITO PENAL: 1 Princípios. 2 Crimes contra a pessoa.\nDIREITO PROCESSUAL PENAL: 1 Inquérito policial.", "");
  assert.equal(r.ok, true);
  assert.deepEqual(resumo(r), ["especificos|Direito Penal|2", "especificos|Direito Processual Penal|1"]);
});

// Edital com cabeçalho e rodapé em todas as páginas, como os da Cebraspe lidos do PDF (páginas separadas por \f)
test("cabeçalho e número de página não viram matéria nem entram nos assuntos", () => {
  const r = leEdital(texto("paginas"), "Contabilidade");
  assert.equal(r.ok, true);
  assert.equal(r.cargo, "Analista de Teste - Área: Contabilidade");
  assert.ok(!r.materias.some(m => /p[áa]gina|realiza/i.test(m.nome)), r.materias.map(m => m.nome).join(" | "));
  const tudo = r.materias.flatMap(m => m.assuntos).join(" ");
  assert.doesNotMatch(tudo, /Página|EDITAL|Realização|ÓRGÃO/);
  const pub = r.materias.find(m => m.nome === "Contabilidade Pública");
  assert.equal(pub.assuntos[1], "Variações patrimoniais. 2.1 Qualitativas. 2.2 Quantitativas. 2.2.1 Receita e despesa sob o enfoque patrimonial. 2.3 Resultado patrimonial");
});

test("linha que começa com subtópico (4.2, 6.2) continua a matéria e nenhum assunto se perde", () => {
  const r = leEdital(texto("paginas"), "Contabilidade");
  const cg = r.materias.find(m => m.nome === "Contabilidade Geral");
  assert.equal(cg.assuntos.length, 7, cg.assuntos.join(" | "));
  assert.equal(cg.assuntos[2], "Estrutura conceitual para elaboração de relatório contábil-financeiro", "hífen no fim da linha fica");
  assert.equal(cg.assuntos[3], "Estoques. 4.1 Conceito e classificação. 4.2 Critérios de avaliação de estoques");
  assert.equal(cg.assuntos[6], "Patrimônio líquido");
  assert.equal(r.materias.find(m => m.nome === "Contabilidade Pública").assuntos.length, 3);
});

test("matéria com número de lei ou com 'para' no nome é matéria própria", () => {
  const r = leEdital(texto("paginas"), "Contabilidade");
  assert.deepEqual(resumo(r), [
    "basicos|Língua Portuguesa|3",
    "basicos|Lei Orgânica do Município e Lei Complementar Municipal nº 12/2015|2",
    "basicos|Conhecimentos Acerca do Município e da Política para Idosos|2",
    "especificos|Contabilidade Geral|7",
    "especificos|Contabilidade Pública|3"]);
  assert.equal(r.materias[0].assuntos[2], "Coesão textual. 3.1 Emprego de elementos de referenciação. 3.2 Emprego de conectores");
});

test("conteúdo colado: linha de número de página no meio do texto é ignorada", () => {
  const r = leEdital("DIREITO PENAL: 1 Princípios. 2 Crimes\nPágina 3 de 9\ncontra a pessoa.", "");
  assert.deepEqual(r.materias[0].assuntos, ["Princípios", "Crimes contra a pessoa"]);
});
