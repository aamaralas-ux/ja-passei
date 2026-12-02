// Montagem do cronograma de cada pessoa a partir das respostas do primeiro acesso.
// Uso: node --test testes/cronograma-pessoal.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const {monta} = require("../src/cronograma-pessoal.js");

const lista = (n, pre) => [...Array(n)].map((_, i) => `${pre} ${i + 1}`);
const PLANO = {
  concurso: "TJ-XX 2027", inicio: "2026-11-11", horaInicio: "19:00",
  horas: [2, 2, 2, 2, 0, 0, 4], // segunda a domingo; sexta e sábado de folga
  materias: [
    {nome: "Língua Portuguesa", horas: 12, assuntos: lista(6, "Português")},
    {nome: "Direito Constitucional", horas: 20, assuntos: lista(8, "Constitucional")},
    {nome: "Direito Civil", horas: 10, assuntos: lista(5, "Civil")},
  ],
};
const DIA = d => (new Date(d + "T12:00").getDay() + 6) % 7; // 0 = segunda
const min = h => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const questoes = ls => ls.filter(r => r[4] === "Questões");

test("todos os assuntos entram uma vez, com título e chave no formato do site", () => {
  const {linhas} = monta(PLANO);
  const q = questoes(linhas);
  assert.equal(q.length, 19);
  assert.equal(new Set(q.map(r => r[6])).size, 19);
  q.forEach(r => assert.match(r[5], /^(.+?) (\d\d) – (.*)$/));
  assert.deepEqual(q.find(r => r[5].startsWith("Direito Civil 05")).slice(3, 5), ["P1 TJ-XX 2027", "Questões"]);
  // o site tira os números do fim da chave para saber a matéria: cada matéria precisa de um prefixo só dela
  const pref = {};
  q.forEach(r => { const m = r[5].match(/^(.+?) \d\d – /)[1]; (pref[m] = pref[m] || new Set()).add(r[6].replace(/\d+$/, "")); });
  assert.ok(Object.values(pref).every(s => s.size === 1));
  assert.equal(new Set(Object.values(pref).map(s => [...s][0])).size, 3, "Direito Civil e Direito Constitucional com siglas diferentes");
});

test("nada em dia de folga nem antes do início, e o horário começa na hora escolhida", () => {
  const {linhas} = monta(PLANO);
  assert.ok(linhas.every(r => r[1] >= PLANO.inicio));
  assert.ok(linhas.every(r => PLANO.horas[DIA(r[1])] > 0), "bloco em dia de folga");
  const porDia = {};
  linhas.forEach(r => (porDia[r[1]] = porDia[r[1]] || []).push(r[2]));
  Object.values(porDia).forEach(hs => {
    hs.sort();
    assert.equal(hs[0].split("–")[0], "19:00");
    hs.forEach(h => { const [a, b] = h.split("–"); assert.equal((min(b) - min(a)) % 50, 0); });
  });
});

// tempo da matéria: os blocos do assunto e os de exercícios do mesmo assunto, quando ele não cabe num dia só
const tempoDe = (linhas, nome) => linhas.filter(r => (r[4] === "Questões" && r[5].startsWith(nome + " ")) || r[5].startsWith("Exercícios – " + nome + ":"))
  .reduce((s, r) => { const [a, b] = r[2].split("–"); return s + min(b) - min(a); }, 0);

test("cada matéria fica perto do tempo pedido, com no máximo um bloco por assunto de diferença", () => {
  for (const fator of [1, 4]) {
    const p = Object.assign({}, PLANO, {materias: PLANO.materias.map(m => Object.assign({}, m, {horas: m.horas * fator}))});
    const {linhas} = monta(p);
    p.materias.forEach(m => {
      const usado = tempoDe(linhas, m.nome);
      assert.ok(Math.abs(usado - m.horas * 60) <= 50 * m.assuntos.length, `${m.nome} (x${fator}): ${usado} min de ${m.horas * 60}`);
    });
  }
});

