#!/usr/bin/env python3
"""Gera dist/data/periodicos.js, a base de métricas de periódicos da extensão.

Só usa fontes abertas, baixadas por este script (``--baixar``) para
``tools/fontes/`` (fora do git):

* Qualis Periódicos 2021-2024 (CAPES / Plataforma Sucupira), por área de
  avaliação. Cópia pública em Markdown mantida em
  github.com/ericktokuda/avaliacao_qualis.
* SCImago Journal Rank (SJR), índice h e média de citações por grande área
  ASJC e ano, no painel github.com/Michael-E-Rose/SCImagoJournalRankIndicators
  (dados originais de scimagojr.com).
* OpenAlex Sources (CC0), snapshot público em s3://openalex: média de citações
  em 2 anos (``2yr_mean_citedness``), índice h, DOAJ e APC.

Nada é estimado: um periódico sem Qualis fica sem Qualis. O percentil e o
quartil do SJR são calculados aqui por grande área ASJC (27 áreas), não pelas
~300 categorias em que a SCImago publica o quartil oficial; a interface diz isso.
O percentil OpenAlex é calculado dentro do campo (field) principal do periódico.

Uso:
    python tools/build_journal_db.py --baixar     # baixa as fontes e gera
    python tools/build_journal_db.py              # gera a partir de tools/fontes/
"""

import argparse
import csv
import gzip
import json
import re
import sys
import urllib.request
from collections import defaultdict
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
FONTES = RAIZ / "fontes"
SAIDA = RAIZ.parent / "dist" / "data" / "periodicos.js"

QUALIS_REPO = "https://raw.githubusercontent.com/ericktokuda/avaliacao_qualis/HEAD/periodicos_2021_2024"
SJR_CSV = "https://raw.githubusercontent.com/Michael-E-Rose/SCImagoJournalRankIndicators/master/all.csv"
OPENALEX_MANIFEST = "https://openalex.s3.amazonaws.com/data/jsonl/sources/manifest.json"

ESTRATOS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4", "C"]

ASJC = {
    1000: "Multidisciplinar", 1100: "Ciências Agrárias e Biológicas", 1200: "Artes e Humanidades",
    1300: "Bioquímica, Genética e Biologia Molecular", 1400: "Administração e Contabilidade",
    1500: "Engenharia Química", 1600: "Química", 1700: "Ciência da Computação",
    1800: "Ciências da Decisão", 1900: "Ciências da Terra e Planetárias",
    2000: "Economia, Econometria e Finanças", 2100: "Energia", 2200: "Engenharia",
    2300: "Ciências Ambientais", 2400: "Imunologia e Microbiologia", 2500: "Ciência dos Materiais",
    2600: "Matemática", 2700: "Medicina", 2800: "Neurociência", 2900: "Enfermagem",
    3000: "Farmacologia, Toxicologia e Farmácia", 3100: "Física e Astronomia", 3200: "Psicologia",
    3300: "Ciências Sociais", 3400: "Veterinária", 3500: "Odontologia", 3600: "Profissões da Saúde",
}

# Periódicos OpenAlex com menos trabalhos que isto não entram no cálculo do
# percentil (a média de 2 anos de quem publica pouco é ruído).
OA_MIN_TRABALHOS = 50


def issn_limpo(valor):
    s = re.sub(r"[^0-9Xx]", "", str(valor or "")).upper()
    return s if len(s) == 8 else ""


def baixar(url, destino):
    destino.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "lattes-metrics-build/1.0"})
    with urllib.request.urlopen(req, timeout=600) as r, open(destino, "wb") as f:
        while True:
            bloco = r.read(1 << 20)
            if not bloco:
                break
            f.write(bloco)


