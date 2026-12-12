// 5-engine.js — logique PURE (ZÉRO DOM). Communication par retours et événements.
import { CONFIG } from './1-config.js';
import { STEP_ORDER } from './2-data.js';
import { mulberry32, floorSeed, clamp } from './4-utils.js';

const listeners = {};
let cache = { key: '', value: null };

export const GameEngine = {
  on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
  emit(evt, data) { (listeners[evt] || []).forEach((fn) => fn(data)); },

  // Disposition d'un étage : déterministe selon (seed, étage). Les escaliers alternent de côté.
  buildFloor(seed, floor) {
    const key = `${seed}:${floor}`;
    if (cache.key === key) return cache.value;
    const rnd = mulberry32(floorSeed(seed, floor));
    const stairsRight = floor % 2 === 0;
    const n = 1 + CONFIG.EXTRA_STEP_CHANCE.filter((c) => rnd() < c).length;
    const xs = [];
    for (let tries = 0; xs.length < n && tries < 60; tries++) {
      const x = CONFIG.STEP_MIN_X + rnd() * (CONFIG.STEP_MAX_X - CONFIG.STEP_MIN_X);
      if (xs.every((o) => Math.abs(o - x) >= CONFIG.STEP_MIN_GAP)) xs.push(x);
    }
    xs.sort((a, b) => a - b);
    const steps = xs.map((x, i) => ({ x, type: i === 0 ? 'key' : STEP_ORDER[Math.floor(rnd() * STEP_ORDER.length)] }));
    const value = {
      floor,
      stairsX: stairsRight ? CONFIG.STAIRS_RIGHT_X : CONFIG.STAIRS_LEFT_X,
      entryX: stairsRight ? CONFIG.STAIRS_LEFT_X : CONFIG.STAIRS_RIGHT_X,
      steps,
    };
    cache = { key, value };
    return value;
  },

  newRun(seed) {
    const floor = CONFIG.FLOORS;
    return {
      seed: seed >>> 0, floor, x: this.buildFloor(seed >>> 0, floor).entryX, dir: 1,
      timeLeft: CONFIG.TOTAL_TIME_SEC, elapsed: 0, done: [], status: 'playing',
      hintT: 0, hints: 0, walk: 0, moving: false,
    };
  },

  update(run, dt, input) {
    if (!run || run.status !== 'playing') return;
    dt = Math.min(dt, CONFIG.DT_MAX);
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
    if (run.timeLeft <= 0) {
      run.timeLeft = 0;
      run.status = 'lost';
      this.emit('lost', { floor: run.floor, elapsed: run.elapsed });
    }
  },

  // Action du joueur : ramasser / actionner l'objet le plus proche, sinon prendre l'escalier.
  interact(run) {
    if (!run || run.status !== 'playing') return 'none';
    const layout = this.buildFloor(run.seed, run.floor);
    let best = -1;
    layout.steps.forEach((s, i) => {
      const d = Math.abs(s.x - run.x);
      if (!run.done.includes(i) && d <= CONFIG.REACH && (best < 0 || d < Math.abs(layout.steps[best].x - run.x))) best = i;
    });
    if (best >= 0) {
      run.done.push(best);
      this.emit('step', { type: layout.steps[best].type, x: layout.steps[best].x, left: layout.steps.length - run.done.length });
      return 'step';
    }
    if (Math.abs(layout.stairsX - run.x) <= CONFIG.REACH) {
      if (run.done.length < layout.steps.length) {
        this.emit('locked', { missing: layout.steps.length - run.done.length });
        return 'locked';
      }
      run.floor -= 1;
      run.done = [];
      if (run.floor <= 0) {
        run.floor = 0;
        run.status = 'won';
        this.emit('won', { elapsed: run.elapsed, timeLeft: run.timeLeft });
        return 'won';
      }
      run.x = this.buildFloor(run.seed, run.floor).entryX;
      this.emit('descend', { floor: run.floor });
      return 'descend';
    }
    this.emit('nothing', {});
    return 'nothing';
  },

  // Position (x) du prochain objectif : un objet restant, sinon l'escalier.
  nextTarget(run) {
    const layout = this.buildFloor(run.seed, run.floor);
    const left = layout.steps.filter((_, i) => !run.done.includes(i));
    if (!left.length) return layout.stairsX;
    return left.reduce((a, b) => (Math.abs(a.x - run.x) <= Math.abs(b.x - run.x) ? a : b)).x;
  },

  // À appeler uniquement via EffortBridge.requestAction('hint', ...).
  applyHint(run) {
    if (!run || run.status !== 'playing') return;
    run.timeLeft = Math.max(1, run.timeLeft - CONFIG.HINT_PENALTY_SEC);
    run.hintT = CONFIG.HINT_DURATION_SEC;
    run.hints += 1;
    this.emit('hint', {});
  },
};
