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
const { ITEM_KINDS, LEVER_COLORS, THEMES, themeFor, themeIndex } = await load('2-data.js');
const { state, Storage, normalizeRun, defaultState } = await load('3-state.js');
const { formatTime, mulberry32, dayNumber, shuffle } = await load('4-utils.js');
const { GameEngine } = await load('5-engine.js');
await load('5-engine-puzzles.js');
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
          const xs = st.items.map((i) => i.x).sort((a, b) => a - b);
          assert(xs.every((x) => x >= CONFIG.ITEM_MIN_X - 1e-9 && x <= CONFIG.ITEM_MAX_X + 1e-9), 'objet hors zone');
          for (let i = 1; i < xs.length; i++) assert(xs[i] - xs[i - 1] >= CONFIG.ITEM_MIN_GAP - 1e-9, 'objets trop proches');
          if (st.type === 'code') {
            assert(st.code.length === CONFIG.CODE_LEN && st.code.every((d) => d >= 0 && d <= 9), 'code');
            assert(st.items.every((it) => evalExpr(it.text) === st.code[it.pos]), `indice faux : ${st.items.map((i) => i.text)} → ${st.code}`);
          }
          if (st.type === 'levers') {
            const n = st.items.filter((i) => i.kind === 'lever').length;
            assert(new Set(st.seq).size === st.seq.length && st.seq.every((c) => c < n) && st.seq.length <= n, 'séquence');
            assert(st.items.filter((i) => i.kind === 'seq').length === 1, 'tableau de séquence');
          }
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
      if (k < CONFIG.TUTORIAL_FLOORS) assert(L.stages.every((s) => s.type === 'keys'), 'tutoriel : seulement des clés');
      if (!L.boss) seen.add(L.stages[0].type);
      if (ti < CONFIG.HAZARD_FROM_THEME) hazardsEarly += L.hazards.length; else hazardsLate += L.hazards.length;
      if (ti < CONFIG.DARK_FROM_THEME) darkEarly += L.dark ? 1 : 0; else darkLate += L.dark ? 1 : 0;
      if (L.bonus) bonus++;
    }
  }
  assert(['keys', 'code', 'levers', 'combine'].every((t) => seen.has(t)), `types vus : ${[...seen]}`);
  assert(hazardsEarly === 0 && hazardsLate > 0 && darkEarly === 0 && darkLate > 0 && bonus > 0, 'dangers / obscurité / bonus mal répartis');
});

// --- Joueur automatique --------------------------------------------------
// Joue en connaissant tout ; applique le cadenas ; retourne la partie terminée.
function bot(seed, mode) {
  const run = GameEngine.newRun(seed, mode), dt = 1 / 30;
  let guard = 0;
  while (run.status === 'playing' && guard++ < 2e6) {
    const t = GameEngine.nextTarget(run), input = { left: false, right: false };
    if (Math.abs(t.x - run.x) > CONFIG.REACH * 0.5) { if (t.x > run.x) input.right = true; else input.left = true; }
    GameEngine.update(run, dt, input);
    if (!input.left && !input.right && run.status === 'playing') {
      if (GameEngine.interact(run) === 'keypad') GameEngine.submitCode(run, GameEngine.layoutOf(run).stages[run.stage].code);
    }
  }
  return run;
}

