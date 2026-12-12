// 1-config.js — constantes et équilibrage. Aucun nombre magique ailleurs.
export const CONFIG = {
  MODE: 'DEV',                 // 'DEV' (récompenses directes) | 'COMMERCIAL' (via EffortBridge)
  SAVE_VERSION: 1,
  SAVE_KEY: 'tour-infernale-save',

  TOTAL_TIME_SEC: 45 * 60,     // temps imparti
  FLOORS: 150,                 // étage de départ : on descend jusqu'à l'étage 0

  // Géométrie d'un étage (unités logiques, 0 → FLOOR_WIDTH)
  FLOOR_WIDTH: 100,
  STAIRS_LEFT_X: 8,
  STAIRS_RIGHT_X: 92,
  STEP_MIN_X: 22,              // zone où apparaissent clés / leviers
  STEP_MAX_X: 78,
  STEP_MIN_GAP: 14,
  EXTRA_STEP_CHANCE: [0.45, 0.15], // chance d'un 2e puis d'un 3e objet à trouver

  PLAYER_SPEED: 12,            // unités / seconde
  REACH: 7,                    // portée d'interaction

  HINT_PENALTY_SEC: 20,        // coût en temps d'un indice
  HINT_DURATION_SEC: 6,

  DT_MAX: 0.1,                 // plafond du pas de temps (évite les sauts après mise en veille)
  LOW_TIME_SEC: 5 * 60,        // le chrono passe au rouge
  AUTOSAVE_SEC: 3,

  // Taille logique de la scène (le canvas est rendu en x2)
  STAGE_W: 360,
  STAGE_H: 200,
  STAGE_SCALE: 2,
  GROUND_Y: 150,
};
