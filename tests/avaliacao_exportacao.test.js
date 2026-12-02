'use strict';
// Autoavaliação, fichas CAPES (motor de cálculo) e exportação para análise/Markdown.
const { test, describe } = require('node:test');
const assert = require('node:assert');
const R = require('./helpers/load.js').relatorio();
const B = require('./helpers/load.js').banco();

describe('quadriênios e estatística da autoavaliação', () => {
    test('quadriênios CAPES começam em 2017 + 4k', () => {
        assert.deepStrictEqual(R.quadrienioDe(2026), { ini: 2025, fim: 2028 });
        assert.deepStrictEqual(R.quadrienioDe(2024), { ini: 2021, fim: 2024 });
    });
    test('anos decorridos: 4 no quadriênio fechado, fração no atual, piso 0,25', () => {
        const q = { ini: 2025, fim: 2028 };
        assert.strictEqual(R.anosDoQuadrienio({ ini: 2021, fim: 2024 }, new Date(2026, 5, 1)), 4);
        const a = R.anosDoQuadrienio(q, new Date(2026, 11, 2));
        assert.ok(a > 1.9 && a < 2, String(a));
        assert.strictEqual(R.anosDoQuadrienio(q, new Date(2025, 0, 1)), 0.25);
    });
    test('situação: ok ≥ referência, perto ≥ 70%, abaixo', () => {
        assert.strictEqual(R.situacaoAvaliacao(3, 3), 'ok');
        assert.strictEqual(R.situacaoAvaliacao(2.1, 3), 'perto');
        assert.strictEqual(R.situacaoAvaliacao(1, 3), 'abaixo');
        assert.strictEqual(R.situacaoAvaliacao(1, null), '');
    });
    test('percentil é null com menos de 3 pares; empates contam metade', () => {
        assert.strictEqual(R.percentil(5, [1, 2]), null);
        assert.strictEqual(R.percentil(2, [1, 2, 3, 4]), 38);
        assert.strictEqual(R.mediana([3, 1, 2, 10]), 2.5);
    });
});

describe('avaliacaoEfetiva', () => {
    test('sempre tem "Minhas metas"; o padrão é o histórico', () => {
        const a = R.avaliacaoEfetiva({ refAtiva: 'x' });
        assert.strictEqual(a.refAtiva, 'historico');
        assert.ok(!a.referencias.some(r => r.id === 'historico'), 'o histórico não é gravado');
        assert.ok(a.referencias.some(r => r.id === 'metas'));
        assert.deepStrictEqual(a.areas, []);
    });
    test('área no formato antigo (string) vira lista; repetidas e lixo saem', () => {
        assert.deepStrictEqual(R.avaliacaoEfetiva({ area: 'medicina-i' }).areas, ['medicina-i']);
        assert.deepStrictEqual(R.avaliacaoEfetiva({ areas: ['a', 'a', 3, '', 'b'] }).areas, ['a', 'b']);
        const muitas = R.avaliacaoEfetiva({ areas: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] }).areas;
        assert.strictEqual(muitas.length, R.MAX_AREAS_CAPES);
    });
    test('lista vazia vence a área antiga', () => {
        assert.deepStrictEqual(R.avaliacaoEfetiva({ area: 'x', areas: [] }).areas, []);
    });
});

