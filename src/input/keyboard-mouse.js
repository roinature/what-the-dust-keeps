import { $ } from '../core/dom.js';
import { clamp } from '../core/math.js';
import { G, P, keys } from '../state/game.js';
import { session } from '../state/session.js';
import { nearest, use } from '../systems/actions.js';
import { shout } from '../systems/looters.js';
import { corners } from '../systems/tunnel-nav.js';
import { mapOpen, toggleMap } from '../ui/map.js';
import { say } from '../ui/messages.js';
import { isCrawl } from '../world/tunnels.js';
import { JOY, TOUCH } from './touch.js';

export const canvas = $('c');
let dragging = false;
export function press(code) {
  const e = { code };
  if (e.code === 'KeyE') {
    const n = nearest();
    if (n) n.act();
  }
  if (e.code === 'KeyC' && !P.ride) {
    if (P.cr && P.under && corners(P.p.x, P.p.z, 0.42, isCrawl)) say('No room to stand.', 2);
    else P.cr = !P.cr;
  }
  if (e.code === 'KeyG') shout();
  if (e.code === 'KeyF') {
    if (G.bat <= 0) say('The lantern is dead. Find batteries.', 3);
    else P.lan = !P.lan;
  }
  if (e.code === 'Digit1') use('food');
  if (e.code === 'Digit2') use('water');
  if (e.code === 'Digit3') use('med');
  if (e.code === 'KeyM' || e.code === 'Tab') {
    toggleMap();
  }
  if (e.code === 'Space' && P.ground && !P.under && !P.ride) {
    P.v = 5.4;
    P.ground = false;
  }
}
export function lock() {
  try {
    const r = canvas.requestPointerLock?.();
    r?.catch?.(() => {});
  } catch {}
}
export function initInput() {
  addEventListener('keydown', (e) => {
    if (session.mode !== 'play') return;
    if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = 1;
    if (session.fadeLock) return;
    press(e.code);
  });
  addEventListener('keyup', (e) => (keys[e.code] = 0));
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = 0;
    JOY.x = JOY.y = 0;
  });
  canvas.addEventListener('mousedown', () => {
    if (session.mode === 'play' && !TOUCH) {
      dragging = true;
      if (!mapOpen()) lock();
    }
  });
  addEventListener('mouseup', () => (dragging = false));
  addEventListener('mousemove', (e) => {
    if (session.mode !== 'play' || !(document.pointerLockElement || dragging)) return;
    session.camYaw -= e.movementX * 0.0026;
    session.camPitch = clamp(session.camPitch + e.movementY * 0.0022, -0.45, 1.15);
  });
}
