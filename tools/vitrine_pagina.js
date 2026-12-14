#!/usr/bin/env node
'use strict';
// Gera docs/vitrine.js: pedaços REAIS da interface da extensão (os mesmos
// geradores de HTML de dist/scripts/report_utils.js e a mesma anotação de
// content.js), calculados para um pesquisador FICTÍCIO. A página do GitHub
// Pages (docs/index.html) mostra esses pedaços nas janelas simuladas.
//
//   node tools/vitrine_pagina.js
//
// Nenhum dado real: nomes, periódicos, títulos e números são inventados aqui,
// com um gerador pseudoaleatório de semente fixa (a saída é sempre a mesma).
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
global.window = global;
require(path.join(RAIZ, 'dist/data/periodicos.js'));
require(path.join(RAIZ, 'dist/data/fichas_capes.js'));
require(path.join(RAIZ, 'dist/scripts/bibliometrics.js'));
require(path.join(RAIZ, 'dist/scripts/report_utils.js'));
require(path.join(RAIZ, 'dist/scripts/fontes_externas.js'));
const R = global.LMReportUtils;
const FE = global.LMFontesExternas;
const B = global.LMBibliometrics;

const ANO = 2026, ALTO = 7, BAIXO = 1.5;

// ---- gerador com semente fixa ------------------------------------------------
let semente = 20261202;
const rnd = () => { semente = (semente * 1664525 + 1013904223) % 4294967296; return semente / 4294967296; };
const escolha = (l) => l[Math.floor(rnd() * l.length)];

// ---- pesquisador, orientandos e periódicos fictícios -----------------------
const PESQUISADORA = { nome: 'Helena Duarte Moreira', citacao: 'MOREIRA, H. D.' };
const ORIENTANDOS = [
  { nome: 'Bruno Teixeira Lopes', cit: 'LOPES, B. T.', cat: 'Tese de doutorado', fim: 2026, ini: 2022 },
  { nome: 'Camila Rocha Antunes', cit: 'ANTUNES, C. R.', cat: 'Tese de doutorado', fim: 2023, ini: 2019 },
  { nome: 'Diego Farias Prado', cit: 'PRADO, D. F.', cat: 'Dissertação de mestrado', fim: 2025, ini: 2023 },
  { nome: 'Elisa Campos Vieira', cit: 'VIEIRA, E. C.', cat: 'Dissertação de mestrado', fim: 2021, ini: 2019 },
  { nome: 'Fábio Nunes Rezende', cit: 'REZENDE, F. N.', cat: 'Dissertação de mestrado', fim: null, ini: 2025 },
  { nome: 'Gabriela Mendes Torres', cit: 'TORRES, G. M.', cat: 'Tese de doutorado', fim: null, ini: 2024 },
  { nome: 'Igor Batista Sales', cit: 'SALES, I. B.', cat: 'Dissertação de mestrado', fim: 2018, ini: 2016 },
  { nome: 'Júlia Freitas Leal', cit: 'LEAL, J. F.', cat: 'Dissertação de mestrado', fim: 2024, ini: 2022 }
];
const COAUTORES = ['SANTOS, R. A.', 'OLIVEIRA, M. P.', 'COSTA, L. F.', 'PEREIRA, A. S.', 'ALMEIDA, T. R.', 'GOMES, V. L.', 'RIBEIRO, C. M.', 'CARVALHO, P. H.'];
// [nome, JCR, Qualis, SJR, quartil SJR, impacto OpenAlex, quartil OpenAlex, DOAJ]
const PERIODICOS = [
  ['Journal of Applied Example Sciences', 9.8, 'A1', 2.91, 'Q1', 11.2, 'Q1', false],
  ['Example Microbiology Reports', 7.4, 'A1', 2.12, 'Q1', 8.4, 'Q1', true],
  ['Revista Brasileira de Exemplos', 2.3, 'A3', 0.71, 'Q2', 2.6, 'Q2', true],
  ['International Journal of Sample Data', 4.6, 'A2', 1.35, 'Q1', 5.1, 'Q1', false],
  ['Frontiers in Fictional Biology', 5.2, 'A2', 1.48, 'Q1', 5.9, 'Q1', true],
  ['Computational Example Letters', 3.1, 'A3', 0.95, 'Q2', 3.4, 'Q2', false],
  ['Acta Exemplaria', 1.2, 'B1', 0.38, 'Q3', 1.1, 'Q3', true],
  ['Annals of Imaginary Medicine', 12.6, 'A1', 4.02, 'Q1', 14.8, 'Q1', false],
  ['Example Data Journal', 0, 'A4', 0.52, 'Q2', 1.9, 'Q2', true],
  ['Cadernos de Pesquisa Fictícia', 0, 'B2', 0, '', 0.6, 'Q4', true]
];
const TEMAS = ['microbioma', 'genômica', 'aprendizado de máquina', 'bioinformática', 'metagenoma', 'resistência antimicrobiana', 'proteômica', 'ecologia microbiana'];

