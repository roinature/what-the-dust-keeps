import * as THREE from 'three';
import { clamp } from '../core/math.js';
import { R } from '../core/rng.js';
import { UB } from '../config/tuning.js';
import { ARMS, ARM_KINDS } from '../data/items.js';
import { KEEP } from '../data/text.js';
import { iG, ringG, ringM } from '../actors/items.js';
import { sfx } from '../audio/sfx.js';
import { surface, under } from '../render/renderer.js';
import { G } from '../state/game.js';
import { say } from '../ui/messages.js';
import { solid } from '../world/colliders.js';
import { spots } from '../world/ruins.js';
import { TY, entDist, isCrawl, uSpots } from '../world/tunnels.js';

/* weapons can be found and carried, never fired: they are a burden to trade away or have buried */
export const armsN = () => Object.values(G.bag.arms).reduce((a, b) => a + b, 0),
  armsSeen = () =>
    Object.entries(G.bag.arms).reduce((v, [k, n]) => (n ? Math.max(v, ARMS[k].seen) : v), 1);
export function bury() {
  const n = armsN();
  G.bag.arms = {};
  G.hope = clamp(G.hope + 5 * n, 0, 100);
  sfx('use');
  say('The old man takes them without a word. By morning they are under two metres of sand.', 6);
}
export function trade() {
  let f = 0,
    w = 0;
  for (const [k, n] of Object.entries(G.bag.arms))
    for (let i = 0; i < n * ARMS[k].rations; i++) f <= w ? f++ : w++;
  const n = armsN();
  G.bag.arms = {};
  G.bag.food += f;
  G.bag.water += w;
  G.hope = clamp(G.hope - 4 * n, 1, 100);
  sfx('use');
  say(`${f} food, ${w} water. No questions asked. The others look away.`, 5);
}
export let items = [];
function addItem(kind, x, y, z, u, ki = -1) {
  const g = new THREE.Group(),
    vis = iG[kind]();
  g.add(vis);
  const r = new THREE.Mesh(ringG, ringM);
  r.position.y = 0.06;
  g.add(r);
  g.position.set(x, y, z);
  (u ? under : surface).add(g);
  items.push({ kind, g, u, ki, r, y: y, ph: R() * 6 });
}
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const roll = () => {
  const t = Math.random();
  return t < 0.25
    ? 'food'
    : t < 0.42
      ? 'bread'
      : t < 0.6
        ? 'water'
        : t < 0.72
          ? 'apple'
          : t < 0.8
            ? 'dates'
            : t < 0.86
              ? 'cheese'
              : t < 0.92
                ? 'chocolate'
                : t < 0.96
                  ? 'bat'
                  : 'med';
};
export function scatter(n) {
  const free = shuffle(
    spots.filter(
      (s) =>
        !items.some((i) => Math.hypot(i.g.position.x - s[0], i.g.position.z - s[1]) < 3) &&
        !solid(s[0], s[2] + 0.3, s[1]),
    ),
  );
  for (const s of free.slice(0, n)) addItem(roll(), s[0], s[2], s[1], false);
}
export function setupItems(found) {
  for (const i of items) i.g.parent.remove(i.g);
  items = [];
  const ks = [
    [230, -400],
    [420, -440],
    [20, -120],
    [-250, 210],
    [-380, 430],
  ];
  KEEP.forEach((_, k) => {
    if (found.includes(k)) return;
    let b = spots[0],
      bd = 1e9;
    for (const s of spots) {
      const d = Math.hypot(s[0] - ks[k][0], s[1] - ks[k][1]);
      if (d < bd && !solid(s[0], s[2] + 0.3, s[1])) {
        bd = d;
        b = s;
      }
    }
    addItem('keep', b[0], b[2], b[1], false, k);
  });
  ARM_KINDS.forEach((k, i) => {
    if (G.armsTaken.includes(i)) return;
    const c = uSpots.filter((q) => entDist(q[0], q[1]) > 14 && !isCrawl(q[0], q[1])),
      q = c[Math.floor(((i + 0.5) / ARM_KINDS.length) * c.length)];
    if (q) addItem(k, q[0] + 0.5, TY + 0.03, q[1] + 0.4, true, i);
  });
  scatter(150);
  for (const s of shuffle([...uSpots]).slice(0, UB.loot))
    addItem(Math.random() < 0.35 ? 'bat' : roll(), s[0], TY + 0.03, s[1], true);
}
