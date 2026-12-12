# Brief produit — La Tour Infernale

Escape game chronométré en vue de côté. Un petit personnage **descend une tour** en résolvant une énigme par étage avant la fin du temps.

## Modes (`CONFIG.MODES`)
* **Tour complète** : 30 étages, 45 min, gardiens aux étages 20 et 10.
* **Mode court** : 10 étages, 15 min, gardien à l'étage 5.
* **Défi du jour** : même tour pour tous (graine = date), comme la tour complète.

## Boucle de jeu
1. On arrive sur un étage (salle en coupe, 100 unités de large). Les escaliers alternent de côté.
2. On résout l'énigme de l'étage avec le bouton **Agir** devant les objets et panneaux.
3. L'escalier s'ouvre : **Agir** devant lui pour descendre. Étage 0 avant la fin du chrono = victoire.

## Énigmes
Le **programme de la tour** (`GameEngine.schedule`) tire les énigmes dans un « sac » : chaque type apparaît une fois avant de recommencer, et **jamais deux étages de suite avec la même énigme**. Les 1 à 2 premiers étages sont un tutoriel (ramasser des clés/gemmes).
* **Cadenas à code** : 3 plaques donnent chacune un chiffre (puis un calcul en profondeur) ; saisir le code à l'escalier. Erreur : −8 s.
* **Leviers** : lire le tableau (séquence affichée 4 s, couleur + symbole), puis actionner les leviers dans l'ordre. Erreur : −3 s.
* **Établi** : trouver les deux moitiés d'une clé, puis les assembler.
* **Simon** : un pavé de 4 couleurs rejoue une séquence (3 à 7 touches), à reproduire.
* **Lampes liées** : grille 3×3, chaque interrupteur change aussi ses voisines ; allumer toutes les lampes.
* **Horloge** : lire un parchemin (heure directe, puis calcul « dans trois quarts d'heure… ») et régler l'horloge.
* **Mot mystère** : 4 à 5 runes à trouver, dont les lettres sont à remettre dans l'ordre.
* **Suite logique** : trouver le nombre suivant (arithmétique, géométrique, différences croissantes, Fibonacci, carrés).
* Erreur sur un mini-jeu : −5 s. Code : `js/5-engine-puzzles.js` (clés, cadenas, leviers, établi) et `js/5-engine-panels.js` (mini-jeux) ; écrans dans `js/8-ui-games.js`.
* **Salle du gardien** : 3 énigmes **différentes** à la suite, une difficulté au-dessus.

## Tension
* **Flammes** (à partir des Forges) : cycle éteint → avertissement → actif. Touché : −10 s et recul.
* **Sabliers cachés** : +20 s (30 % des étages).
* **Étages sombres** (à partir des Geôles) : on ne voit qu'autour du personnage.
* **Indice** (`?`) : flèche vers le prochain objectif 6 s, coût 20 s. Passe par `EffortBridge`.
* Ambiances par tranches d'étages : Combles, Bibliothèque, Cuisines, Geôles, Forges, Abysses.

## Score et rejouabilité
* **Étoiles** : 3★ = fini en moins de 50 % du temps avec au plus 3 indices ; 2★ = moins de 80 % ; sinon 1★.
* Records : 5 meilleurs temps par mode, étoiles, étage le plus bas atteint.
* Sauvegarde automatique (localStorage) + export/import par code.

## Confort
* Commandes : ◀ / Agir / ▶ (tactile) ; clavier ←/→ (ou A/D/Q), Espace/Entrée/E, P pour la pause.
* Son, musique d'ambiance synthétique (plus tendue quand le temps presse) et vibrations réglables dans le menu.
* Tutoriel affiché à la première partie.

## Équilibrage actuel
Vitesse du personnage : 18 unités/s. Un joueur parfait (bot du test, avec un temps de réflexion estimé par énigme) termine la tour complète en ≈ 16 min et le mode court en ≈ 5 min : prévoir 2 à 3 fois plus pour un humain. À ajuster dans `js/1-config.js` après les premiers essais sur téléphone.
