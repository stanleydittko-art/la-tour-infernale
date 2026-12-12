// 8-ui.js — noyau UI : écrans, HUD (mises à jour ciblées), toasts. Pas de redessin global en boucle.
import { CONFIG } from './1-config.js';
import { formatTime } from './4-utils.js';
import { GameEngine } from './5-engine.js';

const $ = (id) => document.getElementById(id);
const last = {};                       // dernières valeurs affichées (dirty flags)
let toastTimer = 0;

function setText(key, el, value) {
  if (last[key] === value) return;
  last[key] = value;
  el.textContent = value;
}

export const UI = {
  el: {},
  current: 'menu',

  init() {
    for (const id of ['screen-menu', 'screen-game', 'screen-end', 'hud-time', 'hud-floor', 'hud-steps', 'toast',
      'pause-overlay', 'btn-continue', 'btn-hint', 'menu-best', 'end-title', 'end-text', 'stage']) this.el[id] = $(id);
  },

  show(name) {
    this.current = name;
    for (const n of ['menu', 'game', 'end']) this.el['screen-' + n].hidden = n !== name;
  },

  // Appelé à chaque frame : ne touche au DOM que si une valeur a changé.
  hud(run) {
    if (!run) return;
    const layout = GameEngine.buildFloor(run.seed, run.floor);
    setText('time', this.el['hud-time'], formatTime(run.timeLeft));
    setText('floor', this.el['hud-floor'], String(run.floor));
    setText('steps', this.el['hud-steps'], `${run.done.length}/${layout.steps.length}`);
    const low = run.timeLeft <= CONFIG.LOW_TIME_SEC;
    if (last.low !== low) { last.low = low; this.el['hud-time'].parentElement.classList.toggle('low', low); }
  },

  toast(msg, ms = 1400) {
    const t = this.el.toast;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  },

  setPaused(on) { this.el['pause-overlay'].hidden = !on; },

  menu(state) {
    this.el['btn-continue'].hidden = !(state.run && state.run.status === 'playing');
    const b = state.best;
    const parts = [`Étage le plus bas atteint : ${b.lowestFloor}`, `Victoires : ${b.wins}`];
    if (b.bestTime != null) parts.push(`Meilleur temps : ${formatTime(b.bestTime)}`);
    this.el['menu-best'].textContent = parts.join(' · ');
    this.show('menu');
  },

  end(won, run) {
    this.el['end-title'].textContent = won ? 'Évadé !' : 'Temps écoulé…';
    this.el['end-text'].textContent = won
      ? `Tu as quitté la tour en ${formatTime(run.elapsed)}, avec ${run.hints} indice(s).`
      : `La tour t'a piégé à l'étage ${run.floor}.`;
    this.show('end');
  },
};