// ---- publicações -------------------------------------------------------------
const pubs = [];
let seq = 0;
for (let ano = 2010; ano <= ANO; ano++) {
  const n = ano === ANO ? 3 : 2 + Math.floor(rnd() * 4) + (ano >= 2019 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const pj = escolha(PERIODICOS);
    const nAut = 3 + Math.floor(rnd() * 6);
    const autores = COAUTORES.slice().sort(() => rnd() - 0.5).slice(0, nAut - 1);
    // orientandos ativos no período entram como coautores às vezes
    const ativos = ORIENTANDOS.filter(o => o.ini <= ano && (o.fim === null || o.fim + 3 >= ano));
    if (ativos.length && rnd() < (ano >= 2023 ? 0.85 : 0.55)) autores[0] = escolha(ativos).cit;

    const papel = rnd();
    let pos;
    if (papel < 0.55) pos = nAut;            // último autor (orientadora)
    else if (papel < 0.75) pos = 1;
    else pos = 2 + Math.floor(rnd() * (nAut - 2));
    autores.splice(pos - 1, 0, PESQUISADORA.citacao);
    const autoresUnicos = autores.slice(0, nAut);
    const rank = autoresUnicos.indexOf(PESQUISADORA.citacao) + 1;
    const titulo = `Um estudo de exemplo sobre ${escolha(TEMAS)} ${++seq}`;
    pubs.push({
      year: ano, paperTitle: titulo, journal: pj[0],
      reference: `${autoresUnicos.join('; ')}. ${titulo}. ${pj[0]}, v. ${10 + seq % 40}, p. ${seq}-${seq + 9}, ${ano}.`,
      authors: autoresUnicos, authorCount: autoresUnicos.length,
      authorRank: rank, isFirstAuthor: rank === 1, isLastAuthor: rank === autoresUnicos.length, hasEtAl: false,
      impactFactor: pj[1] ? pj[1].toFixed(1) : null, jif: pj[1] || null, jcrYear: 2025,
      qualis: pj[2], sjr: pj[3] || null, quartil: pj[4] || null, sjrPct: pj[4] === 'Q1' ? 88 : 60,
      oaImpacto: pj[5] || null, oaQuartil: pj[6] || null, doaj: pj[7],
      wosCitations: Math.floor(rnd() * 30 * (ANO - ano + 1) / 3), scopusCitations: Math.floor(rnd() * 33 * (ANO - ano + 1) / 3)
    });
  }
}

// ---- orientações (mesmo formato que lattes_parser.js entrega) --------------
const raw = [];
const concluded = {}, inCourse = {};
ORIENTANDOS.forEach(o => {
  const ref = `${o.nome}. Título de exemplo. ${o.fim || 'Início: ' + o.ini}. ${o.cat} (Programa de Pós-Graduação em Ciências de Exemplo) - Universidade Exemplo, Orientador: ${PESQUISADORA.nome}.`;
  if (o.fim) { (concluded[o.cat] = concluded[o.cat] || []).push(o.fim); raw.push({ category: o.cat, status: 'Concluída', year: o.fim, reference: ref, area: 'Ciências de Exemplo', institution: 'Universidade Exemplo' }); }
  else { inCourse[o.cat] = (inCourse[o.cat] || 0) + 1; raw.push({ category: o.cat, status: 'Em andamento', year: NaN, reference: `${o.nome}. Título de exemplo. Início: ${o.ini}. ${o.cat} (Programa de Pós-Graduação em Ciências de Exemplo) - Universidade Exemplo.`, area: 'Ciências de Exemplo', institution: 'Universidade Exemplo' }); }
});
// mais orientações concluídas, sem coautoria, para o gráfico por ano
const extras = { 'Iniciação científica': [2014, 2016, 2017, 2019, 2020, 2021, 2022, 2023, 2023, 2024, 2025, 2025],
  'Dissertação de mestrado': [2013, 2015, 2016, 2019, 2020, 2022, 2023],
  'Tese de doutorado': [2017, 2020, 2021, 2024], 'Supervisão de pós-doutorado': [2019, 2023],
  'Trabalho de conclusão de curso de graduação': [2012, 2015, 2018, 2021, 2024] };