test("assunto maior que o dia continua em blocos de exercícios nos dias seguintes, sem repetir a chave", () => {
  const p = Object.assign({}, PLANO, {materias: [{nome: "Direito Penal", horas: 10, assuntos: ["Teoria do crime", "Penas"]}]});
  const {linhas} = monta(p);
  const ex = linhas.filter(r => r[5].startsWith("Exercícios – Direito Penal:"));
  assert.ok(ex.length >= 2, "faltam blocos de exercícios");
  assert.ok(ex.every(r => r[4] === "Revisão" && r[6] === null));
  assert.equal(questoes(linhas).length, 2);
});

test("revisão semanal no dia com mais horas e simulado a cada 4 semanas depois de um quarto do conteúdo", () => {
  const p = Object.assign({}, PLANO, {materias: PLANO.materias.map(m => Object.assign({}, m, {horas: m.horas * 4}))});
  const {linhas} = monta(p);
  const rev = linhas.filter(r => /^Revisão semanal/.test(r[5]));
  assert.ok(rev.length >= 4 && rev.every(r => DIA(r[1]) === 6), "revisões no domingo, o dia com mais horas");
  const sim = linhas.filter(r => r[4] === "Simulado");
  assert.ok(sim.length >= 1 && sim.every(r => DIA(r[1]) === 6 && r[3] === "P1 TJ-XX 2027"));
  const total = questoes(linhas).length, antes = questoes(linhas).filter(r => r[1] < sim[0][1]).length;
  assert.ok(antes >= total / 4, `simulado cedo demais: ${antes} de ${total}`);
});

test("termina com a linha de fim da primeira passada e a mesma resposta gera o mesmo cronograma", () => {
  const a = monta(PLANO), b = monta(JSON.parse(JSON.stringify(PLANO)));
  assert.deepEqual(a, b);
  const ult = a.linhas[a.linhas.length - 1];
  assert.match(ult[5], /^Fim da primeira passada/);
  assert.equal(a.fim, ult[1]);
  assert.equal(new Set(a.linhas.map(r => r[0])).size, a.linhas.length, "ids únicos");
});

test("matéria com mais de 99 assuntos vira partes, sem estourar os dois dígitos", () => {
  const p = Object.assign({}, PLANO, {materias: [{nome: "Legislação Específica", horas: 200, assuntos: lista(120, "Artigo")}]});
  const q = questoes(monta(p).linhas);
  assert.equal(q.length, 120);
  assert.ok(q.every(r => /^(.+?) (\d\d) – (.*)$/.test(r[5])));
  assert.ok(q.some(r => r[5].startsWith("Legislação Específica (parte 2) ")));
});

test("uma hora só no domingo ainda termina", () => {
  const p = Object.assign({}, PLANO, {horas: [0, 0, 0, 0, 0, 0, 1], materias: [{nome: "Português", horas: 3, assuntos: lista(3, "Tema")}]});
  const r = monta(p);
  assert.equal(questoes(r.linhas).length, 3);
  assert.ok(r.linhas.every(l => DIA(l[1]) === 6));
});

test("começo tarde não passa da meia-noite", () => {
  const p = Object.assign({}, PLANO, {horaInicio: "22:30", horas: [4, 4, 4, 4, 4, 4, 4]});
  monta(p).linhas.forEach(r => { const [a, b] = r[2].split("–"); assert.ok(min(a) < min(b), r[2]); });
});

test("sem nenhuma hora na semana avisa em vez de travar", () => {
  assert.throws(() => monta(Object.assign({}, PLANO, {horas: [0, 0, 0, 0, 0, 0, 0]})), /horas/);
});

