<p align="center"><img src="dist/images/icon-128.png" width="96" alt=""></p>

<h1 align="center">Lattes Metrics</h1>

<p align="center"><b>O seu Currículo Lattes, lido como a avaliação lê.</b><br>
JCR, Qualis CAPES, SJR, OpenAlex, ODS, discentes e a ficha de avaliação da CAPES direto no Lattes.</p>

<p align="center">
  <img alt="versão alfa" src="https://img.shields.io/badge/vers%C3%A3o-alfa-FFC107">
  <a href="https://github.com/LaBiOmicS/lattes-metrics/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/LaBiOmicS/lattes-metrics?label=release"></a>
  <a href="https://github.com/LaBiOmicS/lattes-metrics/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/LaBiOmicS/lattes-metrics/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-blue"></a>
</p>

<p align="center">
  <a href="https://labiomics.github.io/lattes-metrics/"><b>Página do projeto</b></a> ·
  <a href="https://github.com/LaBiOmicS/lattes-metrics/releases/latest/download/lattes-metrics.zip"><b>Baixar a última versão</b></a> ·
  <a href="#-instalação">Instalação</a> ·
  <a href="#-como-usar">Como usar</a> ·
  <a href="CHANGELOG.md">Novidades</a>
</p>

> [!WARNING]
> **Versão alfa.** A extensão funciona, mas ainda está em testes e pode errar na leitura do currículo ou nos cálculos. Use os números como ponto de partida, confira na fonte antes de colocá-los num relatório oficial e [conte para nós](https://github.com/LaBiOmicS/lattes-metrics/issues) o que encontrar.

O **Lattes Metrics** é uma extensão gratuita e de código aberto para o Google Chrome. Ela escreve em cada artigo do Currículo Lattes o fator de impacto (JCR), o Qualis CAPES 2021–2024, os quartis do SJR e do OpenAlex, o acesso aberto (DOAJ) e se há discente ou egresso entre os autores. No topo do currículo, monta um painel com a visão geral da produção, os critérios da ficha de avaliação da sua área, a formação de pessoas e os indicadores por quadriênio CAPES.

Com um banco local de currículos, a mesma extensão vira uma ferramenta de coordenação: cadastra os programas e grupos com seus docentes, categorias e vínculos, e avalia cada docente e o programa frente aos critérios da ficha da CAPES, às metas do coordenador e aos outros programas da área salvos no banco. Tudo é calculado no seu navegador, sem conta, cadastro ou servidor.

## Sumário

- [Por que usar](#-por-que-usar)
- [Instalação](#-instalação)
- [Como usar](#-como-usar)
- [Recursos em detalhe](#-recursos-em-detalhe)
- [Fontes das métricas de periódicos](#-fontes-das-métricas-de-periódicos)
- [Privacidade](#-privacidade)
- [Leitor do backup JSON em Python](#-leitor-do-backup-json-toolsler_backuppy)
- [Desenvolvimento](#-desenvolvimento)
- [Como citar](#-como-citar)
- [Autoria e licença](#-autoria-e-licença)

---

## 🎯 Por que usar

O Lattes registra tudo o que você publicou, orientou e patenteou, mas não diz quanto cada item vale. Para um edital, um relatório de bolsa ou a avaliação quadrienal, alguém precisa abrir artigo por artigo, procurar o periódico em cada base, contar os artigos com discentes e separar o que entra em cada quadriênio.

| Sem a extensão | Com o Lattes Metrics |
|---|---|
| JCR no Lattes, Qualis na Sucupira, SJR no SCImago, OpenAlex em outro site | Todas as métricas em cada artigo, pelo ISSN do periódico |
| Artigos com orientandos contados à mão | 🎓 marca discentes e egressos de mestrado e doutorado entre os coautores |
| A ficha da área lida em PDF e aplicada de cabeça | Os critérios da ficha 2025–2028 da sua área, com o seu valor e se atende |
| Uma planilha por docente a cada relatório | Banco local, programas com membros e avaliação do programa em segundos |
| Metas genéricas, iguais para todo mundo | Metas calculadas do seu próprio histórico, quadriênio a quadriênio |
| O XML do Lattes baixado um a um, com captcha | 🧾 o currículo completo em XML e JSON, de um pesquisador ou do programa inteiro |

## 📦 Instalação

A extensão **ainda não está na Chrome Web Store**. Por enquanto, a instalação é pelo arquivo publicado em cada release. A [página do projeto](https://labiomics.github.io/lattes-metrics/#instalar) mostra o passo a passo animado.

**Requisitos:** Google Chrome 110 ou mais novo, ou outro navegador baseado no Chromium (Microsoft Edge, Brave). Ainda não funciona no Firefox.

1. **Baixe** o arquivo [`lattes-metrics.zip`](https://github.com/LaBiOmicS/lattes-metrics/releases/latest/download/lattes-metrics.zip). Esse link traz sempre a versão mais recente; as anteriores estão em [Releases](https://github.com/LaBiOmicS/lattes-metrics/releases).
2. **Descompacte numa pasta fixa**, que não será apagada nem movida (por exemplo, `Documentos/lattes-metrics`). No Windows, botão direito → *Extrair tudo…*; no macOS, dois cliques; no Linux, `unzip lattes-metrics.zip -d ~/lattes-metrics`. Dentro da pasta fica o arquivo `manifest.json`.
3. **Abra a página de extensões**: digite `chrome://extensions` na barra de endereço (no Edge, `edge://extensions`; no Brave, `brave://extensions`).
4. **Ligue o Modo do desenvolvedor**, no canto superior direito (no Edge, no menu à esquerda).
5. **Clique em *Carregar sem compactação*** (*Load unpacked*) e selecione a pasta do passo 2, a que contém o `manifest.json`.
6. **Fixe o ícone**: no quebra-cabeça 🧩 ao lado da barra de endereço, clique no alfinete do Lattes Metrics.
7. **Teste**: abra qualquer currículo na [Plataforma Lattes](https://lattes.cnpq.br/). O painel aparece no topo e os selos aparecem em cada artigo.

> [!NOTE]
> Ao abrir, o Chrome pode lembrar que há extensões em modo de desenvolvedor. É o comportamento normal para extensões instaladas fora da loja; basta fechar o aviso.

### Atualizar para uma nova versão

Instalada pelo arquivo, a extensão não se atualiza sozinha, mas avisa quando sai uma versão nova: o ícone ganha um **1** vermelho, o painel do currículo mostra uma faixa com o link e o popup traz o passo a passo e o botão **Recarregar extensão**. Para isso ela consulta a página de versões do GitHub no máximo uma vez por dia, sem enviar nenhum dado seu; dá para desligar em **Avisar quando houver versão nova**, no popup.

Para atualizar **sem perder o banco de currículos**:

1. No **banco** (ícone da extensão), aba **Dados**, clique em **Backup (JSON)**.
2. Baixe o `lattes-metrics.zip` mais recente.
3. Apague o conteúdo da pasta da instalação e extraia os arquivos novos **na mesma pasta**.
4. Clique em **Recarregar extensão** no popup (ou em ↻ no cartão do Lattes Metrics em `chrome://extensions`) e recarregue as abas do Lattes.

> [!IMPORTANT]
> Carregar a versão nova de **outra pasta** faz o Chrome tratá-la como outra extensão, com o banco vazio. Nesse caso, use **Restaurar (JSON)** com o backup do passo 1.

### Problemas comuns

| Sintoma | O que fazer |
|---|---|
| O painel não aparece | Confira em `chrome://extensions` se a extensão está ligada e sem erros e recarregue a página. Ela funciona nas páginas de currículo (`buscatextual.cnpq.br/buscatextual/visualizacv.do` e `busca-cv-lattes.cnpq.br`), não na página de busca. |
| "Manifesto ausente ou ilegível" | A pasta escolhida não é a que contém o `manifest.json`. A extração às vezes cria uma pasta dentro de outra: entre nela. |
| Banco vazio depois de atualizar | A versão nova foi carregada de outra pasta. Use **Restaurar (JSON)**. |
| Números estranhos num artigo | Passe o mouse sobre o selo para ver a fonte e [abra uma issue](https://github.com/LaBiOmicS/lattes-metrics/issues) com o periódico e o ano. |

## 🧭 Como usar

### 1. Abra um currículo

A extensão funciona no **Lattes clássico** (`buscatextual.cnpq.br`) e no **Lattes novo** (`busca-cv-lattes.cnpq.br/curriculo/<id>`). No Lattes novo, os dados vêm da API pública que a própria página usa, então todos os artigos entram no painel, mesmo os que a página ainda não desenhou. Ela também lê as propostas e as produções na Plataforma Carlos Chagas (efomento).

### 2. Leia os selos de cada artigo

Embaixo de cada artigo aparecem selos coloridos:

| Selo | O que é |
|---|---|
| `JCR: 7.4` | Fator de impacto informado pelo Lattes, na cor da faixa (alto, médio ou baixo; os limiares são seus) |
| `Qualis A1` | Estrato do Qualis Periódicos 2021–2024 |
| `SJR 2,12 · Q1` | SCImago Journal Rank e o quartil na grande área |
| `OpenAlex 8,4 · Q1` | Média de citações em 2 anos no OpenAlex e o quartil no campo |
| `DOAJ` | Periódico de acesso aberto |
| `🎓 Discente` / `🎓 Egresso` | Orientando de mestrado ou doutorado entre os coautores |
| `(5 autores, Último)` | Número de autores e a sua posição |
| `ODS: [3] Saúde e bem-estar` | Objetivos de Desenvolvimento Sustentável da ONU que o OpenAlex sugere para o artigo (só artigos com DOI) |

Passe o mouse sobre um selo para ver a fonte, o ano e o percentil.

### 3. Navegue pelo painel

O painel no topo do currículo é organizado em capítulos:

1. **Visão geral**: programas de pós-graduação em que a pessoa orienta e cartões de impacto, discentes e egressos e periódicos, num período que você escolhe.
2. **Ficha da área CAPES**: escolha a sua área de avaliação e veja os critérios por docente (ver [Ficha da área CAPES](#ficha-da-área-capes)).
3. **Produção**: publicações por faixa de JCR e por período, uma tabela por indicador (Qualis, SJR, OpenAlex), destaques do quadriênio, gráficos de evolução, distribuição e autoria e indicadores por quadriênio. Também traz os ODS da produção e, se você ligar a opção, as obras fora do Lattes.
4. **Impacto**: citações e índice H da Web of Science e da Scopus, declarados e calculados por período.
5. **Formação**: orientações em andamento e concluídas, com o gráfico por ano e por nível.
6. **Inovação e difusão**: patentes, registros e eventos.
7. **Seus gráficos**: monte gráficos por ano com os indicadores que quiser.

Os limiares do JCR, as faixas, a posição de autoria e o período ficam no próprio bloco Publicações. A engrenagem ⚙ guarda só o que vale para a extensão inteira: métricas exibidas, planilhas importadas, consultas online, cores, lembrete e IA.

### 4. Salve no banco e gere relatórios

- No grupo de botões do banco, no topo do painel (ligado pelo 🗄️), **💾 Salvar** guarda ou atualiza o currículo no banco local; a chave **Auto-Save** salva sozinha os currículos novos que você abrir e **👁️ View DB** abre o banco.
- O botão **📊** abre o relatório individual, em capítulos, com autoavaliação e exportação. O **💾** ao lado dos ícones do painel salva uma cópia do currículo num arquivo HTML, e o **🧾** baixa o **Lattes completo em XML** (no esquema do XML do CNPq) **e em JSON**, para Downloads/lattesData/.
- O **ícone da extensão** abre o **banco**: abas **Pesquisadores**, **Programas** e **Dados** (backup e restauração).

### 5. Trabalhe com grupos e programas

Na aba **Pesquisadores**, marque os docentes e use **Novo programa com eles** (ou **Adicionar ao programa**). Na aba **Programas**, edite o programa: área de avaliação CAPES, categoria de cada membro (permanente, colaborador, visitante), ano de entrada e de saída, e os cursos cujas orientações contam para ele. **Avaliar** abre o relatório do programa: cada critério da ficha aplicado a cada docente permanente, com o que falta até o fim do quadriênio; o valor do programa frente à ficha, à meta que você digitar e, com três ou mais programas da área no banco, aos outros programas.

### 6. Exporte

Cada tabela e gráfico tem o botão ⤓ (Excel, CSV, Markdown, PNG). O relatório inteiro sai em Excel, em CSV "arrumado" para análise (pandas, R, Colab), em Markdown, em HTML autônomo ou em PDF.

Para o currículo inteiro, sem os cálculos da extensão: **🧾** no painel do Lattes (um pesquisador) ou no cartão do programa, no banco (todos os membros, num .zip com uma pasta `xml/` e outra `json/`). O XML segue o esquema do CNPq (raiz `CURRICULO-VITAE`) e é montado com as seções da API pública do Lattes; dados que o CNPq não publica, como CPF e endereço residencial, vêm vazios. No JSON, atributos viram campos e cada elemento filho vira uma lista.

### 7. Ache o Lattinho 🥚

O Lattinho é o mascote escondido da extensão: uma folha de currículo de capelo e óculos. Para acordá-lo no painel ou no relatório, digite `lattes` fora de um campo de texto, faça o código Konami (↑ ↑ ↓ ↓ ← → ← → B A) ou dê cinco cliques rápidos no título. Ele fica no canto da tela dando dicas até ouvir um "Tchau, Lattinho".

---

## 🔬 Recursos em detalhe

### Métricas e anotação

- **Lattes clássico e Lattes novo**: no novo, a ordem de autoria e os discentes saem pelo ID Lattes de cada coautor, e os selos aparecem à medida que a página mostra os artigos. Trocar de currículo no site novo refaz o painel.
- **Artigos por faixa**: a divisão Alto / Médio / Baixo / Sem JCR vale também para os estratos Qualis (A1…C), os quartis SJR e os quartis OpenAlex, por período (total, 10 anos, 5 anos, período customizado e um intervalo "de… até"), com quantidade, porcentagem e barra de distribuição.
- **Cartões de resumo**: % de artigos Qualis A, pontuação Qualis, % no Q1 do SJR e do OpenAlex, % em acesso aberto, média do JCR, citações e índice H, com seletor de período.
- **Programas de pós-graduação**: os programas em que a pessoa orienta mestrado ou doutorado, tirados das orientações, marcados como atual, recente (últimos 2 anos) ou anterior.
- **Destaques de publicações**: até 2 artigos por ano do quadriênio entre os que atendem algum critério (JCR ≥ limiar Alto, Qualis A, Q1 SJR, Q1 OpenAlex); ganha quem atende mais critérios e, no empate, o maior JCR.
- **ODS das produções (ligado por padrão)**: o OpenAlex sugere os Objetivos de Desenvolvimento Sustentável de cada artigo com DOI (classificador automático sobre título e resumo). Eles aparecem sob o artigo, com o número na cor oficial, e num cartão com cada objetivo, a descrição oficial da Agenda 2030 e quantos artigos se ligam a ele. No relatório de um grupo, valem os ODS já consultados de qualquer currículo do banco. Só os DOIs saem do navegador; desliga na ⚙ ("ODS dos artigos").
- **Obras fora do Lattes (opcional, desligado)**: pelo ORCID do currículo, busca no DataCite (dados, software, pôsteres, preprints e projetos em Zenodo, OSF, Figshare, Dryad, arXiv e outros, com as versões de uma obra juntas) e no OpenAlex, e lista o que não aparece no Lattes, por DOI ou título, agrupado por tipo. Não entra em nenhum indicador: é a lista do que falta cadastrar. Some da lista assim que a obra entra no Lattes. Só para currículos com ORCID; o resultado fica guardado por 30 dias.
- **Índice H em fontes abertas (opcional, desligado)**: além do H declarado no Lattes, calcula o H pelas citações dos DOIs no OpenAlex e no Crossref e lê o perfil OpenAlex do ORCID. O resultado fica guardado por 30 dias.
- **Indicadores por quadriênio CAPES**: o quadriênio em curso e os anteriores, contados como a CAPES conta: artigos, Qualis A, pontos Qualis por artigo, Q1, artigos com discentes, média do JCR, doutorados, mestrados e patentes.
- **Discentes e egressos**: só orientandos de mestrado e doutorado. A referência é o quadriênio CAPES do artigo: quem estava no curso durante o quadriênio (inclusive quem defendeu nele) é **discente**; quem defendeu antes do início do quadriênio é **egresso**, sem limite de anos. A identificação compara o nome da citação ("LIMA, P. R.") com o nome completo do orientando e, na dúvida, não marca.
- **Planilhas próprias**: importe CSV do SCImago, Scopus, JCR ou Qualis na engrenagem ⚙; os valores importados passam a valer sobre a base embutida.
- **Gráficos**: publicações por ano por faixa, distribuição do JCR, posição de autoria (com último autor e grandes colaborações à parte), orientações concluídas por ano empilhadas por nível e gráficos montados pelo usuário.

### Ficha da área CAPES

- **Fichas de avaliação 2025–2028 das 50 áreas**, extraídas das fichas publicadas pela CAPES. O pesquisador escolhe uma ou mais áreas; a escolha vale para o painel e para os relatórios.
- **No currículo individual, "Sua contribuição para a ficha"**: a CAPES avalia programas, não pessoas. Por isso aparecem só os critérios que a ficha aplica a cada docente (por exemplo, "≥ 1 defesa por ano" ou "≤ 8 orientandos"), com o valor do pesquisador no quadriênio anterior e no atual e se atende.
- **No relatório de grupo**: todos os indicadores da ficha que dá para calcular com o Lattes, só com os docentes permanentes (com aviso quando nenhum foi marcado). Totais e medianas do programa e frações do corpo docente ficam aqui.
- **Nada inventado**: quando a ficha não fixa um número, a extensão não cria um. No grupo, você digita a sua meta e vê se atende, com a indicação "pela sua meta"; os indicadores sem limiar são listados num aviso abaixo da tabela.
- **Transparência**: cada indicador traz o trecho literal da ficha e, quando o cálculo com o Lattes só se aproxima do da área, o aviso "≈" explicando a diferença. Indicadores qualitativos ou que dependem da Plataforma Sucupira ficam de fora.

### Autoavaliação

- Compara o quadriênio em curso (2025–2028) com o anterior (2021–2024), indicador a indicador: artigos, artigos com JCR ≥ valor escolhido, Qualis A, Q1, JCR médio, % com discentes, orientações concluídas de mestrado, de doutorado e de iniciação científica, patentes e índice H.
- A referência padrão é **"Meu histórico"**, calculada do seu próprio Lattes: o quadriênio anterior com +10% nas taxas por ano e +5 pontos nos percentuais (se ele caiu em relação ao penúltimo, a média dos dois); o JCR médio é mantido; onde não há histórico, vale a mediana dos pares. Passe o mouse sobre cada valor para ver de onde ele veio. No grupo, o mesmo cálculo vale sobre a média por docente.
- Também dá para comparar com metas pessoais (o editor tem "Preencher com o meu histórico" como ponto de partida), referências da área ou metas do programa, criadas no relatório ou importadas e exportadas em CSV/JSON.
- A comparação com os pares do banco ou do grupo mostra o percentil e a mediana.

### Banco de dados, grupos e programas

- **Banco local de currículos**, com colunas de faixas (JCR, Qualis, quartis) que ordenam a tabela e vão para o CSV.
- **Programas e grupos** com membros, categoria CAPES (permanente, colaborador, visitante), vínculo (ano de entrada e de saída), área de avaliação e cursos do programa.
- **Avaliação por docente**: cada critério da ficha da área aplicado a cada permanente no quadriênio atual, com ✓/✗ e quanto falta até o fim do quadriênio.
- **Crédito a cada coautor**: um artigo com vários docentes conta para cada um; no total do programa, conta uma vez (pelo DOI ou, sem ele, pelo título e ano).
- **Vínculo respeitado**: a produção conta a partir da entrada no programa e as taxas por ano dividem pelos anos de vínculo; só as orientações dos cursos do programa entram.
- **Três referências** para o programa: o limiar da ficha, a meta do coordenador e o percentil entre os programas da mesma área no banco (com três ou mais).
- **Colaboração interna** e indicadores por docente, exportáveis para Excel.
- **Backup e restauração** do banco inteiro em JSON, programas incluídos.
- **Lattes completo em XML e JSON** de todos os membros de um programa, num .zip.

### Relatórios e exportação

- Relatório individual e de grupo em capítulos, com sumário: Visão geral → Ficha da área CAPES → Autoavaliação → Produção → Impacto → Formação → Inovação e difusão → Equipe e rede (grupos) → Detalhes.
- Exportação de cada tabela, gráfico e seção (Excel, CSV para Excel, CSV para análise, Markdown, PNG) e do relatório inteiro (Excel com uma aba por tabela, .zip de dados "arrumados" com LEIA-ME para pandas/R, Markdown, HTML autônomo e PDF).

### Extras

- **Análise com IA (opcional)**: com a sua chave do Google Gemini, a autoavaliação gera sugestões e um planejamento até o fim do quadriênio. Só vão indicadores agregados, e você vê o pacote antes de enviar.
- **Lembrete de atualização do Lattes**: escolha de quantos em quantos meses quer ser avisado; o ícone da extensão ganha um "!" quando o currículo está desatualizado.
- **Lattinho**: o easter egg descrito em [Como usar](#7-ache-o-lattinho-).

---

## 📊 Fontes das métricas de periódicos

As métricas além do JCR vêm de `dist/data/periodicos.js`, gerado por `tools/build_journal_db.py` a partir de fontes oficiais e abertas. **Nada é estimado**: um periódico ausente da fonte fica sem a métrica.

| Métrica | Fonte | Observação |
|---|---|---|
| Qualis CAPES | Qualis Periódicos 2021–2024 (CAPES / Plataforma Sucupira), via cópia pública [ericktokuda/avaliacao_qualis](https://github.com/ericktokuda/avaliacao_qualis) | Estrato único por periódico (é o mesmo nas 50 áreas). A CAPES anunciou a descontinuidade do Qualis Periódicos para os próximos ciclos. |
| SJR, quartil SJR | SCImago Journal & Country Rank, ano mais recente, via [Michael-E-Rose/SCImagoJournalRankIndicators](https://github.com/Michael-E-Rose/SCImagoJournalRankIndicators) | O quartil é calculado pelo método SCImago (lista ordenada em 4 partes), mas dentro das **27 grandes áreas ASJC**, não das ~300 categorias do quartil oficial. Importe o CSV do scimagojr.com para usar o oficial. |
| Impacto OpenAlex | [OpenAlex](https://openalex.org) Sources (CC0), snapshot público | Média de citações em 2 anos (`2yr_mean_citedness`), percentil entre periódicos do mesmo campo (com ≥ 50 trabalhos e ativos nos últimos 3 anos); multidisciplinares usam o percentil global. |
| DOAJ, APC | OpenAlex | |
| JCR | O próprio currículo Lattes | Não é redistribuído (dado proprietário da Clarivate). Pode vir de planilha importada pelo usuário. |

Para atualizar a base (requer ~400 MB de download):

```bash
python tools/build_journal_db.py --baixar   # baixa para tools/fontes/ (fora do git) e gera
python tools/build_journal_db.py            # só regera a partir de tools/fontes/
```

---

## 🔒 Privacidade

Política completa: [`PRIVACY.md`](PRIVACY.md).

- **Cálculo local.** A extensão não tem servidor, conta nem cadastro. Currículos, banco e configurações ficam no armazenamento do navegador (`chrome.storage`), e as bases de periódicos vêm dentro dela.
- **ODS dos artigos (ligado).** Para mostrar os ODS, a extensão envia ao OpenAlex só os DOIs dos artigos do currículo, que são públicos (sem nome, e-mail nem cookies). Desliga na ⚙ → "ODS dos artigos (OpenAlex)".
- **Consultas abertas, só se você ligar.** O índice H em fontes abertas (⚙ → "Índice H em fontes abertas") envia ao OpenAlex e ao Crossref apenas os DOIs dos artigos e o ORCID; as obras fora do Lattes (⚙ → "Obras fora do Lattes") enviam só o ORCID ao DataCite e ao OpenAlex. Os dois vêm desligados.
- **Lattes completo pela API do CNPq.** O 🧾 pede o currículo à API pública do próprio Lattes (busca-cv-lattes-api.cnpq.br), a mesma que o novo Lattes usa. Só vai o ID Lattes, que é público, e os arquivos ficam no seu computador.
- **Aviso de versão nova (só na instalação manual).** Uma vez por dia, a extensão pergunta à API do GitHub qual é a última versão publicada. Não vai nenhum dado seu nem de currículos; dá para desligar no popup. Instalada pela Chrome Web Store, ela não faz essa consulta.
- **IA com a sua chave, só se você ligar.** A análise com IA (⚙ → "Análise com IA") envia ao Google Gemini, com a chave do próprio usuário e só ao clicar em gerar, o pacote de indicadores agregados da autoavaliação: nenhum nome, título, periódico ou coautor. Você vê o pacote antes de enviar.

---

## 🐍 Leitor do backup JSON (`tools/ler_backup.py`)

O objetivo do `ler_backup.py` é ser a porta de entrada para os dados da extensão em Python: ele lê o backup JSON exportado pelo painel e devolve os currículos já organizados, para que você monte as suas próprias análises. O grafo de colaboração descrito mais abaixo é um exemplo do que dá para fazer com ele.

A leitura segue as mesmas regras da extensão:
* Aceita os backups do banco (com os programas, desde a 1.16), os backups de grupo das versões anteriores (ID customizado) e o backup de propostas. Só os currículos viram pesquisadores; programas, propostas e registros de configuração ficam separados (`load_backup(...).programs`, `.proposals`).
* Identifica o pesquisador pelo ID Lattes (não pelo nome, para não juntar homônimos) e junta registros repetidos do mesmo ID, mantendo o currículo completo mais recente.
* Marca os "esqueletos" (registros só com nome, sem o currículo).
* Identifica cada artigo pelo DOI ou, sem ele, pelo título e ano — a mesma chave da Matriz de Coautoria.

### Requisitos
A leitura não precisa de nenhuma biblioteca externa. Só o exemplo do grafo precisa de:
```bash
pip install networkx matplotlib
```

### Usando o leitor nas suas análises
Exporte o backup JSON pelo painel da extensão (o arquivo baixado será algo como `lattes_metrics_backup.json`) e, de dentro da pasta `tools/`:
```python
from ler_backup import load_backup, find_researcher, get_pub_id

dados = load_backup('lattes_metrics_backup.json')
for cv in dados.cvs:                     # CVData: nome, ID Lattes, ID customizado, publicações,
    print(cv.name, len(cv.publications)) # patentes, eventos, orientações e o registro bruto (raw_data)

ana = find_researcher(dados.cvs, 'Ana Silva')        # por nome ou pelo ID Lattes
artigos = {get_pub_id(p) for p in ana.publications}  # chave do artigo (DOI ou título + ano)
```
`dados.proposals` traz as propostas, quando o arquivo é um backup de propostas.

### Exemplo: grafo de colaboração
Pela linha de comando, o script imprime um resumo de cada currículo e, com `--graph`, desenha a rede de artigos em comum:
```bash
cd tools
python ler_backup.py lattes_metrics_backup.json --graph
```

Isso irá:
1. Ler todos os currículos do backup e informar propostas, esqueletos e duplicatas encontrados.
2. Imprimir um sumário de cada currículo no terminal.
3. Identificar os artigos publicados em comum.
4. Gerar um **Grafo de Rede de Colaboração (network_graph.png)** visualizando as pontes e a densidade das publicações em conjunto.

### Opções do Grafo
Você pode customizar a geração através do arquivo `tools/config.json` ou passando parâmetros via linha de comando:
* `--target-custom-id "SIGLA"`: Filtra e gera o grafo *apenas* para os membros deste programa (sigla, nome ou id; nos backups anteriores à 1.16, o ID customizado), cada um com a produção do período de vínculo.
* `--ignore-isolated`: Oculta pesquisadores sem conexões (publicações em comum) da imagem.
* `--target-researcher "Nome"`: Gera um Ego-Graph (raio 1) focado apenas neste pesquisador específico e seus colaboradores diretos. Aceita também o ID Lattes; se o nome corresponder a mais de uma pessoa, o script lista os candidatos.

---

## 🧑‍💻 Desenvolvimento

| Caminho | O que é |
|---|---|
| `dist/` | A extensão (JavaScript puro, Manifest V3, sem etapa de build). É esta pasta que vai para o pacote. |
| `dist/data/periodicos.js` | Base de periódicos, gerada por `tools/build_journal_db.py`. |
| `dist/data/fichas_capes.js` | Indicadores das fichas CAPES, gerados por `tools/fichas_capes.py` a partir de `tools/fichas_capes_indicadores.json`. Não editar à mão. |
| `tests/` | Testes com o `node:test` (Node 20+). |
| `tools/build_release.sh` | Confere sintaxe, testes e manifesto e gera `release/lattes-metrics-<versão>.zip` e `release/lattes-metrics.zip`. |
| `tools/check_manifest.js` | Regras da Chrome Web Store para o manifesto (descrição, permissões, recursos expostos). |
| `tools/vitrine_pagina.js` | Gera `docs/vitrine.js`: os componentes reais da interface, com dados fictícios, para a página do projeto. |
| `docs/` | Página do GitHub Pages (https://labiomics.github.io/lattes-metrics/). |
| `.github/workflows/ci.yml` | CI: testes e pacote a cada push e PR; numa tag `vX.Y.Z`, publica os .zip como release. |

```bash
node --test                     # testes
tools/build_release.sh          # pacote para a loja e para o release
node tools/vitrine_pagina.js    # atualiza a vitrine da página depois de mudar a interface
```

Para carregar a versão em desenvolvimento, use *Carregar sem compactação* com a pasta `dist`. Para publicar uma versão: suba `version` em `dist/manifest.json`, registre as mudanças no [`CHANGELOG.md`](CHANGELOG.md), rode `node tools/vitrine_pagina.js` e crie a tag `vX.Y.Z`.

---

## 📝 Como citar

Enquanto não há artigo publicado sobre a ferramenta, cite a versão que você usou. Os metadados estão em [`CITATION.cff`](CITATION.cff) (o GitHub mostra o botão *Cite this repository*).

```bibtex
@software{lattesmetrics,
  author  = {{LaBiOmicS -- Laboratório de Bioinformática e Ciências Ômicas,
              Universidade de Mogi das Cruzes}},
  title   = {{Lattes Metrics}: métricas de periódicos e indicadores
             da avaliação CAPES no Currículo Lattes},
  version = {1.17.0},
  note    = {Versão alfa},
  year    = {2026},
  url     = {https://github.com/LaBiOmicS/lattes-metrics}
}
```

---

## 👥 Autoria e licença

Desenvolvido no **LaBiOmicS — Laboratório de Bioinformática e Ciências Ômicas, Universidade de Mogi das Cruzes**.

Distribuído sob a [licença MIT](LICENSE).

O Lattes Metrics é um projeto acadêmico independente, sem vínculo com o CNPq, a CAPES, a Clarivate ou a SCImago. Os cálculos da ficha da CAPES são aproximações feitas a partir do Lattes; a referência é sempre a ficha original da área.
