// Métricas de periódicos: o service worker guarda a base inteira (data/periodicos.js,
// ~5 MB) e as páginas do CNPq pedem só os periódicos que mostram
// (LMBibliometrics.precarregar). importScripts só é permitido aqui, na avaliação
// inicial; o arquivo de dados em si é lido sob demanda, na primeira consulta.
importScripts('armazenamento.js', 'bibliometrics.js', 'atualizacao.js', 'fontes_externas.js');

function extractMetrics() {
    const pageUrl = window.location.href;
    const pageTitle = document.title;
    console.log(`[RID Extraction Script] Injected and started on: ${pageUrl} (${pageTitle})`);
    
    return new Promise((resolve) => {
        try {
            let attempts = 0;
            const interval = setInterval(() => {
                try {
                    attempts++;
                    
                    const blocks = document.querySelectorAll('.wat-author-metric-inline-block');
                    if (blocks.length > 0) {
                        const stats = {
                            hIndex: null,
                            publications: null,
                            wosPublications: null,
                            sumOfTimesCited: null,
                            sumOfTimesCitedWithoutSelf: null,
                            beamplotPercentile: null
                        };

                        blocks.forEach(block => {
                            const valueEl = block.querySelector('.wat-author-metric');
                            const descEl = block.querySelector('.wat-author-metric-descriptor');
                            const subDescEl = block.querySelector('.wat-author-metric-sub-descriptor');

                            if (valueEl && descEl) {
                                const valText = valueEl.textContent.trim().replace(/,/g, '');
                                const val = parseInt(valText, 10);
                                const desc = descEl.textContent.trim();
                                const subDesc = subDescEl ? subDescEl.textContent.trim() : '';

                                if (/^H-Index$/i.test(desc)) {
                                    stats.hIndex = isNaN(val) ? 0 : val;
                                } else if (/^Publications$/i.test(desc)) {
                                    stats.publications = isNaN(val) ? 0 : val;
                                } else if (/^Sum of Times Cited$/i.test(desc)) {
                                    if (/without self-citations/i.test(subDesc)) {
                                        stats.sumOfTimesCitedWithoutSelf = isNaN(val) ? 0 : val;
                                    } else if (!subDesc) {
                                        stats.sumOfTimesCited = isNaN(val) ? 0 : val;
                                    }
                                }
                            }
                        });

                        const summaryItems = document.querySelectorAll('.summary-item');
                        summaryItems.forEach(item => {
                            const labelEl = item.querySelector('.summary-label');
                            const countEl = item.querySelector('.summary-count');
                            if (labelEl && countEl) {
                                const labelText = labelEl.textContent.trim();
                                if (/^Publications indexed in Web of Science$/i.test(labelText)) {
                                    const valText = countEl.textContent.trim().replace(/,/g, '');
                                    const val = parseInt(valText, 10);
                                    stats.wosPublications = isNaN(val) ? 0 : val;
                                }
                            }
                        });

                        const beamplotImgs = document.querySelectorAll('image[aria-label*="annualCitationDot"]');
                        console.log(`[RID Extraction Script] Found ${beamplotImgs.length} beamplot images with 'annualCitationDot'.`);
                        
                        if (beamplotImgs.length > 0) {
                            const beamplotImg = beamplotImgs[beamplotImgs.length - 1];
                            const ariaLabel = beamplotImg.getAttribute('aria-label');
                            console.log(`[RID Extraction Script] Last beamplot image aria-label:`, ariaLabel);
                            
                            const bpMatch = ariaLabel ? ariaLabel.match(/x,\s*([\d.]+)/i) : null;
                            if (bpMatch) {
                                stats.beamplotPercentile = parseFloat(bpMatch[1]);
                                console.log(`[RID Extraction Script] Extracted percentile:`, stats.beamplotPercentile);
                            } else {
                                console.log(`[RID Extraction Script] Failed to parse percentile from aria-label.`);
                            }
                        } else {
                            const allImages = document.querySelectorAll('image');
                            console.log(`[RID Extraction Script] Total <image> elements on page: ${allImages.length}`);
                            if (allImages.length > 0) {
                                const labels = Array.from(allImages).slice(-5).map(img => img.getAttribute('aria-label'));
                                console.log(`[RID Extraction Script] Last 5 <image> aria-labels:`, labels);
                            }
                            
                            // Let's also check for specific elements that Highcharts or similar libraries might use
                            const genericElements = document.querySelectorAll('[aria-label*="citation"]');
                            console.log(`[RID Extraction Script] Total elements with 'citation' in aria-label: ${genericElements.length}`);
                            if (genericElements.length > 0) {
                                const gLabels = Array.from(genericElements).slice(-5).map(el => el.getAttribute('aria-label'));
                                console.log(`[RID Extraction Script] Last 5 'citation' aria-labels:`, gLabels);
                            }
                        }
                        
                        // Wait for critical stats, wosPublications, and the beamplot percentile.
                        // Highcharts may take a few seconds to render the beamplot image elements.
                        // We allow up to 30 attempts (15 seconds) before giving up and using whatever we have.
                        const hasCriticalStats = stats.sumOfTimesCited !== null;
                        const hasWosPubs = stats.wosPublications !== null;
                        const hasBeamplot = stats.beamplotPercentile !== null;
                        
                        // Check if beamplot is locked behind premium access (user logged out or lacks subscription)
                        const premiumOverlay = document.querySelector('.overlay-message');
                        const isPremiumLocked = premiumOverlay && premiumOverlay.textContent.includes('premium feature');
                        if (isPremiumLocked) {
                            console.log(`[RID Extraction Script] Premium feature overlay detected. Beamplot will not load.`);
                        }

                        // If beamplot or wosPublications don't show up within 15 attempts (7.5s), we stop waiting.
                        const isReady = hasCriticalStats && 
                                        (hasWosPubs || attempts > 15) && 
                                        (hasBeamplot || isPremiumLocked || attempts > 15);
                                        
                        // Absolute max 20 attempts (10s) once critical stats are found, to avoid hanging if logged out.
                        if (isReady || attempts > 20) {
                            console.log(`[RID Extraction Script] Finalizing with stats:`, stats);
                            clearInterval(interval);
                            resolve({ success: true, stats, url: pageUrl });
                        }
                    } else if (attempts > 50) { // 25 seconds timeout
                        console.warn(`[RID Extraction Script] Timeout on ${pageUrl}. Title: ${pageTitle}`);
                        clearInterval(interval);
                        resolve({ 
                            success: false, 
                            error: "Timeout waiting for metrics to render.",
                            url: pageUrl,
                            title: pageTitle,
                            bodySnippet: document.body.innerText.substring(0, 500)
                        });
                    }
                } catch (e) {
                    console.warn(`[RID Extraction Script] Error during interval:`, e);
                    clearInterval(interval);
                    resolve({ success: false, error: e.message, url: pageUrl });
                }
            }, 500);
        } catch (e) {
            console.warn(`[RID Extraction Script] Fatal error:`, e);
            resolve({ success: false, error: e.message, url: pageUrl });
        }
    });
}

