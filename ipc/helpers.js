// ipc/helpers.js
// Outils partagés des handlers IPC : enregistrement sûr + notifications natives.
// Chaque handler renvoie { ok: true, data } ou { ok: false, error } ; il ne lève jamais.

const { ipcMain, Notification } = require('electron');
const log = require('electron-log/main');

function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, payload) => {
    try {
      const data = await fn(payload);
      return { ok: true, data };
    } catch (err) {
      log.error(`[IPC] ${channel} :`, err);
      return { ok: false, error: err.message };
    }
  });
}

function notify(title, body) {
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
  }
}

module.exports = { handle, notify };
