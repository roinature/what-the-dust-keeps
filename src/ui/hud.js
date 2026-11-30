import { $ } from '../core/dom.js';
import { DC } from '../config/tuning.js';
import GEO from '../data/geo.json';
import { soldiers } from '../actors/army.js';
import { TOUCH, syncTouch } from '../input/touch.js';
import { G, P, campPos, dist2, inSafe, nightK } from '../state/game.js';
import { session } from '../state/session.js';
import { nearest } from '../systems/actions.js';
import { K } from '../systems/cart.js';
import { theSite } from '../systems/distribution.js';
import { armsN } from '../systems/items.js';
import { raid } from '../systems/looters.js';
import { nearEntIx, routeLeft } from '../systems/tunnel-nav.js';
import { roofed } from '../world/colliders.js';
import { SAFE } from '../world/terrain.js';
import { EN, isFlood } from '../world/tunnels.js';

let lastHud = '';
export const invalidateHud = () => (lastHud = '');
export function hud() {
  const b = G.bag,
    n = session.fadeLock ? null : nearest();
  $('prompt').innerHTML = n ? `<kbd>E</kbd> ${n.label}` : '';
  syncTouch();
  const e = $('eye');
  e.style.opacity = P.det > 0.03 ? 1 : 0;
  e.firstElementChild.textContent = soldiers.some((s) => s.st === 'chase')
    ? 'They see you'
    : 'Being noticed';
  e.querySelector('b').style.width = P.det * 100 + '%';
  document.body.classList.toggle('dark', P.under || nightK() > 0.55);
  const hh = Math.floor(G.time),
    mm = Math.floor((G.time % 1) * 6) * 10,
    c = campPos(),
    d = Math.round(dist2(P.p, c)),
    rel = Math.atan2(c[0] - P.p.x, c[1] - P.p.z) - session.camYaw - Math.PI,
    arrow = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
      ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8
    ];
  const bar = (l, v) =>
    `<div class="bar ${v < 25 ? 'low' : ''}"><span>${l}</span><i><b style="width:${v | 0}%"></b></i></div>`;
  const goal =
    G.old >= 0 && !inSafeNew()
      ? 'The safe zone has moved. Reach the blue kite before noon.'
      : G.pot.food < 2 || G.pot.water < 2
        ? `For the camp tonight: ${G.pot.food}/2 food, ${G.pot.water}/2 water`
        : 'The camp will eat tonight. Search on, or sleep after dusk.';
  const dl =
    !G.dist || G.dist.done || G.time >= DC.close
      ? ''
      : `<br>Food handout near ${theSite().name}: ${G.time < DC.open ? 'opens ' + DC.open + ':00' : 'open until ' + DC.close + ':00'}`;
  const h = [
      `<b>${goal}</b>${dl}<br>Keepsakes ${b.keep.length}/5`,
      `${(G.since + G.day - 1).toLocaleString('en')} days since Al-Aqsa Flood (Oct 7, 2023)<br>` +
        (P.ride
          ? `Riding to ${GEO.places[K.to][0]}`
          : raid && !raid.done
            ? TOUCH
              ? 'Looters in the camp! Shout, Lamp, or bang the pot'
              : 'Looters in the camp! G shout · F lantern · E at the pot to bang it'
            : inSafe()
              ? 'Safe zone'
              : P.under
                ? (routeLeft
                    ? `Follow the blue chalk: ${routeLeft} m to ${EN[nearEntIx(...G.way)][0]}`
                    : 'Underground, unseen. Set a marker on the map for a route') +
                  (isFlood(P.p.x, P.p.z)
                    ? ' · wading'
                    : P.blind
                      ? ' · feeling along the wall'
                      : P.cr
                        ? ' · crouched'
                        : '')
                : `${arrow} kite, ${d} m${roofed(P.p) ? ' · under cover' : ''}${P.cr ? ' · crouched' : ''}`),
      `Day ${G.day} of 7<br>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      bar('Health', G.hp) +
        bar('Food', G.food) +
        bar('Water', G.water) +
        bar('Hope', G.hope) +
        bar('Lantern', G.bat),
      TOUCH
        ? `<span class="it" data-u="Digit1">Eat · ${b.food}</span><span class="it" data-u="Digit2">Drink · ${b.water}</span><span class="it" data-u="Digit3">Heal · ${b.med}</span>${
            armsN()
              ? '<br>carrying ' +
                Object.entries(b.arms)
                  .filter((e) => e[1])
                  .map(([k, n]) => k + (n > 1 ? ' ×' + n : ''))
                  .join(', ')
              : ''
          }`
        : `<kbd>1</kbd> food ${b.food}<br><kbd>2</kbd> water ${b.water}<br><kbd>3</kbd> bandages ${b.med}${
            armsN()
              ? '<br>carrying ' +
                Object.entries(b.arms)
                  .filter((e) => e[1])
                  .map(([k, n]) => k + (n > 1 ? ' ×' + n : ''))
                  .join(', ')
              : ''
          }`,
    ],
    key = h.join();
  if (key !== lastHud) {
    lastHud = key;
    ['goal', 'top', 'day', 'stats', 'bag'].forEach((id, i) => ($(id).innerHTML = h[i]));
  }
}
const inSafeNew = () => !P.under && dist2(P.p, campPos()) < SAFE;
