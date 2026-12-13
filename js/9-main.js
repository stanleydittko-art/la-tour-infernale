// 9-main.js — point d'entrée : câblage moteur ↔ UI/FX et boucle principale.
import { CONFIG } from './1-config.js';
import { ITEM_KINDS, LEVER_COLORS, themeFor } from './2-data.js';
import { state, Storage } from './3-state.js';
import { Sfx, Music, Haptic, dayNumber } from './4-utils.js';
import { GameEngine, modeOf } from './5-engine.js';
import './5-engine-puzzles.js';
import './5-engine-panels.js';
import { EffortBridge } from './6-bridge.js';
import { Fx } from './7-fx.js';
import { lootInfo } from './7-fx-scene.js';
import { UI } from './8-ui.js';
import { input, bindControls } from './8-ui-controls.js';
import { bindSaveDialog } from './8-ui-save.js';
import { Panels, bindPanels, bindSettings, bindPractice } from './8-ui-panels.js';
import { Games, bindGames } from './8-ui-games.js';

let paused = false;
let lastTime = 0;
let saveTimer = 0;

const $ = (id) => document.getElementById(id);
const playing = () => UI.current === 'game' && !paused && state.run && state.run.status === 'playing';

// Quitte une partie d'essai : la vraie partie (mise de côté) revient.
function leavePractice() { if (state.run && state.run.practice) { state.run = state.stash || null; state.stash = null; } }

function startPractice(mode, floor, opts) {
  const run = GameEngine.newPractice(mode, floor, opts);
  if (!run) return false;
  Sfx.unlock();
  if (!state.run || !state.run.practice) state.stash = state.run;     // on garde la vraie partie
  state.run = run;
  enterGame();
  UI.toast('Salle d\'essai : rien n\'est enregistré', 2000);
  return true;
}

function goMenu() { leavePractice(); paused = false; UI.setPaused(false); Music.stop(); Panels.hideSequence(); Panels.closeKeypad(); Games.close(); UI.menu(state); }

function enterGame() {
  paused = false;
  UI.setPaused(false);
  UI.show('game');
  Fx.resize();
  Music.start();
}

