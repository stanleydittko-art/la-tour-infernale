// 9-main.js — point d'entrée : câblage moteur ↔ UI/FX et boucle principale.
import { CONFIG } from './1-config.js';
import { STEP_TYPES } from './2-data.js';
import { state, Storage } from './3-state.js';
import { Sfx } from './4-utils.js';
import { GameEngine } from './5-engine.js';
import { EffortBridge } from './6-bridge.js';
import { Fx } from './7-fx.js';
import { UI } from './8-ui.js';
import { input, bindControls } from './8-ui-controls.js';
import { bindSaveDialog } from './8-ui-save.js';

let paused = false;
let lastTime = 0;
let saveTimer = 0;

const $ = (id) => document.getElementById(id);
const playing = () => UI.current === 'game' && !paused && state.run && state.run.status === 'playing';

function goMenu() { paused = false; UI.setPaused(false); UI.menu(state); }

function enterGame() {
  paused = false;
  UI.setPaused(false);
  UI.show('game');
}

function startNew() {
  Sfx.unlock();
  state.run = GameEngine.newRun((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0);
  Storage.save();
  enterGame();
}

function setPaused(on) {
  if (UI.current !== 'game' || !state.run || state.run.status !== 'playing') return;
  paused = on;
  UI.setPaused(on);
  if (on) Storage.save();
}

function finish(won) {
  const run = state.run, b = state.best;
  b.lowestFloor = Math.min(b.lowestFloor, run.floor);
  if (won) {
    b.wins += 1;
    b.bestTime = b.bestTime == null ? run.elapsed : Math.min(b.bestTime, run.elapsed);
  }
  Storage.save();
  setTimeout(() => UI.end(won, run), won ? 600 : 300);
}

// --- Événements du moteur → effets, sons, messages ---
GameEngine.on('step', ({ type, x, left }) => {
  Fx.burst(x, STEP_TYPES[type].color);
  Fx.text(x, STEP_TYPES[type].label, STEP_TYPES[type].color);
  Sfx.play('step');
  UI.toast(left > 0 ? `${STEP_TYPES[type].done} Encore ${left}…` : `${STEP_TYPES[type].done} L'escalier est ouvert.`);
});
GameEngine.on('locked', ({ missing }) => { Sfx.play('locked'); UI.toast(`Escalier verrouillé : ${missing} objet(s) à trouver.`); });
GameEngine.on('nothing', () => UI.toast('Rien ici…', 700));
GameEngine.on('descend', () => { Fx.flashScreen('#000'); Sfx.play('descend'); Storage.save(); });
GameEngine.on('hint', () => Sfx.play('hint'));
GameEngine.on('won', () => { Fx.flashScreen('#fff'); Sfx.play('won'); finish(true); });
GameEngine.on('lost', () => { Sfx.play('lost'); finish(false); });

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

// --- Boucle principale ---
function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, CONFIG.DT_MAX);
  lastTime = now;
  if (UI.current === 'game') {
    if (playing()) {
      GameEngine.update(state.run, dt, input);
      saveTimer += dt;
      if (saveTimer >= CONFIG.AUTOSAVE_SEC) { saveTimer = 0; Storage.save(); }
    }
    Fx.draw(state.run, paused ? 0 : dt);
    UI.hud(state.run);
  }
  requestAnimationFrame(frame);
}

function init() {
  Storage.load();
  Sfx.enabled = state.settings.sound;
  UI.init();
  Fx.init(UI.el.stage);
  bindControls({ onAction, onHint, onPause: () => setPaused(!paused) });
  bindSaveDialog({ onImported: () => UI.menu(state) });

  $('btn-new').addEventListener('click', startNew);
  $('btn-replay').addEventListener('click', startNew);
  $('btn-continue').addEventListener('click', () => { Sfx.unlock(); enterGame(); });
  $('btn-resume').addEventListener('click', () => setPaused(false));
  $('btn-quit').addEventListener('click', () => { Storage.save(); goMenu(); });
  $('btn-end-menu').addEventListener('click', goMenu);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { setPaused(true); Storage.save(); } });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  goMenu();
  requestAnimationFrame((t) => { lastTime = t; frame(t); });
}

init();
