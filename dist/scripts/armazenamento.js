// Migração das chaves do chrome.storage.local das versões até 1.15, que usavam o
// prefixo do projeto de origem, para o prefixo lm_. É o único lugar que conhece os
// nomes antigos: o resto do código só lê e grava as chaves novas.
//
// Roda no service worker (onInstalled/onStartup) e, por garantia, antes da primeira
// leitura do banco (getDB) e das opções (lerOpcoes) nas páginas. É idempotente: a
// marca MARCA encerra as execuções seguintes com uma leitura só.
(function (raiz) {
    'use strict';

    const PREFIXO_ANTIGO = 'jcr' + '_';
    const PREFIXO_NOVO = 'lm_';
    const MARCA = 'lm_chaves_migradas';
    const OPCOES_ANTIGA = PREFIXO_ANTIGO + 'lattes_settings';
    const OPCOES = 'lattes_metrics_settings';
    // IndexedDB da pasta local do piccTools (o handle da pasta escolhida)
    const IDB_ANTIGO = PREFIXO_ANTIGO + 'picc_fs';
    const IDB_NOVO = PREFIXO_NOVO + 'picc_fs';

    // Nome novo de uma chave antiga, ou null se a chave não é das antigas.
    function novaChave(chave) {
        if (typeof chave !== 'string') return null;
        if (chave === OPCOES_ANTIGA) return OPCOES;
        if (chave.startsWith(PREFIXO_ANTIGO)) return PREFIXO_NOVO + chave.slice(PREFIXO_ANTIGO.length);
        return null;
    }

    // Puro: dado o conteúdo inteiro do storage, o que gravar e o que apagar.
    // Se a chave nova já existe, ela vence e a antiga só é apagada.
    function planoDeMigracao(tudo) {
        const gravar = {};
        const remover = [];
        Object.keys(tudo || {}).forEach(k => {
            const nova = novaChave(k);
            if (!nova) return;
            if (!(nova in tudo)) gravar[nova] = tudo[k];
            remover.push(k);
        });
        return { gravar, remover };
    }

    function _storage() {
        try { return (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null; }
        catch (e) { return null; }
    }

    let _emCurso = null;
    // Resolve com true quando migrou algo, false quando não havia o que migrar.
    // opcoes.varrer: ignora a marca e varre o storage inteiro. O service worker usa
    // ao instalar/iniciar, porque durante uma atualização o worker da versão anterior
    // ainda pode gravar uma chave antiga depois de a marca existir.
    function migrar(storage, opcoes) {
        const st = storage || _storage();
        const varrer = !!(opcoes && opcoes.varrer);
        if (!st) return Promise.resolve(false);
        if (_emCurso && !storage && !varrer) return _emCurso;
        const p = new Promise((resolve) => {
            st.get(MARCA, (m) => {
                if (m && m[MARCA] && !varrer) { resolve(false); return; }
                st.get(null, (tudo) => {
                    const plano = planoDeMigracao(tudo || {});
                    plano.gravar[MARCA] = 1;
                    // grava as novas antes de apagar as antigas: uma falha no meio
                    // deixa dados duplicados, nunca perdidos
                    st.set(plano.gravar, () => {
                        if (!plano.remover.length) { resolve(false); return; }
                        st.remove(plano.remover, () => resolve(true));
                    });
                });
            });
        });
        if (!storage && !varrer) _emCurso = p;
        return p;
    }

    raiz.LMArmazenamento = {
        MARCA, OPCOES, IDB_ANTIGO, IDB_NOVO,
        novaChave, planoDeMigracao, migrar
    };
})(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : globalThis));
