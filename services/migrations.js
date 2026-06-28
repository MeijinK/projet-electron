// services/migrations.js
// Système simple de migrations basé sur le PRAGMA user_version de SQLite.
// Chaque migration porte un numéro de version croissant et une fonction up(db).

const MIGRATIONS = [
  {
    version: 1,
    up: (db) => {
      db.exec(`
        CREATE TABLE products (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          barcode    TEXT UNIQUE,
          name       TEXT NOT NULL,
          price      REAL NOT NULL,
          stock      INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE sales (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          total      REAL NOT NULL
        );

        CREATE TABLE sale_items (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          sale_id    INTEGER NOT NULL,
          product_id INTEGER,
          quantity   INTEGER NOT NULL,
          unit_price REAL NOT NULL,
          FOREIGN KEY (sale_id)    REFERENCES sales(id)    ON DELETE CASCADE,
          FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
        );

        CREATE INDEX idx_products_name    ON products(name);
        CREATE INDEX idx_sale_items_sale  ON sale_items(sale_id);
      `);
    }
  }
];

// Applique toutes les migrations dont la version dépasse celle de la base.
function run(db) {
  const current = db.pragma('user_version', { simple: true });
  const pending = MIGRATIONS.filter((m) => m.version > current);

  const apply = db.transaction(() => {
    for (const migration of pending) {
      migration.up(db);
      db.pragma(`user_version = ${migration.version}`);
    }
  });

  apply();
  return pending.length;
}

module.exports = { run };
