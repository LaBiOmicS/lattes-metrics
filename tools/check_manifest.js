#!/usr/bin/env node
// Confere o dist/manifest.json contra as regras da Chrome Web Store que mais
// reprovam envios. Usado pelo CI e por tools/build_release.sh.
'use strict';
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..', 'dist');
const m = JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8'));
const erros = [];
if (m.manifest_version !== 3) erros.push('manifest_version deve ser 3');
if (!/^\d+(\.\d+){0,3}$/.test(m.version || '')) erros.push('version inválida: ' + m.version);
if (!m.description || m.description.length > 132) erros.push(`description com ${(m.description || '').length} caracteres (máx. 132)`);
if (!m.icons || !m.icons['128']) erros.push('falta o ícone 128');
const existe = f => fs.existsSync(path.join(raiz, f));
Object.values(m.icons || {}).forEach(f => existe(f) || erros.push('ícone inexistente: ' + f));
(m.content_scripts || []).forEach(c => (c.js || []).forEach(f => existe(f) || erros.push('content script inexistente: ' + f)));
if (m.background && m.background.service_worker && !existe(m.background.service_worker)) erros.push('service worker inexistente');
(m.web_accessible_resources || []).forEach(w => (w.resources || []).forEach(r => {
  if (/\*\.js$/.test(r)) erros.push('web_accessible_resources expõe scripts em massa: ' + r);
}));
const usa = (api) => fs.readdirSync(path.join(raiz, 'scripts')).some(f => fs.readFileSync(path.join(raiz, 'scripts', f), 'utf8').includes(api));
const precisa = { scripting: 'chrome.scripting', downloads: 'chrome.downloads', storage: 'chrome.storage' };
(m.permissions || []).forEach(p => { if (precisa[p] && !usa(precisa[p])) erros.push(`permissão sem uso: ${p}`); });
if ((m.permissions || []).includes('tabs')) erros.push('permissão "tabs" não é necessária para abrir abas (mostra aviso de histórico)');
if (erros.length) { console.error('manifest.json:\n  - ' + erros.join('\n  - ')); process.exit(1); }
console.log(`manifest.json ok (v${m.version}, ${m.description.length}/132 na descrição)`);
