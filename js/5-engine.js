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

  // Plateformes d'un étage : un sol complet + TIERS niveaux en zigzag. Le niveau le plus haut est du côté de l'entrée,
  // le plus bas du côté de l'escalier ; deux niveaux voisins se recouvrent toujours (on peut monter en sautant).
  genPlatforms(rnd, stairsRight) {
    const W = CONFIG.FLOOR_WIDTH, plats = [{ y: 0, x0: 0, x1: W, tier: 0 }];
    const [w0, w1] = CONFIG.PLATFORM_W, [m0, m1] = CONFIG.PLATFORM_M;
    for (let tier = CONFIG.TIERS; tier >= 1; tier--) {
      const left = ((CONFIG.TIERS - tier) % 2 === 0) === stairsRight;   // niveau du haut : côté de l'entrée
      const w = w0 + rnd() * (w1 - w0), m = m0 + rnd() * (m1 - m0);
      const x0 = left ? m : W - m - w;
      plats.push({ y: tier * CONFIG.PLATFORM_STEP, x0, x1: x0 + w, tier });
    }
    return plats.sort((a, b) => a.y - b.y);
  },

  // Disposition d'un étage : déterministe selon (seed, étage, mode). Les escaliers (au sol) alternent de côté.
  buildFloor(seed, floor, mode) {
    const key = `${seed}:${floor}:${mode}`;
    if (cache.key === key) return cache.value;
    const M = modeOf(mode), rnd = mulberry32(floorSeed(seed, floor));
    const k = M.floors - floor;                                   // profondeur (0 en haut)
    const depth = M.floors > 1 ? k / (M.floors - 1) : 0;          // 0 en haut, 1 en bas
    const boss = isBossFloor(M, floor);
    const ti = themeIndex(floor, M.floors);
    const stairsRight = floor % 2 === 0;
    const platforms = this.genPlatforms(rnd, stairsRight);
    const types = boss ? shuffle(rnd, PUZZLE_TYPES).slice(0, 3) : [this.schedule(seed, mode)[k]];
    const stages = types.map((t) => this.genStage(rnd, t, depth, boss, platforms));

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
    // Étage sombre : ni chauve-souris ni pointes (on ne les verrait pas), seulement les flammes qui éclairent.
    if (!boss && !dark && ti >= CONFIG.SPIKE_FROM_THEME) {                  // pointes sur une plateforme intermédiaire
      const items = stages.flatMap((s) => s.items || []);
      const cands = platforms.filter((p) => p.y > 0 && p.y < CONFIG.TIERS * CONFIG.PLATFORM_STEP);
      const p = cands[Math.floor(rnd() * cands.length)], x = p.x0 + 8 + rnd() * (p.x1 - p.x0 - 16), period = 2.6 + rnd() * 1.2;
      if (!items.some((it) => it.y === p.y && Math.abs(it.x - x) < 9)) hazards.push({ x, y: p.y, w: 8, period, on: 1.0, phase: rnd() * period, spike: true });
    }
    const enemies = [];
    if (!dark && ti >= CONFIG.ENEMY_FROM_THEME && (boss || floor <= M.floors - M.tutorial)) {   // jamais pendant le tutoriel
      const n = boss ? 1 : ti > CONFIG.ENEMY_FROM_THEME + 2 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const cands = platforms.filter((q) => q.y < CONFIG.TIERS * CONFIG.PLATFORM_STEP);     // pas sur la plateforme d'arrivée
        const p = cands[Math.floor(rnd() * cands.length)], [s0, s1] = CONFIG.ENEMY_SPEED;
        enemies.push({ y: p.y + CONFIG.ENEMY_FLY, x0: p.x0 + 4, x1: p.x1 - 4, speed: s0 + rnd() * (s1 - s0), phase: rnd() * 6.28 });
      }
    }
    let bonus = null;
    if (rnd() < CONFIG.BONUS_CHANCE) {                            // sablier caché sur une plateforme au hasard
      const p = platforms[Math.floor(rnd() * platforms.length)];
      const a = Math.max(CONFIG.BONUS_X[0], p.x0 + 2), b = Math.min(CONFIG.BONUS_X[1], p.x1 - 2);
      bonus = { x: b > a ? a + rnd() * (b - a) : (p.x0 + p.x1) / 2, y: p.y };
    }
    let loot = null;                                               // objet spécial (une seule fois par étage)
    if (!boss && floor <= M.floors - M.tutorial && rnd() < CONFIG.LOOT_CHANCE) {
      const p = platforms[Math.floor(rnd() * platforms.length)], kinds = dark ? ['lamp', 'lamp', 'boots', 'freeze'] : ['boots', 'freeze'];
      loot = { kind: kinds[Math.floor(rnd() * kinds.length)], x: (p.x0 + p.x1) / 2 + (rnd() - 0.5) * (p.x1 - p.x0 - 16), y: p.y };
    }
    const rule = !boss && floor <= M.floors - M.tutorial && rnd() < CONFIG.RULE_CHANCE ? CONFIG.RULES[Math.floor(rnd() * CONFIG.RULES.length)] : null;
    const value = {
      loot, rule, floor, mode, boss, dark, stages, hazards, enemies, bonus, platforms,
      stairsX: stairsRight ? CONFIG.STAIRS_RIGHT_X : CONFIG.STAIRS_LEFT_X,
      entryX: stairsRight ? CONFIG.STAIRS_LEFT_X : CONFIG.STAIRS_RIGHT_X,
      entryY: CONFIG.TIERS * CONFIG.PLATFORM_STEP,
    };
    cache = { key, value };
    return value;
  },

  layoutOf(run) { return this.buildFloor(run.seed, run.floor, run.mode); },

  // Le joueur est-il à portée de (x, y) ? (y = 0 par défaut)
  near(run, t) {
    return Math.abs(t.x - run.x) <= CONFIG.REACH && Math.abs((t.y || 0) - run.y) <= CONFIG.REACH_Y;
  },

  // Graphe des déplacements entre plateformes : marcher dans le vide (chute), ou sauter vers une plateforme plus haute.
  navEdges(L) {
    const P = L.platforms, W = CONFIG.FLOOR_WIDTH, edges = P.map(() => []);
    P.forEach((p, i) => {
      for (const side of [-1, 1]) {
        const x = side < 0 ? p.x0 - 1.5 : p.x1 + 1.5;
        if (x < 0 || x > W) continue;
        let q = -1;
        P.forEach((r, j) => { if (r.y < p.y && x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && (q < 0 || r.y > P[q].y)) q = j; });
        if (q >= 0) edges[i].push({ to: q, kind: 'drop', dir: side, x: side < 0 ? p.x0 : p.x1 });
      }
      P.forEach((q, j) => {
        const dy = q.y - p.y;
        if (dy <= 0 || dy > CONFIG.JUMP_UP_MAX) return;
        const lo = Math.max(p.x0, q.x0), hi = Math.min(p.x1, q.x1), gap = lo - hi;
        if (gap > CONFIG.JUMP_GAP_X) return;
        edges[i].push({ to: j, kind: 'up', dir: q.x0 + q.x1 > p.x0 + p.x1 ? 1 : -1, x: gap <= 0 ? (lo + hi) / 2 : (p.x1 < q.x0 ? p.x1 : p.x0) });
      });
    });
    return edges;
  },

  // Plateformes atteignables depuis la plateforme `from` (parcours en largeur).
  reachable(L, from) {
    const edges = this.navEdges(L), seen = new Set([from]), queue = [from];
    while (queue.length) for (const e of edges[queue.shift()]) if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    return seen;
  },

  // Plateforme sur laquelle se trouve (x, y), ou -1.
  platformAt(L, x, y) {
    let best = -1;
    L.platforms.forEach((p, i) => { if (x >= p.x0 - 0.5 && x <= p.x1 + 0.5 && p.y <= y + 0.5 && (best < 0 || p.y > L.platforms[best].y)) best = i; });
    return best;
  },

  // État d'un danger à l'instant t : 0 éteint, 1 avertissement, 2 actif.
  hazardState(h, t) {
    const p = (t + h.phase) % h.period;
    if (p < h.on) return 2;
    return h.period - p <= CONFIG.HAZARD_WARN_SEC ? 1 : 0;
  },

  // Position d'une chauve-souris à l'instant t (va-et-vient sinusoïdal, léger ondulement vertical).
  enemyPos(e, t) {
    return { x: e.x0 + (e.x1 - e.x0) * (0.5 + 0.5 * Math.sin(t * e.speed + e.phase)), y: e.y + 2 * Math.sin(t * 3 + e.phase) };
  },

  resetFloor(run) {
    run.stage = 0; run.taken = []; run.prog = 0;
    run.revealed = Array(CONFIG.REVEAL_SLOTS).fill(false);
    run.seen = false; run.bonus = false; run.loot = false; run.inv = 0;
  },

  // Place le joueur à l'entrée de l'étage courant, tout en haut.
  enterFloor(run) {
    const L = this.layoutOf(run);
    run.x = L.entryX; run.y = L.entryY; run.vy = 0; run.grounded = false; run.inv = 1.2;
    return L;
  },

  // Salle d'essai : une partie qui démarre à l'étage voulu. On cherche une graine qui donne l'énigme / la règle demandées.
  // opts : { type, rule } (facultatifs). Renvoie null si la combinaison est impossible.
  newPractice(mode, floor, opts = {}) {
    const M = modeOf(mode);
    if (floor < 1 || floor >= M.floors) return null;
    const boss = isBossFloor(M, floor);
    if (boss && opts.rule) return null;
    for (let seed = 1; seed <= 5000; seed++) {
      const L = this.buildFloor(seed, floor, mode);
      if (opts.type && !L.stages.some((s) => s.type === opts.type)) continue;
      if (opts.rule && L.rule !== opts.rule) continue;
      const run = this.newRun(seed, mode);
      run.floor = floor; run.practice = true;
      this.resetFloor(run); this.enterFloor(run);
      return run;
    }
    return null;
  },

  newRun(seed, mode = CONFIG.DEFAULT_MODE) {
    const m = CONFIG.MODES[mode] ? mode : CONFIG.DEFAULT_MODE, M = CONFIG.MODES[m];
    const run = {
      mode: m, seed: seed >>> 0, floor: M.floors, x: 0, y: 0, vy: 0, grounded: false, dir: 1, timeLeft: M.time, elapsed: 0,
      stage: 0, taken: [], prog: 0, revealed: [], seen: false, bonus: false, loot: false, fx: { boots: 0, freeze: 0, lamp: 0 }, vx: 0, inv: 0,
      hintT: 0, hints: 0, walk: 0, moving: false, status: 'playing',
    };
    this.resetFloor(run);
    this.enterFloor(run);
    return run;
  },

  // Un pas de physique : déplacement horizontal, saut, gravité, atterrissage sur les plateformes (par le dessus).
  // press : appui frais sur Saut (une seule fois par appui) ; held : bouton maintenu.
  physics(run, L, h, dir, press, held) {
    const target = dir * CONFIG.PLAYER_SPEED * (run.sp || 1);
    if (L.rule === 'ice' && run.grounded) run.vx = (run.vx || 0) + (target - (run.vx || 0)) * Math.min(1, CONFIG.ICE_GRIP * h);
    else run.vx = target;
    if (run.vx) run.x = clamp(run.x + run.vx * h, 0, CONFIG.FLOOR_WIDTH);
    if (press && run.grounded) { run.vy = CONFIG.JUMP_V; run.grounded = false; run.jumps = 1; run.cut = false; this.emit('jump', { x: run.x, y: run.y }); }
    else if (press && !run.grounded && !(run.jumps >= 2)) { run.vy = CONFIG.DOUBLE_JUMP_V; run.jumps = 2; run.cut = false; this.emit('jump', { x: run.x, y: run.y, air: true }); }
    if (!held && run.vy > 0 && !run.cut) { run.vy *= CONFIG.JUMP_CUT; run.cut = true; }   // saut variable
    const prev = run.y, vBefore = run.vy;
    run.vy -= CONFIG.GRAVITY * (L.rule === 'moon' ? CONFIG.MOON_GRAVITY : 1) * h;
    const ny = prev + run.vy * h;
    let land = null;
    if (run.vy <= 0) {
      for (const p of L.platforms) {
        if (run.x >= p.x0 - 0.5 && run.x <= p.x1 + 0.5 && p.y <= prev + 1e-6 && p.y >= ny - 1e-9 && (land === null || p.y > land)) land = p.y;
      }
    }
    if (land !== null) {
      if (!run.grounded && vBefore < -60) this.emit('land', { x: run.x, y: land, v: -vBefore });
      run.y = land; run.vy = 0; run.grounded = true; run.jumps = 0;
    }
    else { run.y = Math.min(CONFIG.WORLD_H, ny); run.grounded = false; }
  },

  update(run, dt, input) {
    if (!run || run.status !== 'playing') return;
    dt = Math.min(dt, CONFIG.DT_MAX);
    const M = modeOf(run.mode), layout = this.layoutOf(run);
    const dir = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * (layout.rule === 'mirror' ? -1 : 1);
    run.moving = dir !== 0;
    if (dir) { run.dir = dir; run.walk += dt; }
    run.stride = dir ? (run.stride || 0) + dt : 0;                 // élan après une marche continue
    run.sp = (run.stride > CONFIG.ELAN_AFTER ? CONFIG.ELAN_MULT : 1) * (run.fx.boots > 0 ? CONFIG.BOOTS_MULT : 1);
    let press = !!input.jump && !run.jumpHeld;
    run.jumpHeld = !!input.jump;
    for (let left = dt; left > 1e-9;) {
      const h = Math.min(left, CONFIG.PHYSICS_STEP);
      left -= h;
      this.physics(run, layout, h, dir, press, !!input.jump);
      press = false;
    }
    run.elapsed += dt;
    if (run.fx.freeze > 0) { run.fx.freeze = Math.max(0, run.fx.freeze - dt); if (!run.fx.freeze) this.emit('fxend', { kind: 'freeze' }); }
    else run.timeLeft -= dt;
    for (const k of ['boots', 'lamp']) if (run.fx[k] > 0) { run.fx[k] = Math.max(0, run.fx[k] - dt); if (!run.fx[k]) this.emit('fxend', { kind: k }); }
    if (run.hintT > 0) run.hintT = Math.max(0, run.hintT - dt);
    if (run.inv > 0) run.inv = Math.max(0, run.inv - dt);

    if (run.inv <= 0) {                                            // chauves-souris
      for (const e of layout.enemies) {
        const p = this.enemyPos(e, run.elapsed);
        if (Math.abs(p.x - run.x) <= CONFIG.ENEMY_HIT_X && Math.abs(p.y - (run.y + 5)) <= CONFIG.ENEMY_HIT_Y) {
          run.timeLeft -= CONFIG.ENEMY_PENALTY_SEC;
          run.inv = CONFIG.HAZARD_INV_SEC;
          run.x = clamp(run.x + (run.x >= p.x ? 1 : -1) * CONFIG.HAZARD_KNOCKBACK * 0.8, 0, CONFIG.FLOOR_WIDTH);
          this.emit('enemy', { x: run.x, y: run.y });
          break;
        }
      }
    }
    if (run.inv <= 0) {                                            // flammes et pointes (on peut sauter par-dessus)
      for (const h of layout.hazards) {
        const rel = run.y - (h.y || 0);
        if (rel < -1 || rel > CONFIG.HAZARD_HEIGHT) continue;
        if (this.hazardState(h, run.elapsed) === 2 && Math.abs(h.x - run.x) <= h.w / 2 + 1.5) {
          run.timeLeft -= CONFIG.HAZARD_PENALTY_SEC;
          run.inv = CONFIG.HAZARD_INV_SEC;
          run.x = clamp(run.x - run.dir * CONFIG.HAZARD_KNOCKBACK, 0, CONFIG.FLOOR_WIDTH);
          this.emit('hazard', { x: run.x, y: run.y });
          break;
        }
      }
    }
    if (layout.bonus && !run.bonus && this.near(run, layout.bonus)) {   // sablier caché
      run.bonus = true;
      run.timeLeft = Math.min(M.time, run.timeLeft + CONFIG.BONUS_TIME_SEC);
      this.emit('bonus', { x: layout.bonus.x, y: layout.bonus.y });
    }
    if (layout.loot && !run.loot && this.near(run, layout.loot)) {      // objet spécial ramassé
      run.loot = true; run.fx[layout.loot.kind] = CONFIG.LOOT_SEC[layout.loot.kind];
      this.emit('loot', { kind: layout.loot.kind, x: layout.loot.x, y: layout.loot.y });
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