describe('metas do histórico', () => {
    test('metas sugeridas não editadas como ativa passam para o histórico; editadas ficam', () => {
        assert.strictEqual(R.avaliacaoEfetiva({ refAtiva: 'metas' }).refAtiva, 'historico');
        const editadas = { refAtiva: 'metas', referencias: [{ id: 'metas', nome: 'Minhas metas', tipo: 'metas', valores: Object.assign({}, R.METAS_SUGERIDAS, { artigosAno: 4 }) }] };
        assert.strictEqual(R.avaliacaoEfetiva(editadas).refAtiva, 'metas');
        assert.strictEqual(R.avaliacaoEfetiva({ refAtiva: 'historico' }).refAtiva, 'historico');
    });
    test('taxa: anterior + 10%; percentual: + 5 pontos até 100; JCR médio mantido', () => {
        const m = R.metasDoHistorico({ artigosAno: 3, pctQualisA: 98, mediaJcr: 2.5, doutoradosAno: 0.25 }, null, null);
        assert.strictEqual(m.valores.artigosAno, 3.3);
        assert.strictEqual(m.valores.pctQualisA, 100);
        assert.strictEqual(m.valores.mediaJcr, 2.5);
        assert.strictEqual(m.valores.doutoradosAno, 0.3);
        assert.strictEqual(m.origem.artigosAno, 'anterior');
    });
    test('queda em relação ao penúltimo: parte da média dos dois', () => {
        const m = R.metasDoHistorico({ artigosAno: 2 }, { artigosAno: 4 }, null);
        assert.strictEqual(m.valores.artigosAno, 3.3);
        assert.strictEqual(m.origem.artigosAno, 'media');
    });
    test('sem histórico: mediana dos pares (≥ 3); senão sem meta; H só pelos pares', () => {
        const m = R.metasDoHistorico({ artigosAno: 0, mestradosAno: 0, hWos: 12 }, null,
            { artigosAno: [1, 2, 3], mestradosAno: [1, 1], hWos: [5, 10, 20] });
        assert.strictEqual(m.valores.artigosAno, 2);
        assert.strictEqual(m.origem.artigosAno, 'pares');
        assert.strictEqual(m.valores.mestradosAno, null);
        assert.strictEqual(m.valores.hWos, 10);
    });
    test('cartão com o histórico: nota do cálculo e origem no título, sem aviso de metas', () => {
        const ref = R.referenciaDoHistorico({ artigosAno: 2 }, null, null, false);
        const h = R.autoavaliacaoHTML({ ref, referencias: [ref], refAtiva: 'historico',
            anterior: { valores: { artigosAno: 2 } }, atual: { valores: { artigosAno: 2.5 } } });
        assert.match(h, /Como a referência foi calculada/);
        assert.match(h, /title="Quadriênio anterior \+ 10%"/);
        assert.ok(!h.includes('ainda não editadas'));
    });
});

describe('lerReferencias', () => {
    test('CSV com chave ou rótulo do indicador e vírgula decimal', () => {
        const refs = R.lerReferencias('referencia;indicador;valor\nArea X;artigosAno;3,5\nArea X;% dos artigos em Qualis A;40\n', 'x');
        assert.strictEqual(refs.length, 1);
        assert.strictEqual(refs[0].nome, 'Area X');
        // os valores chegam como texto e são normalizados por avaliacaoEfetiva
        const ef = R.avaliacaoEfetiva({ referencias: refs }).referencias.find(r => r.nome === 'Area X');
        assert.strictEqual(ef.valores.artigosAno, 3.5);
        assert.strictEqual(ef.valores.pctQualisA, 40);
    });
});

