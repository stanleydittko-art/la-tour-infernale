// 1-config.js — constantes et équilibrage. Aucun nombre magique ailleurs.
export const CONFIG = {
  MODE: 'DEV',                 // 'DEV' (récompenses directes) | 'COMMERCIAL' (via EffortBridge)
  VERSION: '0.2.2',            // numéro affiché dans le menu
  SAVE_VERSION: 2,
  SAVE_KEY: 'tour-infernale-save',

  DEFAULT_MODE: 'normal',
  MODES: {
    normal: { label: 'Tour complète', time: 45 * 60, floors: 60, bossEvery: 20 },
    court:  { label: 'Mode court',    time: 15 * 60, floors: 20, bossEvery: 10 },
    daily:  { label: 'Défi du jour',  time: 45 * 60, floors: 60, bossEvery: 20 },
  },

  // Géométrie d'un étage (unités logiques, 0 → FLOOR_WIDTH)
  FLOOR_WIDTH: 100,
  STAIRS_LEFT_X: 8,
  STAIRS_RIGHT_X: 92,
  ITEM_MIN_X: 16,              // zone où apparaissent les objets d'énigme
  ITEM_MAX_X: 84,
  ITEM_MIN_GAP: 10,
  ITEM_MAX_COUNT: 6,

  PLAYER_SPEED: 10,            // unités / seconde
  REACH: 5,                    // portée d'interaction

  // Énigmes
  TUTORIAL_FLOORS: 4,          // les premiers étages ne contiennent que des clés à ramasser
  KEYS_UNTIL_DEPTH: 20,        // jusqu'à cette profondeur, « clés » reste possible
  EXTRA_KEY_CHANCE: [0.5, 0.2],
  CODE_LEN: 3,
  CODE_EXPR_AT: [20, 40],      // profondeurs où les indices deviennent des calculs
  SEQ_BASE: 3,                 // longueur de la séquence de leviers
  SEQ_BONUS_AT: [25, 45],      // profondeurs où elle s'allonge
  BOSS_BONUS: 1,               // difficulté en plus dans une salle de gardien
  SEQ_SHOW_SEC: 4,

  // Pénalités / bonus de temps
  HINT_PENALTY_SEC: 20,
  HINT_DURATION_SEC: 6,
  WRONG_LEVER_PENALTY_SEC: 3,
  WRONG_CODE_PENALTY_SEC: 8,
  BONUS_CHANCE: 0.3,
  BONUS_TIME_SEC: 20,
  BONUS_X: [12, 88],

  // Dangers (flammes) à partir de cette ambiance (index dans THEMES)
  HAZARD_FROM_THEME: 4,
  HAZARD_X: [30, 70],
  HAZARD_WIDTH: 6,
  HAZARD_PERIOD: [3, 4],
  HAZARD_ON_SEC: 1.2,
  HAZARD_WARN_SEC: 0.7,
  HAZARD_PENALTY_SEC: 10,
  HAZARD_INV_SEC: 1.5,
  HAZARD_KNOCKBACK: 10,

  // Étages sombres
  DARK_FROM_THEME: 3,
  DARK_CHANCE: 0.3,
  LIGHT_RADIUS: 70,

  // Étoiles : part du temps utilisé (3★ aussi limité en indices)
  STARS: { three: { time: 0.5, hints: 3 }, two: { time: 0.8 } },
  SCORES_KEPT: 5,

  DT_MAX: 0.1,                 // plafond du pas de temps (évite les sauts après mise en veille)
  LOW_TIME_RATIO: 0.12,        // le chrono passe au rouge sous cette part du temps total
  AUTOSAVE_SEC: 3,

  // Taille logique de la scène (le canvas est rendu en x2)
  STAGE_W: 360,
  STAGE_H: 260,
  STAGE_SCALE: 2,
  GROUND_Y: 210,
};
