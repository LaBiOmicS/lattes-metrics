# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versões seguem o `dist/manifest.json`.

## [1.14.1] — 2026-12-02

Versão alfa.

### Novo
- Página do projeto no GitHub Pages (https://labiomics.github.io/lattes-metrics/), com a interface real da extensão em dados fictícios (`tools/vitrine_pagina.js` → `docs/vitrine.js`), a instalação pelo release passo a passo e o Lattinho.
- `CITATION.cff` e seção "Como citar"; autoria do LaBiOmicS (UMC), com crédito ao JCRLattes original.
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
