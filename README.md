# Lattes Metrics (antigo JCRLattes)

**Versão 1.10.0**

O **Lattes Metrics** é a central definitiva de inteligência bibliométrica para pesquisadores, acadêmicos, coordenadores de pós-graduação e avaliadores que buscam eficiência na análise da Plataforma Lattes e Plataforma Carlos Chagas. 

Esta extensão automatiza a extração, anotação e visualização de métricas de impacto (JCR, Qualis CAPES 2021–2024, SJR com quartil, impacto OpenAlex, DOAJ) e indicadores de autoria diretamente no currículo Lattes (CNPq), transformando dados brutos em inteligência acadêmica instantânea, 100% privada e com design premium.

O repositório inclui:
1. **Extensão para Google Chrome (`/dist`)**: Adiciona funcionalidades bibliométricas completas ao currículo Lattes e ao efomento/Carlos Chagas.
2. **Gerador da base de periódicos (`tools/build_journal_db.py`)**: baixa as fontes abertas e gera `dist/data/periodicos.js` (ver [Fontes das métricas](#-fontes-das-métricas-de-periódicos)).
3. **Leitor do backup JSON (`tools/parse_jcr_backup.py`)**: Módulo Python que lê o backup JSON exportado pela extensão e entrega os currículos prontos para qualquer análise offline (com sumário de Qualis e Quartis e gerador de grafo de colaboração em rede).

---

## 🚀 Principais Funcionalidades (Extensão)

### 1. Métricas de Impacto, Qualis e Anotação Unificada em Tempo Real
* **Lattes antigo e Lattes novo**: funciona no currículo clássico (`buscatextual.cnpq.br`) e no novo Lattes de 2026 (`busca-cv-lattes.cnpq.br/curriculo/<id>`). No novo, os dados vêm da API pública que a própria página usa: todos os artigos entram no painel (mesmo os que a página ainda não desenhou), a ordem de autoria e os discentes saem pelo ID Lattes de cada coautor, e as marcações aparecem nos artigos à medida que a página os mostra. Trocar de currículo dentro do site novo refaz o painel.
* **Artigos por Faixa**: a divisão "JCR Alto / Médio / Baixo / Sem JCR" vale também para os estratos Qualis (A1…C), os quartis SJR e os quartis OpenAlex — uma tabela por período (total, 10 anos, 5 anos e o período customizado) com quantidade, % e barra de distribuição, no currículo e nos relatórios.
* **Cards de Resumo**: No currículo e nos relatórios, % de artigos Qualis A (A1–A4), pontuação Qualis de referência, % no Q1 do SJR e do OpenAlex, % em periódicos de acesso aberto (DOAJ), média do JCR e citações/índice H WoS e Scopus.
* **Anotação por Artigo**: Badges acessíveis (paleta para daltônicos) com JCR (do Lattes), Qualis 2021–2024, SJR com quartil, impacto OpenAlex com quartil, DOAJ, CiteScore (se importado) e contagem/papel de autores. Passe o mouse para ver fonte, ano, percentil e área.
* **Histogramas de Qualis, Quartis SJR e Quartis OpenAlex**: distribuição dos artigos por estrato e por quartil.
* **Índice H em Fontes Abertas (opcional)**: além do índice H WoS e Scopus declarado no Lattes, do calculado pelas citações de cada artigo e do perfil ResearcherID/WoS, a extensão pode calcular o H pelas citações dos DOIs do currículo no OpenAlex e no Crossref, e ler o H, o i10 e as citações do perfil OpenAlex do ORCID. Desligado por padrão; o resultado fica guardado por 30 dias.
* **Indicadores por Quadriênio CAPES**: tabela com o quadriênio em curso e os anteriores (2025–2028, 2021–2024, 2017–2020), fechados como a CAPES conta: artigos, Qualis A, pontuação Qualis por artigo, Q1 SJR e OpenAlex, artigos com discentes, média do JCR, doutorados e mestrados concluídos (orientador principal) e patentes.
* **Produção com Discentes e Egressos**: cada artigo com orientando do pesquisador entre os coautores ganha o badge 🎓 (discente até a conclusão do curso; egresso até 5 anos depois), e o card "Com discentes" dá a % de artigos assim, por nível (doutorado, mestrado, graduação, pós-doutorado). A identificação compara o nome da citação ("LIMA, P. R.") com o nome completo do orientando — sobrenome e iniciais — e, na dúvida, não marca. Requer os nomes dos autores, isto é, dados vindos do currículo Lattes (a página de produções do efomento só traz a quantidade de autores).
* **Exibição por Métrica e Importação de Planilhas**: Na engrenagem (⚙️), escolha quais métricas aparecem e importe planilhas CSV (SCImago, Scopus, JCR, Qualis) cujos valores prevalecem sobre a base embutida.
* **Histograma de Distribuição JCR e Produção por Ano**: Gráficos dinâmicos revelando a evolução temporal do impacto.
* **Distribuição por Rank de Autoria**: Histograma por posição de autoria (`1º`, `2º`, ...), com colunas especiais para Último Autor (`Ult`) e Grandes Colaborações (`GC`).
* **Orientações por Ano**: Histograma de orientações concluídas de pós-graduação por ano (Pós-doutorado, Doutorado, Mestrado, IC e outras).
* **Tabelas Estatísticas Dinâmicas**: Tabelas com Somatórios e Médias automáticas para períodos customizados.
* **Citação e Índice H**: Consolidação automática do Índice H e número de citações para Web of Science e Scopus.

### 2. Gerenciamento e Banco de Dados Local
* **Faixas na Lista do Banco**: colunas com barras coloridas por CV (faixas de JCR, estratos Qualis, quartis SJR e OpenAlex), com o número em destaque (JCR médio ou alto, Qualis A, Q1) que também ordena a tabela e vai para o CSV.
* **Banco de Dados de Currículos**: Salve múltiplos currículos Lattes localmente no seu navegador para consultas futuras e análises comparativas.
* **Consolidação Instantânea de Grupos**: Atribua IDs customizados (ex: siglas de laboratórios) aos currículos para compilar métricas integradas em tempo real. Quem participou do grupo só por um tempo pode ter o período (início e fim) registrado ao receber o ID, e o relatório do grupo conta apenas a produção desse intervalo; o padrão é toda a carreira, aceito com um Enter. 
* **Deduplicação Inteligente**: O relatório de grupo remove de forma automática artigos, patentes e orientações em coautoria repetidos entre os membros, gerando métricas reais da produção coletiva.
* **Tabela de Membros do Grupo**: Indicadores de cada membro num período escolhido (artigos por faixa de JCR, soma e média do JCR, orientações de doutorado e mestrado, patentes), com índice H e citações WoS da carreira toda. Ordenável por qualquer coluna e exportável para Excel (.xlsx).
* **Backup e Portabilidade**: Exporte todo o seu banco de dados em formato JSON ou exporte os dados tabulados em CSV para análise.

### 3. Análise Acadêmica Avançada
* **Seletor de Rank de Autoria Customizável**: Defina a posição de autoria a ser analisada (1º, 2º, etc.) com atualização dinâmica de cabeçalhos e contagens em todo o sistema.
* **Papel de Autoria**: Identificação automatizada como Autor no Rank Selecionado ou Último Autor (`Ult`) em cada publicação.
* **Média Real de Coautores**: Cálculo da média de coautores por artigo, com opção de desconsiderar Grandes Colaborações (consórcios).
* **Portfólio de Inovação e Patentes**: Gestão de patentes classificadas por status (Depósito, Concessão).
* **Painel de Orientações**: Resumo consolidado e gráficos de orientações (Pós-doutorado, Doutorado, Mestrado, Iniciação Científica, etc.).

---

## 🛠️ Como Instalar e Usar a Extensão

1. Baixe ou clone este repositório.
2. Abra o Google Chrome e acesse `chrome://extensions/`.
3. Ative o **Modo do desenvolvedor** no canto superior direito.
4. Clique em **Carregar sem compactação** (Load unpacked) e selecione a pasta `dist` deste projeto.
5. Acesse qualquer currículo na [Plataforma Lattes](https://lattes.cnpq.br/) e a extensão injetará as métricas automaticamente.

---

## 🐍 Leitor do Backup JSON (`tools/parse_jcr_backup.py`)

O objetivo do `parse_jcr_backup.py` é ser a porta de entrada para os dados da extensão em Python: ele lê o backup JSON exportado pelo painel e devolve os currículos já organizados, para que você monte as suas próprias análises. O grafo de colaboração descrito mais abaixo é um exemplo do que dá para fazer com ele.

A leitura segue as mesmas regras da extensão:
* Aceita os três tipos de exportação: o banco geral, o backup de um grupo (ID customizado) e o backup de propostas. Só os currículos viram pesquisadores; propostas e registros de configuração ficam separados.
* Identifica o pesquisador pelo ID Lattes (não pelo nome, para não juntar homônimos) e junta registros repetidos do mesmo ID, mantendo o currículo completo mais recente.
* Marca os "esqueletos" (registros só com nome, sem o currículo).
* Identifica cada artigo pelo DOI ou, sem ele, pelo título e ano — a mesma chave da Matriz de Coautoria.

### Requisitos
A leitura não precisa de nenhuma biblioteca externa. Só o exemplo do grafo precisa de:
```bash
pip install networkx matplotlib
```

### Usando o leitor nas suas análises
Exporte o backup JSON pelo painel da extensão (o arquivo baixado será algo como `jcr_lattes_database_backup.json`) e, de dentro da pasta `tools/`:
```python
from parse_jcr_backup import load_backup, find_researcher, get_pub_id

dados = load_backup('jcr_lattes_database_backup.json')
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
python parse_jcr_backup.py jcr_lattes_database_backup.json --graph
```

Isso irá:
1. Ler todos os currículos do backup e informar propostas, esqueletos e duplicatas encontrados.
2. Imprimir um sumário de cada currículo no terminal.
3. Identificar os artigos publicados em comum.
4. Gerar um **Grafo de Rede de Colaboração (network_graph.png)** visualizando as pontes e a densidade das publicações em conjunto.

### Opções do Grafo
Você pode customizar a geração através do arquivo `tools/config.json` ou passando parâmetros via linha de comando:
* `--target-custom-id "SIGLA"`: Filtra e gera o grafo *apenas* para os currículos que possuam este ID customizado.
* `--ignore-isolated`: Oculta pesquisadores sem conexões (publicações em comum) da imagem.
* `--target-researcher "Nome"`: Gera um Ego-Graph (raio 1) focado apenas neste pesquisador específico e seus colaboradores diretos. Aceita também o ID Lattes; se o nome corresponder a mais de uma pessoa, o script lista os candidatos.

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

## 🔒 Privacidade e Segurança Absoluta
**Processamento 100% Local**: A extensão e o banco de dados rodam inteiramente no seu navegador utilizando `chrome.storage`. Nenhum dado é enviado para servidores externos. As bases de métricas de periódicos são embutidas na extensão e consultadas localmente. A única exceção é opcional e vem desligada: o **índice H em fontes abertas** (⚙ → "Consultar OpenAlex e Crossref") envia a esses serviços os DOIs dos artigos do currículo e o ORCID, que são dados públicos, para contar as citações. Nenhum dado seu (nome, e-mail) é enviado.
