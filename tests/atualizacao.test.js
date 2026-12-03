'use strict';
// Aviso de versão nova (scripts/atualizacao.js): comparação de versões, consulta no máximo
// uma vez por dia, falhas de rede e instalação pela Chrome Web Store (sem consulta).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ARQUIVO = path.join(__dirname, '..', 'dist', 'scripts', 'atualizacao.js');

// Contexto com chrome.* e fetch falsos; conta as consultas à rede.
function ambiente({ versao = '1.16.1', updateUrl, opcoes = {}, resposta, falha } = {}) {
    const local = { lattes_metrics_settings: opcoes };
    const chamadas = [];
    const chrome = {
        runtime: { getManifest: () => ({ version: versao, ...(updateUrl ? { update_url: updateUrl } : {}) }) },
        storage: { local: {
            get: (ks, cb) => cb(Object.fromEntries(ks.map(k => [k, local[k]]))),
            set: (o, cb) => { Object.assign(local, o); if (cb) cb(); }
        } }
    };
    const fetch = async (url) => {
        chamadas.push(url);
        if (falha) throw new Error('offline');
        return { ok: true, json: async () => resposta };
    };
    const ctx = { chrome, fetch, Date, console };
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(ARQUIVO, 'utf8'), ctx, { filename: ARQUIVO });
    return { A: ctx.LMAtualizacao, local, chamadas };
}

test('compara versões numericamente, com ou sem "v"', () => {
    const { A } = ambiente();
    assert.equal(A.comparar('v1.17.0', '1.9.9'), 1);
    assert.equal(A.comparar('1.16.1', 'v1.16.1'), 0);
    assert.equal(A.comparar('1.16', '1.16.1'), -1);
});

test('avisa da versão nova e consulta no máximo uma vez por dia', async () => {
    const { A, chamadas, local } = ambiente({ resposta: { tag_name: 'v1.17.0', html_url: 'https://github.com/LaBiOmicS/lattes-metrics/releases/tag/v1.17.0' } });
    const r = await A.verificar();
    assert.equal(r.nova, true);
    assert.equal(r.ultima, '1.17.0');
    assert.match(r.zip, /releases\/latest\/download\/lattes-metrics\.zip$/);
    assert.equal(local.lm_atualizacao.ultima, '1.17.0');
    await A.verificar();
    assert.equal(chamadas.length, 1, 'a segunda verificação no mesmo dia usa o guardado');
    await A.verificar({ forcar: true });
    assert.equal(chamadas.length, 2, '"Verificar agora" ignora o intervalo');
    assert.equal((await A.guardado()).nova, true, 'o content script lê o guardado sem rede');
    assert.equal(chamadas.length, 2);
});

test('na versão mais recente não há aviso', async () => {
    const { A } = ambiente({ resposta: { tag_name: 'v1.16.1', html_url: 'https://github.com/x' } });
    assert.equal((await A.verificar()).nova, false);
});

test('falha de rede mantém a última versão conhecida', async () => {
    const e = ambiente({ falha: true });
    e.local.lm_atualizacao = { consultadoEm: 0, ultima: '1.17.0' };
    const r = await e.A.verificar();
    assert.equal(r.erro, true);
    assert.equal(r.nova, true);
});

test('link de página fora do GitHub é trocado pela página oficial de versões', async () => {
    const { A } = ambiente({ resposta: { tag_name: 'v9.0.0', html_url: 'https://exemplo.invalid/baixe' } });
    assert.equal((await A.verificar()).pagina, A.PAGINA);
});

test('loja do Chrome ou aviso desligado: nenhuma consulta', async () => {
    const loja = ambiente({ updateUrl: 'https://clients2.google.com/service/update2/crx', resposta: { tag_name: 'v9.0.0' } });
    assert.equal(await loja.A.verificar(), null);
    assert.equal(loja.chamadas.length, 0);
    const off = ambiente({ opcoes: { avisoVersao: false }, resposta: { tag_name: 'v9.0.0' } });
    assert.equal(await off.A.verificar(), null);
    assert.equal(off.chamadas.length, 0);
});
