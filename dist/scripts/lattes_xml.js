/*
 * Lattes completo em XML e JSON (window.LattesMetricsXml).
 *
 * A API pública do novo Lattes (busca-cv-lattes-api.cnpq.br, a mesma de
 * lattes_api.js) entrega o XML cru de cada seção do currículo, no esquema do
 * CNPq (as mesmas tags do XML que a Plataforma Lattes baixa: DADOS-GERAIS,
 * PRODUCAO-BIBLIOGRAFICA, ...): `cv/<idLattes>/secao.xml?secao=<seção>`. Este
 * módulo pede as seções, monta um único <CURRICULO-VITAE> na ordem do esquema
 * oficial (sem repetir o que duas seções trazem) e o converte em JSON.
 *
 * Serve para qualquer CV com o ID Lattes de 16 dígitos: o do Lattes antigo
 * também. A API aceita a origem das páginas do CNPq e a da extensão (CORS), então
 * o pedido sai da própria página, sem permissão de host. Só sai o ID Lattes,
 * que é público.
 *
 * O XML montado é uma reconstrução a partir das seções públicas: dados que o
 * CNPq não publica (CPF, endereço residencial, filiação...) vêm vazios, como na
 * própria API.
 */
(function (raiz) {
    'use strict';

    const API = 'https://busca-cv-lattes-api.cnpq.br/busca-textual-api/v1/busca-curriculo/cv/';

    // Seções pedidas à API. `inovacao` e `projetos` repetem o que já vem em
    // `producoes` e em `dados-gerais` (projetos ficam em ATUACOES-PROFISSIONAIS).
    const SECOES = ['dados-gerais', 'producoes', 'orientacoes', 'formacao', 'bancas', 'eventos', 'educacao-popularizacao'];

    function idValido(id) {
        return /^\d{16}$/.test(String(id || '').trim());
    }

    // ---- recortes de texto XML (sem DOM, para rodar também em Node) ----

    function semDeclaracao(xml) {
        return String(xml || '').replace(/^﻿/, '').replace(/<\?xml[^>]*\?>\s*/i, '').trim();
    }

    // Conteúdo interno do elemento raiz ("" quando não há raiz).
    function interno(xml) {
        const t = semDeclaracao(xml);
        const m = t.match(/^<([A-Za-z][\w.-]*)(\s[^>]*)?(\/?)>/);
        if (!m || m[3] === '/') return '';
        const fim = t.lastIndexOf('</' + m[1]);
        return fim > m[0].length ? t.slice(m[0].length, fim).trim() : '';
    }

    // Nome da raiz.
    function nomeDaRaiz(xml) {
        const m = semDeclaracao(xml).match(/^<([A-Za-z][\w.-]*)/);
        return m ? m[1] : '';
    }

    // Elementos `tag` de primeiro nível dentro de `xml` (inteiros, como texto).
    function elementos(xml, tag) {
        const t = String(xml || '');
        const fora = [];
        const abre = new RegExp('<' + tag.replace(/[-.]/g, '\\$&') + '(?=[\\s/>])', 'g');
        let m;
        while ((m = abre.exec(t))) {
            const ini = m.index;
            const fimTag = t.indexOf('>', ini);
            if (fimTag < 0) break;
            if (t[fimTag - 1] === '/') { fora.push(t.slice(ini, fimTag + 1)); abre.lastIndex = fimTag + 1; continue; }
            // procura o fechamento correspondente, contando aninhados de mesmo nome
            let prof = 1, pos = fimTag + 1;
            const re = new RegExp('<(/?)' + tag.replace(/[-.]/g, '\\$&') + '(?=[\\s/>])[^>]*?(/?)>', 'g');
            re.lastIndex = pos;
            let n;
            while (prof > 0 && (n = re.exec(t))) {
                if (n[1] === '/') prof--;
                else if (n[2] !== '/') prof++;
                pos = re.lastIndex;
            }
            fora.push(t.slice(ini, pos));
            abre.lastIndex = pos;
        }
        return fora;
    }

    function escAttr(v) {
        return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // estrutura (cvdoc) → { DATA-ATUALIZACAO, HORA-ATUALIZACAO }
    function metaDaEstrutura(estrutura) {
        let cv = {};
        try { cv = typeof estrutura.cvdoc === 'string' ? JSON.parse(estrutura.cvdoc) : (estrutura.cvdoc || {}); } catch (e) { cv = {}; }
        return { data: String(cv['DATA-ATUALIZACAO'] || ''), hora: String(cv['HORA-ATUALIZACAO'] || '') };
    }

    // { seção: texto XML } → um <CURRICULO-VITAE> na ordem do esquema do CNPq.
    // Cada bloco vem de uma seção só: DADOS-GERAIS de dados-gerais; produções de
    // producoes (orientações concluídas de orientacoes, que é a lista completa);
    // DADOS-COMPLEMENTARES juntando formação complementar, bancas, participação em
    // eventos (a organização de eventos já está na produção técnica) e
    // orientações em andamento.
    function montarXml(id, secoes, meta) {
        const s = secoes || {};
        const m = meta || {};
        const pegar = (sec, tag) => elementos(interno(s[sec]), tag).join('\n');
        const dg = semDeclaracao(s['dados-gerais']);
        const blocos = [];
        if (nomeDaRaiz(dg) === 'DADOS-GERAIS') blocos.push(dg);

        const prod = interno(s.producoes);
        const pb = elementos(prod, 'PRODUCAO-BIBLIOGRAFICA').join('\n');
        const pt = elementos(prod, 'PRODUCAO-TECNICA').join('\n');
        const ep = interno(s['educacao-popularizacao']);
        if (pb) blocos.push(pb);
        if (pt) blocos.push(pt);
        const concl = pegar('orientacoes', 'ORIENTACOES-CONCLUIDAS');
        const outra = elementos(prod, 'OUTRA-PRODUCAO')[0] || '';
        if (outra || concl) {
            let resto = interno(outra);
            const daProducao = elementos(resto, 'ORIENTACOES-CONCLUIDAS');
            daProducao.forEach(e => { resto = resto.replace(e, ''); });
            const abre = (outra.match(/^<OUTRA-PRODUCAO[^>]*>/) || ['<OUTRA-PRODUCAO>'])[0].replace(/\/>$/, '>');
            blocos.push(abre + '\n' + [concl || daProducao.join('\n'), resto.trim()].filter(Boolean).join('\n') + '\n</OUTRA-PRODUCAO>');
        }
        const comp = [
            pegar('formacao', 'FORMACAO-COMPLEMENTAR'),
            pegar('bancas', 'PARTICIPACAO-EM-BANCA-TRABALHOS-CONCLUSAO'),
            pegar('bancas', 'PARTICIPACAO-EM-BANCA-JULGADORA'),
            pegar('eventos', 'PARTICIPACAO-EM-EVENTOS-CONGRESSOS'),
            pegar('orientacoes', 'ORIENTACOES-EM-ANDAMENTO'),
            pegar('formacao', 'INFORMACOES-ADICIONAIS-INSTITUICOES')
        ].filter(Boolean);
        if (comp.length) blocos.push('<DADOS-COMPLEMENTARES>\n' + comp.join('\n') + '\n</DADOS-COMPLEMENTARES>');
        // Educação e popularização vem como produção já classificada; fica num bloco
        // próprio para não se misturar ao esquema quando a API muda a raiz.
        if (ep) blocos.push('<EDUCACAO-E-POPULARIZACAO-DE-CET>\n' + ep + '\n</EDUCACAO-E-POPULARIZACAO-DE-CET>');

        const attrs = { 'NUMERO-IDENTIFICADOR': id };
        if (m.data) attrs['DATA-ATUALIZACAO'] = m.data;
        if (m.hora) attrs['HORA-ATUALIZACAO'] = m.hora;
        attrs['SISTEMA-ORIGEM-XML'] = 'LATTES-METRICS (API pública busca-cv-lattes)';
        const abreCv = '<CURRICULO-VITAE ' + Object.keys(attrs).map(k => `${k}="${escAttr(attrs[k])}"`).join(' ') + '>';
        return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + abreCv + '\n' + blocos.join('\n') + '\n</CURRICULO-VITAE>\n';
    }

    // ---- XML → objeto ----
    // Regra: atributos viram campos; cada elemento filho vira uma LISTA com o nome
    // da tag (mesmo com um item só, para o formato não mudar de um CV para outro);
    // texto solto fica em "#texto". Um atributo com o nome de um filho ganha "@".

    const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    function desescapar(t) {
        return String(t).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (x, e) => {
            if (e[0] === '#') {
                const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
                return isNaN(n) ? x : String.fromCodePoint(n);
            }
            return ENTIDADES[e.toLowerCase()] !== undefined ? ENTIDADES[e.toLowerCase()] : x;
        });
    }

    function xmlParaObjeto(xml) {
        const t = semDeclaracao(xml).replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>]*>/i, '');
        const tok = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
        const attrRe = /([^\s=>/]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
        const raizObj = {};
        const pilha = [{ tag: '', obj: raizObj }];
        let m;
        const novo = (attrs) => {
            const o = {};
            let a;
            attrRe.lastIndex = 0;
            while ((a = attrRe.exec(attrs || ''))) o[a[1]] = desescapar(a[3] !== undefined ? a[3] : a[4]);
            return o;
        };
        const anexar = (pai, tag, filho) => {
            if (Object.prototype.hasOwnProperty.call(pai, tag) && !Array.isArray(pai[tag])) {
                pai['@' + tag] = pai[tag];
                delete pai[tag];
            }
            (pai[tag] = pai[tag] || []).push(filho);
        };
        while ((m = tok.exec(t))) {
            const topo = pilha[pilha.length - 1];
            if (m[1] !== undefined) {
                topo.obj['#texto'] = (topo.obj['#texto'] || '') + m[1];
            } else if (m[3]) {
                if (m[2] === '/') {
                    if (pilha.length > 1) pilha.pop();
                } else {
                    const o = novo(m[4]);
                    anexar(topo.obj, m[3], o);
                    if (m[5] !== '/') pilha.push({ tag: m[3], obj: o });
                }
            } else if (m[6] && m[6].trim()) {
                topo.obj['#texto'] = (topo.obj['#texto'] || '') + desescapar(m[6].trim());
            }
        }
        // a raiz é um elemento só: devolve { RAIZ: {...} }
        const nomes = Object.keys(raizObj);
        const r = {};
        nomes.forEach(n => { r[n] = Array.isArray(raizObj[n]) && raizObj[n].length === 1 ? raizObj[n][0] : raizObj[n]; });
        return r;
    }

    // ---- busca ----

    async function pedir(id, caminho, comoTexto, fetchFn) {
        const f = fetchFn || raiz.fetch.bind(raiz);
        const r = await f(API + id + '/' + caminho, {
            credentials: 'omit',
            headers: { Accept: comoTexto ? 'application/xml' : 'application/json' }
        });
        if (r.status === 204) return comoTexto ? '' : {};
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return comoTexto ? r.text() : r.json();
    }

    // ID Lattes → { xml, json, nome, erros }. Seções que falham ficam de fora
    // (e em `erros`); sem DADOS-GERAIS nem produções, é erro.
    async function baixar(id, fetchFn) {
        const idL = String(id || '').trim();
        if (!idValido(idL)) throw new Error('ID Lattes inválido (são 16 dígitos): ' + idL);
        const secoes = {}, erros = [];
        let meta = {};
        await Promise.all(SECOES.map(async (s) => {
            try { secoes[s] = await pedir(idL, 'secao.xml?secao=' + encodeURIComponent(s), true, fetchFn); }
            catch (e) { erros.push(s + ': ' + (e && e.message ? e.message : e)); }
        }).concat([(async () => {
            try { meta = metaDaEstrutura(await pedir(idL, 'estrutura', false, fetchFn)); } catch (e) { meta = {}; }
        })()]));
        if (!secoes['dados-gerais'] && !secoes.producoes) {
            throw new Error('A API do CNPq não devolveu o currículo' + (erros.length ? ' (' + erros.join('; ') + ')' : '') + '.');
        }
        const xml = montarXml(idL, secoes, meta);
        const json = xmlParaObjeto(xml);
        const dg = (json['CURRICULO-VITAE'] && (json['CURRICULO-VITAE']['DADOS-GERAIS'] || [])[0]) || {};
        return { id: idL, xml, json, nome: dg['NOME-COMPLETO'] || '', erros };
    }

    raiz.LattesMetricsXml = {
        API: API,
        SECOES: SECOES,
        idValido: idValido,
        montarXml: montarXml,
        xmlParaObjeto: xmlParaObjeto,
        baixar: baixar,
        // expostas para teste
        _elementos: elementos,
        _interno: interno
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = raiz.LattesMetricsXml;
})(typeof window !== 'undefined' ? window : globalThis);
