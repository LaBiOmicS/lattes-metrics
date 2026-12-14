'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert');
const L = require('./helpers/load.js');
const F = L.fontesExternas();
const R = L.relatorio();

describe('ODS', () => {
    test('odsDoOpenAlex lê o número da URI da ONU e ordena pela pontuação', () => {
        const r = F.odsDoOpenAlex([
            { id: 'https://metadata.un.org/sdg/3', score: 0.98580002 },
            { id: 'https://metadata.un.org/sdg/13', score: 0.5 },
            { id: 'https://metadata.un.org/sdg/99', score: 0.9 },
            { id: 'lixo', score: 1 }
        ]);
        assert.deepStrictEqual(r, [{ n: 3, score: 0.99 }, { n: 13, score: 0.5 }]);
    });

    test('odsAceitos descarta abaixo de 0,4 e repetidos', () => {
        assert.deepStrictEqual(F.odsAceitos([{ n: 13, score: 0.3 }, { n: 3, score: 0.9 }, { n: 3, score: 0.5 }]), [3]);
        assert.deepStrictEqual(F.odsAceitos(null), []);
    });

    test('contarOds: cada DOI uma vez, artigos sem DOI ficam de fora', () => {
        const mapa = { '10.1234/a': [{ n: 3, score: 0.9 }], '10.1234/b': [{ n: 3, score: 0.8 }, { n: 6, score: 0.7 }] };
        const pubs = [{ doi: 'https://doi.org/10.1234/A' }, { doi: '10.1234/a' }, { doi: '10.1234/b' }, { doi: '10.1234/c' }, { doi: '' }];
        const r = F.contarOds(pubs, mapa);
        assert.deepStrictEqual(r.contagem, [{ n: 3, qtd: 2 }, { n: 6, qtd: 1 }]);
        assert.strictEqual(r.comOds, 2);
        assert.strictEqual(r.comDoi, 3);
        assert.strictEqual(r.total, 5);
    });

    test('juntarMapasOds ignora vazios e mantém o primeiro', () => {
        const m = F.juntarMapasOds([null, { '10.1/a': [{ n: 1, score: 1 }] }, { '10.1/a': [{ n: 2, score: 1 }], '10.1/b': [] }]);
        assert.deepStrictEqual(m['10.1/a'], [{ n: 1, score: 1 }]);
        assert.deepStrictEqual(m['10.1/b'], []);
    });

    test('cartaoOdsHTML exporta os dados e escapa', () => {
        const html = F.cartaoOdsHTML({ contagem: [{ n: 3, qtd: 2 }], comOds: 2, comDoi: 3, total: 3 }, R);
        assert.match(html, /Saúde e bem-estar/);
        assert.match(html, /data-dados=/);
        assert.match(html, /<b>2<\/b> <span[^>]*>artigos · 67%/);   // 2 de 3 artigos com DOI
        assert.match(html, /2 de 3 artigos com DOI/);
    });
});

describe('comparação de obras (regras do Prod+)', () => {
    test('normalizarTitulo tira acento, tags e pontuação', () => {
        assert.strictEqual(F.normalizarTitulo('Classificação <i>in vitro</i>: um estudo!'), 'classificacao in vitro um estudo');
    });

    test('titulosIguais: Jaccard alto e título curto dentro do longo', () => {
        assert.ok(F.titulosIguais('Microbiome of the canine oral cavity in health', 'The microbiome of the canine oral cavity in health'));
        assert.ok(F.titulosIguais('Supplementary dataset: microbiome of canine oral cavity samples from shelters', 'Microbiome of canine oral cavity samples from shelters'));
        assert.ok(!F.titulosIguais('Oral microbiome', 'Oral microbiome data'));          // menos de 4 palavras
        assert.ok(!F.titulosIguais('Microbiome of canine oral cavity', 'Microbiome of feline gut contents'));
    });

    test('mesmaObra: DOI igual vence; anos distantes separam títulos iguais', () => {
        assert.ok(F.mesmaObra({ doi: 'https://doi.org/10.5281/ZENODO.1', titulo: 'x' }, { doi: '10.5281/zenodo.1', titulo: 'y' }));
        const t = 'Microbiome of the canine oral cavity in health';
        assert.ok(F.mesmaObra({ titulo: t, ano: 2020 }, { titulo: t, ano: 2022 }));
        assert.ok(!F.mesmaObra({ titulo: t, ano: 2015 }, { titulo: t, ano: 2022 }));
    });

    test('semRepeticao soma versões e guarda os DOIs extras', () => {
        const r = F.semRepeticao([
            { doi: '10.1/a', titulo: 'Microbiome of the canine oral cavity', ano: 2020, versoes: 2 },
            { doi: '10.1/b', titulo: 'Microbiome of the canine oral cavity', ano: 2021 }
        ]);
        assert.strictEqual(r.length, 1);
        assert.strictEqual(r[0].versoes, 3);
        assert.deepStrictEqual(r[0].doisExtras, ['10.1/b']);
    });
});

