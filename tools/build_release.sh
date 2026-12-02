#!/usr/bin/env bash
# Gera o pacote da Chrome Web Store: confere sintaxe, testes e manifesto e
# compacta o conteúdo de dist/ (manifest na raiz) em release/lattes-metrics-<versão>.zip.
set -euo pipefail
cd "$(dirname "$0")/.."
for f in dist/scripts/*.js dist/data/*.js tools/*.js; do node -c "$f" >/dev/null; done
node --test >/dev/null
node tools/check_manifest.js
versao=$(node -p "require('./dist/manifest.json').version")
mkdir -p release
zip_out="release/lattes-metrics-${versao}.zip"
rm -f release/*.zip
(cd dist && zip -qrX "../$zip_out" . -x '.*' -x '*/.*')
# Cópia sem versão no nome: o link fixo .../releases/latest/download/lattes-metrics.zip
# (usado na página do GitHub Pages) sempre aponta para a versão mais recente.
cp "$zip_out" release/lattes-metrics.zip
echo "Pacote: $zip_out ($(du -h "$zip_out" | cut -f1)) + release/lattes-metrics.zip"
