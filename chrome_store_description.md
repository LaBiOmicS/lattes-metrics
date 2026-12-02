Lattes Metrics - Versão 1.14.0

Resumo:
Injete automaticamente o Fator de Impacto (JCR), o Qualis CAPES 2021–2024, o SJR (SCImago) com quartil e o impacto OpenAlex em currículos Lattes. Centralize métricas acadêmicas, gerencie banco de dados local de pesquisadores, gere relatórios avançados de grupos de pesquisa e analise produção científica, patentes, autoria e orientações em segundos.

--------------------------------------------------

Descrição Detalhada:

O Lattes Metrics (antigo JCRLattes) é a ferramenta definitiva para pesquisadores, acadêmicos, coordenadores de pós-graduação e avaliadores que buscam eficiência na análise da Plataforma Lattes. Esta extensão automatiza a extração, anotação e visualização de métricas de impacto (JCR, Qualis CAPES 2021–2024, SJR com quartil, impacto OpenAlex, acesso aberto DOAJ) e indicadores de autoria diretamente no currículo Lattes (CNPq), transformando dados brutos em inteligência acadêmica instantânea, 100% privada e com design premium.

Com o Lattes Metrics, você pode criar e gerenciar um banco de dados local com os currículos de seu laboratório, departamento ou programa de pós-graduação, consolidando métricas coletivas e removendo duplicatas automaticamente.

Principais Funcionalidades:

