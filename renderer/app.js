// renderer/app.js
// Interface : affichage, événements et manipulation du DOM uniquement.
// Aucun require(), aucun accès Node/SQLite — tout passe par window.cash.

// --------------------------------------------------------------------------
// Helpers DOM (création sûre d'éléments, sans innerHTML)
// --------------------------------------------------------------------------

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'onclick') node.addEventListener('click', value);
    else if (key === 'oninput') node.addEventListener('input', value);
    else if (key === 'onsubmit') node.addEventListener('submit', value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }

  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

const money = (n) => `${Number(n).toFixed(2)} €`;

// --------------------------------------------------------------------------
// Appels IPC : déballe la réponse normalisée { ok, data, error }
// --------------------------------------------------------------------------

async function call(promise) {
  const res = await promise;
  if (!res || !res.ok) {
    throw new Error(res && res.error ? res.error : 'Erreur inconnue.');
  }
  return res.data;
}

// --------------------------------------------------------------------------
// Toast (retour discret) et modale
// --------------------------------------------------------------------------

let toastTimer = null;
function toast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = isError ? 'toast error' : 'toast';
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2500);
}

function openModal(title, contentNode) {
  const overlay = h(
    'div',
    {
      class: 'modal-overlay',
      onclick: (e) => {
        if (e.target === overlay) closeModal();
      }
    },
    h('div', { class: 'modal' }, h('h2', {}, title), contentNode)
  );
  document.getElementById('modal-root').replaceChildren(overlay);
}

function closeModal() {
  document.getElementById('modal-root').replaceChildren();
}

// --------------------------------------------------------------------------
// Vue : Produits
// --------------------------------------------------------------------------

function renderProducts(view) {
  const search = h('input', {
    type: 'search',
    placeholder: 'Rechercher (nom ou code-barres)…',
    oninput: debounce((e) => loadProducts(e.target.value), 200)
  });

  const toolbar = h(
    'div',
    { class: 'toolbar' },
    search,
    h('button', { class: 'btn primary', onclick: () => openProductForm() }, 'Ajouter un produit')
  );

  const tableWrap = h('div', { id: 'products-table' });

  view.replaceChildren(h('section', { class: 'panel' }, h('h1', {}, 'Produits'), toolbar, tableWrap));
  loadProducts('');
}

async function loadProducts(term) {
  const wrap = document.getElementById('products-table');
  if (!wrap) return;
  try {
    const products = await call(window.cash.products.search(term));
    wrap.replaceChildren(products.length ? productsTable(products) : emptyState('Aucun produit.'));
  } catch (err) {
    wrap.replaceChildren(emptyState(err.message));
  }
}

function productsTable(products) {
  const head = h(
    'tr',
    {},
    h('th', {}, 'Nom'),
    h('th', { class: 'num' }, 'Prix'),
    h('th', { class: 'num' }, 'Stock'),
    h('th', {}, 'Code-barres'),
    h('th', {}, 'Actions')
  );

  const rows = products.map((p) =>
    h(
      'tr',
      {},
      h('td', {}, p.name),
      h('td', { class: 'num' }, money(p.price)),
      h('td', { class: 'num' }, String(p.stock)),
      h('td', {}, p.barcode || '—'),
      h(
        'td',
        { class: 'actions' },
        h('button', { class: 'btn small', onclick: () => openProductForm(p) }, 'Modifier'),
        h('button', { class: 'btn small danger', onclick: () => deleteProduct(p) }, 'Supprimer')
      )
    )
  );

  return h('table', {}, h('thead', {}, head), h('tbody', {}, ...rows));
}

