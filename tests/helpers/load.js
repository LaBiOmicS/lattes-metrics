'use strict';
// Carrega os scripts da extensao em Node.
//
// Eles sao <script> comuns: nao usam module.exports, apenas atribuem o seu
// objeto a `window` (producoes_parser.js aceita globalThis quando nao ha
// window). Basta, portanto, oferecer um `window` que aponte para o proprio
// global antes do require. Nenhum dos tres toca em chrome.* ou document.*
// no nivel superior, entao o carregamento nao precisa de mais nenhum stub.
const path = require('path');

const DIST = path.join(__dirname, '..', '..', 'dist', 'scripts');

// Base de periodicos pequena e fixa para os testes (a real, dist/data/periodicos.js,
// muda a cada reconstrucao). Mesmo formato do build_journal_db.py.
const BASE_TESTE = {
    versao: 'teste',
    fontes: { qualis: 'Qualis teste', sjr: 'SJR teste', sjrAno: 2025, openalex: 'OpenAlex teste' },
    estratos: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C'],
    camposSjr: { '1000': 'Multidisciplinar', '3400': 'Veterinária' },
    camposOpenAlex: ['Veterinary'],
    issn: { '00280836': 0, '14764687': 0, '0100736X': 1, '2161783X': 2, '11112222': 3 },
    r: [
        ['NATURE (LONDON)', 'A1', 19.713, 100, 1000, 1495, 19.29, 100, -1, 1839, 0, 12690],
        ['PESQUISA VETERINÁRIA BRASILEIRA', 'B1', 0.281, 47, 3400, 44, 0.87, 71, 0, 50, 1, 480],
        ['GAMES FOR HEALTH JOURNAL', 'A3'],
        ['REVISTA SO NO OPENALEX', '', null, null, null, null, 2.5, 80, 0, 10]
    ]
};

function carregar(arquivo) {
    if (!globalThis.window) globalThis.window = globalThis;
    if (!globalThis.LMPeriodicosDados) globalThis.LMPeriodicosDados = BASE_TESTE;
    require(path.join(DIST, arquivo));
    return globalThis;
}

module.exports = {
    bibliometrics: () => carregar('bibliometrics.js').LMBibliometrics,
    producoes: () => { carregar('bibliometrics.js'); return carregar('producoes_parser.js').LMProducoes; },
    relatorio: () => { carregar('bibliometrics.js'); return carregar('report_utils.js').LMReportUtils; },
    // db_tools depende de report_utils em tempo de execucao (faixaDeJcr, valorJcr,
    // calculateReportStats). No manifest ele vem antes; aqui tambem.
    banco: () => { carregar('bibliometrics.js'); carregar('report_utils.js'); return carregar('db_tools.js').LMDBTools; },
    lattes: () => { carregar('bibliometrics.js'); return carregar('lattes_parser.js').LattesMetricsParser; },
    picc: () => carregar('picc_parser.js').LMPiccParser,
    // novo Lattes: o leitor da API usa o de lattes_parser.js (apelidos, ordem, entidades)
    api: () => { carregar('bibliometrics.js'); carregar('lattes_parser.js'); return carregar('lattes_api.js').LattesMetricsApi; },
    lattesXml: () => carregar('lattes_xml.js').LattesMetricsXml,
    armazenamento: () => carregar('armazenamento.js').LMArmazenamento,
    fontesExternas: () => carregar('fontes_externas.js').LMFontesExternas,
    programas: () => { carregar('bibliometrics.js'); carregar('report_utils.js'); return carregar('programas.js').LMProgramas; },
    BASE_TESTE: BASE_TESTE
};
