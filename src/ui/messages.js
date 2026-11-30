import { $ } from '../core/dom.js';
import { session } from '../state/session.js';

export function say(t, s = 4.5) {
  $('msg').textContent = t;
  $('msg').style.opacity = 1;
  session.msgT = s;
}
export function fade(text, fn, hold = 900) {
  if (session.fadeLock) return;
  session.fadeLock = true;
  $('fade').textContent = text;
  $('fade').style.opacity = 1;
  setTimeout(() => {
    fn();
    setTimeout(() => {
      $('fade').style.opacity = 0;
      session.fadeLock = false;
    }, hold);
  }, 650);
}