await test('partie : un joueur parfait gagne chaque mode avec de la marge', () => {
  const log = [];
  for (const mode of MODES) {
    const M = CONFIG.MODES[mode], run = bot(2024, mode);
    assert(run.status === 'won' && run.floor === 0, `${mode} : statut ${run.status}, étage ${run.floor}`);
    assert(run.elapsed < M.time * 0.6, `${mode} : trop long pour un joueur parfait (${formatTime(run.elapsed)})`);
    assert(run.elapsed > M.time * 0.1, `${mode} : trop court (${formatTime(run.elapsed)}) — jeu trop facile`);
    log.push(`${mode} ${formatTime(run.elapsed)}/${formatTime(M.time)}`);
  }
  console.log(`   (joueur parfait : ${log.join(' · ')})`);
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
const goto = (run, x) => { run.x = x; };

await test('énigme leviers : bon ordre ouvre, mauvais levier remet à zéro avec pénalité', () => {
  const f = findFloor('levers'), run = runAt(f), st = f.L.stages[0];
  const lever = (c) => f.L.stages[0].items.find((i) => i.kind === 'lever' && i.c === c);
  const wrong = st.items.find((i) => i.kind === 'lever' && i.c !== st.seq[0]);
  goto(run, st.seq.length && lever(st.seq[0]).x); GameEngine.interact(run);
  assert(run.prog === 1, 'bon levier');
  const t0 = run.timeLeft; goto(run, wrong.x); GameEngine.interact(run);
  assert(run.prog === 0 && run.timeLeft === t0 - CONFIG.WRONG_LEVER_PENALTY_SEC, 'mauvais levier');
  for (const c of st.seq) { goto(run, lever(c).x); GameEngine.interact(run); }
  assert(run.stage === 1, 'séquence complète');
});

await test('énigme cadenas : indices, mauvais code pénalisé, bon code ouvre', () => {
  const f = findFloor('code'), run = runAt(f), st = f.L.stages[0];
  assert(GameEngine.codeClues(run).every((c) => c === null), 'indices déjà visibles');
  goto(run, st.items[0].x); GameEngine.interact(run);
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
  goto(run, bench.x);
  assert(GameEngine.interact(run) === 'need' && run.stage === 0, 'établi sans pièces');
  goto(run, parts[0].x); GameEngine.interact(run);
  goto(run, bench.x);
  assert(GameEngine.interact(run) === 'need', 'établi avec une seule pièce');
  goto(run, parts[1].x); GameEngine.interact(run);
  goto(run, bench.x);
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

await test('gardien : trois énigmes à la suite avant l\'escalier', () => {
  const f = findFloor('code', 'court', true) || null;
  assert(f.L.boss && f.L.stages.length === 3, 'salle de gardien');
});

await test('escalier verrouillé, objet unique ramassé une seule fois', () => {
  const f = findFloor('keys'), run = runAt(f);
  goto(run, f.L.stairsX);
  assert(GameEngine.interact(run) === 'locked' && run.floor === f.floor, 'escalier ouvert trop tôt');
  const it = f.L.stages[0].items[0]; goto(run, it.x);
  assert(GameEngine.interact(run) === 'step' && run.taken.length === 1, 'ramassage');
});

await test('dangers et bonus : flammes pénalisent, sablier ajoute du temps', () => {
  let found = null;
  for (let seed = 1; seed < 200 && !found; seed++) {
    for (let floor = 1; floor < 15; floor++) {
      const L = GameEngine.buildFloor(seed, floor, 'normal');
      if (L.hazards.length && L.bonus) { found = { seed, floor, L }; break; }
    }
  }
  assert(found, 'aucun étage avec danger + bonus');
  const run = runAt(found), h = found.L.hazards[0];
  run.elapsed = 0.01; run.timeLeft = 1000;
  // se placer dans une flamme active
  while (GameEngine.hazardState(h, run.elapsed) !== 2) run.elapsed += 0.05;
  run.x = h.x; run.bonus = true;
  let hit = false; GameEngine.on('hazard', () => { hit = true; });
  const before = run.timeLeft; GameEngine.update(run, 0.01, {});
  assert(hit && run.timeLeft < before - CONFIG.HAZARD_PENALTY_SEC + 1 && run.inv > 0, 'flamme sans effet');
  const t1 = run.timeLeft; GameEngine.update(run, 0.01, {});
  assert(run.timeLeft > t1 - 0.5, 'invulnérabilité absente');
  const run2 = runAt(found); run2.timeLeft = 100; run2.x = found.L.bonus.x;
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
  assert(v1.v === CONFIG.SAVE_VERSION && v1.run === null && v1.best.normal.wins === 0 && v1.settings.sound === false, 'migration v1 → v2');
  const v0 = Storage.migrate({ best: { wins: 3 } });
  assert(v0.v === CONFIG.SAVE_VERSION && v0.best.court.lowestFloor === CONFIG.MODES.court.floors, 'sauvegarde sans version');
  const bad = normalizeRun({ mode: 'zzz', floor: -5, x: 9999, timeLeft: 'x', taken: [1, 'a', -2, 99], revealed: [1, 0], status: 'zzz', stage: 50 });
  assert(bad.mode === 'normal' && bad.floor === 0 && bad.x === CONFIG.FLOOR_WIDTH && bad.timeLeft === CONFIG.MODES.normal.time, 'normalizeRun (bornes)');
  assert(bad.taken.length === 1 && bad.revealed.length === CONFIG.CODE_LEN && bad.revealed[0] === true && bad.stage === 3 && bad.status === 'playing', 'normalizeRun (listes)');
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
