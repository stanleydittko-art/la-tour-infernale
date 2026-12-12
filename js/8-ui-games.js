// 8-ui-games.js — mini-jeux à panneau : Simon, lampes liées, horloge, mot mystère, suite logique.
// Chaque jeu appelle submit(réponse) ; la boîte se ferme si la réponse est bonne, sinon pénalité affichée.
import { CONFIG } from './1-config.js';
import { LEVER_COLORS } from './2-data.js';
import { Sfx } from './4-utils.js';
import { lampsToggle } from './5-engine-panels.js';

const $ = (id) => document.getElementById(id);
const TITLES = { simon: 'Pavé lumineux', lamps: 'Lampes liées', clock: 'Horloge', word: 'Mot mystère', suite: 'Suite logique' };
const WRONG = () => `Mauvaise réponse ! −${CONFIG.PANEL_PENALTY_SEC} s`;
const NOTES = [262, 330, 392, 523];

let submit = () => false;
let timers = [];
let current = null;

const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function setOk(fn) { const b = $('btn-panel-ok'); b.hidden = false; b.onclick = fn; }
function tone(i) { try { if (Sfx.ctx && Sfx.enabled) Sfx.tone(NOTES[i], 0, 0.25, 'triangle', 0.08); } catch { /* ignore */ } }

// Molette ▲ valeur ▼ réutilisable (horloge, suite).
function wheel(values, fmt = String) {
  let idx = 0;
  const w = el('div', 'wheel'), up = el('button', 'btn', '▲'), dn = el('button', 'btn', '▼'), val = el('b');
  const paint = () => { val.textContent = fmt(values[idx]); };
  up.addEventListener('click', () => { idx = (idx + 1) % values.length; paint(); });
  dn.addEventListener('click', () => { idx = (idx - 1 + values.length) % values.length; paint(); });
  w.append(up, val, dn);
  paint();
  return { el: w, get: () => values[idx] };
}

function trySubmit(payload) {
  if (submit(payload)) { Games.close(); return true; }
  Games.message(WRONG());
  return false;
}

const BUILDERS = {
  simon(body, d) {
    const grid = el('div', 'pad4');
    const btns = [0, 1, 2, 3].map((i) => {
      const b = el('button', 'btn', LEVER_COLORS[i].symbol);
      b.style.background = LEVER_COLORS[i].color; b.disabled = true;
      grid.appendChild(b);
      return b;
    });
    body.append(el('p', 'bigtext', 'Regarde la séquence, puis reproduis-la.'), grid);
    let input = [];
    const flash = (i) => { btns[i].classList.add('lit'); tone(i); later(() => btns[i].classList.remove('lit'), CONFIG.SIMON_FLASH_MS * 0.7); };
    const play = () => {
      input = [];
      btns.forEach((b) => { b.disabled = true; });
      Games.message('Regarde…');
      d.seq.forEach((v, k) => later(() => flash(v), 600 + k * CONFIG.SIMON_FLASH_MS));
      later(() => { btns.forEach((b) => { b.disabled = false; }); Games.message(`À toi : ${d.seq.length} touches.`); }, 600 + d.seq.length * CONFIG.SIMON_FLASH_MS);
    };
    btns.forEach((b, i) => b.addEventListener('click', () => {
      flash(i); input.push(i);
      if (input.length < d.seq.length) return;
      btns.forEach((x) => { x.disabled = true; });
      if (!trySubmit([...input])) later(play, 1300);
    }));
    play();
  },

  lamps(body, d) {
    let grid = [...d.grid], presses = [];
    const wrap = el('div', 'lamps'), cells = [];
    const paint = () => cells.forEach((b, i) => b.classList.toggle('on', grid[i]));
    for (let i = 0; i < 9; i++) {
      const b = el('button', 'btn');
      b.setAttribute('aria-label', `Lampe ${i + 1}`);
      b.addEventListener('click', () => {
        grid = lampsToggle(grid, i); presses.push(i); paint();
        if (grid.every(Boolean)) trySubmit([...presses]);
      });
      cells.push(b); wrap.appendChild(b);
    }
    const reset = el('button', 'btn', 'Recommencer');
    reset.addEventListener('click', () => { grid = [...d.grid]; presses = []; paint(); });
    body.append(el('p', 'bigtext', 'Allume toutes les lampes. Chaque interrupteur change aussi ses voisines (haut, bas, gauche, droite).'), wrap, reset);
    paint();
  },

  clock(body, d) {
    body.append(el('p', 'bigtext', d.note || 'Tu n\'as pas encore lu le parchemin de cet étage.'));
    const hw = wheel([...Array(12).keys()].map((n) => n + 1), (n) => String(n));
    const mw = wheel([...Array(12).keys()].map((n) => n * 5), (n) => String(n).padStart(2, '0'));
    const row = el('div', 'wheels');
    row.append(hw.el, el('b', null, 'h'), mw.el);
    body.appendChild(row);
    setOk(() => trySubmit({ h: hw.get(), m: mw.get() }));
  },

  word(body, d) {
    const answer = el('div', 'answer', '·'.repeat(d.length)), pool = el('div', 'pool');
    let typed = '';
    const used = [];
    const paint = () => { answer.textContent = typed + '·'.repeat(Math.max(0, d.length - typed.length)); };
    d.letters.forEach((l, i) => {
      const b = el('button', 'btn', l == null ? '?' : l);
      b.disabled = l == null;
      b.addEventListener('click', () => { typed += l; b.disabled = true; used.push(b); paint(); });
      pool.appendChild(b);
    });
    const clear = el('button', 'btn', 'Effacer');
    clear.addEventListener('click', () => { typed = ''; used.splice(0).forEach((b) => { b.disabled = false; }); paint(); });
    body.append(el('p', 'bigtext', 'Remets les lettres des runes dans l\'ordre pour former le mot.'), answer, pool, clear);
    setOk(() => trySubmit(typed));
  },

  suite(body, d) {
    body.append(el('p', 'bigtext', `${d.terms.join(' · ')} · ?`));
    const tens = wheel([...Array(10).keys()]), units = wheel([...Array(10).keys()]);
    const row = el('div', 'wheels');
    row.append(tens.el, units.el);
    body.append(el('p', 'small', 'Quel nombre vient ensuite ?'), row);
    setOk(() => trySubmit(tens.get() * 10 + units.get()));
  },
};

export const Games = {
  open(data, onSubmit) {
    this.close();
    submit = onSubmit; current = data.game;
    const body = $('panel-body');
    body.textContent = '';
    $('panel-msg').textContent = '';
    $('btn-panel-ok').hidden = true;
    $('panel-title').textContent = TITLES[data.game] || 'Panneau';
    BUILDERS[data.game](body, data);
    $('dialog-panel').hidden = false;
  },
  close() { timers.forEach(clearTimeout); timers = []; current = null; $('dialog-panel').hidden = true; },
  isOpen() { return current !== null; },
  message(msg) { $('panel-msg').textContent = msg; },
};

export function bindGames() {
  $('btn-panel-close').addEventListener('click', () => Games.close());
}