1. Métricas de Impacto e Anotação em Tempo Real:
* Lattes Antigo e Lattes Novo: Funciona no currículo Lattes clássico e no novo Lattes do CNPq (busca-cv-lattes.cnpq.br). No novo, todos os artigos entram no painel, a ordem de autoria e os coautores orientandos são identificados pelo ID Lattes, e as marcações aparecem nos artigos conforme a página os mostra.
* Uma Tabela por Indicador: O bloco Publicações traz, além da tabela do JCR (com os limiares Alto e Médio ajustáveis ali mesmo), uma tabela no mesmo formato para o Qualis, o SJR e o impacto OpenAlex: os mesmos períodos (total, 10 anos, 5 anos e período customizado), soma e média do indicador, a quantidade e a porcentagem em cada estrato ou quartil e a barra de distribuição. No banco de dados, cada currículo ganha barras coloridas dessas faixas, que também ordenam a lista.
* Anotação de Fator de Impacto (JCR): Exibe o Fator de Impacto (JCR) mais recente e a contagem de autores logo abaixo de cada artigo no próprio currículo Lattes. Cores dinâmicas facilitam a triagem visual (Alto, Médio, Baixo, Sem JCR), numa paleta padrão legível por daltônicos e personalizável.
* Métricas Além do JCR: Cada artigo recebe também o Qualis CAPES do quadriênio 2021–2024, o SJR (SCImago) com seu quartil, o impacto OpenAlex (média de citações em 2 anos, com quartil no campo) e a marca DOAJ para periódicos de acesso aberto. Os dados vêm de fontes oficiais e abertas embutidas na extensão; nada é estimado — periódico sem classificação aparece como "Sem Qualis".
* Índice H em Fontes Abertas (opcional): Com a sua autorização na engrenagem, a extensão calcula o índice H pelas citações dos DOIs do currículo no OpenAlex e no Crossref e mostra o H, o i10 e as citações do perfil OpenAlex do ORCID, ao lado do índice H WoS e Scopus.
* Indicadores por Quadriênio CAPES: Uma tabela resume cada quadriênio da avaliação (o em curso e os anteriores) — artigos, Qualis A, pontuação Qualis, Q1 do SJR e do OpenAlex, artigos com discentes, média do JCR, orientações de doutorado e mestrado concluídas e patentes —, no currículo e nos relatórios.
* Produção com Discentes e Egressos: A extensão cruza os coautores de cada artigo com os orientandos do currículo e marca com 🎓 os artigos com discente ou egresso de mestrado e doutorado, um dos indicadores mais cobrados nas fichas de avaliação da CAPES. A referência é o quadriênio CAPES do artigo: quem estava no curso durante o quadriênio (inclusive quem defendeu nele) é discente; quem defendeu antes do início do quadriênio é egresso, sem limite de anos. O resumo traz três cards: com discentes, com egressos e com discentes ou egressos (indicando quantos artigos têm os dois ao mesmo tempo), e a tabela de membros do grupo traz a coluna por pesquisador.
* Resumo e Gráficos das Métricas: Cards com % de artigos Qualis A, pontuação Qualis, % no Q1 do SJR e do OpenAlex e % em acesso aberto, no currículo e nos relatórios individuais e de grupo. Você escolhe o período do resumo: toda a carreira, últimos 10 anos, últimos 5 anos ou o período customizado.
* Destaques de Publicações: No bloco Publicações, até 2 artigos por ano (até 8 no quadriênio) entre os que batem o critério de destaque de cada métrica (JCR maior ou igual ao limiar Alto escolhido, Qualis A, Q1 no SJR e Q1 no OpenAlex), no quadriênio CAPES atual ou ano a ano. Ficam os que atendem mais critérios e, no empate, os de maior JCR, Qualis, SJR e OpenAlex, com as métricas de cada artigo ao lado. Tabelas e gráficos seguem o mesmo visual em todas as telas.
* Programas de Pós-Graduação: No topo da visão geral do currículo e do relatório, os programas em que o pesquisador orienta mestrado ou doutorado, com a instituição, quantas orientações estão em andamento e concluídas e a situação (atual, recente ou anterior). Vem das orientações do Lattes, que não informa o credenciamento no programa.
* Importação de Planilhas: Quem tem acesso ao JCR, à Scopus ou baixou a planilha do SCImago pode importá-la pela engrenagem (⚙️) para ver o fator de impacto, o CiteScore ou o quartil oficial; os valores importados prevalecem.
* Histograma de Distribuição JCR: Gráfico interativo que revela o perfil de qualidade da sua produção ao longo do tempo.
* Métricas de Produção por Ano: Visualize a evolução da sua carreira com barras empilhadas que mostram o impacto acumulado anualmente.
* Segunda Linha de Gráficos Visualmente Rica:
  - Histograma por Rank de Autoria: Análise da distribuição de publicações por posição de autoria (1º, 2º, 3º, ...), com colunas especiais para Último Autor (`Ult`) e Grandes Colaborações (`GC`), escala máxima fixada pelo histograma e sub-barras empilhadas de cores JCR proporcionais à altura efetiva da coluna.
  - Orientações Concluídas por Ano: Cada orientação concluída entra no seu ano de conclusão, empilhada por nível (Doutorado na base, depois Mestrado, Pós-doutorado, Iniciação Científica e Outras, como TCC e especialização), com cores bem distintas, o número de cada nível dentro da barra, o total do ano em cima e a legenda com o total de cada nível. Um seletor mostra só a pós-graduação ou só a graduação, para as muitas ICs não esconderem as dissertações e teses; as orientações em andamento ficam na tabela de Orientações.
* Tabelas Estatísticas Dinâmicas: Tabelas com Somatórios (Sigma) e Médias (Mu) automáticas para períodos de 5 anos, 10 anos ou intervalos customizados (ex: triênio/quadriênio de avaliação).
* Citação e Índice H: Consolidação automática do Índice H e número de citações para Web of Science e Scopus.

