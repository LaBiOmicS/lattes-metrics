// Private metrics have been moved to private_tools.js
let COLORS = window.LMReportUtils.COLORS;
let GRAPH_COLORS = window.LMReportUtils.GRAPH_COLORS;


let observer;
const observerConfig = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['original-title', 'cvuri']
};

// "Opções e Filtros" abre recolhido; os demais blocos, abertos. O clique grava a escolha.
let jcrTablesState = { publicacoes: false, citacoes: false, orientacoes: false, patentes: false, eventos: false, graficos: false };
// Secoes do CV recolhidas pelo usuario (clique no titulo). Chave = id da ancora da secao,
// que e estavel entre curriculos, entao o estado vale para os proximos CVs abertos.
let jcrSectionsCollapsed = {};
// "Lembrar os filtros de exibicao" (dialogo de opcoes); lido do que foi gravado.
let lembrarFiltrosAtual = true;

async function saveSettings() {
  const rankInputVal = parseInt(document.getElementById('target-author-rank-input')?.value);
  const settings = {
    highJcr: parseFloat(document.getElementById('high-jcr-input')?.value) || 7,
    lowJcr: parseFloat(document.getElementById('low-jcr-input')?.value) || 1.5,
    customYears: (() => { const v = parseInt(document.getElementById('custom-year-input')?.value, 10); return isNaN(v) || v < 0 ? 1 : v; })(),
    lembrarFiltros: lembrarFiltrosAtual,
    targetAuthorRank: !isNaN(rankInputVal) ? rankInputVal : 1,
    colors: {
      high: document.getElementById('color-jcr-high')?.value || COLORS.highJcr,
      mid: document.getElementById('color-jcr-mid')?.value || COLORS.midJcr,
      low: document.getElementById('color-jcr-low')?.value || COLORS.lowJcr,
      none: document.getElementById('color-jcr-none')?.value || COLORS.noJcr
    },
    toggles: {
      disableReport: document.getElementById('toggle-disable-report')?.checked ?? false,
      disableExtraInfo: document.getElementById('toggle-disable-extra-info')?.checked ?? false,
      tables: jcrTablesState,
      sectionsCollapsed: { ...jcrSectionsCollapsed },
      jcr: {
        high: document.getElementById('toggle-jcr-high')?.checked ?? true,
        mid: document.getElementById('toggle-jcr-mid')?.checked ?? true,
        low: document.getElementById('toggle-jcr-low')?.checked ?? true,
        none: document.getElementById('toggle-jcr-none')?.checked ?? true
      },
      period: document.querySelector('input[name="toggle-period"]:checked')?.value || 'all',
      author: {
        first: document.getElementById('toggle-author-first')?.checked ?? true,
        last: document.getElementById('toggle-author-last')?.checked ?? true,
        others: document.getElementById('toggle-author-others')?.checked ?? true,
        gc: document.getElementById('toggle-author-gc')?.checked ?? true
      }
    }
  };

  // Mescla (salvarOpcoes), nunca sobrescreve: a chave também guarda o que o painel
  // não conhece (métricas, consulta online, autoavaliação, gráficos, IA, lembrete),
  // e um set() inteiro apagava tudo isso a cada mudança de filtro.
  try {
    await window.LMReportUtils.salvarOpcoes(settings);
  } catch (e) {
    console.warn('[Lattes Metrics] Exception saving settings', e);
  }
}

async function loadSettings() {
  // LMReportUtils.lerOpcoes lê a chave e migra a das versões antigas
  try {
    const s = await window.LMReportUtils.lerOpcoes();
    return s && Object.keys(s).length ? s : null;
  } catch (e) {
    console.warn('[Lattes Metrics] Exception loading settings', e);
    return null;
  }
}

(async () => await main())();

async function main() {
  // Novo Lattes (busca-cv-lattes.cnpq.br): os dados vêm da API, não do HTML
  if (window.LattesMetricsNovo && window.LattesMetricsNovo.ativo()) return mainNovo();

  // attempt to get CV name and link from Lattes page
  const nameLink = window.LattesMetricsParser.lerIdentificacao(document);

  // check whether name and link were not found (if not this is not a CV Lattes!)
  if (!nameLink['name']) return;

  // maior titulacao concluida e o ano ({ nivel: 'D'|'M'|'E'|'G', ano }), para a
  // tabela de membros da equipe
  nameLink.titulacao = window.LattesMetricsParser.lerTitulacao(document);

  // Abort if this is the Capitcha page
  if (document.querySelector('.tituloCaptcha') || document.getElementById('idSecaoCaptcha')) {
    console.log('[Lattes Metrics] Captcha page detected. Aborting.');
    hideLoading(true); // Ensure it's hidden if somehow it was shown

    if (window.LMDBTools) {
      await window.LMDBTools.loadSettings();
      if (window.LMDBTools.isUnlocked) {
        const btn = document.createElement('div');
        btn.innerHTML = '🗄️';
        btn.title = 'Abrir Banco de Dados do Lattes Metrics';
        btn.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          font-size: 30px;
          cursor: pointer;
          background: #fff;
          border: 2px solid #1565C0;
          border-radius: 50%;
          width: 50px;
          height: 50px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 6px rgba(0,0,0,0.3);
          z-index: 999999;
          transition: transform 0.2s;
        `;
        btn.onmouseover = () => btn.style.transform = 'scale(1.1)';
        btn.onmouseout = () => btn.style.transform = 'scale(1)';
        btn.onclick = () => window.LMDBTools.viewDB();
        document.body.appendChild(btn);
      }
    }

    return;
  }

  // Success! Show loading message now that we know we are on a valid CV page
  showLoading();

  // Initial processing: antes, pede ao service worker as métricas dos periódicos
  // desta página (a base inteira não é injetada aqui).
  await precarregarPeriodicosDaPagina();
  processLattesPage(nameLink);

  // Consulta online ligada/desligada na ⚙: refaz a tabela do índice H sem recarregar.
  window.addEventListener('lm-consulta-online', () => {
    if (window.ultimoLattesInfo) atualizarHAbertos(nameLink, window.ultimoLattesInfo)
      .then(() => atualizarOds(nameLink, window.ultimoLattesInfo)).then(() => atualizarForaDoLattes(nameLink));
  });

  // Debounced processor
  const processDebounced = debounce(async () => {
    await precarregarPeriodicosDaPagina();
    processLattesPage(nameLink);
  }, 1000);

  // Initialize observer
  observer = new MutationObserver((mutations) => {
    // Only trigger if mutation is relevant (child list changes or JCR/CVURI attributes)
    const isRelevant = mutations.some(m => {
      if (m.target && m.target.closest && m.target.closest('.lattes-metrics-year-separator')) return false;
      return m.type === 'childList' ||
      (m.type === 'attributes' && (
        m.target.classList.contains('ajaxJCR') ||
        m.target.hasAttribute('cvuri') ||
        m.target.classList.contains('artigo-completo')
      ));
    });

    if (isRelevant) {
      processDebounced();
    }
  });

  const articlesDiv = document.getElementById('artigos-completos');
  if (articlesDiv) {
    observer.observe(articlesDiv, observerConfig);
  } else {
    // Fallback if articles div is not yet present - use body
    observer.observe(document.body, observerConfig);
  }
}

// ---------------------------------------------------------------------------
// Novo Lattes (busca-cv-lattes.cnpq.br/curriculo/<id>, 2026)
//
// A página é um aplicativo Angular: chega vazia e busca o CV na API pública do
// CNPq. Aqui buscamos os mesmos dados (LattesMetricsNovo / LattesMetricsApi) e os entregamos
// a processLattesPage no formato do Lattes antigo; daí em diante o painel, os
// relatórios e o banco são os mesmos. Os artigos são TODOS contados, mesmo os que
// a página ainda não desenhou; as marcações entram nos que já estão na tela e nos
// que forem aparecendo (o observador refaz quando surge artigo sem marcação).
// O aplicativo troca de CV sem recarregar: o endereço é vigiado.
// var (não let): main() roda antes desta linha ser avaliada
var cvNovo = null;

async function mainNovo() {
  const N = window.LattesMetricsNovo;
  let idEmUso = '';

  const esperarArea = async () => {
    for (let i = 0; i < 60 && !N.areaPrincipal(); i++) await new Promise(r => setTimeout(r, 500));
    return !!N.areaPrincipal();
  };

  const iniciar = async () => {
    const id = N.idAtual();
    if (id === idEmUso) return;
    idEmUso = id;
    cvNovo = null;
    window.cachedHAbertos = null;
    window.cachedForaLattes = null;
    window.cachedOds = null;
    if (window.LMDBTools) window.LMDBTools.currentCvData = null;
    const velho = document.getElementById('annotation-alert-div');
    if (velho) velho.remove();
    if (!id) return;
    showLoading();
    try {
      const bruto = await N.carregar(id);
      if (id !== N.idAtual()) return;
      const bio = window.LMBibliometrics;
      if (bio && typeof bio.precarregar === 'function') await bio.precarregar(N.itensParaMetricas(bruto));
      const d = N.dados(bruto);
      if (!d.nameLink.name) { hideLoading(true); return; }
      if (!(await esperarArea()) || id !== N.idAtual()) { hideLoading(true); return; }
      cvNovo = { id, bruto, nameLink: d.nameLink };
      await processLattesPage(d.nameLink);
    } catch (e) {
      console.warn('[Lattes Metrics] Novo Lattes: não foi possível ler o CV pela API.', e);
      hideLoading(true);
    }
  };

  window.addEventListener('lm-consulta-online', () => {
    if (cvNovo && window.ultimoLattesInfo) atualizarHAbertos(cvNovo.nameLink, window.ultimoLattesInfo)
      .then(() => atualizarOds(cvNovo.nameLink, window.ultimoLattesInfo)).then(() => atualizarForaDoLattes(cvNovo.nameLink));
  });

  const processDebounced = debounce(async () => {
    if (cvNovo && cvNovo.id === N.idAtual() && N.precisaReprocessar()) await processLattesPage(cvNovo.nameLink);
  }, 800);
  observer = new MutationObserver(() => { if (cvNovo) processDebounced(); });
  observer.observe(document.body, { childList: true, subtree: true });

  setInterval(() => { if (N.idAtual() !== idEmUso) iniciar(); }, 1000);
  await iniciar();
}

// Marca na página nova os artigos já desenhados e devolve TODOS os artigos do CV.
function anotarPaginaNova(artigos, highJcr, lowJcr, orientandos) {
  const elementos = window.LattesMetricsNovo.elementosDosArtigos();
  const fora = [];
  artigos.forEach(pubInfo => {
    if (orientandos) window.LMReportUtils.discentesDoArtigo(pubInfo, orientandos);
    pubInfo.authorCountStr = rotuloDeAutoria(pubInfo);
    if (isNaN(pubInfo.year)) return;
    fora.push(pubInfo);
    const li = elementos.get(pubInfo.seqProducao);
    if (!li) return;
    marcarElementoDoArtigo(li, pubInfo, highJcr, lowJcr);
    const p = li.querySelector('p') || li.firstElementChild;
    if (p) injectJournalAnnotation(p, pubInfo.issn, pubInfo, highJcr, lowJcr, pubInfo.authorCountStr);
  });
  // os desenhados que não casaram (não deveria acontecer) também ficam marcados,
  // senão o observador reprocessaria sem fim
  elementos.forEach(li => li.setAttribute('data-lm-visto', '1'));
  publicarEtiquetas(fora, highJcr, lowJcr);
  return fora;
}

// Helper to safely update DOM without triggering observer loop
async function updateSafe(callback) {
  if (observer) observer.disconnect();
  try {
    await callback();
  } finally {
    if (observer && cvNovo) {
      observer.observe(document.body, { childList: true, subtree: true });
    } else if (observer) {
      const articlesDiv = document.getElementById('artigos-completos');
      if (articlesDiv) {
        observer.observe(articlesDiv, observerConfig);
      } else {
        observer.observe(document.body, observerConfig);
      }
    }
  }
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// Mesma funcao que LMReportUtils._esc; delega para nao manter duas copias.
function escHtml(str) {
  return window.LMReportUtils._esc(str);
}

async function processLattesPage(nameLink) {
  showLoading();
  // Load saved settings if any
  const saved = await loadSettings();

  if (saved?.toggles?.tables) {
    jcrTablesState = { ...jcrTablesState, ...saved.toggles.tables };
  }

  if (saved?.toggles?.sectionsCollapsed) {
    jcrSectionsCollapsed = { ...saved.toggles.sectionsCollapsed };
  }

  // Cores: as gravadas, ou a paleta padrao (opcoesEfetivas reconhece a paleta antiga
  // gravada sem escolha do usuario e a troca pela nova)
  const opcoesSalvas = window.LMReportUtils.opcoesEfetivas(saved);
  lembrarFiltrosAtual = opcoesSalvas.lembrarFiltros;
  window.LMReportUtils.aplicarCores(opcoesSalvas.cores);

  // Update from current on-page inputs if they exist
  const colorHigh = document.getElementById('color-jcr-high');
  if (colorHigh) COLORS.highJcr = GRAPH_COLORS.highJcr = colorHigh.value;
  const colorMid = document.getElementById('color-jcr-mid');
  if (colorMid) COLORS.midJcr = GRAPH_COLORS.midJcr = colorMid.value;
  const colorLow = document.getElementById('color-jcr-low');
  if (colorLow) COLORS.lowJcr = GRAPH_COLORS.lowJcr = colorLow.value;
  const colorNone = document.getElementById('color-jcr-none');
  if (colorNone) COLORS.noJcr = GRAPH_COLORS.noJcr = colorNone.value;

  // Default values
  let highJcr = saved?.highJcr ?? 7;
  let lowJcr = saved?.lowJcr ?? 1.5;

  // Try to get values from existing inputs
  const highInput = document.getElementById('high-jcr-input');
  const lowInput = document.getElementById('low-jcr-input');

  // Ignora valores não numéricos (ex.: campo apagado pelo usuário)
  if (highInput && !isNaN(parseFloat(highInput.value))) highJcr = parseFloat(highInput.value);
  if (lowInput && !isNaN(parseFloat(lowInput.value))) lowJcr = parseFloat(lowInput.value);

  // Custom year span
  let customYears = saved?.customYears ?? 1;
  const customInput = document.getElementById('custom-year-input');
  if (customInput && !isNaN(parseInt(customInput.value))) customYears = parseInt(customInput.value);

  // Target author rank
  let targetAuthorRank = saved?.targetAuthorRank ?? 1;
  const rankInput = document.getElementById('target-author-rank-input');
  if (rankInput && !isNaN(parseInt(rankInput.value))) targetAuthorRank = parseInt(rankInput.value);

  // Wrap updates in updateSafe to prevent infinite loop
  await updateSafe(async () => {
    try {
      // Annotate Lattes page and return annotated Lattes info
      // A leitura destas secoes mora em lattes_parser.js (Lattes antigo, HTML) ou
      // lattes_api.js (Lattes novo, API). As orientacoes vem antes dos artigos: cada
      // artigo e marcado com os discentes/egressos que tem entre os coautores.
      let supervisions, lattesInfo, patents, events, declared;
      if (cvNovo) {
        const d = window.LattesMetricsNovo.dados(cvNovo.bruto);
        supervisions = d.supervisions;
        lattesInfo = anotarPaginaNova(d.artigos, highJcr, lowJcr, window.LMReportUtils.orientandosDe(supervisions.raw));
        patents = d.patents;
        events = d.events;
        declared = d.declared;
      } else {
        const authorNames = window.LattesMetricsParser.lerApelidos(document);
        supervisions = window.LattesMetricsParser.lerOrientacoes(document);
        const orientandos = window.LMReportUtils.orientandosDe(supervisions.raw);
        lattesInfo = annotateLattesPage(highJcr, lowJcr, authorNames, orientandos);
        patents = window.LattesMetricsParser.lerPatentes(document);
        events = window.LattesMetricsParser.lerEventos(document);
        declared = extractDeclaredCitations();
      }

      // inject report table into Lattes page
      if (lattesInfo) {
        const currentYear = new Date().getFullYear();
        const startYearRecent = currentYear - 5;
        const startYearLast10 = currentYear - 10;
        const startYearCustom = currentYear - customYears;

        const finalStats = window.LMReportUtils.calculateReportStats(
          lattesInfo, patents, events, supervisions, declared,
          currentYear, customYears, startYearRecent, startYearLast10, startYearCustom, highJcr, lowJcr, targetAuthorRank
        );
        const minYear = finalStats.minYear;
        const maxYear = finalStats.maxYear;

        await injectReportTable(finalStats, startYearRecent, startYearLast10, startYearCustom, customYears, currentYear, highJcr, lowJcr, nameLink, minYear, maxYear, lattesInfo, targetAuthorRank);
        window.ultimoLattesInfo = lattesInfo;
        atualizarHAbertos(nameLink, lattesInfo)
          .then(() => atualizarOds(nameLink, lattesInfo))
          .then(() => atualizarForaDoLattes(nameLink))
          .catch(e => console.warn('[Lattes Metrics] Fontes externas:', e));
        await checkAndUpdateProponenteLattesId(nameLink, finalStats, supervisions, patents, lattesInfo);
      } else {
        await checkAndUpdateProponenteLattesId(nameLink, null, supervisions, patents, []);
      }
    } finally {
      hideLoading();
    }
  });
}

async function checkAndUpdateProponenteLattesId(nameLink, finalStats = null, supervisions = null, patents = null, lattesInfo = []) {
  if (!nameLink || !nameLink.name || !window.LMDBTools) return;

  const targetName = nameLink.name.trim();
  const lattesId = (nameLink.link || '').match(/\b\d{16}\b/)?.[0] || '';
  const cvBolsa = (nameLink.fellowshipString || '').replace('-', ' ').trim();
  if (!targetName) return;

  try {
    const db = (await window.LMDBTools.getDB(true)) || [];

    let piccCvData = null;
    if (window.LMDBTools.currentCvData && window.LMDBTools.currentCvData.name) {
      piccCvData = Object.assign({}, window.LMDBTools.currentCvData);
    } else if (finalStats && lattesInfo && typeof window.LMDBTools.extractData === 'function') {
      window.LMDBTools.extractData(nameLink, finalStats, lattesInfo, null);
      if (window.LMDBTools.currentCvData) {
        piccCvData = Object.assign({}, window.LMDBTools.currentCvData);
      }
    }

    if (!piccCvData) {
      piccCvData = {
        name: targetName,
        lattesId: lattesId,
        cvLink: nameLink.link || (lattesId ? `http://lattes.cnpq.br/${lattesId}` : ''),
        fellowshipString: cvBolsa || (nameLink.fellowshipString || ''),
        titulacao: nameLink.titulacao || null,
        totalPapers: finalStats ? (finalStats.totalPapers || 0) : 0,
        papersWithJcr: finalStats ? (finalStats.papersWithJcr || 0) : 0,
        highJcrCount: finalStats ? (finalStats.highJcrCount || 0) : 0,
        lowJcrCount: finalStats ? (finalStats.lowJcrCount || 0) : 0,
        firstAuthorCount: finalStats ? (finalStats.firstAuthorCount || 0) : 0,
        lastAuthorCount: finalStats ? (finalStats.lastAuthorCount || 0) : 0,
        gcCount: finalStats ? (finalStats.gcCount || 0) : 0,
        totalPhdOrientations: supervisions ? (supervisions.phdCount || 0) : 0,
        totalMscOrientations: supervisions ? (supervisions.mscCount || 0) : 0,
        totalPatents: patents ? (patents.totalCount || 0) : 0,
        wosHIndex: finalStats ? (finalStats.wosHIndex || 0) : 0,
        wosCitations: finalStats ? (finalStats.wosCitations || 0) : 0,
        dateAdded: new Date().toISOString(),
        publications: [],
        rawPatents: [],
        rawEvents: [],
        supervisions: {}
      };
    }

    if (cvBolsa) piccCvData.fellowshipString = cvBolsa;
    if (lattesId && !piccCvData.lattesId) piccCvData.lattesId = lattesId;
    if (nameLink.link) piccCvData.cvLink = nameLink.link;
    piccCvData.hasFullCv = true;

    // Check if matching proposal entry has a frozen cvCongelado URL
    let frozenUrl = '';
    db.forEach(entry => {
      if (entry.proponente && entry.proponente.name && window.LMDBTools.cvMatches(piccCvData, entry.proponente.name, entry.proponente.lattesId)) {
        if (entry.proponente.cvCongelado) frozenUrl = entry.proponente.cvCongelado;
        else if (entry.proponente.cvLink && !entry.proponente.cvLink.includes('lattes.cnpq.br')) frozenUrl = entry.proponente.cvLink;
      }
      if (Array.isArray(entry.teamMembers)) {
        entry.teamMembers.forEach(tm => {
          if (tm && tm.name && window.LMDBTools.cvMatches(piccCvData, tm.name, tm.lattesId)) {
            if (tm.cvCongelado) frozenUrl = tm.cvCongelado;
            else if (tm.cvLink && !tm.cvLink.includes('lattes.cnpq.br')) frozenUrl = tm.cvLink;
          }
        });
      }
    });
    if (frozenUrl) {
      piccCvData.cvCongelado = frozenUrl;
    }

    // O CV completo vai para a base dedicada do piccTools (lm_picc_cv:), e SÓ para ela.
    //
    // Esta função roda sozinha, toda vez que se abre no Lattes o CV de alguém que está
    // numa proposta — tipicamente para alimentar a proposta, não para colecionar o CV.
    // Por isso ela não marca inGeneralDb: quem decide que um CV entra na lista pessoal é
    // saveCurrentCV, que só roda quando o usuário manda salvar (ou ligou o salvamento
    // automático). Marcar aqui enchia o banco geral de membros de equipe.
    if (window.LMDBTools.savePiccCV) {
      await window.LMDBTools.savePiccCV(piccCvData);
    }

    // Update matching proposal entries with Lattes ID and Fellowship string
    let updatedEntries = [];
    db.forEach(entry => {
      if (entry.isProcesso || entry.processId) {
        let modified = false;

        // 1. Proponente match
        if (entry.proponente && entry.proponente.name) {
          if (window.LMDBTools.cvMatches({ name: targetName, lattesId }, entry.proponente.name, entry.proponente.lattesId)) {
            // cvMatches so casa IDs iguais quando os dois tem: aqui basta preencher o que falta
            if (lattesId && !entry.proponente.lattesId) {
              entry.proponente.lattesId = lattesId;
              if (!entry.lattesId) entry.lattesId = lattesId;
              modified = true;
            }
            if (cvBolsa && entry.proponente.bolsa !== cvBolsa) {
              entry.proponente.bolsa = cvBolsa;
              modified = true;
            }
          }
        }

        // 2. Team Members match
        // UM membro por proposta: o do mesmo ID ou, sem ID, o unico de nome compativel.
        // Com o teste membro a membro, dois membros sem ID de nomes parecidos ("Maria
        // Silva" e "Maria J. Silva") recebiam os dois o ID e a bolsa deste CV.
        if (Array.isArray(entry.teamMembers)) {
          const member = window.LMDBTools._acharPesquisador(entry.teamMembers, targetName, lattesId, m => !!m.name);
          if (member) {
            if (lattesId && !member.lattesId) {
              member.lattesId = lattesId;
              modified = true;
            }
            if (cvBolsa && member.bolsa !== cvBolsa) {
              member.bolsa = cvBolsa;
              modified = true;
            }
          }
        }

        if (modified) updatedEntries.push(entry);
      }
    });

    if (updatedEntries.length > 0) {
      await window.LMDBTools.saveCVs(updatedEntries);
      console.log(`[Lattes Metrics] Processos do piccTools atualizados no Banco de Dados para: ${targetName}`);
    }

    console.log(`[Lattes Metrics] CV completo de ${targetName} salvo com sucesso na base de CVs do piccTools!`, piccCvData);
  } catch (e) {
    console.warn('[Lattes Metrics] Erro ao atualizar CV do piccTools na DB:', e);
  }
}

