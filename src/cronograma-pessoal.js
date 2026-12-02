// Cronograma de cada pessoa, montado no navegador a partir das respostas do primeiro acesso.
// Entrada: {concurso, inicio, horaInicio, horas: [segunda..domingo], materias: [{nome, horas, assuntos}]}.
// Cada assunto pode trazer os subtópicos do edital no próprio texto ("Título. 3.1 A. 3.2 B"): eles viram partes do estudo,
// espalhadas pelos dias, e o tempo da matéria é dividido pelo número de partes (tópico grande ganha mais tempo).
// Saída: linhas no formato SCHED do site [id, data, horario, prova, tipo, titulo, chave, nºdiscursiva, provas, {q}].
// Com plano.super, os dias seguem uma grade semanal de questões por caderno (ver montaSuper); {q} é a meta de questões.
// Com plano.calendario, cada dia vem pronto (ver montaCalendario).
// Funciona no navegador (window.JP_CRONOGRAMA) e no Node.
(function (raiz) {
  "use strict";
  const BL = 50;           // minutos por bloco
  const MAX_ASSUNTOS = 99; // o título do site usa dois dígitos no número do assunto
  const DIAS_MAX = 365 * 5;

  // id estável: dois FNV-1a de 32 bits
  function hash(s) {
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
    }
    return (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")).slice(0, 12);
  }
  const hm = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const minutos = s => { const [h, m] = String(s || "08:00").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const diaSemana = d => (d.getDay() + 6) % 7; // 0 = segunda

  // sigla de letras, única por matéria: o site tira os números do fim da chave para achar a matéria
  function siglas(nomes) {
    const usadas = new Set(), out = {};
    nomes.forEach(nome => {
      const sem = nome.normalize("NFD").replace(/[̀-ͯ]/g, "");
      const ps = (sem.match(/[A-Za-z]+/g) || ["X"]).filter(w => w.length > 2);
      const ws = ps.length ? ps : (sem.match(/[A-Za-z]+/g) || ["X"]);
      const tentativas = [
        (ws[0][0] + (ws[1] ? ws[1][0] : ws[0].slice(1, 2))).toUpperCase(),
        ws.slice(0, 3).map(w => w[0]).join("").toUpperCase(),
        (ws[0].slice(0, 2) + (ws[1] ? ws[1].slice(0, 2) : "")).toUpperCase(),
      ];
      let s = tentativas.find(t => t.length >= 2 && !usadas.has(t));
      for (let k = 0; !s; k++) { const t = tentativas[0] + String.fromCharCode(65 + (k % 26)) + (k >= 26 ? String.fromCharCode(65 + Math.floor(k / 26) - 1) : ""); if (!usadas.has(t)) s = t; }
      usadas.add(s); out[nome] = s;
    });
    return out;
  }

  // subtópicos do edital dentro do assunto: "Título. 3.1 A. 3.2 B" → {titulo: "Título", subs: ["3.1 A", "3.2 B"]}.
  // Só vale a sequência N.1, N.2, N.3…: o terceiro nível (3.2.1) fica dentro do 3.2, e número de lei (6.404/1976) não é subtópico.
  function subtopicos(texto) {
    const t = String(texto || "").replace(/\s+/g, " ").trim();
    const re = /(^|\s)(\d{1,3})\.(\d{1,2})(?!\.?\d)\s+(?=[A-Za-zÀ-ÿ(“"])/g;
    const pos = [];
    let m, maior = null, prox = 1;
    while ((m = re.exec(t))) {
      if (+m[3] === prox && (maior === null || +m[2] === maior)) { maior = +m[2]; prox++; pos.push(m.index + m[1].length); }
    }
    if (pos.length < 2) return {titulo: t, subs: []};
    const limpa = s => s.trim().replace(/[.;,]+$/, "").trim();
    return {titulo: limpa(t.slice(0, pos[0])), subs: pos.map((p, k) => limpa(t.slice(p, k + 1 < pos.length ? pos[k + 1] : t.length)))};
  }
  const curto = (s, max = 60) => s.length <= max ? s : s.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:.–-]+$/, "") + "…";

  // peças de estudo de uma matéria. O tempo da matéria é dividido pelas partes (subtópico, ou o tópico sem subtópicos).
  // Subtópicos pequenos dividem um bloco de 50 minutos; os grandes ganham mais de um. Tópicos nunca se misturam numa peça.
  function pecas(m) {
    const tops = (m.assuntos || []).map(a => String(a).trim()).filter(Boolean).map(a => Object.assign({texto: a}, subtopicos(a)));
    const U = tops.reduce((s, x) => s + Math.max(1, x.subs.length), 0);
    const u = Math.max(0, Number(m.horas) || 0) * 60 / (U || 1);
    const out = [];
    tops.forEach(x => {
      const k = Math.max(1, x.subs.length), B = Math.max(1, Math.round(k * u / BL));
      if (!x.subs.length) { out.push({texto: x.texto, blocos: B}); return; }
      const cab = x.titulo ? curto(x.titulo) + ": " : "", g = Math.min(k, B);
      for (let i = 0, ini = 0; i < g; i++) {
        const n = Math.floor(k / g) + (i < k % g ? 1 : 0);
        out.push({texto: cab + x.subs.slice(ini, ini + n).join(" · "), blocos: Math.floor(B / g) + (i < B % g ? 1 : 0)});
        ini += n;
      }
    });
    return out;
  }

  // matéria com mais de 99 peças vira partes; o tempo é dividido na mesma proporção
  function partes(materias) {
    const out = [];
    materias.forEach(m => {
      const ps = pecas(m);
      if (!ps.length) return;
      const minutos = Math.max(0, Number(m.horas) || 0) * 60, tot = ps.reduce((s, p) => s + p.blocos, 0);
      const n = Math.ceil(ps.length / MAX_ASSUNTOS);
      for (let k = 0; k < n; k++) {
        const fatia = ps.slice(k * MAX_ASSUNTOS, (k + 1) * MAX_ASSUNTOS);
        out.push({nome: n > 1 && k > 0 ? `${m.nome} (parte ${k + 1})` : m.nome, grupo: m.grupo || "especificos", minutos: minutos * fatia.reduce((s, p) => s + p.blocos, 0) / tot, pecas: fatia});
      }
    });
    return out;
  }

  function prova(plano) { return "P1 " + String(plano.concurso || "Concurso").trim(); }

  // ---------- super revisão: o cronograma segue uma grade semanal de questões por caderno ----------
  // plano.super = {inicio, minPorQuestao, fases: [{de, ate, modo, titulo, texto}], simuladoFinal,
  //   cadernos: [{materia, curto, banco, meta}], grade: [segunda..domingo] de [[matéria, questões]],
  //   discursivas: [segunda..domingo] de [tema, descrição], rotina: {util, sabado, domingo, reta, simuladoFinal, vespera}}.
  // modo da fase: "edital" (passa pelos assuntos na ordem do edital), "fracos" (mesma grade, só pontos fracos),
  // "reta" (questões só dos assuntos fracos) e "vespera". Rotina: itens [minutos, tipo, texto]; tipo "q" é onde
  // entram as questões da grade, "sim" é o simulado, "disc" a discursiva do dia e "rev" o resto.
  // Os assuntos são as mesmas peças (e os mesmos ids e chaves) do cronograma comum, espalhados pelos dias de cada
  // caderno na fase "edital": cada dia leva uma fatia proporcional às questões da grade, e a passada termina no fim da fase.
  const MODOS = ["edital", "fracos", "reta", "vespera"];
  function faseDe(sup, data) { return (sup.fases || []).find(f => data >= f.de && data <= f.ate) || null; }
  function tipoDia(sup, data) {
    const f = faseDe(sup, data);
    if (!f || MODOS.indexOf(f.modo) < 0) return null;
    if (f.modo === "vespera") return "vespera";
    if (data === sup.simuladoFinal) return "simuladoFinal";
    if (f.modo === "reta") return "reta";
    const ds = diaSemana(new Date(data + "T12:00"));
    const g = (sup.grade || [])[ds] || [];
    return g.length ? (ds === 5 ? "sabado" : "util") : "domingo";
  }
  // rotina do dia com os minutos das questões já somados; vazio fora das fases
  function rotinaDoDia(sup, data) {
    const tipo = sup ? tipoDia(sup, data) : null;
    if (!tipo) return [];
    const ds = diaSemana(new Date(data + "T12:00")), mpq = Number(sup.minPorQuestao) || 2;
    const g = (sup.grade || [])[ds] || [];
    return ((sup.rotina || {})[tipo] || []).map(([min, t, texto]) => ({min: t === "q" ? g.reduce((s, x) => s + (Number(x[1]) || 0), 0) * mpq : Number(min) || 0, tipo: t, texto: String(texto || "")}));
  }
  function montaSuper(plano) {
    const sup = plano.super, PROVA = prova(plano);
    const ms = partes(plano.materias || []);
    const SIG = siglas(ms.map(m => m.nome));
    const base = n => n.replace(/ \(parte \d+\)$/, "");
    const cad = {};
    (sup.cadernos || []).forEach(c => { cad[c.materia] = c; });
    const naGrade = new Set();
    (sup.grade || []).forEach(g => (g || []).forEach(([m]) => naGrade.add(m)));
    // toda matéria do plano precisa estar na grade; se não estiver, vale o cronograma comum
    if (!ms.length || ms.some(m => !naGrade.has(base(m.nome))) || !faseDe(sup, sup.inicio || plano.inicio)) return null;
    const ini = sup.inicio || plano.inicio, fim = plano.dataProva || (sup.fases || []).reduce((s, f) => f.ate > s ? f.ate : s, ini);
    const dias = [];
    for (let d = new Date(ini + "T12:00"); iso(d) < fim; d.setDate(d.getDate() + 1)) dias.push(iso(d));
    // vagas de cada matéria na fase "edital": [{data, q}] na ordem dos dias
    const vagas = {};
    dias.forEach(data => {
      const f = faseDe(sup, data);
      if (!f || f.modo !== "edital") return;
      ((sup.grade || [])[diaSemana(new Date(data + "T12:00"))] || []).forEach(([m, q]) => { (vagas[m] = vagas[m] || []).push({data, q: Number(q) || 0, pecas: []}); });
    });
    // peças de cada matéria (as partes de uma matéria grande seguem juntas) repartidas pelas vagas, proporcionais às questões
    const porMat = {};
    ms.forEach(m => { const vistos = {}; m.pecas.forEach((p, i) => {
      const k = (vistos[p.texto] = (vistos[p.texto] || 0) + 1);
      (porMat[base(m.nome)] = porMat[base(m.nome)] || []).push({nome: m.nome, num: i + 1, texto: p.texto, id: hash(`assunto|${m.nome}|${p.texto}${k > 1 ? "|" + k : ""}`)});
    }); });
    for (const m of Object.keys(porMat)) {
      const vs = vagas[m] || [], ps = porMat[m], Q = vs.reduce((s, v) => s + Math.max(1, v.q), 0);
      if (!vs.length) return null;
      ps.forEach((p, j) => {
        const alvo = (j + 0.5) * Q / ps.length;
        let acc = 0, v = vs[vs.length - 1];
        for (const x of vs) { acc += Math.max(1, x.q); if (acc >= alvo) { v = x; break; } }
        v.pecas.push(p);
      });
    }
    const vagaDe = (m, data) => (vagas[m] || []).find(v => v.data === data);
    const linhas = [];
    let nSim = 0;
    const curtoDe = m => (cad[m] && cad[m].curto) || m;
    dias.forEach(data => {
      const tipo = tipoDia(sup, data);
      if (!tipo) return;
      const f = faseDe(sup, data), ds = diaSemana(new Date(data + "T12:00"));
      const disc = (sup.discursivas || [])[ds] || [];
      const mpq = Number(sup.minPorQuestao) || 2;
      let t = minutos(plano.horaInicio), i = 0;
      const faixa = min => { const h = hm(t) + "–" + hm(Math.min(t + min, 24 * 60 - 1)); t += min; return h; };
      const rev = (min, texto, q) => { const l = [hash(`super|${data}|${i++}|${texto}`), data, faixa(min), "Revisão", "Revisão", texto, null, 0, []]; if (q) l.push({q}); linhas.push(l); };
      rotinaDoDia(sup, data).forEach(it => {
        if (it.tipo === "sim") {
          nSim++;
          linhas.push([hash(`super|sim|${data}`), data, faixa(it.min), PROVA, "Simulado", `Simulado ${String(nSim).padStart(2, "0")} – ${it.texto}`, null, 0, []]);
          i++;
        } else if (it.tipo === "disc") {
          rev(it.min, disc[0] ? `${it.texto} – ${disc[0]}: ${disc[1] || ""}`.replace(/:\s*$/, "") : it.texto);
        } else if (it.tipo === "q") {
          ((sup.grade || [])[ds] || []).forEach(([m, q]) => {
            q = Number(q) || 0;
            if (f.modo !== "edital") { rev(q * mpq, `Pontos fracos – ${curtoDe(m)}: ${q} questões dos assuntos em Reforço ou Atenção`, q); return; }
            const v = vagaDe(m, data), ps = v ? v.pecas : [];
            if (!ps.length) { rev(q * mpq, `Questões – ${curtoDe(m)}: refazer os assuntos já vistos`, q); return; }
            ps.forEach((p, j) => {
              const qp = Math.floor(q / ps.length) + (j < q % ps.length ? 1 : 0);
              const nn = String(p.num).padStart(2, "0");
              linhas.push([p.id, data, faixa(qp * mpq), PROVA, "Questões", `${p.nome} ${nn} – ${p.texto}`, SIG[p.nome] + nn, 0, ["P1"], {q: qp}]);
              i++;
            });
          });
        } else rev(it.min, it.texto);
      });
    });
    return {linhas, fim, siglas: SIG, super: true};
  }

  // ---------- calendário explícito: o plano já traz o que fazer em cada dia (ex.: planilha importada) ----------
  // plano.calendario = [{d, fase, itens}], item: {t: "q", m: matéria, min, temas: [[índice do assunto, questões]]}
  // | {t: "ref", m, min, q, texto} (reforço) | {t: "rev", min, texto} | {t: "red", min, texto} (redação) | {t: "sim", min, texto}.
  // Cada assunto do plano é uma peça (sem dividir subtópicos): a primeira vez que aparece vira o bloco de questões com a
  // chave do assunto; as vezes seguintes viram exercícios do mesmo assunto. Os horários começam em horaInicio, em sequência.
  function montaCalendario(plano) {
    const PROVA = prova(plano), ms = (plano.materias || []).filter(m => (m.assuntos || []).length);
    const SIG = siglas(ms.map(m => m.nome)), porNome = {};
    ms.forEach(m => { porNome[m.nome] = m; });
    const cal = (plano.calendario || []).filter(c => c && /^\d{4}-\d{2}-\d{2}$/.test(c.d)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    if (!cal.length || ms.some(m => m.assuntos.length > MAX_ASSUNTOS)) return null;
    const vistos = new Set(), linhas = [];
    let nSim = 0;
    for (const dia of cal) {
      let t = minutos(plano.horaInicio), i = 0;
      const faixa = min => { const h = hm(Math.min(t, 24 * 60 - 1)) + "–" + hm(Math.min(t + min, 24 * 60 - 1)); t += min; return h; };
      const rev = (min, texto, q) => { const l = [hash(`cal|${dia.d}|${i++}|${texto}`), dia.d, faixa(min), "Revisão", "Revisão", texto, null, 0, []]; if (q) l.push({q}); linhas.push(l); };
      for (const it of dia.itens || []) {
        const min = Math.max(0, Math.round(Number(it.min) || 0));
        if (it.t === "q") {
          const m = porNome[it.m], ts = (it.temas || []).filter(([k]) => m && m.assuntos[k] != null);
          if (!m || !ts.length) { rev(min, `Questões – ${it.m}`); continue; }
          const tot = ts.reduce((s, x) => s + (Number(x[1]) || 0), 0) || ts.length;
          let usados = 0;
          ts.forEach(([k, q], j) => {
            const mm = j === ts.length - 1 ? min - usados : Math.round(min * (Number(q) || 1) / tot);
            usados += mm;
            const texto = String(m.assuntos[k]).trim(), nn = String(k + 1).padStart(2, "0"), ch = m.nome + "|" + k;
            if (!vistos.has(ch)) {
              vistos.add(ch);
              linhas.push([hash(`assunto|${m.nome}|${texto}`), dia.d, faixa(mm), PROVA, "Questões", `${m.nome} ${nn} – ${texto}`, SIG[m.nome] + nn, 0, ["P1"], {q: Number(q) || 0}]);
              i++;
            } else rev(mm, `Exercícios – ${m.nome}: ${texto}`, Number(q) || 0);
          });
        } else if (it.t === "ref") rev(min, `Reforço – ${it.m}: ${it.q} questões${it.texto ? " · " + it.texto : ""}`, Number(it.q) || 0);
        else if (it.t === "sim") {
          nSim++;
          linhas.push([hash(`cal|sim|${dia.d}`), dia.d, faixa(min), PROVA, "Simulado", `Simulado ${String(nSim).padStart(2, "0")} – ${it.texto || "no banco de questões"}`, null, 0, []]);
          i++;
        } else rev(min, String(it.texto || (it.t === "red" ? "Redação" : "Revisão")));
      }
    }
    // assunto que o calendário não usou continua no plano (Matérias e Busca), no último dia
    const ult = cal[cal.length - 1].d;
    ms.forEach(m => m.assuntos.forEach((a, k) => {
      if (vistos.has(m.nome + "|" + k)) return;
      const texto = String(a).trim(), nn = String(k + 1).padStart(2, "0");
      const h0 = minutos(plano.horaInicio);
      linhas.push([hash(`assunto|${m.nome}|${texto}`), ult, hm(h0) + "–" + hm(Math.min(h0 + 30, 24 * 60 - 1)), PROVA, "Questões", `${m.nome} ${nn} – ${texto}`, SIG[m.nome] + nn, 0, ["P1"]]);
    }));
    const d = new Date(ult + "T12:00"); d.setDate(d.getDate() + 1);
    return {linhas, fim: plano.dataProva || iso(d), siglas: SIG, calendario: true};
  }

  function monta(plano) {
    if (plano && Array.isArray(plano.calendario) && plano.calendario.length) { const r = montaCalendario(plano); if (r) return r; }
    if (plano && plano.super) { const r = montaSuper(plano); if (r) return r; }
    const horas = (plano.horas || []).slice(0, 7).map(h => Math.max(0, Number(h) || 0));
    while (horas.length < 7) horas.push(0);
    const blocosDia = horas.map(h => h > 0 ? Math.max(1, Math.round(h * 60 / BL)) : 0);
    if (!blocosDia.some(Boolean)) throw new Error("Informe as horas de estudo de pelo menos um dia da semana.");
    const PROVA = prova(plano);
    const ms = partes(plano.materias || []);
    const SIG = siglas(ms.map(m => m.nome));
    // fila de cada matéria: peças com o número dentro da matéria e o tamanho em blocos.
    // O id vem da matéria e do texto da peça: tópico sem subtópicos mantém o id de antes.
    const filas = ms.map(m => {
      const vistos = {};
      return {nome: m.nome, grupo: m.grupo, pedido: m.minutos, usado: 0, pend: m.pecas.map((p, i) => {
        const k = (vistos[p.texto] = (vistos[p.texto] || 0) + 1);
        return {tipo: "assunto", num: i + 1, texto: p.texto, blocos: p.blocos, id: hash(`assunto|${m.nome}|${p.texto}${k > 1 ? "|" + k : ""}`)};
      })};
    });
    const total = filas.reduce((s, f) => s + f.pend.length, 0);
    const maior = blocosDia.indexOf(Math.max(...blocosDia)); // dia da semana da revisão e do simulado
    const linhas = [];
    let feitos = 0, nRev = 0, nSim = 0, semana = 0;
    const d = new Date((plano.inicio || iso(new Date())) + "T12:00");
    const horario = (n, i, qtd) => {
      const ini = Math.min(minutos(plano.horaInicio), 24 * 60 - 1 - n * BL);
      return hm(Math.max(0, ini) + i * BL) + "–" + hm(Math.max(0, ini) + (i + qtd) * BL);
    };
    // a matéria mais atrasada em relação ao tempo pedido vai primeiro; em pré-edital, os conhecimentos básicos contam como mais atrasados
    const peso = f => plano.edital === "pre" && f.grupo === "basicos" ? 0.5 : 1;
    const proxima = () => filas.filter(f => f.pend.length).sort((a, b) => peso(a) * (a.usado / (a.pedido || 1)) - peso(b) * (b.usado / (b.pedido || 1)) || filas.indexOf(a) - filas.indexOf(b))[0];
    for (let dias = 0; dias < DIAS_MAX; dias++, d.setDate(d.getDate() + 1)) {
      const ds = diaSemana(d), n = blocosDia[ds], data = iso(d);
      if (ds === 0 && dias > 0) semana++;
      if (!n) continue;
      if (feitos >= total && !filas.some(f => f.pend.length)) {
        linhas.push([hash("fim"), data, horario(n, 0, 1), "Revisão", "Revisão", "Fim da primeira passada do edital – hora de reprogramar a revisão", null, 0, []]);
        return {linhas, fim: data, siglas: SIG};
      }
      if (ds === maior && semana > 0 && semana % 4 === 0 && feitos >= total / 4) {
        nSim++;
        linhas.push([hash("sim|" + nSim), data, horario(n, 0, n), PROVA, "Simulado", `Simulado ${String(nSim).padStart(2, "0")} – no banco de questões`, null, 0, []]);
        continue;
      }
      const revisa = ds === maior && n >= 2;
      let livres = revisa ? n - 1 : n, pos = 0, ultima = null;
      while (livres > 0) {
        const f = proxima();
        if (!f) break;
        const a = f.pend[0];
        let s = a.blocos;
        if (s > livres) {
          if (ultima && livres < Math.ceil(Math.min(s, n) * 0.6)) {
            // o próximo assunto não cabe: o anterior ganha os blocos que sobram, e ele fica para outro dia
            ultima.qtd += livres; ultima.fila.usado += livres * BL;
            ultima.linha[2] = horario(n, ultima.pos, ultima.qtd);
            pos += livres; livres = 0;
            break;
          }
          // o assunto não cabe no dia: o que sobrar vira exercícios do mesmo assunto, logo em seguida
          const resto = s - livres;
          s = livres;
          f.pend.splice(1, 0, {tipo: "extra", num: a.num, texto: a.texto, blocos: resto, id: hash(`extra|${f.nome}|${a.texto}|${a.num}|${resto}`)});
        }
        f.pend.shift();
        f.usado += s * BL;
        const nn = String(a.num).padStart(2, "0");
        const linha = a.tipo === "assunto"
          ? [a.id, data, horario(n, pos, s), PROVA, "Questões", `${f.nome} ${nn} – ${a.texto}`, SIG[f.nome] + nn, 0, ["P1"]]
          : [a.id, data, horario(n, pos, s), "Revisão", "Revisão", `Exercícios – ${f.nome}: ${a.texto}`, null, 0, []];
        linhas.push(linha);
        ultima = {linha, pos, qtd: s, fila: f};
        pos += s; livres -= s;
        if (a.tipo === "assunto") feitos++;
      }
      if (revisa) {
        nRev++;
        linhas.push([hash("rev|" + nRev), data, horario(n, pos, 1), "Revisão", "Revisão", `Revisão semanal ${String(nRev).padStart(2, "0")} – caderno de erros e menores % de acerto`, null, 0, []]);
      }
    }
    throw new Error("O cronograma passou de 5 anos. Aumente as horas de estudo ou diminua o tempo das matérias.");
  }

  const API = {monta, prova, siglas, subtopicos, faseDe, rotinaDoDia};
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.JP_CRONOGRAMA = API;
})(typeof window !== "undefined" ? window : globalThis);
