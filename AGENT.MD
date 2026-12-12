# AGENT.md — Règles de développement pour [NOM DU JEU]

Ce fichier définit les règles que tout agent IA **DOIT** suivre pour développer **[NOM DU JEU]**.
Le propriétaire travaille **100 % sur smartphone via GitHub** : clarté, économie de jetons et stabilité du code passent avant tout.
(Modèle repris de ManaLab : remplace les [crochets] et supprime ce qui ne s'applique pas.)

---

## 1. Identité & vision produit

* **Nom :** [NOM DU JEU] — [sous-titre].
* **Univers :** [décris l'ambiance, le vocabulaire propre au jeu, l'orthographe à respecter].
* **Cible :** [public, appareils (iPad / smartphones iOS-Android), contexte (classe, maison)], en **PWA hors-ligne**.
* **Cœur du jeu :** [la mécanique centrale en 2-3 lignes].
* **Évolution future :** [monétisation, modes, etc.] sans réécrire le moteur.
* **Principe pédagogique (si jeu éducatif) :** chaque mécanique doit faire *utiliser* la notion dans le jeu (choisir, comparer, calculer pour agir), jamais un quiz plaqué.

---

## 2. Stack technique & déploiement hors-ligne

* **Zéro build, zéro dépendance :** HTML5, CSS3, JavaScript ES Modules natifs (`<script type="module">`). **INTERDIT** : React, TypeScript, Vite, Webpack, npm, CDN externes. Le jeu tourne 100 % sans internet.
* **PWA :** `manifest.json` + Service Worker `sw.js` qui met en cache tous les fichiers locaux à la première ouverture.
* **RÈGLE CRITIQUE CACHE :** à chaque ajout/suppression de fichier ou mise à jour notable, incrémenter `CACHE_NAME` dans `sw.js` (`jeu-cache-v2` → `v3`) et tenir à jour la liste `FILES`. Ne jamais casser le mode hors-ligne.
* **Hébergement :** GitHub Pages (test sur téléphone via l'URL du dépôt).
* **CI :** GitHub Actions (`.github/workflows/check.yml`) : `node --check` sur chaque fichier JS, puis `node tests/run.js`.
* Si une action génère un fichier unique `dist/…-offline.html`, ne jamais modifier `dist/` à la main.

---

## 3. Architecture modulaire stricte

Fichiers numérotés par ordre de dépendance : **un module n'importe jamais un module situé plus bas dans la liste.**

```text
[jeu]/
├── AGENT.md          # Source de vérité (ce fichier)
├── CLAUDE.md         # Pointe vers AGENT.md + « node tests/run.js doit passer »
├── index.html        # Squelette minimal + balises PWA iOS/Android
├── styles.css        # Design system mobile-first
├── manifest.json     # Métadonnées PWA
├── sw.js             # Service Worker (cache hors-ligne)
├── tests/run.js      # Tests auto (Node, sans dépendance) : `node tests/run.js`
├── docs/             # brief produit, feuille de route
└── js/
    ├── 1-config.js   # Constantes, équilibrage, coûts, timers, MODE
    ├── 2-data.js     # Données (personnages, objets, niveaux…)
    ├── 3-state.js    # État vivant, localStorage, migration
    ├── 4-utils.js    # RNG, formatage, audio synthétique
    ├── 5-engine.js   # Logique PURE — ZÉRO DOM
    ├── 6-bridge.js   # Pont unique « effort → récompense » (futures pubs/gemmes)
    ├── 7-fx.js       # Canvas 60 FPS (particules, textes flottants)
    ├── 8-ui.js       # Noyau UI (HUD, dirty flags, toasts) + 8-ui-*.js par écran
    └── 9-main.js     # Point d'entrée, câblage moteur ↔ UI/FX, boucles
```

Au-delà de ~10 fichiers, découper par fonctionnalité en gardant le préfixe numérique (`5-engine-xxx.js` étend `GameEngine` via `Object.assign`).

---

## 4. Économie de jetons

1. **Lecture ciblée :** ne lis que les fichiers nécessaires (1 à 2). Ne scanne jamais tout le dépôt.
2. **Plafond 500 lignes (tolérance 600) par fichier JS :** au-delà, propose un découpage **avant** de le faire.
3. **Éditions chirurgicales :** ne modifie que les fonctions/blocs concernés. Jamais de réécriture ou reformatage complet.
4. **Assets légers :** SVG inline compact, Canvas ou WebP optimisé. Aucune grosse image en base64.

---

## 5. Garde-fous techniques

### A. Séparation des responsabilités
* **`1-config.js`** : toute valeur d'équilibrage (pourcentages, multiplicateurs, coûts, seuils, durées) vit ici. Aucun nombre magique ailleurs.
* **`5-engine.js`** : **ZÉRO accès au DOM** (`document`, `window.alert`…). Communication uniquement par retours de fonction et bus d'événements (`GameEngine.emit(...)`).
* **`6-bridge.js`** : toute récompense conditionnée à un effort passe par `EffortBridge.requestAction(actionType, difficulty, onSuccess, onFail)`. Jamais de court-circuit (garantit le passage futur au mode `COMMERCIAL`).
* **`8-ui.js`** : ne jamais redessiner tout le DOM dans une boucle (détruit les clics tactiles). Utiliser des **dirty flags** pour les rendus complets et des mises à jour ciblées (`textContent`, `style.width`) pour les compteurs.

### B. Protection des sauvegardes (`localStorage`)
* Ne jamais renommer/supprimer une clé de `state` sans règle dans `Storage.migrate()` et incrément de `CONFIG.SAVE_VERSION`.
* Toute nouvelle propriété de `state` a une valeur par défaut sûre (les parties en cours doivent charger sans erreur).
* Prévoir un export/import de sauvegarde (fichier ou code court) dès le début.

### C. Ergonomie mobile-first (iPad & smartphones)
* Largeur minimale 360 px, **aucun débordement horizontal** (`overflow-x: hidden`).
* Zones tactiles ≥ **44 × 44 px**, utilisables au pouce.
* **Aucune info essentielle dans un `:hover`** / tooltip.
* **Safari iOS :** Web Audio débloqué par une interaction utilisateur et entouré de `try/catch` ; respecter `env(safe-area-inset-bottom)` ; pas de polices externes.

---

## 6. Protocole de travail & Git

### Avant de coder
Pour toute tâche touchant plus d'un fichier ou ajoutant une mécanique : **mini-plan de 3 à 5 lignes** (fichiers + changements), puis attendre le **« OK »**. Micro-correction évidente (texte, couleur, constante) : appliquer directement.

### 1 tâche = 1 commit atomique
Ne jamais mélanger deux sujets. Messages courts, en français, conventional commits :
* `feat(data): ajoute 3 niveaux au monde 2`
* `fix(engine): corrige l'arrondi du score`
* `balance(config): ajuste le coût de l'amélioration`
* `chore(pwa): met à jour le cache sw.js en v3`

### Vérifications avant de conclure
Lancer `node tests/run.js` puis vérifier :
1. Aucune erreur de syntaxe ni d'import/export relatif cassé.
2. Les valeurs d'équilibrage restent cohérentes (ex. probabilités = 100 %).
3. Les sauvegardes existantes se chargent sans crash (`Storage.migrate`).
4. Fichiers ajoutés/renommés → `sw.js` mis à jour (`CACHE_NAME` incrémenté).
5. Aucune mécanique existante supprimée par inadvertance.

### Format de réponse final (lecture sur téléphone)
En **français**, **5 puces maximum** :
* **Fichiers modifiés** : liste exacte.
* **Ce qui a changé** : 1 à 2 lignes.
* **Test rapide sur téléphone** : un parcours de 20 secondes à vérifier sur GitHub Pages.

---

## 7. Conventions

* **Code, fichiers, fonctions, variables :** anglais clair (`computeOdds`, `hatchEgg`).
* **Textes visibles, commentaires métier, échanges :** français naturel, avec l'orthographe du vocabulaire propre au jeu.
* **Questions / exercices (si jeu éducatif) :** énoncés en français clair, mathématiquement exacts, 4 choix distincts sans doublon ; toute question passe par un générateur avec **anti-répétition** (mémoire des dernières questions sauvegardée, plusieurs variantes par question déterministe) vérifiée par un test.

---

## 8. Mise en route d'un nouveau jeu (checklist)

1. Créer `index.html`, `styles.css`, `manifest.json`, `sw.js`, `icons/` (192, 512 px).
2. Créer `js/1-config.js` → `9-main.js` (fichiers minimaux).
3. Créer `tests/run.js` : syntaxe, imports, sauvegarde/migration, **cohérence de `sw.js` (tous les fichiers listés)**.
4. Ajouter `.github/workflows/check.yml` et activer GitHub Pages (branche `main`, dossier racine).
5. Écrire `docs/brief.md` (mécaniques) et `docs/feuille_de_route.md` (builds à venir).
6. Maintenir en bas de ce fichier un **« Point de reprise »** : état du projet, dernière build, prochaine étape (à lire en premier dans une nouvelle conversation).

---

## Point de reprise

* Build : 0 — dépôt vide.
* Prochaine étape : squelette (checklist §8).
