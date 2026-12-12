// 2-data.js — données du jeu (objets, leviers, ambiances d'étages).

export const ITEM_KINDS = {
  key:    { label: 'Clé',     done: 'Clé récupérée !',          color: '#f2c14e' },
  gem:    { label: 'Gemme',   done: 'Gemme récupérée !',        color: '#5cd6e6' },
  part:   { label: 'Pièce',   done: 'Moitié de clé trouvée !',  color: '#f2c14e' },
  plaque: { label: 'Indice',  done: '',                         color: '#c9c2dd' },
  seq:    { label: 'Tableau', done: '',                         color: '#c9c2dd' },
  lever:  { label: 'Levier',  done: '',                         color: '#e05252' },
  bench:  { label: 'Établi',  done: '',                         color: '#b98b5a' },
  panel:  { label: 'Panneau', done: '',                         color: '#7fd1ff' },
  note:   { label: 'Parchemin', done: '',                       color: '#e8d9a8' },
  rune:   { label: 'Rune',    done: '',                         color: '#b07cf0' },
};

// Énigmes tirées dans le programme de la tour (la « clé » ne sert qu'au tutoriel).
export const PUZZLE_TYPES = ['code', 'levers', 'combine', 'simon', 'lamps', 'clock', 'word', 'suite'];
export const PANEL_TYPES = ['simon', 'lamps', 'clock', 'word', 'suite'];
export const PUZZLE_NAMES = {
  keys: 'Objets', code: 'Cadenas', levers: 'Leviers', combine: 'Établi',
  simon: 'Simon', lamps: 'Lampes', clock: 'Horloge', word: 'Mot', suite: 'Suite',
};

// Mots à reconstituer avec les runes (sans anagramme courant ; 4 puis 5 lettres).
export const WORDS = {
  4: ['CLEF', 'FOUR', 'PUIT', 'CRIS'],
  5: ['OMBRE', 'ENFER', 'CHAOS', 'TEMPS', 'PIEGE'],
};
export const HOUR_NAMES = ['minuit', 'une heure', 'deux heures', 'trois heures', 'quatre heures', 'cinq heures', 'six heures',
  'sept heures', 'huit heures', 'neuf heures', 'dix heures', 'onze heures', 'midi'];
export const KEY_ITEMS = ['key', 'gem'];
export const CONSUMABLE = ['key', 'gem', 'part'];

// Couleur + symbole : lisible même sans distinguer les couleurs.
export const LEVER_COLORS = [
  { color: '#e05252', symbol: '●' },
  { color: '#4aa3df', symbol: '■' },
  { color: '#5fd068', symbol: '▲' },
  { color: '#f2c14e', symbol: '◆' },
  { color: '#b07cf0', symbol: '★' },
];

// Du sommet vers les profondeurs : de plus en plus infernal.
export const THEMES = [
  { name: 'Les Combles',     deco: 'beams',   wall: '#2a2140', brick: '#38295a', floor: '#150f20', accent: '#8a5cf6' },
  { name: 'La Bibliothèque', deco: 'shelves', wall: '#33261f', brick: '#46332a', floor: '#1a120d', accent: '#d9a441' },
  { name: 'Les Cuisines',    deco: 'pots',    wall: '#2b2a2a', brick: '#3d3b3b', floor: '#151414', accent: '#9ad1a0' },
  { name: 'Les Geôles',      deco: 'bars',    wall: '#1f2a33', brick: '#2a3a47', floor: '#0f161c', accent: '#5cb0f6' },
  { name: 'Les Forges',      deco: 'furnace', wall: '#3b2118', brick: '#53301f', floor: '#1d0f0a', accent: '#ff8a3d' },
  { name: 'Les Abysses',     deco: 'lava',    wall: '#3d1414', brick: '#561c1c', floor: '#1d0808', accent: '#ff3d3d' },
];

// `total` = nombre d'étages du mode de jeu.
export function themeIndex(floor, total) {
  const band = Math.floor(((total - floor) / (total + 1)) * THEMES.length);
  return Math.min(THEMES.length - 1, Math.max(0, band));
}
export const themeFor = (floor, total) => THEMES[themeIndex(floor, total)];
