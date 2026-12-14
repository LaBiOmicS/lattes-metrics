# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versões seguem o `dist/manifest.json`.

## [1.18.1] — 2026-12-14

Versão alfa.

### Corrigido
- **Relatório individual sem ODS nem obras fora do Lattes** quando aberto pelo banco: as duas consultas terminam depois que o CV já foi salvo, e o resultado ficava só na página. Agora é gravado no registro do CV que já está no banco (nunca cria um registro novo).

### Mudado
- **Etiquetas dos artigos redesenhadas**: pílulas de mesma altura e cantos arredondados; métricas com fundo na cor da faixa, "Sem JCR"/"Sem Qualis" só com contorno e a autoria em etiqueta neutra ("3 autores · ordem 2", "5 autores · Último"). Os ODS de cada artigo viram pílulas com o número no círculo da cor oficial e o nome ao lado.
- **Cartão dos ODS mais compacto**: uma linha por objetivo, com barra proporcional, número de artigos e percentual dos artigos com DOI; a descrição oficial fica na dica (passe o mouse).
- **Fora do Lattes em tabela** (Ano · Obra · Tipo · Onde), ordenada pelo tipo mais frequente e pelo mais recente. No relatório, os dois cartões ficam um abaixo do outro, na largura toda.

## [1.18.0] — 2026-12-14

Versão alfa.

### Novo
- **ODS das produções** (do Prod+), **ligado por padrão**: cada artigo com DOI mostra os Objetivos de Desenvolvimento Sustentável que o OpenAlex sugere (quadradinho na cor oficial e o nome), e o painel e o relatório (capítulo Produção) ganham o cartão dos ODS: cada objetivo, a descrição oficial da Agenda 2030 e quantos artigos se ligam a ele. Para isso, só os DOIs dos artigos vão ao OpenAlex; resultado guardado por 30 dias. Desliga na ⚙ ("ODS dos artigos"). Num grupo, contam os ODS já consultados de qualquer CV do banco.
- **Obras fora do Lattes** (do Prod+): opção nova na ⚙, desligada por padrão. Pelo ORCID do currículo, busca no DataCite (dados, software, pôsteres e preprints em Zenodo, OSF, Figshare, Dryad, arXiv…, com as versões juntas) e no OpenAlex, e lista no painel e no relatório individual o que não aparece no Lattes (comparação por DOI e por título), agrupado por tipo. Não entra em nenhum indicador: é a lista do que falta cadastrar. Resultado guardado por 30 dias.

### Mudado
- **Telas menores**: as tabelas que não cabem rolam na horizontal com a primeira coluna (período, indicador) parada, uma sombra na borda avisa que há mais colunas e a barra de rolagem fina fica sempre visível; abaixo de 820 px o texto das tabelas fica mais compacto. O cabeçalho do painel quebra em linhas (título em cima, botões embaixo) em vez de empurrar os botões para fora da tela. Vale para o painel do currículo, o relatório e o relatório do programa.
- Os cartões de ODS e de obras fora do Lattes ficam no fim do capítulo Produção do painel, como no relatório.

## [1.17.0] — 2026-12-03

Versão alfa.

### Novo
- **Aviso de versão nova na instalação manual**: no máximo uma vez por dia, a extensão consulta a última versão publicada no GitHub (sem enviar dados). Se houver uma mais nova, o ícone ganha um "1" (o "!" do lembrete do Lattes continua tendo prioridade), o painel do currículo mostra uma faixa com o link do .zip e "Agora não", e o popup traz o passo a passo, o botão "Recarregar extensão", a versão instalada, "Verificar agora" e a opção de desligar o aviso. Instalada pela Chrome Web Store, a extensão não faz essa consulta.

## [1.16.1] — 2026-12-03

Versão alfa.

