// ipc/sales.ipc.js
// Handlers IPC du domaine "ventes". Très courts : ils appellent le service.

const sales = require('../services/sales');
const { handle, notify } = require('./helpers');
const log = require('electron-log/main');

function register() {
  handle('sales:create', async (sale) => {
    const created = await sales.create(sale);
    log.info('Vente enregistrée', { id: created.id, total: created.total });
    notify('Vente enregistrée', `Total : ${created.total.toFixed(2)} €`);
    return created;
  });
  handle('sales:list', () => sales.list());
  handle('sales:get', (id) => sales.getById(id));
}

module.exports = { register };