let nx = 0;
Object.entries(extras).forEach(([cat, anos]) => anos.forEach(a => {
  (concluded[cat] = concluded[cat] || []).push(a);
  raw.push({ category: cat, status: 'Concluída', year: a, reference: `Pessoa Fictícia ${++nx}. Título de exemplo. ${a}. ${cat} - Universidade Exemplo.`, area: '', institution: 'Universidade Exemplo' });
}));
const supervisions = { concluded, inCourse, raw };
const patentes = [{ year: 2021, status: 'Depósito', title: 'Processo de exemplo' }, { year: 2024, status: 'Concessão', title: 'Software de exemplo' }];

R.marcarDiscentes(pubs, raw, ANO);

// ---- estatísticas como o painel calcula -------------------------------------
const anos = { min: 2010, max: ANO, last10: ANO - 10, recent: ANO - 5 };
const stats = R.calculateReportStats(pubs, patentes, [], supervisions, { wosCitations: '2480', wosHIndex: '27', scopusCitations: '2710', scopusHIndex: '29' },
  ANO, 3, ANO - 5, ANO - 10, ANO - 3, ALTO, BAIXO, 1);
const rotuloCustom = `3 anos (${ANO - 3}–${ANO})`;

// ---- selos de um artigo (mesma marcação de injectJournalAnnotation) ---------
const C = R.COLORS;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const selo = (cor, texto, dica, peso = 'bold') => `<span style="background-color: ${cor}; color: #ffffff; padding: 1px 5px; border-radius: 3px; font-weight: ${peso}; font-size: 11px;" title="${esc(dica)}">${esc(texto)}</span>`;
const fmt = (v, c) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: c });
function selosDoArtigo(p) {
  const s = [];
  if (!p.impactFactor) s.push(`<span style="color: ${C.noJcr}; font-weight: bold; font-size: 11px;">Sem JCR</span>`);
  else {
    const v = parseFloat(p.impactFactor);
    const cor = v >= ALTO ? C.highJcr : v >= BAIXO ? C.midJcr : C.lowJcr;
    s.push(selo(cor, `JCR: ${p.impactFactor}`, `Fator de Impacto JCR: ${p.impactFactor} (${p.jcrYear})`));
  }
  s.push(selo(B.qualisCor(p.qualis), `Qualis ${p.qualis}`, `Qualis Periódicos ${p.qualis} (CAPES, quadriênio 2021-2024)`));
  if (p.sjr) s.push(selo(B.quartilCor(p.quartil), `SJR ${fmt(p.sjr, 3)} · ${p.quartil}`, `SCImago Journal Rank ${fmt(p.sjr, 3)}; ${p.quartil} por grande área`, '500'));
  if (p.oaImpacto) s.push(selo(B.quartilCor(p.oaQuartil), `OpenAlex ${fmt(p.oaImpacto, 2)} · ${p.oaQuartil}`, 'OpenAlex: média de citações por trabalho em 2 anos', '500'));
  if (p.doaj) s.push(selo('#AA3377', 'DOAJ', 'Periódico de acesso aberto indexado no DOAJ', '500'));
  if (Array.isArray(p.discentes) && p.discentes.length) {
    const d = p.discentes.some(x => x.vinculo === 'discente');
    s.push(selo('#EE3377', d ? '🎓 Discente' : '🎓 Egresso', 'Coautor(es) orientado(s) pela pesquisadora', '500'));
  }
  let aut = `${p.authorCount} autores`;
  if (p.isFirstAuthor) aut += `, <span style="color: ${C.midJcr}; font-weight: bold;">Primeiro</span>`;
  else if (p.isLastAuthor) aut += `, <span style="color: ${C.highJcr}; font-weight: bold;">Último</span>`;
  else aut += `, ordem: ${p.authorRank}`;
  s.push(`<span style="color: ${C.authorCount}; margin-left: 4px; font-weight: bold; font-size: 11px;">(${aut})</span>`);
  return `<span style="display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap;">${s.join(' ')}</span>`;
}
// ---- ODS fictícios: DOI de exemplo (prefixo 10.5555, reservado a testes) e 1–2 ODS por artigo,
// tirados do número do artigo (sem usar rnd, para não mudar o resto da vitrine)
const ODS_TEMAS = [3, 3, 6, 14, 15, 2, 13, 3, 9, 12];
const mapaOds = {};
pubs.forEach((p, i) => {
  p.doi = `10.5555/exemplo.${i + 1}`;
  if (i % 5 === 4) return;                       // alguns artigos sem ODS
  const ods = [{ n: ODS_TEMAS[i % ODS_TEMAS.length], score: 0.9 }];
  if (i % 3 === 0) ods.push({ n: ODS_TEMAS[(i + 3) % ODS_TEMAS.length], score: 0.6 });
  mapaOds[p.doi] = ods;
});

