# AGENT.md — Règles de développement pour La Tour Infernale

Ce fichier définit les règles que tout agent IA **DOIT** suivre pour développer **La Tour Infernale**.
Le propriétaire travaille **100 % sur smartphone via GitHub** : clarté, économie de jetons et stabilité du code passent avant tout.
(Modèle repris de ManaLab, adapté à ce jeu.)

---

## 1. Identité & vision produit

* **Nom :** La Tour Infernale — escape game chronométré.
* **Univers :** une tour infernale de 30 étages (des Combles aux Abysses). Vocabulaire : étage, escalier, clé, levier, indice. Textes en français.
* **Cible :** tout public, smartphones iOS/Android et iPad, en **PWA hors-ligne**.
* **Cœur du jeu :** un petit personnage se déplace dans chaque étage (vue de côté), résout une énigme par étage (cadenas, leviers, établi, Simon, lampes, horloge, mot, suite ; jamais deux fois la même d'affilée) pour ouvrir l'escalier et descendre. Objectif : atteindre l'étage 0 en **45 minutes** (modes : complet, court 15 min, défi du jour).
* **Évolution future :** nouvelles énigmes et ambiances, monétisation via `EffortBridge`, sans réécrire le moteur (voir `docs/feuille_de_route.md`).
* **Jeu non éducatif :** les règles « questions / exercices » de ce fichier ne s'appliquent pas.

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
la-tour-infernale/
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

* Build : 5 (v0.5.2) — étages sombres sans chauves-souris ni pointes (flammes et objets brillent), chauves-souris plus lentes/moins nombreuses, HUD des effets actifs (bottes, gel, lampe). v0.5.1 : Salle d'essai (menu) : choisir étage / énigme / règle, jamais sauvegardée (`run.practice`, `state.stash`, `GameEngine.newPractice`). v0.5.0 : dynamisme : double saut, saut variable (relâcher coupe), élan après 0,5 s de marche, chauves-souris qui patrouillent (thème ≥ 2), pointes sur plateformes (thème ≥ 3), objets spéciaux (bottes, gel du temps, lampe), étages à règle (glace, lune, miroir). Avant : v0.4.1 — verticalité : 4 plateformes en zigzag par étage, bouton Saut (▲/Espace/Z/W), joueur placé en haut, escalier au sol, objets sur plateformes (coordonnée `y`). 30 étages, vitesse 18, programme des énigmes sans répétition, 8 types d'énigmes + tutoriel (clés), gardiens à 3 énigmes différentes, modes (complet / court 10 étages / défi du jour), étoiles, records, musique, vibrations.
* Fichiers JS : `1-config` … `9-main` (+ `5-engine-puzzles`, `5-engine-panels`, `7-fx-scene`, `8-ui-controls`, `8-ui-save`, `8-ui-panels`, `8-ui-games`). `node tests/run.js` : 31 tests OK. Sauvegarde : `SAVE_VERSION` 4.
* Workflow : pousser sur la branche de travail ET sur `main` (GitHub Pages publie `main`). Incrémenter `CACHE_NAME` dans `sw.js` et `CONFIG.VERSION` à chaque mise à jour. Le menu a un bouton « Mettre à jour le jeu » (vide le cache).
* Prochaine étape : équilibrer d'après des parties réelles sur téléphone, puis nouvelles énigmes (voir `docs/feuille_de_route.md`).
