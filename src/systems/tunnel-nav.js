import * as THREE from 'three';
import { under } from '../render/renderer.js';
import { G, P } from '../state/game.js';
import { session } from '../state/session.js';
import { inkCell } from '../ui/map.js';
import { say } from '../ui/messages.js';
import { ENT } from '../world/ruins.js';
import {
  NB,
  TC,
  TY,
  bulbs,
  cells,
  ci,
  ck,
  entCell,
  isCrawl,
  isFlood,
  open,
} from '../world/tunnels.js';

export const corners = (x, z, r, f) =>
  f(x - r, z - r) || f(x + r, z - r) || f(x - r, z + r) || f(x + r, z + r);
export const litBy = () => bulbs.some((q) => !q.dead && Math.hypot(q.x - P.p.x, q.z - P.p.z) < 7);
export function tunnelMove(p, nx, nz, r) {
  const ok = (x, z) => {
    if (corners(x, z, r, (a, b) => !open(a, b))) return false;
    if (!P.cr && corners(x, z, r, isCrawl)) {
      if (!session.msgT) say('The roof has come down here. Crouch to crawl through.', 2.5);
      return false;
    }
    return true;
  };
  if (ok(nx, p.z)) p.x = nx;
  if (ok(p.x, nz)) p.z = nz;
}
/* routes: distance to a chosen exit, flooded outward from it */
let route = null;
export function routeTo(e) {
  if (route && route.e === e) return route;
  const d = new Map([[ck(...entCell[e]), 0]]);
  let fr = [entCell[e]],
    n = 0;
  while (fr.length) {
    n++;
    const nx = [];
    for (const [i, j] of fr)
      for (const [a, b] of NB) {
        const k = ck(i + a, j + b);
        if (cells.has(k) && !d.has(k)) {
          d.set(k, n);
          nx.push([i + a, j + b]);
        }
      }
    fr = nx;
  }
  return (route = { e, d });
}
export const nearEntIx = (x, z) => {
  let b = 0,
    bd = 1e9;
  ENT.forEach((e, i) => {
    const d = Math.hypot(e[0] - x, e[1] - z);
    if (d < bd) {
      bd = d;
      b = i;
    }
  });
  return b;
};
const chalkG = new THREE.BufferGeometry();
chalkG.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(
    [
      -0.12, 0, -0.5, 0.12, 0, -0.5, 0.12, 0, 0.1, -0.12, 0, 0.1, -0.36, 0, 0.1, 0.36, 0, 0.1, 0, 0,
      0.55,
    ],
    3,
  ),
);
chalkG.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5]);
chalkG.computeVertexNormals();
const chalk = Array.from({ length: 14 }, () => {
  const m = new THREE.Mesh(
    chalkG,
    new THREE.MeshBasicMaterial({
      color: 0x5fa3dc,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
      depthWrite: false,
    }),
  );
  m.visible = false;
  under.add(m);
  return m;
});
export let routeLeft = 0;
export function drawRoute() {
  for (const c of chalk) c.visible = false;
  routeLeft = 0;
  if (!P.under || !G.way) return;
  const e = nearEntIx(...G.way),
    { d } = routeTo(e);
  let i = ci(P.p.x),
    j = ci(P.p.z),
    n = d.get(ck(i, j));
  if (n === undefined) return;
  routeLeft = n * TC;
  for (let k = 0; k < chalk.length && n > 0; k++) {
    const s = NB.find(([a, b]) => d.get(ck(i + a, j + b)) === n - 1);
    if (!s) break;
    const m = chalk[k];
    m.visible = k > 0;
    m.scale.setScalar(0.75);
    m.position.set(
      (i + 0.5 + s[0] * 0.5) * TC,
      TY + (isFlood((i + 0.5) * TC, (j + 0.5) * TC) ? 0.3 : 0.13),
      (j + 0.5 + s[1] * 0.5) * TC,
    );
    m.rotation.y = Math.atan2(s[0], s[1]);
    i += s[0];
    j += s[1];
    n--;
  }
}
/* explored passages */
export const TS = new Set();
export function reveal(k, first) {
  if (TS.has(k)) return;
  TS.add(k);
  if (first) G.tun.push(k);
}
export function explore() {
  const s = ck(ci(P.p.x), ci(P.p.z));
  if (!cells.has(s)) return;
  let fr = [[ci(P.p.x), ci(P.p.z)]],
    seen = new Set([s]);
  for (let n = 0; n < 6; n++) {
    const nx = [];
    for (const [i, j] of fr) {
      const k = ck(i, j);
      if (!TS.has(k)) {
        reveal(k, true);
        inkCell(i, j);
      }
      for (const [a, b] of NB) {
        const q = ck(i + a, j + b);
        if (cells.has(q) && !seen.has(q)) {
          seen.add(q);
          nx.push([i + a, j + b]);
        }
      }
    }
    fr = nx;
  }
}