### Novo
- **Etiquetas dos artigos para outras extensões**: no Lattes novo, as etiquetas de cada artigo (JCR, Qualis, SJR, OpenAlex, DOAJ, discentes e autoria) também são publicadas como dados, por `seqProducao`, num `<script type="application/json" id="lm-etiquetas-artigos">`, com o evento `lm-etiquetas-artigos` a cada atualização. Assim uma extensão que redesenha o currículo, como o Beautiful Lattes, pode mostrá-las. Vão só dados, nada de HTML; o desenho na página continua o mesmo.

### Página do projeto
- Com "reduzir animações" ligado no sistema, a página fica parada e mostra o botão **▶ Ativar animações**, que libera tudo e guarda a escolha no navegador.

## [1.16.0] — 2026-12-03

Versão alfa.

### Novo
- **Banco reconstruído** (`db.html`, `scripts/banco.js`): abas **Pesquisadores** (contagens do quadriênio CAPES atual, busca, filtro por programa, ações em lote), **Programas** e **Dados** (backup, restauração, apagar). Os relatórios abrem em aba própria.
- **Programa como entidade** (`scripts/programas.js`): nome, sigla, tipo (PPG ou grupo), área de avaliação CAPES, membros com categoria (permanente, colaborador, visitante) e vínculo (desde/até), e os cursos cujas orientações contam para o programa. Os IDs de grupo das versões anteriores viram programas sozinhos, com categorias e períodos.
- **Avaliação do programa** que avalia de fato: cada critério da ficha da área aplicado a cada docente permanente (✓/✗ e quanto falta até o fim do quadriênio), o valor do programa frente ao limiar da ficha, à meta do coordenador (editável no relatório) e, com 3 ou mais programas da mesma área no banco, o percentil entre eles. Avisos de membros sem CV, sem permanentes, sem área ou sem cursos marcados.

### Mudado
- **Crédito a cada coautor**: na avaliação do programa, um artigo com vários docentes conta para cada um deles; o total do programa conta o artigo uma vez. Antes ele ia só para o último autor, e artigos com docentes no meio da lista não contavam para ninguém.
- **Vínculo por quadriênio**: a produção de um docente conta a partir do ano de entrada no programa, e as taxas por ano dividem pelos anos de vínculo decorridos.
- **Orientações do programa**: só as dos cursos marcados no programa entram na avaliação.
- **Chaves do armazenamento** com o prefixo `lm_` (migração automática e única ao atualizar; nada se perde). O backup do banco traz os programas.
- `tools/ler_backup.py` lê os programas do backup novo (`--target-custom-id` aceita sigla, nome ou id do programa), mantendo a leitura do `customId` dos backups antigos.

### Removido
- A tabela antiga de CVs, o Resumo do Grupo e os IDs de grupo digitados em cada CV, substituídos pelas abas Pesquisadores e Programas. O banco de propostas (piccTools) fica como estava.

## [1.15.0] — 2026-12-02

Versão alfa.

### Novo
- **Lattes completo em XML e JSON**: o botão 🧾 no painel do currículo (Lattes antigo e novo) baixa o currículo inteiro em XML, no esquema do CNPq (`CURRICULO-VITAE`), e o mesmo conteúdo em JSON, para Downloads/lattesData/; no banco, o 🧾 do Resumo do Grupo faz o mesmo para todos os CVs do grupo ou da seleção, num .zip. O XML é montado com as seções da API pública do Lattes (`secao.xml`), sem repetir itens; só vai o ID Lattes. Novo `scripts/lattes_xml.js`.