describe('motor das fichas CAPES', () => {
    const fonte = {
        publications: [
            { year: 2025, qualis: 'A1', quartil: 'Q1', discentes: ['x'] },
            { year: 2026, qualis: 'B2', quartil: 'Q3', discentes: [] },
            { year: 2020, qualis: 'A1', quartil: 'Q1' }
        ],
        supervisions: {
            concluded: { 'Tese de doutorado': [2025, 2026], 'Dissertação de mestrado': [2025], 'Tese de doutorado (coorientador)': [2025], 'Iniciação científica': [2026] },
            inCourse: { 'Tese de doutorado': 2, 'Dissertação de mestrado': 1 }
        },
        rawPatents: [{ year: 2026 }, { year: 2019 }]
    };
    const V = (c, anos = 2) => R.valorDoCalculo(fonte, c, 2025, 2028, anos, 12);
    test('bases de produção contam só o intervalo', () => {
        assert.strictEqual(V({ base: 'artigos' }), 2);
        assert.strictEqual(V({ base: 'artigos_qualis', estratos: ['A1', 'A2'] }), 1);
        assert.strictEqual(V({ base: 'pontos_qualis', pesos: { A1: 100, B2: 20 } }), 120);
        assert.strictEqual(V({ base: 'artigos_quartil_sjr', estratos: ['Q1'] }), 1);
        assert.strictEqual(V({ base: 'pct_artigos_discente' }), 50);
        assert.strictEqual(V({ base: 'patentes' }), 1);
        assert.strictEqual(V({ base: 'h_wos' }), 12);
        assert.strictEqual(V({ base: 'artigos', por_ano: true }), 1);
    });
    test('orientações: sem coorientação, por nível e com peso por nível', () => {
        assert.strictEqual(V({ base: 'orient_concluidas' }), 3);
        assert.strictEqual(V({ base: 'orient_concluidas', niveis: ['graduacao'] }), 1);
        assert.strictEqual(V({ base: 'orient_concluidas', pesos: { doutorado: 2, mestrado: 1 } }), 5);
        assert.strictEqual(V({ base: 'orient_andamento', niveis: ['doutorado'] }), 2);
    });
    test('em andamento não existe para quadriênio que já acabou', () => {
        assert.strictEqual(R.valorDoCalculo(fonte, { base: 'orient_andamento' }, 2021, 2024, 4, null), null);
    });
    const doc = (n) => ({ fonte: { publications: Array.from({ length: n }, () => ({ year: 2025, titulo: 't' + n })) }, hWos: null });
    const cfg = (ds) => ({ docentes: ds, ini: 2025, fim: 2028, anos: 2 });
    test('agregações do programa', () => {
        const ds = [doc(0), doc(2), doc(4), doc(6)];
        const calc = (c) => R.calcularIndicadorFicha({ calculo: Object.assign({ base: 'artigos' }, c) }, cfg(ds));
        assert.strictEqual(calc({}).valor, 3);
        assert.strictEqual(calc({ agregacao: 'mediana_por_dp' }).valor, 3);
        assert.strictEqual(calc({ agregacao: 'pct_dp_atingem', limiar: 1 }).valor, 75);
        assert.strictEqual(calc({ agregacao: 'pct_dp_acima', limiar: 4 }).valor, 25);
        assert.strictEqual(calc({ agregacao: 'max_por_dp', limiar: 5 }).situacao, 'abaixo');
        assert.strictEqual(calc({ agregacao: 'media_por_dp', limiar: 3 }).situacao, 'ok');
        assert.strictEqual(calc({ agregacao: 'media_por_dp', limiar: 2, teto: true }).situacao, 'abaixo');
    });
    test('total do programa conta artigo em coautoria uma vez', () => {
        const p = { year: 2025, doi: '10/x' };
        const ds = [{ fonte: { publications: [p] } }, { fonte: { publications: [Object.assign({}, p)] } }];
        const r = R.calcularIndicadorFicha({ calculo: { base: 'artigos', agregacao: 'total_programa' } },
            Object.assign(cfg(ds), { chaveArtigo: (x) => x.doi }));
        assert.strictEqual(r.valor, 1);
    });
    test('individual: teto inverte a comparação', () => {
        const um = cfg([doc(4)]);
        assert.strictEqual(R.calcularIndicadorFicha({ calculo: { base: 'artigos', limiar: 3 } }, um).situacao, 'ok');
        assert.strictEqual(R.calcularIndicadorFicha({ calculo: { base: 'artigos', limiar: 3, teto: true } }, um).situacao, 'abaixo');
    });
});

describe('dados gerados das fichas', () => {
    test('fichas_capes.js: só indicadores com cálculo válido', () => {
        require('../dist/data/fichas_capes.js');
        const F = globalThis.JCRFichasCapes;
        assert.ok(F && F.areas.length >= 40);
        const BASES = ['artigos', 'artigos_qualis', 'pontos_qualis', 'artigos_quartil_sjr', 'artigos_jcr', 'soma_jcr', 'citacoes_wos', 'h_wos', 'pct_artigos_discente', 'orient_concluidas', 'orient_andamento', 'patentes'];
        F.areas.forEach(a => {
            assert.ok(a.slug && a.area);
            a.indicadores.forEach(i => {
                assert.ok(BASES.includes(i.calculo.base), a.slug + ' ' + i.item);
                if (/^pct_dp_/.test(i.calculo.agregacao || '')) assert.notStrictEqual(i.calculo.limiar, undefined, a.slug + ' ' + i.item);
                assert.ok(i.citacao, a.slug + ' ' + i.item);
            });
        });
    });
});

