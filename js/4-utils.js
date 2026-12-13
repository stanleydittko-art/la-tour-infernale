// 4-utils.js — RNG, formatage, audio synthétique, musique d'ambiance, vibrations.

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// RNG déterministe (mulberry32)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const floorSeed = (seed, floor) => (seed ^ Math.imul(floor + 1, 0x9E3779B1)) >>> 0;

// Mélange de Fisher-Yates avec un RNG fourni (retourne une copie).
export function shuffle(rnd, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Jour local sous forme AAAAMMJJ (graine du défi du jour).
export function dayNumber(d = new Date()) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

export const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// Sons générés (aucun fichier). Web Audio doit être débloqué par une interaction (Safari iOS).
const SOUNDS = {
  step:      [[660, 0, .08], [880, .08, .12]],
  jump:      [[330, 0, .05, 'triangle'], [520, .05, .07, 'triangle']],
  jump2:     [[520, 0, .05, 'triangle'], [780, .05, .08, 'triangle']],
  clue:      [[740, 0, .08], [988, .08, .1]],
  lever:     [[300, 0, .08, 'triangle'], [450, .08, .1, 'triangle']],
  craft:     [[440, 0, .1], [554, .1, .1], [659, .2, .2]],
  stage:     [[523, 0, .1], [659, .1, .1], [784, .2, .2]],
  bonus:     [[880, 0, .08], [1175, .08, .08], [1568, .16, .2]],
  descend:   [[392, 0, .1], [330, .1, .1], [262, .2, .18]],
  locked:    [[140, 0, .18, 'square']],
  wrong:     [[200, 0, .12, 'square'], [150, .12, .18, 'square']],
  hazard:    [[120, 0, .25, 'sawtooth']],
  hint:      [[520, 0, .1], [520, .14, .1]],
  won:       [[523, 0, .12], [659, .12, .12], [784, .24, .12], [1047, .36, .3]],
  lost:      [[330, 0, .2], [247, .2, .2], [165, .4, .45, 'sawtooth']],
};

export const Sfx = {
  ctx: null,
  enabled: true,
  unlock() {
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { /* audio indisponible : on continue sans son */ }
  },
  tone(freq, at, dur, type = 'sine', vol = 0.08) {
    const t0 = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  },
  play(name) {
    try {
      if (!this.enabled || !this.ctx || !SOUNDS[name]) return;
      for (const [freq, at, dur, type] of SOUNDS[name]) this.tone(freq, at, dur, type);
    } catch { /* ignore */ }
  },
};

// Musique d'ambiance : notes lentes en gamme mineure ; la tension monte quand le temps presse.
const SCALE = [110, 130.8, 146.8, 164.8, 196, 220, 261.6];
export const Music = {
  timer: null,
  enabled: true,
  tense: false,
  n: 0,
  start() {
    this.stop();
    if (!this.enabled || !Sfx.ctx) return;
    this.timer = setInterval(() => this.note(), 600);
  },
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; },
  note() {
    try {
      if (!Sfx.enabled || !Sfx.ctx) return;
      this.n++;
      const f = SCALE[(this.n * 3 + Math.floor(Math.random() * 3)) % SCALE.length];
      Sfx.tone(f, 0, 1.1, 'sine', 0.035);
      if (this.tense) Sfx.tone(f * 1.5, 0.3, 0.4, 'triangle', 0.03);
    } catch { /* ignore */ }
  },
};

export const Haptic = {
  enabled: true,
  vibrate(pattern) {
    try { if (this.enabled && globalThis.navigator && navigator.vibrate) navigator.vibrate(pattern); } catch { /* ignore */ }
  },
};