// ---------------------------------------------------------------------------
// Índice H em fontes abertas (OpenAlex, Crossref). Só com a consulta online ligada
// na ⚙ (padrão: desligada). Resultado guardado por CV em chrome.storage e reusado
// por H_ABERTOS_VALIDADE_DIAS enquanto o número de DOIs não mudar. Como o painel é
// redesenhado a cada processamento, a tabela é reinjetada a partir do cache.
// ---------------------------------------------------------------------------
const H_ABERTOS_CHAVE = 'lm_h_abertos';

function injetarHAbertos(h) {
  const antiga = document.getElementById('h-abertos-table');
  if (antiga) antiga.remove();
  if (!h) return;
  const ancora = document.getElementById('rid-stats-table') || document.getElementById('tbody-citacoes')?.closest('.rodape-cv');
  if (ancora) ancora.insertAdjacentHTML('afterend', window.LMReportUtils.generateHAbertosTableHTML(h));
  window.LMReportUtils.ligarRolagemTabelas(document.getElementById('annotation-alert-div'));
}

// Cartões das fontes externas no painel: no fim do capítulo Produção (#lm-slot-fontes, como
// no relatório), na ordem ODS → Fora do Lattes. Sem o slot, depois das tabelas de citação.
function injetarCartaoExterno(id, html) {
  const antigo = document.getElementById(id);
  if (antigo) antigo.remove();
  if (!html) return;
  const slot = document.getElementById('lm-slot-fontes');
  const caixa0 = `<div id="${id}-caixa"${slot ? '' : ' style="margin-top: 12px;"'}>${html}</div>`;
  if (slot) slot.insertAdjacentHTML(id === 'lm-ods-cartao' ? 'afterbegin' : 'beforeend', caixa0);
  else {
    const ancora = (id === 'lm-fora-lattes' && document.getElementById('lm-ods-cartao'))
      || document.getElementById('h-abertos-table') || document.getElementById('rid-stats-table')
      || document.getElementById('tbody-citacoes')?.closest('.rodape-cv');
    if (ancora) ancora.insertAdjacentHTML('afterend', caixa0);
  }
  // o id fica na caixa para remover tudo de uma vez
  const caixa = document.getElementById(id + '-caixa');
  if (caixa) { const c = caixa.querySelector('#' + id); if (c) c.removeAttribute('id'); caixa.id = id; }
}

// "ODS: [3] Saúde e bem-estar" sob cada artigo com DOI (data-lm-doi, de marcarElementoDoArtigo).
function desenharOds(mapa) {
  document.querySelectorAll('.lm-ods-linha').forEach(el => el.remove());
  if (!mapa) { injetarCartaoExterno('lm-ods-cartao', ''); return; }
  const FE = window.LMFontesExternas;
  document.querySelectorAll('[data-lm-doi]').forEach(el => {
    const ns = FE.odsAceitos(mapa[el.getAttribute('data-lm-doi')]);
    if (!ns.length) return;
    const anotacao = el.querySelector('.lattes-metrics-annotation');
    if (anotacao) anotacao.insertAdjacentHTML('beforeend', FE.linhaOdsHTML(ns));
  });
}

async function atualizarHAbertos(nameLink, lattesInfo) {
  const RU = window.LMReportUtils;
  const opcoes = RU.opcoesEfetivas(await RU.lerOpcoes());
  if (!opcoes.consultaOnline) { nameLink.hAbertos = null; injetarHAbertos(null); return; }

  const dois = RU.doisDasPublicacoes(lattesInfo);
  const chaveCv = nameLink.link || nameLink.name;
  if (window.cachedHAbertos && window.cachedHAbertos.chaveCv === chaveCv && RU.hAbertosValido(window.cachedHAbertos.h, dois)) {
    nameLink.hAbertos = window.cachedHAbertos.h;
    injetarHAbertos(nameLink.hAbertos);
    return;
  }
  const guardado = await new Promise(r => chrome.storage.local.get(H_ABERTOS_CHAVE, x => r((x && x[H_ABERTOS_CHAVE]) || {})));
  if (RU.hAbertosValido(guardado[chaveCv], dois)) {
    window.cachedHAbertos = { chaveCv, h: guardado[chaveCv] };
    nameLink.hAbertos = guardado[chaveCv];
    injetarHAbertos(nameLink.hAbertos);
    return;
  }
  if (!dois.length && !nameLink.orcid) return;
  if (window.buscandoHAbertos) return;
  window.buscandoHAbertos = true;
  try {
    const resp = await new Promise(r => chrome.runtime.sendMessage(
      { action: 'h_fontes_abertas', dois, orcid: nameLink.orcid || '', chave: opcoes.openAlexChave },
      x => r(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : (x || { ok: false }))));
    if (!resp.ok) { console.warn('[Lattes Metrics] Índice H em fontes abertas indisponível:', resp.error); return; }
    const h = RU.montarHAbertos(dois, resp);
    if (resp.erros && resp.erros.length) console.warn('[Lattes Metrics] Fontes abertas com erro:', resp.erros);
    // só guarda quando as duas fontes responderam; senão tenta de novo na próxima visita
    if (h.openalex && h.crossref) {
      guardado[chaveCv] = h;
      chrome.storage.local.set({ [H_ABERTOS_CHAVE]: guardado });
    }
    window.cachedHAbertos = { chaveCv, h };
    nameLink.hAbertos = h;
    injetarHAbertos(h);
  } finally {
    window.buscandoHAbertos = false;
  }
}

// ---------------------------------------------------------------------------
// ODS dos artigos (OpenAlex, pelos DOIs do CV). Opção ods, LIGADA por padrão. Guardado
// por CV em lm_ods ({data, dois, ods}) e reusado por LMFontesExternas.VALIDADE_DIAS
// enquanto o número de DOIs não mudar (mesma regra do índice H aberto).
// ---------------------------------------------------------------------------
const ODS_CHAVE = 'lm_ods';

function desenharCartaoOds(mapa, lattesInfo) {
  const FE = window.LMFontesExternas;
  injetarCartaoExterno('lm-ods-cartao', mapa
    ? FE.cartaoOdsHTML(FE.contarOds(lattesInfo || [], mapa), window.LMReportUtils, { recolhivel: true }) : '');
}

// Grava no registro do banco (uma vez por resultado: marca = data da consulta).
function gravarNoRegistro(nameLink, campo, valor, marca) {
  const DB = window.LMDBTools;
  if (!DB || typeof DB.gravarFontesExternas !== 'function') return;
  const chave = (nameLink.link || nameLink.name) + '|' + campo;
  window.lmFontesGravadas = window.lmFontesGravadas || {};
  if (window.lmFontesGravadas[chave] === marca) { if (DB.currentCvData) DB.currentCvData[campo] = valor; return; }
  window.lmFontesGravadas[chave] = marca;
  DB.gravarFontesExternas(nameLink, { [campo]: valor }).catch(e => console.warn('[Lattes Metrics] Não foi possível gravar', campo, e));
}

async function atualizarOds(nameLink, lattesInfo) {
  const RU = window.LMReportUtils;
  const opcoes = RU.opcoesEfetivas(await RU.lerOpcoes());
  const mostrar = (c) => {
    nameLink.ods = c ? c.ods : null;
    desenharOds(nameLink.ods);
    desenharCartaoOds(nameLink.ods, lattesInfo);
    if (c) gravarNoRegistro(nameLink, 'ods', c.ods, c.data);
  };
  if (!opcoes.ods) { mostrar(null); return; }

  const dois = RU.doisDasPublicacoes(lattesInfo);
  if (!dois.length) { mostrar(null); return; }
  const chaveCv = nameLink.link || nameLink.name;
  const valido = (c) => RU.hAbertosValido(c, dois) && c.ods && typeof c.ods === 'object';
  if (window.cachedOds && window.cachedOds.chaveCv === chaveCv && valido(window.cachedOds.c)) { mostrar(window.cachedOds.c); return; }
  const guardado = await new Promise(r => chrome.storage.local.get(ODS_CHAVE, x => r((x && x[ODS_CHAVE]) || {})));
  if (valido(guardado[chaveCv])) { window.cachedOds = { chaveCv, c: guardado[chaveCv] }; mostrar(guardado[chaveCv]); return; }
  if (window.buscandoOds) return;
  window.buscandoOds = true;
  try {
    const resp = await new Promise(r => chrome.runtime.sendMessage(
      { action: 'ods_por_doi', dois, chave: opcoes.openAlexChave },
      x => r(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : (x || { ok: false }))));
    if (!resp.ok) { console.warn('[Lattes Metrics] ODS indisponíveis:', resp.error); return; }
    const c = { data: new Date().toISOString(), dois: dois.length, ods: resp.ods || {} };
    guardado[chaveCv] = c;
    chrome.storage.local.set({ [ODS_CHAVE]: guardado });
    window.cachedOds = { chaveCv, c };
    mostrar(c);
  } finally {
    window.buscandoOds = false;
  }
}

// ---------------------------------------------------------------------------
// Obras fora do Lattes (DataCite e OpenAlex pelo ORCID). Só com a opção foraDoLattes
// ligada na ⚙ (padrão: desligada). As obras de cada fonte ficam guardadas por CV em
// lm_fora_lattes por LMFontesExternas.VALIDADE_DIAS; a comparação com o currículo é
// refeita a cada processamento, então cadastrar a obra no Lattes a tira da lista.
// ---------------------------------------------------------------------------
const FORA_LATTES_CHAVE = 'lm_fora_lattes';

