// Tests automatiques (Node, sans dépendance) : node tests/run.js
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS_DIR = join(ROOT, 'js');
const jsFiles = readdirSync(JS_DIR).filter((f) => f.endsWith('.js')).sort();
const load = (f) => import(pathToFileURL(join(JS_DIR, f)).href);

const results = [];
async function test(name, fn) {
  try { await fn(); results.push([true, name]); } catch (e) { results.push([false, name, e.message]); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

// --- Structure du projet -------------------------------------------------
await test('syntaxe : node --check sur tous les fichiers JS', () => {
  const files = [...jsFiles.map((f) => join(JS_DIR, f)), join(ROOT, 'sw.js'), join(ROOT, 'tests/run.js')];
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert(r.status === 0, `${f}\n${r.stderr}`);
  }
});

await test('imports : fichiers existants, jamais vers un module plus bas', () => {
  for (const f of jsFiles) {
    const src = readFileSync(join(JS_DIR, f), 'utf8');
    for (const m of src.matchAll(/from\s+'(\.\/[^']+)'/g)) {
      assert(existsSync(join(JS_DIR, m[1])), `${f} importe ${m[1]} introuvable`);
      assert(Number(m[1].slice(2)[0]) <= Number(f[0]), `${f} importe un module plus bas : ${m[1]}`);
    }
  }
});

await test('moteur : aucun accès DOM dans 5-engine*.js', () => {
  for (const f of jsFiles.filter((n) => n.startsWith('5-'))) {
    const src = readFileSync(join(JS_DIR, f), 'utf8');
    assert(!/\b(document|window|localStorage|alert)\b/.test(src), `${f} touche au DOM`);
  }
});

await test('taille : aucun fichier JS ne dépasse 600 lignes', () => {
  for (const f of jsFiles) {
    const n = readFileSync(join(JS_DIR, f), 'utf8').split('\n').length;
    assert(n <= 600, `${f} : ${n} lignes`);
  }
});

const { CONFIG } = await load('1-config.js');
const { ITEM_KINDS, LEVER_COLORS, THEMES, themeFor, themeIndex, PUZZLE_TYPES, PANEL_TYPES, WORDS } = await load('2-data.js');
const { state, Storage, normalizeRun, defaultState } = await load('3-state.js');
const { formatTime, mulberry32, dayNumber, shuffle } = await load('4-utils.js');
const { GameEngine } = await load('5-engine.js');
await load('5-engine-puzzles.js');
await load('5-engine-panels.js');
const { EffortBridge } = await load('6-bridge.js');

const MODES = Object.keys(CONFIG.MODES);
const SEEDS = [1, 7, 123456, 4294967295];

// --- Config et données ---------------------------------------------------
await test('config : valeurs cohérentes', () => {
  assert(CONFIG.MODES.normal.time === 2700 && CONFIG.MODES.court.time === 900, 'durées attendues');
  for (const m of MODES) {
    const M = CONFIG.MODES[m];
    assert(M.floors > M.bossEvery && M.bossEvery > 1, `${m} : étages / gardien`);
  }
  assert(CONFIG.EXTRA_KEY_CHANCE.every((c) => c >= 0 && c <= 1) && CONFIG.BONUS_CHANCE <= 1 && CONFIG.DARK_CHANCE <= 1, 'probabilités hors [0,1]');
  const room = CONFIG.ITEM_MAX_X - CONFIG.ITEM_MIN_X;
  assert(room >= CONFIG.ITEM_MIN_GAP * (CONFIG.ITEM_MAX_COUNT - 1), 'zone trop petite pour les objets');
  assert(CONFIG.STAIRS_LEFT_X + CONFIG.REACH < CONFIG.ITEM_MIN_X, 'objet à portée des escaliers (gauche)');
  assert(CONFIG.STAIRS_RIGHT_X - CONFIG.REACH > CONFIG.ITEM_MAX_X, 'objet à portée des escaliers (droite)');
  assert(LEVER_COLORS.length + 1 <= CONFIG.ITEM_MAX_COUNT, 'trop de leviers pour la zone');
  assert(CONFIG.HAZARD_ON_SEC + CONFIG.HAZARD_WARN_SEC < CONFIG.HAZARD_PERIOD[0], 'danger jamais éteint');
});

await test('données : objets, leviers et ambiances', () => {
  assert(['key', 'gem', 'part', 'plaque', 'seq', 'lever', 'bench'].every((k) => ITEM_KINDS[k]), 'type d\'objet');
  assert(LEVER_COLORS.length >= 5 && new Set(LEVER_COLORS.map((l) => l.symbol)).size === LEVER_COLORS.length, 'symboles de leviers');
  for (const m of MODES) {
    const T = CONFIG.MODES[m].floors;
    assert(themeFor(T, T) === THEMES[0] && themeFor(0, T) === THEMES[THEMES.length - 1], `${m} : bornes des thèmes`);
  }
});

await test('utils : formatTime, RNG, mélange, jour', () => {
  assert(formatTime(2700) === '45:00' && formatTime(59.2) === '01:00' && formatTime(-3) === '00:00', 'formatTime');
  assert(mulberry32(42)() === mulberry32(42)(), 'RNG non déterministe');
  assert(shuffle(mulberry32(1), [1, 2, 3, 4, 5]).sort().join('') === '12345', 'shuffle');
  assert(dayNumber(new Date(2026, 11, 12)) === 20261212, 'dayNumber');
});

