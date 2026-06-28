// services/openfoodfacts.js
// Recherche d'un produit par code-barres via l'API publique OpenFoodFacts.
// Strictement optionnel : toute erreur (hors ligne, timeout, inconnu) renvoie null.
// Aucune fonctionnalité de l'application ne dépend de ce service.

const API_URL = 'https://world.openfoodfacts.org/api/v2/product/';
const TIMEOUT_MS = 4000;

async function lookup(barcode) {
  const code = String(barcode || '').trim();
  if (!code) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const url = `${API_URL}${encodeURIComponent(code)}.json?fields=product_name`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CashRegister/1.0 (application de caisse hors ligne)' }
    });
    if (!res.ok) return null;

    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;

    const name = String(data.product.product_name || '').trim();
    if (!name) return null;

    return { barcode: code, name };
  } catch {
    // Hors ligne / timeout / réponse invalide : on ignore silencieusement.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { lookup };