function startNew(mode) {
  Sfx.unlock();
  leavePractice();
  const seed = mode === 'daily' ? dayNumber() : (Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0;
  state.run = GameEngine.newRun(seed, mode);
  Storage.save();
  enterGame();
  if (!state.settings.tutorialDone) {
    paused = true;
    Panels.showTutorial(() => { state.settings.tutorialDone = true; Storage.save(); paused = false; });
  }
}

function setPaused(on) {
  if (UI.current !== 'game' || !state.run || state.run.status !== 'playing') return;
  paused = on;
  UI.setPaused(on);
  if (on) { Music.stop(); Storage.save(); } else Music.start();
}

function finish(won) {
  const run = state.run, b = state.best[run.mode];
  if (run.practice) {                                              // essai : ni records ni sauvegarde
    Music.stop(); Panels.closeKeypad(); Games.close();
    setTimeout(() => UI.end(won, run, won ? GameEngine.stars(run) : 0, false), won ? 600 : 300);
    return;
  }
  let starCount = 0, record = false;
  b.lowestFloor = Math.min(b.lowestFloor, run.floor);
  if (won) {
    starCount = GameEngine.stars(run);
    b.wins += 1;
    b.stars = Math.max(b.stars, starCount);
    record = b.bestTime == null || run.elapsed < b.bestTime;
    if (record) b.bestTime = run.elapsed;
    const list = state.scores[run.mode];
    list.push({ time: run.elapsed, stars: starCount, day: run.mode === 'daily' ? dayNumber() : 0 });
    list.sort((a, c) => a.time - c.time);
    list.length = Math.min(list.length, CONFIG.SCORES_KEPT);
  }
  Music.stop();
  Panels.closeKeypad();
  Games.close();
  Storage.save();
  setTimeout(() => UI.end(won, run, starCount, record), won ? 600 : 300);
}

// --- Événements du moteur → effets, sons, vibrations, messages ---
GameEngine.on('jump', ({ x, y, air }) => {
  Sfx.play(air ? 'jump2' : 'jump');
  if (air) Fx.burst(x, '#c9c2dd', 6, y - 2); else Fx.dust(x, y, 4);
});
GameEngine.on('land', ({ x, y, v }) => { Fx.dust(x, y, 6); Fx.land(v); });
GameEngine.on('step', ({ kind, x, y, left }) => {
  Fx.burst(x, ITEM_KINDS[kind].color, 14, y); Fx.text(x, ITEM_KINDS[kind].label, ITEM_KINDS[kind].color, y);
  Sfx.play('step'); Haptic.vibrate(20);
  UI.toast(`${ITEM_KINDS[kind].done}${left > 0 ? ` Encore ${left}…` : ''}`);
});
GameEngine.on('clue', ({ label, text, x, y }) => {
  Fx.text(x, label, '#c9c2dd', y); Sfx.play('clue'); Haptic.vibrate(15);
  UI.toast(`${label} : ${text}`, 3000);
});
GameEngine.on('note', ({ text, x, y }) => { Fx.text(x, 'Parchemin', '#e8d9a8', y); Sfx.play('clue'); UI.toast(text, 6000); });
GameEngine.on('panel', (data) => { Sfx.play('clue'); Games.open(data, (payload) => GameEngine.submitPanel(state.run, payload)); });
GameEngine.on('solved', () => { Sfx.play('craft'); Haptic.vibrate([20, 30, 20]); });
GameEngine.on('wrongpanel', () => { Sfx.play('wrong'); Haptic.vibrate(60); });
GameEngine.on('sequence', ({ seq, x, y }) => {
  Panels.showSequence(seq); Fx.text(x, 'Mémorise !', '#c9c2dd', y); Sfx.play('clue'); UI.toast('Mémorise l\'ordre des leviers !', 2000);
});
GameEngine.on('lever', ({ ok, x, y, c, prog, need }) => {
  if (ok) { Fx.burst(x, LEVER_COLORS[c].color, 8, y); Sfx.play('lever'); Haptic.vibrate(15); UI.toast(`Levier ${prog}/${need}`, 900); }
  else { Fx.text(x, `−${CONFIG.WRONG_LEVER_PENALTY_SEC} s`, '#e05252', y); Sfx.play('wrong'); Haptic.vibrate(60); UI.toast('Mauvais levier ! On recommence.'); }
});
GameEngine.on('need', () => { Sfx.play('locked'); UI.toast('Il manque une moitié de clé.'); });
GameEngine.on('craft', ({ x, y }) => { Fx.burst(x, '#f2c14e', 20, y); Sfx.play('craft'); Haptic.vibrate([20, 30, 20]); UI.toast('Clé assemblée !'); });
GameEngine.on('stage', ({ done, boss }) => {
  Panels.hideSequence(); Fx.flashScreen('#fff'); Sfx.play('stage');
  UI.toast(done ? 'L\'escalier est ouvert !' : 'Étape suivante !', 1600);
  if (boss && done) Fx.text(50, 'Gardien vaincu !', '#ff6b6b');
});
GameEngine.on('keypad', () => Panels.openKeypad(GameEngine.codeClues(state.run)));
GameEngine.on('unlocked', () => { Sfx.play('craft'); Haptic.vibrate([20, 30, 20]); });
GameEngine.on('wrongcode', () => {
  Sfx.play('wrong'); Haptic.vibrate(60);
  Panels.keypadMessage(`Code faux ! −${CONFIG.WRONG_CODE_PENALTY_SEC} s`);
});
GameEngine.on('locked', () => { Sfx.play('locked'); UI.toast('Escalier verrouillé : termine l\'énigme.'); });
GameEngine.on('nothing', () => UI.toast('Rien ici…', 700));
GameEngine.on('enemy', ({ x, y }) => {
  Fx.shakeScreen(0.25); Fx.flashScreen('#7a3dff'); Fx.text(x, `−${CONFIG.ENEMY_PENALTY_SEC} s`, '#b58cff', y);
  Sfx.play('hazard'); Haptic.vibrate(100); UI.toast('Chauve-souris !', 900);
});
GameEngine.on('loot', ({ kind, x, y }) => {
  const [col, name] = lootInfo(kind);
  Fx.burst(x, col, 18, y); Fx.text(x, name, col, y); Sfx.play('bonus'); Haptic.vibrate(30);
  UI.toast({ boots: 'Bottes : tu cours plus vite 45 s', freeze: 'Le temps est gelé 12 s !', lamp: 'Lampe : tu vois plus loin 60 s' }[kind], 2200);
});
GameEngine.on('fxend', ({ kind }) => UI.toast({ boots: 'Les bottes s\'usent…', freeze: 'Le temps repart !', lamp: 'La lampe s\'éteint…' }[kind], 1200));
GameEngine.on('hazard', ({ x, y }) => {
  Fx.shakeScreen(); Fx.flashScreen('#ff3d1f'); Fx.text(x, `−${CONFIG.HAZARD_PENALTY_SEC} s`, '#ff8a3d', y);
  Sfx.play('hazard'); Haptic.vibrate(120); UI.toast('Brûlé !', 900);
});
GameEngine.on('bonus', ({ x, y }) => {
  Fx.burst(x, '#e8d9a8', 16, y); Fx.text(x, `+${CONFIG.BONUS_TIME_SEC} s`, '#e8d9a8', y); Sfx.play('bonus'); Haptic.vibrate(30);
  UI.toast(`Sablier trouvé ! +${CONFIG.BONUS_TIME_SEC} s`);
});
GameEngine.on('descend', ({ floor, boss, dark, rule }) => {
  if (rule) UI.toast({ ice: 'Étage glacé : tu glisses !', moon: 'Gravité faible : tu sautes très haut', mirror: 'Étage miroir : les commandes sont inversées !' }[rule], 2500);
  Fx.flashScreen('#000'); Sfx.play('descend'); Storage.save(); Panels.hideSequence();
  const name = themeFor(floor, modeOf(state.run.mode).floors).name;
  UI.toast(boss ? 'Salle du Gardien !' : `Étage ${floor} · ${name}${dark ? ' (sombre)' : ''}`, boss ? 2200 : 1300);
});
GameEngine.on('hint', () => Sfx.play('hint'));
GameEngine.on('won', () => { Fx.flashScreen('#fff'); Sfx.play('won'); Haptic.vibrate([80, 60, 80, 60, 200]); finish(true); });
GameEngine.on('lost', () => { Sfx.play('lost'); Haptic.vibrate(300); finish(false); });

// --- Actions du joueur ---
function onAction() {
  Sfx.unlock();
  if (playing()) GameEngine.interact(state.run);
}

function onHint() {
  Sfx.unlock();
  if (!playing()) return;
  EffortBridge.requestAction('hint', 1,
    () => { GameEngine.applyHint(state.run); UI.toast(`Indice ! −${CONFIG.HINT_PENALTY_SEC} s`); },
    () => UI.toast('Indice indisponible.'));
}

function onSubmitCode(digits) {
  return playing() ? GameEngine.submitCode(state.run, digits) : false;
}

// --- Boucle principale ---
function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, CONFIG.DT_MAX);
  lastTime = now;
  try {
    if (UI.current === 'game') {
      if (playing()) {
        GameEngine.update(state.run, dt, input);
        saveTimer += dt;
        if (saveTimer >= CONFIG.AUTOSAVE_SEC) { saveTimer = 0; Storage.save(); }
      }
      Fx.draw(state.run, paused ? 0 : dt);
      Music.tense = UI.hud(state.run) === true;
    }
  } catch (err) {
    console.error(err);                                  // on garde la boucle en vie
  }
  requestAnimationFrame(frame);
}

