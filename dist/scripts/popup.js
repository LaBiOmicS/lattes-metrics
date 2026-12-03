document.addEventListener('DOMContentLoaded', async () => {
    const btnPropostas = document.getElementById('btn-open-propostas');
    const btnCvs = document.getElementById('btn-open-cvs');

    const checkCaMemberAuth = () => {
        return new Promise((resolve) => {
            if (typeof chrome === 'undefined' || !chrome.storage?.local) { resolve(false); return; }
            chrome.storage.local.get(['lm_ca_member_auth'], (result) => {
                if (chrome.runtime?.lastError || !result || !result['lm_ca_member_auth']) {
                    resolve(false);
                    return;
                }
                const auth = result['lm_ca_member_auth'];
                if (auth && auth.isCaMember === true && auth.validUntil && Date.now() < auth.validUntil) {
                    resolve(true);
                } else {
                    resolve(false);
                }
            });
        });
    };

    const isCaValid = await checkCaMemberAuth();

    if (btnPropostas) {
        if (isCaValid) {
            btnPropostas.style.display = 'flex';
        } else {
            btnPropostas.style.display = 'none';
        }
    }

    if (btnPropostas) {
        btnPropostas.addEventListener('click', () => {
            if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
                chrome.tabs.create({ url: chrome.runtime.getURL('db.html?view=propostas') });
            }
        });
    }

    // --- Versão e aviso de versão nova (só na instalação manual; atualizacao.js) ---
    const A = window.LMAtualizacao;
    const $ = (id) => document.getElementById(id);
    const CHAVE_OPCOES = 'lattes_metrics_settings';
    const dataBR = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const lerOpcoes = () => new Promise(r => chrome.storage.local.get([CHAVE_OPCOES], o => r((o && o[CHAVE_OPCOES]) || {})));
    let avisoLigado = true;

    const mostrarVersao = (info, verificando) => {
        const v = A.versaoAtual();
        if (A.instaladaPelaLoja()) {
            $('versao').textContent = `Versão ${v}, atualizada automaticamente pela Chrome Web Store.`;
            return;
        }
        $('update-opt').hidden = false;
        $('update-now').hidden = !avisoLigado;
        $('update').hidden = !(info && info.nova);
        if (info && info.nova) {
            $('update-msg').textContent = `Versão ${info.ultima} disponível (você tem a ${info.atual})`;
            $('update-zip').href = info.zip;
            $('update-page').href = info.pagina;
        }
        let t = `Versão ${v}`;
        if (verificando) t += ' · verificando…';
        else if (!avisoLigado) t += ' (instalação manual).';
        else if (!info || !info.consultadoEm || info.nova) t += '.';
        else if (info.erro && !info.ultima) t += ' · não foi possível verificar agora.';
        else t += ` · em dia (verificado em ${dataBR(info.consultadoEm)}).`;
        $('versao').textContent = t;
    };
    const pedirVersao = (forcar) => {
        mostrarVersao(null, true);
        try {
            chrome.runtime.sendMessage({ action: 'versao_nova', forcar: !!forcar }, (info) => {
                void chrome.runtime.lastError;
                mostrarVersao(info || null, false);
            });
        } catch (e) { mostrarVersao(null, false); }
    };

    if (A) {
        avisoLigado = (await lerOpcoes()).avisoVersao !== false;
        $('avisoVersao').checked = avisoLigado;
        $('update-now').addEventListener('click', () => pedirVersao(true));
        $('update-reload').addEventListener('click', () => chrome.runtime.reload());
        $('avisoVersao').addEventListener('change', async (e) => {
            avisoLigado = e.target.checked;
            // grava mesclando, como LMReportUtils.salvarOpcoes
            const o = await lerOpcoes();
            chrome.storage.local.set({ [CHAVE_OPCOES]: Object.assign(o, { avisoVersao: avisoLigado }) });
            if (avisoLigado) pedirVersao(false); else mostrarVersao(null, false);
        });
        if (A.instaladaPelaLoja() || !avisoLigado) mostrarVersao(null, false); else pedirVersao(false);
    }

    if (btnCvs) {
        btnCvs.addEventListener('click', () => {
            if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
                chrome.tabs.create({ url: chrome.runtime.getURL('db.html?view=cvs') });
            }
        });
    }
});
