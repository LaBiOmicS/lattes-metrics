/**
 * lattes_api.js - Leitor do novo Lattes (busca-cv-lattes.cnpq.br, 2026)
 *
 * O novo Lattes é um aplicativo Angular: a página chega vazia e os dados vêm da
 * API pública do CNPq (busca-cv-lattes-api.cnpq.br/busca-textual-api/v1/
 * busca-curriculo/cv/<idLattes>/...), sem captcha. Este módulo converte as
 * respostas dessa API para os MESMOS formatos que lattes_parser.js extrai do HTML
 * do Lattes antigo (publicações, orientações, patentes, eventos, citações
 * declaradas, identificação, titulação). Com isso relatórios, banco, métricas,
 * discentes e quadriênios funcionam sem saber de qual Lattes o CV veio.
 *
 * Funções puras (testadas em tests/lattes_api.test.js); quem busca e desenha é
 * lattes_novo.js. A API entrega mais que o HTML antigo: o ID Lattes de cada
 * coautor e orientando que tem CV, o que deixa a ordem de autoria e o casamento
 * de discentes exatos.
 */
(function (raiz) {
    'use strict';

    const API = 'https://busca-cv-lattes-api.cnpq.br/busca-textual-api/v1/busca-curriculo/cv/';

    // Nomes de categoria de orientação como o Lattes antigo escreve (são chaves
    // usadas no banco: 'Tese de doutorado', 'Dissertação de mestrado' etc.).
    const CATEGORIAS = {
        'TESE DE DOUTORADO': 'Tese de doutorado',
        'DISSERTACAO DE MESTRADO': 'Dissertação de mestrado',
        'SUPERVISAO DE POS-DOUTORADO': 'Supervisão de pós-doutorado',
        'TRABALHO DE CONCLUSAO DE CURSO DE GRADUACAO': 'Trabalho de conclusão de curso de graduação',
        'INICIACAO CIENTIFICA': 'Iniciação científica',
        'ORIENTACOES DE OUTRA NATUREZA': 'Orientações de outra natureza',
        'MONOGRAFIA DE CONCLUSAO DE CURSO DE APERFEICOAMENTO/ESPECIALIZACAO': 'Monografia de conclusão de curso de aperfeiçoamento/especialização'
    };

    function parser() {
        return raiz.LattesMetricsParser || null;
    }

    function semAcento(t) {
        return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
    }

    // A API devolve entidades HTML soltas nos nomes ("TANAKA&#09").
    function limpar(t) {
        let s = String(t == null ? '' : t);
        const p = parser();
        if (p && p.decodificarEntidades) s = p.decodificarEntidades(s);
        // o que sobrar (entidade numérica sem ";", como vem da API) também
        s = s.replace(/&#(\d+);?/g, (m, n) => String.fromCharCode(parseInt(n, 10))).replace(/&amp;/g, '&');
        return s.replace(/\s+/g, ' ').trim();
    }

    function inteiro(v) {
        const n = parseInt(v, 10);
        return isNaN(n) ? NaN : n;
    }

    function issnFormatado(v) {
        const s = String(v || '').replace(/[^0-9Xx]/g, '').toUpperCase();
        return s.length === 8 ? s.slice(0, 4) + '-' + s.slice(4) : '';
    }

    function doiDe(...candidatos) {
        for (const c of candidatos) {
            const m = String(c || '').match(/10\.\d{4,9}\/[^\s"'<>]+/);
            if (m) return m[0].replace(/[.,;]+$/, '');
        }
        return '';
    }

    // ID Lattes (16 dígitos) a partir do endereço da página: /curriculo/<id>
    function idDaUrl(url) {
        const m = String(url || '').match(/\/curriculo\/(\d{16})(?:[/?#]|$)/);
        return m ? m[1] : '';
    }

    function citacoesDaBase(citacoes, codigo) {
        const c = (Array.isArray(citacoes) ? citacoes : []).find(x => x && x.codBaseBibliografica === codigo);
        const n = c ? parseInt(c.nroCitacoes, 10) : NaN;
        return isNaN(n) ? 0 : n;
    }

    function ehArtigo(p) {
        return p && semAcento(p.subTipoproducao).startsWith('ARTIGOS COMPLETOS PUBLICADOS EM PERIODICOS');
    }

    /**
     * Artigos completos -> formato de LattesMetricsParser.lerPublicacao.
     * opcoes.idLattes: o pesquisador (acha a própria posição pelo nroIdCnpq)
     * opcoes.apelidos: nomes em citações, para quando o coautor não traz o ID
     * opcoes.jcrAlto / opcoes.jcrBaixo: limiares (não usados aqui; a faixa é da página)
     */
    function artigos(producoes, opcoes) {
        const op = opcoes || {};
        const p = parser();
        const gc = (p && p.AUTORES_GRANDE_COLABORACAO) || 21;
        return (Array.isArray(producoes) ? producoes : []).filter(ehArtigo).map(x => {
            const coautores = (Array.isArray(x.coautores) ? x.coautores : [])
                .map(c => ({ nome: limpar(c && c.nomeCitacaoBibliografica), id: (c && c.nroIdCnpq) || null }))
                .filter(c => c.nome);
            const etAl = coautores.some(c => /^et\.? ?al/i.test(c.nome) || /COLLABORATION/i.test(c.nome));
            const autores = coautores.filter(c => !/^et\.? ?al/i.test(c.nome)).map(c => c.nome);
            const ids = coautores.filter(c => !/^et\.? ?al/i.test(c.nome)).map(c => c.id);

            let ordem = op.idLattes ? ids.indexOf(String(op.idLattes)) + 1 : 0;
            if (ordem <= 0 && p && p._ordemDoAutor) ordem = p._ordemDoAutor(autores, '', op.apelidos);
            if (!ordem || ordem < 1) ordem = -1;

            const titulo = limpar(x.tituloProducao);
            const periodico = limpar(x.nmePeriodico || x.tituloPeriodicoPublic);
            const ano = inteiro(x.anoProducao);
            const comp = x.complementos || {};
            const vol = limpar(x.numeroVolume), fasc = limpar(x.numeroFasciculo);
            const pi = limpar(x.numeroPaginaInicial), pf = limpar(x.numeroPaginaFinal);
            const jcr = x.vlrImpacto != null && !isNaN(parseFloat(x.vlrImpacto)) && parseFloat(x.vlrImpacto) > 0
                ? String(x.vlrImpacto) : null;

            let ref = autores.join('; ') + (etAl ? '; et al.' : '') + '. ' + titulo + '. ' + periodico;
            if (vol) ref += ', v. ' + vol;
            if (fasc) ref += ', n. ' + fasc;
            if (pi) ref += ', p. ' + pi + (pf ? '-' + pf : '');
            if (!isNaN(ano)) ref += ', ' + ano;
            ref += '.';

            const hasEtAl = etAl || autores.length >= gc;
            return {
                year: ano,
                issn: issnFormatado(x.codIssn || comp.issnIsbn),
                journalName: periodico,
                paperTitle: titulo,
                impactFactor: jcr,
                jcrYear: jcr ? (x.anoJcr || null) : null,
                wosCitations: citacoesDaBase(x.citacoes, 1),
                scopusCitations: citacoesDaBase(x.citacoes, 3),
                hasEtAl: hasEtAl,
                isFirstAuthor: ordem === 1,
                isLastAuthor: !hasEtAl && autores.length > 1 && ordem === autores.length,
                authorCount: hasEtAl ? Math.max(autores.length, gc) : autores.length,
                authorRank: ordem,
                authors: autores,
                authorIds: ids,
                doi: doiDe(x.urlProducao, comp.homepage),
                reference: ref,
                seqProducao: x.seqProducao,
                _fonte: 'lattes-api'
            };
        });
    }

    // Orientações -> { inCourse: {cat: n}, concluded: {cat: [anos]}, raw: [...] }
    // (formato de LattesMetricsParser.lerOrientacoes; raw ganha student/studentId).
    function orientacoes(lista) {
        const fora = { inCourse: {}, concluded: {}, raw: [] };
        (Array.isArray(lista) ? lista : []).forEach(o => {
            if (!o) return;
            const tipo = limpar(o.tipoProducao || o.codTipoProducao);
            let cat = CATEGORIAS[semAcento(tipo)] || tipo;
            if (!cat) return;
            if (o.tpoOrientacao && o.tpoOrientacao !== 'ORIENTADOR_PRINCIPAL') cat += ' (Coorientador)';
            const concluida = semAcento(o.tipoOrientacao) === 'CONCLUIDA';
            const ano = inteiro(o.anoProducao);
            const nome = limpar(o.nomeOrientado);
            const titulo = limpar(o.tituloProducao);
            const inst = limpar(o.nomeInstituicaoTese);
            const curso = limpar(o.curso);
            if (concluida) {
                (fora.concluded[cat] = fora.concluded[cat] || []).push(ano);
            } else {
                fora.inCourse[cat] = (fora.inCourse[cat] || 0) + 1;
            }
            const partes = [nome, titulo];
            partes.push(concluida ? String(isNaN(ano) ? '' : ano) : (isNaN(ano) ? '' : 'Início: ' + ano));
            partes.push(tipo + (curso ? ' (' + curso + ')' : '') + (inst ? ' - ' + inst : ''));
            fora.raw.push({
                category: cat,
                status: concluida ? 'Concluída' : 'Em andamento',
                year: concluida ? ano : NaN,
                area: curso,
                institution: inst,
                student: nome,
                studentId: o.idOrientado || null,
                reference: partes.filter(Boolean).join('. ') + '.'
            });
        });
        return fora;
    }

    // Patentes e registros -> formato de LattesMetricsParser.lerPatentes
    function patentes(lista) {
        return (Array.isArray(lista) ? lista : []).filter(Boolean).map(p => {
            const data = p.dataRegistro ? new Date(p.dataRegistro) : null;
            const ano = data && !isNaN(data) ? data.getUTCFullYear() : inteiro(p.anoProducao);
            const status = limpar(p.tpoProducao) || 'Registro';
            return {
                currentStatus: status,
                year: ano,
                allStages: data && !isNaN(data) ? [{ status: status, date: data, year: ano }] : [],
                registro: limpar(p.numeroRegistro),
                reference: [limpar(p.tituloProducao), limpar(p.institutoDeRegistro), limpar(p.numeroRegistro), isNaN(ano) ? '' : String(ano)]
                    .filter(Boolean).join('. ')
            };
        });
    }

    // Eventos -> formato de LattesMetricsParser.lerEventos
    function eventos(lista) {
        return (Array.isArray(lista) ? lista : []).filter(Boolean).map(e => ({
            year: inteiro(e.anoProducao),
            type: limpar(e.tipoEvento) || 'Participação',
            reference: [limpar(e.nomeEvento), limpar(e.tituloProducao), e.anoProducao].filter(Boolean).join('. ')
        })).filter(e => !isNaN(e.year));
    }

    // Citações declaradas no CV -> formato de extractDeclaredCitations (content.js)
    function citacoesDeclaradas(lista) {
        const fora = { wosCitations: '', wosHIndex: '', scopusCitations: '', scopusHIndex: '' };
        (Array.isArray(lista) ? lista : []).forEach(c => {
            const base = semAcento(c && c.nomeBase);
            const cit = c && c.nroCitacoes != null ? String(c.nroCitacoes) : '';
            const h = c && c.nroIndiceH != null ? String(c.nroIndiceH) : '';
            if (base.includes('WEB OF SCIENCE')) { fora.wosCitations = cit; fora.wosHIndex = h; }
            else if (base.includes('SCOPUS')) { fora.scopusCitations = cit; fora.scopusHIndex = h; }
        });
        return fora;
    }

    // estrutura (cvdoc) + uri -> nameLink (formato de lerIdentificacao) e apelidos
    function identificacao(estrutura, uris, idLattes) {
        let cv = {};
        try { cv = typeof estrutura.cvdoc === 'string' ? JSON.parse(estrutura.cvdoc) : (estrutura.cvdoc || {}); }
        catch (e) { cv = {}; }
        const dg = cv['DADOS-GERAIS'] || {};
        const id = String(cv['NUMERO-IDENTIFICADOR'] || idLattes || '');
        const rid = (Array.isArray(uris) ? uris : []).find(u => u && semAcento(u.nomeBase).includes('WEB OF SCIENCE') && u.txtUriPesquisadorBase);
        const orcid = String(dg['ORCID-ID'] || '').match(/\d{4}-\d{4}-\d{4}-\d{3}[\dXx]/);
        const p = parser();
        const citacoes = String(dg['NOME-EM-CITACOES-BIBLIOGRAFICAS'] || '');
        const da = String(cv['DATA-ATUALIZACAO'] || '');
        return {
            name: limpar(dg['NOME-COMPLETO']),
            link: id ? 'http://lattes.cnpq.br/' + id : '',
            researcherIdLink: rid ? rid.txtUriPesquisadorBase : '',
            fellowshipText: '',
            fellowshipString: '',
            orcid: orcid ? orcid[0].toUpperCase() : '',
            apelidos: p && p._apelidosDoTexto ? p._apelidosDoTexto(citacoes) : citacoes.split(';').map(s => s.trim()).filter(Boolean),
            atualizadoEm: /^\d{8}$/.test(da) ? `${da.slice(0, 2)}/${da.slice(2, 4)}/${da.slice(4)}` : ''
        };
    }

    // Seção "formacao" (XML) -> maior titulação concluída { nivel: 'D'|'M'|'E'|'G', ano }
    function titulacao(xml) {
        const t = String(xml || '');
        const NIVEIS = [['DOUTORADO', 'D'], ['MESTRADO', 'M'], ['MESTRADO-PROFISSIONALIZANTE', 'M'], ['ESPECIALIZACAO', 'E'], ['GRADUACAO', 'G']];
        const attr = (tag, nome) => { const m = tag.match(new RegExp('\\b' + nome + '="([^"]*)"')); return m ? m[1] : ''; };
        for (const [tagNome, nivel] of NIVEIS) {
            const re = new RegExp('<' + tagNome + '\\s[^>]*>', 'g');
            let melhor = null, m;
            while ((m = re.exec(t)) !== null) {
                const tag = m[0];
                const obt = inteiro(attr(tag, 'ANO-DE-OBTENCAO-DO-TITULO'));
                const concl = inteiro(attr(tag, 'ANO-DE-CONCLUSAO'));
                const status = attr(tag, 'STATUS-DO-CURSO');
                if (status !== 'CONCLUIDO' && isNaN(obt)) continue;
                const ano = !isNaN(obt) ? obt : concl;
                if (isNaN(ano)) continue;
                if (!melhor || ano < melhor.ano) melhor = { nivel, ano };
            }
            if (melhor) return melhor;
        }
        return null;
    }

    raiz.LattesMetricsApi = {
        API: API,
        CATEGORIAS: CATEGORIAS,
        idDaUrl: idDaUrl,
        artigos: artigos,
        orientacoes: orientacoes,
        patentes: patentes,
        eventos: eventos,
        citacoesDeclaradas: citacoesDeclaradas,
        identificacao: identificacao,
        titulacao: titulacao,
        // expostas para teste
        _issnFormatado: issnFormatado,
        _doiDe: doiDe,
        _limpar: limpar
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = raiz.LattesMetricsApi;
})(typeof window !== 'undefined' ? window : globalThis);