def baixar_fontes():
    pasta_q = FONTES / "qualis_2021_2024"
    print("Qualis 2021-2024 ...")
    baixar(f"{QUALIS_REPO}/README.md", pasta_q / "README.md")
    for arquivo, _area in indice_qualis(pasta_q / "README.md"):
        baixar(f"{QUALIS_REPO}/areas/{arquivo}", pasta_q / arquivo)
    print("SJR ...")
    baixar(SJR_CSV, FONTES / "sjr_all.csv")
    print("OpenAlex sources ...")
    pasta_oa = FONTES / "openalex_sources"
    baixar(OPENALEX_MANIFEST, pasta_oa / "manifest.json")
    manifesto = json.loads((pasta_oa / "manifest.json").read_text())
    for i, f in enumerate(manifesto["files"]):
        url = f["url"].replace("s3://openalex/", "https://openalex.s3.amazonaws.com/")
        baixar(url, pasta_oa / f"part_{i:04d}.gz")


def indice_qualis(readme):
    """[(arquivo, nome da área)] a partir da tabela do README do repositório."""
    pares = []
    for linha in readme.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\|\s*(.+?)\s*\|\s*\[(classificacoes[^\]]+)\]", linha)
        if m:
            pares.append((m.group(2), m.group(1)))
    return pares


def ler_qualis(pasta):
    """{issn: estrato}, [áreas], {issn: título}.

    No quadriênio 2021-2024 o estrato é único por periódico: as 50 áreas
    publicam a mesma classificação. Se uma edição futura divergir, fica o
    melhor estrato e o script avisa."""
    pares = indice_qualis(pasta / "README.md")
    areas = [a for _f, a in pares]
    por_issn = defaultdict(dict)
    titulos = {}
    for i, (arquivo, _area) in enumerate(pares):
        for linha in (pasta / arquivo).read_text(encoding="utf-8").splitlines():
            partes = [p.strip() for p in linha.strip().strip("|").split("|")]
            if len(partes) != 3:
                continue
            issn, titulo, estrato = partes
            issn = issn_limpo(issn)
            estrato = estrato.upper()
            if not issn or estrato not in ESTRATOS:
                continue
            por_issn[issn][i] = estrato
            titulos.setdefault(issn, titulo)
    divergentes = sum(1 for v in por_issn.values() if len(set(v.values())) > 1)
    if divergentes:
        print(f"AVISO: {divergentes} ISSNs com estrato diferente entre áreas; usando o melhor.")
    unico = {i: min(v.values(), key=ESTRATOS.index) for i, v in por_issn.items()}
    return unico, areas, titulos


