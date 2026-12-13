// 7-fx-scene.js — dessin de la salle : décors par ambiance, escalier, objets, flammes, sablier.
import { CONFIG } from './1-config.js';
import { ITEM_KINDS, LEVER_COLORS } from './2-data.js';
import { GameEngine } from './5-engine.js';

export const UX = CONFIG.STAGE_W / CONFIG.FLOOR_WIDTH;   // unités logiques → pixels
const W = CONFIG.STAGE_W;
let GY = CONFIG.GROUND_Y;
let DY = GY - 150;                                        // décalage vertical des décors (conçus pour un sol à 150)
let H = CONFIG.STAGE_H;
export let UY = UX;                                       // pixels par unité de hauteur (réduit sur les écrans courts)
// Appelé quand la hauteur de la scène change (taille de l'écran).
export function setStageHeight(h) {
  H = h; GY = h - CONFIG.GROUND_MARGIN; DY = GY - 150;
  UY = Math.min(UX, (h - CONFIG.GROUND_MARGIN) / CONFIG.WORLD_H);
}
// Ordonnée écran du sol d'une plateforme / d'un objet situé à la hauteur y.
export const yScreen = (y) => GY - (y || 0) * UY;

// --- Décors (un par ambiance) ---
const DECOR = {
  beams(c) {
    c.strokeStyle = '#150e22'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(90, 70); c.moveTo(W, 0); c.lineTo(W - 90, 70); c.moveTo(0, 40); c.lineTo(W, 40); c.stroke();
    c.strokeStyle = '#6b5a8a'; c.lineWidth = 1;
    for (let i = 1; i < 5; i++) { c.beginPath(); c.arc(0, 0, i * 12, 0, Math.PI / 2); c.stroke(); }
  },
  shelves(c) {
    for (const x0 of [24, W - 124]) {
      c.fillStyle = '#1b120d'; c.fillRect(x0, 22, 100, 100);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) {
        c.fillStyle = ['#a33', '#36a', '#3a6', '#cb4', '#85b'][(i * 3 + r * 2) % 5];
        c.fillRect(x0 + 4 + i * 8, 28 + r * 32 + (i % 3), 6, 26 - (i % 3));
      }
    }
  },
  pots(c) {
    c.strokeStyle = '#777'; c.fillStyle = '#9a9a9a'; c.lineWidth = 1;
    for (const x of [60, 130, 230, 300]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 38 + (x % 20)); c.stroke(); c.beginPath(); c.arc(x, 44 + (x % 20), 7, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#4a3a2a'; c.fillRect(0, 100, W, 5);
  },
  bars(c) {
    c.fillStyle = '#6fa8d6'; c.globalAlpha = 0.25; c.fillRect(60, 24, 60, 70); c.fillRect(240, 24, 60, 70); c.globalAlpha = 1;
    c.fillStyle = '#0d1319';
    for (const x0 of [60, 240]) for (let i = 0; i <= 4; i++) c.fillRect(x0 + i * 14 - 1, 24, 3, 70);
  },
  furnace(c, t) {
    c.fillStyle = '#1a0d08'; c.fillRect(W - 90, 60, 70, 90);
    c.fillStyle = '#ff6a1f'; c.globalAlpha = 0.6 + 0.3 * Math.sin(t * 7); c.fillRect(W - 78, 84, 46, 36); c.globalAlpha = 1;
    c.strokeStyle = '#555'; c.lineWidth = 2;
    for (const x of [40, 80]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 60); c.stroke(); }
  },
  lava(c, t) {
    c.strokeStyle = '#ff3d1f'; c.lineWidth = 2; c.globalAlpha = 0.45 + 0.3 * Math.sin(t * 3);
    for (const x of [40, 140, 250, 320]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 10, 30); c.lineTo(x - 6, 60); c.lineTo(x + 8, 100); c.stroke(); }
    c.globalAlpha = 1;
  },
};

