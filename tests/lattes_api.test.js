'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert');
const A = require('./helpers/load.js').api();

// Formas reduzidas das respostas reais de busca-cv-lattes-api.cnpq.br (2026)
const ID = '1234567890123456';
const artigo = (extra) => Object.assign({
    tituloProducao: 'Genomic resources for the dusky grouper',
    anoProducao: '2026', seqProducao: 333,
    tipoProducao: 'Produção Bibliográfica',
    subTipoproducao: 'Artigos Completos publicados em periódicos',
    coautores: [
        { nomeCitacaoBibliografica: 'CORRÊA, P. S.', nroIdCnpq: null },
        { nomeCitacaoBibliografica: 'SILVA, F. B.', nroIdCnpq: ID },
        { nomeCitacaoBibliografica: 'COSTA, M. R.', nroIdCnpq: '9999999999999999' }
    ],
    urlProducao: 'https://doi.org/10.1016/j.aquaculture.2025.743581',
    citacoes: [{ codBaseBibliografica: 1, nroCitacoes: 4 }, { codBaseBibliografica: 3, nroCitacoes: 6 }],
    nmePeriodico: 'AQUACULTURE', codIssn: '00448486', anoJcr: '2025', vlrImpacto: 4.4,
    numeroVolume: '615', numeroPaginaInicial: '743581',
    complementos: { issnIsbn: '00448486' }
}, extra || {});

describe('LattesMetricsApi.idDaUrl', () => {
    test('lê o ID do endereço do novo Lattes', () => {
        assert.strictEqual(A.idDaUrl('/curriculo/2745899638505571'), '2745899638505571');
        assert.strictEqual(A.idDaUrl('/curriculo/2745899638505571?lang=en'), '2745899638505571');
        assert.strictEqual(A.idDaUrl('/busca'), '');
    });
});

describe('LattesMetricsApi.artigos', () => {
    test('converte para o formato de lerPublicacao', () => {
        const [p] = A.artigos([artigo()], { idLattes: ID });
        assert.strictEqual(p.year, 2026);
        assert.strictEqual(p.issn, '0044-8486');
        assert.strictEqual(p.journalName, 'AQUACULTURE');
        assert.strictEqual(p.impactFactor, '4.4');
        assert.strictEqual(p.jcrYear, '2025');
        assert.strictEqual(p.wosCitations, 4);
        assert.strictEqual(p.scopusCitations, 6);
        assert.strictEqual(p.doi, '10.1016/j.aquaculture.2025.743581');
        assert.strictEqual(p.authorCount, 3);
        assert.strictEqual(p.authorRank, 2, 'posição pelo ID Lattes');
        assert.strictEqual(p.isFirstAuthor, false);
        assert.strictEqual(p.isLastAuthor, false);
        assert.deepStrictEqual(p.authors, ['CORRÊA, P. S.', 'SILVA, F. B.', 'COSTA, M. R.']);
        assert.strictEqual(p.seqProducao, 333);
    });

    test('só artigos completos; outras produções ficam de fora', () => {
        const anais = artigo({ subTipoproducao: 'Trabalhos publicados em anais de congressos' });
        assert.strictEqual(A.artigos([anais, artigo()], { idLattes: ID }).length, 1);
    });

    test('sem o ID no coautor, acha a posição pelos nomes em citações', () => {
        const x = artigo({ coautores: [
            { nomeCitacaoBibliografica: 'SILVA, F. B.', nroIdCnpq: null },
            { nomeCitacaoBibliografica: 'LIMA, P.', nroIdCnpq: null }] });
        const [p] = A.artigos([x], { idLattes: ID, apelidos: ['SILVA, F. B.'] });
        assert.strictEqual(p.authorRank, 1);
        assert.strictEqual(p.isFirstAuthor, true);
    });

    test('último autor e sem JCR', () => {
        const x = artigo({ vlrImpacto: null, anoJcr: null, coautores: [
            { nomeCitacaoBibliografica: 'LIMA, P.', nroIdCnpq: null },
            { nomeCitacaoBibliografica: 'SILVA, F. B.', nroIdCnpq: ID }] });
        const [p] = A.artigos([x], { idLattes: ID });
        assert.strictEqual(p.isLastAuthor, true);
        assert.strictEqual(p.impactFactor, null);
        assert.strictEqual(p.jcrYear, null);
    });

    test('entidades HTML soltas nos nomes são limpas', () => {
        assert.strictEqual(A._limpar('TANAKA&#09'), 'TANAKA');
    });

    test('grande colaboração vira et al.', () => {
        const muitos = Array.from({ length: 25 }, (_, i) => ({ nomeCitacaoBibliografica: 'AUTOR' + i + ', A.', nroIdCnpq: null }));
        const [p] = A.artigos([artigo({ coautores: muitos })], {});
        assert.strictEqual(p.hasEtAl, true);
        assert.strictEqual(p.isLastAuthor, false);
    });
});