// Ferramentas de Banco de Dados (DB) devem vir habilitadas por padrão. Instalações antigas
// podem ter 'isUnlocked: false' persistido no storage; forçamos a reativação uma única vez
// nesta atualização (chave de migração dedicada evita reforçar caso o usuário desative de novo).
const DB_FORCE_ENABLE_MIGRATION_KEY = 'lm_db_force_enable_1_5_10';

chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason !== 'update' && details.reason !== 'install') return;

    // depois da migração das chaves, para achar a marca já com o nome novo
    LMArmazenamento.migrar(null, { varrer: true }).then(() => chrome.storage.local.get(['lm_private_settings', DB_FORCE_ENABLE_MIGRATION_KEY], (result) => {
        if (result[DB_FORCE_ENABLE_MIGRATION_KEY]) return;

        const settings = result.lm_private_settings || {};
        settings.isUnlocked = true;

        chrome.storage.local.set({
            lm_private_settings: settings,
            [DB_FORCE_ENABLE_MIGRATION_KEY]: true
        });
    }));
});

 chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'download_file' && request.url && request.filename) {
        if (!chrome.downloads) { sendResponse({ success: false, error: 'permissão "downloads" indisponível' }); return; }
        chrome.downloads.download({
            url: request.url,
            filename: request.filename,
            conflictAction: 'overwrite',
            saveAs: false
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.warn('[piccTools Background] Erro ao baixar arquivo:', request.filename, chrome.runtime.lastError.message);
                sendResponse({ success: false, error: chrome.runtime.lastError.message });
            } else {
                sendResponse({ success: true, downloadId });
            }
        });
        return true;
    }

    if (request.action === 'download_data' && request.data && request.filename) {
        if (!chrome.downloads) { sendResponse({ success: false, error: 'permissão "downloads" indisponível' }); return; }
        // tipo opcional (XML/JSON do Lattes completo); o padrão é a cópia HTML do CV
        const tipo = ['application/xml', 'application/json'].includes(request.mime) ? request.mime : 'text/html';
        const dataUrl = 'data:' + tipo + ';charset=utf-8,' + encodeURIComponent(request.data);
        chrome.downloads.download({
            url: dataUrl,
            filename: request.filename,
            conflictAction: 'overwrite',
            saveAs: false
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.warn('[piccTools Background] Erro ao salvar dados:', request.filename, chrome.runtime.lastError.message);
                sendResponse({ success: false, error: chrome.runtime.lastError.message });
            } else {
                sendResponse({ success: true, downloadId });
            }
        });
        return true;
    }

    // Abre a pagina do banco de dados da extensao (db.html).
    // Content scripts nao podem chamar chrome.tabs.create diretamente; alem disso,
    // abrir via window.open('') criaria a aba na origem do CNPq, que tem zoom e
    // contexto proprios. Centralizar aqui garante origem unica para todas as aberturas.
    if (request.action === 'open_db_page') {
        const view = request.view === 'cvs' ? 'cvs' : 'propostas';
        chrome.tabs.create({ url: chrome.runtime.getURL(`db.html?view=${view}`) }, () => {
            if (chrome.runtime.lastError) {
                console.warn('[Lattes Metrics] Erro ao abrir db.html:', chrome.runtime.lastError.message);
                sendResponse({ success: false, error: chrome.runtime.lastError.message });
            } else {
                sendResponse({ success: true });
            }
        });
        return true;
    }

    if (request.action === 'fetch_url' && request.url) {
        fetch(request.url)
            .then(async res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const buffer = await res.arrayBuffer();
                
                // Determine charset from header or default to iso-8859-1 for CNPq pages
                const contentType = res.headers.get('content-type') || '';
                let charset = 'iso-8859-1';
                const match = contentType.match(/charset=([^\s;]+)/i);
                if (match) {
                    const c = match[1].toLowerCase();
                    if (c.includes('utf-8')) charset = 'utf-8';
                    else if (c.includes('iso') || c.includes('latin') || c.includes('windows')) charset = 'iso-8859-1';
                }

                // Peek at HTML meta tag if header was generic
                if (charset === 'iso-8859-1') {
                    const peekText = new TextDecoder('iso-8859-1').decode(buffer.slice(0, 1024));
                    if (/meta[^>]+charset=["']?utf-8/i.test(peekText)) {
                        charset = 'utf-8';
                    }
                }

                const decoder = new TextDecoder(charset);
                return decoder.decode(buffer);
            })
            .then(text => sendResponse({ success: true, text }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'fetch_arraybuffer' && request.url) {
        console.log(`[Lattes Metrics · serviço] Baixando binário/PDF via background: ${request.url}`);
        fetch(request.url)
            .then(async res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const buffer = await res.arrayBuffer();
                const bytes = new Uint8Array(buffer);
                let binary = '';
                const len = bytes.length;
                for (let i = 0; i < len; i++) {
                    binary += String.fromCharCode(bytes[i]);
                }
                const base64 = btoa(binary);
                console.log(`[Lattes Metrics · serviço] Binário baixado com sucesso (${len} bytes)`);
                // o mime é necessário para montar data: URIs corretos ao embutir imagens
                sendResponse({ success: true, base64: base64, mime: res.headers.get('content-type') || '' });
            })
            .catch(err => {
                console.error(`[Lattes Metrics · serviço] Erro ao baixar binário: ${request.url}`, err);
                sendResponse({ success: false, error: err.message });
            });
        return true;
    }

    if (request.action === 'fetch_rid_stats' && request.url) {
        console.log(`[RID Extraction Service Worker] Request started for URL: ${request.url}`);
        
        let tabId = null;
        let extractionStarted = false;
        let cleanupDone = false;

        const cleanup = (targetTabId, listener) => {
            if (cleanupDone) return;
            cleanupDone = true;
            if (listener) chrome.tabs.onUpdated.removeListener(listener);
            if (targetTabId) chrome.tabs.remove(targetTabId).catch(() => {});
        };

        const processTab = (targetTabId, url, listener) => {
            if (extractionStarted) return;
            
            if (url.includes('webofscience.com') || url.includes('researcherid.com')) {
                console.log(`[RID Extraction Service Worker] Target reached: ${url}. Injecting script...`);
                extractionStarted = true;
                
                setTimeout(() => {
                    chrome.scripting.executeScript({
                        target: { tabId: targetTabId },
                        func: extractMetrics
                    }, (results) => {
                        if (chrome.runtime.lastError || !results || !results[0]) {
                            const err = chrome.runtime.lastError?.message || "Execution failed";
                            console.warn("[RID Extraction Service Worker] Error:", err);
                            sendResponse({ success: false, error: err });
                        } else {
                            console.log(`[RID Extraction Service Worker] Success:`, results[0].result);
                            sendResponse(results[0].result);
                        }
                        cleanup(targetTabId, listener);
                    });
                }, 1500); // Increased buffer to 1.5s
            }
        };

        let listener = (updatedTabId, changeInfo, updatedTab) => {
            if (updatedTabId === tabId && changeInfo.status === 'complete') {
                processTab(tabId, updatedTab.url, listener);
            }
        };

        chrome.tabs.onUpdated.addListener(listener);

        chrome.tabs.create({ url: request.url, active: false }, (tab) => {
            tabId = tab.id;
            
            // Safety timeout
            setTimeout(() => {
                if (!extractionStarted) {
                    console.warn("[RID Extraction Service Worker] Tab load timeout (30s).");
                    sendResponse({ success: false, error: "Tab load timeout (30s)." });
                    cleanup(tabId, listener);
                }
            }, 30000);
        });

        return true; 
    }

    if (request.action === 'open_folder') {
        const folder = request.folder || '';
        if (!chrome.downloads) { sendResponse({ success: false }); return; }

        const abrirPastaPadrao = () => {
            if (chrome.downloads.showDefaultFolder) {
                chrome.downloads.showDefaultFolder();
                sendResponse({ success: true, fallback: true });
            } else {
                sendResponse({ success: false });
            }
        };

        if (!folder) { abrirPastaPadrao(); return true; }

        // chrome.downloads.show() abre o gerenciador de arquivos JA na pasta do arquivo,
        // entao basta achar um download que esteja dentro da pasta da proposta.
        // No Windows o item.filename e um caminho absoluto com barras INVERTIDAS; a busca
        // anterior comparava com a string de barras normais, nunca casava e caia na raiz
        // de Downloads. Normalizamos os separadores dos dois lados antes de comparar.
        const normalizar = (v) => String(v || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
        const alvo = normalizar(folder) + '/';

        chrome.downloads.search({ limit: 0, orderBy: ['-startTime'] }, (items) => {
            const encontrado = (items || []).find(i =>
                i && i.exists !== false && i.filename && normalizar(i.filename).includes(alvo));
            if (encontrado && chrome.downloads.show) {
                chrome.downloads.show(encontrado.id);
                sendResponse({ success: true });
            } else {
                console.warn('[piccTools Background] Nenhum arquivo encontrado em', folder, '- abrindo a pasta de Downloads.');
                abrirPastaPadrao();
            }
        });
        return true;
    }
});

