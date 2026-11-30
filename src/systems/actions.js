import { clamp } from '../core/math.js';
import { UB } from '../config/tuning.js';
import GEO from '../data/geo.json';
import { ARMS, FOOD_KINDS, ITEM } from '../data/items.js';
import { KEEP } from '../data/text.js';
import { soldiers } from '../actors/army.js';
import { cart } from '../actors/cart.js';
import { sfx } from '../audio/sfx.js';
import { G, P, campPos, dist2, sleep } from '../state/game.js';
import { fade, say } from '../ui/messages.js';
import { ENT } from '../world/ruins.js';
import { H } from '../world/terrain.js';
import { EN, SHEL, TY } from '../world/tunnels.js';
import { K, hopOff, hopOn } from './cart.js';
import { dist, distPrompt, holdPlace } from './distribution.js';
import { armsN, bury, items, trade } from './items.js';
import { bang, bangCd, raid } from './looters.js';
import { explore } from './tunnel-nav.js';

export function use(k) {
  const b = G.bag;
  if (!b[k])
    return say({ food: 'No food left.', water: 'No water left.', med: 'No bandages left.' }[k], 2);
  b[k]--;
  if (k === 'food') G.food = clamp(G.food + 34, 0, 100);
  if (k === 'water') G.water = clamp(G.water + 36, 0, 100);
  if (k === 'med') G.hp = clamp(G.hp + 45, 0, 100);
  sfx('use');
}
function hunters(d) {
  return soldiers.some((s) => s.st === 'chase' && s.p.distanceTo(P.p) < d);
}
export function nearest() {
  if (P.ride) return { label: 'Hop off', act: hopOff };
  if (dist?.shove > 0) return { label: 'Hold your place!', act: holdPlace };
  let best = null,
    bd = 1e9;
  const t = (x, y, z, r, label, act) => {
    const d = Math.hypot(P.p.x - x, P.p.z - z);
    if (d < r && Math.abs(P.p.y - y) < 1.6 && d < bd) {
      bd = d;
      best = { label, act };
    }
  };
  for (const i of items)
    if (i.u === P.under)
      t(
        i.g.position.x,
        i.g.position.y,
        i.g.position.z,
        1.9,
        'Take ' + (i.kind === 'keep' ? KEEP[i.ki][0] : ITEM[i.kind][0]),
        () => take(i),
      );
  if (raid && !raid.done && !P.under) {
    const [a, b] = campPos();
    t(
      a,
      H(a, b),
      b,
      2.7,
      bangCd > 0 ? 'Bang the pot (catch your breath)' : 'Bang the pot to wake the camp',
      bang,
    );
  }
  if (K && !P.under && !hunters(14))
    t(
      cart.position.x,
      cart.position.y,
      cart.position.z,
      4.6,
      `Hop on the cart to ${GEO.places[K.to][0]}`,
      hopOn,
    );
  distPrompt(t);
  ENT.forEach((e, k) => {
    if (dist2(P.p, e) < 2.4)
      t(
        e[0],
        P.under ? TY : H(...e),
        e[1],
        2.4,
        P.under
          ? `Climb out: ${EN[k][0]}${soldiers.some((s) => dist2(s.p, e) < 28) ? ' (boots above)' : ' (quiet above)'}`
          : `Climb down: ${EN[k][0]}`,
        () => tunnel(k),
      );
  });
  if (P.under)
    SHEL.forEach((q, n) => {
      t(q[0] + 1.1, TY, q[1] + 1.8, 2, 'Talk', () => talk(n));
      for (const [a, b] of [
        [-5.4, -5],
        [-5.4, 0],
        [5.4, -5],
        [5.4, 4.8],
      ])
        t(q[0] + a, TY, q[1] + b, 2, 'Rest until morning', sleep);
    });
  if (!P.under) {
    const [x, z] = campPos(),
      y = H(x, z);
    t(
      x,
      y,
      z,
      2.6,
      G.bag.food + G.bag.water
        ? `Share with the camp (pot: ${G.pot.food}/2 food, ${G.pot.water}/2 water)`
        : `The pot needs ${Math.max(0, 2 - G.pot.food)} food and ${Math.max(0, 2 - G.pot.water)} water`,
      share,
    );
    if (armsN()) {
      t(
        x - 4,
        y,
        z + 5.3,
        2.1,
        `Hand over ${armsN() === 1 ? 'the weapon' : 'the weapons'} to be buried (+hope)`,
        bury,
      );
      t(
        x + 2,
        y,
        z + 1.2,
        1.9,
        `Trade ${armsN() === 1 ? 'the weapon' : 'the weapons'} for rations (-hope)`,
        trade,
      );
    }
    t(x - 4.2, y, z + 3, 2.2, 'Drink from the tank', () => {
      if (G.tapDay === G.day) return say('The tank is dry until tomorrow.', 3);
      G.tapDay = G.day;
      G.water = clamp(G.water + 45, 0, 100);
      sfx('use');
    });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + 0.2,
        d = i % 2 ? 17 : 12.5;
      t(x + Math.cos(a) * d, y, z + Math.sin(a) * d, 2.8, 'Sleep until morning', sleep);
    }
  }
  return best;
}
export function talk(n) {
  if (G.talk.includes(n))
    return say(
      [
        'Walk along the wall. It keeps you straight in the dark.',
        'Listen at the ladder before you climb.',
        'When the ground shakes, stand under the beams.',
      ][n % 3],
      4,
    );
  G.talk.push(n);
  const i = items.find((q) => q.kind === 'keep' && !G.hints.includes(q.ki));
  if (i) {
    G.hints.push(i.ki);
    let b,
      bd = 1e9;
    for (const p of GEO.places) {
      const d = Math.hypot(p[2] - i.g.position.x, p[3] - i.g.position.z);
      if (d < bd) {
        bd = d;
        b = p;
      }
    }
    say(`“I saw a ${KEEP[i.ki][0]} in the ruins by ${b[0]}. I will mark it on your map.”`, 7);
  } else {
    G.bag.food++;
    G.bag.water++;
    say('“Take this. You have far to go.”', 4);
  }
  sfx('take');
}
function share() {
  const b = G.bag;
  let n = 0;
  for (const k of ['food', 'water']) {
    while (b[k] > 0 && G.pot[k] < 2) {
      b[k]--;
      G.pot[k]++;
      n++;
    }
  }
  if (!n)
    return say(
      G.pot.food >= 2 && G.pot.water >= 2
        ? 'The pot is full enough for tonight.'
        : 'You have nothing the pot still needs.',
      3,
    );
  sfx('use');
  if (G.pot.food >= 2 && G.pot.water >= 2) say('Enough for everyone tonight.');
  else say('Thank you, little one.', 3);
}
function take(i) {
  i.g.parent.remove(i.g);
  items.splice(items.indexOf(i), 1);
  sfx('take');
  if (i.kind === 'keep') {
    G.bag.keep.push(i.ki);
    G.hope = clamp(G.hope + 12, 0, 100);
    say(KEEP[i.ki][1], 7);
  } else if (ARMS[i.kind]) {
    G.bag.arms[i.kind] = (G.bag.arms[i.kind] || 0) + 1;
    G.armsTaken.push(i.ki);
    say(`A ${i.kind}. Heavier than it looks. Soldiers will notice it, and so will the camp.`, 6);
  } else if (i.kind === 'bat') {
    G.bat = clamp(G.bat + UB.battery, 0, 100);
    say('The lantern is brighter.', 2);
  } else G.bag[FOOD_KINDS.has(i.kind) ? 'food' : i.kind]++;
}
export function tunnel(k) {
  if (!P.under && hunters(9)) return say('Too close. They would see where you went.', 3);
  const down = !P.under;
  fade(
    down ? `Down into the dark, under ${EN[k][0]}` : EN[k][0],
    () => {
      P.under = down;
      P.p.set(ENT[k][0], down ? TY : H(...ENT[k]) + 0.2, ENT[k][1] + (down ? 0.9 : 1.9));
      P.v = 0;
      if (down) {
        P.lan = G.bat > 0;
        P.det = 0;
        for (const s of soldiers) {
          s.det = 0;
          if (s.st !== 'patrol') {
            s.st = 'search';
            s.t = 6;
          }
        }
      }
      if (!G.known.includes(k)) G.known.push(k);
      if (down) explore();
    },
    700,
  );
}
