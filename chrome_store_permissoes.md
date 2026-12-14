# Lattes Metrics — formulário de envio da Chrome Web Store (uso interno)

> Campos de justificativa do Chrome Web Store Developer Console e checklist de envio.
> Nada daqui aparece na página pública da extensão: o texto público fica em
> `chrome_store_description.md`, que pode ser copiado inteiro para a loja.

--------------------------------------------------

### ✅ CHECKLIST ANTES DE GERAR O ZIP DA LOJA

* piccTools continua **desabilitado por padrão** e fora de todo texto público.
* Versão do `dist/manifest.json` incrementada em relação à publicada.
* `chrome_store_description.md` (e a versão no topo dele e no README) atualizados com o que muda para o usuário.
* `node --test` passa e `tools/build_release.sh` gera o zip (manifest na raiz, sem arquivos ocultos).
* Descrição do `manifest.json` com até 132 caracteres; nenhuma permissão sem uso no código.
* Política de privacidade publicada (`PRIVACY.md` no GitHub) e o link dela no campo "Privacy policy" do Developer Console.
* Capturas de tela 1280×800 ou 640×400 (pasta `store_screenshots/`) e ícone 128×128.

--------------------------------------------------

### 📝 JUSTIFICATIVA DAS PERMISSÕES DE HOST (CHROME WEB STORE SUBMISSION FORM)

**English (Recommended for Chrome Web Store Developer Console Form):**
> * `buscatextual.cnpq.br` — the Lattes CV pages themselves. The extension annotates the
>   impact factor of each article directly in the CV the user is already viewing.
> * `busca-cv-lattes.cnpq.br` — the new (2026) Lattes CV site. Same purpose; the CV data is
>   read from CNPq's public API that the page itself calls (busca-cv-lattes-api.cnpq.br,
>   which allows this origin), so no extra host permission is needed.
> * `researcherid.com` / `webofscience.com` — read the user's public citation and h-index
>   figures to complete the production report.
> * `efomento.cnpq.br` — CNPq's grant management system. For users who are already
>   authorized reviewers, the extension reads the judgment spreadsheet **they already have
>   access to** and organizes the proposals under their review into a local database.
> * `anexosform.cnpq.br` — the host that serves the proposal PDFs and their attachments,
>   linked from that same spreadsheet.
> * `plsql1.cnpq.br` — frozen (archived) Lattes CVs linked from the proposals.
>
> The extension only reads pages the signed-in user can already open by hand; it never
> creates sessions and stores everything locally. It sends nothing to third parties unless the
> user turns on one of the optional online features described below.

**Português (para conferência do desenvolvedor):**
> * `busca-cv-lattes.cnpq.br` — o novo site do currículo Lattes (2026). Mesmo propósito; os
>   dados vêm da API pública do CNPq que a própria página usa (busca-cv-lattes-api.cnpq.br,
>   que aceita essa origem), sem permissão de host extra.
> * `buscatextual.cnpq.br` — as próprias páginas de currículo Lattes, onde o fator de
>   impacto é anotado.
> * `researcherid.com` / `webofscience.com` — leitura das citações e do índice h públicos.
> * `efomento.cnpq.br` — sistema de fomento do CNPq. Para quem já é avaliador autorizado,
>   a extensão lê a planilha de julgamento **à qual essa pessoa já tem acesso** e organiza
>   localmente as propostas sob sua responsabilidade.
> * `anexosform.cnpq.br` — servidor dos PDFs das propostas e dos anexos.
> * `plsql1.cnpq.br` — currículos Lattes congelados vinculados às propostas.
>
> A extensão só lê páginas que o usuário autenticado já consegue abrir manualmente; não
> cria sessões e guarda tudo localmente. Só fala com terceiros se o usuário ligar um dos
> recursos online opcionais descritos abaixo.

--------------------------------------------------

### 📝 COMUNICAÇÃO COM SERVIÇOS EXTERNOS (SÓ QUANDO O USUÁRIO LIGA — PRÁTICAS DE PRIVACIDADE)

**English (for the Privacy practices / data usage form):**
> By default everything stays in the browser. Three optional features, both off by default and
> turned on by the user in the ⚙ settings, contact third-party services directly from the
> user's browser (no server of ours in between):
> * **Online lookup (OpenAlex / Crossref)** — sends the DOIs of the articles in the CV being
>   viewed (and its ORCID) to compute open citation counts and h-index.
> * **Works outside Lattes (DataCite / OpenAlex)** — sends only the ORCID of the CV being viewed
>   to list datasets, software, preprints and papers linked to it that are missing from the CV.
> * **AI analysis (Google Gemini)** — uses the user's own Gemini API key and sends **only
>   aggregated indicators** (counts, rates and averages per CAPES quadrennium, and the
>   indicators of the chosen CAPES evaluation form). No names, article titles, journals,
>   co-authors or the CV itself are sent. The request goes from the report page straight to
>   generativelanguage.googleapis.com; the key is stored locally and never leaves the
>   browser except in that request.
> One feature is **on by default** and can be turned off in the ⚙ settings: **SDG labels (OpenAlex)**
> sends only the DOIs of the articles in the CV being viewed (public data, no cookies) to
> api.openalex.org to show the UN Sustainable Development Goals of each article.
> No data is sold, shared or used for any purpose other than the feature the user turned on.

