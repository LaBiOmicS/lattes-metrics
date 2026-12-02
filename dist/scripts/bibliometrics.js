/**
 * bibliometrics.js - Métricas de periódicos do Lattes Metrics
 *
 * Resolve, por ISSN (ou título, na falta dele), as métricas do periódico a partir
 * de fontes abertas embutidas em data/periodicos.js (gerado por
 * tools/build_journal_db.py) e das planilhas que o próprio usuário importa:
 *
 * - Qualis CAPES 2021-2024 (estrato único por periódico, Plataforma Sucupira)
 * - SJR (SCImago) do ano mais recente, com percentil e quartil por grande área ASJC
 * - Impacto OpenAlex: média de citações em 2 anos, percentil no campo, índice h
 * - DOAJ (acesso aberto) e APC
 *
 * Onde a base mora: em db.html (e nos testes) data/periodicos.js é carregado
 * inteiro. Nas páginas do CNPq ele NÃO é injetado (são 5 MB, e o efomento tem
 * vários frames): o service worker lê o arquivo uma vez e a página pede só os
 * periódicos que mostra, com precarregar() antes de ler as publicações. Nesse modo
 * aplicarMetricas() não mexe em publicação cujo periódico não foi consultado —
 * assim um relatório montado na página não apaga métricas gravadas antes.
 *
 * Nada é estimado: sem dado na fonte, o campo fica vazio. O JCR continua vindo
 * do próprio Lattes; a importação de planilha aceita JCR e CiteScore de quem tem
 * acesso às bases da Clarivate e da Elsevier, e quartis oficiais da SCImago.
 */