// ---------------------------------------------------------------------------
// Base de periódicos sob demanda. Lida uma vez por vida do service worker; uma
// falha libera a próxima tentativa.
// ---------------------------------------------------------------------------
let basePeriodicos = null;
function carregarBasePeriodicos() {
    if (!basePeriodicos) {
        basePeriodicos = fetch(chrome.runtime.getURL('data/periodicos.js'))
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
            .then(t => { self.LMPeriodicosDados = LMBibliometrics.lerArquivoDados(t); })
            .catch(e => { basePeriodicos = null; throw e; });
    }
    return basePeriodicos;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || request.action !== 'periodicos_consultar') return false;
    carregarBasePeriodicos()
        .then(() => sendResponse(Object.assign({ ok: true }, LMBibliometrics.extrair(request.issns, request.titulos))))
        .catch(e => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
});

// ---------------------------------------------------------------------------
// Índice H em fontes abertas (opt-in do usuário na ⚙: consultaOnline). Recebe os
// DOIs do CV (e o ORCID, se houver) e devolve as citações por DOI no OpenAlex e
// no Crossref, mais o perfil OpenAlex do ORCID. Só dados públicos saem daqui;
// nenhum dado do usuário (nome, e-mail) é enviado. A conta do H fica na página
// (LMReportUtils.montarHAbertos). Uma fonte que falhar volta null, sem derrubar
// as outras.
// ---------------------------------------------------------------------------
async function hFontesAbertas(req) {
    const normalizar = (d) => String(d || '').trim().toLowerCase()
        .replace(/^https?:\/\/(dx\.)?doi\.org\//, '').replace(/^doi:\s*/, '');
    // vírgula e barra vertical são separadores nos filtros das duas APIs
    const dois = [...new Set((req.dois || []).map(normalizar))]
        .filter(d => /^10\.\d{4,9}\/\S+$/.test(d) && !/[|,]/.test(d)).slice(0, 3000);
    const chave = req.chave ? '&api_key=' + encodeURIComponent(req.chave) : '';
    const erros = [];
    const lotes = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
    const pegar = async (url) => {
        const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) throw new Error(`${new URL(url).host}: HTTP ${r.status}`);
        return r.json();
    };

    let openalex = {};
    try {
        for (const lote of lotes(dois, 50)) {
            const j = await pegar('https://api.openalex.org/works?filter=doi:' + lote.map(encodeURIComponent).join('|')
                + '&select=doi,cited_by_count&per-page=50' + chave);
            (j.results || []).forEach(w => { const d = normalizar(w.doi); if (d) openalex[d] = w.cited_by_count || 0; });
        }
    } catch (e) { openalex = null; erros.push(String(e.message || e)); }

    let crossref = {};
    try {
        for (const lote of lotes(dois, 50)) {
            const j = await pegar('https://api.crossref.org/works?filter=' + lote.map(d => 'doi:' + encodeURIComponent(d)).join(',')
                + '&select=DOI,is-referenced-by-count&rows=50');
            ((j.message && j.message.items) || []).forEach(w => { const d = normalizar(w.DOI); if (d) crossref[d] = w['is-referenced-by-count'] || 0; });
        }
    } catch (e) { crossref = null; erros.push(String(e.message || e)); }

    let autor = null;
    const orcid = String(req.orcid || '').match(/\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i);
    if (orcid) {
        try {
            const a = await pegar(`https://api.openalex.org/authors/orcid:${orcid[0]}?select=id,display_name,cited_by_count,works_count,summary_stats` + chave);
            const st = a.summary_stats || {};
            autor = { id: a.id || '', nome: a.display_name || '', h: st.h_index != null ? st.h_index : null,
                      i10: st.i10_index != null ? st.i10_index : null, citacoes: a.cited_by_count || 0, trabalhos: a.works_count || 0 };
        } catch (e) { if (!/HTTP 404/.test(String(e.message))) erros.push(String(e.message || e)); }
    }
    return { ok: true, openalex, crossref, autor, erros };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || request.action !== 'h_fontes_abertas') return false;
    hFontesAbertas(request)
        .then(sendResponse)
        .catch(e => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
});