export function drawRoom(c, th, t) {
  c.fillStyle = th.wall; c.fillRect(0, 0, W, GY);
  c.strokeStyle = th.brick; c.lineWidth = 2;
  for (let row = 0, y = 0; y < GY; row++, y += 20) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(W, y);
    for (let x = (row % 2) * 20; x < W; x += 40) { c.moveTo(x, y); c.lineTo(x, y + 20); }
    c.stroke();
  }
  c.save(); c.translate(0, DY);
  (DECOR[th.deco] || DECOR.beams)(c, t);
  c.restore();
  c.fillStyle = th.accent; c.globalAlpha = 0.5 + 0.2 * Math.sin(t * 2);          // meurtrière lumineuse
  c.fillRect(W / 2 - 4, 30 + DY, 8, 36);
  for (let yy = 30 + DY - 80, i = 1; yy > 8; yy -= 80, i++) c.fillRect(W / 2 + (i % 2 ? -90 : 90) - 4, yy, 8, 36);   // tour plus haute : meurtrières en étage
  c.globalAlpha = 1;
  c.fillStyle = th.floor; c.fillRect(0, GY, W, H - GY);
  c.fillStyle = th.accent; c.globalAlpha = 0.5; c.fillRect(0, GY, W, 2); c.globalAlpha = 1;
}

// Plateformes (corniches de pierre) au-dessus du sol ; on peut les traverser par en dessous en sautant.
export function drawPlatforms(c, L, th) {
  for (const p of L.platforms) {
    if (p.y === 0) continue;
    const x0 = p.x0 * UX, x1 = p.x1 * UX, y = yScreen(p.y);
    c.fillStyle = th.brick; c.fillRect(x0, y, x1 - x0, 8);
    c.fillStyle = th.accent; c.globalAlpha = 0.6; c.fillRect(x0, y, x1 - x0, 2); c.globalAlpha = 1;
    c.fillStyle = th.floor; c.fillRect(x0, y + 8, x1 - x0, 3);
    c.fillStyle = th.brick;
    for (const bx of [x0 + 10, x1 - 10]) { c.beginPath(); c.moveTo(bx - 6, y + 11); c.lineTo(bx + 6, y + 11); c.lineTo(bx, y + 22); c.closePath(); c.fill(); }
  }
}

export function drawStairs(c, L, run, th, t) {
  const x = L.stairsX * UX, st = L.stages[run.stage], unlocked = !st;
  c.fillStyle = '#07040c'; c.fillRect(x - 18, GY - 52, 36, 52);
  c.fillStyle = unlocked ? th.accent : '#3a2c55';
  for (let i = 0; i < 5; i++) c.fillRect(x - 15 + i * 4, GY - 10 - i * 8, 30 - i * 4, 4);
  if (unlocked) {
    c.globalAlpha = 0.25 + 0.15 * Math.sin(t * 4); c.fillStyle = th.accent; c.fillRect(x - 18, GY - 52, 36, 52); c.globalAlpha = 1;
  } else if (st.type === 'code') {                                                // cadenas à code
    c.fillStyle = '#2a2a33'; c.fillRect(x - 12, GY - 40, 24, 22);
    c.fillStyle = '#f2c14e'; for (let i = 0; i < 3; i++) c.fillRect(x - 9 + i * 7, GY - 34, 5, 10);
  } else {
    c.fillStyle = '#e05252'; c.fillRect(x - 14, GY - 30, 28, 6);
    c.fillStyle = '#f2c14e'; c.fillRect(x - 4, GY - 36, 8, 12);
  }
}

function shape(c, idx, x, y, r) {
  c.beginPath();
  if (idx === 0) c.arc(x, y, r, 0, Math.PI * 2);
  else if (idx === 1) c.rect(x - r, y - r, 2 * r, 2 * r);
  else if (idx === 2) { c.moveTo(x, y - r); c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); c.closePath(); }
  else if (idx === 3) { c.moveTo(x, y - r - 1); c.lineTo(x + r + 1, y); c.lineTo(x, y + r + 1); c.lineTo(x - r - 1, y); c.closePath(); }
  else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.5 : r + 1; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.fill();
}

