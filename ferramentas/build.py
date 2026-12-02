#!/usr/bin/env python3
"""Gera o site de estudos (dist/index.html + arquivos de apoio) a partir de src/ e de uma pasta de dados.

Uso:
  python3 ferramentas/build.py                 # usa dados/ se existir dados/concurso.json; senão, exemplo/
  python3 ferramentas/build.py --dados exemplo # força a pasta de dados
  python3 ferramentas/build.py --saida dist    # pasta de saída (padrão: dist)

A pasta de dados tem:
  concurso.json            configuração do concurso (obrigatório; o que faltar vem de PADROES abaixo)
  cronograma.json          blocos de estudo (lista)
  itens.json               itens certo/errado por assunto
  discursivas.json         enunciados de discursiva (opcional)
  discursiva-modelo.json   prova modelo comentada (opcional)
  mapa-mental.json         mapa mental (opcional)
  normas/*.json            normativos para leitura ativa (opcional)
"""
import argparse, copy, datetime, hashlib, json, pathlib, re, shutil, sys, unicodedata

RAIZ = pathlib.Path(__file__).resolve().parent.parent

# Valores-padrão. Tudo aqui pode ser sobrescrito em concurso.json (listas são substituídas inteiras).
PADROES = {
    "id": "plano-estudos",
    "titulo": "Plano de Estudos",
    "selo": "EST",
    "subtitulo": "",
    "concurso": "",
    "cargo": "",
    "banca": "Cebraspe",
    "dataProva": "2099-12-31",
    "provaResumo": "",
    "inicio": None,
    "buscaPlaceholder": "Pesquisar no material…",
    "rodape": "Você marca o progresso aqui. Os recursos com ✦ usam o Claude e gastam o seu limite de uso.",
    "provas": [
        {"id": "P1", "nome": "P1 Básicos", "descricao": "Conhecimentos básicos", "itens": 40, "peso": 1, "minimo": 8},
        {"id": "P2", "nome": "P2 Complementares", "descricao": "Conhecimentos complementares", "itens": 40, "peso": 1, "minimo": 12},
        {"id": "P3", "nome": "P3 Específicos", "descricao": "Conhecimentos específicos", "itens": 90, "peso": 2, "minimo": 54},
    ],
    "minimoObjetivas": 78,
    "duracaoObjetivasMin": 300,
    "fontes": ["QConcursos", "TEC", "Gran", "Outro"],
    "bancoQuestoes": None,
    "pdfjsBase": None,
    "revisaoGeral": None,
    "reforcoMin": 40,
    "tiposErro": ["Não sabia", "Confundi conceitos", "Pegadinha", "Falta de atenção", "Tempo"],
    "srs": {"intervalos": [1, 3, 7, 14, 30, 60], "novosPorDia": 20, "extrasAtencao": 10},
    "revisoesAssunto": [[1, "24h"], [7, "7d"], [14, "14d"], [30, "30d"]],
    "criterios": {"dominado": 0.8, "atencao": 0.6, "amostra": 20, "pesoProprios": 0.5},
    "feynman": {"corte": 6, "revisoes": [3, 7, 10, 14]},
    "normas": {"intervalos": [1, 3, 7, 15, 30, 45]},
    "discursiva": {
        "rotulo": "Discursiva",
        "max": 100,
        "minimo": 50,
        "turno": "",
        "questoes": {
            "1": {"max": 30, "k": 6, "lines": 30, "nome": "Questão 1 · conhecimentos complementares", "curto": "Q1",
                  "tipo": "texto dissertativo", "descricao": "Texto dissertativo a partir de um texto motivador curto."},
            "2": {"max": 70, "k": 14, "lines": 60, "nome": "Questão 2 · situação-problema", "curto": "Q2",
                  "tipo": "situação-problema", "descricao": "Caso longo, com dados e documentos, que pede análise e encaminhamento."},
        },
        "modos": {
            "full": {"lab": "Prova completa", "min": 210, "fases": [["Q2 · leitura do caso e esqueleto", 35], ["Q2 · redação", 80], ["Q1 · leitura e esqueleto", 20], ["Q1 · redação", 40], ["Revisão final das duas", 35]]},
            "q1": {"lab": "Só a Q1", "min": 60, "fases": [["Leitura do comando", 5], ["Esqueleto", 12], ["Redação", 35], ["Revisão", 8]]},
            "q2": {"lab": "Só a Q2", "min": 120, "fases": [["Leitura do caso", 12], ["Esqueleto", 23], ["Redação", 70], ["Revisão", 15]]},
        },
        "provasReais": [],
    },
    "simulados": {"distribuicao": None},
    "urlSite": "",
    "notion": {"revisoes": {"r1": "Rev 24h", "r7": "Rev 7d", "r14": "Rev 14d", "r30": "Rev 30d"}},
    "claude": {
        "modelo": "claude-sonnet-5-5",
        "esforco": "medium",
        "rotulo": "Claude Sonnet 5.5 · esforço médio",
        "rotuloCurto": "Sonnet 5.5 · esforço médio",
        "normasReferencia": "",
        "nivel": "como nas provas mais difíceis da banca para este cargo",
        "paresNormas": "",
        "conceitosVizinhos": "",
        "jurisprudencia": "decisões de tribunais ou enunciados relevantes",
        "doutrina": "autores, manuais ou documentos técnicos de referência",
    },
    # login com Google e dados no Supabase: {"url": ..., "chave": <chave publicável>}; sem ele, o site não pede login
    "nuvem": None,
}