// Tudo o que o currículo tem, para comparar: [{doi, titulo, texto, ano}].
function entradasDoLattes() {
  const doiDe = (t) => (String(t || '').match(/10\.\d{4,9}\/[^\s"'<>]+/g) || []).map(d => d.replace(/[.,;)\]]+$/, ''));
  const entradas = [];
  if (cvNovo && cvNovo.bruto) {
    const b = cvNovo.bruto;
    [].concat(b.producoes || [], b.patentes || [], b.eventos || []).forEach(x => {
      if (!x) return;
      const json = JSON.stringify(x);
      const dois = doiDe(json);
      entradas.push({ doi: dois[0] || '', titulo: String(x.tituloProducao || x.titulo || ''), texto: json, ano: parseInt(x.anoProducao, 10) || 0 });
      dois.slice(1).forEach(d => entradas.push({ doi: d }));
    });
    return entradas;
  }
  const raiz = document.querySelector('.layout-cell-pad-main') || document.body;
  raiz.querySelectorAll('.layout-cell-11 .layout-cell-pad-5, .artigo-completo').forEach(el => {
    entradas.push({ doi: '', texto: el.textContent || '', ano: 0 });
  });
  raiz.querySelectorAll('a[href*="doi.org/"], a[href*="doi="]').forEach(a => doiDe(decodeURIComponent(a.getAttribute('href') || '')).forEach(d => entradas.push({ doi: d })));
  return entradas;
}

async function atualizarForaDoLattes(nameLink) {
  const RU = window.LMReportUtils, FE = window.LMFontesExternas;
  const opcoes = RU.opcoesEfetivas(await RU.lerOpcoes());
  const orcid = (String(nameLink.orcid || '').match(/\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i) || [''])[0].toUpperCase();
  if (!opcoes.foraDoLattes || !orcid) { nameLink.foraLattes = null; injetarCartaoExterno('lm-fora-lattes', ''); return; }

  const chaveCv = nameLink.link || nameLink.name;
  const desenhar = (fontes) => {
    const fora = Object.assign(FE.foraDoLattes(fontes, entradasDoLattes()), { data: fontes.data });
    nameLink.foraLattes = fora;
    injetarCartaoExterno('lm-fora-lattes', FE.cartaoForaDoLattesHTML(fora, RU));
    gravarNoRegistro(nameLink, 'foraLattes', fora, fontes.data + '|' + (fora.datacite || []).length + '|' + (fora.openalex || []).length);
  };
  const valido = (c) => c && c.orcid === orcid && c.data
    && (Date.now() - new Date(c.data)) / 86400000 < FE.VALIDADE_DIAS;

  if (window.cachedForaLattes && window.cachedForaLattes.chaveCv === chaveCv && valido(window.cachedForaLattes.fontes)) {
    desenhar(window.cachedForaLattes.fontes);
    return;
  }
  const guardado = await new Promise(r => chrome.storage.local.get(FORA_LATTES_CHAVE, x => r((x && x[FORA_LATTES_CHAVE]) || {})));
  if (valido(guardado[chaveCv])) {
    window.cachedForaLattes = { chaveCv, fontes: guardado[chaveCv] };
    desenhar(guardado[chaveCv]);
    return;
  }
  if (window.buscandoForaLattes) return;
  window.buscandoForaLattes = true;
  try {
    const resp = await new Promise(r => chrome.runtime.sendMessage(
      { action: 'obras_fora_do_lattes', orcid, chave: opcoes.openAlexChave },
      x => r(chrome.runtime.lastError ? { ok: false, error: chrome.runtime.lastError.message } : (x || { ok: false }))));
    if (!resp.ok) { console.warn('[Lattes Metrics] Obras fora do Lattes indisponíveis:', resp.error); return; }
    if (resp.erros && resp.erros.length) console.warn('[Lattes Metrics] Fontes externas com erro:', resp.erros);
    const fontes = { data: new Date().toISOString(), orcid, datacite: resp.datacite, openalex: resp.openalex };
    // só guarda quando as duas fontes responderam; senão tenta de novo na próxima visita
    if (resp.datacite && resp.openalex) {
      guardado[chaveCv] = fontes;
      chrome.storage.local.set({ [FORA_LATTES_CHAVE]: guardado });
    }
    window.cachedForaLattes = { chaveCv, fontes };
    desenhar(fontes);
  } finally {
    window.buscandoForaLattes = false;
  }
}

// ISSNs e nomes de periódico dos artigos desta página, lidos dos mesmos lugares que
// LattesMetricsParser.lerPublicacao usa (o cvuri e o balão do JCR), para
// LMBibliometrics.precarregar. Só o que ainda não foi pedido vai ao service worker.
function precarregarPeriodicosDaPagina() {
  const bio = window.LMBibliometrics;
  if (!bio || typeof bio.precarregar !== 'function') return Promise.resolve(false);
  const itens = [];
  articlesRoot().querySelectorAll('.artigo-completo').forEach(el => {
    const item = { issn: '', journalName: '' };
    const cvuri = el.querySelector('[cvuri]');
    if (cvuri) {
      const t = window.LattesMetricsParser && window.LattesMetricsParser.decodificarEntidades
        ? window.LattesMetricsParser.decodificarEntidades(cvuri.getAttribute('cvuri'))
        : String(cvuri.getAttribute('cvuri') || '');
      const mi = t.match(/[?&]issn=([0-9Xx-]{8,9})/);
      if (mi) item.issn = mi[1];
      const mp = t.match(/[?&]nomePeriodico=([^&]+)/);
      if (mp) item.journalName = mp[1].trim();
    }
    const jcr = el.querySelector('.ajaxJCR');
    if (!item.journalName && jcr) {
      item.journalName = String(jcr.getAttribute('original-title') || '').split(/<br/i)[0]
        .split(/ - Fator de [Ii]mpacto/)[0].replace(/\s*\([0-9X\-]{4,}\)\s*$/, '').trim();
    }
    if (item.issn || item.journalName) itens.push(item);
  });
  return bio.precarregar(itens);
}

// Onde procurar os artigos. Eles moram em #artigos-completos; a secao "Educacao e
// Popularizacao de C & T" repete, com a mesma classe .artigo-completo, artigos que ja
// estao ali — varrer a pagina inteira contava esses repetidos (e o JCR deles) de novo.
// So se o container nao existir a busca cai para o documento todo.
function articlesRoot() {
  if (cvNovo) return window.LattesMetricsNovo.raizArtigos();
  return document.getElementById('artigos-completos') || document;
}

// Annotate and extract journal info form Lattes page
function annotateLattesPage(highJcr, lowJcr, authorNames, orientandos) {
  console.log('Searching for journal publications...');

  const pubElems = articlesRoot().querySelectorAll("div[class='artigo-completo']");

  if (pubElems.length === 0) return [];

  // Save existing year separators states before removing
  window.jcrCollapsedYears = window.jcrCollapsedYears || {};
  document.querySelectorAll('.lattes-metrics-year-separator').forEach(el => {
    const y = el.getAttribute('data-year');
    if (y) window.jcrCollapsedYears[y] = el.getAttribute('data-collapsed') === 'true';
    el.remove();
  });
  let lastYear = null;

  const disableExtraInfoCb = document.getElementById('toggle-disable-extra-info');
  const isExtraInfoHidden = disableExtraInfoCb && disableExtraInfoCb.checked;

  const pubInfoList = [];

  for (const pubElem of pubElems) {
    // Reset visibility to match default checked state of toggles
    pubElem.style.display = '';

    // A LEITURA mora em lattes_parser.js; aqui fica só o que desenha a página.
    // Quando o Lattes mudar de formato, e a mudanca esta anunciada, o ajuste e la.
    const pubInfo = window.LattesMetricsParser
      ? window.LattesMetricsParser.lerPublicacao(pubElem, { apelidos: authorNames })
      : null;
    if (!pubInfo) {
      console.warn('[Lattes Metrics] Leitor de publicações indisponível (lattes_parser.js).');
      continue;
    }
    if (orientandos) window.LMReportUtils.discentesDoArtigo(pubInfo, orientandos);

    // Insert year separator if year changed and extra info is not hidden
    if (!isExtraInfoHidden && !isNaN(pubInfo.year)) {
      if (pubInfo.year !== lastYear) {
        injectYearSeparator(pubElem, pubInfo.year);
        lastYear = pubInfo.year;
      }
    }

    // authorCountStr e apresentacao, nao dado: leva HTML dentro. Fica aqui, fora do
    // leitor, ate a proxima etapa decidir o que fazer com ele (hoje vai parar no banco).
    pubInfo.authorCountStr = rotuloDeAutoria(pubInfo);

    if (isNaN(pubInfo.year)) continue;

    marcarElementoDoArtigo(pubElem, pubInfo, highJcr, lowJcr);

    const pubElemLastItem = pubElem.querySelector('[cvuri]');
    if (pubElemLastItem) {
      injectJournalAnnotation(
        pubElemLastItem,
        pubInfo.issn,
        pubInfo,
        highJcr,
        lowJcr,
        pubInfo.authorCountStr
      );
    }
    pubInfoList.push(pubInfo);
  }

  return pubInfoList;
}


function rotuloDeAutoria(pubInfo) {
  let s = `${pubInfo.authorCount} autor${pubInfo.authorCount !== 1 ? 'es' : ''}`;
  if (pubInfo.hasEtAl) s += ' + et al.';
  if (pubInfo.authorRank !== -1) {
    let rankLabel = `, ordem: ${pubInfo.authorRank}`;
    if (pubInfo.isFirstAuthor) {
      rankLabel = `, <span style="color: ${COLORS.midJcr}; font-weight: bold;">Primeiro</span>`;
    } else if (pubInfo.isLastAuthor) {
      rankLabel = `, <span style="color: ${COLORS.highJcr}; font-weight: bold;">Último</span>`;
    }
    s += rankLabel;
  }
  return s;
}

// Atributos lidos pelos filtros do painel (cachedPubElems em injectReportTable)
function marcarElementoDoArtigo(el, pubInfo, highJcr, lowJcr) {
  el.classList.add('artigo-completo');
  el.style.display = '';
  el.setAttribute('data-jcr-level', window.LattesMetricsParser.faixaJcr(pubInfo.impactFactor, highJcr, lowJcr));
  el.setAttribute('data-year', pubInfo.year);
  el.setAttribute('data-is-first', pubInfo.isFirstAuthor);
  el.setAttribute('data-is-last', pubInfo.isLastAuthor);
  el.setAttribute('data-is-gc', pubInfo.hasEtAl);
  el.setAttribute('data-author-rank', pubInfo.authorRank);
  el.setAttribute('data-qualis', pubInfo.qualis || 'NC');
  el.setAttribute('data-quartile', pubInfo.quartil || 'none');
  const doiNorm = window.LMFontesExternas ? window.LMFontesExternas.normalizarDoi(pubInfo.doi) : '';
  if (doiNorm) el.setAttribute('data-lm-doi', doiNorm); else el.removeAttribute('data-lm-doi');
  el.setAttribute('data-quartile-oa', pubInfo.oaQuartil || 'none');
  if (pubInfo.sjr) el.setAttribute('data-sjr', pubInfo.sjr);
  if (pubInfo.oaImpacto) el.setAttribute('data-oa-impacto', pubInfo.oaImpacto);
  if (pubInfo.doaj) el.setAttribute('data-doaj', 'true');
  if (pubInfo.citeScore) el.setAttribute('data-citescore', pubInfo.citeScore);
}

// Etiquetas de um artigo como dados ({texto, fundo, cor, peso, dica, classe, margem}):
// injectJournalAnnotation as desenha na página, e publicarEtiquetas as entrega a outras
// ferramentas da mesma página (ver publicarEtiquetas).
function etiquetasDoArtigo(journalInfo, highJcr, lowJcr, authorCountStr) {
  const bio = (typeof window !== 'undefined' && window.LMBibliometrics)
    ? window.LMBibliometrics
    : (typeof LMBibliometrics !== 'undefined' ? LMBibliometrics : null);

  const etiquetas = [];
  const badge = (classe, cor, texto, dica, peso = 'bold') =>
    ({ texto, fundo: cor, cor: '#ffffff', peso, dica, classe });
  const fmt = (v, casas) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas }));

  // 1. JCR
  if (!journalInfo.impactFactor) {
    etiquetas.push({ texto: 'Sem JCR', cor: COLORS.noJcr, peso: 'bold' });
  } else {
    const ifVal = parseFloat(journalInfo.impactFactor);
    let color = COLORS.lowJcr;
    if (ifVal >= highJcr) color = COLORS.highJcr;
    else if (ifVal >= lowJcr) color = COLORS.midJcr;
    const origem = journalInfo.jcrFonte === 'importado' ? ' (da planilha importada, o Lattes não informa)' : '';
    etiquetas.push(badge('', color, `JCR: ${journalInfo.impactFactor}`,
      `Fator de Impacto JCR${origem}: ${journalInfo.impactFactor}${journalInfo.jcrYear ? ' (' + journalInfo.jcrYear + ')' : ''}`));
  }

  // 2. Qualis CAPES 2021-2024 (ou o informado pelo próprio CNPq)
  const q = String(journalInfo.qualis || 'NC').toUpperCase();
  if (q && q !== 'NC') {
    const qCor = bio ? bio.qualisCor(q) : '#006655';
    const origem = journalInfo.qualisFonte === 'cnpq' ? 'informado pelo CNPq'
      : journalInfo.qualisFonte === 'importado' ? 'da planilha importada' : 'CAPES, quadriênio 2021-2024';
    etiquetas.push(badge('lm-metrica-qualis', qCor, `Qualis ${q}`, `Qualis Periódicos ${q} (${origem})`));
  } else if (bio && bio.fontes()) {
    etiquetas.push({ texto: 'Sem Qualis', cor: '#9E9E9E', peso: 'bold', dica: 'Periódico sem classificação no Qualis 2021-2024', classe: 'lm-metrica-qualis' });
  }

  // 3. SJR (SCImago) com quartil
  if (journalInfo.sjr) {
    const quart = String(journalInfo.quartilSjr || '').toUpperCase();
    const cor = bio && quart ? bio.quartilCor(quart) : '#546e7a';
    const dicaQ = !quart ? '' : journalInfo.quartilSjrOficial
      ? `; quartil oficial ${quart} (planilha importada)`
      : `; ${quart} por grande área ASJC${journalInfo.subarea ? ' (' + journalInfo.subarea + ')' : ''}, percentil ${journalInfo.sjrPct}`;
    etiquetas.push(badge('lm-metrica-sjr', cor, `SJR ${fmt(journalInfo.sjr, 3)}${quart ? ' · ' + quart : ''}`,
      `SCImago Journal Rank ${fmt(journalInfo.sjr, 3)}${dicaQ}`, '500'));
  }
  if (journalInfo.citeScore) {
    etiquetas.push(badge('', '#607d8b', `CiteScore ${fmt(journalInfo.citeScore, 1)}`, `Scopus CiteScore ${journalInfo.citeScore} (planilha importada)`, '500'));
  }

  // 4. Impacto OpenAlex (média de citações em 2 anos) com quartil no campo
  if (journalInfo.oaImpacto) {
    const quart = String(journalInfo.oaQuartil || '').toUpperCase();
    const cor = bio && quart ? bio.quartilCor(quart) : '#546e7a';
    const dica = `OpenAlex: média de ${fmt(journalInfo.oaImpacto, 2)} citações por trabalho em 2 anos` +
      (journalInfo.oaPct != null ? `; percentil ${journalInfo.oaPct} em ${journalInfo.oaCampo || 'seu campo'} (${quart})` : '') +
      '. Métrica aberta, comparável ao fator de impacto.';
    etiquetas.push(badge('lm-metrica-openalex', cor, `OpenAlex ${fmt(journalInfo.oaImpacto, 2)}${quart ? ' · ' + quart : ''}`, dica, '500'));
  }
  if (journalInfo.doaj) {
    etiquetas.push(badge('lm-metrica-openalex', '#AA3377', 'DOAJ', 'Periódico de acesso aberto indexado no DOAJ', '500'));
  }

  // 5. Discentes e egressos entre os coautores (ver LMReportUtils.discentesDoArtigo)
  if (Array.isArray(journalInfo.discentes) && journalInfo.discentes.length) {
    const RU = window.LMReportUtils;
    const temDiscente = journalInfo.discentes.some(d => d.vinculo === 'discente');
    const dica = 'Coautor(es) orientado(s) pelo pesquisador: ' + journalInfo.discentes.map(d =>
      `${d.nome} (${(RU.NIVEIS_DISCENTE[d.nivel] || d.nivel)}, ${d.vinculo})`).join('; ')
      + '. Identificado pelo sobrenome e iniciais da citação.';
    etiquetas.push(badge('', '#EE3377', temDiscente ? '🎓 Discente' : '🎓 Egresso', dica, '500'));
  }

  // 6. Autoria. rotuloDeAutoria destaca "Primeiro"/"Último" com um <span> colorido: nos
  // dados, texto e destaque vão separados (posicao, corPosicao).
  if (authorCountStr) {
    const m = /^(.*), <span style="color: ([^;"]+); font-weight: bold;">([^<]+)<\/span>$/.exec(authorCountStr);
    etiquetas.push(m
      ? { texto: m[1], posicao: m[3], corPosicao: m[2], cor: COLORS.authorCount, peso: 'bold', margem: true, autoria: true }
      : { texto: authorCountStr, cor: COLORS.authorCount, peso: 'bold', margem: true, autoria: true });
  }
  return etiquetas;
}


