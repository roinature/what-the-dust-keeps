import * as THREE from 'three';
import { $ } from '../core/dom.js';
import { clamp, ss } from '../core/math.js';
import { DC, RC, UB } from '../config/tuning.js';
import { KEEP } from '../data/text.js';
import { looters } from '../actors/looters.js';
import { audio, sfx } from '../audio/sfx.js';
import { lock } from '../input/keyboard-mouse.js';
import { TOUCH } from '../input/touch.js';
import { resetArmy } from '../systems/army.js';
import { delayCart, endCart } from '../systems/cart.js';
import { endCrowd, planDist, theSite } from '../systems/distribution.js';
import { armsN, items, scatter, setupItems } from '../systems/items.js';
import { endRaid, potN, raid, startRaid } from '../systems/looters.js';
import { clearStrikes } from '../systems/strikes.js';
import { TS, reveal } from '../systems/tunnel-nav.js';
import { invalidateHud } from '../ui/hud.js';
import { drawUnder } from '../ui/map.js';
import { fade, say } from '../ui/messages.js';
import { campG } from '../world/camps.js';
import { CAMPS, H, SAFE } from '../world/terrain.js';
import { session } from './session.js';

const V3 = THREE.Vector3;

export let G = null;
export const P = {
  p: new V3(CAMPS[0][0], 0, CAMPS[0][1]),
  v: 0,
  yaw: 0,
  sp: 0,
  cr: false,
  crk: 0,
  under: false,
  ground: true,
  lan: false,
  det: 0,
  stepT: 0,
};
export const keys = {},
  campPos = () => CAMPS[G.camp];