// ---------------------------------------------------------------------------
// ODS dos artigos (opção ods, LIGADA por padrão — decisão do usuário). Recebe só os
// DOIs do CV e devolve os Objetivos de Desenvolvimento Sustentável que o OpenAlex
// sugere para cada um: { doi: [{n, score}] }. Nada além dos DOIs sai daqui.
// ---------------------------------------------------------------------------
async function odsPorDoi(req) {
    const dois = [...new Set((req.dois || []).map(d => LMFontesExternas.normalizarDoi(d)))]
        .filter(d => d && !/[|,]/.test(d)).slice(0, 3000);
    const chave = req.chave ? '&api_key=' + encodeURIComponent(req.chave) : '';
    const ods = {};
    for (let i = 0; i < dois.length; i += 50) {
        const url = 'https://api.openalex.org/works?filter=doi:' + dois.slice(i, i + 50).map(encodeURIComponent).join('|')
            + '&select=doi,sustainable_development_goals&per-page=50' + chave;
        const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) throw new Error(`api.openalex.org: HTTP ${r.status}`);
        const j = await r.json();
        (j.results || []).forEach(w => {
            const d = LMFontesExternas.normalizarDoi(w.doi);
            const o = LMFontesExternas.odsDoOpenAlex(w.sustainable_development_goals);
            if (d && o.length) ods[d] = o;
        });
    }
    return { ok: true, ods };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || request.action !== 'ods_por_doi') return false;
    odsPorDoi(request)
        .then(sendResponse)
        .catch(e => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
});