// três artigos do quadriênio atual, variados (um com discente, um JCR alto, um sem JCR)
const recentes = pubs.filter(p => p.year >= 2024).sort((a, b) => b.year - a.year);
const comDiscente = recentes.find(p => p.discentes && p.discentes.length && parseFloat(p.impactFactor) >= BAIXO);
const alto = recentes.find(p => parseFloat(p.impactFactor) >= ALTO && p !== comDiscente);
const outro = recentes.find(p => p !== comDiscente && p !== alto && p.qualis !== 'A1') || recentes[2];
const artigos = [alto, comDiscente, outro].filter(Boolean).map(p => ({
  ano: p.year, referencia: esc(p.reference), selos: selosDoArtigo(p) + FE.linhaOdsHTML(FE.odsAceitos(mapaOds[p.doi]))
}));

// ---- obras fora do Lattes fictícias (o que o DataCite e o OpenAlex achariam pelo ORCID)
const foraLattes = {
  data: `${ANO}-12-01T12:00:00Z`,
  datacite: [
    { doi: '10.5555/exemplo.dados.1', titulo: 'Conjunto de dados de exemplo: amostras de um estudo fictício', ano: ANO - 1, tipo: 'Conjunto de dados', repositorio: 'Zenodo', versoes: 3, licenca: 'CC-BY-4.0' },
    { doi: '10.5555/exemplo.dados.2', titulo: 'Planilhas de exemplo de um experimento inventado', ano: ANO - 2, tipo: 'Conjunto de dados', repositorio: 'Figshare', versoes: 1, licenca: 'CC0-1.0' },
    { doi: '10.5555/exemplo.software.1', titulo: 'Pacote de exemplo para análise de dados fictícios', ano: ANO, tipo: 'Software', repositorio: 'Zenodo', versoes: 5, licenca: 'MIT' },
    { doi: '10.5555/exemplo.poster.1', titulo: 'Pôster de exemplo apresentado num congresso inventado', ano: ANO - 1, tipo: 'Apresentação de trabalho', repositorio: 'OSF', versoes: 1, licenca: 'CC-BY-4.0' }
  ],
  openalex: [
    { doi: '10.5555/exemplo.preprint.1', titulo: 'Um preprint de exemplo ainda não cadastrado no currículo', ano: ANO, tipo: 'Preprint', veiculo: 'Servidor de Preprints Exemplo' }
  ]
};

