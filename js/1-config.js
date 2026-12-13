// 1-config.js — constantes et équilibrage. Aucun nombre magique ailleurs.
export const CONFIG = {
  MODE: 'DEV',                 // 'DEV' (récompenses directes) | 'COMMERCIAL' (via EffortBridge)
  VERSION: '0.5.2',            // numéro affiché dans le menu
  SAVE_VERSION: 4,
  SAVE_KEY: 'tour-infernale-save',

  DEFAULT_MODE: 'normal',
  MODES: {
    // tutorial = nombre d'étages du début qui ne contiennent que des clés à ramasser
    normal: { label: 'Tour complète', time: 45 * 60, floors: 30, bossEvery: 10, tutorial: 2 },
    court:  { label: 'Mode court',    time: 15 * 60, floors: 10, bossEvery: 5,  tutorial: 1 },
    daily:  { label: 'Défi du jour',  time: 45 * 60, floors: 30, bossEvery: 10, tutorial: 2 },
  },

  // Géométrie d'un étage (unités logiques, 0 → FLOOR_WIDTH)
  FLOOR_WIDTH: 100,
  STAIRS_LEFT_X: 8,
  STAIRS_RIGHT_X: 92,
  ITEM_MIN_X: 16,              // zone où apparaissent les objets d'énigme
  ITEM_MAX_X: 84,
  ITEM_MIN_GAP: 10,
  ITEM_MAX_COUNT: 6,

  PLAYER_SPEED: 18,            // unités / seconde
  REACH: 5,                    // portée d'interaction (horizontale)
  REACH_Y: 14,                 // portée d'interaction (verticale)

  // Verticalité : on arrive en haut de la tour et on descend de plateforme en plateforme jusqu'à l'escalier (en bas)
  WORLD_H: 150,                // hauteur du monde (unités)
  TIERS: 4,                    // nombre d'étages de plateformes au-dessus du sol
  PLATFORM_STEP: 28,           // écart vertical entre deux niveaux
  PLATFORM_W: [54, 62],        // largeur d'une plateforme
  PLATFORM_M: [2, 6],          // marge entre une plateforme et le mur
  GRAVITY: 230,                // unités / s²
  JUMP_V: 128,                 // vitesse initiale du saut (hauteur max ≈ 35)
  JUMP_UP_MAX: 31,             // plus grande marche franchissable en sautant (pour le programme de test / graphe)
  JUMP_GAP_X: 8,               // plus grand vide horizontal franchissable en sautant
  PHYSICS_STEP: 1 / 60,
  DOUBLE_JUMP_V: 110,          // second saut en l'air (un seul par saut)
  JUMP_CUT: 0.5,               // relâcher le bouton en montée coupe le saut
  ELAN_AFTER: 0.5,             // secondes de marche continue avant de prendre de l'élan
  ELAN_MULT: 1.3,              // vitesse avec élan

  // Énigmes
  EXTRA_KEY_CHANCE: [0.5, 0.2],
  CODE_LEN: 3,
  REVEAL_SLOTS: 5,             // indices / runes mémorisables par étape
  // Les seuils de difficulté sont des parts de la profondeur (0 = sommet, 1 = bas de la tour)
  CODE_EXPR_AT: [0.35, 0.7],   // les indices du cadenas deviennent des calculs
  SEQ_BASE: 3,                 // longueur de la séquence de leviers
  SEQ_BONUS_AT: [0.4, 0.75],   // la séquence de leviers s'allonge
  BOSS_BONUS: 1,               // difficulté en plus dans une salle de gardien
  SEQ_SHOW_SEC: 4,
  PANEL_PENALTY_SEC: 5,        // erreur sur un mini-jeu (Simon, lampes, horloge, mot, suite)
  SIMON_LEN: [3, 7],           // longueur de la séquence (début → fond de la tour)
  LAMPS_PRESSES: [3, 7],       // nombre d'interrupteurs à retrouver
  SIMON_FLASH_MS: 520,
  PANEL_LEVEL_AT: [0.35, 0.7], // niveaux de difficulté des énigmes à panneau (horloge, suite)
  WORD5_AT: 0.5,               // à partir de cette profondeur, le mot a 5 lettres

  // Pénalités / bonus de temps
  HINT_PENALTY_SEC: 20,
  HINT_DURATION_SEC: 6,
  WRONG_LEVER_PENALTY_SEC: 3,
  WRONG_CODE_PENALTY_SEC: 8,
  BONUS_CHANCE: 0.3,
  BONUS_TIME_SEC: 20,
  BONUS_X: [12, 88],
  LOOT_CHANCE: 0.3,            // objet spécial sur une plateforme (bottes, gel du temps, lampe)
  LOOT_SEC: { boots: 45, freeze: 12, lamp: 60 },
  BOOTS_MULT: 1.25,
  LAMP_MULT: 1.8,              // rayon de lumière avec la lampe
  RULE_CHANCE: 0.22,           // étage à règle spéciale : glace, lune ou miroir
  RULES: ['ice', 'moon', 'mirror'],
  ICE_GRIP: 2.5,               // adhérence sur la glace (plus petit = plus glissant)
  MOON_GRAVITY: 0.6,

  // Dangers (flammes) à partir de cette ambiance (index dans THEMES)
  HAZARD_FROM_THEME: 4,
  HAZARD_X: [30, 70],
  HAZARD_WIDTH: 6,
  HAZARD_HEIGHT: 12,           // les flammes ne touchent que sous cette hauteur : on peut sauter par-dessus
  HAZARD_PERIOD: [3, 4],
  HAZARD_ON_SEC: 1.2,
  HAZARD_WARN_SEC: 0.7,
  HAZARD_PENALTY_SEC: 10,
  HAZARD_INV_SEC: 1.5,
  HAZARD_KNOCKBACK: 10,
  SPIKE_FROM_THEME: 3,         // pointes qui sortent d'une plateforme (rythme prévisible)
  ENEMY_FROM_THEME: 2,         // chauves-souris qui patrouillent
  ENEMY_PENALTY_SEC: 5,
  ENEMY_HIT_X: 3.5,
  ENEMY_HIT_Y: 5,
  ENEMY_SPEED: [0.45, 0.8],    // lent : on a le temps de sauter par-dessus ou d'attendre
  ENEMY_FLY: 9,                // hauteur de vol au-dessus de sa plateforme (il faut sauter par-dessus ou attendre)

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
  STAGE_H: 260,                // hauteur par défaut ; recalculée selon l'écran (Fx.resize)
  STAGE_H_MIN: 220,
  STAGE_H_MAX: 760,
  GROUND_MARGIN: 50,           // hauteur du sol sous le personnage
  STAGE_SCALE: 2,
  GROUND_Y: 210,
};