def ler_sjr(caminho):
    """Do ano mais recente: {issn: registro} com SJR, índice h, melhor percentil
    e quartil (por grande área ASJC) e a área desse melhor resultado."""
    linhas = list(csv.DictReader(open(caminho, encoding="utf-8")))
    ano = max(int(r["year"]) for r in linhas if r["year"].isdigit())
    por_campo = defaultdict(dict)  # campo -> {sourceid: (sjr, linha)}
    for r in linhas:
        if r["year"] != str(ano):
            continue
        try:
            v = float(r["SJR"])
        except ValueError:
            continue
        if v <= 0:
            continue
        por_campo[int(r["field"])][r["Sourceid"]] = (v, r)

    melhor = {}  # sourceid -> registro
    for campo, fontes in por_campo.items():
        ordenadas = sorted(fontes.items(), key=lambda kv: -kv[1][0])
        n = len(ordenadas)
        for pos, (sid, (v, r)) in enumerate(ordenadas, start=1):
            # Método SCImago: a lista ordenada é dividida em 4 partes iguais.
            quartil = min(4, (pos - 1) * 4 // n + 1)
            pct = round(100 * (n - pos + 1) / n)
            atual = melhor.get(sid)
            if atual is None or pct > atual["pct"]:
                melhor[sid] = {
                    "sjr": v, "h": int(float(r["h-index"] or 0)), "pct": pct, "q": quartil,
                    "campo": campo, "titulo": r["Title"], "issns": r["Issn"],
                }
    por_issn = {}
    for reg in melhor.values():
        for parte in str(reg["issns"]).split(","):
            issn = issn_limpo(parte)
            if issn:
                por_issn[issn] = reg
    return por_issn, ano


def ler_openalex(pasta):
    """{issn: registro} com média de 2 anos, índice h, DOAJ, APC e percentil
    da média de 2 anos dentro do campo principal do periódico."""
    fontes = []
    campos = {}
    for parte in sorted(pasta.glob("part_*.gz")):
        with gzip.open(parte, "rt", encoding="utf-8") as f:
            for linha in f:
                d = json.loads(linha)
                issns = [issn_limpo(x) for x in (d.get("issn") or [])]
                issns = [x for x in issns if x]
                if not issns or d.get("type") != "journal":
                    continue
                st = d.get("summary_stats") or {}
                campo = None
                topicos = d.get("topics") or []
                # Campo principal: o que soma mais trabalhos entre os tópicos
                # (o tópico isolado mais frequente engana em multidisciplinares).
                soma = defaultdict(int)
                for t in topicos:
                    fld = t.get("field") or {}
                    if fld.get("id"):
                        c = fld["id"].rsplit("/", 1)[-1]
                        soma[c] += t.get("count") or 0
                        campos[c] = fld.get("display_name") or c
                if soma:
                    campo = max(soma, key=soma.get)
                fontes.append({
                    "issns": issns, "titulo": d.get("display_name") or "",
                    "imp": st.get("2yr_mean_citedness"), "h": st.get("h_index") or 0,
                    "doaj": bool(d.get("is_in_doaj")), "apc": d.get("apc_usd"),
                    "campo": campo, "trabalhos": d.get("works_count") or 0,
                    "ultimo": d.get("last_publication_year") or 0,
                })

    por_campo = defaultdict(list)
    ano_corte = date.today().year - 3
    for f in fontes:
        if f["campo"] and f["imp"] is not None and f["trabalhos"] >= OA_MIN_TRABALHOS and f["ultimo"] >= ano_corte:
            por_campo[f["campo"]].append(f)
    def percentis(lista, chave):
        lista.sort(key=lambda f: -f["imp"])
        n = len(lista)
        for pos, f in enumerate(lista, start=1):
            f[chave] = round(100 * (n - pos + 1) / n)

    for lista in por_campo.values():
        percentis(lista, "pct")
    # Percentil entre todos os periódicos, para os multidisciplinares (Nature,
    # Science...), cujo "campo principal" no OpenAlex sai distorcido.
    percentis([f for lista in por_campo.values() for f in lista], "pctGlobal")

    por_issn = {}
    for f in fontes:
        for issn in f["issns"]:
            atual = por_issn.get(issn)
            if atual is None or f["trabalhos"] > atual["trabalhos"]:
                por_issn[issn] = f
    return por_issn, campos


def num(v, casas):
    if v is None:
        return None
    r = round(float(v), casas)
    return int(r) if r == int(r) else r


def montar(qualis, titulos_q, sjr, ano_sjr, oa, campos_oa, data_oa):
    """Registro por periódico (posições fixas, ver bibliometrics.js):
    [título, estrato Qualis, SJR, percentil SJR, área ASJC, h SJR,
     impacto OpenAlex 2 anos, percentil OpenAlex, campo OpenAlex (-1 = todos),
     h OpenAlex, DOAJ (1/0), APC em USD]. Zeros e vazios do fim são cortados."""
    # Universo: o que tem Qualis ou SJR. O OpenAlex só complementa esses
    # periódicos (os ~250 mil inteiros pesariam e pouco servem à avaliação CAPES).
    universo = set(qualis) | set(sjr)
    lista_campos_oa = sorted(campos_oa, key=lambda c: int(c) if c.isdigit() else c)
    idx_campo_oa = {c: i for i, c in enumerate(lista_campos_oa)}

    registros, chave_reg, mapa_issn = [], {}, {}
    for issn in sorted(universo):
        s = sjr.get(issn)
        o = oa.get(issn)
        # Título de SJR/OpenAlex primeiro: é o mesmo para os ISSNs impresso e
        # eletrônico (o do Qualis traz "(PRINT)"/"(ONLINE)"), e eles viram um registro só.
        titulo = (s and s["titulo"]) or (o and o["titulo"]) or titulos_q.get(issn) or ""
        o_pct, o_campo = None, None
        if o and o.get("pct") is not None:
            if s and s["campo"] == 1000:
                o_pct, o_campo = o["pctGlobal"], -1
            else:
                o_pct, o_campo = o["pct"], idx_campo_oa.get(o["campo"])
        reg = [
            titulo,
            qualis.get(issn, ""),
            num(s["sjr"], 3) if s else None,
            s["pct"] if s else None,
            s["campo"] if s else None,
            s["h"] if s else None,
            num(o["imp"], 2) if o and o["imp"] is not None else None,
            o_pct,
            o_campo,
            o["h"] if o else None,
            (1 if o and o["doaj"] else 0),
            num(o["apc"], 0) if o and o["apc"] else None,
        ]
        while reg and reg[-1] in (None, "", 0):
            reg.pop()
        chave = json.dumps(reg, ensure_ascii=False)
        if chave not in chave_reg:
            chave_reg[chave] = len(registros)
            registros.append(reg)
        mapa_issn[issn] = chave_reg[chave]

    return {
        "versao": date.today().isoformat(),
        "fontes": {
            "qualis": "CAPES, Qualis Periódicos 2021-2024 (Plataforma Sucupira)",
            "sjr": f"SCImago Journal & Country Rank, SJR {ano_sjr}",
            "sjrAno": ano_sjr,
            "openalex": f"OpenAlex (CC0), snapshot de {data_oa}",
        },
        "estratos": ESTRATOS,
        "camposSjr": {str(k): v for k, v in ASJC.items()},
        "camposOpenAlex": [campos_oa[c] for c in lista_campos_oa],
        "issn": mapa_issn,
        "r": registros,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--baixar", action="store_true", help="baixa as fontes para tools/fontes/ antes de gerar")
    ap.add_argument("--saida", type=Path, default=SAIDA)
    args = ap.parse_args()

    if args.baixar:
        baixar_fontes()

    qualis, areas, titulos_q = ler_qualis(FONTES / "qualis_2021_2024")
    print(f"Qualis: {len(qualis)} ISSNs, {len(areas)} áreas")
    sjr, ano_sjr = ler_sjr(FONTES / "sjr_all.csv")
    print(f"SJR {ano_sjr}: {len(sjr)} ISSNs")
    pasta_oa = FONTES / "openalex_sources"
    oa, campos_oa = ler_openalex(pasta_oa)
    data_oa = json.loads((pasta_oa / "manifest.json").read_text()).get("date", "?")
    print(f"OpenAlex: {len(oa)} ISSNs de periódicos, {len(campos_oa)} campos")

    base = montar(qualis, titulos_q, sjr, ano_sjr, oa, campos_oa, data_oa)
    corpo = json.dumps(base, ensure_ascii=False, separators=(",", ":"))
    args.saida.parent.mkdir(parents=True, exist_ok=True)
    args.saida.write_text(
        "// Gerado por tools/build_journal_db.py. Não editar à mão.\n"
        f"// Fontes: {base['fontes']['qualis']}; {base['fontes']['sjr']}; {base['fontes']['openalex']}.\n"
        "(function (raiz) {\n"
        f"  raiz.JCRPeriodicosDados = JSON.parse({json.dumps(corpo, ensure_ascii=False)});\n"
        "})(typeof window !== 'undefined' ? window : globalThis);\n",
        encoding="utf-8",
    )
    print(f"{args.saida}: {len(base['issn'])} ISSNs, {len(base['r'])} registros, "
          f"{args.saida.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    sys.exit(main())
