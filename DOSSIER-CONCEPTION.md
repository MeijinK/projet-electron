# Dossier de conception — Caisse

Application de caisse enregistreuse desktop, hors connexion, pour petit commerce.
Stack : **Electron + HTML/CSS/JavaScript vanilla + SQLite (better-sqlite3)**.

---

## 1. Modèle de données

Trois tables, en troisième forme normale, avec intégrité référentielle activée
(`PRAGMA foreign_keys = ON`).

```
products                      sales                 sale_items
--------                      -----                 ----------
id           PK               id        PK          id          PK
barcode      UNIQUE, NULL     created_at            sale_id     FK -> sales(id)     ON DELETE CASCADE
name         NOT NULL         total                 product_id  FK -> products(id)  ON DELETE SET NULL
price        NOT NULL                               quantity
stock        NOT NULL                               unit_price
created_at / updated_at
```

**Relations.** Une vente (`sales`) possède plusieurs lignes (`sale_items`) ; chaque
ligne référence un produit. Le découpage vente / lignes évite toute redondance et
permet un ticket multi-produits.

**Choix justifiés**

- **`unit_price` figé dans `sale_items`.** Le prix est copié au moment de la vente,
  et non lu dynamiquement depuis `products`. Sans cela, modifier le prix d'un produit
  réécrirait l'historique et fausserait les totaux passés. C'est le point clé pour un
  historique fiable.
- **`ON DELETE SET NULL` sur `product_id`.** Supprimer un produit doit rester possible
  sans détruire les ventes où il apparaît. La ligne survit (quantité + prix figé
  intacts) ; l'interface affiche alors « (produit supprimé) ». Le chiffre d'affaires
  reste exact.
- **`ON DELETE CASCADE` sur `sale_id`.** Supprimer une vente supprime logiquement ses
  lignes : elles n'ont aucun sens isolément.
- **`barcode` `UNIQUE` mais nullable.** Le code-barres est optionnel (SQLite autorise
  plusieurs `NULL` dans une colonne `UNIQUE`), tout en interdisant les doublons quand
  il est renseigné.
- **`total` stocké dans `sales`.** Légère dénormalisation assumée : le total est figé
  comme `unit_price`, ce qui évite un recalcul (et tout risque d'écart) à l'affichage.
- **Horodatages UTC** (`datetime('now')`), convertis en heure locale à l'affichage.

**Migrations.** Versionnées via le `PRAGMA user_version` natif de SQLite — pas de table
dédiée. Chaque migration porte un numéro croissant et s'exécute dans une **transaction**
(tout-ou-rien). La base se crée et se met à jour automatiquement au premier lancement.

---

## 2. Architecture

Architecture en **couches**, alignée sur le modèle multi-processus d'Electron, avec une
règle simple : *les dépendances ne vont que vers le bas*.

```
┌────────────────────────────────────────────────────────────┐
│  renderer/  (processus de rendu, sandbox)                   │
│  index.html · app.js · style.css                            │
│  Affichage, événements, DOM. Aucun accès Node ni SQL.       │
└───────────────┬────────────────────────────────────────────┘
                │  window.cash.*  (contextBridge)
┌───────────────▼────────────────────────────────────────────┐
│  preload.js     Pont sécurisé : expose une API blanche      │
└───────────────┬────────────────────────────────────────────┘
                │  ipcRenderer.invoke / ipcMain.handle
┌───────────────▼────────────────────────────────────────────┐
│  ipc/  (processus principal)                                │
│  products · sales · system   — handlers courts, try/catch   │
└───────────────┬────────────────────────────────────────────┘
                │  appels de fonctions
┌───────────────▼────────────────────────────────────────────┐
│  services/  (processus principal)                           │
│  db · migrations · products · sales · openfoodfacts · export│
│  Toute la logique métier et 100 % du SQL.                   │
└───────────────┬────────────────────────────────────────────┘
                │
            SQLite (better-sqlite3)
```

**Séparation des responsabilités**

| Couche | Rôle | Interdits |
|--------|------|-----------|
| `renderer` | Vues, événements, DOM | `require`, Node, SQL, `innerHTML` |
| `preload` | Exposer `window.cash` (liste blanche) | Exposer `ipcRenderer` brut |
| `ipc` | Traduire un canal en appel service | Contenir du SQL ou du métier |
| `services` | Métier + SQL | Connaître l'UI ou Electron* |

\* `export.js` touche `dialog`/`BrowserWindow` car l'export PDF/CSV est intrinsèquement
un service système — exception assumée et localisée.

**Un fichier IPC par domaine** (`products`, `sales`, `system`) : ajouter une
fonctionnalité = toucher un seul domaine. Les handlers sont volontairement minuscules et
passent par un helper commun `handle()` qui normalise toute réponse en
`{ ok, data } | { ok: false, error }` et journalise les erreurs — zéro duplication de
`try/catch`, et **aucune exception ne traverse le pont IPC**.

---

## 3. Choix techniques justifiés

- **Vanilla JS, sans framework.** L'app est volontairement simple ;
  un mini-helper `h()` (`createElement` + `textContent`) suffit à construire le DOM de
  façon sûre. Bénéfice sécurité : aucun HTML injecté dynamiquement, donc pas de surface XSS.

- **`better-sqlite3` (synchrone) plutôt qu'un driver async ou un ORM.** L'API synchrone
  rend les services linéaires et lisibles, et offre des **transactions** natives — décisives
  pour la vente (insertion vente + lignes + décrément stock = atomique, avec rollback si un
  stock est insuffisant). Pas d'ORM : le SQL est simple, explicite et pédagogique.

- **Sécurité Electron par défaut.** `contextIsolation: true`, `sandbox: true`,
  `nodeIntegration: false`, preload en liste blanche, **CSP `'self'`** côté renderer,
  navigation externe bloquée. Le renderer n'a structurellement aucun moyen d'atteindre le
  système de fichiers ou la base.

- **OpenFoodFacts** L'appel réseau part du **processus principal** (le
  renderer reste en CSP `'self'`), avec timeout (`AbortController`) et **échec silencieux**
  (`null`). Aucune fonctionnalité n'en dépend : hors ligne, la création manuelle prend le
  relais.

- **Export PDF via `printToPDF` natif d'Electron.** Évite une dépendance PDF lourde : on
  rend un HTML échappé dans une fenêtre cachée et on imprime. Le CSV est généré à la main
  (séparateur `;` + BOM UTF-8) pour une ouverture directe dans Excel FR.

- **`electron-store` / `electron-log`.** Persistance de la fenêtre (taille/position) et
  journalisation (démarrage, ventes, exports, erreurs) sans réinventer ces briques.

- **Empaquetage `electron-builder`** (NSIS / AppImage / DMG), avec `asarUnpack` du module
  natif `better-sqlite3` — indispensable pour qu'une bibliothèque `.node` reste chargeable
  hors de l'archive `asar`.

**Principe directeur :** privilégier systématiquement la solution la plus simple, garder
des fonctions courtes et une responsabilité claire par fichier, et ne jamais laisser une
erreur faire planter l'application.
