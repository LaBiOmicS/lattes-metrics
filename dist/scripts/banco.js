// Página do banco (db.html?view=cvs) e relatório de programa (db.html?programa=<id>).
//
// Três abas: Pesquisadores (os CVs salvos, com os números do quadriênio em curso),
// Programas (cadastro e avaliação de PPGs e grupos) e Dados (backup, restauração,
// limpeza). O estado fica num objeto; cada mudança redesenha só o conteúdo da aba,
// por innerHTML, e os eventos são delegados na raiz (a CSP da página da extensão
// não aceita handler inline). Relatórios abrem em aba própria. O banco é relido
// quando o storage muda (um CV salvo em outra aba aparece sozinho).
//
// As propostas (piccTools) continuam na página antiga (viewDB com processOnly).
(function (raiz) {
    'use strict';

    const RU = () => raiz.LMReportUtils;
    const DB = () => raiz.LMDBTools;
    const P = () => raiz.LMProgramas;
    const esc = (s) => RU()._esc(s === null || s === undefined ? '' : String(s));
    const fmt = (v, casas) => (v === null || v === undefined || isNaN(v)) ? '—' : RU()._numAval(v, casas === undefined ? (Math.abs(v) < 10 && v % 1 ? 2 : 1) : casas);
    const fmtPct = (v) => (v === null || v === undefined || isNaN(v)) ? '—' : Math.round(v) + '%';

    const estado = {
        doc: null, raiz: null,
        aba: 'pesquisadores',
        busca: '', filtroPrograma: '',
        ordem: { chave: 'nome', asc: true },
        sel: new Set(),
        editando: null,            // programa em edição (cópia) ou null
        buscaMembro: '',
        cvs: [], programas: [],
        carregando: true
    };

    // ---------------------------------------------------------------------
    // Dados
    async function carregar() {
        const cvs = await DB().getDB(false);
        cvs.forEach(cv => {
            RU().atualizarMetricas(cv.publications);
            RU().marcarDiscentes(cv.publications, (cv.supervisions || {}).raw);
        });
        estado.cvs = cvs;
        estado.programas = await DB().getProgramas(cvs);
        const salvas = await RU().lerOpcoes();
        estado.opcoes = RU().opcoesEfetivas(salvas);
        estado.metricas = salvas.metricas;
        estado.carregando = false;
        const chaves = new Set(cvs.map(cv => P().chaveMembro(cv)));
        estado.sel.forEach(k => { if (!chaves.has(k)) estado.sel.delete(k); });
    }

    function cvPorChave(chave) { return estado.cvs.find(cv => P().chaveMembro(cv) === chave) || null; }
    function programasDoCv(chave) { return estado.programas.filter(p => p.membros.some(m => m.chave === chave)); }

    function avaliar(prog) {
        const pares = estado.programas.filter(p => p.id !== prog.id && p.area && p.area === prog.area).map(p => ({ programa: p, cvs: estado.cvs }));
        return P().avaliarPrograma(prog, estado.cvs, { pares });
    }

    // ---------------------------------------------------------------------
    // Estrutura da página
    const CSS = `<style id="lm-banco-css">
      body { margin: 0; }
      .lm-banco { max-width: 1280px; margin: 0 auto; padding: 16px 20px 40px; }
      .lm-banco-topo { display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; margin-bottom: 12px; }
      .lm-banco-topo h1 { font-size: 1.35em; margin: 0; }
      .lm-banco-topo .lm-sub { color: #666; font-size: 0.9em; }
      .lm-abas { display: flex; gap: 4px; border-bottom: 2px solid #ddd; margin-bottom: 14px; }
      .lm-aba { background: none; border: none; border-bottom: 3px solid transparent; margin-bottom: -2px; padding: 8px 14px; font-size: 14px; font-weight: 600; color: #555; cursor: pointer; }
      .lm-aba[aria-selected="true"] { color: #1565C0; border-bottom-color: #1565C0; }
      .lm-aba .lm-n { font-weight: normal; color: #888; margin-left: 4px; }
      .lm-barra { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 10px; }
      .lm-barra .lm-espaco { flex: 1; }
      .lm-lote { background: #E3F2FD; border: 1px solid #BBDEFB; border-radius: 6px; padding: 6px 10px; }
      table.lm-lista { width: 100%; border-collapse: collapse; background: #fff; font-size: 13px; }
      table.lm-lista th { text-align: left; font-weight: 600; border-bottom: 2px solid #ddd; padding: 7px 8px; white-space: nowrap; background: #fff; position: sticky; top: 0; }
      table.lm-lista th[data-ordem] { cursor: pointer; }
      table.lm-lista th.lm-num, table.lm-lista td.lm-num { text-align: right; }
      table.lm-lista td { border-bottom: 1px solid #eee; padding: 6px 8px; vertical-align: middle; }
      table.lm-lista tr:hover td { background: #fafbfc; }
      .lm-chip { display: inline-block; padding: 1px 8px; border-radius: 10px; background: #EEF2F7; color: #1F3B63; font-size: 0.85em; margin: 1px 3px 1px 0; white-space: nowrap; }
      .lm-chip.lm-cat-colaborador { background: #F3E5F5; color: #6A1B9A; }
      .lm-chip.lm-cat-visitante { background: #FFF3E0; color: #8D4E00; }
      .lm-link { color: #1565C0; cursor: pointer; text-decoration: none; background: none; border: none; padding: 0; font: inherit; text-align: left; }
      .lm-link:hover { text-decoration: underline; }
      .lm-vazio { padding: 28px; text-align: center; color: #666; background: #fff; border: 1px dashed #ccc; border-radius: 8px; }
      .lm-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 12px; }
      .lm-card { background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; }
      .lm-card h3 { margin: 0; font-size: 1.05em; }
      .lm-card .lm-meta { color: #666; font-size: 0.85em; }
      .lm-placar { display: flex; gap: 10px; flex-wrap: wrap; }
      .lm-placar div { background: #F7F9FC; border-radius: 6px; padding: 6px 10px; font-size: 0.85em; color: #444; }
      .lm-placar strong { display: block; font-size: 1.25em; color: #1F3B63; }
      .lm-aviso { padding: 8px 12px; background: #FFF8E1; border: 1px solid #FFE082; border-left: 4px solid #B26A00; border-radius: 4px; font-size: 0.88em; color: #5D4037; }
      .lm-info { padding: 8px 12px; background: #F3F8FD; border: 1px solid #BBDEFB; border-left: 4px solid #1565C0; border-radius: 4px; font-size: 0.88em; color: #1F3B63; }
      .lm-form { background: #fff; border: 1px solid #e0e0e0; border-radius: 8px; padding: 14px 16px; display: flex; flex-direction: column; gap: 14px; }
      .lm-form h2 { margin: 0; font-size: 1.15em; }
      .lm-form h4 { margin: 0 0 6px; font-size: 0.95em; }
      .lm-campos { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
      .lm-campos label { display: flex; flex-direction: column; gap: 3px; font-size: 0.85em; color: #444; }
      .lm-campos input, .lm-campos select { font-size: 14px; }
      .lm-cursos label { display: flex; gap: 6px; align-items: baseline; font-size: 0.9em; padding: 2px 0; }
      .lm-sit { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 0.85em; font-weight: bold; white-space: nowrap; }
      .lm-sit-ok { color: #2E7D32; background: #E8F5E9; }
      .lm-sit-abaixo { color: #C62828; background: #FFEBEE; }
      .lm-cel-ok { color: #2E7D32; }
      .lm-cel-abaixo { color: #C62828; }
      .lm-falta { display: block; font-size: 0.78em; color: #8D4E00; }
      .lm-rel { max-width: 1280px; margin: 0 auto; padding: 16px 20px 40px; display: flex; flex-direction: column; gap: 14px; }
      .lm-rel-cab { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
      .lm-rel-cab h1 { margin: 0 0 4px; font-size: 1.4em; }
      @media print { .no-print { display: none !important; } body { background: #fff !important; } }
    </style>`;

    function abrir(doc) {
        estado.doc = doc;
        doc.title = 'Lattes Metrics · Banco';
        doc.head.insertAdjacentHTML('beforeend', RU().estiloInterfaceHTML() + CSS);
        const raizEl = doc.getElementById('db-viewer-root') || doc.body;
        raizEl.innerHTML = `<div class="lm-banco">
            <div class="lm-banco-topo"><h1>Lattes Metrics · Banco</h1><span class="lm-sub">Pesquisadores e programas salvos neste navegador</span></div>
            <div class="lm-abas" role="tablist"></div>
            <div id="lm-banco-conteudo"></div>
          </div>`;
        estado.raiz = raizEl;
        const h = (doc.defaultView.location.hash || '').replace('#', '');
        if (['pesquisadores', 'programas', 'dados'].includes(h)) estado.aba = h;
        ligarEventos(raizEl);
        doc.defaultView.addEventListener('hashchange', () => {
            const a = (doc.defaultView.location.hash || '').replace('#', '');
            if (['pesquisadores', 'programas', 'dados'].includes(a) && a !== estado.aba) { estado.aba = a; estado.editando = null; desenhar(); }
        });
        desenhar();
        carregar().then(desenhar);
        // CV salvo em outra aba, backup restaurado etc.: relê sem perder a aba nem a seleção
        let espera = null;
        try {
            chrome.storage.onChanged.addListener((mud, area) => {
                if (area !== 'local' || estado.editando) return;
                if (!Object.keys(mud).some(k => k.startsWith(DB().cvKeyPrefix) || k.startsWith(DB().programaKeyPrefix) || k.startsWith(DB().piccCvPrefix))) return;
                clearTimeout(espera);
                espera = setTimeout(() => carregar().then(desenhar), 400);
            });
        } catch (e) { /* fora da extensão (testes) */ }
    }

    function desenhar() {
        const doc = estado.doc;
        const abas = [
            ['pesquisadores', 'Pesquisadores', estado.cvs.length],
            ['programas', 'Programas', estado.programas.length],
            ['dados', 'Dados', null]
        ];
        estado.raiz.querySelector('.lm-abas').innerHTML = abas.map(([id, rot, n]) =>
            `<button class="lm-aba" role="tab" data-aba="${id}" aria-selected="${estado.aba === id}">${rot}${n === null ? '' : `<span class="lm-n">${n}</span>`}</button>`).join('');
        const alvo = doc.getElementById('lm-banco-conteudo');
        if (estado.carregando) { alvo.innerHTML = '<div class="lm-vazio">Carregando…</div>'; return; }
        alvo.innerHTML = estado.aba === 'programas' ? (estado.editando ? editorHTML() : programasHTML())
            : estado.aba === 'dados' ? dadosHTML() : pesquisadoresHTML();
        // métricas desligadas no ⚙ somem da lista, como no painel e no relatório
        if (estado.metricas) RU().aplicarVisibilidadeMetricas(doc, estado.metricas);
    }

    // ---------------------------------------------------------------------
    // Aba Pesquisadores
    function linhaDoCv(cv, q, opc) {
        const chave = P().chaveMembro(cv);
        const r = RU().indicadoresDoIntervalo(cv, q.ini, q.fim, opc.alto, opc.baixo);
        return {
            cv, chave, nome: cv.name || '(sem nome)',
            programas: programasDoCv(chave),
            artigos: r.artigos, qualisA: r.qualisA, q1Sjr: r.q1Sjr,
            mestrados: r.mestrados, doutorados: r.doutorados,
            h: cv.wosHIndex === undefined || cv.wosHIndex === null || cv.wosHIndex === '' ? null : Number(cv.wosHIndex),
            salvo: cv.dateAdded || '', desatualizado: DB().cvNeedsUpdate(cv)
        };
    }

    function linhasVisiveis() {
        const q = P().quadrienioAtual();
        const opc = estado.opcoes || {};
        const nb = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
        let linhas = estado.cvs.map(cv => linhaDoCv(cv, q, { alto: opc.highJcr || 7, baixo: opc.lowJcr || 1.5 }));
        if (estado.busca) linhas = linhas.filter(l => nb(l.nome).includes(nb(estado.busca)));
        if (estado.filtroPrograma === '-') linhas = linhas.filter(l => !l.programas.length);
        else if (estado.filtroPrograma) linhas = linhas.filter(l => l.programas.some(p => p.id === estado.filtroPrograma));
        const { chave, asc } = estado.ordem;
        const val = (l) => chave === 'nome' ? nb(l.nome) : chave === 'programas' ? l.programas.length : l[chave];
        linhas.sort((a, b) => {
            const va = val(a), vb = val(b);
            const r = (va === null || va === undefined) ? 1 : (vb === null || vb === undefined) ? -1 : (va < vb ? -1 : va > vb ? 1 : 0);
            return asc ? r : -r;
        });
        return { linhas, q };
    }

    function pesquisadoresHTML() {
        if (!estado.cvs.length) {
            return `<div class="lm-vazio">Nenhum pesquisador salvo ainda.<br><br>Abra um currículo no Lattes e use “Salvar no banco” no painel do Lattes Metrics.</div>`;
        }
        const { linhas, q } = linhasVisiveis();
        const sel = [...estado.sel].filter(k => estado.cvs.some(cv => P().chaveMembro(cv) === k));
        const th = (rot, chave, dica, num) => {
            const seta = estado.ordem.chave === chave ? (estado.ordem.asc ? ' ▲' : ' ▼') : '';
            return `<th data-ordem="${chave}" class="${num ? 'lm-num' : ''}" title="${esc(dica || '')}">${rot}${seta}</th>`;
        };
        const qRot = `${q.ini}–${q.fim}`;
        const todasMarcadas = linhas.length && linhas.every(l => estado.sel.has(l.chave));
        const opcoesProg = estado.programas.map(p => `<option value="${esc(p.id)}"${estado.filtroPrograma === p.id ? ' selected' : ''}>${esc(p.sigla || p.nome)}</option>`).join('');
        const lote = sel.length ? `<div class="lm-barra lm-lote">
              <strong>${sel.length} selecionado(s)</strong>
              ${estado.programas.length ? `<span>Adicionar ao programa</span><select id="lm-lote-programa">${estado.programas.map(p => `<option value="${esc(p.id)}">${esc(p.sigla || p.nome)}</option>`).join('')}</select>
              <select id="lm-lote-categoria">${Object.entries(P().CATEGORIAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
              <button class="btn" data-acao="lote-adicionar">Adicionar</button>` : ''}
              <button class="btn" data-acao="lote-novo-programa">Novo programa com eles</button>
              <span class="lm-espaco"></span>
              <button class="btn" data-acao="lote-lattes">Abrir no Lattes</button>
              <button class="btn lm-btn-perigo" data-acao="lote-excluir">Excluir</button>
              <button class="btn" data-acao="lote-limpar">Limpar seleção</button>
            </div>` : '';
        const corpo = linhas.map(l => `<tr>
              <td><input type="checkbox" data-sel="${esc(l.chave)}"${estado.sel.has(l.chave) ? ' checked' : ''} aria-label="Selecionar ${esc(l.nome)}"></td>
              <td><button class="lm-link" data-acao="relatorio-cv" data-chave="${esc(l.chave)}" title="Abrir o relatório individual em outra aba">${esc(l.nome)}</button></td>
              <td>${l.programas.map(p => { const m = p.membros.find(x => x.chave === l.chave); return `<span class="lm-chip lm-cat-${m.categoria}" title="${esc(P().CATEGORIAS[m.categoria])}">${esc(p.sigla || p.nome)}</span>`; }).join('') || '<span style="color:#bbb">—</span>'}</td>
              <td class="lm-num">${l.artigos}</td>
              <td class="lm-num lm-metrica-qualis">${l.qualisA}</td>
              <td class="lm-num lm-metrica-sjr">${l.q1Sjr}</td>
              <td class="lm-num">${l.mestrados}</td>
              <td class="lm-num">${l.doutorados}</td>
              <td class="lm-num">${l.h === null ? '—' : l.h}</td>
              <td style="white-space:nowrap">${esc(String(l.salvo).slice(0, 10))}${l.desatualizado ? ' <span title="Salvo por uma versão antiga: abra no Lattes e salve de novo" style="color:#B26A00">⚠</span>' : ''}</td>
              <td style="white-space:nowrap">${l.cv.lattesId ? `<button class="btn" data-acao="lattes" data-chave="${esc(l.chave)}" title="Abrir no Lattes">↗</button>` : ''}<button class="btn lm-btn-perigo" data-acao="excluir-cv" data-chave="${esc(l.chave)}" title="Excluir do banco">✕</button></td>
            </tr>`).join('');
        return `<div class="lm-barra">
              <input type="text" id="lm-busca" placeholder="Buscar pelo nome" value="${esc(estado.busca)}" style="min-width:240px">
              <select id="lm-filtro-programa"><option value="">Todos os programas</option><option value="-"${estado.filtroPrograma === '-' ? ' selected' : ''}>Sem programa</option>${opcoesProg}</select>
              <span class="lm-espaco"></span>
              <span style="color:#666;font-size:0.85em">${linhas.length} de ${estado.cvs.length}</span>
              <button class="btn" data-acao="csv" title="As linhas e colunas da tela, em CSV para Excel">⤓ CSV</button>
            </div>
            ${lote}
            <table class="lm-lista">
              <thead><tr>
                <th><input type="checkbox" data-acao="sel-todos"${todasMarcadas ? ' checked' : ''} aria-label="Selecionar todos os visíveis"></th>
                ${th('Pesquisador', 'nome')}${th('Programas', 'programas', 'Programas de que é membro, com a categoria')}
                ${th('Artigos', 'artigos', `Artigos em ${qRot}`, true)}${th('<span class="lm-metrica-qualis">Qualis A</span>', 'qualisA', `Artigos Qualis A1–A4 em ${qRot}`, true)}
                ${th('<span class="lm-metrica-sjr">Q1 SJR</span>', 'q1Sjr', `Artigos em periódicos Q1 no SJR em ${qRot}`, true)}
                ${th('Mestrados', 'mestrados', `Orientações de mestrado concluídas em ${qRot}`, true)}${th('Doutorados', 'doutorados', `Orientações de doutorado concluídas em ${qRot}`, true)}
                ${th('h WoS', 'h', 'Índice h da Web of Science (carreira)', true)}${th('Salvo em', 'salvo')}
                <th></th>
              </tr></thead>
              <tbody>${corpo || `<tr><td colspan="11" style="text-align:center;color:#666;padding:18px">Nenhum pesquisador com esse filtro.</td></tr>`}</tbody>
            </table>
            <div style="color:#888;font-size:0.8em;margin-top:6px">Contagens do quadriênio CAPES em curso (${qRot}), recalculadas a cada abertura pelo ISSN. Clique no nome para o relatório individual.</div>`;
    }

    function csvDaTela() {
        const { linhas, q } = linhasVisiveis();
        const c = (v) => { const t = v === null || v === undefined ? '' : String(v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
        const cab = ['Pesquisador', 'ID Lattes', 'Programas', `Artigos ${q.ini}-${q.fim}`, 'Qualis A', 'Q1 SJR', 'Mestrados concluídos', 'Doutorados concluídos', 'h WoS', 'Salvo em'];
        const corpo = linhas.map(l => [l.nome, l.cv.lattesId || '', l.programas.map(p => p.sigla || p.nome).join(', '), l.artigos, l.qualisA, l.q1Sjr, l.mestrados, l.doutorados, l.h === null ? '' : l.h, String(l.salvo).slice(0, 10)]);
        baixar('﻿' + [cab].concat(corpo).map(r => r.map(c).join(';')).join('\r\n'), 'lattes_metrics_pesquisadores.csv', 'text/csv;charset=utf-8');
    }

    function baixar(conteudo, nome, tipo) {
        const doc = estado.doc;
        const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
        const a = doc.createElement('a');
        a.href = url; a.download = nome;
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 200);
    }

    // ---------------------------------------------------------------------
    // Aba Programas
    function avisoTexto(a) {
        switch (a.tipo) {
            case 'sem-membros': return 'Sem membros: adicione pesquisadores ao programa.';
            case 'sem-permanentes': return `Nenhum membro marcado como permanente: a avaliação usa todos os ${a.n}.`;
            case 'sem-cv': return `Sem CV no banco: ${a.membros.join(', ')}.`;
            case 'sem-area': return 'Sem área CAPES: escolha a área para avaliar pela ficha.';
            case 'sem-cursos': return 'Sem cursos marcados: contam as orientações de mestrado e doutorado em qualquer programa.';
            default: return '';
        }
    }

    function programasHTML() {
        const topo = `<div class="lm-barra"><button class="btn lm-btn-primario" data-acao="novo-programa">＋ Novo programa</button>
            <span class="lm-espaco"></span><span style="color:#666;font-size:0.85em">Um programa reúne pesquisadores do banco com categoria (permanente, colaborador, visitante) e período de vínculo, e é avaliado pela ficha da área CAPES.</span></div>`;
        if (!estado.programas.length) {
            return topo + `<div class="lm-vazio">Nenhum programa ainda.<br><br>Crie um programa e adicione os pesquisadores dele, ou selecione pesquisadores na aba Pesquisadores e use “Novo programa com eles”.</div>`;
        }
        const cards = estado.programas.map(p => {
            const av = avaliar(p);
            const pl = P().placar(av);
            const area = av.area ? av.area.area : 'sem área';
            const dp = av.docentes.length;
            const avisos = av.avisos.filter(a => a.tipo !== 'sem-cursos' || p.tipo === 'ppg').map(avisoTexto).filter(Boolean);
            return `<div class="lm-card">
                <div><h3>${esc(p.nome)}${p.sigla && p.sigla !== p.nome ? ` <span style="color:#888;font-weight:normal">(${esc(p.sigla)})</span>` : ''}</h3>
                  <div class="lm-meta">${esc(P().TIPOS[p.tipo])} · ${esc(area)} · quadriênio ${av.q.ini}–${av.q.fim}</div></div>
                <div class="lm-placar">
                  <div><strong>${dp}</strong>${av.soPermanentes ? 'docentes permanentes' : 'membros avaliados'}${av.membros > dp ? ` (de ${av.membros})` : ''}</div>
                  ${pl.criterios ? `<div title="Critérios que a ficha aplica a cada docente, cumpridos por todo o corpo docente"><strong>${pl.todosAtendem} de ${pl.criterios}</strong>critérios por docente cumpridos por todos</div>` : ''}
                  ${pl.situacoes ? `<div title="Indicadores com limiar da ficha ou meta do programa"><strong>${pl.ok} de ${pl.situacoes}</strong>atendem (ficha ou meta)</div>` : ''}
                  ${av.comparaPares ? `<div title="Outros programas da mesma área no banco"><strong>${av.nPares}</strong>programas da área para comparar</div>` : ''}
                </div>
                ${avisos.length ? `<div class="lm-aviso">${avisos.map(esc).join('<br>')}</div>` : ''}
                <div class="lm-barra" style="margin:0">
                  <button class="btn lm-btn-primario" data-acao="avaliar-programa" data-id="${esc(p.id)}">Abrir avaliação</button>
                  <button class="btn" data-acao="editar-programa" data-id="${esc(p.id)}">Editar</button>
                  <button class="btn" data-acao="lattes-programa" data-id="${esc(p.id)}" title="XML e JSON completos dos membros, num .zip">🧾 Lattes completo</button>
                  <span class="lm-espaco"></span>
                  <button class="btn lm-btn-perigo" data-acao="excluir-programa" data-id="${esc(p.id)}">Excluir</button>
                </div>
              </div>`;
        }).join('');
        return topo + `<div class="lm-cards">${cards}</div>`;
    }

    function editorHTML() {
        const p = estado.editando;
        const fichas = RU().fichasCapes();
        const areas = fichas ? fichas.areas.slice().sort((a, b) => a.area.localeCompare(b.area, 'pt-BR')) : [];
        const cvsMembros = p.membros.map(m => cvPorChave(m.chave)).filter(Boolean);
        const cursos = P().cursosDosCvs(cvsMembros);
        // cursos já marcados que nenhum membro tem mais continuam visíveis
        p.cursos.forEach(k => { if (!cursos.some(c => c.chave === k)) cursos.push({ chave: k, programa: k.split('|')[0], instituicao: k.split('|')[1] || '', docentes: 0, orientacoes: 0 }); });
        const membros = p.membros.map((m, i) => {
            const cv = cvPorChave(m.chave);
            return `<tr>
                <td>${esc(cv ? cv.name : (m.nome || m.chave))}${cv ? '' : ' <span style="color:#B26A00" title="Este pesquisador não está mais no banco">⚠ sem CV</span>'}</td>
                <td><select data-membro="${i}" data-campo="categoria">${Object.entries(P().CATEGORIAS).map(([k, v]) => `<option value="${k}"${m.categoria === k ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
                <td><input type="number" data-membro="${i}" data-campo="inicio" value="${m.inicio === null ? '' : m.inicio}" placeholder="sempre" min="1950" max="2100" style="width:90px"></td>
                <td><input type="number" data-membro="${i}" data-campo="fim" value="${m.fim === null ? '' : m.fim}" placeholder="atual" min="1950" max="2100" style="width:90px"></td>
                <td><button class="btn lm-btn-perigo" data-acao="remover-membro" data-membro="${i}" title="Tirar do programa">✕</button></td>
              </tr>`;
        }).join('');
        const nb = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
        const fora = estado.cvs.filter(cv => !p.membros.some(m => m.chave === P().chaveMembro(cv)))
            .filter(cv => !estado.buscaMembro || nb(cv.name).includes(nb(estado.buscaMembro)))
            .sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
        return `<div class="lm-form">
            <h2>${p.id ? 'Editar programa' : 'Novo programa'}</h2>
            <div class="lm-campos">
              <label>Nome<input type="text" data-prog="nome" value="${esc(p.nome)}" placeholder="Programa de Pós-Graduação em …"></label>
              <label>Sigla<input type="text" data-prog="sigla" value="${esc(p.sigla)}" placeholder="PPG-…"></label>
              <label>Tipo<select data-prog="tipo">${Object.entries(P().TIPOS).map(([k, v]) => `<option value="${k}"${p.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
              <label>Área de avaliação CAPES<select data-prog="area"><option value="">— escolha —</option>${areas.map(a => `<option value="${esc(a.slug)}"${p.area === a.slug ? ' selected' : ''}>${esc(a.area)}</option>`).join('')}</select></label>
            </div>
            <div>
              <h4>Membros (${p.membros.length})</h4>
              ${p.membros.length ? `<table class="lm-lista"><thead><tr><th>Pesquisador</th><th>Categoria</th><th title="Ano de entrada no programa; vazio = desde sempre">Desde</th><th title="Ano de saída; vazio = até hoje">Até</th><th></th></tr></thead><tbody>${membros}</tbody></table>`
                : '<div class="lm-info">Adicione os pesquisadores do programa abaixo. Os docentes permanentes são os que a ficha da CAPES avalia.</div>'}
              <div class="lm-barra" style="margin-top:8px">
                <input type="text" id="lm-busca-membro" placeholder="Buscar pesquisador do banco para adicionar" value="${esc(estado.buscaMembro)}" style="min-width:280px">
              </div>
              ${fora.length ? `<div style="max-height:220px;overflow:auto;border:1px solid #eee;border-radius:6px;background:#fff">${fora.slice(0, 200).map(cv => `<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;border-bottom:1px solid #f2f2f2"><span>${esc(cv.name)}</span><button class="btn" data-acao="adicionar-membro" data-chave="${esc(P().chaveMembro(cv))}">＋ Adicionar</button></div>`).join('')}</div>`
                : `<div style="color:#888;font-size:0.85em">${estado.cvs.length ? 'Nenhum outro pesquisador no banco com esse nome.' : 'O banco ainda não tem pesquisadores.'}</div>`}
            </div>
            ${p.tipo === 'ppg' ? `<div class="lm-cursos">
              <h4>Orientações que contam para o programa</h4>
              <div style="color:#666;font-size:0.85em;margin-bottom:6px">Cursos em que os membros orientam mestrado ou doutorado, segundo o Lattes. Marque os do programa: só as orientações neles entram na avaliação. Sem nenhum marcado, contam todas.</div>
              ${cursos.length ? cursos.map(c => `<label><input type="checkbox" data-curso="${esc(c.chave)}"${p.cursos.includes(c.chave) ? ' checked' : ''}> <span><strong>${esc(c.programa)}</strong>${c.instituicao ? ' · ' + esc(c.instituicao) : ''} <span style="color:#888">(${c.docentes} membro(s), ${c.orientacoes} orientação(ões))</span></span></label>`).join('')
                : '<div style="color:#888;font-size:0.85em">Nenhuma orientação de mestrado ou doutorado com curso identificável nos membros.</div>'}
            </div>` : ''}
            <div class="lm-barra" style="margin:0">
              <button class="btn lm-btn-primario" data-acao="salvar-programa">Salvar</button>
              <button class="btn" data-acao="cancelar-programa">Cancelar</button>
            </div>
          </div>`;
    }

    // ---------------------------------------------------------------------
    // Aba Dados
    function dadosHTML() {
        return `<div class="lm-cards">
            <div class="lm-card"><h3>Backup</h3>
              <div class="lm-meta">Um arquivo JSON com todos os pesquisadores (${estado.cvs.length}) e programas (${estado.programas.length}). Serve para levar o banco a outro navegador ou guardar uma cópia.</div>
              <div><button class="btn lm-btn-primario" data-acao="backup">⤓ Baixar backup</button></div></div>
            <div class="lm-card"><h3>Restaurar</h3>
              <div class="lm-meta">Junta ao banco um backup baixado antes. Registros com o mesmo pesquisador são substituídos pelos do arquivo. Backups de versões anteriores trazem os grupos como IDs: eles viram programas.</div>
              <div><input type="file" id="lm-arquivo-backup" accept=".json,application/json"></div></div>
            <div class="lm-card"><h3>Apagar</h3>
              <div class="lm-meta">Apaga todos os pesquisadores e programas deste navegador. As propostas do piccTools não são afetadas. Baixe um backup antes.</div>
              <div><button class="btn lm-btn-perigo" data-acao="apagar-tudo">Apagar pesquisadores e programas</button></div></div>
          </div>`;
    }

    // ---------------------------------------------------------------------
    // Eventos
    function abrirAba(url) {
        const w = estado.doc.defaultView.open(url, '_blank');
        if (!w) DB().showAlert('Permita pop-ups desta página para abrir em outra aba.');
    }

    function urlDoLattes(cv) { return cv && cv.lattesId ? `http://lattes.cnpq.br/${encodeURIComponent(cv.lattesId)}` : ''; }

    function novoPrograma(membrosChaves) {
        estado.editando = P().normalizarPrograma({
            nome: '', tipo: 'ppg',
            membros: (membrosChaves || []).map(k => ({ chave: k, nome: (cvPorChave(k) || {}).name || '', categoria: 'permanente' }))
        });
        estado.buscaMembro = '';
        estado.aba = 'programas';
        desenhar();
    }

    async function acao(nome, el) {
        const chave = el.getAttribute('data-chave');
        const id = el.getAttribute('data-id');
        const prog = id ? estado.programas.find(p => p.id === id) : null;
        switch (nome) {
            case 'relatorio-cv': {
                const { linhas } = linhasVisiveis();
                const lista = linhas.map(l => l.chave).slice(0, 300).join(',');
                abrirAba(`db.html?relatorio=${encodeURIComponent(chave)}&lista=${encodeURIComponent(lista)}`);
                return;
            }
            case 'lattes': { const u = urlDoLattes(cvPorChave(chave)); if (u) abrirAba(u); return; }
            case 'excluir-cv': {
                const cv = cvPorChave(chave);
                if (!cv || !DB().showConfirm(`Excluir ${cv.name} do banco?`)) return;
                await DB().removeCVs([cv]);
                estado.sel.delete(chave);
                await carregar(); desenhar();
                return;
            }
            case 'csv': csvDaTela(); return;
            case 'lote-limpar': estado.sel.clear(); desenhar(); return;
            case 'lote-lattes': [...estado.sel].map(cvPorChave).map(urlDoLattes).filter(Boolean).slice(0, 20).forEach(abrirAba); return;
            case 'lote-excluir': {
                const cvs = [...estado.sel].map(cvPorChave).filter(Boolean);
                if (!cvs.length || !DB().showConfirm(`Excluir ${cvs.length} pesquisador(es) do banco?`)) return;
                await DB().removeCVs(cvs);
                estado.sel.clear();
                await carregar(); desenhar();
                return;
            }
            case 'lote-adicionar': {
                const doc = estado.doc;
                const p = estado.programas.find(x => x.id === doc.getElementById('lm-lote-programa').value);
                const categoria = doc.getElementById('lm-lote-categoria').value;
                if (!p) return;
                const novo = JSON.parse(JSON.stringify(p));
                let n = 0;
                estado.sel.forEach(k => {
                    if (novo.membros.some(m => m.chave === k)) return;
                    novo.membros.push({ chave: k, nome: (cvPorChave(k) || {}).name || '', categoria });
                    n++;
                });
                await DB().salvarPrograma(novo);
                estado.sel.clear();
                await carregar(); desenhar();
                DB().showToast(`${n} pesquisador(es) adicionado(s) a ${p.sigla || p.nome}`);
                return;
            }
            case 'lote-novo-programa': novoPrograma([...estado.sel]); return;
            case 'novo-programa': novoPrograma([]); return;
            case 'editar-programa': estado.editando = JSON.parse(JSON.stringify(prog)); estado.buscaMembro = ''; desenhar(); return;
            case 'cancelar-programa': estado.editando = null; desenhar(); return;
            case 'adicionar-membro': {
                const cv = cvPorChave(chave);
                estado.editando.membros.push({ chave, nome: cv ? cv.name : '', categoria: 'permanente', inicio: null, fim: null });
                desenhar(); return;
            }
            case 'remover-membro': estado.editando.membros.splice(parseInt(el.getAttribute('data-membro'), 10), 1); desenhar(); return;
            case 'salvar-programa': {
                const p = estado.editando;
                if (!p.nome.trim()) { DB().showAlert('Dê um nome ao programa.'); return; }
                const salvo = await DB().salvarPrograma(p);
                estado.editando = null;
                await carregar(); desenhar();
                DB().showToast(`Programa ${salvo.sigla || salvo.nome} salvo`);
                return;
            }
            case 'excluir-programa': {
                if (!prog || !DB().showConfirm(`Excluir o programa ${prog.nome}? Os pesquisadores continuam no banco.`)) return;
                await DB().removerPrograma(prog.id);
                await carregar(); desenhar();
                return;
            }
            case 'avaliar-programa': abrirAba(`db.html?programa=${encodeURIComponent(id)}`); return;
            case 'lattes-programa': {
                const cvs = prog.membros.map(m => cvPorChave(m.chave)).filter(Boolean);
                await DB().exportarLattesCompleto(estado.doc.defaultView, cvs, prog.sigla || prog.nome, el);
                return;
            }
            case 'backup': await DB().exportJSON(estado.doc.defaultView, false); return;
            case 'apagar-tudo': {
                if (!DB().showConfirm(`Apagar ${estado.cvs.length} pesquisador(es) e ${estado.programas.length} programa(s) deste navegador? As propostas não são afetadas.`)) return;
                await DB().limparPesquisadores();
                estado.sel.clear();
                await carregar(); desenhar();
                return;
            }
            default: return;
        }
    }

    function ligarEventos(r) {
        r.addEventListener('click', (ev) => {
            const aba = ev.target.closest('[data-aba]');
            if (aba) {
                estado.aba = aba.getAttribute('data-aba');
                if (estado.aba !== 'programas') estado.editando = null;
                estado.doc.defaultView.history.replaceState(null, '', '#' + estado.aba);
                desenhar();
                return;
            }
            const th = ev.target.closest('th[data-ordem]');
            if (th) {
                const k = th.getAttribute('data-ordem');
                estado.ordem = { chave: k, asc: estado.ordem.chave === k ? !estado.ordem.asc : k === 'nome' };
                desenhar();
                return;
            }
            const b = ev.target.closest('[data-acao]');
            if (b && b.tagName !== 'INPUT') {
                b.disabled = true;
                Promise.resolve(acao(b.getAttribute('data-acao'), b)).catch(e => DB().showAlert('Erro: ' + (e && e.message || e))).finally(() => { b.disabled = false; });
            }
        });
        r.addEventListener('change', (ev) => {
            const t = ev.target;
            if (t.matches('[data-sel]')) { const k = t.getAttribute('data-sel'); t.checked ? estado.sel.add(k) : estado.sel.delete(k); desenhar(); return; }
            if (t.matches('[data-acao="sel-todos"]')) { linhasVisiveis().linhas.forEach(l => t.checked ? estado.sel.add(l.chave) : estado.sel.delete(l.chave)); desenhar(); return; }
            if (t.id === 'lm-filtro-programa') { estado.filtroPrograma = t.value; desenhar(); return; }
            if (t.id === 'lm-arquivo-backup' && t.files && t.files[0]) {
                DB().importJSON(t.files[0], estado.doc.defaultView, false).then(() => carregar()).then(desenhar);
                return;
            }
            const p = estado.editando;
            if (!p) return;
            if (t.matches('[data-prog]')) {
                p[t.getAttribute('data-prog')] = t.value;
                if (t.getAttribute('data-prog') === 'tipo') desenhar();
                return;
            }
            if (t.matches('[data-membro][data-campo]')) {
                const m = p.membros[parseInt(t.getAttribute('data-membro'), 10)];
                const campo = t.getAttribute('data-campo');
                m[campo] = campo === 'categoria' ? t.value : (t.value === '' ? null : parseInt(t.value, 10));
                return;
            }
            if (t.matches('[data-curso]')) {
                const k = t.getAttribute('data-curso');
                p.cursos = t.checked ? [...new Set(p.cursos.concat(k))] : p.cursos.filter(x => x !== k);
            }
        });
        r.addEventListener('input', (ev) => {
            const t = ev.target;
            const redesenharMantendoFoco = (campo) => {
                const pos = t.selectionStart;
                desenhar();
                const novo = estado.doc.getElementById(campo);
                if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (e) { /* number */ } }
            };
            if (t.id === 'lm-busca') { estado.busca = t.value; redesenharMantendoFoco('lm-busca'); return; }
            if (t.id === 'lm-busca-membro') { estado.buscaMembro = t.value; redesenharMantendoFoco('lm-busca-membro'); return; }
            if (estado.editando && t.matches('input[data-prog]')) estado.editando[t.getAttribute('data-prog')] = t.value;
        });
    }

    // ---------------------------------------------------------------------
    // Relatório de programa (db.html?programa=<id>)
    function situacaoHTML(s) {
        return s ? `<span class="lm-sit lm-sit-${s}">${s === 'ok' ? 'Atende' : 'Não atende'}</span>` : '';
    }

    function valorFmt(v, pct) { return pct ? fmtPct(v) : fmt(v); }

    // HTML do relatório, a partir de avaliarPrograma (sem eventos: quem desenha liga).
    function relatorioProgramaHTML(av) {
        const p = av.programa;
        const rq = `${av.q.ini}–${av.q.fim}`, rqa = `${av.qAnterior.ini}–${av.qAnterior.fim}`;
        const th = (t, d) => RU()._th(t, d || '');
        const td = (t, estilo) => RU()._td(t, '', '', estilo || '');
        const avisos = av.avisos.filter(a => a.tipo !== 'sem-cursos' || p.tipo === 'ppg').map(avisoTexto).filter(Boolean);
        const docentesTxt = av.soPermanentes ? `${av.docentes.length} docente(s) permanente(s)` : `${av.docentes.length} membro(s)`;
        const cab = `<div class="lm-rel-cab">
            <div><h1>${esc(p.nome)}${p.sigla && p.sigla !== p.nome ? ` <span style="color:#888;font-weight:normal">(${esc(p.sigla)})</span>` : ''}</h1>
              <div style="color:#555">${esc(P().TIPOS[p.tipo])} · ${esc(av.area ? av.area.area : 'sem área CAPES')} · quadriênio ${rq}, ${fmt(av.anosDecorridos, 1)} de 4 anos decorridos · ${docentesTxt}${av.membros > av.docentes.length ? ` (de ${av.membros} membros)` : ''}</div></div>
            <div class="no-print"><button class="btn" data-acao="editar">Editar programa</button><button class="btn" data-acao="imprimir">Imprimir</button></div>
          </div>
          ${avisos.length ? `<div class="lm-aviso">${avisos.map(esc).join('<br>')}</div>` : ''}`;

        // 1. Ficha
        let ficha = '';
        if (av.area) {
            const fichaUrl = RU()._safeUrl(av.area.ficha && av.area.ficha.url);
            if (!av.indicadores.length) {
                ficha = RU().cartaoHTML({ titulo: `Ficha de ${av.area.area}`, id: 'cartao-programa-ficha', corpo: `<div style="color:#666">A ficha 2025–2028 desta área não tem indicador quantitativo que dê para calcular com o Lattes${fichaUrl ? ` (<a href="${fichaUrl}" target="_blank" rel="noopener">ver a ficha</a>)` : ''}.</div>` });
            } else {
                const linhas = av.indicadores.map(l => {
                    const c = l.ind.calculo;
                    const pct = !!l.programa.pct;
                    const crit = l.criterio ? `${l.criterio.op} ${String(l.criterio.lim).replace('.', ',')}${l.criterio.porAno ? '/ano' : ' no quadriênio'}` : '—';
                    const atendem = l.criterio ? (l.avaliados ? `<strong>${l.atendem} de ${l.avaliados}</strong> DP` : '—') : '—';
                    const dica = [l.ind.formula ? 'Como a ficha calcula: ' + l.ind.formula : '', c.aproximacao ? 'Aproximação da extensão: ' + c.aproximacao : '', l.ind.citacao ? 'Trecho da ficha: “' + String(l.ind.citacao).replace(/<br\s*\/?>/gi, ' ') + '”' : ''].filter(Boolean).join('\n\n');
                    const s = l.situacao;
                    const ref = s.limiarDoPrograma !== null
                        ? `<div>${l.teto ? '≤' : '≥'} ${String(s.limiarDoPrograma).replace('.', ',')} <span style="color:#888;font-size:0.8em">(ficha)</span></div>${situacaoHTML(s.ficha)}`
                        : `<input type="number" step="any" min="0" class="no-print" data-meta="${esc(l.chave)}" value="${s.valorMeta === null ? '' : esc(s.valorMeta)}" placeholder="meta" title="A ficha não fixa um valor para o programa: digite a meta do programa${pct ? ' (em %)' : ''}" style="width:76px">${s.valorMeta !== null ? `<div>${situacaoHTML(s.meta)}</div>` : ''}`;
                    const pares = s.pares ? `<span title="Posição entre ${s.pares.n} outro(s) programa(s) da área no banco">${s.pares.percentil <= 0 ? 'o menor' : s.pares.percentil >= 100 ? 'o maior' : 'acima de ' + s.pares.percentil + '%'}</span>` : '<span style="color:#bbb">—</span>';
                    return `<tr>
                        ${td(esc(l.ind.item || ''), 'white-space:nowrap;color:#666')}
                        ${td(`<span title="${esc(dica)}" style="cursor:help;border-bottom:1px dotted #bbb">${esc(l.ind.nome || '')}</span>${c.aproximacao ? `<div style="color:#B26A00;font-size:0.8em">≈ ${esc(c.aproximacao)}</div>` : ''}`, 'text-align:left')}
                        ${td(valorFmt(l.programaAnterior.valor, pct))}
                        ${td(`<strong>${valorFmt(l.programa.valor, pct)}</strong>${l.programa.unidade ? `<div style="color:#888;font-size:0.75em">${esc(l.programa.unidade)}</div>` : ''}`)}
                        ${td(`<span style="white-space:nowrap">${esc(crit)}</span>`)}
                        ${td(atendem)}
                        ${td(ref)}
                        ${av.comparaPares ? td(pares) : ''}
                      </tr>`;
                }).join('');
                ficha = RU().tabelaCartaoHTML({
                    titulo: `Ficha de ${av.area.area} (2025–2028)`, id: 'cartao-programa-ficha',
                    direita: fichaUrl ? `<a href="${fichaUrl}" target="_blank" rel="noopener" class="no-print">abrir a ficha (PDF)</a>` : '',
                    cabecalho: th('Item') + th('Indicador', 'Passe o mouse: fórmula da ficha, aproximação e trecho original') + th(rqa, 'Valor do programa no quadriênio anterior')
                        + th(rq, 'Valor do programa no quadriênio em curso (taxas por ano usam os anos de vínculo decorridos)')
                        + th('Critério por docente', 'Limiar que a ficha aplica a cada docente permanente') + th('Atendem', 'Docentes que já cumprem o critério')
                        + th('Limiar ou meta', 'Limiar do programa na ficha (médias, medianas e máximos) ou, quando a ficha não fixa, a meta do programa')
                        + (av.comparaPares ? th('Entre os programas', 'Percentil do programa entre os outros programas da mesma área salvos no banco') : ''),
                    corpo: linhas
                });
            }
        }

        // 2. Docentes × critérios
        const comCriterio = av.indicadores.filter(l => l.criterio);
        let matriz = '';
        if (comCriterio.length && av.docentes.length) {
            const cabM = th('Docente') + comCriterio.map(l => th(esc(l.ind.item || l.ind.nome), `${l.ind.nome}: ${l.criterio.op} ${l.criterio.lim}${l.criterio.porAno ? ' por ano' : ' no quadriênio'}`)).join('') + th('Cumpre', 'Critérios cumpridos pelo docente');
            const corpoM = av.docentes.map(d => {
                let ok = 0, n = 0;
                const cels = comCriterio.map(l => {
                    const x = l.porDocente.find(y => y.chave === d.chave);
                    if (!x || x.valor === null) return td('<span style="color:#bbb">—</span>');
                    n++; if (x.atende) ok++;
                    const falta = (!x.atende && x.falta) ? `<span class="lm-falta">faltam ${String(x.falta).replace('.', ',')} até ${Math.min(av.q.fim, d.vinculo.fim)}</span>` : '';
                    return td(`<span class="lm-cel-${x.atende ? 'ok' : 'abaixo'}">${x.atende ? '✓' : '✗'} ${fmt(x.valor)}</span>${falta}`);
                }).join('');
                const vinc = d.vinculo.total < 4 ? `<div style="color:#888;font-size:0.75em">vínculo ${d.vinculo.ini}–${d.vinculo.fim}</div>` : '';
                return `<tr>${td(`${esc(d.nome)}${vinc}`, 'text-align:left;white-space:nowrap')}${cels}${td(`<strong>${ok} de ${n}</strong>`)}</tr>`;
            }).join('');
            matriz = RU().tabelaCartaoHTML({ titulo: `Docentes × critérios por docente (${rq})`, id: 'cartao-programa-matriz', cabecalho: cabM, corpo: corpoM,
                direita: 'valor atual · o que falta no ritmo do vínculo' });
        }

        // 3. Corpo docente (indicadores gerais)
        const cabG = th('Indicador') + th(`Mediana ${rqa}`) + th(`Mediana ${rq}`) + th('Menor – maior', 'Entre os docentes, no quadriênio em curso') + th('Programa', 'Total do programa, cada artigo uma vez (por ano, ou % dos artigos)') + th('Docentes com zero', 'No quadriênio em curso');
        const corpoG = av.geral.map(g => `<tr>
            ${td(esc(g.nome), 'text-align:left')}
            ${td(valorFmt(g.medianaAnterior, g.pct))}
            ${td(`<strong>${valorFmt(g.mediana, g.pct)}</strong>`)}
            ${td(g.minimo === null ? '—' : `${valorFmt(g.minimo, g.pct)} – ${valorFmt(g.maximo, g.pct)}`)}
            ${td(valorFmt(g.programa, g.pct))}
            ${td(g.zerados.length ? `<span title="${esc(g.zerados.join(', '))}" style="cursor:help">${g.zerados.length}</span>` : '0')}
          </tr>`).join('');
        const geral = RU().tabelaCartaoHTML({ titulo: `Corpo docente (${av.soPermanentes ? 'permanentes' : 'membros'})`, id: 'cartao-programa-corpo', cabecalho: cabG, corpo: corpoG });

        const cabD = th('Docente') + th('Categoria') + av.geral.map(g => th(esc(g.nome))).join('');
        const corpoD = av.docentes.map(d => `<tr>${td(esc(d.nome), 'text-align:left;white-space:nowrap')}${td(esc(P().CATEGORIAS[d.categoria]))}${av.geral.map(g => { const x = g.porDocente.find(y => y.chave === d.chave); return td(valorFmt(x ? x.valor : null, g.pct)); }).join('')}</tr>`).join('');
        const porDocente = RU().tabelaCartaoHTML({ titulo: `Indicadores por docente (${rq})`, id: 'cartao-programa-docentes', cabecalho: cabD, corpo: corpoD });

        const col = av.colaboracao;
        const colab = RU().cartaoHTML({ titulo: 'Colaboração interna', id: 'cartao-programa-colaboracao',
            dados: [['Artigos do programa no quadriênio', 'Com 2 ou mais docentes', '%'], [col.artigos, col.emColaboracao, col.pct === null ? '' : Math.round(col.pct)]],
            corpo: `<div><strong style="font-size:1.4em">${col.emColaboracao}</strong> de ${col.artigos} artigos do programa em ${rq} têm dois ou mais docentes${col.pct === null ? '' : ` (${fmtPct(col.pct)})`}.</div>` });

        const nota = `<div style="color:#888;font-size:0.8em">Cada docente recebe os artigos que assina (um artigo de dois docentes conta para os dois); os totais do programa contam cada artigo uma vez. Entram só os anos de vínculo de cada docente, e as taxas por ano dividem pelos anos de vínculo decorridos. ${p.cursos.length ? 'Orientações de mestrado e doutorado: só as dos cursos marcados no programa.' : ''} Só entram os indicadores da ficha que dá para calcular com o Lattes; ≈ indica onde o cálculo se aproxima do da ficha.</div>`;
        return cab + [ficha, matriz, geral, porDocente, colab].filter(Boolean).join('') + nota;
    }

    async function relatorioPrograma(doc, id) {
        estado.doc = doc;
        doc.head.insertAdjacentHTML('beforeend', RU().estiloInterfaceHTML() + RU().estiloPadraoHTML() + CSS);
        const raizEl = doc.getElementById('db-viewer-root') || doc.body;
        raizEl.innerHTML = '<div class="lm-rel"><div class="lm-vazio">Carregando…</div></div>';
        await carregar();
        const desenharRel = () => {
            const prog = estado.programas.find(p => p.id === id);
            if (!prog) { raizEl.innerHTML = '<div class="lm-rel"><div class="lm-vazio">Programa não encontrado. Ele pode ter sido excluído.</div></div>'; return; }
            doc.title = `${prog.sigla || prog.nome} · Avaliação · Lattes Metrics`;
            raizEl.innerHTML = `<div class="lm-rel">${relatorioProgramaHTML(avaliar(prog))}</div>`;
            const rel = raizEl.querySelector('.lm-rel');
            RU().ligarExportacoes(rel, { prefixo: prog.sigla || prog.nome });
            RU().ligarRolagemTabelas(rel);
            if (RU().aplicarVisibilidadeMetricas) RU().lerOpcoes().then(s => RU().aplicarVisibilidadeMetricas(doc, s.metricas));
        };
        desenharRel();
        raizEl.addEventListener('click', (ev) => {
            const b = ev.target.closest('[data-acao]');
            if (!b) return;
            if (b.getAttribute('data-acao') === 'imprimir') doc.defaultView.print();
            if (b.getAttribute('data-acao') === 'editar') doc.defaultView.location.href = `db.html?view=cvs&editar=${encodeURIComponent(id)}#programas`;
        });
        raizEl.addEventListener('change', async (ev) => {
            const t = ev.target;
            if (!t.matches('[data-meta]')) return;
            const prog = JSON.parse(JSON.stringify(estado.programas.find(p => p.id === id)));
            const v = parseFloat(String(t.value).replace(',', '.'));
            if (isNaN(v)) delete prog.metas[t.getAttribute('data-meta')]; else prog.metas[t.getAttribute('data-meta')] = v;
            await DB().salvarPrograma(prog);
            estado.programas = await DB().getProgramas(estado.cvs);
            const y = doc.defaultView.scrollY;
            desenharRel();
            doc.defaultView.scrollTo(0, y);
        });
    }

    // Abrir o editor direto (vindo do botão "Editar programa" do relatório)
    function editarAoCarregar(id) {
        const tentar = () => {
            if (estado.carregando) { setTimeout(tentar, 100); return; }
            const p = estado.programas.find(x => x.id === id);
            if (p) { estado.aba = 'programas'; estado.editando = JSON.parse(JSON.stringify(p)); desenhar(); }
        };
        tentar();
    }

    raiz.LMBanco = { abrir, relatorioPrograma, relatorioProgramaHTML, editarAoCarregar, _estado: estado };
})(typeof window !== 'undefined' ? window : globalThis);
