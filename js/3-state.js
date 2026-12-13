// 3-state.js — état vivant, sauvegarde localStorage, migration.
import { CONFIG } from './1-config.js';

const MODE_KEYS = Object.keys(CONFIG.MODES);

const defaultBest = (mode) => ({ lowestFloor: CONFIG.MODES[mode].floors, bestTime: null, wins: 0, stars: 0 });

export function defaultState() {
  const best = {}, scores = {};
  for (const m of MODE_KEYS) { best[m] = defaultBest(m); scores[m] = []; }
  return {
    v: CONFIG.SAVE_VERSION,
    run: null,                 // partie en cours (voir normalizeRun)
    best,                      // records par mode
    scores,                    // meilleurs temps de victoire par mode : [{ time, stars, day }]
    settings: { sound: true, music: true, vibration: true, tutorialDone: false },
  };
}

export const state = defaultState();

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const int = (v, def, min, max) => Math.floor(num(v, def, min, max));

// Garantit qu'une partie chargée a toujours des valeurs sûres.
export function normalizeRun(r) {
  if (!r || typeof r !== 'object') return null;
  const mode = CONFIG.MODES[r.mode] ? r.mode : CONFIG.DEFAULT_MODE;
  const M = CONFIG.MODES[mode];
  return {
    mode,
    seed: int(r.seed, 1, 0, 4294967295),
    floor: int(r.floor, M.floors, 0, M.floors),
    x: num(r.x, CONFIG.STAIRS_LEFT_X, 0, CONFIG.FLOOR_WIDTH),
    y: num(r.y, CONFIG.TIERS * CONFIG.PLATFORM_STEP, 0, CONFIG.WORLD_H),
    vy: 0,
    grounded: false,
    jumps: 0,
    jumpHeld: false,
    dir: r.dir === -1 ? -1 : 1,
    timeLeft: num(r.timeLeft, M.time, 0, M.time),
    elapsed: num(r.elapsed, 0, 0, 1e7),
    stage: int(r.stage, 0, 0, 3),
    taken: Array.isArray(r.taken) ? r.taken.filter((i) => Number.isInteger(i) && i >= 0 && i < CONFIG.ITEM_MAX_COUNT) : [],
    prog: int(r.prog, 0, 0, CONFIG.ITEM_MAX_COUNT),
    revealed: Array.from({ length: CONFIG.REVEAL_SLOTS }, (_, i) => !!(Array.isArray(r.revealed) && r.revealed[i])),
    seen: !!r.seen,
    bonus: !!r.bonus,
    loot: !!r.loot,
    vx: 0,
    fx: { boots: num(r.fx && r.fx.boots, 0, 0, 300), freeze: num(r.fx && r.fx.freeze, 0, 0, 300), lamp: num(r.fx && r.fx.lamp, 0, 0, 300) },
    inv: 0,
    hintT: 0,
    hints: int(r.hints, 0, 0, 1e6),
    walk: 0,
    moving: false,
    status: ['playing', 'won', 'lost'].includes(r.status) ? r.status : 'playing',
  };
}

// Règles de migration : MIGRATIONS[n] transforme une sauvegarde v n en v n+1.
const MIGRATIONS = {
  // v1 → v2 : nouvelles énigmes, 60 étages, records par mode. La partie en cours et les records sont réinitialisés.
  1: (d) => ({ ...d, v: 2, run: null, best: null, scores: null }),
  // v2 → v3 : 30 étages, nouvelles énigmes, programme de la tour. Partie en cours et records réinitialisés.
  2: (d) => ({ ...d, v: 3, run: null, best: null, scores: null }),
  // v3 → v4 : plateformes et saut (nouvelles positions). Partie en cours réinitialisée, records conservés.
  3: (d) => ({ ...d, v: 4, run: null }),
};

function migrate(raw) {
  const out = defaultState();
  if (!raw || typeof raw !== 'object') return out;
  let v = Number.isInteger(raw.v) ? raw.v : 0;
  let data = raw;
  if (v < 1) { data = { ...raw, run: null, best: null, scores: null }; v = 1; }
  while (v < CONFIG.SAVE_VERSION && MIGRATIONS[v]) { data = MIGRATIONS[v](data); v++; }
  for (const m of MODE_KEYS) {
    const floors = CONFIG.MODES[m].floors, b = (data.best && data.best[m]) || {};
    out.best[m] = {
      lowestFloor: int(b.lowestFloor, floors, 0, floors),
      bestTime: b.bestTime == null ? null : num(b.bestTime, null, 0, 1e7),
      wins: int(b.wins, 0, 0, 1e6),
      stars: int(b.stars, 0, 0, 3),
    };
    const list = data.scores && Array.isArray(data.scores[m]) ? data.scores[m] : [];
    out.scores[m] = list
      .filter((s) => s && Number.isFinite(Number(s.time)))
      .map((s) => ({ time: num(s.time, 0, 0, 1e7), stars: int(s.stars, 1, 1, 3), day: int(s.day, 0, 0, 99999999) }))
      .sort((a, b2) => a.time - b2.time)
      .slice(0, CONFIG.SCORES_KEPT);
  }
  const s = data.settings || {};
  for (const k of ['sound', 'music', 'vibration']) out.settings[k] = s[k] !== false;
  out.settings.tutorialDone = s.tutorialDone === true;
  out.run = normalizeRun(data.run);
  return out;
}

const storage = () => { try { return globalThis.localStorage || null; } catch { return null; } };

// Une partie d'essai n'est jamais sauvegardée : on garde la vraie partie (state.stash) à sa place.
const persistable = () => (state.run && state.run.practice ? { ...state, run: state.stash || null, stash: undefined } : { ...state, stash: undefined });

export const Storage = {
  migrate,
  save() {
    const ls = storage();
    if (!ls) return false;
    try { ls.setItem(CONFIG.SAVE_KEY, JSON.stringify(persistable())); return true; } catch { return false; }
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
    return btoa(unescape(encodeURIComponent(JSON.stringify(persistable()))));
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
