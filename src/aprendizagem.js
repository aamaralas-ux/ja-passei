// Motor da aprendizagem ativa (estudo reverso): cada questão incluída vira um registro com histórico próprio.
// Revisões 3D: a de 7 dias é de cada questão (refazer); as de 24 horas e 14 dias são do assunto (Feynman com 3 questões
// sorteadas do assunto e o resumo pessoal do assunto), contadas do primeiro dia com questão concluída nele.
// Também: Caderno de Erros, situação de domínio, fila da Fonte, passagem da Busca para a Fonte e indicadores. Só datas ISO (AAAA-MM-DD) e objetos simples:
// as revisões saem das datas gravadas, então valem mesmo quando a pessoa passa dias sem entrar.
// Funciona no navegador (window.JP_APREND) e no Node (testes/aprendizagem.test.js).
(function (raiz) {
  "use strict";
  const TIPOS = [["d7", 7]];                // revisão de cada questão
  const TIPOS_TEMA = [["d1", 1], ["d14", 14]]; // revisões do assunto
  const D7_MIN = 15, D7_MAX = 20, ERRO_DIAS = 14;

  function addDias(iso, n) {
    const d = new Date(String(iso) + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  const dias = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
  const lista = o => Object.keys(o || {}).map(k => o[k]).filter(Boolean);
  const chave = r => (r.disc || "") + "|" + (r.assunto || "");

  // ---------- revisões de cada questão ----------
  function revisoes(r) {
    if (!r || !r.concl) return {};
    const out = {};
    TIPOS.forEach(([t, n]) => {
      const feita = (r.revs || []).find(x => x.tipo === t) || null;
      out[t] = {venc: addDias(r.concl, n), feita, liberada: true};
    });
    return out;
  }

  // assuntos com questão concluída: início (primeiro dia), questões e as revisões de 24 horas e 14 dias do assunto.
  // estado: {"disciplina|assunto": {revs: [{tipo, em, nota, regs, fey}], resumo: {...}, base: "AAAA-MM-DD"}}
  // base (opcional): dia de onde contam as revisões do assunto; serve para espalhar assuntos que entraram todos no mesmo dia.
  // O início continua sendo o primeiro dia com questão concluída.
  function temas(regs, estado) {
    const g = {};
    lista(regs).filter(r => r.concl && r.assunto).forEach(r => { (g[chave(r)] = g[chave(r)] || []).push(r); });
    return Object.keys(g).sort().map(k => {
      const rs = g[k], inicio = rs.map(r => r.concl).sort()[0], e = (estado || {})[k] || {}, out = {chave: k, disc: rs[0].disc, assunto: rs[0].assunto, inicio, regs: rs.map(r => r.id), resumo: e.resumo || null};
      const base = /^\d{4}-\d{2}-\d{2}$/.test(e.base || "") ? e.base : inicio;
      TIPOS_TEMA.forEach(([tp, n]) => { out[tp] = {venc: addDias(base, n), feita: (e.revs || []).find(x => x.tipo === tp) || null}; });
      return out;
    });
  }

  // revisões vencidas e não feitas: a de 7 dias de cada questão e as de 24 horas e 14 dias de cada assunto
  function pendentes(regs, hoje, estado) {
    const out = [];
    lista(regs).forEach(r => {
      const x = revisoes(r).d7;
      if (x && !x.feita && x.venc <= hoje) out.push({id: r.id, tipo: "d7", venc: x.venc, atraso: dias(x.venc, hoje)});
    });
    temas(regs, estado).forEach(tm => TIPOS_TEMA.forEach(([tp]) => {
      const x = tm[tp];
      if (!x.feita && x.venc <= hoje) out.push({id: tm.chave, tema: true, tipo: tp, venc: x.venc, atraso: dias(x.venc, hoje)});
    }));
    return out.sort((a, b) => b.atraso - a.atraso || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  // revisão do assunto feita; a de 24 horas e a de 14 dias não se repetem
  function registraTema(e, tipo, o) {
    e = e || {};
    if (TIPOS_TEMA.some(([tp]) => tp === tipo) && (e.revs || []).some(x => x.tipo === tipo)) return e;
    const v = Object.assign({tipo, em: (o && o.em) || null, nota: Math.max(0, Math.min(1, Number(o && o.nota) || 0))}, o && o.regs ? {regs: o.regs} : {}, o && o.fey ? {fey: o.fey} : {});
    return Object.assign({}, e, {revs: (e.revs || []).concat([v])});
  }

  // sorteio de até n questões concluídas do assunto, sem repetir (rng só nos testes)
  function sorteia(regs, k, n, rng) {
    const rs = lista(regs).filter(r => r.concl && chave(r) === k).map(r => r.id).sort();
    const rnd = rng || Math.random;
    for (let i = rs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rs[i], rs[j]] = [rs[j], rs[i]]; }
    return rs.slice(0, n || 3);
  }

  // grava uma tentativa da questão; a revisão de 7 dias já feita não se repete (o registro volta igual)
  function registraRevisao(r, tipo, o) {
    if (TIPOS.some(([t]) => t === tipo) && (r.revs || []).some(x => x.tipo === tipo)) return r;
    const nota = Math.max(0, Math.min(1, Number(o && o.nota) || 0));
    const v = {tipo, em: (o && o.em) || null, nota};
    if (o && o.seg != null) v.seg = Math.round(o.seg);
    if (o && o.resp) v.resp = String(o.resp);
    return Object.assign({}, r, {revs: (r.revs || []).concat([v])});
  }

  // ---------- desempenho ----------
  // tentativas: a primeira (resultado inicial, na data de conclusão) e as recuperações seguintes
  function tentativas(r) {
    if (!r || !r.concl) return [];
    return [{primeira: true, em: r.concl, nota: r.acertou ? 1 : 0}].concat((r.revs || []).map(x => ({primeira: false, em: x.em, nota: Number(x.nota) || 0, tipo: x.tipo})));
  }
  const pct = (a, n) => n ? Math.round(100 * a / n) : null;
  function taxa(r) { const t = tentativas(r); return t.length ? t.reduce((s, x) => s + x.nota, 0) / t.length : null; }
  const baixa = r => { const t = tentativas(r); return t.length >= 2 && taxa(r) < 0.6; };

  function situacao(r) {
    if (!r || !r.concl) return "novo";
    const rec = (r.revs || []).map(x => Number(x.nota) || 0);
    const erros = rec.filter(n => n < 1).length;
    if (erros >= 2 || (rec.length >= 2 && rec.reduce((s, n) => s + n, 0) / rec.length < 0.5)) return "reforco";
    if (rec.length < 2) return "aprendendo";
    const ult = rec.slice(-2), media = rec.reduce((s, n) => s + n, 0) / rec.length;
    return ult.every(n => n === 1) && media >= 0.8 ? "dominado" : "consolidando";
  }

  // intercala por disciplina e assunto, para a sessão não ficar presa num conteúdo só
  function mistura(rs) {
    const grupos = {};
    rs.forEach(r => { (grupos[r.disc || ""] = grupos[r.disc || ""] || []).push(r); });
    const filas = Object.keys(grupos).map(k => grupos[k]);
    const out = [];
    while (filas.some(f => f.length)) filas.forEach(f => { if (f.length) out.push(f.shift()); });
    return out;
  }
  const fraqueza = r => [taxa(r) == null ? 1 : taxa(r), -(r.revs || []).filter(x => (Number(x.nota) || 0) < 1).length];
  const porFraqueza = (a, b) => { const x = fraqueza(a), y = fraqueza(b); return x[0] - y[0] || x[1] - y[1] || (a.id < b.id ? -1 : 1); };

  // D+7: as revisões de 7 dias vencidas primeiro (até 20); com menos de 15, completa com as de pior desempenho
  function selecionaD7(regs, hoje) {
    const feitos = lista(regs).filter(r => r.concl && r.concl <= hoje);
    const venc = pendentes(regs, hoje).filter(p => p.tipo === "d7").map(p => regs[p.id]);
    if (!venc.length) return [];
    let sel = venc.slice(0, D7_MAX);
    if (sel.length < D7_MIN) {
      const resto = feitos.filter(r => !sel.includes(r)).sort(porFraqueza);
      sel = sel.concat(resto.slice(0, D7_MIN - sel.length));
    }
    return mistura(sel).map(r => r.id);
  }

  // ---------- Feynman ----------
  // a pergunta 2 é sempre um exemplo prático do dia a dia em que a situação poderia ser usada
  const MODELOS = {
    d0: [
      a => `Explique com as suas palavras, como se fosse para alguém que nunca estudou ${a}, por que a resposta certa está certa.`,
      a => `Dê um exemplo prático do dia a dia em que essa situação de ${a} poderia ser usada, e explique por quê.`],
    d14: [
      a => `Sem consultar nada: qual é a ideia central de ${a} e qual detalhe a banca costuma cobrar?`,
      a => `Pense num novo exemplo prático do dia a dia, diferente do que você usou antes, em que essa situação de ${a} poderia ser usada, e explique.`],
  };
  function perguntasFeynman(r, fase) {
    const a = r.assunto || r.disc || "este conteúdo";
    return (MODELOS[fase] || MODELOS.d0).map(f => f(a));
  }

  // avaliação sem IA: a pessoa marca o que a resposta tem; o site aponta o que faltou
  const CRITERIOS = [["precisao", "Os conceitos estão certos"], ["compreensao", "Mostra que entendi o porquê"], ["clareza", "Está claro e simples"], ["propria", "Expliquei com as minhas palavras, sem decorar a teoria"]];
  const palavras = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]{3,}/g) || [];
  function avaliaSemIA(resposta, marcas, referencia, pergunta) {
    const faltou = CRITERIOS.filter(([k]) => !(marcas && marcas[k])).map(([, t]) => t);
    const ps = palavras(resposta), dicas = [];
    if (ps.length < 12) dicas.push("A resposta está curta. Explique com um exemplo ou com o passo a passo.");
    const ref = new Set(palavras(referencia));
    if (ref.size && ps.length >= 12 && ps.filter(p => ref.has(p)).length / ps.length > 0.85) dicas.push("Está muito parecida com a explicação. Reescreva com as suas palavras.");
    const perg = new Set(palavras(pergunta));
    if (perg.size && ps.length && ps.filter(p => perg.has(p)).length / ps.length > 0.8) dicas.push("A resposta repete a pergunta. Responda com as suas palavras.");
    return {ok: !faltou.length && !dicas.length, faltou, dicas};
  }

  // ---------- Caderno de Erros ----------
  let seq = 0;
  function novoErro(r, o, em) {
    seq++;
    return {id: "e" + Date.now().toString(36) + seq.toString(36), reg: r.id, disc: r.disc || "", assunto: r.assunto || "", sub: r.sub || "",
      ident: r.ident || "", tipo: (o && o.tipo) || "outro", motivo: (o && o.motivo) || "", correta: r.correta || "",
      expl: (r.expl && r.expl.texto) || "", em, reinc: [], resolvido: null};
  }
  const ultimaVez = e => (e.reinc && e.reinc.length ? e.reinc[e.reinc.length - 1].em : e.em);
  const vencimentoErro = e => addDias(ultimaVez(e), ERRO_DIAS);
  function errosPendentes(erros, hoje) {
    return lista(erros).filter(e => !e.resolvido && vencimentoErro(e) <= hoje)
      .map(e => ({id: e.id, tipo: "erro", venc: vencimentoErro(e), atraso: dias(vencimentoErro(e), hoje)}))
      .sort((a, b) => b.atraso - a.atraso);
  }
  // só uma nova recuperação certa resolve o erro; reler a explicação não conta
  function registraErro(e, ok, em) {
    if (ok) return Object.assign({}, e, {resolvido: em});
    return Object.assign({}, e, {reinc: (e.reinc || []).concat([{em, ok: false}])});
  }

  // ---------- fases ----------
  function ciclo(assuntos, regs, feitosCronograma) {
    const comQuestao = new Set(lista(regs).filter(r => r.concl).map(chave));
    const feitos = assuntos.filter(a => comQuestao.has(chave(a)) || (feitosCronograma && feitosCronograma.has(chave(a)))).length;
    return {feitos, total: assuntos.length, completo: assuntos.length > 0 && feitos === assuntos.length};
  }

  // fila da Fonte: 1 atrasadas, 2 baixo acerto, 3 agendadas para hoje (24 horas do assunto e 7 dias), 4 14 dias do assunto, 5 Caderno de Erros
  function filaFonte(regs, erros, hoje, estado) {
    const melhor = {};
    const poe = (id, prioridade, o) => { if (!melhor[id] || melhor[id].prioridade > prioridade) melhor[id] = Object.assign({id, prioridade}, o); };
    pendentes(regs, hoje, estado).forEach(p => {
      const o = {tipo: p.tipo, atraso: p.atraso, tema: !!p.tema};
      if (p.atraso > 0) poe(p.tipo + ":" + p.id, 1, o);
      else poe(p.tipo + ":" + p.id, p.tipo === "d14" ? 4 : 3, o);
    });
    lista(regs).filter(r => r.concl && baixa(r)).forEach(r => { if (!melhor["d7:" + r.id]) poe("reforco:" + r.id, 2, {tipo: "reforco", atraso: 0}); });
    errosPendentes(erros, hoje).forEach(e => poe("erro:" + e.id, 5, {tipo: "erro", atraso: e.atraso}));
    return Object.keys(melhor).map(k => Object.assign({}, melhor[k], {id: k.slice(k.indexOf(":") + 1)})).sort((a, b) => a.prioridade - b.prioridade || b.atraso - a.atraso || (a.id < b.id ? -1 : 1));
  }

  // ---------- indicadores ----------
  function indicadores(regs, erros, o) {
    o = o || {};
    const hoje = o.hoje, dentro = em => (!o.de || (em && em >= o.de)) && (!o.ate || (em && em <= o.ate));
    const rs = lista(regs).filter(r => (!o.disc || r.disc === o.disc) && (!o.assunto || r.assunto === o.assunto));
    const feitos = rs.filter(r => r.concl);
    const tent = feitos.flatMap(r => tentativas(r).map(t => Object.assign({dif: r.dif || "", disc: r.disc || "", assunto: r.assunto || ""}, t))).filter(t => dentro(t.em));
    const soma = ts => ({n: ts.length, ok: ts.reduce((s, t) => s + t.nota, 0), pct: pct(ts.reduce((s, t) => s + t.nota, 0), ts.length)});
    const geral = soma(tent), sit = {};
    feitos.forEach(r => { const s = situacao(r); sit[s] = (sit[s] || 0) + 1; });
    const porDif = {}, porDisc = {}, porAssunto = {};
    ["facil", "medio", "dificil"].forEach(d => { porDif[d] = soma(tent.filter(t => t.dif === d)); });
    [...new Set(tent.map(t => t.disc))].forEach(d => { porDisc[d] = soma(tent.filter(t => t.disc === d)); });
    [...new Set(tent.map(t => t.disc + "|" + t.assunto))].forEach(k => { porAssunto[k] = soma(tent.filter(t => t.disc + "|" + t.assunto === k)); });
    // série por semana (segunda-feira de cada semana)
    const semana = em => { const d = new Date(em + "T12:00:00"); return addDias(em, -((d.getDay() + 6) % 7)); };
    const sem = {};
    tent.filter(t => t.em).forEach(t => { const k = semana(t.em); (sem[k] = sem[k] || {prim: [], rev: []})[t.primeira ? "prim" : "rev"].push(t); });
    const serie = Object.keys(sem).sort().map(k => ({semana: k, geral: soma(sem[k].prim.concat(sem[k].rev)).pct, primeira: soma(sem[k].prim).pct, revisoes: soma(sem[k].rev).pct}));
    const errosL = lista(erros).filter(e => (!o.disc || e.disc === o.disc));
    const reincSem = {};
    errosL.forEach(e => [{em: e.em}].concat(e.reinc || []).forEach(x => { if (x.em && dentro(x.em)) { const k = semana(x.em); reincSem[k] = (reincSem[k] || 0) + 1; } }));
    const ranking = Object.keys(porAssunto).filter(k => porAssunto[k].n >= 2).map(k => Object.assign({chave: k}, porAssunto[k])).sort((a, b) => b.pct - a.pct);
    return {
      estudadas: feitos.length, revisadas: feitos.filter(r => (r.revs || []).length).length,
      acerto: geral.pct, erro: geral.pct == null ? null : 100 - geral.pct, tentativas: geral.n,
      primeira: soma(tent.filter(t => t.primeira)), revisoes: soma(tent.filter(t => !t.primeira)),
      conteudos: new Set(feitos.map(chave)).size, pendentes: hoje ? pendentes(regs, hoje, o.temas).length + errosPendentes(erros, hoje).length : null,
      dominados: sit.dominado || 0, reforco: sit.reforco || 0, situacoes: sit,
      porDif, porDisc, porAssunto, serie, erros: {abertos: errosL.filter(e => !e.resolvido).length, resolvidos: errosL.filter(e => e.resolvido).length,
        porSemana: Object.keys(reincSem).sort().map(k => ({semana: k, n: reincSem[k]}))},
      melhores: ranking.slice(0, 5), piores: ranking.slice().reverse().slice(0, 5)};
  }


  // ---------- Normativos: citações de lei nas questões ----------
  // norma com número: lei, lei complementar, decreto, decreto-lei, emenda constitucional e medida provisória
  const NUM = "(?:n[º°o]?\\.?\\s*)?(\\d{1,3}(?:\\.\\d{3})+|\\d{1,6})(?:\\s*\\/\\s*(\\d{4}|\\d{2})\\b)?";
  const ESFERA = "(?:federal\\s+|estadual\\s+|distrital\\s+|municipal\\s+|ordin[áa]ria\\s+)?";
  const NUMERADAS = [
    ["dl", "Decreto-Lei", new RegExp("\\bdecreto[\\s-]+lei\\s*" + NUM, "gi")],
    ["lc", "Lei Complementar", new RegExp("\\b(?:lei\\s+complementar|LC)\\s*" + ESFERA + NUM, "gi")],
    ["dec", "Decreto", new RegExp("\\b(?:decreto|dec\\.)\\s*" + ESFERA + NUM, "gi")],
    ["lei", "Lei", new RegExp("\\blei\\s*" + ESFERA + NUM, "gi")],
    ["ec", "Emenda Constitucional", new RegExp("\\b(?:emenda\\s+constitucional|EC)\\s*" + NUM, "gi")],
    ["mp", "Medida Provisória", new RegExp("\\b(?:medida\\s+provis[óo]ria|MP)\\s*" + NUM, "gi")],
  ];
  // normas citadas pelo nome ou pela sigla (siglas só em maiúsculas)
  const NOMEADAS = [
    [/\bconstitui[çc][ãa]o\s+(?:federal|da\s+rep[úu]blica)/gi, "Constituição Federal"], [/\b(?:CF|CRFB)(?:\s*\/\s*(?:19)?88)?\b/g, "Constituição Federal"],
    [/\blei\s+org[âa]nica\s+do\s+distrito\s+federal/gi, "Lei Orgânica do Distrito Federal"], [/\bLODF\b/g, "Lei Orgânica do Distrito Federal"],
    [/\bc[óo]digo\s+tribut[áa]rio\s+nacional/gi, "Código Tributário Nacional"], [/\bCTN\b/g, "Código Tributário Nacional"],
    [/\bc[óo]digo\s+de\s+processo\s+civil/gi, "Código de Processo Civil"], [/\bCPC\b/g, "Código de Processo Civil"],
    [/\bc[óo]digo\s+de\s+processo\s+penal/gi, "Código de Processo Penal"], [/\bCPP\b/g, "Código de Processo Penal"],
    [/\bc[óo]digo\s+civil/gi, "Código Civil"], [/\bc[óo]digo\s+penal/gi, "Código Penal"],
    [/\bc[óo]digo\s+de\s+defesa\s+do\s+consumidor/gi, "Código de Defesa do Consumidor"], [/\bCDC\b/g, "Código de Defesa do Consumidor"],
    [/\bconsolida[çc][ãa]o\s+das\s+leis\s+do\s+trabalho/gi, "Consolidação das Leis do Trabalho"], [/\bCLT\b/g, "Consolidação das Leis do Trabalho"],
    [/\bestatuto\s+da\s+crian[çc]a\s+e\s+do\s+adolescente/gi, "Estatuto da Criança e do Adolescente"], [/\bECA\b/g, "Estatuto da Criança e do Adolescente"],
    [/\blei\s+de\s+responsabilidade\s+fiscal/gi, "Lei de Responsabilidade Fiscal"], [/\bLRF\b/g, "Lei de Responsabilidade Fiscal"],
  ];
  const ARTIGO = /\b(?:arts?\.|artigos?)\s*\d{1,4}\s*(?:º|°|o\b)?(?:\s*(?:,|e|a|-)\s*\d{1,4}\s*(?:º|°|o\b)?)*/gi;
  const milhar = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const anoDe = a => !a ? "" : a.length === 4 ? a : (+a >= 30 ? "19" : "20") + a;

  function citacoes(texto) {
    const s = String(texto || ""), achadas = [], ocupado = [];
    const livre = (i, j) => !ocupado.some(([a, b]) => i < b && j > a);
    NUMERADAS.forEach(([tipo, nome, re]) => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(s))) {
        const i = m.index, j = i + m[0].length;
        if (!livre(i, j)) continue;
        ocupado.push([i, j]);
        const num = m[1].replace(/\./g, ""), ano = anoDe(m[2]);
        achadas.push({i, j, tipo, chave: tipo + "|" + num + "|" + ano, num, ano, rotulo: `${nome} nº ${milhar(num)}${ano ? "/" + ano : ""}`});
      }
    });
    NOMEADAS.forEach(([re, rotulo]) => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(s))) {
        const i = m.index, j = i + m[0].length;
        if (!livre(i, j)) continue;
        ocupado.push([i, j]);
        achadas.push({i, j, tipo: "nome", chave: "nome|" + rotulo, rotulo});
      }
    });
    achadas.sort((a, b) => a.i - b.i);
    const por = {};
    const poe = (c, arts) => { const x = por[c.chave] = por[c.chave] || {chave: c.chave, tipo: c.tipo, rotulo: c.rotulo, num: c.num, ano: c.ano, artigos: []}; arts.forEach(n => { if (!x.artigos.includes(n)) x.artigos.push(n); }); };
    achadas.forEach(c => poe(c, []));
    ARTIGO.lastIndex = 0;
    let m;
    while ((m = ARTIGO.exec(s))) {
      const i = m.index, j = i + m[0].length, arts = (m[0].replace(/^\D+/, "").match(/\d{1,4}/g) || []);
      // a norma logo antes ("LC 101/2000, art. 1º") ou logo depois, na mesma frase ("art. 37 da Constituição")
      const antes = achadas.filter(c => c.j <= i && /^[\s,]*$/.test(s.slice(c.j, i))).pop();
      const depois = achadas.find(c => c.i >= j && c.i - j <= 40 && !/\b(?:arts?\.|artigos?)/i.test(s.slice(j, c.i)) && !/[;]|\.\s+[A-ZÁÉÍÓÚ]/.test(s.slice(j, c.i)));
      const alvo = antes || depois;
      poe(alvo || {chave: "art|", tipo: "art", rotulo: "Artigo sem norma indicada"}, arts);
    }
    return Object.keys(por).map(k => por[k]).map(x => Object.assign(x, {artigos: x.artigos.sort((a, b) => a - b)}));
  }

  // normas citadas nas questões concluídas (enunciado, resposta correta e explicação); a mesma norma sem o ano se junta à com ano
  function normasDasQuestoes(regs) {
    const por = {};
    lista(regs).filter(r => r.concl).forEach(r => {
      citacoes([r.enunc || r.ident, r.correta, r.expl && r.expl.texto].filter(Boolean).join("\n")).forEach(c => {
        const x = por[c.chave] = por[c.chave] || Object.assign({}, c, {artigos: [], regs: []});
        c.artigos.forEach(a => { if (!x.artigos.includes(a)) x.artigos.push(a); });
        if (!x.regs.includes(r.id)) x.regs.push(r.id);
      });
    });
    Object.keys(por).forEach(k => {
      const x = por[k];
      if (!x || x.ano !== "" || !x.num) return;
      const com = Object.keys(por).filter(k2 => k2 !== k && por[k2] && por[k2].tipo === x.tipo && por[k2].num === x.num && por[k2].ano);
      if (com.length !== 1) return;
      const y = por[com[0]];
      x.artigos.forEach(a => { if (!y.artigos.includes(a)) y.artigos.push(a); });
      x.regs.forEach(id => { if (!y.regs.includes(id)) y.regs.push(id); });
      delete por[k];
    });
    return Object.keys(por).map(k => por[k]).map(x => Object.assign(x, {artigos: x.artigos.sort((a, b) => a - b)}))
      .sort((a, b) => (a.tipo === "art") - (b.tipo === "art") || b.regs.length - a.regs.length || (a.rotulo < b.rotulo ? -1 : 1));
  }

  // ---------- Hoje: reforço sugerido ----------
  // a disciplina com menor acerto e os assuntos dela (do plano e com questões), os mais fracos primeiro
  function reforcoSugerido(regs, plano) {
    const feitos = lista(regs).filter(r => r.concl);
    if (!feitos.length) return null;
    const porDisc = {};
    feitos.forEach(r => { const ts = tentativas(r), d = porDisc[r.disc] = porDisc[r.disc] || {n: 0, ok: 0}; d.n += ts.length; d.ok += ts.reduce((s, x) => s + x.nota, 0); });
    const disc = Object.keys(porDisc).sort((a, b) => porDisc[a].ok / porDisc[a].n - porDisc[b].ok / porDisc[b].n || (a < b ? -1 : 1))[0];
    const todos = [...new Set((plano || []).filter(a => a.disc === disc).map(a => a.assunto).concat(feitos.filter(r => r.disc === disc).map(r => r.assunto)))];
    const as = todos.map(a => { const ts = feitos.filter(r => r.disc === disc && r.assunto === a).flatMap(tentativas); return {assunto: a, n: ts.length, pct: ts.length ? pct(ts.reduce((s, x) => s + x.nota, 0), ts.length) : null}; });
    as.sort((x, y) => (x.pct == null) - (y.pct == null) || (x.pct == null ? 0 : x.pct - y.pct));
    return {disc, pct: pct(porDisc[disc].ok, porDisc[disc].n), assuntos: as};
  }

  const API = {addDias, dias, revisoes, temas, pendentes, registraRevisao, registraTema, sorteia, tentativas, taxa, situacao, selecionaD7,
    perguntasFeynman, avaliaSemIA, CRITERIOS, citacoes, normasDasQuestoes, reforcoSugerido, novoErro, vencimentoErro, errosPendentes, registraErro, ciclo, filaFonte, indicadores};
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.JP_APREND = API;
})(typeof window !== "undefined" ? window : globalThis);
