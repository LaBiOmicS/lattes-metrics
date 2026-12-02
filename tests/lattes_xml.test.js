'use strict';
const { describe, test } = require('node:test');
const assert = require('node:assert');
const X = require('./helpers/load.js').lattesXml();

// Seções no formato que a API pública devolve (dados fictícios).
const SECOES = {
    'dados-gerais': '<?xml version="1.0" encoding="UTF-8"?>\n<DADOS-GERAIS NOME-COMPLETO="Helena Duarte Moreira" CPF=""><RESUMO-CV TEXTO-RESUMO-CV-RH="Pesquisa &amp; ensino"/><IDIOMAS><IDIOMA IDIOMA="Inglês"/></IDIOMAS></DADOS-GERAIS>',
    producoes: '<producoes><PRODUCAO-BIBLIOGRAFICA><ARTIGOS-PUBLICADOS><ARTIGO-PUBLICADO SEQUENCIA-PRODUCAO="1"><DADOS-BASICOS-DO-ARTIGO ANO-DO-ARTIGO="2023" TITULO-DO-ARTIGO="Um artigo"/></ARTIGO-PUBLICADO></ARTIGOS-PUBLICADOS></PRODUCAO-BIBLIOGRAFICA>'
        + '<PRODUCAO-TECNICA><DEMAIS-TIPOS-DE-PRODUCAO-TECNICA/></PRODUCAO-TECNICA>'
        + '<OUTRA-PRODUCAO><ORIENTACOES-CONCLUIDAS><OUTRAS-ORIENTACOES-CONCLUIDAS SEQUENCIA-PRODUCAO="9"/></ORIENTACOES-CONCLUIDAS></OUTRA-PRODUCAO></producoes>',
    orientacoes: '<orientacoes><ORIENTACOES-CONCLUIDAS><ORIENTACOES-CONCLUIDAS-PARA-MESTRADO SEQUENCIA-PRODUCAO="2"/><OUTRAS-ORIENTACOES-CONCLUIDAS SEQUENCIA-PRODUCAO="9"/></ORIENTACOES-CONCLUIDAS>'
        + '<ORIENTACOES-EM-ANDAMENTO><ORIENTACAO-EM-ANDAMENTO-DE-DOUTORADO SEQUENCIA-PRODUCAO="3"/></ORIENTACOES-EM-ANDAMENTO></orientacoes>',
    formacao: '<formacao><FORMACAO-ACADEMICA-TITULACAO/><FORMACAO-COMPLEMENTAR><OUTROS/></FORMACAO-COMPLEMENTAR></formacao>',
    bancas: '<bancas><PARTICIPACAO-EM-BANCA-TRABALHOS-CONCLUSAO><PARTICIPACAO-EM-BANCA-DE-MESTRADO SEQUENCIA-PRODUCAO="4"/></PARTICIPACAO-EM-BANCA-TRABALHOS-CONCLUSAO></bancas>',
    eventos: '<eventos><ORGANIZACAO-DE-EVENTO SEQUENCIA-PRODUCAO="5"/><PARTICIPACAO-EM-EVENTOS-CONGRESSOS><PARTICIPACAO-EM-CONGRESSO SEQUENCIA-PRODUCAO="6"/></PARTICIPACAO-EM-EVENTOS-CONGRESSOS></eventos>',
    'educacao-popularizacao': ''
};
const conta = (xml, tag) => (xml.match(new RegExp('<' + tag + '[\\s/>]', 'g')) || []).length;

