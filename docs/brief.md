# Brief produit — La Tour Infernale

Escape game chronométré en vue de côté. Un petit personnage **descend une tour** en résolvant une énigme par étage avant la fin du temps.

## Modes (`CONFIG.MODES`)
* **Tour complète** : 60 étages, 45 min, gardiens aux étages 40 et 20.
* **Mode court** : 20 étages, 15 min, gardien à l'étage 10.
* **Défi du jour** : même tour pour tous (graine = date), 60 étages, 45 min.

## Boucle de jeu
1. On arrive sur un étage (salle en coupe, 100 unités de large). Les escaliers alternent de côté.
2. On résout l'énigme de l'étage avec le bouton **Agir** devant les objets.
3. L'escalier s'ouvre : **Agir** devant lui pour descendre. Étage 0 avant la fin du chrono = victoire.

## Énigmes (`js/5-engine-puzzles.js`)
* **Objets** (4 premiers étages, puis de plus en plus rare) : ramasser 1 à 3 clés/gemmes.
* **Cadenas à code** : 3 plaques donnent chacune un chiffre (puis un calcul en profondeur, ex. `2×3+1`) ; saisir le code à l'escalier. Mauvais code : −8 s.
* **Leviers** : lire le tableau (séquence affichée 4 s, couleur + symbole), puis actionner les leviers dans l'ordre. Erreur : −3 s et on recommence. Séquence de 3 à 5.
* **Établi** : trouver les deux moitiés d'une clé, puis les assembler à l'établi.
* **Salle du gardien** : 3 énigmes à la suite (cadenas, leviers, établi, dans un ordre aléatoire), plus dures.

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
Un joueur parfait (bot du test) termine la tour complète en ≈ 14 min et le mode court en ≈ 5 min (≈ 31 % du temps) : prévoir 2 à 3 fois plus pour un humain. À ajuster dans `js/1-config.js` après les premiers essais sur téléphone.