describe('LattesMetricsApi.orientacoes', () => {
    const lista = [
        { tipoProducao: 'Tese de doutorado', tipoOrientacao: 'Concluída', anoProducao: '2026', tpoOrientacao: 'ORIENTADOR_PRINCIPAL',
          nomeOrientado: 'Pedro Alves Teixeira', idOrientado: '1212121212121212', tituloProducao: 'Projeto B', curso: 'Engenharia Biomédica', nomeInstituicaoTese: 'UMC' },
        { tipoProducao: 'Dissertação de mestrado', tipoOrientacao: 'Em andamento', anoProducao: '2025', tpoOrientacao: 'ORIENTADOR_PRINCIPAL',
          nomeOrientado: 'Lucas Moreira Dias', tituloProducao: 'Projeto A' },
        { tipoProducao: 'Dissertação de mestrado', tipoOrientacao: 'Concluída', anoProducao: '2023', tpoOrientacao: 'CO_ORIENTADOR',
          nomeOrientado: 'Ana Souza', tituloProducao: 'X' },
        { tipoProducao: 'Iniciação Científica', tipoOrientacao: 'Concluída', anoProducao: '2022', tpoOrientacao: 'ORIENTADOR_PRINCIPAL',
          nomeOrientado: 'Beatriz Lima', tituloProducao: 'Y' }
    ];

    test('mesmas chaves do Lattes antigo, coorientação separada', () => {
        const o = A.orientacoes(lista);
        assert.deepStrictEqual(o.concluded['Tese de doutorado'], [2026]);
        assert.deepStrictEqual(o.concluded['Dissertação de mestrado (Coorientador)'], [2023]);
        assert.deepStrictEqual(o.concluded['Iniciação científica'], [2022]);
        assert.strictEqual(o.inCourse['Dissertação de mestrado'], 1);
        assert.strictEqual(o.raw.length, 4);
        assert.strictEqual(o.raw[0].student, 'Pedro Alves Teixeira');
    });

    test('orientandosDe entende o resultado (início da orientação em andamento)', () => {
        const R = globalThis.JCRReportUtils || require('./helpers/load.js').relatorio();
        const o = R.orientandosDe(A.orientacoes(lista).raw, 2026);
        const lucas = o.find(x => x.nome === 'Lucas Moreira Dias');
        assert.strictEqual(lucas.nivel, 'mestrado');
        assert.strictEqual(lucas.ini, 2025);
        assert.strictEqual(lucas.concluida, false);
        assert.strictEqual(o.find(x => x.nome === 'Pedro Alves Teixeira').nivel, 'doutorado');
    });
});

describe('LattesMetricsApi: demais seções', () => {
    test('patentes e registros', () => {
        const [p] = A.patentes([{ tituloProducao: 'Metagenome Cleaner', tpoProducao: 'Programa de computador',
            anoProducao: '2024', dataRegistro: '2024-08-01T03:00:00.000+00:00', numeroRegistro: 'BR512024002955-9',
            institutoDeRegistro: 'INPI' }]);
        assert.strictEqual(p.year, 2024);
        assert.strictEqual(p.currentStatus, 'Programa de computador');
        assert.strictEqual(p.registro, 'BR512024002955-9');
    });

    test('eventos', () => {
        const [e] = A.eventos([{ anoProducao: '2018', nomeEvento: 'X-Meeting', tipoEvento: 'Participação', tituloProducao: 'BioPortainer' }]);
        assert.deepStrictEqual([e.year, e.type], [2018, 'Participação']);
    });

    test('citações declaradas (WoS e Scopus)', () => {
        const c = A.citacoesDeclaradas([
            { nomeBase: 'Web of Science', nroCitacoes: 151, nroIndiceH: 8 },
            { nomeBase: 'SCOPUS', nroCitacoes: 175, nroIndiceH: null },
            { nomeBase: 'Google Scholar', nroCitacoes: 246 }]);
        assert.deepStrictEqual(c, { wosCitations: '151', wosHIndex: '8', scopusCitations: '175', scopusHIndex: '' });
    });

    test('identificação: nome, link, ORCID, ResearcherID, apelidos, atualização', () => {
        const estrutura = { cvdoc: JSON.stringify({
            'NUMERO-IDENTIFICADOR': ID, 'DATA-ATUALIZACAO': '01122026',
            'DADOS-GERAIS': { 'NOME-COMPLETO': 'Fulano de Tal', 'ORCID-ID': 'https://orcid.org/0000-0002-4705-8352',
                'NOME-EM-CITACOES-BIBLIOGRAFICAS': 'TAL, F.;Tal, Fulano' } }) };
        const n = A.identificacao(estrutura, [{ nomeBase: 'Web of Science', txtUriPesquisadorBase: 'http://www.researcherid.com/rid/AAB-1' }], ID);
        assert.strictEqual(n.name, 'Fulano de Tal');
        assert.strictEqual(n.link, 'http://lattes.cnpq.br/' + ID);
        assert.strictEqual(n.orcid, '0000-0002-4705-8352');
        assert.strictEqual(n.researcherIdLink, 'http://www.researcherid.com/rid/AAB-1');
        assert.deepStrictEqual(n.apelidos, ['TAL, F.', 'Tal, Fulano']);
        assert.strictEqual(n.atualizadoEm, '01/12/2026');
    });

    test('titulação: maior nível concluído', () => {
        const xml = '<formacao><GRADUACAO ANO-DE-CONCLUSAO="2013" STATUS-DO-CURSO="CONCLUIDO"/>'
            + '<DOUTORADO ANO-DE-CONCLUSAO="2020" ANO-DE-OBTENCAO-DO-TITULO="2020" STATUS-DO-CURSO="CONCLUIDO"/>'
            + '<POS-DOUTORADO ANO-DE-CONCLUSAO="" STATUS-DO-CURSO="EM_ANDAMENTO"/></formacao>';
        assert.deepStrictEqual(A.titulacao(xml), { nivel: 'D', ano: 2020 });
        assert.deepStrictEqual(A.titulacao('<formacao><DOUTORADO ANO-DE-CONCLUSAO="" STATUS-DO-CURSO="EM_ANDAMENTO"/><MESTRADO ANO-DE-CONCLUSAO="2015" STATUS-DO-CURSO="CONCLUIDO"/></formacao>'),
            { nivel: 'M', ano: 2015 });
    });
});