export const dist2 = (p, c) => Math.hypot(p.x - c[0], p.z - c[1]);
export function inSafe() {
  if (P.under) return false;
  return dist2(P.p, campPos()) < SAFE || (G.old >= 0 && dist2(P.p, CAMPS[G.old]) < SAFE);
}
export const nightK = () => {
  const t = G ? G.time : 15;
  return t >= 6 ? ss(18.2, 20.3, t) : 1 - ss(4.8, 6, t);
};
function placeCamp() {
  const [x, z] = campPos();
  campG.position.set(x, H(x, z), z);
}
const sinceOct7 = () => {
  const d = new Date();
  return Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2023, 9, 7)) / 864e5,
  );
};
function newGame(s) {
  G = Object.assign(
    { tun: [], talk: [], hints: [], strikes: [], since: sinceOct7(), armsTaken: [] },
    s || {
      day: 1,
      time: 7,
      food: 80,
      water: 75,
      hp: 100,
      hope: 60,
      bat: 60,
      bag: { food: 1, water: 1, med: 0, keep: [] },
      pot: { food: 0, water: 0 },
      camp: 0,
      old: -1,
      known: [],
      seen: [],
      way: null,
    },
  );
  G.bag.arms ||= {};
  TS.clear();
  for (const k of G.tun) reveal(k);
  P.under = false;
  clearStrikes();
  endRaid();
  P.ride = false;
  endCart();
  delayCart(25);
  if (!G.dist || G.dist.day !== G.day) planDist();
  else endCrowd();
  drawUnder();
  P.lan = false;
  P.cr = false;
  P.det = 0;
  toCamp();
  placeCamp();
  setupItems(G.bag.keep);
  resetArmy();
  invalidateHud();
}
function toCamp() {
  P.ride = false;
  const [x, z] = campPos();
  P.under = false;
  P.p.set(x + 3.5, 0, z + 3.5);
  P.p.y = H(P.p.x, P.p.z);
  P.v = 0;
  P.yaw = Math.PI * 1.25;
  session.camYaw = P.yaw + Math.PI;
}
function save() {
  try {
    localStorage.setItem('dustkeeps2', JSON.stringify(G));
  } catch {}
}
export function stored() {
  try {
    return JSON.parse(localStorage.getItem('dustkeeps2'));
  } catch {
    return null;
  }
}
function finish(win) {
  $('mapwrap').style.display = 'none';
  session.mode = 'end';
  document.exitPointerLock?.();
  document.body.classList.remove('playing');
  try {
    localStorage.removeItem('dustkeeps2');
  } catch {}
  $('menu').hidden = false;
  $('hud').hidden = true;
  document.body.classList.remove('dark');
  $('cont').hidden = true;
  $('start').textContent = 'Begin again';
  const k = G.bag.keep.length;
  $('menuText').textContent = win
    ? `Seven mornings. The road north is open for a few hours, and the camp begins to walk. You carry the youngest one's bag.${k ? ' In your own: ' + G.bag.keep.map((i) => KEEP[i][0]).join(', ') + '.' : ''}`
    : 'The pot stayed empty too long. One by one, families left to look for somewhere else. The kite is still flying.';
  $('menuSub').textContent = win
    ? k === 5
      ? 'Everything the dust kept, you brought back.'
      : `${k} of 5 keepsakes found.`
    : 'Share food and water at the pot each day to keep hope.';
}
let lootAway = 0;
function newDay() {
  if (
    G.raid !== G.day &&
    potN() > 0 &&
    (P.under || dist2(P.p, campPos()) > 60) &&
    Math.random() < RC.away
  ) {
    if (G.pot.food > 0) {
      G.pot.food--;
      lootAway = 1;
    } else {
      G.pot.water--;
      lootAway = 1;
    }
  } else if (raid && !raid.done)
    for (const l of looters)
      if (l.st === 'sneak' || l.st === 'steal') {
        if (G.pot.food > 0) G.pot.food--;
        else if (G.pot.water > 0) G.pot.water--;
      }
  const ok = G.pot.food >= 2 && G.pot.water >= 2;
  G.hope = clamp(G.hope + (ok ? 14 : -26), 0, 100);
  G.pot = { food: 0, water: 0 };
  const looted = lootAway;
  lootAway = 0;
  endRaid();
  const uneasy = armsN() > 0;
  if (uneasy) G.hope = clamp(G.hope - 6, 0, 100);
  G.day++;
  G.old = -1;
  if (G.hope <= 0) return finish(false);
  if (G.day > 7) return finish(true);
  let m = ok
    ? 'Everyone ate last night. Someone was singing.'
    : 'The pot was empty last night. Nobody complained, which was worse.';
  if (looted) m += ' Looters came to the pot while you were away.';
  if (uneasy) m += ' They know what is in your bag. Mothers keep their children away.';
  if (G.day === 3 || G.day === 5) {
    G.old = G.camp;
    G.camp++;
    placeCamp();
    m = 'Leaflets fell in the night: the safe zone has moved. Reach the blue kite before noon.';
  }
  planDist();
  if (G.dist)
    m += ` Food will be handed out near ${theSite().name}, ${DC.open}:00 to ${DC.close}:00.`;
  scatter(Math.max(0, 125 - items.filter((i) => !i.u).length));
  save();
  say(m, 9);
}
export function caught() {
  if (session.fadeLock) return;
  sfx('caught');
  fade(
    'Hands on your collar. Shouting you do not understand. Hours later they let you go, with your bag almost empty.',
    () => {
      for (const k of ['food', 'water', 'med']) G.bag[k] = Math.floor(G.bag[k] / 2);
      G.hope = clamp(G.hope - 8, 5, 100);
      const armed = armsN() > 0;
      G.bag.arms = {};
      G.hp = Math.max(armed ? 15 : 25, G.hp - (armed ? 30 : 15));
      advance(armed ? 7 : 3);
      if (session.mode !== 'play') return;
      toCamp();
      resetArmy();
      P.det = 0;
    },
    3200,
  );
}
export function collapse() {
  fade(
    'Your legs stop. A stranger carries you back to the kite.',
    () => {
      Object.assign(G.bag, { food: 0, water: 0, med: 0, arms: {} });
      G.hp = 45;
      G.food = Math.max(G.food, 35);
      G.water = Math.max(G.water, 35);
      G.hope = clamp(G.hope - 12, 5, 100);
      advance(4);
      if (session.mode !== 'play') return;
      toCamp();
      resetArmy();
    },
    2800,
  );
}
export function advance(h) {
  const t0 = G.time;
  G.time += h;
  const crossed = (t0 < 6 && G.time >= 6) || G.time >= 30;
  if (G.time >= 24) G.time -= 24;
  if (crossed) newDay();
}
export function sleep() {
  if (raid && !raid.done) return say('Not while they are in the camp.', 3);
  if (G.time > 6 && G.time < 17 && !P.under)
    return say('It is too bright to sleep. There is still time to search.');
  fade(
    !P.under && G.raid !== G.day && potN() > 0 && Math.random() < RC.wake
      ? 'A sound by the pot wakes you.'
      : P.under
        ? 'You sleep underground, where it is quiet.'
        : 'You sleep close to the others.',
    () => {
      if ($('fade').textContent.startsWith('A sound')) {
        const h = (26 - G.time + 24) % 24;
        if (G.time >= 17 || G.time < 2) {
          G.food = Math.max(8, G.food - h * 1.4);
          G.water = Math.max(8, G.water - h * 1.6);
          G.time = 2;
        }
        startRaid();
        return;
      }
      const left = (30 - G.time) % 24 || 24;
      const sk = P.under ? UB.sleep : 1;
      G.food = Math.max(8, G.food - left * 1.4 * sk);
      G.water = Math.max(8, G.water - left * 1.6 * sk);
      G.hp = clamp(G.hp + 35, 0, 100);
      G.time = 6;
      newDay();
    },
    1500,
  );
}
export function begin(s) {
  audio();
  if (TOUCH) {
    document.body.classList.add('playing');
    try {
      document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    } catch {}
  }
  newGame(s);
  session.mode = 'play';
  $('menu').hidden = true;
  $('hud').hidden = false;
  lock();
  say(
    s ? 'Another day.' : 'The pot is empty. Bring back two food and two water before you sleep.',
    7,
  );
}