// Subtópicos do edital (3.1, 3.2…): cada um é uma parte do estudo, espalhada pelos dias
const dur = r => { const [a, b] = r[2].split("–"); return min(b) - min(a); };
const SUB = Object.assign({}, PLANO, {horas: [2, 2, 2, 2, 2, 2, 2], materias: [{nome: "Contabilidade Geral", horas: 12, assuntos: [
  "Lei Federal nº 6.404/1976",
  "Demonstrações contábeis. 3.1 Fluxos de caixa. 3.2 Balanço patrimonial. 3.3 Resultado do exercício. 3.4 Valor adicionado. 3.5 Mutações do patrimônio líquido. 3.6 Lucros acumulados",
  "Estoques"]}]});

test("tópico com subtópicos vira várias linhas, uma parte de cada vez, em dias diferentes", () => {
  const q = questoes(monta(SUB).linhas);
  const dem = q.filter(r => / – Demonstrações contábeis: /.test(r[5]));
  assert.ok(dem.length >= 2, q.map(r => r[5]).join("\n"));
  ["3.1 Fluxos de caixa", "3.2 Balanço patrimonial", "3.3 Resultado do exercício", "3.4 Valor adicionado", "3.5 Mutações do patrimônio líquido", "3.6 Lucros acumulados"]
    .forEach(s => assert.equal(dem.filter(r => r[5].includes(s)).length, 1, s));
  assert.ok(new Set(dem.map(r => r[1])).size >= 2, "os subtópicos ficaram todos no mesmo dia");
  assert.ok(dem.map(r => r[1]).every((d, i, a) => !i || a[i - 1] <= d), "subtópicos fora de ordem");
  assert.equal(new Set(q.map(r => r[6])).size, q.length, "cada parte tem a sua chave");
  q.forEach(r => assert.match(r[5], /^Contabilidade Geral \d\d – /));
});

test("o tempo segue o tamanho: tópico com 6 subtópicos ganha bem mais tempo que um sem nenhum", () => {
  const {linhas} = monta(SUB);
  const tempo = re => linhas.filter(r => re.test(r[5])).reduce((s, r) => s + dur(r), 0);
  const lei = tempo(/6\.404/), dem = tempo(/Demonstrações contábeis/);
  assert.ok(dem >= 4 * lei, `demonstrações ${dem} min, lei ${lei} min`);
  assert.ok(Math.abs(tempoDe(linhas, "Contabilidade Geral") - 12 * 60) <= 3 * 50);
});

test("subtópicos pequenos dividem o mesmo bloco, sem passar do tempo da matéria", () => {
  const p = Object.assign({}, SUB, {materias: [{nome: "Lei Maria da Penha", horas: 2, assuntos: [
    "Lei Federal nº 11.340/2006. 1.1 Disposições preliminares; formas de violência. 1.2 Assistência à mulher. 1.3 Atendimento policial. 1.4 Medidas protetivas. 1.5 Ministério Público. 1.6 Equipe multidisciplinar. 1.7 Disposições finais"]}]});
  const {linhas} = monta(p), q = questoes(linhas);
  assert.equal(q.length, 2, q.map(r => r[5]).join("\n"));
  assert.match(q[0][5], /^Lei Maria da Penha 01 – Lei Federal nº 11\.340\/2006: 1\.1 Disposições preliminares; formas de violência · 1\.2 Assistência à mulher · /);
  assert.ok(q[1][5].includes("1.7 Disposições finais"));
  assert.ok(tempoDe(linhas, "Lei Maria da Penha") <= 2 * 60 + 50);
});

test("subtópico de terceiro nível e número de lei não são separados", () => {
  const p = Object.assign({}, SUB, {materias: [{nome: "Contabilidade Pública", horas: 6, assuntos: [
    "Variações patrimoniais. 2.1 Qualitativas. 2.2 Quantitativas. 2.2.1 Receita e despesa sob o enfoque patrimonial. 2.3 Resultado patrimonial",
    "Lei Distrital nº 7.462/2024: políticas de proteção. Valor de R$ 2.182,99 no exemplo"]}]});
  const q = questoes(monta(p).linhas);
  const ts = q.map(r => r[5]);
  assert.ok(ts.some(t => t.includes("2.2 Quantitativas. 2.2.1 Receita e despesa sob o enfoque patrimonial")), ts.join("\n"));
  assert.ok(!ts.some(t => / · 2\.2\.1|: 2\.2\.1/.test(t)));
  assert.equal(ts.filter(t => t.includes("7.462/2024")).length, 1);
  assert.ok(ts.find(t => t.includes("7.462/2024")).endsWith("Lei Distrital nº 7.462/2024: políticas de proteção. Valor de R$ 2.182,99 no exemplo"));
});

