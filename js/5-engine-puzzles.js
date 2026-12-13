// 5-engine-puzzles.js — énigmes (ZÉRO DOM). Étend GameEngine : génération, interactions, indices.
// Types : keys (ramasser), code (cadenas), levers (séquence à mémoriser), combine (assembler une clé).
import { CONFIG } from './1-config.js';
import { KEY_ITEMS, CONSUMABLE, LEVER_COLORS, PANEL_TYPES, PUZZLE_NAMES } from './2-data.js';
import { shuffle } from './4-utils.js';
import { GameEngine } from './5-engine.js';

// Emplacements des objets : chacun sur une plateforme (x, y, pi = index de la plateforme), espacés d'au moins
// ITEM_MIN_GAP sur une même plateforme, dans un ordre aléatoire. Repli : alignés au sol.
export function placeItems(rnd, n, plats) {
  const lo = CONFIG.ITEM_MIN_X, hi = CONFIG.ITEM_MAX_X, out = [];
  for (let tries = 0; out.length < n && tries < 160; tries++) {
    const pi = Math.floor(rnd() * plats.length), p = plats[pi];
    const a = Math.max(lo, p.x0 + 1), b = Math.min(hi, p.x1 - 1);
    if (b - a < 4) continue;
    const x = a + rnd() * (b - a);
    if (out.every((o) => o.y !== p.y || Math.abs(o.x - x) >= CONFIG.ITEM_MIN_GAP)) out.push({ x, y: p.y, pi });
  }
  if (out.length < n) { out.length = 0; for (let i = 0; i < n; i++) out.push({ x: lo + ((hi - lo) * i) / Math.max(1, n - 1), y: 0, pi: 0 }); }
  return shuffle(rnd, out);
}

// Écriture d'un chiffre : 0 = tel quel, 1 = somme, 2 = produit (+ reste).
function exprFor(rnd, d, level) {
  if (level === 0) return String(d);
  if (level === 1 || d < 4) { const a = Math.floor(rnd() * (d + 1)); return `${a}+${d - a}`; }
  const prods = [];
  for (let a = 2; a <= 4; a++) for (let b = 2; b <= 4; b++) if (a * b <= d) prods.push([a, b]);
  const [a, b] = prods[Math.floor(rnd() * prods.length)], c = d - a * b;
  return c ? `${a}×${b}+${c}` : `${a}×${b}`;
}

const atDepth = (list, depth) => list.filter((t) => depth >= t).length;