2. Gerenciamento e Banco de Dados Local:
* Banco de Dados de Currículos: Salve múltiplos currículos Lattes localmente no seu navegador para consultas futuras e análises comparativas, com visualização nativa do Índice H e total de citações diretamente na listagem. Cada número da listagem traz uma barra com a fração do maior valor da coluna, e o maior fica em destaque, para comparar os pesquisadores de relance.
* Consolidação Instantânea de Grupos: Atribua IDs customizados aos currículos para compilar métricas integradas em tempo real. O mesmo campo de ID filtra a tabela do banco: sem currículos marcados, digite ou escolha um ID para ver só os membros daquele grupo. Quem participou do grupo só por um tempo pode ter o período (início e fim) registrado ao receber o ID, e o relatório do grupo conta apenas a produção desse intervalo; o padrão é toda a carreira, aceito com um Enter.
* Relatório de Seleção: Gere o resumo e o relatório consolidado apenas dos currículos marcados na tabela, sem precisar criar um ID de grupo — ideal para análises pontuais.
* Salvamento Simultâneo Confiável: Cada currículo é armazenado individualmente no banco local. Atualize vários CVs em abas paralelas sem risco de um sobrescrever o outro.
* Deduplicação Inteligente: O relatório de grupo remove de forma automática artigos, patentes e orientações em coautoria/colaboração repetidos entre os membros, gerando métricas reais e não infladas da produção coletiva.
* Uma Produção, Um Membro: Na avaliação em grupo (tabela de membros, autoavaliação, avaliação do programa e fichas da CAPES), um artigo ou patente de vários membros conta uma vez só: para o membro que é último autor; se nenhum for, para o primeiro autor; se só um membro estiver no trabalho, para ele. Trabalhos com dois ou mais membros, todos no meio da lista de autores, ficam só no total do grupo. Uma nota informa quantos trabalhos foram compartilhados.
* Tabela de Membros do Grupo: Indicadores de cada membro num período escolhido (artigos por faixa de JCR, soma e média do JCR, artigos Qualis A, no Q1 do SJR e no Q1 do OpenAlex, artigos com discentes, orientações, patentes), com índice H e citações WoS da carreira toda e o ano do doutorado (ou da maior titulação, com o nível indicado). Ordenável por qualquer coluna, com link para o currículo Lattes e exportável para Excel (.xlsx).
* Matriz de Coautoria: Quantos artigos cada par de membros do grupo publicou junto, com os pesquisadores agrupados automaticamente por colaboração e setas para reorganizar as linhas à mão.
* Acesso Direto Integrado: Atalho flutuante injetado na tela de validação Captcha, permitindo a abertura imediata do seu Banco de Dados local sem interrupções.
* Indicador de Atualização por Currículo: Cada pesquisador na tabela exibe um ícone de status na coluna de ações, com botão direto para abrir o Lattes.
* Atualização Simplificada (Update): Um botão de atualização rápida permite abrir o currículo Lattes em uma nova aba para reprocessar e sincronizar os dados mais recentes.
* Backup e Portabilidade: Exporte todo o seu banco de dados em formato JSON para restaurá-lo em outros dispositivos ou exporte os dados tabulados em CSV para análise no Microsoft Excel ou ferramentas estatísticas. Na importação, o sistema compara automaticamente as versões e mantém sempre o registro mais recente.

* Relatório que Conta uma História: Os relatórios individuais e de grupo vêm em capítulos, com sumário — Visão geral, Autoavaliação, Produção, Impacto, Formação, Inovação e difusão, Equipe e rede e Detalhes.
* Autoavaliação por Quadriênio CAPES: Compare o quadriênio em curso com o anterior, indicador a indicador, contra suas metas, referências da sua área ou metas do programa (crie, importe e exporte em CSV ou JSON) e contra os pares do banco ou do grupo. Os indicadores incluem artigos com JCR maior ou igual ao valor escolhido e orientações concluídas de mestrado, de doutorado e de iniciação científica, cada uma na sua linha. A tabela fala por si, sem textos de avaliação; metas sugeridas e não editadas vêm com aviso.
* Fichas de Avaliação CAPES 2025–2028: Em um capítulo próprio, "Ficha da área CAPES", logo depois da visão geral, no currículo Lattes e no relatório. Escolha uma ou mais áreas de avaliação (a escolha vale para os dois). Como a CAPES avalia o programa, e não a pessoa, no currículo individual aparece só "Sua contribuição para a ficha": os critérios que a ficha aplica a cada docente (por exemplo, ao menos uma defesa por ano ou um artigo Q1/Q2 por ano), com o seu valor nos dois quadriênios e se atende, cada um com o trecho original da ficha e a indicação de onde o cálculo é aproximado. Na análise em grupo entram todos os indicadores calculáveis da ficha, com os docentes permanentes; quando a ficha não fixa um valor mínimo, a extensão não inventa um: você digita a sua meta e vê se atende. Indicadores qualitativos ficam de fora.
* Grupo como Programa de Pós-Graduação: Classifique cada membro como Permanente, Colaborador ou Visitante e obtenha os indicadores do programa por docente permanente no quadriênio.
* Exporte Tudo: Cada tabela, gráfico e seção sai em Excel, CSV, Markdown ou imagem; o relatório inteiro sai em Excel, HTML, PDF, Markdown (para usar com IA) ou num pacote de dados com um CSV por tabela, pronto para análise no Python, R ou Google Colab.

