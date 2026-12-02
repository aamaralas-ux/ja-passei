#!/usr/bin/env python3
"""Gera os PDFs de teste do assistente a partir dos textos desta pasta, sem biblioteca externa.

Uso:  python3 testes/editais/gera_pdf.py

edital-teste.pdf : o texto de cebraspe.txt, uma linha por linha do PDF (fonte Helvetica, acentos em WinAnsi)
sem-texto.pdf    : uma página sem nenhum texto, como um edital escaneado
edital-paginas.pdf : o texto de paginas.txt, uma página do PDF para cada trecho separado por \f (cabeçalho em todas as páginas)
"""
import pathlib

AQUI = pathlib.Path(__file__).resolve().parent


def pdf(linhas, saida):
    conteudo = ["BT", "/F1 8 Tf", "11 TL", "30 810 Td"] if linhas else []
    for l in linhas:
        b = l.encode("cp1252", "replace")
        conteudo.append("(" + "".join(chr(c) if 32 <= c < 127 and chr(c) not in "()\\" else "\\%03o" % c for c in b) + ") Tj T*")
    if linhas:
        conteudo.append("ET")
    stream = "\n".join(conteudo).encode("latin-1")
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>",
            b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
            b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream"]
    out = bytearray(b"%PDF-1.4\n")
    offs = []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += b"%d 0 obj\n" % i + o + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    for o in offs:
        out += b"%010d 00000 n \n" % o
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
    (AQUI / saida).write_bytes(bytes(out))


def pdf_paginas(paginas, saida):
    """Um PDF com várias páginas: cada item de `paginas` é a lista de linhas de uma página."""
    fonte = 3 + 2 * len(paginas)
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>",
            b"<< /Type /Pages /Kids [%s] /Count %d >>" % (" ".join("%d 0 R" % (3 + 2 * i) for i in range(len(paginas))).encode(), len(paginas))]
    for i, linhas in enumerate(paginas):
        conteudo = ["BT", "/F1 8 Tf", "11 TL", "30 810 Td"]
        for l in linhas:
            b = l.encode("cp1252", "replace")
            conteudo.append("(" + "".join(chr(c) if 32 <= c < 127 and chr(c) not in "()\\" else "\\%03o" % c for c in b) + ") Tj T*")
        conteudo.append("ET")
        stream = "\n".join(conteudo).encode("latin-1")
        objs.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 %d 0 R >> >> /Contents %d 0 R >>" % (fonte, 4 + 2 * i))
        objs.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
    objs.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    out = bytearray(b"%PDF-1.4\n")
    offs = []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += b"%d 0 obj\n" % i + o + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    for o in offs:
        out += b"%010d 00000 n \n" % o
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
    (AQUI / saida).write_bytes(bytes(out))


if __name__ == "__main__":
    pdf((AQUI / "cebraspe.txt").read_text(encoding="utf-8").splitlines(), "edital-teste.pdf")
    pdf([], "sem-texto.pdf")
    pdf_paginas([[l for l in p.splitlines() if l.strip()] for p in (AQUI / "paginas.txt").read_text(encoding="utf-8").split("\f")], "edital-paginas.pdf")
    print("ok: edital-teste.pdf, sem-texto.pdf e edital-paginas.pdf")