Object.assign(GameEngine, {
  genStage(rnd, type, depth, boss, plats) {
    const k = depth;
    if (PANEL_TYPES.includes(type)) return this.genPanelStage(rnd, type, depth, boss, plats);
    const extra = boss ? CONFIG.BOSS_BONUS : 0;
    if (type === 'keys') {
      const n = 1 + CONFIG.EXTRA_KEY_CHANCE.filter((c) => rnd() < c).length;
      const ps = placeItems(rnd, n, plats);
      return { type, items: ps.map((p, i) => ({ kind: i === 0 ? 'key' : KEY_ITEMS[Math.floor(rnd() * KEY_ITEMS.length)], ...p })) };
    }
    if (type === 'code') {
      const level = Math.min(2, atDepth(CONFIG.CODE_EXPR_AT, k) + extra);
      const code = Array.from({ length: CONFIG.CODE_LEN }, () => Math.floor(rnd() * 10));
      const ps = placeItems(rnd, code.length, plats);
      return { type, code, items: code.map((d, i) => ({ kind: 'plaque', ...ps[i], pos: i, text: exprFor(rnd, d, level) })) };
    }
    if (type === 'levers') {
      const len = Math.min(LEVER_COLORS.length, CONFIG.SEQ_BASE + atDepth(CONFIG.SEQ_BONUS_AT, k) + extra);
      const n = Math.min(LEVER_COLORS.length, len + 1);
      const seq = shuffle(rnd, [...Array(n).keys()]).slice(0, len);
      const ps = placeItems(rnd, n + 1, plats);
      const items = Array.from({ length: n }, (_, c) => ({ kind: 'lever', ...ps[c], c }));
      items.push({ kind: 'seq', ...ps[n] });
      return { type, seq, items };
    }
    const ps = placeItems(rnd, 3, plats);                         // combine
    return { type: 'combine', items: [{ kind: 'part', id: 0, ...ps[0] }, { kind: 'part', id: 1, ...ps[1] }, { kind: 'bench', ...ps[2] }] };
  },

  advance(run, L) {
    run.stage += 1; run.taken = []; run.prog = 0; run.seen = false;
    run.revealed = Array(CONFIG.REVEAL_SLOTS).fill(false);
    this.emit('stage', { index: run.stage, total: L.stages.length, done: run.stage >= L.stages.length, boss: L.boss });
  },

  // Action du joueur : utiliser l'objet le plus proche, sinon l'escalier (verrouillé / cadenas / descente).
  interact(run) {
    if (!run || run.status !== 'playing') return 'none';
    const L = this.layoutOf(run), st = L.stages[run.stage];
    if (st) {
      let best = -1, bd = Infinity;
      st.items.forEach((it, i) => {
        const d = Math.abs(it.x - run.x) + Math.abs(it.y - run.y) / 2;
        if (this.near(run, it) && d < bd && !(CONSUMABLE.includes(it.kind) && run.taken.includes(i))) { best = i; bd = d; }
      });
      if (best >= 0) return this.useItem(run, L, st, best);
    }
    if (this.near(run, { x: L.stairsX, y: 0 })) {
      if (!st) return this.descend(run);
      if (st.type === 'code') { this.emit('keypad', {}); return 'keypad'; }
      this.emit('locked', {});
      return 'locked';
    }
    this.emit('nothing', {});
    return 'nothing';
  },

  useItem(run, L, st, i) {
    const it = st.items[i];
    switch (it.kind) {
      case 'key': case 'gem': {
        run.taken.push(i);
        const left = st.items.length - run.taken.length;
        this.emit('step', { kind: it.kind, x: it.x, y: it.y, left });
        if (!left) this.advance(run, L);
        return 'step';
      }
      case 'part':
        run.taken.push(i);
        this.emit('step', { kind: 'part', x: it.x, y: it.y, left: 2 - run.taken.length });
        return 'step';
      case 'bench':
        if (run.taken.length >= 2) { this.emit('craft', { x: it.x, y: it.y }); this.advance(run, L); return 'craft'; }
        this.emit('need', {});
        return 'need';
      case 'plaque':
        run.revealed[it.pos] = true;
        this.emit('clue', { label: `Indice ${['I', 'II', 'III'][it.pos]}`, text: it.text, x: it.x, y: it.y });
        return 'clue';
      case 'seq':
        run.seen = true;
        this.emit('sequence', { seq: [...st.seq], x: it.x, y: it.y });
        return 'sequence';
      case 'panel': case 'note': case 'rune':
        return this.usePanelItem(run, L, st, i);
      default: {                                                  // lever
        const ok = it.c === st.seq[run.prog];
        if (ok) run.prog += 1; else { run.prog = 0; run.timeLeft = Math.max(1, run.timeLeft - CONFIG.WRONG_LEVER_PENALTY_SEC); }
        this.emit('lever', { ok, x: it.x, y: it.y, c: it.c, prog: run.prog, need: st.seq.length });
        if (ok && run.prog >= st.seq.length) this.advance(run, L);
        return 'lever';
      }
    }
  },

  descend(run) {
    run.floor -= 1;
    this.resetFloor(run);
    if (run.floor <= 0) {
      run.floor = 0;
      run.status = 'won';
      this.emit('won', { elapsed: run.elapsed, stars: this.stars(run) });
      return 'won';
    }
    const L = this.enterFloor(run);
    this.emit('descend', { floor: run.floor, boss: L.boss, dark: L.dark, rule: L.rule });
    return 'descend';
  },

  // Cadenas : digits = tableau de chiffres saisis. Retourne true si le code est bon.
  submitCode(run, digits) {
    if (!run || run.status !== 'playing') return false;
    const st = this.layoutOf(run).stages[run.stage];
    if (!st || st.type !== 'code') return false;
    if (st.code.length === digits.length && st.code.every((d, i) => d === digits[i])) {
      this.emit('unlocked', {});
      this.advance(run, this.layoutOf(run));
      return true;
    }
    run.timeLeft = Math.max(1, run.timeLeft - CONFIG.WRONG_CODE_PENALTY_SEC);
    this.emit('wrongcode', {});
    return false;
  },

  // Indices déjà lus pour le cadenas (null = pas encore trouvé).
  codeClues(run) {
    const st = this.layoutOf(run).stages[run.stage];
    return st && st.type === 'code' ? st.items.map((it) => (run.revealed[it.pos] ? it.text : null)) : [];
  },

  // Prochain objectif : { x, kind }.
  nextTarget(run) {
    const L = this.layoutOf(run), st = L.stages[run.stage];
    const stairs = { x: L.stairsX, y: 0, kind: 'stairs' };
    if (!st) return stairs;
    const nearest = (list) => list.reduce((a, b) => (Math.abs(a.x - run.x) + Math.abs(a.y - run.y) <= Math.abs(b.x - run.x) + Math.abs(b.y - run.y) ? a : b));
    const items = st.items.map((it, i) => ({ ...it, i }));
    if (st.type === 'keys') return nearest(items.filter((it) => !run.taken.includes(it.i)));
    if (st.type === 'code') {
      const left = items.filter((it) => !run.revealed[it.pos]);
      return left.length ? nearest(left) : stairs;
    }
    if (st.type === 'levers') {
      return run.seen ? items.find((it) => it.kind === 'lever' && it.c === st.seq[run.prog]) : items.find((it) => it.kind === 'seq');
    }
    if (PANEL_TYPES.includes(st.type)) return this.panelTarget(run, st, items);
    const parts = items.filter((it) => it.kind === 'part' && !run.taken.includes(it.i));
    return parts.length ? nearest(parts) : items.find((it) => it.kind === 'bench');
  },

  // Texte du compteur de progression affiché dans le HUD.
  progress(run) {
    const L = this.layoutOf(run), st = L.stages[run.stage];
    if (!st) return { label: 'Escalier', text: 'Ouvert' };
    const label = { keys: 'Objets', code: 'Indices', levers: 'Leviers', combine: 'Pièces', clock: 'Horloge', word: 'Runes' }[st.type] || PUZZLE_NAMES[st.type];
    let text = `${run.taken.length}/2`;                                   // combine
    if (st.type === 'keys') text = `${run.taken.length}/${st.items.length}`;
    else if (st.type === 'code') text = `${run.revealed.filter(Boolean).length}/${st.code.length}`;
    else if (st.type === 'levers') text = `${run.prog}/${st.seq.length}`;
    else if (PANEL_TYPES.includes(st.type)) text = this.panelProgress(run, st);
    return { label: L.boss ? `Gardien ${run.stage + 1}/${L.stages.length}` : label, text };
  },

  // À appeler uniquement via EffortBridge.requestAction('hint', ...).
  applyHint(run) {
    if (!run || run.status !== 'playing') return;
    run.timeLeft = Math.max(1, run.timeLeft - CONFIG.HINT_PENALTY_SEC);
    run.hintT = CONFIG.HINT_DURATION_SEC;
    run.hints += 1;
    this.emit('hint', {});
  },
});