### Mudado
- **Sem o nome antigo**: arquivos baixados, títulos, mensagens e registros do console usam só "Lattes Metrics" (o backup do banco passa a se chamar `lattes_metrics_backup.json`, o de um grupo `<ID>_lattes_metrics_backup.json`, o CSV `lattes_metrics_banco.csv` e o das propostas `lattes_metrics_propostas_backup_<data>.json`). As configurações mudam para a chave `lattes_metrics_settings`; as da versão anterior são migradas sozinhas, sem perder nada.
- **Autoavaliação com metas personalizadas**: a referência padrão agora é **"Meu histórico"** (no grupo, "Histórico do grupo"), calculada do próprio Lattes: o quadriênio anterior com +10% nas taxas por ano e +5 pontos nos percentuais (se ele caiu em relação ao penúltimo, a média dos dois); o JCR médio é mantido; onde não há histórico, a mediana dos pares. Cada valor mostra a origem ao passar o mouse. As metas fixas iguais para todos deixaram de ser o padrão; no editor, "Preencher com o meu histórico" parte desses valores para metas próprias.

## [1.14.1] — 2026-12-02

Versão alfa.

### Novo
- Página do projeto no GitHub Pages (https://labiomics.github.io/lattes-metrics/), com a interface real da extensão em dados fictícios (`tools/vitrine_pagina.js` → `docs/vitrine.js`), a instalação pelo release passo a passo e o Lattinho.
- `CITATION.cff` e seção "Como citar"; autoria do LaBiOmicS (UMC).
- README reescrito: instalação, atualização, problemas comuns, uso passo a passo e recursos em detalhe.

### Mudado
- Dica do Lattinho sobre a área CAPES aponta para o capítulo "Ficha da área CAPES".

## [1.14.0] — 2026-12

### Novo
- **Ficha da área CAPES** em capítulo próprio (painel do Lattes e relatório), com escolha de área compartilhada; no currículo individual, só **"Sua contribuição para a ficha"**: os critérios que a ficha aplica a cada docente (≥ 1 defesa por ano, ≥ 1 artigo Q1/Q2 por ano, tetos de orientandos…), com o valor do pesquisador e se atende; totais, medianas, frações e indicadores sem limiar ficam só na análise em grupo, que usa só docentes permanentes e aceita meta do usuário onde a ficha não fixa limiar.
- **Destaques de publicações**: até 2 por ano do quadriênio, pelos critérios JCR ≥ limiar Alto, Qualis A, Q1 SJR e Q1 OpenAlex.
- **Programas de pós-graduação** do pesquisador (pelas orientações de mestrado/doutorado), no topo da visão geral.
- **Resumo com escolha de período** e cards de discentes, egressos e dos dois juntos.
- **Seus gráficos**: gráficos montados pelo pesquisador.
- **Análise com IA** (Google Gemini, opcional, só indicadores agregados).
- **Lembrete de atualização do Lattes** a cada X meses.
- Easter egg: o Lattinho.

### Mudado
- Discente/egresso: só mestrado e doutorado, pelo quadriênio CAPES do artigo (discente no curso durante o quadriênio; egresso defendeu antes).
- Avaliação em grupo: cada produção conta uma vez, para o último autor, senão o primeiro, senão o único membro.
- Autoavaliação: JCR ≥ valor escolhido; orientações de mestrado, doutorado e IC separadas; SWOT retirada.
- Bloco Publicações: limiares do JCR no próprio bloco e uma tabela por indicador (Qualis, SJR, OpenAlex).
- Gráfico de orientações concluídas por ano refeito; viewDB comparativo; cards do resumo em linhas.
- Configurações (⚙) só com o essencial.

### Loja / segurança
- Removida a permissão `tabs`; recursos acessíveis pela web restritos ao necessário; descrição do manifesto ≤ 132 caracteres; `minimum_chrome_version` e `homepage_url`.
- Política de privacidade (`PRIVACY.md`).

## [1.11.0]
- Suporte ao novo Lattes (busca-cv-lattes) e faixas por métrica.

## [1.10.0]
- Qualis 2021–2024, SJR e OpenAlex de fontes abertas; índice H em fontes abertas (opcional); indicadores por quadriênio CAPES; produção com discentes e egressos.

## [1.9.0]
- Fator de impacto, Qualis CAPES, quartis Q1–Q4 e SJR.
