// Programas (PPG ou grupo de pesquisa) e a avaliação deles. Puro: não toca em
// chrome.*, DOM nem storage. Depende de LMReportUtils (valorDoCalculo,
// criterioPorDocente, quadrienioDe, anosDoQuadrienio, mediana, nivelDaOrientacao,
// _programaDaOrientacao), carregado antes.
//
// Um programa é um registro próprio (lm_programa:<id>), não mais uma etiqueta
// gravada em cada CV:
//   { id, nome, sigla, tipo: 'ppg'|'grupo', area: slug da área CAPES,
//     cursos: ['programa|instituicao' normalizados] (orientações que contam),
//     membros: [{ chave: 'id:<lattesId>'|'nm:<nome>', nome, categoria, inicio, fim }],
//     metas: { 'item|nome': número }, criado, atualizado }
//
// Regras da avaliação:
//  - indicador por docente usa o CV inteiro de cada docente: artigo assinado por
//    vários docentes conta para cada um (como "% de DP com X" na ficha); totais do
//    programa contam cada artigo uma vez (chaveArtigo);
//  - entram só os anos de vínculo do docente no quadriênio, e as taxas por ano
//    dividem pelos anos de vínculo decorridos, não pelo quadriênio inteiro;
//  - orientações de mestrado/doutorado contam só nos cursos do programa, quando
//    o programa os define;
//  - três referências, nunca inventadas: o limiar da ficha (critério por docente
//    ou valor do programa), a meta do coordenador e os outros programas da mesma
//    área salvos no banco (percentil, com 3 ou mais programas).
(function (raiz) {
    'use strict';

    const RU = () => raiz.LMReportUtils;

    const CATEGORIAS = { permanente: 'Permanente', colaborador: 'Colaborador', visitante: 'Visitante' };
    const TIPOS = { ppg: 'Programa de pós-graduação', grupo: 'Grupo de pesquisa' };
    const PREFIXO = 'lm_programa:';
    const MIN_PROGRAMAS_PARES = 3;

    const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const ano = (v) => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };
    const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);

    // ---------------------------------------------------------------------
    // Identidade
    function chaveMembro(cv) {
        if (!cv) return '';
        const id = String(cv.lattesId || '').trim();
        if (/^\d{16}$/.test(id)) return 'id:' + id;
        const n = norm(cv.name || cv.nome);
        return n ? 'nm:' + n : '';
    }

    // Mesma regra de LMDBTools._chaveArtigo (e de tools/ler_backup.py): o DOI manda;
    // sem ele, título normalizado + ano.
    function chaveArtigo(pub) {
        if (!pub) return '';
        const doi = String(pub.doi || '').trim().toLowerCase();
        if (doi) return 'doi:' + doi;
        const titulo = String(pub.paperTitle || pub.title || '')
            .replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\$\$[\s\S]*?\$\$/g, ' ')
            .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        return titulo ? 'tt:' + titulo + '|' + (pub.year || '') : '';
    }

    function chaveCurso(programa, instituicao) {
        return norm(programa) + '|' + norm(instituicao);
    }

    function gerarId(nome, existentes) {
        const base = (norm(nome).replace(/ /g, '-') || 'programa').slice(0, 40);
        const usados = new Set(existentes || []);
        let id = base, i = 2;
        while (usados.has(id)) id = base + '-' + (i++);
        return id;
    }

    // ---------------------------------------------------------------------
    // Registro
    function normalizarMembro(m) {
        if (!m || !m.chave) return null;
        const inicio = ano(m.inicio), fim = ano(m.fim);
        return {
            chave: String(m.chave),
            nome: String(m.nome || ''),
            categoria: CATEGORIAS[m.categoria] ? m.categoria : 'permanente',
            inicio: inicio, fim: (fim !== null && inicio !== null && fim < inicio) ? inicio : fim
        };
    }

    function normalizarPrograma(p) {
        const q = p || {};
        const membros = [];
        (Array.isArray(q.membros) ? q.membros : []).forEach(m => {
            const n = normalizarMembro(m);
            if (n && !membros.some(x => x.chave === n.chave)) membros.push(n);
        });
        const metas = {};
        Object.keys(q.metas || {}).forEach(k => { const v = num(q.metas[k]); if (v !== null) metas[k] = v; });
        return {
            id: String(q.id || ''),
            nome: String(q.nome || q.id || 'Programa'),
            sigla: String(q.sigla || ''),
            tipo: TIPOS[q.tipo] ? q.tipo : 'ppg',
            area: String(q.area || ''),
            cursos: Array.isArray(q.cursos) ? [...new Set(q.cursos.map(String).filter(Boolean))] : [],
            membros, metas,
            criado: q.criado || null,
            atualizado: q.atualizado || null
        };
    }

    function chaveDeArmazenamento(id) { return PREFIXO + id; }

    // Migração: os IDs gravados nos CVs (customId, idPeriodos, idCategorias) viram
    // programas. Devolve [programa]; não altera os CVs.
    function programasDosIds(cvs) {
        const porId = new Map();
        (Array.isArray(cvs) ? cvs : []).forEach(cv => {
            if (!cv || cv.isProcesso || cv.processId) return;
            const chave = chaveMembro(cv);
            if (!chave) return;
            String(cv.customId || '').split(',').map(s => s.trim()).filter(Boolean).forEach(id => {
                const p = porId.get(id) || { id: gerarId(id, []), nome: id, sigla: id, tipo: 'ppg', membros: [] };
                const per = (cv.idPeriodos && cv.idPeriodos[id]) || {};
                const cat = cv.idCategorias && cv.idCategorias[id];
                p.membros.push({ chave, nome: cv.name || '', categoria: cat || 'permanente', inicio: per.inicio, fim: per.fim });
                porId.set(id, p);
            });
        });
        const ids = [];
        return [...porId.values()].map(p => {
            p.id = gerarId(p.nome, ids); ids.push(p.id);
            return normalizarPrograma(p);
        });
    }

    // Cursos (programa + instituição) em que os CVs dados orientam mestrado/doutorado:
    // a lista que o coordenador marca para dizer quais orientações são do programa.
    function cursosDosCvs(cvs) {
        const porChave = new Map();
        (Array.isArray(cvs) ? cvs : []).forEach(cv => {
            const raw = (cv && cv.supervisions && Array.isArray(cv.supervisions.raw)) ? cv.supervisions.raw : [];
            raw.forEach(s => {
                const p = s && RU()._programaDaOrientacao(s);
                if (!p) return;
                const k = chaveCurso(p.programa, p.instituicao);
                const r = porChave.get(k) || { chave: k, programa: p.programa, instituicao: p.instituicao, orientacoes: 0, docentes: new Set() };
                r.orientacoes++;
                r.docentes.add(chaveMembro(cv));
                porChave.set(k, r);
            });
        });
        return [...porChave.values()].map(r => Object.assign(r, { docentes: r.docentes.size }))
            .sort((a, b) => b.docentes - a.docentes || b.orientacoes - a.orientacoes);
    }

    // ---------------------------------------------------------------------
    // Tempo
    function quadrienioAtual(hoje) {
        const d = hoje instanceof Date ? hoje : new Date();
        return RU().quadrienioDe(d.getFullYear());
    }

    function quadrienioAnterior(q) { return { ini: q.ini - 4, fim: q.fim - 4 }; }

    // Vínculo de um membro dentro do quadriênio q: anos (inteiros) do vínculo e
    // anos decorridos até hoje (fração do ano corrente, como anosDoQuadrienio).
    // null quando não há vínculo no quadriênio ou ele ainda não começou.
    function vinculoNoQuadrienio(membro, q, hoje) {
        const d = hoje instanceof Date ? hoje : new Date();
        const anoHoje = d.getFullYear();
        const ini = Math.max(q.ini, membro.inicio === null || membro.inicio === undefined ? q.ini : membro.inicio);
        const fim = Math.min(q.fim, membro.fim === null || membro.fim === undefined ? q.fim : membro.fim);
        if (ini > fim || ini > anoHoje) return null;
        const total = fim - ini + 1;
        let decorridos;
        if (fim < anoHoje) decorridos = total;
        else {
            const inicioAno = new Date(anoHoje, 0, 1).getTime(), fimAno = new Date(anoHoje + 1, 0, 1).getTime();
            decorridos = Math.max(0.25, (anoHoje - ini) + (d.getTime() - inicioAno) / (fimAno - inicioAno));
        }
        return { ini, fim, total, decorridos: Math.min(decorridos, total), ativoHoje: fim >= anoHoje };
    }

    // ---------------------------------------------------------------------
    // O CV de um docente como o programa o vê no intervalo do vínculo
    function orientacoesDoPrograma(sup, cursos) {
        const s = sup || {};
        if (!Array.isArray(cursos) || !cursos.length) return s;
        const aceitos = new Set(cursos);
        const pos = (cat) => { const n = RU().nivelDaOrientacao(cat); return n === 'mestrado' || n === 'doutorado'; };
        const raw = (Array.isArray(s.raw) ? s.raw : []).filter(x => {
            if (!x || !pos(x.category)) return true;
            const p = RU()._programaDaOrientacao(x);
            return !!p && aceitos.has(chaveCurso(p.programa, p.instituicao));
        });
        const concluded = {}, inCourse = {};
        Object.keys(s.concluded || {}).forEach(k => { if (!pos(k)) concluded[k] = s.concluded[k]; });
        Object.keys(s.inCourse || {}).forEach(k => { if (!pos(k)) inCourse[k] = s.inCourse[k]; });
        raw.forEach(x => {
            if (!x || !pos(x.category)) return;
            if (/andamento/i.test(String(x.status || ''))) inCourse[x.category] = (inCourse[x.category] || 0) + 1;
            else (concluded[x.category] = concluded[x.category] || []).push(ano(x.year));
        });
        return Object.assign({}, s, { raw, concluded, inCourse });
    }

    function fonteDoDocente(cv, vinculo, cursos) {
        const dentro = (v) => { const y = ano(v); return y !== null && y >= vinculo.ini && y <= vinculo.fim; };
        const sup = orientacoesDoPrograma(cv.supervisions, cursos);
        const concluded = {};
        Object.keys(sup.concluded || {}).forEach(k => { concluded[k] = Array.isArray(sup.concluded[k]) ? sup.concluded[k].filter(dentro) : sup.concluded[k]; });
        return Object.assign({}, cv, {
            publications: (cv.publications || []).filter(p => p && dentro(p.year)),
            rawPatents: (cv.rawPatents || []).filter(p => p && dentro(p.year)),
            supervisions: Object.assign({}, sup, {
                concluded,
                inCourse: vinculo.ativoHoje ? (sup.inCourse || {}) : {},
                raw: (sup.raw || []).filter(x => x && (/andamento/i.test(String(x.status || '')) ? vinculo.ativoHoje : dentro(x.year)))
            })
        });
    }

    // Docentes do programa no quadriênio: os membros com CV no banco e vínculo nele.
    // DP = permanentes; quem não marcou nenhum permanente avalia todos (com aviso).
    function docentesNoQuadrienio(prog, cvsPorChave, q, hoje) {
        const todos = [];
        const semCv = [];
        prog.membros.forEach(m => {
            const cv = cvsPorChave.get(m.chave);
            if (!cv) { semCv.push(m); return; }
            const v = vinculoNoQuadrienio(m, q, hoje);
            if (!v) return;
            todos.push({ membro: m, cv, vinculo: v, fonte: fonteDoDocente(cv, v, prog.cursos),
                         hWos: num(cv.wosHIndex), nome: cv.name || m.nome || m.chave });
        });
        const dp = todos.filter(d => d.membro.categoria === 'permanente');
        return { docentes: dp.length ? dp : todos, todos, soPermanentes: dp.length > 0, semCv };
    }

    function mapaDeCvs(cvs) {
        const m = new Map();
        (Array.isArray(cvs) ? cvs : []).forEach(cv => {
            const k = chaveMembro(cv);
            if (!k) return;
            const ja = m.get(k);
            // o CV mais completo vence (o salvo depois, com mais artigos)
            if (!ja || ((cv.publications || []).length > (ja.publications || []).length)) m.set(k, cv);
        });
        return m;
    }

    // ---------------------------------------------------------------------
    // Cálculo de um indicador
    function valorDoDocente(d, calc) {
        const v = RU().valorDoCalculo(d.fonte, calc, d.vinculo.ini, d.vinculo.fim, d.vinculo.decorridos, d.hWos);
        return (v === null || v === undefined || isNaN(v)) ? null : v;
    }

    const BASES_ARTIGO = ['artigos', 'artigos_qualis', 'artigos_quartil_sjr', 'artigos_jcr'];

    // Valor do programa a partir dos valores por docente (agregação da ficha).
    function valorDoPrograma(calc, docentes, vals, q, anosPrograma) {
        const c = calc || {};
        const validos = vals.filter(v => v !== null);
        if (!validos.length) return { valor: null, unidade: '' };
        const lim = num(c.limiar);
        switch (c.agregacao) {
            case 'mediana_por_dp': return { valor: RU().mediana(validos), unidade: 'mediana por DP' };
            case 'max_por_dp': return { valor: Math.max(...validos), unidade: 'maior valor entre os DP' };
            case 'pct_dp_atingem': return lim === null ? { valor: null, unidade: '' } : { valor: 100 * validos.filter(v => v >= lim).length / validos.length, unidade: '% dos DP', pct: true };
            case 'pct_dp_acima': return lim === null ? { valor: null, unidade: '' } : { valor: 100 * validos.filter(v => v > lim).length / validos.length, unidade: '% dos DP', pct: true };
            case 'total_programa': {
                if (c.base === 'pct_artigos_discente' || BASES_ARTIGO.includes(c.base)) {
                    // cada artigo uma vez; para % com discente, a cópia que tem a marcação
                    const mapa = new Map();
                    docentes.forEach(d => (d.fonte.publications || []).forEach(p => {
                        const k = chaveArtigo(p) || p;
                        const ja = mapa.get(k);
                        if (!ja || (!Array.isArray(ja.discentes) && Array.isArray(p.discentes)) || (Array.isArray(p.discentes) && p.discentes.length && !(ja.discentes || []).length)) mapa.set(k, p);
                    }));
                    const v = RU().valorDoCalculo({ publications: [...mapa.values()] }, c, q.ini, q.fim, anosPrograma, null);
                    return c.base === 'pct_artigos_discente'
                        ? { valor: v, unidade: '% dos artigos do programa', pct: true }
                        : { valor: v, unidade: 'total do programa' };
                }
                return { valor: validos.reduce((s, v) => s + v, 0), unidade: 'total do programa' };
            }
            default: return { valor: validos.reduce((s, v) => s + v, 0) / validos.length, unidade: 'média por DP' };
        }
    }

    const ehTeto = (c) => !!(c && (c.teto || c.agregacao === 'max_por_dp'));
    const comparar = (v, alvo, teto) => (v === null || alvo === null) ? '' : (teto ? (v <= alvo ? 'ok' : 'abaixo') : (v >= alvo ? 'ok' : 'abaixo'));

    // Quanto falta a um docente para o critério até o fim do vínculo no quadriênio,
    // e o valor projetado no ritmo atual. Só para critérios de mínimo sobre contagens.
    function projecaoDoDocente(calc, cr, d, valor) {
        if (!cr || valor === null) return { projetado: null, falta: null };
        const v = d.vinculo;
        const contagem = !['h_wos', 'pct_artigos_discente', 'orient_andamento'].includes(calc.base);
        if (!contagem) return { projetado: valor, falta: null };   // índice h, %, em andamento: não acumulam
        const fator = v.decorridos > 0 ? v.total / v.decorridos : 1;
        const projetado = calc.por_ano ? valor : valor * fator;
        if (ehTeto(calc)) return { projetado, falta: null };
        const feitos = calc.por_ano ? valor * v.decorridos : valor;
        const necessarios = calc.por_ano ? cr.lim * v.total : cr.lim;
        let falta = Math.max(0, necessarios - feitos);
        if (cr.op === '>' && falta === 0 && !cr.atende(valor)) falta = 1;
        falta = calc.pesos ? Math.round(falta * 10) / 10 : Math.ceil(falta - 1e-9);
        return { projetado, falta };
    }

    function percentil(valor, outros, teto) {
        const xs = outros.filter(v => v !== null && v !== undefined && !isNaN(v));
        if (valor === null || xs.length + 1 < MIN_PROGRAMAS_PARES) return null;
        const abaixo = xs.filter(v => teto ? v > valor : v < valor).length;
        const iguais = xs.filter(v => v === valor).length;
        return { percentil: Math.round(100 * (abaixo + 0.5 * iguais) / xs.length), n: xs.length };
    }

    // Uma linha de indicador para o programa em q (e o anterior, para a tendência).
    function avaliarIndicador(ind, ctx) {
        const c = ind.calculo || {};
        const cr = RU().criterioPorDocente(ind);
        const lim = num(c.limiar);
        const teto = ehTeto(c);
        const porDocente = ctx.atual.docentes.map(d => {
            const valor = valorDoDocente(d, c);
            const dAnt = ctx.anterior.porChave.get(d.membro.chave);
            const anterior = dAnt ? valorDoDocente(dAnt, c) : null;
            const atende = (cr && valor !== null) ? cr.atende(valor) : null;
            return Object.assign({ chave: d.membro.chave, nome: d.nome, categoria: d.membro.categoria, valor, anterior, atende },
                projecaoDoDocente(c, cr, d, valor));
        });
        const vals = porDocente.map(x => x.valor);
        const programa = valorDoPrograma(c, ctx.atual.docentes, vals, ctx.q, ctx.anosAtual);
        const valsAnt = ctx.anterior.docentes.map(d => valorDoDocente(d, c));
        const programaAnterior = valorDoPrograma(c, ctx.anterior.docentes, valsAnt, ctx.qAnterior, 4);
        const avaliados = porDocente.filter(x => x.atende !== null);
        // a ficha fixa o valor do programa só em médias/medianas/máximos com limiar
        const limiarDoPrograma = (lim !== null && ['media_por_dp', 'mediana_por_dp', 'max_por_dp'].includes(c.agregacao || 'media_por_dp')) ? lim : null;
        const meta = num(ctx.metas[RU().chaveIndicadorFicha(ind)]);
        const pares = ctx.pares ? percentil(programa.valor, ctx.pares.map(p => p(ind)), teto) : null;
        return {
            ind, chave: RU().chaveIndicadorFicha(ind), criterio: cr, teto,
            porDocente, programa, programaAnterior,
            atendem: cr ? avaliados.filter(x => x.atende).length : null,
            avaliados: cr ? avaliados.length : null,
            situacao: {
                ficha: limiarDoPrograma !== null ? comparar(programa.valor, limiarDoPrograma, teto) : '',
                limiarDoPrograma,
                meta: meta !== null ? comparar(programa.valor, meta, teto) : '',
                valorMeta: meta,
                pares
            }
        };
    }

    // ---------------------------------------------------------------------
    // Indicadores gerais do corpo docente (fora da ficha): uma visão do programa
    // que vale para qualquer área.
    const INDICADORES_GERAIS = [
        { id: 'artigos', nome: 'Artigos por ano', calculo: { base: 'artigos', por_ano: true } },
        { id: 'qualisA', nome: 'Artigos Qualis A por ano', calculo: { base: 'artigos_qualis', estratos: ['A1', 'A2', 'A3', 'A4'], por_ano: true } },
        { id: 'q1Sjr', nome: 'Artigos Q1 (SJR) por ano', calculo: { base: 'artigos_quartil_sjr', estratos: ['Q1'], por_ano: true } },
        { id: 'discente', nome: '% dos artigos com discente', calculo: { base: 'pct_artigos_discente' }, pct: true },
        { id: 'mestrado', nome: 'Mestrados concluídos por ano', calculo: { base: 'orient_concluidas', niveis: ['mestrado'], por_ano: true } },
        { id: 'doutorado', nome: 'Doutorados concluídos por ano', calculo: { base: 'orient_concluidas', niveis: ['doutorado'], por_ano: true } },
        { id: 'andamento', nome: 'Orientações em andamento (mestrado e doutorado)', calculo: { base: 'orient_andamento' } },
        { id: 'patentes', nome: 'Patentes por ano', calculo: { base: 'patentes', por_ano: true } }
    ];

    function resumoGeral(ctx) {
        return INDICADORES_GERAIS.map(g => {
            const porDocente = ctx.atual.docentes.map(d => ({ chave: d.membro.chave, nome: d.nome, valor: valorDoDocente(d, g.calculo) }));
            const validos = porDocente.map(x => x.valor).filter(v => v !== null);
            const ant = ctx.anterior.docentes.map(d => valorDoDocente(d, g.calculo)).filter(v => v !== null);
            const total = g.calculo.por_ano || g.calculo.base === 'pct_artigos_discente'
                ? valorDoPrograma(Object.assign({}, g.calculo, { agregacao: 'total_programa' }), ctx.atual.docentes, porDocente.map(x => x.valor), ctx.q, ctx.anosAtual).valor
                : null;
            return {
                id: g.id, nome: g.nome, pct: !!g.pct, porDocente,
                mediana: validos.length ? RU().mediana(validos) : null,
                minimo: validos.length ? Math.min(...validos) : null,
                maximo: validos.length ? Math.max(...validos) : null,
                medianaAnterior: ant.length ? RU().mediana(ant) : null,
                programa: total,
                zerados: g.calculo.base === 'pct_artigos_discente' || g.calculo.base === 'orient_andamento' ? [] : porDocente.filter(x => x.valor === 0).map(x => x.nome)
            };
        });
    }

    // Artigos do quadriênio com 2 ou mais docentes do programa.
    function colaboracaoInterna(docentes) {
        const autores = new Map();
        docentes.forEach(d => (d.fonte.publications || []).forEach(p => {
            const k = chaveArtigo(p);
            if (!k) return;
            const s = autores.get(k) || new Set();
            s.add(d.membro.chave);
            autores.set(k, s);
        }));
        const total = autores.size;
        const conjuntos = [...autores.values()].filter(s => s.size >= 2).length;
        return { artigos: total, emColaboracao: conjuntos, pct: total ? 100 * conjuntos / total : null };
    }

    // ---------------------------------------------------------------------
    // Avaliação completa. opcoes: { hoje: Date, pares: [{ programa, cvs }] }.
    function _contexto(prog, cvs, hoje) {
        const mapa = mapaDeCvs(cvs);
        const q = quadrienioAtual(hoje), qAnterior = quadrienioAnterior(q);
        const atual = docentesNoQuadrienio(prog, mapa, q, hoje);
        const anterior = docentesNoQuadrienio(prog, mapa, qAnterior, hoje);
        anterior.porChave = new Map(anterior.docentes.map(d => [d.membro.chave, d]));
        return { prog, mapa, q, qAnterior, atual, anterior, anosAtual: RU().anosDoQuadrienio(q, hoje), metas: prog.metas || {} };
    }

    function avaliarPrograma(programa, cvs, opcoes) {
        const o = opcoes || {};
        const hoje = o.hoje instanceof Date ? o.hoje : new Date();
        const prog = normalizarPrograma(programa);
        const ctx = _contexto(prog, cvs, hoje);
        const area = prog.area ? RU().areaCapes(prog.area) : null;
        // os outros programas da mesma área, para o percentil
        const paresCtx = (Array.isArray(o.pares) ? o.pares : [])
            .map(p => ({ p: normalizarPrograma(p.programa), cvs: p.cvs }))
            .filter(p => p.p.id !== prog.id && p.p.area && p.p.area === prog.area)
            .map(p => _contexto(p.p, p.cvs, hoje))
            .filter(c => c.atual.docentes.length);
        if (paresCtx.length + 1 >= MIN_PROGRAMAS_PARES) {
            ctx.pares = paresCtx.map(pc => (ind) => {
                const c = ind.calculo || {};
                return valorDoPrograma(c, pc.atual.docentes, pc.atual.docentes.map(d => valorDoDocente(d, c)), pc.q, pc.anosAtual).valor;
            });
        }
        const indicadores = area ? (area.indicadores || []).filter(i => i && i.calculo).map(ind => avaliarIndicador(ind, ctx)) : [];
        const avisos = [];
        if (!prog.membros.length) avisos.push({ tipo: 'sem-membros' });
        if (ctx.atual.todos.length && !ctx.atual.soPermanentes) avisos.push({ tipo: 'sem-permanentes', n: ctx.atual.todos.length });
        if (ctx.atual.semCv.length) avisos.push({ tipo: 'sem-cv', membros: ctx.atual.semCv.map(m => m.nome || m.chave) });
        if (!prog.area) avisos.push({ tipo: 'sem-area' });
        if (prog.tipo === 'ppg' && !prog.cursos.length) avisos.push({ tipo: 'sem-cursos' });
        return {
            programa: prog, area,
            q: ctx.q, qAnterior: ctx.qAnterior, anosDecorridos: ctx.anosAtual,
            docentes: ctx.atual.docentes.map(d => ({ chave: d.membro.chave, nome: d.nome, categoria: d.membro.categoria, vinculo: d.vinculo })),
            membros: ctx.atual.todos.length, soPermanentes: ctx.atual.soPermanentes,
            nPares: paresCtx.length, comparaPares: !!ctx.pares,
            indicadores,
            geral: resumoGeral(ctx),
            colaboracao: colaboracaoInterna(ctx.atual.docentes),
            avisos
        };
    }

    // Placar curto do programa para a lista: quantos critérios por docente o corpo
    // docente cumpre por inteiro, e as situações por limiar/meta.
    function placar(av) {
        const r = { criterios: 0, todosAtendem: 0, situacoes: 0, ok: 0 };
        (av && av.indicadores || []).forEach(l => {
            if (l.criterio && l.avaliados) { r.criterios++; if (l.atendem === l.avaliados) r.todosAtendem++; }
            const s = l.situacao.ficha || l.situacao.meta;
            if (s) { r.situacoes++; if (s === 'ok') r.ok++; }
        });
        return r;
    }

    raiz.LMProgramas = {
        CATEGORIAS, TIPOS, PREFIXO, MIN_PROGRAMAS_PARES, INDICADORES_GERAIS,
        chaveMembro, chaveArtigo, chaveCurso, gerarId,
        normalizarMembro, normalizarPrograma, chaveDeArmazenamento,
        programasDosIds, cursosDosCvs,
        quadrienioAtual, quadrienioAnterior, vinculoNoQuadrienio,
        orientacoesDoPrograma, fonteDoDocente, mapaDeCvs,
        valorDoPrograma, projecaoDoDocente, percentil,
        avaliarPrograma, placar
    };
})(typeof window !== 'undefined' ? window : globalThis);
