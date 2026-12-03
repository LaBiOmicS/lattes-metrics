'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('./helpers/load').programas();

const HOJE = new Date(2026, 11, 3);   // quadriênio 2025–2028, ~1,92 ano decorrido

// Área fictícia com um critério por docente, uma média com limiar do programa,
// uma fração de DP e um total sem limiar.
globalThis.LMFichasCapes = { areas: [{ slug: 'area-teste', area: 'Área Teste', indicadores: [
    { item: '1.1', nome: '% de DP com artigo', calculo: { base: 'artigos', agregacao: 'pct_dp_atingem', limiar: 1 } },
    { item: '1.2', nome: 'Artigos por DP por ano', calculo: { base: 'artigos', agregacao: 'media_por_dp', limiar: 1, por_ano: true } },
    { item: '1.3', nome: 'Total de artigos do programa', calculo: { base: 'artigos', agregacao: 'total_programa' } },
    { item: '1.4', nome: 'Defesas por DP', calculo: { base: 'orient_concluidas', agregacao: 'pct_dp_atingem', limiar: 2 } }
] }] };

const art = (titulo, ano, extra) => Object.assign({ paperTitle: titulo, year: ano, authorRank: 2, authorCount: 4 }, extra || {});
const sup = (cat, ano, curso, inst, status) => ({ category: cat, year: ano, status: status || 'Concluída', area: curso, institution: inst, reference: '' });

// Ana, Bruno e Carla assinam juntos, todos no meio da lista: antes, o artigo não
// contava para ninguém e o relatório dizia "DP sem artigo: Ana, Carla".
const COMPARTILHADO = art('Artigo dos tres docentes', 2026, { doi: '10.1/x' });
const cvs = [
    { name: 'Ana Silva', lattesId: '1000000000000001', publications: [COMPARTILHADO, art('Ana sozinha', 2025), art('Ana antiga', 2022)],
      supervisions: { concluded: { 'Dissertação de mestrado': [2025, 2026] }, inCourse: {},
                      raw: [sup('Dissertação de mestrado', 2025, 'Biologia', 'Univ A'), sup('Dissertação de mestrado', 2026, 'Química', 'Univ B')] } },
    { name: 'Bruno Lima', lattesId: '1000000000000002', publications: [Object.assign({}, COMPARTILHADO)], supervisions: { raw: [] } },
    { name: 'Carla Souza', lattesId: '1000000000000003', publications: [Object.assign({}, COMPARTILHADO), art('Carla antes de entrar', 2025)], supervisions: { raw: [] } },
    { name: 'Davi Rocha', lattesId: '1000000000000004', publications: [art('Davi colaborador', 2026)], supervisions: { raw: [] } }
];
const PROG = {
    id: 'ppg-teste', nome: 'PPG Teste', area: 'area-teste', cursos: [P.chaveCurso('Biologia', 'Univ A')],
    membros: [
        { chave: 'id:1000000000000001', nome: 'Ana Silva', categoria: 'permanente' },
        { chave: 'id:1000000000000002', nome: 'Bruno Lima', categoria: 'permanente' },
        { chave: 'id:1000000000000003', nome: 'Carla Souza', categoria: 'permanente', inicio: 2026 },
        { chave: 'id:1000000000000004', nome: 'Davi Rocha', categoria: 'colaborador' }
    ]
};
const linha = (av, item) => av.indicadores.find(l => l.ind.item === item);

test('cada docente coautor recebe o artigo; o total do programa conta uma vez', () => {
    const av = P.avaliarPrograma(PROG, cvs, { hoje: HOJE });
    assert.deepStrictEqual(av.docentes.map(d => d.nome), ['Ana Silva', 'Bruno Lima', 'Carla Souza']);
    const l = linha(av, '1.1');
    assert.deepStrictEqual(l.porDocente.map(x => x.valor), [2, 1, 1]);
    assert.strictEqual(l.programa.valor, 100);
    assert.strictEqual(l.atendem, 3);
    assert.strictEqual(linha(av, '1.3').programa.valor, 2);   // compartilhado + Ana sozinha
    const artigos = av.geral.find(g => g.id === 'artigos');
    assert.deepStrictEqual(artigos.zerados, []);
});

test('o vínculo recorta a produção e divide pelos anos de vínculo decorridos', () => {
    const av = P.avaliarPrograma(PROG, cvs, { hoje: HOJE });
    const carla = linha(av, '1.2').porDocente.find(x => x.nome === 'Carla Souza');
    // o artigo de 2025 é de antes do vínculo; 1 artigo em ~0,92 ano de 2026
    assert.ok(carla.valor > 1 && carla.valor < 1.2, String(carla.valor));
    const ana = linha(av, '1.2').porDocente.find(x => x.nome === 'Ana Silva');
    assert.ok(Math.abs(ana.valor - 2 / P.vinculoNoQuadrienio({ inicio: null, fim: null }, av.q, HOJE).decorridos) < 1e-9);
});

