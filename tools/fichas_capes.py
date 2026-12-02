#!/usr/bin/env python3
"""Gera dist/data/fichas_capes.js com os indicadores das Fichas de Avaliação
CAPES 2025–2028 que dá para calcular com o Lattes dos docentes.

Uso: python3 -I tools/fichas_capes.py <pasta data do capes-avaliacao> [saida.js]

A fonte é tools/fichas_capes_indicadores.json: os indicadores quantitativos de
cada ficha, extraídos e conferidos (cada `citacao` é trecho literal da linha
`linha` do .md em `arquivo`), cada um com o campo `calculo` que diz à extensão
como calculá-lo. Só entram na extensão os que têm `calculo`; os qualitativos e
os que dependem de dados da Sucupira (discentes, fluxo, egressos) ficam fora.

A pasta do capes-avaliacao serve para conferir de novo as citações e para pegar
o endereço e a data da ficha no índice curado (indice_2025_2028.csv).
"""
import csv, json, os, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
BASES = {'artigos', 'artigos_qualis', 'pontos_qualis', 'artigos_quartil_sjr', 'artigos_jcr', 'soma_jcr',
         'citacoes_wos', 'h_wos', 'pct_artigos_discente', 'orient_concluidas', 'orient_andamento', 'patentes'}
AGREGACOES = {'media_por_dp', 'mediana_por_dp', 'total_programa', 'pct_dp_atingem', 'pct_dp_acima', 'max_por_dp'}
CAMPOS_CALCULO = ('base', 'estratos', 'pesos', 'niveis', 'agregacao', 'por_ano', 'limiar', 'teto', 'aproximacao')


def teto(ind, c):
    """O limiar é um máximo? (orientandos por DP, "nenhum DP com mais de N")."""
    if c['agregacao'] == 'max_por_dp':
        return True
    if c['base'].startswith('orient_') and c['agregacao'] == 'pct_dp_acima':
        return True
    nome = (ind.get('nome') or '').lower()
    return c.get('limiar') is not None and c['agregacao'] in ('media_por_dp', 'mediana_por_dp') and nome.startswith('máximo')


def main():
    base = sys.argv[1]
    destino = sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, '..', 'dist', 'data', 'fichas_capes.js')
    fonte = json.load(open(os.path.join(AQUI, 'fichas_capes_indicadores.json'), encoding='utf-8'))
    indice = [r for r in csv.DictReader(open(os.path.join(base, 'indice_2025_2028.csv'), encoding='utf-8'))
              if r['tipo'] == 'ficha_de_avaliacao']
    por_md = {os.path.splitext(r['arquivo'][len('raw/'):])[0] + '.md': r for r in indice}
    erros = []
    areas = []
    for a in fonte['areas']:
        inds = []
        contagem = {}
        for ind in a['indicadores']:
            arq = ind.get('arquivo') or ''
            caminho = os.path.join(base, arq)
            try:
                linhas = open(caminho, encoding='utf-8').read().split('\n')
                if ind['citacao'] not in linhas[ind['linha'] - 1]:
                    erros.append(f"{a['slug']} {ind['item']}: citação não está na linha {ind['linha']}")
            except (OSError, IndexError) as e:
                erros.append(f"{a['slug']} {ind['item']}: {e}")
            rel = arq[len('md/'):] if arq.startswith('md/') else arq
            if rel in por_md:
                contagem[rel] = contagem.get(rel, 0) + 1
            c = ind.get('calculo')
            if not c:
                continue
            if c.get('base') not in BASES or c.get('agregacao') not in AGREGACOES:
                erros.append(f"{a['slug']} {ind['item']}: base/agregação inválida")
                continue
            if c['agregacao'] in ('pct_dp_atingem', 'pct_dp_acima') and c.get('limiar') is None:
                erros.append(f"{a['slug']} {ind['item']}: falta limiar")
                continue
            calc = {k: c[k] for k in CAMPOS_CALCULO if c.get(k) not in (None, [], {}, '', False)}
            if teto(ind, c):
                calc['teto'] = True
            inds.append({'item': ind['item'], 'peso': ind.get('peso') or '', 'nome': ind['nome'],
                         'formula': ind.get('formula') or '', 'citacao': ind['citacao'], 'calculo': calc})
        # a ficha da área: a do índice de onde saiu a maior parte das citações
        ficha = None
        if contagem:
            r = por_md[max(contagem, key=contagem.get)]
            ficha = {'documento': r['documento'], 'data': r['data'], 'url': r['url']}
        else:
            r = next((r for r in indice if r['area_slug'] == a['slug']), None)
            if r:
                ficha = {'documento': r['documento'], 'data': r['data'], 'url': r['url']}
        areas.append({'slug': a['slug'], 'area': a['area'], 'ficha': ficha, 'indicadores': inds})
    if erros:
        print('\n'.join(erros), file=sys.stderr)
        sys.exit(1)
    areas.sort(key=lambda a: a['area'])
    dados = {'ciclo': '2025-2028',
             'fonte': 'Fichas de avaliação das áreas, publicadas pela CAPES (gov.br/capes). Indicadores quantitativos '
                      'extraídos das fichas e conferidos contra o texto; confira na ficha original.',
             'areas': areas}
    os.makedirs(os.path.dirname(os.path.abspath(destino)), exist_ok=True)
    with open(destino, 'w', encoding='utf-8') as f:
        f.write('// Gerado por tools/fichas_capes.py a partir de tools/fichas_capes_indicadores.json. Não editar à mão.\n')
        f.write('(function (raiz) {\n  raiz.JCRFichasCapes = ')
        f.write(json.dumps(dados, ensure_ascii=False, separators=(',', ':')))
        f.write(';\n})(typeof window !== "undefined" ? window : globalThis);\n')
    for a in areas:
        print(f"{a['area'][:60]:60} {len(a['indicadores']):3} calculáveis  {'sem ficha no índice' if not a['ficha'] else ''}", file=sys.stderr)
    print(f"{len(areas)} áreas, {sum(len(a['indicadores']) for a in areas)} indicadores", file=sys.stderr)


if __name__ == '__main__':
    main()
