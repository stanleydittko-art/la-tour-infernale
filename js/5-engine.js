// 5-engine.js — logique PURE (ZÉRO DOM). Noyau : étages, déplacement, temps, dangers.
// Les énigmes sont dans 5-engine-puzzles.js (étend GameEngine via Object.assign).
import { CONFIG } from './1-config.js';
import { themeIndex, PUZZLE_TYPES } from './2-data.js';
import { mulberry32, floorSeed, clamp, shuffle } from './4-utils.js';

const listeners = {};
let cache = { key: '', value: null };
let schedCache = { key: '', value: null };

export const modeOf = (mode) => CONFIG.MODES[mode] || CONFIG.MODES[CONFIG.DEFAULT_MODE];
export const isBossFloor = (M, floor) => floor > 0 && floor < M.floors && floor % M.bossEvery === 0;

export const GameEngine = {
  on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
  emit(evt, data) { (listeners[evt] || []).forEach((fn) => fn(data)); },

  // Programme des énigmes de toute la tour (index = profondeur). Jamais deux étages de suite avec la même énigme :
  // on tire dans un « sac » où chaque type apparaît une fois avant de recommencer.
  schedule(seed, mode) {
    const key = `${seed}:${mode}`;
    if (schedCache.key === key) return schedCache.value;
    const M = modeOf(mode), rnd = mulberry32((seed ^ 0x5EED) >>> 0), out = [];
    let bag = [], last = null;
    for (let k = 0; k < M.floors; k++) {
      if (k < M.tutorial) { out.push('keys'); last = 'keys'; continue; }
      if (isBossFloor(M, M.floors - k)) { out.push('boss'); continue; }
      if (!bag.length) {
        bag = shuffle(rnd, PUZZLE_TYPES);
        if (bag[0] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      last = bag.shift();
      out.push(last);
    }
    schedCache = { key, value: out };
    return out;
  },

  // Disposition d'un étage : déterministe selon (seed, étage, mode). Les escaliers alternent de côté.
  buildFloor(seed, floor, mode) {
    const key = `${seed}:${floor}:${mode}`;
    if (cache.key === key) return cache.value;
    const M = modeOf(mode), rnd = mulberry32(floorSeed(seed, floor));
    const k = M.floors - floor;                                   // profondeur (0 en haut)
    const depth = M.floors > 1 ? k / (M.floors - 1) : 0;          // 0 en haut, 1 en bas
    const boss = isBossFloor(M, floor);
    const ti = themeIndex(floor, M.floors);
    const types = boss ? shuffle(rnd, PUZZLE_TYPES).slice(0, 3) : [this.schedule(seed, mode)[k]];
    const stages = types.map((t) => this.genStage(rnd, t, depth, boss));

    const hazards = [];
    if (!boss && ti >= CONFIG.HAZARD_FROM_THEME) {
      const count = ti > CONFIG.HAZARD_FROM_THEME ? 2 : 1;
      const [x0, x1] = CONFIG.HAZARD_X, slot = (x1 - x0) / count;
      const [p0, p1] = CONFIG.HAZARD_PERIOD;
      for (let i = 0; i < count; i++) {
        const period = p0 + rnd() * (p1 - p0);
        hazards.push({ x: x0 + i * slot + rnd() * slot, w: CONFIG.HAZARD_WIDTH, period, on: CONFIG.HAZARD_ON_SEC, phase: rnd() * period });
      }
    }
    const dark = ti >= CONFIG.DARK_FROM_THEME && rnd() < CONFIG.DARK_CHANCE;
    const [b0, b1] = CONFIG.BONUS_X;
    const bonus = rnd() < CONFIG.BONUS_CHANCE ? { x: b0 + rnd() * (b1 - b0) } : null;
    const stairsRight = floor % 2 === 0;
    const value = {
      floor, mode, boss, dark, stages, hazards, bonus,
      stairsX: stairsRight ? CONFIG.STAIRS_RIGHT_X : CONFIG.STAIRS_LEFT_X,
      entryX: stairsRight ? CONFIG.STAIRS_LEFT_X : CONFIG.STAIRS_RIGHT_X,
    };
    cache = { key, value };
    return value;
  },

  layoutOf(run) { return this.buildFloor(run.seed, run.floor, run.mode); },

  // État d'un danger à l'instant t : 0 éteint, 1 avertissement, 2 actif.
  hazardState(h, t) {
    const p = (t + h.phase) % h.period;
    if (p < h.on) return 2;
    return h.period - p <= CONFIG.HAZARD_WARN_SEC ? 1 : 0;
  },

  resetFloor(run) {
    run.stage = 0; run.taken = []; run.prog = 0;
    run.revealed = Array(CONFIG.REVEAL_SLOTS).fill(false);
    run.seen = false; run.bonus = false; run.inv = 0;
  },

  newRun(seed, mode = CONFIG.DEFAULT_MODE) {
    const m = CONFIG.MODES[mode] ? mode : CONFIG.DEFAULT_MODE, M = CONFIG.MODES[m];
    const run = {
      mode: m, seed: seed >>> 0, floor: M.floors, x: 0, dir: 1, timeLeft: M.time, elapsed: 0,
      stage: 0, taken: [], prog: 0, revealed: [], seen: false, bonus: false, inv: 0,
      hintT: 0, hints: 0, walk: 0, moving: false, status: 'playing',
    };
    this.resetFloor(run);
    run.x = this.layoutOf(run).entryX;
    return run;
  },

  update(run, dt, input) {
    if (!run || run.status !== 'playing') return;
    dt = Math.min(dt, CONFIG.DT_MAX);
    const M = modeOf(run.mode), layout = this.layoutOf(run);
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    run.moving = dir !== 0;
    if (dir) {
      run.dir = dir;
      run.x = clamp(run.x + dir * CONFIG.PLAYER_SPEED * dt, 0, CONFIG.FLOOR_WIDTH);
      run.walk += dt;
    }
    run.elapsed += dt;
    run.timeLeft -= dt;
    if (run.hintT > 0) run.hintT = Math.max(0, run.hintT - dt);
    if (run.inv > 0) run.inv = Math.max(0, run.inv - dt);

    if (run.inv <= 0) {                                           // flammes
      for (const h of layout.hazards) {
        if (this.hazardState(h, run.elapsed) === 2 && Math.abs(h.x - run.x) <= h.w / 2 + 1.5) {
          run.timeLeft -= CONFIG.HAZARD_PENALTY_SEC;
          run.inv = CONFIG.HAZARD_INV_SEC;
          run.x = clamp(run.x - run.dir * CONFIG.HAZARD_KNOCKBACK, 0, CONFIG.FLOOR_WIDTH);
          this.emit('hazard', { x: run.x });
          break;
        }
      }
    }
    if (layout.bonus && !run.bonus && Math.abs(layout.bonus.x - run.x) <= CONFIG.REACH) { // sablier caché
      run.bonus = true;
      run.timeLeft = Math.min(M.time, run.timeLeft + CONFIG.BONUS_TIME_SEC);
      this.emit('bonus', { x: layout.bonus.x });
    }
    if (run.timeLeft <= 0) {
      run.timeLeft = 0;
      run.status = 'lost';
      this.emit('lost', { floor: run.floor, elapsed: run.elapsed });
    }
  },

  // 1 à 3 étoiles selon la part de temps utilisée et le nombre d'indices.
  stars(run) {
    const f = run.elapsed / modeOf(run.mode).time, S = CONFIG.STARS;
    if (f <= S.three.time && run.hints <= S.three.hints) return 3;
    return f <= S.two.time ? 2 : 1;
  },
};
