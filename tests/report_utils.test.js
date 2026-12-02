'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert');
const R = require('./helpers/load.js').relatorio();

describe('formatNum / getAvg', () => {
    test('sempre duas casas decimais', () => {
        assert.strictEqual(R.formatNum(3), '3.00');
        assert.strictEqual(R.formatNum(3.456), '3.46');
    });

    test('media divide soma por contagem', () => {
        assert.strictEqual(R.getAvg(10, 4), '2.50');
    });

    test('contagem zero nao vira divisao por zero', () => {
        assert.strictEqual(R.getAvg(10, 0), '0.00');
        assert.strictEqual(R.getAvg(0, 0), '0.00');
    });
});

describe('getSoftColor', () => {
    test('clareia na direcao do branco conforme o fator', () => {
        assert.strictEqual(R.getSoftColor('#000000', 0), 'rgb(0, 0, 0)');
        assert.strictEqual(R.getSoftColor('#000000', 1), 'rgb(255, 255, 255)');
        assert.strictEqual(R.getSoftColor('#000000', 0.85), 'rgb(217, 217, 217)');
    });

    test('aceita a forma curta de 3 digitos', () => {
        assert.strictEqual(R.getSoftColor('#fff', 0), 'rgb(255, 255, 255)');
    });

    test('descarta o canal alpha de #rrggbbaa', () => {
        assert.strictEqual(R.getSoftColor('#3daa4380', 0), R.getSoftColor('#3daa43', 0));
    });

    test('funciona sem o # inicial', () => {
        assert.strictEqual(R.getSoftColor('3daa43', 0), 'rgb(61, 170, 67)');
    });
});

describe('_esc', () => {
    test('escapa os caracteres que quebrariam o HTML', () => {
        assert.strictEqual(R._esc('<script>'), '&lt;script&gt;');
        assert.strictEqual(R._esc('a & b'), 'a &amp; b');
        assert.strictEqual(R._esc('diz "oi"'), 'diz &quot;oi&quot;');
    });

    test('escapa o & antes dos demais, sem escape duplo invertido', () => {
        assert.strictEqual(R._esc('&lt;'), '&amp;lt;');
    });
});

describe('_safeUrl', () => {
    test('deixa passar http e https', () => {
        assert.strictEqual(R._safeUrl('https://doi.org/10.1/x'), 'https://doi.org/10.1/x');
        assert.strictEqual(R._safeUrl('http://exemplo.br'), 'http://exemplo.br');
    });

    // O ponto da funcao: nada que nao seja http(s) vira href.
    test('recusa javascript:, data: e caminhos relativos', () => {
        assert.strictEqual(R._safeUrl('javascript:alert(1)'), '');
        assert.strictEqual(R._safeUrl('data:text/html,<script>'), '');
        assert.strictEqual(R._safeUrl('/caminho/local'), '');
        assert.strictEqual(R._safeUrl(''), '');
        assert.strictEqual(R._safeUrl(null), '');
    });

    test('escapa aspas da URL aceita', () => {
        assert.strictEqual(R._safeUrl('https://x.br/?a="b"'), 'https://x.br/?a=&quot;b&quot;');
    });
});