// --- Génération des étages ----------------------------------------------
function fits(terms, answer) {                                      // la suite suit-elle une règle connue ?
  const t = terms, d = t.slice(1).map((v, i) => v - t[i]), q = t.slice(1).map((v, i) => v / t[i]);
  if (d.every((v) => v === d[0]) && answer === t.at(-1) + d[0]) return true;                      // arithmétique
  if (q.every((v) => v === q[0]) && answer === t.at(-1) * q[0]) return true;                      // géométrique
  if (d.slice(1).every((v, i) => v === d[i] + 1) && answer === t.at(-1) + d.at(-1) + 1) return true; // différences croissantes
  if (t.slice(2).every((v, i) => v === t[i] + t[i + 1]) && answer === t.at(-1) + t.at(-2)) return true; // Fibonacci
  const r = Math.sqrt(t[0]);
  return Number.isInteger(r) && t.every((v, i) => v === (r + i) ** 2) && answer === (r + t.length) ** 2;   // carrés
}
function checkPanelStage(st) {
  const panels = st.items.filter((i) => i.kind === 'panel');
  assert(panels.length === 1, 'un seul panneau par étape');
  if (st.type === 'simon') assert(st.seq.length >= CONFIG.SIMON_LEN[0] && st.seq.length <= CONFIG.SIMON_LEN[1] && st.seq.every((v) => v >= 0 && v < 4), 'simon');
  if (st.type === 'lamps') {
    assert(!st.grid.every(Boolean) && st.presses.length >= 1, 'lampes : déjà résolu');
    assert(st.presses.reduce((g, i) => GameEngine.lampsToggle(g, i), st.grid).every(Boolean), 'lampes : insoluble');
  }
  if (st.type === 'clock') {
    assert(st.answer.h >= 1 && st.answer.h <= 12 && st.answer.m >= 0 && st.answer.m < 60 && st.answer.m % 5 === 0, 'horloge : réponse');
    let m = st.text.match(/sur (\d+) h (\d+)\./), h, mm;
    if (m) { h = +m[1]; mm = +m[2]; } else {
      m = st.text.match(/Il est (\d+) h (\d+)\. Dans (.+?),/); assert(m, 'horloge : texte ' + st.text);
      const off = { 'un quart d\'heure': 15, 'une demi-heure': 30, 'trois quarts d\'heure': 45 }[m[3]] ?? parseInt(m[3], 10);
      const total = +m[1] * 60 + +m[2] + off; h = ((Math.floor(total / 60) + 11) % 12) + 1; mm = total % 60;
    }
    assert(h === st.answer.h && mm === st.answer.m, `horloge : « ${st.text} » ≠ ${st.answer.h}:${st.answer.m}`);
  }
  if (st.type === 'word') {
    assert(WORDS[st.word.length].includes(st.word) && st.letters.join('') !== st.word && [...st.letters].sort().join('') === [...st.word].sort().join(''), 'mot');
    assert(st.items.filter((i) => i.kind === 'rune').length === st.word.length, 'runes');
  }
  if (st.type === 'suite') assert(st.answer <= 99 && st.terms.length >= 4 && fits(st.terms, st.answer), `suite : ${st.terms} → ${st.answer}`);
}

const evalExpr = (t) => t.split('+').map((p) => p.split('×').reduce((a, n) => a * Number(n), 1)).reduce((a, b) => a + b, 0);

await test('étages : génération déterministe et valide (tous les modes)', () => {
  for (const mode of MODES) {
    const M = CONFIG.MODES[mode];
    for (const seed of SEEDS) {
      for (let floor = 1; floor <= M.floors; floor++) {
        const L = GameEngine.buildFloor(seed, floor, mode);
        const copy = JSON.parse(JSON.stringify(L));
        assert(JSON.stringify(GameEngine.buildFloor(seed, floor, mode)) === JSON.stringify(copy), 'non déterministe');
        const boss = floor < M.floors && floor % M.bossEvery === 0;
        assert(L.boss === boss && L.stages.length === (boss ? 3 : 1), `étage ${floor} : gardien`);
        assert(L.stairsX !== L.entryX, 'entrée = escalier');
        for (const st of L.stages) {
          assert(st.items.length <= CONFIG.ITEM_MAX_COUNT, 'trop d\'objets');
          assert(st.items.every((it) => it.x >= CONFIG.ITEM_MIN_X - 1e-9 && it.x <= CONFIG.ITEM_MAX_X + 1e-9), 'objet hors zone');
          assert(st.items.every((it) => L.platforms.some((p) => p.y === it.y && it.x >= p.x0 && it.x <= p.x1)), 'objet en l\'air');
          st.items.forEach((a, i) => st.items.forEach((b, j) => { if (i < j && a.y === b.y) assert(Math.abs(a.x - b.x) >= CONFIG.ITEM_MIN_GAP - 1e-9, 'objets trop proches'); }));
          assert(st.items.every((it) => GameEngine.reachable(L, 0).has(L.platforms.findIndex((p) => p.y === it.y && it.x >= p.x0 && it.x <= p.x1))), 'objet inaccessible depuis le sol');
          if (st.type === 'code') {
            assert(st.code.length === CONFIG.CODE_LEN && st.code.every((d) => d >= 0 && d <= 9), 'code');
            assert(st.items.every((it) => evalExpr(it.text) === st.code[it.pos]), `indice faux : ${st.items.map((i) => i.text)} → ${st.code}`);
          }
          if (st.type === 'levers') {
            const n = st.items.filter((i) => i.kind === 'lever').length;
            assert(new Set(st.seq).size === st.seq.length && st.seq.every((c) => c < n) && st.seq.length <= n, 'séquence');
            assert(st.items.filter((i) => i.kind === 'seq').length === 1, 'tableau de séquence');
          }
          if (PANEL_TYPES.includes(st.type)) checkPanelStage(st);
          if (st.type === 'combine') assert(st.items.filter((i) => i.kind === 'part').length === 2 && st.items.some((i) => i.kind === 'bench'), 'combine');
        }
      }
    }
  }
});