function init() {
  Storage.load();
  UI.init();
  Fx.init(UI.el.stage);
  bindControls({ onAction, onHint, onPause: () => setPaused(!paused) });
  bindSaveDialog({ onImported: () => { bindSettingsState(); UI.menu(state); } });
  bindPanels({ onSubmitCode });
  bindGames();
  bindPractice({ onStart: startPractice });
  bindSettings();

  $('btn-new').addEventListener('click', () => startNew('normal'));
  $('btn-court').addEventListener('click', () => startNew('court'));
  $('btn-daily').addEventListener('click', () => startNew('daily'));
  $('btn-replay').addEventListener('click', () => startNew(state.run ? state.run.mode : CONFIG.DEFAULT_MODE));
  $('btn-continue').addEventListener('click', () => { Sfx.unlock(); enterGame(); });
  $('btn-resume').addEventListener('click', () => setPaused(false));
  $('btn-quit').addEventListener('click', () => { Storage.save(); goMenu(); });
  $('btn-end-menu').addEventListener('click', goMenu);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { setPaused(true); Storage.save(); } });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // Une nouvelle version vient de s'installer : on recharge si on est dans le menu (jamais en pleine partie).
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && UI.current === 'menu') location.reload(); });
  }
  $('btn-update').addEventListener('click', forceUpdate);
  goMenu();
  requestAnimationFrame((t) => { lastTime = t; frame(t); });
}

// Supprime service worker et caches du jeu, puis recharge (la sauvegarde n'est pas touchée).
async function forceUpdate() {
  $('btn-update').textContent = 'Mise à jour…';
  try {
    if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    if (globalThis.caches) for (const k of await caches.keys()) await caches.delete(k);
  } catch { /* on recharge quand même */ }
  location.reload();
}

// Après un import de sauvegarde, réapplique les réglages son / musique / vibrations.
function bindSettingsState() {
  Sfx.enabled = state.settings.sound; Music.enabled = state.settings.music; Haptic.enabled = state.settings.vibration;
  for (const [id, key, label] of [['btn-set-sound', 'sound', 'Son'], ['btn-set-music', 'music', 'Musique'], ['btn-set-vibration', 'vibration', 'Vibrations']]) {
    $(id).textContent = `${label} : ${state.settings[key] ? 'oui' : 'non'}`;
  }
}

init();