// ---------------------------------------------------------------------------
// Obras fora do Lattes (opt-in do usuário na ⚙: foraDoLattes). Recebe só o ORCID do
// CV e devolve as obras ligadas a ele no DataCite (repositórios abertos: dados,
// software, pôsteres, preprints) e no OpenAlex, já normalizadas por
// LMFontesExternas. A comparação com o currículo é feita na página. Uma fonte que
// falhar volta null.
// ---------------------------------------------------------------------------
async function obrasForaDoLattes(req) {
    const m = String(req.orcid || '').match(/\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i);
    if (!m) return { ok: false, error: 'CV sem ORCID' };
    const orcid = m[0].toUpperCase();
    const chave = req.chave ? '&api_key=' + encodeURIComponent(req.chave) : '';
    const erros = [];
    const pegar = async (url, aceita) => {
        const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: aceita ? { Accept: aceita } : {} });
        if (!r.ok) throw new Error(`${new URL(url).host}: HTTP ${r.status}`);
        return r.json();
    };

    let datacite = [];
    try {
        let url = 'https://api.datacite.org/dois?query=' + encodeURIComponent(`creators.nameIdentifiers.nameIdentifier:"https://orcid.org/${orcid}"`)
            + '&page%5Bsize%5D=500';
        const registros = [];
        for (let p = 0; url && p < 5; p++) {
            const j = await pegar(url, 'application/vnd.api+json');
            registros.push(...(j.data || []));
            url = (j.links && j.links.next && /^https:\/\/api\.datacite\.org\//.test(j.links.next)) ? j.links.next : '';
        }
        datacite = LMFontesExternas.obrasDoDataCite(registros);
    } catch (e) { datacite = null; erros.push(String(e.message || e)); }

    let openalex = [];
    try {
        const resultados = [];
        let cursor = '*';
        for (let p = 0; cursor && p < 10; p++) {
            const j = await pegar('https://api.openalex.org/works?filter=author.orcid:' + orcid
                + '&select=id,doi,title,publication_year,type,primary_location&per-page=200&cursor=' + encodeURIComponent(cursor) + chave);
            resultados.push(...(j.results || []));
            cursor = j.meta && j.meta.next_cursor;
        }
        openalex = LMFontesExternas.obrasDoOpenAlex(resultados);
    } catch (e) { openalex = null; erros.push(String(e.message || e)); }

    return { ok: true, orcid, datacite, openalex, erros };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || request.action !== 'obras_fora_do_lattes') return false;
    obrasForaDoLattes(request)
        .then(sendResponse)
        .catch(e => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
});

