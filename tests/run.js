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

// 1. Syntaxe
await test('syntaxe : node --check sur tous les fichiers JS', () => {
  const files = [...jsFiles.map((f) => join(JS_DIR, f)), join(ROOT, 'sw.js'), join(ROOT, 'tests/run.js')];
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert(r.status === 0, `${f}\n${r.stderr}`);
  }
});

// 2. Imports relatifs existants et ordre de dépendance
await test('imports : fichiers existants, jamais vers un module plus bas', () => {
  for (const f of jsFiles) {
    const src = readFileSync(join(JS_DIR, f), 'utf8');
    for (const m of src.matchAll(/from\s+'(\.\/[^']+)'/g)) {
      assert(existsSync(join(JS_DIR, m[1])), `${f} importe ${m[1]} introuvable`);
      assert(Number(m[1].slice(2)[0]) <= Number(f[0]), `${f} importe un module plus bas : ${m[1]}`);
    }
  }
});

// 3. Moteur sans DOM
await test('moteur : aucun accès DOM dans 5-engine*.js', () => {
  for (const f of jsFiles.filter((n) => n.startsWith('5-'))) {
    const src = readFileSync(join(JS_DIR, f), 'utf8');
    assert(!/\b(document|window|localStorage|alert)\b/.test(src), `${f} touche au DOM`);
  }
});

const { CONFIG } = await load('1-config.js');
const { STEP_TYPES, STEP_ORDER, THEMES, themeFor } = await load('2-data.js');
const { state, Storage, normalizeRun, defaultState } = await load('3-state.js');
const { formatTime, mulberry32 } = await load('4-utils.js');
const { GameEngine } = await load('5-engine.js');
const { EffortBridge } = await load('6-bridge.js');

await test('config : valeurs cohérentes', () => {
  assert(CONFIG.TOTAL_TIME_SEC === 2700, 'durée attendue : 45 min');
  assert(CONFIG.FLOORS > 1, 'FLOORS');
  assert(CONFIG.EXTRA_STEP_CHANCE.every((c) => c >= 0 && c <= 1), 'probabilités hors [0,1]');
  const room = CONFIG.STEP_MAX_X - CONFIG.STEP_MIN_X;
  assert(room >= CONFIG.STEP_MIN_GAP * CONFIG.EXTRA_STEP_CHANCE.length, 'zone trop petite pour les objets');
  assert(CONFIG.STAIRS_LEFT_X + CONFIG.REACH < CONFIG.STEP_MIN_X, 'objet à portée des escaliers');
  assert(CONFIG.STAIRS_RIGHT_X - CONFIG.REACH > CONFIG.STEP_MAX_X, 'objet à portée des escaliers');
});

await test('données : types d\'objets et thèmes', () => {
  assert(STEP_ORDER.every((t) => STEP_TYPES[t]), 'type inconnu');
  assert(THEMES.includes(themeFor(CONFIG.FLOORS)) && THEMES.includes(themeFor(0)), 'themeFor');
  assert(themeFor(CONFIG.FLOORS) === THEMES[0] && themeFor(0) === THEMES[THEMES.length - 1], 'bornes des thèmes');
});

await test('utils : formatTime et RNG déterministe', () => {
  assert(formatTime(2700) === '45:00' && formatTime(59.2) === '01:00' && formatTime(-3) === '00:00', 'formatTime');
  assert(mulberry32(42)() === mulberry32(42)(), 'RNG non déterministe');
});

await test('étages : génération déterministe et valide', () => {
  for (const seed of [1, 7, 123456, 4294967295]) {
    for (let floor = 1; floor <= CONFIG.FLOORS; floor++) {
      const a = JSON.stringify(GameEngine.buildFloor(seed, floor));
      const L = JSON.parse(JSON.stringify(GameEngine.buildFloor(seed, floor)));
      assert(a === JSON.stringify(L), 'non déterministe');
      assert(L.steps.length >= 1 && L.steps.length <= 1 + CONFIG.EXTRA_STEP_CHANCE.length, 'nombre d\'objets');
      assert(L.steps[0].type === 'key' || L.steps.some((s) => s.type === 'key'), 'pas de clé');
      assert(L.steps.every((s) => s.x >= CONFIG.STEP_MIN_X && s.x <= CONFIG.STEP_MAX_X), 'objet hors zone');
      for (let i = 1; i < L.steps.length; i++) assert(L.steps[i].x - L.steps[i - 1].x >= CONFIG.STEP_MIN_GAP - 1e-9, 'objets trop proches');
      assert(L.stairsX !== L.entryX, 'entrée = escalier');
    }
  }
});