describe('exportação para análise e Markdown', () => {
    test('tabelaDeAnalise desmonta células compostas e tira colunas vazias', () => {
        const t = R.tabelaDeAnalise([
            ['Período', 'Alto', 'Sem JCR', 'Var', 'Docentes', 'Barra'],
            ['Total', '65 (32%) Σ 538.94 · μ 8.29', '28 (14%)', '▲ +65%', '2 de 4 50%', ''],
            ['1 ano', 0, 0, '▼ -100%', '0 de 4 0%', '']
        ]);
        assert.deepStrictEqual(t[0], ['Período', 'Alto', 'Alto (%)', 'Alto Σ', 'Alto μ', 'Sem JCR', 'Sem JCR (%)', 'Var (%)', 'Docentes', 'Docentes (total)', 'Docentes (%)']);
        assert.deepStrictEqual(t[1], ['Total', 65, 32, 538.94, 8.29, 28, 14, 65, 2, 4, 50]);
        assert.deepStrictEqual(t[2], ['1 ano', 0, 0, '', '', 0, 0, -100, 0, 4, 0]);
    });
    test('cabeçalhos vazios e repetidos ganham nomes únicos', () => {
        assert.deepStrictEqual(R.tabelaDeAnalise([['', 'A', 'A', ''], ['x', 1, 2, 3]])[0], ['item', 'A', 'A_2', 'coluna_4']);
    });
    test('csvParaAnalise: vírgula, ponto decimal, aspas quando precisa, sem BOM', () => {
        const csv = R.csvParaAnalise([['a', 'b'], [1.5, 'x, "y"'], [new Date(Date.UTC(2026, 0, 2)), null]]);
        assert.strictEqual(csv, 'a,b\n1.5,"x, ""y"""\n2026-01-02,\n');
    });
    test('csvDeLinhas segue no formato do Excel em português', () => {
        assert.strictEqual(R.csvDeLinhas([['a', 'b'], [1.5, 'x;y']]), '﻿a;b\r\n1,5;"x;y"\r\n');
    });
    test('tabelaMarkdown escapa barras verticais e completa linhas curtas', () => {
        assert.strictEqual(R.tabelaMarkdown([['A', 'B'], ['x|y'], [1, 2]]), '| A | B |\n| --- | --- |\n| x\\|y |  |\n| 1 | 2 |');
    });
    test('pastaXlsx com várias abas gera um zip com uma planilha por aba', () => {
        const bytes = R.pastaXlsx([{ nomeAba: 'Um', linhas: [['a'], [1]] }, { nomeAba: 'Um', linhas: [['b'], [2]] }]);
        assert.deepStrictEqual(Array.from(bytes.slice(0, 2)), [0x50, 0x4B]);
        const txt = Buffer.from(bytes).toString('latin1');
        assert.ok(txt.includes('xl/worksheets/sheet1.xml') && txt.includes('xl/worksheets/sheet2.xml'));
    });
});