// ---- ficha CAPES: "Sua contribuição" para Ciências Biológicas I ou a 1ª que tiver critérios
const fichas = global.LMFichasCapes.areas;
const qAtual = R.quadrienioDe(ANO);
const docente = { fonte: { publications: pubs, supervisions, rawPatents: patentes.map(p => ({ year: p.year, status: p.status })) }, hWos: 27 };
const cfg = slug => ({ slug, grupo: false, rotuloAtual: `${qAtual.ini}–${qAtual.fim}`, rotuloAnterior: `${qAtual.ini - 4}–${qAtual.fim - 4}`,
  atual: { docentes: [docente], ini: qAtual.ini, fim: qAtual.fim, anos: R.anosDoQuadrienio(qAtual, new Date(ANO, 11, 2)) },
  anterior: { docentes: [docente], ini: qAtual.ini - 4, fim: qAtual.fim - 4, anos: 4 } });
const area = ['engenharias-iv', 'biotecnologia', 'ciencias-biologicas-i'].find(s => R.areaCapes(s)) || fichas[0].slug;

const V = {
  pesquisadora: PESQUISADORA.nome,
  versao: require(path.join(RAIZ, 'dist/manifest.json')).version,
  lattinho: R._mascoteSVG(),
  dicasLattinho: R.DICAS_MASCOTE,
  estilo: R.estiloPadraoHTML(),
  artigos,
  resumo: R.programasHTML(supervisions, ANO) + R.generateExecutiveSummaryHTML(stats, pubs.length, { periodo: 'recent', rotulos: {
    all: `Toda a carreira (2010–${ANO})`, last10: `10 anos (${ANO - 10}–${ANO})`, recent: `5 anos (${ANO - 5}–${ANO})`, custom: rotuloCustom } }),
  publicacoes: R.tabelaPublicacoesHTML(stats, anos, rotuloCustom, { titulo: 'Publicações: JCR e autoria', alto: ALTO, baixo: BAIXO, rank: 1 }),
  faixas: R.tabelasPorIndicadorHTML(pubs, Object.assign({ custom: ANO - 3 }, anos), rotuloCustom, ALTO, BAIXO),
  destaques: R.destaquesHTML(pubs.filter(p => p.year >= qAtual.ini - 4), { alto: ALTO, anoAtual: ANO }),
  graficos: R.cartaoHTML({ titulo: 'Distribuição e evolução', corpo: R.gradeHTML([
    { id: 'papers-year-container', html: R.generatePapersPerYearGraphHTML(pubs, ALTO, BAIXO) },
    { id: 'histogram-container', html: R.generateHistogramHTML(pubs, ALTO, BAIXO) },
    { id: 'author-rank-histogram-container', html: R.generateAuthorRankHistogramHTML(pubs, ALTO, BAIXO, true, true) }
  ], 280) }),
  orientacoes: R.generateSupervisionsPerYearGraphHTML(supervisions, ANO),
  quadrienio: R.generateQuadrienioTableHTML(pubs, supervisions, patentes, ANO),
  ficha: R.fichaCapesSecaoHTML({ areas: [area], fichaHTML: R.indicadoresDaFichaHTML(cfg(area)) }),
  ods: FE.cartaoOdsHTML(FE.contarOds(pubs, mapaOds), R),
  fora: FE.cartaoForaDoLattesHTML(foraLattes, R),
  citacoes: R.generateCitationTableHTML ? R.tabelaCartaoHTML({ titulo: 'Citações e índice H', cabecalho: R.cabecalhoCitacoesHTML(), corpo: R.corpoCitacoesHTML(stats, anos, rotuloCustom) }) : ''
};
V.capitulos = [1, 2, 3, 5].map((n, i) => R.capituloHTML(n, ['Visão geral', 'Ficha da área CAPES', 'Produção', 'Formação'][i],
  ['Os números principais, num relance', 'Como está diante dos indicadores da ficha de avaliação da sua área', 'Quanto, onde e com que autoria publica', 'Quantas pessoas forma, e em que nível'][i]));

const saida = `// GERADO por tools/vitrine_pagina.js — não editar à mão.
// Interface real da extensão (v${require(path.join(RAIZ, 'dist/manifest.json')).version}) com dados FICTÍCIOS.
window.VITRINE = ${JSON.stringify(V)};
`;
fs.writeFileSync(path.join(RAIZ, 'docs/vitrine.js'), saida);
console.log(`docs/vitrine.js: ${(saida.length / 1024).toFixed(0)} KB, ${pubs.length} artigos fictícios, área ${area}, ${artigos.length} artigos com selos`);