// Entrega as etiquetas de todos os artigos do CV (por seqProducao, a chave da API do CNPq)
// a outras extensões na mesma página, como o Beautiful Lattes, que redesenha o currículo e
// esconde a lista original (onde as etiquetas seriam postas). Vai como JSON num
// <script type="application/json">, que não executa, e um evento avisa da atualização.
// São só dados: quem lê desenha do seu jeito, sem HTML vindo daqui.
function publicarEtiquetas(artigos, highJcr, lowJcr) {
  try {
    const porSeq = {};
    artigos.forEach(p => {
      if (p.seqProducao === undefined || p.seqProducao === null) return;
      porSeq[p.seqProducao] = etiquetasDoArtigo(p, highJcr, lowJcr, p.authorCountStr);
    });
    let el = document.getElementById('lm-etiquetas-artigos');
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/json';
      el.id = 'lm-etiquetas-artigos';
      document.documentElement.appendChild(el);
    }
    el.textContent = JSON.stringify({ versao: 1, cv: window.LattesMetricsNovo?.idAtual?.() || null, artigos: porSeq });
    document.dispatchEvent(new CustomEvent('lm-etiquetas-artigos'));
  } catch (e) {
    console.warn('Lattes Metrics: não foi possível publicar as etiquetas dos artigos', e);
  }
}

function injectJournalAnnotation(
  elem,
  issn,
  journalInfo,
  highJcr,
  lowJcr,
  authorCountStr
) {
  const annotElem = document.createElement('span');
  annotElem.innerHTML = window.LMReportUtils.linhaEtiquetasHTML(etiquetasDoArtigo(journalInfo, highJcr, lowJcr, authorCountStr));

  const existingAnnot = elem.parentNode.querySelector('.lattes-metrics-annotation');
  if (existingAnnot) {
    existingAnnot.remove();
  }

  setAttributes(annotElem, {
    class: 'lattes-metrics-annotation',
    style: 'font-size: 11px; line-height: 1.2; margin: 2px 0 6px; display: block;'
  });

  elem.insertAdjacentElement('afterend', annotElem);
}

function injectYearSeparator(pubElem, year) {
  const isPreviouslyCollapsed = window.jcrCollapsedYears && window.jcrCollapsedYears[year] === true;
  const separator = document.createElement('div');
  setAttributes(separator, {
    class: 'lattes-metrics-year-separator',
    'data-year': year,
    'data-collapsed': isPreviouslyCollapsed ? 'true' : 'false',
    style: 'margin-top: 25px; margin-bottom: 15px; clear: both; cursor: pointer;'
  });

  separator.innerHTML = `
    <div class="lm-year-sep-inner" style="
      padding: 8px 15px;
      background: linear-gradient(to right, #f8f9fa, #ffffff);
      border-left: 5px solid ${COLORS.midJcr};
      border-bottom: 1px solid #eee;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-radius: 4px;
      transition: background 0.2s;
    ">
      <span style="font-size: 1.4em; font-weight: bold; color: #333; font-family: inherit;">${year}</span>
      <div style="display: flex; align-items: center;">
        <span style="font-size: 0.85em; color: #777; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px; margin-right: 8px;">Publicações de ${year}</span>
        <span class="lm-collapse-icon" style="display: inline-block; width: 20px; font-size: 1.1em; font-weight: bold; color: ${COLORS.midJcr}; text-align: center;">${isPreviouslyCollapsed ? '▸' : '▾'}</span>
      </div>
    </div>
  `;

  const innerDiv = separator.querySelector('.lm-year-sep-inner');
  if (innerDiv) {
    innerDiv.addEventListener('mouseover', () => { innerDiv.style.background = 'linear-gradient(to right, #eef1f4, #ffffff)'; });
    innerDiv.addEventListener('mouseout',  () => { innerDiv.style.background = 'linear-gradient(to right, #f8f9fa, #ffffff)'; });
  }

  separator.addEventListener('click', function() {
    const isCollapsed = separator.getAttribute('data-collapsed') === 'true';
    const newState = !isCollapsed;
    separator.setAttribute('data-collapsed', newState);
    
    const iconSpan = separator.querySelector('.lm-collapse-icon');
    if (iconSpan) {
        iconSpan.innerText = newState ? '▸' : '▾';
    }

    let nextNode = separator.nextElementSibling;
    while(nextNode && !nextNode.classList.contains('lattes-metrics-year-separator') && nextNode.tagName !== 'H1' && nextNode.tagName !== 'H2' && !nextNode.classList.contains('layout-cell-pad-5')) {
        // Toggle visibility
        if (newState) {
            // collapsing
            if (nextNode.style.display !== 'none') {
                nextNode.setAttribute('data-original-display', nextNode.style.display);
            }
            nextNode.style.display = 'none';
        } else {
            // expanding
            nextNode.style.display = nextNode.getAttribute('data-original-display') || '';
        }
        nextNode = nextNode.nextElementSibling;
    }
  });

  pubElem.parentNode.insertBefore(separator, pubElem);
}



// ---------------------------------------------------------------------------
// Desenho das tabelas do painel do CV: todas saem dos componentes de
// report_utils (tabelaCartaoHTML, tabelaPublicacoesHTML, cartaoHTML), os mesmos
// do relatório. Aqui só se escolhe o que entra e a chave de recolher
// (jcrTablesState[chave]; o clique é ligado pelo .toggle-table-btn).
// ---------------------------------------------------------------------------
// Monta o HTML do painel que vai para o topo do CV. So GERA — nao procura
// elemento, nao escreve na pagina, nao liga listener. Quem injeta e
// injectReportTable, logo abaixo.
//
// A separacao existe porque a mudanca anunciada do Curriculo Lattes traz
// formatacao nova junto com a estrutura nova: assim, o que muda com o layout
// fica aqui, e quem calcula os numeros nao e tocado. A geracao estava
// intercalada com a criacao do container, que passou para o lado da injecao.
// ---------------------------------------------------------------------------
// Area de controles e graficos que vai abaixo das tabelas do painel. So GERA:
// recebe o que precisa e devolve HTML. Os quatro graficos vem prontos do
// report_utils; aqui eles so sao embalados no layout da pagina.
function montarAreaDeGraficos(lattesInfo, stats, highJcr, lowJcr) {
  const histogramHTML = window.LMReportUtils.generateHistogramHTML(lattesInfo, highJcr, lowJcr);
  const papersPerYearHTML = window.LMReportUtils.generatePapersPerYearGraphHTML(lattesInfo, highJcr, lowJcr);
  const authorRankHistogramHTML = window.LMReportUtils.generateAuthorRankHistogramHTML(lattesInfo, highJcr, lowJcr, true, true);
  const quadrienioHTML = window.LMReportUtils.generateQuadrienioTableHTML(lattesInfo, stats.supervisions, stats.patents);

  return `
    ${quadrienioHTML}
    <div style="width: 100%;" id="graphs-wrapper">
      ${window.LMReportUtils.cartaoHTML({
        titulo: 'Distribuição e evolução', idCorpo: 'cartao-corpo-graficos', corpoOculto: !!jcrTablesState.graficos,
        prefixo: `<span class="toggle-table-btn" data-target="graficos">${jcrTablesState.graficos ? '▸' : '▾'}</span>`,
        corpo: window.LMReportUtils.gradeHTML([
          { id: 'papers-year-container', html: papersPerYearHTML },
          { id: 'histogram-container', html: histogramHTML },
          { id: 'author-rank-histogram-container', html: authorRankHistogramHTML }
        ], 280)
      })}
    </div>`;
}

// ---------------------------------------------------------------------------
// Aviso de versão nova da extensão (só na instalação manual). O background consulta o
// GitHub no máximo uma vez por dia (atualizacao.js) e responde à ação versao_nova; aqui
// só se desenha a faixa no topo do painel. "Agora não" esconde o aviso desta versão (o
// popup e o "1" no ícone continuam lembrando).
// ---------------------------------------------------------------------------
function mostrarAvisoDeVersao(raiz) {
  if (!raiz) return;
  try {
    chrome.runtime.sendMessage({ action: 'versao_nova' }, (info) => {
      void chrome.runtime.lastError;
      const antigo = raiz.querySelector('#lm-versao-nova');
      if (antigo) antigo.remove();
      if (!info || !info.nova || !/^[\d.]+$/.test(info.ultima || '')) return;
      chrome.storage.local.get(['lm_atualizacao_dispensada'], (r) => {
        if (chrome.runtime.lastError || (r && r.lm_atualizacao_dispensada === info.ultima)) return;
        const caixa = document.createElement('div');
        caixa.id = 'lm-versao-nova';
        caixa.className = 'no-print lm-nao-exportar';
        caixa.style.cssText = 'margin: 8px 0; padding: 8px 12px; border-radius: 6px; font-size: 13px; display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; background: #FDECEA; border: 1px solid #F5B7B1;';
        caixa.innerHTML = `<span>🆕 A versão <b>${escHtml(info.ultima)}</b> da Lattes Metrics está disponível (você tem a ${escHtml(info.atual)}).</span>`
          + `<a href="${escHtml(info.zip)}" target="_blank" rel="noopener" style="font-weight: bold; color: #1565C0;">Baixar o .zip</a>`
          + `<a href="${escHtml(info.pagina)}" target="_blank" rel="noopener" style="color: #1565C0;">Novidades</a>`
          + `<span style="color: #666; font-size: 12px;">Faça um backup do banco, extraia na mesma pasta da extensão e recarregue-a pelo popup.</span>`
          + `<button type="button" data-dispensar class="lm-icon-btn" style="width: auto; height: auto; padding: 3px 10px; font-size: 12px;">Agora não</button>`;
        caixa.querySelector('[data-dispensar]').addEventListener('click', () => {
          chrome.storage.local.set({ lm_atualizacao_dispensada: info.ultima });
          caixa.remove();
        });
        raiz.insertBefore(caixa, raiz.firstChild);
      });
    });
  } catch (e) { /* extensão recarregada */ }
}