await test('difficulté : début tutoriel, puis tous les types d\'énigmes, dangers et étages sombres en profondeur', () => {
  const M = CONFIG.MODES.normal, seen = new Set();
  let hazardsEarly = 0, darkEarly = 0, darkLate = 0, hazardsLate = 0, bonus = 0;
  for (let seed = 1; seed <= 40; seed++) {
    for (let floor = M.floors; floor > 0; floor--) {
      const L = GameEngine.buildFloor(seed, floor, 'normal'), k = M.floors - floor, ti = themeIndex(floor, M.floors);
      if (k < M.tutorial) assert(L.stages.every((s) => s.type === 'keys'), 'tutoriel : seulement des clés');
      if (!L.boss) seen.add(L.stages[0].type);
      if (ti < CONFIG.HAZARD_FROM_THEME) hazardsEarly += L.hazards.filter((h) => !h.spike).length; else hazardsLate += L.hazards.length;
      if (ti < CONFIG.DARK_FROM_THEME) darkEarly += L.dark ? 1 : 0; else darkLate += L.dark ? 1 : 0;
      if (L.bonus) bonus++;
    }
  }
  assert(['keys', ...PUZZLE_TYPES].every((t) => seen.has(t)), `types vus : ${[...seen]}`);
  assert(hazardsEarly === 0 && hazardsLate > 0 && darkEarly === 0 && darkLate > 0 && bonus > 0, 'dangers / obscurité / bonus mal répartis');
});

await test('plateformes : zigzag valide, entrée en haut, tout est atteignable', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      for (let floor = CONFIG.MODES[mode].floors; floor > 0; floor--) {
        const L = GameEngine.buildFloor(seed, floor, mode), P = L.platforms;
        assert(P.length === CONFIG.TIERS + 1 && P[0].y === 0 && P[0].x0 === 0 && P[0].x1 === CONFIG.FLOOR_WIDTH, 'sol');
        for (let i = 1; i < P.length; i++) {
          assert(P[i].y - P[i - 1].y === CONFIG.PLATFORM_STEP, 'écart entre niveaux');
          assert(P[i].x0 >= 0 && P[i].x1 <= CONFIG.FLOOR_WIDTH, 'plateforme hors du monde');
          if (i > 1) assert(Math.min(P[i].x1, P[i - 1].x1) - Math.max(P[i].x0, P[i - 1].x0) >= 10, `niveaux ${i - 1}/${i} sans recouvrement`);
        }
        const top = P[P.length - 1];
        assert(L.entryY === top.y && L.entryX >= top.x0 && L.entryX <= top.x1, 'entrée hors de la plateforme du haut');
        assert((top.x0 + top.x1) / 2 < CONFIG.FLOOR_WIDTH / 2 === (L.entryX < CONFIG.FLOOR_WIDTH / 2), 'plateforme du haut du mauvais côté');
        assert(GameEngine.reachable(L, P.length - 1).size === P.length && GameEngine.reachable(L, 0).size === P.length, 'plateforme inaccessible');
        assert((P[1].x0 + P[1].x1) / 2 < CONFIG.FLOOR_WIDTH / 2 === (L.stairsX < CONFIG.FLOOR_WIDTH / 2), 'premier niveau loin de l\'escalier');
      }
    }
  }
});

await test('physique : saut, gravité, atterrissage par le dessus, plateformes à sens unique', () => {
  const f = findFloor('keys'), L = f.L, P = L.platforms;
  const settle = (run) => { for (let i = 0; i < 600; i++) GameEngine.update(run, 1 / 60, {}); };
  // 1. à l'arrivée on est en haut, posé sur la plateforme
  let run = runAt(f); settle(run);
  assert(run.grounded && run.y === L.entryY, 'arrivée en haut');
  // 2. hauteur du saut
  run = runAt(f); run.x = 50; run.y = 0; run.vy = 0; run.grounded = false; settle(run);
  assert(run.y === 0 && run.grounded, 'posé au sol');
  let top = 0;
  for (let i = 0; i < 120; i++) { GameEngine.update(run, 1 / 60, { jump: i < 60 }); top = Math.max(top, run.y); }
  const apex = CONFIG.JUMP_V ** 2 / (2 * CONFIG.GRAVITY);
  assert(Math.abs(top - apex) < 2 && apex > CONFIG.PLATFORM_STEP && apex < 2 * CONFIG.PLATFORM_STEP, `hauteur du saut ${top.toFixed(1)} (attendu ≈ ${apex.toFixed(1)})`);
  // 3. saut depuis le sol sous le niveau 1 : on traverse la plateforme par en dessous et on se pose dessus
  run = runAt(f); run.x = (P[1].x0 + P[1].x1) / 2; run.y = 0; run.vy = 0; run.grounded = true;
  for (let i = 0; i < 120; i++) GameEngine.update(run, 1 / 60, { jump: i < 60 });
  assert(run.grounded && run.y === P[1].y, `atterrissage sur le niveau 1 (y=${run.y})`);
  // 4. le niveau 2 est hors de portée d'un saut depuis le sol
  run = runAt(f); run.x = (P[2].x0 + P[2].x1) / 2; run.y = 0; run.grounded = true;
  for (let i = 0; i < 120; i++) GameEngine.update(run, 1 / 60, { jump: i < 60 });          // bouton maintenu = un seul saut
  assert(run.y <= P[1].y, 'saut trop haut');
  // 4b. double saut : un appui en l'air, un seul ; saut coupé si on relâche tôt ; élan
  run = runAt(f); run.x = (P[2].x0 + P[2].x1) / 2; run.y = 0; run.grounded = true; let top2 = 0;
  for (let i = 0; i < 200; i++) { GameEngine.update(run, 1 / 60, { jump: i < 40 || (i >= 44 && i < 70) }); top2 = Math.max(top2, run.y); }
  assert(top2 > apex + 8, `double saut ${top2.toFixed(1)}`);
  run = runAt(f); run.x = 50; run.y = 0; run.grounded = true; let topC = 0;
  for (let i = 0; i < 90; i++) { GameEngine.update(run, 1 / 60, { jump: i < 2 }); topC = Math.max(topC, run.y); }
  assert(topC < apex * 0.6, `saut court ${topC.toFixed(1)}`);
  run = runAt(f); run.x = 20; run.y = 0; run.grounded = true;
  for (let i = 0; i < 120; i++) GameEngine.update(run, 1 / 60, { right: true });
  assert(run.sp === CONFIG.ELAN_MULT, 'élan');
  // 5. marcher dans le vide fait tomber sur la plateforme du dessous
  run = runAt(f); settle(run);
  const dir = L.entryX < 50 ? 1 : -1;
  for (let i = 0; i < 1500 && run.y === L.entryY; i++) GameEngine.update(run, 1 / 60, dir > 0 ? { right: true } : { left: true });
  assert(run.y < L.entryY, 'pas de chute au bord');
  for (let i = 0; i < 300; i++) GameEngine.update(run, 1 / 60, {});
  assert(run.grounded && P.some((p) => p.y === run.y) && run.y < L.entryY, 'atterrissage après la chute');
  // 6. les objets d'un autre niveau ne sont pas à portée
  const it = f.L.stages[0].items[0];
  run = runAt(f); run.x = it.x; run.y = it.y + CONFIG.PLATFORM_STEP; run.grounded = true;
  assert(GameEngine.interact(run) === 'nothing', 'objet utilisable depuis un autre niveau');
});

