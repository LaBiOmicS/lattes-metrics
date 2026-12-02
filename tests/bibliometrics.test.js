'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { bibliometrics } = require('./helpers/load');

// Usa a base pequena de tests/helpers/load.js (BASE_TESTE), nao a real.
const bio = bibliometrics();

test('normalizarIssn', async (t) => {
    await t.test('mantem 8 digitos sem traco', () => {
        assert.equal(bio.normalizarIssn('00280836'), '00280836');
    });
    await t.test('remove hifen', () => {
        assert.equal(bio.normalizarIssn('0028-0836'), '00280836');
    });
    await t.test('preserva digito verificador X em maiuscula', () => {
        assert.equal(bio.normalizarIssn('2161-783x'), '2161783X');
    });
    await t.test('tamanho invalido devolve string vazia', () => {
        assert.equal(bio.normalizarIssn('123'), '');
        assert.equal(bio.normalizarIssn(''), '');
        assert.equal(bio.normalizarIssn(null), '');
    });
});

test('normalizarTitulo', async (t) => {
    await t.test('remove acentos, pontuacao, caixa e parenteses', () => {
        assert.equal(bio.normalizarTitulo('Ciência & Saúde Coletiva'), 'ciencia saude coletiva');
        assert.equal(bio.normalizarTitulo('NATURE (LONDON)'), 'nature');
    });
    await t.test('colapsa espacos', () => {
        assert.equal(bio.normalizarTitulo('  Nature   Communications  '), 'nature communications');
    });
});

test('quartilDePercentil', () => {
    assert.equal(bio.quartilDePercentil(100), 'Q1');
    assert.equal(bio.quartilDePercentil(76), 'Q1');
    assert.equal(bio.quartilDePercentil(75), 'Q2');
    assert.equal(bio.quartilDePercentil(51), 'Q2');
    assert.equal(bio.quartilDePercentil(26), 'Q3');
    assert.equal(bio.quartilDePercentil(25), 'Q4');
    assert.equal(bio.quartilDePercentil(null), null);
});

test('lookup na base embutida', async (t) => {
    await t.test('Nature por ISSN impresso e eletronico: mesmo registro', () => {
        for (const issn of ['0028-0836', '1476-4687']) {
            const r = bio.lookup(issn);
            assert.equal(r.qualis, 'A1');
            assert.equal(r.qualisFonte, 'capes');
            assert.equal(r.sjr, 19.713);
            assert.equal(r.quartilSjr, 'Q1');
            assert.equal(r.quartil, 'Q1');
            assert.equal(r.sjrArea, 'Multidisciplinar');
            assert.equal(r.oaImpacto, 19.29);
            assert.equal(r.oaCampo, 'todos os campos');
            assert.equal(r.doaj, false);
            assert.equal(r.jcr, null, 'JCR nunca vem da base embutida');
        }
    });

    await t.test('quartis calculados dos percentis', () => {
        const r = bio.lookup('0100-736X');
        assert.equal(r.qualis, 'B1');
        assert.equal(r.sjrPct, 47);
        assert.equal(r.quartilSjr, 'Q3');
        assert.equal(r.quartilSjrOficial, false);
        assert.equal(r.oaPct, 71);
        assert.equal(r.oaQuartil, 'Q2');
        assert.equal(r.oaCampo, 'Veterinary');
        assert.equal(r.doaj, true);
    });

    await t.test('registro curto (so Qualis): demais campos null', () => {
        const r = bio.lookup('2161-783x');
        assert.equal(r.qualis, 'A3');
        assert.equal(r.sjr, null);
        assert.equal(r.quartilSjr, null);
        assert.equal(r.quartil, 'none');
        assert.equal(r.oaImpacto, null);
    });

    await t.test('sem Qualis: NC, sem fonte', () => {
        const r = bio.lookup('1111-2222');
        assert.equal(r.qualis, 'NC');
        assert.equal(r.qualisFonte, null);
        assert.equal(r.oaQuartil, 'Q1');
    });

    await t.test('busca por titulo quando falta o ISSN', () => {
        const r = bio.lookup(null, 'Pesquisa Veterinária Brasileira');
        assert.ok(r);
        assert.equal(r.qualis, 'B1');
    });

    await t.test('periodico desconhecido devolve null (nada e estimado)', () => {
        assert.equal(bio.lookup('9999-9999', 'Revista Inexistente 12345'), null);
    });
});