describe('Lattes completo em XML', () => {
    const xml = X.montarXml('1212121212121212', SECOES, { data: '17072026', hora: '154701' });

    test('raiz CURRICULO-VITAE com ID e data; blocos na ordem do esquema do CNPq', () => {
        assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"/);
        assert.match(xml, /<CURRICULO-VITAE NUMERO-IDENTIFICADOR="1212121212121212" DATA-ATUALIZACAO="17072026" HORA-ATUALIZACAO="154701"/);
        const ordem = ['DADOS-GERAIS', 'PRODUCAO-BIBLIOGRAFICA', 'PRODUCAO-TECNICA', 'OUTRA-PRODUCAO', 'DADOS-COMPLEMENTARES'].map(t => xml.indexOf('<' + t));
        assert.ok(ordem.every((p, i) => p > 0 && (i === 0 || p > ordem[i - 1])), ordem.join(','));
        assert.ok(!/<producoes|<orientacoes|<bancas|<eventos|<formacao/.test(xml), 'sem as raízes das seções');
    });

    test('nada repetido: orientações concluídas da seção própria, organização de evento fica fora dos complementares', () => {
        assert.strictEqual(conta(xml, 'OUTRAS-ORIENTACOES-CONCLUIDAS'), 1);
        assert.strictEqual(conta(xml, 'ORIENTACOES-CONCLUIDAS-PARA-MESTRADO'), 1);
        assert.strictEqual(conta(xml, 'ORGANIZACAO-DE-EVENTO'), 0);
        assert.strictEqual(conta(xml, 'PARTICIPACAO-EM-CONGRESSO'), 1);
        assert.strictEqual(conta(xml, 'ORIENTACAO-EM-ANDAMENTO-DE-DOUTORADO'), 1);
        assert.strictEqual(conta(xml, 'PARTICIPACAO-EM-BANCA-DE-MESTRADO'), 1);
        assert.strictEqual(conta(xml, 'FORMACAO-ACADEMICA-TITULACAO'), 0, 'a formação acadêmica já vem em DADOS-GERAIS');
    });

    test('recorte de elementos com aninhados de mesmo nome', () => {
        const t = '<A x="1"><A><B/></A></A><A/>';
        assert.deepStrictEqual(X._elementos(t, 'A'), ['<A x="1"><A><B/></A></A>', '<A/>']);
    });
});

describe('Lattes completo em JSON', () => {
    const j = X.xmlParaObjeto(X.montarXml('1212121212121212', SECOES, {}));
    const cv = j['CURRICULO-VITAE'];

    test('atributos viram campos; filhos sempre em lista; entidades decodificadas', () => {
        assert.strictEqual(cv['NUMERO-IDENTIFICADOR'], '1212121212121212');
        const dg = cv['DADOS-GERAIS'][0];
        assert.strictEqual(dg['NOME-COMPLETO'], 'Helena Duarte Moreira');
        assert.strictEqual(dg['RESUMO-CV'][0]['TEXTO-RESUMO-CV-RH'], 'Pesquisa & ensino');
        const art = cv['PRODUCAO-BIBLIOGRAFICA'][0]['ARTIGOS-PUBLICADOS'][0]['ARTIGO-PUBLICADO'];
        assert.ok(Array.isArray(art) && art.length === 1);
        assert.strictEqual(art[0]['DADOS-BASICOS-DO-ARTIGO'][0]['ANO-DO-ARTIGO'], '2023');
    });

    test('texto, CDATA e atributo com nome de filho', () => {
        const o = X.xmlParaObjeto('<R B="atributo"><B>um &lt;texto&gt;</B><C><![CDATA[a < b]]></C></R>');
        assert.strictEqual(o.R['@B'], 'atributo');
        assert.strictEqual(o.R.B[0]['#texto'], 'um <texto>');
        assert.strictEqual(o.R.C[0]['#texto'], 'a < b');
    });
});

describe('Lattes completo: busca', () => {
    test('ID inválido é recusado antes de qualquer pedido', async () => {
        let pedidos = 0;
        await assert.rejects(X.baixar('K4123456A1', () => { pedidos++; }), /16 dígitos/);
        assert.strictEqual(pedidos, 0);
    });

    test('pede as seções e a estrutura; 204 vira seção vazia; falha parcial fica em erros', async () => {
        const urls = [];
        const falso = async (url) => {
            urls.push(url);
            const sec = (url.match(/secao=([\w-]+)/) || [])[1];
            if (/\/estrutura$/.test(url)) return { ok: true, status: 200, json: async () => ({ cvdoc: JSON.stringify({ 'DATA-ATUALIZACAO': '01012026' }) }) };
            if (sec === 'bancas') return { ok: false, status: 500 };
            if (!SECOES[sec]) return { ok: true, status: 204, text: async () => '' };
            return { ok: true, status: 200, text: async () => SECOES[sec] };
        };
        const r = await X.baixar('1212121212121212', falso);
        assert.ok(urls.every(u => u.startsWith(X.API + '1212121212121212/')));
        assert.strictEqual(urls.length, X.SECOES.length + 1);
        assert.deepStrictEqual(r.erros, ['bancas: HTTP 500']);
        assert.strictEqual(r.nome, 'Helena Duarte Moreira');
        assert.match(r.xml, /DATA-ATUALIZACAO="01012026"/);
        assert.strictEqual(conta(r.xml, 'PARTICIPACAO-EM-BANCA-DE-MESTRADO'), 0);
    });
});