function openProductForm(product) {
  const isEdit = Boolean(product);
  const data = product || { barcode: '', name: '', price: '', stock: '' };

  const fBarcode = h('input', { type: 'text', value: data.barcode || '', placeholder: 'optionnel' });
  const fName = h('input', { type: 'text', value: data.name || '', required: true });
  const fPrice = h('input', { type: 'number', value: data.price ?? '', step: '0.01', min: '0', required: true });
  const fStock = h('input', { type: 'number', value: data.stock ?? '', step: '1', min: '0', required: true });
  const hint = h('span', { class: 'hint' });
  const error = h('div', { class: 'form-error' });

  // OpenFoodFacts : à la saisie d'un code-barres, pré-remplit le nom s'il est vide.
  // Échec silencieux si hors ligne : la création manuelle reste possible.
  fBarcode.addEventListener(
    'input',
    debounce(async () => {
      const code = fBarcode.value.trim();
      hint.textContent = '';
      if (!code) return;
      hint.textContent = 'Recherche OpenFoodFacts…';
      const found = await call(window.cash.products.lookupBarcode(code)).catch(() => null);
      if (found && found.name) {
        hint.textContent = `Trouvé : ${found.name}`;
        if (!fName.value.trim()) fName.value = found.name;
      } else {
        hint.textContent = 'Produit non trouvé — saisie manuelle.';
      }
    }, 500)
  );

  async function onSubmit(e) {
    e.preventDefault();
    const payload = {
      barcode: fBarcode.value.trim() || null,
      name: fName.value.trim(),
      price: fPrice.value,
      stock: fStock.value
    };
    try {
      if (isEdit) await call(window.cash.products.update({ ...payload, id: product.id }));
      else await call(window.cash.products.create(payload));
      closeModal();
      toast(isEdit ? 'Produit modifié.' : 'Produit ajouté.');
      const term = document.querySelector('#view input[type="search"]')?.value || '';
      loadProducts(term);
    } catch (err) {
      error.textContent = err.message;
    }
  }

  const form = h(
    'form',
    { class: 'form', onsubmit: onSubmit },
    h('label', {}, 'Code-barres', fBarcode, hint),
    h('label', {}, 'Nom', fName),
    h(
      'div',
      { class: 'form-row' },
      h('label', {}, 'Prix (€)', fPrice),
      h('label', {}, 'Stock', fStock)
    ),
    error,
    h(
      'div',
      { class: 'form-actions' },
      h('button', { type: 'button', class: 'btn', onclick: closeModal }, 'Annuler'),
      h('button', { type: 'submit', class: 'btn primary' }, isEdit ? 'Enregistrer' : 'Ajouter')
    )
  );

  openModal(isEdit ? 'Modifier le produit' : 'Ajouter un produit', form);
  fName.focus();
}

async function deleteProduct(product) {
  if (!confirm(`Supprimer le produit « ${product.name} » ?`)) return;
  try {
    await call(window.cash.products.delete(product.id));
    toast('Produit supprimé.');
    const term = document.querySelector('#view input[type="search"]')?.value || '';
    loadProducts(term);
  } catch (err) {
    toast(err.message, true);
  }
}

// --------------------------------------------------------------------------
// Vue : Nouvelle vente
// --------------------------------------------------------------------------

let ticket = [];

function renderNewSale(view) {
  ticket = [];

  const search = h('input', {
    type: 'search',
    placeholder: 'Rechercher un produit à ajouter…',
    oninput: debounce((e) => showSaleResults(e.target.value), 200)
  });

  view.replaceChildren(
    h(
      'section',
      { class: 'panel' },
      h('h1', {}, 'Nouvelle vente'),
      h('div', { class: 'toolbar' }, search),
      h('div', { id: 'sale-results', class: 'results' }),
      h('div', { id: 'ticket' })
    )
  );
  renderTicket();
}

async function showSaleResults(term) {
  const box = document.getElementById('sale-results');
  if (!box) return;

  const value = (term || '').trim();
  if (!value) {
    box.replaceChildren();
    return;
  }

  try {
    const products = await call(window.cash.products.search(value));
    if (!products.length) {
      box.replaceChildren(emptyState('Aucun produit.'));
      return;
    }
    box.replaceChildren(
      ...products.slice(0, 8).map((p) =>
        h(
          'button',
          { class: 'result-item', type: 'button', disabled: p.stock <= 0, onclick: () => addToTicket(p) },
          h('span', {}, p.name),
          h('span', { class: 'muted' }, p.stock > 0 ? `${money(p.price)} · stock ${p.stock}` : 'rupture')
        )
      )
    );
  } catch (err) {
    box.replaceChildren(emptyState(err.message));
  }
}