test('aplicarMetricas', async (t) => {
    await t.test('grava as metricas na publicacao', () => {
        const p = bio.aplicarMetricas({ issn: '0100736X', impactFactor: '' });
        assert.equal(p.qualis, 'B1');
        assert.equal(p.qualisPontos, 40);
        assert.equal(p.quartil, 'Q3');
        assert.equal(p.oaQuartil, 'Q2');
        assert.equal(p.doaj, true);
        assert.equal(p.impactFactor, '', 'nao inventa JCR');
    });

    await t.test('limpa os valores estimados da v1.9.0', () => {
        const antigo = { issn: '9999-9999', impactFactor: '50.5', jcrEstimado: true,
                         qualis: 'A1', quartil: 'Q1', qualisEstimado: true, quartilJcr: 'Q1', openAccess: true };
        const p = bio.aplicarMetricas(antigo);
        assert.equal(p.impactFactor, '');
        assert.equal(p.jcrEstimado, undefined);
        assert.equal(p.qualis, 'NC');
        assert.equal(p.quartil, 'none');
        assert.equal(p.qualisEstimado, undefined);
        assert.equal(p.quartilJcr, undefined);
    });

    await t.test('JCR do Lattes e mantido', () => {
        const p = bio.aplicarMetricas({ issn: '00280836', impactFactor: '48.5' });
        assert.equal(p.impactFactor, '48.5');
    });

    await t.test('Qualis informado pelo CNPq prevalece', () => {
        const p = bio.aplicarMetricas({ issn: '00280836', qualis: 'A2', qualisFonte: 'cnpq', jif: null });
        assert.equal(p.qualis, 'A2');
        assert.equal(p.qualisFonte, 'cnpq');
        assert.equal(p.sjr, 19.713);
    });
});

test('pontuacao e cores', () => {
    assert.equal(bio.qualisPontos('A1'), 100);
    assert.equal(bio.qualisPontos('A4'), 55);
    assert.equal(bio.qualisPontos('B4'), 5);
    assert.equal(bio.qualisPontos('NC'), 0);
    assert.equal(bio.qualisPontos(null), 0);
    assert.ok(bio.qualisCor('A1').startsWith('#'));
    assert.equal(bio.quartilCor('none'), '#888888');
});

test('importacao de CSV', async (t) => {
    t.after(() => bio.limparImportados());

    await t.test('planilha generica: Qualis, quartil, JCR, SJR, CiteScore', () => {
        const csv = 'ISSN;Título;Estrato;Quartil;JCR;SJR;CiteScore\n' +
                    '9999-0001;Revista Nova de Teste;A1;Q1;7,8;2.3;8.5\n' +
                    '9999-0002;Revista B1;B1;Q3;1.2;0.4;1.5';
        assert.equal(bio.importarCSV(csv), 2);
        const r = bio.lookup('9999-0001');
        assert.equal(r.journalName, 'Revista Nova de Teste');
        assert.equal(r.qualis, 'A1');
        assert.equal(r.qualisFonte, 'importado');
        assert.equal(r.quartilSjr, 'Q1');
        assert.equal(r.quartilSjrOficial, true);
        assert.equal(r.jcr, 7.8);
        assert.equal(r.sjr, 2.3);
        assert.equal(r.citeScore, 8.5);
    });

    await t.test('formato SCImago: varios ISSNs entre aspas e Best Quartile', () => {
        const csv = 'Rank;Sourceid;Title;Type;Issn;SJR;SJR Best Quartile;H index\n' +
                    '1;123;"Revista; Com Ponto e Virgula";journal;"99990003, 99990004";"1,234";Q2;50';
        assert.equal(bio.importarCSV(csv), 1);
        for (const issn of ['9999-0003', '9999-0004']) {
            const r = bio.lookup(issn);
            assert.equal(r.journalName, 'Revista; Com Ponto e Virgula');
            assert.equal(r.sjr, 1.234);
            assert.equal(r.quartilSjr, 'Q2');
        }
    });

    await t.test('quartil oficial importado prevalece sobre o calculado', () => {
        bio.importarCSV('Issn;SJR Best Quartile\n0100736X;Q1');
        const r = bio.lookup('0100-736X');
        assert.equal(r.quartilSjr, 'Q1');
        assert.equal(r.quartilSjrOficial, true);
        assert.equal(r.qualis, 'B1', 'o resto continua vindo da base');
    });

    await t.test('JCR importado so preenche quando o Lattes nao trouxe', () => {
        bio.importarCSV('ISSN;JIF\n0100736X;1.5');
        const sem = bio.aplicarMetricas({ issn: '0100736X', impactFactor: '' });
        assert.equal(sem.impactFactor, '1.5');
        assert.equal(sem.jcrFonte, 'importado');
        const com = bio.aplicarMetricas({ issn: '0100736X', impactFactor: '1.2' });
        assert.equal(com.impactFactor, '1.2');
    });

    await t.test('sem coluna de ISSN nao importa nada', () => {
        assert.equal(bio.importarCSV('Título;SJR\nRevista;1.0'), 0);
    });
});