3. Análise de Autoria, Patentes, Orientações e Eventos:
* Seletor de Rank de Autoria Customizado: Defina a posição de autoria desejada (1º, 2º, etc.) para contagem e métricas de autoria na tabela do Lattes, no Gerenciador de Banco de Dados e nos relatórios de grupo, atualizando dinamicamente os cabeçalhos das tabelas (ex: 2º Autor, 3º Autor).
* Análise Avançada de Autoria: Identificação automatizada do papel do pesquisador como Primeiro Autor (1º), Autor em Rank Específico ou Último Autor (`Ult`) em cada publicação.
* Média Real de Coautores: Cálculo da média de coautores por artigo, com opção de desconsiderar Grandes Colaborações (artigos com "et al." ou consórcios multicêntricos) para evitar distorções estatísticas.
* Portfólio de Inovação e Patentes: Gestão e contagem estruturada de patentes classificadas por status (Depósito, Concessão, etc.).
* Painel de Orientações Detalhado: Resumo consolidado e gráfico de orientações concluídas e em andamento divididas por nível acadêmico (Pós-doutorado, Doutorado, Mestrado, Iniciação Científica, etc.).
* Participação em Eventos: Extração e compilação de dados sobre participação em eventos, ativada automaticamente caso o currículo seja aberto utilizando a opção "Carregar informações complementares".

4. Usabilidade e Apresentação:
* Divisão Cronológica Visual: Insere separadores anuais elegantes na lista de publicações do currículo Lattes para facilitar a leitura.
* Filtros Interativos Rápidos: Oculte seções inteiras ou filtre publicações por faixa de JCR, papel de autoria ou grandes colaborações com apenas um clique.
* Relatório Individual com Um Clique: Ícone dedicado no cabeçalho do currículo abre instantaneamente o relatório completo do CV em exibição, sem passar pelo banco de dados.
* Lista de Publicações Detalhada: Cada publicação exibe JCR, Qualis, SJR com quartil, impacto OpenAlex, DOAJ e a marca de discente/egresso coautor (as mesmas do currículo Lattes), além de DOI e número de citações (Web of Science/Scopus) lado a lado, com checkboxes para mostrar/ocultar cada informação conforme a necessidade. A lista pode ser ordenada por ano, JCR ou citações.
* Listas Prontas para Documentos: As listas de publicações e de orientações são copiadas em texto puro com um clique, com numeração opcional — contínua ou reiniciada a cada ano ou categoria.
* Períodos Padronizados: Todos os campos de período seguem a regra dos editais — N anos completos mais o ano corrente —, com a opção "Toda a carreira" e o intervalo exato indicado ao passar o mouse. As seções se atualizam sozinhas ao mudar o período.
* Versão de Impressão: Botão de impressão nos relatórios individuais e de grupo. As seções abertas são impressas por completo (listas e tabelas sem cortes de rolagem), com gráficos coloridos, linha-resumo dos limiares/filtros aplicados e cabeçalhos de tabela repetidos a cada página. A tabela do banco de CVs também tem impressão otimizada, com seletor de orientação (paisagem/retrato).
* Cabeçalho Compacto: Controles do currículo convertidos em ícones com estado ligado/desligado. As caixas de listas e tabelas do relatório podem ser redimensionadas na vertical.
* Análise com IA (opcional): Com a sua chave da API do Google Gemini, a Autoavaliação do relatório gera sugestões de melhoria e um planejamento até o fim do quadriênio para atingir os indicadores da ficha da sua área. Só vão os indicadores agregados (nenhum nome, título ou periódico), você vê o pacote antes de enviar, e a IA é instruída a usar apenas esses números e mostrar as contas.
* Lembrete de Atualização do Lattes: Escolha a cada quantos meses quer ser lembrado (3, 6, 12 ou 24). Ao abrir o seu currículo, a extensão guarda a data da última atualização; quando o prazo vence, um aviso aparece no painel, com atalho para a Plataforma Lattes e a opção de adiar 30 dias, e o ícone da extensão ganha um "!".
* Painel em Capítulos: O painel no currículo Lattes segue a ordem do relatório — Visão geral, Produção, Impacto, Formação, Inovação e difusão —, com cada gráfico ao lado da tabela que ele detalha.
* Seus Gráficos: Monte os seus próprios gráficos por ano — artigos, Qualis A, Q1 SJR ou OpenAlex, artigos com discentes, acesso aberto, soma e média do JCR, pontos Qualis, SJR e OpenAlex médios, citações, orientações concluídas, patentes e eventos —, divididos por faixa de JCR, estrato Qualis, quartil, posição de autoria ou nível de orientação, em barras ou linha, num intervalo de anos e, se quiser, acumulados. Ficam salvos e aparecem em todos os currículos e relatórios, e exportam como os demais.
* Cada Controle no seu Lugar: Os limiares de JCR (Alto e Médio), as faixas e posições de autoria exibidas, o rank do autor e o período customizado ficam no próprio bloco Publicações, junto das tabelas que eles definem. A engrenagem (⚙️) guarda só o que vale para a extensão inteira: quais métricas de periódico aparecem e a importação de planilhas, a consulta online opcional, as cores das faixas (com botão para voltar à paleta para daltônicos) e se os filtros são lembrados entre telas e sessões.
* Design Premium: Interface moderna, limpa e responsiva que se integra de maneira nativa e elegante ao layout da Plataforma Lattes.

