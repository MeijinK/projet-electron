// services/export.js
// Export des données (produits / ventes) en CSV et PDF.
// CSV : généré à la main (séparateur ';' + BOM UTF-8, compatible Excel FR).
// PDF : rendu via printToPDF natif d'Electron (aucune dépendance externe).

const fs = require('fs');
const { dialog, BrowserWindow } = require('electron');
const products = require('./products');
const sales = require('./sales');

function assertType(type) {
  if (type !== 'products' && type !== 'sales') {
    throw new Error('Type d’export invalide.');
  }
}

// ----- CSV -------------------------------------------------------------------

function csvField(value) {
  const s = value == null ? '' : String(value);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(headers, rows) {
  const lines = [headers.join(';')];
  for (const row of rows) lines.push(row.map(csvField).join(';'));
  return '﻿' + lines.join('\r\n'); // BOM UTF-8 pour les accents sous Excel.
}

function buildCsv(type) {
  if (type === 'products') {
    const rows = products.list().map((p) => [p.id, p.barcode || '', p.name, p.price, p.stock, p.created_at, p.updated_at]);
    return toCsv(['id', 'code_barres', 'nom', 'prix', 'stock', 'cree_le', 'modifie_le'], rows);
  }
  const rows = sales.list().map((s) => [s.id, s.created_at, s.total, s.item_count]);
  return toCsv(['id', 'date', 'total', 'articles'], rows);
}

// ----- PDF -------------------------------------------------------------------

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
  );
}

function htmlDocument(title, headers, rows) {
  const thead = headers.map((label) => `<th>${escapeHtml(label)}</th>`).join('');
  const tbody = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
    body { font-family: Arial, sans-serif; font-size: 12px; color: #1f2937; padding: 24px; }
    h1 { font-size: 18px; margin: 0 0 12px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #d4d4d8; padding: 6px 8px; text-align: left; }
    th { background: #f4f4f5; }
    </style></head><body><h1>${escapeHtml(title)}</h1>
    <table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></body></html>`;
}

function buildHtml(type) {
  if (type === 'products') {
    const rows = products.list().map((p) => [p.barcode || '', p.name, p.price, p.stock]);
    return htmlDocument('Produits', ['Code-barres', 'Nom', 'Prix', 'Stock'], rows);
  }
  const rows = sales.list().map((s) => [s.id, s.created_at, s.total, s.item_count]);
  return htmlDocument('Ventes', ['N°', 'Date', 'Total', 'Articles'], rows);
}

async function renderPdf(html) {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    return await win.webContents.printToPDF({ printBackground: true });
  } finally {
    win.destroy();
  }
}

// ----- Dialogue & écriture ---------------------------------------------------

async function askSavePath(defaultName, ext) {
  const result = await dialog.showSaveDialog({
    defaultPath: defaultName,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
  });
  return result.canceled ? null : result.filePath;
}

async function toCsvFile(type) {
  assertType(type);
  const file = await askSavePath(type === 'products' ? 'produits.csv' : 'ventes.csv', 'csv');
  if (!file) return { canceled: true };
  fs.writeFileSync(file, buildCsv(type), 'utf8');
  return { canceled: false, path: file };
}

async function toPdfFile(type) {
  assertType(type);
  const file = await askSavePath(type === 'products' ? 'produits.pdf' : 'ventes.pdf', 'pdf');
  if (!file) return { canceled: true };
  fs.writeFileSync(file, await renderPdf(buildHtml(type)));
  return { canceled: false, path: file };
}

module.exports = { toCsvFile, toPdfFile, buildCsv, buildHtml };
