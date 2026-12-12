// 8-ui-controls.js — commandes tactiles et clavier. Exporte l'état d'entrée lu par le moteur.
export const input = { left: false, right: false, jump: false };

function hold(id, key) {
  const el = document.getElementById(id);
  const set = (v) => (e) => { e.preventDefault(); input[key] = v; };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); set(true)(e); });
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(evt, set(false));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', Space: 'jump',
};
const ACTION_KEYS = ['Enter', 'KeyE'];

export function bindControls({ onAction, onHint, onPause }) {
  hold('btn-left', 'left');
  hold('btn-right', 'right');
  hold('btn-jump', 'jump');
  const tap = (id, fn) => document.getElementById(id).addEventListener('click', fn);
  tap('btn-action', onAction);
  tap('btn-hint', onHint);
  tap('btn-pause', onPause);

  window.addEventListener('keydown', (e) => {
    if (KEYS[e.code]) { input[KEYS[e.code]] = true; e.preventDefault(); }
    else if (ACTION_KEYS.includes(e.code) && !e.repeat) { onAction(); e.preventDefault(); }
    else if (e.code === 'KeyP' && !e.repeat) onPause();
  });
  window.addEventListener('keyup', (e) => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });
  window.addEventListener('blur', () => { input.left = input.right = input.jump = false; });
}