describe('DataCite', () => {
    const reg = (doi, extra) => ({
        attributes: Object.assign({ doi, titles: [{ title: 'Título ' + doi }], publicationYear: 2023,
            types: { resourceTypeGeneral: 'Dataset' }, publisher: { name: 'Zenodo' }, url: 'https://zenodo.org/x' }, extra || {}),
        relationships: { client: { data: { id: 'cern.zenodo' } } }
    });

    test('tipo e repositório', () => {
        assert.strictEqual(F.tipoDataCite('Software', ''), 'Software');
        assert.strictEqual(F.tipoDataCite('Text', 'Preprint'), 'Preprint');
        assert.strictEqual(F.tipoDataCite('Text', 'Poster'), 'Apresentação de trabalho');
        assert.strictEqual(F.tipoDataCite('JournalArticle', ''), 'Artigo');
        assert.strictEqual(F.tipoDataCite('Other', ''), 'Outra produção técnica');
        assert.strictEqual(F.repositorioDataCite('', '', '10.6084/m9.figshare.1'), 'Figshare');
        assert.strictEqual(F.repositorioDataCite('x.y', 'Editora Z', '10.9/1'), 'Editora Z');
    });

    test('versões ficam no DOI principal (IsVersionOf e sufixo .vN)', () => {
        const obras = F.obrasDoDataCite([
            reg('10.5281/zenodo.100'),
            reg('10.5281/zenodo.101', { relatedIdentifiers: [{ relationType: 'IsVersionOf', relatedIdentifierType: 'DOI', relatedIdentifier: '10.5281/zenodo.100' }] }),
            reg('10.6084/m9.figshare.7'),
            reg('10.6084/m9.figshare.7.v2'),
            reg('10.1/sem-titulo', { titles: [] })
        ]);
        assert.deepStrictEqual(obras.map(o => [o.doi, o.versoes]).sort(), [['10.5281/zenodo.100', 2], ['10.6084/m9.figshare.7', 2]]);
        const z = obras.find(o => o.doi === '10.5281/zenodo.100');
        assert.strictEqual(z.repositorio, 'Zenodo');
        assert.strictEqual(z.tipo, 'Conjunto de dados');
    });

    test('ciclo de versões não trava', () => {
        const a = reg('10.1/a', { relatedIdentifiers: [{ relationType: 'IsVersionOf', relatedIdentifierType: 'DOI', relatedIdentifier: '10.1/b' }] });
        const b = reg('10.1/b', { relatedIdentifiers: [{ relationType: 'IsVersionOf', relatedIdentifierType: 'DOI', relatedIdentifier: '10.1/a' }] });
        assert.ok(Array.isArray(F.obrasDoDataCite([a, b])));
    });
});

