// 7-fx.js — rendu Canvas (scène, personnage, particules, textes flottants).
import { CONFIG } from './1-config.js';
import { STEP_TYPES, themeFor } from './2-data.js';
import { GameEngine } from './5-engine.js';

const UX = CONFIG.STAGE_W / CONFIG.FLOOR_WIDTH;   // unités logiques → pixels
const GY = CONFIG.GROUND_Y;

export const Fx = {
  ctx: null,
  particles: [],
  texts: [],
  flash: 0,
  flashColor: '#fff',
  t: 0,

  init(canvas) {
    this.ctx = canvas.getContext('2d');
    this.ctx.setTransform(CONFIG.STAGE_SCALE, 0, 0, CONFIG.STAGE_SCALE, 0, 0);
  },

  burst(x, color, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 60;
      this.particles.push({ x: x * UX, y: GY - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.7, color });
    }
  },
  text(x, str, color = '#fff') { this.texts.push({ x: x * UX, y: GY - 44, str, color, life: 1.2 }); },
  flashScreen(color = '#fff') { this.flash = 0.6; this.flashColor = color; },

  draw(run, dt) {
    const c = this.ctx;
    if (!c || !run) return;
    this.t += dt;
    const layout = GameEngine.buildFloor(run.seed, run.floor);
    const th = themeFor(run.floor);
    this.drawRoom(c, th);
    this.drawStairs(c, layout, run, th);
    layout.steps.forEach((s, i) => { if (!run.done.includes(i)) this.drawStep(c, s); });
    this.drawPlayer(c, run);
    if (run.hintT > 0 && run.status === 'playing') this.drawHint(c, GameEngine.nextTarget(run));
    this.drawParticles(c, dt);
  },

  drawRoom(c, th) {
    c.fillStyle = th.wall; c.fillRect(0, 0, CONFIG.STAGE_W, GY);
    c.strokeStyle = th.brick; c.lineWidth = 2;
    for (let row = 0, y = 0; y < GY; row++, y += 20) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(CONFIG.STAGE_W, y);
      for (let x = (row % 2) * 20; x < CONFIG.STAGE_W; x += 40) { c.moveTo(x, y); c.lineTo(x, y + 20); }
      c.stroke();
    }
    // meurtrière lumineuse
    const glow = 0.5 + 0.2 * Math.sin(this.t * 2);
    c.fillStyle = th.accent; c.globalAlpha = glow;
    c.fillRect(CONFIG.STAGE_W / 2 - 4, 30, 8, 36); c.globalAlpha = 1;
    c.fillStyle = th.floor; c.fillRect(0, GY, CONFIG.STAGE_W, CONFIG.STAGE_H - GY);
    c.fillStyle = th.accent; c.globalAlpha = 0.5; c.fillRect(0, GY, CONFIG.STAGE_W, 2); c.globalAlpha = 1;
  },

  drawStairs(c, layout, run, th) {
    const x = layout.stairsX * UX, unlocked = run.done.length >= layout.steps.length;
    c.fillStyle = '#07040c'; c.fillRect(x - 18, GY - 52, 36, 52);               // encadrement
    c.fillStyle = unlocked ? th.accent : '#3a2c55';
    for (let i = 0; i < 5; i++) c.fillRect(x - 15 + i * 4, GY - 10 - i * 8, 30 - i * 4, 4); // marches
    if (!unlocked) {
      c.fillStyle = '#e05252'; c.fillRect(x - 14, GY - 30, 28, 6);               // barre verrouillée
      c.fillStyle = '#f2c14e'; c.fillRect(x - 4, GY - 36, 8, 12);                // cadenas
    } else {
      c.globalAlpha = 0.25 + 0.15 * Math.sin(this.t * 4); c.fillStyle = th.accent;
      c.fillRect(x - 18, GY - 52, 36, 52); c.globalAlpha = 1;
    }
  },

  drawStep(c, s) {
    const x = s.x * UX, y = GY - 10 + Math.sin(this.t * 3 + s.x) * 2, col = STEP_TYPES[s.type].color;
    c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 3;
    if (s.type === 'key') {
      c.beginPath(); c.arc(x - 5, y - 6, 5, 0, Math.PI * 2); c.stroke();
      c.fillRect(x, y - 8, 12, 3); c.fillRect(x + 8, y - 5, 3, 5);
    } else {
      c.fillStyle = '#555'; c.fillRect(x - 8, y - 2, 16, 6);
      c.beginPath(); c.moveTo(x, y - 2); c.lineTo(x + 8, y - 18); c.stroke();
      c.beginPath(); c.arc(x + 8, y - 18, 3.5, 0, Math.PI * 2); c.fill();
    }
  },

  drawPlayer(c, run) {
    const x = run.x * UX, sw = run.moving ? Math.sin(run.walk * 12) * 4 : 0, d = run.dir;
    c.fillStyle = '#2b2236';                                                    // jambes
    c.fillRect(x - 5 + sw, GY - 8, 4, 8); c.fillRect(x + 1 - sw, GY - 8, 4, 8);
    c.fillStyle = '#4aa3df'; c.fillRect(x - 6, GY - 22, 12, 15);                // corps
    c.fillStyle = '#f2d1b0'; c.beginPath(); c.arc(x, GY - 28, 6, 0, Math.PI * 2); c.fill(); // tête
    c.fillStyle = '#14101c'; c.fillRect(x + d * 2.5 - 1, GY - 30, 2, 3);        // œil
  },

  drawHint(c, targetX) {
    const x = targetX * UX, y = GY - 62 + Math.sin(this.t * 6) * 4;
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(x - 8, y - 10); c.lineTo(x + 8, y - 10); c.lineTo(x, y + 2); c.closePath(); c.fill();
  },

  drawParticles(c, dt) {
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
      c.globalAlpha = Math.min(1, p.life * 2); c.fillStyle = p.color; c.fillRect(p.x, p.y, 3, 3);
    }
    this.texts = this.texts.filter((t) => (t.life -= dt) > 0);
    c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center';
    for (const t of this.texts) {
      t.y -= 18 * dt; c.globalAlpha = Math.min(1, t.life * 2); c.fillStyle = t.color; c.fillText(t.str, t.x, t.y);
    }
    if (this.flash > 0) {
      c.globalAlpha = this.flash; c.fillStyle = this.flashColor;
      c.fillRect(0, 0, CONFIG.STAGE_W, CONFIG.STAGE_H);
      this.flash = Math.max(0, this.flash - dt * 2);
    }
    c.globalAlpha = 1;
  },
};
