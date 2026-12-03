'use strict';
const test = require('node:test');
const assert = require('node:assert');
const A = require('./helpers/load').armazenamento();

// Nomes das versões até 1.15 montados aqui, para os testes não repetirem o prefixo antigo.
const ANT = 'jcr' + '_';

function storageFalso(inicial) {
    const store = Object.assign({}, inicial);
    return {
        store,
        get: (ks, cb) => {
            if (ks === null) { cb(Object.assign({}, store)); return; }
            const r = {}; (Array.isArray(ks) ? ks : [ks]).forEach(k => { if (k in store) r[k] = store[k]; }); cb(r);
        },
        set: (o, cb) => { Object.assign(store, o); cb && cb(); },
        remove: (k, cb) => { (Array.isArray(k) ? k : [k]).forEach(x => delete store[x]); cb && cb(); }
    };
}

test('novaChave troca o prefixo antigo e a chave de opções', () => {
    assert.strictEqual(A.novaChave(ANT + 'cv:id:0000000000000001'), 'lm_cv:id:0000000000000001');
    assert.strictEqual(A.novaChave(ANT + 'proc_blob:123'), 'lm_proc_blob:123');
    assert.strictEqual(A.novaChave(ANT + 'lattes_settings'), 'lattes_metrics_settings');
    assert.strictEqual(A.novaChave('lm_cv:id:1'), null);
    assert.strictEqual(A.novaChave('lattes_metrics_settings'), null);
});

test('a migração move tudo, apaga as antigas e marca que já rodou', async () => {
    const st = storageFalso({
        [ANT + 'cv:id:1']: { name: 'A' },
        [ANT + 'private_settings']: { isUnlocked: true },
        [ANT + 'lattes_settings']: { highJcr: 7 },
        outra: 1
    });
    assert.strictEqual(await A.migrar(st), true);
    assert.deepStrictEqual(st.store['lm_cv:id:1'], { name: 'A' });
    assert.deepStrictEqual(st.store.lm_private_settings, { isUnlocked: true });
    assert.deepStrictEqual(st.store.lattes_metrics_settings, { highJcr: 7 });
    assert.strictEqual(st.store.outra, 1);
    assert.ok(!Object.keys(st.store).some(k => k.startsWith(ANT)));
    assert.strictEqual(st.store[A.MARCA], 1);
    // segunda vez: nada a fazer, mesmo que uma chave antiga reapareça
    st.store[ANT + 'cv:id:2'] = {};
    assert.strictEqual(await A.migrar(st), false);
});

test('a chave nova vence quando as duas existem', async () => {
    const st = storageFalso({ [ANT + 'cv:id:1']: { v: 'antigo' }, 'lm_cv:id:1': { v: 'novo' } });
    await A.migrar(st);
    assert.deepStrictEqual(st.store['lm_cv:id:1'], { v: 'novo' });
    assert.ok(!((ANT + 'cv:id:1') in st.store));
});

test('varrer ignora a marca e limpa chave antiga regravada depois dela', async () => {
    const st = storageFalso({ [A.MARCA]: 1, [ANT + 'private_settings']: { isUnlocked: true }, lm_private_settings: { isUnlocked: false } });
    assert.strictEqual(await A.migrar(st), false);
    assert.ok((ANT + 'private_settings') in st.store);
    assert.strictEqual(await A.migrar(st, { varrer: true }), true);
    assert.ok(!((ANT + 'private_settings') in st.store));
    assert.deepStrictEqual(st.store.lm_private_settings, { isUnlocked: false });
});
