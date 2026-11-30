import { lerp } from '../core/math.js';
import { AS, KC } from '../config/tuning.js';
import GEO from '../data/geo.json';
import { A } from '../actors/army.js';
import { cart, dlegs, wheels } from '../actors/cart.js';
import { burst, sfx } from '../audio/sfx.js';
import { G, P } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { solid } from '../world/colliders.js';
import { H, ROAD, inPoly, nearRoad } from '../world/terrain.js';
import { rr2, strike } from './strikes.js';

export let K = null,
  cartT = 30,
  clop = 0;
export const delayCart = (t) => (cartT = t);
const PLN = GEO.places.map((p) => nearRoad(p[2], p[3]));
function roadPath(a, b) {
  const pv = new Map([[a, -1]]),
    q = [a];
  for (let k = 0; k < q.length; k++) {
    const n = q[k];
    if (n === b) break;
    for (const m of ROAD[n].n)
      if (!pv.has(m)) {
        pv.set(m, n);
        q.push(m);
      }
  }
  if (!pv.has(b)) return null;
  const o = [];
  for (let n = b; n !== -1; n = pv.get(n)) o.unshift(n);
  return o;
}
const pathLen = (p) => {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += ROAD[p[i]].p.distanceTo(ROAD[p[i - 1]].p);
  return l;
};
function pickTown(from, avoid) {
  const o = [];
  GEO.places.forEach((p, i) => {
    if (i === avoid || Math.hypot(ROAD[PLN[i]].p.x - p[2], ROAD[PLN[i]].p.z - p[3]) > 75) return;
    const q = roadPath(from, PLN[i]);
    if (q) {
      const l = pathLen(q);
      if (l > 95) o.push([l, i, q]);
    }
  });
  o.sort((a, b) => a[0] - b[0]);
  return o.length ? o[(Math.random() * Math.min(3, o.length)) | 0] : null;
}
export function endCart() {
  if (P.ride) hopOff();
  K = null;
  cart.visible = false;
  cartT = rr2(...KC.gap);
}
export function callCart() {
  const at = nearRoad(P.p.x, P.p.z);
  let here = -1,
    bd = 70;
  GEO.places.forEach((p, i) => {
    const d = Math.hypot(p[2] - P.p.x, p[3] - P.p.z);
    if (d < bd) {
      bd = d;
      here = i;
    }
  });
  const t = pickTown(at, here);
  if (!t) return false;
  let start = at,
    best = 0;
  for (const ahead of [false, true]) {
    if (best >= 55) break;
    best = 0;
    const pv = new Map([[at, [-1, 0]]]),
      q = [at];
    for (let k = 0; k < q.length; k++) {
      const n = q[k],
        dn = pv.get(n)[1];
      if (dn > best && dn < 150 && ROAD[n].p.distanceTo(ROAD[at].p) > 45) {
        best = dn;
        start = n;
      }
      for (const m of ROAD[n].n)
        if (!pv.has(m) && (ahead || !t[2].slice(1).includes(m))) {
          pv.set(m, [n, dn + ROAD[m].p.distanceTo(ROAD[n].p)]);
          q.push(m);
        }
    }
  }
  if (best < 55) return false;
  const pre = roadPath(start, at) || [at],
    path = pre.concat(t[2].slice(1));
  K = { path, i: 1, to: t[1], wait: 0, held: 0, st: 'go', sp: 0, yaw: 0 };
  const a = ROAD[path[0]].p,
    b = ROAD[path[1]].p;
  cart.position.set(a.x, H(a.x, a.z), a.z);
  K.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  cart.visible = true;
  return true;
}
export function hopOn() {
  P.ride = true;
  P.cr = false;
  K.st = 'go';
  K.held = KC.wait;
  sfx('use');
  say(`“Up you get. I am going to ${GEO.places[K.to][0]}.”`, 4);
}
export function hopOff() {
  P.ride = false;
  const s = Math.sin(K ? K.yaw : 0),
    c = Math.cos(K ? K.yaw : 1);
  for (const q of [-1, 1]) {
    const x = P.p.x + c * 1.9 * q,
      z = P.p.z - s * 1.9 * q;
    if (inPoly(x, z) && !solid(x, H(x, z) + 0.7, z)) {
      P.p.x = x;
      P.p.z = z;
      break;
    }
  }
  P.p.y = H(P.p.x, P.p.z);
  P.v = 0;
  P.sp = 0;
}
export function seat() {
  const s = Math.sin(K.yaw),
    c = Math.cos(K.yaw);
  P.p.set(cart.position.x - s * 1.25, cart.position.y + 0.42, cart.position.z - c * 1.25);
  P.ground = true;
  P.v = 0;
}
export function updCart(dt) {
  if (!K) {
    cartT -= dt;
    if (cartT < 0) {
      cartT = 20;
      if (!P.under && !session.fadeLock && G.time > KC.from && G.time < KC.to && callCart())
        cartT = rr2(...KC.gap);
    }
    return;
  }
  const cp = cart.position,
    d = Math.hypot(cp.x - P.p.x, cp.z - P.p.z);
  let want = K.st === 'go' ? KC.speed : 0;
  if (!P.ride && K.st === 'go' && d < 5.2 && !P.under && K.held < KC.wait) {
    want = 0;
    if (K.held === 0) say('A donkey cart slows down beside you.', 3);
    K.held += dt;
  }
  if (strike && !strike.hit && Math.hypot(strike.x - cp.x, strike.z - cp.z) < AS.reach + 14)
    want = 0;
  if (Math.hypot(A.p.x - cp.x, A.p.z - cp.z) < 9 && (K.block = (K.block || 0) + dt) < 5) want = 0;
  K.sp = lerp(K.sp, want, 1 - Math.exp(-dt * 2.2));
  if (K.st === 'go') {
    const t = ROAD[K.path[K.i]].p,
      dx = t.x - cp.x,
      dz = t.z - cp.z,
      q = Math.hypot(dx, dz);
    let a = Math.atan2(dx, dz) - K.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    K.yaw += a * (1 - Math.exp(-dt * 3));
    const v = Math.min(q, K.sp * dt);
    if (q > 0.01) {
      cp.x += (dx / q) * v;
      cp.z += (dz / q) * v;
    }
    if (q < 0.4 && ++K.i >= K.path.length) {
      K.st = 'stop';
      K.wait = 9;
      if (P.ride) {
        say(`${GEO.places[K.to][0]}. “This is as far as I go for now.”`, 5);
        hopOff();
      }
    }
  } else {
    K.wait -= dt;
    if (K.wait < 0) {
      const t = pickTown(K.path.at(-1), K.to);
      if (t) {
        K.path = t[2];
        K.i = 1;
        K.to = t[1];
        K.st = 'go';
        K.held = 0;
        K.block = 0;
      } else return endCart();
    }
  }
  const fx = Math.sin(K.yaw),
    fz = Math.cos(K.yaw);
  cp.y = lerp(cp.y, H(cp.x, cp.z), 1 - Math.exp(-dt * 9));
  cart.rotation.set(
    -Math.atan2(H(cp.x + fx, cp.z + fz) - H(cp.x - fx, cp.z - fz), 2),
    K.yaw,
    0,
    'YXZ',
  );
  for (const w of wheels) w.rotation.x += (K.sp * dt) / 0.55;
  K.ph = (K.ph || 0) + K.sp * dt * 2.3;
  dlegs.forEach(
    (l, i) =>
      (l.rotation.x =
        Math.sin(K.ph + (i % 4 === 0 || i % 4 === 3 ? 0 : Math.PI) + (i > 3 ? 0.8 : 0)) *
        0.55 *
        Math.min(1, K.sp / 2)),
  );
  clop -= dt * K.sp;
  if (clop < 0 && K.sp > 0.6) {
    clop = 1.1;
    if (d < 35 && !P.under) burst(1700, 0.2 * (1 - d / 35), 0.06, 'bandpass');
  }
  if (P.ride) seat();
  else {
    const mx = P.p.x - cp.x,
      mz = P.p.z - cp.z,
      al = mx * fx + mz * fz,
      ac = mx * fz - mz * fx;
    if (!P.under && Math.abs(al) < 2.9 && Math.abs(ac) < 1.25) {
      const k = (1.25 - Math.abs(ac)) * Math.sign(ac || 1);
      P.p.x += fz * k;
      P.p.z -= fx * k;
    }
    if (d > 190) endCart();
  }
}
