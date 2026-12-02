// Leitura do edital, sem IA: recebe o texto do edital (do PDF ou colado) e o cargo como a pessoa digitou,
// acha o cargo no conteúdo programático, separa conhecimentos básicos e específicos e lista matérias e assuntos.
// O resultado é sempre conferido pela pessoa antes de virar cronograma. Funciona no navegador (window.JP_EDITAL) e no Node.
(function (raiz) {
  "use strict";
  const MAIUSC = "A-ZÁÉÍÓÚÂÊÔÃÕÇÀÜ";
  const PEQUENAS = new Set(["de", "da", "do", "das", "dos", "e", "em", "a", "o", "as", "os", "para", "por", "com", "na", "no", "nas", "nos", "à", "às", "ao", "aos"]);

  function normaliza(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();
  }
  const ehCaixaAlta = s => /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(s) && s === s.toUpperCase();
  function titulo(s) {
    if (!ehCaixaAlta(s)) return s.trim();
    return s.toLowerCase().split(/(\s+|-)/).map((p, i) => (i && PEQUENAS.has(p)) || /^(\s+|-)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)).join("").trim();
  }

  // linha que é só número de página ou a marca "Realização:" do cabeçalho da banca
  const ehLixoDePagina = l => /^(p[áa]gina|p[áa]g\.?)\s*\d+(\s*(de|\/)\s*\d+)?$/i.test(l) || /^realiza[çc][ãa]o:?$/i.test(l);
  const forma = l => normaliza(l).replace(/\d+/g, "#");

  // cabeçalho e rodapé: linhas das bordas de página (as 6 de cima e as 4 de baixo) que se repetem em pelo menos metade das páginas.
  // O PDF chega com as páginas separadas por \f; texto colado não tem páginas e só perde as linhas de número de página.
  function semCabecalho(paginas) {
    if (paginas.length < 2) return new Set();
    const conta = {};
    paginas.forEach(P => { new Set(P.slice(0, 6).concat(P.slice(-4)).map(forma)).forEach(f => { conta[f] = (conta[f] || 0) + 1; }); });
    const min = Math.max(2, Math.ceil(paginas.length / 2));
    return new Set(Object.keys(conta).filter(f => conta[f] >= min && f.length > 2));
  }

  // linhas limpas; palavra quebrada com hífen no fim da linha é emendada com a próxima e o hífen fica
  // (nos editais, o hífen no fim da linha é de palavra composta: contábil-financeiro, cartão-resposta)
  function linhas(texto) {
    const paginas = String(texto || "").replace(/\r/g, "").split("\f")
      .map(P => P.split("\n").map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean));
    const cab = semCabecalho(paginas);
    const L = [];
    paginas.forEach(P => {
      const borda = new Set(P.slice(0, 6).concat(P.slice(-4)));
      P.forEach(l => { if (!ehLixoDePagina(l) && !(borda.has(l) && cab.has(forma(l)))) L.push(l); });
    });
    const out = [];
    L.forEach(l => {
      const ant = out[out.length - 1];
      if (ant && /[a-zà-ü]-$/.test(ant) && /^[a-zà-ü]/.test(l)) out[out.length - 1] = ant + l;
      else out.push(l);
    });
    return out;
  }

  const N = linhas => linhas.map(normaliza);
  const ehAncora = n => /conteudos? programaticos?|objetos de avaliacao/.test(n);
  const ehBasicos = n => /^(\d+(\.\d+)*\s*)?conhecimentos (basicos|gerais|comuns)\b/.test(n);
  const ehEspecificos = n => /^(\d+(\.\d+)*\s*)?conhecimentos especificos\b/.test(n);
  const ehCargoLinha = n => /^cargo\b/.test(n);
  const ehAnexo = n => /^anexo\b/.test(n);
  const ehSecaoNumerada = l => /^\d+(\.\d+)+\s/.test(l) || /^\d+\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ ]{4,}$/.test(l);
  // linha que começa com o próximo número da lista (4.2 depois de 4.1, 5.1 depois de 5) continua a matéria; não é seção do edital
  function continuaLista(l, txt) {
    const m = l.match(/^(\d+(?:\.\d+)+)\s/);
    if (!m) return false;
    const ps = m[1].split("."), ult = +ps.pop(), ant = ult > 1 ? ps.concat(ult - 1).join(".") : ps.join(".");
    return new RegExp(`(?:^|\\s)${ant.replace(/\./g, "\\.")}\\s`).test(txt);
  }
  const nomeDoCargo = l => l.replace(/^cargo\s*\d*\s*[:–-]?\s*/i, "").trim();

  // início do conteúdo programático: um ANEXO que o cita; senão, a última linha curta que o cita
  function ancora(n) {
    let ix = -1;
    n.forEach((x, i) => { if (ehAnexo(x) && ehAncora(x)) ix = ix < 0 ? i : ix; });
    if (ix >= 0) return ix;
    n.forEach((x, i) => { if (ehAncora(x) && x.length < 120) ix = i; });
    return ix;
  }

  // cargo digitado: procura numa janela de até 3 linhas a partir de cada linha, preferindo títulos de cargo
  function achaCargo(L, n, ini, alvo) {
    const cands = [];
    for (let i = Math.max(0, ini); i < L.length; i++) {
      let junto = "", fim = i;
      for (let j = i; j < Math.min(L.length, i + 3); j++) {
        junto = junto ? junto + " " + n[j] : n[j];
        const p = junto.indexOf(alvo);
        if (p >= 0 && p < n[i].length) { fim = j; cands.push({i, fim, titulo: ehCargoLinha(n[i]) || junto.length - alvo.length < 25}); break; }
      }
    }
    return cands.find(c => c.titulo) || cands[0] || null;
  }

  // lista de cargos para a pessoa escolher quando o digitado não foi achado
  function cargos(L) {
    const vistos = new Set(), out = [];
    L.forEach((l, i) => {
      if (!ehCargoLinha(normaliza(l))) return;
      // nome quebrado: a linha seguinte, em maiúsculas e sem dois-pontos, ainda é o nome do cargo
      const prox = L[i + 1] || "", np = normaliza(prox);
      const junta = ehCaixaAlta(prox) && prox.length < 60 && !prox.includes(":") && !ehCargoLinha(np) && !ehBasicos(np) && !ehEspecificos(np) && !ehAnexo(np) && !/^\d/.test(prox);
      const c = nomeDoCargo(junta ? l + " " + prox : l);
      const k = normaliza(c);
      if (c.length < 3 || /^requisito/.test(k) || vistos.has(k)) return;
      vistos.add(k); out.push(c);
    });
    if (!out.length) L.forEach(l => { if (/\s[–-]\s/.test(l) && l.length < 90 && !l.includes(":") && !ehAnexo(normaliza(l))) { const k = normaliza(l); if (!vistos.has(k)) { vistos.add(k); out.push(l); } } });
    return out.slice(0, 40);
  }

  // assuntos de uma matéria: itens numerados 1, 2, 3… (subitens ficam dentro do item) ou frases separadas por ponto e ponto e vírgula
  function assuntos(txt) {
    const t = txt.replace(/\s+/g, " ").trim();
    const re = new RegExp(`(?:^|\\s)(\\d{1,2})\\s+(?=[${MAIUSC}])`, "g");
    const pos = [];
    let m, esperado = 1;
    while ((m = re.exec(t))) {
      if (+m[1] === esperado) { pos.push({n: esperado, ini: m.index + m[0].length, mark: m.index}); esperado++; }
    }
    let partes;
    if (pos.length >= 1 && pos[0].mark <= 2) partes = pos.map((p, k) => t.slice(p.ini, k + 1 < pos.length ? pos[k + 1].mark : t.length));
    else partes = t.split(new RegExp(`;\\s*|\\.\\s+(?=[${MAIUSC}0-9(])`));
    return partes.map(s => s.trim().replace(/[.;,]+$/, "").trim()).filter(s => s.length > 1);
  }

  // matérias de um trecho: "MATÉRIA: assuntos" na mesma linha, ou o nome da matéria numa linha própria
  function materias(L, grupo) {
    const out = [];
    let atual = null;
    const fecha = () => { if (atual) { const a = assuntos(atual.txt); if (a.length) out.push({nome: titulo(atual.nome), grupo, assuntos: a}); } atual = null; };
    for (let i = 0; i < L.length; i++) {
      const l = L[i], n = normaliza(l);
      if (atual && continuaLista(l, atual.txt)) { atual.txt += " " + l; continue; }
      if (ehBasicos(n) || ehEspecificos(n) || ehCargoLinha(n) || ehAnexo(n) || ehAncora(n) || ehSecaoNumerada(l)) { fecha(); continue; }
      const m = l.match(new RegExp(`^([${MAIUSC}][^:]{2,160}?):\\s*(.*)$`));
      // "Nome da matéria: 1 Primeiro assunto" é matéria mesmo com número de lei ou palavra minúscula no nome
      const abreLista = m && /^1\s+\S/.test(m[2]) && m[1].split(/\s+/).length <= 20;
      const nomeOk = m && (abreLista || (m[1].length <= 90 && m[1].split(/\s+/).length <= 10 && !/\d/.test(m[1])
        && (ehCaixaAlta(m[1]) || /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][^\s]*(\s+([a-zà-ü]{1,3}|para|pela|pelo|pelas|pelos|sobre|entre|[A-ZÁÉÍÓÚÂÊÔÃÕÇ][^\s]*))*$/.test(m[1]))));
      if (nomeOk && (!atual || /[.;:)]$/.test(L[i - 1] || ".") || ehCaixaAlta(m[1]))) { fecha(); atual = {nome: m[1], txt: m[2]}; continue; }
      const ant = L[i - 1] || "";
      const proprio = l.length <= 70 && new RegExp(`^[${MAIUSC}]`).test(l) && !/[.;:,]$/.test(l) && !l.includes(":") && i + 1 < L.length
        && (!atual || /[.;)]$/.test(ant) || atual.txt === "");
      if (proprio) { fecha(); atual = {nome: l, txt: ""}; continue; }
      if (atual) atual.txt += (atual.txt ? " " : "") + l;
    }
    fecha();
    return out;
  }

  function leEdital(texto, cargo) {
    const L = linhas(texto);
    const vazio = {ok: false, cargo: null, materias: [], cargos: []};
    if (!L.length) return vazio;
    const n = N(L), alvo = normaliza(cargo);
    const ini = ancora(n);
    // sem cargo (conteúdo colado): o texto inteiro é o programa
    if (!alvo) {
      const ms = materias(L.slice(ini + 1), "especificos");
      return ms.length ? {ok: true, cargo: null, materias: ms, cargos: []} : vazio;
    }
    const c = achaCargo(L, n, ini, alvo) || (ini > 0 ? achaCargo(L, n, 0, alvo) : null);
    if (!c) return {ok: false, cargo: null, materias: [], cargos: cargos(L)};
    const tituloCargo = nomeDoCargo(L.slice(c.i, c.fim + 1).join(" "));
    // fim do trecho do cargo: próximo título de cargo, do mesmo jeito que o achado, ou o próximo anexo
    const comCargo = ehCargoLinha(n[c.i]);
    let fim = L.length;
    for (let i = c.fim + 1; i < L.length; i++) {
      if (ehAnexo(n[i]) || (comCargo && ehCargoLinha(n[i])) || (!comCargo && /\s-\s/.test(n[i]) && L[i].length < 90 && !L[i].includes(":"))) { fim = i; break; }
    }
    const trecho = L.slice(c.fim + 1, fim), nt = N(trecho);
    const ib = nt.findIndex(ehBasicos), ie = nt.findIndex(ehEspecificos);
    let basicos = [], especificos;
    if (ib >= 0) {
      basicos = materias(trecho.slice(ib + 1, ie > ib ? ie : trecho.length), "basicos");
      especificos = ie > ib ? materias(trecho.slice(ie + 1), "especificos") : [];
    } else {
      especificos = materias(ie >= 0 ? trecho.slice(ie + 1) : trecho, "especificos");
      // básicos comuns a todos os cargos: o último bloco de conhecimentos básicos antes do cargo
      let b = -1;
      for (let i = Math.max(0, ini); i < c.i; i++) if (ehBasicos(n[i])) b = i;
      if (b >= 0) {
        let e = c.i;
        for (let i = b + 1; i < c.i; i++) if (ehEspecificos(n[i]) || ehCargoLinha(n[i])) { e = i; break; }
        basicos = materias(L.slice(b + 1, e), "basicos");
      }
    }
    const ms = basicos.concat(especificos);
    return {ok: ms.length > 0, cargo: tituloCargo, materias: ms, cargos: ms.length ? [] : cargos(L)};
  }

  const API = {leEdital, normaliza, cargos: t => cargos(linhas(t))};
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.JP_EDITAL = API;
})(typeof window !== "undefined" ? window : globalThis);
