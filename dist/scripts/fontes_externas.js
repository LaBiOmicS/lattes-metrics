// ODS das produções e obras fora do Lattes (portado do Prod+, plugins "ods" e "identificadores").
//
// - ODS: o OpenAlex sugere os Objetivos de Desenvolvimento Sustentável de cada obra com DOI
//   (classificador automático sobre título e resumo; campo sustainable_development_goals). Opção
//   ods, LIGADA por padrão: só os DOIs vão ao OpenAlex (background.js, ods_por_doi); guardado no
//   registro do CV como ods = { doi: [{n, score}] }.
// - Fora do Lattes: obras ligadas ao ORCID do CV no DataCite (dados, software, pôsteres,
//   preprints em repositórios como Zenodo, OSF, Figshare) e no OpenAlex que não aparecem no
//   currículo. Opção própria (foraDoLattes), porque envia o ORCID ao DataCite.
//
// Funções puras (testadas em tests/fontes_externas.test.js). O background.js importa este
// arquivo para normalizar as respostas antes de devolvê-las; content.js e db_tools.js desenham.
(function (raiz) {
    'use strict';

    // ---------------------------------------------------------------- ODS
    /** Nomes curtos oficiais em português (ONU Brasil). */
    const NOMES = {
        1: 'Erradicação da pobreza',
        2: 'Fome zero e agricultura sustentável',
        3: 'Saúde e bem-estar',
        4: 'Educação de qualidade',
        5: 'Igualdade de gênero',
        6: 'Água potável e saneamento',
        7: 'Energia limpa e acessível',
        8: 'Trabalho decente e crescimento econômico',
        9: 'Indústria, inovação e infraestrutura',
        10: 'Redução das desigualdades',
        11: 'Cidades e comunidades sustentáveis',
        12: 'Consumo e produção responsáveis',
        13: 'Ação contra a mudança global do clima',
        14: 'Vida na água',
        15: 'Vida terrestre',
        16: 'Paz, justiça e instituições eficazes',
        17: 'Parcerias e meios de implementação'
    };

    /** O que cada objetivo representa: texto oficial da Agenda 2030 (ONU Brasil). */
    const DESCRICOES = {
        1: 'Acabar com a pobreza em todas as suas formas, em todos os lugares.',
        2: 'Acabar com a fome, alcançar a segurança alimentar e melhoria da nutrição e promover a agricultura sustentável.',
        3: 'Assegurar uma vida saudável e promover o bem-estar para todas e todos, em todas as idades.',
        4: 'Assegurar a educação inclusiva, equitativa e de qualidade, e promover oportunidades de aprendizagem ao longo da vida para todas e todos.',
        5: 'Alcançar a igualdade de gênero e empoderar todas as mulheres e meninas.',
        6: 'Assegurar a disponibilidade e a gestão sustentável da água e saneamento para todas e todos.',
        7: 'Assegurar o acesso confiável, sustentável, moderno e a preço acessível à energia para todas e todos.',
        8: 'Promover o crescimento econômico sustentado, inclusivo e sustentável, emprego pleno e produtivo e trabalho decente para todas e todos.',
        9: 'Construir infraestruturas resilientes, promover a industrialização inclusiva e sustentável e fomentar a inovação.',
        10: 'Reduzir a desigualdade dentro dos países e entre eles.',
        11: 'Tornar as cidades e os assentamentos humanos inclusivos, seguros, resilientes e sustentáveis.',
        12: 'Assegurar padrões de produção e de consumo sustentáveis.',
        13: 'Tomar medidas urgentes para combater a mudança do clima e seus impactos.',
        14: 'Conservar e usar de forma sustentável os oceanos, os mares e os recursos marinhos.',
        15: 'Proteger, recuperar e promover o uso sustentável dos ecossistemas terrestres, gerir de forma sustentável as florestas, combater a desertificação, deter e reverter a degradação da terra e deter a perda de biodiversidade.',
        16: 'Promover sociedades pacíficas e inclusivas, proporcionar o acesso à justiça para todos e construir instituições eficazes, responsáveis e inclusivas em todos os níveis.',
        17: 'Fortalecer os meios de implementação e revitalizar a parceria global para o desenvolvimento sustentável.'
    };

    const O_QUE_SAO = 'Os Objetivos de Desenvolvimento Sustentável (ODS) são 17 metas globais da Agenda 2030 da ONU para acabar com a pobreza, proteger o planeta e garantir paz e prosperidade para todas as pessoas.';

    /** Cores oficiais de cada ODS. */
    const CORES = {
        1: '#E5243B', 2: '#DDA63A', 3: '#4C9F38', 4: '#C5192D', 5: '#FF3A21', 6: '#26BDE2',
        7: '#FCC30B', 8: '#A21942', 9: '#FD6925', 10: '#DD1367', 11: '#FD9D24', 12: '#BF8B2E',
        13: '#3F7E44', 14: '#0A97D9', 15: '#56C02B', 16: '#00689D', 17: '#19486A'
    };

    /** Pontuação mínima do OpenAlex para virar sugestão (ele já só devolve acima de 0,4). */
    const PONTUACAO_MINIMA = 0.4;

    /** sustainable_development_goals do OpenAlex -> [{n, score}] (score com 2 casas). */
    function odsDoOpenAlex(lista) {
        const saida = [];
        (Array.isArray(lista) ? lista : []).forEach(o => {
            const m = String((o && o.id) || '').match(/\/sdg\/(\d{1,2})$/);
            const n = m ? parseInt(m[1], 10) : NaN;
            if (!NOMES[n]) return;
            const score = Math.round((parseFloat(o.score) || 0) * 100) / 100;
            const ja = saida.find(x => x.n === n);
            if (ja) ja.score = Math.max(ja.score, score);
            else saida.push({ n, score });
        });
        return saida.sort((a, b) => b.score - a.score || a.n - b.n);
    }

    /** Números dos ODS acima da pontuação mínima, sem repetição, em ordem. */
    function odsAceitos(lista) {
        const ns = (Array.isArray(lista) ? lista : [])
            .filter(o => o && NOMES[o.n] && (o.score === undefined || o.score >= PONTUACAO_MINIMA))
            .map(o => o.n);
        return [...new Set(ns)].sort((a, b) => a - b);
    }

    /** ODS de uma publicação a partir do mapa { doi: [{n, score}] }. */
    function odsDaPublicacao(pub, mapa) {
        const d = normalizarDoi(pub && pub.doi);
        return d && mapa && mapa[d] ? odsAceitos(mapa[d]) : [];
    }

    /**
     * Conta os ODS de uma lista de publicações (cada publicação conta uma vez por ODS).
     * @return {{ contagem: Array<{n, qtd}>, comOds: number, comDoi: number, total: number }}
     */
    function contarOds(publicacoes, mapa) {
        const pubs = Array.isArray(publicacoes) ? publicacoes : [];
        const qtd = {};
        let comOds = 0, comDoi = 0;
        const vistos = new Set();
        pubs.forEach(p => {
            const d = normalizarDoi(p && p.doi);
            if (!d || vistos.has(d)) return;
            vistos.add(d);
            comDoi++;
            const ns = odsDaPublicacao(p, mapa);
            if (ns.length) comOds++;
            ns.forEach(n => { qtd[n] = (qtd[n] || 0) + 1; });
        });
        const contagem = Object.keys(qtd).map(n => ({ n: +n, qtd: qtd[n] }))
            .sort((a, b) => b.qtd - a.qtd || a.n - b.n);
        return { contagem, comOds, comDoi, total: pubs.length };
    }

    /** Junta vários mapas { doi: [{n, score}] } (ex.: os de todos os CVs do banco). */
    function juntarMapasOds(mapas) {
        const saida = {};
        (mapas || []).forEach(m => {
            if (!m || typeof m !== 'object') return;
            Object.keys(m).forEach(d => { if (!saida[d] && Array.isArray(m[d])) saida[d] = m[d]; });
        });
        return saida;
    }

    // ---------------------------------------------------------- comparação de obras
    function normalizarDoi(doi) {
        let d = String(doi || '').trim().toLowerCase()
            .replace(/^https?:\/\/(dx\.)?doi\.org\//, '').replace(/^doi:\s*/, '');
        try { d = decodeURIComponent(d); } catch (e) { /* fica como veio */ }
        return /^10\.\d{4,9}\/\S+$/.test(d) ? d : '';
    }

    /** Minúsculas, sem acento, sem tags, pontuação vira espaço (= umc_normalizar do Prod+). */
    function normalizarTitulo(t) {
        return String(t || '')
            .replace(/<[^>]*>/g, ' ')
            .normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, ' ')
            .trim();
    }

    function palavras(t) {
        return [...new Set(normalizarTitulo(t).split(' ').filter(p => p.length > 2))];
    }

    /** Mesma regra de umc_titulos_iguais (Prod+): igualdade, Jaccard das palavras ou título curto dentro do longo. */
    function titulosIguais(a, b) {
        const na = normalizarTitulo(a), nb = normalizarTitulo(b);
        if (!na || !nb) return false;
        if (na === nb) return true;
        const ta = palavras(a), tb = palavras(b);
        const menor = Math.min(ta.length, tb.length);
        if (menor < 4) return false;
        const sb = new Set(tb);
        const comum = ta.filter(p => sb.has(p)).length;
        const jaccard = comum / Math.max(1, new Set([...ta, ...tb]).size);
        if (jaccard >= 0.85 || (menor >= 8 && jaccard >= 0.7)) return true;
        return menor >= 6 && comum === menor;
    }

    /** a e b: { doi, titulo, ano }. Mesmo DOI, ou títulos iguais com anos a no máximo 2 de distância. */
    function mesmaObra(a, b) {
        const da = normalizarDoi(a && a.doi), db = normalizarDoi(b && b.doi);
        if (da && da === db) return true;
        const ya = parseInt(a && a.ano, 10) || 0, yb = parseInt(b && b.ano, 10) || 0;
        if (ya && yb && Math.abs(ya - yb) > 2) return false;
        return titulosIguais(a && a.titulo, b && b.titulo);
    }

    /** Junta obras repetidas de uma mesma fonte; fica a primeira, somando as versões. */
    function semRepeticao(obras) {
        const saida = [];
        (obras || []).forEach(o => {
            const igual = saida.find(s => mesmaObra(s, o));
            if (igual) {
                igual.versoes = (igual.versoes || 1) + (o.versoes || 1);
                if (!igual.doi && o.doi) igual.doi = o.doi;
                if (o.doi) (igual.doisExtras = igual.doisExtras || []).push(o.doi);
                return;
            }
            saida.push(Object.assign({}, o));
        });
        return saida;
    }

    // ---------------------------------------------------------------- DataCite
    /** Tipo do DataCite -> tipo de produção em português. */
    function tipoDataCite(geral, especifico) {
        const esp = String(especifico || '').toLowerCase();
        if (geral === 'Dataset') return 'Conjunto de dados';
        if (geral === 'Software' || geral === 'ComputationalNotebook') return 'Software';
        if (geral === 'Preprint' || esp === 'preprint') return 'Preprint';
        if (geral === 'StudyRegistration' || esp.includes('registration')) return 'Pré-registro';
        if (esp === 'project') return 'Projeto em repositório aberto';
        if (geral === 'Poster' || geral === 'Presentation' || esp === 'poster') return 'Apresentação de trabalho';
        // revistas (OJS) e editoras que registram DOI no DataCite, não no Crossref
        if (geral === 'JournalArticle' || esp === 'article' || esp === 'journal article') return 'Artigo';
        if (geral === 'BookChapter') return 'Capítulo de livro';
        if (geral === 'Book') return 'Livro';
        if (geral === 'ConferencePaper' || geral === 'ConferenceProceeding') return 'Trabalho em evento';
        if (geral === 'Dissertation') return 'Tese ou dissertação';
        if (geral === 'Report') return 'Relatório';
        return 'Outra produção técnica';
    }

    /** Nome do repositório a partir do cliente do DataCite, da editora e do prefixo do DOI. */
    function repositorioDataCite(cliente, editora, doi) {
        const c = String(cliente || '').toLowerCase(), d = String(doi || '');
        if (c.startsWith('cern.zenodo') || d.startsWith('10.5281/')) return 'Zenodo';
        if (c.startsWith('cos.') || d.startsWith('10.17605/')) return 'OSF';
        if (c.startsWith('figshare') || d.startsWith('10.6084/')) return 'Figshare';
        if (c.startsWith('dryad') || d.startsWith('10.5061/')) return 'Dryad';
        if (c.startsWith('arxiv') || d.startsWith('10.48550/')) return 'arXiv';
        if (d.startsWith('10.17632/')) return 'Mendeley Data';
        return editora || 'Repositório';
    }

    /**
     * Registros da API do DataCite (data[]) -> obras, com as versões agrupadas no DOI principal
     * (relação IsVersionOf, ou sufixo .vN do Figshare). Ordem: mais recentes primeiro.
     */
    function obrasDoDataCite(registros) {
        const porDoi = {};
        (registros || []).forEach(x => {
            const d = String((x && x.attributes && x.attributes.doi) || '').toLowerCase();
            if (d) porDoi[d] = x;
        });
        const pai = {};
        Object.keys(porDoi).forEach(doi => {
            const a = porDoi[doi].attributes || {};
            let alvo = null;
            for (const r of (Array.isArray(a.relatedIdentifiers) ? a.relatedIdentifiers : [])) {
                const rel = String(r.relationType || ''), rid = String(r.relatedIdentifier || '').toLowerCase();
                if (['IsVersionOf', 'IsPreviousVersionOf', 'IsNewVersionOf'].includes(rel) && r.relatedIdentifierType === 'DOI'
                    && porDoi[rid] && rid !== doi) {
                    alvo = rel === 'IsVersionOf' || /\.v\d+$/.test(doi) ? rid : null;
                    if (alvo) break;
                }
            }
            const m = doi.match(/^(.+)\.v\d+$/);
            if (!alvo && m && porDoi[m[1]]) alvo = m[1];
            if (alvo) pai[doi] = alvo;
        });
        const versoes = {};
        Object.keys(pai).forEach(filho => {
            let p = pai[filho];
            const vistos = new Set([filho]);
            while (pai[p] && !vistos.has(p)) { vistos.add(p); p = pai[p]; }
            versoes[p] = (versoes[p] || 0) + 1;
        });

        const obras = [];
        Object.keys(porDoi).forEach(doi => {
            if (pai[doi]) return;
            const x = porDoi[doi], a = x.attributes || {};
            const titulo = String((a.titles && a.titles[0] && a.titles[0].title) || '').trim();
            if (!titulo) return;
            const editora = a.publisher && typeof a.publisher === 'object' ? String(a.publisher.name || '') : String(a.publisher || '');
            const cliente = String((x.relationships && x.relationships.client && x.relationships.client.data && x.relationships.client.data.id) || '');
            let licenca = '';
            for (const r of (Array.isArray(a.rightsList) ? a.rightsList : [])) {
                licenca = r.rightsIdentifier ? String(r.rightsIdentifier).toUpperCase() : String(r.rights || '');
                if (licenca) break;
            }
            const geral = String((a.types && a.types.resourceTypeGeneral) || '');
            const esp = String((a.types && a.types.resourceType) || '');
            obras.push({
                doi,
                titulo,
                ano: parseInt(a.publicationYear, 10) || 0,
                tipo: tipoDataCite(geral, esp),
                tipoOriginal: (geral + (esp && esp !== geral ? ' / ' + esp : '')).trim(),
                repositorio: repositorioDataCite(cliente, editora, doi),
                url: String(a.url || ''),
                licenca: licenca.slice(0, 60),
                versoes: 1 + (versoes[doi] || 0)
            });
        });
        return obras.sort((a, b) => (b.ano - a.ano) || a.titulo.localeCompare(b.titulo));
    }

    // ---------------------------------------------------------------- OpenAlex (obras do autor)
    const TIPOS_OPENALEX = {
        'article': 'Artigo', 'review': 'Artigo de revisão', 'letter': 'Carta', 'editorial': 'Editorial',
        'book': 'Livro', 'book-chapter': 'Capítulo de livro', 'conference-paper': 'Trabalho em evento',
        'conference-abstract': 'Resumo em evento', 'preprint': 'Preprint', 'dataset': 'Conjunto de dados',
        'software': 'Software', 'dissertation': 'Tese ou dissertação', 'report': 'Relatório', 'data-paper': 'Artigo de dados',
        'supplementary-materials': 'Material suplementar', 'other': 'Outro'
    };
    const TIPOS_OPENALEX_IGNORADOS = ['peer-review', 'erratum', 'paratext', 'retraction'];

    function obrasDoOpenAlex(resultados) {
        const obras = [];
        (resultados || []).forEach(w => {
            const titulo = String((w && w.title) || '').replace(/<[^>]*>/g, '').trim();
            if (!titulo || TIPOS_OPENALEX_IGNORADOS.includes(w.type)) return;
            const loc = w.primary_location || {};
            obras.push({
                doi: normalizarDoi(w.doi),
                titulo,
                ano: parseInt(w.publication_year, 10) || 0,
                tipo: TIPOS_OPENALEX[w.type] || 'Outro',
                veiculo: String((loc.source && loc.source.display_name) || ''),
                openalex: String(w.id || '').split('/').pop()
            });
        });
        return obras.sort((a, b) => (b.ano - a.ano) || a.titulo.localeCompare(b.titulo));
    }

    // ---------------------------------------------------------------- fora do Lattes
    /**
     * Uma obra está no Lattes? entradas: [{ doi, titulo, texto, ano }] — titulo quando se sabe o
     * título da produção (Lattes novo, pela API); texto quando só se tem a referência inteira
     * (Lattes antigo, lido da página). Casa por DOI, por título (mesmaObra) ou pelo título da
     * obra contido na referência, com pelo menos 4 palavras.
     */
    function estaNoLattes(obra, entradas, doisDoLattes) {
        const d = normalizarDoi(obra.doi);
        if (d && doisDoLattes && doisDoLattes.has(d)) return true;
        const nt = normalizarTitulo(obra.titulo);
        const longo = palavras(obra.titulo).length >= 4;
        return (entradas || []).some(e => {
            if (e.doi && d && normalizarDoi(e.doi) === d) return true;
            if (e.titulo && mesmaObra({ titulo: e.titulo, ano: e.ano }, obra)) return true;
            if (longo && e.texto) {
                if (e.ano && obra.ano && Math.abs(e.ano - obra.ano) > 2) return false;
                return (' ' + normalizarTitulo(e.texto) + ' ').includes(' ' + nt + ' ');
            }
            return false;
        });
    }

    /**
     * O que está no DataCite e no OpenAlex e não está no Lattes. Uma obra do OpenAlex que já
     * aparece entre as do DataCite (o mesmo preprint, o mesmo conjunto de dados) não se repete.
     * @return {{ datacite: Array|null, openalex: Array|null }} null = fonte não consultada
     */
    function foraDoLattes(fontes, entradas) {
        const dois = new Set((entradas || []).map(e => normalizarDoi(e.doi)).filter(Boolean));
        const dc = fontes && Array.isArray(fontes.datacite) ? semRepeticao(fontes.datacite) : null;
        const oa = fontes && Array.isArray(fontes.openalex) ? semRepeticao(fontes.openalex) : null;
        const faltaDc = dc ? dc.filter(o => !estaNoLattes(o, entradas, dois)) : null;
        const faltaOa = oa ? oa.filter(o => !estaNoLattes(o, entradas, dois)
            && !(dc || []).some(x => mesmaObra(x, o) || (o.doi && (x.doisExtras || []).includes(o.doi)))) : null;
        return { datacite: faltaDc, openalex: faltaOa };
    }

    /** [{tipo, qtd}] do mais frequente ao menos frequente (empate: ordem alfabética). */
    function resumoPorTipo(obras) {
        const q = {};
        (obras || []).forEach(o => { q[o.tipo] = (q[o.tipo] || 0) + 1; });
        return Object.keys(q).map(tipo => ({ tipo, qtd: q[tipo] }))
            .sort((a, b) => b.qtd - a.qtd || a.tipo.localeCompare(b.tipo));
    }

    // ---------------------------------------------------------------- HTML
    function esc(s) {
        return String(s === undefined || s === null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function linkDoi(doi) {
        const d = normalizarDoi(doi);
        return d ? 'https://doi.org/' + d.split('/').map(encodeURIComponent).join('/').replace(/%2F/g, '/') : '';
    }

    /** Pílula do ODS: número no círculo da cor oficial e, com comNome, o nome curto. */
    function chipOdsHTML(n, comNome) {
        if (!NOMES[n]) return '';
        const cor = CORES[n];
        const dica = `ODS ${n} · ${NOMES[n]}: ${DESCRICOES[n]} (sugestão automática do OpenAlex)`;
        const num = `<b style="display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 3px; box-sizing: border-box; border-radius: 9px; background: ${cor}; color: #fff; font-size: 10.5px; font-weight: 700;">${n}</b>`;
        if (!comNome) return `<span class="lm-ods" title="${esc(dica)}" style="display: inline-flex;">${num}</span>`;
        return `<span class="lm-ods" title="${esc(dica)}" style="display: inline-flex; align-items: center; gap: 5px; box-sizing: border-box; height: 18px; padding: 0 8px 0 0; border-radius: 9px; background: ${cor}1A; border: 1px solid ${cor}59; color: #333; font-size: 11px; font-weight: 500; white-space: nowrap;">`
            + num + `<span>${esc(NOMES[n])}</span></span>`;
    }

    /** Linha de ODS sob as etiquetas de um artigo. */
    function linhaOdsHTML(ns) {
        if (!ns || !ns.length) return '';
        return '<span class="lm-ods-linha" style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 4px;">'
            + '<abbr title="Objetivos de Desenvolvimento Sustentável da ONU (Agenda 2030), sugeridos automaticamente pelo OpenAlex" style="font-size: 10px; font-weight: 700; letter-spacing: 0.04em; color: #888; text-decoration: none; margin-right: 2px; cursor: help;">ODS</abbr>'
            + ns.map(n => chipOdsHTML(n, true)).join('') + '</span>';
    }

    /**
     * Cartão dos ODS: uma linha por objetivo (número, nome, barra proporcional, artigos e %),
     * do mais ao menos frequente; a descrição oficial fica na dica. RU = LMReportUtils.
     */
    function cartaoOdsHTML(resumo, RU, opcoes) {
        if (!resumo || !RU) return '';
        const o = opcoes || {};
        const E = RU.ESTILO;
        const nota = `Sugestão automática do OpenAlex (classificador sobre título e resumo) para os artigos com DOI: ${resumo.comOds} de ${resumo.comDoi} têm algum ODS. Um artigo pode ter mais de um ODS; artigos sem DOI no Lattes ficam de fora.`;
        let corpo;
        if (!resumo.contagem.length) {
            corpo = `<div style="color: ${E.suave};">${resumo.comDoi ? `Nenhum dos ${resumo.comDoi} artigos com DOI tem ODS atribuído pelo OpenAlex.` : 'Nenhum artigo com DOI no currículo.'}</div>`;
        } else {
            const max = resumo.contagem[0].qtd;
            const base = Math.max(1, resumo.comDoi);
            corpo = '<div style="display: grid; grid-template-columns: auto minmax(120px, 1fr) minmax(60px, 2fr) auto; gap: 6px 10px; align-items: center;">'
                + resumo.contagem.map(c => {
                    const cor = CORES[c.n];
                    const dica = esc(`ODS ${c.n} · ${NOMES[c.n]}: ${DESCRICOES[c.n]}`);
                    return `<b title="${dica}" style="display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 5px; background: ${cor}; color: #fff; font-size: 12px;">${c.n}</b>`
                        + `<span title="${dica}" style="font-weight: 600; color: ${E.titulo}; font-size: 0.92em; line-height: 1.2;">${esc(NOMES[c.n])}</span>`
                        + `<span style="height: 8px; border-radius: 4px; background: #eef0f2; overflow: hidden;"><span style="display: block; height: 100%; width: ${Math.max(4, Math.round(100 * c.qtd / max))}%; background: ${cor};"></span></span>`
                        + `<span style="white-space: nowrap; text-align: right; font-size: 0.9em;"><b>${c.qtd}</b> <span style="color: ${E.suave};">${c.qtd === 1 ? 'artigo' : 'artigos'} · ${Math.round(100 * c.qtd / base)}%</span></span>`;
                }).join('')
                + '</div>'
                + `<div style="color: ${E.suave}; font-size: 0.82em; margin-top: 10px; line-height: 1.4;">${esc(O_QUE_SAO)} ${esc(nota)} Passe o mouse num objetivo para ler a descrição oficial.</div>`;
        }
        return RU.cartaoHTML({
            id: o.id || 'lm-ods-cartao', titulo: 'Objetivos de Desenvolvimento Sustentável (ODS)', dica: nota,
            direita: o.direita || (resumo.contagem.length ? `${resumo.comOds} de ${resumo.comDoi} artigos com DOI` : ''),
            corpo, recolhivel: o.recolhivel, aberto: o.aberto,
            dados: resumo.contagem.map(c => ({ ODS: c.n, Objetivo: NOMES[c.n], Artigos: c.qtd, 'Percentual dos artigos com DOI': Math.round(1000 * c.qtd / Math.max(1, resumo.comDoi)) / 10 }))
        });
    }

    /**
     * Cartão "Fora do Lattes": resumo por tipo e uma tabela por fonte (Ano · Obra · Tipo · Onde),
     * ordenada pelo tipo mais frequente e, dentro dele, do mais recente. fora = foraDoLattes(...) + { data }.
     */
    function cartaoForaDoLattesHTML(fora, RU, opcoes) {
        if (!fora || !RU) return '';
        const o = opcoes || {};
        const E = RU.ESTILO;
        const dc = fora.datacite || [], oa = fora.openalex || [];
        const total = dc.length + oa.length;
        const data = fora.data ? new Date(fora.data).toLocaleDateString('pt-BR') : '';
        const th = (t, extra) => `<th style="text-align: left; font-weight: 600; color: ${E.suave}; font-size: 0.85em; padding: 4px 8px; border-bottom: 2px solid ${E.borda}; white-space: nowrap;${extra || ''}">${t}</th>`;
        const td = (h, extra) => `<td style="padding: 6px 8px; border-bottom: 1px solid ${E.divisoria}; vertical-align: top;${extra || ''}">${h}</td>`;
        const tabela = (lista, onde) => {
            const ordemTipo = resumoPorTipo(lista).map(g => g.tipo);
            const linhas = lista.slice().sort((a, b) => ordemTipo.indexOf(a.tipo) - ordemTipo.indexOf(b.tipo) || (b.ano - a.ano) || a.titulo.localeCompare(b.titulo));
            return `<div style="overflow-x: auto;"><table style="width: 100%; border-collapse: collapse; font-size: 0.9em;">`
                + `<thead><tr>${th('Ano')}${th('Obra', ' width: 60%;')}${th('Tipo')}${th('Onde')}</tr></thead><tbody>`
                + linhas.map(x => {
                    const url = linkDoi(x.doi) || (/^https:\/\//.test(x.url || '') ? x.url : '');
                    const titulo = url ? `<a href="${esc(url)}" target="_blank" rel="noopener" style="color: #1565C0; text-decoration: none;">${esc(x.titulo)}</a>` : esc(x.titulo);
                    return '<tr>' + td(x.ano || '—', ' white-space: nowrap; color: ' + E.suave + ';') + td(titulo, ' line-height: 1.35;')
                        + td(`<span style="display: inline-block; padding: 1px 7px; border-radius: 9px; background: #f1f3f5; color: #444; font-size: 0.88em; white-space: nowrap;">${esc(x.tipo)}</span>`)
                        + td(`<span style="color: ${E.suave}; font-size: 0.9em;">${onde(x)}</span>`) + '</tr>';
                }).join('')
                + '</tbody></table></div>';
        };
        const secao = (titulo, n, html) => `<div style="font-weight: 700; color: ${E.titulo}; margin: 12px 0 2px;">${titulo} <span style="color: ${E.suave}; font-weight: 500;">(${n})</span></div>${html}`;
        const falhou = (lista, nome) => lista === null ? `<div style="color: ${E.suave}; font-size: 0.9em; margin-top: 6px;">${nome}: a consulta falhou; tenta de novo na próxima visita.</div>` : '';

        let corpo = `<div style="color: ${E.suave}; font-size: 0.88em; line-height: 1.4;">Obras ligadas ao ORCID do currículo que não encontramos no Lattes (por DOI ou título). Não entram nos indicadores, que contam só o Lattes: são o que falta cadastrar. Confira antes, a comparação é automática.</div>`;
        if (!total) corpo += `<div style="margin-top: 8px;">Nada fora do Lattes: tudo o que o DataCite e o OpenAlex ligam a este ORCID já está no currículo.</div>`;
        else {
            corpo += '<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;">'
                + resumoPorTipo(dc.concat(oa)).map(g => `<span style="display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 9px; border-radius: 11px; background: #f1f3f5; font-size: 0.85em;"><b>${g.qtd}</b> ${esc(g.qtd === 1 ? g.tipo.toLowerCase() : rotuloPlural(g.tipo))}</span>`).join('')
                + '</div>';
        }
        if (dc.length) corpo += secao('Repositórios abertos, pelo DataCite', dc.length,
            tabela(dc, x => [esc(x.repositorio), x.versoes > 1 ? `${x.versoes} versões` : '', esc(x.licenca)].filter(Boolean).join(' · ')));
        if (oa.length) corpo += secao('Outras publicações, pelo OpenAlex', oa.length, tabela(oa, x => esc(x.veiculo) || '—'));
        corpo += falhou(fora.datacite, 'DataCite') + falhou(fora.openalex, 'OpenAlex');
        const dados = dc.map(x => ({ Fonte: 'DataCite', Ano: x.ano, Tipo: x.tipo, Titulo: x.titulo, DOI: x.doi, Onde: x.repositorio }))
            .concat(oa.map(x => ({ Fonte: 'OpenAlex', Ano: x.ano, Tipo: x.tipo, Titulo: x.titulo, DOI: x.doi, Onde: x.veiculo })));
        return RU.cartaoHTML({
            id: o.id || 'lm-fora-lattes', titulo: `Fora do Lattes (${total})`,
            dica: 'Consulta online opcional (⚙): DataCite e OpenAlex pelo ORCID do currículo.',
            direita: data ? 'consultado em ' + data : '', corpo, recolhivel: true, aberto: o.aberto !== undefined ? o.aberto : total > 0,
            dados
        });
    }

    /** "Conjunto de dados" -> "conjuntos de dados", "Artigo" -> "artigos" (rótulos do resumo por tipo). */
    function rotuloPlural(tipo) {
        const t = String(tipo || '').toLowerCase();
        const especiais = { 'conjunto de dados': 'conjuntos de dados', 'capítulo de livro': 'capítulos de livro', 'trabalho em evento': 'trabalhos em evento',
            'resumo em evento': 'resumos em evento', 'tese ou dissertação': 'teses ou dissertações', 'artigo de revisão': 'artigos de revisão',
            'artigo de dados': 'artigos de dados', 'apresentação de trabalho': 'apresentações de trabalho', 'outra produção técnica': 'outras produções técnicas',
            'projeto em repositório aberto': 'projetos em repositório aberto', 'pré-registro': 'pré-registros', 'material suplementar': 'materiais suplementares',
            'relatório': 'relatórios', 'software': 'softwares', 'outro': 'outros' };
        if (especiais[t]) return especiais[t];
        return t.endsWith('s') ? t : t + 's';
    }

    raiz.LMFontesExternas = {
        ODS: { NOMES, DESCRICOES, CORES, O_QUE_SAO, PONTUACAO_MINIMA },
        VALIDADE_DIAS: 30,
        odsDoOpenAlex, odsAceitos, odsDaPublicacao, contarOds, juntarMapasOds,
        normalizarDoi, normalizarTitulo, titulosIguais, mesmaObra, semRepeticao,
        tipoDataCite, repositorioDataCite, obrasDoDataCite, obrasDoOpenAlex,
        estaNoLattes, foraDoLattes, resumoPorTipo, rotuloPlural,
        chipOdsHTML, linhaOdsHTML, cartaoOdsHTML, cartaoForaDoLattesHTML
    };
})(typeof window !== 'undefined' ? window : globalThis);
