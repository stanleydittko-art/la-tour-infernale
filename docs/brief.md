# Brief produit — La Tour Infernale

Escape game chronométré en vue de côté. Un petit personnage doit **descendre une tour de 150 étages en 45 minutes**.

## Boucle de jeu
1. On arrive sur un étage (une salle en coupe, 100 unités de large).
2. On trouve les **objets** de l'étage (clés, leviers) en marchant dessus et en appuyant sur **Agir**.
3. Quand tous les objets sont récupérés, l'**escalier** s'ouvre : **Agir** devant l'escalier pour descendre.
4. Étage 0 atteint avant la fin du chrono = victoire. Chrono à 0 = défaite.

## Détails
* Étages générés de façon déterministe : `buildFloor(seed, étage)` (1 à 3 objets, escaliers qui alternent gauche/droite).
* Ambiances par tranches d'étages (Combles → Abysses) : `THEMES` dans `js/2-data.js`.
* **Indice** (bouton `?`) : flèche vers le prochain objectif pendant 6 s, coût 20 s de chrono. Passe par `EffortBridge`.
* Commandes : boutons ◀ / Agir / ▶ (tactile) ; clavier ←/→ (ou A/D/Q), Espace/Entrée/E pour agir, P pour la pause.
* Sauvegarde automatique (localStorage), export/import par code depuis le menu.

## Équilibrage actuel (`js/1-config.js`)
Un joueur parfait (bot du test) termine en ≈ 17 min : marge confortable pour un humain, à resserrer avec les futures énigmes.
