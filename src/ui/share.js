import { $ } from '../core/dom.js';
import { TOUCH } from '../input/touch.js';

/** On phones and tablets the QR code is hidden; offer a share button for the game link instead. */
export function initShare() {
  if (!TOUCH) return;
  const btn = $('share'),
    url = $('playLink').href;
  btn.hidden = false;
  btn.onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        btn.textContent = 'Link copied';
      }
    } catch {
      // share sheet dismissed or clipboard blocked: nothing to do
    }
  };
}