test('colaborador fica fora da conta quando há permanentes', () => {
    const av = P.avaliarPrograma(PROG, cvs, { hoje: HOJE });
    assert.strictEqual(av.soPermanentes, true);
    assert.strictEqual(av.membros, 4);
    assert.ok(!av.avisos.some(a => a.tipo === 'sem-permanentes'));
    const semCat = Object.assign({}, PROG, { membros: PROG.membros.map(m => Object.assign({}, m, { categoria: 'colaborador' })) });
    const av2 = P.avaliarPrograma(semCat, cvs, { hoje: HOJE });
    assert.strictEqual(av2.docentes.length, 4);
    assert.ok(av2.avisos.some(a => a.tipo === 'sem-permanentes'));
});

test('só as orientações dos cursos do programa contam, e o que falta aparece', () => {
    const av = P.avaliarPrograma(PROG, cvs, { hoje: HOJE });
    const ana = linha(av, '1.4').porDocente.find(x => x.nome === 'Ana Silva');
    assert.strictEqual(ana.valor, 1);          // a de Química (Univ B) fica de fora
    assert.strictEqual(ana.atende, false);
    assert.strictEqual(ana.falta, 1);          // precisa de 2 no quadriênio
    const semFiltro = P.avaliarPrograma(Object.assign({}, PROG, { cursos: [] }), cvs, { hoje: HOJE });
    assert.strictEqual(linha(semFiltro, '1.4').porDocente.find(x => x.nome === 'Ana Silva').valor, 2);
});

test('limiar do programa e meta do coordenador dão a situação', () => {
    const av = P.avaliarPrograma(Object.assign({}, PROG, { metas: { '1.3|Total de artigos do programa': 5 } }), cvs, { hoje: HOJE });
    // média por DP: (2 + 1)/1,92 e 1/0,92 → ≈ 0,88 artigo por ano, abaixo do limiar 1
    assert.ok(Math.abs(linha(av, '1.2').programa.valor - 0.88) < 0.01, String(linha(av, '1.2').programa.valor));
    assert.strictEqual(linha(av, '1.2').situacao.ficha, 'abaixo');
    assert.strictEqual(linha(av, '1.2').situacao.limiarDoPrograma, 1);
    assert.strictEqual(linha(av, '1.1').situacao.ficha, '');          // fração de DP: a ficha não fixa alvo
    assert.strictEqual(linha(av, '1.3').situacao.meta, 'abaixo');     // 2 artigos, meta 5
});

test('percentil entre os programas da mesma área, só com 3 ou mais', () => {
    const outro = (id, n) => ({ programa: { id, area: 'area-teste', membros: [{ chave: 'id:900000000000000' + n, categoria: 'permanente' }] },
        cvs: [{ lattesId: '900000000000000' + n, name: 'P' + n, publications: Array.from({ length: n }, (_, i) => art('x' + id + i, 2026)) }] });
    const um = P.avaliarPrograma(PROG, cvs, { hoje: HOJE, pares: [outro('a', 1)] });
    assert.strictEqual(linha(um, '1.3').situacao.pares, null);
    const dois = P.avaliarPrograma(PROG, cvs, { hoje: HOJE, pares: [outro('a', 1), outro('b', 5), { programa: { id: 'c', area: 'outra-area', membros: [] }, cvs: [] }] });
    assert.strictEqual(dois.nPares, 2);
    // total 2 artigos: acima do de 1, abaixo do de 5
    assert.deepStrictEqual(linha(dois, '1.3').situacao.pares, { percentil: 50, n: 2 });
});

test('migração: os IDs dos CVs viram programas com categoria e período', () => {
    const ps = P.programasDosIds([
        { name: 'Ana', lattesId: '1000000000000001', customId: 'PPG-X, LAB', idPeriodos: { 'PPG-X': { inicio: 2020, fim: null } }, idCategorias: { 'PPG-X': 'colaborador' } },
        { name: 'Bruno', lattesId: '1000000000000002', customId: 'PPG-X' },
        { processId: '123', customId: 'PPG-X' }
    ]);
    assert.deepStrictEqual(ps.map(p => p.nome).sort(), ['LAB', 'PPG-X']);
    const x = ps.find(p => p.nome === 'PPG-X');
    assert.strictEqual(x.membros.length, 2);
    assert.deepStrictEqual(x.membros[0], { chave: 'id:1000000000000001', nome: 'Ana', categoria: 'colaborador', inicio: 2020, fim: null });
    assert.strictEqual(x.membros[1].categoria, 'permanente');
    assert.notStrictEqual(ps[0].id, ps[1].id);
});

test('cursosDosCvs lista os cursos com quantos docentes orientam neles', () => {
    const c = P.cursosDosCvs(cvs);
    assert.deepStrictEqual(c.map(x => x.programa).sort(), ['Biologia', 'Química']);
    assert.strictEqual(c[0].docentes, 1);
});

test('chaveArtigo segue a regra do banco', () => {
    const B = require('./helpers/load').banco();
    [art('Um Título', 2020), art('Outro', 2021, { doi: '10.5/ABC' }), {}].forEach(p => assert.strictEqual(P.chaveArtigo(p), B._chaveArtigo(p)));
});