Privacidade e Segurança Absoluta:
* Processamento 100% Local: A extensão e o banco de dados rodam inteiramente no seu navegador utilizando chrome.storage. Nenhum dado é enviado para servidores externos, garantindo total privacidade e conformidade com políticas de proteção de dados. As bases de Qualis, SJR e OpenAlex vêm dentro da própria extensão: a consulta é feita no seu computador. Só duas funções, que vêm desligadas e você liga se quiser, saem do navegador: o índice H em fontes abertas, que consulta OpenAlex e Crossref com os DOIs públicos dos artigos, e a análise com IA, que envia ao Google Gemini, com a sua própria chave e só quando você clica em gerar, apenas os indicadores agregados (nenhum nome, título ou periódico).

Como Usar:
1. Instale a extensão JCRLattes no seu navegador Google Chrome.
2. Acesse qualquer currículo na Plataforma Lattes (https://lattes.cnpq.br/).
3. A extensão processará as informações automaticamente, inserindo o painel de controle e métricas no topo da página.
4. Para salvar o currículo no seu banco de dados local ou configurar filtros, utilize o painel lateral de opções da extensão.

5. ⚠️ Atenção e Avisos Importantes:
* Extração de Dados: O JCRLattes depende da formatação original do currículo Lattes. Preenchimentos atípicos ou informações inseridas fora do padrão pelo autor podem gerar inconsistências na extração.
* Carregamento Dinâmico: Algumas informações do Lattes são carregadas de forma assíncrona. A extensão precisa aguardar essas atualizações em tempo real, sendo suscetível a oscilações e lentidões na conexão com os servidores do CNPq.
* Dados do ResearcherID: As requisições de citações e publicações para o ResearcherID podem falhar dependendo das restrições de acesso da base de dados. Preferencialmente, certifique-se de estar logado na Web of Science ou de utilizar uma rede com acesso institucional liberado (CAFe).
* Relatórios em Grupo: A geração de relatórios coletivos, especialmente a deduplicação de produções, pode exigir muito processamento. Caso seu navegador mostre uma notificação alertando lentidão ou inatividade na página, selecione "Aguardar" e tenha paciência até a conclusão.

--------------------------------------------------

Código Fonte & Comunidade:
O JCRLattes é um projeto de código aberto! Acesse o nosso repositório oficial no GitHub para baixar o leitor em Python do backup JSON (com um gerador de grafos de colaboração como exemplo de uso), reportar problemas, contribuir com código ou ler a documentação completa:
🔗 https://github.com/alepayala/jcrLattes

--------------------------------------------------
Eleve o nível de sua gestão acadêmica e análise de produção científica com o JCRLattes.