test("título comprido do tópico é encurtado nas linhas dos subtópicos", () => {
  const p = Object.assign({}, SUB, {materias: [{nome: "Contabilidade Geral", horas: 6, assuntos: [
    "Elaboração de demonstrações contábeis pela legislação societária e pelos pronunciamentos técnicos do Comitê de Pronunciamentos Contábeis (CPC). 3.1 Demonstração dos fluxos de caixa. 3.2 Balanço patrimonial"]}]});
  const q = questoes(monta(p).linhas);
  assert.ok(q.length >= 2);
  q.forEach(r => { const cab = r[5].split(" – ")[1].split(": ")[0]; assert.ok(cab.length <= 61, cab); assert.match(cab, /…$/); });
});

test("pré-edital: os conhecimentos básicos andam na frente; pós-edital segue o tempo de cada matéria", () => {
  const p = Object.assign({}, PLANO, {materias: [
    {nome: "Direito Constitucional", grupo: "especificos", horas: 10, assuntos: lista(5, "Constitucional")},
    {nome: "Língua Portuguesa", grupo: "basicos", horas: 10, assuntos: lista(5, "Português")}]});
  const fimDe = (linhas, nome) => questoes(linhas).filter(r => r[5].startsWith(nome)).map(r => r[1]).sort().pop();
  const pos = monta(Object.assign({}, p, {edital: "pos"})).linhas, pre = monta(Object.assign({}, p, {edital: "pre"})).linhas;
  assert.ok(fimDe(pre, "Língua Portuguesa") < fimDe(pre, "Direito Constitucional"), "em pré-edital, os básicos terminam antes");
  assert.ok(fimDe(pre, "Língua Portuguesa") < fimDe(pos, "Língua Portuguesa"), "e terminam antes do que em pós-edital");
  assert.equal(questoes(pre).length, questoes(pos).length, "nenhum assunto some");
});

// ---------- super revisão: grade semanal de questões por caderno ----------
const {rotinaDoDia} = require("../src/cronograma-pessoal.js");
const P = "Língua Portuguesa", C = "Direito Constitucional", V = "Direito Civil";
const SUPER = {
  inicio: "2026-11-16", minPorQuestao: 2, simuladoFinal: "2026-12-08",
  fases: [{de: "2026-11-09", ate: "2026-11-29", modo: "edital", titulo: "Passar pelo edital", texto: ""},
    {de: "2026-11-30", ate: "2026-12-06", modo: "fracos", titulo: "Pontos fracos", texto: ""},
    {de: "2026-12-07", ate: "2026-12-11", modo: "reta", titulo: "Reta final", texto: ""},
    {de: "2026-12-12", ate: "2026-12-12", modo: "vespera", titulo: "Véspera", texto: ""}],
  cadernos: [{materia: P, curto: "Português", banco: 500, meta: 60}, {materia: C, curto: "Constitucional", banco: 900, meta: 90}, {materia: V, curto: "Civil", banco: 300, meta: 30}],
  grade: [[[P, 30], [C, 40]], [[C, 50], [V, 30]], [[P, 30]], [[C, 40]], [[V, 20], [P, 20]], [[C, 60], [P, 20], [V, 20]], []],
  discursivas: [["Tema A", "a"], ["Tema B", "b"], ["Tema C", "c"], ["Tema D", "d"], ["Tema E", "e"], ["Tema F", "f"], ["Tema G", "g"]],
  rotina: {util: [[50, "rev", "Caderno de Erros"], [0, "q", "Questões"], [60, "disc", "Discursiva"]], sabado: [[60, "rev", "Caderno de Erros"], [0, "q", "Questões"], [90, "disc", "Discursiva longa"]],
    domingo: [[60, "rev", "Caderno de Erros"], [240, "sim", "Simulado"], [90, "rev", "Correção do simulado"]], reta: [[50, "rev", "Caderno de Erros"], [210, "rev", "≈100 questões dos assuntos fracos"]],
    simuladoFinal: [[240, "sim", "Último simulado"]], vespera: [[180, "rev", "Reler o Caderno de Erros"]]},
};
const PS = Object.assign({}, PLANO, {dataProva: "2026-12-13", horaInicio: "08:00", super: SUPER});