// Joueur automatique : joue parfaitement, retourne le temps écoulé.
function bot(seed) {
  const run = GameEngine.newRun(seed);
  const dt = 1 / 30;
  let guard = 0;
  while (run.status === 'playing' && guard++ < 1e6) {
    const target = GameEngine.nextTarget(run);
    const input = { left: false, right: false };
    if (Math.abs(target - run.x) > CONFIG.REACH * 0.5) { if (target > run.x) input.right = true; else input.left = true; }
    GameEngine.update(run, dt, input);
    if (!input.left && !input.right) GameEngine.interact(run);
  }
  return run;
}

await test('partie : un joueur parfait gagne, avec de la marge sur les 45 min', () => {
  const run = bot(2024);
  assert(run.status === 'won' && run.floor === 0, `statut ${run.status}, étage ${run.floor}`);
  assert(run.elapsed < CONFIG.TOTAL_TIME_SEC * 0.8, `trop long pour un joueur parfait : ${formatTime(run.elapsed)}`);
  assert(run.elapsed > CONFIG.TOTAL_TIME_SEC * 0.2, `trop court : ${formatTime(run.elapsed)} (jeu trop facile)`);
  console.log(`   (joueur parfait : ${formatTime(run.elapsed)} sur ${formatTime(CONFIG.TOTAL_TIME_SEC)})`);
});

await test('partie : sans rien faire, on perd à 45:00', () => {
  const run = GameEngine.newRun(5);
  let lost = false;
  GameEngine.on('lost', () => { lost = true; });
  for (let i = 0; i < 30000 && run.status === 'playing'; i++) GameEngine.update(run, 0.1, {});
  assert(run.status === 'lost' && run.timeLeft === 0 && lost, 'défaite non déclenchée');
});

await test('interaction : escalier verrouillé tant que les objets manquent', () => {
  const run = GameEngine.newRun(9);
  run.x = GameEngine.buildFloor(9, run.floor).stairsX;
  assert(GameEngine.interact(run) === 'locked' && run.floor === CONFIG.FLOORS, 'escalier ouvert trop tôt');
});

await test('indice : passe par EffortBridge et coûte du temps', () => {
  const run = GameEngine.newRun(3);
  const before = run.timeLeft;
  const ok = EffortBridge.requestAction('hint', 1, () => GameEngine.applyHint(run));
  assert(ok && run.hintT > 0 && run.timeLeft === before - CONFIG.HINT_PENALTY_SEC, 'indice');
});

await test('sauvegarde : migration, valeurs sûres, export/import', () => {
  assert(JSON.stringify(Storage.migrate(null)) === JSON.stringify(defaultState()), 'null → défaut');
  assert(Storage.migrate('abc').run === null, 'texte → défaut');
  const old = Storage.migrate({ best: { wins: 3 } }); // ancienne sauvegarde sans version
  assert(old.best.wins === 3 && old.v === CONFIG.SAVE_VERSION && old.best.lowestFloor === CONFIG.FLOORS, 'ancienne sauvegarde');
  const bad = normalizeRun({ floor: -5, x: 9999, timeLeft: 'x', done: [1, 'a', -2], status: 'zzz' });
  assert(bad.floor === 0 && bad.x === CONFIG.FLOOR_WIDTH && bad.timeLeft === CONFIG.TOTAL_TIME_SEC && bad.status === 'playing' && bad.done.length === 1, 'normalizeRun');
  state.run = GameEngine.newRun(11); state.best.wins = 2;
  const code = Storage.exportCode();
  state.run = null; state.best.wins = 0;
  assert(Storage.importCode(code) && state.best.wins === 2 && state.run.seed === 11, 'aller-retour export/import');
  assert(Storage.importCode('pas un code') === false, 'code invalide accepté');
});

await test('PWA : sw.js liste tous les fichiers, manifest et icônes valides', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert(/CACHE_NAME = '[^']+-v\d+'/.test(sw), 'CACHE_NAME');
  const listed = [...sw.match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const f of listed) if (f !== './') assert(existsSync(join(ROOT, f)), `${f} listé mais absent`);
  const required = ['./index.html', './styles.css', './manifest.json', ...jsFiles.map((f) => `./js/${f}`)];
  for (const f of required) assert(listed.includes(f), `${f} absent de sw.js FILES`);
  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
  for (const i of manifest.icons) { assert(existsSync(join(ROOT, i.src)), `${i.src} absent`); assert(listed.includes('./' + i.src), `${i.src} absent de sw.js`); }
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="((?!https?:)[^"#]+)"/g)) assert(existsSync(join(ROOT, m[1])), `index.html référence ${m[1]} introuvable`);
});

await test('taille : aucun fichier JS ne dépasse 600 lignes', () => {
  for (const f of jsFiles) {
    const n = readFileSync(join(JS_DIR, f), 'utf8').split('\n').length;
    assert(n <= 600, `${f} : ${n} lignes`);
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
