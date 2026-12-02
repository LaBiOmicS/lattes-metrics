/**
 * lattes_novo.js - Integração com o novo Lattes (busca-cv-lattes.cnpq.br/curriculo/<id>)
 *
 * Busca os dados do CV na API pública do CNPq (a mesma que a própria página usa;
 * o CORS dela aceita a origem busca-cv-lattes.cnpq.br, onde este content script
 * roda), converte com LattesMetricsApi e entrega a content.js no formato do Lattes
 * antigo. Também sabe onde ficam, na página Angular, a área principal e os artigos
 * (cada <li> de artigo tem id "...-artigos-completos-publicados-em-periodicos-<seq>").
 *
 * Nada sai do navegador além do que a página do CNPq já pede.
 */
(function (raiz) {
    'use strict';

    const HOST = 'busca-cv-lattes.cnpq.br';
    const PREFIXO_ARTIGO = 'cv-producao-producao-bibliografica-artigos-completos-publicados-em-periodicos-';
    const cache = new Map();

    function ativo() {
        return typeof location !== 'undefined' && location.hostname === HOST;
    }

    function idAtual() {
        return raiz.LattesMetricsApi.idDaUrl(location.pathname);
    }

    async function pedir(id, caminho, comoTexto) {
        const url = raiz.LattesMetricsApi.API + id + '/' + caminho;
        const r = await fetch(url, {
            credentials: 'omit',
            headers: { Accept: comoTexto ? 'application/xml' : 'application/json' }
        });
        if (!r.ok) throw new Error(caminho + ': HTTP ' + r.status);
        return comoTexto ? r.text() : r.json();
    }

    // Uma ida à API por CV e por carregamento da página. As partes que falham viram
    // vazias (e ficam em `erros`): um CV sem patentes não deve derrubar o painel.
    function carregar(id) {
        if (cache.has(id)) return cache.get(id);
        const partes = {
            producoes: ['producao?idiomaAplicacao=1', []],
            orientacoes: ['orientacoes?idiomaAplicacao=1', []],
            patentes: ['patentes?idiomaAplicacao=1', []],
            eventos: ['eventos?idiomaAplicacao=1', []],
            estrutura: ['estrutura', {}],
            uris: ['uri', []],
            citacoes: ['citacoes', []],
            formacao: ['secao.xml?secao=formacao', '', true]
        };
        const p = (async () => {
            const fora = { id, erros: [] };
            await Promise.all(Object.entries(partes).map(async ([nome, [caminho, padrao, texto]]) => {
                try { fora[nome] = await pedir(id, caminho, texto); }
                catch (e) { fora[nome] = padrao; fora.erros.push(String(e.message || e)); }
            }));
            if (fora.erros.length) console.warn('[Lattes Metrics] Novo Lattes: partes indisponíveis', fora.erros);
            return fora;
        })();
        cache.set(id, p);
        // falha geral (rede) não fica presa no cache
        p.catch(() => cache.delete(id));
        return p;
    }

    // Bruto da API -> tudo que content.js lê do Lattes antigo. Os artigos são objetos
    // novos a cada chamada (o processamento grava neles).
    function dados(bruto) {
        const A = raiz.LattesMetricsApi;
        const nameLink = A.identificacao(bruto.estrutura, bruto.uris, bruto.id);
        nameLink.titulacao = A.titulacao(bruto.formacao);
        const artigos = A.artigos(bruto.producoes, { idLattes: bruto.id, apelidos: nameLink.apelidos });
        const bio = raiz.JCRBibliometrics;
        if (bio) artigos.forEach(p => bio.aplicarMetricas(p));
        return {
            nameLink,
            apelidos: nameLink.apelidos,
            artigos,
            supervisions: A.orientacoes(bruto.orientacoes),
            patents: A.patentes(bruto.patentes),
            events: A.eventos(bruto.eventos),
            declared: A.citacoesDeclaradas(bruto.citacoes),
            nomeBusca: nameLink.name
        };
    }

    function itensParaMetricas(bruto) {
        return raiz.LattesMetricsApi.artigos(bruto.producoes, {}).map(p => ({ issn: p.issn, journalName: p.journalName }));
    }

    function areaPrincipal() {
        return document.querySelector('main.conteudo-principal') || document.querySelector('main');
    }

    function raizArtigos() {
        return document.querySelector('app-producoes-view') || document;
    }

    // seq -> <li> dos artigos já desenhados pela página (a lista é montada aos poucos)
    function elementosDosArtigos() {
        const mapa = new Map();
        raizArtigos().querySelectorAll('li[id^="' + PREFIXO_ARTIGO + '"]').forEach(li => {
            const seq = parseInt(li.id.slice(PREFIXO_ARTIGO.length), 10);
            if (!isNaN(seq)) mapa.set(seq, li);
        });
        return mapa;
    }

    // Há artigo desenhado ainda sem anotação, ou o painel sumiu (o Angular redesenhou)?
    function precisaReprocessar() {
        if (!document.getElementById('annotation-alert-div')) return true;
        for (const li of elementosDosArtigos().values()) {
            if (!li.hasAttribute('data-jcr-visto')) return true;
        }
        return false;
    }

    raiz.LattesMetricsNovo = {
        HOST,
        PREFIXO_ARTIGO,
        ativo,
        idAtual,
        carregar,
        dados,
        itensParaMetricas,
        areaPrincipal,
        raizArtigos,
        elementosDosArtigos,
        precisaReprocessar
    };
})(typeof window !== 'undefined' ? window : globalThis);
