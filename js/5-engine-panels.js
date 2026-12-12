// 5-engine-panels.js — mini-jeux à panneau (ZÉRO DOM) : Simon, lampes liées, horloge, mot mystère, suite logique.
// Le joueur ouvre un panneau (événement « panel »), l'UI joue le mini-jeu puis appelle submitPanel().
import { CONFIG } from './1-config.js';
import { WORDS, HOUR_NAMES, PANEL_TYPES } from './2-data.js';
import { shuffle } from './4-utils.js';
import { GameEngine } from './5-engine.js';
import { placeItems } from './5-engine-puzzles.js';

const GRID = 3;
const pad2 = (n) => String(n).padStart(2, '0');
const lerpInt = (range, depth, extra) => Math.min(range[1], Math.round(range[0] + (range[1] - range[0]) * depth) + extra);

// Appuyer sur une lampe inverse son état et celui de ses voisines (haut, bas, gauche, droite).
export function lampsToggle(grid, i) {
  const g = [...grid], r = Math.floor(i / GRID), c = i % GRID;
  for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < GRID && cc >= 0 && cc < GRID) g[rr * GRID + cc] = !g[rr * GRID + cc];
  }
  return g;
}

function genClock(rnd, level) {
  if (level === 0) {
    const h = 1 + Math.floor(rnd() * 12), m = 15 * Math.floor(rnd() * 4);
    return { answer: { h, m }, text: `Règle l'horloge sur ${h} h ${pad2(m)}.` };
  }
  const bh = 1 + Math.floor(rnd() * 12);
  const bm = level === 1 ? 15 * Math.floor(rnd() * 4) : 5 * Math.floor(rnd() * 12);
  const off = level === 1 ? 15 * (1 + Math.floor(rnd() * 3)) : 5 * (4 + Math.floor(rnd() * 15));
  const label = { 15: 'un quart d\'heure', 30: 'une demi-heure', 45: 'trois quarts d\'heure' }[off] || `${off} minutes`;
  const total = bh * 60 + bm + off;
  return {
    answer: { h: ((Math.floor(total / 60) + 11) % 12) + 1, m: total % 60 },
    text: `Il est ${bh} h ${pad2(bm)}. Dans ${label}, règle l'horloge sur l'heure qu'il sera.`,
  };
}

// Suite de nombres : on montre les premiers termes, la réponse est le suivant (≤ 99).
function genSuite(rnd, level) {
  const kinds = level === 0 ? ['add'] : level === 1 ? ['add', 'mul', 'diff'] : ['mul', 'diff', 'fib', 'sq'];
  const pick = (n) => 1 + Math.floor(rnd() * n);
  for (let t = 0; t < 40; t++) {
    const kind = kinds[Math.floor(rnd() * kinds.length)];
    let seq;
    if (kind === 'add') { const s = pick(15), st = 1 + pick(6); seq = Array.from({ length: 5 }, (_, i) => s + st * i); }
    else if (kind === 'mul') { const s = pick(4), r = 1 + pick(2); seq = Array.from({ length: 5 }, (_, i) => s * r ** i); }
    else if (kind === 'diff') { let v = pick(10); const d0 = pick(3); seq = [v]; for (let i = 0; i < 4; i++) { v += d0 + i; seq.push(v); } }
    else if (kind === 'fib') { seq = [pick(3), pick(3)]; while (seq.length < 6) seq.push(seq[seq.length - 1] + seq[seq.length - 2]); }
    else { const s = pick(4); seq = Array.from({ length: 5 }, (_, i) => (s + i) ** 2); }
    const answer = seq[seq.length - 1];
    if (answer <= 99) return { terms: seq.slice(0, -1), answer };
  }
  return { terms: [2, 4, 6, 8], answer: 10 };
}

