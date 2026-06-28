# Caisse

Application de caisse enregistreuse **desktop**, simple et **hors connexion**, pour petit commerce.
Electron + HTML/CSS/JavaScript vanilla + SQLite (`better-sqlite3`).

## Fonctionnalités

- **Produits** : ajout, modification, suppression, recherche instantanée (nom ou code-barres).
- **Nouvelle vente** : ticket multi-produits, quantités, total, décrément automatique du stock.
- **Historique** : ventes antéchronologiques, détail consultable.
- **Export** : produits et ventes en **CSV** et **PDF**.
- **OpenFoodFacts** : pré-remplissage du nom via le code-barres (optionnel, l'app fonctionne sans Internet).

## Prérequis

- Node.js 18+ (testé sur Node 22)

## Lancer en développement

```bash
npm install      # installe les dépendances et recompile better-sqlite3 pour Electron
npm start
```

## Construire un installeur

```bash
npm run pack        # build non empaqueté (dossier dist/, pour tester)
npm run dist        # installeur pour la plateforme courante
npm run dist:win    # Windows  (NSIS)
npm run dist:linux  # Linux    (AppImage)
npm run dist:mac    # macOS    (DMG)
```

Les sorties sont générées dans `dist/`.

### Note pour le build Windows

Au premier build, `electron-builder` télécharge et extrait `winCodeSign`, qui contient
des liens symboliques macOS. Windows refuse de les créer sans privilège, d'où une erreur
« Cannot create symbolic link ». Deux solutions :

1. **Activer le Mode développeur** (Paramètres → Confidentialité et sécurité → Pour les
   développeurs), qui autorise la création de liens symboliques sans élévation. *(recommandé)*
2. Lancer le terminal **en tant qu'administrateur** pour le premier build.

Pour un simple test sans signature ni édition de l'exécutable :

```bash
npx electron-builder --dir -c.win.signAndEditExecutable=false
```

### Icônes

`assets/icon.png` (512×512) sert d'icône Linux. Pour des icônes Windows / macOS dédiées,
ajouter `assets/icon.ico` et `assets/icon.icns`.

## Architecture

```
main.js          Processus principal : fenêtre, menu, sécurité, cycle de vie.
preload.js       Pont sécurisé : expose window.cash (contextIsolation + sandbox).
services/        Logique métier et SQL (db, migrations, products, sales, openfoodfacts, export).
ipc/             Handlers IPC par domaine (très courts) -> appellent les services.
renderer/        Interface : index.html, app.js, style.css (aucun accès Node).
assets/          Ressources (icône).
```

- **Séparation stricte** : tout le SQL vit dans `services/`, le renderer ne touche jamais à Node.
- **Sécurité** : `contextIsolation`, `sandbox`, `nodeIntegration: false`, CSP `'self'`, aucune injection HTML.

## Données

- Base SQLite créée automatiquement au premier lancement dans le dossier *userData* du système.
- Migrations versionnées (`PRAGMA user_version`), clés étrangères activées.
- Le prix unitaire est figé à chaque vente pour préserver l'historique.

## Journaux

`electron-log` écrit dans `userData/logs/main.log` (démarrage, ventes, exports, erreurs).
