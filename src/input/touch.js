import { $ } from '../core/dom.js';
import { clamp } from '../core/math.js';
import { P, keys } from '../state/game.js';
import { session } from '../state/session.js';
import { toggleMap } from '../ui/map.js';
import { canvas, press } from './keyboard-mouse.js';

export const TOUCH =
  matchMedia('(pointer:coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer:fine)').matches) ||
  /[?&]touch\b/.test(location.search);
export const JOY = { x: 0, y: 0 };
export function syncTouch() {
  if (!TOUCH) return;
  $('tbCrouch').classList.toggle('on', !!P.cr);
  $('tbLamp').classList.toggle('on', !!P.lan);
  $('tbRun').classList.toggle('on', !!keys.ShiftLeft);
}
export function initTouch() {
  if (TOUCH) {
    document.body.classList.add('touch');
    $('mapHelp').textContent = 'Tap to set a marker, tap it again to clear.';
    $('touch').hidden = false;
    document.querySelector('.keys').innerHTML =
      '<span style="grid-column:1/-1">Left stick: walk and turn. Drag anywhere else to look around. Tap the blue button for actions, and the bag items to eat, drink or heal.</span>';
    const st = $('stick'),
      kn = $('knob');
    let sid = null;
    const mv = (e) => {
      const b = st.getBoundingClientRect(),
        R = b.width / 2,
        dx = e.clientX - b.left - R,
        dy = e.clientY - b.top - R,
        l = Math.hypot(dx, dy),
        k = Math.min(1, l / (R * 0.8)) / (l || 1);
      JOY.x = dx * k;
      JOY.y = dy * k;
      const c = Math.min(l, R * 0.8) / (l || 1);
      kn.style.transform = `translate(${dx * c}px,${dy * c}px)`;
    };
    st.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sid = e.pointerId;
      try {
        st.setPointerCapture(sid);
      } catch {}
      mv(e);
    });
    st.addEventListener('pointermove', (e) => {
      if (e.pointerId === sid) mv(e);
    });
    const up = (e) => {
      if (e.pointerId !== sid) return;
      sid = null;
      JOY.x = JOY.y = 0;
      kn.style.transform = '';
    };
    st.addEventListener('pointerup', up);
    st.addEventListener('pointercancel', up);
    const looks = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
      looks.set(e.pointerId, [e.clientX, e.clientY]);
    });
    canvas.addEventListener('pointermove', (e) => {
      const l = looks.get(e.pointerId);
      if (!l || session.mode !== 'play') return;
      session.camYaw -= (e.clientX - l[0]) * 0.0065;
      session.camPitch = clamp(session.camPitch + (e.clientY - l[1]) * 0.005, -0.45, 1.15);
      l[0] = e.clientX;
      l[1] = e.clientY;
    });
    const lu = (e) => looks.delete(e.pointerId);
    canvas.addEventListener('pointerup', lu);
    canvas.addEventListener('pointercancel', lu);
    for (const b of document.querySelectorAll('.tb'))
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (session.mode !== 'play' || (session.fadeLock && b.dataset.k !== 'KeyM')) return;
        const k = b.dataset.k;
        if (k === 'Run') {
          keys.ShiftLeft = !keys.ShiftLeft;
          b.classList.toggle('on', !!keys.ShiftLeft);
        } else press(k);
        if (navigator.vibrate && navigator.userActivation?.hasBeenActive)
          try {
            navigator.vibrate(12);
          } catch {}
      });
    $('prompt').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (session.mode === 'play' && !session.fadeLock) press('KeyE');
    });
    $('bag').addEventListener('pointerdown', (e) => {
      const t = e.target.closest('[data-u]');
      if (t && session.mode === 'play' && !session.fadeLock) {
        e.preventDefault();
        press(t.dataset.u);
      }
    });
    $('mapClose').onclick = (e) => {
      e.stopPropagation();
      toggleMap();
    };
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }
}