test("super revisão: os mesmos assuntos (id, chave e título) do cronograma comum, só nos dias da grade", () => {
  const comum = questoes(monta(PLANO).linhas), r = monta(PS), q = questoes(r.linhas);
  assert.equal(r.super, true);
  const ch = l => [l[0], l[6], l[5]].join("|");
  assert.deepEqual(q.map(ch).sort(), comum.map(ch).sort(), "nenhum assunto some nem muda de id");
  q.forEach(l => {
    const mat = l[5].replace(/ \d\d – .*$/, "");
    assert.ok(SUPER.grade[DIA(l[1])].some(([m]) => m === mat), `${mat} só entra nos dias em que a grade tem a matéria (${l[1]})`);
    assert.ok(l[1] >= "2026-11-16" && l[1] <= "2026-11-29", "a passada pelo edital termina no fim da fase");
    assert.ok(l[9] && l[9].q > 0, "cada assunto leva a meta de questões");
  });
  ["Língua Portuguesa", "Direito Constitucional", "Direito Civil"].forEach(m => {
    const ns = q.filter(l => l[5].startsWith(m + " ")).sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0).map(l => +l[5].match(/ (\d\d) – /)[1]);
    assert.deepEqual(ns, [...ns].sort((a, b) => a - b), `${m}: assuntos na ordem do edital`);
  });
  assert.equal(r.fim, "2026-12-13", "o fim é a data da prova");
});

test("super revisão: metas do dia somam a grade; domingo é simulado; fases seguintes sem assunto novo", () => {
  const {linhas} = monta(PS);
  const dia = d => linhas.filter(l => l[1] === d);
  const soma = d => dia(d).reduce((s, l) => s + ((l[9] && l[9].q) || 0), 0);
  assert.equal(soma("2026-11-16"), 70, "segunda: 30 + 40");
  assert.equal(soma("2026-11-21"), 100, "sábado: 60 + 20 + 20");
  assert.deepEqual(dia("2026-11-22").map(l => l[4]), ["Revisão", "Simulado", "Revisão"], "domingo: caderno de erros, simulado e correção");
  assert.ok(dia("2026-11-30").every(l => l[4] !== "Questões") && soma("2026-11-30") === 70, "pontos fracos: mesma grade, sem assunto novo");
  assert.match(dia("2026-11-30")[1][5], /^Pontos fracos – Português: 30 questões/);
  assert.deepEqual(dia("2026-12-08").map(l => l[4]), ["Simulado"], "último simulado no dia marcado");
  assert.equal(dia("2026-12-12").length, 1, "véspera leve");
  assert.equal(dia("2026-12-13").length, 0, "nada no dia da prova");
  const seg = dia("2026-11-16");
  assert.equal(seg[0][2], "08:00–08:50");
  assert.equal(seg[seg.length - 1][2], "11:10–12:10", "50 min + 70 questões × 2 min + 60 min de discursiva");
  assert.match(seg[seg.length - 1][5], /^Discursiva – Tema A: a$/);
  for (let i = 1; i < seg.length; i++) assert.equal(seg[i][2].slice(0, 5), seg[i - 1][2].slice(-5), "blocos em sequência");
  assert.equal(new Set(linhas.map(l => l[0])).size, linhas.length, "ids únicos");
});