await test('programme : jamais deux étages de suite avec la même énigme, tous les types utilisés', () => {
  for (const mode of MODES) {
    const M = CONFIG.MODES[mode], seen = new Set();
    for (let seed = 1; seed <= 80; seed++) {
      const sched = GameEngine.schedule(seed, mode);
      assert(sched.length === M.floors, 'longueur du programme');
      sched.forEach((t, k) => {
        if (k < M.tutorial) assert(t === 'keys', 'tutoriel');
        if (k > M.tutorial && t !== 'boss' && sched[k - 1] !== 'boss') assert(t !== sched[k - 1], `${mode} graine ${seed} : « ${t} » deux fois de suite (profondeur ${k})`);
        seen.add(t);
      });
      for (let floor = M.floors; floor > 0; floor--) {
        const L = GameEngine.buildFloor(seed, floor, mode), types = L.stages.map((s) => s.type);
        if (L.boss) assert(new Set(types).size === 3, `gardien : types distincts (${types})`);
        else assert(types[0] === sched[M.floors - floor], 'étage ≠ programme');
      }
    }
    assert(mode === 'court' || PUZZLE_TYPES.every((t) => seen.has(t)), `${mode} : types manquants`);
  }
});

// --- Joueur automatique --------------------------------------------------
// Joue en connaissant tout (déplacement + réponses exactes). Temps de réflexion humain estimé par type d'énigme.
const THINK = { keys: 2, code: 25, levers: 15, combine: 6, simon: 18, lamps: 35, clock: 25, word: 30, suite: 20 };
const ANSWER = { simon: (st) => st.seq, lamps: (st) => st.presses, clock: (st) => st.answer, word: (st) => st.word, suite: (st) => st.answer };
function bot(seed, mode) {
  const run = GameEngine.newRun(seed, mode), dt = CONFIG.PHYSICS_STEP;
  let guard = 0, think = 0, jumpHold = 0, airTo = null, input = { left: false, right: false, jump: false };
  const toward = (x) => { input.left = x < run.x; input.right = x > run.x; };
  const path = (edges, from, to) => {                              // plus court chemin de plateformes (largeur d'abord)
    const prev = new Map([[from, null]]), queue = [from];
    while (queue.length && !prev.has(to)) { const c = queue.shift(); for (const e of edges[c]) if (!prev.has(e.to)) { prev.set(e.to, { from: c, e }); queue.push(e.to); } }
    let cur = to, first = null;
    while (prev.get(cur)) { first = prev.get(cur).e; cur = prev.get(cur).from; }
    return first;
  };
  while (run.status === 'playing' && guard++ < 4e6) {
    const L = GameEngine.layoutOf(run), t = GameEngine.nextTarget(run), ti = GameEngine.platformAt(L, t.x, t.y);
    let act = false;
    if (run.grounded) {
      const ci = GameEngine.platformAt(L, run.x, run.y);
      input = { left: false, right: false, jump: false };
      if (ci === ti) { if (Math.abs(t.x - run.x) > CONFIG.REACH * 0.5) toward(t.x); else act = true; }
      else {
        const e = path(GameEngine.navEdges(L), ci, ti);
        if (e.kind === 'drop') { input.left = e.dir < 0; input.right = e.dir > 0; }
        else if (Math.abs(run.x - e.x) > 1) toward(e.x);
        else { jumpHold = 45; airTo = L.platforms[e.to]; input.left = e.dir < 0; input.right = e.dir > 0; }
      }
    } else if (airTo && run.x >= airTo.x0 + 3 && run.x <= airTo.x1 - 3) { input.left = input.right = false; }   // au-dessus de la cible : on se laisse tomber
    input.jump = jumpHold-- > 0;
    if (L.rule === 'mirror') GameEngine.update(run, dt, { ...input, left: input.right, right: input.left });
    else GameEngine.update(run, dt, input);
    if (act && run.status === 'playing') {
      const st = GameEngine.layoutOf(run).stages[run.stage], stage0 = run.stage, floor0 = run.floor;
      const r = GameEngine.interact(run);
      if (r === 'keypad') GameEngine.submitCode(run, st.code);
      else if (r === 'panel') GameEngine.submitPanel(run, ANSWER[st.type](st));
      if (st && run.floor === floor0 && run.stage !== stage0) think += THINK[st.type];
    }
  }
  return { run, think, total: run.elapsed + think };
}

