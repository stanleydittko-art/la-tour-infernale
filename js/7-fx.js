// 7-fx.js — rendu Canvas : orchestration, personnage animé, étages sombres, particules, secousses.
import { CONFIG } from './1-config.js';
import { themeFor } from './2-data.js';
import { GameEngine, modeOf } from './5-engine.js';
import { UX, UY, yScreen, setStageHeight, drawRoom, drawPlatforms, drawStairs, drawItems, drawHazards, drawEnemies, drawBonus, drawLoot } from './7-fx-scene.js';

const W = CONFIG.STAGE_W;
let GY = CONFIG.GROUND_Y, H = CONFIG.STAGE_H;

export const Fx = {
  ctx: null,
  particles: [],
  texts: [],
  flash: 0,
  flashColor: '#fff',
  shake: 0,
  t: 0,

  init(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  },

  // Adapte la hauteur logique de la scène à l'espace disponible (même largeur logique, pas de déformation).
  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    H = Math.min(CONFIG.STAGE_H_MAX, Math.max(CONFIG.STAGE_H_MIN, Math.round((CONFIG.STAGE_W * r.height) / r.width)));
    GY = H - CONFIG.GROUND_MARGIN;
    CONFIG.STAGE_H = H; CONFIG.GROUND_Y = GY;
    setStageHeight(H);
    this.canvas.width = CONFIG.STAGE_W * CONFIG.STAGE_SCALE;
    this.canvas.height = H * CONFIG.STAGE_SCALE;
  },

  burst(x, color, n = 14, y = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 60;
      this.particles.push({ x: x * UX, y: yScreen(y) - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.7, color });
    }
  },
  text(x, str, color = '#fff', y = 0) { this.texts.push({ x: x * UX, y: yScreen(y) - 56, str, color, life: 1.4 }); },
  // Poussière au sol (atterrissage, élan, saut).
  dust(x, y, n = 6, spread = 40) {
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      this.particles.push({ x: x * UX + s * 3, y: yScreen(y) - 1, vx: s * (8 + Math.random() * spread), vy: -(4 + Math.random() * 14), life: 0.4, color: '#b9b2c9' });
    }
  },
  land(v) { this.squash = Math.min(0.3, v / 600); },
  flashScreen(color = '#fff') { this.flash = 0.6; this.flashColor = color; },
  shakeScreen(sec = 0.35) { this.shake = sec; },

  draw(run, dt) {
    const c = this.ctx;
    if (!c || !run) return;
    this.t += dt;
    c.setTransform(CONFIG.STAGE_SCALE, 0, 0, CONFIG.STAGE_SCALE, 0, 0);
    c.clearRect(0, 0, W, H);
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt); c.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8); }
    const L = GameEngine.layoutOf(run), th = themeFor(run.floor, modeOf(run.mode).floors);
    drawRoom(c, th, this.t);
    drawPlatforms(c, L, th);
    drawStairs(c, L, run, th, this.t);
    drawItems(c, L, run, this.t);
    drawHazards(c, L, run, this.t);
    drawBonus(c, L, run, this.t);
    drawLoot(c, L, run, this.t);
    drawEnemies(c, L, run, this.t);
    if (run.sp > 1 && run.grounded && run.moving && (this.dustT = (this.dustT || 0) - dt) <= 0) { this.dustT = 0.07; this.dust(run.x - run.dir * 2, run.y, 1, 10); }
    this.drawPlayer(c, run);
    if (L.dark) { this.drawDark(c, run); drawHazards(c, L, run, this.t); drawLoot(c, L, run, this.t); }   // flammes et objets brillent dans le noir
    if (L.rule) this.drawRule(c, L.rule);
    if (L.boss) this.drawBoss(c);
    if (run.hintT > 0 && run.status === 'playing') { const t = GameEngine.nextTarget(run); this.drawHint(c, t.x, t.y); }
    this.drawParticles(c, dt);
  },

  // Personnage : respiration à l'arrêt, balancement des bras et jambes en marchant, clignement des yeux.
  drawPlayer(c, run) {
    if (run.inv > 0 && Math.floor(this.t * 20) % 2) return;                         // clignote si touché
    const x = run.x * UX, d = run.dir, w = run.moving ? Math.sin(run.walk * 12) : 0;
    const air = !run.grounded, bob = run.moving && !air ? Math.abs(w) * 1.5 : Math.sin(this.t * 2.5) * 0.6, y = yScreen(run.y) - bob;
    const sq = this.squash > 0 ? (this.squash = Math.max(0, this.squash - 0.02)) : 0;   // écrasement à l'atterrissage
    c.save(); c.translate(x, y); c.scale(1 + sq, 1 - sq); c.translate(-x, -y);
    c.fillStyle = '#2b2236';                                                         // jambes
    if (air) { c.fillRect(x - 6, y - 8, 4, 6); c.fillRect(x + 2, y - 8, 4, 6); }       // jambes repliées en l'air
    else { c.fillRect(x - 5 + w * 4, y - 8, 4, 8); c.fillRect(x + 1 - w * 4, y - 8, 4, 8); }
    c.fillStyle = '#4aa3df'; c.fillRect(x - 6, y - 22, 12, 15);                      // corps
    c.fillStyle = '#e05252'; c.fillRect(x - 6, y - 22, 12, 3);                       // écharpe
    c.fillRect(x - d * 9 - (d > 0 ? 0 : 3), y - 21 + w * 1.5, 3, 5);
    c.fillStyle = '#3b86b8'; c.fillRect(x + d * 4 - 2 - w * 3 * d, y - 19, 4, 8);    // bras
    c.fillStyle = '#f2d1b0'; c.beginPath(); c.arc(x, y - 28, 6, 0, Math.PI * 2); c.fill(); // tête
    if (Math.floor(this.t * 1.7) % 7 !== 0) { c.fillStyle = '#14101c'; c.fillRect(x + d * 2.5 - 1, y - 30, 2, 3); }
    c.restore();
  },

  // Étage sombre : seule une zone autour du personnage est éclairée.
  drawDark(c, run) {
    const x = run.x * UX, y = yScreen(run.y) - 20, r = CONFIG.LIGHT_RADIUS * (run.fx.lamp > 0 ? CONFIG.LAMP_MULT : 1) * (1 + 0.03 * Math.sin(this.t * 6));
    const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.93)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  },

  // Étage à règle spéciale : teinte + bandeau.
  drawRule(c, rule) {
    const tint = { ice: 'rgba(110,200,255,0.12)', moon: 'rgba(170,120,255,0.12)', mirror: 'rgba(255,120,200,0.10)' }[rule];
    const name = { ice: 'ÉTAGE GLACÉ · ça glisse', moon: 'GRAVITÉ FAIBLE · saute haut', mirror: 'ÉTAGE MIROIR · commandes inversées' }[rule];
    c.fillStyle = tint; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff'; c.globalAlpha = 0.7; c.font = 'bold 10px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(name, W / 2, H - 6); c.globalAlpha = 1;
  },

  drawBoss(c) {
    c.strokeStyle = '#ff3d3d'; c.lineWidth = 4; c.globalAlpha = 0.5 + 0.3 * Math.sin(this.t * 4);
    c.strokeRect(2, 2, W - 4, H - 4); c.globalAlpha = 1;
    c.fillStyle = '#ff6b6b'; c.font = 'bold 11px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('SALLE DU GARDIEN', W / 2, 14);
  },

  drawHint(c, targetX, targetY) {
    const x = targetX * UX, y = yScreen(targetY) - 66 + Math.sin(this.t * 6) * 4;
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
      c.globalAlpha = this.flash; c.fillStyle = this.flashColor; c.fillRect(0, 0, W, H);
      this.flash = Math.max(0, this.flash - dt * 2);
    }
    c.globalAlpha = 1;
  },
};
