// preload.js
// Pont sécurisé entre le renderer et le processus principal.
// Expose UNIQUEMENT window.cash ; aucun accès direct à Node ni à ipcRenderer.

const { contextBridge, ipcRenderer } = require('electron');

// Petit raccourci : tout passe par ipcRenderer.invoke (asynchrone, sûr).
const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

const api = {
  products: {
    list: () => invoke('products:list'),
    search: (term) => invoke('products:search', term),
    create: (product) => invoke('products:create', product),
    update: (product) => invoke('products:update', product),
    delete: (id) => invoke('products:delete', id),
    lookupBarcode: (barcode) => invoke('products:lookupBarcode', barcode)
  },
  sales: {
    create: (sale) => invoke('sales:create', sale),
    list: () => invoke('sales:list'),
    get: (id) => invoke('sales:get', id)
  },
  export: {
    csv: (type) => invoke('export:csv', type),
    pdf: (type) => invoke('export:pdf', type)
  },
  system: {
    about: () => invoke('system:about')
  },
  navigation: {
    // Permet au menu natif de demander l'affichage d'une vue.
    onNavigate: (callback) => ipcRenderer.on('navigate', (_event, view) => callback(view))
  }
};

contextBridge.exposeInMainWorld('cash', api);
