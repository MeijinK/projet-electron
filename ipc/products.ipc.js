// ipc/products.ipc.js
// Handlers IPC du domaine "produits". Très courts : ils appellent le service
// et renvoient une réponse normalisée { ok, data } ou { ok: false, error }.

const products = require('../services/products');
const openfoodfacts = require('../services/openfoodfacts');
const { handle } = require('./helpers');

function register() {
  handle('products:list', () => products.list());
  handle('products:search', (term) => products.search(term));
  handle('products:create', (product) => products.create(product));
  handle('products:update', (product) => products.update(product));
  handle('products:delete', (id) => products.remove(id));
  handle('products:lookupBarcode', (barcode) => openfoodfacts.lookup(barcode));
}

module.exports = { register };
