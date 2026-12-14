# Política de Privacidade — Lattes Metrics

*Última atualização: dezembro de 2026 (versão 1.15.0)*

## Resumo

O Lattes Metrics funciona **inteiramente no seu navegador**. Não há servidor do projeto:
nenhum dado é coletado, vendido ou compartilhado pelos desenvolvedores.

## Que dados a extensão lê

* As páginas de currículo Lattes (buscatextual.cnpq.br e busca-cv-lattes.cnpq.br) que **você abre**,
  para anotar as métricas dos periódicos e montar os relatórios.
* Os perfis públicos ResearcherID / Web of Science ligados ao currículo, para o índice H e as citações.
* A API pública do currículo Lattes (busca-cv-lattes-api.cnpq.br, do próprio CNPq): o novo Lattes
  é lido por ela, e o botão 🧾 (painel e banco) baixa por ela o currículo completo em XML/JSON.
  Só vai o ID Lattes, que é público; os arquivos ficam no seu computador.
* Para avaliadores do CNPq já autorizados: as páginas do sistema de fomento (efomento.cnpq.br,
  anexosform.cnpq.br, plsql1.cnpq.br) que **você já tem acesso**.

## Onde os dados ficam

Tudo é guardado em `chrome.storage.local`, no seu computador (chaves `lm_*` e
`lattes_metrics_settings`): o banco de currículos, os programas que você cadastrar (membros,
categorias, vínculos e metas), as configurações, as metas da autoavaliação e, se você usar a análise com IA, a sua chave de API.
Você pode exportar (JSON) ou apagar esses dados a qualquer momento pela página do banco ou
removendo a extensão.

## Comunicação com terceiros (só quando você liga)

Três recursos opcionais, **desligados por padrão**, falam direto do seu navegador com serviços externos:

| Recurso (⚙ Configurações) | Serviço | O que é enviado |
|---|---|---|
| Índice H em fontes abertas | OpenAlex e Crossref | DOIs dos artigos e o ORCID do currículo aberto (dados públicos) |
| Obras fora do Lattes | DataCite e OpenAlex | Só o ORCID do currículo aberto (dado público) |
| Análise com IA | Google Gemini (com a **sua** chave de API) | Só indicadores agregados (contagens, taxas e médias por quadriênio CAPES e os indicadores da ficha da área). **Nenhum** nome, título, periódico, coautor ou o currículo. Você vê o pacote antes de enviar. |

Esses serviços têm as próprias políticas de privacidade.

### ODS dos artigos (ligado por padrão)

Para mostrar os Objetivos de Desenvolvimento Sustentável (ODS) de cada artigo, a extensão envia ao
OpenAlex (`api.openalex.org`) **só os DOIs** dos artigos do currículo aberto, que são públicos.
Nenhum nome, e-mail ou outro dado vai junto (sem cookies). O resultado fica guardado no navegador
por 30 dias. Para desligar: ⚙ Configurações → "ODS dos artigos (OpenAlex)".

### Aviso de versão nova (só na instalação manual)

Instalada pelo arquivo `.zip` (e não pela Chrome Web Store), a extensão não recebe as
atualizações do Chrome. Por isso, no máximo uma vez por dia, ela consulta
`api.github.com/repos/LaBiOmicS/lattes-metrics/releases/latest` para saber qual é a última versão
publicada. A consulta **não leva nenhum dado** seu nem de currículos (sem cookies); o GitHub vê
apenas o endereço IP, como em qualquer acesso. O resultado (número da versão e data da consulta)
fica em `chrome.storage.local` (`lm_atualizacao`). Vem ligado e é desligado no popup, em "Avisar
quando houver versão nova". Instalada pela Chrome Web Store, a extensão não faz essa consulta.

Fora isso, sem os recursos acima ligados, a extensão não envia nada para fora do navegador.

## Permissões

* `storage` / `unlimitedStorage`: guardar o banco local.
* `downloads`: quando **você** clica em salvar, gravar a cópia em HTML do currículo e o currículo completo em XML e JSON (Downloads/lattesData/) e os PDFs e anexos das propostas, numa pasta por proposta, e abrir essa pasta no gerenciador de arquivos.
* `scripting`: quando o currículo aberto tem o link do perfil ResearcherID/Web of Science, abrir esse perfil numa aba inativa em segundo plano, ler o índice H e as citações públicas e fechar a aba em seguida.
* Acesso aos sites listados acima, e a nenhum outro.

## Contato

Dúvidas e pedidos: abra uma *issue* em https://github.com/LaBiOmicS/lattes-metrics/issues

---

# Privacy Policy (English)

Lattes Metrics runs **entirely in your browser**. There is no project server: the developers
collect, sell or share no data. It reads only the Lattes CV pages you open (and, for authorized
CNPq reviewers, the CNPq pages you already have access to), stores everything in
`chrome.storage.local`, and talks to third parties only through three **opt-in** features:
open citation lookup (OpenAlex/Crossref: DOIs and ORCID, which are public), works outside
Lattes (DataCite/OpenAlex: the ORCID only) and AI analysis
(Google Gemini with **your own** API key: aggregated indicators only — no names, titles,
journals, co-authors or the CV itself). Manually installed copies (not the Chrome Web Store one)
also ask GitHub's public API for the latest release at most once a day, sending no user or CV data;
this can be turned off in the popup. The SDG labels of each article are **on by default**: the
articles' DOIs only (public data) go to the OpenAlex API; this can be turned off in the ⚙ settings. Contact: https://github.com/LaBiOmicS/lattes-metrics/issues