// A base real, gerada por tools/build_journal_db.py: formato e alguns valores estaveis.
test('base real (dist/data/periodicos.js)', () => {
    const anterior = globalThis.JCRPeriodicosDados;
    delete require.cache[require.resolve(path.join(__dirname, '..', 'dist', 'data', 'periodicos.js'))];
    require(path.join(__dirname, '..', 'dist', 'data', 'periodicos.js'));
    const real = globalThis.JCRPeriodicosDados;
    globalThis.JCRPeriodicosDados = anterior;

    assert.ok(Object.keys(real.issn).length > 30000, 'dezenas de milhares de ISSNs');
    assert.deepEqual(real.estratos, ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C']);
    const nature = real.r[real.issn['00280836']];
    assert.equal(nature[1], 'A1');
    assert.ok(nature[2] > 10, 'SJR da Nature');
    assert.equal(real.issn['00280836'], real.issn['14764687'], 'ISSN impresso e eletronico juntos');
    for (const r of real.r) {
        if (r[1]) assert.ok(real.estratos.includes(r[1]), `estrato invalido: ${r[1]}`);
        if (r[3] != null) assert.ok(r[3] >= 0 && r[3] <= 100, 'percentil SJR entre 0 e 100');
    }
});

// Páginas do CNPq: sem a base inteira, a página pede ao service worker só o que mostra.
test('modo parcial (base no service worker)', async (t) => {
    const inteira = globalThis.JCRPeriodicosDados;
    const pedidos = [];
    // O "service worker" responde com extrair() sobre a base inteira.
    const responder = (msg) => {
        globalThis.JCRPeriodicosDados = inteira;
        const resp = Object.assign({ ok: true }, bio.extrair(msg.issns, msg.titulos));
        delete globalThis.JCRPeriodicosDados;
        return resp;
    };
    globalThis.chrome = { runtime: { sendMessage: (msg, cb) => { pedidos.push(msg); setTimeout(() => cb(responder(msg)), 0); } } };
    delete globalThis.JCRPeriodicosDados;
    bio._reiniciarParcial();
    t.after(() => {
        globalThis.JCRPeriodicosDados = inteira;
        delete globalThis.chrome;
        bio._reiniciarParcial();
    });

    await t.test('antes de consultar, aplicarMetricas nao mexe na publicacao', () => {
        const p = bio.aplicarMetricas({ issn: '0100-736X', qualis: 'B1', quartil: 'Q3', sjr: 0.281 });
        assert.equal(p.qualis, 'B1');
        assert.equal(p.sjr, 0.281);
        assert.equal(bio.lookup('0100-736X'), null);
    });

    await t.test('precarregar pede so o que falta e lookup passa a responder', async () => {
        const ok = await bio.precarregar([{ issn: '0028-0836' }, { issn: '0100736X' }, { journalName: 'Pesquisa Veterinária Brasileira' }]);
        assert.equal(ok, true);
        assert.equal(pedidos.length, 1);
        assert.deepEqual(pedidos[0].issns.sort(), ['00280836', '0100736X']);
        assert.equal(bio.lookup('0028-0836').qualis, 'A1');
        assert.equal(bio.lookup('0028-0836').sjrArea, 'Multidisciplinar');
        assert.equal(bio.lookup('1476-4687'), null, 'ISSN nao pedido nao vem');
        assert.equal(bio.lookup(null, 'Pesquisa Veterinaria Brasileira').qualis, 'B1');
        await bio.precarregar([{ issn: '0028-0836' }]);
        assert.equal(pedidos.length, 1, 'repetido nao vai de novo');
    });

    await t.test('consultado e ausente: aplicarMetricas zera (nada e estimado)', async () => {
        await bio.precarregar([{ issn: '9999-9999' }]);
        const p = bio.aplicarMetricas({ issn: '9999-9999', qualis: 'A1', jcrEstimado: true, impactFactor: '9' });
        assert.equal(p.qualis, 'NC');
        assert.equal(p.impactFactor, '');
    });

    await t.test('garantirMetricas preenche as publicacoes', async () => {
        const pubs = await bio.garantirMetricas([{ issn: '2161-783X' }, { issn: '1111-2222' }]);
        assert.equal(pubs[0].qualis, 'A3');
        assert.equal(pubs[1].oaQuartil, 'Q1');
    });

    await t.test('service worker fora do ar: devolve false e nao apaga nada', async () => {
        globalThis.chrome.runtime.sendMessage = (msg, cb) => cb({ ok: false, error: 'sem base' });
        const avisos = console.warn; console.warn = () => {};
        const ok = await bio.precarregar([{ issn: '1234-5679' }]);
        console.warn = avisos;
        assert.equal(ok, false);
        const p = bio.aplicarMetricas({ issn: '1234-5679', qualis: 'A2' });
        assert.equal(p.qualis, 'A2');
    });
});

test('lerArquivoDados le o arquivo real sem executa-lo', () => {
    const fs = require('fs');
    const texto = fs.readFileSync(path.join(__dirname, '..', 'dist', 'data', 'periodicos.js'), 'utf8');
    const d = bio.lerArquivoDados(texto);
    assert.equal(d.r[d.issn['00280836']][1], 'A1');
    assert.ok(Object.keys(d.issn).length > 30000);
    assert.throws(() => bio.lerArquivoDados('nada aqui'));
});
