// 2-data.js — données du jeu (types d'objets, ambiances d'étages).
import { CONFIG } from './1-config.js';

export const STEP_TYPES = {
  key:   { label: 'Clé',    done: 'Clé récupérée !',  color: '#f2c14e' },
  lever: { label: 'Levier', done: 'Levier actionné !', color: '#e05252' },
};
export const STEP_ORDER = ['key', 'lever'];

// Du sommet vers les profondeurs : de plus en plus infernal.
export const THEMES = [
  { name: 'Les Combles',      wall: '#2a2140', brick: '#38295a', floor: '#150f20', accent: '#8a5cf6' },
  { name: 'La Bibliothèque',  wall: '#33261f', brick: '#46332a', floor: '#1a120d', accent: '#d9a441' },
  { name: 'Les Cuisines',     wall: '#2b2a2a', brick: '#3d3b3b', floor: '#151414', accent: '#9ad1a0' },
  { name: 'Les Geôles',       wall: '#1f2a33', brick: '#2a3a47', floor: '#0f161c', accent: '#5cb0f6' },
  { name: 'Les Forges',       wall: '#3b2118', brick: '#53301f', floor: '#1d0f0a', accent: '#ff8a3d' },
  { name: 'Les Abysses',      wall: '#3d1414', brick: '#561c1c', floor: '#1d0808', accent: '#ff3d3d' },
];

export function themeFor(floor) {
  const depth = CONFIG.FLOORS - floor;                     // 0 au sommet
  const band = Math.floor((depth / (CONFIG.FLOORS + 1)) * THEMES.length);
  return THEMES[Math.min(THEMES.length - 1, Math.max(0, band))];
}