function addToTicket(product) {
  const line = ticket.find((l) => l.product.id === product.id);
  const current = line ? line.quantity : 0;
  if (current + 1 > product.stock) {
    toast('Stock insuffisant.', true);
    return;
  }
  if (line) line.quantity += 1;
  else ticket.push({ product, quantity: 1 });
  renderTicket();
}

function setQuantity(line, value) {
  line.quantity = Math.max(1, Math.min(Number(value) || 1, line.product.stock));
  renderTicket();
}

function removeLine(line) {
  ticket = ticket.filter((l) => l !== line);
  renderTicket();
}

function renderTicket() {
  const wrap = document.getElementById('ticket');
  if (!wrap) return;

  if (!ticket.length) {
    wrap.replaceChildren(emptyState('Ticket vide. Recherchez un produit pour l’ajouter.'));
    return;
  }

  const rows = ticket.map((line) =>
    h(
      'tr',
      {},
      h('td', {}, line.product.name),
      h('td', { class: 'num' }, money(line.product.price)),
      h('td', {}, h('input', {
        type: 'number',
        class: 'qty',
        min: '1',
        max: String(line.product.stock),
        value: String(line.quantity),
        oninput: (e) => setQuantity(line, e.target.value)
      })),
      h('td', { class: 'num' }, money(line.product.price * line.quantity)),
      h('td', { class: 'actions' }, h('button', { class: 'btn small danger', onclick: () => removeLine(line) }, '×'))
    )
  );

  const total = ticket.reduce((sum, l) => sum + l.product.price * l.quantity, 0);

  const table = h(
    'table',
    {},
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', {}, 'Produit'),
        h('th', { class: 'num' }, 'Prix'),
        h('th', {}, 'Quantité'),
        h('th', { class: 'num' }, 'Sous-total'),
        h('th', {}, '')
      )
    ),
    h('tbody', {}, ...rows)
  );

  const footer = h(
    'div',
    { class: 'ticket-footer' },
    h('div', { class: 'total' }, `Total : ${money(total)}`),
    h('button', { class: 'btn primary', onclick: validateSale }, 'Valider la vente')
  );

  wrap.replaceChildren(table, footer);
}

async function validateSale() {
  if (!ticket.length) return;
  try {
    const sale = await call(
      window.cash.sales.create({
        items: ticket.map((l) => ({ product_id: l.product.id, quantity: l.quantity }))
      })
    );
    toast(`Vente enregistrée — ${money(sale.total)}.`);
    renderNewSale(document.getElementById('view'));
  } catch (err) {
    toast(err.message, true);
  }
}

// --------------------------------------------------------------------------
// Vue : Historique
// --------------------------------------------------------------------------

async function renderHistory(view) {
  view.replaceChildren(
    h('section', { class: 'panel' }, h('h1', {}, 'Historique'), h('div', { id: 'history' }, emptyState('Chargement…')))
  );

  const wrap = document.getElementById('history');
  try {
    const sales = await call(window.cash.sales.list());
    wrap.replaceChildren(sales.length ? historyTable(sales) : emptyState('Aucune vente.'));
  } catch (err) {
    wrap.replaceChildren(emptyState(err.message));
  }
}

