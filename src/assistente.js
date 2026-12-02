// Assistente do primeiro acesso: perguntas em abas, leitura do edital sem IA e ampulheta do tempo de cada matéria.
// O portão do login chama JP_ASSISTENTE.abre({el, aviso, chave, salva}) e recebe o plano pronto (já gravado por salva).
// As respostas ficam num rascunho no navegador (chave), para a pessoa continuar de onde parou se recarregar a página.
(function (raiz) {
  "use strict";
  const BANCAS = [["Cebraspe", "CE"], ["FGV", "ME"], ["FCC", "ME"], ["Vunesp", "ME"], ["Cesgranrio", "ME"], ["IBFC", "ME"], ["Instituto AOCP", "ME"],
    ["Quadrix", "ME"], ["Consulplan", "ME"], ["Idecan", "ME"], ["IADES", "ME"], ["Fundatec", "ME"], ["Outra", ""]];
  const PASSOS = [["concurso", "Avaliação"], ["cargo", "Cargo"], ["banca", "Banca"], ["situacao", "Situação"], ["inicio", "Início"], ["horas", "Horas"], ["edital", "Edital"], ["ampulheta", "Tempo"], ["resumo", "Resumo"]];
  const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const hoje = () => iso(new Date());
  const br = s => String(s || "").split("-").reverse().join("/");
  const num = v => { const n = Number(String(v).replace(",", ".")); return isFinite(n) ? n : 0; };
  const fmtH = h => (Math.round(h * 10) / 10).toString().replace(".", ",");
  const minutos = s => { const [h, m] = String(s || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };

  // assunto com subtópicos aparece em várias linhas na conferência: o tópico e, embaixo, cada subtópico com o número (3.1, 3.2…).
  // Ao seguir, as linhas recuadas ou que começam com número de subtópico voltam para dentro do assunto de cima.
  const sub = a => raiz.JP_CRONOGRAMA ? raiz.JP_CRONOGRAMA.subtopicos(a) : {titulo: a, subs: []};
  const paraLinhas = as => as.flatMap(a => { const x = sub(a); return x.subs.length ? [x.titulo].filter(Boolean).concat(x.subs.map(s => "   " + s)) : [a]; });
  function deLinhas(txt) {
    const out = [];
    String(txt || "").split("\n").forEach(l => {
      const s = l.trim();
      if (!s) return;
      if ((/^\s/.test(l) || /^\d+\.\d+\s/.test(s)) && out.length) out[out.length - 1] = out[out.length - 1].replace(/[.;,]+$/, "") + ". " + s;
      else out.push(s);
    });
    return out;
  }
  const nSubs = as => as.reduce((s, a) => s + sub(a).subs.length, 0);
  const contagem = as => { const n = nSubs(as); return `${as.length} ${as.length === 1 ? "assunto" : "assuntos"}${n ? ` · ${n} subtópicos` : ""}`; };

  // PDF.js do próprio site (dist/vendor); o edital é lido aqui e não sai do computador
  function carregaPdfjs() {
    if (raiz.pdfjsLib) return Promise.resolve(raiz.pdfjsLib);
    return new Promise((ok, no) => {
      const s = document.createElement("script"); s.src = "vendor/pdf.min.js";
      s.onload = () => { raiz.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js"; ok(raiz.pdfjsLib); };
      s.onerror = () => no(new Error("pdfjs")); document.head.appendChild(s);
    });
  }
  async function textoDoPdf(arquivo) {
    const lib = await carregaPdfjs();
    const doc = await lib.getDocument({data: new Uint8Array(await arquivo.arrayBuffer())}).promise;
    const paginas = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      const linhas = [];
      let atual = null, y0 = null, xFim = 0;
      c.items.forEach(it => {
        const x = it.transform[4], y = Math.round(it.transform[5]);
        if (atual === null || Math.abs(y - y0) > 2) { if (atual !== null) linhas.push(atual); atual = it.str; }
        else atual += (x - xFim > 1 && !/\s$/.test(atual) && !/^\s/.test(it.str) ? " " : "") + it.str;
        y0 = y; xFim = x + (it.width || 0);
        if (it.hasEOL) { linhas.push(atual); atual = null; }
      });
      if (atual !== null) linhas.push(atual);
      paginas.push(linhas.join("\n"));
    }
    // páginas separadas por \f: a leitura do edital tira o cabeçalho e o rodapé que se repetem nas bordas das páginas
    return paginas.join("\n\f\n");
  }

  // ampulheta: a areia de baixo cresce com as horas (cheia em 60 h)
  function ampulheta(h, i) {
    const f = Math.max(0, Math.min(1, h / 60)), cima = 26 * (1 - f), baixo = 26 * f;
    return `<svg viewBox="0 0 40 60" aria-hidden="true"><defs><clipPath id="aAmpC${i}"><path d="M8 4h24c0 12-9 18-9 26 0 8 9 14 9 26H8c0-12 9-18 9-26 0-8-9-14-9-26z"/></clipPath></defs>
      <rect x="5" y="2" width="30" height="3" rx="1.5" class="aAmpBase"/><rect x="5" y="55" width="30" height="3" rx="1.5" class="aAmpBase"/>
      <g clip-path="url(#aAmpC${i})"><rect x="0" y="${30 - cima}" width="40" height="${cima}" class="aAmpAreia"/><rect x="0" y="${56 - baixo}" width="40" height="${baixo}" class="aAmpAreia"/></g>
      <path d="M8 4h24c0 12-9 18-9 26 0 8 9 14 9 26H8c0-12 9-18 9-26 0-8-9-14-9-26z" class="aAmpVidro"/></svg>`;
  }

  function abre(o) {
    return new Promise(fim => {
      let R = null;
      try { R = JSON.parse(localStorage.getItem(o.chave) || "null"); } catch (e) {}
      R = Object.assign({passo: 0, concurso: "", cargo: "", banca: "", bancaOutra: "", formato: "", inicio: "", horas: [0, 0, 0, 0, 0, 0, 0],
        horaInicio: "08:00", materias: [], cargoEdital: "", mes: "", texto: "", situacao: "", dataProva: ""}, R || {});
      const guarda = () => { try { localStorage.setItem(o.chave, JSON.stringify(R)); } catch (e) {} };
      o.el.innerHTML = `<div id="assistente" class="assist">
        <ol class="aPassos">${PASSOS.map(([k, n], i) => `<li data-passo="${k}"><span>${i + 1}</span>${n}</li>`).join("")}</ol>
        <div class="aCorpo" id="aCorpo"></div>
        <div class="aBotoes"><button type="button" class="loginBtn" id="aVoltar">Voltar</button><button type="button" class="loginBtn prim" id="aProx">Continuar</button></div></div>`;
      const q = s => o.el.querySelector(s), C = q("#aCorpo");
      const passo = () => PASSOS[R.passo][0];

      // ---------- leitura dos campos de cada aba para R ----------
      function colhe() {
        const v = s => (q(s) || {}).value;
        switch (passo()) {
          case "concurso": R.concurso = (v("#aConcurso") || "").trim(); break;
          case "cargo": R.cargo = (v("#aCargo") || "").trim(); break;
          case "banca": R.banca = v("#aBanca") || ""; R.bancaOutra = (v("#aBancaOutra") || "").trim();
            R.formato = q("#aFormatoME") && q("#aFormatoME").checked ? "ME" : q("#aFormatoCE") && q("#aFormatoCE").checked ? "CE" : ""; break;
          case "situacao": R.situacao = q("#aSitPre") && q("#aSitPre").checked ? "pre" : q("#aSitPos") && q("#aSitPos").checked ? "pos" : ""; R.dataProva = v("#aDataProva") || ""; break;
          case "horas": R.horas = DIAS.map((_, i) => Math.max(0, Math.min(16, num(v("#aH" + i))))); R.horaInicio = v("#aHora") || "08:00"; break;
          case "edital": R.materias = [...o.el.querySelectorAll(".aMat")].map((el, i) => ({
            nome: el.querySelector(".aMatNome").value.trim(), grupo: (R.materias[i] || {}).grupo || "especificos", horas: (R.materias[i] || {}).horas || 0,
            assuntos: deLinhas(el.querySelector(".aMatAss").value)}));
            if (q("#aTexto")) R.texto = q("#aTexto").value; break;
          case "ampulheta": o.el.querySelectorAll(".aAmp").forEach((el, i) => { if (R.materias[i]) R.materias[i].horas = Math.max(0, num(el.querySelector(".aAmpH").value)); }); break;
        }
      }
      // ---------- conferência de cada aba ----------
      function erro() {
        switch (passo()) {
          case "concurso": return R.concurso.length >= 2 ? "" : "Preencha o nome da avaliação.";
          case "cargo": return !R.cargo || R.cargo.length >= 3 ? "" : "Escreva o cargo como está no edital, ou deixe em branco se a prova não tem cargo.";
          case "situacao": return !R.situacao ? "Diga se o edital já foi publicado." : R.dataProva && R.dataProva < hoje() ? "A data da avaliação já passou. Corrija ou deixe em branco." : "";
          case "banca": return R.banca && (R.banca !== "Outra" || R.bancaOutra) && R.formato ? "" : "Escolha a banca e o tipo de questão.";
          case "inicio": return R.inicio && R.inicio >= hoje() ? "" : "Escolha no calendário o dia em que vai começar.";
          case "horas": {
            if (!R.horas.some(h => h > 0)) return "Informe as horas de estudo de pelo menos um dia.";
            const maior = Math.max(...R.horas);
            return minutos(R.horaInicio) + maior * 60 <= 24 * 60 ? "" : `Com início às ${R.horaInicio}, o dia de ${fmtH(maior)} h passa da meia-noite. Comece mais cedo ou estude menos nesse dia.`;
          }
          case "edital": return R.materias.length && R.materias.every(m => m.nome && m.assuntos.length) ? "" : "Envie o edital ou cole o conteúdo. Cada matéria precisa de nome e de pelo menos um assunto.";
          case "ampulheta": return R.materias.every(m => m.horas >= 1) ? "" : "Cada matéria precisa de pelo menos 1 hora.";
        }
        return "";
      }
      const plano = () => ({versao: 1, concurso: R.concurso, cargo: R.cargo, banca: R.banca === "Outra" ? R.bancaOutra : R.banca, formato: R.formato,
        inicio: R.inicio, horaInicio: R.horaInicio, horas: R.horas.slice(), cargoEdital: R.cargoEdital, edital: R.situacao || "pos", dataProva: R.dataProva || null,
        materias: R.materias.map(m => ({nome: m.nome, grupo: m.grupo || "especificos", horas: m.horas, assuntos: m.assuntos.slice()}))});

      // ---------- desenho de cada aba ----------
      function calendario() {
        const mes = R.mes || (R.inicio || hoje()).slice(0, 7), [a, m] = mes.split("-").map(Number);
        const d1 = new Date(a, m - 1, 1), vazios = (d1.getDay() + 6) % 7, nDias = new Date(a, m, 0).getDate(), h = hoje();
        let cel = "";
        for (let i = 0; i < vazios; i++) cel += "<span></span>";
        for (let d = 1; d <= nDias; d++) { const ds = iso(new Date(a, m - 1, d)); cel += `<button type="button" data-dia="${ds}" ${ds < h ? "disabled" : ""} class="${ds === R.inicio ? "on" : ""}${ds === h ? " hoje" : ""}">${d}</button>`; }
        return `<div class="aCal"><div class="aCalTopo"><button type="button" id="aMesAnt" aria-label="Mês anterior" ${mes <= h.slice(0, 7) ? "disabled" : ""}>‹</button>
          <b>${MESES[m - 1].charAt(0).toUpperCase() + MESES[m - 1].slice(1)} de ${a}</b><button type="button" id="aMesProx" aria-label="Próximo mês">›</button></div>
          <div class="aCalSem">${["S", "T", "Q", "Q", "S", "S", "D"].map(x => `<span>${x}</span>`).join("")}</div><div class="aCalDias">${cel}</div></div>
          <p class="aDica">${R.inicio ? `Começo em ${br(R.inicio)}.` : "Clique no dia em que vai começar."}</p>`;
      }
      function ligaCalendario() {
        const muda = k => { const [a, m] = (R.mes || (R.inicio || hoje()).slice(0, 7)).split("-").map(Number); const d = new Date(a, m - 1 + k, 1); R.mes = iso(d).slice(0, 7); guarda(); desenha(); };
        q("#aMesAnt").onclick = () => muda(-1); q("#aMesProx").onclick = () => muda(1);
        o.el.querySelectorAll(".aCalDias button[data-dia]").forEach(b => b.onclick = () => { R.inicio = b.dataset.dia; guarda(); desenha(); });
      }
      function totalSemana() { const t = DIAS.map((_, i) => Math.max(0, num((q("#aH" + i) || {}).value))).reduce((s, h) => s + h, 0); q("#aTotal").textContent = `${fmtH(t)} h por semana`; }
      function listaMaterias() {
        return R.materias.map((m, i) => `<div class="aMat"><div class="aMatTopo"><input class="aMatNome" value="${esc(m.nome)}" aria-label="Nome da matéria">
          <span class="aGrupo">${m.grupo === "basicos" ? "básicos" : "específicos"}</span><button type="button" class="aMatRem" data-i="${i}">Tirar</button></div>
          <textarea class="aMatAss" rows="${Math.min(10, Math.max(2, paraLinhas(m.assuntos).length))}" aria-label="Assuntos, um por linha; subtópicos embaixo do assunto">${esc(paraLinhas(m.assuntos).join("\n"))}</textarea>
          <small class="aDica">${contagem(m.assuntos)}. Um assunto por linha; os subtópicos ficam embaixo do assunto, começando pelo número (3.1, 3.2).</small></div>`).join("");
      }
      function ligaMaterias() {
        o.el.querySelectorAll(".aMatRem").forEach(b => b.onclick = () => { colhe(); R.materias.splice(+b.dataset.i, 1); guarda(); q("#aMats").innerHTML = listaMaterias(); ligaMaterias(); });
      }
      function processa(texto, cargo) {
        const st = q("#aEditalSt"), cs = q("#aCargos");
        cs.innerHTML = "";
        if (texto.replace(/\s/g, "").length < 30) {
          st.textContent = "Não encontrei texto neste PDF. Ele pode ser uma imagem escaneada. Cole abaixo o conteúdo programático do seu cargo.";
          q("#aColar").hidden = false; return;
        }
        R.texto = texto;
        const r = raiz.JP_EDITAL.leEdital(texto, cargo);
        if (r.ok) {
          R.materias = r.materias.map(m => ({nome: m.nome, grupo: m.grupo, assuntos: m.assuntos, horas: 0}));
          R.cargoEdital = r.cargo || cargo;
          st.textContent = r.cargo ? `Achei o cargo ${r.cargo}: ${r.materias.length} matérias. Confira e corrija abaixo antes de seguir.` : `Achei ${r.materias.length} matérias. Confira e corrija abaixo antes de seguir.`;
        } else if (r.cargos.length) {
          st.textContent = `Não achei o cargo “${cargo}” no edital. Escolha o cargo certo:`;
          cs.innerHTML = r.cargos.map(c => `<button type="button" class="aCargoOp">${esc(c)}</button>`).join("");
          cs.querySelectorAll(".aCargoOp").forEach(b => b.onclick = () => processa(R.texto, b.textContent));
          R.materias = [];
        } else {
          st.textContent = "Não achei o conteúdo programático. Cole abaixo o texto das matérias do seu cargo.";
          q("#aColar").hidden = false; R.materias = [];
        }
        guarda(); q("#aMats").innerHTML = listaMaterias(); ligaMaterias();
      }
      function resumo() {
        const p = plano(), horas = p.horas.reduce((s, h) => s + h, 0), nA = p.materias.reduce((s, m) => s + m.assuntos.length, 0), tot = p.materias.reduce((s, m) => s + m.horas, 0);
        const nS = p.materias.reduce((s, m) => s + nSubs(m.assuntos), 0);
        let fimTxt;
        try { const f = raiz.JP_CRONOGRAMA.monta(p).fim; fimTxt = `A primeira passada termina em ${br(f)}.` + (p.dataProva && f > p.dataProva ? ` Isso é depois da avaliação (${br(p.dataProva)}): aumente as horas de estudo ou diminua o tempo das matérias.` : ""); } catch (e) { fimTxt = e.message; }
        const fmt = p.formato === "ME" ? "múltipla escolha" : "certo ou errado";
        return `<h2 class="aTit">Confira e gere o seu cronograma</h2><dl class="aResumo" id="aResumo">
          <dt>Avaliação</dt><dd>${esc(p.concurso)}</dd>${p.cargo ? `<dt>Cargo</dt><dd>${esc(p.cargo)}</dd>` : ""}
          <dt>Edital</dt><dd>${p.edital === "pre" ? "pré-edital" : "publicado"}${p.dataProva ? ` · avaliação em ${br(p.dataProva)}` : ""}</dd>
          <dt>Banca</dt><dd>${esc(p.banca)} · ${fmt}</dd><dt>Início</dt><dd>${br(p.inicio)}</dd>
          <dt>Horas</dt><dd>${fmtH(horas)} h por semana, a partir das ${esc(p.horaInicio)}</dd>
          <dt>Edital</dt><dd>${p.materias.length} matérias · ${nA} assuntos${nS ? ` · ${nS} subtópicos` : ""} · ${fmtH(tot)} h no total</dd></dl>
          <p class="aFim">${esc(fimTxt)}</p><button type="button" class="loginBtn prim" id="aGerar">Gerar meu cronograma</button>`;
      }
      function desenha() {
        o.el.querySelectorAll(".aPassos li").forEach((li, i) => { li.classList.toggle("on", i === R.passo); li.classList.toggle("feito", i < R.passo); });
        q("#aVoltar").hidden = R.passo === 0; q("#aProx").hidden = passo() === "resumo";
        switch (passo()) {
          case "concurso": C.innerHTML = `<h2 class="aTit">Qual é a avaliação?</h2><p class="aDica">Concurso, vestibular, OAB, certificação, processo seletivo ou prova da faculdade. Por exemplo: SEFAZ-DF 2026, Fuvest 2027, Exame da OAB.</p>
            <input id="aConcurso" class="aIn" value="${esc(R.concurso)}" autocomplete="off">`; break;
          case "cargo": C.innerHTML = `<h2 class="aTit">Qual é o cargo ou a área?</h2><p class="aDica">Escreva exatamente como está no edital: é com esse nome que o site acha as matérias. Se a sua prova não tem cargo, deixe em branco.</p>
            <input id="aCargo" class="aIn" value="${esc(R.cargo)}" autocomplete="off">`; break;
          case "banca": C.innerHTML = `<h2 class="aTit">Qual é a banca ou a instituição?</h2><p class="aDica">Ela define como as suas questões são avaliadas.</p>
            <select id="aBanca" class="aIn"><option value="">Escolha a banca</option>${BANCAS.map(([b]) => `<option ${b === R.banca ? "selected" : ""}>${b}</option>`).join("")}</select>
            <input id="aBancaOutra" class="aIn" placeholder="Nome da banca" value="${esc(R.bancaOutra)}" ${R.banca === "Outra" ? "" : "hidden"}>
            <div class="aFmt"><label><input type="radio" name="aFmt" id="aFormatoCE" ${R.formato === "CE" ? "checked" : ""}> Certo ou errado: cada erro anula um acerto</label>
            <label><input type="radio" name="aFmt" id="aFormatoME" ${R.formato === "ME" ? "checked" : ""}> Múltipla escolha: conta a porcentagem de acerto</label></div>`;
            q("#aBanca").onchange = () => { const b = BANCAS.find(x => x[0] === q("#aBanca").value); q("#aBancaOutra").hidden = !b || b[0] !== "Outra";
              if (b && b[1]) { q("#aFormato" + b[1]).checked = true; } colhe(); guarda(); }; break;
          case "situacao": C.innerHTML = `<h2 class="aTit">Você está estudando com edital publicado ou em pré-edital?</h2>
            <div class="aFmt"><label><input type="radio" name="aSit" id="aSitPos" ${R.situacao === "pos" ? "checked" : ""}> Pós-edital (edital publicado)</label>
            <label><input type="radio" name="aSit" id="aSitPre" ${R.situacao === "pre" ? "checked" : ""}> Pré-edital</label></div>
            <p class="aDica">Em pré-edital, o cronograma adianta os conhecimentos básicos, que costumam se repetir. Com o edital publicado, segue o conteúdo e o tempo de cada matéria.</p>
            <label class="aHr aHoraIni"><span>Data da avaliação</span><input id="aDataProva" type="date" min="${hoje()}" value="${esc(R.dataProva)}"></label>
            <p class="aDica">Opcional. Com a data, o resumo avisa se o plano termina depois da prova.</p>`; break;
          case "inicio": C.innerHTML = `<h2 class="aTit">Quando você quer começar?</h2>${calendario()}`; ligaCalendario(); break;
          case "horas": C.innerHTML = `<h2 class="aTit">Quanto tempo você tem para estudar?</h2><p class="aDica">Horas por dia. Deixe 0 nos dias de folga.</p>
            <div class="aHoras">${DIAS.map((d, i) => `<label class="aHr"><span>${d}</span><input id="aH${i}" type="number" min="0" max="16" step="0.5" inputmode="decimal" value="${R.horas[i] || 0}"> h</label>`).join("")}</div>
            <label class="aHr aHoraIni"><span>Começo às</span><input id="aHora" type="time" value="${esc(R.horaInicio)}"></label><p class="aTot" id="aTotal"></p>`;
            o.el.querySelectorAll(".aHoras input").forEach(i => i.oninput = totalSemana); totalSemana(); break;
          case "edital": C.innerHTML = `<h2 class="aTit">Envie o edital</h2><p class="aDica">O site lê o PDF aqui mesmo, no seu computador, ${R.cargo ? `procura o cargo “${esc(R.cargo)}”` : "procura o conteúdo programático"} e lista as matérias, os assuntos e os subassuntos. Confira tudo antes de seguir.</p>
            <div class="aArqs"><label class="loginBtn aArquivo">Escolher o PDF do edital<input id="aPdf" type="file" accept="application/pdf,.pdf" hidden></label>
            <button type="button" class="aLink" id="aColarBtn">ou cole o conteúdo programático</button></div>
            <div id="aColar" ${R.texto && !R.materias.length ? "" : "hidden"}><textarea id="aTexto" class="aIn" rows="7" placeholder="Cole aqui o conteúdo programático do seu cargo">${esc(R.texto)}</textarea>
            <button type="button" class="loginBtn" id="aLer">Ler o texto</button></div>
            <p class="aSt" id="aEditalSt" role="status"></p><div class="aCargos" id="aCargos"></div><div id="aMats">${listaMaterias()}</div>
            <button type="button" class="aLink" id="aMatNova">+ Incluir matéria</button>`;
            ligaMaterias();
            q("#aColarBtn").onclick = () => { q("#aColar").hidden = false; q("#aTexto").focus(); };
            q("#aLer").onclick = () => processa(q("#aTexto").value, R.cargo);
            q("#aMatNova").onclick = () => { colhe(); R.materias.push({nome: "Nova matéria", grupo: "especificos", assuntos: [], horas: 0}); guarda(); q("#aMats").innerHTML = listaMaterias(); ligaMaterias(); };
            q("#aPdf").onchange = async () => { const f = q("#aPdf").files[0]; if (!f) return; const st = q("#aEditalSt"); st.textContent = "Lendo o edital…";
              try { processa(await textoDoPdf(f), R.cargo); } catch (e) { st.textContent = "Não consegui abrir este PDF. Cole abaixo o conteúdo programático do seu cargo."; q("#aColar").hidden = false; } };
            break;
          case "ampulheta":
            // sugestão: 1 h 30 por assunto e mais 30 min por subtópico além do primeiro
            R.materias.forEach(m => { if (!m.horas) m.horas = Math.max(2, Math.round(m.assuntos.reduce((s, a) => s + 1.5 + 0.5 * Math.max(0, sub(a).subs.length - 1), 0))); });
            C.innerHTML = `<h2 class="aTit">Quanto tempo para cada matéria?</h2><p class="aDica">Horas para estudar cada matéria do começo ao fim. A sugestão vem do número de assuntos e subtópicos.</p>
              <div class="aAmps">${R.materias.map((m, i) => `<div class="aAmp" data-materia="${esc(m.nome)}"><span class="aAmpSvg">${ampulheta(m.horas, i)}</span>
              <div class="aAmpTxt"><b>${esc(m.nome)}</b><small>${contagem(m.assuntos)}</small></div>
              <div class="aAmpCtl"><button type="button" class="aAmpMenos" aria-label="Menos uma hora">−</button><input class="aAmpH" type="number" min="1" max="500" value="${m.horas}" aria-label="Horas de ${esc(m.nome)}"><span>h</span><button type="button" class="aAmpMais" aria-label="Mais uma hora">+</button></div></div>`).join("")}</div>
              <p class="aTot" id="aAmpTot"></p>`;
            const total = () => { colhe(); const t = R.materias.reduce((s, m) => s + m.horas, 0), sem = R.horas.reduce((s, h) => s + h, 0);
              q("#aAmpTot").textContent = `Total: ${fmtH(t)} h${sem ? ` · cerca de ${Math.ceil(t / sem)} semanas com ${fmtH(sem)} h por semana` : ""}`;
              o.el.querySelectorAll(".aAmp").forEach((el, i) => { el.querySelector(".aAmpSvg").innerHTML = ampulheta(R.materias[i].horas, i); }); guarda(); };
            o.el.querySelectorAll(".aAmp").forEach(el => {
              const inp = el.querySelector(".aAmpH");
              el.querySelector(".aAmpMais").onclick = () => { inp.value = Math.min(500, num(inp.value) + 1); total(); };
              el.querySelector(".aAmpMenos").onclick = () => { inp.value = Math.max(1, num(inp.value) - 1); total(); };
              inp.oninput = total;
            });
            total(); break;
          case "resumo": C.innerHTML = resumo();
            q("#aGerar").onclick = async () => {
              const b = q("#aGerar"); b.disabled = true; o.aviso("");
              const p = Object.assign(plano(), {prontoEm: hoje()});
              try { raiz.JP_CRONOGRAMA.monta(p); await o.salva(p); }
              catch (e) { b.disabled = false; o.aviso(e && e.message && !/fetch|network/i.test(e.message) ? e.message : "Não consegui gravar o seu plano. Confira a internet e tente de novo."); return; }
              try { localStorage.removeItem(o.chave); } catch (e) {}
              fim(p);
            }; break;
        }
        const f = C.querySelector("input:not([type=file]):not([type=radio]),select"); if (f && passo() !== "horas") f.focus();
      }
      q("#aProx").onclick = () => { colhe(); const e = erro(); if (e) { o.aviso(e); return; } o.aviso(""); R.passo = Math.min(PASSOS.length - 1, R.passo + 1); guarda(); desenha(); };
      q("#aVoltar").onclick = () => { colhe(); o.aviso(""); if (R.passo > 0) { R.passo--; guarda(); desenha(); } };
      o.el.addEventListener("keydown", ev => { if (ev.key === "Enter" && ev.target.matches("input.aIn")) { ev.preventDefault(); q("#aProx").click(); } });
      desenha();
    });
  }

  const API = {abre, textoDoPdf};
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.JP_ASSISTENTE = API;
})(typeof window !== "undefined" ? window : globalThis);