// ---------------------------------------------------------------------------
// Lembrete de atualização do Lattes: "!" no ícone da extensão quando o currículo
// marcado como do pesquisador passou do prazo escolhido no ⚙. Mesma regra de
// LMReportUtils.situacaoDoLembrete (report_utils.js não é carregado aqui).
// Sem alarmes nem notificações: recalcula ao abrir o navegador, ao instalar e
// quando o painel/⚙ avisam (ação lembrete_badge).
// ---------------------------------------------------------------------------
// Configurações: mesma chave de LMReportUtils.OPCOES_CHAVE. As chaves das versões
// até 1.15 são migradas por LMArmazenamento (armazenamento.js), ao abrir o navegador
// e ao instalar/atualizar (este no listener de onInstalled acima).
const CHAVE_OPCOES = 'lattes_metrics_settings';
chrome.runtime.onStartup.addListener(() => { LMArmazenamento.migrar(null, { varrer: true }); });

// Marca do ícone: o lembrete vencido ("!", laranja) tem prioridade sobre a versão nova
// ("1", vermelho, só na instalação manual; ver atualizacao.js); o título cita os dois.
function atualizarBadgeDoLembrete() {
    LMArmazenamento.migrar().then(() => chrome.storage.local.get([CHAVE_OPCOES], async (r) => {
        if (chrome.runtime.lastError || !chrome.action) return;
        const versao = await LMAtualizacao.guardado().catch(() => null);
        const l = ((r && r[CHAVE_OPCOES]) || {}).lembrete || {};
        const meses = [3, 6, 12, 24].includes(parseInt(l.meses, 10)) ? parseInt(l.meses, 10) : 0;
        let vencido = false, desde = 0;
        if (meses && /^\d{16}$/.test(l.id || '') && /^\d{4}-\d{2}-\d{2}$/.test(l.ultimaAtualizacao || '')) {
            const [a, m, d] = l.ultimaAtualizacao.split('-').map(Number);
            const hoje = new Date();
            desde = (hoje.getFullYear() - a) * 12 + (hoje.getMonth() + 1 - m) - (hoje.getDate() < d ? 1 : 0);
            const hojeIso = hoje.toISOString().slice(0, 10);
            vencido = desde >= meses && !(l.adiadoAte && l.adiadoAte > hojeIso);
        }
        const nova = !!(versao && versao.nova);
        chrome.action.setBadgeText({ text: vencido ? '!' : nova ? '1' : '' });
        if (vencido || nova) chrome.action.setBadgeBackgroundColor({ color: vencido ? '#B26A00' : '#D93025' });
        const titulos = [];
        if (vencido) titulos.push(`Seu Lattes está há ${desde} meses sem atualização`);
        if (nova) titulos.push(`versão ${versao.ultima} disponível (você tem a ${versao.atual})`);
        chrome.action.setTitle({ title: titulos.length ? `Lattes Metrics — ${titulos.join(' · ')}` : 'Lattes Metrics' });
    }));
}
chrome.runtime.onStartup.addListener(atualizarBadgeDoLembrete);
chrome.runtime.onInstalled.addListener(atualizarBadgeDoLembrete);
chrome.runtime.onMessage.addListener((request) => {
    if (request && request.action === 'lembrete_badge') atualizarBadgeDoLembrete();
});