await test('partie : un joueur parfait gagne chaque mode avec de la marge', () => {
  const log = [];
  for (const mode of MODES) {
    const M = CONFIG.MODES[mode], { run, total } = bot(2024, mode);
    assert(run.status === 'won' && run.floor === 0, `${mode} : statut ${run.status}, étage ${run.floor}`);
    assert(total < M.time * 0.6, `${mode} : trop long pour un joueur parfait (${formatTime(total)})`);
    assert(total > M.time * 0.15, `${mode} : trop court (${formatTime(total)}) — jeu trop facile`);
    log.push(`${mode} ${formatTime(total)}/${formatTime(M.time)}`);
  }
  console.log(`   (joueur parfait, réflexion comprise : ${log.join(' · ')})`);
});

await test('partie : sans rien faire, on perd à la fin du temps', () => {
  const run = GameEngine.newRun(5, 'court');
  let lost = false;
  GameEngine.on('lost', () => { lost = true; });
  for (let i = 0; i < 20000 && run.status === 'playing'; i++) GameEngine.update(run, 0.1, {});
  assert(run.status === 'lost' && run.timeLeft === 0 && lost, 'défaite non déclenchée');
});

// --- Énigmes en détail ---------------------------------------------------
function findFloor(type, mode = 'normal', boss = false) {
  for (let seed = 1; seed < 500; seed++) {
    for (let floor = CONFIG.MODES[mode].floors - 1; floor > 0; floor--) {
      const L = GameEngine.buildFloor(seed, floor, mode);
      if (L.boss === boss && L.stages[0].type === type && L.hazards.length === 0) return { seed, floor, L };
    }
  }
  throw new Error('étage introuvable : ' + type);
}
function runAt({ seed, floor }, mode = 'normal') {
  const run = GameEngine.newRun(seed, mode);
  run.floor = floor; GameEngine.resetFloor(run);
  run.x = GameEngine.layoutOf(run).entryX;
  return run;
}
const goto = (run, t) => { if (typeof t === 'object') { run.x = t.x; run.y = t.y || 0; } else { run.x = t; run.y = 0; } run.vy = 0; };

await test('énigme leviers : bon ordre ouvre, mauvais levier remet à zéro avec pénalité', () => {
  const f = findFloor('levers'), run = runAt(f), st = f.L.stages[0];
  const lever = (c) => f.L.stages[0].items.find((i) => i.kind === 'lever' && i.c === c);
  const wrong = st.items.find((i) => i.kind === 'lever' && i.c !== st.seq[0]);
  goto(run, lever(st.seq[0])); GameEngine.interact(run);
  assert(run.prog === 1, 'bon levier');
  const t0 = run.timeLeft; goto(run, wrong); GameEngine.interact(run);
  assert(run.prog === 0 && run.timeLeft === t0 - CONFIG.WRONG_LEVER_PENALTY_SEC, 'mauvais levier');
  for (const c of st.seq) { goto(run, lever(c)); GameEngine.interact(run); }
  assert(run.stage === 1, 'séquence complète');
});

await test('énigme cadenas : indices, mauvais code pénalisé, bon code ouvre', () => {
  const f = findFloor('code'), run = runAt(f), st = f.L.stages[0];
  assert(GameEngine.codeClues(run).every((c) => c === null), 'indices déjà visibles');
  goto(run, st.items[0]); GameEngine.interact(run);
  assert(GameEngine.codeClues(run)[st.items[0].pos] === st.items[0].text, 'indice lu');
  goto(run, f.L.stairsX);
  assert(GameEngine.interact(run) === 'keypad', 'cadenas non ouvert à l\'escalier');
  const t0 = run.timeLeft, bad = st.code.map((d) => (d + 1) % 10);
  assert(GameEngine.submitCode(run, bad) === false && run.timeLeft === t0 - CONFIG.WRONG_CODE_PENALTY_SEC, 'mauvais code');
  assert(GameEngine.submitCode(run, st.code) && run.stage === 1, 'bon code');
});

await test('énigme combinaison : il faut les deux pièces avant l\'établi', () => {
  const f = findFloor('combine'), run = runAt(f), st = f.L.stages[0];
  const parts = st.items.map((it, i) => ({ ...it, i })).filter((it) => it.kind === 'part'), bench = st.items.find((it) => it.kind === 'bench');
  goto(run, bench);
  assert(GameEngine.interact(run) === 'need' && run.stage === 0, 'établi sans pièces');
  goto(run, parts[0]); GameEngine.interact(run);
  goto(run, bench);
  assert(GameEngine.interact(run) === 'need', 'établi avec une seule pièce');
  goto(run, parts[1]); GameEngine.interact(run);
  goto(run, bench);
  assert(GameEngine.interact(run) === 'craft' && run.stage === 1, 'fabrication');
  goto(run, f.L.stairsX);
  assert(GameEngine.interact(run) === 'descend', 'escalier ouvert');
});

