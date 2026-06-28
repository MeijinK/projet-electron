// services/products.js
// Logique métier et requêtes SQL des produits.

const { getDb } = require('./db');

// Valide et normalise les données d'un produit avant écriture.
function validate(product) {
  if (!product) throw new Error('Produit manquant.');

  const name = String(product.name || '').trim();
  if (!name) throw new Error('Le nom est obligatoire.');

  const price = Number(product.price);
  if (!Number.isFinite(price) || price < 0) throw new Error('Le prix est invalide.');

  const stock = Number(product.stock);
  if (!Number.isInteger(stock) || stock < 0) throw new Error('Le stock est invalide.');

  const barcode = product.barcode ? String(product.barcode).trim() : null;

  return { barcode: barcode || null, name, price, stock };
}

// Traduit l'erreur d'unicité du code-barres en message lisible.
function asFriendlyError(err) {
  if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return new Error('Ce code-barres est déjà utilisé par un autre produit.');
  }
  return err;
}

function getById(id) {
  return getDb().prepare('SELECT * FROM products WHERE id = ?').get(id);
}

function list() {
  return getDb().prepare('SELECT * FROM products ORDER BY name COLLATE NOCASE').all();
}

function search(term) {
  const value = String(term || '').trim();
  if (!value) return list();

  const like = `%${value}%`;
  return getDb()
    .prepare(
      `SELECT * FROM products
       WHERE name LIKE ? OR barcode LIKE ?
       ORDER BY name COLLATE NOCASE`
    )
    .all(like, like);
}

function create(product) {
  const data = validate(product);
  try {
    const info = getDb()
      .prepare('INSERT INTO products (barcode, name, price, stock) VALUES (@barcode, @name, @price, @stock)')
      .run(data);
    return getById(info.lastInsertRowid);
  } catch (err) {
    throw asFriendlyError(err);
  }
}

function update(product) {
  if (!product || !Number.isInteger(product.id)) throw new Error('Produit introuvable.');
  const data = validate(product);
  try {
    getDb()
      .prepare(
        `UPDATE products
         SET barcode = @barcode, name = @name, price = @price, stock = @stock,
             updated_at = datetime('now')
         WHERE id = @id`
      )
      .run({ ...data, id: product.id });
    return getById(product.id);
  } catch (err) {
    throw asFriendlyError(err);
  }
}

function remove(id) {
  getDb().prepare('DELETE FROM products WHERE id = ?').run(id);
  return { id };
}

module.exports = { list, search, getById, create, update, remove };