// ---------------------------------------------------------------------------
// Lembrete de atualização do Lattes. Só com o lembrete ligado no ⚙. No CV que o
// pesquisador marcou como seu, grava a data "Última atualização do currículo em";
// em qualquer CV, se essa data passou do prazo, mostra o aviso no topo do painel.
// O ícone da extensão ganha um "!" (background.js, ação lembrete_badge).
// ---------------------------------------------------------------------------
async function mostrarLembreteLattes(raiz, nameLink) {
  const RU = window.LMReportUtils;
  if (!raiz) return;
  const antigo = raiz.querySelector('#lm-lembrete');
  if (antigo) antigo.remove();
  const salvo = await loadSettings();
  let lem = RU.lembreteEfetivo(salvo && salvo.lembrete);
  if (!lem.meses) return;
  const idAtual = ((nameLink && nameLink.link) || location.href).match(/\b\d{16}\b/)?.[0] || '';
  const dataPagina = RU.dataDeAtualizacaoLattes(document.body ? document.body.innerText : '');
  const badge = () => { try { chrome.runtime.sendMessage({ action: 'lembrete_badge' }, () => void chrome.runtime.lastError); } catch (e) { /* extensão recarregada */ } };
  const gravar = async (parcial) => {
    lem = Object.assign(lem, parcial);
    await window.LMReportUtils.salvarOpcoes({ lembrete: lem });
    badge();
  };
  if (lem.id && lem.id === idAtual && dataPagina && dataPagina !== lem.ultimaAtualizacao) {
    await gravar({ ultimaAtualizacao: dataPagina, nome: (nameLink && nameLink.name) || lem.nome, adiadoAte: '' });
  }

  const caixa = document.createElement('div');
  caixa.id = 'lm-lembrete';
  caixa.style.cssText = 'margin: 8px 0; padding: 8px 12px; border-radius: 6px; font-size: 13px; display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center;';
  const botao = (attr, texto) => `<button type="button" ${attr} class="lm-icon-btn" style="width: auto; height: auto; padding: 3px 10px; font-size: 12px;">${texto}</button>`;

  if (!lem.id && idAtual) {
    if (sessionStorage.getItem('lm-lembrete-nao-e-meu-' + idAtual)) return;
    caixa.style.background = '#E3F2FD'; caixa.style.border = '1px solid #90CAF9';
    caixa.innerHTML = `<span>🔔 Lembrete de atualização ligado. Este é o <b>seu</b> currículo?</span>${botao('data-sim', 'Sim, é o meu')}${botao('data-nao', 'Não')}`;
    caixa.querySelector('[data-sim]').addEventListener('click', async () => {
      await gravar({ id: idAtual, nome: (nameLink && nameLink.name) || '', ultimaAtualizacao: dataPagina, adiadoAte: '' });
      mostrarLembreteLattes(raiz, nameLink);
    });
    caixa.querySelector('[data-nao]').addEventListener('click', () => { sessionStorage.setItem('lm-lembrete-nao-e-meu-' + idAtual, '1'); caixa.remove(); });
  } else {
    const sit = RU.situacaoDoLembrete(lem);
    if (!sit.vencido) return;
    const data = sit.data.split('-').reverse().join('/');
    caixa.style.background = '#FFF8E1'; caixa.style.border = '1px solid #FFE082';
    caixa.innerHTML = `<span>🔔 ${lem.id === idAtual ? 'Este currículo' : `O seu currículo${lem.nome ? ' (' + escHtml(lem.nome) + ')' : ''}`} foi atualizado pela última vez em <b>${escHtml(data)}</b>, há ${sit.mesesDesde} meses (seu lembrete: a cada ${lem.meses}).</span>`
      + `<a href="https://lattes.cnpq.br/" target="_blank" rel="noopener" style="font-weight: bold; color: #1565C0;">Atualizar na Plataforma Lattes</a>`
      + botao('data-adiar', 'Lembrar em 30 dias');
    caixa.querySelector('[data-adiar]').addEventListener('click', async () => {
      const d = new Date(Date.now() + 30 * 864e5);
      await gravar({ adiadoAte: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` });
      caixa.remove();
    });
  }
  raiz.insertBefore(caixa, raiz.firstChild);
}

function montarPainelDoCv(stats, startYearRecent, startYearLast10, startYearCustom, customYears, currentYear, highJcr, lowJcr, nameLink, minYear, maxYear, lattesInfo, targetAuthorRank) {
  const rotuloCustom = `${customYears} ${customYears == 1 || customYears == 0 ? 'ano' : 'anos'} (${startYearCustom} - ${maxYear})`;
  const anosTabela = { min: minYear, max: maxYear, last10: startYearLast10, recent: startYearRecent };

  // Mesmo componente do relatório (report_utils.tabelaPublicacoesHTML). A caixa
  // "Filtrar" recalcula as linhas com os filtros do painel (refreshPubFilters).
  const tableHTML = `
  <style>
    /* Force input spinners to be visible */
    input[type=number]::-webkit-inner-spin-button,
    input[type=number]::-webkit-outer-spin-button {
      opacity: 1;
    }
  </style>
  ${window.LMReportUtils.estiloPadraoHTML()}
  ${window.LMReportUtils.tabelaPublicacoesHTML(stats, anosTabela, rotuloCustom, {
    titulo: 'Publicações: JCR e autoria', alto: highJcr, baixo: lowJcr, rank: targetAuthorRank, chave: 'publicacoes', recolhida: !!jcrTablesState.publicacoes,
    direita: `<label style="cursor: pointer;" title="Recalcular as estatísticas com base nos filtros selecionados"><input type="checkbox" id="tbl-chk-filtrar" style="margin: 0 3px 0 0; vertical-align: middle;"><span style="vertical-align: middle;">Filtrar</span></label>`
  })}`;

  const citationTableHTML = window.LMReportUtils.tabelaCartaoHTML({
    titulo: 'Citações', chave: 'citacoes', recolhida: !!jcrTablesState.citacoes,
    dica: 'Citações por artigo vindas do Lattes (Web of Science e Scopus)',
    cabecalho: window.LMReportUtils.cabecalhoCitacoesHTML(),
    corpo: window.LMReportUtils.corpoCitacoesHTML(stats, anosTabela, rotuloCustom.replace(/ - /g, '–'))
  });

  // Supervision Table
  let supervisionTableHTML = '';
  if (stats.supervisions) {
    const allTypes = new Set([
      ...Object.keys(stats.supervisions.inCourse),
      ...Object.keys(stats.supervisions.concluded)
    ]);

    if (allTypes.size > 0) {
      const PRIORITY_ORDER = [
        "Dissertação de mestrado",
        "Tese de doutorado",
        "Supervisão de pós-doutorado",
        "Iniciação científica",
        "Trabalho de conclusão de curso de graduação",
        "Monografia de conclusão de curso de aperfeiçoamento/especialização",
        "Orientações de outra natureza"
      ];

      const sortedTypes = [];
      const typesSet = new Set(allTypes);

      // Add types in priority order
      PRIORITY_ORDER.forEach(type => {
        // Add main type
        if (typesSet.has(type)) {
          sortedTypes.push(type);
          typesSet.delete(type);
        }
        // Add Coorientador variant
        const coType = `${type} (Coorientador)`;
        if (typesSet.has(coType)) {
          sortedTypes.push(coType);
          typesSet.delete(coType);
        }
      });

      // Add remaining types
      typesSet.forEach(type => {
        sortedTypes.push(type);
      });

      let rows = '';
      sortedTypes.forEach(type => {
        const inCourseCount = stats.supervisions.inCourse[type] || 0;
        const concludedYears = stats.supervisions.concluded[type] || [];
        const concludedCount = Array.isArray(concludedYears) ? concludedYears.length : 0;
        const total = inCourseCount + concludedCount;

        // Calculate 5 and 10+ custom years counts
        const count5 = Array.isArray(concludedYears) ? concludedYears.filter(y => !isNaN(y) && y >= startYearRecent).length : 0;
        const count10 = Array.isArray(concludedYears) ? concludedYears.filter(y => !isNaN(y) && y >= startYearLast10).length : 0;
        const countCustom = Array.isArray(concludedYears) ? concludedYears.filter(y => !isNaN(y) && y >= startYearCustom).length : 0;

        rows += `
                <tr style="border-bottom: 1px solid #ddd;">
                    <td style="padding: 8px; text-align: left;">${escHtml(type)}</td>
                    <td style="padding: 8px; text-align: center;">${inCourseCount}</td>
                    <td style="padding: 8px; text-align: center;"><strong>${concludedCount}</strong></td>
                    <td style="padding: 8px; text-align: center;">${count10}</td>
                    <td style="padding: 8px; text-align: center;">${count5}</td>
                    <td style="padding: 8px; text-align: center;">${countCustom}</td>
                </tr>
              `;
      });

      supervisionTableHTML = window.LMReportUtils._tabelaDeOrientacoes(rows, customYears, { chave: 'orientacoes', recolhida: !!jcrTablesState.orientacoes });
    }
  }

  const patentTableHTML = window.LMReportUtils.generatePatentTableHTML(stats, customYears, { chave: 'patentes', recolhida: !!jcrTablesState.patentes });
  const eventTableHTML = window.LMReportUtils.generateEventTableHTML(stats, customYears, { chave: 'eventos', recolhida: !!jcrTablesState.eventos });

  const headerHTML = `
    <style>
      .lm-icon-toggle, .lm-icon-btn {
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
        width: 30px; height: 30px; border: 1px solid #ccc; border-radius: 6px;
        background: #fff; font-size: 16px; padding: 0; transition: background 0.2s;
      }
      .lm-icon-toggle:hover, .lm-icon-btn:hover { background: #eef1f4; }
      .lm-icon-toggle input { display: none; }
      /* Marcado = recurso oculto: ícone esmaecido (estado "off") */
      .lm-icon-toggle input:checked ~ .lm-icon-face { filter: grayscale(1); opacity: 0.35; }
    </style>
    <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin-bottom: 12px; padding: 6px 2px 10px; border-bottom: 2px solid #ddd;">
      <h2 data-lm-mascote style="margin: 0; flex: 1 1 260px; min-width: 0; font-size: 1.25em; color: ${COLORS.footerText}; font-weight: bold;">Lattes Metrics Report <span id="lm-report-name" style="color: #326C99; font-weight: 900; margin-left: 5px;">- ${escHtml(nameLink.name)}</span></h2>
      <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
        <span id="lm-db-tools-mount" style="display: inline-flex; flex-wrap: wrap; gap: 8px; margin-right: 10px;"></span>
        <label class="lm-icon-toggle" title="Mostrar/Ocultar Tabelas e Gráficos do relatório">
          <input type="checkbox" id="toggle-disable-report">
          <span class="lm-icon-face">📈</span>
        </label>
        <label class="lm-icon-toggle" title="Mostrar/Ocultar Anotações Adicionais (fator de impacto, autoria, separadores de ano)">
          <input type="checkbox" id="toggle-disable-extra-info">
          <span class="lm-icon-face">🏷️</span>
        </label>
        <button id="btn-view-cv-report" class="lm-icon-btn" title="Abrir relatório individual deste CV">📊</button>
        <button id="btn-save-cv-html" class="lm-icon-btn" title="Salvar este CV completo num arquivo HTML (Downloads/lattesData/)">💾</button>
        <button id="btn-save-cv-xml" class="lm-icon-btn" title="Baixar o Lattes completo em XML (esquema do CNPq) e em JSON (Downloads/lattesData/)">🧾</button>
        <button id="btn-jcr-opcoes" class="lm-icon-btn" title="Configurações: métricas de periódicos, consulta online, cores e lembrar filtros (limiares, faixas, autoria e período ficam no cartão Publicações)">⚙️</button>
      </div>
    </div>
  `;

  // Preserva os botões do banco de dados já renderizados: o innerHTML abaixo
  // apaga o mount, e o re-render dos botões é assíncrono (loadSettings/RID).
  // Sem isso, os ícones somem/reaparecem a cada reprocessamento e a página "treme".

  // Capítulos na ordem do relatório: cada gráfico ao lado da tabela que ele
  // detalha, e os gráficos do pesquisador por último. Capítulo vazio não entra.
  // Os slots (#lm-slot-*) são preenchidos em injectReportTable, que tem as
  // opções gravadas; os ids dos contêineres de gráfico são os que
  // refreshPubFilters redesenha.
  const RU = window.LMReportUtils;
  const temOrient = !!(stats.supervisions && stats.supervisions.raw && stats.supervisions.raw.length) || supervisionTableHTML !== '';
  const capitulos = [
    { titulo: 'Visão geral', pergunta: 'Os números principais, num relance',
      html: `${RU.programasHTML(stats.supervisions, currentYear)}<div id="lm-resumo-topo">${RU.generateExecutiveSummaryHTML(stats, lattesInfo.length, { rotulos: {
        all: `Toda a carreira (${minYear}–${maxYear})`, last10: `10 anos (${startYearLast10}–${maxYear})`,
        recent: `5 anos (${startYearRecent}–${maxYear})`, custom: rotuloCustom.replace(/ - /g, '–') } })}</div>` },
    { titulo: 'Ficha da área CAPES', pergunta: 'Como está diante dos indicadores da ficha de avaliação da sua área',
      html: RU.fichasCapes() ? '<div id="lm-ficha-capes"></div>' : '' },
    { titulo: 'Produção', pergunta: 'Quanto, onde e com que autoria publica',
      html: `${tableHTML}
         ${RU.tabelasPorIndicadorHTML(lattesInfo,
           { min: minYear, max: maxYear, last10: startYearLast10, recent: startYearRecent, custom: startYearCustom },
           rotuloCustom, highJcr, lowJcr)}
         ${RU.destaquesHTML(lattesInfo, { alto: highJcr, anoAtual: currentYear })}
         <div id="lm-slot-distribuicao" style="display: flex; flex-direction: column; gap: 12px;"></div>
         <div id="lm-slot-fontes" style="display: contents;"></div>` },
    { titulo: 'Impacto', pergunta: 'Quanto a produção é citada', html: citationTableHTML },
    { titulo: 'Formação', pergunta: 'Quantas pessoas forma, e em que nível',
      html: temOrient ? `${supervisionTableHTML}<div id="supervisions-year-container">${RU.generateSupervisionsPerYearGraphHTML(stats.supervisions)}</div>` : '' },
    { titulo: 'Inovação e difusão', pergunta: 'Patentes, registros e participação em eventos', html: patentTableHTML + eventTableHTML },
    { titulo: 'Seus gráficos', pergunta: 'Monte os gráficos que quiser com os dados deste currículo', html: '<div id="lm-graficos-pessoais"></div>' }
  ].filter(c => String(c.html || '').trim());

  return headerHTML + `
    <div id="lm-report-content">
      <div id="lm-report-tables" style="display: flex; flex-direction: column; gap: 12px;">
        ${capitulos.map((c, i) => RU.capituloHTML(i + 1, c.titulo, c.pergunta) + c.html).join('')}
      </div>
    </div>
  `;
}

async function injectReportTable(stats, startYearRecent, startYearLast10, startYearCustom, customYears, currentYear, highJcr, lowJcr, nameLink, minYear, maxYear, lattesInfo, targetAuthorRank = 1) {
  // get main content div (absent na versão impressa do CV)
  const mainContentDiv = cvNovo ? window.LattesMetricsNovo.areaPrincipal() : document.getElementsByClassName('main-content')[0];
  if (!mainContentDiv) {
    console.log('[Lattes Metrics] div .main-content não encontrada. Relatório não será injetado.');
    return;
  }

  const painelHTML = montarPainelDoCv(stats, startYearRecent, startYearLast10, startYearCustom,
    customYears, currentYear, highJcr, lowJcr, nameLink, minYear, maxYear, lattesInfo, targetAuthorRank);

  // create new alert div
  let alertDiv = document.querySelector('#annotation-alert-div');
  if (!alertDiv) {
    alertDiv = document.createElement('div');
    setAttributes(alertDiv, {
      class: 'max-width min-width', // Removed main-content class as it is now nested
      id: 'annotation-alert-div',
      style: `margin-bottom: 10px; border-bottom: 4px double ${COLORS.alertBorder}; padding-bottom: 10px;`
    });
    // inject alert div into Lattes page as the first child of the main content div
    mainContentDiv.insertBefore(alertDiv, mainContentDiv.firstChild);
  }

  const prevDbMount = document.getElementById('lm-db-tools-mount');

  alertDiv.innerHTML = painelHTML;

  if (prevDbMount && prevDbMount.childNodes.length > 0) {
    const newMount = alertDiv.querySelector('#lm-db-tools-mount');
    if (newMount) newMount.replaceWith(prevDbMount);
  }

  const reportContent = alertDiv.querySelector('#lm-report-content');

  // --- Section Toggles ---
  const sections = getSections();
  sections.forEach(s => {
    s.element.style.display = '';
    if (s.footerElement) s.footerElement.style.display = '';
  });

  // Titulos das secoes viram controles de recolher/expandir (substituem os checkboxes)
  setupCollapsibleSections(sections);
  setupGeneralInfoGroup(sections);

  const savedOpcoes = await loadSettings();
  const opcoes = window.LMReportUtils.opcoesEfetivas(savedOpcoes);
  lembrarFiltrosAtual = opcoes.lembrarFiltros;
  // os valores desta montagem (que podem ter vindo dos campos, antes de gravar)
  Object.assign(opcoes, { highJcr, lowJcr, customYears, targetAuthorRank });
  opcoes.cores = { high: COLORS.highJcr, mid: COLORS.midJcr, low: COLORS.lowJcr, none: COLORS.noJcr };
  const togglesHTML = generateSectionToggles(opcoes);
  // Limiares, filtros de faixa e autoria, rank e período ficam no próprio cartão
  // Publicações (o ⚙ guarda só o que vale para a extensão inteira). Entra antes
  // de os ouvintes abaixo procurarem os campos pelos ids.
  const corpoPub = alertDiv.querySelector('#cartao-corpo-publicacoes');
  if (corpoPub) corpoPub.insertAdjacentHTML('afterbegin',
    window.LMReportUtils.controlesPublicacoesHTML({ ids: IDS_OPCOES_CV, o: opcoes, comPeriodo: true }));

  // Distribuição da produção (quadriênio + gráficos) no capítulo Produção, e o
  // diálogo ⚙ (oculto até a engrenagem) no fim do painel.
  const slotDistribuicao = reportContent.querySelector('#lm-slot-distribuicao');
  if (slotDistribuicao) slotDistribuicao.innerHTML = montarAreaDeGraficos(lattesInfo, stats, highJcr, lowJcr);
  const toggleContainer = document.createElement('div');
  toggleContainer.innerHTML = togglesHTML;
  reportContent.appendChild(toggleContainer);

  // Easter egg: o Lattinho (Konami, "lattes" ou 5 cliques no título do painel).
  window.LMReportUtils.ligarMascote(document);
  // Seletores do período do resumo e dos Destaques.
  window.LMReportUtils.ligarAlternancias(document);

  // Lembrete de atualização do próprio Lattes (⚙ → Lembrete).
  mostrarLembreteLattes(reportContent, nameLink).catch(() => {});
  // Versão nova da extensão (só na instalação manual; atualizacao.js).
  mostrarAvisoDeVersao(reportContent);

  // Ficha da área CAPES: a mesma escolha de área do relatório (avaliacao.areas).
  ligarFichaCapes(reportContent.querySelector('#lm-ficha-capes'), {
    publications: lattesInfo, supervisions: stats.supervisions, rawPatents: Array.isArray(stats.patents) ? stats.patents : [],
    wosHIndex: stats.declaredCitations ? stats.declaredCitations.wosHIndex : undefined,
    wosCitations: stats.declaredCitations ? stats.declaredCitations.wosCitations : undefined
  }, highJcr, lowJcr).catch(e => console.error('[Lattes Metrics] ficha CAPES', e));

  // "Seus gráficos": o pesquisador escolhe indicador, divisão, tipo e anos.
  window.LMReportUtils.ligarCriadorDeGraficos(reportContent.querySelector('#lm-graficos-pessoais'), {
    publications: lattesInfo, supervisions: stats.supervisions, patents: stats.patents, events: stats.events,
    alto: highJcr, baixo: lowJcr, anoAtual: currentYear
  });

  // Botão ⤓ (CSV, Excel, PNG) em cada cartão do painel
  window.LMReportUtils.ligarExportacoes(alertDiv, { prefixo: () => (nameLink && nameLink.name) || 'cv' });
  window.LMReportUtils.ligarRolagemTabelas(alertDiv);

  // --- Cache DB Elements ---
  const cachedPubElems = Array.from(articlesRoot().querySelectorAll('.artigo-completo')).map(el => {
    const yearStr = el.getAttribute('data-year');
    const rankStr = el.getAttribute('data-author-rank');
    return {
      el: el,
      level: el.getAttribute('data-jcr-level'),
      qualis: el.getAttribute('data-qualis') || 'NC',
      quartil: el.getAttribute('data-quartile') || 'none',
      oaQuartil: el.getAttribute('data-quartile-oa') || 'none',
      year: yearStr ? parseInt(yearStr) : NaN,
      authorRank: rankStr ? parseInt(rankStr) : -1,
      isFirst: el.getAttribute('data-is-first') === 'true',
      isLast: el.getAttribute('data-is-last') === 'true',
      isGc: el.getAttribute('data-is-gc') === 'true'
    };
  });

  let lastGraphCutoffYear = null;

  // --- Apply Saved Toggles ---
  const saved = await loadSettings();
  if (saved?.toggles) {
    const isReportHidden = saved.toggles.disableReport === true;

    // 0. Global Toggles
    const disableReportCb = document.getElementById('toggle-disable-report');
    if (disableReportCb && saved.toggles.disableReport !== undefined) {
      disableReportCb.checked = saved.toggles.disableReport;
      reportContent.style.display = isReportHidden ? 'none' : '';
      const nameSpan = document.getElementById('lm-report-name');
      if (nameSpan) nameSpan.style.display = isReportHidden ? 'none' : '';
    }

    const disableExtraInfoCb = document.getElementById('toggle-disable-extra-info');
    if (disableExtraInfoCb && saved.toggles.disableExtraInfo !== undefined) {
      disableExtraInfoCb.checked = saved.toggles.disableExtraInfo;
      // Apply style to hide annotations
      let style = document.getElementById('lattes-metrics-extra-info-style');
      if (!style) {
        style = document.createElement('style');
        style.id = 'lattes-metrics-extra-info-style';
        document.head.appendChild(style);
      }
      style.innerHTML = disableExtraInfoCb.checked ? '.lattes-metrics-annotation { display: none !important; }' : '';
    }



    // (As secoes do CV agora sao recolhidas pelo proprio titulo — ver setupCollapsibleSections)

    // 3. JCR Levels (os filtros so voltam se "lembrar filtros" estiver ligado; o
    // dialogo ja nasce com os valores efetivos, aqui so os campos da tabela)
    const filtrosEfetivos = window.LMReportUtils.opcoesEfetivas(saved).filtros;
    ['high', 'mid', 'low', 'none'].forEach(level => {
      const savedVal = filtrosEfetivos.jcr[level];
      const cb = document.getElementById(`toggle-jcr-${level}`);
      if (cb && savedVal !== undefined) cb.checked = savedVal;
      const tCb = document.getElementById(`tbl-chk-${level}`);
      if (tCb && savedVal !== undefined) tCb.checked = savedVal;
    });

    // 4. Period
    {
      const radio = document.querySelector(`input[name="toggle-period"][value="${filtrosEfetivos.period}"]`);
      if (radio) radio.checked = true;
    }

    // 5. Author Roles
    ['first', 'last', 'others', 'gc'].forEach(role => {
      const savedVal = filtrosEfetivos.author[role];
      const cb = document.getElementById(`toggle-author-${role}`);
      if (cb && savedVal !== undefined) cb.checked = savedVal;
      const tCb = document.getElementById(`tbl-chk-${role}`);
      if (tCb && savedVal !== undefined) tCb.checked = savedVal;
    });

    // Sync table header checkboxes with bottom toggles
    ['high', 'mid', 'low', 'none'].forEach(level => {
      const tCb = document.getElementById(`tbl-chk-${level}`);
      if (tCb) tCb.addEventListener('change', (e) => {
        const bCb = document.getElementById(`toggle-jcr-${level}`);
        if (bCb) { bCb.checked = e.target.checked; bCb.dispatchEvent(new Event('change')); }
      });
    });
    ['gc'].forEach(role => {
      const tCb = document.getElementById(`tbl-chk-${role}`);
      if (tCb) tCb.addEventListener('change', (e) => {
        const bCb = document.getElementById(`toggle-author-${role}`);
        if (bCb) { bCb.checked = e.target.checked; bCb.dispatchEvent(new Event('change')); }
      });
    });

  }

  window.LMReportUtils.ligarDialogoOpcoes(document, IDS_OPCOES_CV);
  const lembrarCb = document.getElementById(IDS_OPCOES_CV.lembrar);
  if (lembrarCb) lembrarCb.addEventListener('change', () => {
    lembrarFiltrosAtual = lembrarCb.checked;
    saveSettings();
  });

  // Apply visibility based on JCR/Period/Author (Initial Refresh).
  // Fora do bloco de settings salvos para funcionar também na primeira execução.
  const filtrarCbInit = document.getElementById('tbl-chk-filtrar');
  if (filtrarCbInit) {
    filtrarCbInit.addEventListener('change', () => {
      refreshPubFilters(true);
    });
  }

  refreshPubFilters();

  // Table Toggle Listeners
  // O clique em qualquer ponto do cabecalho colapsa/expande a tabela, nao apenas no icone.
  document.querySelectorAll('.toggle-table-btn').forEach(btn => {
    const targetId = btn.getAttribute('data-target');
    // celula do cabecalho (fallback para o proprio icone, se a estrutura mudar)
    const header = btn.closest('.lm-cartao-cab') || btn.closest('th') || btn.parentElement || btn;
    header.style.cursor = 'pointer';
    header.style.userSelect = 'none';

    header.addEventListener('click', (e) => {
      // nao interfere com os controles que ficam dentro do cabecalho
      // (ex.: limiares de JCR, caixa "Filtrar", campo de anos)
      if (e.target !== header && e.target.closest && e.target.closest('input, select, label, a, button')) return;

      e.stopPropagation();
      // corpo do cartão (tabelaCartaoHTML / cartaoHTML com idCorpo)
      const corpo = document.getElementById('cartao-corpo-' + targetId);
      if (corpo) {
        const recolher = corpo.style.display !== 'none';
        corpo.style.display = recolher ? 'none' : 'flex';
        btn.innerText = recolher ? '▸' : '▾';
        jcrTablesState[targetId] = recolher;
        saveSettings();
      }
    });
  });

  // Listeners for Global Toggles
  const disableReportCb = document.getElementById('toggle-disable-report');
  if (disableReportCb) {
    disableReportCb.addEventListener('change', () => {
      const isHidden = disableReportCb.checked;
      reportContent.style.display = isHidden ? 'none' : '';
      const nameSpan = document.getElementById('lm-report-name');
      if (nameSpan) nameSpan.style.display = isHidden ? 'none' : '';

      // As secoes do CV nao dependem mais deste toggle: elas sao recolhidas/expandidas
      // pelo proprio titulo, e esse estado e do usuario.

      refreshPubFilters();
      saveSettings();
    });
  }

  const disableExtraInfoCb = document.getElementById('toggle-disable-extra-info');
  if (disableExtraInfoCb) {
    disableExtraInfoCb.addEventListener('change', () => {
      let style = document.getElementById('lattes-metrics-extra-info-style');
      if (!style) {
        style = document.createElement('style');
        style.id = 'lattes-metrics-extra-info-style';
        document.head.appendChild(style);
      }
      style.innerHTML = disableExtraInfoCb.checked ? '.lattes-metrics-annotation { display: none !important; }' : '';
      saveSettings();
    });
  }

  // Botão do relatório individual do CV atual
  const viewCvReportBtn = document.getElementById('btn-view-cv-report');
  if (viewCvReportBtn) {
    viewCvReportBtn.addEventListener('click', () => {
      if (window.LMDBTools && typeof window.LMDBTools.viewCurrentReport === 'function') {
        window.LMDBTools.viewCurrentReport();
      }
    });
  }

  // Botão de salvar o CV em HTML: sob demanda, nunca automático
  const saveCvXmlBtn = document.getElementById('btn-save-cv-xml');
  if (saveCvXmlBtn) {
    saveCvXmlBtn.addEventListener('click', () => saveCvXmlJson(nameLink, saveCvXmlBtn));
  }
  const saveCvHtmlBtn = document.getElementById('btn-save-cv-html');
  if (saveCvHtmlBtn) {
    saveCvHtmlBtn.addEventListener('click', () => saveCvHtmlFile(nameLink, saveCvHtmlBtn));
  }

  const disableGraphsCb = document.getElementById('toggle-disable-graphs');
  if (disableGraphsCb) {
    disableGraphsCb.addEventListener('change', () => {
      const graphsWrapper = document.getElementById('graphs-wrapper');
      if (graphsWrapper) graphsWrapper.style.display = disableGraphsCb.checked ? 'none' : 'flex';
      saveSettings();
    });
  }

  // Listeners for Inputs
  ['high-jcr-input', 'low-jcr-input', 'custom-year-input', 'target-author-rank-input'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => {
      saveSettings();
      processLattesPage(nameLink);
    });
  });



  // 3. Unified Publication Filters (JCR Level + Time Span + Author Role)
  function refreshPubFilters(isFiltrarClick = false) {
    const filtrarCb = document.getElementById('tbl-chk-filtrar');
    const isTableFiltered = filtrarCb ? filtrarCb.checked : false;

    const isReportHidden = document.getElementById('toggle-disable-report')?.checked ?? false;

    const selectedJcrLevels = {
      high: document.getElementById('toggle-jcr-high')?.checked ?? true,
      mid: document.getElementById('toggle-jcr-mid')?.checked ?? true,
      low: document.getElementById('toggle-jcr-low')?.checked ?? true,
      none: document.getElementById('toggle-jcr-none')?.checked ?? true
    };

    const periodChecked = document.querySelector('input[name="toggle-period"]:checked');
    const selectedPeriod = periodChecked ? periodChecked.value : 'all';
    let cutoffYear = 0;
    if (selectedPeriod === 'recent') cutoffYear = startYearRecent;
    else if (selectedPeriod === 'last10') cutoffYear = startYearLast10;
    else if (selectedPeriod === 'custom') cutoffYear = startYearCustom;

    const selectedRoles = {
      first: document.getElementById('toggle-author-first')?.checked ?? true,
      last: document.getElementById('toggle-author-last')?.checked ?? true,
      others: document.getElementById('toggle-author-others')?.checked ?? true,
      gc: document.getElementById('toggle-author-gc')?.checked ?? true
    };

    // Sync from bottom to top checkboxes
    ['high', 'mid', 'low', 'none'].forEach(level => {
      const tCb = document.getElementById(`tbl-chk-${level}`);
      if (tCb) tCb.checked = selectedJcrLevels[level];
    });
    ['gc'].forEach(role => {
      const tCb = document.getElementById(`tbl-chk-${role}`);
      if (tCb) tCb.checked = selectedRoles[role];
    });

    const visibleYears = new Set();
    cachedPubElems.forEach(pub => {
      const matchesJcr = selectedJcrLevels[pub.level];
      const matchesPeriod = isNaN(pub.year) || pub.year >= cutoffYear;

      let matchesRole = false;
      const targetRank = parseInt(document.getElementById('target-author-rank-input')?.value) || targetAuthorRank || 1;
      if (pub.isGc) {
        // GC papers are controlled independently by the GC checkbox
        matchesRole = selectedRoles.gc;
      } else {
        // Non-GC papers are controlled by the First/Rank, Last, and Others checkboxes
        let isTargetRank = false;
        if (targetRank === 1) {
          isTargetRank = pub.isFirst;
        } else {
          isTargetRank = pub.authorRank === targetRank;
        }
        if (isTargetRank && selectedRoles.first) matchesRole = true;
        if (pub.isLast && selectedRoles.last) matchesRole = true;

        const isOther = !isTargetRank && !pub.isLast;
        if (isOther && selectedRoles.others) matchesRole = true;
      }

      const isVisible = (matchesJcr && matchesPeriod && matchesRole);
      if (isVisible && !isNaN(pub.year)) {
        visibleYears.add(pub.year);
      }

      if (isReportHidden) {
        pub.el.style.display = ''; // Show everything if report is hidden
      } else {
        pub.el.style.display = isVisible ? '' : 'none';
      }
    });

    // Update year separators visibility
    document.querySelectorAll('.lattes-metrics-year-separator').forEach(sep => {
      const year = parseInt(sep.getAttribute('data-year'));
      if (isReportHidden) {
        sep.style.display = '';
      } else {
        sep.style.display = visibleYears.has(year) ? '' : 'none';
      }

      // Re-apply collapse state if collapsed
      if (sep.getAttribute('data-collapsed') === 'true') {
        let nextNode = sep.nextElementSibling;
        while(nextNode && !nextNode.classList.contains('lattes-metrics-year-separator') && nextNode.tagName !== 'H1' && nextNode.tagName !== 'H2' && !nextNode.classList.contains('layout-cell-pad-5')) {
          if (nextNode.style.display !== 'none') {
            nextNode.setAttribute('data-original-display', nextNode.style.display);
            nextNode.style.display = 'none';
          }
          nextNode = nextNode.nextElementSibling;
        }
      }
    });


    // Update graphs based on period filter and role options
    const filteredLattesInfo = lattesInfo.filter(pub => isNaN(pub.year) || pub.year >= cutoffYear);
    if (cutoffYear !== lastGraphCutoffYear) {
      lastGraphCutoffYear = cutoffYear;
      const histogramContainer = document.getElementById('histogram-container');
      const papersYearContainer = document.getElementById('papers-year-container');
      const supervisionsYearContainer = document.getElementById('supervisions-year-container');

      if (histogramContainer) histogramContainer.innerHTML = window.LMReportUtils.generateHistogramHTML(filteredLattesInfo, highJcr, lowJcr);
      if (papersYearContainer) papersYearContainer.innerHTML = window.LMReportUtils.generatePapersPerYearGraphHTML(filteredLattesInfo, highJcr, lowJcr);

      if (supervisionsYearContainer && stats && stats.supervisions) {
        const rawFiltered = (stats.supervisions.raw || []).filter(item => isNaN(item.year) || item.year >= cutoffYear);
        supervisionsYearContainer.innerHTML = window.LMReportUtils.generateSupervisionsPerYearGraphHTML(rawFiltered);
      }
    }

    const authorRankHistogramContainer = document.getElementById('author-rank-histogram-container');
    if (authorRankHistogramContainer) {
      const showLast = selectedRoles ? selectedRoles.last !== false : true;
      const showGc = selectedRoles ? selectedRoles.gc !== false : true;
      authorRankHistogramContainer.innerHTML = window.LMReportUtils.generateAuthorRankHistogramHTML(filteredLattesInfo, highJcr, lowJcr, showLast, showGc);
    }

    const tbody = document.getElementById('tbody-publicacoes');
    if (tbody) {
      const previousState = tbody.getAttribute('data-table-filtered') === 'true';
      if (!isTableFiltered && !previousState) {
        // Table is already showing unfiltered data; do not recalculate or replace DOM to preserve UI and reduce ops
        return;
      }
      tbody.setAttribute('data-table-filtered', isTableFiltered ? 'true' : 'false');

      const cyInput = document.getElementById('custom-year-input');
      const currentCustomYears = cyInput ? cyInput.value : customYears;
      let tableStats = stats;

      if (isTableFiltered) {
        const targetRank = parseInt(document.getElementById('target-author-rank-input')?.value) || targetAuthorRank || 1;
        const filteredForStats = lattesInfo.filter(pub => {
          const impactFactorStr = window.LMReportUtils.valorJcr(pub);
          const category = window.LMReportUtils.faixaDeJcr(impactFactorStr, highJcr, lowJcr);
          const ifVal = category === 'noJcr' ? 0 : parseFloat(impactFactorStr);

          let passesRole = false;
          if (pub.hasEtAl) {
            passesRole = selectedRoles.gc;
          } else {
            let isTargetRank = false;
            if (targetRank === 1) {
              isTargetRank = pub.isFirstAuthor !== undefined ? pub.isFirstAuthor : (pub.authorRank === 1);
            } else {
              isTargetRank = pub.authorRank === targetRank;
            }
            let isLast = pub.isLastAuthor !== undefined ? pub.isLastAuthor : (pub.authorRank === pub.authorCount && pub.authorCount > 1 && !pub.hasEtAl);
            if (isTargetRank && selectedRoles.first) passesRole = true;
            if (isLast && selectedRoles.last) passesRole = true;
            const isOther = !isTargetRank && !isLast;
            if (isOther && selectedRoles.others) passesRole = true;
          }

          let jcrLevelKey = category === 'noJcr' ? 'none' : category;
          let passesJcr = selectedJcrLevels[jcrLevelKey];

          return passesRole && passesJcr;
        });

        tableStats = window.LMReportUtils.calculateReportStats(
            filteredForStats, stats.patents, stats.events, stats.supervisions, stats.declaredCitations,
            currentYear, currentCustomYears, startYearRecent, startYearLast10, startYearCustom, highJcr, lowJcr, targetRank
        );
      }

      tbody.innerHTML = `
        ${window.LMReportUtils.corpoTabelaPublicacoes(tableStats,
          { min: minYear, max: maxYear, last10: startYearLast10, recent: startYearRecent },
          `${currentCustomYears} ${currentCustomYears == 1 || currentCustomYears == 0 ? 'ano' : 'anos'} (${startYearCustom} - ${maxYear})`, highJcr, lowJcr)}
      `;
    }
  }

  // Add listeners for JCR checkboxes and color pickers
  ['high', 'mid', 'low', 'none'].forEach(level => {
    const cb = document.getElementById(`toggle-jcr-${level}`);
    if (cb) cb.addEventListener('change', () => {
      refreshPubFilters();
      saveSettings();
    });

    const colorPicker = document.getElementById(`color-jcr-${level}`);
    if (colorPicker) colorPicker.addEventListener('change', () => {
      saveSettings().then(() => {
        processLattesPage(nameLink);
      });
    });
  });

  // Add listeners for Period radios
  document.querySelectorAll('input[name="toggle-period"]').forEach(radio => {
    radio.addEventListener('change', () => {
      refreshPubFilters();
      saveSettings();
    });
  });

  // Add listeners for Author Role checkboxes
  ['first', 'last', 'others', 'gc'].forEach(role => {
    const cb = document.getElementById(`toggle-author-${role}`);
    if (cb) cb.addEventListener('change', () => {
      refreshPubFilters();
      saveSettings();
    });
  });

  // RID Extraction and Private Tools Hook
  const performRidExtractionAndInitPrivateTools = (isUnlocked) => {
      const injectRidTable = (ridStats) => {
          const citationContainer = document.getElementById('tbody-citacoes')?.closest('.rodape-cv');
          if (citationContainer) {
              const existing = document.getElementById('rid-stats-table');
              if (existing) existing.remove();
              
              const ridHtml = window.LMReportUtils.generateRidTableHTML(ridStats, nameLink.researcherIdLink, isUnlocked);
              citationContainer.insertAdjacentHTML('afterend', ridHtml);
          }
      };

      if (nameLink.researcherIdLink) {
          if (window.cachedRidStats) {
              const ridStatsOrNull = window.cachedRidStats._failed ? null : window.cachedRidStats;
              if (ridStatsOrNull) injectRidTable(ridStatsOrNull);
              if (typeof window.LMDBTools !== 'undefined') {
                  window.LMDBTools.init('lm-db-tools-mount', nameLink, stats, lattesInfo, ridStatsOrNull);
              }
          } else if (!window.isFetchingRidStats) {
              window.isFetchingRidStats = true;
              
              // Safety timeout: If background doesn't respond in 45s, reset the flag
              const ridTimeout = setTimeout(() => {
                  if (window.isFetchingRidStats) {
                      console.warn("[RID Extraction Content Script] Safety timeout triggered.");
                      window.isFetchingRidStats = false;
                      hideLoading();
                  }
              }, 45000);

              console.log(`[RID Extraction Content Script] Sending 'fetch_rid_stats' to background for ${nameLink.researcherIdLink}`);
              chrome.runtime.sendMessage(
                  { action: 'fetch_rid_stats', url: nameLink.researcherIdLink },
                  (response) => {
                      clearTimeout(ridTimeout);
                      if (chrome.runtime.lastError) {
                          console.warn(`[RID Extraction Content Script] Background communication warning:`, chrome.runtime.lastError.message);
                      }
                      console.log(`[RID Extraction Content Script] Received response from background:`, response);
                      window.isFetchingRidStats = false;
                      if (response && response.success) {
                          window.cachedRidStats = response.stats;
                      } else {
                          console.warn(`[RID Extraction Content Script] Fetch failed or no success flag:`, response);
                          window.cachedRidStats = { _failed: true };
                      }
                      
                      // Explicitly try to hide loading now that RID is done
                      hideLoading();
                      
                      // Trigger a fresh re-parse of the DOM so that the final init call
                      // uses the latest JCR and Citation metrics that loaded in the background!
                      processLattesPage(nameLink);
                  }
              );
          } else {
              // Currently fetching in the background. Init LMDBTools so UI is rendered.
              // It will be re-initialized when the fetch completes.
              if (typeof window.LMDBTools !== 'undefined') {
                  window.LMDBTools.init('lm-db-tools-mount', nameLink, stats, lattesInfo, null);
              }
          }
      } else {
          if (typeof window.LMDBTools !== 'undefined') {
              window.LMDBTools.init('lm-db-tools-mount', nameLink, stats, lattesInfo, null);
          }
      }
  };

  if (typeof window.LMDBTools !== 'undefined') {
      window.LMDBTools.loadSettings().then(() => {
          performRidExtractionAndInitPrivateTools(window.LMDBTools.isUnlocked);
      });
  } else {
      performRidExtractionAndInitPrivateTools(false);
  }

  // Final check to hide loading if everything is done
  setTimeout(() => {
      const pendingJcr = document.querySelectorAll('.ajaxJCR:not([original-title])');
      if (pendingJcr.length === 0 && !window.isFetchingRidStats) {
          hideLoading();
      }
      // Com a pagina estabilizada, guarda uma copia do CV nas pastas das propostas
      // em que este pesquisador participa (se houver alguma).
      saveCvToProposalFolders(nameLink);
  }, 2000); // Give it a bit more time to stabilize
}

// Monta uma copia autossuficiente do CV: remove a interface injetada pela extensao,
// embute imagens como data: URIs, inlineia as folhas de estilo e neutraliza scripts.
async function buildStandaloneCvHtml() {
  const clone = document.documentElement.cloneNode(true);
  clone.querySelectorAll(
    '#annotation-alert-div, #lattes-metrics-loader, #lm-db-tools-mount, #lattes-metrics-extra-info-style, #lm-private-toast'
  ).forEach(el => el.remove());

  // A copia salva deve conter o CV COMPLETO: desfaz na copia (nunca na pagina) tudo o
  // que os filtros da extensao ocultaram — secoes, publicacoes filtradas por JCR/periodo/
  // autoria e blocos recolhidos pelos separadores de ano.
  clone.querySelectorAll(
    'div.title-wrapper, br.clear, .artigo-completo, .lattes-metrics-year-separator, [data-original-display]'
  ).forEach(el => {
    if (el.style && el.style.display === 'none') {
      el.style.display = el.getAttribute('data-original-display') || '';
    }
    el.removeAttribute('data-original-display');
  });

  // Secoes recolhidas pelo clique no titulo voltam a aparecer na copia, devolvendo o
  // display que tinham antes (preserva o que o proprio Lattes mantem oculto).
  clone.querySelectorAll('[data-lm-collapsed]').forEach(el => {
    el.style.display = el.getAttribute('data-lm-prev-display') || '';
    el.removeAttribute('data-lm-collapsed');
    el.removeAttribute('data-lm-prev-display');
  });

  // Remove os controles de recolher injetados pela extensao (marcador e titulo do Resumo)
  clone.querySelectorAll('.lm-section-toggle, h1.lm-section-title, .lm-group-header').forEach(el => el.remove());
  clone.querySelectorAll('[data-lm-collapsible]').forEach(wrapper => {
    wrapper.removeAttribute('data-lm-collapsible');
    const titulo = wrapper.querySelector('h1, h2, h3');
    if (titulo) {
      titulo.style.cursor = '';
      titulo.style.userSelect = '';
      titulo.removeAttribute('title');
    }
  });

  // Separadores de ano recolhidos passam a aparecer expandidos na copia
  clone.querySelectorAll('.lattes-metrics-year-separator[data-collapsed="true"]').forEach(sep => {
    sep.setAttribute('data-collapsed', 'false');
    const icone = sep.querySelector('.lm-collapse-icon');
    if (icone) icone.textContent = '▾';
  });

  // Os icones de link do Lattes (DOI, INPI, curriculo de coautor) sao sprites baixados
  // do servidor: na copia salva viram um retangulo vazio e o link so se revela ao passar
  // o mouse. Cada um deles ganha um icone de link desenhado no proprio arquivo — pela
  // posicao no CV ja se sabe para onde o link leva.
  const ICONE_LINK =
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" '
    + 'fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" '
    + 'stroke-linejoin="round" style="vertical-align: middle;">'
    + '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>'
    + '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'
    + '</svg>';

  clone.querySelectorAll('a[href]').forEach(a => {
    const href = (a.getAttribute('href') || '').trim();
    // Ancoras internas (#secao) e javascript: nao levam a lugar nenhum na copia
    if (!/^https?:/i.test(href)) return;
    // So os links sem nada visivel: os que tem texto ou imagem propria ja se anunciam
    if (a.textContent.trim() !== '' || a.querySelector('img, svg')) return;
    // A barra do topo do Lattes (fonte, contraste, ajuda) nao faz parte do curriculo
    const classes = (a.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    if (classes.some(c => c === 'bt-menu-header' || c.indexOf('icons-top') === 0)) return;

    // Sem as classes de sprite o link deixa de reservar o retangulo vazio
    const restantes = classes.filter(c => c.indexOf('icone-') !== 0 && c.indexOf('icons-') !== 0);
    if (restantes.length > 0) a.setAttribute('class', restantes.join(' '));
    else a.removeAttribute('class');

    if (!a.getAttribute('title')) a.setAttribute('title', href);
    a.style.cssText = 'display: inline-block; width: auto; height: auto; background: none; '
      + 'margin: 0 4px 0 0; color: #3a52cb; text-decoration: none; line-height: 1;';
    a.innerHTML = ICONE_LINK;
  });

  let html = '<!DOCTYPE html>' + String.fromCharCode(10) + clone.outerHTML;

  // Os assets sao buscados pelo service worker (evita bloqueios de origem cruzada)
  const viaBackground = (action) => (url) => new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ action, url }, (res) => {
        if (chrome.runtime.lastError || !res || !res.success) { resolve(null); return; }
        resolve(action === 'fetch_arraybuffer' ? { base64: res.base64, mime: res.mime } : res.text);
      });
    } catch (e) { resolve(null); }
  });

  const utils = window.LMReportUtils;
  if (utils && typeof utils.embedAssets === 'function') {
    html = await utils.embedAssets(html, location.href, viaBackground('fetch_arraybuffer'), viaBackground('fetch_url'));
  }
  if (utils && typeof utils.makeSelfContainedHtml === 'function') {
    // fallbackStyles: false preserva a aparencia original do curriculo
    html = utils.makeSelfContainedHtml(html, location.href, { fallbackStyles: false });
  }
  return html;
}

// Quantas anotacoes de JCR ainda nao chegaram. O Lattes preenche o atributo
// original-title de cada .ajaxJCR por AJAX, uma requisicao por periodico: enquanto
// isso nao termina, os artigos aparecem como "Nao classificado".
function contarJcrPendentes() {
  return document.querySelectorAll('.ajaxJCR:not([original-title])').length;
}

function cvDadosProntos() {
  return contarJcrPendentes() === 0 && !window.isFetchingRidStats;
}

async function saveCvToProposalFolders(nameLink, tentativa = 0) {
  if (window.__jcrCvProposalSaveDone) return;
  const DB = window.LMDBTools;
  if (!DB || typeof DB.findProposalsForResearcher !== 'function') return;

  const lattesId = (DB.currentCvData && DB.currentCvData.lattesId) || '';
  const nome = (nameLink && nameLink.name) || '';
  if (!lattesId && !nome) return;

  // Trava de execucao em curso. processLattesPage roda a cada re-render do relatorio
  // (chegada dos JCR, do RID, mudanca de filtro) e cada passagem agenda o seu proprio
  // salvamento. Entre a entrada aqui e a marca __jcrCvProposalSaveDone ha DUAS leituras
  // completas de chrome.storage (findProposalsForResearcher -> getDB -> get(null)), que
  // num banco grande levam tempo de sobra para uma segunda chamada entrar e salvar de
  // novo: dois downloads do mesmo arquivo, e o Chrome abre "Salvar como" no segundo
  // porque nao consegue sobrescrever o que o primeiro ainda esta escrevendo.
  if (window.__jcrCvProposalSaveEmCurso) return;
  window.__jcrCvProposalSaveEmCurso = true;

  try {
    const alvos = await DB.findProposalsForResearcher(lattesId, nome);
    if (!alvos || alvos.length === 0) return;   // nao pertence a nenhuma proposta: nada a fazer

    // Espera os fatores de impacto chegarem antes de salvar. Sem isso a copia era
    // gravada aos 2s com boa parte dos artigos ainda como "Nao classificado".
    const MAX_TENTATIVAS = 40;   // ~60s de espera
    if (!cvDadosProntos() && tentativa < MAX_TENTATIVAS) {
      if (window.__jcrCvProposalSaveTimer) return;   // ja existe uma espera em curso
      if (tentativa === 0) {
        console.log(`[Lattes Metrics] Aguardando ${contarJcrPendentes()} fator(es) de impacto antes de salvar o CV...`);
      }
      window.__jcrCvProposalSaveTimer = setTimeout(() => {
        window.__jcrCvProposalSaveTimer = null;
        saveCvToProposalFolders(nameLink, tentativa + 1);
      }, 1500);
      return;
    }

    const pendentes = contarJcrPendentes();
    if (pendentes > 0) {
      console.warn(`[Lattes Metrics] Tempo esgotado: ${pendentes} fator(es) de impacto nao chegaram. Salvando assim mesmo.`);
    }

    // Sem proposta esperando por este CV nao ha o que salvar: sai antes de montar a
    // copia autossuficiente, que clona a pagina e embute CSS e imagens.
    const propostasAlvo = (typeof DB.findProposalsForResearcher === 'function')
        ? await DB.findProposalsForResearcher(lattesId, nome) : [];
    if (!propostasAlvo || propostasAlvo.length === 0) {
        window.__jcrCvProposalSaveDone = true;
        return;
    }

    window.__jcrCvProposalSaveDone = true;
    const html = await buildStandaloneCvHtml();
    const res = await DB.saveCvToMatchingProposals(lattesId, nome, html);

    if (res.propostas.length > 0) {
      const aviso = pendentes > 0 ? ` (${pendentes} sem JCR: dados incompletos)` : '';
      DB.showToast(`CV salvo na pasta de ${res.propostas.length} proposta(s): ${res.propostas.join(', ')}${aviso}`,
                   pendentes > 0 ? '#e67e22' : '#4CAF50');
      console.log('[Lattes Metrics] CV salvo nas propostas:', res.propostas);
    }
  } catch (e) {
    window.__jcrCvProposalSaveDone = false;   // permite nova tentativa
    console.warn('[Lattes Metrics] falha ao salvar o CV nas pastas das propostas', e);
  } finally {
    // libera em qualquer saida, inclusive nos returns do caminho de espera pelos JCR
    window.__jcrCvProposalSaveEmCurso = false;
  }
}

// Salva o CV num arquivo HTML autossuficiente, so quando o usuario clica no 💾. E a
// mesma copia que saveCvToProposalFolders grava nas pastas das propostas
// (buildStandaloneCvHtml: CV completo, sem os filtros da extensao, com CSS e imagens
// embutidos), mas vai para Downloads/lattesData/, valha o CV para proposta ou nao.
async function saveCvHtmlFile(nameLink, btn) {
  if (btn && btn.disabled) return;
  const DB = window.LMDBTools;
  const lattesId = (DB && DB.currentCvData && DB.currentCvData.lattesId)
    || ((nameLink && nameLink.link) || '').match(/\b\d{16}\b/)?.[0] || '';
  const nome = (nameLink && nameLink.name) || '';
  const avisar = (msg, cor) => {
    if (DB && typeof DB.showToast === 'function') DB.showToast(msg, cor);
    else alert(msg);
  };

  // Com fatores de impacto ainda chegando, a copia sairia com artigos "Nao classificado"
  const pendentes = contarJcrPendentes();
  if (pendentes > 0 && !confirm(`Ainda faltam ${pendentes} fator(es) de impacto para carregar. `
      + 'A cópia sairá com esses artigos sem JCR.\n\nSalvar assim mesmo?')) {
    return;
  }

  const rotulo = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  try {
    const html = await buildStandaloneCvHtml();
    const nomeSeguro = (DB && typeof DB._nomeSeguro === 'function') ? DB._nomeSeguro(nome) : '';
    const partes = [nomeSeguro, lattesId ? `curriculo_lattes_${lattesId}` : 'curriculo_lattes'].filter(Boolean);
    const filename = `lattesData/${partes.join(' - ')}.html`;

    const res = await new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ action: 'download_data', data: html, filename }, (r) => {
          if (chrome.runtime.lastError) resolve({ success: false, error: chrome.runtime.lastError.message });
          else resolve(r || { success: false, error: 'sem resposta do serviço da extensão' });
        });
      } catch (e) { resolve({ success: false, error: e.message }); }
    });

    if (res.success) {
      avisar(`CV salvo em Downloads/${filename}`, '#4CAF50');
    } else {
      avisar(`Não foi possível salvar o CV: ${res.error || 'erro desconhecido'}`, '#e53935');
    }
  } catch (e) {
    console.warn('[Lattes Metrics] falha ao montar a cópia do CV', e);
    avisar(`Não foi possível montar a cópia do CV: ${e.message}`, '#e53935');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = rotulo || '💾'; }
  }
}

// Baixa o Lattes completo em XML (esquema do CNPq, montado das seções da API
// pública: LattesMetricsXml) e o mesmo conteúdo em JSON, para Downloads/lattesData/.
async function saveCvXmlJson(nameLink, btn) {
  if (btn && btn.disabled) return;
  const DB = window.LMDBTools, LX = window.LattesMetricsXml;
  const lattesId = (DB && DB.currentCvData && DB.currentCvData.lattesId)
    || ((nameLink && nameLink.link) || '').match(/\b\d{16}\b/)?.[0] || '';
  const avisar = (msg, cor) => {
    if (DB && typeof DB.showToast === 'function') DB.showToast(msg, cor);
    else alert(msg);
  };
  if (!LX) return;
  if (!LX.idValido(lattesId)) { avisar('Este CV não mostra o ID Lattes de 16 dígitos: não dá para baixar o XML.', '#e53935'); return; }
  const rotulo = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  try {
    const r = await LX.baixar(lattesId);
    const nomeSeguro = (DB && typeof DB._nomeSeguro === 'function') ? DB._nomeSeguro(r.nome || (nameLink && nameLink.name) || '') : '';
    const base = 'lattesData/' + [nomeSeguro, `curriculo_lattes_${lattesId}`].filter(Boolean).join(' - ');
    const enviar = (data, filename, mime) => new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ action: 'download_data', data, filename, mime }, (x) => {
          if (chrome.runtime.lastError) resolve({ success: false, error: chrome.runtime.lastError.message });
          else resolve(x || { success: false, error: 'sem resposta do serviço da extensão' });
        });
      } catch (e) { resolve({ success: false, error: e.message }); }
    });
    const a = await enviar(r.xml, base + '.xml', 'application/xml');
    const b = await enviar(JSON.stringify(r.json, null, 2), base + '.json', 'application/json');
    if (a.success && b.success) {
      avisar(`Lattes completo salvo em Downloads/${base}.xml e .json${r.erros.length ? ` (sem: ${r.erros.map(e => e.split(':')[0]).join(', ')})` : ''}`, '#4CAF50');
    } else {
      avisar(`Não foi possível salvar: ${(a.error || b.error) || 'erro desconhecido'}`, '#e53935');
    }
  } catch (e) {
    console.warn('[Lattes Metrics] falha ao baixar o XML do Lattes', e);
    avisar(`Não foi possível baixar o Lattes completo: ${e.message}`, '#e53935');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = rotulo || '🧾'; }
  }
}

// Torna o titulo de cada secao do CV clicavel para recolher/expandir o seu conteudo.
// Substitui os antigos checkboxes "Mostrar/Ocultar Secoes". O estado e guardado por id de
// secao (a ancora do Lattes, estavel entre curriculos) e reaplicado ao abrir outros CVs.
function setupCollapsibleSections(sections) {
  sections.forEach(section => {
    const wrapper = section.element;
    if (!wrapper || wrapper.getAttribute('data-lm-collapsible') === 'true') return;

    // O cabecalho pode ser <a name><h1></a> ou apenas <h1>. Na secao "Resumo" o <h1> vem
    // vazio e oculto (ui-hidden), entao injetamos um titulo proprio para haver onde clicar.
    let headerHost = wrapper.querySelector('a[name]') || wrapper.querySelector('h1, h2, h3');
    let clickable = headerHost && headerHost.querySelector('h1, h2, h3') || headerHost;

    const semTitulo = !clickable || !clickable.textContent.trim() ||
                      (clickable.className || '').includes('ui-hidden');
    if (semTitulo) {
      const titulo = document.createElement('h1');
      titulo.className = 'lm-section-title';
      titulo.textContent = section.label || 'Resumo';
      wrapper.insertBefore(titulo, wrapper.firstChild);
      headerHost = titulo;
      clickable = titulo;
    }
    if (!clickable) return;

    // Conteudo recolhivel: tudo dentro do wrapper, menos o cabecalho e o separador
    const conteudo = Array.from(wrapper.children).filter(ch =>
      ch !== headerHost && !headerHost.contains(ch) && !ch.matches('hr.separator'));
    if (conteudo.length === 0) return;

    const icone = document.createElement('span');
    icone.className = 'lm-section-toggle';
    icone.style.cssText = `display: inline-block; margin-right: 10px; font-size: 0.6em; font-weight: bold; font-family: monospace; vertical-align: middle; letter-spacing: -0.5px; color: ${COLORS.midJcr};`;
    clickable.insertBefore(icone, clickable.firstChild);

    clickable.style.cursor = 'pointer';
    clickable.style.userSelect = 'none';
    clickable.title = 'Clique para recolher/expandir esta secao';

    const aplicar = (recolhido) => {
      // Guarda o display anterior ao recolher e o devolve ao expandir. Sem isso, expandir
      // faria display='' em todos os filhos e revelaria o que o PROPRIO Lattes mantem
      // oculto. O atributo data-lm-collapsed ainda marca o que foi escondido por nos,
      // para o salvamento do CV saber o que reexpandir.
      const marcar = (el) => {
        if (recolhido) {
          if (!el.hasAttribute('data-lm-collapsed')) {
            el.setAttribute('data-lm-prev-display', el.style.display || '');
            el.setAttribute('data-lm-collapsed', 'true');
            el.style.display = 'none';
          }
        } else if (el.hasAttribute('data-lm-collapsed')) {
          el.style.display = el.getAttribute('data-lm-prev-display') || '';
          el.removeAttribute('data-lm-collapsed');
          el.removeAttribute('data-lm-prev-display');
        }
      };
      conteudo.forEach(marcar);
      if (section.footerElement) marcar(section.footerElement);
      icone.textContent = recolhido ? '▸' : '▾';
    };

    aplicar(jcrSectionsCollapsed[section.id] === true);

    clickable.addEventListener('click', (e) => {
      // links internos do cabecalho continuam funcionando
      if (e.target !== clickable && e.target.closest && e.target.closest('a[href], input, button')) return;
      e.preventDefault();
      const recolhido = !(jcrSectionsCollapsed[section.id] === true);
      jcrSectionsCollapsed[section.id] = recolhido;
      aplicar(recolhido);
      saveSettings();
    });

    wrapper.setAttribute('data-lm-collapsible', 'true');
  });
}

// Agrupa sob um unico titulo "Informacoes Gerais" as secoes que ficam entre o Resumo e a
// primeira secao de Producoes (Identificacao, Enderecos, Formacao, Atuacao, Idiomas...).
// Corresponde ao antigo checkbox "Dados gerais", que escondia todas de uma vez.
//
// O grupo esconde as SECOES INTEIRAS (o wrapper de cada uma); o recolher individual de
// cada titulo continua agindo sobre o conteudo dentro do wrapper. Como sao alvos
// diferentes, os dois estados convivem: ao reabrir o grupo, cada subsecao reaparece
// exatamente como o usuario a deixou.
const JCR_GRUPO_INFO_ID = '__grupo-info-gerais';

function setupGeneralInfoGroup(sections) {
  if (!Array.isArray(sections) || sections.length === 0) return;

  const idxProducao = sections.findIndex(s =>
    (s.label && /produ[çc]/i.test(s.label)) || (s.id && /producao/i.test(s.id)));
  if (idxProducao <= 0) return;

  const idxResumo = sections.findIndex(s => s.id === 'resumo');
  const inicio = idxResumo >= 0 ? idxResumo + 1 : 0;
  const grupo = sections.slice(inicio, idxProducao);
  if (grupo.length === 0) return;

  // Marca/desmarca com os mesmos atributos usados no recolher individual, para que o
  // salvamento do CV saiba reexpandir. O display e reaplicado mesmo quando o atributo ja
  // existe: a montagem do painel zera style.display de todas as secoes a cada render.
  const marcar = (el, recolhido) => {
    if (!el) return;
    if (recolhido) {
      if (!el.hasAttribute('data-lm-collapsed')) {
        el.setAttribute('data-lm-prev-display', el.style.display || '');
        el.setAttribute('data-lm-collapsed', 'true');
      }
      el.style.display = 'none';
    } else if (el.hasAttribute('data-lm-collapsed')) {
      el.style.display = el.getAttribute('data-lm-prev-display') || '';
      el.removeAttribute('data-lm-collapsed');
      el.removeAttribute('data-lm-prev-display');
    }
  };

  let cabecalho = document.getElementById('lm-group-info-gerais');
  let icone;

  if (!cabecalho) {
    const primeiro = grupo[0].element;
    if (!primeiro || !primeiro.parentNode) return;

    cabecalho = document.createElement('div');
    cabecalho.id = 'lm-group-info-gerais';
    cabecalho.className = 'title-wrapper lm-group-header';

    const titulo = document.createElement('h1');
    titulo.textContent = 'Informações Gerais';
    titulo.style.cursor = 'pointer';
    titulo.style.userSelect = 'none';
    titulo.title = 'Clique para recolher/expandir todas as informações gerais';

    icone = document.createElement('span');
    icone.className = 'lm-section-toggle';
    icone.style.cssText = `display: inline-block; margin-right: 10px; font-size: 0.6em; font-weight: bold; font-family: monospace; vertical-align: middle; letter-spacing: -0.5px; color: ${COLORS.midJcr};`;
    titulo.insertBefore(icone, titulo.firstChild);

    cabecalho.appendChild(titulo);
    primeiro.parentNode.insertBefore(cabecalho, primeiro);

    titulo.addEventListener('click', (e) => {
      e.preventDefault();
      const recolhido = !(jcrSectionsCollapsed[JCR_GRUPO_INFO_ID] === true);
      jcrSectionsCollapsed[JCR_GRUPO_INFO_ID] = recolhido;
      aplicarGrupo(recolhido);
      saveSettings();
    });
  } else {
    icone = cabecalho.querySelector('.lm-section-toggle');
  }

  function aplicarGrupo(recolhido) {
    grupo.forEach(sec => {
      marcar(sec.element, recolhido);
      marcar(sec.footerElement, recolhido);
    });
    if (icone) icone.textContent = recolhido ? '▸' : '▾';
  }

  aplicarGrupo(jcrSectionsCollapsed[JCR_GRUPO_INFO_ID] === true);
}

function getSections() {
  const sections = [];
  // Find all title-wrapper divs
  const titles = document.querySelectorAll('div.title-wrapper');

  titles.forEach((wrapper, index) => {
    // Extract name/ID
    const anchor = wrapper.querySelector('a[name]');
    const header = wrapper.querySelector('h1, h2, h3');
    const isResumo = !!wrapper.querySelector('p.resumo');

    if ((anchor && header) || isResumo) {
      const id = anchor ? anchor.getAttribute('name') : (isResumo ? 'resumo' : `section-${index}`);
      const label = header ? header.textContent.trim() : (isResumo ? 'Resumo' : '');
      const isProduction = label.toLowerCase().includes('produção') || label.toLowerCase().includes('produções');

      const sectionObj = {
        id: id,
        label: label,
        element: wrapper,
        footerElement: (wrapper.nextElementSibling && wrapper.nextElementSibling.tagName === 'BR' && wrapper.nextElementSibling.classList.contains('clear')) ? wrapper.nextElementSibling : null,
        subsections: []
      };

      // If it is a production section, look for subcategories
      if (isProduction) {
        // Look for .inst_back elements inside the wrapper's parent or next siblings?
        // Usually div.title-wrapper is followed by content.
        // Or content is inside?
        // Let's assume content follows the title-wrapper or is inside it? 
        // Based on snippet: <div class="title-wrapper"><a...><h1>...</h1></a>... <div class="layout-cell-12">...</div></div>
        // So content IS inside title-wrapper.

        const subHeaders = wrapper.querySelectorAll('.inst_back');
        subHeaders.forEach((sub, subIndex) => {
          const subLabel = sub.textContent.trim();
          // The content usually follows the inst_back div
          const contentSibling = sub.nextElementSibling;

          if (subLabel) {
            sectionObj.subsections.push({
              id: `${sectionObj.id}-sub-${subIndex}`,
              label: subLabel,
              headerElement: sub,
              contentElement: contentSibling
            });
          }
        });
      }

      sections.push(sectionObj);
    }
  });

  return sections;
}

// Ids dos controles de opcoes no CV. Sao os mesmos de antes, quando ficavam na faixa
// "Opcoes e Filtros" e na tabela de publicacoes: a logica que reage a eles (filtros,
// cores, recalculo) continua a mesma; so mudaram de lugar, para o dialogo da
// engrenagem, que e o mesmo dos relatorios (LMReportUtils.dialogoOpcoesHTML).
const IDS_OPCOES_CV = {
  dialogo: 'lm-opcoes-dialogo', abrir: 'btn-jcr-opcoes',
  high: 'high-jcr-input', low: 'low-jcr-input', custom: 'custom-year-input',
  rank: 'target-author-rank-input', rotuloRank: 'lbl-toggle-author-first',
  jcr: { high: 'toggle-jcr-high', mid: 'toggle-jcr-mid', low: 'toggle-jcr-low', none: 'toggle-jcr-none' },
  cor: { high: 'color-jcr-high', mid: 'color-jcr-mid', low: 'color-jcr-low', none: 'color-jcr-none' },
  autor: { first: 'toggle-author-first', last: 'toggle-author-last', others: 'toggle-author-others', gc: 'toggle-author-gc' },
  periodo: 'toggle-period', restaurar: 'lm-opcoes-restaurar', lembrar: 'lm-opcoes-lembrar'
};

// Dialogo de opcoes do CV, com os valores em uso nesta montagem do painel.
function generateSectionToggles(o) {
  return window.LMReportUtils.dialogoOpcoesHTML({ ids: IDS_OPCOES_CV, o, comPeriodo: true });
}

function setAttributes(elem, attrs) {
  for (const key of Object.keys(attrs)) {
    elem.setAttribute(key, attrs[key]);
  }
}

var loadingTimeout = null;

function showLoading() {
  if (loadingTimeout) return;
  loadingTimeout = setTimeout(() => {
    let loader = document.getElementById('lattes-metrics-loader');
    if (!loader) {
      loader = document.createElement('div');
      loader.id = 'lattes-metrics-loader';
      loader.innerHTML = `<div class="spinner"></div> <span style="margin-left: 8px; font-weight: bold; color: ${COLORS.authorCount};">Atualizando dados...</span>`;
      // Add styles
      loader.style.cssText = `position: fixed; top: 10px; left: 10px; z-index: 9999; background: rgba(255, 255, 255, 0.9); padding: 5px 10px; border-radius: 5px; box-shadow: 0 0 5px rgba(0, 0, 0, 0.1); display: flex; align-items: center; border: 1px solid ${COLORS.border};`;

      const style = document.createElement('style');
      style.innerHTML = `
    .spinner {
    border: 4px solid ${COLORS.spinnerBorder};
    border-top: 4px solid ${COLORS.spinnerAccent};
    border-radius: 50%;
    width: 20px;
    height: 20px;
    animation: spin 1s linear infinite;
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  `;
      document.head.appendChild(style);
      document.body.appendChild(loader);
    }
    loader.style.display = 'flex';
  }, 1000); // 1000ms delay to avoid flashing
}

function hideLoading(force = false) {
  if (loadingTimeout) {
    clearTimeout(loadingTimeout);
    loadingTimeout = null;
  }

  // Check if anything is still pending before hiding
  const pendingJcr = document.querySelectorAll('.ajaxJCR:not([original-title])');
  const isJcrPending = pendingJcr.length > 0;
  const isRidPending = !!window.isFetchingRidStats;

  if (force || (!isJcrPending && !isRidPending)) {
    // Use a small timeout to avoid flashing
    setTimeout(() => {
      // Re-check just in case something started in the meantime
      const stillPendingJcr = document.querySelectorAll('.ajaxJCR:not([original-title])');
      if (force || (stillPendingJcr.length === 0 && !window.isFetchingRidStats)) {
        const loader = document.getElementById('lattes-metrics-loader');
        if (loader) {
            loader.style.display = 'none';
        }
        
        // No Lattes novo o observador fica: a página desenha os artigos aos poucos
        if (typeof observer !== 'undefined' && observer && !cvNovo) {
          observer.disconnect();
          console.log('[Lattes Metrics] Asynchronous data loaded. MutationObserver disconnected.');
        }
      }
    }, 800);
  }
}


function extractDeclaredCitations() {
  const declared = {
    wosCitations: '',
    wosHIndex: '',
    scopusCitations: '',
    scopusHIndex: ''
  };
  
  document.querySelectorAll('.science_cont').forEach(cont => {
    const titleElem = cont.querySelector('.web_s');
    if (!titleElem) return;
    const title = titleElem.textContent.toUpperCase();
    
    let citations = '';
    const citaElem = cont.querySelector('.cita');
    if (citaElem) {
      const match = citaElem.textContent.match(/\d+/);
      if (match) citations = match[0];
    }
    
    let hIndex = '';
    const fatorElem = cont.querySelector('.fator');
    if (fatorElem) {
      const match = fatorElem.textContent.match(/\d+/);
      if (match) hIndex = match[0];
    } else {
      const detalhesElem = cont.querySelector('.detalhes');
      if (detalhesElem) {
        const match = detalhesElem.textContent.match(/H-INDEX:\s*(\d+)/i);
        if (match) hIndex = match[1];
      }
    }
    
    if (title.includes('WEB OF SCIENCE')) {
      declared.wosCitations = citations;
      declared.wosHIndex = hIndex;
    } else if (title.includes('SCOPUS')) {
      declared.scopusCitations = citations;
      declared.scopusHIndex = hIndex;
    }
  });
  
  return declared;
}

// Capítulo "Ficha da área CAPES" do painel do currículo. Calcula com as mesmas
// funções do relatório (LMDBTools._cfgFicha) e grava a área no mesmo lugar
// (lattes_metrics_settings.avaliacao.areas), então a escolha vale nos dois.
async function ligarFichaCapes(cont, fonte, alto, baixo) {
  const RU = window.LMReportUtils, DB = window.LMDBTools;
  if (!cont || !RU || !RU.fichasCapes() || !DB) return;
  const desenhar = async () => {
    const aval = RU.avaliacaoEfetiva((await RU.lerOpcoes()).avaliacao);
    const fichaHTML = aval.areas.map(sl => RU.indicadoresDaFichaHTML(Object.assign(DB._cfgFicha(fonte, sl, alto, baixo), { metas: aval.metasFicha[sl] || {} })))
      .filter(Boolean).join('<div style="height: 12px"></div>');
    cont.innerHTML = RU.fichaCapesSecaoHTML({ areas: aval.areas, fichaHTML });
    return aval;
  };
  const salvarAreas = async (areas) => {
    const aval = RU.avaliacaoEfetiva((await RU.lerOpcoes()).avaliacao);
    await RU.salvarOpcoes({ avaliacao: Object.assign({}, aval, { areas, area: undefined }) });
    await desenhar();
  };
  await desenhar();
  if (cont.hasAttribute('data-lm-ligado')) return;
  cont.setAttribute('data-lm-ligado', '1');
  cont.addEventListener('change', async (e) => {
    const t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-ficha-meta')) {
      const aval = RU.avaliacaoEfetiva((await RU.lerOpcoes()).avaliacao);
      await RU.salvarOpcoes({ avaliacao: RU.avaliacaoComMetaFicha(aval, t.getAttribute('data-ficha-meta'), t.value) });
      await desenhar();
      return;
    }
    if (!t || (t.id !== 'aval-area' && t.id !== 'aval-area-inicial') || !t.value) return;
    const aval = RU.avaliacaoEfetiva((await RU.lerOpcoes()).avaliacao);
    if (!aval.areas.includes(t.value)) await salvarAreas(aval.areas.concat(t.value));
  });
  cont.addEventListener('click', async (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-aval-tirar]');
    if (!b) return;
    e.preventDefault();
    const aval = RU.avaliacaoEfetiva((await RU.lerOpcoes()).avaliacao);
    await salvarAreas(aval.areas.filter(a => a !== b.getAttribute('data-aval-tirar')));
  });
}
