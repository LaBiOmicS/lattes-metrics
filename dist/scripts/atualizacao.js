// Aviso de versão nova (só na instalação manual).
//
// Quem instala pela Chrome Web Store recebe as atualizações do próprio Chrome: o manifesto
// ganha um "update_url" e aqui nada acontece. Na instalação manual (pasta ou .zip da página
// de versões) não há atualização automática, então, no máximo uma vez por dia, o service
// worker pergunta à API do GitHub qual é a última versão publicada. A consulta não leva dados
// do usuário nem de currículos (sem cookies); o GitHub vê só o IP. Vem ligado e é desligado
// pela opção avisoVersao (lattes_metrics_settings), no popup.
//
// Usado pelo background.js (importScripts: faz a consulta e a marca no ícone), pelo popup e
// pelo content.js (que só lê o resultado guardado e desenha o aviso no painel).
(function (raiz) {
    'use strict';

    const REPO = 'LaBiOmicS/lattes-metrics';
    const API = `https://api.github.com/repos/${REPO}/releases/latest`;
    const PAGINA = `https://github.com/${REPO}/releases/latest`;
    const ZIP = `https://github.com/${REPO}/releases/latest/download/lattes-metrics.zip`;
    const CHAVE = 'lm_atualizacao';                // chrome.storage.local
    const CHAVE_OPCOES = 'lattes_metrics_settings'; // = LMReportUtils.OPCOES_CHAVE
    const INTERVALO = 24 * 60 * 60 * 1000;          // uma consulta por dia
    const NOVA_TENTATIVA = 6 * 60 * 60 * 1000;      // depois de uma falha

    const manifesto = () => { try { return chrome.runtime.getManifest() || {}; } catch (e) { return {}; } };
    const versaoAtual = () => manifesto().version || '0.0.0';
    const instaladaPelaLoja = () => !!manifesto().update_url;

    // "v1.17.0" > "1.9.9"; partes ausentes valem 0; sufixos (-beta) são ignorados.
    function partes(v) {
        return String(v || '').trim().replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
    }
    function comparar(a, b) {
        const x = partes(a), y = partes(b);
        for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
        return 0;
    }

    const ler = (chave) => new Promise(r => {
        try { chrome.storage.local.get([chave], o => r((o && o[chave]) || null)); } catch (e) { r(null); }
    });
    const gravar = (chave, v) => new Promise(r => {
        try { chrome.storage.local.set({ [chave]: v }, () => r()); } catch (e) { r(); }
    });
    const ligado = async () => ((await ler(CHAVE_OPCOES)) || {}).avisoVersao !== false;

    // O que as interfaces usam; null quando não se aplica (loja ou aviso desligado).
    function descrever(c) {
        if (!c) return null;
        const ultima = c.ultima || null;
        return {
            atual: versaoAtual(), ultima, consultadoEm: c.consultadoEm || 0, erro: !!c.erro,
            nova: !!ultima && comparar(ultima, versaoAtual()) > 0,
            pagina: c.pagina || PAGINA, zip: ZIP
        };
    }

    /** Consulta o GitHub (no service worker). forcar ignora o intervalo de um dia. */
    async function verificar({ forcar = false } = {}) {
        if (instaladaPelaLoja() || !(await ligado())) return null;
        const c = await ler(CHAVE);
        const espera = c && c.erro ? NOVA_TENTATIVA : INTERVALO;
        if (!forcar && c && Date.now() - (c.consultadoEm || 0) < espera) return descrever(c);
        try {
            const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', credentials: 'omit' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json();
            if (!j || !j.tag_name) throw new Error('resposta sem tag_name');
            const novo = {
                consultadoEm: Date.now(),
                ultima: String(j.tag_name).replace(/^v/i, ''),
                pagina: /^https:\/\/github\.com\//.test(j.html_url || '') ? j.html_url : PAGINA
            };
            await gravar(CHAVE, novo);
            return descrever(novo);
        } catch (e) {
            // Sem rede ou limite da API: guarda a falha, mantendo a última versão conhecida.
            const novo = Object.assign({}, c || {}, { consultadoEm: Date.now(), erro: String((e && e.message) || e) });
            await gravar(CHAVE, novo);
            return descrever(novo);
        }
    }

    /** Último resultado guardado, sem rede (content script). */
    async function guardado() {
        if (instaladaPelaLoja() || !(await ligado())) return null;
        return descrever(await ler(CHAVE));
    }

    raiz.LMAtualizacao = {
        REPO, PAGINA, ZIP, CHAVE, INTERVALO,
        partes, comparar, versaoAtual, instaladaPelaLoja, verificar, guardado, descrever
    };
})(typeof window !== 'undefined' ? window : globalThis);