describe('categorias do PPG no banco', () => {
    test('_categoriaNoGrupo só vale enquanto o CV tem o ID', () => {
        const cv = { customId: 'PPG-A, OUTRO', idCategorias: { 'PPG-A': 'permanente', 'PPG-B': 'colaborador' } };
        assert.strictEqual(B._categoriaNoGrupo(cv, 'PPG-A'), 'permanente');
        assert.strictEqual(B._categoriaNoGrupo(cv, 'PPG-B'), '');
        assert.strictEqual(B._categoriaNoGrupo({ customId: 'X', idCategorias: { X: 'chefe' } }, 'X'), '');
    });
    test('_mesclarVersoesCv junta as categorias e descarta as de IDs que saíram', () => {
        const r = B._mesclarVersoesCv([
            { name: 'Ana', hasFullCv: true, customId: 'PPG-A', idCategorias: { 'PPG-A': 'colaborador', 'VELHO': 'permanente' }, dateAdded: '2025-01-01' },
            { name: 'Ana', hasFullCv: true, customId: 'PPG-A', idCategorias: { 'PPG-A': 'permanente' }, dateAdded: '2026-01-01' }
        ]);
        assert.deepStrictEqual(r.idCategorias, { 'PPG-A': 'permanente' });
    });
});

describe('capítulo Ficha da área CAPES', () => {
    test('sem área: explica e pede a área; com área: barra com as áreas e os cartões', () => {
        require('../dist/data/fichas_capes.js');
        const R = globalThis.JCRReportUtils || require('./helpers/load.js').relatorio();
        const sem = R.fichaCapesSecaoHTML({ areas: [] });
        assert.match(sem, /ficha de avaliação \(2025–2028\)/);
        assert.match(sem, /Escolha a sua área de avaliação CAPES/);
        assert.match(sem, /id="aval-area-inicial"/);
        const sl = R.fichasCapes().areas[0].slug;
        const com = R.fichaCapesSecaoHTML({ areas: [sl], fichaHTML: '<div id="x-ficha"></div>' });
        assert.match(com, /Área\(s\) de avaliação CAPES:/);
        assert.match(com, new RegExp('data-aval-tirar="' + sl + '"'));
        assert.match(com, /x-ficha/);
    });

    test('a autoavaliação não esconde mais a ficha: aponta para o capítulo', () => {
        const R = globalThis.JCRReportUtils || require('./helpers/load.js').relatorio();
        const h = R.autoavaliacaoHTML({ ref: { valores: {} }, atual: { valores: {} }, anterior: { valores: {} } });
        assert.ok(!/aval-area/.test(h));
        assert.match(h, /capítulo <strong>Ficha da área CAPES<\/strong>/);
    });
});