test("super revisão: rotina do dia e volta ao cronograma comum quando a grade não cobre o plano", () => {
  assert.deepEqual(rotinaDoDia(SUPER, "2026-11-17").map(x => x.min), [50, 160, 60], "terça: 80 questões × 2 min");
  assert.deepEqual(rotinaDoDia(SUPER, "2026-11-01"), [], "fora das fases não há rotina");
  const semCivil = Object.assign({}, SUPER, {grade: SUPER.grade.map(g => g.filter(([m]) => m !== V))});
  const r = monta(Object.assign({}, PS, {super: semCivil}));
  assert.ok(!r.super, "matéria fora da grade: cronograma comum");
  assert.equal(questoes(r.linhas).length, 19);
});

// ---------- calendário explícito (plano importado de planilha) ----------
const CAL = Object.assign({}, PLANO, {horaInicio: "08:00", dataProva: null, calendario: [
  {d: "2026-11-26", itens: [{t: "q", m: "Língua Portuguesa", min: 90, temas: [[0, 20], [1, 10]]}, {t: "q", m: "Direito Civil", min: 60, temas: [[0, 15]]}, {t: "rev", min: 30, texto: "Caderno de erros (30 min)"}]},
  {d: "2026-11-27", itens: [{t: "q", m: "Língua Portuguesa", min: 60, temas: [[1, 14]]}, {t: "red", min: 90, texto: "ESCREVER (1h30) – Tema"}]},
  {d: "2026-11-29", itens: [{t: "sim", min: 240, texto: "Simulado completo"}, {t: "ref", m: "Direito Civil", min: 60, q: 12, texto: "Foco: Civil 1"}]},
]});

test("calendário explícito: cada dia como veio, assuntos com chave uma vez e o resto como exercícios", () => {
  const r = monta(CAL), L = r.linhas, dia = d => L.filter(l => l[1] === d);
  assert.equal(r.calendario, true);
  assert.deepEqual(dia("2026-11-26").map(l => [l[2], l[4], l[6]]), [["08:00–09:00", "Questões", questoes(monta(PLANO).linhas).find(l => /Português 1$/.test(l[5]))[6]], ["09:00–09:30", "Questões", dia("2026-11-26")[1][6]], ["09:30–10:30", "Questões", dia("2026-11-26")[2][6]], ["10:30–11:00", "Revisão", null]]);
  assert.match(dia("2026-11-26")[0][5], /^Língua Portuguesa 01 – Português 1$/);
  assert.deepEqual(dia("2026-11-26").map(l => l[9] && l[9].q), [20, 10, 15, undefined], "meta de questões de cada tema");
  assert.match(dia("2026-11-27")[0][5], /^Exercícios – Língua Portuguesa: Português 2$/, "o tema que já apareceu vira exercícios");
  assert.equal(dia("2026-11-27")[1][2], "09:00–10:30");
  assert.deepEqual(dia("2026-11-29").slice(0, 2).map(l => l[4]), ["Simulado", "Revisão"]);
  assert.equal(dia("2026-11-29").filter(l => l[4] === "Questões").length, 16, "os assuntos que o calendário não usa ficam no último dia");
  assert.match(dia("2026-11-29")[1][5], /^Reforço – Direito Civil: 12 questões · Foco: Civil 1$/);
  const q = questoes(L);
  assert.equal(q.length, 19, "todos os assuntos do plano continuam no cronograma");
  assert.ok(q.every(l => /^\d\d:\d\d–\d\d:\d\d$/.test(l[2])), "todo assunto tem horário");
  assert.equal(new Set(L.map(l => l[0])).size, L.length, "ids únicos");
  assert.equal(r.fim, "2026-11-30", "sem data da prova, o fim é o dia seguinte ao último");
});