(function (raiz) {
    'use strict';

    const STORAGE_KEY = 'jcr_custom_bibliometrics';
    const ESTRATOS = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C'];

    // Posições do registro em data/periodicos.js (ver build_journal_db.montar)
    const R = { TITULO: 0, QUALIS: 1, SJR: 2, SJR_PCT: 3, SJR_AREA: 4, SJR_H: 5,
                OA_IMP: 6, OA_PCT: 7, OA_CAMPO: 8, OA_H: 9, DOAJ: 10, APC: 11 };

    // Planilhas importadas pelo usuário: { issn: { nome, qualis, quartil, jcr, sjr, citeScore, subarea } }
    let customDatabase = {};
    let indiceTitulos = null; // título normalizado -> issn (montado na 1ª busca por título)
    let customPronto = null;  // Promise da leitura das planilhas importadas

    // Modo parcial (páginas do CNPq): só os periódicos já pedidos ao service worker.
    // base tem o mesmo formato de JCRPeriodicosDados; titulos traz os títulos que o
    // service worker resolveu; os dois Sets marcam o que já foi consultado.
    let parcial = null;

    function novoParcial() {
        return { base: null, titulos: {}, issnsConsultados: new Set(), titulosConsultados: new Set() };
    }

    function dados() {
        return raiz.JCRPeriodicosDados || (parcial && parcial.base) || null;
    }

    function baseCompleta() {
        return !!raiz.JCRPeriodicosDados;
    }

    // Normaliza ISSN para 8 caracteres sem hífen em maiúsculas (ex: '2161-783x' -> '2161783X')
    function normalizarIssn(issn) {
        if (!issn) return '';
        const limpo = String(issn).replace(/[^0-9Xx]/g, '').toUpperCase();
        return limpo.length === 8 ? limpo : '';
    }

    function normalizarTitulo(nome) {
        return String(nome || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/\([^)]*\)/g, ' ')   // "(PRINT)", "(ONLINE)", "(LONDON)"
            .replace(/[^a-z0-9]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Quartil a partir do percentil (100 = melhor): a lista ordenada em 4 partes.
    function quartilDePercentil(pct) {
        const p = parseFloat(pct);
        if (isNaN(p)) return null;
        if (p > 75) return 'Q1';
        if (p > 50) return 'Q2';
        if (p > 25) return 'Q3';
        return 'Q4';
    }

    function issnPorTitulo(nome) {
        const d = dados();
        const alvo = normalizarTitulo(nome);
        if (alvo.length < 4) return '';
        for (const k of Object.keys(customDatabase)) {
            if (customDatabase[k].nome && normalizarTitulo(customDatabase[k].nome) === alvo) return k;
        }
        if (!d) return '';
        return indiceDaBase(d).get(alvo) || '';
    }

    // Título normalizado -> ISSN, sobre a base carregada (inteira ou parcial).
    function indiceDaBase(d) {
        if (!indiceTitulos) {
            indiceTitulos = new Map();
            for (const issn of Object.keys(d.issn)) {
                const t = normalizarTitulo(d.r[d.issn[issn]][R.TITULO]);
                if (t && !indiceTitulos.has(t)) indiceTitulos.set(t, issn);
            }
            if (!baseCompleta() && parcial) {
                for (const t of Object.keys(parcial.titulos)) {
                    if (!indiceTitulos.has(t)) indiceTitulos.set(t, parcial.titulos[t]);
                }
            }
        }
        return indiceTitulos;
    }

    // Junta à base parcial a resposta do service worker (ver extrair()).
    function mesclarParcial(resp) {
        if (!parcial.base) {
            parcial.base = Object.assign({}, resp.meta, { issn: {}, r: [] });
        }
        const b = parcial.base;
        const novoIdx = resp.r.map(reg => { b.r.push(reg); return b.r.length - 1; });
        for (const issn of Object.keys(resp.issn)) {
            if (b.issn[issn] === undefined) b.issn[issn] = novoIdx[resp.issn[issn]];
        }
        Object.assign(parcial.titulos, resp.titulos || {});
        indiceTitulos = null;
    }

    function enviarMensagem(msg) {
        return new Promise(resolve => {
            try {
                chrome.runtime.sendMessage(msg, resp => {
                    const erro = chrome.runtime.lastError;
                    resolve(erro ? { ok: false, error: erro.message } : (resp || { ok: false }));
                });
            } catch (e) {
                resolve({ ok: false, error: String(e && e.message || e) });
            }
        });
    }

    function num(v) {
        const n = parseFloat(String(v).replace(',', '.'));
        return isNaN(n) ? null : n;
    }

    // Lê uma linha de CSV respeitando aspas ("a;b" fica num campo só).
    function dividirCsv(linha, sep) {
        const out = [];
        let atual = '', aspas = false;
        for (let i = 0; i < linha.length; i++) {
            const c = linha[i];
            if (c === '"') {
                if (aspas && linha[i + 1] === '"') { atual += '"'; i++; }
                else aspas = !aspas;
            } else if (c === sep && !aspas) {
                out.push(atual.trim()); atual = '';
            } else atual += c;
        }
        out.push(atual.trim());
        return out;
    }

    const JCRBibliometrics = {
        ESTRATOS: ESTRATOS,
        CORES_QUALIS: {
            'A1': '#006655', 'A2': '#009988', 'A3': '#0077BB', 'A4': '#33BBEE',
            'B1': '#EE7733', 'B2': '#F59E0B', 'B3': '#D97706', 'B4': '#B45309',
            'C': '#78909C', 'NC': '#9E9E9E'
        },
        CORES_QUARTIL: { 'Q1': '#009988', 'Q2': '#0077BB', 'Q3': '#EE7733', 'Q4': '#CC3311', 'none': '#888888' },
        // Pesos usados por várias áreas na avaliação 2017-2020 (A1=100 ... B4=5).
        // Cada área define os seus no Documento de Área; isto é uma referência.
        PONTOS_QUALIS: { 'A1': 100, 'A2': 85, 'A3': 70, 'A4': 55, 'B1': 40, 'B2': 25, 'B3': 10, 'B4': 5, 'C': 0, 'NC': 0 },

        normalizarIssn: normalizarIssn,
        normalizarTitulo: normalizarTitulo,
        quartilDePercentil: quartilDePercentil,

        // Descrição das fontes embutidas (para rodapés e dicas), ou null sem a base.
        fontes: function () {
            const d = dados();
            return d ? d.fontes : null;
        },

        qualisPontos: function (qualis) {
            const q = String(qualis || '').toUpperCase().trim();
            return this.PONTOS_QUALIS[q] !== undefined ? this.PONTOS_QUALIS[q] : 0;
        },
        qualisCor: function (qualis) {
            const q = String(qualis || '').toUpperCase().trim();
            return this.CORES_QUALIS[q] || this.CORES_QUALIS['NC'];
        },
        quartilCor: function (quartil) {
            const q = String(quartil || '').toUpperCase().trim();
            return this.CORES_QUARTIL[q] || this.CORES_QUARTIL['none'];
        },

        /**
         * Métricas do periódico por ISSN (ou título). Devolve null quando nenhuma
         * fonte conhece o periódico. Campos sem dado vêm null.
         */
        lookup: function (issn, journalName) {
            const d = dados();
            let chave = normalizarIssn(issn);
            const conhecido = (k) => k && (customDatabase[k] || (d && d.issn[k] !== undefined));
            if (!conhecido(chave) && journalName) chave = issnPorTitulo(journalName) || chave;
            if (!conhecido(chave)) return null;

            const r = (d && d.issn[chave] !== undefined) ? d.r[d.issn[chave]] : [];
            const c = customDatabase[chave] || {};
            const v = (i) => (r[i] === undefined ? null : r[i]);

            const sjrPct = v(R.SJR_PCT);
            const oaPct = v(R.OA_PCT);
            const campoOa = v(R.OA_CAMPO);
            const areaSjr = v(R.SJR_AREA);
            const qualisBase = v(R.QUALIS) || null;
            const quartilSjrOficial = c.quartil && /^Q[1-4]$/.test(c.quartil) ? c.quartil : null;

            const res = {
                issn: chave.slice(0, 4) + '-' + chave.slice(4),
                journalName: c.nome || v(R.TITULO) || journalName || '',
                qualis: c.qualis || qualisBase || 'NC',
                qualisFonte: c.qualis ? 'importado' : (qualisBase ? 'capes' : null),
                sjr: c.sjr != null ? c.sjr : v(R.SJR),
                sjrPct: sjrPct,
                sjrArea: areaSjr != null && d ? (d.camposSjr[String(areaSjr)] || '') : (c.subarea || ''),
                sjrH: v(R.SJR_H),
                // Quartil SJR: o oficial importado pelo usuário vale mais que o calculado
                // por grande área.
                quartilSjr: quartilSjrOficial || quartilDePercentil(sjrPct),
                quartilSjrOficial: !!quartilSjrOficial,
                oaImpacto: v(R.OA_IMP),
                oaPct: oaPct,
                oaQuartil: quartilDePercentil(oaPct),
                oaCampo: campoOa === -1 ? 'todos os campos' : (campoOa != null && d ? (d.camposOpenAlex[campoOa] || '') : ''),
                oaH: v(R.OA_H),
                doaj: v(R.DOAJ) === 1,
                apc: v(R.APC),
                jcr: c.jcr != null ? c.jcr : null,
                citeScore: c.citeScore != null ? c.citeScore : null
            };
            res.quartil = res.quartilSjr || 'none';
            return res;
        },

        /**
         * Garante que os periódicos destas publicações (ou itens {issn, journalName})
         * estão disponíveis para lookup(). Com a base inteira carregada, só espera as
         * planilhas importadas; sem ela, pede ao service worker o que ainda não foi
         * pedido. Resolve true quando tudo ficou disponível.
         */
        precarregar: function (itens) {
            const espera = customPronto || Promise.resolve();
            if (baseCompleta()) return espera.then(() => true);
            if (!parcial) parcial = novoParcial();

            const issns = new Set(), titulos = new Set();
            (Array.isArray(itens) ? itens : []).forEach(it => {
                if (!it) return;
                const i = normalizarIssn(it.issn);
                if (i && !parcial.issnsConsultados.has(i)) issns.add(i);
                const t = normalizarTitulo(it.journalName);
                if (t.length >= 4 && !parcial.titulosConsultados.has(t)) titulos.add(t);
            });
            if (!issns.size && !titulos.size) return espera.then(() => true);

            const pedido = enviarMensagem({ action: 'periodicos_consultar', issns: [...issns], titulos: [...titulos] })
                .then(resp => {
                    if (!resp.ok) {
                        console.warn('[JCRBibliometrics] Base de periódicos indisponível:', resp.error || resp);
                        return false;
                    }
                    mesclarParcial(resp);
                    issns.forEach(i => parcial.issnsConsultados.add(i));
                    titulos.forEach(t => parcial.titulosConsultados.add(t));
                    return true;
                });
            return Promise.all([pedido, espera]).then(([ok]) => ok);
        },

        // precarregar() + aplicarMetricas() em cada publicação.
        garantirMetricas: async function (pubs) {
            if (!Array.isArray(pubs)) return pubs;
            await this.precarregar(pubs);
            pubs.forEach(p => this.aplicarMetricas(p));
            return pubs;
        },

        // Se lookup() já pode responder por esta publicação. Com a base parcial, só
        // quando o ISSN (ou o título) já foi consultado ou está numa planilha importada.
        consultado: function (pub) {
            if (baseCompleta() || !pub) return true;
            const i = normalizarIssn(pub.issn);
            const t = normalizarTitulo(pub.journalName);
            if (!i && t.length < 4) return true; // nada a procurar
            if (i && customDatabase[i]) return true;
            if (!parcial) return false;
            return (!!i && parcial.issnsConsultados.has(i)) || (t.length >= 4 && parcial.titulosConsultados.has(t));
        },

        /**
         * Lado do service worker: recorta da base inteira os registros destes ISSNs
         * e títulos, no formato que mesclarParcial() espera. Só a base embutida;
         * planilhas importadas ficam na página.
         */
        extrair: function (issns, titulos) {
            const d = raiz.JCRPeriodicosDados;
            if (!d) return null;
            const fora = {
                meta: { versao: d.versao, fontes: d.fontes, estratos: d.estratos,
                        camposSjr: d.camposSjr, camposOpenAlex: d.camposOpenAlex },
                issn: {}, r: [], titulos: {}
            };
            const posicao = new Map();
            const incluir = (issn) => {
                const k = d.issn[issn];
                if (k === undefined) return false;
                if (!posicao.has(k)) { posicao.set(k, fora.r.length); fora.r.push(d.r[k]); }
                fora.issn[issn] = posicao.get(k);
                return true;
            };
            (issns || []).forEach(i => incluir(normalizarIssn(i)));
            const indice = indiceDaBase(d);
            (titulos || []).forEach(t => {
                const alvo = normalizarTitulo(t);
                const issn = indice.get(alvo);
                if (issn && incluir(issn)) fora.titulos[alvo] = issn;
            });
            return fora;
        },

        // Lê o texto de data/periodicos.js sem executá-lo (o service worker não pode
        // usar eval nem importScripts depois de instalado): o arquivo é
        // `JSON.parse("<json escapado>")`, e a string literal é JSON válido.
        lerArquivoDados: function (texto) {
            const t = String(texto || '');
            const ini = t.indexOf('JSON.parse(');
            // fim da string literal: o último `");` do arquivo (a linha final é `})(...);`)
            const fim = t.lastIndexOf('");') + 1;
            if (ini === -1 || fim <= ini) throw new Error('formato de data/periodicos.js não reconhecido');
            return JSON.parse(JSON.parse(t.slice(ini + 'JSON.parse('.length, fim)));
        },

        // Só para os testes: volta ao estado sem consultas.
        _reiniciarParcial: function () { parcial = null; indiceTitulos = null; },

        /**
         * Grava no objeto da publicação as métricas do periódico, sobrescrevendo as
         * antigas (inclusive as estimadas da v1.9.0). O Qualis que veio da própria
         * página do CNPq (`qualisFonte === 'cnpq'`) e o JCR do Lattes são mantidos.
         */
        aplicarMetricas: function (pub) {
            if (!pub) return pub;
            // Base parcial e periódico ainda não consultado: não sabemos nada, então
            // nada muda (precarregar() antes resolve).
            if (!this.consultado(pub)) return pub;
            const meta = this.lookup(pub.issn, pub.journalName);
            const qualisCnpq = pub.qualisFonte === 'cnpq' && pub.qualis && pub.qualis !== 'NC' ? pub.qualis : null;

            // JCR estimado pela base semente da v1.9.0: não veio do Lattes, sai.
            if (pub.jcrEstimado) {
                delete pub.jcrEstimado;
                if ('impactFactor' in pub) pub.impactFactor = '';
                if ('jif' in pub) pub.jif = null;
            }
            delete pub.qualisEstimado;
            delete pub.quartilJcr;
            delete pub.openAccess;

            pub.qualis = qualisCnpq || (meta ? meta.qualis : 'NC');
            pub.qualisFonte = qualisCnpq ? 'cnpq' : (meta ? meta.qualisFonte : null);
            pub.qualisPontos = this.qualisPontos(pub.qualis);
            pub.quartil = meta ? meta.quartil : 'none';
            pub.quartilSjr = meta ? meta.quartilSjr : null;
            pub.quartilSjrOficial = meta ? meta.quartilSjrOficial : false;
            pub.sjr = meta ? meta.sjr : null;
            pub.sjrPct = meta ? meta.sjrPct : null;
            pub.subarea = meta ? meta.sjrArea : '';
            pub.oaImpacto = meta ? meta.oaImpacto : null;
            pub.oaPct = meta ? meta.oaPct : null;
            pub.oaQuartil = meta ? meta.oaQuartil : null;
            pub.oaCampo = meta ? meta.oaCampo : '';
            pub.doaj = meta ? meta.doaj : false;
            pub.citeScore = meta ? meta.citeScore : null;

            // JCR importado pelo usuário só preenche quando o Lattes não trouxe nenhum.
            if (meta && meta.jcr != null) {
                if ('impactFactor' in pub && !pub.impactFactor) { pub.impactFactor = String(meta.jcr); pub.jcrFonte = 'importado'; }
                if ('jif' in pub && !pub.jif) { pub.jif = meta.jcr; pub.jcrFonte = 'importado'; }
            }
            return pub;
        },

        carregarCustomizado: function (callback) {
            customPronto = new Promise(resolve => {
                const fim = () => { indiceTitulos = null; if (typeof callback === 'function') callback(customDatabase); resolve(); };
                try {
                    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                        chrome.storage.local.get([STORAGE_KEY], (res) => {
                            if (res && res[STORAGE_KEY]) customDatabase = res[STORAGE_KEY];
                            fim();
                        });
                        return;
                    }
                } catch (e) { /* fora da extensão */ }
                fim();
            });
            return customPronto;
        },

        // Quantos periódicos vieram de planilhas importadas.
        totalImportado: function () {
            return Object.keys(customDatabase).length;
        },

        limparImportados: function (callback) {
            customDatabase = {};
            indiceTitulos = null;
            try {
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    chrome.storage.local.remove(STORAGE_KEY, () => { if (typeof callback === 'function') callback(); });
                    return;
                }
            } catch (e) { /* fora da extensão */ }
            if (typeof callback === 'function') callback();
        },

        /**
         * Importa uma planilha CSV e grava localmente. Reconhece pelas colunas:
         * SCImago (Issn com vários ISSNs, SJR, "SJR Best Quartile", decimal com
         * vírgula), Scopus (CiteScore), JCR (JIF) e Qualis (Estrato). Devolve
         * quantos periódicos foram lidos.
         */
        importarCSV: function (csvTexto, callback) {
            const linhas = String(csvTexto || '').replace(/^﻿/, '').split(/\r?\n/);
            if (linhas.length < 2) { if (typeof callback === 'function') callback(0); return 0; }

            const sep = linhas[0].includes(';') ? ';' : (linhas[0].includes('\t') ? '\t' : ',');
            const cab = dividirCsv(linhas[0], sep).map(c =>
                c.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^["']|["']$/g, '').trim());
            const col = (...testes) => cab.findIndex(c => testes.some(t => t(c)));

            const iIssn = col(c => c.includes('issn'));
            const iNome = col(c => c === 'title' || c === 'titulo' || c.includes('periodico') || c.includes('journal') || c.includes('source title'));
            const iQualis = col(c => c.includes('qualis') || c.includes('estrato'));
            const iQuartil = col(c => c.includes('best quartile'), c => c.includes('quartil') || c.includes('quartile'));
            const iJcr = col(c => c.includes('jif') || c.includes('journal impact factor') || c === 'jcr' || c.includes('fator de impacto'));
            const iSjr = col(c => c === 'sjr' || c.startsWith('sjr '));
            const iCs = col(c => c.includes('citescore'));
            const iArea = col(c => c === 'categories' || c === 'areas' || c.includes('subarea') || c.includes('categoria'));
            if (iIssn === -1) { if (typeof callback === 'function') callback(0); return 0; }

            let count = 0;
            for (let i = 1; i < linhas.length; i++) {
                if (!linhas[i].trim()) continue;
                const p = dividirCsv(linhas[i], sep);
                const issns = String(p[iIssn] || '').split(/[,;\s]+/).map(normalizarIssn).filter(Boolean);
                if (!issns.length) continue;
                const item = {};
                if (iNome !== -1 && p[iNome]) item.nome = p[iNome];
                if (iQualis !== -1 && ESTRATOS.includes(String(p[iQualis]).toUpperCase().trim())) item.qualis = String(p[iQualis]).toUpperCase().trim();
                if (iQuartil !== -1 && /^Q[1-4]$/i.test(String(p[iQuartil]).trim())) item.quartil = String(p[iQuartil]).trim().toUpperCase();
                if (iJcr !== -1 && num(p[iJcr]) !== null) item.jcr = num(p[iJcr]);
                if (iSjr !== -1 && num(p[iSjr]) !== null) item.sjr = num(p[iSjr]);
                if (iCs !== -1 && num(p[iCs]) !== null) item.citeScore = num(p[iCs]);
                if (iArea !== -1 && p[iArea]) item.subarea = p[iArea];
                if (!Object.keys(item).some(k => k !== 'nome')) continue;
                issns.forEach(issn => { customDatabase[issn] = Object.assign({}, customDatabase[issn] || {}, item); });
                count++;
            }
            indiceTitulos = null;

            try {
                if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                    chrome.storage.local.set({ [STORAGE_KEY]: customDatabase }, () => {
                        if (typeof callback === 'function') callback(count);
                    });
                    return count;
                }
            } catch (e) { /* fora da extensão */ }
            if (typeof callback === 'function') callback(count);
            return count;
        }
    };

    JCRBibliometrics.carregarCustomizado();

    raiz.JCRBibliometrics = JCRBibliometrics;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = JCRBibliometrics;
        module.exports.JCRBibliometrics = JCRBibliometrics;
    }

})(typeof window !== 'undefined' ? window : globalThis);