TIPOS = {"Questões", "Discursiva", "Revisão", "Simulado"}


def erro(msg):
    sys.exit("ERRO: " + msg)


def mescla(base, extra):
    out = copy.deepcopy(base)
    for k, v in (extra or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = mescla(out[k], v)
        else:
            out[k] = v
    return out


def ler(p, padrao=None):
    if not p.exists():
        return padrao
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        erro(f"{p}: JSON inválido na linha {e.lineno}, coluna {e.colno}: {e.msg}")


def sigla(materia):
    sem = unicodedata.normalize("NFD", materia).encode("ascii", "ignore").decode()
    ps = [w for w in re.findall(r"[A-Za-z]+", sem) if len(w) > 2] or [sem or "X"]
    return (ps[0][0] + (ps[1][0] if len(ps) > 1 else ps[0][1:2])).upper()


def data_rel(valor, base):
    """'AAAA-MM-DD' fica igual; número inteiro ou '+N' = N dias depois de 'base'."""
    if isinstance(valor, int) or (isinstance(valor, str) and re.fullmatch(r"[+-]?\d+", valor)):
        return (base + datetime.timedelta(days=int(valor))).isoformat()
    return valor


def monta_cronograma(rows, cfg, base):
    ids_prova = [p["id"] for p in cfg["provas"]]
    sched, chaves, ids, notion = [], set(), set(), {}
    for i, r in enumerate(rows, 1):
        onde = f"cronograma.json, bloco {i}"
        r = dict(r)
        if not r.get("data") and r.get("dia") is not None:
            r["data"] = data_rel(int(r["dia"]), base)
        for c in ("data", "horario", "prova", "tipo"):
            if not r.get(c):
                erro(f"{onde}: falta o campo '{c}'")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", r["data"]):
            erro(f"{onde}: data deve ser AAAA-MM-DD")
        if r["tipo"] not in TIPOS:
            erro(f"{onde}: tipo deve ser um de {sorted(TIPOS)}")
        prova = r["prova"]
        if not (prova in ("Discursiva", "Revisão") or any(prova.startswith(p) for p in ids_prova)):
            erro(f"{onde}: prova '{prova}' deve começar com um id de prova ({', '.join(ids_prova)}) ou ser 'Discursiva'/'Revisão'")
        titulo = r.get("titulo")
        chave = r.get("chave")
        if r["tipo"] == "Questões":
            if not titulo:
                if not (r.get("materia") and r.get("subtema")):
                    erro(f"{onde}: bloco de Questões precisa de 'titulo' ou de 'materia' + 'subtema'")
                num = int(r.get("numero") or 1)
                titulo = f"{r['materia']} {num:02d} – {r['subtema']}"
            m = re.match(r"^(.+?) (\d\d) – (.*)$", titulo)
            if not m:
                erro(f"{onde}: título de Questões deve ter o formato 'Matéria NN – subtema' (ex.: 'Direito Administrativo 03 – Atos administrativos')")
            if not chave:
                chave = sigla(m.group(1)) + m.group(2)
            if chave in chaves:
                erro(f"{onde}: chave '{chave}' repetida. Informe 'chave' explicitamente.")
            chaves.add(chave)
        elif not titulo:
            erro(f"{onde}: falta 'titulo'")
        # id estável: o informado, ou os 12 últimos dígitos da página do Notion, ou um hash (mudar data/título muda o hash)
        nid = re.sub(r"[^0-9a-f]", "", str(r.get("notion", "")).lower())
        rid = r.get("id") or (nid[-12:] if len(nid) >= 12 else hashlib.sha1(f"{r['data']}|{r['horario']}|{titulo}".encode()).hexdigest()[:12])
        if rid in ids:
            erro(f"{onde}: id '{rid}' repetido")
        ids.add(rid)
        dn = int(r.get("discursiva") or 0) if r["tipo"] == "Discursiva" else 0
        provas = r.get("provas") or []
        if not isinstance(provas, list) or any(p not in ids_prova for p in provas):
            erro(f"{onde}: 'provas' deve ser uma lista de ids de prova ({', '.join(ids_prova)})")
        sched.append([rid, r["data"], r["horario"], prova, r["tipo"], titulo, chave if r["tipo"] == "Questões" else None, dn, provas])
        if r.get("notion"):
            mat = re.match(r"^(.+?) \d\d – ", titulo)
            notion[rid] = [re.sub(r"[^0-9a-f]", "", r["notion"].lower())[-32:], re.sub(r"[^0-9a-f]", "", str(r.get("notionMateria", "")).lower())[-32:],
                           chave if r["tipo"] == "Questões" else "", r["tipo"], r["data"], mat.group(1) if mat else ""]
    sched.sort(key=lambda x: (x[1], x[2]))
    return sched, notion


def valida_provas(cfg):
    """Várias provas no mesmo site: cada prova pode ter 'data' e 'simulado' próprios; discursivas podem ter 'formatos'."""
    for p in cfg["provas"]:
        if p.get("data") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(p["data"])):
            erro(f"prova {p['id']}: data deve ser AAAA-MM-DD ou null")
        s = p.get("simulado")
        if not s:
            continue
        if s.get("formato") not in ("ME", "CE"):
            erro(f"prova {p['id']}: simulado.formato deve ser ME (múltipla escolha) ou CE (certo ou errado)")
        if s["formato"] == "ME" and not s.get("alternativas"):
            erro(f"prova {p['id']}: simulado de múltipla escolha precisa de 'alternativas'")
        if not s.get("duracaoMin") or not s.get("partes"):
            erro(f"prova {p['id']}: simulado precisa de 'duracaoMin' e 'partes'")
        total = sum(m["n"] for x in s["partes"] for m in x["materias"])
        if total != p["itens"]:
            erro(f"prova {p['id']}: as partes do simulado somam {total} itens, mas a prova tem {p['itens']}")
    for f, F in (cfg["discursiva"].get("formatos") or {}).items():
        F["questoes"] = {str(k): v for k, v in F["questoes"].items()}
        for c in ("max", "minimo", "questoes", "modos"):
            if c not in F:
                erro(f"discursiva.formatos.{f}: falta '{c}'")
        if "full" not in F["modos"]:
            erro(f"discursiva.formatos.{f}: 'modos' precisa de 'full'")
        soma = sum(q["max"] for q in F["questoes"].values())
        if soma != F["max"]:
            erro(f"discursiva.formatos.{f}: as questões somam {soma} pontos, mas 'max' é {F['max']}")