Object.assign(GameEngine, {
  lampsToggle,

  genPanelStage(rnd, type, depth, boss, plats) {
    const extra = boss ? CONFIG.BOSS_BONUS : 0;
    const level = Math.min(2, CONFIG.PANEL_LEVEL_AT.filter((t) => depth >= t).length + extra);
    const panel = (p) => ({ kind: 'panel', ...p });
    if (type === 'simon') {
      const seq = Array.from({ length: lerpInt(CONFIG.SIMON_LEN, depth, extra) }, () => Math.floor(rnd() * 4));
      return { type, seq, items: [panel(placeItems(rnd, 1, plats)[0])] };
    }
    if (type === 'lamps') {
      const presses = shuffle(rnd, [...Array(GRID * GRID).keys()]).slice(0, lerpInt(CONFIG.LAMPS_PRESSES, depth, extra));
      let grid = Array(GRID * GRID).fill(true);
      for (const p of presses) grid = lampsToggle(grid, p);
      if (grid.every(Boolean)) { grid = lampsToggle(grid, presses[0]); presses.shift(); }   // jamais déjà résolu
      return { type, grid, presses, items: [panel(placeItems(rnd, 1, plats)[0])] };
    }
    if (type === 'clock') {
      const ps = placeItems(rnd, 2, plats), c = genClock(rnd, level);
      return { type, answer: c.answer, text: c.text, items: [{ kind: 'note', ...ps[0] }, panel(ps[1])] };
    }
    if (type === 'word') {
      const len = depth >= CONFIG.WORD5_AT || boss ? 5 : 4, list = WORDS[len];
      const word = list[Math.floor(rnd() * list.length)];
      let letters = shuffle(rnd, word.split(''));
      for (let t = 0; t < 20 && letters.join('') === word; t++) letters = shuffle(rnd, word.split(''));
      const ps = placeItems(rnd, len + 1, plats);
      const items = letters.map((letter, pos) => ({ kind: 'rune', ...ps[pos], pos, letter }));
      items.push(panel(ps[len]));
      return { type, word, letters, items };
    }
    const s = genSuite(rnd, level);                                // suite
    return { type: 'suite', terms: s.terms, answer: s.answer, items: [panel(placeItems(rnd, 1, plats)[0])] };
  },

  usePanelItem(run, L, st, i) {
    const it = st.items[i];
    if (it.kind === 'note') {
      run.seen = true;
      this.emit('note', { text: st.text, x: it.x, y: it.y });
      return 'note';
    }
    if (it.kind === 'rune') {
      run.revealed[it.pos] = true;
      this.emit('clue', { label: `Rune ${it.pos + 1}`, text: it.letter, x: it.x, y: it.y });
      return 'clue';
    }
    this.emit('panel', this.panelData(run));
    return 'panel';
  },

  // Données nécessaires à l'UI pour afficher le mini-jeu de l'étape en cours (null si aucun).
  panelData(run) {
    const st = this.layoutOf(run).stages[run.stage];
    if (!st || !PANEL_TYPES.includes(st.type)) return null;
    const d = { game: st.type };
    if (st.type === 'simon') d.seq = [...st.seq];
    else if (st.type === 'lamps') d.grid = [...st.grid];
    else if (st.type === 'clock') d.note = run.seen ? st.text : null;
    else if (st.type === 'word') { d.letters = st.letters.map((l, i) => (run.revealed[i] ? l : null)); d.length = st.word.length; }
    else d.terms = [...st.terms];
    return d;
  },

  // Valide la réponse du joueur : Simon = tableau de couleurs, lampes = tableau d'appuis, horloge = { h, m },
  // mot = texte, suite = nombre. Retourne true si l'étape est résolue.
  submitPanel(run, payload) {
    if (!run || run.status !== 'playing') return false;
    const L = this.layoutOf(run), st = L.stages[run.stage];
    if (!st || !PANEL_TYPES.includes(st.type)) return false;
    let ok = false;
    if (st.type === 'simon') ok = Array.isArray(payload) && payload.length === st.seq.length && st.seq.every((v, i) => v === payload[i]);
    else if (st.type === 'lamps') {
      ok = Array.isArray(payload) && payload.every((i) => Number.isInteger(i) && i >= 0 && i < GRID * GRID)
        && payload.reduce((g, i) => lampsToggle(g, i), st.grid).every(Boolean);
    } else if (st.type === 'clock') ok = !!payload && payload.h === st.answer.h && payload.m === st.answer.m;
    else if (st.type === 'word') ok = String(payload).toUpperCase() === st.word;
    else ok = Number(payload) === st.answer;
    if (ok) { this.emit('solved', { game: st.type }); this.advance(run, L); return true; }
    run.timeLeft = Math.max(1, run.timeLeft - CONFIG.PANEL_PENALTY_SEC);
    this.emit('wrongpanel', { game: st.type });
    return false;
  },

  // Objectif suivant pour les énigmes à panneau.
  panelTarget(run, st, items) {
    const nearest = (list) => list.reduce((a, b) => (Math.abs(a.x - run.x) + Math.abs(a.y - run.y) <= Math.abs(b.x - run.x) + Math.abs(b.y - run.y) ? a : b));
    const panel = items.find((it) => it.kind === 'panel');
    if (st.type === 'clock') return run.seen ? panel : items.find((it) => it.kind === 'note');
    if (st.type === 'word') {
      const runes = items.filter((it) => it.kind === 'rune' && !run.revealed[it.pos]);
      return runes.length ? nearest(runes) : panel;
    }
    return panel;
  },

  panelProgress(run, st) {
    if (st.type === 'word') return `${run.revealed.slice(0, st.word.length).filter(Boolean).length}/${st.word.length}`;
    if (st.type === 'clock') return `${run.seen ? 1 : 0}/1`;
    return '0/1';
  },
});
