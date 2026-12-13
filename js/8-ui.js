// 8-ui.js — noyau UI : écrans, HUD (mises à jour ciblées), toasts, menu, fin de partie.
import { CONFIG } from './1-config.js';
import { formatTime, stars } from './4-utils.js';
import { GameEngine, modeOf } from './5-engine.js';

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
    for (const id of ['screen-menu', 'screen-game', 'screen-end', 'hud-time', 'hud-floor', 'hud-steps', 'hud-steps-label',
      'toast', 'fx-bar', 'pause-overlay', 'btn-continue', 'menu-best', 'end-title', 'end-text', 'end-stars', 'stage', 'menu-version']) this.el[id] = $(id);
  },

  show(name) {
    this.current = name;
    for (const n of ['menu', 'game', 'end']) this.el['screen-' + n].hidden = n !== name;
  },

  // Appelé à chaque frame : ne touche au DOM que si une valeur a changé.
  hud(run) {
    if (!run) return;
    const p = GameEngine.progress(run);
    setText('time', this.el['hud-time'], formatTime(run.timeLeft));
    setText('floor', this.el['hud-floor'], String(run.floor));
    setText('steps', this.el['hud-steps'], p.text);
    setText('label', this.el['hud-steps-label'], p.label);
    const low = run.timeLeft <= modeOf(run.mode).time * CONFIG.LOW_TIME_RATIO;
    if (last.low !== low) { last.low = low; this.el['hud-time'].parentElement.classList.toggle('low', low); }
    const fx = run.fx || {}, frozen = fx.freeze > 0;
    if (last.frozen !== frozen) { last.frozen = frozen; this.el['hud-time'].parentElement.classList.toggle('frozen', frozen); }
    const key = ['boots', 'freeze', 'lamp'].map((k) => Math.ceil(fx[k] || 0)).join('|');
    if (last.fx !== key) {                                           // effets actifs avec temps restant
      last.fx = key;
      const bar = this.el['fx-bar']; bar.textContent = '';
      for (const [k, name, col] of [['boots', 'Bottes', '#4ad0a0'], ['freeze', 'Temps gelé', '#6ad4ff'], ['lamp', 'Lampe', '#ffd24a']]) {
        if (!(fx[k] > 0)) continue;
        const chip = document.createElement('span'); chip.style.color = col; chip.textContent = `${name} ${Math.ceil(fx[k])} s`; bar.appendChild(chip);
      }
    }
    return low;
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
    const lines = Object.keys(CONFIG.MODES).map((m) => {
      const b = state.best[m];
      const rec = b.wins ? `${stars(b.stars)} · record ${formatTime(b.bestTime)} · ${b.wins} victoire(s)` : `étage le plus bas : ${b.lowestFloor}`;
      return `${CONFIG.MODES[m].label} : ${rec}`;
    });
    this.el['menu-best'].textContent = lines.join('\n');
    this.el['menu-version'].textContent = `Version ${CONFIG.VERSION}`;
    this.show('menu');
  },

  end(won, run, starCount, record) {
    this.el['end-title'].textContent = won ? 'Évadé !' : 'Temps écoulé…';
    this.el['end-stars'].textContent = won ? stars(starCount) : '';
    this.el['end-text'].textContent = won
      ? `Tu as quitté la tour en ${formatTime(run.elapsed)}, avec ${run.hints} indice(s).${record ? ' Nouveau record !' : ''}`
      : `La tour t'a piégé à l'étage ${run.floor}.`;
    this.show('end');
  },
};
