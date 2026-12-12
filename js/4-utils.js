// 4-utils.js — RNG, formatage, audio synthétique.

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

export function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Sons générés (aucun fichier). Web Audio doit être débloqué par une interaction (Safari iOS).
const SOUNDS = {
  step:    [[660, 0, .08], [880, .08, .12]],
  descend: [[392, 0, .1], [330, .1, .1], [262, .2, .18]],
  locked:  [[140, 0, .18, 'square']],
  hint:    [[520, 0, .1], [520, .14, .1]],
  won:     [[523, 0, .12], [659, .12, .12], [784, .24, .12], [1047, .36, .3]],
  lost:    [[330, 0, .2], [247, .2, .2], [165, .4, .45, 'sawtooth']],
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
  play(name) {
    try {
      if (!this.enabled || !this.ctx || !SOUNDS[name]) return;
      const t0 = this.ctx.currentTime;
      for (const [freq, at, dur, type = 'sine'] of SOUNDS[name]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, t0 + at);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t0 + at);
        osc.stop(t0 + at + dur + 0.02);
      }
    } catch { /* ignore */ }
  },
};
