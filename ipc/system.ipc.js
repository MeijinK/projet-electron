// ipc/system.ipc.js
// Handlers IPC système : export des données et informations sur l'application.

const { app } = require('electron');
const exporter = require('../services/export');
const { handle, notify } = require('./helpers');
const log = require('electron-log/main');

function register() {
  handle('export:csv', (type) => runExport('CSV', exporter.toCsvFile(type)));
  handle('export:pdf', (type) => runExport('PDF', exporter.toPdfFile(type)));

  handle('system:about', () => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node
  }));
}

async function runExport(label, promise) {
  const res = await promise;
  if (!res.canceled) {
    log.info(`Export ${label} terminé`, res.path);
    notify('Export terminé', res.path);
  }
  return res;
}

module.exports = { register };
