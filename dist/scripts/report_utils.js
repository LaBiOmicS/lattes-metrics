// report_utils.js
// Shared utility functions for generating Lattes Metrics reports

window.LMReportUtils = {
  // Faixas de JCR na paleta "Vibrant" de Paul Tol, legivel por daltonicos: as quatro
  // cores continuam distintas com protanopia, deuteranopia e tritanopia (a anterior,
  // verde e vermelho, confundia Alto com Sem JCR). Os graficos usam as mesmas cores.
  // CORES_PADRAO e a paleta de fabrica (o botao "Restaurar cores" volta a ela);
  // CORES_PADRAO_ANTIGAS e a anterior, para reconhecer quem a tem salva sem ter
  // escolhido cor nenhuma.
  CORES_PADRAO: { high: '#009988', mid: '#0077BB', low: '#EE7733', none: '#CC3311' },
  CORES_PADRAO_ANTIGAS: { high: '#3daa43', mid: '#a838ca', low: '#e65100', none: '#e03535' },

  // ---- Opcoes da extensao ----
  // Limiares de JCR, periodo customizado, rank do autor, cores e filtros sao UMA
  // configuracao, compartilhada pelo painel do CV Lattes e pelos relatorios, gravada
  // em chrome.storage na chave abaixo (a mesma que o content.js ja usava). Os filtros
  // (mostrar/ocultar por faixa e por autoria, e o periodo do CV) so sao lembrados
  // quando lembrarFiltros esta ligado; desligado, cada tela comeca mostrando tudo.
  OPCOES_CHAVE: 'lattes_metrics_settings',
  // Chave usada até a versão 1.14: lida uma vez, copiada para OPCOES_CHAVE e apagada.
  OPCOES_CHAVE_ANTIGA: 'jcr_lattes_settings',

  // Valores efetivos a partir do objeto gravado, que pode faltar ou vir incompleto.
  opcoesEfetivas: function (salvo) {
    const s = salvo || {};
    const num = (v, d) => { const n = parseFloat(v); return isNaN(n) ? d : n; };
    const int = (v, d, min) => { const n = parseInt(v, 10); return isNaN(n) || n < min ? d : n; };
    const antigas = this.CORES_PADRAO_ANTIGAS, padrao = this.CORES_PADRAO;
    const cor = (k) => {
      const v = s.colors && s.colors[k];
      return v && /^#[0-9a-f]{6}$/i.test(v) && v.toLowerCase() !== antigas[k] ? v : padrao[k];
    };
    const lembrar = s.lembrarFiltros !== false;
    const t = (lembrar && s.toggles) || {};
    const j = t.jcr || {}, a = t.author || {};
    return {
      highJcr: num(s.highJcr, 7),
      lowJcr: num(s.lowJcr, 1.5),
      customYears: int(s.customYears, 1, 0),
      targetAuthorRank: int(s.targetAuthorRank, 1, 1),
      cores: { high: cor('high'), mid: cor('mid'), low: cor('low'), none: cor('none') },
      lembrarFiltros: lembrar,
      filtros: {
        jcr: { high: j.high !== false, mid: j.mid !== false, low: j.low !== false, none: j.none !== false },
        author: { first: a.first !== false, last: a.last !== false, others: a.others !== false, gc: a.gc !== false },
        period: ['all', 'recent', 'last10', 'custom'].includes(t.period) ? t.period : 'all'
      },
      metricas: this.metricasEfetivas(s.metricas),
      // Índice H em fontes abertas (OpenAlex, Crossref): envia os DOIs do CV, por
      // isso só com o consentimento explícito do usuário. Padrão: desligado.
      consultaOnline: s.consultaOnline === true,
      // ODS dos artigos (OpenAlex): envia só os DOIs do CV. LIGADO por padrão (decisão
      // do usuário); desliga com ods: false.
      ods: s.ods !== false,
      // Obras fora do Lattes (DataCite e OpenAlex pelo ORCID): envia o ORCID do CV.
      // Opção à parte da anterior, também desligada por padrão.
      foraDoLattes: s.foraDoLattes === true,
      openAlexChave: typeof s.openAlexChave === 'string' ? s.openAlexChave.trim() : '',
      ia: this.iaEfetiva(s.ia),
      lembrete: this.lembreteEfetivo(s.lembrete),
      avaliacao: this.avaliacaoEfetiva(s.avaliacao)
    };
  },

  // Quais métricas de periódico aparecem (badges, cards, gráficos). Padrão: todas.
  METRICAS: [
    ['qualis', 'Qualis CAPES 2021–2024'],
    ['sjr', 'SJR e quartil (SCImago)'],
    ['openalex', 'Impacto OpenAlex e acesso aberto (DOAJ)']
  ],
  metricasEfetivas: function (m) {
    const r = {};
    this.METRICAS.forEach(([k]) => { r[k] = !(m && m[k] === false); });
    return r;
  },

  // Esconde por CSS o que estiver desligado: tudo que é de uma métrica leva a
  // classe lm-metrica-<chave>, então nada precisa ser remontado.
  aplicarVisibilidadeMetricas: function (doc, metricas) {
    if (!doc || !doc.head) return;
    const m = this.metricasEfetivas(metricas);
    let estilo = doc.getElementById('lm-metricas-css');
    if (!estilo) {
      estilo = doc.createElement('style');
      estilo.id = 'lm-metricas-css';
      doc.head.appendChild(estilo);
    }
    estilo.textContent = Object.keys(m).filter(k => !m[k])
      .map(k => `.lm-metrica-${k} { display: none !important; }`).join('\n');
  },

  // Faixas e graficos passam a usar estas cores ({ high, mid, low, none }).
  aplicarCores: function (cores) {
    const c = cores || this.CORES_PADRAO;
    this.COLORS.highJcr = this.GRAPH_COLORS.highJcr = c.high;
    this.COLORS.midJcr = this.GRAPH_COLORS.midJcr = c.mid;
    this.COLORS.lowJcr = this.GRAPH_COLORS.lowJcr = c.low;
    this.COLORS.noJcr = this.GRAPH_COLORS.noJcr = c.none;
    this.COLORS.authorRank = c.high;
  },

  // Mescla `parcial` no objeto gravado (toggles.jcr/author um nivel abaixo), sem
  // apagar o que o content.js guarda junto (tabelas recolhidas, secoes do CV...).
  mesclarOpcoes: function (salvo, parcial) {
    const s = Object.assign({}, salvo || {});
    const p = parcial || {};
    Object.keys(p).forEach(k => {
      if (k === 'colors') s.colors = Object.assign({}, s.colors || {}, p.colors);
      else if (k === 'toggles') {
        const t = Object.assign({}, s.toggles || {});
        Object.keys(p.toggles).forEach(tk => {
          const v = p.toggles[tk];
          t[tk] = (v && typeof v === 'object' && !Array.isArray(v)) ? Object.assign({}, t[tk] || {}, v) : v;
        });
        s.toggles = t;
      } else s[k] = p[k];
    });
    return s;
  },

  lerOpcoes: async function () {
    if (typeof window !== 'undefined' && window.LMArmazenamento && typeof chrome !== 'undefined' && chrome.storage) {
      try { await window.LMArmazenamento.migrar(); } catch (e) { /* segue */ }
    }
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([this.OPCOES_CHAVE, this.OPCOES_CHAVE_ANTIGA], (r) => {
          if (chrome.runtime.lastError || !r) { resolve({}); return; }
          if (r[this.OPCOES_CHAVE]) { resolve(r[this.OPCOES_CHAVE]); return; }
          const antiga = r[this.OPCOES_CHAVE_ANTIGA];
          if (!antiga) { resolve({}); return; }
          // migração: grava na chave nova e só então apaga a antiga
          chrome.storage.local.set({ [this.OPCOES_CHAVE]: antiga }, () => {
            if (!chrome.runtime.lastError) chrome.storage.local.remove(this.OPCOES_CHAVE_ANTIGA, () => resolve(antiga));
            else resolve(antiga);
          });
        });
      } catch (e) { resolve({}); }
    });
  },

  salvarOpcoes: async function (parcial) {
    const atual = await this.lerOpcoes();
    const novo = this.mesclarOpcoes(atual, parcial);
    await new Promise((resolve) => {
      try { chrome.storage.local.set({ [this.OPCOES_CHAVE]: novo }, () => resolve()); }
      catch (e) { resolve(); }
    });
    return novo;
  },

  // Dialogo de opcoes, o mesmo no CV Lattes e nos relatorios. Cada tela passa os ids
  // dos seus controles (`ids`), porque a logica que ja reage a eles continua a de
  // cada lado; `o` sao os valores (formato de opcoesEfetivas). `comPeriodo` inclui o
  // filtro por periodo, que so existe no CV. Nasce escondido; ligarDialogoOpcoes o
  // abre pelo botao da engrenagem.
  // Controles do bloco Publicações: o que define e filtra as tabelas fica junto
  // delas, não no ⚙. Limiares de JCR, que faixas e posições de autoria entram,
  // o período customizado e (só no CV) que produções a página mostra. Os ids são
  // os de sempre (IDS_OPCOES_CV / IDS_OPCOES_RELATORIO), então quem lê e reage a
  // esses campos não muda. cfg: { ids, o (opcoesEfetivas), comPeriodo }.
  controlesPublicacoesHTML: function (cfg) {
    const ids = cfg.ids, o = cfg.o, rank = o.targetAuthorRank;
    const marc = (v) => (v ? ' checked' : '');
    const E = this.ESTILO;
    const num = 'width: 46px; padding: 1px 3px; text-align: center;';
    const grupo = (rotulo, corpo, dica = '') =>
      `<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px;"${dica ? ` title="${this._esc(dica)}"` : ''}><span style="color: ${E.suave}; min-width: 74px;">${rotulo}</span>${corpo}</div>`;
    const caixa = (id, marcado, rotulo, cor) =>
      `<label style="display: inline-flex; align-items: center; gap: 4px; cursor: pointer; white-space: nowrap;"><input type="checkbox" id="${id}"${marc(marcado)} style="margin: 0;">${cor ? `<span style="width: 10px; height: 10px; border-radius: 2px; background: ${cor};"></span>` : ''}${rotulo}</label>`;
    const faixas = [['high', 'Alto'], ['mid', 'Médio'], ['low', 'Baixo'], ['none', 'Sem JCR']]
      .map(([k, r]) => caixa(ids.jcr[k], o.filtros.jcr[k], r, o.cores[k])).join('');
    const autoria = caixa(ids.autor.first, o.filtros.author.first, `<span id="${ids.rotuloRank}">${rank}º autor</span>`)
      + caixa(ids.autor.last, o.filtros.author.last, 'Último') + caixa(ids.autor.others, o.filtros.author.others, 'Outras posições')
      + caixa(ids.autor.gc, o.filtros.author.gc, 'Grandes colaborações');
    const periodo = !cfg.comPeriodo ? '' : grupo('Na página',
      [['all', 'Todas'], ['recent', '5 anos'], ['last10', '10 anos'], ['custom', 'Customizado']].map(([v, r]) =>
        `<label style="cursor: pointer; white-space: nowrap;"><input type="radio" name="${ids.periodo}" value="${v}"${marc(o.filtros.period === v)} style="margin: 0 3px 0 0;">${r}</label>`).join(''),
      'Que produções do currículo a página mostra');
    return `<div class="lm-controles-pub no-print lm-stop-propagation lm-nao-exportar" style="display: flex; flex-direction: column; gap: 6px; padding: 8px 12px; border-bottom: 1px solid ${E.divisoria}; font-size: 0.85em; color: ${E.texto}; background: #fafbfc;">
      ${grupo('Faixas JCR', `${this.limiaresJcrHTML(ids, o.highJcr, o.lowJcr)}<span style="color: ${E.divisoria};">|</span>${faixas}`, 'Limiares das faixas e quais entram nas tabelas e listas')}
      ${grupo('Autoria', `<label style="white-space: nowrap;">Posição <input type="number" id="${ids.rank}" value="${rank}" min="1" max="99" style="${num}"></label><span style="color: ${E.divisoria};">|</span>${autoria}`, 'Posição de autoria acompanhada e quais posições entram')}
      ${grupo('Período', `<label style="white-space: nowrap;">Customizado: últimos <input type="number" id="${ids.custom}" value="${o.customYears}" min="0" style="${num}"> anos + o atual</label>`, 'É a última linha das tabelas por período (0 = só o ano atual)')}
      ${periodo}
    </div>`;
  },

  // O ⚙ guarda só o que vale para a extensão inteira e não tem lugar natural
  // numa tabela: de onde vêm as métricas (quais aparecem, planilhas importadas),
  // a consulta online (consentimento), as cores e se os filtros são lembrados.
  // Limiares, filtros, rank e período ficam no bloco Publicações
  // (controlesPublicacoesHTML).
  dialogoOpcoesHTML: function (cfg) {
    const ids = cfg.ids, o = cfg.o;
    const ia = this.iaEfetiva(o.ia), lembrete = this.lembreteEfetivo(o.lembrete);
    const marc = (v) => (v ? ' checked' : '');
    const caixa = 'border: 1px solid #ddd; border-radius: 6px; padding: 10px 12px; margin: 0;';
    const leg = 'font-weight: bold; padding: 0 4px; color: #333;';
    const cor = (k, rotulo) => `
        <label style="display: inline-flex; align-items: center; gap: 6px; margin: 3px 12px 3px 0; cursor: pointer;">
          <input type="color" id="${ids.cor[k]}" value="${o.cores[k]}" title="Cor da faixa ${rotulo}" style="width: 26px; height: 22px; padding: 0; border: 1px solid #ccc; cursor: pointer; background: transparent;">${rotulo}</label>`;
    return `
<div id="${ids.dialogo}" class="no-print" role="dialog" aria-modal="true" aria-labelledby="${ids.dialogo}-titulo"
     style="display: none; position: fixed; inset: 0; z-index: 2147483000; background: rgba(0,0,0,0.35); align-items: center; justify-content: center; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
  <div style="background: #fff; color: #333; border-radius: 8px; width: min(640px, 94vw); max-height: 90vh; overflow: auto; padding: 16px 18px; box-shadow: 0 8px 30px rgba(0,0,0,0.3); font-size: 13px; text-align: left;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
      <h3 id="${ids.dialogo}-titulo" style="margin: 0; font-size: 1.15em; color: #1565C0;">⚙️ Configurações</h3>
      <button type="button" data-fechar-opcoes title="Fechar (Esc)" style="border: none; background: none; font-size: 20px; cursor: pointer; color: #666; line-height: 1;">×</button>
    </div>
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 12px;">
      <fieldset style="${caixa}">
        <legend style="${leg}">Métricas de periódicos</legend>
        ${this.METRICAS.map(([k, r]) => `<label style="display: block; cursor: pointer; margin: 3px 0;"><input type="checkbox" data-metrica="${k}"${marc(this.metricasEfetivas(o.metricas)[k])}> ${r}</label>`).join('')}
        <div style="margin-top: 8px; border-top: 1px dashed #ddd; padding-top: 8px;">
          <label style="cursor: pointer; color: #1565C0; font-weight: bold;" title="CSV do SCImago (quartil oficial), da lista de fontes da Scopus (CiteScore), do JCR ou do Qualis. Os valores importados prevalecem sobre a base embutida.">
            📥 Importar planilha de métricas (CSV)
            <input type="file" data-importar-metricas accept=".csv,.txt,.tsv" style="display: none;">
          </label>
          <div data-importar-status style="color: #777; font-size: 0.9em; margin-top: 4px;"></div>
          <button type="button" data-limpar-importados style="display: none; margin-top: 4px; padding: 2px 8px; cursor: pointer; border: 1px solid #999; background: #fff; border-radius: 4px; font-size: 0.9em;">Remover planilhas importadas</button>
        </div>
        <div style="color: #777; font-size: 0.85em; margin-top: 6px;">${this.textoFontes()}</div>
      </fieldset>
      <fieldset style="${caixa}">
        <legend style="${leg}">Consulta online (opcional)</legend>
        <label style="display: block; cursor: pointer; margin: 3px 0;"><input type="checkbox" data-ods${marc(o.ods)}> ODS dos artigos (OpenAlex)</label>
        <div style="color: #777; font-size: 0.85em; margin: 4px 0;">Ligado por padrão. Envia ao OpenAlex só os DOIs dos artigos do currículo para trazer os Objetivos de Desenvolvimento Sustentável (ODS) que ele sugere para cada um. Desligado, nada é enviado.</div>
        <label style="display: block; cursor: pointer; margin: 8px 0 3px;"><input type="checkbox" data-consulta-online${marc(o.consultaOnline)}> Índice H em fontes abertas (OpenAlex e Crossref)</label>
        <div style="color: #777; font-size: 0.85em; margin: 4px 0;">Envia a esses serviços os DOIs dos artigos do currículo (e o ORCID, se houver) para contar as citações. São dados públicos, mas a consulta sai do seu computador. Desligado, nada é enviado.</div>
        <label style="display: block; cursor: pointer; margin: 8px 0 3px;"><input type="checkbox" data-fora-do-lattes${marc(o.foraDoLattes)}> Obras fora do Lattes (DataCite e OpenAlex)</label>
        <div style="color: #777; font-size: 0.85em; margin: 4px 0;">Envia o ORCID do currículo ao DataCite e ao OpenAlex para listar dados, software, preprints e artigos ligados a ele que não estão no Lattes. Só funciona em currículos com ORCID.</div>
        <label style="display: block; margin-top: 6px; font-size: 0.9em;" title="Opcional. Sem chave, o OpenAlex divide uma cota diária gratuita entre todos da mesma rede. Crie a sua, grátis, em openalex.org/settings/api.">Chave da API OpenAlex (opcional)
          <input type="text" data-openalex-chave value="${this._esc(o.openAlexChave || '')}" autocomplete="off" spellcheck="false" style="width: 100%; box-sizing: border-box; padding: 3px 6px; border: 1px solid #ccc; border-radius: 4px; margin-top: 2px;">
        </label>
      </fieldset>
      <fieldset style="${caixa}">
        <legend style="${leg}">Análise com IA (opcional)</legend>
        <label style="display: block; cursor: pointer; margin: 3px 0;"><input type="checkbox" data-ia-ativa${marc(ia.ativa)}> Gerar sugestões e planejamento com o Gemini</label>
        <div style="color: #777; font-size: 0.85em; margin: 4px 0;">Usa a <b>sua</b> chave da API do Google Gemini. Só os indicadores agregados do relatório são enviados (nenhum nome, título ou periódico), e só quando você clica em gerar, na Autoavaliação do relatório. A chave fica guardada neste navegador.</div>
        <label style="display: block; margin-top: 6px; font-size: 0.9em;" title="Crie em aistudio.google.com/apikey">Chave da API Gemini
          <input type="password" data-gemini-chave value="${this._esc(ia.chave)}" autocomplete="off" spellcheck="false" style="width: 100%; box-sizing: border-box; padding: 3px 6px; border: 1px solid #ccc; border-radius: 4px; margin-top: 2px;">
        </label>
        <label style="display: block; margin-top: 6px; font-size: 0.9em;">Modelo
          <input type="text" data-gemini-modelo value="${this._esc(ia.modelo)}" autocomplete="off" spellcheck="false" style="width: 100%; box-sizing: border-box; padding: 3px 6px; border: 1px solid #ccc; border-radius: 4px; margin-top: 2px;">
        </label>
      </fieldset>
      <fieldset style="${caixa}">
        <legend style="${leg}">Lembrete de atualização do Lattes</legend>
        <label style="display: block; margin: 3px 0;">Avisar quando o meu Lattes ficar sem atualização por
          <select data-lembrete-meses>${[[0, 'nunca (desligado)'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses'], [24, '24 meses']].map(([v, r]) => `<option value="${v}"${lembrete.meses === v ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
        <div style="color: #777; font-size: 0.85em; margin-top: 4px;">${lembrete.id
          ? `Meu currículo: <b>${this._esc(lembrete.nome || lembrete.id)}</b>${lembrete.ultimaAtualizacao ? ` · última atualização ${lembrete.ultimaAtualizacao.split('-').reverse().join('/')}` : ''}. <a href="#" data-lembrete-esquecer>trocar</a>`
          : 'Ligue o lembrete e abra o seu currículo no Lattes: o painel pergunta se ele é o seu. O aviso aparece no painel e no ícone da extensão.'}</div>
      </fieldset>
      <fieldset style="${caixa}">
        <legend style="${leg}">Cores das faixas de JCR</legend>
        ${cor('high', 'Alto')}${cor('mid', 'Médio')}${cor('low', 'Baixo')}${cor('none', 'Sem JCR')}
        <div><button type="button" id="${ids.restaurar}" style="margin-top: 8px; padding: 4px 10px; cursor: pointer; border: 1px solid #1565C0; color: #1565C0; background: #fff; border-radius: 4px;" title="Volta à paleta padrão, legível por daltônicos">↺ Restaurar cores padrão</button></div>
      </fieldset>
      <fieldset style="${caixa}">
        <legend style="${leg}">Filtros</legend>
        <label style="display: block; cursor: pointer; margin: 3px 0;" title="Ligado: os filtros do bloco Publicações (faixas, autoria, período) valem para o CV Lattes e para os relatórios e continuam na próxima vez. Desligado: cada tela começa mostrando tudo.">
          <input type="checkbox" id="${ids.lembrar}"${marc(o.lembrarFiltros)}> Lembrar os filtros entre telas e sessões
        </label>
        <div style="color: #777; font-size: 0.85em; margin-top: 4px;">Limiares de JCR, faixas, autoria e período ficam no bloco Publicações.</div>
      </fieldset>
    </div>
    <div style="display: flex; justify-content: flex-end; margin-top: 14px; border-top: 1px solid #eee; padding-top: 10px;">
      <button type="button" data-fechar-opcoes style="padding: 6px 16px; cursor: pointer; border: none; background: #1565C0; color: #fff; border-radius: 4px; font-weight: bold;">Fechar</button>
    </div>
  </div>
</div>`;
  },

  // Abre e fecha o dialogo (engrenagem, X, Fechar, Esc, clique fora) e liga o
  // "Restaurar cores". Como as telas se remontam a cada mudanca, a janela guarda se
  // o dialogo estava aberto, e ele reabre sozinho depois da remontagem.
  ligarDialogoOpcoes: function (doc, ids) {
    const dlg = doc.getElementById(ids.dialogo);
    if (!dlg) return;
    const win = doc.defaultView || window;
    const abrir = () => { dlg.style.display = 'flex'; win.__jcrOpcoesAbertas = true; };
    const fechar = () => { dlg.style.display = 'none'; win.__jcrOpcoesAbertas = false; };
    const botao = doc.getElementById(ids.abrir);
    if (botao) botao.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); abrir(); });
    dlg.querySelectorAll('[data-fechar-opcoes]').forEach(b => b.addEventListener('click', fechar));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) fechar(); });
    // um ouvinte de Esc por documento: a remontagem do relatorio (document.open)
    // apaga os ouvintes, entao o anterior e trocado, nunca acumulado
    if (win.__jcrOpcoesEsc) doc.removeEventListener('keydown', win.__jcrOpcoesEsc);
    win.__jcrOpcoesEsc = (e) => {
      const d = doc.getElementById(ids.dialogo);
      if (e.key === 'Escape' && d && d.style.display !== 'none') { d.style.display = 'none'; win.__jcrOpcoesAbertas = false; }
    };
    doc.addEventListener('keydown', win.__jcrOpcoesEsc);
    const restaurar = doc.getElementById(ids.restaurar);
    if (restaurar) restaurar.addEventListener('click', () => {
      const ks = ['high', 'mid', 'low', 'none'];
      ks.forEach(k => { const c = doc.getElementById(ids.cor[k]); if (c) c.value = this.CORES_PADRAO[k].toLowerCase(); });
      // um evento so: quem escuta le as quatro cores de uma vez
      const ult = doc.getElementById(ids.cor.none);
      if (ult) ult.dispatchEvent(new Event('change', { bubbles: true }));
    });
    this._ligarMetricas(doc, dlg);
    if (win.__jcrOpcoesAbertas) dlg.style.display = 'flex';
  },

  // Fontes da base embutida, para o diálogo e os rodapés.
  textoFontes: function () {
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    const f = bio && bio.fontes();
    if (!f) return 'Base de periódicos não carregada.';
    return `Fontes: ${f.qualis}; ${f.sjr} (quartil calculado por grande área ASJC); ${f.openalex}.`;
  },

  // Liga, no diálogo, a exibição das métricas e a importação de planilha.
  _ligarMetricas: function (doc, dlg) {
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    const status = dlg.querySelector('[data-importar-status]');
    const limpar = dlg.querySelector('[data-limpar-importados]');
    const mostrarStatus = (msg) => {
      const n = bio ? bio.totalImportado() : 0;
      if (status) status.textContent = msg || (n ? `${n} periódicos vindos de planilhas importadas.` : '');
      if (limpar) limpar.style.display = n ? 'inline-block' : 'none';
    };
    mostrarStatus();

    this.lerOpcoes().then(s => this.aplicarVisibilidadeMetricas(doc, s.metricas));
    dlg.querySelectorAll('[data-metrica]').forEach(chk => chk.addEventListener('change', async () => {
      const metricas = {};
      dlg.querySelectorAll('[data-metrica]').forEach(c => { metricas[c.getAttribute('data-metrica')] = c.checked; });
      this.aplicarVisibilidadeMetricas(doc, metricas);
      await this.salvarOpcoes({ metricas });
    }));

    const online = dlg.querySelector('[data-consulta-online]');
    const avisar = () => { try { (doc.defaultView || window).dispatchEvent(new CustomEvent('lm-consulta-online')); } catch (e) { /* sem janela */ } };
    if (online) online.addEventListener('change', async () => { await this.salvarOpcoes({ consultaOnline: online.checked }); avisar(); });
    const odsChk = dlg.querySelector('[data-ods]');
    if (odsChk) odsChk.addEventListener('change', async () => { await this.salvarOpcoes({ ods: odsChk.checked }); avisar(); });
    const fora = dlg.querySelector('[data-fora-do-lattes]');
    if (fora) fora.addEventListener('change', async () => { await this.salvarOpcoes({ foraDoLattes: fora.checked }); avisar(); });
    const chave = dlg.querySelector('[data-openalex-chave]');
    if (chave) chave.addEventListener('change', async () => { await this.salvarOpcoes({ openAlexChave: chave.value.trim() }); avisar(); });

    // Análise com IA e lembrete: gravados direto (a tela que usa relê ao montar)
    const avisarIA = () => { try { (doc.defaultView || window).dispatchEvent(new CustomEvent('lm-ia-mudou')); } catch (e) { /* sem janela */ } };
    const lerIA = () => ({ ativa: !!(dlg.querySelector('[data-ia-ativa]') || {}).checked,
      chave: ((dlg.querySelector('[data-gemini-chave]') || {}).value || '').trim(),
      modelo: ((dlg.querySelector('[data-gemini-modelo]') || {}).value || '').trim() });
    ['[data-ia-ativa]', '[data-gemini-chave]', '[data-gemini-modelo]'].forEach(sel => {
      const el = dlg.querySelector(sel);
      if (el) el.addEventListener('change', async () => { await this.salvarOpcoes({ ia: this.iaEfetiva(lerIA()) }); avisarIA(); });
    });
    const meses = dlg.querySelector('[data-lembrete-meses]');
    const notificarBadge = () => { try { chrome.runtime.sendMessage({ action: 'lembrete_badge' }, () => void chrome.runtime.lastError); } catch (e) { /* fora da extensão */ } };
    if (meses) meses.addEventListener('change', async () => {
      const atual = this.lembreteEfetivo((await this.lerOpcoes()).lembrete);
      await this.salvarOpcoes({ lembrete: Object.assign(atual, { meses: parseInt(meses.value, 10) || 0 }) });
      notificarBadge();
      try { (doc.defaultView || window).dispatchEvent(new CustomEvent('lm-lembrete-mudou')); } catch (e) { /* sem janela */ }
    });
    const esquecer = dlg.querySelector('[data-lembrete-esquecer]');
    if (esquecer) esquecer.addEventListener('click', async (e) => {
      e.preventDefault();
      const atual = this.lembreteEfetivo((await this.lerOpcoes()).lembrete);
      await this.salvarOpcoes({ lembrete: { meses: atual.meses, id: '', nome: '', ultimaAtualizacao: '', adiadoAte: '' } });
      notificarBadge();
      esquecer.parentNode.textContent = 'Abra o seu currículo no Lattes: o painel pergunta se ele é o seu.';
    });

    const arquivo = dlg.querySelector('[data-importar-metricas]');
    if (arquivo && bio) arquivo.addEventListener('change', () => {
      const f = arquivo.files && arquivo.files[0];
      if (!f) return;
      const leitor = new FileReader();
      leitor.onload = () => {
        bio.importarCSV(String(leitor.result || ''), (n) => {
          mostrarStatus(n ? `${n} periódicos importados de ${f.name}. Recarregue a página para aplicar.`
                          : `Nenhum periódico reconhecido em ${f.name} (é preciso uma coluna de ISSN).`);
        });
        arquivo.value = '';
      };
      leitor.readAsText(f);
    });
    if (limpar && bio) limpar.addEventListener('click', () => {
      bio.limparImportados(() => mostrarStatus('Planilhas importadas removidas. Recarregue a página para aplicar.'));
    });
  },
  COLORS: {
    highJcr: '#009988',
    midJcr: '#0077BB',
    lowJcr: '#EE7733',
    noJcr: '#CC3311',
    authorRank: '#009988',
    authorCount: '#666',
    footerText: '#333',
    border: '#ddd',
    borderLight: '#eee',
    backgroundHeader: '#f2f2f2',
    backgroundSubHeader: '#f9f9f9',
    alertBorder: '#ccc',
    spinnerBorder: '#f3f3f3',
    spinnerAccent: '#3498db'
  },

  GRAPH_COLORS: {
    highJcr: '#009988',
    midJcr: '#0077BB',
    lowJcr: '#EE7733',
    noJcr: '#CC3311',
    posDoc: '#EE3377'
  },

  // Linha vertical sutil que separa as colunas fora do eixo horizontal das que o
  // seguem: Ult/GC no grafico de autoria (o eixo e o rank). Sem ela essas barras
  // parecem mais um rank. Tracejada e de baixo contraste para separar sem competir com as
  // barras; align-self: stretch a faz ir do topo ate a linha de base do grafico.
  SEPARADOR_FORA_DO_EIXO: '<div aria-hidden="true" style="flex: 0 0 0; align-self: stretch; margin: 0 6px; border-left: 1px dashed rgba(0,0,0,0.25);"></div>',

  JOURNAL_STRIP_SUFFIXES: ['(print)', '(online)','(Cambridge. Online)','(Impresso)','(Internet)','(Philadelphia, PA)','(New York)','(São Paulo. Impresso)','(London. 1996. Print)'],

  // Fator de impacto de uma publicacao. Existem DOIS formatos, e isso nao e
  // descuido:
  //   impactFactor  e o que os leitores devolvem, em memoria (lattes_parser)
  //   jif           e o que fica gravado no banco — extractData converte na hora de
  //                 salvar (jif: pub.impactFactor ? parseFloat(...) : 0)
  //
  // Por isso cada lado prefere o formato do seu contexto: aqui e em content.js, que
  // trabalham com dados recem-lidos, impactFactor vem primeiro; o filtro do
  // relatorio em db_tools, que le do banco, inverte a ordem de proposito. Nao
  // "unifique" aquela ordem: ela esta certa para o lado dela.
  //
  // cvNeedsUpdate usa a presenca de impactFactor num registro GRAVADO como sinal de
  // formato antigo, que e o mesmo raciocinio visto do outro lado.
  valorJcr: function (pub) {
    if (!pub) return undefined;
    return pub.impactFactor !== undefined ? pub.impactFactor : pub.jif;
  },

  // Faixa de JCR de um valor de fator de impacto. Uma implementacao so: a regra
  // estava repetida em cinco lugares (tres aqui, uma em db_tools e uma em
  // content.js) e um limiar interpretado de forma diferente em qualquer uma delas
  // faria os mesmos artigos cairem em faixas distintas conforme a tela.
  //
  // Os limiares sao INCLUSIVOS: um artigo com JCR exatamente igual ao limiar alto
  // conta como alto. Valor ausente, zero, negativo ou nao numerico e 'noJcr' — o
  // artigo existe, so nao tem fator de impacto conhecido.
  //
  // O vocabulario aqui e o das estatisticas ('noJcr'). lattes_parser.faixaJcr usa
  // 'none' na mesma conta porque aquele valor vai para o atributo data-jcr-level do
  // DOM da pagina do Lattes, onde o CSS ja espera esse nome.
  faixaDeJcr: function (valor, alto, baixo) {
    if (valor === null || valor === undefined || valor === '' || valor === 0) return 'noJcr';
    const v = parseFloat(valor);
    if (isNaN(v) || v <= 0) return 'noJcr';
    if (v >= alto) return 'high';
    if (v >= baixo) return 'mid';
    return 'low';
  },

  formatNum: function(num) {
    return num.toFixed(2);
  },

  getAvg: function(sum, count) {
    return count > 0 ? this.formatNum(sum / count) : '0.00';
  },

  getSoftColor: function(hex, factor = 0.85) {
    let c = hex.startsWith('#') ? hex.substring(1) : hex;
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    if (c.length === 8) c = c.substring(0, 6); // #rrggbbaa: descarta o canal alpha
    const rgb = parseInt(c, 16);
    let r = (rgb >> 16) & 0xff;
    let g = (rgb >> 8) & 0xff;
    let b = (rgb >> 0) & 0xff;
    r = Math.round(r + (255 - r) * factor);
    g = Math.round(g + (255 - g) * factor);
    b = Math.round(b + (255 - b) * factor);
    return `rgb(${r}, ${g}, ${b})`;
  },

  // ---------------------------------------------------------------------------
  // Componentes visuais compartilhados. Todo bloco de tabela ou gráfico das
  // seções de indicadores (painel do CV e relatórios) sai do mesmo cartão, com
  // o mesmo cabeçalho e as mesmas células: quem chama não embrulha de novo
  // (cartão dentro de cartão dava borda dupla e uma faixa vazia no topo).
  // ---------------------------------------------------------------------------
  ESTILO: {
    borda: '#ddd',
    divisoria: '#eee',
    titulo: '#333',
    texto: '#444',
    suave: '#888',
    raio: '8px',
    destaque: '#fff8e1'
  },

  // Folha de estilo das tabelas de cartão (tabelaCartaoHTML). Algumas linhas
  // ainda vêm de geradores antigos com estilo inline (árvore de orientações,
  // linhas do painel do CV); esta folha as iguala às novas sem reescrever cada
  // uma. Escopo .lm-tabela (e não .rodape-cv, que pode ser classe do Lattes).
  estiloPadraoHTML: function() {
    const E = this.ESTILO;
    return `<style id="lm-estilo-padrao">
      .lm-tabela table { width: 100%; border-collapse: collapse; font-size: 0.9em; font-family: inherit; }
      .lm-tabela tbody > tr { border-bottom: 1px solid ${E.divisoria} !important; }
      .lm-tabela tbody > tr:last-child { border-bottom: none !important; }
      .lm-tabela tbody > tr > td, .lm-tabela thead > tr > th { padding: 6px 6px !important; border-left: none !important; }
      .lm-tabela tbody > tr > td:first-child, .lm-tabela thead > tr > th:first-child { padding-left: 12px !important; }
      .lm-tabela tbody > tr > td:last-child, .lm-tabela thead > tr > th:last-child { padding-right: 12px !important; }
      .toggle-table-btn, .toggle-icon, .lm-collapse-icon { display: inline-block; width: 1em; margin-right: 4px; text-align: center; cursor: pointer;
        color: ${E.suave} !important; font-family: inherit !important; font-weight: normal !important; font-size: 1em !important; }
      /* Tabela mais larga que o cartão (telas estreitas): rola na horizontal com barra fina
         sempre visível, a primeira coluna (período, indicador) fica parada e uma sombra
         na borda avisa que há mais colunas. Classes postas por ligarRolagemTabelas. */
      .lm-tabela { position: relative; }
      .lm-tabela > .lm-cartao-corpo { scrollbar-width: thin; scrollbar-color: #c4c4c4 transparent; }
      .lm-tabela > .lm-cartao-corpo::-webkit-scrollbar { height: 7px; }
      .lm-tabela > .lm-cartao-corpo::-webkit-scrollbar-thumb { background: #c4c4c4; border-radius: 4px; }
      .lm-tabela.lm-rola table > thead > tr > th:first-child, .lm-tabela.lm-rola table > tbody > tr > td:first-child {
        position: sticky; left: 0; z-index: 1; background: #fff; box-shadow: 1px 0 0 ${E.divisoria}; }
      .lm-tabela.lm-rola-dir::after, .lm-tabela.lm-rola-esq::before { content: ''; position: absolute; top: 0; bottom: 0; width: 16px;
        pointer-events: none; z-index: 2; }
      .lm-tabela.lm-rola-dir::after { right: 0; background: linear-gradient(to left, rgba(0,0,0,0.13), rgba(0,0,0,0)); }
      .lm-tabela.lm-rola-esq::before { left: var(--lm-col1, 0px); background: linear-gradient(to right, rgba(0,0,0,0.10), rgba(0,0,0,0)); }
      @media (max-width: 820px) {
        .lm-tabela table { font-size: 0.82em; }
        .lm-tabela tbody > tr > td, .lm-tabela thead > tr > th { padding: 5px 5px !important; }
        .lm-tabela tbody > tr > td:first-child, .lm-tabela thead > tr > th:first-child { padding-left: 8px !important; }
      }
    </style>`;
  },

  // Marca as tabelas de cartão (.lm-tabela) que não cabem na largura: lm-rola (primeira
  // coluna parada), lm-rola-dir / lm-rola-esq (sombra do lado em que há mais colunas).
  // Recalcula ao rolar e quando a tabela ou o cartão mudam de tamanho (janela, filtros,
  // período). Pode ser chamada de novo sobre a mesma raiz: cada tabela é ligada uma vez.
  ligarRolagemTabelas: function(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    const janela = (raiz.ownerDocument || raiz).defaultView || (typeof window !== 'undefined' ? window : null);
    const RO = janela && janela.ResizeObserver;
    const atualizar = (cartao, corpo) => {
      const sobra = corpo.scrollWidth - corpo.clientWidth;
      const rola = sobra > 1 && corpo.style.display !== 'none';
      cartao.classList.toggle('lm-rola', rola);
      cartao.classList.toggle('lm-rola-dir', rola && corpo.scrollLeft < sobra - 1);
      cartao.classList.toggle('lm-rola-esq', rola && corpo.scrollLeft > 1);
      const col1 = corpo.querySelector('tr > :first-child');
      if (rola && col1) cartao.style.setProperty('--lm-col1', col1.offsetWidth + 'px');
    };
    raiz.querySelectorAll('.lm-tabela').forEach(cartao => {
      const corpo = Array.from(cartao.children).find(c => c.classList && c.classList.contains('lm-cartao-corpo'));
      if (!corpo) return;
      atualizar(cartao, corpo);
      if (corpo.dataset.lmRolagem) return;
      corpo.dataset.lmRolagem = '1';
      corpo.addEventListener('scroll', () => atualizar(cartao, corpo), { passive: true });
      if (RO) {
        const ro = new RO(() => atualizar(cartao, corpo));
        ro.observe(corpo);
        const t = corpo.querySelector('table');
        if (t) ro.observe(t);
      }
    });
  },

  // Etiquetas de um artigo (os dados de etiquetasDoArtigo, em content.js) como pílulas
  // de mesma altura: métrica com fundo na cor da faixa; "Sem JCR"/"Sem Qualis" só com
  // contorno; autoria neutra ("5 autores · Último"). Usado no Lattes e na vitrine do site.
  ETIQUETA_BASE: 'display: inline-flex; align-items: center; box-sizing: border-box; height: 18px; padding: 0 7px; border-radius: 9px; font-size: 11px; line-height: 1; white-space: nowrap; font-family: inherit;',

  etiquetaHTML: function(e) {
    const base = this.ETIQUETA_BASE;
    if (e.autoria) {
      const txt = this._esc(String(e.texto || '').replace(/, ordem: /, ' · ordem ').replace(/ \+ et al\./, ' + et al.'));
      const pos = e.posicao ? ` · <b style="color: ${e.corPosicao}; margin-left: 3px;">${this._esc(e.posicao)}</b>` : '';
      return `<span class="lm-etiqueta" style="${base} border: 1px solid #cfd4da; color: #555; background: #fff; font-weight: 500;" title="Número de autores e a posição do pesquisador na lista">${txt}${pos}</span>`;
    }
    const cores = e.fundo
      ? `background: ${e.fundo}; color: ${e.cor || '#fff'}; border: 1px solid ${e.fundo};`
      : `background: #fff; color: ${e.cor}; border: 1px solid ${e.cor};`;
    return `<span class="lm-etiqueta${e.classe ? ' ' + e.classe : ''}" style="${base} ${cores} font-weight: ${e.peso === 'bold' ? 700 : 600};"${e.dica ? ` title="${this._esc(e.dica)}"` : ''}>${this._esc(e.texto)}</span>`;
  },

  linhaEtiquetasHTML: function(etiquetas) {
    return `<span class="lm-etiquetas" style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 4px;">${(etiquetas || []).map(e => this.etiquetaHTML(e)).join('')}</span>`;
  },

  // Kit de interface das páginas próprias da extensão (banco, relatórios): fonte,
  // fundo, painéis e botões. Botão neutro por padrão; .lm-btn-primario para a
  // ação principal da tela e .lm-btn-perigo para apagar. As classes antigas do
  // banco (.btn-export, .btn-refresh, .btn-clear, ...) viram apelidos destas, para
  // a página toda falar a mesma língua sem renomear cada botão.
  // Não vai para as páginas do CNPq (lá a fonte e o fundo são do Lattes).
  estiloInterfaceHTML: function() {
    const E = this.ESTILO;
    const neutro = `background: #fff; color: ${E.titulo}; border: 1px solid #ccc;`;
    return `<style id="lm-estilo-interface">
      body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif !important; background: #f4f5f7 !important; color: ${E.titulo}; }
      h1, h2 { color: ${E.titulo} !important; }
      .btn, .lm-btn { ${neutro} padding: 6px 12px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 13px; line-height: 1.3;
        transition: background 0.15s, border-color 0.15s; box-shadow: none; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; }
      .btn + .btn, .lm-btn + .lm-btn { margin-left: 6px; }
      .btn:hover, .lm-btn:hover { background: #f0f2f5; border-color: #b8b8b8; }
      .btn-export, .btn-refresh, .btn-view-report, .btn-rename-id, .btn-clear-id, .btn-export-group, .btn-open-cv { ${neutro} }
      .btn-export:hover, .btn-refresh:hover, .btn-view-report:hover, .btn-rename-id:hover, .btn-clear-id:hover, .btn-export-group:hover, .btn-open-cv:hover { background: #f0f2f5; }
      tbody .btn, .group-summary .btn { padding: 3px 7px; font-size: 13px; margin-right: 4px; }
      .lm-btn-primario { background: #1565C0 !important; color: #fff !important; border-color: #1565C0 !important; }
      .lm-btn-primario:hover { background: #0D47A1 !important; }
      .btn-clear, .btn-delete-row, .lm-btn-perigo { background: #fff !important; color: #c62828 !important; border: 1px solid #ef9a9a !important; }
      .btn-clear:hover, .btn-delete-row:hover, .lm-btn-perigo:hover { background: #ffebee !important; }
      select, input[type=text], input[type=number], input:not([type]) { font-family: inherit; font-size: 13px; padding: 4px 6px; border: 1px solid #ccc; border-radius: 6px; background: #fff; }
      .lm-painel { background: #fff; border: 1px solid ${E.borda}; border-radius: ${E.raio}; box-shadow: none; }
    </style>`;
  },

  // opcoes: { titulo, corpo, dica, classe, direita (texto à direita do título),
  //           recolhivel (usa <details>), aberto, id, rolagem (overflow-x no corpo) }
  cartaoHTML: function(opcoes) {
    const o = opcoes || {};
    const E = this.ESTILO;
    const classe = ['lm-cartao', o.classe || ''].join(' ').trim();
    // data-titulo nomeia o arquivo exportado; data-dados leva as linhas de um
    // gráfico (que não tem <table>) para o CSV/XLSX do cartão.
    const id = (o.id ? ` id="${this._esc(o.id)}"` : '')
      + (o.titulo ? ` data-titulo="${this._esc(o.titulo)}"` : '')
      + (Array.isArray(o.dados) && o.dados.length ? ` data-dados="${this._esc(JSON.stringify(o.dados))}"` : '');
    const caixa = `border: 1px solid ${E.borda}; border-radius: ${E.raio}; background: #fff; box-sizing: border-box; height: 100%; display: flex; flex-direction: column; overflow: hidden;`;
    const cab = `padding: 8px 12px; font-weight: bold; color: ${E.titulo}; border-bottom: 1px solid ${E.divisoria}; display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.95em;`;
    const direita = o.direita ? `<span class="lm-cartao-direita" style="font-weight: normal; font-size: 0.85em; color: ${E.suave};">${o.direita}</span>` : '';
    const titulo = `<span>${o.prefixo || ''}<span title="${this._esc(o.dica || '')}">${this._esc(o.titulo || '')}</span></span>${direita}`;
    const idCorpo = o.idCorpo ? ` id="${this._esc(o.idCorpo)}"` : '';
    const corpo = `<div class="lm-cartao-corpo"${idCorpo} style="padding: ${o.semMargem ? '0' : '10px 12px'}; flex: 1; flex-direction: column;${o.rolagem ? ' overflow-x: auto;' : ''} display: ${o.corpoOculto ? 'none' : 'flex'};">${o.corpo || ''}</div>`;
    if (o.recolhivel) {
      return `<details class="${classe}"${id}${o.aberto === false ? '' : ' open'} style="${caixa}">
        <summary class="lm-cartao-cab" style="${cab} cursor: pointer; list-style-position: inside;">${titulo}</summary>${corpo}</details>`;
    }
    // semCabecalho: quando o cartão é o único conteúdo de uma seção que já tem o
    // mesmo título (relatório), para não repetir "Patentes" sobre "Patentes".
    if (o.semCabecalho) return `<div class="${classe}"${id} style="${caixa}">${corpo}</div>`;
    return `<div class="${classe}"${id} style="${caixa}"><div class="lm-cartao-cab" style="${cab}">${titulo}</div>${corpo}</div>`;
  },

  // Linha de cartões lado a lado (quebra em telas estreitas). itens: HTML de
  // cartão, ou { html, id, classe, min } quando o contêiner precisa de id para
  // ser redesenhado depois (os filtros do painel do CV fazem isso).
  gradeHTML: function(itens, min = 300) {
    const cels = (itens || []).filter(Boolean).map(it => {
      const o = typeof it === 'string' ? { html: it } : it;
      return `<div${o.id ? ` id="${this._esc(o.id)}"` : ''} class="${o.classe || ''}" style="flex: 1; min-width: ${o.min || min}px; display: flex; flex-direction: column;">${o.html || ''}</div>`;
    }).join('');
    return `<div class="lm-grade" style="display: flex; gap: 12px; flex-wrap: wrap;">${cels}</div>`;
  },

  // Tabela dentro de um cartão: título no cabeçalho do cartão, cabeçalho da
  // tabela numa linha só (ths de _th), corpo de linhas. É o formato de todas as
  // tabelas de indicadores. opcoes: { titulo, dica, direita, classe, id,
  //   cabecalho (ths), corpo (trs), idTbody,
  //   chave + recolhida: no painel do CV, ícone ▾/▸ que recolhe o corpo
  //   (content.js liga o clique pelo .toggle-table-btn[data-target=chave]) }
  tabelaCartaoHTML: function(o) {
    const chave = o.chave ? this._esc(o.chave) : '';
    const idTbody = o.idTbody || (chave ? `tbody-${chave}` : '');
    const tabela = `<table>
        <thead><tr>${o.cabecalho || ''}</tr></thead>
        <tbody${idTbody ? ` id="${this._esc(idTbody)}"` : ''}>${o.corpo || ''}</tbody>
      </table>`;
    return this.cartaoHTML({
      titulo: o.titulo, dica: o.dica, direita: o.direita, id: o.id, semCabecalho: !!o.semTitulo && !chave,
      classe: ['rodape-cv lm-tabela', o.classe || ''].join(' ').trim(),
      prefixo: chave ? `<span class="toggle-table-btn" data-target="${chave}">${o.recolhida ? '▸' : '▾'}</span>` : '',
      idCorpo: chave ? `cartao-corpo-${chave}` : '', corpoOculto: !!(chave && o.recolhida),
      semMargem: true, rolagem: true, corpo: tabela
    });
  },

  // Rótulo de período nas tabelas: "Total (2004–2026)" com o nº de artigos embaixo.
  _rotuloPeriodoHTML: function(rotulo, sub) {
    return `${rotulo}${sub ? `<div style="color: ${this.ESTILO.suave}; font-size: 0.8em;">${sub}</div>` : ''}`;
  },

  // Cabeçalho da tabela de publicações (painel do CV e relatório). As faixas de
  // JCR têm o cabeçalho colorido sólido, como as de Qualis e quartis.
  cabecalhoPublicacoesHTML: function(alto, baixo, rank = 1) {
    const def = this.definicoesDeFaixas(alto, baixo).find(d => d.chave === 'jcr');
    const faixas = def.itens.map(it => this._th(this._esc(it.rotulo), it.vazio ? 'Artigos sem fator de impacto' : 'Artigos nesta faixa · Σ e média do JCR da faixa abaixo', '',
      ` background: ${it.cor}; color: #fff;${it.vazio ? ' opacity: .75;' : ''}`)).join('');
    return [
      this._th('Período', '', '', ' text-align: left;'),
      this._th('Artigos', 'Quantidade de artigos no período'),
      this._th('Σ JCR', 'Soma dos fatores de impacto'),
      this._th('μ JCR', 'Média do fator de impacto (soma / artigos com JCR)'),
      `<th id="th-author-rank-header" title="Artigos como ${rank}º autor" style="padding: 6px 8px; text-align: center; border-bottom: 2px solid ${this.ESTILO.borda}; font-size: 0.85em; color: ${this.ESTILO.texto}; white-space: nowrap;">${rank}º aut.</th>`,
      this._th('Últ. aut.', 'Artigos como último autor'),
      this._th('Aut./art.', 'Média de autores por artigo (exclui grandes colaborações)'),
      this._th('GC', 'Grandes colaborações (et al. ou COLLABORATION)'),
      faixas
    ].join('');
  },

  // Limiares das faixas de JCR, no próprio bloco Publicações (antes ficavam no ⚙,
  // longe da tabela que eles definem). ids: { high, low } — os mesmos ids de antes,
  // então quem lê e reage a esses campos (CV e relatório) não muda.
  limiaresJcrHTML: function(ids, alto, baixo) {
    const num = 'width: 52px; padding: 1px 3px; text-align: center;';
    return `<span class="lm-limiares" style="display: inline-flex; align-items: center; gap: 6px; font-weight: normal; white-space: nowrap;" title="Faixas de JCR: Alto ≥ primeiro valor; Médio ≥ segundo; abaixo, Baixo; sem fator de impacto, Sem JCR. Valem para o CV Lattes e os relatórios.">`
      + `Alto ≥ <input type="number" id="${ids.high}" value="${alto}" step="0.5" min="0" style="${num}">`
      + `Médio ≥ <input type="number" id="${ids.low}" value="${baixo}" step="0.5" min="0" style="${num}"></span>`;
  },

  // Tabela de publicações completa, num cartão. opcoes: { alto, baixo, rank,
  // chave, recolhida, direita, titulo }
  tabelaPublicacoesHTML: function(stats, anos, rotuloPeriodo, opcoes = {}) {
    const alto = opcoes.alto != null ? opcoes.alto : 7, baixo = opcoes.baixo != null ? opcoes.baixo : 1.5;
    return this.tabelaCartaoHTML({
      titulo: opcoes.titulo || 'Publicações', chave: opcoes.chave, recolhida: opcoes.recolhida, direita: opcoes.direita, semTitulo: opcoes.semTitulo,
      idTbody: opcoes.chave ? undefined : 'tbody-publicacoes-relatorio',
      dica: 'Artigos completos em periódicos, por período, com as faixas de JCR (limiares Alto/Médio no próprio bloco)',
      cabecalho: this.cabecalhoPublicacoesHTML(alto, baixo, opcoes.rank || 1),
      corpo: this.corpoTabelaPublicacoes(stats, anos, rotuloPeriodo, alto, baixo)
    });
  },

  // Uma tabela por indicador de periódico (Qualis, quartil SJR, quartil OpenAlex)
  // no formato da tabela de Publicações do JCR: os mesmos quatro períodos nas
  // linhas (Total, 10 anos, 5 anos, customizado), soma e média do indicador, e as
  // faixas nas colunas com cabeçalho colorido — "n (%)" e, embaixo, a média do
  // indicador na faixa —, mais a barra de distribuição. Autoria não se repete:
  // está na tabela do JCR. Cada cartão leva a classe lm-metrica-*, então o ⚙
  // esconde o indicador desligado. anos: { min, max, last10, recent, custom }.
  // Substitui, no bloco Publicações, a antiga tabela "Artigos por faixa".
  INDICADORES_PUBLICACOES: [
    { chave: 'qualis', titulo: 'Qualis CAPES 2021–2024', nome: 'pontos Qualis', siglaSoma: 'Σ pontos', siglaMedia: 'μ pontos',
      dica: 'Estrato Qualis Periódicos 2021-2024 (CAPES). Pontos de referência A1=100, A2=85, A3=70, A4=55, B1=40, B2=25, B3=10, B4=5; a média é por artigo do período.',
      destaque: ['A1', 'A2', 'A3', 'A4'], rotuloDestaque: 'Qualis A', mediaPorArtigo: true },
    { chave: 'sjr', titulo: 'SJR (SCImago) e quartil', nome: 'SJR', siglaSoma: 'Σ SJR', siglaMedia: 'μ SJR', campo: 'sjr',
      dica: 'SCImago Journal Rank do periódico e seu quartil por grande área ASJC (o oficial quando importado). Média entre os artigos com SJR.',
      destaque: ['Q1'], rotuloDestaque: 'Q1' },
    { chave: 'oa', titulo: 'Impacto OpenAlex e quartil', nome: 'impacto OpenAlex', siglaSoma: 'Σ OA', siglaMedia: 'μ OA', campo: 'oaImpacto',
      dica: 'Média de citações por trabalho em 2 anos (OpenAlex) e seu quartil no campo do periódico. Média entre os artigos com valor.',
      destaque: ['Q1'], rotuloDestaque: 'Q1' }
  ],

  _valorDoIndicador: function(pub, ind) {
    if (ind.chave === 'qualis') {
      const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
      const p = pub.qualisPontos != null ? Number(pub.qualisPontos) : (bio ? bio.qualisPontos(pub.qualis) : 0);
      return isNaN(p) ? 0 : p;
    }
    const v = Number(pub[ind.campo]);
    return pub[ind.campo] === null || pub[ind.campo] === undefined || pub[ind.campo] === '' || isNaN(v) || v <= 0 ? null : v;
  },

  // ---------------------------------------------------------------------------
  // Destaques de publicações: os artigos que batem o critério de destaque de cada
  // métrica (JCR no limiar "Alto"; Qualis A, Q1 SJR e Q1 OpenAlex, os mesmos das
  // tabelas por indicador), no quadriênio CAPES atual e ano a ano. Só lista: o
  // critério de cada artigo fica escrito ao lado dele, sem nota nem ranking.
  // metricas: as do ⚙ (desligada some dos critérios).
  criteriosDeDestaque: function(alto, metricas) {
    const m = this.metricasEfetivas(metricas);
    const ind = k => this.INDICADORES_PUBLICACOES.find(i => i.chave === k);
    const fx = (p, k) => this.faixasDoArtigo(p, alto, alto)[k];
    return [
      { chave: 'jcr', rotulo: `JCR ≥ ${Number(alto).toLocaleString('pt-BR')}`, cor: this.GRAPH_COLORS.highJcr,
        dica: `Fator de impacto no limiar "Alto" (${alto}), ajustável no bloco Publicações`,
        testa: p => { const v = parseFloat(this.valorJcr(p)); return !isNaN(v) && v >= alto; } },
      { chave: 'qualis', metrica: 'qualis', rotulo: ind('qualis').rotuloDestaque, cor: '#0077BB',
        dica: 'Qualis Periódicos 2021–2024 A1 a A4', testa: p => ind('qualis').destaque.indexOf(fx(p, 'qualis')) !== -1 },
      { chave: 'sjr', metrica: 'sjr', rotulo: 'Q1 SJR', cor: '#009988',
        dica: 'Primeiro quartil do SJR (SCImago)', testa: p => fx(p, 'sjr') === 'Q1' },
      { chave: 'oa', metrica: 'openalex', rotulo: 'Q1 OpenAlex', cor: '#33BBEE',
        dica: 'Primeiro quartil do impacto OpenAlex no campo do periódico', testa: p => fx(p, 'oa') === 'Q1' }
    ].filter(c => !c.metrica || m[c.metrica] !== false);
  },

  // -> { quadrienio: {ini, fim}, criterios, anos: [desc], porAno: { ano: { total, itens: [{ pub, criterios: [chave] }] } } }
  destaquesDePublicacoes: function(publications, opcoes = {}) {
    const atual = opcoes.anoAtual || new Date().getFullYear();
    const alto = opcoes.alto !== undefined && opcoes.alto !== null && !isNaN(opcoes.alto) ? Number(opcoes.alto) : 5;
    const criterios = this.criteriosDeDestaque(alto, opcoes.metricas);
    const porAno = {};
    this._pubsComAno(publications).forEach(p => {
      const ano = parseInt(p.year, 10);
      const g = porAno[ano] || (porAno[ano] = { total: 0, itens: [] });
      g.total++;
      const bate = criterios.filter(c => c.testa(p)).map(c => c.chave);
      if (bate.length) g.itens.push({ pub: p, criterios: bate });
    });
    // Ordem de escolha: mais critérios atendidos, depois JCR, pontos Qualis, SJR e
    // impacto OpenAlex. Ficam os `limite` primeiros de cada ano (padrão 2, como as
    // produções em destaque das fichas); os demais só entram na contagem.
    const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    const pontos = p => p.qualisPontos != null ? num(p.qualisPontos) : (bio ? num(bio.qualisPontos(p.qualis)) : 0);
    const chave = p => [num(this.valorJcr(p)), pontos(p), num(p.sjr), num(p.oaImpacto)];
    const limite = opcoes.limitePorAno === undefined ? 2 : opcoes.limitePorAno;
    Object.keys(porAno).forEach(a => {
      const g = porAno[a];
      g.itens.sort((x, y) => {
        if (y.criterios.length !== x.criterios.length) return y.criterios.length - x.criterios.length;
        const kx = chave(x.pub), ky = chave(y.pub);
        for (let i = 0; i < kx.length; i++) if (ky[i] !== kx[i]) return ky[i] - kx[i];
        return 0;
      });
      g.qualificados = g.itens.length;
      if (limite > 0) g.itens = g.itens.slice(0, limite);
    });
    return { quadrienio: this.quadrienioDe(atual), criterios, porAno, limite,
      anos: Object.keys(porAno).map(Number).sort((a, b) => b - a) };
  },

  destaquesHTML: function(publications, opcoes = {}) {
    const d = this.destaquesDePublicacoes(publications, opcoes);
    const titulo = 'Destaques de publicações';
    const dica = `Até ${d.limite || 'todos os'} artigo(s) por ano, entre os que batem o critério de destaque de cada métrica: ` + d.criterios.map(c => `${c.rotulo} (${c.dica})`).join('; ') + '. Escolhidos pelos que atendem mais critérios; no empate, maior JCR, depois Qualis, SJR e OpenAlex.';
    if (!d.anos.length || !d.criterios.length) return this.cartaoHTML({ titulo, dica, corpo: this._semDadosHTML('Sem artigos com ano') });
    const E = this.ESTILO;
    const q = d.quadrienio;
    const escopos = [{ k: 'quad', rotulo: `Quadriênio atual (${q.ini}–${q.fim})`, anos: d.anos.filter(a => a >= q.ini && a <= q.fim) }]
      .concat(d.anos.map(a => ({ k: String(a), rotulo: String(a), anos: [a] })));
    const selo = (texto, cor, dicaSelo, classe) => `<span class="${classe || ''}" title="${this._esc(dicaSelo || '')}" style="display: inline-block; padding: 0 6px; margin: 1px 3px 1px 0; border-radius: 3px; font-size: 0.78em; font-weight: bold; color: #fff; background: ${cor}; white-space: nowrap;">${this._esc(texto)}</span>`;
    const classeDe = c => c.metrica ? `lm-metrica-${c.metrica}` : '';
    const porChave = {};
    d.criterios.forEach(c => { porChave[c.chave] = c; });

    const variante = (esc) => {
      const itens = [], linhas = [];
      let total = 0, qualificados = 0;
      esc.anos.forEach(a => { total += d.porAno[a].total; qualificados += d.porAno[a].qualificados; d.porAno[a].itens.forEach(it => itens.push(it)); });
      const conta = d.criterios.map(c => ({ c, n: itens.filter(it => it.criterios.indexOf(c.chave) !== -1).length }));
      const limiteTxt = d.limite > 0 ? `até ${d.limite} por ano` : 'todos';
      const resumo = `<div style="display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: baseline; font-size: 0.88em; margin-bottom: 8px;">
          <span title="Escolhidos, em cada ano, pelos que atendem mais critérios; no empate, maior JCR, depois Qualis, SJR e OpenAlex"><strong>${itens.length}</strong> destaque(s) (${limiteTxt}) entre ${qualificados} artigo(s) que atendem algum critério, de ${total} no período</span>
          ${conta.map(x => `<span class="${classeDe(x.c)}" title="${this._esc(x.c.dica)}"><span style="display: inline-block; width: 9px; height: 9px; border-radius: 2px; background: ${x.c.cor};"></span> ${this._esc(x.c.rotulo)}: <strong>${x.n}</strong></span>`).join('')}
        </div>`;
      if (!itens.length) return resumo + this._semDadosHTML('Nenhum artigo bate os critérios neste período');
      let anoAnterior = null;
      itens.forEach(it => {
        const p = it.pub, ano = parseInt(p.year, 10);
        if (esc.anos.length > 1 && ano !== anoAnterior) {
          linhas.push(`<li style="list-style: none; margin: 8px 0 2px -18px; font-weight: bold; color: ${E.suave};">${ano}</li>`);
          anoAnterior = ano;
        }
        const crit = it.criterios.map(k => selo(porChave[k].rotulo, porChave[k].cor, porChave[k].dica, classeDe(porChave[k]))).join('');
        const jif = parseFloat(this.valorJcr(p));
        const metr = (!isNaN(jif) && jif > 0 ? selo('JCR ' + jif.toLocaleString('pt-BR', { maximumFractionDigits: 3 }), '#546e7a', 'Fator de impacto (JCR)') : '')
          + this.metricasDoArtigo(p, opcoes.metricas).map(m => selo(m.texto, m.cor, m.dica, m.chave === 'discente' ? '' : `lm-metrica-${m.chave}`)).join('');
        linhas.push(`<li style="margin: 3px 0; line-height: 1.35;">
            <div>${crit}<span style="font-size: 0.9em;">${this._esc(this._referenciaLimpa(p))}</span></div>
            <div style="margin-top: 1px; opacity: 0.85;">${metr}</div></li>`);
      });
      return resumo + `<ol style="margin: 0; padding-left: 18px;">${linhas.join('')}</ol>`;
    };

    const dados = [['Ano', 'Artigos', 'Atendem algum critério', 'Destaques'].concat(d.criterios.map(c => c.rotulo + ' (nos destaques)'))]
      .concat(d.anos.map(a => [a, d.porAno[a].total, d.porAno[a].qualificados, d.porAno[a].itens.length]
        .concat(d.criterios.map(c => d.porAno[a].itens.filter(it => it.criterios.indexOf(c.chave) !== -1).length))));
    const seletor = `<label class="no-print lm-nao-exportar" style="font-size: 0.85em; color: ${E.suave};">Ver
        <select data-lm-alternar style="font-size: 1em;">${escopos.map((e, i) => `<option value="${e.k}"${i === 0 ? ' selected' : ''}>${this._esc(e.rotulo)}</option>`).join('')}</select></label>`;
    const corpo = `<div class="lm-alternancia lm-destaques" style="padding: 8px 4px;">
        <div style="margin-bottom: 6px;">${seletor}</div>
        ${escopos.map((e, i) => `<div data-alternativa="${e.k}" class="${i ? 'lm-nao-exportar' : ''}" style="${i ? 'display: none;' : ''}">${variante(e)}</div>`).join('')}
      </div>`;
    return this.cartaoHTML({ titulo, dica, corpo, dados });
  },

  tabelasPorIndicadorHTML: function(publications, anos, rotuloCustom, alto, baixo) {
    const pubs = this._pubsComAno(publications);
    if (!pubs.length) return '';
    const E = this.ESTILO;
    const corTexto = cor => {
      const h = String(cor || '').replace('#', '');
      if (h.length !== 6) return '#fff';
      const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
      return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#222' : '#fff';
    };
    const periodos = [
      { rotulo: `Total (${anos.min}–${anos.max})`, ini: -Infinity },
      { rotulo: `10 anos (${anos.last10}–${anos.max})`, ini: anos.last10 },
      { rotulo: `5 anos (${anos.recent}–${anos.max})`, ini: anos.recent },
      { rotulo: String(rotuloCustom).replace(/ - /g, '–'), ini: anos.custom }
    ];
    const defs = this.definicoesDeFaixas(alto, baixo);
    const sub = txt => `<div style="color: ${E.suave}; font-size: 0.8em; white-space: nowrap;">${txt}</div>`;
    const fmt = (v, casas = 2) => Number(v).toFixed(casas);

    return this.INDICADORES_PUBLICACOES.map(ind => {
      const def = defs.find(d => d.chave === ind.chave);
      const cab = [
        this._th('Período', '', '', ' text-align: left;'),
        this._th('Artigos', 'Quantidade de artigos no período'),
        this._th(this._esc(ind.rotuloDestaque), `Artigos ${ind.rotuloDestaque} no período`),
        this._th(ind.siglaSoma, `Soma de ${ind.nome}`),
        this._th(ind.siglaMedia, ind.mediaPorArtigo ? `Média de ${ind.nome} por artigo` : `Média de ${ind.nome} entre os artigos com valor`)
      ].concat(def.itens.map(it => this._th(this._esc(it.rotulo), it.vazio ? 'Artigos sem classificação' : `Artigos nesta faixa · média de ${ind.nome} da faixa abaixo`, '',
        ` background: ${it.cor}; color: ${corTexto(it.cor)};${it.vazio ? ' opacity: .75;' : ''}`)))
        .concat([this._th('Distribuição')]).join('');

      const linhas = periodos.map(per => {
        const doPeriodo = pubs.filter(p => parseInt(p.year, 10) >= per.ini);
        const total = doPeriodo.length;
        const porFaixa = {};
        let soma = 0, comValor = 0;
        doPeriodo.forEach(p => {
          const k = this.faixasDoArtigo(p, alto, baixo)[ind.chave];
          const v = this._valorDoIndicador(p, ind);
          const f = porFaixa[k] || (porFaixa[k] = { n: 0, soma: 0, com: 0 });
          f.n++;
          if (v !== null) { f.soma += v; f.com++; soma += v; comValor++; }
        });
        const contagem = {};
        Object.keys(porFaixa).forEach(k => { contagem[k] = porFaixa[k].n; });
        const nDestaque = ind.destaque.reduce((s, k) => s + (contagem[k] || 0), 0);
        const media = ind.mediaPorArtigo ? (total ? soma / total : 0) : (comValor ? soma / comValor : 0);
        const cels = def.itens.map(it => {
          const f = porFaixa[it.k];
          if (!f || !f.n) return this._td('0', '', '', ' color: #bbb;');
          const detalhe = !it.vazio && !ind.mediaPorArtigo && f.com ? sub(`μ ${fmt(f.soma / f.com)}`) : '';
          return this._td(`${this._qtdPct(f.n, total)}${detalhe}`, '', '', ' white-space: nowrap;');
        }).join('');
        return `<tr>
          ${this._td(this._rotuloPeriodoHTML(this._esc(per.rotulo)), '', '', ' text-align: left; white-space: nowrap;')}
          ${this._td(`<b>${total}</b>`)}
          ${this._td(this._qtdPct(nDestaque, total), '', '', ' white-space: nowrap;')}
          ${this._td(ind.chave === 'qualis' ? String(Math.round(soma)) : fmt(soma))}
          ${this._td(total ? fmt(media, ind.mediaPorArtigo ? 1 : 2) : '—')}
          ${cels}
          ${this._td(this.barraDeFaixasHTML(def, contagem, { largura: 110 }))}
        </tr>`;
      }).join('');

      return this.tabelaCartaoHTML({
        titulo: ind.titulo, dica: ind.dica, classe: def.classe,
        cabecalho: cab, corpo: linhas
      });
    }).join('');
  },

  _semDadosHTML: function(texto) {
    return `<div style="display: flex; flex: 1; min-height: 120px; align-items: center; justify-content: center; color: #666; font-size: 0.9em;">${this._esc(texto)}</div>`;
  },

  // Área dos gráficos de barras verticais (rótulos de valor acima das barras).
  _areaDeBarrasHTML: function(barras, altura = 150) {
    return `<div style="display: flex; align-items: flex-end; flex: 1; min-height: ${altura}px; padding: 18px 0 8px; border-bottom: 1px solid ${this.ESTILO.borda};">${barras}</div>`;
  },

  // Células das tabelas de indicadores (quadriênio, faixas).
  _th: function(txt, dica = '', classe = '', estilo = '') {
    return `<th class="${classe}" title="${this._esc(dica)}" style="padding: 6px 8px; text-align: center; border-bottom: 2px solid ${this.ESTILO.borda}; font-size: 0.85em; color: ${this.ESTILO.texto}; white-space: nowrap;${estilo}">${txt}</th>`;
  },

  _td: function(txt, classe = '', dica = '', estilo = '') {
    return `<td class="${classe}" title="${this._esc(dica)}" style="padding: 6px 8px; text-align: center; border-bottom: 1px solid ${this.ESTILO.divisoria};${estilo}">${txt}</td>`;
  },

  // "12 (34%)": quantidade com a porcentagem em cinza, igual em toda tabela.
  _qtdPct: function(n, total) {
    if (!n || !total) return `${n || 0}`;
    return `${n} <span style="color: ${this.ESTILO.suave}; font-size: 0.85em;">(${Math.round(100 * n / total)}%)</span>`;
  },


  calculateReportStats: function(publications, patents, events, supervisions, declaredCitations, currentYear, customYears, startYearRecent, startYearLast10, startYearCustom, highJcr, lowJcr, targetAuthorRank = 1) {
    const createStatObj = () => ({ count: 0, sum: 0 });
    const createCitationObj = () => ({ wos: [], scopus: [] });
    const createPatentObj = () => ({ total: 0, statusCounts: {} });
    const createEventObj = () => ({ total: 0, typeCounts: {} });
    // avaliados: artigos em que deu para procurar discentes (ver discentesDoArtigo)
    const createDiscenteObj = () => ({ avaliados: 0, com: 0, discente: 0, egresso: 0, ambos: 0, niveis: {} });

    const createTotalStatObj = () => ({
      count: 0,
      sum: 0,
      countWithJcr: 0,
      gcCount: 0,
      firstAuthorCount: 0,
      lastAuthorCount: 0,
      sumIfDivAuthors: 0,
      sumAuthors: 0,
      sumAuthorsNonGc: 0,
      countNonGc: 0
    });

    const createQualisObj = () => ({
      A1: 0, A2: 0, A3: 0, A4: 0,
      B1: 0, B2: 0, B3: 0, B4: 0,
      C: 0, NC: 0,
      totalA: 0,
      sumPontos: 0
    });
    const createQuartilObj = () => ({ Q1: 0, Q2: 0, Q3: 0, Q4: 0, none: 0 });
    const createMetricObj = () => ({ sum: 0, count: 0 });

    const stats = {
      all: { high: createStatObj(), mid: createStatObj(), low: createStatObj(), noJcr: 0, total: createTotalStatObj(), citations: createCitationObj(), patents: createPatentObj(), events: createEventObj(), qualis: createQualisObj(), quartil: createQuartilObj(), sjr: createMetricObj(), citeScore: createMetricObj(), oaImpacto: createMetricObj(), quartilOa: createQuartilObj(), doaj: 0, discentes: createDiscenteObj() },
      recent: { high: createStatObj(), mid: createStatObj(), low: createStatObj(), noJcr: 0, total: createTotalStatObj(), citations: createCitationObj(), patents: createPatentObj(), events: createEventObj(), qualis: createQualisObj(), quartil: createQuartilObj(), sjr: createMetricObj(), citeScore: createMetricObj(), oaImpacto: createMetricObj(), quartilOa: createQuartilObj(), doaj: 0, discentes: createDiscenteObj() },
      last10: { high: createStatObj(), mid: createStatObj(), low: createStatObj(), noJcr: 0, total: createTotalStatObj(), citations: createCitationObj(), patents: createPatentObj(), events: createEventObj(), qualis: createQualisObj(), quartil: createQuartilObj(), sjr: createMetricObj(), citeScore: createMetricObj(), oaImpacto: createMetricObj(), quartilOa: createQuartilObj(), doaj: 0, discentes: createDiscenteObj() },
      custom: { high: createStatObj(), mid: createStatObj(), low: createStatObj(), noJcr: 0, total: createTotalStatObj(), citations: createCitationObj(), patents: createPatentObj(), events: createEventObj(), qualis: createQualisObj(), quartil: createQuartilObj(), sjr: createMetricObj(), citeScore: createMetricObj(), oaImpacto: createMetricObj(), quartilOa: createQuartilObj(), doaj: 0, discentes: createDiscenteObj() }
    };

    let minYear = currentYear;
    let maxYear = currentYear;

    const targetRank = parseInt(targetAuthorRank) || 1;

    if (publications && Array.isArray(publications)) {
      for (const pub of publications) {
        if (!isNaN(pub.year)) {
          if (pub.year < minYear) minYear = pub.year;
          if (pub.year > maxYear) maxYear = pub.year;
        }
        
        const impactFactorStr = this.valorJcr(pub);
        
        let isFirstAuthor = false;
        if (targetRank === 1) {
          isFirstAuthor = pub.isFirstAuthor;
          if (isFirstAuthor === undefined) {
            isFirstAuthor = pub.authorRank === 1;
          }
        } else {
          isFirstAuthor = pub.authorRank === targetRank;
        }
        
        let isLastAuthor = pub.isLastAuthor;
        if (isLastAuthor === undefined) {
            isLastAuthor = (pub.authorRank === pub.authorCount && !pub.hasEtAl && pub.authorCount > 1);
        }
        
        // ifVal so e usado para somar impacto, entao vale 0 sempre que a faixa e noJcr
        const category = this.faixaDeJcr(impactFactorStr, highJcr, lowJcr);
        const ifVal = category === 'noJcr' ? 0 : parseFloat(impactFactorStr);

        const updateStats = (periodStats) => {
          if (category === 'noJcr') {
            periodStats.noJcr++;
          } else {
            periodStats[category].count++;
            periodStats[category].sum += ifVal;
            periodStats.total.sum += ifVal;
            periodStats.total.countWithJcr++;

            if (pub.authorCount > 0) {
              periodStats.total.sumIfDivAuthors += (ifVal / pub.authorCount);
            }
          }

          if (pub.authorCount > 0) {
            periodStats.total.sumAuthors += pub.authorCount;
          }
          periodStats.total.count++;
          
          if (pub.hasEtAl) {
            periodStats.total.gcCount++;
          } else {
            periodStats.total.countNonGc++;
            if (pub.authorCount > 0) {
              periodStats.total.sumAuthorsNonGc += pub.authorCount;
            }
          }
          
          if (isFirstAuthor) {
            periodStats.total.firstAuthorCount++;
          }
          if (isLastAuthor) {
            periodStats.total.lastAuthorCount++;
          }

          if (pub.wosCitations) periodStats.citations.wos.push(pub.wosCitations);
          if (pub.scopusCitations) periodStats.citations.scopus.push(pub.scopusCitations);

          // Qualis e Quartis
          const bio = (typeof window !== 'undefined' && window.LMBibliometrics)
            ? window.LMBibliometrics
            : (typeof LMBibliometrics !== 'undefined' ? LMBibliometrics : null);

          const q = String(pub.qualis || 'NC').toUpperCase();
          if (periodStats.qualis[q] !== undefined) {
            periodStats.qualis[q]++;
          } else {
            periodStats.qualis.NC++;
          }
          if (['A1', 'A2', 'A3', 'A4'].includes(q)) {
            periodStats.qualis.totalA++;
          }
          const pontos = pub.qualisPontos || (bio ? bio.qualisPontos(q) : 0);
          periodStats.qualis.sumPontos += pontos;

          const quart = String(pub.quartil || 'none').toUpperCase();
          if (['Q1', 'Q2', 'Q3', 'Q4'].includes(quart)) {
            periodStats.quartil[quart]++;
          } else {
            periodStats.quartil.none++;
          }

          const quartOa = String(pub.oaQuartil || 'none').toUpperCase();
          if (['Q1', 'Q2', 'Q3', 'Q4'].includes(quartOa)) periodStats.quartilOa[quartOa]++;
          else periodStats.quartilOa.none++;

          const vOa = parseFloat(pub.oaImpacto);
          if (!isNaN(vOa) && vOa > 0) {
            periodStats.oaImpacto.sum += vOa;
            periodStats.oaImpacto.count++;
          }
          if (pub.doaj) periodStats.doaj++;
          if (Array.isArray(pub.discentes)) {
            const ds = periodStats.discentes;
            ds.avaliados++;
            if (pub.discentes.length) {
              ds.com++;
              const temD = pub.discentes.some(d => d.vinculo === 'discente');
              const temE = pub.discentes.some(d => d.vinculo === 'egresso');
              if (temD) ds.discente++;
              if (temE) ds.egresso++;
              if (temD && temE) ds.ambos++;
              new Set(pub.discentes.map(d => d.nivel)).forEach(n => { ds.niveis[n] = (ds.niveis[n] || 0) + 1; });
            }
          }

          if (pub.sjr) {
            const vs = parseFloat(pub.sjr);
            if (!isNaN(vs) && vs > 0) {
              periodStats.sjr.sum += vs;
              periodStats.sjr.count++;
            }
          }

          if (pub.citeScore) {
            const vc = parseFloat(pub.citeScore);
            if (!isNaN(vc) && vc > 0) {
              periodStats.citeScore.sum += vc;
              periodStats.citeScore.count++;
            }
          }
        };

        updateStats(stats.all);
        if (pub.year >= startYearRecent) updateStats(stats.recent);
        if (pub.year >= startYearLast10) updateStats(stats.last10);
        if (pub.year >= startYearCustom) updateStats(stats.custom);
      }
    }

    if (patents && Array.isArray(patents)) {
        for (const patent of patents) {
          const updatePatentStats = (periodStats) => {
            periodStats.patents.total++;
            const status = patent.currentStatus || 'Desconhecido';
            periodStats.patents.statusCounts[status] = (periodStats.patents.statusCounts[status] || 0) + 1;
          };
          updatePatentStats(stats.all);
          if (patent.year >= startYearRecent) updatePatentStats(stats.recent);
          if (patent.year >= startYearLast10) updatePatentStats(stats.last10);
          if (patent.year >= startYearCustom) updatePatentStats(stats.custom);
        }
    }

    if (events && Array.isArray(events)) {
        for (const event of events) {
          const updateEventStats = (periodStats) => {
            periodStats.events.total++;
            let type = event.type || 'Desconhecido';
            type = type.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
            periodStats.events.typeCounts[type] = (periodStats.events.typeCounts[type] || 0) + 1;
          };
          updateEventStats(stats.all);
          if (event.year >= startYearRecent) updateEventStats(stats.recent);
          if (event.year >= startYearLast10) updateEventStats(stats.last10);
          if (event.year >= startYearCustom) updateEventStats(stats.custom);
        }
    }

    const processCitations = (citationObj) => {
      const calculateHIndex = (citations) => {
        citations.sort((a, b) => b - a);
        let h = 0;
        for (let i = 0; i < citations.length; i++) {
          if (citations[i] >= i + 1) h = i + 1;
          else break;
        }
        return h;
      };
      const sum = (arr) => arr.reduce((a, b) => a + b, 0);
      return {
        wos: { sum: sum(citationObj.wos), hIndex: calculateHIndex(citationObj.wos) },
        scopus: { sum: sum(citationObj.scopus), hIndex: calculateHIndex(citationObj.scopus) }
      };
    };

    return {
      all: { ...stats.all, citations: processCitations(stats.all.citations) },
      recent: { ...stats.recent, citations: processCitations(stats.recent.citations) },
      last10: { ...stats.last10, citations: processCitations(stats.last10.citations) },
      custom: { ...stats.custom, citations: processCitations(stats.custom.citations) },
      supervisions: supervisions || {},
      patents: patents || { total: 0, statusCounts: {} },
      events: events || { total: 0, typeCounts: {} },
      declaredCitations: declaredCitations || null,
      highJcr,
      lowJcr,
      minYear,
      maxYear,
      customYears
    };
  },

  // Corpo da tabela de estatisticas de publicacoes: Total, 10 anos, 5 anos e o
  // periodo escolhido pelo usuario, nesta ordem.
  //
  // Existe porque as quatro linhas estavam escritas em TRES lugares — a tabela do
  // topo do CV, a mesma tabela redesenhada quando se mexe nos filtros, e o
  // relatorio — e uma delas tinha 5 e 10 anos trocados. Os numeros estavam certos
  // nas duas, mas as linhas mudavam de lugar ao marcar o filtro, o que faz o leitor
  // comparar periodos diferentes sem perceber.
  //
  // rotuloPeriodo e o unico texto que varia: no CV e um <input> editavel, no
  // relatorio e so o numero.
  corpoTabelaPublicacoes: function (stats, anos, rotuloPeriodo, alto, baixo) {
    return [
      this.generateRow(`Total (${anos.min}–${anos.max})`, stats.all, alto, baixo),
      this.generateRow(`10 anos (${anos.last10}–${anos.max})`, stats.last10, alto, baixo),
      this.generateRow(`5 anos (${anos.recent}–${anos.max})`, stats.recent, alto, baixo),
      this.generateRow(String(rotuloPeriodo).replace(/ - /g, '–'), stats.custom, alto, baixo),
    ].join(String.fromCharCode(10));
  },

  // Uma linha da tabela de publicações. Faixas como na tabela de faixas:
  // "n (%)" e, embaixo, Σ e média do JCR da faixa.
  generateRow: function(label, data, alto, baixo) {
    const E = this.ESTILO;
    const t = data.total;
    const td = (txt, dica = '', estilo = '') => this._td(txt, '', dica, estilo);
    const sub = txt => `<div style="color: ${E.suave}; font-size: 0.8em; white-space: nowrap;">${txt}</div>`;
    const faixa = (f) => {
      if (!f.count) return td('0', '', ' color: #bbb;');
      return td(`${this._qtdPct(f.count, t.count)}${sub(`Σ ${this.formatNum(f.sum)} · μ ${this.getAvg(f.sum, f.count)}`)}`, '', ' white-space: nowrap;');
    };
    return `
      <tr>
        ${td(this._rotuloPeriodoHTML(label), '', ' text-align: left; white-space: nowrap;')}
        ${td(`<b>${t.count}</b>`)}
        ${td(this.formatNum(t.sum))}
        ${td(this.getAvg(t.sum, t.countWithJcr))}
        ${td(t.firstAuthorCount)}
        ${td(t.lastAuthorCount)}
        ${td(this.getAvg(t.sumAuthorsNonGc, t.countNonGc), 'Média de autores (exclui GC)')}
        ${td(t.gcCount)}
        ${faixa(data.high)}
        ${faixa(data.mid)}
        ${faixa(data.low)}
        ${data.noJcr ? td(this._qtdPct(data.noJcr, t.count), '', ' white-space: nowrap;') : td('0', '', ' color: #bbb;')}
      </tr>`;
  },

  // ÓRFÃ PROPOSITAL — não remover. Saiu do painel do CV e do relatório porque
  // repetia a linha "Total" da tabela "Artigos por faixa" (generateFaixasTableHTML).
  // Fica pronta caso se queira de volta o histograma isolado.
  generateQualisHistogramHTML: function(publications) {
    const counts = { A1: 0, A2: 0, A3: 0, A4: 0, B1: 0, B2: 0, B3: 0, B4: 0, C: 0, NC: 0 };
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics)
      ? window.LMBibliometrics
      : (typeof LMBibliometrics !== 'undefined' ? LMBibliometrics : null);

    const pubs = Array.isArray(publications) ? publications : [];
    pubs.forEach(pub => {
      const q = String(pub.qualis || 'NC').toUpperCase();
      if (counts[q] !== undefined) counts[q]++;
      else counts.NC++;
    });

    const total = pubs.length;
    const maxCount = Math.max(1, ...Object.values(counts));
    const estratos = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C', 'NC'];

    let barsHTML = '';
    estratos.forEach(e => {
      const count = counts[e];
      const heightPercent = maxCount > 0 ? (count / maxCount) * 100 : 0;
      const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
      const color = bio ? bio.qualisCor(e) : '#777';

      barsHTML += `
        <div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 1; min-width: 22px; margin: 0 2px; height: 100%;">
          <div style="font-size: 0.8em; color: #555; margin-bottom: 3px; font-weight: bold;" title="${count} artigos (${pct}%)">${count > 0 ? count : ''}</div>
          <div style="width: 85%; background-color: ${color}; height: ${heightPercent}%; min-height: ${count > 0 ? 3 : 0}px; border-radius: 3px 3px 0 0; transition: height 0.3s;" title="Qualis ${e}: ${count} artigos (${pct}%)"></div>
          <div style="font-size: 0.75em; font-weight: bold; color: ${color}; margin-top: 4px; white-space: nowrap; text-align: center;">${e === 'NC' ? 'Sem' : e}</div>
        </div>
      `;
    });

    return this.cartaoHTML({ titulo: 'Distribuição Qualis CAPES 2021–2024', classe: 'lm-metrica-qualis', direita: `${total} artigos`,
      dica: 'Qualis Periódicos 2021-2024 (CAPES/Sucupira). Sem: periódico sem classificação.', corpo: this._areaDeBarrasHTML(barsHTML, 130) });
  },

  // ÓRFÃ PROPOSITAL — não remover. Saiu do painel do CV e do relatório porque
  // repetia a linha "Total" da tabela "Artigos por faixa" (generateFaixasTableHTML).
  // Fica pronta caso se queira de volta o histograma isolado.
  // Quartis do SJR (padrão) ou de outro campo de quartil da publicação.
  generateQuartileHistogramHTML: function(publications, campo = 'quartil', titulo = 'Quartis SJR (por grande área)', dica = 'Quartil do SJR (SCImago) calculado dentro da grande área ASJC do periódico, ou o oficial quando importado por planilha.') {
    const counts = { Q1: 0, Q2: 0, Q3: 0, Q4: 0, none: 0 };
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics)
      ? window.LMBibliometrics
      : (typeof LMBibliometrics !== 'undefined' ? LMBibliometrics : null);

    const pubs = Array.isArray(publications) ? publications : [];
    pubs.forEach(pub => {
      const q = String(pub[campo] || 'none').toUpperCase();
      if (['Q1', 'Q2', 'Q3', 'Q4'].includes(q)) counts[q]++;
      else counts.none++;
    });

    const total = pubs.length;
    const maxCount = Math.max(1, ...Object.values(counts));
    const labels = [
      { k: 'Q1', rotulo: 'Q1 (Top 25%)' },
      { k: 'Q2', rotulo: 'Q2 (25-50%)' },
      { k: 'Q3', rotulo: 'Q3 (50-75%)' },
      { k: 'Q4', rotulo: 'Q4 (75-100%)' },
      { k: 'none', rotulo: 'Sem Quartil' }
    ];

    let barsHTML = '';
    labels.forEach(item => {
      const count = counts[item.k];
      const heightPercent = maxCount > 0 ? (count / maxCount) * 100 : 0;
      const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
      const color = bio ? bio.quartilCor(item.k) : '#777';

      barsHTML += `
        <div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 1; min-width: 30px; margin: 0 4px; height: 100%;">
          <div style="font-size: 0.8em; color: #555; margin-bottom: 3px; font-weight: bold;" title="${count} artigos (${pct}%)">${count > 0 ? count : ''}</div>
          <div style="width: 75%; background-color: ${color}; height: ${heightPercent}%; min-height: ${count > 0 ? 3 : 0}px; border-radius: 3px 3px 0 0; transition: height 0.3s;" title="${item.rotulo}: ${count} artigos (${pct}%)"></div>
          <div style="font-size: 0.75em; font-weight: bold; color: ${color}; margin-top: 4px; white-space: nowrap; text-align: center;">${item.k === 'none' ? 'Sem' : item.k}</div>
        </div>
      `;
    });

    return this.cartaoHTML({ titulo, dica, direita: `${total} artigos`, corpo: this._areaDeBarrasHTML(barsHTML, 130) });
  },

  // ÓRFÃ PROPOSITAL — não remover. Saiu do painel do CV e do relatório porque
  // repetia a linha "Total" da tabela "Artigos por faixa" (generateFaixasTableHTML).
  // Fica pronta caso se queira de volta o histograma isolado.
  // Quartis do impacto OpenAlex (média de citações em 2 anos, percentil no campo).
  generateOpenAlexQuartileHistogramHTML: function(publications) {
    return this.generateQuartileHistogramHTML(publications, 'oaQuartil', 'Quartis de impacto OpenAlex',
      'Percentil da média de citações em 2 anos (OpenAlex) entre os periódicos do mesmo campo. Métrica aberta, alternativa ao JCR.');
  },

  // Recalcula as métricas de periódico (Qualis, SJR, OpenAlex) de cada publicação
  // a partir do ISSN, com a base embutida atual. Corrige registros gravados por
  // versões anteriores, inclusive os valores estimados da v1.9.0.
  atualizarMetricas: function(publications) {
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    if (!bio || !Array.isArray(publications)) return publications;
    publications.forEach(p => bio.aplicarMetricas(p));
    return publications;
  },

  // ---------------------------------------------------------------------------
  // Produção com discentes e egressos (indicador das fichas de avaliação da CAPES).
  //
  // Cruza os autores de cada artigo, no formato de citação do Lattes ("LIMA, P. R."),
  // com os nomes completos dos orientandos ("Paulo Roberto de Lima"). A regra é
  // conservadora — na dúvida, não casa: mesmo sobrenome final, mesma inicial (ou
  // mesmo prenome) e as demais iniciais da citação presentes entre os nomes do meio.
  // O próprio pesquisador (authorRank) fica fora, porque pode ter as mesmas iniciais
  // de um aluno.
  //
  // Só mestrado e doutorado. A referência é o QUADRIÊNIO CAPES do artigo: quem
  // estava no curso em algum momento desse quadriênio (inclusive quem defendeu
  // nele) é DISCENTE; quem defendeu antes do início do quadriênio é EGRESSO, sem
  // limite de anos. Artigos anteriores ao início do curso não contam (o início é
  // o informado no Lattes ou, se faltar, a conclusão menos a duração do curso).
  //
  // pub.discentes = [{ nome, nivel, vinculo: 'discente'|'egresso' }]; lista vazia
  // quando o artigo foi avaliado e não tem nenhum; ausente quando não dá para
  // avaliar (sem nomes de autores — a página de produções do efomento só traz a
  // quantidade — ou sem orientações).
  // ---------------------------------------------------------------------------
  DURACAO_CURSO: { doutorado: 5, mestrado: 3, graduacao: 4, posdoc: 3, outra: 3 },
  NIVEIS_DISCENTE: { doutorado: 'Doutorado', mestrado: 'Mestrado', graduacao: 'Graduação (IC/TCC)', posdoc: 'Pós-doutorado', outra: 'Outra natureza' },

  _tokensPessoa: function(nome) {
    const PARTICULAS = ['da', 'de', 'do', 'das', 'dos', 'e', 'd', 'del', 'della', 'di', 'du', 'van', 'von', 'y'];
    const SUFIXOS = ['junior', 'jr', 'filho', 'filha', 'neto', 'neta', 'sobrinho', 'sobrinha'];
    const t = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z]/g, ' ').split(/\s+/).filter(p => p && PARTICULAS.indexOf(p) === -1);
    while (t.length > 1 && SUFIXOS.indexOf(t[t.length - 1]) !== -1) t.pop();
    return t;
  },

  // "LIMA, P. R." / "de Lima, Paulo R." -> { sobrenome: 'lima', prenomes: ['p', 'r'] }
  _nomeDeCitacao: function(citacao) {
    const c = String(citacao || '');
    const i = c.indexOf(',');
    if (i === -1) return null;
    const sob = this._tokensPessoa(c.slice(0, i));
    const pre = this._tokensPessoa(c.slice(i + 1));
    if (!sob.length || !pre.length) return null;
    return { sobrenome: sob[sob.length - 1], prenomes: pre };
  },

  // A citação pode ser desta pessoa (nome completo)?
  citacaoCasaComNome: function(citacao, nomeCompleto) {
    const cit = this._nomeDeCitacao(citacao);
    const t = this._tokensPessoa(nomeCompleto);
    if (!cit || t.length < 2) return false;
    if (t[t.length - 1] !== cit.sobrenome) return false;
    const bate = (pedaco, nome) => pedaco.length === 1 ? nome[0] === pedaco : nome === pedaco;
    if (!bate(cit.prenomes[0], t[0])) return false;
    const meio = t.slice(1, -1);
    return cit.prenomes.slice(1).every(p => meio.some(m => bate(p, m)));
  },

  // Autores de uma publicação no formato de citação. Registros antigos não têm
  // `authors`: o trecho da referência antes do título é a lista (mesma regra de
  // LattesMetricsParser._contarAutores). null quando não há nomes.
  autoresDaPublicacao: function(pub) {
    if (!pub) return null;
    if (Array.isArray(pub.authors) && pub.authors.length) return pub.authors;
    const ref = String(pub.reference || '');
    const titulo = String(pub.paperTitle || '');
    const i = titulo ? ref.indexOf(titulo) : -1;
    if (i <= 0) return null;
    const lista = ref.slice(0, i).split(';')
      .map(p => p.replace(/^\d+\s*\.\s*/, '').trim())
      .filter(p => p && p.includes(',') && !p.startsWith('et.al') && !p.toUpperCase().includes('COLLABORATION'));
    return lista.length ? lista : null;
  },

  nivelDaOrientacao: function(categoria) {
    const c = String(categoria || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (c.includes('pos-doutorado') || c.includes('pos doutorado') || c.includes('supervisao de pos')) return 'posdoc';
    if (c.includes('doutorado') || c.includes('tese')) return 'doutorado';
    if (c.includes('mestrado') || c.includes('dissertacao')) return 'mestrado';
    if (c.includes('iniciacao') || c.includes('conclusao de curso') || c.includes('graduacao')) return 'graduacao';
    return 'outra';
  },

  // Nome do orientando: o campo `student` (página de produções) ou o primeiro
  // trecho da referência do Lattes ("Fulano de Tal. Título. 2020. Dissertação...").
  // Iniciais abreviadas no nome ("Maria J. Silva.") não encerram o trecho.
  _nomeDoOrientando: function(sup) {
    if (sup.student) return String(sup.student).trim();
    const partes = String(sup.reference || '').split('. ');
    let nome = '';
    for (const p of partes) {
      nome = nome ? nome + '. ' + p : p;
      const ultima = nome.trim().split(/\s+/).pop() || '';
      if (ultima.replace(/\./g, '').length > 1) break;
    }
    nome = nome.trim();
    if (!nome || /\d/.test(nome) || nome.split(/\s+/).length < 2 || nome.length > 80) return '';
    return nome;
  },

  NIVEIS_COM_DISCENTE: ['mestrado', 'doutorado'],

  // Orientações de mestrado/doutorado -> [{ nome, nivel, concluida, ini, fim }] (fim = ano da defesa; Infinity em andamento).
  orientandosDe: function(supervisionsRaw, anoAtual) {
    const atual = anoAtual || new Date().getFullYear();
    const fora = [];
    (Array.isArray(supervisionsRaw) ? supervisionsRaw : []).forEach(sup => {
      if (!sup) return;
      const nivel = this.nivelDaOrientacao(sup.category);
      if (this.NIVEIS_COM_DISCENTE.indexOf(nivel) === -1) return;
      const nome = this._nomeDoOrientando(sup);
      if (!nome) return;
      const m = String(sup.reference || '').match(/In[íi]cio:\s*((?:19|20)\d{2})/i);
      const inicio = m ? parseInt(m[1], 10) : NaN;
      const concluida = sup.status === 'Concluída' || (!!sup.year && !isNaN(sup.year) && sup.status !== 'Em andamento');
      if (concluida) {
        const c = parseInt(sup.year, 10);
        if (isNaN(c)) return;
        fora.push({ nome, nivel, concluida: true, ini: isNaN(inicio) ? c - this.DURACAO_CURSO[nivel] : inicio, fim: c });
      } else {
        fora.push({ nome, nivel, concluida: false, ini: isNaN(inicio) ? atual - this.DURACAO_CURSO[nivel] - 1 : inicio, fim: Infinity });
      }
    });
    return fora;
  },

  // Grava pub.discentes (ver o bloco acima). orientandos vem de orientandosDe().
  discentesDoArtigo: function(pub, orientandos) {
    if (!pub) return pub;
    const autores = this.autoresDaPublicacao(pub);
    if (!autores || !Array.isArray(orientandos) || !orientandos.length) { delete pub.discentes; return pub; }
    const ano = parseInt(pub.year, 10);
    const q = this.quadrienioDe(isNaN(ano) ? new Date().getFullYear() : ano);
    const proprio = pub.authorRank > 0 ? pub.authorRank - 1 : -1;
    const achados = [];
    autores.forEach((autor, i) => {
      if (i === proprio) return;
      for (const o of orientandos) {
        if (!isNaN(ano) && ano < o.ini) continue;
        if (!this.citacaoCasaComNome(autor, o.nome)) continue;
        const vinculo = o.fim < q.ini ? 'egresso' : 'discente';
        if (!achados.some(a => a.nome === o.nome)) achados.push({ nome: o.nome, nivel: o.nivel, vinculo });
        break;
      }
    });
    pub.discentes = achados;
    return pub;
  },

  marcarDiscentes: function(publications, supervisionsRaw, anoAtual) {
    if (!Array.isArray(publications)) return publications;
    const orientandos = this.orientandosDe(supervisionsRaw, anoAtual);
    publications.forEach(p => this.discentesDoArtigo(p, orientandos));
    return publications;
  },

  // Igual a atualizarMetricas, mas antes pede ao service worker os periódicos que a
  // página ainda não tem (nas páginas do CNPq a base não é injetada inteira).
  // Sem isso, as publicações de periódicos não consultados ficam como estavam.
  garantirMetricas: async function(publications) {
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    if (!bio || !Array.isArray(publications)) return publications;
    if (typeof bio.garantirMetricas === 'function') return bio.garantirMetricas(publications);
    return this.atualizarMetricas(publications);
  },

  // Uma linha de cartões de resumo com no máximo `colunas` por linha. O grid
  // auto-fit puro punha 8 de 9 numa linha e deixava o último sozinho; aqui cada
  // linha é um grupo temático e a largura mínima da coluna é 1/colunas do espaço,
  // então a linha fecha cheia e, em tela estreita, quebra em partes iguais.
  // Cartão escondido pelo ⚙ (display: none) não ocupa coluna: os outros esticam.
  linhaDeCartoesHTML: function(cartoes, colunas, rotulo) {
    const n = Math.max(1, colunas || cartoes.length);
    const min = `max(140px, calc((100% - ${(n - 1) * 8}px) / ${n}))`;
    return `<div class="lm-resumo-linha">${rotulo ? `<div style="font-size: 0.72em; color: ${this.ESTILO.suave}; text-transform: uppercase; letter-spacing: 0.5px; margin: 0 0 4px 2px;">${this._esc(rotulo)}</div>` : ''}`
      + `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(${min}, 1fr)); gap: 8px;">${cartoes.join('')}</div></div>`;
  },

  // ---------------------------------------------------------------------------
  // Programas de pós-graduação em que o pesquisador orienta. O Lattes não tem um
  // campo de credenciamento em PPG; a evidência objetiva são as orientações de
  // mestrado e doutorado, que trazem o curso e a instituição: no Lattes antigo na
  // referência ("Tese (Doutorado em Física) - Universidade X, CAPES."), no novo nos
  // campos area/institution. Orientação em andamento = vínculo atual; concluída
  // há até 2 anos = recente; mais antiga = anterior. Coorientação conta (marcada).
  // -> [{ programa, instituicao, situacao: 'atual'|'recente'|'anterior',
  //       andamento: {mestrado, doutorado}, concluidas: {mestrado, doutorado}, ultimoAno, coorientacao }]
  _programaDaOrientacao: function(sup) {
    const nivel = this.nivelDaOrientacao(sup && sup.category);
    if (nivel !== 'mestrado' && nivel !== 'doutorado') return null;
    let programa = String(sup.area || '').trim(), instituicao = String(sup.institution || '').trim();
    if (!programa) {
      const m = String(sup.reference || '').match(/\((?:Mestrado|Doutorado)(?:\s+(?:Profissional(?:izante)?|Acad[eê]mico))?\s+em\s+([^)]+)\)\s*-\s*([^,;(]+)/i);
      if (!m) return null;
      programa = m[1].trim();
      if (!instituicao) instituicao = m[2].replace(/\.\s*$/, '').trim();
    }
    programa = programa.replace(/^programa\s+de\s+p[óo]s[-\s]gradua[çc][ãa]o\s+(?:stricto\s+sensu\s+)?em\s+/i, '')
      .replace(/^(?:mestrado|doutorado)(?:\s+profissional)?\s+em\s+/i, '').trim();
    if (!programa) return null;
    return { nivel, programa, instituicao };
  },

  programasDePosGraduacao: function(supervisionsInput, anoAtual) {
    const atual = anoAtual || new Date().getFullYear();
    const raw = Array.isArray(supervisionsInput) ? supervisionsInput
      : (supervisionsInput && Array.isArray(supervisionsInput.raw) ? supervisionsInput.raw : []);
    const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const porChave = {};
    raw.forEach(sup => {
      if (!sup) return;
      const p = this._programaDaOrientacao(sup);
      if (!p) return;
      const chave = norm(p.programa) + '|' + norm(p.instituicao);
      const r = porChave[chave] || (porChave[chave] = { programa: p.programa, instituicao: p.instituicao,
        andamento: { mestrado: 0, doutorado: 0 }, concluidas: { mestrado: 0, doutorado: 0 }, ultimoAno: null, coorientacao: 0 });
      if (this.ehCoorientacao(sup)) r.coorientacao++;
      const concluida = sup.status === 'Concluída' || (!!sup.year && !isNaN(sup.year) && sup.status !== 'Em andamento');
      if (concluida) {
        r.concluidas[p.nivel]++;
        const ano = parseInt(sup.year, 10);
        if (!isNaN(ano) && (r.ultimoAno === null || ano > r.ultimoAno)) r.ultimoAno = ano;
      } else {
        r.andamento[p.nivel]++;
      }
    });
    const ordem = { atual: 0, recente: 1, anterior: 2 };
    return Object.keys(porChave).map(k => {
      const r = porChave[k];
      r.situacao = (r.andamento.mestrado + r.andamento.doutorado) > 0 ? 'atual'
        : (r.ultimoAno !== null && r.ultimoAno >= atual - 2) ? 'recente' : 'anterior';
      return r;
    }).sort((a, b) => (ordem[a.situacao] - ordem[b.situacao]) || ((b.ultimoAno || 0) - (a.ultimoAno || 0))
      || ((b.andamento.mestrado + b.andamento.doutorado) - (a.andamento.mestrado + a.andamento.doutorado)));
  },

  // Cartão de destaque no topo da Visão geral. '' quando não há orientação de
  // mestrado/doutorado com curso identificável ("caso exista").
  programasHTML: function(supervisionsInput, anoAtual) {
    const lista = this.programasDePosGraduacao(supervisionsInput, anoAtual);
    if (!lista.length) return '';
    const E = this.ESTILO;
    const estilos = {
      atual: { rotulo: 'Atual', cor: '#2E7D32', fundo: '#E8F5E9', dica: 'Tem orientação de mestrado ou doutorado em andamento neste programa' },
      recente: { rotulo: 'Recente', cor: '#1565C0', fundo: '#E3F2FD', dica: 'Sem orientação em andamento, com conclusão nos últimos 2 anos' },
      anterior: { rotulo: 'Anterior', cor: '#757575', fundo: '#F5F5F5', dica: 'Só orientações concluídas há mais de 2 anos' }
    };
    const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    const itens = lista.map(r => {
      const e = estilos[r.situacao];
      const det = [];
      if (r.andamento.doutorado) det.push(plural(r.andamento.doutorado, 'doutorado em andamento', 'doutorados em andamento'));
      if (r.andamento.mestrado) det.push(plural(r.andamento.mestrado, 'mestrado em andamento', 'mestrados em andamento'));
      const concl = r.concluidas.doutorado + r.concluidas.mestrado;
      if (concl) det.push(`${concl} concluída(s)${r.ultimoAno ? ', a última em ' + r.ultimoAno : ''}`);
      if (r.coorientacao) det.push(`${r.coorientacao} como coorientador`);
      const destaque = r.situacao === 'atual';
      return `<div title="${this._esc(e.dica)}" style="display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border: 1px solid ${destaque ? e.cor : E.borda}; border-left: 4px solid ${e.cor}; border-radius: 4px; background: ${destaque ? e.fundo : '#fff'}; min-width: 0;">
          <div style="display: flex; justify-content: space-between; gap: 8px; align-items: baseline;">
            <strong style="font-size: ${destaque ? '1.02em' : '0.95em'}; color: #222;">${this._esc(r.programa)}</strong>
            <span style="font-size: 0.72em; font-weight: bold; text-transform: uppercase; color: ${e.cor}; white-space: nowrap;">${e.rotulo}</span>
          </div>
          ${r.instituicao ? `<div style="font-size: 0.85em; color: ${E.suave};">${this._esc(r.instituicao)}</div>` : ''}
          <div style="font-size: 0.8em; color: #555;">${this._esc(det.join(' · '))}</div>
        </div>`;
    }).join('');
    const dados = [['Programa', 'Instituição', 'Situação', 'Mestrados em andamento', 'Doutorados em andamento', 'Mestrados concluídos', 'Doutorados concluídos', 'Última conclusão', 'Coorientações']]
      .concat(lista.map(r => [r.programa, r.instituicao, estilos[r.situacao].rotulo, r.andamento.mestrado, r.andamento.doutorado,
        r.concluidas.mestrado, r.concluidas.doutorado, r.ultimoAno || '', r.coorientacao]));
    const atuais = lista.filter(r => r.situacao === 'atual').length;
    return this.cartaoHTML({
      titulo: 'Programas de pós-graduação', classe: 'lm-ppgs',
      direita: atuais ? `${atuais} com orientação em andamento` : 'nenhum com orientação em andamento',
      dica: 'Programas em que o pesquisador orienta mestrado ou doutorado, segundo as orientações do Lattes (o Lattes não informa o credenciamento: confirme no programa).',
      dados,
      corpo: `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 8px;">${itens}</div>
        <div style="margin-top: 6px; font-size: 0.78em; color: ${E.suave};">Pelas orientações de mestrado e doutorado registradas no Lattes, que não informa o credenciamento no programa.</div>`
    });
  },

  // Resumo em cartões. Sem opcoes.rotulos, só a carreira toda (stats.all). Com
  // opcoes.rotulos = { all, last10, recent, custom } (rótulos dos períodos), traz um
  // seletor "Período" e os quatro resumos prontos: a troca só mostra um e esconde os
  // outros (ligarAlternancias), e o escondido leva lm-nao-exportar para não
  // sair nas exportações. opcoes.periodo escolhe o inicial.
  PERIODOS_RESUMO: ['all', 'last10', 'recent', 'custom'],

  generateExecutiveSummaryHTML: function(stats, totalPubs = 0, opcoes = {}) {
    const rotulos = opcoes && opcoes.rotulos;
    if (!rotulos) return this._resumoDoPeriodoHTML((stats && stats.all) || {}, totalPubs, 'Visão geral');
    const pedido = opcoes.periodo || this._periodoDoResumoSalvo();
    const ativo = this.PERIODOS_RESUMO.indexOf(pedido) !== -1 ? pedido : 'all';
    const periodos = this.PERIODOS_RESUMO.filter(k => stats && stats[k] && rotulos[k]);
    const seletor = `<label class="no-print lm-nao-exportar" style="display: flex; align-items: center; gap: 6px; font-size: 0.85em; color: ${this.ESTILO.suave};">Período do resumo
        <select data-lm-alternar data-lm-lembrar="jcrResumoPeriodo" style="font-size: 1em;">${periodos.map(k => `<option value="${k}"${k === ativo ? ' selected' : ''}>${this._esc(rotulos[k])}</option>`).join('')}</select></label>`;
    const variantes = periodos.map(k => {
      const base = stats[k];
      const total = k === 'all' ? (totalPubs || (base.total ? base.total.count : 0)) : (base.total ? base.total.count : 0);
      const oculto = k !== ativo;
      return `<div data-alternativa="${k}" class="${oculto ? 'lm-nao-exportar' : ''}" style="${oculto ? 'display: none;' : ''}">${this._resumoDoPeriodoHTML(base, total, 'Visão geral: ' + rotulos[k])}</div>`;
    }).join('');
    return `<div class="lm-alternancia lm-resumo-periodos" style="display: flex; flex-direction: column; gap: 6px;">${seletor}${variantes}</div>`;
  },

  // Alternância sem estado: um <select data-lm-alternar> dentro de .lm-alternancia
  // mostra o [data-alternativa] de mesmo valor e esconde os outros (que levam
  // lm-nao-exportar, para não sair nas exportações). Usado pelo período do resumo e
  // pelos Destaques. data-lm-lembrar="chave" guarda a escolha na aba.
  // Delegado no documento, uma vez por documento (a marca fica no DOM, que some junto
  // com os ouvintes quando o relatório é reescrito com document.open).
  ligarAlternancias: function(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.documentElement || d.documentElement.hasAttribute('data-lm-alternancia-ligada')) return;
    d.documentElement.setAttribute('data-lm-alternancia-ligada', '1');
    d.addEventListener('change', ev => {
      const sel = ev.target;
      if (!sel || !sel.matches || !sel.matches('select[data-lm-alternar]')) return;
      const raiz = sel.closest('.lm-alternancia');
      if (!raiz) return;
      raiz.querySelectorAll('[data-alternativa]').forEach(v => {
        if (v.closest('.lm-alternancia') !== raiz) return;
        const mostra = v.getAttribute('data-alternativa') === sel.value;
        v.style.display = mostra ? '' : 'none';
        v.classList.toggle('lm-nao-exportar', !mostra);
      });
      const chave = sel.getAttribute('data-lm-lembrar');
      if (chave) { try { (d.defaultView || window).sessionStorage.setItem(chave, sel.value); } catch (e) { /* sem sessionStorage */ } }
    });
  },

  // A escolha vale para a aba (sessionStorage): sobrevive ao redesenho do relatório
  // quando um filtro muda, sem virar configuração.
  _periodoDoResumoSalvo: function() {
    try { return (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('jcrResumoPeriodo')) || ''; } catch (e) { return ''; }
  },

  _resumoDoPeriodoHTML: function(all, totalPubs, titulo) {
    all = all || {};
    const totalCount = totalPubs || (all.total ? all.total.count : 0);
    const withJcr = all.total ? all.total.countWithJcr : 0;
    const avgJcr = withJcr > 0 ? (all.total.sum / withJcr).toFixed(2) : '0.00';
    const sumJcr = all.total ? all.total.sum.toFixed(1) : '0.0';

    const qualis = all.qualis || { A1: 0, A2: 0, A3: 0, A4: 0, totalA: 0, sumPontos: 0 };
    const quartil = all.quartil || { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    const pctQ1 = totalCount > 0 ? ((quartil.Q1 / totalCount) * 100).toFixed(1) : '0.0';
    const pctQualisA = totalCount > 0 ? ((qualis.totalA / totalCount) * 100).toFixed(1) : '0.0';
    const avgQualisScore = totalCount > 0 ? (qualis.sumPontos / totalCount).toFixed(1) : '0.0';

    const sjrM = all.sjr || { sum: 0, count: 0 };
    const oaM = all.oaImpacto || { sum: 0, count: 0 };
    const avgSjr = sjrM.count > 0 ? (sjrM.sum / sjrM.count).toFixed(2) : '—';
    const avgOa = oaM.count > 0 ? (oaM.sum / oaM.count).toFixed(2) : '—';
    const quartilOa = all.quartilOa || { Q1: 0 };
    const pctQ1Oa = totalCount > 0 ? ((quartilOa.Q1 / totalCount) * 100).toFixed(1) : '0.0';
    const disc = all.discentes || { avaliados: 0, com: 0, discente: 0, egresso: 0, ambos: 0, niveis: {} };
    const pctDe = n => disc.avaliados > 0 ? ((n / disc.avaliados) * 100).toFixed(1) + '%' : '—';
    const pctDisc = pctDe(disc.com);
    const semAval = 'requer autores e orientações do CV Lattes';
    const subDe = n => disc.avaliados > 0 ? `${n} de ${disc.avaliados} artigos` : semAval;
    const subDisc = disc.avaliados > 0
      ? `${disc.com} artigos · ${disc.ambos || 0} com os dois no mesmo artigo`
      : semAval;
    const dicaDisc = 'Artigos com orientando de mestrado ou doutorado entre os coautores: discente (no curso durante o quadriênio CAPES do artigo, inclusive quem defendeu nele) ou egresso (defendeu antes do início desse quadriênio). O nome da citação é comparado ao nome do orientando (sobrenome e iniciais) — confira os casos marcados com 🎓.'
      + (disc.avaliados > 0 ? ' Por nível: ' + Object.keys(disc.niveis).map(n => `${this.NIVEIS_DISCENTE[n] || n} ${disc.niveis[n]}`).join(', ') : '');
    const doaj = all.doaj || 0;
    const pctDoaj = totalCount > 0 ? ((doaj / totalCount) * 100).toFixed(1) : '0.0';

    const wosCit = all.citations && all.citations.wos ? all.citations.wos.sum : 0;
    const wosH = all.citations && all.citations.wos ? all.citations.wos.hIndex : 0;
    const scopusCit = all.citations && all.citations.scopus ? all.citations.scopus.sum : 0;
    const scopusH = all.citations && all.citations.scopus ? all.citations.scopus.hIndex : 0;

    const card = (label, val, sub, bg, borderCol, classe = '', dica = '') => `
      <div class="${classe}" title="${dica}" style="min-width: 0; background: ${bg}; border: 1px solid #ddd; border-left: 4px solid ${borderCol}; border-radius: 4px; padding: 8px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); box-sizing: border-box;">
        <div style="font-size: 0.72em; text-transform: uppercase; color: #666; font-weight: bold; letter-spacing: 0.5px; overflow-wrap: anywhere;">${label}</div>
        <div style="font-size: 1.35em; font-weight: 900; color: #222; margin: 2px 0;">${val}</div>
        <div style="font-size: 0.75em; color: #888;">${sub}</div>
      </div>
    `;

    const dadosResumo = [['Indicador', 'Valor', 'Detalhe'],
      ['Qualis A (A1–A4)', `${pctQualisA}%`, `${qualis.totalA} artigos A`],
      ['Pontuação Qualis média', avgQualisScore, `Σ ${qualis.sumPontos}`],
      ['Q1 SJR', `${pctQ1}%`, `${quartil.Q1} artigos · SJR médio ${avgSjr}`],
      ['Q1 OpenAlex', `${pctQ1Oa}%`, `${quartilOa.Q1} artigos · impacto médio ${avgOa}`],
      ['Acesso aberto (DOAJ)', `${pctDoaj}%`, `${doaj} artigos`],
      ['Com discentes', pctDe(disc.discente), subDe(disc.discente)],
      ['Com egressos', pctDe(disc.egresso), subDe(disc.egresso)],
      ['Com discentes ou egressos', pctDisc, subDisc],
      ['Fator de impacto médio (JCR)', avgJcr, `Σ ${sumJcr}`],
      ['Citações Web of Science', wosCit, `Índice H ${wosH}`],
      ['Citações Scopus', scopusCit, `Índice H ${scopusH}`]];
    return `
      <div class="lm-resumo" data-titulo="${this._esc(titulo || 'Visão geral')}" data-dados="${this._esc(JSON.stringify(dadosResumo))}" style="display: flex; flex-direction: column; gap: 8px; width: 100%; box-sizing: border-box;">
        ${this.linhaDeCartoesHTML([
          card('Fator de Impacto', avgJcr, `Média JCR (Σ ${sumJcr})`, '#ffffff', '#EE7733'),
          card('Web of Science', `${wosCit} cit.`, `Índice H: ${wosH}`, '#ffffff', '#33BBEE'),
          card('Scopus', `${scopusCit} cit.`, `Índice H: ${scopusH}`, '#ffffff', '#CC3311'),
        ], 3, 'Impacto')}
        ${this.linhaDeCartoesHTML([
          card('Com discentes', pctDe(disc.discente), subDe(disc.discente), '#ffffff', '#EE3377', '', this._esc('Discente: orientando de mestrado ou doutorado que estava no curso durante o quadriênio CAPES do artigo (inclusive quem defendeu nele). ' + dicaDisc)),
          card('Com egressos', pctDe(disc.egresso), subDe(disc.egresso), '#ffffff', '#AA3377', '', this._esc('Egresso: orientando de mestrado ou doutorado que defendeu antes do início do quadriênio CAPES do artigo. ' + dicaDisc)),
          card('Com discentes ou egressos', pctDisc, subDisc, '#ffffff', '#882255', '', this._esc('Artigos com pelo menos um discente ou egresso (indicador da ficha CAPES); "com os dois" conta os que têm discente e egresso ao mesmo tempo. ' + dicaDisc))
        ], 3, 'Discentes e egressos na produção')}
        ${this.linhaDeCartoesHTML([
          card('Qualis A (A1-A4)', `${pctQualisA}%`, `${qualis.totalA} artigos A`, '#ffffff', '#0077BB', 'lm-metrica-qualis', 'Qualis Periódicos 2021-2024 (CAPES)'),
          card('Pontuação Qualis', avgQualisScore, `Média por artigo · Σ ${qualis.sumPontos}`, '#ffffff', '#006655', 'lm-metrica-qualis', 'Pesos de referência A1=100, A2=85, A3=70, A4=55, B1=40, B2=25, B3=10, B4=5. Cada área define os seus no Documento de Área.'),
          card('Q1 SJR', `${pctQ1}%`, `${quartil.Q1} artigos · SJR médio ${avgSjr}`, '#ffffff', '#009988', 'lm-metrica-sjr', 'Quartil do SJR (SCImago) por grande área ASJC; o oficial quando importado por planilha.'),
          card('Q1 OpenAlex', `${pctQ1Oa}%`, `${quartilOa.Q1} artigos · impacto médio ${avgOa}`, '#ffffff', '#33BBEE', 'lm-metrica-openalex', 'Média de citações em 2 anos (OpenAlex) e seu percentil entre periódicos do mesmo campo.'),
          card('Acesso aberto (DOAJ)', `${pctDoaj}%`, `${doaj} artigos em periódicos do DOAJ`, '#ffffff', '#AA3377', 'lm-metrica-openalex', 'Periódicos indexados no Directory of Open Access Journals, segundo o OpenAlex.')
        ], 5, 'Periódicos')}
      </div>
    `;
  },

  // ---------------------------------------------------------------------------
  // Índice H em fontes abertas, a partir dos DOIs do próprio CV (opt-in: ver
  // opcoesEfetivas().consultaOnline). O service worker busca as citações por DOI no
  // OpenAlex e no Crossref (e o perfil OpenAlex do ORCID); aqui só se calcula.
  // Como os artigos são os do CV, não há risco de homônimo — mas artigo sem DOI
  // fica de fora, então o H tende a ser menor que o de um perfil completo.
  // ---------------------------------------------------------------------------
  H_ABERTOS_VALIDADE_DIAS: 30,

  normalizarDoi: function(doi) {
    const d = String(doi || '').trim().toLowerCase()
      .replace(/^https?:\/\/(dx\.)?doi\.org\//, '').replace(/^doi:\s*/, '');
    try { return /^10\.\d{4,9}\/\S+$/.test(decodeURIComponent(d)) ? decodeURIComponent(d) : ''; }
    catch (e) { return /^10\.\d{4,9}\/\S+$/.test(d) ? d : ''; }
  },

  indiceH: function(contagens) {
    const v = (contagens || []).map(n => parseInt(n, 10) || 0).sort((a, b) => b - a);
    let h = 0;
    while (h < v.length && v[h] >= h + 1) h++;
    return h;
  },

  doisDasPublicacoes: function(publications) {
    const set = new Set();
    (publications || []).forEach(p => { const d = this.normalizarDoi(p && p.doi); if (d) set.add(d); });
    return [...set].sort();
  },

  // mapa: { doi: citações } devolvido pelo service worker, ou null se a fonte falhou.
  resumoCitacoes: function(dois, mapa) {
    if (!mapa) return null;
    const achadas = dois.filter(d => mapa[d] !== undefined).map(d => mapa[d]);
    return { h: this.indiceH(achadas), citacoes: achadas.reduce((a, b) => a + (parseInt(b, 10) || 0), 0),
             encontrados: achadas.length, total: dois.length };
  },

  montarHAbertos: function(dois, resp, agora) {
    return {
      data: agora || new Date().toISOString(),
      dois: dois.length,
      openalex: this.resumoCitacoes(dois, resp && resp.openalex),
      crossref: this.resumoCitacoes(dois, resp && resp.crossref),
      autor: (resp && resp.autor) || null,
      erros: (resp && resp.erros) || []
    };
  },

  hAbertosValido: function(cache, dois, agora) {
    if (!cache || !cache.data || cache.dois !== dois.length) return false;
    const idade = ((agora ? new Date(agora) : new Date()) - new Date(cache.data)) / 86400000;
    return idade >= 0 && idade < this.H_ABERTOS_VALIDADE_DIAS;
  },

  generateHAbertosTableHTML: function(h) {
    if (!h) return '';
    const linha = (fonte, dica, r, extra = '') => `<tr>
        ${this._td(fonte, '', dica, ' text-align: left;')}
        ${this._td(`<b>${r ? r.h : '—'}</b>`)}
        ${this._td(r ? r.citacoes : '—')}
        ${this._td(r ? (r.encontrados !== undefined ? `${r.encontrados} de ${r.total}` : r.trabalhos) : '—')}
        ${this._td(extra, '', '', ` text-align: left; color: ${this.ESTILO.suave}; font-size: 0.9em;`)}
      </tr>`;
    const falhou = (r) => r ? '' : 'consulta falhou — tente de novo mais tarde';
    const a = h.autor;
    const autorUrl = a && a.id ? this._safeUrl(a.id) : '';
    const data = h.data ? new Date(h.data).toLocaleDateString('pt-BR') : '';
    return this.tabelaCartaoHTML({
      id: 'h-abertos-table', titulo: 'Índice H — fontes abertas', direita: data ? 'consultado em ' + data : '',
      dica: 'Consulta online opcional (⚙). Artigos sem DOI no Lattes ficam de fora.',
      cabecalho: [this._th('Fonte', '', '', ' text-align: left;'), this._th('H'), this._th('Citações'),
        this._th('Artigos', 'Artigos do CV com DOI encontrados na fonte (ou trabalhos no perfil)'), this._th('')].join(''),
      corpo: `${linha('OpenAlex (DOIs do CV)', 'Citações de cada artigo do CV com DOI, segundo o OpenAlex', h.openalex, falhou(h.openalex))}
        ${linha('Crossref (DOIs do CV)', 'Citações registradas no Crossref (is-referenced-by-count) para cada DOI do CV', h.crossref, falhou(h.crossref))}
        ${a ? linha(`OpenAlex — perfil ORCID${autorUrl ? ` <a href="${autorUrl}" target="_blank" rel="noopener" style="color: #1565C0; text-decoration: none;">↗</a>` : ''}`,
          'Perfil de autor do OpenAlex identificado pelo ORCID do CV: inclui trabalhos que não estão no Lattes',
          { h: a.h, citacoes: a.citacoes, trabalhos: `${a.trabalhos} trabalhos` }, `i10: ${a.i10 != null ? a.i10 : '—'} · ${this._esc(a.nome || '')}`) : ''}`
    });
  },

  // ---------------------------------------------------------------------------
  // Indicadores por quadriênio da avaliação CAPES (2017–2020, 2021–2024, 2025–2028...).
  //
  // Os demais períodos do relatório são "últimos N anos", abertos até hoje; a CAPES
  // conta por quadriênio fechado. Esta tabela é independente dos filtros: usa todas
  // as publicações recebidas. Orientações: só as concluídas como orientador
  // principal (sem "(Coorientador)").
  // ---------------------------------------------------------------------------
  quadrienioDe: function(ano) {
    const ini = 2017 + 4 * Math.floor((ano - 2017) / 4);
    return { ini, fim: ini + 3 };
  },

  indicadoresPorQuadrienio: function(publications, supervisions, patents, anoAtual, quantos = 3) {
    const atual = anoAtual || new Date().getFullYear();
    const corrente = this.quadrienioDe(atual);
    const pubs = Array.isArray(publications) ? publications : [];
    const concluidas = (supervisions && supervisions.concluded) || {};
    const pats = Array.isArray(patents) ? patents : [];
    const linhas = [];
    for (let k = 0; k < quantos; k++) {
      const ini = corrente.ini - 4 * k, fim = ini + 3;
      const dentro = (ano) => { const y = parseInt(ano, 10); return !isNaN(y) && y >= ini && y <= fim; };
      const r = { ini, fim, emCurso: k === 0, artigos: 0, qualisA: 0, pontos: 0, q1Sjr: 0, q1Oa: 0, doaj: 0,
                  avaliadosDisc: 0, comDisc: 0, comJcr: 0, somaJcr: 0, doutorados: 0, mestrados: 0, patentes: 0 };
      pubs.forEach(p => {
        if (!p || !dentro(p.year)) return;
        r.artigos++;
        const q = String(p.qualis || '').toUpperCase();
        if (['A1', 'A2', 'A3', 'A4'].includes(q)) r.qualisA++;
        r.pontos += (typeof window !== 'undefined' && window.LMBibliometrics) ? window.LMBibliometrics.qualisPontos(q) : 0;
        if (String(p.quartil || '').toUpperCase() === 'Q1') r.q1Sjr++;
        if (String(p.oaQuartil || '').toUpperCase() === 'Q1') r.q1Oa++;
        if (p.doaj) r.doaj++;
        if (Array.isArray(p.discentes)) { r.avaliadosDisc++; if (p.discentes.length) r.comDisc++; }
        const v = parseFloat(this.valorJcr(p));
        if (!isNaN(v) && v > 0) { r.comJcr++; r.somaJcr += v; }
      });
      Object.keys(concluidas).forEach(cat => {
        if (/coorientador/i.test(cat) || !Array.isArray(concluidas[cat])) return;
        const n = concluidas[cat].filter(dentro).length;
        const nivel = this.nivelDaOrientacao(cat);
        if (nivel === 'doutorado') r.doutorados += n;
        else if (nivel === 'mestrado') r.mestrados += n;
      });
      r.patentes = pats.filter(pt => pt && dentro(pt.year)).length;
      linhas.push(r);
    }
    // Quadriênios antigos sem nada não entram (o corrente fica sempre).
    return linhas.filter(r => r.emCurso || r.artigos || r.doutorados || r.mestrados || r.patentes);
  },

  // ===========================================================================
  // Autoavaliação. Cada indicador é medido em dois quadriênios CAPES (o anterior,
  // completo, e o atual, em curso) como TAXA POR ANO, para que o quadriênio pela
  // metade seja comparável ao inteiro; percentuais e o índice H não dependem do
  // tamanho da janela. O valor atual é comparado com uma referência que o usuário
  // escolhe — metas pessoais, valores da área CAPES ou metas do programa, que ele
  // digita ou importa — e com os pares (os outros CVs do banco ou de um grupo).
  // ===========================================================================
  INDICADORES_AVALIACAO: [
    { chave: 'artigosAno', rotulo: 'Artigos por ano', tipo: 'taxa', de: ['artigos'], casas: 1, dica: 'Artigos completos publicados em periódicos, por ano do quadriênio.' },
    { chave: 'altoAno', rotulo: 'Artigos com JCR ≥ limiar por ano', tipo: 'taxa', de: ['alto'], casas: 1, aliases: ['Artigos em JCR alto por ano'], dica: 'Artigos com fator de impacto maior ou igual ao valor escolhido (limiar "Alto" do bloco Publicações), por ano.' },
    { chave: 'qualisAAno', rotulo: 'Artigos Qualis A por ano', tipo: 'taxa', de: ['qualisA'], casas: 1, metrica: 'qualis', dica: 'Artigos em periódicos Qualis A1–A4 (Qualis Periódicos 2021–2024), por ano.' },
    { chave: 'q1Ano', rotulo: 'Artigos Q1 (SJR) por ano', tipo: 'taxa', de: ['q1Sjr'], casas: 1, metrica: 'sjr', dica: 'Artigos em periódicos no 1º quartil do SJR, por ano.' },
    { chave: 'pctQualisA', rotulo: '% dos artigos em Qualis A', tipo: 'pct', de: ['qualisA'], casas: 0, metrica: 'qualis', dica: 'Parte dos artigos do quadriênio em periódicos Qualis A1–A4.' },
    { chave: 'mediaJcr', rotulo: 'JCR médio', tipo: 'media', casas: 2, dica: 'Média do fator de impacto dos artigos com JCR.' },
    { chave: 'pctDiscente', rotulo: '% dos artigos com discente ou egresso', tipo: 'pctDisc', casas: 0, dica: 'Artigos com orientando de mestrado/doutorado (discente ou egresso) entre os coautores, entre os artigos avaliáveis.' },
    { chave: 'mestradosAno', rotulo: 'Orientações de mestrado concluídas por ano', tipo: 'taxa', de: ['mestrados'], casas: 1, dica: 'Dissertações concluídas como orientador principal, por ano.' },
    { chave: 'doutoradosAno', rotulo: 'Orientações de doutorado concluídas por ano', tipo: 'taxa', de: ['doutorados'], casas: 1, aliases: ['Doutorados concluídos por ano'], dica: 'Teses concluídas como orientador principal, por ano.' },
    { chave: 'icAno', rotulo: 'Orientações de IC concluídas por ano', tipo: 'taxa', de: ['ics'], casas: 1, dica: 'Iniciações científicas concluídas como orientador principal, por ano.' },
    { chave: 'patentesAno', rotulo: 'Patentes e registros por ano', tipo: 'taxa', de: ['patentes'], casas: 1, dica: 'Patentes e registros com ano no quadriênio, por ano.' },
    { chave: 'hWos', rotulo: 'Índice H (WoS, carreira)', tipo: 'carreira', casas: 0, dica: 'Índice H das citações WoS declaradas no CV. É da carreira toda: não muda por quadriênio.' }
  ],

  // Ponto de partida das metas pessoais no editor. Iguais para todo mundo, por
  // isso não são a referência padrão: o padrão é "Meu histórico" (metasDoHistorico).
  METAS_SUGERIDAS: { artigosAno: 2, altoAno: 0.5, qualisAAno: 1, q1Ano: 1, pctQualisA: 50, mediaJcr: 3,
                     pctDiscente: 50, mestradosAno: 0.75, doutoradosAno: 0.25, icAno: 1, patentesAno: null, hWos: 10 },

  // Rótulo na tela: o de JCR leva o valor escolhido ("Artigos com JCR ≥ 5 por ano").
  rotuloAval: function (ind, alto) {
    if (ind && ind.chave === 'altoAno' && alto !== undefined && alto !== null && !isNaN(alto)) {
      return `Artigos com JCR ≥ ${Number(alto).toLocaleString('pt-BR')} por ano`;
    }
    return ind ? ind.rotulo : '';
  },

  MAX_AREAS_CAPES: 6,
  TIPOS_REFERENCIA: { historico: 'Calculada do histórico', metas: 'Metas pessoais', area: 'Referência da área CAPES', programa: 'Metas do programa (PPG)' },

  // Crescimento pedido sobre o histórico: +10% nas taxas, +5 pontos nos percentuais.
  CRESCIMENTO_HISTORICO: { taxa: 0.10, pontos: 5 },

  // Referência "Meu histórico": metas tiradas da produção do próprio pesquisador
  // (ou da média por docente do grupo), não de números fixos. Por indicador:
  //  - base = quadriênio anterior completo; se ele caiu em relação ao penúltimo,
  //    a média dos dois (recuperar metade da queda, não voltar ao pico de uma vez);
  //  - taxas por ano: base + 10%; percentuais: base + 5 pontos (até 100);
  //    JCR médio: manter a base; índice H (carreira): a mediana dos pares;
  //  - sem histórico (base nula ou zero): a mediana dos pares, quando há ao menos
  //    3 e ela é > 0; senão o indicador fica sem meta.
  // `origem[chave]` diz de onde veio cada meta, para o título da célula.
  metasDoHistorico: function (anterior, penultimo, listasPares) {
    const valores = {}, origem = {};
    const ok = (v) => v !== null && v !== undefined && !isNaN(v);
    const arred = (v, casas) => {
      const f = Math.pow(10, casas === undefined ? 1 : casas);
      const r = Math.round(v * f) / f;
      return r === 0 && v > 0 ? 1 / f : r;
    };
    this.INDICADORES_AVALIACAO.forEach(ind => {
      const k = ind.chave;
      const a = anterior ? anterior[k] : null, p = penultimo ? penultimo[k] : null;
      const lista = (listasPares && listasPares[k]) || [];
      const medPares = lista.filter(ok).length >= 3 ? this.mediana(lista) : null;
      let meta = null, de = '';
      if (ind.tipo !== 'carreira' && ok(a)) {
        const caiu = ok(p) && p > a;
        const base = caiu ? (a + p) / 2 : a;
        if (base > 0) {
          if (ind.tipo === 'taxa') meta = base * (1 + this.CRESCIMENTO_HISTORICO.taxa);
          else if (ind.tipo === 'pct' || ind.tipo === 'pctDisc') meta = Math.min(100, base + this.CRESCIMENTO_HISTORICO.pontos);
          else meta = base;
          de = caiu ? 'media' : 'anterior';
        }
      }
      if (meta === null && ok(medPares) && medPares > 0) { meta = medPares; de = 'pares'; }
      valores[k] = meta === null ? null : arred(meta, ind.casas);
      origem[k] = de;
    });
    return { valores, origem };
  },

  // Texto da origem de uma meta do histórico (título da célula de referência).
  _textoOrigemMeta: function (ind, de) {
    const cresce = ind.tipo === 'taxa' ? ' + 10%' : (ind.tipo === 'pct' || ind.tipo === 'pctDisc') ? ' + 5 pontos' : '';
    if (de === 'anterior') return `Quadriênio anterior${cresce}`;
    if (de === 'media') return `Média dos dois últimos quadriênios completos${cresce} (o anterior caiu em relação ao penúltimo)`;
    if (de === 'pares') return 'Mediana dos pares (sem histórico próprio neste indicador)';
    return '';
  },

  // A referência calculada do histórico, pronta para a lista do "Comparar com".
  referenciaDoHistorico: function (anterior, penultimo, listasPares, grupo) {
    const m = this.metasDoHistorico(anterior, penultimo, listasPares);
    return { id: 'historico', nome: grupo ? 'Histórico do grupo' : 'Meu histórico', tipo: 'historico',
             fonte: 'Calculada do Lattes: quadriênio anterior + 10% nas taxas (+5 pontos nos percentuais); sem histórico, a mediana dos pares',
             valores: m.valores, origem: m.origem };
  },

  // Configuração gravada → efetiva. Sempre há ao menos as metas pessoais.
  avaliacaoEfetiva: function (a) {
    const s = a || {};
    const chaves = this.INDICADORES_AVALIACAO.map(i => i.chave);
    const limpa = (v) => {
      const r = {};
      chaves.forEach(k => {
        const n = v && v[k] !== undefined && v[k] !== null && v[k] !== '' ? parseFloat(String(v[k]).replace(',', '.')) : NaN;
        r[k] = isNaN(n) ? null : n;
      });
      return r;
    };
    // "historico" é calculada a cada desenho, nunca gravada
    let refs = Array.isArray(s.referencias) ? s.referencias.filter(r => r && r.id && r.id !== 'historico').map(r => ({
      id: String(r.id), nome: String(r.nome || 'Referência'), tipo: this.TIPOS_REFERENCIA[r.tipo] && r.tipo !== 'historico' ? r.tipo : 'area',
      fonte: String(r.fonte || ''), valores: limpa(r.valores)
    })) : [];
    if (!refs.some(r => r.id === 'metas')) {
      refs.unshift({ id: 'metas', nome: 'Minhas metas', tipo: 'metas', fonte: 'Sugestões iniciais — edite para as suas', valores: limpa(this.METAS_SUGERIDAS) });
    }
    // Padrão: o histórico. As metas sugeridas não editadas eram o padrão antigo,
    // não uma escolha: quem está nelas passa para o histórico.
    const metas = refs.find(r => r.id === 'metas');
    const refAtiva = s.refAtiva === 'historico' ? 'historico'
      : (refs.some(r => r.id === s.refAtiva) && !(s.refAtiva === 'metas' && this.ehReferenciaSugerida(metas))) ? s.refAtiva
      : 'historico';
    // áreas CAPES escolhidas pelo pesquisador (uma ou mais); `area` era o formato antigo
    const areas = [];
    (Array.isArray(s.areas) ? s.areas : (typeof s.area === 'string' && s.area ? [s.area] : []))
      .forEach(a => { if (typeof a === 'string' && a && !areas.includes(a) && areas.length < this.MAX_AREAS_CAPES) areas.push(a); });
    // metas do próprio pesquisador para os indicadores da ficha sem limiar explícito:
    // { slug: { 'item|nome': número } }
    const metasFicha = {};
    if (s.metasFicha && typeof s.metasFicha === 'object') {
      Object.keys(s.metasFicha).forEach(sl => {
        const m = s.metasFicha[sl];
        if (!m || typeof m !== 'object') return;
        Object.keys(m).forEach(k => {
          const n = parseFloat(String(m[k]).replace(',', '.'));
          if (!isNaN(n)) (metasFicha[sl] = metasFicha[sl] || {})[k] = n;
        });
      });
    }
    return { referencias: refs, refAtiva, pares: typeof s.pares === 'string' ? s.pares : 'banco',
             areas, area: areas[0] || '', metasFicha };
  },

  // Fichas de avaliação do ciclo 2025–2028 (data/fichas_capes.js, gerado por
  // tools/fichas_capes.py). Só existem na página do banco/relatório.
  fichasCapes: function () {
    const g = typeof window !== 'undefined' ? window : globalThis;
    return (g.LMFichasCapes && Array.isArray(g.LMFichasCapes.areas)) ? g.LMFichasCapes : null;
  },
  areaCapes: function (slug) {
    const f = this.fichasCapes();
    return (f && slug) ? (f.areas.find(a => a.slug === slug) || null) : null;
  },

  // ---- Indicadores quantitativos das fichas de avaliação ----
  // data/fichas_capes.js traz, por área, só os indicadores da ficha 2025–2028 que
  // dá para calcular com o Lattes, cada um com um `calculo` padronizado:
  //   base       o que se conta (artigos, artigos_qualis, pontos_qualis,
  //              artigos_quartil_sjr, artigos_jcr, soma_jcr, citacoes_wos, h_wos,
  //              pct_artigos_discente, orient_concluidas, orient_andamento, patentes)
  //   agregacao  como o programa junta os docentes (media_por_dp, mediana_por_dp,
  //              total_programa, pct_dp_atingem, pct_dp_acima, max_por_dp)
  //   estratos / pesos / niveis / por_ano / limiar
  // Valor de um docente (registro com publications, supervisions, rawPatents)
  // para um cálculo, no intervalo [ini, fim] com `anos` decorridos.
  valorDoCalculo: function (fonte, calc, ini, fim, anos, hWos) {
    const c = calc || {};
    const f = fonte || {};
    const dentro = (ano) => { const y = parseInt(ano, 10); return !isNaN(y) && y >= ini && y <= fim; };
    const pubs = (Array.isArray(f.publications) ? f.publications : []).filter(p => p && dentro(p.year));
    const estratos = (c.estratos || []).map(e => String(e).toUpperCase());
    const niveis = Array.isArray(c.niveis) && c.niveis.length ? c.niveis : ['mestrado', 'doutorado'];
    let v = null;
    switch (c.base) {
      case 'artigos': v = pubs.length; break;
      case 'artigos_qualis': v = pubs.filter(p => estratos.includes(String(p.qualis || '').toUpperCase())).length; break;
      case 'pontos_qualis': {
        const pesos = c.pesos || {};
        v = pubs.reduce((s, p) => s + (Number(pesos[String(p.qualis || '').toUpperCase()]) || 0), 0);
        break;
      }
      case 'artigos_quartil_sjr': v = pubs.filter(p => estratos.includes(String(p.quartil || '').toUpperCase())).length; break;
      case 'artigos_jcr': v = pubs.filter(p => parseFloat(this.valorJcr(p)) > 0).length; break;
      case 'soma_jcr': v = pubs.reduce((s, p) => s + (parseFloat(this.valorJcr(p)) || 0), 0); break;
      case 'citacoes_wos': v = pubs.reduce((s, p) => s + (Number(p.wosCitations) || 0), 0); break;
      case 'h_wos': return (hWos === null || hWos === undefined) ? null : Number(hWos);
      case 'pct_artigos_discente': {
        const av = pubs.filter(p => Array.isArray(p.discentes));
        return av.length ? 100 * av.filter(p => p.discentes.length).length / av.length : null;
      }
      case 'orient_concluidas': {
        const concl = (f.supervisions && f.supervisions.concluded) || {};
        v = 0;
        Object.keys(concl).forEach(cat => {
          if (/coorientador/i.test(cat) || !Array.isArray(concl[cat])) return;
          const nv = this.nivelDaOrientacao(cat);
          // pesos por nível (ex.: tese vale 2, dissertação 1), quando a ficha pondera
          if (niveis.includes(nv)) v += concl[cat].filter(dentro).length * (c.pesos && c.pesos[nv] !== undefined ? Number(c.pesos[nv]) || 0 : 1);
        });
        break;
      }
      case 'orient_andamento': {
        // em andamento é sempre "hoje": não existe para um quadriênio que já acabou
        if (fim < new Date().getFullYear()) return null;
        const curso = (f.supervisions && f.supervisions.inCourse) || {};
        v = 0;
        Object.keys(curso).forEach(cat => {
          if (/coorientador/i.test(cat)) return;
          const nv = this.nivelDaOrientacao(cat);
          if (niveis.includes(nv)) v += (Number(curso[cat]) || 0) * (c.pesos && c.pesos[nv] !== undefined ? Number(c.pesos[nv]) || 0 : 1);
        });
        return v;
      }
      case 'patentes': v = (Array.isArray(f.rawPatents) ? f.rawPatents : []).filter(p => p && dentro(p.year)).length; break;
      default: return null;
    }
    return c.por_ano && anos > 0 ? v / anos : v;
  },

  // Linha de cada indicador da ficha para um conjunto de docentes (1 no
  // relatório individual). cfg: { docentes: [{ fonte, hWos }], ini, fim, anos,
  // chaveArtigo (para contar o artigo do programa uma vez só) }.
  calcularIndicadorFicha: function (ind, cfg) {
    const c = ind.calculo;
    const vals = cfg.docentes.map(d => this.valorDoCalculo(d.fonte, c, cfg.ini, cfg.fim, cfg.anos, d.hWos));
    const validos = vals.filter(v => v !== null && v !== undefined && !isNaN(v));
    const lim = (c.limiar === null || c.limiar === undefined || isNaN(Number(c.limiar))) ? null : Number(c.limiar);
    const individual = cfg.docentes.length === 1;
    if (!validos.length) return { valor: null, unidade: '', situacao: '' };
    // teto: o limiar é um máximo (ex.: orientandos por DP); senão é um mínimo
    const compara = (v) => lim === null ? '' : (c.teto ? (v <= lim ? 'ok' : 'abaixo')
      : (c.agregacao === 'pct_dp_acima' ? (v > lim ? 'ok' : 'abaixo') : (v >= lim ? 'ok' : 'abaixo')));
    if (individual) {
      const v = validos[0];
      return { valor: v, unidade: '', situacao: compara(v), pct: c.base === 'pct_artigos_discente' };
    }
    switch (c.agregacao) {
      case 'mediana_por_dp': { const m = this.mediana(validos); return { valor: m, unidade: 'mediana por DP', situacao: compara(m) }; }
      case 'pct_dp_atingem': return lim === null ? { valor: null } : { valor: 100 * validos.filter(v => v >= lim).length / validos.length, unidade: '% dos DP', situacao: '', pct: true };
      case 'pct_dp_acima': return lim === null ? { valor: null } : { valor: 100 * validos.filter(v => v > lim).length / validos.length, unidade: '% dos DP', situacao: '', pct: true };
      case 'max_por_dp': { const m = Math.max(...validos); return { valor: m, unidade: 'maior valor entre os DP', situacao: lim === null ? '' : (m <= lim ? 'ok' : 'abaixo') }; }
      case 'total_programa': {
        if (c.base === 'pct_artigos_discente') {
          // % sobre os artigos do programa juntos (cada artigo uma vez), não soma de %
          const mapa = new Map();
          cfg.docentes.forEach(d => ((d.fonte && d.fonte.publications) || []).forEach(p => {
            if (!p) return;
            const k = (cfg.chaveArtigo && cfg.chaveArtigo(p)) || p;
            const ja = mapa.get(k);
            if (!ja || (!Array.isArray(ja.discentes) && Array.isArray(p.discentes)) || (Array.isArray(p.discentes) && p.discentes.length && !(ja.discentes || []).length)) mapa.set(k, p);
          }));
          const v = this.valorDoCalculo({ publications: [...mapa.values()] }, c, cfg.ini, cfg.fim, cfg.anos, null);
          return { valor: v, unidade: '% dos artigos do programa', situacao: '', pct: true };
        }
        if (cfg.chaveArtigo && ['artigos', 'artigos_qualis', 'artigos_quartil_sjr', 'artigos_jcr'].includes(c.base)) {
          // artigo assinado por dois docentes conta uma vez
          const vistos = new Set();
          cfg.docentes.forEach(d => (d.fonte.publications || []).forEach(p => {
            if (!p) return;
            const y = parseInt(p.year, 10);
            if (isNaN(y) || y < cfg.ini || y > cfg.fim) return;
            const um = { publications: [p] };
            if (this.valorDoCalculo(um, Object.assign({}, c, { por_ano: false }), cfg.ini, cfg.fim, 1, null) > 0) vistos.add(cfg.chaveArtigo(p) || Math.random());
          }));
          const t = vistos.size;
          return { valor: c.por_ano && cfg.anos > 0 ? t / cfg.anos : t, unidade: 'total do programa', situacao: '' };
        }
        return { valor: validos.reduce((s, v) => s + v, 0), unidade: 'total do programa', situacao: '' };
      }
      default: { const m = validos.reduce((s, v) => s + v, 0) / validos.length; return { valor: m, unidade: 'média por DP', situacao: compara(m) }; }
    }
  },

  // Grava a meta digitada (input[data-ficha-meta="slug::chave"]) e devolve a
  // avaliação nova. Campo vazio apaga a meta.
  avaliacaoComMetaFicha: function (aval, alvo, valor) {
    const [slug, chave] = String(alvo || '').split('::');
    const metasFicha = JSON.parse(JSON.stringify((aval && aval.metasFicha) || {}));
    const n = parseFloat(String(valor === undefined || valor === null ? '' : valor).replace(',', '.'));
    if (!slug || !chave) return aval;
    if (isNaN(n)) { if (metasFicha[slug]) delete metasFicha[slug][chave]; }
    else (metasFicha[slug] = metasFicha[slug] || {})[chave] = n;
    return Object.assign({}, aval, { metasFicha });
  },

  // No grupo, as fichas contam por docente permanente (DP). Diz com quem a conta
  // foi feita e, sem categorias marcadas, que entraram todos os membros.
  _avisoDocentesFichaHTML: function (cfg) {
    if (!cfg || !cfg.grupo) return '';
    if (cfg.soPermanentes) {
      return `<div style="margin-top:8px;font-size:0.85em;color:#1F3B63;">Calculado com os <strong>${cfg.nDocentes} docente(s) permanente(s)</strong> do grupo (de ${cfg.nMembros} membros): colaboradores e visitantes ficam de fora, como na ficha.</div>`;
    }
    return `<div style="margin-top:8px;padding:8px 12px;background:#FFF8E1;border:1px solid #FFE082;border-left:4px solid #B26A00;border-radius:4px;font-size:0.88em;color:#5D4037;">
        <strong>⚠ Calculado com todos os ${cfg.nMembros} membros.</strong> As fichas contam por docente permanente (DP). ${cfg.podeMarcar ? 'Marque a categoria de cada membro em “Avaliação do programa (PPG)” para que só os permanentes entrem.' : 'Crie um grupo com ID no banco e marque os docentes permanentes para que só eles entrem.'}
      </div>`;
  },

  // ---------------------------------------------------------------------------
  // CV individual: a CAPES avalia o programa, não a pessoa. Para o pesquisador só
  // aparecem os indicadores em que a ficha fixa um CRITÉRIO POR DOCENTE (um
  // limiar aplicado a cada DP: "≥ 1 defesa por ano", "≤ 8 orientandos"), com o
  // valor dele e se atende — é a contribuição dele para o programa. Totais do
  // programa, medianas sem limiar, médias sem limiar e frações sem critério ficam
  // só no relatório do grupo.
  criterioPorDocente: function (ind) {
    const c = (ind && ind.calculo) || {};
    if (c.limiar === null || c.limiar === undefined || isNaN(Number(c.limiar))) return null;
    if (c.agregacao === 'total_programa') return null;
    const lim = Number(c.limiar);
    const teto = !!c.teto || c.agregacao === 'max_por_dp';
    const estrito = c.agregacao === 'pct_dp_acima';
    const op = teto ? '≤' : (estrito ? '>' : '≥');
    const atende = v => teto ? v <= lim : (estrito ? v > lim : v >= lim);
    return { lim, op, atende, porAno: !!c.por_ano };
  },

  contribuicaoNaFichaHTML: function (cfg) {
    const a = this.areaCapes(cfg.slug);
    if (!a) return '';
    const E = this.ESTILO;
    const fichaUrl = this._safeUrl(a.ficha && a.ficha.url);
    const todos = (a.indicadores || []).filter(i => i && i.calculo);
    const inds = todos.filter(i => this.criterioPorDocente(i));
    const doc = cfg.atual && cfg.atual.docentes && cfg.atual.docentes[0];
    const valor = (ind, per) => {
      if (!doc || !per) return null;
      const v = this.valorDoCalculo(doc.fonte, ind.calculo, per.ini, per.fim, per.anos, doc.hWos);
      return v === null || v === undefined || isNaN(v) ? null : v;
    };
    const fmt = v => v === null ? '—' : this._numAval(v, Math.abs(v) < 10 && v % 1 ? 2 : 1);
    const cores = { ok: '#2E7D32', abaixo: '#C62828' }, fundos = { ok: '#E8F5E9', abaixo: '#FFEBEE' };
    const notaPrograma = `<div style="margin-top:8px;padding:8px 12px;background:#F3F8FD;border:1px solid #BBDEFB;border-left:4px solid #1565C0;border-radius:4px;font-size:0.88em;color:#1F3B63;">
        <strong>ℹ A CAPES avalia o programa, não o pesquisador.</strong> Aqui aparecem só os critérios que a ficha aplica a <em>cada docente</em>: mostram se a sua produção contribui para o programa atender.
        ${todos.length - inds.length ? `Os outros ${todos.length - inds.length} indicador(es) da ficha (totais e medianas do programa, frações do corpo docente e indicadores sem valor de referência) aparecem no relatório de um grupo (ID) no banco, com os docentes permanentes.` : ''}
      </div>`;
    if (!inds.length) {
      return this.cartaoHTML({ titulo: `Sua contribuição para a ficha de ${a.area}`, id: 'cartao-ficha-' + a.slug,
        corpo: `<div style="color:${E.suave}">A ficha 2025–2028 desta área não fixa critério por docente que dê para calcular com o Lattes${fichaUrl ? ` (<a href="${fichaUrl}" target="_blank" rel="noopener">ver a ficha</a>)` : ''}.</div>` }) + notaPrograma;
    }
    const corpo = inds.map(ind => {
      const cr = this.criterioPorDocente(ind);
      const va = valor(ind, cfg.atual), vb = valor(ind, cfg.anterior);
      const sit = va === null ? '' : (cr.atende(va) ? 'ok' : 'abaixo');
      const criterio = `${cr.op} ${String(cr.lim).replace('.', ',')}${cr.porAno ? ' por ano' : ' no quadriênio'}`;
      const dica = [ind.formula ? 'Como a ficha calcula (para o programa): ' + ind.formula : '', ind.calculo.aproximacao ? 'Aproximação da extensão: ' + ind.calculo.aproximacao : '', ind.citacao ? 'Trecho da ficha: “' + ind.citacao.replace(/<br\s*\/?>/gi, ' ') + '”' : ''].filter(Boolean).join('\n\n');
      const selo = sit ? `<span style="display:inline-block;padding:1px 8px;border-radius:10px;font-size:0.85em;font-weight:bold;color:${cores[sit]};background:${fundos[sit]}">${sit === 'ok' ? 'Atende' : 'Não atende'}</span>` : '<span style="color:#bbb">—</span>';
      return `<tr>
        ${this._td(this._esc(ind.item || ''), '', '', 'white-space: nowrap; color: ' + E.suave + ';')}
        ${this._td(`<span title="${this._esc(dica)}" style="cursor: help; border-bottom: 1px dotted #bbb;">${this._esc(ind.nome || '')}</span>${ind.calculo.aproximacao ? `<div style="color:#B26A00;font-size:0.8em;">≈ ${this._esc(ind.calculo.aproximacao)}</div>` : ''}`, '', '', 'text-align: left;')}
        ${this._td(`<strong style="white-space:nowrap">${this._esc(criterio)}</strong>`)}
        ${this._td(fmt(vb))}
        ${this._td(`<strong>${fmt(va)}</strong>`)}
        ${this._td(selo)}
      </tr>`;
    }).join('');
    const th = (t, d) => this._th(t, d);
    return this.tabelaCartaoHTML({
      titulo: `Sua contribuição para a ficha de ${a.area} (2025–2028)`, id: 'cartao-ficha-' + a.slug,
      direita: fichaUrl ? `<a href="${fichaUrl}" target="_blank" rel="noopener" class="no-print">abrir a ficha (PDF)</a>` : '',
      cabecalho: th('Item') + th('Indicador da ficha', 'Passe o mouse: como a ficha calcula para o programa, aproximação e trecho original')
        + th('Critério por docente', 'Limiar que a ficha aplica a cada docente permanente')
        + th(this._esc(cfg.rotuloAnterior || 'Anterior'), 'O seu valor no quadriênio anterior')
        + th(this._esc(cfg.rotuloAtual || 'Atual'), 'O seu valor no quadriênio atual (taxas por ano usam os anos decorridos)')
        + th('Situação', 'O seu valor atual × o critério por docente'),
      corpo
    }) + notaPrograma;
  },

  // Indicador que só faz sentido para um corpo docente (fração dos DP).
  ehIndicadorDeGrupo: function (ind) {
    const ag = ind && ind.calculo && ind.calculo.agregacao;
    return ag === 'pct_dp_atingem' || ag === 'pct_dp_acima';
  },

  chaveIndicadorFicha: function (ind) {
    return String((ind && ind.item) || '') + '|' + String((ind && ind.nome) || '');
  },

  // Situação de um indicador da ficha, e de onde ela vem:
  //  - limiar explícito da ficha (calcularIndicadorFicha já compara);
  //  - "fração de DP que atingem" com UM docente (CV individual): o critério por
  //    DP da ficha vale direto — o pesquisador atinge ou não;
  //  - sem limiar na ficha: a meta que o pesquisador digitou (nunca um valor
  //    inventado pela extensão); sem meta, fica sem situação, explicando por quê.
  situacaoNaFicha: function (ind, r, cfg, meta) {
    const c = (ind && ind.calculo) || {};
    const lim = (c.limiar === null || c.limiar === undefined || isNaN(Number(c.limiar))) ? null : Number(c.limiar);
    const semValor = !r || r.valor === null || r.valor === undefined || isNaN(r.valor);
    const pctDp = c.agregacao === 'pct_dp_atingem' || c.agregacao === 'pct_dp_acima';
    const individual = cfg && cfg.atual && Array.isArray(cfg.atual.docentes) && cfg.atual.docentes.length === 1;
    if (r && r.situacao) return { situacao: r.situacao, origem: 'pelo limiar da ficha', dica: 'Comparado ao valor explícito na ficha.', aceitaMeta: false };
    if (!semValor && pctDp && individual && lim !== null) {
      return { situacao: r.valor >= 100 ? 'ok' : 'abaixo', origem: 'pelo critério por DP da ficha',
        dica: `A ficha mede a fração de docentes que atingem ${c.agregacao === 'pct_dp_acima' ? 'mais de' : 'ao menos'} ${lim}${c.por_ano ? ' por ano' : ''}. Para um pesquisador, é atingir ou não esse critério.`, aceitaMeta: false };
    }
    const dicaSem = 'A ficha não fixa um valor mínimo para este indicador: a área compara os programas entre si. Digite a sua meta na coluna Limiar para ver se atende.';
    if (meta === undefined || meta === null || isNaN(Number(meta))) return { situacao: '', origem: '', dica: dicaSem, aceitaMeta: true };
    if (semValor) return { situacao: '', origem: '', dica: 'Sem dados para calcular este indicador.', aceitaMeta: true };
    return { situacao: r.valor >= Number(meta) ? 'ok' : 'abaixo', origem: 'pela sua meta', dica: `Comparado à sua meta (${String(meta).replace('.', ',')}${r.pct ? '%' : ''}); a ficha não fixa um valor.`, aceitaMeta: true };
  },

  // Cartão "Indicadores da ficha de <área>": só os calculáveis pelo Lattes, nos
  // dois quadriênios. cfg: { slug, atual: cfgDeCalculo, anterior: cfgDeCalculo,
  // rotuloAtual, rotuloAnterior, grupo (bool) }.
  indicadoresDaFichaHTML: function (cfg) {
    if (cfg && !cfg.grupo) return this.contribuicaoNaFichaHTML(cfg);
    const a = this.areaCapes(cfg.slug);
    if (!a) return '';
    // Daqui para baixo é o relatório do grupo: todos os indicadores calculáveis.
    const inds = (a.indicadores || []).filter(i => i && i.calculo);
    const E = this.ESTILO;
    const fichaUrl = this._safeUrl(a.ficha && a.ficha.url);
    if (!inds.length) {
      return this.cartaoHTML({ titulo: `Indicadores da ficha de ${a.area}`, id: 'cartao-ficha-' + a.slug,
        corpo: `<div style="color:${E.suave}">A ficha 2025–2028 desta área não tem indicador quantitativo que dê para calcular com o Lattes${fichaUrl ? ` (<a href="${fichaUrl}" target="_blank" rel="noopener">ver a ficha</a>)` : ''}.</div>` });
    }
    const fmt = (v, pct) => v === null || v === undefined || isNaN(v) ? '—' : (pct ? Math.round(v) + '%' : this._numAval(v, Math.abs(v) < 10 ? 2 : 1));
    const cores = { ok: '#2E7D32', abaixo: '#C62828' };
    const fundos = { ok: '#E8F5E9', abaixo: '#FFEBEE' };
    const metas = cfg.metas || {};
    const semLimiar = [];   // indicadores sem valor na ficha e sem meta: vão para o aviso
    const corpo = inds.map(ind => {
      const c = ind.calculo;
      const ra = this.calcularIndicadorFicha(ind, cfg.atual);
      const rb = this.calcularIndicadorFicha(ind, cfg.anterior);
      const sit = this.situacaoNaFicha(ind, ra, cfg, metas[this.chaveIndicadorFicha(ind)]);
      const lim = (c.limiar === null || c.limiar === undefined) ? '' : String(c.limiar).replace('.', ',');
      const seloTxt = sit.situacao ? `<span style="display:inline-block;padding:1px 8px;border-radius:10px;font-size:0.85em;font-weight:bold;color:${cores[sit.situacao]};background:${fundos[sit.situacao]}">${sit.situacao === 'ok' ? 'Atende' : 'Não atende'}</span>` : '';
      const selo = sit.situacao
        ? `${seloTxt}<div style="color:${E.suave};font-size:0.75em;margin-top:2px;" title="${this._esc(sit.dica)}">${this._esc(sit.origem)}</div>`
        : `<span title="${this._esc(sit.dica)}" style="color:#B26A00;font-weight:bold;cursor:help;">⚠</span>`;
      if (!sit.situacao && sit.aceitaMeta) semLimiar.push(ind);
      const meta = metas[this.chaveIndicadorFicha(ind)];
      const campoMeta = sit.aceitaMeta
        ? `<div class="no-print" style="margin-top:3px;"><input type="number" step="any" min="0" data-ficha-meta="${this._esc(cfg.slug + '::' + this.chaveIndicadorFicha(ind))}" value="${meta !== undefined ? this._esc(meta) : ''}" placeholder="sua meta" title="A ficha não fixa um valor${ra.pct ? ' (em %)' : ''}: digite a sua meta para ver se atende" style="width:78px;font-size:0.85em;"></div>${meta !== undefined ? `<div class="lm-so-impressao" style="display:none">meta ${this._esc(String(meta).replace('.', ','))}</div>` : ''}`
        : '';
      const limTxt = c.agregacao === 'pct_dp_atingem' || c.agregacao === 'pct_dp_acima'
        ? (lim ? `≥ ${lim} por DP${c.por_ano ? '/ano' : ''}` : '—')
        : (lim || '—');
      const dica = [ind.formula ? 'Como a ficha calcula: ' + ind.formula : '', c.aproximacao ? 'Aproximação da extensão: ' + c.aproximacao : '', ind.citacao ? 'Trecho da ficha: “' + ind.citacao.replace(/<br\s*\/?>/gi, ' ') + '”' : ''].filter(Boolean).join('\n\n');
      return `<tr>
        ${this._td(this._esc(ind.item || ''), '', '', 'white-space: nowrap; color: ' + E.suave + ';')}
        ${this._td(`<span title="${this._esc(dica)}" style="cursor: help; border-bottom: 1px dotted #bbb;">${this._esc(ind.nome || '')}</span>${c.aproximacao ? `<div style="color:#B26A00;font-size:0.8em;">≈ ${this._esc(c.aproximacao)}</div>` : ''}`, '', '', 'text-align: left;')}
        ${this._td(this._esc(ind.peso || '—'), '', '', 'font-size: 0.85em; color: ' + E.suave + ';')}
        ${this._td(fmt(rb.valor, rb.pct))}
        ${this._td(`<strong>${fmt(ra.valor, ra.pct)}</strong>${ra.unidade ? `<div style="color:${E.suave};font-size:0.75em">${this._esc(ra.unidade)}</div>` : ''}`)}
        ${this._td(`<span style="white-space:nowrap">${this._esc(limTxt)}</span>${campoMeta}`)}
        ${this._td(selo)}
      </tr>`;
    }).join('');
    const th = (t, d) => this._th(t, d);
    return this.tabelaCartaoHTML({
      titulo: `Indicadores da ficha de ${a.area} (2025–2028)`, id: 'cartao-ficha-' + a.slug,
      direita: fichaUrl ? `<a href="${fichaUrl}" target="_blank" rel="noopener" class="no-print">abrir a ficha (PDF)</a>` : '',
      cabecalho: th('Item') + th('Indicador', 'Passe o mouse sobre o nome: fórmula da ficha, aproximação e trecho original')
        + th('Peso', 'Peso do indicador no item da ficha') + th(this._esc(cfg.rotuloAnterior || 'Anterior')) + th(this._esc(cfg.rotuloAtual || 'Atual'))
        + th('Limiar', 'Valor explícito na ficha, quando há. Quando a ficha não fixa um valor (a área compara os programas entre si), digite a sua meta') + th('Situação', 'Valor × limiar da ficha (mínimo, ou máximo quando a ficha fixa um teto), ou × a sua meta quando a ficha não tem limiar'),
      corpo
    }) + (semLimiar.length ? `<div class="lm-aviso-ficha" style="margin-top:8px;padding:8px 12px;background:#FFF8E1;border:1px solid #FFE082;border-left:4px solid #B26A00;border-radius:4px;font-size:0.88em;color:#5D4037;">
        <strong>⚠ Sem limiar na ficha (${semLimiar.length}):</strong> ${semLimiar.map(i => `<span style="white-space:nowrap">${this._esc(i.item ? i.item + ' ' : '')}${this._esc(i.nome || '')}</span>`).join('; ')}.
        <div style="margin-top:3px;">Para estes indicadores, a ficha não fixa um valor mínimo: a área compara os programas entre si, então não dá para dizer se atende. Para acompanhar, digite a sua meta no campo da coluna Limiar; a situação passa a ser mostrada "pela sua meta".</div>
      </div>` : '') + this._avisoDocentesFichaHTML(cfg) + `<div style="color:${E.suave};font-size:0.8em;margin-top:6px;">Só entram os indicadores da ficha que dá para calcular com os dados do Lattes${cfg.grupo ? ' dos docentes' : ''}; os qualitativos e os que dependem de dados da Plataforma Sucupira ficam de fora. ≈ indica onde o cálculo da extensão se aproxima do da ficha. Extração automática da ficha publicada pela CAPES: confira na original.</div>`;
  },

  // Anos "decorridos" de um quadriênio na data `hoje`: 4 se já acabou; no atual,
  // os anos completos mais a fração do ano corrente (dezembro ≈ 1). Nunca menos
  // de 0,25, para um começo de quadriênio não virar divisão por quase zero.
  anosDoQuadrienio: function (q, hoje) {
    const d = hoje instanceof Date ? hoje : new Date();
    const ano = d.getFullYear();
    if (ano > q.fim) return 4;
    if (ano < q.ini) return 0;
    const inicioAno = new Date(ano, 0, 1).getTime(), fimAno = new Date(ano + 1, 0, 1).getTime();
    const fracao = (d.getTime() - inicioAno) / (fimAno - inicioAno);
    return Math.max(0.25, (ano - q.ini) + fracao);
  },

  // Contagens de um CV (ou de um grupo) dentro de [ini, fim]. `fonte` tem a forma
  // de um registro do banco: publications (já com qualis/quartil/discentes),
  // supervisions.concluded (anos por categoria) e rawPatents.
  indicadoresDoIntervalo: function (fonte, ini, fim, alto, baixo) {
    const f = fonte || {};
    const dentro = (ano) => { const y = parseInt(ano, 10); return !isNaN(y) && y >= ini && y <= fim; };
    const r = { artigos: 0, alto: 0, qualisA: 0, q1Sjr: 0, comJcr: 0, somaJcr: 0, avaliadosDisc: 0, comDisc: 0,
                doutorados: 0, mestrados: 0, ics: 0, patentes: 0 };
    (Array.isArray(f.publications) ? f.publications : []).forEach(p => {
      if (!p || !dentro(p.year)) return;
      r.artigos++;
      const v = parseFloat(this.valorJcr(p));
      if (!isNaN(v) && v > 0) { r.comJcr++; r.somaJcr += v; }
      if (this.faixaDeJcr(this.valorJcr(p), alto, baixo) === 'high') r.alto++;
      if (['A1', 'A2', 'A3', 'A4'].includes(String(p.qualis || '').toUpperCase())) r.qualisA++;
      if (String(p.quartil || '').toUpperCase() === 'Q1') r.q1Sjr++;
      if (Array.isArray(p.discentes)) { r.avaliadosDisc++; if (p.discentes.length) r.comDisc++; }
    });
    const concl = (f.supervisions && f.supervisions.concluded) || {};
    Object.keys(concl).forEach(cat => {
      if (/coorientador/i.test(cat) || !Array.isArray(concl[cat])) return;
      const n = concl[cat].filter(dentro).length;
      const nivel = this.nivelDaOrientacao(cat);
      if (nivel === 'doutorado') r.doutorados += n;
      else if (nivel === 'mestrado') r.mestrados += n;
      else if (/inicia[cç][aã]o/i.test(cat)) r.ics += n;
    });
    r.patentes = (Array.isArray(f.rawPatents) ? f.rawPatents : []).filter(pt => pt && dentro(pt.year)).length;
    return r;
  },

  // Contagens → valor de cada indicador (null quando não se aplica: percentual
  // sem artigos, média sem JCR, quadriênio que ainda não começou).
  valoresAvaliacao: function (cont, anos, hWos) {
    const c = cont || {};
    const r = {};
    this.INDICADORES_AVALIACAO.forEach(ind => {
      let v = null;
      if (ind.tipo === 'taxa') v = anos > 0 ? ind.de.reduce((s, k) => s + (c[k] || 0), 0) / anos : null;
      else if (ind.tipo === 'pct') v = c.artigos > 0 ? 100 * ind.de.reduce((s, k) => s + (c[k] || 0), 0) / c.artigos : null;
      else if (ind.tipo === 'pctDisc') v = c.avaliadosDisc > 0 ? 100 * c.comDisc / c.avaliadosDisc : null;
      else if (ind.tipo === 'media') v = c.comJcr > 0 ? c.somaJcr / c.comJcr : null;
      else if (ind.tipo === 'carreira') v = (hWos === null || hWos === undefined || isNaN(Number(hWos))) ? null : Number(hWos);
      r[ind.chave] = v;
    });
    return r;
  },

  // Média, por indicador, de vários conjuntos de valores (um por docente),
  // ignorando os null. Usada no relatório de grupo: "por docente".
  mediaDosValores: function (lista) {
    const r = {};
    this.INDICADORES_AVALIACAO.forEach(ind => {
      const vs = (lista || []).map(v => v && v[ind.chave]).filter(v => v !== null && v !== undefined && !isNaN(v));
      r[ind.chave] = vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : null;
    });
    return r;
  },

  // A referência ativa são as metas que a extensão sugere, sem edição? Aí a
  // comparação não vale como avaliação, e a leitura avisa.
  ehReferenciaSugerida: function (ref) {
    if (!ref || ref.tipo !== 'metas' || !ref.valores) return false;
    return this.INDICADORES_AVALIACAO.every(i => {
      const sug = this.METAS_SUGERIDAS[i.chave];
      const v = ref.valores[i.chave];
      return (sug === undefined || sug === null) ? (v === null || v === undefined) : Number(v) === Number(sug);
    });
  },

  // 'ok' (atingiu), 'perto' (≥ 70% da referência), 'abaixo', ou '' sem referência.
  situacaoAvaliacao: function (valor, ref) {
    if (ref === null || ref === undefined || isNaN(ref) || ref <= 0 || valor === null || valor === undefined) return '';
    if (valor >= ref) return 'ok';
    if (valor >= 0.7 * ref) return 'perto';
    return 'abaixo';
  },

  // Percentil de `valor` entre `lista` (empates contam pela metade). null com
  // menos de 3 pares: com tão pouca gente o número engana.
  percentil: function (valor, lista) {
    const vs = (lista || []).filter(v => v !== null && v !== undefined && !isNaN(v));
    if (valor === null || valor === undefined || vs.length < 3) return null;
    const menores = vs.filter(v => v < valor).length, iguais = vs.filter(v => v === valor).length;
    return Math.round(100 * (menores + iguais / 2) / vs.length);
  },

  mediana: function (lista) {
    const vs = (lista || []).filter(v => v !== null && v !== undefined && !isNaN(v)).sort((a, b) => a - b);
    if (!vs.length) return null;
    const m = Math.floor(vs.length / 2);
    return vs.length % 2 ? vs[m] : (vs[m - 1] + vs[m]) / 2;
  },

  _numAval: function (v, casas) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas === undefined ? 1 : casas });
  },

  // Cartão da autoavaliação. cfg:
  //   anterior / atual: { rotulo, sub, valores }      (atual.parcial: anos decorridos)
  //   ref: { nome, tipo, fonte, valores }
  //   pares: { rotulo, listas: { chave: [valores] } } | null   (individual)
  //   atingem: { chave: { n, total } } | null                  (grupo: docentes que atingem)
  //   grupo: texto do recorte ("por docente permanente") ou ''
  //   referencias, refAtiva, opcoesPares, paresAtivo: para a barra de controles
  autoavaliacaoHTML: function (cfg) {
    const c = cfg || {};
    const ref = c.ref || { valores: {} };
    const metricasOn = this.metricasEfetivas(c.metricas);
    const inds = this.INDICADORES_AVALIACAO.filter(i => !i.metrica || metricasOn[i.metrica] !== false);
    const cores = { ok: '#2E7D32', perto: '#B26A00', abaixo: '#C62828' };
    const fundos = { ok: '#E8F5E9', perto: '#FFF8E1', abaixo: '#FFEBEE' };
    const textos = { ok: 'Atingida', perto: 'Perto', abaixo: 'Abaixo' };
    const linhas = inds.map(ind => {
      const va = c.anterior ? c.anterior.valores[ind.chave] : null;
      const vb = c.atual ? c.atual.valores[ind.chave] : null;
      const vr = ref.valores ? ref.valores[ind.chave] : null;
      const sit = this.situacaoAvaliacao(vb, vr);
      let variacao = '—', corVar = this.ESTILO.suave;
      if (ind.tipo !== 'carreira' && va !== null && vb !== null && va !== undefined && vb !== undefined) {
        if (va === 0 && vb === 0) variacao = '=';
        else if (va === 0) { variacao = 'novo'; corVar = cores.ok; }
        else {
          const pct = Math.round(100 * (vb - va) / va);
          variacao = (pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '= ') + (pct === 0 ? '' : pct + '%');
          corVar = pct >= 10 ? cores.ok : pct <= -10 ? cores.abaixo : this.ESTILO.suave;
        }
      }
      let paresTxt = '', pc = null;
      if (c.pares && c.pares.listas) {
        const lista = c.pares.listas[ind.chave] || [];
        pc = this.percentil(vb, lista);
        const med = this.mediana(lista);
        paresTxt = pc === null ? '<span style="color:#bbb">—</span>'
          : `<strong>${pc}º</strong> percentil<div style="color:${this.ESTILO.suave};font-size:0.8em">mediana ${this._numAval(med, ind.casas)}</div>`;
      }
      let atingemTxt = '';
      if (c.atingem) {
        const a = c.atingem[ind.chave];
        atingemTxt = a && a.total ? `${a.n} de ${a.total}<div style="color:${this.ESTILO.suave};font-size:0.8em">${Math.round(100 * a.n / a.total)}%</div>` : '<span style="color:#bbb">—</span>';
      }
      const selo = sit ? `<span style="display:inline-block;padding:1px 8px;border-radius:10px;font-size:0.85em;font-weight:bold;color:${cores[sit]};background:${fundos[sit]}">${textos[sit]}</span>` : '<span style="color:#bbb">—</span>';
      return `<tr>
        ${this._td(`<span title="${this._esc(ind.dica)}">${this._esc(this.rotuloAval(ind, c.alto))}</span>`, '', '', 'text-align: left;')}
        ${this._td(ind.tipo === 'carreira' ? '<span style="color:#bbb">—</span>' : this._numAval(va, ind.casas))}
        ${this._td(`<strong>${this._numAval(vb, ind.casas)}</strong>`)}
        ${this._td(`<span style="color:${corVar};white-space:nowrap">${variacao}</span>`)}
        ${this._td(ref.origem && ref.origem[ind.chave]
          ? `<span title="${this._esc(this._textoOrigemMeta(ind, ref.origem[ind.chave]))}" style="border-bottom:1px dotted #999;cursor:help">${this._numAval(vr, ind.casas)}</span>${ref.origem[ind.chave] === 'pares' ? `<div style="color:${this.ESTILO.suave};font-size:0.8em">pares</div>` : ''}`
          : this._numAval(vr, ind.casas))}
        ${this._td(selo)}
        ${c.atingem ? this._td(atingemTxt) : ''}
        ${c.pares ? this._td(paresTxt) : ''}
      </tr>`;
    }).join('');

    const th = (t, d) => this._th(t, d);
    const cab = th('Indicador', 'Passe o mouse sobre o nome para ver como é calculado')
      + th(`${this._esc(c.anterior ? c.anterior.rotulo : 'Anterior')}${c.anterior && c.anterior.sub ? `<div style="font-weight:normal;font-size:0.8em;color:${this.ESTILO.suave}">${this._esc(c.anterior.sub)}</div>` : ''}`, 'Quadriênio CAPES anterior, completo')
      + th(`${this._esc(c.atual ? c.atual.rotulo : 'Atual')}${c.atual && c.atual.sub ? `<div style="font-weight:normal;font-size:0.8em;color:${this.ESTILO.suave}">${this._esc(c.atual.sub)}</div>` : ''}`, 'Quadriênio CAPES atual. Taxas por ano usam os anos já decorridos')
      + th('Variação', 'Atual em relação ao anterior. ▲/▼ a partir de 10%')
      + th(`Referência<div style="font-weight:normal;font-size:0.8em;color:${this.ESTILO.suave}">${this._esc(ref.nome || '')}</div>`, ref.fonte || '')
      + th('Situação', 'Atual × referência: Atingida, Perto (≥ 70%) ou Abaixo')
      + (c.atingem ? th('Docentes que atingem', 'Quantos docentes, individualmente, atingem a referência no quadriênio atual') : '')
      + (c.pares ? th(`Pares<div style="font-weight:normal;font-size:0.8em;color:${this.ESTILO.suave}">${this._esc(c.pares.rotulo || '')}</div>`, 'Posição entre os pares no quadriênio atual (percentil: % dos pares com valor menor)') : '');

    // Sem leitura interpretativa (pontos fortes, SWOT): a tabela fala por si. Abaixo
    // dela só o aviso de metas não editadas e de onde vêm os pares.
    const titulo = (t, cor) => `<div style="font-weight:bold;color:${cor || '#333'}">${t}</div>`;
    const blocos = [];
    if (this.ehReferenciaSugerida(ref)) {
      blocos.push(`<div style="background:#FFF8E1;border:1px solid #FFE082;border-radius:6px;padding:6px 10px;">${titulo('Aviso', '#B26A00')}A referência ativa são as metas sugeridas pela extensão, ainda não editadas. Não são valores da CAPES nem da sua área. Edite as metas ou escolha uma referência da área ou do programa em "Comparar com".</div>`);
    }
    if (ref.tipo === 'historico') {
      blocos.push(`<div style="color:${this.ESTILO.suave};font-size:0.82em;">${titulo('Como a referência foi calculada', this.ESTILO.suave)}A partir ${c.grupo ? 'da média por docente do grupo' : 'do seu próprio Lattes'}: o quadriênio anterior com 10% a mais nas taxas por ano e 5 pontos a mais nos percentuais (se ele caiu em relação ao penúltimo, a média dos dois); o JCR médio é mantido. Onde não há histórico, vale a mediana dos pares. Passe o mouse sobre cada valor para ver a origem. Para metas próprias, use “Referências e metas…”.</div>`);
    }
    if (c.pares) {
      blocos.push(`<div style="color:${this.ESTILO.suave};font-size:0.82em;">${titulo('Pares', this.ESTILO.suave)}${this._esc(c.pares.rotulo || '')}: os CVs salvos neste navegador, não uma amostra da área.</div>`);
    }
    const leitura = blocos.length ? `
      <div class="lm-aval-leitura" style="display:grid;gap:8px;padding:10px 12px;border-top:1px solid ${this.ESTILO.divisoria};font-size:0.9em;">
        ${blocos.join('')}
      </div>` : '';

    const opt = (v, t, sel) => `<option value="${this._esc(v)}"${sel ? ' selected' : ''}>${this._esc(t)}</option>`;
    const barra = `
      <div class="lm-aval-barra no-print" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:0.85em;color:#555;margin-bottom:8px;">
        <label>Comparar com <select id="aval-ref">${(c.referencias || []).map(r => opt(r.id, `${r.nome} (${this.TIPOS_REFERENCIA[r.tipo] || ''})`, r.id === c.refAtiva)).join('')}</select></label>
        ${c.opcoesPares && c.opcoesPares.length ? `<label>Pares <select id="aval-pares">${c.opcoesPares.map(o => opt(o.valor, o.rotulo, o.valor === c.paresAtivo)).join('')}</select></label>` : ''}
        <button type="button" id="aval-editar" class="btn" title="Criar, editar, importar ou exportar metas e referências da área">Referências e metas…</button>
      </div>`;
    const nota = `<div style="color:${this.ESTILO.suave};font-size:0.8em;margin-top:6px;">Taxas por ano no quadriênio em curso usam ${this._numAval(c.atual && c.atual.parcial, 1)} ano(s) decorridos. ${c.grupo ? this._esc(c.grupo) + '. ' : ''}A leitura é um apoio à autoavaliação, não uma nota CAPES: cada área define seus critérios no Documento de Área.</div>`;

    return barra + this.tabelaCartaoHTML({
      titulo: 'Indicadores × referência', id: 'cartao-autoavaliacao',
      direita: this._esc(ref.nome || ''), cabecalho: cab, corpo: linhas
    }).replace(/<\/div>\s*$/, leitura + '</div>') + nota
      + (this.fichasCapes() ? `<div class="no-print" style="color:${this.ESTILO.suave};font-size:0.8em;margin-top:4px;">Os indicadores da ficha de avaliação da sua área CAPES estão no capítulo <strong>Ficha da área CAPES</strong>.</div>` : '');
  },

  // Capítulo "Ficha da área CAPES" (painel do Lattes e relatório). Antes os
  // indicadores das fichas ficavam no fim da Autoavaliação, só no relatório, e o
  // seletor de área era um item discreto da barra: o usuário não os achava.
  // c: { areas: [slug], fichaHTML (os cartões já calculados), grupo }
  fichaCapesSecaoHTML: function (c) {
    const fichas = this.fichasCapes();
    if (!fichas) return '';
    const E = this.ESTILO;
    const areas = (c && c.areas) || [];
    const intro = `<div style="font-size: 0.9em; color: ${E.texto}; margin-bottom: 8px;">
        Cada área de avaliação da CAPES tem uma <strong>ficha de avaliação (2025–2028)</strong> com indicadores quantitativos.
        ${c && c.grupo ? 'Aqui eles são calculados com os Lattes dos docentes, no quadriênio atual e no anterior, com o limiar da ficha e a situação (atende / não atende).' : 'A ficha avalia o <strong>programa</strong>; para um pesquisador, aparecem só os critérios que ela aplica a cada docente, com o seu valor e se atende.'}
      </div>`;
    if (!areas.length) return intro + this._fichaSemAreaHTML({ areas });
    const opt = (v, t, sel) => `<option value="${this._esc(v)}"${sel ? ' selected' : ''}>${this._esc(t)}</option>`;
    const escolhidas = areas.map(sl => this.areaCapes(sl)).filter(Boolean);
    const chips = escolhidas.map(a => `<span class="lm-aval-area" style="display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 12px;border-radius:14px;background:#E8EEF7;color:#1F3B63;font-weight:bold;">${this._esc(a.area)}<button type="button" data-aval-tirar="${this._esc(a.slug)}" title="Tirar esta área" style="border:none;background:none;cursor:pointer;color:#1F3B63;font-size:1.1em;line-height:1;padding:0 4px;">×</button></span>`).join('');
    const livres = fichas.areas.filter(a => !areas.includes(a.slug));
    const cheio = areas.length >= this.MAX_AREAS_CAPES;
    const barra = `<div class="lm-aval-barra no-print" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 10px;margin-bottom:10px;border:1px solid ${E.borda};border-radius:6px;background:#F7F9FC;font-size:0.9em;">
        <strong>Área(s) de avaliação CAPES:</strong> ${chips}
        ${cheio ? '' : `<select id="aval-area" style="max-width: 260px">${opt('', '＋ comparar com outra área…', true)}${livres.map(a => opt(a.slug, a.area, false)).join('')}</select>`}
      </div>`;
    return intro + barra + (c.fichaHTML || '');
  },

  // Sem área escolhida, os indicadores das fichas CAPES não eram calculados e não
  // havia nada na tela dizendo que existiam: só um seletor discreto na barra. Este
  // cartão ocupa o lugar deles e traz a escolha da área.
  _fichaSemAreaHTML: function (c) {
    const fichas = this.fichasCapes();
    if (!fichas || (c.areas || []).length) return '';
    const opcoes = fichas.areas.map(a => `<option value="${this._esc(a.slug)}">${this._esc(a.area)}</option>`).join('');
    return this.cartaoHTML({
      titulo: 'Escolha a sua área de avaliação CAPES', classe: 'lm-nao-exportar',
      corpo: `<div style="font-size: 0.95em; color: ${this.ESTILO.texto};">
        <label style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;"><strong>Área de avaliação:</strong> <select id="aval-area-inicial" style="max-width: 360px; font-size: 1em; padding: 4px;"><option value="">escolher a área…</option>${opcoes}</select></label>
        <div style="margin-top: 6px; color: ${this.ESTILO.suave}; font-size: 0.85em;">A escolha fica salva e vale para o painel do Lattes e para os relatórios. Dá para comparar até ${this.MAX_AREAS_CAPES} áreas.</div>
      </div>`
    });
  },

  // Referências a partir de um arquivo: o JSON que o próprio editor exporta, ou
  // CSV "referencia;indicador;valor" (a coluna referencia é opcional; o indicador
  // pode ser a chave ou o nome como aparece na tela). `nomePadrao` nomeia a
  // referência de um CSV sem a coluna. Devolve a lista de referências lidas.
  lerReferencias: function (texto, nomePadrao) {
    const t = String(texto || '').replace(/^﻿/, '').trim();
    if (!t) return [];
    const norm = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
    const porNome = {};
    this.INDICADORES_AVALIACAO.forEach(i => {
      porNome[norm(i.chave)] = i.chave; porNome[norm(i.rotulo)] = i.chave;
      (i.aliases || []).forEach(a => { porNome[norm(a)] = i.chave; });
    });
    if (t[0] === '{' || t[0] === '[') {
      const j = JSON.parse(t);
      const lista = Array.isArray(j) ? j : (Array.isArray(j.referencias) ? j.referencias : [j]);
      return lista.filter(r => r && r.valores).map(r => ({
        id: 'ref-' + Math.random().toString(36).slice(2, 9), nome: r.nome || nomePadrao || 'Referência importada',
        tipo: this.TIPOS_REFERENCIA[r.tipo] && r.tipo !== 'metas' && r.tipo !== 'historico' ? r.tipo : 'area', fonte: r.fonte || '', valores: r.valores
      }));
    }
    const linhas = t.split(/\r?\n/).map(l => l.split(l.includes(';') ? ';' : (l.includes('\t') ? '\t' : ',')).map(x => x.trim().replace(/^"|"$/g, '')));
    let ini = 0, iRef = -1, iInd = 0, iVal = 1;
    const cab = linhas[0].map(norm);
    if (cab.some(h => /^(indicador|referencia|valor)$/.test(h))) {
      iRef = cab.indexOf('referencia'); iInd = cab.indexOf('indicador'); iVal = cab.indexOf('valor');
      if (iInd < 0 || iVal < 0) throw new Error('O CSV precisa das colunas "indicador" e "valor".');
      ini = 1;
    }
    const refs = {};
    linhas.slice(ini).forEach(l => {
      const chave = porNome[norm(l[iInd])];
      if (!chave) return;
      const nome = (iRef >= 0 && l[iRef]) || nomePadrao || 'Referência importada';
      refs[nome] = refs[nome] || { id: 'ref-' + Math.random().toString(36).slice(2, 9), nome, tipo: 'area', fonte: 'Importada de arquivo', valores: {} };
      refs[nome].valores[chave] = l[iVal];
    });
    return Object.values(refs);
  },

  // Modelo de CSV para preencher com os valores da área.
  modeloCsvReferencia: function () {
    return this.csvDeLinhas([['referencia', 'indicador', 'valor', 'descricao']].concat(
      this.INDICADORES_AVALIACAO.map(i => ['Minha área — nota 5', i.chave, '', i.rotulo])));
  },

  // Editor de referências (modal). `avaliacao` no formato de avaliacaoEfetiva;
  // `aoSalvar(novaAvaliacao)` grava e redesenha.
  // `historico` (opcional): valores de "Meu histórico", para preencher as metas.
  abrirEditorReferencias: function (doc, avaliacao, aoSalvar, historico) {
    const win = doc.defaultView || window;
    const estado = JSON.parse(JSON.stringify(this.avaliacaoEfetiva(avaliacao)));
    let atual = estado.refAtiva;
    const fundo = doc.createElement('div');
    fundo.className = 'no-print';
    fundo.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font:14px -apple-system,"Segoe UI",Roboto,Arial,sans-serif;';
    doc.body.appendChild(fundo);
    const ref = () => estado.referencias.find(r => r.id === atual) || estado.referencias[0];
    const desenhar = () => {
      const r = ref();
      atual = r.id;
      fundo.innerHTML = `
        <div style="background:#fff;color:#333;border-radius:8px;width:min(760px,95vw);max-height:90vh;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,0.3);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:2px solid #ddd;">
            <strong style="font-size:1.05em">Referências e metas da autoavaliação</strong>
            <button type="button" data-a="fechar" class="btn" title="Fechar sem salvar">✕</button>
          </div>
          <div style="padding:12px 16px;display:flex;flex-direction:column;gap:10px;">
            <div style="color:#666;font-size:0.85em">Use <b>Metas pessoais</b> para os seus alvos, <b>Referência da área CAPES</b> para os valores do Documento de Área ou da ficha de avaliação (por docente, por ano), e <b>Metas do programa</b> para o que o PPG combinou. Deixe em branco o que não quer avaliar. Exporte e importe para compartilhar com colegas.</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <select data-a="escolher" style="min-width:240px">${estado.referencias.map(x => `<option value="${this._esc(x.id)}"${x.id === r.id ? ' selected' : ''}>${this._esc(x.nome)}</option>`).join('')}</select>
              <button type="button" class="btn" data-a="nova">Nova</button>
              <button type="button" class="btn" data-a="duplicar">Duplicar</button>
              ${historico ? '<button type="button" class="btn" data-a="dohistorico" title="Preenche os valores com as metas calculadas do seu Lattes (quadriênio anterior + 10%), para você ajustar">Preencher com o meu histórico</button>' : ''}
              <button type="button" class="btn lm-btn-perigo" data-a="excluir"${r.id === 'metas' ? ' disabled title="As metas pessoais não podem ser excluídas"' : ''}>Excluir</button>
              <span style="flex:1"></span>
              <button type="button" class="btn" data-a="importar" title="JSON exportado por aqui ou CSV indicador;valor">Importar…</button>
              <button type="button" class="btn" data-a="exportar" title="Baixa esta referência em JSON">Exportar</button>
              <button type="button" class="btn" data-a="modelo" title="Planilha CSV para preencher com os valores da área">Modelo CSV</button>
              <input type="file" data-a="arquivo" accept=".json,.csv,.txt" style="display:none">
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <label>Nome<br><input type="text" data-a="nome" value="${this._esc(r.nome)}" style="width:100%;box-sizing:border-box"></label>
              <label>Tipo<br><select data-a="tipo" style="width:100%"${r.id === 'metas' ? ' disabled' : ''}>${Object.keys(this.TIPOS_REFERENCIA).filter(k => r.id === 'metas' ? k === 'metas' : k !== 'metas').map(k => `<option value="${k}"${k === r.tipo ? ' selected' : ''}>${this.TIPOS_REFERENCIA[k]}</option>`).join('')}</select></label>
              <label style="grid-column:1/-1">Fonte / observação<br><input type="text" data-a="fonte" value="${this._esc(r.fonte)}" placeholder="Ex.: Documento de Área — Medicina II, ficha 2025–2028; mediana dos programas nota 5" style="width:100%;box-sizing:border-box"></label>
            </div>
            <table class="lm-tabela" style="width:100%;border-collapse:collapse;font-size:0.92em">
              <thead><tr style="border-bottom:2px solid #ddd"><th style="text-align:left">Indicador</th><th style="width:130px">Valor de referência</th></tr></thead>
              <tbody>${this.INDICADORES_AVALIACAO.map(i => `<tr><td style="text-align:left" title="${this._esc(i.dica)}">${this._esc(i.rotulo)}</td><td style="text-align:center"><input type="number" step="any" min="0" data-ind="${i.chave}" value="${r.valores[i.chave] === null || r.valores[i.chave] === undefined ? '' : r.valores[i.chave]}" style="width:100px"></td></tr>`).join('')}</tbody>
            </table>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #eee;">
            <button type="button" class="btn" data-a="fechar">Cancelar</button>
            <button type="button" class="btn lm-btn-primario" data-a="salvar">Salvar e usar esta</button>
          </div>
        </div>`;
    };
    const coletar = () => {
      const r = ref();
      const q = (a) => fundo.querySelector(`[data-a="${a}"]`);
      if (q('nome')) r.nome = q('nome').value.trim() || r.nome;
      if (q('tipo') && !q('tipo').disabled) r.tipo = q('tipo').value;
      if (q('fonte')) r.fonte = q('fonte').value.trim();
      fundo.querySelectorAll('[data-ind]').forEach(inp => {
        const n = parseFloat(String(inp.value).replace(',', '.'));
        r.valores[inp.getAttribute('data-ind')] = isNaN(n) ? null : n;
      });
    };
    const fechar = () => { fundo.remove(); doc.removeEventListener('keydown', tecla, true); };
    const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); fechar(); } };
    doc.addEventListener('keydown', tecla, true);
    const novaId = () => 'ref-' + Math.random().toString(36).slice(2, 9);
    fundo.addEventListener('change', (e) => {
      const a = e.target.getAttribute('data-a');
      if (a === 'escolher') { coletar(); atual = e.target.value; desenhar(); }
      if (a === 'arquivo' && e.target.files && e.target.files[0]) {
        const arq = e.target.files[0];
        const leitor = new win.FileReader();
        leitor.onload = () => {
          try {
            const lidas = this.lerReferencias(leitor.result, arq.name.replace(/\.[^.]+$/, ''));
            if (!lidas.length) { win.alert('Nenhum indicador reconhecido no arquivo.'); return; }
            lidas.forEach(l => estado.referencias.push(this.avaliacaoEfetiva({ referencias: [l] }).referencias.find(x => x.id === l.id)));
            atual = lidas[0].id;
            desenhar();
          } catch (err) { win.alert('Arquivo não reconhecido: ' + err.message); }
        };
        leitor.readAsText(arq, 'utf-8');
      }
    });
    fundo.addEventListener('click', (e) => {
      if (e.target === fundo) { fechar(); return; }
      const b = e.target.closest('[data-a]');
      if (!b || b.tagName !== 'BUTTON') return;
      const a = b.getAttribute('data-a');
      if (a === 'fechar') { fechar(); return; }
      coletar();
      if (a === 'nova') {
        const ar = this.areaCapes(estado.area);
        const fichaAr = ar && ar.ficha;
        const r = { id: novaId(), nome: ar ? `Referência — ${ar.area}` : 'Referência da área', tipo: 'area',
                    fonte: fichaAr ? `${fichaAr.documento} 2025–2028 (${fichaAr.data}). Preencha com os valores que a área usa ou com a mediana dos programas da sua nota.` : '', valores: {} };
        this.INDICADORES_AVALIACAO.forEach(i => { r.valores[i.chave] = null; });
        estado.referencias.push(r); atual = r.id; desenhar();
      } else if (a === 'duplicar') {
        const o = ref();
        const r = JSON.parse(JSON.stringify(o)); r.id = novaId(); r.nome = o.nome + ' (cópia)'; if (r.tipo === 'metas') r.tipo = 'area';
        estado.referencias.push(r); atual = r.id; desenhar();
      } else if (a === 'excluir') {
        if (ref().id === 'metas') return;
        if (!win.confirm(`Excluir a referência "${ref().nome}"?`)) return;
        estado.referencias = estado.referencias.filter(x => x.id !== atual); atual = 'metas'; desenhar();
      } else if (a === 'dohistorico' && historico) {
        const r = ref();
        this.INDICADORES_AVALIACAO.forEach(i => { r.valores[i.chave] = historico[i.chave] === undefined ? null : historico[i.chave]; });
        if (!r.fonte || /^Sugestões iniciais/.test(r.fonte)) r.fonte = 'Partiu do meu histórico no Lattes';
        desenhar();
      } else if (a === 'importar') {
        fundo.querySelector('[data-a="arquivo"]').click();
      } else if (a === 'exportar') {
        const r = ref();
        this.baixarArquivo(doc, this.nomeDeArquivo('referencia ' + r.nome) + '.json',
          JSON.stringify({ formato: 'lattes-metrics-referencia', versao: 1, nome: r.nome, tipo: r.tipo, fonte: r.fonte, valores: r.valores }, null, 2), 'application/json');
      } else if (a === 'modelo') {
        this.baixarArquivo(doc, 'modelo_referencia_area.csv', this.modeloCsvReferencia(), 'text/csv;charset=utf-8');
      } else if (a === 'salvar') {
        estado.refAtiva = atual;
        fechar();
        aoSalvar && aoSalvar(estado);
      }
    });
    desenhar();
  },

  generateQuadrienioTableHTML: function(publications, supervisions, patents, anoAtual) {
    const linhas = this.indicadoresPorQuadrienio(publications, supervisions, patents, anoAtual);
    const th = (t, d, c) => this._th(t, d, c);
    const td = (t, c, d) => this._td(t, c, d);
    const qp = (n, d) => this._qtdPct(n, d);
    const corpo = linhas.map(r => `
        <tr>
          ${this._td(`<b>${r.ini}–${r.fim}</b>${r.emCurso ? ` <span style="color: ${this.ESTILO.suave}; font-size: 0.85em;">(em curso)</span>` : ''}`, '', '', ' text-align: left; white-space: nowrap;')}
          ${td(r.artigos)}
          ${td(qp(r.qualisA, r.artigos), 'lm-metrica-qualis')}
          ${td(r.artigos ? (r.pontos / r.artigos).toFixed(1) : '—', 'lm-metrica-qualis', `Σ ${r.pontos}`)}
          ${td(qp(r.q1Sjr, r.artigos), 'lm-metrica-sjr')}
          ${td(qp(r.q1Oa, r.artigos), 'lm-metrica-openalex')}
          ${td(r.avaliadosDisc ? qp(r.comDisc, r.avaliadosDisc) : '—', '', r.avaliadosDisc ? `${r.avaliadosDisc} artigos avaliados` : 'requer autores e orientações do CV Lattes')}
          ${td(r.comJcr ? (r.somaJcr / r.comJcr).toFixed(2) : '—', '', `${r.comJcr} artigos com JCR`)}
          ${td(r.doutorados)}
          ${td(r.mestrados)}
          ${td(r.patentes)}
        </tr>`).join('');
    const tabela = `
        <table style="width: 100%; border-collapse: collapse; font-size: 0.9em;">
          <thead><tr>
            ${this._th('Quadriênio', '', '', ' text-align: left;')}
            ${th('Artigos')}
            ${th('Qualis A', 'Artigos Qualis A1–A4 (Qualis 2021-2024)', 'lm-metrica-qualis')}
            ${th('Pontos/artigo', 'Pontuação Qualis média: A1=100 ... B4=5 (referência)', 'lm-metrica-qualis')}
            ${th('Q1 SJR', 'Artigos no 1º quartil do SJR', 'lm-metrica-sjr')}
            ${th('Q1 OpenAlex', 'Artigos no 1º quartil de impacto OpenAlex', 'lm-metrica-openalex')}
            ${th('c/ Discente', 'Artigos com discente ou egresso entre os coautores, sobre os artigos avaliados')}
            ${th('Média JCR', 'Média do JCR dos artigos que têm JCR')}
            ${th('Doutorados', 'Orientações de doutorado concluídas (orientador principal)')}
            ${th('Mestrados', 'Orientações de mestrado concluídas (orientador principal)')}
            ${th('Patentes')}
          </tr></thead>
          <tbody>${corpo}</tbody>
        </table>`;
    return this.cartaoHTML({
      titulo: 'Indicadores por quadriênio CAPES', classe: 'lm-quadrienios', recolhivel: true, rolagem: true,
      dica: 'A CAPES avalia por quadriênio fechado. Esta tabela usa todas as publicações, independente dos filtros de período.',
      corpo: tabela
    });
  },

  // ---------------------------------------------------------------------------
  // Faixas: o recorte "JCR Alto / Médio / Baixo / Sem JCR" estendido às outras
  // classificações de periódico — estratos Qualis, quartis SJR e quartis OpenAlex.
  // Uma definição por métrica (itens com rótulo e cor) e uma contagem por artigo;
  // tabela por período (painel do CV e relatório) e barra empilhada (lista do banco)
  // saem das mesmas duas funções, para as telas nunca discordarem.
  definicoesDeFaixas: function(alto, baixo) {
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    const corQ = q => bio ? bio.qualisCor(q) : '#9E9E9E';
    const corQt = q => bio ? bio.quartilCor(q) : '#888888';
    const quartis = ['Q1', 'Q2', 'Q3', 'Q4'].map(q => ({ k: q, rotulo: q, cor: corQt(q) }));
    return [
      { chave: 'jcr', titulo: 'JCR', classe: '', dica: 'Fator de impacto JCR informado no Lattes, pelos limiares da ⚙',
        itens: [
          { k: 'high', rotulo: `Alto (≥ ${alto})`, curto: 'Alto', cor: this.COLORS.highJcr },
          { k: 'mid', rotulo: `Médio (≥ ${baixo})`, curto: 'Médio', cor: this.COLORS.midJcr },
          { k: 'low', rotulo: `Baixo (< ${baixo})`, curto: 'Baixo', cor: this.COLORS.lowJcr },
          { k: 'noJcr', rotulo: 'Sem JCR', curto: 'Sem', cor: this.COLORS.noJcr, vazio: true }
        ] },
      { chave: 'qualis', titulo: 'Qualis', classe: 'lm-metrica-qualis', dica: 'Estrato Qualis Periódicos 2021-2024 (CAPES)',
        itens: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C'].map(q => ({ k: q, rotulo: q, cor: corQ(q) }))
          .concat([{ k: 'NC', rotulo: 'Sem', cor: corQ('NC'), vazio: true }]) },
      { chave: 'sjr', titulo: 'Quartil SJR', classe: 'lm-metrica-sjr', dica: 'Quartil SJR (SCImago) por grande área ASJC',
        itens: quartis.concat([{ k: 'none', rotulo: 'Sem', cor: corQt('none'), vazio: true }]) },
      { chave: 'oa', titulo: 'Quartil OpenAlex', classe: 'lm-metrica-openalex', dica: 'Quartil do impacto OpenAlex (citações em 2 anos) no campo do periódico',
        itens: quartis.concat([{ k: 'none', rotulo: 'Sem', cor: corQt('none'), vazio: true }]) }
    ];
  },

  // Em que item de cada métrica o artigo cai: { jcr, qualis, sjr, oa }
  faixasDoArtigo: function(pub, alto, baixo) {
    const qualis = String((pub && pub.qualis) || 'NC').toUpperCase();
    const q = v => { const x = String(v || '').toUpperCase(); return ['Q1', 'Q2', 'Q3', 'Q4'].includes(x) ? x : 'none'; };
    return {
      jcr: this.faixaDeJcr(this.valorJcr(pub), alto, baixo),
      qualis: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C'].includes(qualis) ? qualis : 'NC',
      sjr: q(pub && pub.quartil),
      oa: q(pub && pub.oaQuartil)
    };
  },

  // { jcr: {high: n, ...}, qualis: {...}, sjr: {...}, oa: {...}, total }
  contarFaixas: function(publications, alto, baixo, filtro) {
    const fora = { jcr: {}, qualis: {}, sjr: {}, oa: {}, total: 0 };
    (Array.isArray(publications) ? publications : []).forEach(p => {
      if (!p || (filtro && !filtro(p))) return;
      const f = this.faixasDoArtigo(p, alto, baixo);
      Object.keys(f).forEach(m => { fora[m][f[m]] = (fora[m][f[m]] || 0) + 1; });
      fora.total++;
    });
    return fora;
  },

  // Barra empilhada de uma métrica (lista do banco, resumos). contagem: {item: n}
  barraDeFaixasHTML: function(def, contagem, opcoes = {}) {
    const total = def.itens.reduce((s, it) => s + (contagem[it.k] || 0), 0);
    const largura = opcoes.largura || 120;
    if (!total) return '<span style="color:#999;">—</span>';
    const dica = def.titulo + ': ' + def.itens.filter(it => contagem[it.k])
      .map(it => `${it.rotulo} ${contagem[it.k]} (${Math.round(100 * contagem[it.k] / total)}%)`).join(' · ');
    const segs = def.itens.filter(it => contagem[it.k]).map(it =>
      `<span style="display:block; width:${(100 * contagem[it.k] / total).toFixed(2)}%; background:${it.cor};${it.vazio ? ' opacity:.45;' : ''}"></span>`).join('');
    const destaque = opcoes.destaque ? def.itens.filter(it => opcoes.destaque.includes(it.k)).reduce((s, it) => s + (contagem[it.k] || 0), 0) : null;
    const rotulo = destaque === null ? '' :
      `<span style="font-size:0.85em; color:#333; white-space:nowrap;"><b>${destaque}</b> <span style="color:#888;">(${Math.round(100 * destaque / total)}%)</span></span>`;
    return `<span class="lm-barra-faixas ${def.classe}" title="${this._esc(dica)}" style="display:inline-flex; align-items:center; gap:6px;">
      <span style="display:flex; width:${largura}px; height:10px; border-radius:5px; overflow:hidden; background:#eee; flex:none;">${segs}</span>${rotulo}</span>`;
  },

  // ÓRFÃ PROPOSITAL — não remover. Saiu do painel do CV e do relatório quando o
  // bloco Publicações ganhou uma tabela por indicador (tabelasPorIndicadorHTML),
  // que mostra as mesmas contagens por período. Fica pronta pelo seletor livre
  // "de … até", que as tabelas novas não têm (ligarFiltroFaixas é o par dela).
  // Tabela "Artigos por faixa": uma seção por métrica, uma linha por período
  // (quantidade e % do período em cada faixa, mais a barra de distribuição).
  // Por padrão só Qualis e quartis: o JCR por período já está na tabela
  // "Publicações"/"Estatísticas de Publicações" logo acima, com Σ e média, e os
  // histogramas Qualis/SJR/OpenAlex foram trocados por esta tabela (a linha
  // "Total" é o histograma). metricas: subconjunto de ['jcr','qualis','sjr','oa'].
  // faixaAnos {de, ate} (opcional): período escolhido pelo usuário nos seletores
  // da própria tabela; vira a primeira linha, destacada. Os seletores só passam
  // a recalcular depois de ligarFiltroFaixas (quem injeta o HTML chama).
  FAIXAS_PADRAO: ['qualis', 'sjr', 'oa'],

  generateFaixasTableHTML: function(publications, alto, baixo, anoAtual, anosCustom, faixaAnos, metricas) {
    const pubs = this._pubsComAno(publications);
    if (!pubs.length) return '';
    const quais = (Array.isArray(metricas) && metricas.length ? metricas : this.FAIXAS_PADRAO).join(',');
    const anos = pubs.map(p => parseInt(p.year, 10));
    const minimo = Math.min(...anos);
    const maximo = Math.max(anoAtual || new Date().getFullYear(), ...anos);
    const sel = this._faixaAnosValida(faixaAnos, minimo, maximo);
    const opcoesAno = escolhido => {
      const out = [];
      for (let a = maximo; a >= minimo; a--) out.push(`<option value="${a}"${a === escolhido ? ' selected' : ''}>${a}</option>`);
      return out.join('');
    };
    const E = this.ESTILO;
    const estiloSel = `padding: 2px 4px; border: 1px solid ${E.borda}; border-radius: 4px; font-size: 0.9em; background: #fff;`;
    const controles = `<div class="lm-faixas-controles" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 6px; font-size: 0.85em; color: ${E.texto};">
        <span title="Escolha o intervalo de anos a avaliar; ele aparece como primeira linha (destacada) em cada métrica">Período a avaliar: de</span>
        <select class="lm-faixas-de" style="${estiloSel}">${opcoesAno(sel ? sel.de : minimo)}</select>
        <span>até</span>
        <select class="lm-faixas-ate" style="${estiloSel}">${opcoesAno(sel ? sel.ate : maximo)}</select>
        <button type="button" class="lm-faixas-limpar" style="padding: 2px 8px; border: 1px solid ${E.borda}; border-radius: 4px; background: #f8f9fa; cursor: pointer; font-size: 0.9em;${sel ? '' : ' display: none;'}" title="Voltar aos períodos padrão">Limpar</button>
      </div>`;
    const comJcr = quais.split(',').includes('jcr');
    return this.cartaoHTML({
      titulo: comJcr ? 'Artigos por faixa: JCR, Qualis e quartis' : 'Artigos por faixa: Qualis e quartis',
      dica: 'A divisão Alto/Médio/Baixo/Sem do JCR aplicada aos estratos Qualis e aos quartis SJR e OpenAlex, por período',
      classe: 'lm-faixas', recolhivel: true, rolagem: true,
      corpo: `${controles}<div class="lm-faixas-corpo" data-metricas="${quais}">${this._faixasBlocosHTML(pubs, alto, baixo, anoAtual, anosCustom, sel, quais.split(','))}</div>`
    });
  },

  _pubsComAno: function(publications) {
    return (Array.isArray(publications) ? publications : []).filter(p => p && !isNaN(parseInt(p.year, 10)));
  },

  // {de, ate} inteiros dentro de [minimo, maximo], de <= ate; null se não houver
  // escolha ou se ela cobrir tudo (aí é a linha "Total", não precisa repetir).
  _faixaAnosValida: function(faixaAnos, minimo, maximo) {
    if (!faixaAnos) return null;
    let de = parseInt(faixaAnos.de, 10), ate = parseInt(faixaAnos.ate, 10);
    if (isNaN(de)) de = minimo;
    if (isNaN(ate)) ate = maximo;
    de = Math.min(Math.max(de, minimo), maximo);
    ate = Math.min(Math.max(ate, minimo), maximo);
    if (de > ate) [de, ate] = [ate, de];
    if (de === minimo && ate === maximo) return null;
    return { de, ate };
  },

  _faixasBlocosHTML: function(pubs, alto, baixo, anoAtual, anosCustom, sel, metricas) {
    const atual = anoAtual || new Date().getFullYear();
    const anos = pubs.map(p => parseInt(p.year, 10));
    const minimo = Math.min(...anos);
    const E = this.ESTILO;
    const periodos = [];
    if (sel) periodos.push({ rotulo: sel.de === sel.ate ? `${sel.de}` : `${sel.de}–${sel.ate}`, sub: 'escolhido · ', ini: sel.de, fim: sel.ate, destaque: true });
    periodos.push({ rotulo: `Total (${minimo}–${Math.max(atual, ...anos)})`, ini: -Infinity, fim: Infinity });
    [10, 5].concat(anosCustom && ![10, 5].includes(+anosCustom) ? [+anosCustom] : [])
      .forEach(n => periodos.push({ rotulo: `${n} ${n === 1 ? 'ano' : 'anos'} (${atual - n}–${atual})`, ini: atual - n, fim: Infinity }));
    const quais = Array.isArray(metricas) && metricas.length ? metricas : this.FAIXAS_PADRAO;
    const defs = this.definicoesDeFaixas(alto, baixo).filter(d => quais.includes(d.chave));
    const contagens = periodos.map(per => this.contarFaixas(pubs, alto, baixo, p => {
      const a = parseInt(p.year, 10);
      return a >= per.ini && a <= per.fim;
    }));
    const corTexto = cor => {
      const h = String(cor || '').replace('#', '');
      if (h.length !== 6) return '#fff';
      const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
      return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#222' : '#fff';
    };
    return defs.map(def => {
      const cab = def.itens.map(it => this._th(this._esc(it.rotulo), '', '',
        ` background: ${it.cor}; color: ${corTexto(it.cor)};${it.vazio ? ' opacity: .75;' : ''}`)).join('');
      const linhas = periodos.map((per, i) => {
        const c = contagens[i][def.chave];
        const total = contagens[i].total;
        const fundo = per.destaque ? ` background: ${E.destaque};` : '';
        const cels = def.itens.map(it => {
          const n = c[it.k] || 0;
          return this._td(this._qtdPct(n, total), '', '', ` padding-left: 2px; padding-right: 2px; white-space: nowrap;${fundo}${n ? '' : ' color: #bbb;'}`);
        }).join('');
        const rotulo = `${per.destaque ? '<b>' : ''}${this._esc(per.rotulo)}${per.destaque ? '</b>' : ''}<div style="color: ${E.suave}; font-size: 0.8em;">${per.sub || ''}${total} ${total === 1 ? 'artigo' : 'artigos'}</div>`;
        return `<tr>${this._td(rotulo, '', '', ` text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;${fundo}`)}${cels}${this._td(this.barraDeFaixasHTML(def, c, { largura: 140 }), '', '', fundo)}</tr>`;
      }).join('');
      return `<div class="${def.classe}" style="margin-bottom: 10px;">
        <div style="font-weight: bold; color: ${E.titulo}; margin: 6px 0 4px; font-size: 0.9em;" title="${this._esc(def.dica)}">${this._esc(def.titulo)}</div>
        <table data-subtitulo="${this._esc(def.titulo)}" style="width: 100%; border-collapse: collapse; font-size: 0.9em; table-layout: fixed; min-width: ${400 + 60 * def.itens.length}px;">
          <colgroup><col style="width: 210px;">${def.itens.map(() => '<col>').join('')}<col style="width: 170px;"></colgroup>
          <thead><tr>${this._th('Período', '', '', ' text-align: left;')}${cab}${this._th('Distribuição')}</tr></thead>
          <tbody>${linhas}</tbody>
        </table></div>`;
    }).join('');
  },

  // ÓRFÃ PROPOSITAL — não remover. Par de generateFaixasTableHTML (ver acima).
  // Liga os seletores "de / até" das tabelas de faixas dentro de raiz (um
  // elemento ou um document — inclusive o da aba do relatório). Recalcula só o
  // corpo, então o foco e o estado aberto/fechado do <details> se mantêm.
  ligarFiltroFaixas: function(raiz, publications, alto, baixo, anoAtual, anosCustom) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    const pubs = this._pubsComAno(publications);
    if (!pubs.length) return;
    const anos = pubs.map(p => parseInt(p.year, 10));
    const minimo = Math.min(...anos);
    const maximo = Math.max(anoAtual || new Date().getFullYear(), ...anos);
    raiz.querySelectorAll('details.lm-faixas').forEach(det => {
      if (det.dataset.lmFiltroLigado) return;
      det.dataset.lmFiltroLigado = '1';
      const selDe = det.querySelector('.lm-faixas-de');
      const selAte = det.querySelector('.lm-faixas-ate');
      const limpar = det.querySelector('.lm-faixas-limpar');
      const corpo = det.querySelector('.lm-faixas-corpo');
      if (!selDe || !selAte || !corpo) return;
      const atualizar = () => {
        const sel = this._faixaAnosValida({ de: selDe.value, ate: selAte.value }, minimo, maximo);
        if (sel) { selDe.value = String(sel.de); selAte.value = String(sel.ate); }
        if (limpar) limpar.style.display = sel ? '' : 'none';
        corpo.innerHTML = this._faixasBlocosHTML(pubs, alto, baixo, anoAtual, anosCustom, sel, String(corpo.dataset.metricas || '').split(',').filter(Boolean));
      };
      selDe.addEventListener('change', atualizar);
      selAte.addEventListener('change', atualizar);
      if (limpar) limpar.addEventListener('click', () => {
        selDe.value = String(minimo);
        selAte.value = String(maximo);
        atualizar();
      });
    });
  },

  // ---------------------------------------------------------------------------
  // Análise com IA (Gemini, chave do próprio pesquisador). Opt-in no ⚙, desligada
  // por padrão. Vai SÓ o pacote de indicadores agregados (pacoteParaIA): nenhum
  // nome, título, periódico ou coautor. O usuário vê o pacote antes de enviar.
  // ---------------------------------------------------------------------------
  IA_MODELO_PADRAO: 'gemini-2.5-flash',

  iaEfetiva: function (ia) {
    const s = ia || {};
    return { ativa: s.ativa === true, chave: typeof s.chave === 'string' ? s.chave.trim() : '',
             modelo: typeof s.modelo === 'string' && /^[\w.\-]+$/.test(s.modelo.trim()) ? s.modelo.trim() : this.IA_MODELO_PADRAO };
  },

  // dados: { aval (saída de _dadosAutoavaliacao), referenciaSugerida, fichas: [{ area, cfg }],
  //          quadrienios (indicadoresPorQuadrienio), grupo, metricas }
  pacoteParaIA: function (d) {
    const dados = d || {};
    const c = dados.aval || {};
    const ref = c.ref || { valores: {} };
    const metricasOn = this.metricasEfetivas(dados.metricas);
    const num = v => (v === null || v === undefined || isNaN(v) ? null : Math.round(100 * Number(v)) / 100);
    const indicadores = this.INDICADORES_AVALIACAO.filter(i => !i.metrica || metricasOn[i.metrica] !== false).map(ind => {
      const va = c.anterior && c.anterior.valores ? c.anterior.valores[ind.chave] : null;
      const vb = c.atual && c.atual.valores ? c.atual.valores[ind.chave] : null;
      const vr = ref.valores ? ref.valores[ind.chave] : null;
      const sit = dados.referenciaSugerida ? '' : this.situacaoAvaliacao(vb, vr);
      const pc = c.pares && c.pares.listas ? this.percentil(vb, c.pares.listas[ind.chave] || []) : null;
      return { indicador: this.rotuloAval(ind, c.alto), como_e_calculado: ind.dica, quadrienio_anterior: num(va), quadrienio_atual: num(vb),
               referencia: dados.referenciaSugerida ? null : num(vr),
               situacao: { ok: 'atingida', perto: 'perto (≥ 70%)', abaixo: 'abaixo' }[sit] || null, percentil_entre_pares: pc };
    });
    const fichas = (dados.fichas || []).map(f => {
      const a = this.areaCapes(f.slug);
      if (!a) return null;
      return { area: a.area, indicadores: (a.indicadores || []).filter(i => i && i.calculo && (dados.grupo || this.criterioPorDocente(i))).map(i => {
        const ra = this.calcularIndicadorFicha(i, f.cfg.atual), rb = this.calcularIndicadorFicha(i, f.cfg.anterior);
        return { item: i.item || '', indicador: i.nome || '', peso: i.peso || '', formula_da_ficha: i.formula || '',
                 limiar: i.calculo.limiar === undefined ? null : i.calculo.limiar, limiar_e_teto: !!i.calculo.teto,
                 aproximacao_da_extensao: i.calculo.aproximacao || '', anterior: num(rb.valor), atual: num(ra.valor),
                 unidade: ra.unidade || (ra.pct ? '%' : ''), situacao: ra.situacao === 'ok' ? 'atende' : ra.situacao ? 'nao_atende' : null };
      }) };
    }).filter(Boolean);
    return {
      escopo: dados.grupo ? 'grupo/programa (médias por docente)' : 'pesquisador individual',
      quadrienio_atual: c.atual ? c.atual.rotulo : '', anos_decorridos_no_quadrienio_atual: c.atual ? num(c.atual.parcial) : null,
      quadrienio_anterior: c.anterior ? c.anterior.rotulo : '',
      referencia: dados.referenciaSugerida ? 'nenhuma válida (metas sugeridas pela extensão, não editadas)'
        : `${ref.nome || ''} (${this.TIPOS_REFERENCIA[ref.tipo] || ''})`,
      pares: c.pares ? `${c.pares.rotulo} — CVs salvos no navegador do usuário, não uma amostra da área` : null,
      indicadores_de_autoavaliacao: indicadores,
      indicadores_das_fichas_capes: fichas,
      producao_por_quadrienio: (dados.quadrienios || []).map(q => ({
        quadrienio: `${q.ini}–${q.fim}`, em_curso: !!q.emCurso, artigos: q.artigos, qualis_A: q.qualisA, pontos_qualis: q.pontos,
        q1_sjr: q.q1Sjr, q1_openalex: q.q1Oa, acesso_aberto_doaj: q.doaj, artigos_com_discente: q.comDisc,
        artigos_avaliados_para_discente: q.avaliadosDisc, artigos_com_jcr: q.comJcr, soma_jcr: num(q.somaJcr),
        doutorados_concluidos: q.doutorados, mestrados_concluidos: q.mestrados, patentes: q.patentes }))
    };
  },

  promptParaIA: function (pacote) {
    return [
      'Você é um consultor de avaliação da pós-graduação brasileira (CAPES, quadriênio 2025–2028).',
      'Abaixo, em JSON, estão APENAS indicadores agregados calculados a partir do currículo Lattes de um pesquisador (ou da média de um grupo), e os indicadores quantitativos da ficha de avaliação da(s) área(s) CAPES escolhida(s). Não há nomes, títulos ou periódicos.',
      '',
      'Regras:',
      '1. Use somente os números do JSON. Não invente métricas, valores, limiares, editais ou critérios da área que não estejam nele. Se algo necessário não estiver nos dados, diga que falta.',
      '2. Cite o número que sustenta cada afirmação (ex.: "Qualis A por ano: 0,8 no atual contra 1,2 no anterior").',
      '3. Separe claramente o que é fato dos dados do que é sugestão sua.',
      '4. Considere que o quadriênio atual está incompleto (anos_decorridos_no_quadrienio_atual) e que "pares" são só os CVs salvos pelo usuário.',
      '5. Quando a ficha trouxer peso, priorize os indicadores de maior peso. Quando trouxer limiar, calcule quanto falta e quanto isso significa por ano até o fim do quadriênio, mostrando a conta.',
      '6. Escreva em português do Brasil, em Markdown, sem tabelas largas.',
      '',
      'Responda com estas seções:',
      '## Diagnóstico — 3 a 6 frases sobre a situação atual, com números.',
      '## Sugestões de melhoria — lista priorizada; cada item com o indicador que afeta, o peso na ficha (se houver) e uma ação concreta.',
      '## Planejamento estratégico até o fim do quadriênio — metas por ano, calculadas a partir dos números e dos limiares da ficha (mostre a conta), e marcos de acompanhamento.',
      '## Limitações desta análise — o que os dados não permitem afirmar.',
      '',
      'Dados:',
      '```json',
      JSON.stringify(pacote, null, 2),
      '```'
    ].join('\n');
  },

  // Chamada ao Gemini (generateContent). Devolve o texto ou lança um Error com a
  // mensagem da API. A chave vai no cabeçalho, nunca na URL.
  consultarGemini: async function (chave, modelo, prompt) {
    if (!chave) throw new Error('Informe a chave da API do Gemini nas Configurações (⚙).');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo || this.IA_MODELO_PADRAO)}:generateContent`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } })
    });
    let j = null;
    try { j = await r.json(); } catch (e) { /* corpo vazio */ }
    if (!r.ok) throw new Error((j && j.error && j.error.message) || `O Gemini respondeu com erro ${r.status}.`);
    const partes = (((j || {}).candidates || [])[0] || {}).content;
    const texto = partes && Array.isArray(partes.parts) ? partes.parts.map(p => p.text || '').join('') : '';
    if (!texto) throw new Error('O Gemini não devolveu texto (a resposta pode ter sido bloqueada).');
    return texto;
  },

  // Markdown simples → HTML, escapando tudo antes (o texto vem de fora).
  markdownSimplesHTML: function (md) {
    const linhas = String(md || '').replace(/\r/g, '').split('\n');
    const inline = t => this._esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const out = [];
    let lista = null;
    const fechar = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
    linhas.forEach(l => {
      const t = l.trim();
      let m;
      if (!t) { fechar(); return; }
      if ((m = t.match(/^(#{1,4})\s+(.*)$/))) { fechar(); const n = Math.min(6, m[1].length + 2); out.push(`<h${n} style="margin: 12px 0 4px;">${inline(m[2])}</h${n}>`); return; }
      if ((m = t.match(/^[-*]\s+(.*)$/))) { if (lista !== 'ul') { fechar(); out.push('<ul style="margin: 4px 0 4px 18px; padding: 0;">'); lista = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); return; }
      if ((m = t.match(/^\d+[.)]\s+(.*)$/))) { if (lista !== 'ol') { fechar(); out.push('<ol style="margin: 4px 0 4px 18px; padding: 0;">'); lista = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); return; }
      fechar();
      out.push(`<p style="margin: 4px 0;">${inline(t)}</p>`);
    });
    fechar();
    return out.join('\n');
  },

  // Cartão da análise com IA. ia: iaEfetiva; resultado: texto anterior (opcional).
  analiseIAHTML: function (ia, pacote, resultado) {
    const E = this.ESTILO;
    if (!ia.ativa || !ia.chave) {
      return this.cartaoHTML({ titulo: 'Análise com IA (opcional)', classe: 'lm-nao-exportar no-print',
        corpo: `<div style="font-size: 0.9em; color: ${E.texto};">Sugestões de melhoria e um planejamento para atingir os indicadores da sua área, gerados pelo Gemini com a <b>sua</b> chave de API. Ative em ⚙ Configurações → Análise com IA. Só são enviados os indicadores agregados desta página (nenhum nome, título ou periódico), e você vê o pacote antes de enviar.</div>` });
    }
    return this.cartaoHTML({ titulo: 'Análise com IA (Gemini)', classe: 'lm-analise-ia', direita: this._esc(ia.modelo),
      corpo: `<div class="no-print lm-nao-exportar" style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 0.85em;">
          <button type="button" class="lm-btn lm-btn-primario" data-ia-gerar>✨ Gerar sugestões e planejamento</button>
          <span data-ia-status style="color: ${E.suave};"></span>
        </div>
        <details class="no-print lm-nao-exportar" style="margin-top: 8px; font-size: 0.85em;"><summary style="cursor: pointer; color: ${E.suave};">O que será enviado ao Google (só indicadores)</summary>
          <pre style="max-height: 260px; overflow: auto; background: #f7f7f9; padding: 8px; border-radius: 6px; white-space: pre-wrap;">${this._esc(JSON.stringify(pacote, null, 2))}</pre></details>
        <div data-ia-resultado style="margin-top: 8px; font-size: 0.92em; line-height: 1.45;">${resultado ? this._resultadoIAHTML(resultado) : ''}</div>` });
  },

  _resultadoIAHTML: function (texto) {
    return `<div style="border-top: 1px solid ${this.ESTILO.divisoria}; padding-top: 6px;">${this.markdownSimplesHTML(texto)}</div>
      <div style="color: #B26A00; font-size: 0.8em; margin-top: 8px;">Texto gerado por IA a partir dos indicadores acima. Pode conter erros: confira os números na tabela e na ficha da área antes de usar.</div>`;
  },

  // Liga o botão. aoConcluir(texto) guarda o resultado para as remontagens.
  ligarAnaliseIA: function (raiz, ia, pacote, aoConcluir) {
    const botao = raiz && raiz.querySelector('[data-ia-gerar]');
    if (!botao) return;
    const status = raiz.querySelector('[data-ia-status]');
    const saida = raiz.querySelector('[data-ia-resultado]');
    botao.addEventListener('click', async () => {
      botao.disabled = true;
      status.textContent = 'Consultando o Gemini…';
      try {
        const texto = await this.consultarGemini(ia.chave, ia.modelo, this.promptParaIA(pacote));
        saida.innerHTML = this._resultadoIAHTML(texto);
        status.textContent = '';
        if (typeof aoConcluir === 'function') aoConcluir(texto);
      } catch (e) {
        status.textContent = 'Não foi possível gerar: ' + (e && e.message ? e.message : String(e));
      } finally { botao.disabled = false; }
    });
  },

  // ---------------------------------------------------------------------------
  // Lembrete de atualização do Lattes. lembrete: { meses (0 = desligado), id,
  // nome, ultimaAtualizacao 'AAAA-MM-DD', adiadoAte 'AAAA-MM-DD' }.
  // ---------------------------------------------------------------------------
  lembreteEfetivo: function (l) {
    const s = l || {};
    const data = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
    const meses = parseInt(s.meses, 10);
    return { meses: [3, 6, 12, 24].includes(meses) ? meses : 0, id: typeof s.id === 'string' && /^\d{16}$/.test(s.id) ? s.id : '',
             nome: typeof s.nome === 'string' ? s.nome : '', ultimaAtualizacao: data(s.ultimaAtualizacao), adiadoAte: data(s.adiadoAte) };
  },

  // "Última atualização do currículo em 14/03/2025" → '2025-03-14' (ou '').
  dataDeAtualizacaoLattes: function (texto) {
    const m = String(texto || '').match(/[ÚU]ltima\s+atualiza[çc][ãa]o\s+do\s+curr[íi]culo\s+em\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
    if (!m) return '';
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  },

  // { vencido, mesesDesde, data } para hoje. Adiado: não vence até a data.
  situacaoDoLembrete: function (lembrete, hoje = new Date()) {
    const l = this.lembreteEfetivo(lembrete);
    if (!l.meses || !l.id || !l.ultimaAtualizacao) return { vencido: false, mesesDesde: null, data: l.ultimaAtualizacao };
    const [a, m, d] = l.ultimaAtualizacao.split('-').map(Number);
    const mesesDesde = (hoje.getFullYear() - a) * 12 + (hoje.getMonth() + 1 - m) - (hoje.getDate() < d ? 1 : 0);
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
    const adiado = l.adiadoAte && l.adiadoAte > hojeIso;
    return { vencido: mesesDesde >= l.meses && !adiado, mesesDesde, data: l.ultimaAtualizacao };
  },

  // ---------------------------------------------------------------------------
  // Easter egg: o Lattinho, uma folha de currículo com capelo, óculos e um
  // gráfico de barras no corpo, que aparece no canto da tela com dicas da
  // extensão. Acorda com o código Konami (↑↑↓↓←→←→BA), digitando "lattes" fora
  // de um campo, ou com 5 cliques rápidos num título marcado com
  // data-lm-mascote. Fica ligado (lattes_metrics_settings.mascote) até o "Tchau".
  // ---------------------------------------------------------------------------
  DICAS_MASCOTE: [
    'Oi! Eu sou o Lattinho. Vim ajudar você a ler o seu currículo.',
    'Os limiares de JCR Alto e Médio ficam no próprio bloco Publicações. Mude ali e as tabelas se recalculam.',
    'Em "Seus gráficos" você monta gráficos por ano: Qualis A, Q1, citações, orientações… e eles ficam salvos.',
    'Cada tabela e gráfico tem um ⤓ para exportar em XLSX, CSV, Markdown ou PNG.',
    'No capítulo "Ficha da área CAPES", escolha a sua área e veja o que a ficha 2025–2028 pede de cada docente.',
    'Os Destaques mostram os artigos que bateram o critério de cada métrica, no ano ou no quadriênio.',
    'Edite as suas metas na Autoavaliação: as sugeridas pela extensão são só um ponto de partida.',
    'O 🎓 marca artigos com discente ou egresso entre os coautores. Confira os casos marcados!',
    'Ligue o lembrete no ⚙ e eu (bom, o ícone da extensão) aviso quando o seu Lattes estiver desatualizado.',
    'Tudo é calculado aqui no seu navegador. Nada sai daqui sem você ligar no ⚙.',
    'Psiu: o banco de dados compara pesquisadores coluna a coluna. O maior valor fica em negrito.'
  ],

  _mascoteSVG: function () {
    return `<svg viewBox="0 0 120 150" width="96" height="120" aria-hidden="true" style="overflow: visible;">
      <ellipse cx="60" cy="144" rx="30" ry="5" fill="rgba(0,0,0,0.12)"/>
      <g class="lm-mascote-corpo">
        <path d="M28 40 h56 l14 14 v78 a6 6 0 0 1 -6 6 h-64 a6 6 0 0 1 -6 -6 v-86 a6 6 0 0 1 6 -6 z" fill="#fff" stroke="#1565C0" stroke-width="3"/>
        <path d="M84 40 v14 h14" fill="#E3F2FD" stroke="#1565C0" stroke-width="3" stroke-linejoin="round"/>
        <rect x="38" y="112" width="9" height="16" rx="1.5" fill="#EE7733"/>
        <rect x="51" y="104" width="9" height="24" rx="1.5" fill="#0077BB"/>
        <rect x="64" y="94" width="9" height="34" rx="1.5" fill="#009988"/>
        <line x1="34" y1="129" x2="80" y2="129" stroke="#999" stroke-width="1.5"/>
        <g class="lm-mascote-olhos">
          <circle cx="47" cy="70" r="9" fill="#fff" stroke="#333" stroke-width="2.5"/>
          <circle cx="73" cy="70" r="9" fill="#fff" stroke="#333" stroke-width="2.5"/>
          <line x1="56" y1="70" x2="64" y2="70" stroke="#333" stroke-width="2.5"/>
          <circle cx="49" cy="71" r="3.5" fill="#222"/><circle cx="75" cy="71" r="3.5" fill="#222"/>
        </g>
        <path d="M50 86 q10 8 20 0" fill="none" stroke="#333" stroke-width="2.5" stroke-linecap="round"/>
        <g transform="rotate(-8 60 34)">
          <polygon points="60,18 96,30 60,42 24,30" fill="#263238"/>
          <rect x="46" y="34" width="28" height="9" rx="2" fill="#263238"/>
          <line x1="90" y1="30" x2="92" y2="46" stroke="#FFC107" stroke-width="2.5"/>
          <circle cx="92" cy="48" r="3" fill="#FFC107"/>
        </g>
      </g>
    </svg>`;
  },

  mostrarMascote: function (doc) {
    if (!doc || !doc.body || doc.getElementById('lm-mascote')) return;
    const dicas = this.DICAS_MASCOTE;
    let i = 0;
    const box = doc.createElement('div');
    box.id = 'lm-mascote';
    box.className = 'no-print lm-nao-exportar';
    box.setAttribute('role', 'complementary');
    box.setAttribute('aria-label', 'Lattinho, o ajudante da extensão');
    box.innerHTML = `<style>
        #lm-mascote { position: fixed; right: 18px; bottom: 18px; z-index: 2147482000; display: flex; align-items: flex-end; gap: 6px; font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 13px; color: #333; }
        #lm-mascote .lm-mascote-balao { max-width: 240px; background: #FFFDE7; border: 1px solid #F9A825; border-radius: 10px; padding: 10px 12px; box-shadow: 0 4px 14px rgba(0,0,0,0.18); position: relative; margin-bottom: 60px; }
        #lm-mascote .lm-mascote-balao::after { content: ''; position: absolute; right: -9px; bottom: 16px; border: 8px solid transparent; border-left-color: #F9A825; border-right: 0; }
        #lm-mascote button { font: inherit; font-size: 12px; padding: 2px 8px; margin: 8px 6px 0 0; border: 1px solid #ccc; border-radius: 4px; background: #fff; cursor: pointer; }
        #lm-mascote .lm-mascote-boneco { cursor: pointer; animation: jcrMascoteBalanca 3s ease-in-out infinite; transform-origin: 50% 100%; }
        #lm-mascote .lm-mascote-olhos { animation: jcrMascotePisca 4s infinite; transform-origin: 60px 70px; }
        @keyframes jcrMascoteBalanca { 0%,100% { transform: rotate(-3deg); } 50% { transform: rotate(3deg) translateY(-3px); } }
        @keyframes jcrMascotePisca { 0%,92%,100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
        @keyframes jcrMascoteEntra { from { transform: translateY(160px); } to { transform: translateY(0); } }
        #lm-mascote { animation: jcrMascoteEntra .5s ease-out; }
        @media (prefers-reduced-motion: reduce) { #lm-mascote, #lm-mascote * { animation: none !important; } }
        @media print { #lm-mascote { display: none !important; } }
      </style>
      <div class="lm-mascote-balao"><div data-dica></div>
        <button type="button" data-outra>Outra dica</button><button type="button" data-tchau>Tchau, Lattinho</button></div>
      <div class="lm-mascote-boneco" title="Clique para outra dica">${this._mascoteSVG()}</div>`;
    const dica = box.querySelector('[data-dica]');
    const mostrar = () => { dica.textContent = dicas[i % dicas.length]; };
    const proxima = () => { i++; mostrar(); };
    mostrar();
    box.querySelector('[data-outra]').addEventListener('click', proxima);
    box.querySelector('.lm-mascote-boneco').addEventListener('click', proxima);
    box.querySelector('[data-tchau]').addEventListener('click', () => {
      box.remove();
      this.salvarOpcoes({ mascote: false });
    });
    doc.body.appendChild(box);
  },

  // Instala os gatilhos uma vez por janela e reabre se ficou ligado.
  ligarMascote: function (doc) {
    const win = doc && (doc.defaultView || window);
    if (!win || !doc.body) return;
    const acordar = () => { this.salvarOpcoes({ mascote: true }); this.mostrarMascote(doc); };
    // marca no DOM, não na janela: a remontagem do relatório (document.open) troca
    // o DOM e apaga os ouvintes, e a marca vai junto, então eles são religados
    if (!doc.documentElement.hasAttribute('data-lm-mascote-ligado')) {
      doc.documentElement.setAttribute('data-lm-mascote-ligado', '1');
      const konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
      let seq = [], digitado = '';
      doc.addEventListener('keydown', (e) => {
        const alvo = e.target;
        if (alvo && (alvo.isContentEditable || /^(input|textarea|select)$/i.test(alvo.tagName || ''))) return;
        const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
        seq = seq.concat(k).slice(-konami.length);
        if (seq.join(',') === konami.join(',')) { seq = []; acordar(); }
        if (k && k.length === 1) {
          digitado = (digitado + k).slice(-6);
          if (digitado === 'lattes') { digitado = ''; acordar(); }
        }
      });
      let cliques = [];
      doc.addEventListener('click', (e) => {
        if (!e.target || !e.target.closest || !e.target.closest('[data-lm-mascote]')) return;
        const agora = Date.now();
        cliques = cliques.filter(t => agora - t < 1500).concat(agora);
        if (cliques.length >= 5) { cliques = []; acordar(); }
      });
    }
    this.lerOpcoes().then(s => { if (s.mascote === true) this.mostrarMascote(doc); });
  },

  // Título de capítulo do painel do CV, igual em espírito ao do relatório
  // (.lm-capitulo): número, nome e a pergunta que o capítulo responde.
  capituloHTML: function (n, titulo, pergunta) {
    const E = this.ESTILO;
    return `<div class="lm-capitulo-cv" style="display: flex; align-items: center; gap: 10px; margin: 14px 0 2px; padding-bottom: 4px; border-bottom: 2px solid ${E.borda};">
      <span style="flex: none; width: 24px; height: 24px; border-radius: 50%; background: #1565C0; color: #fff; font-weight: bold; font-size: 0.85em; display: inline-flex; align-items: center; justify-content: center;">${n}</span>
      <div><div style="font-weight: bold; color: ${E.titulo}; font-size: 1.05em;">${this._esc(titulo)}</div><div style="color: ${E.suave}; font-size: 0.8em;">${this._esc(pergunta)}</div></div>
    </div>`;
  },

  // ---------------------------------------------------------------------------
  // Gráficos do pesquisador ("Criar gráfico"): indicador × ano, com divisão por
  // faixa ou nível, em barras ou linha, num intervalo de anos, opcionalmente
  // acumulado. A escolha fica em lattes_metrics_settings.graficos (vale para todos os
  // CVs e relatórios). serieDoGrafico é pura; o resto só desenha e liga.
  // fontes: { publications, supervisions, patents, events, alto, baixo, anoAtual }
  // ---------------------------------------------------------------------------
  INDICADORES_GRAFICO: [
    { k: 'artigos', rotulo: 'Artigos', fonte: 'pub', modo: 'contagem', divisoes: ['jcr', 'qualis', 'sjr', 'oa', 'autoria'] },
    { k: 'qualisA', rotulo: 'Artigos Qualis A (A1–A4)', fonte: 'pub', modo: 'contagem', filtro: p => ['A1', 'A2', 'A3', 'A4'].includes(String(p.qualis || '').toUpperCase()), metrica: 'qualis' },
    { k: 'q1Sjr', rotulo: 'Artigos Q1 (SJR)', fonte: 'pub', modo: 'contagem', filtro: p => String(p.quartil || '').toUpperCase() === 'Q1', metrica: 'sjr' },
    { k: 'q1Oa', rotulo: 'Artigos Q1 (OpenAlex)', fonte: 'pub', modo: 'contagem', filtro: p => String(p.oaQuartil || '').toUpperCase() === 'Q1', metrica: 'openalex' },
    { k: 'discente', rotulo: 'Artigos com discente ou egresso', fonte: 'pub', modo: 'contagem', filtro: p => Array.isArray(p.discentes) && p.discentes.length > 0 },
    { k: 'doaj', rotulo: 'Artigos em acesso aberto (DOAJ)', fonte: 'pub', modo: 'contagem', filtro: p => !!p.doaj, metrica: 'openalex' },
    { k: 'jcrSoma', rotulo: 'Soma do JCR', fonte: 'pub', modo: 'soma', valor: (p, R) => { const v = parseFloat(R.valorJcr(p)); return v > 0 ? v : null; } },
    { k: 'jcrMedia', rotulo: 'JCR médio', fonte: 'pub', modo: 'media', valor: (p, R) => { const v = parseFloat(R.valorJcr(p)); return v > 0 ? v : null; } },
    { k: 'pontosQualis', rotulo: 'Pontos Qualis (soma)', fonte: 'pub', modo: 'soma', metrica: 'qualis',
      valor: p => { const b = (typeof window !== 'undefined' && window.LMBibliometrics) || null; return p.qualisPontos != null ? Number(p.qualisPontos) : (b ? b.qualisPontos(p.qualis) : null); } },
    { k: 'sjrMedia', rotulo: 'SJR médio', fonte: 'pub', modo: 'media', metrica: 'sjr', valor: p => (Number(p.sjr) > 0 ? Number(p.sjr) : null) },
    { k: 'oaMedia', rotulo: 'Impacto OpenAlex médio', fonte: 'pub', modo: 'media', metrica: 'openalex', valor: p => (Number(p.oaImpacto) > 0 ? Number(p.oaImpacto) : null) },
    { k: 'citWos', rotulo: 'Citações WoS dos artigos do ano', fonte: 'pub', modo: 'soma', valor: p => (Number(p.wosCitations) > 0 ? Number(p.wosCitations) : 0) },
    { k: 'citScopus', rotulo: 'Citações Scopus dos artigos do ano', fonte: 'pub', modo: 'soma', valor: p => (Number(p.scopusCitations) > 0 ? Number(p.scopusCitations) : 0) },
    { k: 'orientacoes', rotulo: 'Orientações concluídas', fonte: 'ori', modo: 'contagem', divisoes: ['nivel'] },
    { k: 'patentes', rotulo: 'Patentes e registros', fonte: 'pat', modo: 'contagem' },
    { k: 'eventos', rotulo: 'Participação em eventos', fonte: 'evt', modo: 'contagem' }
  ],

  DIVISOES_GRAFICO: { jcr: 'Faixa de JCR', qualis: 'Estrato Qualis', sjr: 'Quartil SJR', oa: 'Quartil OpenAlex', autoria: 'Posição de autoria', nivel: 'Nível' },

  // Configuração gravada → válida (descarta o que não existe mais).
  graficoValido: function (g) {
    const ind = g && this.INDICADORES_GRAFICO.find(i => i.k === g.indicador);
    if (!ind) return null;
    const ano = v => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };
    return {
      indicador: ind.k,
      divisao: (ind.divisoes || []).includes(g.divisao) ? g.divisao : '',
      tipo: g.tipo === 'linha' ? 'linha' : 'barras',
      acumulado: g.acumulado === true && ind.modo !== 'media',
      de: ano(g.de), ate: ano(g.ate)
    };
  },

  // { anos, series: [{ rotulo, cor, valores }], rotulo, unidade }. Anos sem dado
  // dentro do intervalo entram com 0 (contagem/soma) ou null (média).
  serieDoGrafico: function (fontes, cfgBruta) {
    const cfg = this.graficoValido(cfgBruta);
    if (!cfg) return null;
    const f = fontes || {};
    const ind = this.INDICADORES_GRAFICO.find(i => i.k === cfg.indicador);
    const alto = f.alto != null ? f.alto : 7, baixo = f.baixo != null ? f.baixo : 1.5;
    const anoDe = x => { const n = parseInt(x, 10); return isNaN(n) ? null : n; };

    // itens com ano e a chave da divisão
    let itens = [];
    let grupos = [{ k: '_', rotulo: ind.rotulo, cor: this.GRAPH_COLORS.midJcr }];
    if (ind.fonte === 'pub') {
      itens = (f.publications || []).filter(p => p && anoDe(p.year) !== null && (!ind.filtro || ind.filtro(p)))
        .map(p => ({ ano: anoDe(p.year), p }));
      if (cfg.divisao && cfg.divisao !== 'autoria') {
        const def = this.definicoesDeFaixas(alto, baixo).find(d => d.chave === cfg.divisao);
        grupos = def.itens.map(it => ({ k: it.k, rotulo: it.curto || it.rotulo, cor: it.cor }));
        itens.forEach(x => { x.g = this.faixasDoArtigo(x.p, alto, baixo)[cfg.divisao]; });
      } else if (cfg.divisao === 'autoria') {
        grupos = [{ k: 'primeiro', rotulo: '1º autor', cor: this.GRAPH_COLORS.highJcr }, { k: 'ultimo', rotulo: 'Último', cor: this.GRAPH_COLORS.midJcr },
                  { k: 'outros', rotulo: 'Outras posições', cor: this.GRAPH_COLORS.lowJcr }];
        itens.forEach(x => { x.g = (x.p.authorRank === 1 || (x.p.authorRank === undefined && x.p.isFirstAuthor)) ? 'primeiro' : x.p.isLastAuthor ? 'ultimo' : 'outros'; });
      }
    } else if (ind.fonte === 'ori') {
      const raw = Array.isArray(f.supervisions) ? f.supervisions : ((f.supervisions && f.supervisions.raw) || []);
      const { porAno } = this.orientacoesConcluidasPorAno(raw, f.anoAtual);
      const niveis = this.NIVEIS_ORIENTACAO_GRAFICO;
      Object.keys(porAno).forEach(a => niveis.forEach(([k]) => { for (let i = 0; i < porAno[a][k]; i++) itens.push({ ano: +a, g: k }); }));
      if (cfg.divisao === 'nivel') {
        const cores = this.CORES_ORIENTACAO;
        grupos = niveis.map(([k, r]) => ({ k, rotulo: r, cor: cores[k] }));
      }
    } else {
      itens = ((ind.fonte === 'pat' ? f.patents : f.events) || []).filter(x => x && anoDe(x.year) !== null).map(x => ({ ano: anoDe(x.year) }));
    }
    if (!cfg.divisao) itens.forEach(x => { x.g = '_'; });

    const atual = f.anoAtual || new Date().getFullYear();
    const comAno = itens.map(x => x.ano);
    if (!comAno.length) return { anos: [], series: [], rotulo: ind.rotulo, cfg };
    const de = cfg.de !== null ? cfg.de : Math.min(...comAno);
    const ate = cfg.ate !== null ? cfg.ate : Math.max(atual, ...comAno);
    const anos = [];
    for (let a = Math.min(de, ate); a <= Math.max(de, ate); a++) anos.push(a);

    const series = grupos.map(gr => {
      const valores = anos.map(a => {
        const doAno = itens.filter(x => x.ano === a && x.g === gr.k);
        if (ind.modo === 'contagem') return doAno.length;
        const vs = doAno.map(x => ind.valor(x.p, this)).filter(v => v !== null && v !== undefined && !isNaN(v));
        if (ind.modo === 'soma') return Math.round(100 * vs.reduce((s, v) => s + v, 0)) / 100;
        return vs.length ? Math.round(100 * vs.reduce((s, v) => s + v, 0) / vs.length) / 100 : null;
      });
      if (cfg.acumulado) { let t = 0; return { rotulo: gr.rotulo, cor: gr.cor, valores: valores.map(v => Math.round(100 * (t += (v || 0))) / 100) }; }
      return { rotulo: gr.rotulo, cor: gr.cor, valores };
    });
    // divisão sem nenhum item numa faixa: a faixa some da legenda
    const visiveis = cfg.divisao ? series.filter(s => s.valores.some(v => v)) : series;
    return { anos, series: visiveis, rotulo: ind.rotulo, cfg };
  },

  tituloDoGrafico: function (cfg) {
    const ind = this.INDICADORES_GRAFICO.find(i => i.k === cfg.indicador);
    if (!ind) return '';
    return ind.rotulo + (cfg.divisao ? ' por ' + this.DIVISOES_GRAFICO[cfg.divisao].toLowerCase() : '')
      + (cfg.acumulado ? ', acumulado' : '') + (cfg.de || cfg.ate ? ` (${cfg.de || '…'}–${cfg.ate || '…'})` : '');
  },

  graficoPersonalizadoHTML: function (fontes, cfg, indice) {
    const s = this.serieDoGrafico(fontes, cfg);
    if (!s) return '';
    const ind = this.INDICADORES_GRAFICO.find(i => i.k === s.cfg.indicador);
    const titulo = this.tituloDoGrafico(s.cfg);
    const remover = `<button type="button" class="lm-btn no-print lm-nao-exportar" data-grafico-remover="${indice}" title="Remover este gráfico" style="padding: 0 6px; line-height: 1.4;">×</button>`;
    const classe = ind.metrica ? 'lm-metrica-' + ind.metrica : (['qualis', 'sjr'].includes(s.cfg.divisao) ? 'lm-metrica-' + s.cfg.divisao : s.cfg.divisao === 'oa' ? 'lm-metrica-openalex' : '');
    if (!s.anos.length) return this.cartaoHTML({ titulo, direita: remover, classe, corpo: this._semDadosHTML('Sem dados para este indicador') });
    const casas = ind.modo === 'media' ? 2 : (ind.modo === 'soma' ? 1 : 0);
    const fmt = v => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas }));
    const totais = s.anos.map((_, i) => s.series.reduce((t, se) => t + (se.valores[i] || 0), 0));
    const span = s.anos.length;
    const passo = span > 25 ? 10 : span > 10 ? 5 : 1;
    const mostraAno = (a, i) => i === 0 || i === span - 1 || a % passo === 0;
    let corpo;
    if (s.cfg.tipo === 'linha') {
      const max = Math.max(1e-9, ...s.series.flatMap(se => se.valores.filter(v => v !== null)));
      const W = 600, H = 170, m = { e: 30, d: 8, t: 12, b: 20 };
      const x = i => m.e + (span === 1 ? (W - m.e - m.d) / 2 : i * (W - m.e - m.d) / (span - 1));
      const y = v => H - m.b - (v / max) * (H - m.t - m.b);
      const linhas = s.series.map(se => {
        const pts = se.valores.map((v, i) => v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
        const segs = []; let atual = [];
        pts.forEach(p => { if (p) atual.push(p); else if (atual.length) { segs.push(atual); atual = []; } });
        if (atual.length) segs.push(atual);
        return segs.map(sg => `<polyline fill="none" stroke="${se.cor}" stroke-width="2" points="${sg.join(' ')}"/>`).join('')
          + se.valores.map((v, i) => v === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="${se.cor}"><title>${this._esc(`${s.anos[i]} · ${se.rotulo}: ${fmt(v)}`)}</title></circle>`).join('');
      }).join('');
      const eixoX = s.anos.map((a, i) => mostraAno(a, i) ? `<text x="${x(i).toFixed(1)}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#666">${a}</text>` : '').join('');
      const eixoY = `<text x="${m.e - 4}" y="${m.t + 4}" font-size="10" text-anchor="end" fill="#666">${fmt(max)}</text><text x="${m.e - 4}" y="${H - m.b}" font-size="10" text-anchor="end" fill="#666">0</text>`
        + `<line x1="${m.e}" y1="${H - m.b}" x2="${W - m.d}" y2="${H - m.b}" stroke="${this.ESTILO.borda}"/>`;
      corpo = `<svg viewBox="0 0 ${W} ${H}" style="width: 100%; height: auto; display: block;" role="img" aria-label="${this._esc(titulo)}">${eixoY}${linhas}${eixoX}</svg>`;
    } else {
      const max = Math.max(1e-9, ...totais);
      corpo = this._areaDeBarrasHTML(s.anos.map((a, i) => {
        const pilha = s.series.map(se => (se.valores[i] || 0) > 0
          ? `<div style="height: ${(100 * se.valores[i] / max).toFixed(2)}%; background: ${se.cor}; border-top: 1px solid #fff;"></div>` : '').join('');
        const dica = `${a}: ` + s.series.filter(se => se.valores[i]).map(se => (s.series.length > 1 ? se.rotulo + ' ' : '') + fmt(se.valores[i])).join(', ');
        return `<div title="${this._esc(dica)}" style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 1; margin: 0 1px; height: 100%; min-width: 4px;">
          <div style="font-size: 0.68em; color: #666; margin-bottom: 2px; white-space: nowrap;">${totais[i] ? fmt(ind.modo === 'media' ? s.series[0].valores[i] : totais[i]) : ''}</div>
          <div style="width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; border-radius: 2px 2px 0 0; overflow: hidden;">${pilha}</div>
          <div style="font-size: 0.65em; color: #666; margin-top: 4px; height: 12px; white-space: nowrap;">${mostraAno(a, i) ? a : ''}</div>
        </div>`;
      }).join(''));
    }
    const legenda = s.series.length > 1 ? `<div style="display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 8px; font-size: 0.8em; color: ${this.ESTILO.suave};">`
      + s.series.map(se => `<span style="display: inline-flex; align-items: center; gap: 4px;"><span style="width: 10px; height: 10px; border-radius: 2px; background: ${se.cor};"></span>${this._esc(se.rotulo)}</span>`).join('') + '</div>' : '';
    const dados = [['Ano'].concat(s.series.map(se => se.rotulo))].concat(s.anos.map((a, i) => [a].concat(s.series.map(se => se.valores[i] === null ? '' : se.valores[i]))));
    return this.cartaoHTML({ titulo, direita: remover, classe, corpo: corpo + legenda, dados });
  },

  // Formulário "Criar gráfico" + os gráficos já criados. graficos: lista gravada.
  criadorDeGraficosHTML: function (fontes, graficos) {
    const lista = (Array.isArray(graficos) ? graficos : []).map(g => this.graficoValido(g)).filter(Boolean);
    const opt = (v, t) => `<option value="${this._esc(v)}">${this._esc(t)}</option>`;
    const E = this.ESTILO;
    const form = `<div class="lm-criar-grafico no-print lm-nao-exportar" style="display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; font-size: 0.85em; color: ${E.texto};">
      <label>Indicador <select data-g="indicador">${this.INDICADORES_GRAFICO.map(i => opt(i.k, i.rotulo)).join('')}</select></label>
      <label>Dividir por <select data-g="divisao"><option value="">— nada —</option></select></label>
      <label>Tipo <select data-g="tipo">${opt('barras', 'Barras')}${opt('linha', 'Linha')}</select></label>
      <label>De <input type="number" data-g="de" placeholder="início" style="width: 64px;"></label>
      <label>até <input type="number" data-g="ate" placeholder="hoje" style="width: 64px;"></label>
      <label style="cursor: pointer;"><input type="checkbox" data-g="acumulado"> Acumulado</label>
      <button type="button" class="lm-btn lm-btn-primario" data-g-criar>＋ Criar gráfico</button>
    </div>`;
    const cards = lista.map((g, i) => ({ html: this.graficoPersonalizadoHTML(fontes, g, i) }));
    return this.cartaoHTML({
      titulo: 'Seus gráficos', classe: 'lm-graficos-pessoais',
      dica: 'Escolha um indicador, como dividir e o tipo. Os gráficos criados ficam salvos e aparecem em todos os currículos e relatórios.',
      corpo: form + (cards.length ? `<div style="margin-top: 12px;">${this.gradeHTML(cards, 320)}</div>`
        : `<div style="color: ${E.suave}; font-size: 0.85em; margin-top: 8px;">Nenhum gráfico criado ainda.</div>`)
    });
  },

  // Liga o formulário dentro de `cont` (elemento que contém o criador). Ao criar
  // ou remover, grava em lattes_metrics_settings.graficos e redesenha o conteúdo.
  ligarCriadorDeGraficos: function (cont, fontes) {
    if (!cont || typeof cont.querySelector !== 'function') return;
    const desenhar = (graficos) => {
      cont.innerHTML = this.criadorDeGraficosHTML(fontes, graficos);
      const selInd = cont.querySelector('[data-g="indicador"]');
      const selDiv = cont.querySelector('[data-g="divisao"]');
      const selTipo = cont.querySelector('[data-g="tipo"]');
      const chkAc = cont.querySelector('[data-g="acumulado"]');
      const atualizarDivisoes = () => {
        const ind = this.INDICADORES_GRAFICO.find(i => i.k === selInd.value);
        selDiv.innerHTML = '<option value="">— nada —</option>' + (ind.divisoes || []).map(d => `<option value="${d}">${this.DIVISOES_GRAFICO[d]}</option>`).join('');
        selDiv.disabled = !(ind.divisoes || []).length;
        chkAc.disabled = ind.modo === 'media';
        if (chkAc.disabled) chkAc.checked = false;
      };
      // divisão empilha: só em barras
      selDiv.addEventListener('change', () => { if (selDiv.value) selTipo.value = 'barras'; });
      selTipo.addEventListener('change', () => { if (selTipo.value === 'linha') selDiv.value = ''; });
      selInd.addEventListener('change', atualizarDivisoes);
      atualizarDivisoes();
      cont.querySelector('[data-g-criar]').addEventListener('click', async () => {
        const g = this.graficoValido({
          indicador: selInd.value, divisao: selDiv.value, tipo: selTipo.value, acumulado: chkAc.checked,
          de: cont.querySelector('[data-g="de"]').value, ate: cont.querySelector('[data-g="ate"]').value
        });
        if (!g) return;
        const novo = graficos.concat([g]);
        await this.salvarOpcoes({ graficos: novo });
        desenhar(novo);
      });
      cont.querySelectorAll('[data-grafico-remover]').forEach(b => b.addEventListener('click', async () => {
        const i = parseInt(b.getAttribute('data-grafico-remover'), 10);
        const novo = graficos.filter((_, j) => j !== i);
        await this.salvarOpcoes({ graficos: novo });
        desenhar(novo);
      }));
    };
    this.lerOpcoes().then(s => desenhar((Array.isArray(s.graficos) ? s.graficos : []).map(g => this.graficoValido(g)).filter(Boolean)));
  },

  generateHistogramHTML: function(publications, highVal = 7.0, lowVal = 1.5) {
    highVal = parseFloat(highVal);
    lowVal = parseFloat(lowVal);
    const allJcrValues = publications
      .map(pub => {
        const val = this.valorJcr(pub);
        return val !== null && val !== undefined && val !== '' ? parseFloat(val) : 0;
      });

    const jcrZeroCount = allJcrValues.filter(v => v === 0).length;
    const jcrValues = allJcrValues.filter(v => v > 0);

    if (allJcrValues.length === 0) {
      return this.cartaoHTML({ titulo: 'Distribuição de JCR', corpo: this._semDadosHTML('Sem dados de JCR') });
    }

    let maxJcr = jcrValues.length > 0 ? Math.ceil(Math.max(...jcrValues)) : 0;
    const binSize = maxJcr > 20 ? Math.ceil(maxJcr / 20) : 1;
    const numBins = maxJcr > 0 ? Math.ceil(maxJcr / binSize) : 0;

    const bins = new Array(numBins).fill(0);
    jcrValues.forEach(val => {
      let binIndex = Math.floor(val / binSize);
      if (binIndex >= numBins) binIndex = numBins - 1;
      bins[binIndex]++;
    });

    const maxCount = Math.max(jcrZeroCount, ...bins);

    let mergedBins = [];
    let zeroStreak = [];

    function flushZeros() {
      if (zeroStreak.length > 1) {
        mergedBins.push({
          count: 0,
          rangeStart: zeroStreak[0].rangeStart,
          rangeEnd: zeroStreak[zeroStreak.length - 1].rangeEnd,
          isMerged: true
        });
      } else {
        zeroStreak.forEach(b => mergedBins.push(b));
      }
      zeroStreak = [];
    }

    bins.forEach((count, i) => {
      const b = { count, rangeStart: i * binSize, rangeEnd: (i + 1) * binSize, isMerged: false };
      if (count === 0) {
        zeroStreak.push(b);
      } else {
        flushZeros();
        mergedBins.push(b);
      }
    });
    flushZeros();

    let barsHTML = '';
    if (jcrZeroCount > 0) {
      const heightPercent = maxCount > 0 ? (jcrZeroCount / maxCount) * 100 : 0;
      barsHTML += `
        <div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 0 0 20px; margin: 0 4px; height: 100%;">
          <div style="font-size: 0.8em; color: #666; margin-bottom: 4px;" title="${jcrZeroCount} publicações">${jcrZeroCount > 0 ? jcrZeroCount : ''}</div>
          <div style="width: 100%; background-color: ${this.GRAPH_COLORS.noJcr}; height: ${heightPercent}%; min-height: 1px; border-radius: 2px 2px 0 0;" title="JCR 0: ${jcrZeroCount} publicações"></div>
          <div style="font-size: 0.7em; color: #666; margin-top: 4px; white-space: nowrap; text-align: center;">0</div>
        </div>
      `;
    }

    mergedBins.forEach((binObj) => {
      const { count, rangeStart, rangeEnd, isMerged } = binObj;
      const label = `${rangeStart}-${rangeEnd}`;

      const binValues = count === 0 ? [] : jcrValues.filter(val => {
        let binIndex = Math.floor(val / binSize);
        if (binIndex >= numBins) binIndex = numBins - 1;
        const binOriginalStart = binIndex * binSize;
        return binOriginalStart >= rangeStart && binOriginalStart < rangeEnd;
      });

      let subBounds = [rangeStart, rangeEnd];
      if (lowVal > rangeStart && lowVal < rangeEnd) subBounds.push(lowVal);
      if (highVal > rangeStart && highVal < rangeEnd) subBounds.push(highVal);
      subBounds = [...new Set(subBounds)].sort((a, b) => a - b);

      let subBarsHTML = '';

      if (subBounds.length === 2) {
        let colorMid = rangeStart + binSize / 2;
        let color = this.GRAPH_COLORS.lowJcr;
        if (colorMid >= highVal) color = this.GRAPH_COLORS.highJcr;
        else if (colorMid >= lowVal) color = this.GRAPH_COLORS.midJcr;

        const heightPercent = maxCount > 0 ? (count / maxCount) * 100 : 0;
        subBarsHTML = `<div style="flex: 1; background-color: ${color}; height: ${heightPercent}%; min-height: ${count > 0 ? 1 : 0}px; border-radius: 2px 2px 0 0;" title="JCR ${label}: ${count} publicações"></div>`;
      } else {
        for (let j = 0; j < subBounds.length - 1; j++) {
          const subStart = subBounds[j];
          const subEnd = subBounds[j + 1];

          let subCount = 0;
          binValues.forEach(v => {
            if (j === subBounds.length - 2) {
              if (v >= subStart) subCount++;
            } else {
              if (v >= subStart && v < subEnd) subCount++;
            }
          });

          const subHeightPercent = maxCount > 0 ? (subCount / maxCount) * 100 : 0;
          const subMid = subStart + (subEnd - subStart) / 2;
          let color = this.GRAPH_COLORS.lowJcr;
          if (subMid >= highVal) color = this.GRAPH_COLORS.highJcr;
          else if (subMid >= lowVal) color = this.GRAPH_COLORS.midJcr;

          subBarsHTML += `<div style="flex: 1; background-color: ${color}; height: ${subHeightPercent}%; min-height: ${subCount > 0 ? 1 : 0}px; border-radius: 2px 2px 0 0;" title="JCR ${subStart}-${subEnd} (parte do bin ${label}): ${subCount} publicações"></div>`;
        }
      }

      barsHTML += `
        <div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 1; margin: 0 2px; height: 100%;">
          <div style="font-size: 0.8em; color: #666; margin-bottom: 4px;" title="${count} publicações no total para ${label}">${count > 0 ? count : ''}</div>
          <div style="display: flex; flex-direction: row; align-items: flex-end; width: 100%; height: 100%;">
            ${subBarsHTML}
          </div>
          <div style="font-size: 0.7em; color: #666; margin-top: 4px; white-space: nowrap; text-align: center;">${label}</div>
        </div>
      `;
    });

    const dadosJcr = [['Faixa de JCR', 'Publicações']];
    if (jcrZeroCount > 0) dadosJcr.push(['0 (sem JCR)', jcrZeroCount]);
    mergedBins.forEach(b => dadosJcr.push([`${b.rangeStart}-${b.rangeEnd}`, b.count]));
    return this.cartaoHTML({ titulo: 'Distribuição de JCR', corpo: this._areaDeBarrasHTML(barsHTML), dados: dadosJcr });
  },

  generatePapersPerYearGraphHTML: function(publications, highVal = 7.0, lowVal = 1.5) {
    highVal = parseFloat(highVal);
    lowVal = parseFloat(lowVal);
    const papersByYear = {};
    let minYear = Infinity;
    let maxYear = new Date().getFullYear();

    publications.forEach(pub => {
      if (isNaN(pub.year)) return;
      if (pub.year < minYear) minYear = pub.year;
      if (pub.year > maxYear) maxYear = pub.year;

      if (!papersByYear[pub.year]) {
        papersByYear[pub.year] = { high: 0, mid: 0, low: 0, none: 0, total: 0 };
      }

      let category = 'none';
      const impactFactorStr = this.valorJcr(pub);
      
      category = this.faixaDeJcr(impactFactorStr, highVal, lowVal);
      papersByYear[pub.year][category]++;
      papersByYear[pub.year].total++;
    });

    if (minYear === Infinity) {
      return this.cartaoHTML({ titulo: 'Publicações por Ano', corpo: this._semDadosHTML('Sem dados de publicações') });
    }

    const years = [];
    for (let y = minYear; y <= maxYear; y++) {
      years.push(y);
    }

    const maxTotal = Math.max(...Object.values(papersByYear).map(d => d.total));

    const span = maxYear - minYear;
    let labelInterval = 1;
    if (span > 10) labelInterval = 5;
    if (span > 25) labelInterval = 10;

    let barsHTML = '';
    years.forEach(year => {
      const data = papersByYear[year] || { high: 0, mid: 0, low: 0, none: 0, total: 0 };

      const hH = maxTotal > 0 ? (data.high / maxTotal) * 100 : 0;
      const mH = maxTotal > 0 ? (data.mid / maxTotal) * 100 : 0;
      const lH = maxTotal > 0 ? (data.low / maxTotal) * 100 : 0;
      const nH = maxTotal > 0 ? (data.none / maxTotal) * 100 : 0;

      const showLabel = (year === minYear || year === maxYear || year % labelInterval === 0);

      barsHTML += `
        <div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 1; margin: 0 1px; height: 100%; min-width: 4px;">
          <div style="font-size: 0.7em; color: #666; margin-bottom: 2px;">${data.total > 0 ? data.total : ''}</div>
          <div style="width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; border-radius: 2px 2px 0 0; overflow: hidden; border: 1px solid rgba(0,0,0,0.05); border-bottom: none;" title="Ano ${year}: ${data.total} publicações (${data.high} alto, ${data.mid} médio, ${data.low} baixo, ${data.none} sem JCR)">
            <div style="height: ${hH}%; background-color: ${this.GRAPH_COLORS.highJcr}; width: 100%; ${hH > 0 && (mH > 0 || lH > 0 || nH > 0) ? 'border-bottom: 1px solid white;' : ''}"></div>
            <div style="height: ${mH}%; background-color: ${this.GRAPH_COLORS.midJcr}; width: 100%; ${mH > 0 && (lH > 0 || nH > 0) ? 'border-bottom: 1px solid white;' : ''}"></div>
            <div style="height: ${lH}%; background-color: ${this.GRAPH_COLORS.lowJcr}; width: 100%; ${lH > 0 && nH > 0 ? 'border-bottom: 1px solid white;' : ''}"></div>
            <div style="height: ${nH}%; background-color: ${this.GRAPH_COLORS.noJcr}; width: 100%;"></div>
            ${data.total === 0 ? '<div style="height: 1px; background-color: transparent; width: 100%;"></div>' : ''}
          </div>
          <div style="font-size: 0.65em; color: #666; margin-top: 4px; white-space: nowrap; height: 12px; line-height: 12px; text-align: center;">${showLabel ? year : ''}</div>
        </div>
      `;
    });

    const dadosAno = [['Ano', 'Total', `Alto (≥${highVal})`, `Médio (${lowVal}–${highVal})`, `Baixo (<${lowVal})`, 'Sem JCR']]
      .concat(years.map(y => { const d = papersByYear[y] || { high: 0, mid: 0, low: 0, none: 0, total: 0 }; return [y, d.total, d.high, d.mid, d.low, d.none]; }));
    return this.cartaoHTML({ titulo: 'Publicações por Ano', corpo: this._areaDeBarrasHTML(barsHTML), dados: dadosAno });
  },

  generateAuthorRankHistogramHTML: function(publications, highVal = 7.0, lowVal = 1.5, showLast = true, showGc = true) {
    highVal = parseFloat(highVal);
    lowVal = parseFloat(lowVal);

    const rankData = {};
    const lastData = { high: 0, mid: 0, low: 0, none: 0, total: 0 };
    const gcData = { high: 0, mid: 0, low: 0, none: 0, total: 0 };
    let maxRankFound = 1;

    publications.forEach(pub => {
      let category = 'none';
      const impactFactorStr = this.valorJcr(pub);
      
      category = this.faixaDeJcr(impactFactorStr, highVal, lowVal);

      if (pub.hasEtAl) {
        gcData[category]++;
        gcData.total++;
      } else {
        let rank = pub.authorRank;
        if (rank === undefined || rank === null || rank < 1) {
          rank = pub.isFirstAuthor ? 1 : 1;
        }
        if (rank > maxRankFound) maxRankFound = rank;

        if (!rankData[rank]) {
          rankData[rank] = { high: 0, mid: 0, low: 0, none: 0, total: 0 };
        }
        rankData[rank][category]++;
        rankData[rank].total++;

        let isLast = pub.isLastAuthor;
        if (isLast === undefined) {
          isLast = pub.authorCount > 1 && rank === pub.authorCount;
        }
        if (isLast) {
          lastData[category]++;
          lastData.total++;
        }
      }
    });

    if (publications.length === 0) {
      return this.cartaoHTML({ titulo: 'Distribuição por Rank de Autoria', corpo: this._semDadosHTML('Sem dados de publicações') });
    }

    const rankColumns = [];
    const limitRank = Math.max(5, Math.min(maxRankFound, 15));
    for (let r = 1; r <= limitRank; r++) {
      rankColumns.push({
        key: `rank_${r}`,
        label: `${r}º`,
        title: `${r}º Autor`,
        isSpecial: false,
        data: rankData[r] || { high: 0, mid: 0, low: 0, none: 0, total: 0 }
      });
    }

    const histogramMax = Math.max(0, ...rankColumns.map(c => c.data.total));
    const scaleMax = histogramMax > 0 ? histogramMax : Math.max(1, lastData.total, gcData.total);

    const columns = [...rankColumns];

    if (showLast !== false) {
      columns.push({
        key: 'last',
        label: 'Ult',
        title: 'Último Autor',
        isSpecial: true,
        data: lastData
      });
    }

    if (showGc !== false) {
      columns.push({
        key: 'gc',
        label: 'GC',
        title: 'Grandes Colaborações (et al.)',
        isSpecial: true,
        data: gcData
      });
    }

    // primeira coluna que nao pertence ao eixo de rank (Ult, ou GC se Ult sair)
    const primeiraForaDoEixo = columns.findIndex(c => c.isSpecial);

    let barsHTML = '';
    columns.forEach((col, idx) => {
      if (idx === primeiraForaDoEixo) barsHTML += this.SEPARADOR_FORA_DO_EIXO;
      const data = col.data;
      let hH = 0, mH = 0, lH = 0, nH = 0;

      if (col.isSpecial && data.total > scaleMax) {
        const colTotal = data.total > 0 ? data.total : 1;
        hH = (data.high / colTotal) * 100;
        mH = (data.mid / colTotal) * 100;
        lH = (data.low / colTotal) * 100;
        nH = (data.none / colTotal) * 100;
      } else {
        hH = scaleMax > 0 ? (data.high / scaleMax) * 100 : 0;
        mH = scaleMax > 0 ? (data.mid / scaleMax) * 100 : 0;
        lH = scaleMax > 0 ? (data.low / scaleMax) * 100 : 0;
        nH = scaleMax > 0 ? (data.none / scaleMax) * 100 : 0;
      }

      const isCapped = col.isSpecial && data.total > scaleMax;

      barsHTML += `
        <div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; flex: 1; margin: 0 2px; height: 100%; min-width: 15px;">
          <div style="font-size: 0.75em; color: ${isCapped ? '#d32f2f' : '#666'}; font-weight: ${isCapped ? 'bold' : 'normal'}; margin-bottom: 2px;" title="${data.total} publicações">${data.total > 0 ? data.total : ''}</div>
          <div style="width: 100%; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; border-radius: 2px 2px 0 0; overflow: hidden; border: 1px solid rgba(0,0,0,0.05); border-bottom: none;" title="${col.title}: ${data.total} publicações (${data.high} alto, ${data.mid} médio, ${data.low} baixo, ${data.none} sem JCR)">
            <div style="height: ${hH}%; background-color: ${this.GRAPH_COLORS.highJcr}; width: 100%; ${hH > 0 && (mH > 0 || lH > 0 || nH > 0) ? 'border-bottom: 1px solid white;' : ''}"></div>
            <div style="height: ${mH}%; background-color: ${this.GRAPH_COLORS.midJcr}; width: 100%; ${mH > 0 && (lH > 0 || nH > 0) ? 'border-bottom: 1px solid white;' : ''}"></div>
            <div style="height: ${lH}%; background-color: ${this.GRAPH_COLORS.lowJcr}; width: 100%; ${lH > 0 && nH > 0 ? 'border-bottom: 1px solid white;' : ''}"></div>
            <div style="height: ${nH}%; background-color: ${this.GRAPH_COLORS.noJcr}; width: 100%;"></div>
            ${data.total === 0 ? '<div style="height: 1px; background-color: transparent; width: 100%;"></div>' : ''}
          </div>
          <div style="font-size: 0.7em; color: #666; margin-top: 4px; white-space: nowrap; height: 14px; line-height: 14px; text-align: center;">${col.label}</div>
        </div>
      `;
    });

    const dadosRank = [['Posição', 'Total', 'Alto', 'Médio', 'Baixo', 'Sem JCR']]
      .concat(columns.map(c => [c.title, c.data.total, c.data.high, c.data.mid, c.data.low, c.data.none]));
    return this.cartaoHTML({ titulo: 'Distribuição por Rank de Autoria', corpo: this._areaDeBarrasHTML(barsHTML), dados: dadosRank });
  },

  // Classificacao de uma orientacao. Eram tres closures dentro do grafico de
  // orientacoes por ano; sao regras de dominio, entao viram metodos com teste.
  //
  // A ordem importa: "pos-doutorado" CONTEM "doutorado", por isso o primeiro teste
  // exclui explicitamente as quatro grafias de pos (com e sem hifen, com e sem
  // acento). Inverter os dois faria toda supervisao de pos-doutorado virar
  // doutorado, inflando a contagem que mais pesa na avaliacao.
  //
  // O teste de IC aceita a sigla solta ('ic'), o que e frouxo — qualquer categoria
  // com essas duas letras casaria. Nas oito categorias que o Lattes usa de fato
  // (conferidas nos curriculos de test_pages) nenhuma outra contem "ic", entao a
  // regra fica como esta; apertar isso e mudanca de comportamento, nao arrumacao.
  tipoDeOrientacao: function (item) {
    const cat = (item.category || '').toLowerCase();
    const ref = (item.reference || '').toLowerCase();

    if (cat.includes('doutorado') && !cat.includes('pos-doutorado') && !cat.includes('pós-doutorado') && !cat.includes('pos doutorado') && !cat.includes('pós doutorado')) {
      return 'doutorado';
    }
    if (cat.includes('pos-doutorado') || cat.includes('pós-doutorado') || cat.includes('pos doutorado') || cat.includes('pós doutorado') || ref.includes('pós-doutorado') || ref.includes('pos-doutorado')) {
      return 'posdoc';
    }
    if (cat.includes('mestrado')) {
      return 'mestrado';
    }
    if (cat.includes('iniciação científica') || cat.includes('iniciacao cientifica') || /\bic\b/.test(cat) || ref.includes('iniciação científica') || ref.includes('iniciacao cientifica')) {
      return 'ic';
    }
    return 'outras';
  },


  ehCoorientacao: function (item) {
    const cat = (item.category || '');
    const ref = (item.reference || '');
    return cat.includes('Coorientador') || cat.includes('Co-orientador') || ref.includes('Coorientador') || ref.includes('Co-orientador');
  },


  subtipoDeOutras: function (item) {
    const cat = (item.category || '').toLowerCase();
    const ref = (item.reference || '').toLowerCase();

    if (cat.includes('trabalho de conclusão') || cat.includes('graduação') || cat.includes('tcc') || ref.includes('graduação')) {
      return 'TCC / Graduação';
    }
    if (cat.includes('especialização') || cat.includes('especializacao') || cat.includes('aperfeiçoamento')) {
      return 'Especialização / Aperfeiçoamento';
    }
    if (cat.includes('outra natureza') || ref.includes('outra natureza')) {
      return 'Outra natureza';
    }
    let cleanCat = item.category ? item.category.replace(/\s*\(Coorientador\)/gi, '').trim() : 'Outras';
    return cleanCat || 'Outras';
  },


  // ------------------------------------------------------------------
  // Lista de orientacoes, para copiar para outros documentos
  // ------------------------------------------------------------------
  // O CV Lattes nao separa aluno, titulo e instituicao em campos: a captura devolve
  // a linha inteira em `reference`. As funcoes abaixo quebram essa linha nos campos
  // que a lista mostra. E processamento puro sobre texto que JA esta no registro, de
  // modo que CVs importados antes desta versao entram na lista sem reimportacao.
  //
  // Os quatro formatos que aparecem de fato (conferidos nos CVs de test_pages):
  //   Aluno. Titulo. 2023. Dissertacao (Mestrado em Fisica) - UFC, CAPES. Orientador: X.
  //   Aluno. Titulo. Inicio: 2025. Tese (Doutorado em Fisica) - UFC, CNPq. (Orientador).
  //   Aluno. Titulo. Inicio: 2026 - UFJF, FAPEMIG. (Orientador).   <- ano seguido de " - "
  //   Aluno. Inicio: 2024. UFC, FINEP.                             <- pos-doc, SEM titulo

  // Onde comeca a parte do ano. "Inicio:" manda, porque e inequivoco; sem ele vale o
  // ULTIMO ano da linha, o mesmo criterio da captura (lattes_parser._ultimoAno), para
  // que o ano da lista nunca discorde do ano das contagens.
  _ancoraDoAno: function (limpo) {
    const inicio = String(limpo || '').match(/(?:In[íi]cio)\s*:\s*((?:19|20)\d{2})/);
    if (inicio) return { indice: inicio.index, ano: parseInt(inicio[1], 10) };

    const re = /\b((?:19|20)\d{2})\b/g;
    let m, ultimo = null;
    while ((m = re.exec(String(limpo || ''))) !== null) ultimo = m;
    if (!ultimo) return { indice: -1, ano: NaN };
    return { indice: ultimo.index, ano: parseInt(ultimo[1], 10) };
  },

  // Separa "Aluno. Titulo" em dois. O ponto que fecha o nome nao serve de corte
  // sozinho: nomes trazem iniciais abreviadas ("Claudio de Oliveira A. Castro"), e
  // cortar no primeiro ponto devolveria "Claudio de Oliveira A" como aluno. So se
  // continua alem de um ponto quando o trecho termina em UMA letra — isto e, quando
  // aquele ponto e de abreviatura.
  _alunoETitulo: function (prefixo) {
    const texto = String(prefixo || '').trim().replace(/[.\s]+$/, '');
    if (!texto) return { aluno: '', titulo: '' };

    const partes = texto.split(/\.\s+/);
    let aluno = partes[0];
    let i = 1;
    while (i < partes.length && /(?:^|\s)[A-Za-zÀ-ÿ]$/.test(aluno)) {
      aluno += '. ' + partes[i];
      i++;
    }
    return { aluno: aluno.trim(), titulo: partes.slice(i).join('. ').trim() };
  },

  // Instituicao a partir do trecho que vem depois do ano. So e usada quando a captura
  // nao trouxe o campo — acontece na Iniciacao cientifica escrita "Inicio: 2026 - UFJF",
  // em que o ano nao e seguido de ponto e a regra da captura nao casa.
  // Depois do ano o texto tem sempre a mesma forma:
  //
  //     <ano>[. <natureza>[ (<area>)] ] - <INSTITUICAO>, <financiadora>. <orientador>.
  //
  // A instituicao e, portanto, o trecho ate a PRIMEIRA virgula, e dentro dele o que
  // vem depois do ultimo travessao com espacos. Parar na virgula e o que importa: a
  // financiadora vem depois dela e tambem traz travessao no nome ("...Cientifico e
  // Tecnologico - MA"), que sem esse corte roubaria a vaga da instituicao. A natureza
  // as vezes nao tem area entre parenteses ("Orientacao de outra natureza - UFC"),
  // entao o travessao e o unico separador em que se pode confiar.
  _instituicaoDaOrientacao: function (resto) {
    const texto = String(resto || '');
    const apos = texto.replace(/^[\s\S]*?(?:19|20)\d{2}/, '');
    if (apos === texto) return '';

    const ateVirgula = apos.split(',')[0];
    const partes = ateVirgula.split(/\s-\s/);
    // Sem financiadora nao ha virgula nenhuma, e o trecho segue direto para
    // "Orientador: Fulano." — o ponto final da instituicao e o corte.
    const bruto = partes.length > 1 ? partes[partes.length - 1] : partes[0].replace(/^[.\s-]+/, '');
    return (bruto.split('.')[0] || '').trim();
  },

  // ------------------------------------------------------------------
  // Lista de publicacoes
  // ------------------------------------------------------------------
  // Mesma ideia da lista de orientacoes: agrupar, montar a linha e o texto para copiar
  // ficam aqui; desenhar fica em db_tools. As duas listas devolvem blocos com o MESMO
  // formato ({ titulo, grupos: [{ titulo, itens }], total }), para que um desenhista so
  // sirva as duas e o estilo nao volte a divergir.
  //
  // As publicacoes nao tem segundo nivel, entao cada ano traz um grupo unico e sem nome.

  // A lista de autores de uma referencia costuma vir em CAIXA ALTA ("NONATO, A. ;
  // PASCHOAL, C.W.A."), as vezes misturada com nomes ja escritos direito ("Silva, R.X.").
  // Aqui a caixa e normalizada AUTOR A AUTOR, e nao no bloco inteiro: assim quem ja esta
  // certo fica intacto e so os que gritam sao corrigidos.
  //
  // O corte entre autores e titulo e o MESMO que a captura usa para contar autores
  // (lattes_parser: bruto.indexOf(doCvuri.titulo)). Nao e heuristica nova, e o titulo
  // esta gravado no registro — entao isto vale para os CVs que ja estao no banco, sem
  // reimportar nada.
  //
  // Sem titulo localizado, ou com a referencia comecando por ele — o caso da planilha de
  // producoes do efomento, que nem traz nomes de autores —, nada e tocado. So a parte
  // dos autores muda: nome de periodico em caixa alta fica como esta.
  _normalizarAutoresDaReferencia: function (referencia, titulo) {
    const ref = String(referencia || '');
    const alvo = String(titulo || '').trim();
    if (!alvo) return ref;

    const i = ref.indexOf(alvo);
    if (i <= 0) return ref;

    return ref.slice(0, i).split(';').map(a => this._normalizarAutor(a)).join(';') + ref.slice(i);
  },

  // A referencia como o Lattes a escreve, sem o que o proprio relatorio ja mostra em
  // separado: o numero da lista original, o fator de impacto e as citacoes.
  _referenciaLimpa: function (pub) {
    if (!pub) return '';
    const bruta = pub.reference
      || [pub.paperTitle || pub.title, pub.journalName, pub.year].filter(Boolean).join('. ')
      || 'Referência indisponível';
    const limpa = String(bruta)
      .replace(/^\s*\d+\.\s*/, '')
      .replace(/\s*Fator de Impacto:\s*[\d.]+\s*(?:\(.*?\))?/g, '')
      .replace(/\s*Não classificado\s*(?:\(.*?\))?/g, '')
      .replace(/\s*Citações:\s*\d+(?:\|\d+)?/g, '')
      .trim();
    return this._normalizarAutoresDaReferencia(limpa, pub.paperTitle || pub.title);
  },

  // Periodo dos seletores "Periodo (anos)" do relatorio — todos seguem esta regra.
  // N = N anos completos mais o ano em curso, a definicao usada pelos editais: entram
  // os itens com ano >= anoAtual - N. Zero e o ano corrente sozinho. Nao ha teto: um
  // artigo ja datado do ano que vem entra sem ajuste. "Toda a carreira" e null (ou
  // vazio): sem corte, e e o checkbox ao lado do campo que manda null.
  inicioDoPeriodo: function (anos, anoAtual) {
    if (anos === null || anos === undefined || anos === '') return null;
    const n = parseInt(anos, 10);
    if (isNaN(n)) return null;
    const atual = parseInt(anoAtual, 10) || new Date().getFullYear();
    return atual - Math.max(0, n);
  },

  // O periodo por extenso, para tooltip: "2021 em diante (5 anos completos + o atual)".
  descricaoPeriodo: function (anos, anoAtual) {
    const inicio = this.inicioDoPeriodo(anos, anoAtual);
    if (inicio === null) return 'Toda a carreira';
    const atual = parseInt(anoAtual, 10) || new Date().getFullYear();
    const n = atual - inicio;
    const conta = n === 0 ? 'só o ano atual' : `${n} ${n === 1 ? 'ano completo' : 'anos completos'} + o atual`;
    return `${inicio} em diante (${conta})`;
  },

  // Publicacoes do periodo, por ano decrescente e, dentro do ano, do maior JCR para o
  // menor.
  //
  // `ordem` = 'jcr' ou 'citacoes' troca os blocos por ano por um bloco unico, do maior
  // para o menor (citacoes: o maior entre WoS e Scopus, que contam quase os mesmos
  // artigos — somar dobraria). Empates caem no ano mais recente. Qualquer outro valor
  // e a ordem por ano.
  //
  // `anosCorte` segue inicioDoPeriodo: zero e o ano corrente sozinho, null e a
  // carreira toda.
  publicacoesAgrupadas: function (publicacoes, anosCorte, anoAtual, ordem) {
    const lista = Array.isArray(publicacoes) ? publicacoes : [];
    const anoInicial = this.inicioDoPeriodo(anosCorte, anoAtual);

    const noPeriodo = lista.filter(p => {
      if (!p) return false;
      const y = parseInt(p.year, 10);
      if (isNaN(y)) return false;
      return anoInicial === null || y >= anoInicial;
    });

    noPeriodo.sort((a, b) => {
      const yA = parseInt(a.year, 10) || 0;
      const yB = parseInt(b.year, 10) || 0;
      if (yB !== yA) return yB - yA;
      return (parseFloat(b.jif) || 0) - (parseFloat(a.jif) || 0);
    });

    if (ordem === 'jcr' || ordem === 'citacoes') {
      const jcr = p => parseFloat(p.jif) || 0;
      const cit = p => Math.max(parseInt(p.wosCitations, 10) || 0, parseInt(p.scopusCitations, 10) || 0);
      const [principal, secundario] = ordem === 'jcr' ? [jcr, cit] : [cit, jcr];
      // sort estavel: o desempate final e a ordem por ano que ja saiu acima
      noPeriodo.sort((a, b) => (principal(b) - principal(a)) || (secundario(b) - secundario(a)));
      if (noPeriodo.length === 0) return [];
      return [{
        titulo: ordem === 'jcr' ? 'Por JCR (maior primeiro)' : 'Por citações (mais citadas primeiro)',
        grupos: [{ titulo: '', itens: noPeriodo }],
        total: noPeriodo.length
      }];
    }

    const porAno = new Map();
    noPeriodo.forEach(p => {
      const ano = String(p.year || 'Desconhecido');
      if (!porAno.has(ano)) porAno.set(ano, []);
      porAno.get(ano).push(p);
    });

    // A ordem ja saiu do sort acima; percorrer o Map preserva a ordem de insercao.
    return Array.from(porAno.entries()).map(([ano, itens]) => ({
      titulo: ano,
      grupos: [{ titulo: '', itens: itens }],
      total: itens.length
    }));
  },

  // As metricas do periodico que o painel do CV mostra ao lado de cada artigo
  // (content.js, injectJournalAnnotation), alem do JCR: Qualis, SJR com quartil,
  // CiteScore importado, impacto OpenAlex com quartil, DOAJ e discente/egresso
  // coautor. Uma lista de selos { chave, texto, cor, dica }, para a lista de
  // publicacoes do relatorio desenhar e a copia em texto escrever as mesmas coisas.
  // `metricas` ({ qualis, sjr, openalex }, ver metricasEfetivas) tira as que o
  // usuario desligou no ⚙. Nada e estimado: sem valor na fonte, sem selo.
  metricasDoArtigo: function (pub, metricas) {
    if (!pub) return [];
    const m = this.metricasEfetivas(metricas);
    const bio = (typeof window !== 'undefined' && window.LMBibliometrics) || null;
    const fmt = (v, casas) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas });
    const vazio = v => v === null || v === undefined || v === '' || isNaN(Number(v)) || Number(v) === 0;
    const selos = [];

    const q = String(pub.qualis || '').toUpperCase().trim();
    if (m.qualis && q && q !== 'NC') {
      const origem = pub.qualisFonte === 'cnpq' ? 'informado pelo CNPq'
        : pub.qualisFonte === 'importado' ? 'da planilha importada' : 'CAPES, quadriênio 2021-2024';
      selos.push({ chave: 'qualis', texto: 'Qualis ' + q, cor: bio ? bio.qualisCor(q) : '#006655',
        dica: `Qualis Periódicos ${q} (${origem})` });
    }
    if (m.sjr && !vazio(pub.sjr)) {
      const quart = String(pub.quartilSjr || '').toUpperCase();
      const dicaQ = !quart ? '' : pub.quartilSjrOficial
        ? `; quartil oficial ${quart} (planilha importada)`
        : `; ${quart} por grande área ASJC${pub.subarea ? ' (' + pub.subarea + ')' : ''}${pub.sjrPct != null ? ', percentil ' + pub.sjrPct : ''}`;
      selos.push({ chave: 'sjr', texto: `SJR ${fmt(pub.sjr, 3)}${quart ? ' · ' + quart : ''}`,
        cor: bio && quart ? bio.quartilCor(quart) : '#546e7a', dica: `SCImago Journal Rank ${fmt(pub.sjr, 3)}${dicaQ}` });
    }
    if (m.sjr && !vazio(pub.citeScore)) {
      selos.push({ chave: 'sjr', texto: `CiteScore ${fmt(pub.citeScore, 1)}`, cor: '#607d8b',
        dica: `Scopus CiteScore ${pub.citeScore} (planilha importada)` });
    }
    if (m.openalex && !vazio(pub.oaImpacto)) {
      const quart = String(pub.oaQuartil || '').toUpperCase();
      selos.push({ chave: 'openalex', texto: `OpenAlex ${fmt(pub.oaImpacto, 2)}${quart ? ' · ' + quart : ''}`,
        cor: bio && quart ? bio.quartilCor(quart) : '#546e7a',
        dica: `OpenAlex: média de ${fmt(pub.oaImpacto, 2)} citações por trabalho em 2 anos`
          + (pub.oaPct != null ? `; percentil ${pub.oaPct} em ${pub.oaCampo || 'seu campo'}${quart ? ' (' + quart + ')' : ''}` : '')
          + '. Métrica aberta, comparável ao fator de impacto.' });
    }
    if (m.openalex && pub.doaj) {
      selos.push({ chave: 'openalex', texto: 'DOAJ', cor: '#AA3377', dica: 'Periódico de acesso aberto indexado no DOAJ' });
    }
    if (Array.isArray(pub.discentes) && pub.discentes.length) {
      const temDiscente = pub.discentes.some(d => d.vinculo === 'discente');
      selos.push({ chave: 'discente', texto: temDiscente ? 'Discente' : 'Egresso', cor: '#EE3377',
        dica: 'Coautor(es) orientado(s) pelo pesquisador: ' + pub.discentes.map(d =>
          `${d.nome} (${(this.NIVEIS_DISCENTE && this.NIVEIS_DISCENTE[d.nivel]) || d.nivel}, ${d.vinculo})`).join('; ') });
    }
    return selos;
  },

  // Uma publicacao em uma linha de texto. `opcoes` espelha as caixas de selecao da tela
  // ({ jcr, periodico, doi, citacoes } e as metricas ligadas no ⚙), para que o que se
  // copia seja o que se ve.
  publicacaoEmLinha: function (pub, opcoes) {
    if (!pub) return '';
    const o = opcoes || {};
    const extras = [];

    const jif = parseFloat(pub.jif) || 0;
    if (o.jcr !== false && jif > 0) extras.push('JCR: ' + jif.toFixed(3));

    if (o.periodico !== false) {
      this.metricasDoArtigo(pub, o.metricas).forEach(s => extras.push(s.texto));
    }

    if (o.citacoes !== false && ((pub.wosCitations || 0) > 0 || (pub.scopusCitations || 0) > 0)) {
      const partes = [];
      if (pub.wosCitations > 0) partes.push('WoS: ' + pub.wosCitations);
      if (pub.scopusCitations > 0) partes.push('Scopus: ' + pub.scopusCitations);
      extras.push('Citações: ' + partes.join(' / '));
    }

    if (o.doi !== false && pub.doi) extras.push('DOI: ' + pub.doi);

    const ref = this._referenciaLimpa(pub);
    return extras.length > 0 ? ref + ' | ' + extras.join(' | ') : ref;
  },

  // Texto puro para colar num documento. Sem numeracao por padrao, pelo mesmo motivo da
  // lista de orientacoes: numero colado vira texto fixo e qualquer edicao obriga a
  // renumerar tudo a mao. `opcoes.numerar` liga a numeracao continua.
  // `opcoes.reiniciar` recomeca a contagem a cada conjunto (o grupo mais interno), como
  // na tela.
  publicacoesEmTexto: function (blocos, opcoes) {
    const o = opcoes || {};
    const numerar = !!o.numerar;
    const linhas = [];
    let n = 0;
    (Array.isArray(blocos) ? blocos : []).forEach(bloco => {
      if (linhas.length > 0) linhas.push('');
      linhas.push(bloco.titulo);
      bloco.grupos.forEach(grupo => {
        if (o.reiniciar) n = 0;
        if (grupo.titulo) linhas.push('  ' + grupo.titulo);
        grupo.itens.forEach(pub => {
          n++;
          linhas.push('    ' + (numerar ? n + '. ' : '') + this.publicacaoEmLinha(pub, o));
        });
      });
    });
    return linhas.join('\n');
  },


  // Boa parte dos nomes e titulos e digitada no Lattes em CAIXA ALTA. Numa lista para
  // colar num documento isso grita; aqui a caixa e normalizada.
  //
  // So mexe no texto que esta TODO em maiuscula — 85% das letras, com pelo menos
  // quatro. Assim um titulo escrito normalmente nunca e tocado, e ainda pega os que
  // trazem formula quimica no meio ("...PEROVSKITA CsPbBr 3 VIA LARP...").
  _emCaixaAlta: function (texto) {
    const letras = String(texto || '').match(/\p{L}/gu);
    if (!letras || letras.length < 4) return false;
    const maiusculas = String(texto).match(/\p{Lu}/gu);
    return !!maiusculas && (maiusculas.length / letras.length) >= 0.85;
  },

  // Palavras que ficam em minuscula no meio de um nome ou titulo. Boa parte das teses
  // tem titulo em ingles, entao as duas listas convivem aqui.
  _CONECTIVOS: ['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas',
                'a', 'o', 'as', 'os', 'ao', 'aos', 'com', 'para', 'por', 'sob', 'sobre',
                'di', 'del', 'la', 'van', 'von', 'y',
                'the', 'and', 'of', 'in', 'on', 'for', 'with', 'at', 'to', 'from',
                'by', 'an', 'or', 'as', 'into', 'under', 'over'],

  // Caixa de titulo, e nao de frase: "Espectroscopia Raman" continua com o R maiusculo.
  // Em caixa de frase o sobrenome viraria "raman", que para um leitor da area e erro
  // visivel; ja um conectivo em maiuscula so parece estranho, e esses sao rebaixados.
  //
  // Palavra que JA tem minuscula fica como esta — e onde moram as formulas quimicas
  // ("CsPbBr", "Rb2InCl5"). Palavra com digito idem.
  // Uma palavra em caixa de titulo. Palavra que JA tem minuscula, ou que tem digito,
  // passa intacta — e onde moram as formulas quimicas ("CsPbBr", "Rb2InCl5") e os nomes
  // que ja estao escritos direito.
  _palavraNormalizada: function (palavra, ehPrimeira) {
    if (/\p{Ll}/u.test(palavra) || /\d/.test(palavra)) return palavra;

    return palavra.replace(/\p{L}[\p{L}’']*/gu, (bloco, pos) => {
      // Letra solta seguida de ponto e INICIAL, nao palavra: "NONATO, A." tem de virar
      // "Nonato, A." e nao "Nonato, a." — o "a" esta na lista de conectivos.
      if (bloco.length === 1 && palavra.charAt(pos + 1) === '.') return bloco.toUpperCase();

      const minuscula = bloco.toLowerCase();
      if (!(ehPrimeira && pos === 0) && this._CONECTIVOS.indexOf(minuscula) !== -1) return minuscula;
      return minuscula.charAt(0).toUpperCase() + minuscula.slice(1);
    });
  },

  _normalizarCaixa: function (texto) {
    const original = String(texto || '');
    if (!this._emCaixaAlta(original)) return original;

    let primeira = true;
    return original.replace(/[^\s]+/g, (palavra) => {
      const convertida = this._palavraNormalizada(palavra, primeira);
      primeira = false;
      return convertida;
    });
  },

  // Um autor da referencia. O SOBRENOME — o que vem antes da primeira virgula — e
  // normalizado sempre que estiver em caixa alta, palavra a palavra, sem depender de o
  // autor inteiro estar gritando. O Lattes escreve muito "FREITAS, Gabrielle Cavalcante",
  // "PERAZZO, P. K. de" e "de la PRESA, P. M": ali o nome ja esta certo e so o sobrenome
  // grita, de modo que o teste de caixa alta do autor inteiro nunca dispararia.
  //
  // Do outro lado da virgula valem as regras de sempre — so mexe se aquele trecho estiver
  // todo em maiuscula —, para nao reescrever prenome que ja veio certo.
  _normalizarAutor: function (autor) {
    const texto = String(autor || '');
    const i = texto.indexOf(',');
    if (i < 0) return this._normalizarCaixa(texto);

    let primeira = true;
    const sobrenome = texto.slice(0, i).replace(/[^\s]+/g, (palavra) => {
      const convertida = this._palavraNormalizada(palavra, primeira);
      primeira = false;
      return convertida;
    });
    return sobrenome + this._normalizarCaixa(texto.slice(i));
  },

  // Quem orientou. O nome sai do dono do CV de onde a linha veio — quem monta a lista
  // marca isso em `_orientador`, e so ele serve para as orientacoes em andamento, cujo
  // texto diz apenas "(Orientador)." sem nome. Quando falta, sobra o fim da propria
  // linha, que nas concluidas traz "Orientador: Fulano." ou "Coorientador: Fulano.".
  _orientadorDoItem: function (item) {
    if (!item) return [];
    const coorientador = this.ehCoorientacao(item);
    const marcado = item && item._orientador ? String(item._orientador).trim() : '';
    if (marcado) return [{ nome: this._normalizarCaixa(marcado), coorientador: coorientador }];

    const noTexto = String((item && item.reference) || '').match(/\bCo-?orientador(?:a)?:\s*([^.]+)/i)
                 || String((item && item.reference) || '').match(/\bOrientador(?:a)?:\s*([^.]+)/i);
    if (!noTexto) return [];
    return [{ nome: this._normalizarCaixa(noTexto[1].trim()), coorientador: coorientador }];
  },

  // Junta orientadores sem repetir a mesma pessoa. Quem aparece como orientador tem
  // precedencia sobre a mesma pessoa marcada como coorientador.
  _juntarOrientadores: function (atuais, novos) {
    (novos || []).forEach(novo => {
      if (!novo || !novo.nome) return;
      const chave = novo.nome.toLowerCase();
      const existente = atuais.find(x => x.nome.toLowerCase() === chave);
      if (!existente) { atuais.push(novo); return; }
      if (existente.coorientador && !novo.coorientador) existente.coorientador = false;
    });
    return atuais;
  },

  // "Orientador: A" / "Coorientador: B", na forma que vai no fim da linha.
  textoDeOrientadores: function (orientadores) {
    const lista = Array.isArray(orientadores) ? orientadores : [];
    const orient = lista.filter(x => x && !x.coorientador).map(x => x.nome);
    const coor = lista.filter(x => x && x.coorientador).map(x => x.nome);
    const partes = [];
    if (orient.length > 0) partes.push((orient.length > 1 ? 'Orientadores: ' : 'Orientador: ') + orient.join(', '));
    if (coor.length > 0) partes.push((coor.length > 1 ? 'Coorientadores: ' : 'Coorientador: ') + coor.join(', '));
    return partes.join('; ');
  },

  // Os campos de uma orientacao, na ordem em que a lista os mostra.
  //
  // Campo que a captura ja tenha separado vence a leitura do texto. A planilha de
  // producoes do efomento vem em colunas e traz student/title/institution prontos;
  // so o CV Lattes obriga a quebrar a linha.
  camposDaOrientacao: function (item) {
    const limpo = String((item && item.reference) || '').replace(/\s+/g, ' ').trim();
    const ancora = this._ancoraDoAno(limpo);
    const prefixo = ancora.indice >= 0 ? limpo.slice(0, ancora.indice) : limpo;
    const resto = ancora.indice >= 0 ? limpo.slice(ancora.indice) : '';

    const nome = this._alunoETitulo(prefixo);
    if (item && item.student) nome.aluno = String(item.student).trim();
    if (item && item.title) nome.titulo = String(item.title).trim();
    else if (item && item.student) nome.titulo = '';

    let ano = parseInt(item && item.year, 10);
    if (isNaN(ano)) ano = ancora.ano;

    const capturada = (item && item.institution) ? String(item.institution).trim() : '';
    const instituicao = capturada || this._instituicaoDaOrientacao(resto);

    // "(Coorientador)" sai da categoria: quem coorientou agora aparece por nome no fim
    // da linha, e manter a marca aqui partiria o mesmo trabalho em duas categorias.
    const categoria = String((item && item.category) || '')
      .replace(/\s*\(Co-?orientador(?:a)?\)/gi, '').trim() || 'Outras';
    const emAndamento = !!(item && item.status === 'Em andamento');

    return {
      aluno: this._normalizarCaixa(nome.aluno),
      titulo: this._normalizarCaixa(nome.titulo),
      instituicao: instituicao,
      ano: ano,
      tipo: categoria,
      emAndamento: emAndamento,
      orientadores: this._orientadorDoItem(item)
    };
  },

  // Ordem das categorias: da mais graduada para a menos.
  _ordemDeOrientacao: function (item) {
    const ordem = { posdoc: 0, doutorado: 1, mestrado: 2, outras: 3, ic: 4 };
    const t = this.tipoDeOrientacao(item);
    return ordem[t] !== undefined ? ordem[t] : 5;
  },

  // Titulo da secao das orientacoes que ainda nao terminaram. Elas NAO entram pelo ano
  // de inicio: uma tese que comecou em 2023 e continua em curso nao e producao de 2023,
  // e listada entre as de 2023 daria a entender que foi concluida ali. Vao todas para
  // uma secao propria, antes do primeiro ano.
  EM_ANDAMENTO: 'Em andamento',

  // Agrupa as orientacoes em dois niveis, para uma lista numerada.
  //
  //   ordem 'ano'       -> nivel 1 = Em andamento / ano (decrescente), nivel 2 = categoria
  //   ordem 'categoria' -> nivel 1 = categoria, nivel 2 = Em andamento / ano
  //
  // `anosCorte` segue a mesma regra da lista de publicacoes: conta para tras a partir do
  // ano atual, e zero e o ano corrente sozinho, nao "tudo". O corte so vale para as
  // CONCLUIDAS; as em andamento aparecem sempre, porque sao o que esta acontecendo agora
  // — filtra-las pelo ano de inicio esconderia justamente os doutorados longos.
  //
  // Num relatorio de equipe o mesmo aluno aparece no CV do orientador e no do
  // coorientador. Mesmo aluno, mesmo ano e mesmo titulo e o mesmo trabalho, entao
  // entra uma vez so; sem titulo (o caso do pos-doutorado) o desempate e a categoria.
  orientacoesAgrupadas: function (itens, anosCorte, anoAtual, ordem) {
    const lista = Array.isArray(itens)
      ? itens
      : (itens && Array.isArray(itens.raw) ? itens.raw : []);

    const porCategoria = String(ordem || 'ano').toLowerCase() === 'categoria';
    const anoInicial = this.inicioDoPeriodo(anosCorte, anoAtual);

    const vistos = new Map();
    const pares = [];

    lista.forEach(item => {
      if (!item) return;
      const campos = this.camposDaOrientacao(item);
      if (!campos.emAndamento) {
        if (!campos.ano || isNaN(campos.ano)) return;
        if (anoInicial !== null && campos.ano < anoInicial) return;
      }

      const assinatura = [
        campos.emAndamento ? 'curso' : 'fim',
        campos.aluno.toLowerCase(),
        campos.ano,
        campos.titulo ? campos.titulo.toLowerCase() : campos.tipo.toLowerCase()
      ].join('|');

      // Repetido nao e descartado: e a MESMA orientacao vista do CV de outra pessoa da
      // equipe, e e dali que sai o coorientador. O registro fica um so e ganha mais um
      // nome no fim da linha.
      const jaVisto = vistos.get(assinatura);
      if (jaVisto) {
        this._juntarOrientadores(jaVisto.campos.orientadores, campos.orientadores);
        return;
      }

      const par = { campos: campos, item: item };
      vistos.set(assinatura, par);
      pares.push(par);
    });

    // Chave "temporal": a secao Em andamento vem antes de qualquer ano.
    const chaveTempo = (p) => p.campos.emAndamento ? this.EM_ANDAMENTO : String(p.campos.ano);
    const ordemTempo = (a, b) => {
      if (a === this.EM_ANDAMENTO) return b === this.EM_ANDAMENTO ? 0 : -1;
      if (b === this.EM_ANDAMENTO) return 1;
      return parseInt(b, 10) - parseInt(a, 10);
    };

    const chaveCategoria = (p) => p.campos.tipo;
    const ordemCategoria = (a, b, pa, pb) =>
      (this._ordemDeOrientacao(pa.item) - this._ordemDeOrientacao(pb.item)) || a.localeCompare(b, 'pt-BR');

    const chave1 = porCategoria ? chaveCategoria : chaveTempo;
    const chave2 = porCategoria ? chaveTempo : chaveCategoria;

    const agrupar = (lista_, chave) => {
      const m = new Map();
      lista_.forEach(p => {
        const k = chave(p);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(p);
      });
      return m;
    };

    const ordenarChaves = (mapa, porCat) => {
      const chaves = Array.from(mapa.keys());
      if (!porCat) return chaves.sort(ordemTempo);
      return chaves.sort((a, b) => ordemCategoria(a, b, mapa.get(a)[0], mapa.get(b)[0]));
    };

    const nivel1 = agrupar(pares, chave1);
    return ordenarChaves(nivel1, porCategoria).map(titulo1 => {
      const nivel2 = agrupar(nivel1.get(titulo1), chave2);
      const grupos = ordenarChaves(nivel2, !porCategoria).map(titulo2 => ({
        titulo: titulo2,
        itens: nivel2.get(titulo2)
          .map(p => p.campos)
          .sort((x, y) => x.aluno.localeCompare(y.aluno, 'pt-BR'))
      }));
      return { titulo: titulo1, grupos: grupos, total: nivel1.get(titulo1).length };
    });
  },

  // Uma orientacao em uma linha, na ordem de campos que o relatorio pede:
  // aluno, titulo, instituicao, ano, tipo. Campo vazio some, em vez de deixar
  // ". ." no meio da frase.
  //
  // Para quem esta em andamento o ano e o de INICIO, e a linha diz isso: sem a
  // palavra, "2023" no fim seria lido como ano de conclusao.
  orientacaoEmLinha: function (o) {
    if (!o) return '';
    const ano = (o.ano && !isNaN(o.ano)) ? (o.emAndamento ? 'início ' + o.ano : String(o.ano)) : '';
    return [o.aluno, o.titulo, o.instituicao, ano, o.tipo, this.textoDeOrientadores(o.orientadores)]
      .filter(Boolean).join('. ');
  },

  // A mesma lista em texto puro, com os titulos das secoes — o que o botao Copiar poe
  // na area de transferencia. E o formato de colar num documento; nao e tabela, de
  // proposito.
  //
  // SEM numeracao por padrao. O numero que a tela mostra e so para leitura: colado num
  // documento ele vira texto fixo, e qualquer linha inserida ou removida depois obriga
  // a renumerar tudo a mao. A numeracao do editor de texto faz isso sozinha.
  //
  // `opcoes.numerar` liga a numeracao continua, para quando quisermos oferecer as duas
  // formas de copiar; hoje nenhum caminho passa essa opcao.
  orientacoesEmTexto: function (blocos, opcoes) {
    const numerar = !!(opcoes && opcoes.numerar);
    const reiniciar = !!(opcoes && opcoes.reiniciar);
    const linhas = [];
    let n = 0;
    (Array.isArray(blocos) ? blocos : []).forEach(bloco => {
      if (linhas.length > 0) linhas.push('');
      linhas.push(bloco.titulo);
      bloco.grupos.forEach(grupo => {
        if (reiniciar) n = 0;
        linhas.push('  ' + grupo.titulo);
        grupo.itens.forEach(o => {
          n++;
          linhas.push('    ' + (numerar ? n + '. ' : '') + this.orientacaoEmLinha(o));
        });
      });
    });
    return linhas.join('\n');
  },

  // Orientações CONCLUÍDAS por ano, empilhadas por nível. Antes o gráfico juntava
  // ao eixo de anos três colunas soltas — EA (pós-graduação em andamento), IC e
  // "Out." (estas somando concluídas e em andamento de todos os anos) —, que não
  // eram comparáveis com as barras anuais nem entre si. Agora cada orientação
  // concluída entra no seu ano, no nível dela (IC e TCC/especialização inclusive),
  // e as em andamento ficam só na tabela de Orientações, que já as conta por tipo.
  // Ordem da pilha, DE BAIXO PARA CIMA, e da legenda (da esquerda para a direita):
  // a formação de pós-graduação fica na base, onde a altura se lê melhor.
  NIVEIS_ORIENTACAO_GRAFICO: [
    ['doutorado', 'Doutorado'], ['mestrado', 'Mestrado'], ['posdoc', 'Pós-doutorado'],
    ['ic', 'Iniciação científica'], ['outras', 'Outras (TCC, especialização…)']
  ],
  // Cores categóricas bem distintas entre si (paleta de Paul Tol, segura para
  // daltonismo) e diferentes das faixas de JCR, para "Doutorado" não ser lido como
  // "JCR alto". Não mudam com as cores do ⚙.
  CORES_ORIENTACAO: { doutorado: '#332288', mestrado: '#44AA99', posdoc: '#AA4499', ic: '#DDCC77', outras: '#BBBBBB' },
  CORES_TEXTO_ORIENTACAO: { doutorado: '#fff', mestrado: '#fff', posdoc: '#fff', ic: '#333', outras: '#333' },
  RECORTES_ORIENTACAO: [
    { k: 'todas', rotulo: 'Todos os níveis', niveis: ['doutorado', 'mestrado', 'posdoc', 'ic', 'outras'] },
    { k: 'pos', rotulo: 'Só pós-graduação (doutorado, mestrado, pós-doc)', niveis: ['doutorado', 'mestrado', 'posdoc'] },
    { k: 'grad', rotulo: 'Só graduação e outras (IC, TCC, especialização)', niveis: ['ic', 'outras'] }
  ],

  orientacoesConcluidasPorAno: function(supervisionsInput, anoAtual) {
    const rawItems = Array.isArray(supervisionsInput) ? supervisionsInput
      : (supervisionsInput && Array.isArray(supervisionsInput.raw) ? supervisionsInput.raw : []);
    const limite = (anoAtual || new Date().getFullYear()) + 1;
    const porAno = {};
    let emAndamento = 0;
    rawItems.forEach(item => {
      const tipo = this.tipoDeOrientacao(item);
      if (!tipo) return;
      if (item.status === 'Em andamento' || (item.status !== 'Concluída' && isNaN(item.year))) { emAndamento++; return; }
      let ano = parseInt(item.year, 10);
      if (isNaN(ano) && item.reference) {
        const anos = String(item.reference).match(/\b(?:19|20)\d{2}\b/g);
        if (anos && anos.length) ano = parseInt(anos[anos.length - 1], 10);
      }
      if (isNaN(ano) || ano < 1900 || ano > limite) return;
      if (!porAno[ano]) porAno[ano] = { posdoc: 0, doutorado: 0, mestrado: 0, ic: 0, outras: 0, total: 0, coor: 0 };
      porAno[ano][tipo]++;
      porAno[ano].total++;
      if (this.ehCoorientacao(item)) porAno[ano].coor++;
    });
    return { porAno, emAndamento };
  },

  generateSupervisionsPerYearGraphHTML: function(supervisionsInput, anoAtualParam) {
    const titulo = 'Orientações concluídas por ano';
    const anoAtual = anoAtualParam || new Date().getFullYear();
    const { porAno, emAndamento } = this.orientacoesConcluidasPorAno(supervisionsInput, anoAtual);
    const anosComDado = Object.keys(porAno).map(Number);
    const direita = emAndamento > 0 ? `${emAndamento} em andamento: ver a tabela de Orientações` : '';
    if (!anosComDado.length) {
      return this.cartaoHTML({ titulo, direita, corpo: this._semDadosHTML('Sem orientações concluídas com ano') });
    }
    const minYear = Math.min(...anosComDado);
    const maxYear = Math.max(anoAtual, ...anosComDado);
    const years = [];
    for (let y = minYear; y <= maxYear; y++) years.push(y);
    const vazio = { posdoc: 0, doutorado: 0, mestrado: 0, ic: 0, outras: 0, total: 0, coor: 0 };
    const cores = this.CORES_ORIENTACAO, corTxt = this.CORES_TEXTO_ORIENTACAO;
    const rotulos = {};
    this.NIVEIS_ORIENTACAO_GRAFICO.forEach(([k, r]) => { rotulos[k] = r; });
    const span = maxYear - minYear;
    const labelInterval = span > 25 ? 10 : span > 12 ? 5 : span > 6 ? 2 : 1;
    const ALTURA = 170;

    const recortes = this.RECORTES_ORIENTACAO.map(rc => {
      const niveis = rc.niveis.filter(k => years.some(y => (porAno[y] || vazio)[k] > 0));
      const totalDe = y => niveis.reduce((t, k) => t + ((porAno[y] || vazio)[k] || 0), 0);
      return Object.assign({}, rc, { niveis, totalDe, soma: years.reduce((t, y) => t + totalDe(y), 0) });
    }).filter(rc => rc.soma > 0);
    // "Só pós" e "só graduação" só aparecem quando há os dois grupos
    const variantes = recortes.length > 2 ? recortes : recortes.slice(0, 1);

    const grafico = (rc) => {
      const escala = Math.max(1, ...years.map(rc.totalDe));
      const barras = years.map(year => {
        const d = porAno[year] || vazio;
        const total = rc.totalDe(year);
        const partes = rc.niveis.filter(k => d[k] > 0).map(k => `${d[k]} ${rotulos[k].toLowerCase()}`);
        const dica = `${year}: ${total} concluída(s)${partes.length ? ' — ' + partes.join(', ') : ''}${d.coor && rc.k === 'todas' ? ` (${d.coor} como coorientador)` : ''}`;
        const mostraAno = year === minYear || year === maxYear || (year - minYear) % labelInterval === 0;
        // empilha de baixo para cima: o primeiro nível é o último no DOM de uma coluna que cresce para cima
        const segs = rc.niveis.slice().reverse().filter(k => d[k] > 0).map(k => {
          const h = Math.round(ALTURA * d[k] / escala);
          const num = h >= 14 ? `<span style="font-size: 10px; font-weight: bold; color: ${corTxt[k]}; line-height: 1;">${d[k]}</span>` : '';
          return `<div style="height: ${h}px; background: ${cores[k]}; display: flex; align-items: center; justify-content: center; border-top: 1px solid #fff; box-sizing: border-box;">${num}</div>`;
        }).join('');
        return `<div title="${this._esc(dica)}" style="flex: 1; min-width: 6px; max-width: 48px; display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; margin: 0 1px;">
            <div style="font-size: 10px; color: #555; text-align: center; height: 13px;">${total > 0 ? total : ''}</div>
            ${segs}
            <div style="font-size: 10px; color: #666; text-align: center; height: 14px; line-height: 14px; border-top: 1px solid ${this.ESTILO.borda}; white-space: nowrap;">${mostraAno ? year : ''}</div>
          </div>`;
      }).join('');
      const legenda = `<div style="display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; font-size: 0.82em; color: #444; align-items: center;">`
        + rc.niveis.map(k => {
          const n = years.reduce((t, y) => t + ((porAno[y] || vazio)[k] || 0), 0);
          return `<span style="display: inline-flex; align-items: center; gap: 5px;"><span style="width: 12px; height: 12px; border-radius: 2px; background: ${cores[k]};"></span>${this._esc(rotulos[k])} <strong>${n}</strong></span>`;
        }).join('')
        + `<span style="color: ${this.ESTILO.suave};">· de baixo para cima na barra · número em cima = total do ano</span></div>`;
      return `<div style="display: flex; align-items: flex-end; height: ${ALTURA + 27}px; padding-top: 6px; overflow-x: auto;">${barras}</div>${legenda}`;
    };

    const seletor = variantes.length > 1
      ? `<label class="no-print lm-nao-exportar" style="font-size: 0.85em; color: ${this.ESTILO.suave}; display: block; margin-bottom: 4px;">Mostrar
          <select data-lm-alternar style="font-size: 1em;">${variantes.map((v, i) => `<option value="${v.k}"${i ? '' : ' selected'}>${this._esc(v.rotulo)}</option>`).join('')}</select></label>`
      : '';
    const corpo = `<div class="lm-alternancia">${seletor}${variantes.map((v, i) =>
      `<div data-alternativa="${v.k}" class="${i ? 'lm-nao-exportar' : ''}" style="${i ? 'display: none;' : ''}">${grafico(v)}</div>`).join('')}</div>`;

    const niveis = this.NIVEIS_ORIENTACAO_GRAFICO;
    const dadosOri = [['Ano', 'Total'].concat(niveis.map(([, r]) => r)).concat(['Coorientações'])]
      .concat(years.map(y => { const d = porAno[y] || vazio; return [y, d.total].concat(niveis.map(([k]) => d[k])).concat([d.coor]); }));
    return this.cartaoHTML({ titulo, direita,
      dica: 'Cada orientação concluída entra no ano de conclusão, empilhada por nível (incluindo coorientações). As em andamento estão na tabela de Orientações.',
      corpo, dados: dadosOri });
  },

  generateRidTableHTML: function(ridStats, researcherIdLink, isUnlocked) {
    if (!ridStats || !researcherIdLink) return '';
    const safeLink = this._safeUrl(researcherIdLink);
    const ridId = this._esc(String(researcherIdLink).split('/').pop());
    const v = x => (x !== null && x !== undefined ? this._esc(x) : '—');
    return this.tabelaCartaoHTML({
      id: 'rid-stats-table', titulo: 'ResearcherID (Web of Science)', dica: 'Perfil ResearcherID na Web of Science',
      cabecalho: [this._th('Perfil', '', '', ' text-align: left;'), this._th('Índice H', 'Web of Science H-Index'),
        this._th('Pubs. CC', 'Publicações na Web of Science Core Collection'), this._th('Pubs. WoS', 'Publicações indexadas na Web of Science'),
        this._th('Citações', 'Soma das citações'), this._th('Citações (sem auto)', 'Soma das citações sem autocitações')].join(''),
      corpo: `<tr>
          ${this._td(safeLink ? `<a href="${safeLink}" target="_blank" style="color: #1565C0; text-decoration: none;">${ridId}</a>` : ridId, '', '', ' text-align: left;')}
          ${this._td(`<b>${v(ridStats.hIndex)}</b>`)}${this._td(v(ridStats.publications))}${this._td(v(ridStats.wosPublications))}
          ${this._td(v(ridStats.sumOfTimesCited))}${this._td(v(ridStats.sumOfTimesCitedWithoutSelf))}
        </tr>`
    });
  },

  // Cabeçalho comum às tabelas de citações (painel do CV e relatório).
  cabecalhoCitacoesHTML: function() {
    return [this._th('Período', '', '', ' text-align: left;'),
      this._th('Citações WoS', 'Total de citações na Web of Science'), this._th('Índice H WoS', 'Índice H calculado a partir das citações da Web of Science'),
      this._th('Citações Scopus', 'Total de citações na Scopus'), this._th('Índice H Scopus', 'Índice H calculado a partir das citações da Scopus')].join('');
  },

  // Linhas de citações: Total, 10, 5 e período customizado, mais o declarado no
  // Lattes (destacado, primeiro) quando houver. anos: { min, max, last10, recent, custom }
  corpoCitacoesHTML: function(stats, anos, rotuloCustom) {
    const val = (p, fonte, tipo) => { const v = p && p.citations && p.citations[fonte] ? p.citations[fonte][tipo] : undefined; return v !== undefined ? v : 0; };
    const linha = (rotulo, p, sub) => `<tr>
        ${this._td(this._rotuloPeriodoHTML(rotulo, sub), '', '', ' text-align: left; white-space: nowrap;')}
        ${this._td(val(p, 'wos', 'sum'))}${this._td(`<b>${val(p, 'wos', 'hIndex')}</b>`)}
        ${this._td(val(p, 'scopus', 'sum'))}${this._td(`<b>${val(p, 'scopus', 'hIndex')}</b>`)}
      </tr>`;
    const art = p => p && p.total ? `${p.total.count} artigos` : '';
    const d = stats.declaredCitations;
    const temDeclarado = d && (d.wosCitations || d.wosHIndex || d.scopusCitations || d.scopusHIndex);
    const x = v => (v !== undefined && v !== null && v !== '' ? this._esc(v) : '—');
    const declarado = temDeclarado ? `<tr style="background: ${this.ESTILO.destaque};">
        ${this._td('<b>Declarado no Lattes</b>', '', '', ' text-align: left;')}
        ${this._td(x(d.wosCitations))}${this._td(`<b>${x(d.wosHIndex)}</b>`)}${this._td(x(d.scopusCitations))}${this._td(`<b>${x(d.scopusHIndex)}</b>`)}
      </tr>` : '';
    return declarado + [
      linha(`Total (${anos.min}–${anos.max})`, stats.all, art(stats.all)),
      linha(`10 anos (${anos.last10}–${anos.max})`, stats.last10, art(stats.last10)),
      linha(`5 anos (${anos.recent}–${anos.max})`, stats.recent, art(stats.recent)),
      linha(rotuloCustom, stats.custom, art(stats.custom))
    ].join('');
  },

  generateCitationTableHTML: function(stats, opcoes = {}) {
    const atual = new Date().getFullYear();
    const cy = parseInt(stats.customYears, 10) || 3;
    const max = stats.maxYear || atual;
    const anos = { min: stats.minYear, max, last10: max - 10, recent: max - 5 };
    return this.tabelaCartaoHTML({
      titulo: 'Citações', chave: opcoes.chave, recolhida: opcoes.recolhida,
      dica: 'Citações por artigo vindas do Lattes (Web of Science e Scopus)',
      cabecalho: this.cabecalhoCitacoesHTML(),
      corpo: this.corpoCitacoesHTML(stats, anos, opcoes.rotuloCustom || `${cy} ${cy === 1 ? 'ano' : 'anos'} (${max - cy}–${max})`)
    });
  },

  // Moldura da tabela de orientacoes: a mesma para os dois caminhos de
  // generateSupervisionTableHTML — o formato antigo, que so tem as contagens
  // agregadas, e a arvore por tipo e instituicao. O cabecalho estava escrito duas
  // vezes, e um ajuste de coluna feito num so deixaria as duas tabelas diferentes.
  _tabelaDeOrientacoes: function (linhas, customYears, opcoes = {}) {
    if (!String(linhas || '').trim()) return '';
    return this.tabelaCartaoHTML({
      titulo: 'Orientações', chave: opcoes.chave, recolhida: opcoes.recolhida, semTitulo: opcoes.semTitulo,
      dica: 'Orientações por tipo: em andamento, concluídas e concluídas por período',
      cabecalho: this.cabecalhoContagensHTML('Tipo', customYears, ['Em andamento', 'Concluídas']),
      corpo: linhas
    });
  },

  // Cabeçalho das tabelas de contagem por período (orientações, patentes, eventos).
  // antes: colunas que vêm antes dos períodos (ex.: "Em andamento", "Concluídas").
  cabecalhoContagensHTML: function(primeira, customYears, antes = ['Total']) {
    const cy = parseInt(customYears, 10);
    const n = isNaN(cy) ? customYears : cy;
    return [this._th(primeira, '', '', ' text-align: left;')]
      .concat(antes.map(t => this._th(t)))
      .concat([this._th('10 anos', 'Nos últimos 10 anos'), this._th('5 anos', 'Nos últimos 5 anos'),
        this._th(`${n} ${n == 1 || n == 0 ? 'ano' : 'anos'}`, `Nos últimos ${n} anos (período customizado)`)]).join('');
  },

  generateSupervisionTableHTML: function(stats, customYears, opcoes = {}) {
    const { supervisions } = stats;
    if (!supervisions || (!supervisions.inCourse && !supervisions.concluded && (!supervisions.raw || supervisions.raw.length === 0))) return '';

    if (!supervisions.raw || supervisions.raw.length === 0) {
        // Fallback for older databases
        const allCategories = new Set([
          ...Object.keys(supervisions.inCourse || {}),
          ...Object.keys(supervisions.concluded || {})
        ]);

        let rows = '';
        allCategories.forEach(cat => {
          const inCourse = supervisions.inCourse[cat] || 0;
          const concludedYears = supervisions.concluded[cat] || [];
          const totalConcluded = concludedYears.length;
          
          const currentYear = new Date().getFullYear();
          const countRecent = concludedYears.filter(y => y >= currentYear - 5).length;
          const countLast10 = concludedYears.filter(y => y >= currentYear - 10).length;
          const countCustom = concludedYears.filter(y => y >= currentYear - customYears).length;

          rows += `
            <tr style="border-bottom: 1px solid #ddd;">
              <td style="padding: 8px; text-align: left;">${this._esc(cat)}</td>
              <td style="padding: 8px; text-align: center; border-left: 1px solid #eee;">${inCourse}</td>
              <td style="padding: 8px; text-align: center; border-left: 1px solid #eee;">${totalConcluded}</td>
              <td style="padding: 8px; text-align: center;">${countLast10}</td>
              <td style="padding: 8px; text-align: center;">${countRecent}</td>
              <td style="padding: 8px; text-align: center;">${countCustom}</td>
            </tr>
          `;
        });

        return this._tabelaDeOrientacoes(rows, customYears, opcoes);
    }

    const currentYear = new Date().getFullYear();
    const tree = {};

    supervisions.raw.forEach(item => {
        let type = item.category || 'Outros';
        let inst = item.institution || 'Não especificada';
        let area = item.area || 'Não especificada';
        
        // Retroactively extract area and institution for old DB entries
        if (item.reference && (!item.area && !item.institution)) {
            const cleanText = item.reference;
            let searchStr = cleanText;
            const yearMatches = cleanText.match(/\b(?:19|20)\d{2}\b/g);
            if (yearMatches && yearMatches.length > 0) {
                const lastYear = yearMatches[yearMatches.length - 1];
                const lastYearIndex = cleanText.lastIndexOf(lastYear);
                searchStr = cleanText.substring(lastYearIndex + 4);
            }

            const areaInstMatch = searchStr.match(/\(([^)]+)\)\s*-\s*([^,.]+)/);
            if (areaInstMatch) {
                area = areaInstMatch[1].trim();
                inst = areaInstMatch[2].trim();
            } else {
                const natureMatch = cleanText.match(/(?:natureza|natureza\.)\s*-\s*([^,.]+)/);
                if (natureMatch) {
                    inst = natureMatch[1].trim();
                } else {
                    let lastYearMatchStr = null;
                    const regex = /\b(?:19|20)\d{2}\.\s+([^,.]+)/g;
                    let match;
                    while ((match = regex.exec(cleanText)) !== null) {
                        lastYearMatchStr = match[1];
                    }
                    if (lastYearMatchStr) {
                        inst = lastYearMatchStr.trim();
                    }
                }
            }
        }

        const typeKey = type.toLowerCase();
        const instKey = inst.toLowerCase();
        const areaKey = area.toLowerCase();

        if (!tree[typeKey]) tree[typeKey] = { name: type, institutions: {} };
        if (!tree[typeKey].institutions[instKey]) tree[typeKey].institutions[instKey] = { name: inst, areas: {} };
        if (!tree[typeKey].institutions[instKey].areas[areaKey]) {
            tree[typeKey].institutions[instKey].areas[areaKey] = {
                name: area,
                inCourse: 0,
                concluded: 0,
                recent: 0,
                last10: 0,
                custom: 0
            };
        }

        const leaf = tree[typeKey].institutions[instKey].areas[areaKey];

        if (item.status === 'Em andamento') {
            leaf.inCourse++;
        } else {
            leaf.concluded++;
            if (!isNaN(item.year)) {
                if (item.year >= currentYear - 5) leaf.recent++;
                if (item.year >= currentYear - 10) leaf.last10++;
                if (item.year >= currentYear - customYears) leaf.custom++;
            }
        }
    });

    const genId = () => 'lm_sup_' + Math.random().toString(36).substr(2, 9);
    let rows = '';
    const sortKeys = (obj) => Object.keys(obj).sort((a,b) => obj[a].name.localeCompare(obj[b].name));

    sortKeys(tree).forEach(tKey => {
        const typeNode = tree[tKey];
        const typeId = genId();
        
        let tInCourse = 0, tConcluded = 0, tRecent = 0, tLast10 = 0, tCustom = 0;
        let instRows = '';

        sortKeys(typeNode.institutions).forEach(iKey => {
            const instNode = typeNode.institutions[iKey];
            const instId = genId();
            
            let iInCourse = 0, iConcluded = 0, iRecent = 0, iLast10 = 0, iCustom = 0;
            let areaRows = '';

            const areaKeys = sortKeys(instNode.areas);
            // If there's only one area and it's "Não especificada", don't render the area level
            const showAreas = !(areaKeys.length === 1 && instNode.areas[areaKeys[0]].name === 'Não especificada');

            areaKeys.forEach(aKey => {
                const areaNode = instNode.areas[aKey];
                
                iInCourse += areaNode.inCourse;
                iConcluded += areaNode.concluded;
                iRecent += areaNode.recent;
                iLast10 += areaNode.last10;
                iCustom += areaNode.custom;

                if (showAreas) {
                    areaRows += `
                      <tr class="child-of-${instId} child-of-${typeId}-all" style="border-bottom: 1px solid #eee; display: none; background-color: #fafafa;">
                        <td style="padding: 6px 8px 6px 40px; text-align: left; font-size: 0.9em; color: #555;">└ ${this._esc(areaNode.name)}</td>
                        <td style="padding: 6px 8px; text-align: center; border-left: 1px solid #eee;">${areaNode.inCourse}</td>
                        <td style="padding: 6px 8px; text-align: center; border-left: 1px solid #eee;">${areaNode.concluded}</td>
                        <td style="padding: 6px 8px; text-align: center;">${areaNode.last10}</td>
                        <td style="padding: 6px 8px; text-align: center;">${areaNode.recent}</td>
                        <td style="padding: 6px 8px; text-align: center;">${areaNode.custom}</td>
                      </tr>
                    `;
                }
            });

            tInCourse += iInCourse;
            tConcluded += iConcluded;
            tRecent += iRecent;
            tLast10 += iLast10;
            tCustom += iCustom;

            // Handlers inline (onclick="...") foram substituídos por data-attributes:
            // a CSP de páginas de extensão (MV3) bloqueia atributos de evento inline,
            // o que quebrava a árvore de orientações quando o relatório é aberto em db.html.
            // Os listeners são anexados em db_tools.js (attachSupervisionTreeHandlers).
            const instToggleAttrs = showAreas ? ` data-sup-inst="${instId}"` : '';

            instRows += `
              <tr class="child-of-${typeId}" style="border-bottom: 1px solid #eee; display: none; background-color: #fdfdfd; ${showAreas ? 'cursor: pointer;' : ''}"${instToggleAttrs}>
                <td style="padding: 6px 8px 6px 25px; text-align: left; font-size: 0.95em;">
                  ${showAreas ? '<span class="inst-icon" style="display:inline-block; width: 15px; font-size:0.8em; color:#888;">▶</span>' : '<span style="display:inline-block; width: 15px;"></span>'}
                  ${this._esc(instNode.name)}
                </td>
                <td style="padding: 6px 8px; text-align: center; border-left: 1px solid #eee;">${iInCourse}</td>
                <td style="padding: 6px 8px; text-align: center; border-left: 1px solid #eee;">${iConcluded}</td>
                <td style="padding: 6px 8px; text-align: center;">${iLast10}</td>
                <td style="padding: 6px 8px; text-align: center;">${iRecent}</td>
                <td style="padding: 6px 8px; text-align: center;">${iCustom}</td>
              </tr>
            `;
            
            if (showAreas) {
                instRows += areaRows;
            }
        });

        const typeToggleAttrs = ` data-sup-type="${typeId}"`;

        rows += `
          <tr style="border-bottom: 1px solid #ddd; background-color: #fff; cursor: pointer;"${typeToggleAttrs}>
            <td style="padding: 8px; text-align: left; font-weight: bold;">
              <span class="type-icon" style="display:inline-block; width: 15px; font-size:0.8em; color:#555;">▶</span>
              ${this._esc(typeNode.name)}
            </td>
            <td style="padding: 8px; text-align: center; border-left: 1px solid #ccc; font-weight: bold;">${tInCourse}</td>
            <td style="padding: 8px; text-align: center; border-left: 1px solid #ccc; font-weight: bold;">${tConcluded}</td>
            <td style="padding: 8px; text-align: center; font-weight: bold;">${tLast10}</td>
            <td style="padding: 8px; text-align: center; font-weight: bold;">${tRecent}</td>
            <td style="padding: 8px; text-align: center; font-weight: bold;">${tCustom}</td>
          </tr>
        `;
        rows += instRows;
    });

    return this._tabelaDeOrientacoes(rows, customYears, opcoes);
  },

  // Corpo das tabelas que contam itens por categoria nos quatro periodos: patentes
  // por situacao e trabalhos em eventos por tipo de participacao. As duas tem a
  // mesma forma — uma linha por chave, mais a linha de Total —, e estavam escritas
  // QUATRO vezes: a tabela do CV e a do relatorio, para cada uma das duas.
  //
  // Aqui vai so o corpo. A moldura fica em cada lado, porque e legitimamente
  // diferente: no CV o cabecalho tem o botao de recolher, colspan dinamico e um
  // tbody com id; no relatorio e um cabecalho simples.
  //
  // campo e 'patents' ou 'events'; mapa e o nome do mapa de contagens dentro dele
  // ('statusCounts' para patentes, 'typeCounts' para eventos).
  corpoTabelaContagens: function (stats, campo, mapa) {
    const bloco = stats && stats.all && stats.all[campo];
    if (!bloco || !bloco[mapa]) return '';
    const linha = (rotulo, valores, destaque) => `<tr${destaque ? ` style="background: #fafafa; font-weight: bold;"` : ''}>
        ${this._td(rotulo, '', '', ' text-align: left;')}${valores.map(v => this._td(v)).join('')}
      </tr>`;
    const periodos = [stats.all, stats.last10, stats.recent, stats.custom];
    let html = '';
    Object.keys(bloco[mapa]).sort().forEach(chave => {
      html += linha(this._esc(chave), periodos.map(p => (p[campo][mapa][chave] || 0)), false);
    });
    html += linha('Total', periodos.map(p => p[campo].total), true);
    return html;
  },

  _tabelaDeContagens: function(titulo, primeira, stats, campo, mapa, customYears, opcoes = {}) {
    if (!stats.all[campo] || stats.all[campo].total === 0) return '';
    return this.tabelaCartaoHTML({
      titulo, chave: opcoes.chave, recolhida: opcoes.recolhida, semTitulo: opcoes.semTitulo,
      cabecalho: this.cabecalhoContagensHTML(primeira, customYears),
      corpo: this.corpoTabelaContagens(stats, campo, mapa)
    });
  },

  generatePatentTableHTML: function(stats, customYears, opcoes) {
    return this._tabelaDeContagens('Patentes', 'Situação', stats, 'patents', 'statusCounts', customYears, opcoes);
  },

  generateEventTableHTML: function(stats, customYears, opcoes) {
    return this._tabelaDeContagens('Participação em eventos', 'Participação', stats, 'events', 'typeCounts', customYears, opcoes);
  },

  // Converte HTML de terceiros em um documento autossuficiente e inerte:
  // remove scripts/handlers, injeta CSP, charset, <base>, estilos de fallback
  // e torna absolutas as URLs relativas de assets.
  // Compartilhado entre piccTools (efomento) e o salvamento de CVs (Lattes).
  // Embute os elementos gráficos do HTML como data: URIs e inlineia as folhas de estilo,
  // para que a cópia salva continue renderizando sem acesso à rede.
  // fetchBinary(url) -> Promise<{base64, mime}|null> ; fetchText(url) -> Promise<string|null>
  // (o chamador fornece essas funções, normalmente encaminhando ao service worker).
  embedAssets: async function (htmlText, baseUrl, fetchBinary, fetchText) {
    if (!htmlText) return '';

    const toAbs = (u) => { try { return new URL(u, baseUrl).href; } catch (e) { return null; } };
    const isFetchable = (u) => !!u && /^https?:/i.test(u);
    const cache = new Map();

    const asDataUri = async (rawUrl) => {
      if (!rawUrl || /^\s*(data:|about:|javascript:|#)/i.test(rawUrl)) return null;
      const url = toAbs(rawUrl.trim());
      if (!isFetchable(url)) return null;
      if (cache.has(url)) return cache.get(url);
      let out = null;
      try {
        const res = await fetchBinary(url);
        if (res && res.base64) {
          const mime = (res.mime || '').split(';')[0].trim() || 'image/png';
          out = `data:${mime};base64,${res.base64}`;
        }
      } catch (e) { /* asset indisponível: mantém a URL original */ }
      cache.set(url, out);
      return out;
    };

    // ---- 1. Folhas de estilo externas viram <style> inline ----
    if (typeof fetchText === 'function') {
      const linkRe = /<link\b[^>]*>/gi;
      const links = htmlText.match(linkRe) || [];
      for (const tag of links) {
        if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) continue;
        const hrefM = tag.match(/href\s*=\s*["']([^"']+)["']/i);
        if (!hrefM) continue;
        const cssUrl = toAbs(hrefM[1]);
        if (!isFetchable(cssUrl)) continue;
        let css = null;
        try { css = await fetchText(cssUrl); } catch (e) {}
        if (!css) continue;
        // url(...) relativas dentro do CSS passam a absolutas
        css = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, q, u) => {
          if (/^(data:|https?:)/i.test(u)) return m;
          const abs = (() => { try { return new URL(u, cssUrl).href; } catch (e) { return null; } })();
          return abs ? `url("${abs}")` : m;
        });
        htmlText = htmlText.replace(tag, `<style data-inlined-from="${cssUrl.replace(/"/g, '&quot;')}">\n${css}\n</style>`);
      }
    }

    // ---- 2. <img src> vira data: URI ----
    const srcRe = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']+)\2/gi;
    const urls = new Set();
    let m;
    while ((m = srcRe.exec(htmlText)) !== null) urls.add(m[3]);

    for (const u of urls) await asDataUri(u);

    htmlText = htmlText.replace(srcRe, (full, prefix, quote, url) => {
      const abs = toAbs(url.trim());
      const data = abs ? cache.get(abs) : null;
      return data ? `${prefix}${quote}${data}${quote}` : full;
    });

    return htmlText;
  },

  // options.fallbackStyles = false preserva a aparência original do documento
  // (usado ao salvar o CV Lattes; os estilos de fallback são pensados para pareceres do CNPq).
  makeSelfContainedHtml: function(htmlText, baseUrl, options) {
    const useFallbackStyles = !(options && options.fallbackStyles === false);
    if (!htmlText) return '';
    try {
        let baseOrigin = 'https://chagas.cnpq.br';
        let baseHref = 'https://chagas.cnpq.br/chagas/';
        if (baseUrl) {
            try {
                const base = new URL(baseUrl);
                baseOrigin = base.origin;
                baseHref = `${base.origin}${base.pathname}`;
            } catch (e) {}
        }

        // 0. Sanitização: o HTML vem de terceiros (CNPq) e depois é aberto via blob URL
        // e salvo em disco. Remove scripts, handlers inline e conteúdo embutido ativo,
        // e trava a execução com uma CSP no próprio documento.
        htmlText = htmlText
            // <script>...</script> e <script src=...>
            .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
            .replace(/<script\b[^>]*\/?>/gi, '')
            // conteúdo ativo embutido
            .replace(/<(iframe|frame|object|embed|applet)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
            .replace(/<(iframe|frame|object|embed|applet)\b[^>]*\/?>/gi, '')
            // handlers de evento inline: onclick="...", onload='...', onerror=...
            .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
            .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
            .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
            // URLs javascript: em href/src
            .replace(/(href|src)\s*=\s*"\s*javascript:[^"]*"/gi, '$1="#"')
            .replace(/(href|src)\s*=\s*'\s*javascript:[^']*'/gi, "$1='#'");

        const cspMeta = `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'">`;
        if (/<head[^>]*>/i.test(htmlText)) {
            htmlText = htmlText.replace(/(<head[^>]*>)/i, `$1
${cspMeta}`);
        } else {
            htmlText = `${cspMeta}
${htmlText}`;
        }

        // 1. Ensure <meta charset="utf-8"> is present so browsers render Latin characters (ç, ã, é) correctly
        if (/<meta[^>]+charset=/i.test(htmlText)) {
            htmlText = htmlText.replace(/<meta[^>]+charset=["']?[^\s"'/>]+["']?[^>]*>/gi, '<meta charset="utf-8">');
        } else if (/<head[^>]*>/i.test(htmlText)) {
            htmlText = htmlText.replace(/(<head[^>]*>)/i, '$1\n    <meta charset="utf-8">');
        } else {
            htmlText = `<meta charset="utf-8">\n${htmlText}`;
        }

        // 2. Insert <base href="..."> into <head> if missing so relative fonts/assets load
        if (!/<base\s+/i.test(htmlText)) {
            const baseTag = `<base href="${baseHref}">`;
            if (/<head[^>]*>/i.test(htmlText)) {
                htmlText = htmlText.replace(/(<head[^>]*>)/i, `$1\n    ${baseTag}`);
            } else {
                htmlText = `${baseTag}\n${htmlText}`;
            }
        }

        // 3. Inject fallback/default styling for CNPq Parecer Ad-Hoc tables, fieldsets, fonts and form fields
        const fallbackStyles = `
            <style id="picctools-fallback-styles">
                html {
                    background-color: #f4f4f9 !important;
                    margin: 0 !important;
                    padding: 0 !important;
                }
                body {
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
                    background-color: #ffffff !important;
                    color: #2c3e50 !important;
                    max-width: 1200px !important;
                    margin: 20px auto !important;
                    padding: 25px 35px !important;
                    line-height: 1.6 !important;
                    border-radius: 8px !important;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.1) !important;
                    box-sizing: border-box !important;
                }
                .container, #main-container, #conteudo, fieldset, form, table.parecer, div.parecer {
                    background: #ffffff !important;
                    border: 1px solid #dcdfe6 !important;
                    border-radius: 8px !important;
                    padding: 20px 25px !important;
                    margin-bottom: 25px !important;
                }
                fieldset {
                    border: 1px solid #4A90E2 !important;
                    border-radius: 8px !important;
                    margin-top: 15px !important;
                    margin-bottom: 20px !important;
                    padding: 15px 20px !important;
                }
                legend {
                    font-weight: bold !important;
                    color: #1565C0 !important;
                    padding: 4px 12px !important;
                    background: #E3F2FD !important;
                    border-radius: 4px !important;
                    border: 1px solid #BBDEFB !important;
                    font-size: 1.05em !important;
                }
                h1, h2, h3, h4, .titulo, .subtitulo {
                    color: #0D47A1 !important;
                    border-bottom: 2px solid #1976D2 !important;
                    padding-bottom: 6px !important;
                    margin-top: 15px !important;
                    font-family: inherit !important;
                }
                table {
                    width: 100% !important;
                    border-collapse: collapse !important;
                    margin: 15px 0 !important;
                    font-size: 0.95em !important;
                    background: #ffffff !important;
                }
                th, td {
                    padding: 10px 12px !important;
                    border: 1px solid #e0e0e0 !important;
                    text-align: left !important;
                    vertical-align: top !important;
                }
                th {
                    background-color: #E3F2FD !important;
                    color: #0D47A1 !important;
                    font-weight: bold !important;
                }
                tr:nth-child(even) td {
                    background-color: #f9fbfd !important;
                }
                .label, label, .campo-label, td.label {
                    font-weight: bold !important;
                    color: #1565C0 !important;
                }
                .valor, .campo-valor, td.valor {
                    color: #2c3e50 !important;
                }
                input[type="text"], textarea, select {
                    font-family: inherit !important;
                    border: 1px solid #ccc !important;
                    border-radius: 4px !important;
                    padding: 6px 10px !important;
                    background: #fdfdfd !important;
                }
            </style>
        `;

        if (/<head[^>]*>/i.test(htmlText)) {
            if (useFallbackStyles) htmlText = htmlText.replace(/(<\/head>)/i, `${fallbackStyles}\n$1`);
        } else if (useFallbackStyles) {
            htmlText = `${fallbackStyles}\n${htmlText}`;
        }

        // 4. Convert relative CSS stylesheets, icons, fonts, and image attributes (href, src) to absolute URLs
        htmlText = htmlText.replace(/(href|src)=["']([^"']+)["']/gi, (match, attr, val) => {
            if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:') || val.startsWith('javascript:')) {
                return match;
            }
            try {
                const absUrl = new URL(val, baseHref).href;
                return `${attr}="${absUrl}"`;
            } catch (e) {
                return match;
            }
        });
    } catch (e) {
        console.warn("[Lattes Metrics] Erro ao preparar HTML autosustentável:", e);
    }
    return htmlText;

  },

  _esc: function(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  // Escapa e valida uma URL para uso em atributo href ('' se não for http/https)
  _safeUrl: function(url) {
    const s = String(url || '');
    return /^https?:\/\//i.test(s) ? this._esc(s) : '';
  },

  // Agrupa as publicacoes por periodico. So agrega — quem desenha e
  // generateJournalTableHTML. Devolve [{ name, issn, jif, count, wos, scopus }].
  //
  // O agrupamento e mais complicado do que parece porque o mesmo periodico chega
  // com grafias diferentes, as vezes com ISSN e as vezes sem, e o fator de impacto
  // nem sempre vem preenchido. Sao tres baldes (com ISSN, sem ISSN mas com JIF, sem
  // nenhum dos dois) e depois fusoes por union-find: dois grupos so viram um se
  // compartilham nome e tem JIF compativel (diferenca ate 0,001). Artigos sem JIF
  // entram no grupo mais populoso daquele nome; se houver varios grupos com JIF
  // diferente para o mesmo nome, sao periodicos distintos e ficam separados.
  agruparPorPeriodico: function (publications, yearsCutoff, currentYear) {
    const lista = Array.isArray(publications) ? publications : [];
    const startYear = this.inicioDoPeriodo(yearsCutoff, currentYear);   // null = carreira

    const stripName = (raw) => {
      let n = raw.trim();
      let prev;
      do { prev = n; n = n.replace(/\s*\([^)]*\)\s*$/, '').trim(); } while (n !== prev);
      return n;
    };

    const pickDisplayName = (nameCounts) =>
      Object.entries(nameCounts).reduce((best, [n, c]) => c > best[1] ? [n, c] : best, ['', 0])[0];

    // Phase 1: separate buckets for ISSN, no-ISSN-with-JIF, and no-ISSN-without-JIF.
    // nameCounts keys are original-case stripped names; use .toLowerCase() when comparing across groups.
    const issnGroups  = {}; // { [issn]: { nameCounts, jif, bestIssn, count, wos, scopus } }
    const noIssnByJif = {}; // { [lk]: { [jifStr]: { nameCounts, issn, count, wos, scopus } } }
    const noIssnZero  = {}; // { [lk]: { nameCounts, issn, count, wos, scopus } }

    for (const pub of lista) {
      if (!pub.journalName) continue;
      const y = parseInt(pub.year, 10);
      if (isNaN(y) || (startYear !== null && y < startYear)) continue;
      const stripped = stripName(pub.journalName);
      if (!stripped) continue;
      const lk = stripped.toLowerCase();
      const rawJif = this.valorJcr(pub);
      const pubJif = parseFloat(rawJif) || 0;
      const issn = (pub.issn && pub.issn.trim() !== '-') ? pub.issn.trim() : '';

      if (issn) {
        if (!issnGroups[issn]) issnGroups[issn] = { nameCounts: {}, jif: 0, bestIssn: issn, count: 0, wos: 0, scopus: 0 };
        const g = issnGroups[issn];
        g.nameCounts[stripped] = (g.nameCounts[stripped] || 0) + 1;
        g.count++;
        g.wos += pub.wosCitations || 0;
        g.scopus += pub.scopusCitations || 0;
        if (pubJif > 0 && !g.jif) g.jif = pubJif;
      } else if (pubJif > 0) {
        if (!noIssnByJif[lk]) noIssnByJif[lk] = {};
        const jifStr = pubJif.toFixed(3);
        if (!noIssnByJif[lk][jifStr]) noIssnByJif[lk][jifStr] = { nameCounts: {}, issn: '', count: 0, wos: 0, scopus: 0 };
        const b = noIssnByJif[lk][jifStr];
        b.nameCounts[stripped] = (b.nameCounts[stripped] || 0) + 1;
        b.count++; b.wos += pub.wosCitations || 0; b.scopus += pub.scopusCitations || 0;
      } else {
        if (!noIssnZero[lk]) noIssnZero[lk] = { nameCounts: {}, issn: '', count: 0, wos: 0, scopus: 0 };
        const b = noIssnZero[lk];
        b.nameCounts[stripped] = (b.nameCounts[stripped] || 0) + 1;
        b.count++; b.wos += pub.wosCitations || 0; b.scopus += pub.scopusCitations || 0;
      }
    }

    // Phase 1.5: flatten no-ISSN buckets into noIssnGroups (order-independent JIF splitting).
    // Zero-JIF papers are merged into the most-populous non-zero JIF group for their name.
    // If multiple non-zero JIF groups share a name they are different journals → stay separate.
    const noIssnGroups = {};
    for (const lk of new Set([...Object.keys(noIssnByJif), ...Object.keys(noIssnZero)])) {
      const byJif = noIssnByJif[lk] || {};
      const zero  = noIssnZero[lk];
      const nonZeroKeys = Object.keys(byJif);
      const mainJifStr  = nonZeroKeys.length > 0
        ? nonZeroKeys.reduce((best, k) => byJif[k].count > byJif[best].count ? k : best)
        : null;

      for (const jifStr of nonZeroKeys) {
        const b = byJif[jifStr];
        noIssnGroups[lk + '|' + jifStr] = { nameCounts: { ...b.nameCounts }, issn: b.issn, jif: parseFloat(jifStr), count: b.count, wos: b.wos, scopus: b.scopus };
      }
      if (zero) {
        if (mainJifStr) {
          const m = noIssnGroups[lk + '|' + mainJifStr];
          m.count += zero.count; m.wos += zero.wos; m.scopus += zero.scopus;
          if (zero.issn && !m.issn) m.issn = zero.issn;
          for (const [n, c] of Object.entries(zero.nameCounts)) m.nameCounts[n] = (m.nameCounts[n] || 0) + c;
        } else {
          noIssnGroups[lk] = { nameCounts: { ...zero.nameCounts }, issn: zero.issn, jif: 0, count: zero.count, wos: zero.wos, scopus: zero.scopus };
        }
      }
    }

    // Phase 2: merge ISSN groups that share a name and have compatible JIFs (union-find).
    const issnKeys = Object.keys(issnGroups);
    const parent = Object.fromEntries(issnKeys.map(k => [k, k]));
    const find = k => { while (parent[k] !== k) { parent[k] = parent[parent[k]]; k = parent[k]; } return k; };
    const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };

    for (let i = 0; i < issnKeys.length; i++) {
      const gi = issnGroups[issnKeys[i]];
      const niLower = new Set(Object.keys(gi.nameCounts).map(n => n.toLowerCase()));
      for (let j = i + 1; j < issnKeys.length; j++) {
        const gj = issnGroups[issnKeys[j]];
        if (gi.jif > 0 && gj.jif > 0 && Math.abs(gi.jif - gj.jif) > 0.001) continue;
        if (Object.keys(gj.nameCounts).some(n => niLower.has(n.toLowerCase()))) union(issnKeys[i], issnKeys[j]);
      }
    }

    const mergedIssnGroups = {};
    for (const issn of issnKeys) {
      const root = find(issn);
      if (!mergedIssnGroups[root]) mergedIssnGroups[root] = { nameCounts: {}, jif: 0, bestIssn: '', count: 0, wos: 0, scopus: 0 };
      const m = mergedIssnGroups[root], g = issnGroups[issn];
      for (const [n, c] of Object.entries(g.nameCounts)) m.nameCounts[n] = (m.nameCounts[n] || 0) + c;
      m.count += g.count; m.wos += g.wos; m.scopus += g.scopus;
      if (g.jif > 0 && !m.jif) m.jif = g.jif;
      if (g.bestIssn && !m.bestIssn) m.bestIssn = g.bestIssn;
    }
    for (const m of Object.values(mergedIssnGroups)) m.displayName = pickDisplayName(m.nameCounts);

    // Phase 2b: merge noIssnGroups entries sharing the same ISSN and compatible JIF (union-find).
    const ngKeys = Object.keys(noIssnGroups);
    const ngPar = Object.fromEntries(ngKeys.map(k => [k, k]));
    const ngFind = k => { while (ngPar[k] !== k) { ngPar[k] = ngPar[ngPar[k]]; k = ngPar[k]; } return k; };
    const ngUnion = (a, b) => { const ra = ngFind(a), rb = ngFind(b); if (ra !== rb) ngPar[ra] = rb; };
    const issnToNgKeys = {};
    for (const key of ngKeys) {
      const iss = noIssnGroups[key].issn;
      if (!iss) continue;
      if (!issnToNgKeys[iss]) issnToNgKeys[iss] = [];
      issnToNgKeys[iss].push(key);
    }
    for (const keys of Object.values(issnToNgKeys)) {
      for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
          const gi = noIssnGroups[keys[i]], gj = noIssnGroups[keys[j]];
          if (gi.jif > 0 && gj.jif > 0 && Math.abs(gi.jif - gj.jif) > 0.001) continue;
          ngUnion(keys[i], keys[j]);
        }
      }
    }
    const mergedNoIssnGroups = {};
    for (const key of ngKeys) {
      const root = ngFind(key);
      if (!mergedNoIssnGroups[root]) mergedNoIssnGroups[root] = { nameCounts: {}, issn: '', jif: 0, count: 0, wos: 0, scopus: 0 };
      const m = mergedNoIssnGroups[root], g = noIssnGroups[key];
      m.count += g.count; m.wos += g.wos; m.scopus += g.scopus;
      if (g.jif > 0 && !m.jif) m.jif = g.jif;
      if (g.issn && !m.issn) m.issn = g.issn;
      for (const [n, c] of Object.entries(g.nameCounts)) m.nameCounts[n] = (m.nameCounts[n] || 0) + c;
    }
    for (const m of Object.values(mergedNoIssnGroups)) m.displayName = pickDisplayName(m.nameCounts);

    // Phase 3: absorb no-ISSN groups into matching ISSN groups (all name variants checked);
    // remainder become standalone rows.
    const noIssnRows = [];
    for (const ng of Object.values(mergedNoIssnGroups)) {
      const ngLower = new Set(Object.keys(ng.nameCounts).map(n => n.toLowerCase()));
      let absorbed = false;
      for (const m of Object.values(mergedIssnGroups)) {
        const mLower = new Set(Object.keys(m.nameCounts).map(n => n.toLowerCase()));
        if (![...ngLower].some(n => mLower.has(n))) continue;
        if (ng.jif > 0 && m.jif > 0 && Math.abs(ng.jif - m.jif) > 0.001) continue;
        m.count += ng.count; m.wos += ng.wos; m.scopus += ng.scopus;
        if (ng.jif > 0 && !m.jif) m.jif = ng.jif;
        for (const [n, c] of Object.entries(ng.nameCounts)) m.nameCounts[n] = (m.nameCounts[n] || 0) + c;
        m.displayName = pickDisplayName(m.nameCounts);
        absorbed = true; break;
      }
      if (!absorbed) noIssnRows.push({ name: ng.displayName, issn: ng.issn || '', jif: ng.jif, count: ng.count, wos: ng.wos, scopus: ng.scopus });
    }

    const allJournals = [
      ...Object.values(mergedIssnGroups).map(m => ({ name: m.displayName, issn: m.bestIssn, jif: m.jif, count: m.count, wos: m.wos, scopus: m.scopus })),
      ...noIssnRows
    ];

    return allJournals;
  },

  generateJournalTableHTML: function(publications, yearsCutoff, minPapers, currentYear, highJcr, lowJcr) {
    const COLORS = this.COLORS;

    const allJournals = this.agruparPorPeriodico(publications, yearsCutoff, currentYear);

    const rows = allJournals.filter(j => j.count >= minPapers).sort((a, b) => b.count - a.count || b.jif - a.jif);
    const totalOmitted = allJournals.length - rows.length;

    if (rows.length === 0) {
      const msg = allJournals.length === 0
        ? 'Nenhuma publicação com dados de periódico encontrada neste período.'
        : `Todos os ${allJournals.length} periódico(s) têm menos de ${minPapers} artigo(s). Reduza o mínimo de artigos.`;
      return `<div style="padding: 15px; color: #777; text-align: center;">${msg}</div>`;
    }

    let rowsHTML = '';
    rows.forEach((j, idx) => {
      let jifColor = '#555';
      if (j.jif > 0) {
        if (j.jif >= highJcr) jifColor = COLORS.highJcr;
        else if (j.jif >= lowJcr) jifColor = COLORS.midJcr;
        else jifColor = COLORS.lowJcr;
      }
      rowsHTML += `
        <tr>
          <td style="text-align: left; max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${this._esc(j.name)}">${this._esc(j.name)}</td>
          <td style="text-align: center;" data-val="${j.jif}"><strong style="color: ${jifColor};">${j.jif > 0 ? j.jif.toFixed(3) : '—'}</strong></td>
          <td style="text-align: center;">${this._esc(j.issn) || '—'}</td>
          <td style="text-align: center; font-weight: bold;" data-val="${j.count}">${j.count}</td>
          <td style="text-align: center;" data-val="${j.wos}">${j.wos > 0 ? j.wos : '—'}</td>
          <td style="text-align: center;" data-val="${j.scopus}">${j.scopus > 0 ? j.scopus : '—'}</td>
        </tr>`;
    });

    const footerNote = totalOmitted > 0
      ? `<div style="padding: 8px; color: #999; font-size: 0.85em; text-align: right;">${totalOmitted} periódico(s) omitido(s) por ter(em) menos de ${minPapers} artigo(s).</div>`
      : '';

    return `
      <div style="overflow-x: auto;">
        <table id="journal-table" class="lm-tabela" style="width: 100%; border-collapse: collapse; font-size: 0.9em; font-family: inherit;">
          <thead>
            <tr style="border-bottom: 2px solid ${this.ESTILO.borda}; user-select: none; color: ${this.ESTILO.texto}; font-size: 0.95em;">
              <th data-sort-col="0" data-sort-type="str" style="text-align: left; cursor: pointer; white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis;">Periódico</th>
              <th data-sort-col="1" data-sort-type="num" style="text-align: center; cursor: pointer; white-space: nowrap;">JCR</th>
              <th data-sort-col="2" data-sort-type="str" style="text-align: center; cursor: pointer; white-space: nowrap;">ISSN</th>
              <th data-sort-col="3" data-sort-type="num" style="text-align: center; cursor: pointer; white-space: nowrap;">Nº Artigos</th>
              <th data-sort-col="4" data-sort-type="num" style="text-align: center; cursor: pointer; white-space: nowrap;">Cit. WoS</th>
              <th data-sort-col="5" data-sort-type="num" style="text-align: center; cursor: pointer; white-space: nowrap;">Cit. Scopus</th>
            </tr>
          </thead>
          <tbody id="journal-table-body">
            ${rowsHTML}
          </tbody>
        </table>
        ${footerNote}
      </div>`;
  },

  // Planilha .xlsx de uma aba, montada a mao: um .xlsx e um zip de alguns XMLs, e
  // um zip sem compressao (metodo "store") cabe em poucas linhas. Evita vendorizar
  // uma biblioteca so para exportar tabelas, e o Excel abre sem o aviso de
  // "formato e extensao nao correspondem" que o truque do HTML-com-extensao-.xls da.
  //
  // linhas: array de arrays. Numero vira celula numerica; Date vira data (dd/mm/aaaa
  // no Excel em portugues); { texto, link } vira texto com hiperlink (so http/https);
  // outro texto vira texto; null, undefined e '' viram celula vazia. As primeiras
  // `cabecalho` linhas saem em negrito e ficam congeladas no topo. Devolve um Uint8Array.
  planilhaXlsx: function (linhas, opcoes = {}) {
    return this.pastaXlsx([Object.assign({}, opcoes, { linhas })]);
  },

  // Pasta de trabalho com várias abas: abas = [{ nomeAba, linhas, cabecalho,
  // larguras, mesclas }], cada uma no formato de planilhaXlsx. Nomes de aba
  // repetidos ganham " (2)", " (3)"… (o Excel recusa aba com nome repetido).
  pastaXlsx: function (abas) {
    const xml = (s) => String(s)
      // caracteres de controle sao proibidos em XML 1.0 e corrompem o arquivo
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const coluna = (i) => {
      let s = '';
      for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
      return s;
    };
    const lista = (Array.isArray(abas) && abas.length ? abas : [{ linhas: [] }]);
    const usados = new Set();
    const nomeUnico = (bruto) => {
      const base = String(bruto || 'Planilha').replace(/[\\\/\?\*\[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Planilha';
      let nome = base, n = 2;
      while (usados.has(nome.toLowerCase())) { const suf = ` (${n++})`; nome = base.slice(0, 31 - suf.length) + suf; }
      usados.add(nome.toLowerCase());
      return nome;
    };

    const arquivos = [];
    const folhas = lista.map((aba, k) => {
      const o = aba || {};
      const larguras = Array.isArray(o.larguras) ? o.larguras : [];
      const nCabecalho = Math.max(0, parseInt(o.cabecalho, 10) || 0);
      const mesclas = Array.isArray(o.mesclas) ? o.mesclas : [];
      // linhas de título dentro da aba (negrito, sem congelar): índices em o.titulos
      const titulos = new Set(Array.isArray(o.titulos) ? o.titulos : []);
      // hiperlinks: a celula so aponta para um rId; o endereco fica no .rels da aba
      const links = [];
      const linhasXml = (Array.isArray(o.linhas) ? o.linhas : []).map((linha, r) => {
        const estilo = (r < nCabecalho || titulos.has(r)) ? ' s="1"' : '';
        const celulas = (Array.isArray(linha) ? linha : []).map((v, c) => {
          const ref = coluna(c) + (r + 1);
          if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${estilo}><v>${v}</v></c>`;
          if (v instanceof Date && !isNaN(v.getTime())) {
            // numero de serie do Excel: dias desde 1899-12-30, pela data local
            const serie = Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()) / 86400000 + 25569;
            return `<c r="${ref}" s="2"><v>${serie}</v></c>`;
          }
          if (v && typeof v === 'object' && 'texto' in v) {
            const texto = v.texto === null || v.texto === undefined ? '' : String(v.texto);
            if (!/^https?:\/\//i.test(String(v.link || ''))) {
              return texto ? `<c r="${ref}" t="inlineStr"${estilo}><is><t xml:space="preserve">${xml(texto)}</t></is></c>` : '';
            }
            links.push({ ref, link: String(v.link) });
            return `<c r="${ref}" t="inlineStr" s="3"><is><t xml:space="preserve">${xml(texto || v.link)}</t></is></c>`;
          }
          if (v === null || v === undefined || v === '') return estilo ? `<c r="${ref}"${estilo}/>` : '';
          return `<c r="${ref}" t="inlineStr"${estilo}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
        }).join('');
        return `<row r="${r + 1}">${celulas}</row>`;
      }).join('');

      const congelar = nCabecalho > 0
        ? `<sheetViews><sheetView workbookViewId="0"${k === 0 ? ' tabSelected="1"' : ''}><pane ySplit="${nCabecalho}" topLeftCell="A${nCabecalho + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
        : '';
      const cols = larguras.length > 0
        ? '<cols>' + larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Number(w) || 10}" customWidth="1"/>`).join('') + '</cols>'
        : '';
      const merge = mesclas.length > 0
        ? `<mergeCells count="${mesclas.length}">` + mesclas.map(m => `<mergeCell ref="${xml(m)}"/>`).join('') + '</mergeCells>'
        : '';
      const hiperlinks = links.length > 0
        ? '<hyperlinks>' + links.map((h, i) => `<hyperlink ref="${h.ref}" r:id="rId${i + 1}"/>`).join('') + '</hyperlinks>'
        : '';
      const n = k + 1;
      arquivos.push([`xl/worksheets/sheet${n}.xml`,
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        congelar + cols + `<sheetData>${linhasXml}</sheetData>` + merge + hiperlinks +
        '</worksheet>']);
      if (links.length > 0) {
        arquivos.push([`xl/worksheets/_rels/sheet${n}.xml.rels`,
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          links.map((h, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(h.link)}" TargetMode="External"/>`).join('') +
          '</Relationships>']);
      }
      return { n, nome: nomeUnico(o.nomeAba) };
    });

    const comuns = [
      ['[Content_Types].xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        folhas.map(f => `<Override PartName="/xl/worksheets/sheet${f.n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>'],
      ['_rels/.rels',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'],
      ['xl/workbook.xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' + folhas.map(f => `<sheet name="${xml(f.nome)}" sheetId="${f.n}" r:id="rId${f.n}"/>`).join('') + '</sheets>' +
        '</workbook>'],
      ['xl/_rels/workbook.xml.rels',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        folhas.map(f => `<Relationship Id="rId${f.n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${f.n}.xml"/>`).join('') +
        `<Relationship Id="rId${folhas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        '</Relationships>'],
      ['xl/styles.xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
        '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
        '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        '</styleSheet>']
    ];
    return this._zipSemCompressao(comuns.concat(arquivos));
  },

  // ===========================================================================
  // Exportação: cada cartão (e cada seção do relatório) baixa os seus dados em
  // CSV/XLSX e a sua imagem em PNG; o relatório inteiro sai em XLSX (uma aba por
  // cartão) e em HTML autônomo. Os dados vêm do que está na tela: as <table> do
  // cartão e, nos gráficos (que são <div>), o atributo data-dados que cartaoHTML
  // grava. Assim o arquivo bate sempre com o que o usuário está vendo.
  // ===========================================================================

  // Texto de uma célula → número quando é só número ("12", "3,5", "4.030", "−2");
  // o resto (inclusive "3 (25%)") continua texto.
  _valorDaCelula: function (texto) {
    const t = String(texto || '').replace(/\s+/g, ' ').trim();
    if (t === '' || t === '—' || t === '–' || t === '-') return '';
    const m = t.replace(/−/g, '-');
    if (/^-?\d+$/.test(m)) return parseInt(m, 10);
    if (/^-?\d+[.,]\d+$/.test(m)) return parseFloat(m.replace(',', '.'));
    if (/^-?\d+(?:[.,]\d+)?%$/.test(m)) return t;
    return t;
  },

  // Linhas de uma <table> como na tela: colspan vira células vazias à direita,
  // linhas e elementos marcados com .no-print/.lm-nao-exportar ficam de fora.
  linhasDaTabela: function (tabela) {
    if (!tabela) return [];
    const linhas = [];
    tabela.querySelectorAll('tr').forEach(tr => {
      if (tr.closest('table') !== tabela) return;                 // tabela aninhada
      if (tr.classList.contains('lm-nao-exportar') || tr.style.display === 'none') return;
      const linha = [];
      Array.from(tr.children).forEach(td => {
        if (!/^T[HD]$/.test(td.tagName) || td.classList.contains('lm-nao-exportar')) return;
        const copia = td.cloneNode(true);
        copia.querySelectorAll('.no-print, .lm-nao-exportar, button, select, script, style').forEach(e => e.remove());
        // quebras visuais (<br>, <div>) viram espaço, não texto colado
        copia.querySelectorAll('br').forEach(b => b.replaceWith(' '));
        copia.querySelectorAll('div').forEach(d => d.prepend(' '));
        linha.push(this._valorDaCelula(copia.textContent));
        const span = parseInt(td.getAttribute('colspan'), 10) || 1;
        for (let k = 1; k < span; k++) linha.push('');
      });
      if (linha.some(v => v !== '')) linhas.push(linha);
    });
    return linhas;
  },

  // Blocos exportáveis dentro de `raiz`, na ordem da página: { titulo, linhas }.
  // Cada <table> e cada [data-dados] fora de tabela é um bloco; o título é o do
  // cartão onde está (data-titulo), ou o `tituloPadrao`.
  blocosExportaveis: function (raiz, tituloPadrao) {
    if (!raiz) return [];
    const blocos = [];
    const vistos = new Set();
    const candidatos = [];
    if (raiz.matches && (raiz.matches('table') || raiz.matches('[data-dados]'))) candidatos.push(raiz);
    raiz.querySelectorAll('table, [data-dados]').forEach(e => candidatos.push(e));
    candidatos.forEach(el => {
      if (vistos.has(el)) return;
      if (el.closest('.lm-nao-exportar')) return;
      if (el.tagName === 'TABLE' && el.parentElement && el.parentElement.closest('table')) return;
      vistos.add(el);
      let linhas = [];
      if (el.hasAttribute('data-dados')) {
        try { linhas = JSON.parse(el.getAttribute('data-dados')) || []; } catch (e) { linhas = []; }
        // um gráfico com data-dados não precisa da <table> de dentro, se houver
        el.querySelectorAll('table').forEach(t => vistos.add(t));
      } else {
        linhas = this.linhasDaTabela(el);
      }
      if (!linhas.length) return;
      blocos.push({ titulo: this._tituloDoBloco(el, tituloPadrao), linhas });
    });
    return blocos;
  },

  // Nome de uma tabela/gráfico: o do cartão (data-titulo), mais o subtítulo da
  // tabela (data-subtitulo); sem cartão, o da seção onde está.
  _tituloDoBloco: function (el, tituloPadrao) {
    const dono = el.closest('[data-titulo]');
    let t = dono && dono.getAttribute('data-titulo');
    if (!t) {
      const sec = el.closest('.collapsible-content');
      const cab = sec && sec.previousElementSibling && sec.previousElementSibling.classList.contains('collapsible-header') ? sec.previousElementSibling : null;
      t = cab ? (cab.querySelector('h3') || cab).textContent.replace(/\s+/g, ' ').trim() : '';
    }
    const sub = el.getAttribute && el.getAttribute('data-subtitulo');
    return (t || tituloPadrao || 'Dados') + (sub ? ' — ' + sub : '');
  },

  // CSV para o Excel em português: ponto e vírgula, vírgula decimal e BOM UTF-8
  // (sem o BOM o Excel lê os acentos como Latin-1).
  csvDeLinhas: function (linhas) {
    const cel = (v) => {
      if (v === null || v === undefined) return '';
      if (v instanceof Date) return v.toLocaleDateString('pt-BR');
      if (typeof v === 'object' && 'texto' in v) v = v.texto;
      if (typeof v === 'number') return String(v).replace('.', ',');
      const t = String(v);
      return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    return '﻿' + (linhas || []).map(l => (l || []).map(cel).join(';')).join('\r\n') + '\r\n';
  },

  // Blocos → uma aba só (o CSV, ou o XLSX de um cartão): título em negrito e uma
  // linha em branco entre blocos, quando há mais de um.
  _linhasDeBlocos: function (blocos) {
    if (blocos.length === 1) return { linhas: blocos[0].linhas, titulos: [] };
    const linhas = [], titulos = [];
    blocos.forEach((b, i) => {
      if (i > 0) linhas.push([]);
      titulos.push(linhas.length);
      linhas.push([b.titulo]);
      b.linhas.forEach(l => linhas.push(l));
    });
    return { linhas, titulos };
  },

  nomeDeArquivo: function (texto, padrao = 'relatorio') {
    const t = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 70);
    return t || padrao;
  },

  // Baixa `dados` (string, Uint8Array ou Blob) com o nome dado, pela página `doc`.
  baixarArquivo: function (doc, nome, dados, tipo) {
    const d = doc || document;
    const blob = dados instanceof Blob ? dados : new Blob([dados], { type: tipo || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = d.createElement('a');
    a.href = url;
    a.download = nome;
    a.style.display = 'none';
    (d.body || d.documentElement).appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },

  MIME_XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

  // Imagem PNG de um elemento como está na tela. O clone leva os estilos
  // calculados de cada nó (inline) para dentro de um <foreignObject> SVG, que o
  // Chrome desenha num <canvas> sem "sujar" a origem. Botões e controles saem.
  imagemDoElemento: function (el, escala = 2) {
    return new Promise((resolve, reject) => {
      try {
        const doc = el.ownerDocument;
        const win = doc.defaultView;
        const caixa = el.getBoundingClientRect();
        const largura = Math.ceil(el.scrollWidth || caixa.width);
        const altura = Math.ceil(el.scrollHeight || caixa.height);
        const clone = el.cloneNode(true);
        const origem = [el].concat(Array.from(el.querySelectorAll('*')));
        const copia = [clone].concat(Array.from(clone.querySelectorAll('*')));
        origem.forEach((o, i) => {
          const c = copia[i];
          if (!c || !c.style) return;
          const cs = win.getComputedStyle(o);
          let css = '';
          for (let k = 0; k < cs.length; k++) {
            const prop = cs[k];
            css += `${prop}:${cs.getPropertyValue(prop)};`;
          }
          c.setAttribute('style', css);
          if (o.tagName === 'INPUT' || o.tagName === 'SELECT') c.setAttribute('value', o.value);
        });
        clone.querySelectorAll('.lm-exportar, .no-print, button').forEach(e => e.remove());
        clone.style.margin = '0';
        clone.style.width = largura + 'px';
        clone.style.height = 'auto';
        clone.style.maxHeight = 'none';
        clone.style.overflow = 'visible';
        clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
        const html = new XMLSerializer().serializeToString(clone);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}"><foreignObject x="0" y="0" width="100%" height="100%">${html}</foreignObject></svg>`;
        const img = new win.Image();
        img.onload = () => {
          const canvas = doc.createElement('canvas');
          canvas.width = largura * escala;
          canvas.height = altura * escala;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(escala, escala);
          ctx.drawImage(img, 0, 0);
          canvas.toBlob(b => b ? resolve(b) : reject(new Error('Falha ao gerar a imagem')), 'image/png');
        };
        img.onerror = () => reject(new Error('Falha ao desenhar o cartão'));
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      } catch (e) { reject(e); }
    });
  },

  // Exporta `alvo` (cartão ou conteúdo de seção) no formato pedido.
  exportarElemento: async function (doc, alvo, formato, titulo, prefixo) {
    const nome = this.nomeDeArquivo((prefixo ? prefixo + ' ' : '') + (titulo || 'dados'));
    if (formato === 'png') {
      const blob = await this.imagemDoElemento(alvo);
      this.baixarArquivo(doc, nome + '.png', blob, 'image/png');
      return true;
    }
    const blocos = this.blocosExportaveis(alvo, titulo);
    if (!blocos.length) return false;
    if (formato === 'csv') {
      this.baixarArquivo(doc, nome + '.csv', this.csvDeLinhas(this._linhasDeBlocos(blocos).linhas), 'text/csv;charset=utf-8');
    } else if (formato === 'csv-analise') {
      // um bloco: CSV direto; vários: um .zip com um CSV por bloco
      if (blocos.length === 1) this.baixarArquivo(doc, nome + '.csv', this.csvParaAnalise(this.tabelaDeAnalise(blocos[0].linhas)), 'text/csv;charset=utf-8');
      else this.baixarArquivo(doc, nome + '.zip', this.pacoteDeDados(alvo, [], [['Parte', titulo || '']]), 'application/zip');
    } else if (formato === 'md') {
      const md = blocos.map((b, i) => (blocos.length > 1 || i === 0 ? `### ${b.titulo}\n\n` : '') + this.tabelaMarkdown(b.linhas)).join('\n\n') + '\n';
      this.baixarArquivo(doc, nome + '.md', md, 'text/markdown;charset=utf-8');
    } else {
      const { linhas, titulos } = this._linhasDeBlocos(blocos);
      const bytes = this.pastaXlsx([{ nomeAba: titulo || 'Dados', linhas, cabecalho: blocos.length === 1 ? 1 : 0, titulos }]);
      this.baixarArquivo(doc, nome + '.xlsx', bytes, this.MIME_XLSX);
    }
    return true;
  },

  // ---- Dados para análise (pandas, R, Colab) e Markdown (para IA) ----

  // Tabela da tela → tabela "arrumada" para análise: uma linha de cabeçalho com
  // nomes únicos, colunas "12%" viram número 12 (nome com "(%)") e colunas
  // "3 (25%)" viram duas colunas numéricas (contagem e %).
  tabelaDeAnalise: function (linhas) {
    if (!Array.isArray(linhas) || !linhas.length) return [];
    const larg = Math.max(...linhas.map(l => (l || []).length));
    const pad = (l) => { const r = (l || []).slice(); while (r.length < larg) r.push(''); return r; };
    const corpo = linhas.slice(1).map(pad);
    const usados = {};
    const cab = pad(linhas[0]).map((v, i) => {
      const b = String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim() || (i === 0 ? 'item' : 'coluna_' + (i + 1));
      let k = b, j = 2;
      while (usados[k]) k = b + '_' + (j++);
      usados[k] = true;
      return k;
    });
    // células compostas da tela → várias colunas numéricas; uma coluna só é
    // desmontada quando todas as células cheias seguem o mesmo padrão (um número
    // solto, como o 0 das faixas vazias, entra na 1ª parte)
    const N = '([+\\-−]?\\d+(?:[.,]\\d+)?)';
    const PADROES = [
      { re: new RegExp(`^${N}\\s*\\(${N}\\s*%\\)\\s*Σ\\s*${N}\\s*·\\s*μ\\s*${N}$`), partes: ['', ' (%)', ' Σ', ' μ'] },
      { re: new RegExp(`^${N}\\s*\\(${N}\\s*%\\)$`), partes: ['', ' (%)'] },
      { re: new RegExp(`^${N}\\s+de\\s+${N}\\s+${N}\\s*%$`), partes: ['', ' (total)', ' (%)'] },
      { re: new RegExp(`^[▲▼]?\\s*${N}\\s*%$`), partes: [' (%)'] }
    ];
    const SOLTO = new RegExp(`^${N}$`);
    const num = (t) => parseFloat(String(t).replace('−', '-').replace(',', '.'));
    const vazio = (v) => v === '' || v === null || v === undefined;
    const outCab = [], cols = [];
    cab.forEach((n, i) => {
      const vals = corpo.map(l => l[i]);
      const cheios = vals.filter(v => !vazio(v) && typeof v !== 'number').map(v => String(v).replace(/\s+/g, ' ').trim());
      const pad = cheios.length ? PADROES.find(pd => cheios.every(t => pd.re.test(t) || SOLTO.test(t))) : null;
      if (corpo.length && vals.every(vazio)) return;   // coluna só visual (barras)
      if (!pad || !cheios.some(t => pad.re.test(t))) { outCab.push(n); cols.push(vals); return; }
      pad.partes.forEach((suf, k) => {
        outCab.push(suf === ' (%)' && /%/.test(n) ? n : n + suf);
        cols.push(vals.map(v => {
          if (vazio(v)) return '';
          // número solto: é a 1ª parte; com 0, a porcentagem também é 0
          const t = String(v).replace(/\s+/g, ' ').trim();
          const m = typeof v === 'number' ? null : pad.re.exec(t);
          if (m) return num(m[k + 1]);
          const x = typeof v === 'number' ? v : num(t);
          return k === 0 ? x : (x === 0 && suf === ' (%)' ? 0 : '');
        }));
      });
    });
    return [outCab].concat(corpo.map((_, r) => cols.map(c => c[r])));
  },

  // CSV no padrão das ferramentas de análise: vírgula, ponto decimal, UTF-8 sem
  // BOM, datas ISO (pandas.read_csv / readr::read_csv leem sem opção nenhuma).
  csvParaAnalise: function (linhas) {
    const cel = (v) => {
      if (v === null || v === undefined) return '';
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      if (typeof v === 'object' && 'texto' in v) v = v.texto;
      if (typeof v === 'number') return isFinite(v) ? String(v) : '';
      const t = String(v);
      return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    return (linhas || []).map(l => (l || []).map(cel).join(',')).join('\n') + '\n';
  },

  // Pacote .zip para análise: um CSV por tabela do relatório (e por extra) e um
  // LEIA-ME.md com o índice, as colunas e como ler no pandas/R.
  pacoteDeDados: function (raiz, extras, sobre, markdown) {
    const tabelas = this.blocosExportaveis(raiz, 'Dados').map(b => ({ titulo: b.titulo, linhas: b.linhas }));
    (extras || []).forEach(x => { if (x && Array.isArray(x.linhas) && x.linhas.length) tabelas.push({ titulo: x.nomeAba, linhas: x.linhas }); });
    const arquivos = [];
    const indice = [];
    const nomes = {};
    tabelas.forEach((t, i) => {
      const dados = this.tabelaDeAnalise(t.linhas);
      if (dados.length < 2) return;
      let base = String(i + 1).padStart(2, '0') + '_' + this.nomeDeArquivo(t.titulo, 'tabela').toLowerCase();
      while (nomes[base]) base += '_';
      nomes[base] = true;
      arquivos.push(['dados/' + base + '.csv', this.csvParaAnalise(dados)]);
      indice.push(`| \`dados/${base}.csv\` | ${this._celulaMd(t.titulo)} | ${dados.length - 1} | ${this._celulaMd(dados[0].join(', '))} |`);
    });
    const leia = [
      '# Dados do relatório — Lattes Metrics', '',
      ...(sobre || []).map(([k, v]) => `- **${k}:** ${v instanceof Date ? v.toISOString().slice(0, 10) : String(v)}`), '',
      '## Formato', '',
      'Um CSV por tabela do relatório, na ordem em que aparecem: separador vírgula, ponto decimal, UTF-8, uma linha de cabeçalho. Células vazias = sem dado. Colunas de porcentagem têm "(%)" no nome e valor numérico (12.5 = 12,5%).', '',
      '```python',
      'import pandas as pd, glob',
      "tabelas = {f: pd.read_csv(f) for f in sorted(glob.glob('dados/*.csv'))}",
      "pubs = pd.read_csv('dados/NN_lista_de_publicacoes.csv')  # troque NN pelo número do índice",
      '```', '',
      '```r',
      "pubs <- readr::read_csv('dados/NN_lista_de_publicacoes.csv')",
      '```', '',
      '## Arquivos', '',
      '| Arquivo | Tabela | Linhas | Colunas |', '|---|---|---|---|',
      ...indice, ''
    ].join('\n');
    const lista = [['LEIA-ME.md', leia]];
    if (markdown) lista.push(['relatorio.md', markdown]);
    return this._zipSemCompressao(lista.concat(arquivos));
  },

  _celulaMd: function (v) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'object' && 'texto' in v) v = v.texto;
    return String(v).replace(/\s+/g, ' ').trim().replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
  },

  // Tabela em Markdown (GFM): a 1ª linha vira cabeçalho.
  tabelaMarkdown: function (linhas) {
    if (!Array.isArray(linhas) || !linhas.length) return '';
    const larg = Math.max(1, ...linhas.map(l => (l || []).length));
    const fila = (l) => { const r = (l || []).map(v => this._celulaMd(v)); while (r.length < larg) r.push(''); return '| ' + r.join(' | ') + ' |'; };
    return [fila(linhas[0]), '|' + ' --- |'.repeat(larg)].concat(linhas.slice(1).map(fila)).join('\n');
  },

  // Relatório inteiro em Markdown, para colar numa IA ou num caderno: capítulos
  // (##), seções (###), cartões (####) e cada tabela/gráfico como tabela GFM.
  markdownDoRelatorio: function (raiz, opcoes = {}) {
    const out = [`# ${opcoes.titulo || 'Relatório'}`, ''];
    (opcoes.sobre || []).forEach(([k, v]) => out.push(`- **${k}:** ${v instanceof Date ? v.toLocaleDateString('pt-BR') : String(v)}`));
    if ((opcoes.sobre || []).length) out.push('');
    if (!raiz) return out.join('\n');
    const pular = new Set();
    let ultimoCartao = null, ultimaSecao = null;
    raiz.querySelectorAll('.lm-capitulo, .collapsible-header, .lm-aval-leitura, table, [data-dados]').forEach(el => {
      if (pular.has(el) || el.closest('.lm-nao-exportar, .lm-menu-exportar')) return;
      if (el.classList.contains('lm-capitulo')) {
        const n = el.querySelector('.lm-capitulo-num'), t = el.querySelector('.lm-capitulo-titulo'), q = el.querySelector('.lm-capitulo-pergunta');
        out.push(`## ${n ? n.textContent.trim() + '. ' : ''}${t ? t.textContent.trim() : ''}`, '');
        if (q && q.textContent.trim()) out.push(`*${q.textContent.trim()}*`, '');
        ultimoCartao = null;
        return;
      }
      if (el.classList.contains('collapsible-header')) {
        const h = el.querySelector('h3');
        ultimaSecao = (h || el).textContent.replace(/\s+/g, ' ').trim();
        out.push(`### ${ultimaSecao}`, '');
        ultimoCartao = null;
        return;
      }
      if (el.classList.contains('lm-aval-leitura')) {
        Array.from(el.children).forEach(d => {
          const rot = d.firstElementChild ? d.firstElementChild.textContent.trim() : '';
          const c = d.cloneNode(true);
          c.querySelectorAll('br').forEach(b => b.replaceWith('; '));
          const txt = c.textContent.replace(rot, '').replace(/\s+/g, ' ').trim();
          if (rot || txt) out.push(`- **${rot}:** ${txt}`);
        });
        out.push('');
        return;
      }
      if (el.tagName === 'TABLE' && el.parentElement && el.parentElement.closest('table')) return;
      let linhas;
      if (el.hasAttribute('data-dados')) {
        try { linhas = JSON.parse(el.getAttribute('data-dados')) || []; } catch (e) { linhas = []; }
        el.querySelectorAll('table').forEach(t => pular.add(t));
      } else {
        linhas = this.linhasDaTabela(el);
      }
      if (!linhas.length) return;
      const dono = el.closest('[data-titulo]');
      const titulo = dono && dono.getAttribute('data-titulo');
      if (titulo && dono !== ultimoCartao && titulo !== ultimaSecao) out.push(`#### ${titulo}`, '');
      ultimoCartao = dono;
      const sub = el.getAttribute('data-subtitulo');
      if (sub) out.push(`**${sub}**`, '');
      out.push(this.tabelaMarkdown(linhas), '');
    });
    (opcoes.extras || []).forEach(x => {
      if (x && Array.isArray(x.linhas) && x.linhas.length) out.push(`### ${x.nomeAba}`, '', this.tabelaMarkdown(x.linhas), '');
    });
    out.push('---', '', `Gerado por Lattes Metrics em ${new Date().toLocaleDateString('pt-BR')}. ${opcoes.rodape || ''}`.trim(), '');
    return out.join('\n');
  },

  // Uma aba por bloco exportável de `raiz` (o relatório inteiro), mais as `extras`
  // ([{ nomeAba, linhas, cabecalho }], como as listas que não estão em tabela) e
  // uma aba "Sobre" no início com `sobre` ([[rótulo, valor], ...]).
  pastaDoRelatorio: function (raiz, extras, sobre) {
    const abas = [];
    if (Array.isArray(sobre) && sobre.length) {
      abas.push({ nomeAba: 'Sobre', linhas: [['Relatório', '']].concat(sobre), cabecalho: 0, titulos: [0], larguras: [28, 80] });
    }
    this.blocosExportaveis(raiz, 'Dados').forEach(b => {
      abas.push({ nomeAba: b.titulo, linhas: b.linhas, cabecalho: 1 });
    });
    (extras || []).forEach(x => { if (x && Array.isArray(x.linhas) && x.linhas.length) abas.push(x); });
    return this.pastaXlsx(abas);
  },

  // Botão ⤓ (CSV, XLSX, PNG) no cabeçalho de cada cartão e de cada seção do
  // relatório dentro de `raiz`. Os cartões são redesenhados pelos filtros, por
  // isso um MutationObserver repõe o botão. `prefixo` entra no nome do arquivo
  // (o nome do pesquisador ou do grupo).
  ligarExportacoes: function (raiz, opcoes = {}) {
    if (!raiz || raiz.__jcrExportacoes) return;
    raiz.__jcrExportacoes = true;
    const doc = raiz.ownerDocument || raiz;
    const prefixo = () => (typeof opcoes.prefixo === 'function' ? opcoes.prefixo() : opcoes.prefixo) || '';
    const botao = '<button type="button" class="lm-exportar no-print" title="Exportar: Excel, CSV, Markdown ou imagem (PNG)" style="border: 1px solid #ddd; background: #fff; color: #555; border-radius: 6px; padding: 0 7px; font-size: 12px; line-height: 20px; cursor: pointer; font-weight: normal; margin-left: 6px; flex: 0 0 auto;">⤓</button>';

    const alvoDoBotao = (b) => {
      const sec = b.closest('.collapsible-header');
      if (sec) return { alvo: sec.nextElementSibling, titulo: (sec.querySelector('h3') || sec).textContent.trim() };
      const cartao = b.closest('.lm-cartao, [data-exportar-alvo]');
      return { alvo: cartao, titulo: cartao && (cartao.getAttribute('data-titulo') || '').trim() };
    };

    const colocar = () => {
      raiz.querySelectorAll('.lm-cartao > .lm-cartao-cab, .collapsible-header, [data-exportar-alvo] > .lm-exportar-lugar').forEach(cab => {
        if (cab.querySelector(':scope > .lm-exportar')) return;
        if (cab.closest('.lm-nao-exportar')) return;
        const icone = cab.querySelector(':scope > .toggle-icon');
        const tmp = doc.createElement('span');
        tmp.innerHTML = botao;
        const b = tmp.firstChild;
        // no cabeçalho de seção, encostado no ▾ à direita
        if (cab.classList.contains('collapsible-header')) { b.style.marginLeft = 'auto'; b.style.marginRight = '10px'; }
        if (icone) cab.insertBefore(b, icone);
        else cab.appendChild(b);
      });
    };
    colocar();
    let agendado = null;
    new (doc.defaultView || window).MutationObserver(() => {
      if (agendado) return;
      agendado = setTimeout(() => { agendado = null; colocar(); }, 60);
    }).observe(raiz, { childList: true, subtree: true });

    let menu = null;
    const fechar = () => { if (menu) { menu.remove(); menu = null; } };
    doc.addEventListener('click', async (e) => {
      const item = e.target.closest && e.target.closest('[data-lm-formato]');
      if (item && menu && menu.contains(item)) {
        e.preventDefault(); e.stopPropagation();
        const { alvo, titulo } = menu.__alvo;
        const formato = item.getAttribute('data-lm-formato');
        fechar();
        try {
          // seção recolhida e gerada sob demanda: abre antes de exportar
          if (alvo && opcoes.antesDeExportar) await opcoes.antesDeExportar(alvo);
          const ok = await this.exportarElemento(doc, alvo, formato, titulo, prefixo());
          if (!ok) (doc.defaultView || window).alert('Esta parte não tem tabela para exportar. Use a imagem (PNG).');
        } catch (err) {
          (doc.defaultView || window).alert('Não foi possível exportar: ' + (err && err.message ? err.message : err));
        }
        return;
      }
      const b = e.target.closest && e.target.closest('.lm-exportar');
      if (!b || !raiz.contains(b)) { if (menu && !menu.contains(e.target)) fechar(); return; }
      // o clique não pode abrir/fechar o cartão nem a seção
      e.preventDefault(); e.stopPropagation();
      fechar();
      const destino = alvoDoBotao(b);
      if (!destino.alvo) return;
      menu = doc.createElement('div');
      menu.className = 'lm-menu-exportar no-print';
      menu.__alvo = destino;
      const r = b.getBoundingClientRect();
      const win = doc.defaultView || window;
      menu.style.cssText = `position: absolute; z-index: 2147483000; top: ${r.bottom + win.scrollY + 4}px; left: ${Math.max(8, r.right + win.scrollX - 170)}px; width: 170px; background: #fff; border: 1px solid #ddd; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,0.15); padding: 4px; font: 13px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #333;`;
      const opc = (f, t, d) => `<div data-lm-formato="${f}" title="${d}" style="padding: 6px 10px; border-radius: 6px; cursor: pointer;" onmouseover="this.style.background='#f4f5f7'" onmouseout="this.style.background=''">${t}</div>`;
      menu.innerHTML = opc('xlsx', 'Excel (.xlsx)', 'Planilha com os dados desta parte')
        + opc('csv', 'CSV para Excel (.csv)', 'Ponto e vírgula e vírgula decimal: abre direto no Excel em português')
        + opc('csv-analise', 'CSV para análise', 'Vírgula, ponto decimal, porcentagens como número: pandas, R, Colab')
        + opc('md', 'Markdown (.md)', 'Tabela em texto, para colar numa IA ou num documento')
        + opc('png', 'Imagem (.png)', 'Figura para slides e relatórios');
      (doc.body || doc.documentElement).appendChild(menu);
    }, true);
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });
  },

  // HTML autônomo do relatório: o documento atual, com todas as seções abertas,
  // sem botões, menus nem scripts, e com o valor atual dos campos. Abre em
  // qualquer navegador, sem a extensão.
  htmlAutonomo: function (doc) {
    const raiz = doc.documentElement.cloneNode(true);
    // valores digitados (períodos, filtros) não estão nos atributos
    const vivos = doc.querySelectorAll('input, select, textarea');
    const copias = raiz.querySelectorAll('input, select, textarea');
    vivos.forEach((v, i) => {
      const c = copias[i];
      if (!c) return;
      if (v.type === 'checkbox' || v.type === 'radio') { if (v.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked'); }
      else if (v.tagName === 'SELECT') Array.from(c.options).forEach((o, k) => { if (k === v.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
      else c.setAttribute('value', v.value);
      c.setAttribute('disabled', '');
    });
    raiz.querySelectorAll('script, .lm-exportar, .lm-menu-exportar, dialog, .no-print, button').forEach(e => e.remove());
    raiz.querySelectorAll('.collapsible-content').forEach(c => { c.style.display = ''; });
    raiz.querySelectorAll('details').forEach(d => d.setAttribute('open', ''));
    raiz.querySelectorAll('[onclick], [onmouseover], [onmouseout]').forEach(e => {
      e.removeAttribute('onclick'); e.removeAttribute('onmouseover'); e.removeAttribute('onmouseout');
    });
    const cab = raiz.querySelector('head');
    if (cab && !cab.querySelector('meta[charset]')) cab.insertAdjacentHTML('afterbegin', '<meta charset="UTF-8">');
    if (cab) cab.insertAdjacentHTML('beforeend', '<style>.collapsible-content{display:block!important}.lm-redimensionavel{max-height:none!important}</style>');
    return '<!DOCTYPE html>\n' + raiz.outerHTML;
  },

  // Zip minimo, sem compressao: [[nome, texto], ...] → Uint8Array.
  _zipSemCompressao: function (arquivos) {
    const enc = new TextEncoder();
    if (!this._tabelaCrc) {
      this._tabelaCrc = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        this._tabelaCrc[n] = c >>> 0;
      }
    }
    const crc32 = (bytes) => {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < bytes.length; i++) c = this._tabelaCrc[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    };
    const DATA_DOS = (0 << 9) | (1 << 5) | 1; // 1980-01-01: a data nao importa ao Excel

    const partes = [];
    const central = [];
    let deslocamento = 0;
    for (const [nome, texto] of arquivos) {
      const nomeB = enc.encode(nome);
      const dados = enc.encode(texto);
      const crc = crc32(dados);

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034B50, true);
      local.setUint16(4, 20, true);          // versao necessaria
      local.setUint16(6, 0x0800, true);      // nomes em UTF-8
      local.setUint16(8, 0, true);           // metodo: store
      local.setUint16(10, 0, true);
      local.setUint16(12, DATA_DOS, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, dados.length, true);
      local.setUint32(22, dados.length, true);
      local.setUint16(26, nomeB.length, true);
      local.setUint16(28, 0, true);

      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014B50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint16(10, 0, true);
      cd.setUint16(12, 0, true);
      cd.setUint16(14, DATA_DOS, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, dados.length, true);
      cd.setUint32(24, dados.length, true);
      cd.setUint16(28, nomeB.length, true);
      cd.setUint32(42, deslocamento, true);

      partes.push(new Uint8Array(local.buffer), nomeB, dados);
      central.push(new Uint8Array(cd.buffer), nomeB);
      deslocamento += 30 + nomeB.length + dados.length;
    }

    const tamanhoCentral = central.reduce((s, p) => s + p.length, 0);
    const fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054B50, true);
    fim.setUint16(8, arquivos.length, true);
    fim.setUint16(10, arquivos.length, true);
    fim.setUint32(12, tamanhoCentral, true);
    fim.setUint32(16, deslocamento, true);

    const todas = partes.concat(central, [new Uint8Array(fim.buffer)]);
    const saida = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
    let pos = 0;
    for (const p of todas) { saida.set(p, pos); pos += p.length; }
    return saida;
  }
};