**Português (para conferência do desenvolvedor):**
> Por padrão tudo fica no navegador. Três recursos opcionais, desligados por padrão e ligados
> pelo próprio usuário no ⚙, falam direto do navegador com serviços de terceiros (sem servidor
> nosso no meio):
> * **Consulta online (OpenAlex / Crossref)** — envia os DOIs dos artigos do currículo aberto
>   (e o ORCID) para calcular citações e índice H em fontes abertas.
> * **Obras fora do Lattes (DataCite / OpenAlex)** — envia só o ORCID do currículo aberto para
>   listar dados, software, preprints e artigos ligados a ele que não estão no currículo.
> * **Análise com IA (Google Gemini)** — usa a chave de API do próprio usuário e envia **só
>   indicadores agregados** (contagens, taxas e médias por quadriênio CAPES e os indicadores da
>   ficha da área escolhida). Não vão nomes, títulos, periódicos, coautores nem o currículo.
>   A chave fica guardada localmente.
> Um recurso vem **ligado por padrão** e pode ser desligado no ⚙: **ODS dos artigos (OpenAlex)**,
> que envia só os DOIs dos artigos do currículo aberto (dados públicos, sem cookies) ao
> api.openalex.org para mostrar os ODS de cada artigo.
> Nenhum dado é vendido, compartilhado ou usado para outra finalidade.

--------------------------------------------------

### 📝 JUSTIFICATIVA DAS DEMAIS PERMISSÕES

> * `storage` / `unlimitedStorage` — o banco de dados de currículos e propostas fica no
>   navegador do usuário; `unlimitedStorage` é necessário porque cópias de currículos e
>   documentos ultrapassam a cota padrão.
> * `scripting` — ler, numa aba em segundo plano que é fechada em seguida, o índice H e as
>   citações públicas do perfil ResearcherID / Web of Science do pesquisador (só nesses dois
>   hosts, que estão em `host_permissions`).
> * (sem `tabs`) — abrir o banco e os relatórios em novas abas não precisa dessa permissão,
>   que mostraria ao usuário o aviso "ler o histórico de navegação". Ela foi retirada na 1.14.0.

**English:**
> * `storage` / `unlimitedStorage` — the CV and proposal database lives in the user's browser;
>   unlimited storage is needed because CV and document copies exceed the default quota.
> * `scripting` — reads, in a background tab that is closed right after, the public h-index and
>   citation figures of the researcher's ResearcherID / Web of Science profile (only on those
>   two hosts, listed in `host_permissions`).
> * `downloads` — see below.
> * Background service worker, release check — only for manually installed copies: it asks
>   GitHub's public releases API whether a newer version exists (no user data sent). It does nothing
>   when the extension was installed from the Chrome Web Store (the manifest then has an
>   `update_url`), so the store build never makes this request. No extra permission.

--------------------------------------------------

### 📝 JUSTIFICATIVA PARA A PERMISSÃO "downloads" (CHROME WEB STORE SUBMISSION FORM)

**English (Recommended for Chrome Web Store Developer Console Form):**
> The "downloads" permission is strictly required to allow users to export and save their academic data and reports to their local disk. Specifically:
> 1. Exporting local database backups as JSON files for data portability, backup, and restoration across devices.
> 2. Exporting consolidated scientific production tables and metrics as CSV files for offline statistical analysis in spreadsheet applications (e.g., Microsoft Excel).
> 3. Saving offline backup copies of academic document reports (in PDF and HTML formats) directly to the user's local Downloads folder for offline consultation when academic servers are unavailable.
> No automatic or background downloads occur without explicit user interaction (clicking export/download buttons).

**Português (Para conferência do desenvolvedor):**
> A permissão "downloads" é estritamente necessária para permitir que o usuário exporte e salve seus dados e relatórios acadêmicos no disco rígido. Especificamente:
> 1. Exportação de backups do banco de dados local em arquivos JSON para portabilidade e restauração em outros dispositivos.
> 2. Exportação de relatórios e métricas de produção científica em arquivos CSV para análise estatística em planilhas (como o Excel).
> 3. Salvamento de cópias de backup de documentos acadêmicos (PDF e HTML) na pasta Downloads local para consulta offline quando os servidores estiverem indisponíveis.
> Nenhum download é realizado em segundo plano sem a ação direta e explícita do usuário (clique nos botões de exportação/salvamento).