def monta_itens(itens, chaves):
    out = {}
    for k, lista in (itens or {}).items():
        if k.startswith("_"):
            continue
        if k not in chaves:
            print(f"aviso: itens.json tem a chave '{k}', que não existe no cronograma (itens ignorados)")
            continue
        L = []
        for j, it in enumerate(lista):
            if isinstance(it, dict):
                s, a, m, h = it.get("afirmacao") or it.get("s"), it.get("gabarito", it.get("a")), it.get("motivacao") or it.get("m") or "", it.get("dificil") or it.get("h")
            else:
                s, a, m, h = (list(it) + [None, None, None, None])[:4]
            if isinstance(a, str):
                a = a.strip().upper()[:1] == "C"
            if not s or a is None:
                erro(f"itens.json, {k}[{j}]: precisa de afirmação e gabarito")
            L.append([s, 1 if a else 0, m] + ([1] if h else []))
        out[k] = L
    return out


def monta_normas(pasta_dados, saida):
    idx = []
    pn = pasta_dados / "normas"
    (saida / "normas").mkdir(parents=True, exist_ok=True)
    for f in sorted(pn.glob("*.json")) if pn.exists() else []:
        d = ler(f)
        for c in ("id", "sig", "tit", "b"):
            if c not in d:
                erro(f"{f}: falta o campo '{c}'")
        if d["id"] != f.stem:
            erro(f"{f}: o 'id' ({d['id']}) deve ser igual ao nome do arquivo ({f.stem})")
        txt = json.dumps({"id": d["id"], "sig": d["sig"], "tit": d["tit"], "b": d["b"]}, ensure_ascii=False, separators=(",", ":"))
        (saida / "normas" / f.name).write_text(txt, encoding="utf-8")
        idx.append({"id": d["id"], "sig": d["sig"], "tit": d["tit"], "g": d.get("grupo") or d.get("g") or "Normas",
                    "n": len(d["b"]), "h": sum(1 for b in d["b"] if str(b[0]).startswith("h")), "kb": max(1, len(txt.encode()) // 1024)})
    return idx


def js(nome, valor):
    # let, e não const: o portão do login troca estes dados pelos do plano de cada pessoa antes de o app rodar
    return f"let {nome}=" + json.dumps(valor, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ";\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dados")
    ap.add_argument("--saida", default="dist")
    a = ap.parse_args()
    if a.dados:
        pd = (RAIZ / a.dados) if not pathlib.Path(a.dados).is_absolute() else pathlib.Path(a.dados)
    else:
        pd = RAIZ / "dados" if (RAIZ / "dados" / "concurso.json").exists() else RAIZ / "exemplo"
    saida = (RAIZ / a.saida) if not pathlib.Path(a.saida).is_absolute() else pathlib.Path(a.saida)
    if not (pd / "concurso.json").exists():
        erro(f"não achei {pd / 'concurso.json'}")
    cfg = mescla(PADROES, ler(pd / "concurso.json"))
    cfg.pop("_comentario", None)
    # "inicio": "hoje" ou AAAA-MM-DD; datas relativas do cronograma ("dia": N) e "dataProva": "+N" contam a partir dele
    hoje = datetime.date.today()
    base = hoje if cfg.get("inicio") in (None, "hoje") else datetime.date.fromisoformat(cfg["inicio"])
    if cfg.get("inicio") == "hoje":
        cfg["inicio"] = base.isoformat()
    cfg["dataProva"] = data_rel(cfg["dataProva"], base)
    if cfg.get("revisaoGeral"):
        cfg["revisaoGeral"] = data_rel(cfg["revisaoGeral"], base)
    for p in cfg["provas"]:
        if not re.fullmatch(r"P[1-3]", p["id"]):
            erro("cada prova objetiva deve ter id P1, P2 ou P3 (as cores do site são P1–P3)")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(cfg["dataProva"])):
        erro("dataProva deve ser AAAA-MM-DD")
    # chaves numéricas das questões da discursiva viram texto no JSON; o site usa QX[1] e QX[2]
    cfg["discursiva"]["questoes"] = {str(k): v for k, v in cfg["discursiva"]["questoes"].items()}
    valida_provas(cfg)

    sched, notion = monta_cronograma(ler(pd / "cronograma.json", []), cfg, base)
    chaves = {r[6] for r in sched if r[6]}
    cards = monta_itens(ler(pd / "itens.json", {}), chaves)
    provas = ler(pd / "discursivas.json", []) or []
    formatos = cfg["discursiva"].get("formatos") or {}
    for p in provas:
        for c in ("n", "foco", "q1", "q2"):
            if c not in p:
                erro(f"discursivas.json: prova {p.get('n')} sem '{c}'")
        if formatos:
            f = formatos.get(p.get("formato"))
            if not f:
                erro(f"discursivas.json: prova {p['n']} precisa de 'formato', um de {sorted(formatos)}")
            for q in f["questoes"]:
                if f"q{q}" not in p:
                    erro(f"discursivas.json: prova {p['n']} sem 'q{q}', exigida pelo formato {p['formato']}")
    # simulado apontando para matéria que não está no cronograma gera prova sem tópicos
    nomes = {re.match(r"^(.+?) \d\d – ", r[5]).group(1) for r in sched if r[6]}
    for p in cfg["provas"]:
        for x in (p.get("simulado") or {}).get("partes", []):
            for m in x["materias"]:
                for nome in m.get("fontes") or [m["m"]]:
                    if sched and nome not in nomes and not m.get("temas"):
                        print(f"aviso: simulado de {p['id']} cita a matéria '{nome}', que não está no cronograma")
    exemplo = ler(pd / "discursiva-modelo.json")
    mapa = ler(pd / "mapa-mental.json")

    if saida.exists():
        shutil.rmtree(saida)
    saida.mkdir(parents=True)
    lei_idx = monta_normas(pd, saida)
    shutil.copytree(RAIZ / "vendor" / "pdfjs", saida / "vendor")
    shutil.copy(RAIZ / "src" / "favicon.svg", saida / "favicon.svg")  # ícone da aba: o mesmo dado do logo
    shutil.copy(RAIZ / "vendor" / "iframeresizer" / "iframeResizer.min.js", saida / "vendor" / "iframeResizer.min.js")
    if cfg.get("nuvem"):
        if not (cfg["nuvem"].get("url") and cfg["nuvem"].get("chave") and cfg["nuvem"].get("dominioUsuarios")):
            erro("concurso.json: o bloco nuvem precisa de url, chave e dominioUsuarios")
        shutil.copy(RAIZ / "vendor" / "supabase" / "supabase.js", saida / "vendor" / "supabase.js")

    src = RAIZ / "src"
    shell = (src / "shell.html").read_text(encoding="utf-8")
    from html import escape
    troca = {"{{TITULO}}": escape(cfg["titulo"]), "{{SELO}}": escape(cfg["selo"]), "{{SUBTITULO}}": escape(cfg["subtitulo"]),
             "{{BUSCA}}": escape(cfg["buscaPlaceholder"]), "{{RODAPE}}": escape(cfg["rodape"]), "{{ID}}": re.sub(r"[^a-z0-9-]", "", cfg["id"].lower())}
    for k, v in troca.items():
        shell = shell.replace(k, v)
    shell = shell.replace("{{ESTILOS}}", (src / "estilos.css").read_text(encoding="utf-8"))
    dados = (js("CFG", cfg) + js("SCHED", sched) + js("CARDS", cards) + js("PROVAS", provas)
             + "let DISC={};PROVAS.forEach(p=>DISC[p.n]=p);\n" + js("EXEMPLO", exemplo) + js("LEI_IDX", lei_idx) + js("MAPA", mapa))
    # três partes: os dados; o app guardado como texto; o portão do login, que roda o app quando a entrada estiver resolvida
    app = ((src / "app.js").read_text(encoding="utf-8").replace("/*{{TABULEIRO}}*/", (src / "tabuleiro.js").read_text(encoding="utf-8"))
           .replace("/*{{ESTUDO}}*/", (src / "estudo.js").read_text(encoding="utf-8")) + "\n"
           + (src / "mapa.js").read_text(encoding="utf-8") + "\nwindow.__centralRoute();\n")
    if "</script" in app.lower():
        erro("o código do app não pode conter </script>")
    html = (shell + "<script>\n" + dados + "</script>\n"
            + '<script type="text/plain" id="jpApp">\n' + app + "</script>\n"
            + "<script>\n" + "\n".join((src / f).read_text(encoding="utf-8") for f in ("aprendizagem.js", "edital.js", "cronograma-pessoal.js", "assistente.js", "nuvem.js")) + "\n</script>\n")
    (saida / "index.html").write_text(html, encoding="utf-8")
    if notion:
        # mapa usado pela verificação diária (vai para o banco do site como estado/mapa; veja verificacao-diaria/README.md)
        mats = {v[1]: v[5] for v in notion.values() if v[1] and v[5]}
        revs = {f"r{n}": cfg["notion"]["revisoes"].get(f"r{n}") for n, _ in cfg["revisoesAssunto"]}
        mapa_n = {"v": 1, "site": cfg.get("urlSite", ""), "mats": mats, "criterios": cfg["criterios"], "tiposErro": cfg["tiposErro"],
                  "revProps": {k: v for k, v in revs.items() if v},
                  "keys": {v[2]: k for k, v in notion.items() if v[2]},
                  "aulas": {k: v[:5] for k, v in notion.items()}}
        (saida / "estado-mapa.json").write_text(json.dumps(mapa_n, ensure_ascii=False), encoding="utf-8")
    print(f"ok: {saida / 'index.html'} ({len(html.encode()) // 1024} KB) · dados de {pd.name}/ · "
          f"{len(sched)} blocos, {len(chaves)} assuntos, {sum(len(v) for v in cards.values())} itens, "
          f"{len(provas)} discursivas, {len(lei_idx)} normas, mapa {'sim' if mapa else 'não'}")


if __name__ == "__main__":
    main()