await test('HUD : progress() fonctionne pour chaque type d\'énigme, sur tous les étages', () => {
  for (const mode of MODES) {
    for (let floor = CONFIG.MODES[mode].floors; floor > 0; floor--) {
      const run = GameEngine.newRun(9, mode); run.floor = floor; GameEngine.resetFloor(run);
      const L = GameEngine.layoutOf(run);
      for (let s = 0; s <= L.stages.length; s++) {
        run.stage = s;
        const p = GameEngine.progress(run);
        assert(typeof p.label === 'string' && /^(\d+\/\d+|Ouvert)$/.test(p.text), `progress(${mode} ${floor} étape ${s}) = ${JSON.stringify(p)}`);
      }
    }
  }
});

await test('version : numéro affiché dans le menu', () => {
  assert(/^\d+\.\d+\.\d+$/.test(CONFIG.VERSION), 'CONFIG.VERSION');
  assert(readFileSync(join(JS_DIR, '8-ui.js'), 'utf8').includes('CONFIG.VERSION'), 'version non affichée');
});

await test('énigmes à panneau : mauvaise réponse pénalisée, bonne réponse ouvre', () => {
  const WRONG = { simon: (st) => st.seq.map((v) => (v + 1) % 4), lamps: () => [], clock: (st) => ({ h: (st.answer.h % 12) + 1, m: st.answer.m }), word: () => 'XXXX', suite: (st) => st.answer + 1 };
  for (const type of PANEL_TYPES) {
    const f = findFloor(type), run = runAt(f), st = f.L.stages[0];
    let data = null;
    GameEngine.on('panel', (d) => { data = d; });
    for (const it of st.items.filter((i) => i.kind === 'note' || i.kind === 'rune')) { goto(run, it); GameEngine.interact(run); }
    goto(run, st.items.find((i) => i.kind === 'panel'));
    assert(GameEngine.interact(run) === 'panel' && data && data.game === type, `${type} : panneau non ouvert`);
    if (type === 'word') assert(data.letters.every(Boolean) && data.length === st.word.length, 'mot : runes lues');
    if (type === 'clock') assert(data.note === st.text, 'horloge : parchemin lu');
    const t0 = run.timeLeft;
    assert(GameEngine.submitPanel(run, WRONG[type](st)) === false && run.timeLeft === t0 - CONFIG.PANEL_PENALTY_SEC, `${type} : mauvaise réponse`);
    assert(GameEngine.submitPanel(run, ANSWER[type](st)) === true && run.stage === 1, `${type} : bonne réponse`);
  }
});

await test('gardien : trois énigmes à la suite avant l\'escalier', () => {
  const f = findFloor('code', 'court', true) || null;
  assert(f.L.boss && f.L.stages.length === 3, 'salle de gardien');
});

await test('escalier verrouillé, objet unique ramassé une seule fois', () => {
  const f = findFloor('keys'), run = runAt(f);
  goto(run, f.L.stairsX);
  assert(GameEngine.interact(run) === 'locked' && run.floor === f.floor, 'escalier ouvert trop tôt');
  const it = f.L.stages[0].items[0]; goto(run, it);
  assert(GameEngine.interact(run) === 'step' && (run.taken.length === 1 || run.stage === 1), 'ramassage');
});

await test('ennemis et pointes : chauve-souris pénalise, pointes sur plateforme, jamais au tutoriel', () => {
  const M = CONFIG.MODES.normal; let bats = 0, spikes = 0, found = null;
  for (let seed = 1; seed <= 30; seed++) for (let floor = M.floors; floor > 0; floor--) {
    const L = GameEngine.buildFloor(seed, floor, 'normal'), k = M.floors - floor;
    if (k < M.tutorial) assert(!L.enemies.length && !L.hazards.length, 'danger pendant le tutoriel');
    if (L.dark) assert(!L.enemies.length && !L.hazards.some((h) => h.spike), 'danger invisible sur un étage sombre');
    if (L.enemies.length) assert(L.enemies.every((e) => e.y < CONFIG.TIERS * CONFIG.PLATFORM_STEP + CONFIG.ENEMY_FLY), 'chauve-souris sur la plateforme d\'arrivée');
    bats += L.enemies.length; spikes += L.hazards.filter((h) => h.spike).length;
    for (const h of L.hazards) if (h.spike) assert(L.platforms.some((p) => p.y === h.y && h.x > p.x0 && h.x < p.x1), 'pointes dans le vide');
    if (!found && L.enemies.length) found = { seed, floor, L };
  }
  assert(bats > 0 && spikes > 0 && found, 'ni chauves-souris ni pointes');
  const run = runAt(found), e = found.L.enemies[0];
  run.timeLeft = 1000; run.inv = 0; run.elapsed = 1;
  const p = GameEngine.enemyPos(e, run.elapsed); run.x = p.x; run.y = p.y - 5; run.grounded = true;
  let hit = false; GameEngine.on('enemy', () => { hit = true; });
  const before = run.timeLeft; GameEngine.update(run, 0.001, {});
  assert(hit && run.timeLeft < before - CONFIG.ENEMY_PENALTY_SEC + 1 && run.inv > 0, 'chauve-souris sans effet');
});

