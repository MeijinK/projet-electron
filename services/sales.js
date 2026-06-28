// services/sales.js
// Logique métier et requêtes SQL des ventes.

const { getDb } = require('./db');

// Arrondi monétaire au centime.
const round = (n) => Math.round(n * 100) / 100;

// Valide les lignes du ticket et fusionne les doublons par produit.
function prepareItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Le ticket est vide.');
  }

  const merged = new Map();
  for (const item of items) {
    const productId = Number(item && item.product_id);
    const quantity = Number(item && item.quantity);
    if (!Number.isInteger(productId)) throw new Error('Produit invalide.');
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Quantité invalide.');
    merged.set(productId, (merged.get(productId) || 0) + quantity);
  }

  return [...merged.entries()].map(([productId, quantity]) => ({ productId, quantity }));
}

// Récupère une vente avec ses lignes (le nom du produit est joint pour l'affichage).
function getById(id) {
  const db = getDb();
  const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(id);
  if (!sale) return null;

  const items = db
    .prepare(
      `SELECT si.id, si.product_id, si.quantity, si.unit_price,
              p.name AS product_name
       FROM sale_items si
       LEFT JOIN products p ON p.id = si.product_id
       WHERE si.sale_id = ?
       ORDER BY si.id`
    )
    .all(id);

  return { ...sale, items };
}

// Liste les ventes du plus récent au plus ancien (avec le nombre d'articles).
function list() {
  return getDb()
    .prepare(
      `SELECT s.id, s.created_at, s.total,
              COALESCE(SUM(si.quantity), 0) AS item_count
       FROM sales s
       LEFT JOIN sale_items si ON si.sale_id = s.id
       GROUP BY s.id
       ORDER BY s.created_at DESC, s.id DESC`
    )
    .all();
}

// Crée une vente de façon atomique : insère la vente et ses lignes,
// fige le prix unitaire et décrémente le stock.
function create(sale) {
  const lines = prepareItems(sale && sale.items);
  const db = getDb();

  const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
  const insertSale = db.prepare('INSERT INTO sales (total) VALUES (?)');
  const insertItem = db.prepare(
    'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)'
  );
  const decrementStock = db.prepare(
    "UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?"
  );

  const transaction = db.transaction((items) => {
    let total = 0;
    const priced = items.map((line) => {
      const product = getProduct.get(line.productId);
      if (!product) throw new Error('Produit introuvable.');
      if (product.stock < line.quantity) {
        throw new Error(`Stock insuffisant pour « ${product.name} » (disponible : ${product.stock}).`);
      }
      total += product.price * line.quantity;
      return { ...line, unitPrice: product.price };
    });

    const saleId = insertSale.run(round(total)).lastInsertRowid;
    for (const line of priced) {
      insertItem.run(saleId, line.productId, line.quantity, line.unitPrice);
      decrementStock.run(line.quantity, line.productId);
    }
    return saleId;
  });

  const saleId = transaction(lines);
  return getById(saleId);
}

module.exports = { create, getById, list };
