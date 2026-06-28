// services/db.js
// Connexion SQLite partagée (singleton) via better-sqlite3.
// La base est créée automatiquement au premier accès et migrée si nécessaire.

const path = require('path');
const Database = require('better-sqlite3');
const { app } = require('electron');
const migrations = require('./migrations');

let db = null;

function getDb() {
  if (db) return db;

  const file = path.join(app.getPath('userData'), 'cash-register.sqlite');
  db = new Database(file);

  // Robustesse et intégrité référentielle.
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  migrations.run(db);
  return db;
}

function close() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = { getDb, close };
