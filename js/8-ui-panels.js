// 8-ui-panels.js — panneaux : tableau de séquence, cadenas à code, records, tutoriel, réglages.
import { CONFIG } from './1-config.js';
import { LEVER_COLORS, PUZZLE_TYPES, PUZZLE_NAMES, themeFor } from './2-data.js';
import { formatTime, stars, Sfx, Music, Haptic } from './4-utils.js';
import { state, Storage } from './3-state.js';

const $ = (id) => document.getElementById(id);
let seqTimer = 0;
const digits = Array(CONFIG.CODE_LEN).fill(0);
let onSubmit = () => false;

export const Panels = {
  // Tableau des leviers : affiche la séquence quelques secondes (à mémoriser).
  showSequence(seq) {
    const box = $('seq-overlay');
    box.textContent = '';
    for (const c of seq) {
      const s = document.createElement('span');
      s.textContent = LEVER_COLORS[c].symbol; s.style.color = LEVER_COLORS[c].color;
      box.appendChild(s);
    }
    box.hidden = false;
    clearTimeout(seqTimer);
    seqTimer = setTimeout(() => { box.hidden = true; }, CONFIG.SEQ_SHOW_SEC * 1000);
  },
  hideSequence() { clearTimeout(seqTimer); $('seq-overlay').hidden = true; },

  openKeypad(clues) {
    const ol = $('keypad-clues');
    ol.textContent = '';
    clues.forEach((c, i) => { const li = document.createElement('li'); li.textContent = `Indice ${['I', 'II', 'III'][i]} : ${c == null ? '?' : c}`; ol.appendChild(li); });
    $('keypad-msg').textContent = 'Chaque indice donne un chiffre du code.';
    $('dialog-keypad').hidden = false;
  },
  closeKeypad() { $('dialog-keypad').hidden = true; },
  keypadOpen() { return !$('dialog-keypad').hidden; },
  keypadMessage(msg) { $('keypad-msg').textContent = msg; },

  showTutorial(onClose) {
    $('dialog-tuto').hidden = false;
    $('btn-tuto-ok').onclick = () => { $('dialog-tuto').hidden = true; onClose(); };
  },

  showScores() {
    const box = $('scores-list');
    box.textContent = '';
    for (const m of Object.keys(CONFIG.MODES)) {
      const h = document.createElement('h3'); h.textContent = CONFIG.MODES[m].label; box.appendChild(h);
      const list = state.scores[m];
      if (!list.length) { const p = document.createElement('p'); p.textContent = 'Aucune victoire pour l\'instant.'; box.appendChild(p); }
      list.forEach((s, i) => {
        const p = document.createElement('p');
        p.textContent = `${i + 1}. ${formatTime(s.time)}  ${stars(s.stars)}`;
        box.appendChild(p);
      });
    }
    $('dialog-scores').hidden = false;
  },
};

function renderWheels() {
  document.querySelectorAll('#keypad-wheels b').forEach((b, i) => { b.textContent = String(digits[i]); });
}

// Salle d'essai : choisir étage / énigme / règle puis lancer. onStart(mode, floor, {type, rule}) renvoie false si impossible.
export function bindPractice({ onStart }) {
  const mode = 'normal', M = CONFIG.MODES[mode];
  const fill = (id, opts) => { const s = $(id); s.textContent = ''; for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); } };
  const floors = [];
  for (let f = M.floors - M.tutorial; f >= 1; f--) {
    floors.push([f, `Étage ${f} · ${themeFor(f, M.floors).name}${f % M.bossEvery === 0 ? ' · gardien' : ''}`]);
  }
  fill('practice-floor', floors);
  fill('practice-type', [['', 'Au hasard'], ...PUZZLE_TYPES.map((t) => [t, PUZZLE_NAMES[t] || t])]);
  fill('practice-rule', [['', 'Au hasard'], ['ice', 'Glace'], ['moon', 'Gravité faible'], ['mirror', 'Miroir']]);
  $('btn-practice').addEventListener('click', () => { $('practice-msg').textContent = ''; $('dialog-practice').hidden = false; });
  $('btn-practice-close').addEventListener('click', () => { $('dialog-practice').hidden = true; });
  $('btn-practice-go').addEventListener('click', () => {
    const ok = onStart(mode, Number($('practice-floor').value), { type: $('practice-type').value || null, rule: $('practice-rule').value || null });
    if (ok) $('dialog-practice').hidden = true;
    else $('practice-msg').textContent = 'Combinaison impossible (pas de règle sur un gardien, ni cette énigme à cet étage).';
  });
}

export function bindPanels({ onSubmitCode }) {
  onSubmit = onSubmitCode;
  const wheels = $('keypad-wheels');
  for (let i = 0; i < CONFIG.CODE_LEN; i++) {
    const w = document.createElement('div');
    w.className = 'wheel';
    const mk = (label, d) => {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = label; b.setAttribute('aria-label', d > 0 ? 'Plus' : 'Moins');
      b.addEventListener('click', () => { digits[i] = (digits[i] + d + 10) % 10; renderWheels(); });
      return b;
    };
    const val = document.createElement('b');
    w.append(mk('▲', 1), val, mk('▼', -1));
    wheels.appendChild(w);
  }
  renderWheels();
  $('btn-code-ok').addEventListener('click', () => { if (onSubmit([...digits])) Panels.closeKeypad(); });
  $('btn-code-close').addEventListener('click', () => Panels.closeKeypad());
  $('btn-scores').addEventListener('click', () => Panels.showScores());
  $('btn-scores-close').addEventListener('click', () => { $('dialog-scores').hidden = true; });
}

// Boutons son / musique / vibrations du menu.
export function bindSettings() {
  const defs = [
    ['btn-set-sound', 'sound', 'Son', (v) => { Sfx.enabled = v; }],
    ['btn-set-music', 'music', 'Musique', (v) => { Music.enabled = v; if (!v) Music.stop(); }],
    ['btn-set-vibration', 'vibration', 'Vibrations', (v) => { Haptic.enabled = v; }],
  ];
  for (const [id, key, label, apply] of defs) {
    const btn = $(id);
    const paint = () => { btn.textContent = `${label} : ${state.settings[key] ? 'oui' : 'non'}`; apply(state.settings[key]); };
    btn.addEventListener('click', () => { state.settings[key] = !state.settings[key]; paint(); Storage.save(); });
    paint();
  }
}
