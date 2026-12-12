// 3-state.js — état vivant, sauvegarde localStorage, migration.
import { CONFIG } from './1-config.js';

export function defaultState() {
  return {
    v: CONFIG.SAVE_VERSION,
    run: null, // partie en cours (voir normalizeRun)
    best: { lowestFloor: CONFIG.FLOORS, bestTime: null, wins: 0 },
    settings: { sound: true },
  };
}

export const state = defaultState();

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

// Garantit qu'une partie chargée a toujours des valeurs sûres.
export function normalizeRun(r) {
  if (!r || typeof r !== 'object') return null;
  return {
    seed: Math.floor(num(r.seed, 1, 0, 4294967295)),
    floor: Math.floor(num(r.floor, CONFIG.FLOORS, 0, CONFIG.FLOORS)),
    x: num(r.x, CONFIG.STAIRS_LEFT_X, 0, CONFIG.FLOOR_WIDTH),
    dir: r.dir === -1 ? -1 : 1,
    timeLeft: num(r.timeLeft, CONFIG.TOTAL_TIME_SEC, 0, CONFIG.TOTAL_TIME_SEC),
    elapsed: num(r.elapsed, 0, 0, 1e7),
    done: Array.isArray(r.done) ? r.done.filter((i) => Number.isInteger(i) && i >= 0 && i < 8) : [],
    status: ['playing', 'won', 'lost'].includes(r.status) ? r.status : 'playing',
    hintT: 0,
    hints: Math.floor(num(r.hints, 0, 0, 1e6)),
    walk: 0,
    moving: false,
  };
}

// Règles de migration : MIGRATIONS[n] transforme une sauvegarde v n en v n+1.
const MIGRATIONS = {};

function migrate(raw) {
  const out = defaultState();
  if (!raw || typeof raw !== 'object') return out;
  let v = Number.isInteger(raw.v) ? raw.v : 0;
  let data = raw;
  while (v < CONFIG.SAVE_VERSION && MIGRATIONS[v]) { data = MIGRATIONS[v](data); v++; }
  const b = data.best || {};
  out.best.lowestFloor = Math.floor(num(b.lowestFloor, CONFIG.FLOORS, 0, CONFIG.FLOORS));
  out.best.bestTime = b.bestTime == null ? null : num(b.bestTime, null, 0, 1e7);
  out.best.wins = Math.floor(num(b.wins, 0, 0, 1e6));
  out.settings.sound = !(data.settings && data.settings.sound === false);
  out.run = normalizeRun(data.run);
  return out;
}

const storage = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export const Storage = {
  migrate,
  save() {
    const ls = storage();
    if (!ls) return false;
    try { ls.setItem(CONFIG.SAVE_KEY, JSON.stringify(state)); return true; } catch { return false; }
  },
  load() {
    const ls = storage();
    if (!ls) return false;
    try {
      const txt = ls.getItem(CONFIG.SAVE_KEY);
      if (!txt) return false;
      Object.assign(state, migrate(JSON.parse(txt)));
      return true;
    } catch { return false; }
  },
  exportCode() {
    return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  },
  importCode(code) {
    try {
      const raw = JSON.parse(decodeURIComponent(escape(atob(String(code).trim()))));
      if (!raw || typeof raw !== 'object') return false;
      Object.assign(state, migrate(raw));
      return true;
    } catch { return false; }
  },
};