// Panneaux des mini-jeux : l'icône dépend de l'énigme.
function drawPanel(c, x, type, t, base) {
  const y = base - 52;
  c.fillStyle = '#1b1530'; c.fillRect(x - 15, y, 30, 34);
  c.strokeStyle = '#7fd1ff'; c.lineWidth = 1.5; c.strokeRect(x - 15, y, 30, 34);
  if (type === 'simon') {
    for (let k = 0; k < 4; k++) { c.fillStyle = LEVER_COLORS[k].color; c.fillRect(x - 12 + (k % 2) * 13, y + 3 + Math.floor(k / 2) * 15, 11, 13); }
  } else if (type === 'lamps') {
    for (let k = 0; k < 9; k++) { c.fillStyle = (k + Math.floor(t * 2)) % 3 ? '#f2c14e' : '#4a3d1f'; c.beginPath(); c.arc(x - 8 + (k % 3) * 8, y + 8 + Math.floor(k / 3) * 9, 3, 0, Math.PI * 2); c.fill(); }
  } else if (type === 'clock') {
    c.fillStyle = '#e8e2f5'; c.beginPath(); c.arc(x, y + 17, 12, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#14101c'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y + 17); c.lineTo(x, y + 9); c.moveTo(x, y + 17); c.lineTo(x + 7, y + 20); c.stroke();
  } else {
    c.fillStyle = '#e8e2f5'; c.font = 'bold 18px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(type === 'word' ? 'Abc' : '?', x, y + 24);
  }
}

function drawItem(c, it, i, run, st, t) {
  const base = yScreen(it.y), x = it.x * UX, y = base - 10 + Math.sin(t * 3 + it.x) * 2;
  const gold = ITEM_KINDS.key.color;
  c.fillStyle = c.strokeStyle = ITEM_KINDS[it.kind].color; c.lineWidth = 3;
  switch (it.kind) {
    case 'key': case 'part':
      if (run.taken.includes(i)) return;
      if (it.kind === 'key' || it.id === 0) { c.beginPath(); c.arc(x - 5, y - 6, 5, 0, Math.PI * 2); c.stroke(); }
      if (it.kind === 'key' || it.id === 1) { c.fillStyle = gold; c.fillRect(x, y - 8, 12, 3); c.fillRect(x + 8, y - 5, 3, 5); }
      break;
    case 'gem':
      if (run.taken.includes(i)) return;
      c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 7, y - 6); c.lineTo(x, y + 2); c.lineTo(x - 7, y - 6); c.closePath(); c.fill();
      break;
    case 'plaque': {
      const read = run.revealed[it.pos];
      c.fillStyle = read ? '#6f6a80' : '#9b94b3'; c.fillRect(x - 9, base - 48, 18, 26);
      c.fillStyle = '#14101c'; c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(['I', 'II', 'III'][it.pos] || '?', x, base - 30);
      break;
    }
    case 'seq':
      c.fillStyle = '#d8d2e8'; c.fillRect(x - 13, base - 50, 26, 24);
      for (let k = 0; k < 3; k++) { c.fillStyle = LEVER_COLORS[(k * 2) % 5].color; c.fillRect(x - 9 + k * 7, base - 42, 5, 8); }
      break;
    case 'lever': {
      const pulled = st.seq.slice(0, run.prog).includes(it.c), a = pulled ? 0.8 : -0.8;
      c.fillStyle = '#555'; c.fillRect(x - 8, base - 6, 16, 6);
      c.strokeStyle = '#999'; c.beginPath(); c.moveTo(x, base - 6); c.lineTo(x + Math.sin(a) * 16, base - 6 - Math.cos(a) * 16); c.stroke();
      c.fillStyle = LEVER_COLORS[it.c].color; shape(c, it.c, x + Math.sin(a) * 16, base - 6 - Math.cos(a) * 16, 4);
      break;
    }
    case 'panel': drawPanel(c, x, st.type, t, base); break;
    case 'note':
      c.fillStyle = run.seen ? '#a89c7a' : '#e8d9a8'; c.fillRect(x - 9, base - 46, 18, 24);
      c.fillStyle = '#6b5a3a'; for (let k = 0; k < 4; k++) c.fillRect(x - 6, base - 42 + k * 5, 12, 1.5);
      break;
    case 'rune': {
      const read = run.revealed[it.pos];
      c.fillStyle = read ? '#5a4a78' : '#7a68a0'; c.beginPath(); c.arc(x, base - 14, 11, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f1ecf8'; c.font = 'bold 13px system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(read ? it.letter : '?', x, base - 10);
      break;
    }
    case 'bench':
      c.fillStyle = '#6b4a2c'; c.fillRect(x - 16, base - 16, 32, 6); c.fillRect(x - 13, base - 10, 4, 10); c.fillRect(x + 9, base - 10, 4, 10);
      c.fillStyle = '#888'; c.fillRect(x - 5, base - 22, 10, 6);
      break;
  }
}

export function drawItems(c, L, run, t) {
  const st = L.stages[run.stage];
  if (st) st.items.forEach((it, i) => drawItem(c, it, i, run, st, t));
}

function drawSpikes(c, h, s, x, y, t) {
  const hw = (h.w / 2) * UX, up = s === 2 ? 14 : s === 1 ? 5 + 2 * Math.sin(t * 40) : 2;
  c.fillStyle = s === 1 ? '#ffd24a' : '#cfd3e0';
  for (let i = -2; i <= 2; i++) { const sx = x + (i * hw) / 2.5; c.beginPath(); c.moveTo(sx - 3, y); c.lineTo(sx, y - up); c.lineTo(sx + 3, y); c.closePath(); c.fill(); }
}

export function drawEnemies(c, L, run, t) {
  for (const e of L.enemies) {
    const p = GameEngine.enemyPos(e, run.elapsed), x = p.x * UX, y = yScreen(p.y), f = Math.sin(t * 18) * 5, d = Math.cos(run.elapsed * e.speed + e.phase) >= 0 ? 1 : -1;
    c.fillStyle = '#2a1f3a';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 8, y - 8 - f, x - 14, y - 2 + f); c.quadraticCurveTo(x - 8, y + 1, x, y + 3); c.fill();
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 8, y - 8 - f, x + 14, y - 2 + f); c.quadraticCurveTo(x + 8, y + 1, x, y + 3); c.fill();
    c.fillStyle = '#3a2c50'; c.beginPath(); c.ellipse(x, y + 1, 4, 5, 0, 0, 6.3); c.fill();
    c.fillStyle = '#ff5a5a'; c.fillRect(x - 2 + d, y - 1, 1.5, 1.5); c.fillRect(x + 1 + d, y - 1, 1.5, 1.5);
  }
}