describe('fora do Lattes', () => {
    const lattes = [
        { doi: '10.1016/j.x.2020.1', titulo: 'Artigo já no Lattes', ano: 2020 },
        { texto: 'SILVA, J. Oral microbiome of shelter dogs in Brazil. 2022. Conjunto de dados.' }
    ];

    test('casa por DOI, por título e pela referência do Lattes antigo', () => {
        const fora = F.foraDoLattes({
            datacite: [
                { doi: '10.5281/zenodo.1', titulo: 'Oral microbiome of shelter dogs in Brazil', ano: 2022, tipo: 'Conjunto de dados' },
                { doi: '10.5281/zenodo.2', titulo: 'Pipeline for periodontal metagenomics analysis', ano: 2024, tipo: 'Software' }
            ],
            openalex: [
                { doi: '10.1016/J.X.2020.1', titulo: 'Outro título', ano: 2020, tipo: 'Artigo' },
                { doi: '10.5281/zenodo.2', titulo: 'Pipeline for periodontal metagenomics analysis', ano: 2024, tipo: 'Software' },
                { doi: '10.9/novo', titulo: 'A brand new paper on canine periodontitis', ano: 2025, tipo: 'Artigo' }
            ]
        }, lattes);
        assert.deepStrictEqual(fora.datacite.map(o => o.doi), ['10.5281/zenodo.2']);
        // o software já aparece pelo DataCite: não se repete no OpenAlex
        assert.deepStrictEqual(fora.openalex.map(o => o.doi), ['10.9/novo']);
    });

    test('fonte que falhou fica null', () => {
        const fora = F.foraDoLattes({ datacite: null, openalex: [] }, lattes);
        assert.strictEqual(fora.datacite, null);
        assert.deepStrictEqual(fora.openalex, []);
    });

    test('título curto não casa por pedaço da referência', () => {
        assert.ok(!F.estaNoLattes({ titulo: 'Dogs', ano: 2022 }, lattes, new Set()));
    });

    test('cartão agrupa por tipo e escapa títulos', () => {
        const html = F.cartaoForaDoLattesHTML({ data: '2026-12-01T00:00:00Z', datacite: [
            { doi: '10.5281/zenodo.2', titulo: '<script>x</script>', ano: 2024, tipo: 'Software', repositorio: 'Zenodo', versoes: 3 }
        ], openalex: [] }, R);
        assert.match(html, /Fora do Lattes \(1\)/);
        assert.match(html, /<b>1<\/b> software</);              // resumo por tipo
        assert.match(html, /<th[^>]*>Obra<\/th>/);                 // tabela Ano · Obra · Tipo · Onde
        assert.match(html, /3 versões/);
        assert.ok(!html.includes('<script>x'));
    });

    test('rotuloPlural', () => {
        assert.strictEqual(F.rotuloPlural('Conjunto de dados'), 'conjuntos de dados');
        assert.strictEqual(F.rotuloPlural('Artigo'), 'artigos');
        assert.strictEqual(F.rotuloPlural('Software'), 'softwares');
    });

    test('resumoPorTipo ordena pelo mais frequente', () => {
        assert.deepStrictEqual(F.resumoPorTipo([{ tipo: 'B' }, { tipo: 'A' }, { tipo: 'B' }]), [{ tipo: 'B', qtd: 2 }, { tipo: 'A', qtd: 1 }]);
    });
});

describe('etiquetas dos artigos (LMReportUtils.etiquetaHTML)', () => {
    test('métrica com fundo, ausência só com contorno, autoria neutra', () => {
        const m = R.etiquetaHTML({ texto: 'Qualis A1', fundo: '#006655', cor: '#fff', peso: 'bold', classe: 'lm-metrica-qualis', dica: 'x' });
        assert.match(m, /class="lm-etiqueta lm-metrica-qualis"/);
        assert.match(m, /background: #006655/);
        const sem = R.etiquetaHTML({ texto: 'Sem JCR', cor: '#999', peso: 'bold' });
        assert.match(sem, /background: #fff; color: #999; border: 1px solid #999/);
        const a = R.etiquetaHTML({ texto: '5 autores', posicao: 'Último', corPosicao: '#2a2', autoria: true });
        assert.match(a, /5 autores · <b[^>]*>Último<\/b>/);
        assert.match(R.etiquetaHTML({ texto: '3 autores, ordem: 2', autoria: true }), /3 autores · ordem 2/);
        assert.ok(!R.etiquetaHTML({ texto: '<i>', fundo: '#000' }).includes('<i>'));
    });
});

describe('opções', () => {
    test('ODS ligados por padrão; fora do Lattes e índice H desligados', () => {
        const o = R.opcoesEfetivas({});
        assert.strictEqual(o.ods, true);
        assert.strictEqual(o.foraDoLattes, false);
        assert.strictEqual(o.consultaOnline, false);
        assert.strictEqual(R.opcoesEfetivas({ ods: false }).ods, false);
    });
});