describe('calculateReportStats', () => {
    const pubs = [
        { year: 2024, jif: 9.0, authorCount: 3, authorRank: 1 }, // high  (>= 5)
        { year: 2024, jif: 3.0, authorCount: 2, authorRank: 2 }, // mid   (>= 2)
        { year: 2024, jif: 1.0, authorCount: 2, authorRank: 2 }, // low   (<  2)
        { year: 2024, jif: 0,   authorCount: 1, authorRank: 1 }  // noJcr
    ];
    // (pubs, patents, events, supervisions, declaredCitations, currentYear,
    //  customYears, startRecent, startLast10, startCustom, highJcr, lowJcr)
    const stats = R.calculateReportStats(pubs, [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);

    test('classifica cada artigo na faixa de JCR correta', () => {
        assert.strictEqual(stats.all.high.count, 1);
        assert.strictEqual(stats.all.mid.count, 1);
        assert.strictEqual(stats.all.low.count, 1);
        assert.strictEqual(stats.all.noJcr, 1);
    });

    test('soma o fator de impacto so dos artigos com JCR', () => {
        assert.strictEqual(stats.all.total.countWithJcr, 3);
        assert.strictEqual(stats.all.total.sum, 13);
        assert.strictEqual(stats.all.total.count, 4);
    });

    test('deduz primeiro autor de authorRank quando isFirstAuthor nao vem', () => {
        assert.strictEqual(stats.all.total.firstAuthorCount, 2);
    });

    test('ultimo autor exige rank igual a contagem e mais de um autor', () => {
        assert.strictEqual(stats.all.total.lastAuthorCount, 2);
    });

    test('artigo marcado com et al entra em gcCount e fica fora do nao-GC', () => {
        const comEtAl = R.calculateReportStats(
            [{ year: 2024, jif: 4.0, authorCount: 900, authorRank: 500, hasEtAl: true }],
            [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        assert.strictEqual(comEtAl.all.total.gcCount, 1);
        assert.strictEqual(comEtAl.all.total.countNonGc, 0);
        assert.strictEqual(comEtAl.all.total.sumAuthorsNonGc, 0);
    });

    test('lista vazia devolve estrutura zerada, sem quebrar', () => {
        const vazio = R.calculateReportStats([], [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        assert.strictEqual(vazio.all.total.count, 0);
        assert.strictEqual(vazio.all.noJcr, 0);
        assert.strictEqual(vazio.all.qualis.sumPontos, 0);
        assert.strictEqual(vazio.all.quartil.Q1, 0);
    });

    test('calcula estatisticas de Qualis, Quartis, SJR e CiteScore', () => {
        const pubsBio = [
            { year: 2024, jif: 4.5, qualis: 'A1', quartil: 'Q1', sjr: 2.1, citeScore: 5.0 },
            { year: 2024, jif: 2.0, qualis: 'A3', quartil: 'Q2', sjr: 0.8, citeScore: 2.5 },
            { year: 2024, jif: 0,   qualis: 'B2', quartil: 'none' }
        ];
        const s = R.calculateReportStats(pubsBio, [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        assert.strictEqual(s.all.qualis.A1, 1);
        assert.strictEqual(s.all.qualis.A3, 1);
        assert.strictEqual(s.all.qualis.B2, 1);
        assert.strictEqual(s.all.qualis.totalA, 2);
        assert.strictEqual(s.all.qualis.sumPontos, 100 + 70 + 25);
        assert.strictEqual(s.all.quartil.Q1, 1);
        assert.strictEqual(s.all.quartil.Q2, 1);
        assert.strictEqual(s.all.quartil.none, 1);
        assert.strictEqual(s.all.sjr.count, 2);
        assert.strictEqual(s.all.citeScore.count, 2);
    });
});

describe('histogramas de Qualis e Quartil e Resumo Executivo', () => {
    const pubs = [
        { year: 2024, jif: 4.5, qualis: 'A1', quartil: 'Q1' },
        { year: 2024, jif: 2.0, qualis: 'A3', quartil: 'Q2' }
    ];

    test('generateQualisHistogramHTML gera barras para A1 e A3', () => {
        const html = R.generateQualisHistogramHTML(pubs);
        assert.ok(html.includes('Distribuição Qualis CAPES'));
        assert.ok(html.includes('Qualis A1'));
        assert.ok(html.includes('Qualis A3'));
    });

    test('generateQuartileHistogramHTML gera barras para Q1 e Q2', () => {
        const html = R.generateQuartileHistogramHTML(pubs);
        assert.ok(html.includes('Quartis SJR'));
        assert.ok(html.includes('Q1'));
        assert.ok(html.includes('Q2'));
    });

    test('generateExecutiveSummaryHTML gera cards de resumo com Score e % Q1', () => {
        const s = R.calculateReportStats(pubs, [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        const html = R.generateExecutiveSummaryHTML(s, 2);
        assert.ok(html.includes('Pontuação Qualis'));
        assert.ok(html.includes('Q1 SJR'));
        assert.ok(html.includes('Qualis A'));
        assert.ok(html.includes('Q1 OpenAlex'));
        assert.ok(html.includes('jcr-metrica-openalex'), 'cards levam a classe da metrica');
    });

    test('generateOpenAlexQuartileHistogramHTML conta pelo oaQuartil', () => {
        const html = R.generateOpenAlexQuartileHistogramHTML([{ oaQuartil: 'Q1' }, { oaQuartil: 'Q1' }, {}]);
        assert.ok(html.includes('Quartis de impacto OpenAlex'));
        assert.ok(html.includes('Q1 (Top 25%): 2 artigos'));
        assert.ok(html.includes('Sem Quartil: 1 artigos'));
    });

    test('calculateReportStats soma impacto OpenAlex, quartis OpenAlex e DOAJ', () => {
        const s = R.calculateReportStats([
            { year: 2024, jif: 1, oaImpacto: 2.0, oaQuartil: 'Q1', doaj: true },
            { year: 2024, jif: 1, oaImpacto: 1.0, oaQuartil: 'Q3' },
            { year: 2024, jif: 1 }
        ], [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        assert.strictEqual(s.all.oaImpacto.sum, 3);
        assert.strictEqual(s.all.oaImpacto.count, 2);
        assert.strictEqual(s.all.quartilOa.Q1, 1);
        assert.strictEqual(s.all.quartilOa.none, 1);
        assert.strictEqual(s.all.doaj, 1);
    });

    test('atualizarMetricas corrige registros antigos pelo ISSN', () => {
        const pubs = [{ issn: '0100-736X', qualis: 'A1', quartil: 'Q1', qualisEstimado: true }];
        R.atualizarMetricas(pubs);
        assert.strictEqual(pubs[0].qualis, 'B1');
        assert.strictEqual(pubs[0].quartil, 'Q3');
        assert.strictEqual(pubs[0].qualisEstimado, undefined);
    });

    test('metricasEfetivas liga tudo por padrao', () => {
        assert.deepStrictEqual(R.metricasEfetivas(undefined), { qualis: true, sjr: true, openalex: true });
        assert.deepStrictEqual(R.metricasEfetivas({ sjr: false }), { qualis: true, sjr: false, openalex: true });
        assert.deepStrictEqual(R.opcoesEfetivas({ metricas: { openalex: false } }).metricas, { qualis: true, sjr: true, openalex: false });
    });
});

// A faixa de JCR estava repetida em cinco lugares (tres em report_utils, uma em
// db_tools e uma em content.js). Um limiar interpretado de forma diferente em
// qualquer uma faria os mesmos artigos cairem em faixas distintas conforme a tela.
describe('faixaDeJcr', () => {
    const faixa = (v) => R.faixaDeJcr(v, 7.0, 1.5);

    test('os limiares sao inclusivos', () => {
        assert.strictEqual(faixa(7.0), 'high');
        assert.strictEqual(faixa(1.5), 'mid');
    });

    test('logo abaixo do limiar cai na faixa de baixo', () => {
        assert.strictEqual(faixa(6.999), 'mid');
        assert.strictEqual(faixa(1.4999), 'low');
    });

    test('aceita o valor como texto, que e como vem do PDF e do CV', () => {
        assert.strictEqual(faixa('12.5'), 'high');
        assert.strictEqual(faixa('3'), 'mid');
        assert.strictEqual(faixa('0.8'), 'low');
    });

    // "Sem JCR" nao e o mesmo que "JCR baixo": o artigo existe, so nao tem fator
    // de impacto conhecido, e e contado numa coluna propria.
    test('ausente, vazio, zero e negativo sao noJcr, nao low', () => {
        [null, undefined, '', 0, '0', -2].forEach(v => {
            assert.strictEqual(faixa(v), 'noJcr', JSON.stringify(v));
        });
    });

    test('texto nao numerico tambem e noJcr', () => {
        assert.strictEqual(faixa('abc'), 'noJcr');
    });

    test('respeita limiares diferentes dos padroes', () => {
        assert.strictEqual(R.faixaDeJcr(6, 10, 5), 'mid');
        assert.strictEqual(R.faixaDeJcr(6, 1, 0.1), 'high');
    });
});

// O fator de impacto tem dois formatos: impactFactor em memoria (o que os leitores
// devolvem) e jif no banco (extractData converte ao salvar). Este acessor cobre o
// caso comum; o filtro do relatorio em db_tools inverte a ordem de proposito,
// porque la os dados vem do banco.
describe('valorJcr', () => {
    test('prefere impactFactor, o formato em memoria', () => {
        assert.strictEqual(R.valorJcr({ impactFactor: '3.5', jif: 9 }), '3.5');
    });

    test('usa jif quando nao ha impactFactor', () => {
        assert.strictEqual(R.valorJcr({ jif: 2.4 }), 2.4);
    });

    // impactFactor: 0 e um valor lido, nao ausencia: nao pode cair para o jif
    test('impactFactor zero nao e tratado como ausente', () => {
        assert.strictEqual(R.valorJcr({ impactFactor: 0, jif: 9 }), 0);
    });

    test('sem nenhum dos dois, devolve undefined', () => {
        assert.strictEqual(R.valorJcr({}), undefined);
        assert.strictEqual(R.valorJcr(null), undefined);
    });
});

// O agrupamento por periodico e mais complicado do que parece: o mesmo periodico
// chega com grafias diferentes, as vezes com ISSN e as vezes sem, e o fator de
// impacto nem sempre vem. Saiu de dentro de generateJournalTableHTML.
describe('agruparPorPeriodico', () => {
    const P = (nome, issn, jif, ano) => ({ journalName: nome, issn, jif, year: ano, wosCitations: 0, scopusCitations: 0 });
    const nomes = (r) => r.map(j => j.name).sort();

    test('o ISSN une grafias diferentes do mesmo periodico', () => {
        const r = R.agruparPorPeriodico([
            P('Physical Review B', '1098-0121', 3.9, 2022),
            P('PHYS REV B', '1098-0121', 3.9, 2021),
        ], null, 2026);
        assert.strictEqual(r.length, 1);
        assert.strictEqual(r[0].count, 2);
    });

    test('sem ISSN, une pelo nome quando o JIF bate', () => {
        const r = R.agruparPorPeriodico([
            P('Nature Physics', '', 19.6, 2022),
            P('NATURE PHYSICS', '', 19.6, 2021),
        ], null, 2026);
        assert.strictEqual(r.length, 1);
        assert.strictEqual(r[0].count, 2);
    });

    // Mesmo nome com JIF diferente sao periodicos distintos, nao um erro de grafia.
    test('mesmo nome com JIF diferente fica separado', () => {
        const r = R.agruparPorPeriodico([
            P('Acta Cientifica', '', 1.2, 2022),
            P('Acta Cientifica', '', 4.8, 2021),
        ], null, 2026);
        assert.strictEqual(r.length, 2);
    });

    test('artigo sem JIF entra no grupo mais populoso daquele nome', () => {
        const r = R.agruparPorPeriodico([
            P('Revista X', '', 2.0, 2022), P('Revista X', '', 2.0, 2021),
            P('Revista X', '', 0, 2020), P('Revista X', '', 0, 2019),
        ], null, 2026);
        assert.strictEqual(r.length, 1);
        assert.strictEqual(r[0].count, 4);
        assert.strictEqual(r[0].jif, 2);
    });

    // O nome vem do Lattes com sufixos entre parenteses, as vezes mais de um.
    test('descarta sufixos entre parenteses, inclusive repetidos', () => {
        const r = R.agruparPorPeriodico([
            P('Journal of Physics (Print) (Online)', '', 2.2, 2022),
            P('Journal of Physics', '', 2.2, 2021),
        ], null, 2026);
        assert.strictEqual(r.length, 1);
        assert.strictEqual(r[0].name, 'Journal of Physics');
    });

    test('o corte de anos descarta o que e mais antigo', () => {
        const pubs = [P('Rev W', '', 1, 1990), P('Rev W', '', 1, 2022)];
        assert.strictEqual(R.agruparPorPeriodico(pubs, null, 2026)[0].count, 2);   // null = sem corte
        assert.strictEqual(R.agruparPorPeriodico(pubs, 5, 2026)[0].count, 1);
    });

    test('publicacao sem nome de periodico e ignorada', () => {
        const r = R.agruparPorPeriodico([P('', '1234-5678', 3, 2022)], null, 2026);
        assert.deepStrictEqual(r, []);
    });

    test('entrada invalida devolve lista vazia', () => {
        assert.deepStrictEqual(R.agruparPorPeriodico([], null, 2026), []);
        assert.deepStrictEqual(R.agruparPorPeriodico(null, null, 2026), []);
    });
});

// Classificacao de orientacoes: eram closures dentro do grafico por ano. A ordem
// dos testes importa mais do que parece — "pos-doutorado" contem "doutorado".
describe('tipoDeOrientacao', () => {
    const t = (cat, ref) => R.tipoDeOrientacao({ category: cat, reference: ref || '' });

    test('reconhece os tipos principais', () => {
        assert.strictEqual(t('Tese de doutorado'), 'doutorado');
        assert.strictEqual(t('Dissertação de mestrado'), 'mestrado');
        assert.strictEqual(t('Iniciação científica'), 'ic');
    });

    // Inverter a ordem faria TODA supervisao de pos-doutorado virar doutorado,
    // inflando justamente a contagem que mais pesa na avaliacao.
    test('pos-doutorado nao e lido como doutorado, em nenhuma das grafias', () => {
        ['Supervisão de pós-doutorado', 'Supervisao de pos-doutorado',
         'Supervisão de pós doutorado', 'Supervisao de pos doutorado'].forEach(c => {
            assert.strictEqual(t(c), 'posdoc', c);
        });
    });

    test('pos-doutorado tambem e reconhecido pela referencia', () => {
        assert.strictEqual(t('Outras', 'estágio de pós-doutorado no exterior'), 'posdoc');
    });

    test('o que nao casa com nenhum tipo vai para outras', () => {
        assert.strictEqual(t('Orientações de outra natureza'), 'outras');
        assert.strictEqual(t('Trabalho de conclusão de curso de graduação'), 'outras');
        assert.strictEqual(t(''), 'outras');
    });
});

describe('ehCoorientacao', () => {
    test('reconhece as duas grafias, na categoria ou na referencia', () => {
        assert.strictEqual(R.ehCoorientacao({ category: 'Tese de doutorado (Coorientador)' }), true);
        assert.strictEqual(R.ehCoorientacao({ category: 'Tese', reference: 'Co-orientador: Fulano' }), true);
    });

    test('orientacao comum nao e coorientacao', () => {
        assert.strictEqual(R.ehCoorientacao({ category: 'Tese de doutorado', reference: 'Orientador: Fulano' }), false);
        assert.strictEqual(R.ehCoorientacao({}), false);
    });
});

describe('subtipoDeOutras', () => {
    const s = (cat, ref) => R.subtipoDeOutras({ category: cat, reference: ref || '' });

    test('agrupa graduacao e TCC sob o mesmo rotulo', () => {
        assert.strictEqual(s('Trabalho de conclusão de curso de graduação'), 'TCC / Graduação');
    });

    test('agrupa especializacao e aperfeicoamento', () => {
        assert.strictEqual(s('Monografia de conclusão de curso de aperfeiçoamento/especialização'),
                           'Especialização / Aperfeiçoamento');
    });

    test('outra natureza tem rotulo proprio', () => {
        assert.strictEqual(s('Orientações de outra natureza'), 'Outra natureza');
    });

    // O sufixo (Coorientador) e informacao de papel, nao de tipo: sem remove-lo, a
    // mesma categoria apareceria duas vezes na tabela.
    test('remove o sufixo de coorientador do rotulo', () => {
        assert.strictEqual(s('Categoria Estranha (Coorientador)'), 'Categoria Estranha');
    });

    test('sem categoria, cai em Outras', () => {
        assert.strictEqual(s(''), 'Outras');
    });
});

// A ordem das linhas desta tabela ja divergiu entre os tres lugares que a
// montavam: a do topo do CV mostrava 10 anos antes de 5, e a redesenhada ao mexer
// nos filtros invertia as duas. Os numeros estavam certos, mas as linhas trocavam
// de lugar ao marcar o filtro, o que faz comparar periodos diferentes sem perceber.
describe('corpoTabelaPublicacoes', () => {
    const faixa = { count: 0, sum: 0 };
    const bloco = { total: { count: 0, sum: 0, papersWithJcr: 0, firstAuthorCount: 0, lastAuthorCount: 0, gcCount: 0, authorCountSum: 0 },
                    high: faixa, mid: faixa, low: faixa, noJcr: 0 };
    const stats = { all: bloco, last10: bloco, recent: bloco, custom: bloco };
    const anos = { min: 2000, max: 2026, last10: 2016, recent: 2021 };

    test('a ordem e Total, 10 anos, 5 anos e o periodo escolhido', () => {
        const html = R.corpoTabelaPublicacoes(stats, anos, '3 anos (2023 - 2026)');
        const rotulos = html.match(/Total \(|10 anos \(|5 anos \(|3 anos \(/g);
        assert.deepStrictEqual(rotulos, ['Total (', '10 anos (', '5 anos (', '3 anos (']);
    });

    test('10 anos vem sempre antes de 5 anos', () => {
        const html = R.corpoTabelaPublicacoes(stats, anos, 'x');
        assert.ok(html.indexOf('10 anos') < html.indexOf('5 anos'),
            '10 anos precisa vir antes de 5 anos');
    });

    test('os intervalos de cada linha saem dos anos recebidos', () => {
        const html = R.corpoTabelaPublicacoes(stats, anos, 'x');
        assert.ok(html.includes('Total (2000–2026)'));
        assert.ok(html.includes('10 anos (2016–2026)'));
        assert.ok(html.includes('5 anos (2021–2026)'));
    });

    // No CV o rotulo do periodo e um <input> editavel; no relatorio e so o numero.
    test('o rotulo do periodo entra como veio, inclusive com HTML', () => {
        const html = R.corpoTabelaPublicacoes(stats, anos, '<input id="custom-year-input" value="7">');
        assert.ok(html.includes('<input id="custom-year-input" value="7">'));
    });

    test('devolve quatro linhas', () => {
        const html = R.corpoTabelaPublicacoes(stats, anos, 'x');
        assert.strictEqual((html.match(/<tr/g) || []).length, 4);
    });
});

// Patentes por situacao e trabalhos em eventos por tipo tem a mesma forma — uma
// linha por categoria nos quatro periodos, mais o Total. Estavam escritas quatro
// vezes: a tabela do CV e a do relatorio, para cada uma das duas.
describe('corpoTabelaContagens', () => {
    const pat = (c) => ({ patents: { statusCounts: c, total: Object.values(c).reduce((a, b) => a + b, 0) } });
    const stats = {
        all: pat({ 'Depositada': 3, 'Concedida': 2 }),
        last10: pat({ 'Depositada': 2, 'Concedida': 1 }),
        recent: pat({ 'Depositada': 1 }),
        custom: pat({}),
    };
    const html = () => R.corpoTabelaContagens(stats, 'patents', 'statusCounts');

    test('uma linha por categoria, mais a linha de Total', () => {
        assert.strictEqual((html().match(/<tr/g) || []).length, 3);
    });

    test('as categorias saem em ordem alfabetica', () => {
        const rotulos = html().match(/text-align: left;">([^<]+)</g).map(m => m.replace(/.*">/, '').replace('<', ''));
        assert.deepStrictEqual(rotulos, ['Concedida', 'Depositada', 'Total']);
    });

    test('as colunas sao os quatro periodos, nesta ordem', () => {
        // Concedida: 2 no total, 1 em 10 anos, 0 em 5 anos, 0 no periodo escolhido
        const linha = html().split('<tr').find(l => l.includes('Concedida'));
        const valores = (linha.match(/>(\d+)<\/td>/g) || []).map(m => m.replace(/\D/g, ''));
        assert.deepStrictEqual(valores, ['2', '1', '0', '0']);
    });

    test('a linha de Total usa os totais de cada periodo', () => {
        const linha = html().split('<tr').find(l => l.includes('>Total<'));
        const valores = (linha.match(/>(\d+)<\/td>/g) || []).map(m => m.replace(/\D/g, ''));
        assert.deepStrictEqual(valores, ['5', '3', '1', '0']);
    });

    test('escapa o nome da categoria', () => {
        const st = { all: pat({ 'A & B <x>': 1 }), last10: pat({}), recent: pat({}), custom: pat({}) };
        assert.ok(R.corpoTabelaContagens(st, 'patents', 'statusCounts').includes('A &amp; B &lt;x&gt;'));
    });

    test('serve igual para eventos, que usam outro mapa', () => {
        const ev = (c) => ({ events: { typeCounts: c, total: Object.values(c).reduce((a, b) => a + b, 0) } });
        const st = { all: ev({ 'Painel': 2 }), last10: ev({ 'Painel': 1 }), recent: ev({}), custom: ev({}) };
        assert.ok(R.corpoTabelaContagens(st, 'events', 'typeCounts').includes('Painel'));
    });

    test('entrada sem o campo esperado devolve vazio, sem lancar', () => {
        assert.strictEqual(R.corpoTabelaContagens({ all: {} }, 'patents', 'statusCounts'), '');
        assert.strictEqual(R.corpoTabelaContagens(null, 'patents', 'statusCounts'), '');
    });
});

// A linha de orientacao do CV Lattes traz aluno, titulo, ano e instituicao num texto
// so. Os casos abaixo sao linhas REAIS dos curriculos de test_pages.
describe('camposDaOrientacao', () => {
    const CONCLUIDA = {
        category: 'Dissertação de mestrado', status: 'Concluída', year: 2023,
        institution: 'Universidade Federal do Ceará',
        reference: 'Otávio Peixoto Furtado. Low temperature structural phase transitions of the '
            + 'lead-free hybrid vacancy-ordered perovskite (DMA)2SnBr6". 2023. Dissertação '
            + '(Mestrado em Física) - Universidade Federal do Ceará, Coordenação de '
            + 'Aperfeiçoamento de Pessoal de Nível Superior. Orientador: Ricardo Nunes Barbosa.'
    };

    test('separa os cinco campos de uma orientacao concluida', () => {
        const c = R.camposDaOrientacao(CONCLUIDA);
        assert.strictEqual(c.aluno, 'Otávio Peixoto Furtado');
        assert.ok(c.titulo.startsWith('Low temperature structural phase transitions'));
        assert.ok(!c.titulo.includes('2023'));
        assert.strictEqual(c.instituicao, 'Universidade Federal do Ceará');
        assert.strictEqual(c.ano, 2023);
        assert.strictEqual(c.tipo, 'Dissertação de mestrado');
    });

    // "Cláudio de Oliveira A. Castro": cortar no primeiro ponto daria "Cláudio de
    // Oliveira A" como aluno e jogaria "Castro" para dentro do titulo.
    test('nome com inicial abreviada nao e cortado no ponto da abreviatura', () => {
        const c = R.camposDaOrientacao({
            category: 'Tese de doutorado', status: 'Em andamento', year: NaN, institution: '',
            reference: 'Cláudio de Oliveira A. Castro. Desenvolvimento de células solares a base '
                + 'de perovskitas. Início: 2024. Tese (Doutorado em Física) - Universidade Federal '
                + 'do Ceará, Conselho Nacional de Desenvolvimento Científico e Tecnológico. (Orientador).'
        });
        assert.strictEqual(c.aluno, 'Cláudio de Oliveira A. Castro');
        assert.strictEqual(c.titulo, 'Desenvolvimento de células solares a base de perovskitas');
        assert.strictEqual(c.ano, 2024);
    });

    // O ano lido e o de INICIO, e quem separa as em andamento das concluidas e a flag —
    // o tipo fica com a categoria limpa, porque a secao "Em andamento" ja diz o resto.
    test('em andamento le o ano de inicio e marca a flag', () => {
        const c = R.camposDaOrientacao({
            category: 'Dissertação de mestrado', status: 'Em andamento', year: NaN, institution: '',
            reference: 'Felipe Alison Costa Alves. Determinação do gap de energia sob condições '
                + 'extremas. Início: 2025. Dissertação (Mestrado profissional em Física) - '
                + 'Universidade Federal do Ceará, CAPES. (Orientador).'
        });
        assert.strictEqual(c.ano, 2025);
        assert.strictEqual(c.tipo, 'Dissertação de mestrado');
        assert.strictEqual(c.emAndamento, true);
    });

    // A supervisao de pos-doutorado costuma vir sem titulo nenhum.
    test('sem titulo devolve o campo vazio, e nao parte do nome', () => {
        const c = R.camposDaOrientacao({
            category: 'Supervisão de pós-doutorado', status: 'Em andamento', year: NaN, institution: '',
            reference: 'Laura Maria Teodorio Vidal. Início: 2024. Universidade Federal do Ceará, '
                + 'Financiadora de Estudos e Projetos.'
        });
        assert.strictEqual(c.aluno, 'Laura Maria Teodorio Vidal');
        assert.strictEqual(c.titulo, '');
        assert.strictEqual(c.instituicao, 'Universidade Federal do Ceará');
        assert.strictEqual(c.ano, 2024);
    });

    // "Início: 2026 - UFJF": o ano nao e seguido de ponto, e a captura devolve
    // institution vazia. A lista tem de achar a instituicao mesmo assim.
    test('acha a instituicao quando o ano e seguido de travessao', () => {
        const c = R.camposDaOrientacao({
            category: 'Iniciação científica', status: 'Em andamento', year: NaN, institution: '',
            reference: 'Amanda Soares Porfírio. Síntese e caracterização de pontos de carbono: um '
                + 'estudo teórico experimental. Início: 2026 - Universidade Federal de Juiz de Fora, '
                + 'Fundação de Amparo à Pesquisa do Estado de Minas Gerais. (Orientador).'
        });
        assert.strictEqual(c.instituicao, 'Universidade Federal de Juiz de Fora');
        assert.strictEqual(c.ano, 2026);
    });

    test('o ano do registro tem precedencia sobre o texto', () => {
        const c = R.camposDaOrientacao(Object.assign({}, CONCLUIDA, { year: 2021 }));
        assert.strictEqual(c.ano, 2021);
    });

    test('entrada vazia nao quebra', () => {
        const c = R.camposDaOrientacao(null);
        assert.strictEqual(c.aluno, '');
        assert.strictEqual(c.titulo, '');
        assert.strictEqual(c.tipo, 'Outras');
    });
});

describe('orientacoesAgrupadas', () => {
    const item = (nome, ano, cat, status) => ({
        category: cat, status: status || 'Concluída', year: ano, institution: 'UFC',
        reference: nome + '. Titulo qualquer. ' + ano + '. ' + cat + ' (X em Y) - UFC, CAPES.'
    });
    const emCurso = (nome, ano, cat) => item(nome, ano, cat, 'Em andamento');
    const titulos = (blocos) => blocos.map(b => b.titulo);

    test('por ano: anos em ordem decrescente', () => {
        const b = R.orientacoesAgrupadas([item('Ana Alves', 2019, 'Tese de doutorado'),
                                          item('Bruno Braga', 2024, 'Tese de doutorado'),
                                          item('Carla Costa', 2021, 'Tese de doutorado')], 100, 2026, 'ano');
        assert.deepStrictEqual(titulos(b), ['2024', '2021', '2019']);
    });

    // A secao Em andamento vem ANTES do primeiro ano: uma tese que comecou em 2023 e
    // continua em curso nao e producao de 2023.
    test('por ano: Em andamento abre a lista, antes do primeiro ano', () => {
        const b = R.orientacoesAgrupadas([item('Ana Alves', 2024, 'Tese de doutorado'),
                                          emCurso('Bruno Braga', 2023, 'Tese de doutorado')], 100, 2026, 'ano');
        assert.deepStrictEqual(titulos(b), ['Em andamento', '2024']);
        assert.strictEqual(b[0].grupos[0].itens[0].aluno, 'Bruno Braga');
    });

    test('por ano: dentro do ano as categorias vao da mais graduada para a menos', () => {
        const b = R.orientacoesAgrupadas([
            item('Ana Alves', 2024, 'Iniciação científica'),
            item('Bruno Braga', 2024, 'Tese de doutorado'),
            item('Carla Costa', 2024, 'Supervisão de pós-doutorado'),
            item('Diego Dias', 2024, 'Dissertação de mestrado')
        ], 100, 2026, 'ano');
        assert.deepStrictEqual(b[0].grupos.map(g => g.titulo), [
            'Supervisão de pós-doutorado', 'Tese de doutorado',
            'Dissertação de mestrado', 'Iniciação científica'
        ]);
    });

    test('por categoria: categorias no primeiro nivel, anos no segundo', () => {
        const b = R.orientacoesAgrupadas([
            item('Ana Alves', 2019, 'Dissertação de mestrado'),
            item('Bruno Braga', 2024, 'Tese de doutorado'),
            item('Carla Costa', 2021, 'Tese de doutorado')
        ], 100, 2026, 'categoria');
        assert.deepStrictEqual(titulos(b), ['Tese de doutorado', 'Dissertação de mestrado']);
        assert.deepStrictEqual(b[0].grupos.map(g => g.titulo), ['2024', '2021']);
    });

    test('por categoria: Em andamento abre cada categoria', () => {
        const b = R.orientacoesAgrupadas([item('Ana Alves', 2024, 'Tese de doutorado'),
                                          emCurso('Bruno Braga', 2023, 'Tese de doutorado')], 100, 2026, 'categoria');
        assert.deepStrictEqual(b[0].grupos.map(g => g.titulo), ['Em andamento', '2024']);
    });

    test('a ordem padrao e por ano', () => {
        const itens = [item('Ana Alves', 2024, 'Tese de doutorado')];
        assert.deepStrictEqual(titulos(R.orientacoesAgrupadas(itens, 100, 2026)),
                               titulos(R.orientacoesAgrupadas(itens, 100, 2026, 'ano')));
    });

    test('dentro do grupo os alunos saem em ordem alfabetica', () => {
        const b = R.orientacoesAgrupadas([item('Zulmira Xavier', 2024, 'Tese de doutorado'),
                                          item('Ana Yamada', 2024, 'Tese de doutorado')], 100, 2026, 'ano');
        assert.deepStrictEqual(b[0].grupos[0].itens.map(i => i.aluno), ['Ana Yamada', 'Zulmira Xavier']);
    });

    test('o filtro de anos corta as concluidas pelo ano atual', () => {
        const itens = [item('Ana Alves', 2026, 'Tese de doutorado'), item('Bruno Braga', 2018, 'Tese de doutorado')];
        assert.deepStrictEqual(titulos(R.orientacoesAgrupadas(itens, 3, 2026, 'ano')), ['2026']);
        assert.deepStrictEqual(titulos(R.orientacoesAgrupadas(itens, 100, 2026, 'ano')), ['2026', '2018']);
    });

    // Zero nao e atalho para "tudo": zero ano de recuo e o ano corrente sozinho, igual
    // ao campo "Periodo (anos)" da lista de publicacoes. Para ver tudo poe-se um numero
    // grande; so o campo vazio (NaN) desliga o corte.
    test('zero ano de recuo e o ano corrente sozinho', () => {
        const itens = [item('Ana Alves', 2026, 'Tese de doutorado'), item('Bruno Braga', 2025, 'Tese de doutorado')];
        assert.deepStrictEqual(titulos(R.orientacoesAgrupadas(itens, 0, 2026, 'ano')), ['2026']);
        assert.deepStrictEqual(titulos(R.orientacoesAgrupadas(itens, '', 2026, 'ano')), ['2026', '2025']);
    });

    // Filtrar as em andamento pelo ano de inicio esconderia justamente os doutorados
    // longos, que sao os que mais interessam num relatorio de equipe.
    test('o filtro de anos NAO corta as em andamento', () => {
        const b = R.orientacoesAgrupadas([emCurso('Ana Alves', 2015, 'Tese de doutorado')], 3, 2026, 'ano');
        assert.deepStrictEqual(titulos(b), ['Em andamento']);
    });

    // Num relatorio de equipe o orientador e o coorientador listam o mesmo aluno.
    test('mesmo aluno, ano e titulo entram uma vez so', () => {
        const a = item('Joao Silva', 2024, 'Tese de doutorado');
        assert.strictEqual(R.orientacoesAgrupadas([a, Object.assign({}, a)], 100, 2026, 'ano')[0].total, 1);
    });

    test('a mesma pessoa concluida e em andamento sao registros diferentes', () => {
        const fim = item('Joao Silva', 2024, 'Tese de doutorado');
        const curso = emCurso('Joao Silva', 2024, 'Tese de doutorado');
        assert.deepStrictEqual(titulos(R.orientacoesAgrupadas([fim, curso], 100, 2026, 'ano')),
                               ['Em andamento', '2024']);
    });

    test('concluida sem ano legivel fica de fora', () => {
        const semAno = { category: 'Tese de doutorado', status: 'Concluída', year: NaN,
                         institution: '', reference: 'Fulano de Tal. Sem ano nenhum aqui.' };
        assert.deepStrictEqual(R.orientacoesAgrupadas([semAno], 100, 2026, 'ano'), []);
    });

    test('aceita tanto o array cru quanto o objeto com .raw', () => {
        const i = item('Ana Alves', 2024, 'Tese de doutorado');
        assert.strictEqual(R.orientacoesAgrupadas({ raw: [i] }, 100, 2026, 'ano').length, 1);
        assert.deepStrictEqual(R.orientacoesAgrupadas(null, 100, 2026, 'ano'), []);
    });
});

describe('orientacaoEmLinha', () => {
    test('os cinco campos na ordem pedida, separados por ponto', () => {
        assert.strictEqual(
            R.orientacaoEmLinha({ aluno: 'Ana Souza', titulo: 'Um titulo', instituicao: 'UFC',
                                  ano: 2024, tipo: 'Tese de doutorado', emAndamento: false }),
            'Ana Souza. Um titulo. UFC. 2024. Tese de doutorado');
    });

    test('em andamento diz que o ano e o de inicio', () => {
        assert.ok(R.orientacaoEmLinha({ aluno: 'Ana', titulo: '', instituicao: 'UFC',
                                        ano: 2023, tipo: 'Tese de doutorado', emAndamento: true })
            .includes('início 2023'));
    });

    // O pos-doutorado costuma vir sem titulo; sem o filtro sobraria ".." na frase.
    test('campo vazio some, em vez de deixar pontos soltos', () => {
        const l = R.orientacaoEmLinha({ aluno: 'Ana', titulo: '', instituicao: 'UFC',
                                        ano: 2024, tipo: 'Supervisão de pós-doutorado', emAndamento: false });
        assert.strictEqual(l, 'Ana. UFC. 2024. Supervisão de pós-doutorado');
        assert.ok(!l.includes('..'));
    });

    test('entrada vazia devolve string vazia', () => {
        assert.strictEqual(R.orientacaoEmLinha(null), '');
    });
});

describe('orientacoesEmTexto', () => {
    const blocos = () => R.orientacoesAgrupadas([
        { category: 'Tese de doutorado', status: 'Concluída', year: 2024, institution: 'UFC',
          reference: 'Ana Souza. Um titulo. 2024. Tese (Doutorado em Física) - UFC, CAPES.' },
        { category: 'Tese de doutorado', status: 'Em andamento', year: 2023, institution: 'UFC',
          reference: 'Bruno Lima. Outro titulo. Início: 2023. Tese (Doutorado em Física) - UFC, CAPES.' }
    ], 100, 2026, 'ano');

    test('leva os titulos das secoes, na ordem da tela', () => {
        const linhas = R.orientacoesEmTexto(blocos()).split('\n').filter(l => l !== '');
        assert.strictEqual(linhas[0], 'Em andamento');
        assert.ok(linhas[2].trim().startsWith('Bruno Lima'));
        assert.strictEqual(linhas[3], '2024');
        assert.ok(linhas[5].trim().startsWith('Ana Souza'));
    });

    // Numero colado num documento vira texto fixo: inserir ou tirar uma linha depois
    // obrigaria a renumerar tudo a mao. Quem numera e o editor de texto.
    test('por padrao NAO numera', () => {
        assert.ok(!/^\s*\d+\.\s/m.test(R.orientacoesEmTexto(blocos())));
    });

    test('a numeracao continua existe, mas so quando pedida', () => {
        const linhas = R.orientacoesEmTexto(blocos(), { numerar: true }).split('\n').filter(l => l !== '');
        assert.ok(linhas[2].trim().startsWith('1. Bruno Lima'));
        assert.ok(linhas[5].trim().startsWith('2. Ana Souza'));
    });

    test('reiniciar recomeca a numeracao a cada grupo', () => {
        const linhas = R.orientacoesEmTexto(blocos(), { numerar: true, reiniciar: true }).split('\n').filter(l => l !== '');
        assert.ok(linhas[2].trim().startsWith('1. Bruno Lima'));
        assert.ok(linhas[5].trim().startsWith('1. Ana Souza'));
    });

    test('lista vazia devolve texto vazio', () => {
        assert.strictEqual(R.orientacoesEmTexto([]), '');
        assert.strictEqual(R.orientacoesEmTexto(null), '');
    });
});

// A planilha de producoes do efomento vem em colunas, entao os campos chegam
// separados. Quebrar o `reference` dela daria "Titulo. Instituicao. Curso" como
// titulo — os campos prontos tem de vencer.
describe('camposDaOrientacao com a planilha de producoes', () => {
    const DA_PLANILHA = {
        category: 'Dissertação de mestrado', status: 'Concluída', year: 2022,
        student: 'Marina Ferreira Lima',
        title: 'Estudo de perovskitas híbridas',
        institution: 'Universidade Federal do Ceará',
        course: 'Física',
        reference: 'Marina Ferreira Lima. Estudo de perovskitas híbridas. '
            + 'Universidade Federal do Ceará. Física. 2022'
    };

    test('usa os campos ja separados em vez de quebrar o texto', () => {
        const c = R.camposDaOrientacao(DA_PLANILHA);
        assert.strictEqual(c.aluno, 'Marina Ferreira Lima');
        assert.strictEqual(c.titulo, 'Estudo de perovskitas híbridas');
        assert.strictEqual(c.instituicao, 'Universidade Federal do Ceará');
        assert.strictEqual(c.ano, 2022);
    });

    test('orientacao sem titulo na planilha nao herda texto do reference', () => {
        const c = R.camposDaOrientacao(Object.assign({}, DA_PLANILHA, { title: '' }));
        assert.strictEqual(c.aluno, 'Marina Ferreira Lima');
        assert.strictEqual(c.titulo, '');
    });
});

// A instituicao so e derivada do texto quando a captura nao trouxe o campo. Os quatro
// casos abaixo sao as formas que aparecem nos CVs de test_pages, e cada um quebrava
// uma versao anterior da regra.
describe('_instituicaoDaOrientacao', () => {
    const semCaptura = (ref) => R.camposDaOrientacao({
        category: 'X', status: 'Concluída', year: NaN, institution: '', reference: ref
    }).instituicao;

    test('natureza com area entre parenteses', () => {
        assert.strictEqual(
            semCaptura('Ana Souza. Um titulo. 2023. Dissertação (Mestrado em Física) - '
                + 'Universidade Federal do Ceará, Coordenação de Aperfeiçoamento de Pessoal.'),
            'Universidade Federal do Ceará');
    });

    // O travessao tambem aparece DENTRO do nome da financiadora; parar na virgula e o
    // que impede a lista de exibir "MA" como instituicao.
    test('travessao dentro do nome da financiadora nao rouba a vaga', () => {
        assert.strictEqual(
            semCaptura('Ariel Nonato Almeida de Abreu Silva. 2022. Universidade Federal do Ceará, '
                + 'Fundação de Amparo à Pesquisa ao Desenv. Científico e Tecnológico - MA. '
                + 'Ricardo Nunes Barbosa.'),
            'Universidade Federal do Ceará');
    });

    test('natureza sem parenteses, separada so por travessao', () => {
        assert.strictEqual(
            semCaptura('Maria Silmara Alves de Santana. Engenharia de cristais. 2013. '
                + 'Orientação de outra natureza - Universidade Federal do Ceará, '
                + 'Fundação Cearense de Apoio ao Desenvolvimento.'),
            'Universidade Federal do Ceará');
    });

    // Sem financiadora nao ha virgula, e o texto emenda direto em "Orientador:".
    test('sem financiadora, corta no ponto antes do orientador', () => {
        assert.strictEqual(
            semCaptura('Manoel Florindo Júnior. Resinas odontológicas. Início: 2023. '
                + 'Tese (Doutorado em Física) - Universidade Federal do Ceará. (Orientador).'),
            'Universidade Federal do Ceará');
    });

    test('texto sem ano nenhum nao inventa instituicao', () => {
        assert.strictEqual(semCaptura('Fulano de Tal. Sem ano aqui.'), '');
    });
});

// Muita gente digita nome e titulo no Lattes em CAIXA ALTA. Numa lista para colar num
// documento isso grita, entao a caixa e normalizada — mas so quando o texto todo esta
// em maiuscula, para nunca estragar quem escreveu direito.
describe('_normalizarCaixa', () => {
    test('nome inteiro em maiuscula vira caixa de titulo', () => {
        assert.strictEqual(R._normalizarCaixa('MARIA FERNANDA OLIVEIRA MARTÍNEZ'),
                           'Maria Fernanda Oliveira Martínez');
    });

    test('conectivo no meio do nome fica em minuscula', () => {
        assert.strictEqual(R._normalizarCaixa('DIOGO RUBIO SANT ANNA DAS DORES'),
                           'Diogo Rubio Sant Anna das Dores');
    });

    test('a primeira palavra nunca e rebaixada, mesmo sendo conectivo', () => {
        assert.strictEqual(R._normalizarCaixa('DAS NEVES SILVA JUNIOR'), 'Das Neves Silva Junior');
    });

    // Caixa de TITULO, e nao de frase: em caixa de frase "RAMAN" viraria "raman", que
    // para quem le e erro visivel.
    test('sobrenome dentro do titulo mantem a maiuscula', () => {
        assert.strictEqual(R._normalizarCaixa('ESTUDO POR ESPECTROSCOPIA RAMAN'),
                           'Estudo por Espectroscopia Raman');
    });

    test('conectivo em ingles tambem e rebaixado', () => {
        assert.strictEqual(R._normalizarCaixa('EXPLORING THE PROPERTIES OF HALIDE PEROVSKITES'),
                           'Exploring the Properties of Halide Perovskites');
    });

    // Formula quimica: a palavra ja tem minuscula, ou tem digito. Nos dois casos passa
    // intacta, senao "CsPbBr" viraria "Cspbbr".
    test('formula quimica no meio do titulo passa intacta', () => {
        const fora = R._normalizarCaixa('SÍNTESE DE NANOCRISTAIS DE PEROVSKITA CsPbBr 3 VIA LARP');
        assert.ok(fora.includes('CsPbBr'));
        assert.ok(fora.startsWith('Síntese de Nanocristais'));
    });

    test('palavra com digito nao e tocada', () => {
        assert.ok(R._normalizarCaixa('PROPRIEDADES DE Rb2InCl5 POR RAMAN').includes('Rb2InCl5'));
    });

    test('texto escrito normalmente nao e tocado', () => {
        const t = 'Determinação do gap de energia sob condições extremas';
        assert.strictEqual(R._normalizarCaixa(t), t);
        const misto = 'Low temperature transitions of the perovskite (DMA)2SnBr6';
        assert.strictEqual(R._normalizarCaixa(misto), misto);
    });

    test('sigla curta e texto vazio nao quebram', () => {
        assert.strictEqual(R._normalizarCaixa('UFC'), 'UFC');   // menos de 4 letras: intacto
        assert.strictEqual(R._normalizarCaixa(''), '');
        assert.strictEqual(R._normalizarCaixa(null), '');
    });
});

// O orientador sai do dono do CV de onde a linha veio. E a unica fonte que serve para
// as orientacoes em andamento, cujo texto diz so "(Orientador)." sem nome.
describe('orientador da orientacao', () => {
    const base = (extra) => Object.assign({
        category: 'Tese de doutorado', status: 'Concluída', year: 2020, institution: 'UFC',
        reference: 'Ana Souza. Um titulo. 2020. Tese (Doutorado em Física) - UFC, CAPES. '
            + 'Orientador: Carlos Pereira.'
    }, extra || {});

    test('o dono do CV vence o nome escrito no texto', () => {
        const c = R.camposDaOrientacao(base({ _orientador: 'Ricardo Nunes Barbosa' }));
        assert.deepStrictEqual(c.orientadores, [{ nome: 'Ricardo Nunes Barbosa', coorientador: false }]);
    });

    test('sem o dono do CV, le o nome do fim da linha', () => {
        const c = R.camposDaOrientacao(base());
        assert.deepStrictEqual(c.orientadores, [{ nome: 'Carlos Pereira', coorientador: false }]);
    });

    test('em andamento nao tem nome no texto, e so o dono do CV resolve', () => {
        const emCurso = {
            category: 'Tese de doutorado', status: 'Em andamento', year: NaN, institution: '',
            reference: 'Ana Souza. Um titulo. Início: 2024. Tese (Doutorado em Física) - UFC. (Orientador).',
            _orientador: 'Ricardo Nunes Barbosa'
        };
        assert.deepStrictEqual(R.camposDaOrientacao(emCurso).orientadores,
                               [{ nome: 'Ricardo Nunes Barbosa', coorientador: false }]);
    });

    test('nome do orientador em caixa alta tambem e normalizado', () => {
        const c = R.camposDaOrientacao(base({ _orientador: 'RICARDO NUNES BARBOSA' }));
        assert.strictEqual(c.orientadores[0].nome, 'Ricardo Nunes Barbosa');
    });

    // "(Coorientador)" sai da categoria: a coorientacao agora aparece por nome no fim
    // da linha, e manter a marca ali partiria o mesmo trabalho em duas categorias.
    test('coorientacao e marcada na pessoa, e nao na categoria', () => {
        const c = R.camposDaOrientacao({
            category: 'Tese de doutorado (Coorientador)', status: 'Concluída', year: 2014,
            institution: 'UFC', _orientador: 'Ricardo Nunes Barbosa',
            reference: 'Ana Souza. Um titulo. 2014. Tese (Doutorado em Física) - UFC, . '
                + 'Coorientador: Ricardo Nunes Barbosa.'
        });
        assert.strictEqual(c.tipo, 'Tese de doutorado');
        assert.deepStrictEqual(c.orientadores, [{ nome: 'Ricardo Nunes Barbosa', coorientador: true }]);
    });
});

describe('textoDeOrientadores', () => {
    test('um orientador', () => {
        assert.strictEqual(R.textoDeOrientadores([{ nome: 'Ana', coorientador: false }]),
                           'Orientador: Ana');
    });
    test('orientador e coorientador saem separados', () => {
        assert.strictEqual(
            R.textoDeOrientadores([{ nome: 'Ana', coorientador: false },
                                   { nome: 'Bruno', coorientador: true }]),
            'Orientador: Ana; Coorientador: Bruno');
    });
    test('mais de um vira plural', () => {
        assert.strictEqual(
            R.textoDeOrientadores([{ nome: 'Ana', coorientador: false },
                                   { nome: 'Bruno', coorientador: false }]),
            'Orientadores: Ana, Bruno');
    });
    test('lista vazia devolve string vazia', () => {
        assert.strictEqual(R.textoDeOrientadores([]), '');
        assert.strictEqual(R.textoDeOrientadores(null), '');
    });
});

// A coorientacao so aparece quando os DOIS CVs estao no relatorio: a mesma orientacao
// chega duas vezes, uma por cada CV, e e a juncao das duas que revela o par.
describe('coorientacao entre CVs da equipe', () => {
    const linha = (dono, coorientou) => ({
        category: coorientou ? 'Tese de doutorado (Coorientador)' : 'Tese de doutorado',
        status: 'Concluída', year: 2020, institution: 'UFC', _orientador: dono,
        reference: 'Ana Souza. Estudo de perovskitas. 2020. Tese (Doutorado em Física) - UFC, CAPES. '
            + (coorientou ? 'Coorientador: ' : 'Orientador: ') + dono + '.'
    });

    test('as duas vias viram uma linha so, com os dois nomes', () => {
        const b = R.orientacoesAgrupadas([linha('Ricardo Barbosa', false),
                                          linha('Zélia Moraes', true)], 100, 2026, 'ano');
        assert.strictEqual(b[0].total, 1);
        const o = b[0].grupos[0].itens[0];
        assert.deepStrictEqual(o.orientadores, [
            { nome: 'Ricardo Barbosa', coorientador: false },
            { nome: 'Zélia Moraes', coorientador: true }
        ]);
        assert.ok(R.orientacaoEmLinha(o).endsWith('Orientador: Ricardo Barbosa; Coorientador: Zélia Moraes'));
    });

    test('a ordem em que os CVs entram nao muda o resultado', () => {
        const b = R.orientacoesAgrupadas([linha('Zélia Moraes', true),
                                          linha('Ricardo Barbosa', false)], 100, 2026, 'ano');
        assert.strictEqual(R.textoDeOrientadores(b[0].grupos[0].itens[0].orientadores),
                           'Orientador: Ricardo Barbosa; Coorientador: Zélia Moraes');
    });

    // O mesmo CV importado duas vezes nao pode virar "Orientadores: Fulano, Fulano".
    test('a mesma pessoa nao entra duas vezes', () => {
        const b = R.orientacoesAgrupadas([linha('Ricardo Barbosa', false),
                                          linha('Ricardo Barbosa', false)], 100, 2026, 'ano');
        assert.strictEqual(b[0].grupos[0].itens[0].orientadores.length, 1);
    });

    // Se a pessoa aparece como orientadora numa via e coorientadora noutra, vale o papel
    // mais forte — senao ela seria listada como coorientadora do proprio aluno.
    test('orientador vence coorientador para a mesma pessoa', () => {
        const b = R.orientacoesAgrupadas([linha('Ricardo Barbosa', true),
                                          linha('Ricardo Barbosa', false)], 100, 2026, 'ano');
        assert.deepStrictEqual(b[0].grupos[0].itens[0].orientadores,
                               [{ nome: 'Ricardo Barbosa', coorientador: false }]);
    });
});

// A lista de publicacoes devolve blocos no MESMO formato da de orientacoes
// ({ titulo, grupos, total }), porque as duas passam pelo mesmo desenhista.
describe('publicacoesAgrupadas', () => {
    const pub = (ano, jif, ref) => ({ year: ano, jif: jif, reference: ref || ('Artigo de ' + ano) });

    test('um bloco por ano, do mais recente para o mais antigo', () => {
        const b = R.publicacoesAgrupadas([pub(2019, 1), pub(2024, 1), pub(2021, 1)], 100, 2026);
        assert.deepStrictEqual(b.map(x => x.titulo), ['2024', '2021', '2019']);
    });

    test('dentro do ano, do maior JCR para o menor', () => {
        const b = R.publicacoesAgrupadas([pub(2024, 2.5, 'baixo'), pub(2024, 9.1, 'alto')], 100, 2026);
        assert.deepStrictEqual(b[0].grupos[0].itens.map(p => p.reference), ['alto', 'baixo']);
    });

    // Sem segundo nivel: um grupo unico e sem nome, que o desenhista nao titula.
    test('cada ano traz um grupo unico e sem titulo', () => {
        const b = R.publicacoesAgrupadas([pub(2024, 1)], 100, 2026);
        assert.strictEqual(b[0].grupos.length, 1);
        assert.strictEqual(b[0].grupos[0].titulo, '');
        assert.strictEqual(b[0].total, 1);
    });

    test('o filtro de anos corta pelo ano atual', () => {
        const itens = [pub(2026, 1), pub(2018, 1)];
        assert.deepStrictEqual(R.publicacoesAgrupadas(itens, 3, 2026).map(x => x.titulo), ['2026']);
        assert.deepStrictEqual(R.publicacoesAgrupadas(itens, 100, 2026).map(x => x.titulo), ['2026', '2018']);
    });

    // Comportamento antigo da lista, preservado: zero ano de recuo e o ano corrente
    // sozinho, e nao "tudo".
    test('zero ano de recuo e o ano corrente sozinho', () => {
        const itens = [pub(2026, 1), pub(2025, 1)];
        assert.deepStrictEqual(R.publicacoesAgrupadas(itens, 0, 2026).map(x => x.titulo), ['2026']);
        assert.deepStrictEqual(R.publicacoesAgrupadas(itens, '', 2026).map(x => x.titulo), ['2026', '2025']);
    });

    test('ordem por JCR: bloco unico, maior primeiro, empate pelo ano mais recente', () => {
        const b = R.publicacoesAgrupadas([pub(2020, 2, 'a'), pub(2024, 9, 'b'), pub(2019, 5, 'c'), pub(2023, 5, 'd')], 100, 2026, 'jcr');
        assert.strictEqual(b.length, 1);
        assert.strictEqual(b[0].total, 4);
        assert.deepStrictEqual(b[0].grupos[0].itens.map(p => p.reference), ['b', 'd', 'c', 'a']);
    });

    // WoS e Scopus contam quase os mesmos artigos: vale o maior dos dois, nao a soma
    test('ordem por citacoes usa o maior entre WoS e Scopus', () => {
        const c = (ref, wos, scopus) => Object.assign(pub(2024, 1, ref), { wosCitations: wos, scopusCitations: scopus });
        const b = R.publicacoesAgrupadas([c('x', 10, 12), c('y', 15, 0), c('z', 0, 0)], 100, 2026, 'citacoes');
        assert.deepStrictEqual(b[0].grupos[0].itens.map(p => p.reference), ['y', 'x', 'z']);
    });

    test('ordem por JCR respeita o periodo e nao cria bloco vazio', () => {
        assert.deepStrictEqual(R.publicacoesAgrupadas([pub(2010, 3)], 3, 2026, 'jcr'), []);
    });

    test('publicacao sem ano fica de fora, e entrada invalida nao quebra', () => {
        assert.deepStrictEqual(R.publicacoesAgrupadas([{ jif: 3 }], 100, 2026), []);
        assert.deepStrictEqual(R.publicacoesAgrupadas(null, 100, 2026), []);
        assert.deepStrictEqual(R.publicacoesAgrupadas([null], 100, 2026), []);
    });
});

describe('_referenciaLimpa', () => {
    // O relatorio ja mostra JCR e citacoes em separado; repeti-los dentro da referencia
    // so polui a linha que vai para o documento.
    test('tira numero da lista, fator de impacto e citacoes', () => {
        assert.strictEqual(
            R._referenciaLimpa({ reference: '12. SILVA, A. Titulo do artigo. Revista X, 2024. '
                + 'Fator de Impacto: 4.510 (2024) Citações: 7|9' }),
            'SILVA, A. Titulo do artigo. Revista X, 2024.');
    });

    test('tira tambem o "Não classificado"', () => {
        assert.strictEqual(R._referenciaLimpa({ reference: 'SILVA, A. Artigo. Não classificado (2 autores)' }),
                           'SILVA, A. Artigo.');
    });

    test('sem reference, monta a partir de titulo, periodico e ano', () => {
        assert.strictEqual(R._referenciaLimpa({ paperTitle: 'Um artigo', journalName: 'Rev X', year: 2024 }),
                           'Um artigo. Rev X. 2024');
    });

    test('sem nada devolve o aviso, e entrada vazia nao quebra', () => {
        assert.strictEqual(R._referenciaLimpa({}), 'Referência indisponível');
        assert.strictEqual(R._referenciaLimpa(null), '');
    });
});

describe('publicacaoEmLinha', () => {
    const P = { year: 2024, jif: 4.51, wosCitations: 7, scopusCitations: 9, doi: '10.1000/xyz',
                reference: 'SILVA, A. Titulo. Rev X, 2024.' };

    test('leva os extras que as caixas de selecao deixam ver', () => {
        assert.strictEqual(R.publicacaoEmLinha(P, {}),
            'SILVA, A. Titulo. Rev X, 2024. | JCR: 4.510 | Citações: WoS: 7 / Scopus: 9 | DOI: 10.1000/xyz');
    });

    test('caixa desmarcada tira o extra correspondente', () => {
        assert.strictEqual(R.publicacaoEmLinha(P, { jcr: false, citacoes: false, doi: false }),
                           'SILVA, A. Titulo. Rev X, 2024.');
    });

    test('sem JCR, sem citacoes e sem DOI sobra so a referencia', () => {
        assert.strictEqual(R.publicacaoEmLinha({ year: 2024, jif: 0, reference: 'SILVA, A. Titulo.' }, {}),
                           'SILVA, A. Titulo.');
    });

    test('entrada vazia devolve string vazia', () => {
        assert.strictEqual(R.publicacaoEmLinha(null, {}), '');
    });
});

describe('publicacoesEmTexto', () => {
    const blocos = () => R.publicacoesAgrupadas([
        { year: 2024, jif: 0, reference: 'SILVA, A. Artigo de 2024.' },
        { year: 2023, jif: 0, reference: 'SOUZA, B. Artigo de 2023.' }
    ], 100, 2026);

    test('leva o ano como titulo de secao', () => {
        const linhas = R.publicacoesEmTexto(blocos()).split('\n').filter(l => l !== '');
        assert.strictEqual(linhas[0], '2024');
        assert.ok(linhas[1].trim().startsWith('SILVA, A.'));
        assert.strictEqual(linhas[2], '2023');
    });

    // Mesma regra da lista de orientacoes: numero colado num documento vira texto fixo.
    test('por padrao NAO numera', () => {
        assert.ok(!/^\s*\d+\.\s/m.test(R.publicacoesEmTexto(blocos())));
    });

    test('a numeracao continua existe, mas so quando pedida', () => {
        const linhas = R.publicacoesEmTexto(blocos(), { numerar: true }).split('\n').filter(l => l !== '');
        assert.ok(linhas[1].trim().startsWith('1. SILVA'));
        assert.ok(linhas[3].trim().startsWith('2. SOUZA'));
    });

    test('reiniciar recomeca a numeracao a cada ano', () => {
        const linhas = R.publicacoesEmTexto(blocos(), { numerar: true, reiniciar: true }).split('\n').filter(l => l !== '');
        assert.ok(linhas[1].trim().startsWith('1. SILVA'));
        assert.ok(linhas[3].trim().startsWith('1. SOUZA'));
    });

    test('lista vazia devolve texto vazio', () => {
        assert.strictEqual(R.publicacoesEmTexto([]), '');
        assert.strictEqual(R.publicacoesEmTexto(null), '');
    });
});

// A lista de autores do Lattes costuma vir em CAIXA ALTA, as vezes misturada com nomes
// ja escritos direito. O corte entre autores e titulo e o MESMO que a captura usa para
// contar autores (lattes_parser: bruto.indexOf(doCvuri.titulo)), e o titulo esta gravado
// no registro — entao isto vale para os CVs que ja estao no banco, sem reimportar.
describe('normalizacao da caixa dos autores', () => {
    const TITULO = 'About the strain-coupled molecular dynamics in the ferroelastic phase transition';
    const pub = (autores) => ({
        paperTitle: TITULO,
        reference: autores + ' . ' + TITULO + '. JOURNAL OF MOLECULAR STRUCTURE , v. 1349, p. 143739, 2026.'
    });

    test('autor em caixa alta vira caixa de titulo, e a inicial continua maiuscula', () => {
        assert.ok(R._referenciaLimpa(pub('NONATO, A. ; PASCHOAL, C.W.A.'))
            .startsWith('Nonato, A. ; Paschoal, C.W.A.'));
    });

    // A decisao e por AUTOR, e nao pelo bloco todo: numa lista misturada quem ja esta
    // certo nao pode ser reescrito.
    test('autor que ja esta escrito direito fica intacto', () => {
        assert.ok(R._referenciaLimpa(pub('NONATO, A. ; Silva, R.X. ; Barbosa, Ricardo Nunes'))
            .startsWith('Nonato, A. ; Silva, R.X. ; Barbosa, Ricardo Nunes'));
    });

    test('conectivo no meio do nome cai para minuscula', () => {
        assert.ok(R._referenciaLimpa(pub('SILVA, ANTONIO C. DE S.'))
            .startsWith('Silva, Antonio C. de S.'));
    });

    test('sobrenome composto e hifenizado mantem a acentuacao', () => {
        assert.ok(R._referenciaLimpa(pub('SENÃRÍS-RODRÍGUEZ, M.A. ; DOS SANTOS, VICTÓRIA MARIA'))
            .startsWith('Senãrís-Rodríguez, M.A. ; Dos Santos, Victória Maria'));
    });

    // So a parte dos autores muda. Nome de periodico em caixa alta fica como esta: o
    // pedido foi sobre os autores.
    test('nada depois do titulo e tocado', () => {
        const p = pub('NONATO, A.');
        const fora = R._referenciaLimpa(p);
        assert.ok(fora.includes('JOURNAL OF MOLECULAR STRUCTURE , v. 1349, p. 143739, 2026.'));
        assert.ok(fora.includes(TITULO));
    });

    test('sem o titulo no registro, a referencia passa inteira', () => {
        const p = pub('NONATO, A.');
        assert.strictEqual(R._referenciaLimpa({ reference: p.reference, paperTitle: '' }),
                           p.reference);
    });

    // A planilha de producoes do efomento nao traz nomes de autores, e a referencia dela
    // COMECA pelo titulo — nao ha bloco de autores para mexer.
    test('referencia que comeca pelo titulo passa inteira', () => {
        const ref = 'Um titulo qualquer. REVISTA X. 2024. v. 10. p. 1-9';
        assert.strictEqual(R._referenciaLimpa({ reference: ref, paperTitle: 'Um titulo qualquer' }), ref);
    });

    test('titulo que nao aparece na referencia nao quebra nada', () => {
        const ref = 'NONATO, A. . Outro titulo. REVISTA. 2024.';
        assert.strictEqual(R._referenciaLimpa({ reference: ref, paperTitle: 'Titulo que nao esta la' }), ref);
    });

    test('o numero da lista continua saindo antes da normalizacao', () => {
        const p = pub('NONATO, A.');
        assert.ok(R._referenciaLimpa({ reference: '12. ' + p.reference, paperTitle: TITULO })
            .startsWith('Nonato, A.'));
    });
});

// Letra solta seguida de ponto e inicial de nome, e nao palavra — "a" e "e" estao na
// lista de conectivos e seriam rebaixados sem esta regra.
describe('_normalizarCaixa com iniciais', () => {
    test('inicial nao vira minuscula por ser conectivo', () => {
        assert.strictEqual(R._normalizarCaixa('NONATO, A.'), 'Nonato, A.');
        assert.strictEqual(R._normalizarCaixa('SILVA, E. O.'), 'Silva, E. O.');
    });
    test('sequencia de iniciais fica intacta', () => {
        assert.strictEqual(R._normalizarCaixa('PASCHOAL, C.W.A.'), 'Paschoal, C.W.A.');
    });
    test('conectivo de verdade continua caindo para minuscula', () => {
        assert.strictEqual(R._normalizarCaixa('SILVA, ANTONIO C. DE S.'), 'Silva, Antonio C. de S.');
    });
});

// O sobrenome — o que vem antes da primeira virgula — sai sempre com so a primeira letra
// maiuscula. Ele e normalizado por conta propria, sem depender de o autor inteiro estar
// em caixa alta: os quatro casos abaixo sao reais dos CVs de test_pages e nenhum deles
// disparava o teste de caixa alta do autor inteiro, porque o prenome ja vinha certo.
describe('_normalizarAutor: o sobrenome manda', () => {
    const casos = [
        ['FREITAS, Gabrielle Cavalcante', 'Freitas, Gabrielle Cavalcante'],
        ['PERAZZO, P. K. de', 'Perazzo, P. K. de'],
        ['de la PRESA, P. M', 'de la Presa, P. M'],
        ['HU, X', 'Hu, X']
    ];
    casos.forEach(([antes, depois]) => {
        test('"' + antes + '" vira "' + depois + '"', () => {
            assert.strictEqual(R._normalizarAutor(antes), depois);
        });
    });

    // Sobrenome de duas letras fica abaixo do piso de quatro letras de _emCaixaAlta;
    // por isso ele nao passa por ali.
    test('sobrenome curto tambem e corrigido', () => {
        assert.strictEqual(R._normalizarAutor('HU, X'), 'Hu, X');
        assert.strictEqual(R._normalizarAutor('LI, Y. Z.'), 'Li, Y. Z.');
    });

    // Particula que ja veio em minuscula continua em minuscula: e a grafia correta e
    // nao cabe "corrigir" o que o autor escreveu.
    test('particula em minuscula no sobrenome e preservada', () => {
        assert.strictEqual(R._normalizarAutor('de la PRESA, P. M'), 'de la Presa, P. M');
        assert.strictEqual(R._normalizarAutor('van der WAALS, J.'), 'van der Waals, J.');
    });

    // Do outro lado da virgula valem as regras de sempre: prenome que ja veio certo nao
    // e reescrito, e prenome todo em maiuscula e.
    test('prenome ja correto nao e mexido; prenome gritando e', () => {
        assert.strictEqual(R._normalizarAutor('SILVA, Maria José'), 'Silva, Maria José');
        assert.strictEqual(R._normalizarAutor('SILVA, MARIA JOSÉ'), 'Silva, Maria José');
    });

    test('autor sem virgula cai na regra geral', () => {
        assert.strictEqual(R._normalizarAutor('CONSORTIUM COLABORATIVO'), 'Consortium Colaborativo');
        assert.strictEqual(R._normalizarAutor('Barbosa, Ricardo Nunes'), 'Barbosa, Ricardo Nunes');
    });

    test('entrada vazia nao quebra', () => {
        assert.strictEqual(R._normalizarAutor(''), '');
        assert.strictEqual(R._normalizarAutor(null), '');
    });
});

// .xlsx feito a mao: zip sem compressao com os XMLs do SpreadsheetML.
describe('planilhaXlsx', () => {
    // le as entradas do zip pelos cabecalhos locais
    const entradas = (bytes) => {
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const r = {};
        let p = 0;
        while (dv.getUint32(p, true) === 0x04034B50) {
            const tam = dv.getUint32(p + 18, true);
            const nNome = dv.getUint16(p + 26, true);
            const nome = Buffer.from(bytes.slice(p + 30, p + 30 + nNome)).toString('utf8');
            const dados = bytes.slice(p + 30 + nNome, p + 30 + nNome + tam);
            r[nome] = { texto: Buffer.from(dados).toString('utf8'), crc: dv.getUint32(p + 14, true) };
            p += 30 + nNome + tam;
        }
        return r;
    };

    test('tem as partes do pacote e termina no fim do diretorio central', () => {
        const b = R.planilhaXlsx([['a']]);
        const e = entradas(b);
        assert.deepStrictEqual(Object.keys(e).sort(), [
            '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels',
            'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
        const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
        assert.strictEqual(dv.getUint32(b.length - 22, true), 0x06054B50);
        assert.strictEqual(dv.getUint16(b.length - 22 + 10, true), 6);
    });

    test('CRC32 confere (valor conhecido de "123456789")', () => {
        const b = R._zipSemCompressao([['x', '123456789']]);
        assert.strictEqual(entradas(b).x.crc, 0xCBF43926);
    });

    test('numero vira celula numerica, texto e escapado, vazio some', () => {
        const folha = entradas(R.planilhaXlsx([['Nome', 'N'], ['A & <B>', 2.5, '', null]], { cabecalho: 1 }))['xl/worksheets/sheet1.xml'].texto;
        assert.ok(folha.includes('<c r="B2"><v>2.5</v></c>'));
        assert.ok(folha.includes('A &amp; &lt;B&gt;'));
        assert.ok(!folha.includes('r="C2"'));
        assert.ok(folha.includes('<c r="A1" t="inlineStr" s="1">'));
        assert.ok(folha.includes('state="frozen"'));
    });

    test('caractere de controle e removido e nome da aba e saneado', () => {
        const e = entradas(R.planilhaXlsx([['a\u0001b']], { nomeAba: 'x/y:z' }));
        assert.ok(e['xl/worksheets/sheet1.xml'].texto.includes('>ab<'));
        assert.ok(e['xl/workbook.xml'].texto.includes('name="x y z"'));
    });

    test('mesclas e larguras entram na folha', () => {
        const folha = entradas(R.planilhaXlsx([['a', 'b']], { mesclas: ['A1:B1'], larguras: [40, 12] }))['xl/worksheets/sheet1.xml'].texto;
        assert.ok(folha.includes('<mergeCell ref="A1:B1"/>'));
        assert.ok(folha.includes('<col min="1" max="1" width="40" customWidth="1"/>'));
    });
});

describe('planilhaXlsx: datas', () => {
    test('Date vira numero de serie com formato de data', () => {
        const b = R.planilhaXlsx([[new Date(2026, 9, 14)]]);
        const texto = Buffer.from(b).toString('utf8');
        // 2026-10-14 = 46309 no sistema de datas do Excel
        assert.ok(texto.includes('<c r="A1" s="2"><v>46309</v></c>'));
        assert.ok(texto.includes('<xf numFmtId="14"'));
    });
});

describe('planilhaXlsx: hiperlinks', () => {
    const texto = (b) => Buffer.from(b).toString('utf8');

    test('{ texto, link } vira celula com hiperlink externo', () => {
        const t = texto(R.planilhaXlsx([[{ texto: 'Ana', link: 'http://lattes.cnpq.br/1?a=1&b=2' }]]));
        assert.ok(t.includes('<c r="A1" t="inlineStr" s="3"><is><t xml:space="preserve">Ana</t></is></c>'));
        assert.ok(t.includes('<hyperlink ref="A1" r:id="rId1"/>'));
        assert.ok(t.includes('xl/worksheets/_rels/sheet1.xml.rels'));
        assert.ok(t.includes('Target="http://lattes.cnpq.br/1?a=1&amp;b=2" TargetMode="External"'));
    });
    test('link que nao e http/https vira texto simples', () => {
        const t = texto(R.planilhaXlsx([[{ texto: 'x', link: 'javascript:alert(1)' }]]));
        assert.ok(!t.includes('<hyperlink'));
        assert.ok(!t.includes('sheet1.xml.rels'));
        assert.ok(t.includes('>x</t>'));
    });
});

// Regra unica dos campos "Periodo (anos)": N anos completos + o atual, 0 = so o ano
// atual, null (checkbox "Toda a carreira") = sem corte. Sem teto para o ano que vem.
describe('inicioDoPeriodo / descricaoPeriodo', () => {
    test('N anos completos mais o atual', () => {
        assert.strictEqual(R.inicioDoPeriodo(5, 2026), 2021);
        assert.strictEqual(R.descricaoPeriodo(5, 2026), '2021 em diante (5 anos completos + o atual)');
        assert.strictEqual(R.descricaoPeriodo(1, 2026), '2025 em diante (1 ano completo + o atual)');
    });

    test('0 e so o ano atual', () => {
        assert.strictEqual(R.inicioDoPeriodo(0, 2026), 2026);
        assert.strictEqual(R.descricaoPeriodo(0, 2026), '2026 em diante (só o ano atual)');
    });

    test('null, vazio ou invalido e a carreira toda', () => {
        [null, undefined, '', 'x'].forEach(v => assert.strictEqual(R.inicioDoPeriodo(v, 2026), null));
        assert.strictEqual(R.descricaoPeriodo(null, 2026), 'Toda a carreira');
    });

    test('todas as secoes seguem a regra, inclusive o ano que vem', () => {
        const pubs = [{ year: 2027, jif: 1, journalName: 'J' }, { year: 2026, jif: 1, journalName: 'J' }, { year: 2020, jif: 1, journalName: 'J' }];
        assert.strictEqual(R.publicacoesAgrupadas(pubs, 0, 2026).reduce((s, b) => s + b.total, 0), 2);
        assert.strictEqual(R.agruparPorPeriodico(pubs, 0, 2026)[0].count, 2);
        assert.strictEqual(R.agruparPorPeriodico(pubs, null, 2026)[0].count, 3);
    });
});

// Opcoes da extensao: uma configuracao so, lida pelo CV Lattes e pelos relatorios.
describe('opcoesEfetivas / mesclarOpcoes', () => {
    test('sem nada gravado: padroes e paleta para daltonicos', () => {
        const o = R.opcoesEfetivas(null);
        assert.deepStrictEqual([o.highJcr, o.lowJcr, o.customYears, o.targetAuthorRank], [7, 1.5, 1, 1]);
        assert.deepStrictEqual(o.cores, R.CORES_PADRAO);
        assert.strictEqual(o.lembrarFiltros, true);
        assert.strictEqual(o.filtros.period, 'all');
    });

    test('cor da paleta antiga gravada sem escolha vira a nova; cor escolhida fica', () => {
        const o = R.opcoesEfetivas({ colors: { high: '#3DAA43', mid: '#123456', low: 'lixo' } });
        assert.strictEqual(o.cores.high, R.CORES_PADRAO.high);
        assert.strictEqual(o.cores.mid, '#123456');
        assert.strictEqual(o.cores.low, R.CORES_PADRAO.low);
    });

    test('periodo customizado 0 e valido (so o ano atual)', () => {
        assert.strictEqual(R.opcoesEfetivas({ customYears: 0 }).customYears, 0);
        assert.strictEqual(R.opcoesEfetivas({ customYears: -2 }).customYears, 1);
    });

    test('filtros gravados so valem com "lembrar" ligado', () => {
        const gravado = { toggles: { jcr: { high: false }, author: { gc: false }, period: 'recent' } };
        const lembra = R.opcoesEfetivas(gravado);
        assert.strictEqual(lembra.filtros.jcr.high, false);
        assert.strictEqual(lembra.filtros.author.gc, false);
        assert.strictEqual(lembra.filtros.period, 'recent');
        const esquece = R.opcoesEfetivas(Object.assign({ lembrarFiltros: false }, gravado));
        assert.strictEqual(esquece.filtros.jcr.high, true);
        assert.strictEqual(esquece.filtros.author.gc, true);
        assert.strictEqual(esquece.filtros.period, 'all');
    });

    test('mesclar nao apaga o que o CV Lattes guarda junto', () => {
        const salvo = { highJcr: 7, toggles: { tables: { graficos: true }, jcr: { high: false, mid: true } }, colors: { high: '#111111' } };
        const novo = R.mesclarOpcoes(salvo, { highJcr: 5, toggles: { jcr: { high: true } }, colors: { mid: '#222222' } });
        assert.strictEqual(novo.highJcr, 5);
        assert.deepStrictEqual(novo.toggles.tables, { graficos: true });
        assert.deepStrictEqual(novo.toggles.jcr, { high: true, mid: true });
        assert.deepStrictEqual(novo.colors, { high: '#111111', mid: '#222222' });
        assert.strictEqual(salvo.highJcr, 7);   // o original nao e alterado
    });

    test('⚙ só com o essencial; limiares, filtros e período no bloco Publicações', () => {
        const ids = { dialogo: 'd', abrir: 'a', high: 'h', low: 'l', custom: 'c', rank: 'r', rotuloRank: 'rr',
            jcr: { high: 'jh', mid: 'jm', low: 'jl', none: 'jn' }, cor: { high: 'ch', mid: 'cm', low: 'cl', none: 'cn' },
            autor: { first: 'af', last: 'al', others: 'ao', gc: 'ag' }, periodo: 'p', restaurar: 'rs', lembrar: 'lb' };
        const o = R.opcoesEfetivas({ highJcr: 6 });
        // ⚙: só o que vale para a extensão inteira (métricas, consulta online, cores, lembrar filtros)
        const dlg = R.dialogoOpcoesHTML({ ids, o });
        ['id="ch"', 'id="rs"', 'id="lb" checked', 'data-metrica="qualis"', 'data-consulta-online'].forEach(t => assert.ok(dlg.includes(t), t));
        ['id="h"', 'id="l"', 'id="c"', 'id="r"', 'id="jh"', 'id="af"', 'name="p"'].forEach(t => assert.ok(!dlg.includes(t), 'fora do ⚙: ' + t));
        // bloco Publicações: limiares, faixas, autoria, rank e período, com os mesmos ids
        const sem = R.controlesPublicacoesHTML({ ids, o, comPeriodo: false });
        const com = R.controlesPublicacoesHTML({ ids, o, comPeriodo: true });
        ['id="h" value="6"', 'id="l" value="1.5"', 'id="c"', 'id="r" value="1"', 'id="jh" checked', 'id="af" checked', 'id="rr">1º autor'].forEach(t => assert.ok(sem.includes(t), t));
        assert.ok(!sem.includes('name="p"'));
        assert.ok(com.includes('name="p" value="all" checked'));
    });
});

describe('producao com discentes e egressos', () => {
    test('citacao x nome completo: sobrenome, inicial e iniciais do meio', () => {
        assert.strictEqual(R.citacaoCasaComNome('LIMA, P. R.', 'Paulo Roberto de Lima'), true);
        assert.strictEqual(R.citacaoCasaComNome('LIMA, P.', 'Paulo Roberto Lima'), true);
        assert.strictEqual(R.citacaoCasaComNome('DE LIMA, PAULO', 'Paulo de Lima'), true);
        assert.strictEqual(R.citacaoCasaComNome('SANTOS FILHO, J.', 'José Santos Filho'), true);
        assert.strictEqual(R.citacaoCasaComNome('Lima, Paulo R.', 'Paulo Roberto Lima'), true);
        assert.strictEqual(R.citacaoCasaComNome('LIMA, M.', 'Paulo Lima'), false, 'inicial diferente');
        assert.strictEqual(R.citacaoCasaComNome('LIMA, PEDRO', 'Paulo Lima'), false, 'prenome diferente');
        assert.strictEqual(R.citacaoCasaComNome('SILVA, J. A.', 'João Batista Silva'), false, 'inicial do meio ausente');
        assert.strictEqual(R.citacaoCasaComNome('LIMA, P. R.', 'Paulo Lima'), false, 'na duvida, nao casa');
        assert.strictEqual(R.citacaoCasaComNome('SOUZA, P.', 'Paulo Lima'), false);
        assert.strictEqual(R.citacaoCasaComNome('LIMA P', 'Paulo Lima'), false, 'sem virgula nao e citacao');
    });

    test('autores: campo authors ou o trecho da referencia antes do titulo', () => {
        assert.deepStrictEqual(R.autoresDaPublicacao({ authors: ['A, B.'] }), ['A, B.']);
        const pub = { paperTitle: 'Mastite bovina', reference: '1. COSTA, R.; SILVA, J. A. . Mastite bovina. Revista, v. 1, 2023.' };
        assert.deepStrictEqual(R.autoresDaPublicacao(pub), ['COSTA, R.', 'SILVA, J. A. .']);
        assert.strictEqual(R.autoresDaPublicacao({ reference: 'sem titulo' }), null);
    });

    test('nome do orientando e nivel da orientacao', () => {
        assert.strictEqual(R._nomeDoOrientando({ reference: 'Ana Paula Costa. Mastite em vacas. 2020. Dissertação (Mestrado em Ciência Animal) - UFX.' }), 'Ana Paula Costa');
        assert.strictEqual(R._nomeDoOrientando({ reference: 'Maria J. Silva. Título. 2020.' }), 'Maria J. Silva');
        assert.strictEqual(R._nomeDoOrientando({ student: 'Rafael Costa', reference: 'x' }), 'Rafael Costa');
        assert.strictEqual(R._nomeDoOrientando({ reference: '2020. Algo' }), '');
        assert.strictEqual(R.nivelDaOrientacao('Dissertação de mestrado'), 'mestrado');
        assert.strictEqual(R.nivelDaOrientacao('Tese de doutorado (Coorientador)'), 'doutorado');
        assert.strictEqual(R.nivelDaOrientacao('Supervisão de pós-doutorado'), 'posdoc');
        assert.strictEqual(R.nivelDaOrientacao('Iniciação científica'), 'graduacao');
        assert.strictEqual(R.nivelDaOrientacao('Trabalho de conclusão de curso de graduação'), 'graduacao');
        assert.strictEqual(R.nivelDaOrientacao('Orientações de outra natureza'), 'outra');
    });

    const sups = [
        { category: 'Dissertação de mestrado', status: 'Concluída', year: 2020, reference: 'Rafael Moura Costa. Mastite. 2020. Dissertação (Mestrado) - UFX.' },
        { category: 'Tese de doutorado', status: 'Em andamento', year: NaN, reference: 'Paulo Roberto Lima. Parasitas. Início: 2023. Tese (Doutorado) - UFX. (Orientador).' }
    ];
    const art = (ano, autores, rank = 1) => ({ year: ano, authors: autores, authorRank: rank });

    test('vinculo pelo quadrienio CAPES do artigo: dentro = discente, defendeu antes = egresso', () => {
        const o = R.orientandosDe(sups, 2026);   // Rafael defendeu em 2020
        const v = (ano) => (R.discentesDoArtigo(art(ano, ['SILVA, J. A.', 'COSTA, R. M.']), o).discentes[0] || {}).vinculo;
        assert.strictEqual(v(2018), 'discente', 'quadriênio 2017–2020: estava no curso');
        assert.strictEqual(v(2020), 'discente', 'defendeu dentro do quadriênio do artigo');
        assert.strictEqual(v(2021), 'egresso', 'quadriênio 2021–2024: já tinha defendido');
        assert.strictEqual(v(2026), 'egresso', 'sem limite de anos');
        assert.strictEqual(v(2015), undefined, 'antes do curso');
    });

    test('defendeu depois do inicio do quadrienio do artigo: discente', () => {
        const o = R.orientandosDe([{ category: 'Tese de doutorado', status: 'Concluída', year: 2026, reference: 'Rafael Moura Costa. T. 2026.' }], 2026);
        assert.strictEqual(R.discentesDoArtigo(art(2024, ['SILVA, J. A.', 'COSTA, R. M.']), o).discentes[0].vinculo, 'discente');
    });

    test('so mestrado e doutorado contam', () => {
        const o = R.orientandosDe([
            { category: 'Iniciação científica', status: 'Concluída', year: 2025, reference: 'Rafael Moura Costa. T. 2025.' },
            { category: 'Supervisão de pós-doutorado', status: 'Em andamento', reference: 'Paulo Roberto Lima. T. Início: 2024.' }
        ], 2026);
        assert.deepStrictEqual(o, []);
    });

    test('em andamento conta a partir do Inicio', () => {
        const o = R.orientandosDe(sups, 2026);
        const d = R.discentesDoArtigo(art(2024, ['SILVA, J. A.', 'LIMA, P. R.']), o).discentes;
        assert.deepStrictEqual(d, [{ nome: 'Paulo Roberto Lima', nivel: 'doutorado', vinculo: 'discente' }]);
        assert.deepStrictEqual(R.discentesDoArtigo(art(2021, ['SILVA, J. A.', 'LIMA, P. R.']), o).discentes, []);
    });

    test('o proprio pesquisador nao conta como discente', () => {
        const o = R.orientandosDe([{ category: 'Dissertação de mestrado', status: 'Concluída', year: 2020, reference: 'Joana Alves Silva. T. 2020.' }], 2026);
        assert.deepStrictEqual(R.discentesDoArtigo(art(2020, ['SILVA, J. A.', 'COSTA, R.'], 1), o).discentes, []);
        assert.strictEqual(R.discentesDoArtigo(art(2020, ['COSTA, R.', 'SILVA, J. A.'], 1), o).discentes.length, 1);
    });

    test('sem nomes de autores ou sem orientacoes: nao avalia', () => {
        const o = R.orientandosDe(sups, 2026);
        const p = R.discentesDoArtigo({ year: 2020, authorCount: 3, discentes: [{ nome: 'velho' }] }, o);
        assert.strictEqual(p.discentes, undefined);
        assert.strictEqual(R.discentesDoArtigo(art(2020, ['COSTA, R. M.']), []).discentes, undefined);
    });

    test('estatisticas e card do resumo', () => {
        const pubs = R.marcarDiscentes([
            art(2020, ['SILVA, J. A.', 'COSTA, R. M.']),
            art(2023, ['SILVA, J. A.', 'COSTA, R. M.']),
            art(2024, ['SILVA, J. A.', 'SOUZA, M.']),
            { year: 2024, authorCount: 2 }
        ], sups, 2026);
        const st = R.calculateReportStats(pubs, [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        assert.deepStrictEqual(st.all.discentes, { avaliados: 3, com: 2, discente: 1, egresso: 1, ambos: 0, niveis: { mestrado: 2 } });
        const html = R.generateExecutiveSummaryHTML(st, 4);
        assert.ok(html.includes('Com discentes'));
        assert.ok(html.includes('Com egressos'));
        assert.ok(html.includes('Com discentes ou egressos'));
        assert.ok(html.includes('com os dois no mesmo artigo'));
        assert.ok(html.includes('66.7%'));
        const vazio = R.generateExecutiveSummaryHTML(R.calculateReportStats([], [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2), 0);
        assert.ok(vazio.includes('requer autores e orientações do CV Lattes'));
    });
});

describe('indicadores por quadrienio CAPES', () => {
    test('quadrienioDe segue a grade da CAPES', () => {
        assert.deepStrictEqual(R.quadrienioDe(2026), { ini: 2025, fim: 2028 });
        assert.deepStrictEqual(R.quadrienioDe(2024), { ini: 2021, fim: 2024 });
        assert.deepStrictEqual(R.quadrienioDe(2021), { ini: 2021, fim: 2024 });
        assert.deepStrictEqual(R.quadrienioDe(2020), { ini: 2017, fim: 2020 });
    });

    test('conta por quadrienio fechado', () => {
        const pubs = [
            { year: 2025, qualis: 'A1', quartil: 'Q1', oaQuartil: 'Q1', impactFactor: '4', discentes: [{ nome: 'x' }] },
            { year: 2024, qualis: 'B1', quartil: 'Q3', impactFactor: '', discentes: [] },
            { year: 2021, qualis: 'A2', quartil: 'Q1', doaj: true },
            { year: 2010, qualis: 'A1' }
        ];
        const sup = { concluded: { 'Dissertação de mestrado': [2022, 2026], 'Tese de doutorado': [2023],
                                   'Tese de doutorado (Coorientador)': [2023] } };
        const pats = [{ year: 2022 }, { year: 2019 }];
        const L = R.indicadoresPorQuadrienio(pubs, sup, pats, 2026);
        assert.deepStrictEqual(L.map(r => `${r.ini}-${r.fim}`), ['2025-2028', '2021-2024', '2017-2020']);
        const [q25, q21, q17] = L;
        assert.strictEqual(q25.emCurso, true);
        assert.deepStrictEqual([q25.artigos, q25.qualisA, q25.q1Sjr, q25.q1Oa, q25.comDisc, q25.mestrados], [1, 1, 1, 1, 1, 1]);
        assert.deepStrictEqual([q21.artigos, q21.qualisA, q21.q1Sjr, q21.doaj, q21.avaliadosDisc, q21.comDisc], [2, 1, 1, 1, 1, 0]);
        assert.deepStrictEqual([q21.doutorados, q21.mestrados, q21.patentes], [1, 1, 1], 'coorientacao nao conta');
        assert.strictEqual(q21.pontos, 40 + 85);
        assert.deepStrictEqual([q17.artigos, q17.patentes], [0, 1]);
    });

    test('quadrienio antigo vazio some; o corrente fica', () => {
        const L = R.indicadoresPorQuadrienio([], {}, [], 2026);
        assert.deepStrictEqual(L.map(r => r.ini), [2025]);
        const html = R.generateQuadrienioTableHTML([], {}, [], 2026);
        assert.ok(html.includes('Indicadores por quadriênio CAPES'));
        assert.ok(html.includes('2025–2028'));
    });
});

describe('indice H em fontes abertas', () => {
    test('indiceH', () => {
        assert.strictEqual(R.indiceH([10, 8, 5, 4, 3]), 4);
        assert.strictEqual(R.indiceH([25, 8, 5, 3, 3]), 3);
        assert.strictEqual(R.indiceH([0, 0]), 0);
        assert.strictEqual(R.indiceH([]), 0);
        assert.strictEqual(R.indiceH([1]), 1);
    });

    test('normalizarDoi', () => {
        assert.strictEqual(R.normalizarDoi('https://doi.org/10.1038/Nature14539'), '10.1038/nature14539');
        assert.strictEqual(R.normalizarDoi('doi: 10.1590/S0100-736X2014'), '10.1590/s0100-736x2014');
        assert.strictEqual(R.normalizarDoi('10.1000%2Fabc'), '10.1000/abc');
        assert.strictEqual(R.normalizarDoi('nao e doi'), '');
        assert.strictEqual(R.normalizarDoi(null), '');
    });

    test('DOIs unicos das publicacoes', () => {
        const pubs = [{ doi: '10.1234/A' }, { doi: 'https://doi.org/10.1234/a' }, { doi: '' }, {}, { doi: '10.5678/b' }, { doi: '10.1/curto' }];
        assert.deepStrictEqual(R.doisDasPublicacoes(pubs), ['10.1234/a', '10.5678/b']);
    });

    test('montarHAbertos: H por fonte, so com os DOIs do CV', () => {
        const dois = ['10.1/a', '10.1/b', '10.1/c', '10.1/d'];
        const resp = { openalex: { '10.1/a': 10, '10.1/b': 3, '10.1/c': 2, '10.9/outro': 99 }, crossref: null,
                       autor: { h: 12, i10: 15, citacoes: 900, trabalhos: 40, nome: 'X', id: 'https://openalex.org/A1' }, erros: ['x'] };
        const h = R.montarHAbertos(dois, resp, '2026-12-01T00:00:00Z');
        assert.deepStrictEqual(h.openalex, { h: 2, citacoes: 15, encontrados: 3, total: 4 });
        assert.strictEqual(h.crossref, null, 'fonte que falhou');
        assert.strictEqual(h.autor.h, 12);
        assert.strictEqual(h.dois, 4);
        const html = R.generateHAbertosTableHTML(h);
        assert.ok(html.includes('OpenAlex (DOIs do CV)'));
        assert.ok(html.includes('3 de 4'));
        assert.ok(html.includes('consulta falhou'));
        assert.ok(html.includes('perfil ORCID'));
        assert.strictEqual(R.generateHAbertosTableHTML(null), '');
    });

    test('cache: vale 30 dias e enquanto o numero de DOIs nao mudar', () => {
        const c = { data: '2026-12-01T00:00:00Z', dois: 2 };
        assert.strictEqual(R.hAbertosValido(c, ['a', 'b'], '2026-12-20T00:00:00Z'), true);
        assert.strictEqual(R.hAbertosValido(c, ['a', 'b'], '2027-01-05T00:00:00Z'), false);
        assert.strictEqual(R.hAbertosValido(c, ['a', 'b', 'c'], '2026-12-02T00:00:00Z'), false);
        assert.strictEqual(R.hAbertosValido(null, [], '2026-12-02T00:00:00Z'), false);
    });

    test('opcao desligada por padrao', () => {
        assert.strictEqual(R.opcoesEfetivas({}).consultaOnline, false);
        assert.strictEqual(R.opcoesEfetivas({ consultaOnline: true, openAlexChave: ' k ' }).openAlexChave, 'k');
    });
});

describe('faixas (JCR, Qualis, quartis)', () => {
    const pubs = [
        { year: 2024, impactFactor: '8.1', qualis: 'A1', quartil: 'Q1', oaQuartil: 'Q2' },
        { year: 2022, impactFactor: '2.0', qualis: 'B1', quartil: 'Q3', oaQuartil: 'Q1' },
        { year: 2015, impactFactor: null, qualis: 'NC' },
        { year: 2023, jif: 1.0, qualis: 'xx', quartil: 'Q9' }
    ];

    test('faixasDoArtigo usa os mesmos limiares do JCR e normaliza o resto', () => {
        assert.deepStrictEqual(R.faixasDoArtigo(pubs[0], 7, 1.5), { jcr: 'high', qualis: 'A1', sjr: 'Q1', oa: 'Q2' });
        assert.deepStrictEqual(R.faixasDoArtigo(pubs[3], 7, 1.5), { jcr: 'low', qualis: 'NC', sjr: 'none', oa: 'none' });
    });

    test('contarFaixas soma por métrica, com filtro', () => {
        const c = R.contarFaixas(pubs, 7, 1.5);
        assert.strictEqual(c.total, 4);
        assert.deepStrictEqual(c.jcr, { high: 1, mid: 1, noJcr: 1, low: 1 });
        assert.strictEqual(c.qualis.NC, 2);
        const recentes = R.contarFaixas(pubs, 7, 1.5, p => p.year >= 2020);
        assert.strictEqual(recentes.total, 3);
    });

    test('definições cobrem todos os valores possíveis', () => {
        const defs = R.definicoesDeFaixas(7, 1.5);
        assert.deepStrictEqual(defs.map(d => d.chave), ['jcr', 'qualis', 'sjr', 'oa']);
        const c = R.contarFaixas(pubs, 7, 1.5);
        defs.forEach(d => {
            const soma = d.itens.reduce((s, it) => s + (c[d.chave][it.k] || 0), 0);
            assert.strictEqual(soma, c.total, d.chave);
        });
    });

    test('barra e tabela', () => {
        const def = R.definicoesDeFaixas(7, 1.5)[1];
        const html = R.barraDeFaixasHTML(def, { A1: 3, B1: 1 }, { destaque: ['A1', 'A2', 'A3', 'A4'] });
        assert.match(html, /<b>3<\/b>/);
        assert.match(html, /75%/);
        assert.match(R.barraDeFaixasHTML(def, {}), /—/);
        const tab = R.generateFaixasTableHTML(pubs, 7, 1.5, 2026, 3);
        assert.match(tab, /Artigos por faixa/);
        assert.match(tab, /3 anos \(2023–2026\)/);
        assert.match(tab, /jcr-metrica-qualis/);
        assert.strictEqual(R.generateFaixasTableHTML([], 7, 1.5), '');
    });

    test('período escolhido pelo usuário', () => {
        const anos = pubs.map(p => parseInt(p.year, 10)).filter(a => !isNaN(a));
        const min = Math.min(...anos), max = Math.max(2026, ...anos);
        // sem escolha: seletores presentes, nenhuma linha "Selecionado"
        const semSel = R.generateFaixasTableHTML(pubs, 7, 1.5, 2026, 3);
        assert.match(semSel, /jcr-faixas-de/);
        assert.match(semSel, /jcr-faixas-ate/);
        assert.doesNotMatch(semSel, /escolhido/);
        // escolha que cobre tudo equivale ao Total
        assert.strictEqual(R._faixaAnosValida({ de: min, ate: max }, min, max), null);
        // invertida e fora dos limites: corrigida
        assert.strictEqual(R._faixaAnosValida({ de: max + 5, ate: min }, min, max), null); // limitada e invertida = tudo
        assert.deepStrictEqual(R._faixaAnosValida({ de: 2024, ate: 2020 }, 2010, 2026), { de: 2020, ate: 2024 });
        assert.deepStrictEqual(R._faixaAnosValida({ de: 1990, ate: 2015 }, 2010, 2026), { de: 2010, ate: 2015 });
        // a linha selecionada conta só os artigos do intervalo
        const ano = anos[0];
        const html = R.generateFaixasTableHTML(pubs, 7, 1.5, 2026, 3, { de: ano, ate: ano });
        const n = anos.filter(a => a === ano).length;
        assert.match(html, new RegExp(`<b>${ano}</b><div[^>]*>escolhido · ${n} artigos?<`));
    });

    test('JCR fora por padrão (já está na tabela de publicações), sob pedido dentro', () => {
        const padrao = R.generateFaixasTableHTML(pubs, 7, 1.5, 2026, 3);
        assert.match(padrao, /Artigos por faixa: Qualis e quartis/);
        assert.doesNotMatch(padrao, /Alto \(≥ 7\)/);
        const comJcr = R.generateFaixasTableHTML(pubs, 7, 1.5, 2026, 3, null, ['jcr', 'qualis']);
        assert.match(comJcr, /Alto \(≥ 7\)/);
        assert.match(comJcr, /data-metricas="jcr,qualis"/);
        assert.doesNotMatch(comJcr, /Quartil SJR/);
    });
});

describe('componentes visuais compartilhados', () => {
    test('cartão: título escapado, classe, recolhível', () => {
        const c = R.cartaoHTML({ titulo: 'A <b>', corpo: '<p>x</p>', classe: 'k', direita: '3 artigos' });
        assert.match(c, /class="jcr-cartao k"/);
        assert.match(c, /A &lt;b&gt;/);
        assert.match(c, /<p>x<\/p>/);
        assert.match(c, /3 artigos/);
        assert.match(R.cartaoHTML({ titulo: 't', recolhivel: true }), /^<details[^>]* open/);
        assert.doesNotMatch(R.cartaoHTML({ titulo: 't', recolhivel: true, aberto: false }), / open/);
    });

    test('gráficos e tabelas usam o mesmo cartão', () => {
        const p = [{ year: '2020', jif: '3', authorRank: 1, totalAuthors: 2 }];
        [R.generateHistogramHTML(p, 7, 1.5), R.generatePapersPerYearGraphHTML(p, 7, 1.5),
         R.generateAuthorRankHistogramHTML(p, 7, 1.5), R.generateSupervisionsPerYearGraphHTML([]),
         R.generateQuadrienioTableHTML(p, {}, [], 2026), R.generateFaixasTableHTML(p, 7, 1.5, 2026)]
            .forEach(h => assert.match(h, /class="jcr-cartao/));
    });

    test('tabelas originais no mesmo cartão, com cabeçalho de uma linha', () => {
        const st = (n) => ({ total: { count: n, sum: 2 * n, countWithJcr: n, firstAuthorCount: 1, lastAuthorCount: 0, sumAuthorsNonGc: 3 * n, countNonGc: n, gcCount: 0 },
            high: { count: 1, sum: 8 }, mid: { count: n - 1, sum: 2 }, low: { count: 0, sum: 0 }, noJcr: 0,
            citations: { wos: { sum: 5, hIndex: 2 }, scopus: { sum: 6, hIndex: 3 } } });
        const stats = { all: st(4), last10: st(3), recent: st(2), custom: st(1), minYear: 2010, maxYear: 2026, customYears: 3 };
        const anos = { min: 2010, max: 2026, last10: 2016, recent: 2021 };
        const pub = R.tabelaPublicacoesHTML(stats, anos, '3 anos (2023 - 2026)', { alto: 7, baixo: 1.5, chave: 'publicacoes' });
        assert.match(pub, /class="jcr-cartao rodape-cv jcr-tabela/);
        assert.match(pub, /id="tbody-publicacoes"/);
        assert.match(pub, /id="cartao-corpo-publicacoes"/);
        assert.match(pub, /data-target="publicacoes">▾</);
        assert.strictEqual((pub.match(/<thead><tr>/g) || []).length, 1);
        assert.match(pub, /Alto \(≥ 7\)/);
        const cit = R.generateCitationTableHTML(stats);
        assert.match(cit, /class="jcr-cartao rodape-cv jcr-tabela/);
        assert.match(cit, /Índice H Scopus/);
        const recolhida = R.tabelaCartaoHTML({ titulo: 'X', chave: 'x', recolhida: true });
        assert.match(recolhida, /data-target="x">▸</);
        assert.match(recolhida, /id="cartao-corpo-x"[^>]*display: none/);
    });

    test('grade com ids para redesenho', () => {
        const g = R.gradeHTML([{ id: 'a', html: 'X' }, 'Y', null], 400);
        assert.match(g, /id="a"[^>]*min-width: 300px|id="a"[^>]*min-width: 400px/);
        assert.strictEqual((g.match(/flex: 1;/g) || []).length, 2);
    });
});

describe('metricasDoArtigo e a linha copiada', () => {
    const P = { year: 2024, jif: 4.51, reference: 'SILVA, A. Titulo.', qualis: 'A1', sjr: 1.234, quartilSjr: 'Q1',
                oaImpacto: 3.2, oaQuartil: 'Q2', doaj: true };

    test('leva Qualis, SJR, OpenAlex e DOAJ, como o painel do CV', () => {
        assert.deepStrictEqual(R.metricasDoArtigo(P).map(s => s.texto),
            ['Qualis A1', 'SJR 1,234 · Q1', 'OpenAlex 3,2 · Q2', 'DOAJ']);
    });

    test('métrica desligada no ⚙ não aparece; sem valor não há selo', () => {
        assert.deepStrictEqual(R.metricasDoArtigo(P, { qualis: false, openalex: false }).map(s => s.texto), ['SJR 1,234 · Q1']);
        assert.deepStrictEqual(R.metricasDoArtigo({ qualis: 'NC', sjr: null }), []);
    });

    test('a cópia em texto inclui as métricas e respeita a caixa Periódico', () => {
        assert.strictEqual(R.publicacaoEmLinha(P, {}),
            'SILVA, A. Titulo. | JCR: 4.510 | Qualis A1 | SJR 1,234 · Q1 | OpenAlex 3,2 · Q2 | DOAJ');
        assert.strictEqual(R.publicacaoEmLinha(P, { periodico: false }), 'SILVA, A. Titulo. | JCR: 4.510');
    });
});

describe('orientacoesConcluidasPorAno', () => {
    test('cada concluída no seu ano e nível; em andamento só contadas à parte', () => {
        const r = R.orientacoesConcluidasPorAno([
            { category: 'Dissertação de mestrado', status: 'Concluída', year: 2020 },
            { category: 'Iniciação científica', status: 'Concluída', year: 2020 },
            { category: 'Tese de doutorado', status: 'Em andamento', year: NaN },
            { category: 'Trabalho de conclusão de curso de graduação', status: 'Concluída', year: 2021 }
        ], 2024);
        assert.strictEqual(r.emAndamento, 1);
        assert.strictEqual(r.porAno[2020].mestrado, 1);
        assert.strictEqual(r.porAno[2020].ic, 1);
        assert.strictEqual(r.porAno[2020].total, 2);
        assert.strictEqual(r.porAno[2021].outras, 1);
    });
});

describe('tabelasPorIndicadorHTML', () => {
    const anos = { min: 2015, max: 2026, last10: 2016, recent: 2021, custom: 2025 };
    const pubs = [
        { year: 2024, qualis: 'A1', qualisPontos: 100, sjr: 2.0, quartil: 'Q1', oaImpacto: 4, oaQuartil: 'Q1' },
        { year: 2018, qualis: 'B1', qualisPontos: 40, sjr: 0.5, quartil: 'Q3' },
        { year: 2015, qualis: 'NC', qualisPontos: 0 }
    ];
    const html = R.tabelasPorIndicadorHTML(pubs, anos, '1 ano (2025 - 2026)', 7, 1.5);

    test('um cartão por indicador, escondível pelo ⚙', () => {
        ['jcr-metrica-qualis', 'jcr-metrica-sjr', 'jcr-metrica-openalex'].forEach(c => assert.ok(html.includes(c), c));
        ['Qualis CAPES 2021–2024', 'SJR (SCImago) e quartil', 'Impacto OpenAlex e quartil'].forEach(t => assert.ok(html.includes(t), t));
    });

    test('mesmos quatro períodos da tabela do JCR', () => {
        ['Total (2015–2026)', '10 anos (2016–2026)', '5 anos (2021–2026)', '1 ano (2025–2026)'].forEach(t => assert.ok(html.includes(t), t));
    });

    test('soma e média: pontos Qualis por artigo; SJR só entre os que têm valor', () => {
        assert.ok(html.includes('>140<'), 'Σ pontos no total');
        assert.ok(html.includes('>46.7<'), 'μ pontos = 140/3');
        assert.ok(html.includes('>2.50<') && html.includes('>1.25<'), 'Σ e μ SJR');
    });

    test('sem publicações, nada', () => {
        assert.strictEqual(R.tabelasPorIndicadorHTML([], anos, '', 7, 1.5), '');
    });
});

describe('autoavaliacao: sem leitura interpretativa (SWOT retirada)', () => {
    const sugerida = { id: 'metas', nome: 'Minhas metas', tipo: 'metas', valores: Object.assign({}, R.METAS_SUGERIDAS) };
    const area = { id: 'a', nome: 'Área X', tipo: 'area', valores: { artigosAno: 2, mediaJcr: 3, doutoradosAno: 1, patentesAno: 1 } };
    const cfg = (ref, pares) => ({
        anterior: { rotulo: '2021–2024', valores: { artigosAno: 1, mediaJcr: 2, doutoradosAno: 2, patentesAno: 0.5 } },
        atual: { rotulo: '2025–2028', valores: { artigosAno: 3, mediaJcr: 1.5, doutoradosAno: 0.8, patentesAno: 0.5 } },
        ref, referencias: [ref], refAtiva: ref.id, pares
    });

    test('sem quadrantes nem textos de avaliação', () => {
        const h = R.autoavaliacaoHTML(cfg(area, null));
        ['Forças', 'Fraquezas', 'Oportunidades', 'Ameaças', 'SWOT'].forEach(t => assert.ok(!h.includes(t), t));
        assert.strictEqual(R.swotDaAutoavaliacao, undefined);
        assert.ok(!h.includes('jcr-aval-leitura'), 'sem aviso nem pares, sem bloco');
    });

    test('metas sugeridas não editadas: aviso', () => {
        assert.ok(R.ehReferenciaSugerida(sugerida));
        assert.ok(!R.ehReferenciaSugerida(area));
        assert.ok(!R.ehReferenciaSugerida(Object.assign({}, sugerida, { valores: Object.assign({}, sugerida.valores, { artigosAno: 5 }) })));
        assert.match(R.autoavaliacaoHTML(cfg(sugerida, null)), /ainda não editadas/);
    });

    test('pares identificados na nota', () => {
        const pares = { rotulo: 'banco · 4 CVs', listas: { artigosAno: [1, 1, 2, 2], mediaJcr: [3, 4, 5, 6] } };
        assert.match(R.autoavaliacaoHTML(cfg(area, pares)), /banco · 4 CVs: os CVs salvos neste navegador/);
    });
});

describe('Seus gráficos (serieDoGrafico)', () => {
    const fontes = {
        publications: [
            { year: 2022, jif: 8, qualis: 'A1', authorRank: 1, wosCitations: 5 },
            { year: 2022, jif: 2, qualis: 'B1', isLastAuthor: true },
            { year: 2024, jif: 0, qualis: 'NC' }
        ],
        supervisions: { raw: [{ category: 'Dissertação de mestrado', status: 'Concluída', year: 2023 }] },
        patents: [{ year: 2021 }], events: [], alto: 7, baixo: 1.5, anoAtual: 2025
    };

    test('contagem por ano, preenchendo anos vazios até o ano atual', () => {
        const s = R.serieDoGrafico(fontes, { indicador: 'artigos' });
        assert.deepStrictEqual(s.anos, [2022, 2023, 2024, 2025]);
        assert.deepStrictEqual(s.series[0].valores, [2, 0, 1, 0]);
    });

    test('divisão por faixa de JCR empilha só as faixas com dados', () => {
        const s = R.serieDoGrafico(fontes, { indicador: 'artigos', divisao: 'jcr' });
        assert.deepStrictEqual(s.series.map(x => x.rotulo), ['Alto', 'Médio', 'Sem']);
    });

    test('média ignora artigos sem valor; acumulado não vale para média', () => {
        const s = R.serieDoGrafico(fontes, { indicador: 'jcrMedia', acumulado: true });
        assert.strictEqual(s.cfg.acumulado, false);
        assert.deepStrictEqual(s.series[0].valores, [5, null, null, null]);
    });

    test('acumulado, intervalo de anos e outras fontes', () => {
        assert.deepStrictEqual(R.serieDoGrafico(fontes, { indicador: 'artigos', acumulado: true }).series[0].valores, [2, 2, 3, 3]);
        assert.deepStrictEqual(R.serieDoGrafico(fontes, { indicador: 'artigos', de: 2023, ate: 2024 }).anos, [2023, 2024]);
        assert.deepStrictEqual(R.serieDoGrafico(fontes, { indicador: 'orientacoes', de: 2023, ate: 2023 }).series[0].valores, [1]);
        assert.deepStrictEqual(R.serieDoGrafico(fontes, { indicador: 'patentes', de: 2021, ate: 2021 }).series[0].valores, [1]);
    });

    test('configuração inválida é descartada; o cartão exporta os dados', () => {
        assert.strictEqual(R.graficoValido({ indicador: 'nao-existe' }), null);
        assert.strictEqual(R.graficoValido({ indicador: 'patentes', divisao: 'jcr' }).divisao, '');
        const html = R.graficoPersonalizadoHTML(fontes, { indicador: 'artigos', tipo: 'linha' }, 0);
        assert.match(html, /<svg/);
        assert.match(html, /data-dados=/);
        assert.match(html, /data-grafico-remover="0"/);
    });
});

describe('Análise com IA: só indicadores', () => {
    const aval = {
        ref: { id: 'a', nome: 'Área X', tipo: 'area', valores: { artigosAno: 2 } },
        anterior: { rotulo: '2021–2024', valores: { artigosAno: 1 } },
        atual: { rotulo: '2025–2028', valores: { artigosAno: 3 }, parcial: 1.9 },
        pares: null
    };
    const pubs = [{ year: 2025, paperTitle: 'TITULO SECRETO', journalName: 'Revista Secreta', authors: 'FULANO, A.', qualis: 'A1' }];

    test('o pacote não leva nomes, títulos nem periódicos', () => {
        const p = R.pacoteParaIA({ aval, quadrienios: R.indicadoresPorQuadrienio(pubs, {}, [], 2026) });
        const txt = JSON.stringify(p);
        ['TITULO SECRETO', 'Revista Secreta', 'FULANO'].forEach(t => assert.ok(!txt.includes(t), t));
        const art = p.indicadores_de_autoavaliacao.find(i => i.indicador === 'Artigos por ano');
        assert.deepStrictEqual([art.quadrienio_anterior, art.quadrienio_atual, art.referencia], [1, 3, 2]);
        assert.ok(p.producao_por_quadrienio.length >= 1);
    });

    test('metas sugeridas não vão como referência', () => {
        const p = R.pacoteParaIA({ aval, referenciaSugerida: true });
        assert.match(p.referencia, /nenhuma válida/);
        assert.ok(p.indicadores_de_autoavaliacao.every(i => i.referencia === null));
    });

    test('o prompt proíbe inventar e embute o JSON', () => {
        const pr = R.promptParaIA({ a: 1 });
        assert.match(pr, /Não invente/);
        assert.match(pr, /"a": 1/);
    });

    test('markdown da resposta é escapado', () => {
        const h = R.markdownSimplesHTML('## Título\n- **forte** <script>x</script>\n1. um');
        assert.ok(!h.includes('<script>'));
        assert.match(h, /<h4[^>]*>Título<\/h4>/);
        assert.match(h, /<li><strong>forte<\/strong> &lt;script&gt;/);
        assert.match(h, /<ol/);
    });

    test('desligada ou sem chave: só a explicação, sem botão', () => {
        assert.ok(!R.analiseIAHTML(R.iaEfetiva({ ativa: true }), {}).includes('data-ia-gerar'));
        assert.ok(R.analiseIAHTML(R.iaEfetiva({ ativa: true, chave: 'k' }), {}).includes('data-ia-gerar'));
        assert.strictEqual(R.iaEfetiva({ modelo: 'x/../y' }).modelo, R.IA_MODELO_PADRAO);
    });
});

describe('Lembrete de atualização do Lattes', () => {
    test('lê a data do texto do currículo', () => {
        assert.strictEqual(R.dataDeAtualizacaoLattes('Última atualização do currículo em 4/03/2025'), '2025-03-04');
        assert.strictEqual(R.dataDeAtualizacaoLattes('nada aqui'), '');
    });

    test('vence pelo número de meses, e o adiamento segura', () => {
        const base = { meses: 6, id: '1234567890123456', ultimaAtualizacao: '2025-01-10' };
        assert.strictEqual(R.situacaoDoLembrete(base, new Date(2025, 6, 9)).vencido, false);   // 5 meses e pouco
        const s = R.situacaoDoLembrete(base, new Date(2025, 6, 10));
        assert.strictEqual(s.vencido, true);
        assert.strictEqual(s.mesesDesde, 6);
        assert.strictEqual(R.situacaoDoLembrete(Object.assign({ adiadoAte: '2025-08-01' }, base), new Date(2025, 6, 10)).vencido, false);
        assert.strictEqual(R.situacaoDoLembrete(Object.assign({}, base, { meses: 0 }), new Date(2030, 0, 1)).vencido, false);
    });
});

describe('Easter egg: Lattinho', () => {
    test('personagem próprio em SVG e dicas só sobre a extensão', () => {
        const svg = R._mascoteSVG();
        assert.match(svg, /^<svg/);
        assert.ok(!/clipp/i.test(svg));
        assert.ok(R.DICAS_MASCOTE.length >= 8);
        assert.match(R.DICAS_MASCOTE[0], /Lattinho/);
    });
});

describe('Destaques de publicações', () => {
    test('no máximo 2 por ano: mais critérios, depois JCR', () => {
        const muitos = [1, 2, 3, 4].map(i => ({ year: 2025, paperTitle: 'T' + i, reference: 'T' + i, impactFactor: 5 + i, qualis: i === 1 ? 'A1' : 'B1' }));
        const d = R.destaquesDePublicacoes(muitos, { alto: 5, anoAtual: 2026 });
        assert.strictEqual(d.porAno[2025].qualificados, 4);
        assert.deepStrictEqual(d.porAno[2025].itens.map(i => i.pub.paperTitle), ['T1', 'T4'], 'T1 tem 2 critérios; depois o maior JCR');
        assert.strictEqual(R.destaquesDePublicacoes(muitos, { alto: 5, anoAtual: 2026, limitePorAno: 0 }).porAno[2025].itens.length, 4);
    });

    const pubs = [
        { year: 2025, paperTitle: 'A', reference: 'A. Rev, 2025.', impactFactor: 6, qualis: 'A1', quartil: 'Q1' },
        { year: 2025, paperTitle: 'B', reference: 'B. Rev, 2025.', impactFactor: 1, qualis: 'B2' },
        { year: 2026, paperTitle: 'C', reference: 'C. Rev, 2026.', impactFactor: 2, qualis: 'A3', oaQuartil: 'Q1' },
        { year: 2019, paperTitle: 'D', reference: 'D. Rev, 2019.', impactFactor: 9 }
    ];

    test('critérios por artigo e ordem por número de critérios', () => {
        const d = R.destaquesDePublicacoes(pubs, { alto: 5, anoAtual: 2026 });
        assert.deepStrictEqual(d.quadrienio, { ini: 2025, fim: 2028 });
        assert.deepStrictEqual(d.anos, [2026, 2025, 2019]);
        assert.strictEqual(d.porAno[2025].total, 2);
        assert.deepStrictEqual(d.porAno[2025].itens.map(i => i.criterios), [['jcr', 'qualis', 'sjr']]);
        assert.deepStrictEqual(d.porAno[2026].itens[0].criterios, ['qualis', 'oa']);
        assert.deepStrictEqual(d.porAno[2019].itens[0].criterios, ['jcr']);
    });

    test('métrica desligada sai dos critérios', () => {
        const d = R.destaquesDePublicacoes(pubs, { alto: 5, anoAtual: 2026, metricas: { qualis: false } });
        assert.ok(!d.criterios.some(c => c.chave === 'qualis'));
        assert.strictEqual(d.porAno[2025].itens[0].criterios.indexOf('qualis'), -1);
    });

    test('HTML: quadriênio atual primeiro, anos ocultos e fora da exportação', () => {
        const h = R.destaquesHTML(pubs, { alto: 5, anoAtual: 2026 });
        assert.match(h, /Destaques de publicações/);
        assert.match(h, /Quadriênio atual \(2025–2028\)/);
        assert.match(h, /<strong>2<\/strong> destaque\(s\) \(até 2 por ano\) entre 2 artigo\(s\) que atendem algum critério, de 3 no período/);
        assert.match(h, /data-alternativa="2019" class="jcr-nao-exportar" style="display: none;"/);
        assert.match(h, /JCR ≥ 5/);
    });
});

describe('Resumo por período', () => {
    test('seletor com os quatro períodos; o escolhido visível', () => {
        const pubs = [{ year: 2010, impactFactor: 3 }, { year: 2024, impactFactor: 6 }];
        const st = R.calculateReportStats(pubs, [], [], {}, null, 2026, 5, 2021, 2016, 2021, 5, 2);
        const h = R.generateExecutiveSummaryHTML(st, 2, { periodo: 'recent', rotulos: { all: 'Toda a carreira', last10: '10 anos', recent: '5 anos', custom: 'Custom' } });
        assert.match(h, /data-jcr-alternar/);
        assert.match(h, /<option value="recent" selected>5 anos/);
        assert.match(h, /data-alternativa="recent" class="" style=""/);
        assert.match(h, /data-titulo="Visão geral: 5 anos"/);
        assert.ok(!/data-jcr-alternar/.test(R.generateExecutiveSummaryHTML(st, 2)), 'sem rótulos, sem seletor');
    });

    test('discentes, egressos e os dois no mesmo artigo', () => {
        const sups = [
            { category: 'Dissertação de mestrado', status: 'Concluída', year: 2020, reference: 'Rafael Moura Costa. T. 2020.' },
            { category: 'Tese de doutorado', status: 'Em andamento', reference: 'Paulo Roberto Lima. T. Início: 2023.' }
        ];
        const pubs = R.marcarDiscentes([{ year: 2024, authors: ['SILVA, J.', 'COSTA, R. M.', 'LIMA, P. R.'], authorRank: 1 }], sups, 2026);
        const st = R.calculateReportStats(pubs, [], [], {}, null, 2026, 5, 2022, 2016, 2021, 5, 2);
        assert.deepStrictEqual([st.all.discentes.discente, st.all.discentes.egresso, st.all.discentes.ambos], [1, 1, 1]);
    });
});

describe('Autoavaliação: JCR ≥ valor e orientações por nível', () => {
    test('rótulo do JCR leva o valor escolhido', () => {
        const ind = R.INDICADORES_AVALIACAO.find(i => i.chave === 'altoAno');
        assert.strictEqual(R.rotuloAval(ind, 4.5), 'Artigos com JCR ≥ 4,5 por ano');
        assert.match(R.autoavaliacaoHTML({ alto: 7, ref: { valores: {} }, atual: { valores: {} }, anterior: { valores: {} } }), /Artigos com JCR ≥ 7 por ano/);
    });

    test('mestrado, doutorado e IC separados', () => {
        const chaves = R.INDICADORES_AVALIACAO.map(i => i.chave);
        ['mestradosAno', 'doutoradosAno', 'icAno'].forEach(k => assert.ok(chaves.includes(k), k));
        assert.ok(!chaves.includes('orientacoesAno'));
        const c = R.indicadoresDoIntervalo({ supervisions: { concluded: {
            'Dissertação de mestrado': [2025, 2026], 'Tese de doutorado': [2025], 'Iniciação científica': [2025, 2025, 2019],
            'Iniciação científica (Coorientador)': [2025] } } }, 2025, 2028, 5, 2);
        assert.deepStrictEqual([c.mestrados, c.doutorados, c.ics], [2, 1, 2]);
    });

    test('CSV antigo com o nome anterior ainda é lido', () => {
        const [r] = R.lerReferencias('nome,indicador,valor\nX,Artigos em JCR alto por ano,0.5\nX,Doutorados concluídos por ano,0.3\n');
        assert.strictEqual(Number(r.valores.altoAno), 0.5);
        assert.strictEqual(Number(r.valores.doutoradosAno), 0.3);
    });
});

describe('Orientações por ano: paleta própria', () => {
    test('não usa as cores das faixas de JCR', () => {
        const h = R.generateSupervisionsPerYearGraphHTML([{ category: 'Tese de doutorado', status: 'Concluída', year: 2024, reference: 'x' }]);
        assert.ok(h.includes(R.CORES_ORIENTACAO.doutorado));
        assert.ok(!h.includes(R.GRAPH_COLORS.highJcr));
        assert.strictEqual(R.tipoDeOrientacao({ category: 'Trabalho de conclusão de curso de graduação' }), 'outras');
    });
});

describe('Programas de pós-graduação (pelas orientações)', () => {
    const sups = [
        { category: 'Tese de doutorado', status: 'Em andamento', reference: 'Bruno Lima. T. Início: 2024. Tese (Doutorado em Física) - Universidade Federal do Ceará, CAPES. (Orientador).' },
        { category: 'Dissertação de mestrado', status: 'Concluída', year: 2025, reference: 'Ana Souza. T. 2025. Dissertação (Mestrado em Física) - Universidade Federal do Ceará, CNPq.' },
        { category: 'Dissertação de mestrado', status: 'Concluída', year: 2015, reference: 'Caio Reis. T. 2015. Dissertação (Mestrado Profissional em Ensino de Física) - UFRN.' },
        { category: 'Dissertação de mestrado (Coorientador)', status: 'Concluída', year: 2025, reference: 'Dora Paz. T. 2025. Dissertação (Mestrado em Química) - UFPE, CAPES.' },
        { category: 'Iniciação científica', status: 'Concluída', year: 2025, reference: 'Eva Luz. T. 2025. Iniciação Científica (Graduando em Física) - UFC.' },
        { category: 'Dissertação de mestrado', status: 'Em andamento', area: 'Programa de Pós-Graduação em Engenharia Biomédica', institution: 'UMC', reference: 'x' }
    ];

    test('agrupa por programa e instituição; em andamento = atual', () => {
        const l = R.programasDePosGraduacao(sups, 2026);
        assert.deepStrictEqual(l.map(r => [r.programa, r.instituicao, r.situacao]), [
            ['Física', 'Universidade Federal do Ceará', 'atual'],
            ['Engenharia Biomédica', 'UMC', 'atual'],
            ['Química', 'UFPE', 'recente'],
            ['Ensino de Física', 'UFRN', 'anterior']
        ]);
        const fis = l[0];
        assert.deepStrictEqual([fis.andamento.doutorado, fis.concluidas.mestrado, fis.ultimoAno], [1, 1, 2025]);
        assert.strictEqual(l[2].coorientacao, 1);
    });

    test('cartão só quando existe', () => {
        assert.strictEqual(R.programasHTML([sups[4]], 2026), '');
        const h = R.programasHTML(sups, 2026);
        assert.match(h, /Programas de pós-graduação/);
        assert.match(h, /2 com orientação em andamento/);
        assert.match(h, /1 doutorado em andamento/);
        assert.match(h, /não informa o credenciamento/);
    });
});

describe('Easter egg: gatilhos do Lattinho', () => {
    const docFalso = () => {
        const ouv = {}, attrs = {};
        return {
            ouv, body: {}, defaultView: {},
            documentElement: { hasAttribute: k => k in attrs, setAttribute: (k, v) => { attrs[k] = v; } },
            addEventListener: (t, f) => { (ouv[t] = ouv[t] || []).push(f); }
        };
    };
    const comStubs = (fn) => {
        const orig = { m: R.mostrarMascote, s: R.salvarOpcoes, l: R.lerOpcoes };
        let acordou = 0;
        R.mostrarMascote = () => { acordou++; };
        R.salvarOpcoes = async () => ({});
        R.lerOpcoes = async () => ({});
        try { fn(() => acordou); } finally { R.mostrarMascote = orig.m; R.salvarOpcoes = orig.s; R.lerOpcoes = orig.l; }
    };

    test('digitar "lattes" acorda; dentro de campo de texto não', () => comStubs(acordou => {
        const d = docFalso();
        R.ligarMascote(d);
        const tecla = (key, tagName = 'DIV') => d.ouv.keydown.forEach(f => f({ key, target: { tagName } }));
        'lattes'.split('').forEach(k => tecla(k, 'INPUT'));
        assert.strictEqual(acordou(), 0);
        'lattes'.split('').forEach(k => tecla(k));
        assert.strictEqual(acordou(), 1);
    }));

    test('código Konami e 5 cliques no título acordam; liga uma vez só', () => comStubs(acordou => {
        const d = docFalso();
        R.ligarMascote(d);
        R.ligarMascote(d);
        assert.strictEqual(d.ouv.keydown.length, 1);
        ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']
            .forEach(key => d.ouv.keydown.forEach(f => f({ key, target: { tagName: 'DIV' } })));
        assert.strictEqual(acordou(), 1);
        const titulo = { closest: () => ({}) };
        for (let i = 0; i < 5; i++) d.ouv.click.forEach(f => f({ target: titulo }));
        assert.strictEqual(acordou(), 2);
    }));
});

describe('Orientações concluídas por ano: leitura', () => {
    const sups = [
        { category: 'Tese de doutorado', status: 'Concluída', year: 2024, reference: 'a' },
        { category: 'Dissertação de mestrado', status: 'Concluída', year: 2024, reference: 'b' },
        { category: 'Iniciação científica', status: 'Concluída', year: 2024, reference: 'c' },
        { category: 'Iniciação científica', status: 'Concluída', year: 2025, reference: 'd' },
        { category: 'Tese de doutorado', status: 'Em andamento', reference: 'e' }
    ];
    test('seletor só pós-graduação / graduação; legenda com totais e sentido da pilha', () => {
        const h = R.generateSupervisionsPerYearGraphHTML(sups, 2026);
        assert.match(h, /Só pós-graduação/);
        assert.match(h, /data-alternativa="pos" class="jcr-nao-exportar" style="display: none;"/);
        assert.match(h, /Doutorado <strong>1<\/strong>/);
        assert.match(h, /Iniciação científica <strong>2<\/strong>/);
        assert.match(h, /de baixo para cima na barra/);
        assert.match(h, /1 em andamento/);
    });
    test('só um grupo de níveis: sem seletor', () => {
        const h = R.generateSupervisionsPerYearGraphHTML(sups.slice(0, 2), 2026);
        assert.ok(!/data-jcr-alternar/.test(h));
    });
});