export function drawHazards(c, L, run, t) {
  for (const h of L.hazards) {
    const s = GameEngine.hazardState(h, run.elapsed), x = h.x * UX;
    if (h.spike) { drawSpikes(c, h, s, x, yScreen(h.y), t); continue; }
    c.fillStyle = '#ff6a1f'; c.globalAlpha = s === 0 ? 0.35 : 1;
    if (s === 0) c.fillRect(x - 8, GY - 3, 16, 3);
    else if (s === 1) { c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 40); c.fillStyle = '#ffd24a'; c.fillRect(x - 8, GY - 8, 16, 8); }
    else {
      const hgt = 34 + Math.sin(t * 25) * 6;
      c.beginPath(); c.moveTo(x - 10, GY); c.quadraticCurveTo(x - 6, GY - hgt, x, GY - hgt - 8); c.quadraticCurveTo(x + 6, GY - hgt, x + 10, GY); c.fill();
      c.fillStyle = '#ffd24a'; c.beginPath(); c.moveTo(x - 5, GY); c.quadraticCurveTo(x, GY - hgt * 0.7, x + 5, GY); c.fill();
    }
    c.globalAlpha = 1;
  }
}

const LOOT = { boots: ['#4ad0a0', 'Bottes'], freeze: ['#6ad4ff', 'Gel du temps'], lamp: ['#ffd24a', 'Lampe'] };
export function lootInfo(kind) { return LOOT[kind]; }
export function drawLoot(c, L, run, t) {
  if (!L.loot || run.loot) return;
  const x = L.loot.x * UX, y = yScreen(L.loot.y) - 12 + Math.sin(t * 3) * 2, col = LOOT[L.loot.kind][0];
  c.fillStyle = col; c.globalAlpha = 0.25 + 0.15 * Math.sin(t * 5); c.beginPath(); c.arc(x, y - 3, 12, 0, 6.3); c.fill(); c.globalAlpha = 1;
  c.fillStyle = col;
  if (L.loot.kind === 'boots') { c.fillRect(x - 5, y - 8, 5, 9); c.fillRect(x - 5, y, 11, 4); }
  else if (L.loot.kind === 'lamp') { c.beginPath(); c.arc(x, y - 2, 5, 0, 6.3); c.fill(); c.fillStyle = '#6b5a2a'; c.fillRect(x - 3, y + 3, 6, 3); }
  else { c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x + 6, y - 3); c.lineTo(x, y + 4); c.lineTo(x - 6, y - 3); c.closePath(); c.fill(); }
}

export function drawBonus(c, L, run, t) {
  if (!L.bonus || run.bonus) return;
  const x = L.bonus.x * UX, y = yScreen(L.bonus.y) - 8;
  c.globalAlpha = 0.45 + 0.35 * Math.sin(t * 5 + x);
  c.fillStyle = '#e8d9a8';
  c.beginPath(); c.moveTo(x - 5, y - 12); c.lineTo(x + 5, y - 12); c.lineTo(x, y - 6); c.lineTo(x + 5, y); c.lineTo(x - 5, y); c.lineTo(x, y - 6); c.closePath(); c.fill();
  c.globalAlpha = 1;
}