describe('ficha CAPES: situação sem limiar explícito', () => {
    require('../dist/data/fichas_capes.js');
    const R = globalThis.JCRReportUtils || require('./helpers/load.js').relatorio();
    const area = R.areaCapes('engenharias-iv');
    const ind = nome => area.indicadores.find(i => i.nome === nome);
    const cfgIndiv = { atual: { docentes: [{}] } };
    const cfgGrupo = { atual: { docentes: [{}, {}] } };

    test('fração de DP com um docente: vale o critério por DP da ficha', () => {
        const i = ind('Fração de DP com orientação defendida por ano');
        assert.deepStrictEqual(R.situacaoNaFicha(i, { valor: 100 }, cfgIndiv).situacao, 'ok');
        assert.deepStrictEqual(R.situacaoNaFicha(i, { valor: 0 }, cfgIndiv).situacao, 'abaixo');
        const g = R.situacaoNaFicha(i, { valor: 50, pct: true }, cfgGrupo);
        assert.strictEqual(g.situacao, '');
        assert.ok(g.aceitaMeta, 'no grupo, a fração alvo é meta do usuário');
    });

    test('sem limiar: nada inventado; com a meta do usuário, compara e diz a origem', () => {
        const i = ind('Soma dos fatores de impacto por DP');
        const sem = R.situacaoNaFicha(i, { valor: 12 }, cfgIndiv);
        assert.strictEqual(sem.situacao, '');
        assert.match(sem.dica, /não fixa um valor/);
        const com = R.situacaoNaFicha(i, { valor: 12 }, cfgIndiv, 10);
        assert.deepStrictEqual([com.situacao, com.origem], ['ok', 'pela sua meta']);
        assert.strictEqual(R.situacaoNaFicha(i, { valor: 8 }, cfgIndiv, 10).situacao, 'abaixo');
    });

    test('meta salva por área e indicador; vazio apaga', () => {
        const chave = R.chaveIndicadorFicha(ind('Soma dos fatores de impacto por DP'));
        let a = R.avaliacaoEfetiva({});
        a = R.avaliacaoComMetaFicha(a, 'engenharias-iv::' + chave, '10,5');
        assert.strictEqual(R.avaliacaoEfetiva(a).metasFicha['engenharias-iv'][chave], 10.5);
        a = R.avaliacaoComMetaFicha(a, 'engenharias-iv::' + chave, '');
        assert.strictEqual(R.avaliacaoEfetiva(a).metasFicha['engenharias-iv'], undefined);
    });

    const docente = { fonte: { publications: [{ year: 2025, impactFactor: 3 }], supervisions: { concluded: {} }, rawPatents: [] }, hWos: 5 };
    const base = { docentes: [docente], ini: 2025, fim: 2028, anos: 2, chaveArtigo: p => String(p.year) };

    test('grupo: aviso abaixo do bloco lista os sem limiar; campo da meta na tabela', () => {
        const g = R.indicadoresDaFichaHTML({ slug: 'engenharias-iv', grupo: true, atual: Object.assign({}, base, { docentes: [docente, docente] }),
            anterior: Object.assign({}, base, { docentes: [docente, docente], ini: 2021, fim: 2024, anos: 4 }), metas: {} });
        assert.match(g, /⚠ Sem limiar na ficha \(\d+\):<\/strong>.*Soma dos fatores de impacto por DP/s);
        assert.match(g, /class="jcr-aviso-ficha"/);
        assert.match(g, /data-ficha-meta="engenharias-iv::/);
        assert.match(g, /Fração de DP com orientação defendida por ano/);
        assert.ok(!/Sua contribuição/.test(g));
    });

    test('individual: só critérios por docente, com o valor dele e a situação', () => {
        const h = R.indicadoresDaFichaHTML({ slug: 'engenharias-iv', atual: base, anterior: Object.assign({}, base, { ini: 2021, fim: 2024, anos: 4 }), metas: {},
            rotuloAtual: '2025–2028', rotuloAnterior: '2021–2024' });
        assert.match(h, /Sua contribuição para a ficha de Engenharias IV/);
        assert.match(h, /Critério por docente/);
        assert.match(h, /≥ 1 por ano/);
        assert.match(h, /Não atende/);
        assert.match(h, /2021–2024/);
        assert.ok(!/data-ficha-meta/.test(h), 'sem meta do usuário no individual');
        assert.ok(!/Soma dos fatores de impacto por DP/.test(h), 'total/média sem limiar fica só no grupo');
        assert.match(h, /A CAPES avalia o programa, não o pesquisador/);
        assert.match(h, /Os outros \d+ indicador\(es\) da ficha/);
    });

    test('critério por docente: operador por agregação; total do programa e sem limiar ficam de fora', () => {
        const c = calc => R.criterioPorDocente({ calculo: calc });
        assert.strictEqual(c({ agregacao: 'total_programa', limiar: 5 }), null);
        assert.strictEqual(c({ agregacao: 'media_por_dp' }), null);
        assert.strictEqual(c({ agregacao: 'pct_dp_atingem', limiar: 1 }).op, '≥');
        assert.strictEqual(c({ agregacao: 'pct_dp_acima', limiar: 0 }).op, '>');
        assert.ok(!c({ agregacao: 'pct_dp_acima', limiar: 0 }).atende(0));
        const t = c({ agregacao: 'max_por_dp', limiar: 8 });
        assert.deepStrictEqual([t.op, t.atende(8), t.atende(9)], ['≤', true, false]);
        assert.strictEqual(c({ agregacao: 'media_por_dp', limiar: 2, teto: true }).op, '≤');
    });
});

describe('ficha CAPES no grupo: só docentes permanentes', () => {
    const R = globalThis.JCRReportUtils || require('./helpers/load.js').relatorio();
    test('aviso quando entram todos os membros; nota quando só os permanentes', () => {
        assert.strictEqual(R._avisoDocentesFichaHTML({ grupo: false }), '');
        assert.match(R._avisoDocentesFichaHTML({ grupo: true, soPermanentes: false, nMembros: 7, podeMarcar: true }), /Calculado com todos os 7 membros.*Avaliação do programa/s);
        assert.match(R._avisoDocentesFichaHTML({ grupo: true, soPermanentes: true, nDocentes: 5, nMembros: 7 }), /5 docente\(s\) permanente\(s\)/);
    });
});

describe('autoavaliação usa "Meu histórico" do próprio CV', () => {
    const DB = require('./helpers/load.js').banco();
    const pub = (y, i) => ({ title: 'Artigo ' + y + '-' + i, year: String(y), journal: 'Revista', authors: 'SILVA, A.' });
    const cv = { name: 'Pesquisadora Teste', id: '1', publications: [], supervisions: { concluded: {} } };
    for (let i = 0; i < 8; i++) cv.publications.push(pub(2022, i));   // 2021–2024: 2 por ano
    for (let i = 0; i < 12; i++) cv.publications.push(pub(2018, i));  // 2017–2020: 3 por ano
    const hoje = new Date(2026, 11, 2);

    test('individual: referência ativa é o histórico, com a média dos dois quadriênios após a queda', () => {
        const d = DB._dadosAutoavaliacao(cv, [], R.avaliacaoEfetiva({}), 5, 1, hoje);
        assert.strictEqual(d.refAtiva, 'historico');
        assert.strictEqual(d.ref.nome, 'Meu histórico');
        assert.strictEqual(d.ref.valores.artigosAno, 2.8);   // (2 + 3) / 2 × 1,1 = 2,75
        assert.strictEqual(d.ref.origem.artigosAno, 'media');
        assert.ok(d.referencias.some(r => r.id === 'metas'));
    });
    test('escolha gravada de uma referência da área é respeitada', () => {
        const aval = R.avaliacaoEfetiva({ refAtiva: 'a1', referencias: [{ id: 'a1', nome: 'Área', tipo: 'area', valores: { artigosAno: 4 } }] });
        const d = DB._dadosAutoavaliacao(cv, [], aval, 5, 1, hoje);
        assert.strictEqual(d.ref.id, 'a1');
    });
});

describe('configurações: chave nova e migração da antiga', () => {
    const comStorage = (inicial) => {
        const store = Object.assign({}, inicial);
        globalThis.chrome = { runtime: { lastError: null }, storage: { local: {
            get: (ks, cb) => { const r = {}; (Array.isArray(ks) ? ks : [ks]).forEach(k => { if (k in store) r[k] = store[k]; }); cb(r); },
            set: (o, cb) => { Object.assign(store, o); cb && cb(); },
            remove: (k, cb) => { (Array.isArray(k) ? k : [k]).forEach(x => delete store[x]); cb && cb(); }
        } } };
        return store;
    };
    test('as configurações antigas passam para a chave nova e a antiga sai', async () => {
        const store = comStorage({ [R.OPCOES_CHAVE_ANTIGA]: { highJcr: 7 } });
        assert.deepStrictEqual(await R.lerOpcoes(), { highJcr: 7 });
        assert.deepStrictEqual(store[R.OPCOES_CHAVE], { highJcr: 7 });
        assert.ok(!(R.OPCOES_CHAVE_ANTIGA in store));
        assert.strictEqual(R.OPCOES_CHAVE, 'lattes_metrics_settings');
    });
    test('a chave nova vence; gravar usa a nova', async () => {
        const store = comStorage({ [R.OPCOES_CHAVE]: { highJcr: 5 }, [R.OPCOES_CHAVE_ANTIGA]: { highJcr: 7 } });
        assert.strictEqual((await R.lerOpcoes()).highJcr, 5);
        await R.salvarOpcoes({ lowJcr: 1 });
        assert.strictEqual(store[R.OPCOES_CHAVE].lowJcr, 1);
        delete globalThis.chrome;
    });
});
