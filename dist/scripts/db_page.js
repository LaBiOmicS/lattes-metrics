// Roteamento da página da extensão (db.html):
//   ?view=cvs            banco de pesquisadores e programas (banco.js)
//   ?view=cvs&editar=<id>  idem, com o editor do programa aberto
//   ?programa=<id>       avaliação do programa (banco.js)
//   ?relatorio=<chave>   relatório individual de um pesquisador; &lista= dá a
//                        ordem para os botões anterior/próximo
//   (sem view)           propostas do piccTools (viewDB, página antiga)
document.addEventListener('DOMContentLoaded', async () => {
    const DB = window.LMDBTools, B = window.LMBanco, P = window.LMProgramas;
    if (!DB) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('programa')) { await B.relatorioPrograma(document, q.get('programa')); return; }
    if (q.get('relatorio')) {
        const cvs = await DB.getDB(false);
        const porChave = new Map(cvs.map(cv => [P.chaveMembro(cv), cv]));
        const cv = porChave.get(q.get('relatorio'));
        if (!cv) { document.body.textContent = 'Pesquisador não encontrado no banco.'; return; }
        const lista = (q.get('lista') || '').split(',').map(k => porChave.get(k)).filter(Boolean);
        // viewDB/renderCVReport escrevem na própria janela (document.write)
        DB.renderCVReport(cv, window, lista.length > 1 ? lista : null);
        return;
    }
    if (q.get('view') === 'cvs') {
        B.abrir(document);
        if (q.get('editar')) B.editarAoCarregar(q.get('editar'));
        return;
    }
    // Passa a própria janela como alvo: viewDB() escreve via document.write().
    await DB.viewDB(window, { processOnly: true });
});
