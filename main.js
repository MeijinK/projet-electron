// main.js
// Processus principal Electron : fenêtre, menu, cycle de vie, sécurité,
// persistance (electron-store), logs (electron-log) et chargement des IPC.

const path = require('path');
const { app, BrowserWindow, Menu, shell } = require('electron');
const Store = require('electron-store');
const log = require('electron-log/main');

const productsIpc = require('./ipc/products.ipc');
const salesIpc = require('./ipc/sales.ipc');
const systemIpc = require('./ipc/system.ipc');

log.initialize();

const WINDOW_DEFAULTS = {
  width: 1200,
  height: 700,
  minWidth: 1000,
  minHeight: 600
};

let store = null;
let mainWindow = null;

function createWindow() {
  const saved = store.get('windowBounds', {});

  mainWindow = new BrowserWindow({
    width: saved.width || WINDOW_DEFAULTS.width,
    height: saved.height || WINDOW_DEFAULTS.height,
    x: saved.x,
    y: saved.y,
    minWidth: WINDOW_DEFAULTS.minWidth,
    minHeight: WINDOW_DEFAULTS.minHeight,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('close', saveWindowBounds);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  blockExternalNavigation(mainWindow);
}

// Mémorise la taille et la position de la fenêtre.
function saveWindowBounds() {
  if (mainWindow && !mainWindow.isMinimized()) {
    store.set('windowBounds', mainWindow.getBounds());
  }
}

// Sécurité : aucune navigation hors application, liens externes dans le navigateur.
function blockExternalNavigation(window) {
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

// Demande au renderer d'afficher une vue (déclenché par le menu).
function navigate(view) {
  if (mainWindow) mainWindow.webContents.send('navigate', view);
}

function buildMenu() {
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: 'Fichier',
      submenu: [
        { label: 'Exporter…', click: () => navigate('export') },
        { type: 'separator' },
        { role: 'quit', label: 'Quitter' }
      ]
    },
    {
      label: 'Produits',
      submenu: [{ label: 'Liste des produits', click: () => navigate('products') }]
    },
    {
      label: 'Ventes',
      submenu: [
        { label: 'Nouvelle vente', click: () => navigate('new-sale') },
        { label: 'Historique', click: () => navigate('history') }
      ]
    },
    {
      label: 'Aide',
      submenu: [{ label: 'À propos', click: () => navigate('about') }]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpc() {
  productsIpc.register();
  salesIpc.register();
  systemIpc.register();
}

// Journalise toute erreur non interceptée sans faire planter l'application.
process.on('uncaughtException', (err) => log.error('uncaughtException :', err));

// Une seule instance de l'application.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    store = new Store();
    log.info('Démarrage de l’application', { version: app.getVersion() });

    registerIpc();
    buildMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