await test('objets spéciaux et règles d\'étage : gel, bottes, glace, lune, miroir', () => {
  const M = CONFIG.MODES.normal, byKind = {}, byRule = {};
  for (let seed = 1; seed <= 60; seed++) for (let floor = M.floors; floor > 0; floor--) {
    const L = GameEngine.buildFloor(seed, floor, 'normal');
    if (L.loot) { byKind[L.loot.kind] ||= { seed, floor, L }; assert(L.platforms.some((p) => p.y === L.loot.y), 'objet dans le vide'); }
    if (L.rule) { byRule[L.rule] ||= { seed, floor, L }; assert(!L.boss, 'règle sur un gardien'); }
  }
  for (const k of ['boots', 'freeze', 'lamp']) assert(byKind[k], `objet ${k} jamais généré`);
  for (const r of CONFIG.RULES) assert(byRule[r], `règle ${r} jamais générée`);
  const f = byKind.freeze, run = runAt(f); run.timeLeft = 500; run.x = f.L.loot.x; run.y = f.L.loot.y; run.grounded = true;
  GameEngine.update(run, 0.01, {}); assert(run.fx.freeze > 11 && run.loot, 'gel non ramassé');
  const t0 = run.timeLeft; GameEngine.update(run, 1, {}); assert(run.timeLeft === t0, 'le chrono continue pendant le gel');
  const b = byKind.boots, r2 = runAt(b); r2.x = b.L.loot.x; r2.y = b.L.loot.y; r2.grounded = true;
  GameEngine.update(r2, 0.01, {}); GameEngine.update(r2, 0.01, { right: true }); assert(r2.sp >= CONFIG.BOOTS_MULT, 'bottes sans effet');
  const mi = byRule.mirror, r3 = runAt(mi); r3.x = 50; r3.y = mi.L.entryY; r3.grounded = true; r3.status = 'playing';
  GameEngine.update(r3, 0.1, { right: true }); assert(r3.x < 50, 'miroir : droite doit aller à gauche');
  const ic = byRule.ice, r4 = runAt(ic); r4.x = 50; r4.y = 0; r4.grounded = true; r4.vx = 0;
  GameEngine.update(r4, 0.05, { right: true }); const v1 = r4.vx; for (let i = 0; i < 60; i++) GameEngine.update(r4, 1 / 60, { right: true });
  assert(v1 < r4.vx && r4.vx <= CONFIG.PLAYER_SPEED * 1.3 + 0.1, 'glace : accélération progressive');
});

await test('salle d\'essai : étage, énigme et règle choisis, jamais sauvegardée', () => {
  const run = GameEngine.newPractice('normal', 12, { type: 'lamps' });
  assert(run && run.practice && run.floor === 12 && GameEngine.layoutOf(run).stages.some((s) => s.type === 'lamps'), 'énigme demandée absente');
  const r2 = GameEngine.newPractice('normal', 15, { rule: 'ice' });
  assert(r2 && GameEngine.layoutOf(r2).rule === 'ice', 'règle demandée absente');
  assert(GameEngine.newPractice('normal', 20, { rule: 'ice' }) === null, 'règle sur gardien refusée');
  assert(GameEngine.newPractice('normal', 30) === null && GameEngine.newPractice('normal', 0) === null, 'étages invalides refusés');
  const mem = {}; globalThis.localStorage = { setItem: (k, v) => { mem[k] = v; }, getItem: (k) => mem[k] ?? null };
  state.run = run; state.stash = null;
  Storage.save(); const saved = JSON.parse(globalThis.localStorage.getItem(CONFIG.SAVE_KEY));
  assert(saved.run === null || !saved.run.practice, 'un essai a été sauvegardé');
  state.run = null; delete globalThis.localStorage;
});

await test('dangers et bonus : flammes pénalisent, sablier ajoute du temps', () => {
  let found = null;
  for (let seed = 1; seed < 200 && !found; seed++) {
    for (let floor = 1; floor < 15; floor++) {
      const L = GameEngine.buildFloor(seed, floor, 'normal');
      if (L.hazards.some((h) => !h.spike) && L.bonus) { found = { seed, floor, L }; break; }
    }
  }
  assert(found, 'aucun étage avec danger + bonus');
  const run = runAt(found), h = found.L.hazards.find((q) => !q.spike);
  run.elapsed = 0.01; run.timeLeft = 1000;
  // se placer dans une flamme active
  while (GameEngine.hazardState(h, run.elapsed) !== 2) run.elapsed += 0.05;
  run.x = h.x; run.y = 0; run.bonus = true;
  let hit = false; GameEngine.on('hazard', () => { hit = true; });
  const before = run.timeLeft; GameEngine.update(run, 0.01, {});
  assert(hit && run.timeLeft < before - CONFIG.HAZARD_PENALTY_SEC + 1 && run.inv > 0, 'flamme sans effet');
  const t1 = run.timeLeft; GameEngine.update(run, 0.01, {});
  assert(run.timeLeft > t1 - 0.5, 'invulnérabilité absente');
  const run2 = runAt(found); run2.timeLeft = 100; run2.x = found.L.bonus.x; run2.y = found.L.bonus.y;
  GameEngine.update(run2, 0.01, {});
  assert(run2.bonus && run2.timeLeft > 100 + CONFIG.BONUS_TIME_SEC - 1, 'sablier sans effet');
});

await test('étoiles : 3 / 2 / 1 selon temps et indices', () => {
  const r = (frac, hints) => ({ mode: 'normal', elapsed: CONFIG.MODES.normal.time * frac, hints });
  assert(GameEngine.stars(r(0.3, 0)) === 3 && GameEngine.stars(r(0.3, 9)) === 2 && GameEngine.stars(r(0.7, 0)) === 2 && GameEngine.stars(r(0.95, 0)) === 1, 'étoiles');
});

