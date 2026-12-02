#!/usr/bin/env python3
"""Converte o texto de uma norma (.txt, um dispositivo por linha) no formato usado pela aba Normativos.

Uso:
  python3 ferramentas/norma_txt_para_json.py lei.txt --id l9784 --sig "Lei nº 9.784/1999" \
      --tit "Processo administrativo federal" --grupo "Direito Administrativo" --saida dados/normas

Formato gerado: {"id", "sig", "tit", "grupo", "b": [[tipo, texto, meta?], ...]}
  tipo "h"  = título, capítulo, seção (vira pasta recolhível no site)
  tipo "p"  = dispositivo (artigo, parágrafo, inciso, alínea, texto comum)
  meta.lv   = recuo: 0 artigo · 1 parágrafo/inciso do caput · 2 inciso de parágrafo/alínea · 3 item
Dica: copie o texto compilado da fonte oficial, cole num .txt e confira se cada dispositivo ficou numa linha.
"""
import argparse, json, pathlib, re

CAB = re.compile(r"^(PARTE|LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O)\b", re.I)
ART = re.compile(r"^Art\.\s*\d", re.I)
PAR = re.compile(r"^(§\s*\d|Par[áa]grafo [úu]nico)", re.I)
INC = re.compile(r"^[IVXLCDM]+\s*[-–—]\s", re.I)
ALI = re.compile(r"^[a-z]\)\s")
ITEM = re.compile(r"^\d+(\.|\))\s")


def converte(linhas):
    b, nivel_pai = [], 0
    i = 0
    while i < len(linhas):
        t = linhas[i].strip()
        i += 1
        if not t:
            continue
        if CAB.match(t):
            # junta o nome do capítulo/seção quando ele vem na linha seguinte, em maiúsculas
            if i < len(linhas) and linhas[i].strip() and linhas[i].strip().upper() == linhas[i].strip() and not ART.match(linhas[i].strip()):
                t = f"{t} – {linhas[i].strip()}"
                i += 1
            b.append(["h", t])
            continue
        if ART.match(t):
            b.append(["p", t, {"lv": 0}]); nivel_pai = 0
        elif PAR.match(t):
            b.append(["p", t, {"lv": 1}]); nivel_pai = 1
        elif INC.match(t):
            b.append(["p", t, {"lv": 1 if nivel_pai == 0 else 2}])
        elif ALI.match(t):
            b.append(["p", t, {"lv": 2 if nivel_pai == 0 else 3}])
        elif ITEM.match(t):
            b.append(["p", t, {"lv": 3}])
        else:
            b.append(["p", t])
    return b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("txt")
    ap.add_argument("--id", required=True, help="identificador curto, sem espaços (vira o nome do arquivo)")
    ap.add_argument("--sig", required=True, help="sigla/nome curto, ex.: Lei nº 9.784/1999")
    ap.add_argument("--tit", required=True, help="título descritivo")
    ap.add_argument("--grupo", default="Normas", help="pasta em que a norma aparece no site")
    ap.add_argument("--saida", default="dados/normas")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z0-9-]+", a.id):
        raise SystemExit("--id deve ter só letras minúsculas, números e hífen")
    linhas = pathlib.Path(a.txt).read_text(encoding="utf-8").splitlines()
    d = {"id": a.id, "sig": a.sig, "tit": a.tit, "grupo": a.grupo, "b": converte(linhas)}
    out = pathlib.Path(a.saida) / f"{a.id}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(d, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"ok: {out} ({len(d['b'])} blocos, {sum(1 for x in d['b'] if x[0] == 'h')} títulos)")


if __name__ == "__main__":
    main()