function historyTable(sales) {
  const rows = sales.map((s) =>
    h(
      'tr',
      { class: 'clickable', onclick: () => openSaleDetail(s.id) },
      h('td', {}, formatDate(s.created_at)),
      h('td', {}, `${s.item_count} article${s.item_count > 1 ? 's' : ''}`),
      h('td', { class: 'num' }, money(s.total))
    )
  );

  return h(
    'table',
    {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Articles'), h('th', { class: 'num' }, 'Total'))),
    h('tbody', {}, ...rows)
  );
}

async function openSaleDetail(id) {
  try {
    const sale = await call(window.cash.sales.get(id));
    if (!sale) {
      toast('Vente introuvable.', true);
      return;
    }

    const rows = sale.items.map((it) =>
      h(
        'tr',
        {},
        h('td', {}, it.product_name || '(produit supprimé)'),
        h('td', { class: 'num' }, String(it.quantity)),
        h('td', { class: 'num' }, money(it.unit_price)),
        h('td', { class: 'num' }, money(it.unit_price * it.quantity))
      )
    );

    const table = h(
      'table',
      {},
      h(
        'thead',
        {},
        h('tr', {}, h('th', {}, 'Produit'), h('th', { class: 'num' }, 'Qté'), h('th', { class: 'num' }, 'P.U.'), h('th', { class: 'num' }, 'Sous-total'))
      ),
      h('tbody', {}, ...rows)
    );

    const footer = h(
      'div',
      { class: 'ticket-footer' },
      h('div', { class: 'total' }, `Total : ${money(sale.total)}`),
      h('button', { class: 'btn', onclick: closeModal }, 'Fermer')
    );

    openModal(`Vente du ${formatDate(sale.created_at)}`, h('div', {}, table, footer));
  } catch (err) {
    toast(err.message, true);
  }
}

// Convertit un horodatage SQLite (UTC) en date locale lisible.
function formatDate(value) {
  const d = new Date(String(value).replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

// --------------------------------------------------------------------------
// Vue : Export
// --------------------------------------------------------------------------

function renderExport(view) {
  const group = (title, type) =>
    h(
      'div',
      { class: 'export-group' },
      h('h2', {}, title),
      h(
        'div',
        { class: 'export-buttons' },
        h('button', { class: 'btn', onclick: () => doExport('csv', type) }, 'Exporter CSV'),
        h('button', { class: 'btn', onclick: () => doExport('pdf', type) }, 'Exporter PDF')
      )
    );

  view.replaceChildren(
    h('section', { class: 'panel' }, h('h1', {}, 'Export'), group('Produits', 'products'), group('Ventes', 'sales'))
  );
}

async function doExport(format, type) {
  try {
    const res =
      format === 'csv'
        ? await call(window.cash.export.csv(type))
        : await call(window.cash.export.pdf(type));
    if (res && res.canceled) return;
    toast('Export terminé.');
  } catch (err) {
    toast(err.message, true);
  }
}

// --------------------------------------------------------------------------
// Vues à venir (remplies aux étapes suivantes)
// --------------------------------------------------------------------------

function placeholder(label) {
  return (view) =>
    view.replaceChildren(
      h('section', { class: 'panel' }, h('h1', {}, label), emptyState('Bientôt disponible.'))
    );
}

async function renderAbout(view) {
  view.replaceChildren(
    h('section', { class: 'panel' }, h('h1', {}, 'À propos'), h('div', { id: 'about' }, emptyState('Chargement…')))
  );

  const wrap = document.getElementById('about');
  try {
    const info = await call(window.cash.system.about());
    wrap.replaceChildren(
      h('p', {}, 'Caisse — application de caisse enregistreuse simple et hors connexion.'),
      h('p', { class: 'muted' }, `Version : ${info.version}`),
      h('p', { class: 'muted' }, `Electron : ${info.electron}`),
      h('p', { class: 'muted' }, `Node : ${info.node}`),
      h('p', { class: 'muted' }, 'Données stockées localement (SQLite).')
    );
  } catch (err) {
    wrap.replaceChildren(emptyState(err.message));
  }
}

// --------------------------------------------------------------------------
// Petits utilitaires
// --------------------------------------------------------------------------

function emptyState(message) {
  return h('div', { class: 'empty' }, message);
}

function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// --------------------------------------------------------------------------
// Routeur d'onglets
// --------------------------------------------------------------------------

const VIEWS = {
  products: renderProducts,
  'new-sale': renderNewSale,
  history: renderHistory,
  export: renderExport,
  about: renderAbout
};

function setView(name) {
  const view = document.getElementById('view');
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === name);
  });
  (VIEWS[name] || VIEWS.products)(view);
}

document.getElementById('nav').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (btn) setView(btn.dataset.view);
});

// Navigation déclenchée par le menu natif.
window.cash.navigation.onNavigate((view) => setView(view));

setView('products');