await test('indice : passe par EffortBridge, coûte du temps et pointe un objectif', () => {
  const run = GameEngine.newRun(3), before = run.timeLeft;
  const ok = EffortBridge.requestAction('hint', 1, () => GameEngine.applyHint(run));
  assert(ok && run.hintT > 0 && run.timeLeft === before - CONFIG.HINT_PENALTY_SEC, 'indice');
  const t = GameEngine.nextTarget(run);
  assert(t && Number.isFinite(t.x), 'objectif');
});

// --- Sauvegarde ----------------------------------------------------------
await test('sauvegarde : migration, valeurs sûres, export/import', () => {
  assert(JSON.stringify(Storage.migrate(null)) === JSON.stringify(defaultState()), 'null → défaut');
  assert(Storage.migrate('abc').run === null, 'texte → défaut');
  const v1 = Storage.migrate({ v: 1, best: { wins: 3, lowestFloor: 10 }, run: { floor: 5, done: [0] }, settings: { sound: false } });
  assert(v1.v === CONFIG.SAVE_VERSION && v1.run === null && v1.best.normal.wins === 0 && v1.settings.sound === false, 'migration v1 → actuelle');
  const v2 = Storage.migrate({ v: 2, run: { floor: 40 }, best: { normal: { wins: 5, lowestFloor: 3 } }, scores: { normal: [{ time: 10 }] }, settings: { music: false, tutorialDone: true } });
  assert(v2.v === CONFIG.SAVE_VERSION && v2.run === null && v2.best.normal.wins === 0 && v2.scores.normal.length === 0 && v2.settings.music === false && v2.settings.tutorialDone === true, 'migration v2 → v3');
  const v0 = Storage.migrate({ best: { wins: 3 } });
  assert(v0.v === CONFIG.SAVE_VERSION && v0.best.court.lowestFloor === CONFIG.MODES.court.floors, 'sauvegarde sans version');
  const v3 = Storage.migrate({ v: 3, run: { floor: 5, x: 20 }, best: { normal: { wins: 4, lowestFloor: 2, stars: 3, bestTime: 900 } } });
  assert(v3.v === CONFIG.SAVE_VERSION && v3.run === null && v3.best.normal.wins === 4 && v3.best.normal.bestTime === 900, 'migration v3 → v4 (records conservés)');
  const bad = normalizeRun({ mode: 'zzz', floor: -5, x: 9999, timeLeft: 'x', taken: [1, 'a', -2, 99], revealed: [1, 0], status: 'zzz', stage: 50 });
  assert(bad.mode === 'normal' && bad.floor === 0 && bad.x === CONFIG.FLOOR_WIDTH && bad.timeLeft === CONFIG.MODES.normal.time, 'normalizeRun (bornes)');
  assert(bad.taken.length === 1 && bad.revealed.length === CONFIG.REVEAL_SLOTS && bad.revealed[0] === true && bad.stage === 3 && bad.status === 'playing', 'normalizeRun (listes)');
  state.run = GameEngine.newRun(11, 'court'); state.best.court.wins = 2;
  state.scores.court = [{ time: 400, stars: 3, day: 0 }, { time: 300, stars: 2, day: 0 }];
  const code = Storage.exportCode();
  state.run = null; state.best.court.wins = 0; state.scores.court = [];
  assert(Storage.importCode(code) && state.best.court.wins === 2 && state.run.seed === 11 && state.run.mode === 'court', 'aller-retour export/import');
  assert(state.scores.court[0].time === 300, 'scores triés');
  assert(Storage.importCode('pas un code') === false, 'code invalide accepté');
});

// --- PWA -----------------------------------------------------------------
await test('PWA : sw.js liste tous les fichiers, manifest et icônes valides', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert(/CACHE_NAME = '[^']+-v\d+'/.test(sw), 'CACHE_NAME');
  assert(sw.includes("cache: 'reload'") && sw.includes("cache: 'no-cache'"), 'sw.js doit contourner le cache HTTP');
  const listed = [...sw.match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const f of listed) if (f !== './') assert(existsSync(join(ROOT, f)), `${f} listé mais absent`);
  const required = ['./index.html', './styles.css', './manifest.json', ...jsFiles.map((f) => `./js/${f}`)];
  for (const f of required) assert(listed.includes(f), `${f} absent de sw.js FILES`);
  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
  for (const i of manifest.icons) { assert(existsSync(join(ROOT, i.src)), `${i.src} absent`); assert(listed.includes('./' + i.src), `${i.src} absent de sw.js`); }
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="((?!https?:)[^"#]+)"/g)) assert(existsSync(join(ROOT, m[1])), `index.html référence ${m[1]} introuvable`);
});

await test('HTML : chaque id utilisé par le JS existe dans index.html', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  for (const f of jsFiles.filter((n) => n.startsWith('8-') || n === '9-main.js')) {
    const src = readFileSync(join(JS_DIR, f), 'utf8');
    for (const m of src.matchAll(/(?:\$|getElementById|hold|tap)\('([a-z][a-z0-9-]+)'/g)) assert(ids.has(m[1]), `${f} : id #${m[1]} absent de index.html`);
    for (const m of src.matchAll(/'((?:screen|btn|hud|dialog|toast|menu|end|pause|seq|tuto|code|keypad|scores|save|clues)-[a-z0-9-]+)'/g)) assert(ids.has(m[1]), `${f} : id #${m[1]} absent de index.html`);
  }
});

// Bilan
let failed = 0;
for (const [ok, name, err] of results) {
  console.log(`${ok ? '✓' : '✗'} ${name}`);
  if (!ok) { failed++; console.log(`   → ${err}`); }
}
console.log(`\n${results.length - failed}/${results.length} tests OK`);
process.exit(failed ? 1 : 0);