// ---------------------------------------------------------------------------
// Aviso de versão nova (atualizacao.js): consulta ao abrir o navegador e ao instalar
// (no máximo uma vez por dia), e quando o painel ou o popup pedem (ação versao_nova,
// com forcar no "Verificar agora" do popup). Responde com o resultado.
// ---------------------------------------------------------------------------
function verificarVersao(forcar) {
    return LMAtualizacao.verificar({ forcar: !!forcar }).catch(() => null)
        .then((info) => { atualizarBadgeDoLembrete(); return info; });
}
chrome.runtime.onStartup.addListener(() => { verificarVersao(false); });
chrome.runtime.onInstalled.addListener(() => { verificarVersao(false); });
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || request.action !== 'versao_nova') return false;
    verificarVersao(request.forcar).then(sendResponse, () => sendResponse(null));
    return true;
});
// Ligar/desligar o aviso no popup refaz a consulta (ou limpa a marca).
chrome.storage.onChanged.addListener((mud, area) => {
    if (area !== 'local' || !mud[CHAVE_OPCOES]) return;
    const antes = (mud[CHAVE_OPCOES].oldValue || {}).avisoVersao, depois = (mud[CHAVE_OPCOES].newValue || {}).avisoVersao;
    if (antes !== depois) verificarVersao(false);
});
