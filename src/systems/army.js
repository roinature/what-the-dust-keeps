import { clamp, lerp } from '../core/math.js';
import { KC } from '../config/tuning.js';
import { A, D, apc, beam, drone, node, pool, soldiers } from '../actors/army.js';
import { animate } from '../actors/people.js';
import { AC, buzz, sfx } from '../audio/sfx.js';
import { G, P, campPos, caught, dist2, inSafe, nightK } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { floorAt, pushOut, roofed, sight } from '../world/colliders.js';
import { isCamp } from '../world/ruins.js';
import { CAMPS, H, ROAD, SAFE, inPoly, nearRoad } from '../world/terrain.js';
import { blend } from './distribution.js';
import { armsSeen } from './items.js';
import { eyeV, kv } from './player.js';

export function resetArmy() {
  for (const s of soldiers) {
    const ni =
        s.mate >= 0
          ? soldiers[s.mate].node
          : (() => {
              let q,
                k = 0;
              do q = node();
              while (
                ++k < 40 &&
                (ROAD[q].p.distanceTo(P.p) < 75 ||
                  soldiers.some((o) => o !== s && o.mate < 0 && o.p.distanceTo(ROAD[q].p) < 55))
              );
              return q;
            })(),
      n = ROAD[ni].p;
    s.p.set(n.x + (s.mate >= 0 ? 1.4 : 0), 0, n.z + (s.mate >= 0 ? 1.2 : 0));
    s.p.y = H(s.p.x, s.p.z);
    s.st = 'patrol';
    s.tgt = null;
    s.from = null;
    s.det = 0;
    s.stuck = 0;
    s.node = ni;
  }
  {
    let q,
      k = 0;
    do q = node();
    while (++k < 60 && (ROAD[q].p.distanceTo(P.p) < 90 || ROAD[q].p.distanceTo(P.p) > 260));
    A.node = q;
    A.p.copy(ROAD[q].p);
  }
  A.tgt = null;
  A.from = -1;
  A.det = 0;
  D.p.set(P.p.x + 70, 24, P.p.z + 20);
  D.tgt.copy(D.p);
  D.det = 0;
}
function nextNode(i, from) {
  const o = ROAD[i].n.filter((k) => !isCamp(ROAD[k].p.x, ROAD[k].p.z, SAFE + 3)),
    f = o.filter((k) => k !== from),
    l = f.length ? f : o.length ? o : ROAD[i].n;
  return l[(Math.random() * l.length) | 0];
}
function visRange(base) {
  const nk = nightK();
  return (
    base *
    (P.ride ? KC.seen : 1) *
    armsSeen() *
    lerp(1, 0.62, nk) *
    (P.cr ? 0.55 : 1) *
    (P.lan && !P.under ? 1 + nk * 0.7 : 1)
  );
}
function canSee(from, yaw, range, half, eh) {
  if (P.under || inSafe() || blend()) return 0;
  const dx = P.p.x - from.x,
    dz = P.p.z - from.z,
    d = Math.hypot(dx, dz);
  if (d > range) return 0;
  let a = Math.atan2(dx, dz) - yaw;
  a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  if (a > half && d > 2.2) return 0;
  eyeV.set(from.x, from.y + eh, from.z);
  kv.set(P.p.x, P.p.y + (P.cr ? 0.55 : 1), P.p.z);
  return sight(eyeV, kv) ? 1.25 - d / range : 0;
}
function alert(r) {
  for (const s of soldiers)
    if (s.p.distanceTo(P.p) < r && s.st === 'patrol') {
      s.st = 'look';
      s.tgt = P.p.clone();
      s.t = 14;
    }
}
function steer(s, t, sp, dt) {
  const dx = t.x - s.p.x,
    dz = t.z - s.p.z,
    d = Math.hypot(dx, dz);
  if (d < 0.05) return d;
  let w = Math.atan2(dx, dz) + (s.side || 0);
  let a = w - s.yaw;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  s.yaw += clamp(a, -dt * 4.5, dt * 4.5);
  const ox = s.p.x,
    oz = s.p.z;
  s.p.x += Math.sin(s.yaw) * sp * dt;
  s.p.z += Math.cos(s.yaw) * sp * dt;
  pushOut(s.p, 0.35, 0.8, 1.6);
  for (const c of [campPos(), G.old >= 0 ? CAMPS[G.old] : null])
    if (c) {
      const q = dist2(s.p, c);
      if (q < SAFE + 3) {
        s.p.x = c[0] + ((s.p.x - c[0]) / q) * (SAFE + 3);
        s.p.z = c[1] + ((s.p.z - c[1]) / q) * (SAFE + 3);
      }
    }
  const mv = Math.hypot(s.p.x - ox, s.p.z - oz);
  if (mv < sp * dt * 0.35) {
    s.stuck += dt;
    if (s.stuck > 0.5 && !s.side) s.side = (Math.random() < 0.5 ? -1 : 1) * 1.3;
  } else {
    s.stuck = Math.max(0, s.stuck - dt * 0.6);
    if (s.stuck < 0.1) s.side = 0;
  }
  s.p.y = lerp(s.p.y, floorAt(s.p, 0.8), 1 - Math.exp(-dt * 12));
  return d;
}
export function updArmy(dt) {
  let mx = 0;
  for (const s of soldiers) {
    const d = Math.hypot(s.p.x - P.p.x, s.p.z - P.p.z);
    let sp = 0;
    s.tick -= dt;
    if (s.tick < 0) {
      s.tick = 0.14;
      s.see = d < 45 ? canSee(s.p, s.yaw, visRange(s.st === 'chase' ? 34 : 26), 0.95, 1.6) : 0;
      if (!s.see && s.st === 'patrol' && !P.under && !inSafe() && d < 13 && P.sp > 4.4) {
        s.st = 'look';
        s.tgt = P.p.clone();
        s.t = 7;
      }
    }
    if (session.fadeLock) s.see = 0;
    s.det = clamp(s.det + (s.see ? dt * s.see * 1.25 : -dt * 0.3));
    if (d < 60) mx = Math.max(mx, s.det);
    if (s.see && s.det >= 1 && s.st !== 'chase') {
      s.st = 'chase';
      sfx('alert');
      say('They have seen you. Run!', 2.5);
      for (const o of soldiers)
        if (o !== s && o.p.distanceTo(s.p) < 22 && o.st !== 'chase') {
          o.st = 'look';
          o.tgt = P.p.clone();
          o.t = 10;
        }
    } else if (s.see && s.det > 0.45 && s.st === 'patrol') {
      s.st = 'look';
      s.tgt = P.p.clone();
      s.t = 6;
    }
    if (s.st === 'chase') {
      if (s.see) {
        s.tgt = P.p.clone();
        s.t = 5;
      }
      s.t -= dt;
      sp = 4.8;
      const q = steer(s, s.tgt, sp, dt);
      if (q < 0.8) sp = 0;
      if (d < 1.35 && s.see && !P.under && !inSafe()) caught();
      if (s.t < 0 || P.under || inSafe()) {
        s.st = 'search';
        s.t = 6;
        s.det = 0.4;
      }
    } else if (s.st === 'look') {
      sp = 2.6;
      s.t -= dt;
      if ((s.tgt && steer(s, s.tgt, sp, dt) < 1.2) || s.t < 0 || s.stuck > 3) {
        s.st = 'search';
        s.t = 5;
      }
    } else if (s.st === 'search') {
      s.t -= dt;
      s.yaw += Math.sin(session.clockT * 1.4 + s.mate) * dt * 1.3;
      if (s.t < 0) {
        s.st = 'patrol';
        s.stuck = 0;
        s.node = nearRoad(s.p.x, s.p.z);
        s.from = -1;
        s.tgt = ROAD[s.node].p.clone();
      }
    } else {
      if (!s.tgt || (s.mate < 0 && Math.hypot(s.tgt.x - s.p.x, s.tgt.z - s.p.z) < 2)) {
        if (s.mate >= 0) {
          const m = soldiers[s.mate];
          s.tgt = m.p.clone();
        } else {
          const n = nextNode(s.node, s.from);
          s.from = s.node;
          s.node = n;
          s.tgt = ROAD[n].p.clone();
        }
      }
      if (s.mate >= 0) {
        const m = soldiers[s.mate];
        s.tgt.set(
          m.p.x - Math.cos(m.yaw) * 1.6 - Math.sin(m.yaw) * 1.5,
          0,
          m.p.z + Math.sin(m.yaw) * 1.6 - Math.cos(m.yaw) * 1.5,
        );
        const q = Math.hypot(s.tgt.x - s.p.x, s.tgt.z - s.p.z);
        if (q > 0.8) {
          sp = q > 4 ? 2.6 : 1.5;
          steer(s, s.tgt, sp, dt);
        } else s.yaw = lerp(s.yaw, m.yaw, dt * 2);
      } else {
        sp = 1.45;
        steer(s, s.tgt, sp, dt);
      }
      if (s.stuck > 5) {
        s.stuck = 0;
        s.side = 0;
        if (d > 55 && !s.see) {
          const n = s.mate >= 0 ? soldiers[s.mate].p : ROAD[s.node].p;
          s.p.set(n.x, H(n.x, n.z), n.z);
        } else if (s.mate < 0) {
          s.node = nearRoad(s.p.x, s.p.z);
          s.from = -1;
          s.tgt = ROAD[s.node].p.clone();
        }
      }
    }
    s.g.rotation.y = s.yaw;
    s.g.visible = d < 150;
    if (s.g.visible) animate(s.g, sp, dt);
  }
  // armoured vehicle keeps to the roads
  if (!A.tgt || Math.hypot(A.tgt.x - A.p.x, A.tgt.z - A.p.z) < 1.5) {
    const n = nextNode(A.node, A.from);
    A.from = A.node;
    A.node = n;
    A.tgt = ROAD[n].p;
  }
  {
    const dx = A.tgt.x - A.p.x,
      dz = A.tgt.z - A.p.z,
      q = Math.hypot(dx, dz) || 1;
    let a = Math.atan2(dx, dz) - A.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    A.yaw += clamp(a, -dt * 1.3, dt * 1.3);
    const d = A.p.distanceTo(P.p),
      halt = (d < 10 && !P.under) || A.det > 0.5;
    if (Math.abs(a) < 0.4 && !halt) {
      A.p.x += (dx / q) * 4.2 * dt;
      A.p.z += (dz / q) * 4.2 * dt;
    }
    A.p.y = H(A.p.x, A.p.z);
    apc.rotation.y = A.yaw;
    A.tick -= dt;
    if (A.tick < 0) {
      A.tick = 0.2;
      A.see = canSee(A.p, A.yaw, visRange(32), 0.6, 2.4);
    }
    A.det = clamp(A.det + (A.see && !session.fadeLock ? dt * A.see : -dt * 0.3));
    mx = Math.max(mx, A.det);
    if (A.det >= 1) {
      alert(75);
      A.det = 0.8;
      if (!session.msgT) say('The vehicle has spotted you. Soldiers are coming.', 2.5);
    }
    if (!P.under && d < 4 && !session.fadeLock) {
      const px = (P.p.x - A.p.x) / d,
        pz = (P.p.z - A.p.z) / d;
      const X = A.p.x + px * 4,
        Z = A.p.z + pz * 4;
      if (inPoly(X, Z)) {
        P.p.x = X;
        P.p.z = Z;
      }
    }
  }
  // drone
  const nk = nightK();
  if (Math.hypot(D.tgt.x - D.p.x, D.tgt.z - D.p.z) < 3) {
    const a = Math.random() * 6.3,
      r = 20 + Math.random() * 70;
    D.tgt.set(P.p.x + Math.cos(a) * r, 24, P.p.z + Math.sin(a) * r);
  }
  {
    const dx = D.tgt.x - D.p.x,
      dz = D.tgt.z - D.p.z,
      q = Math.hypot(dx, dz) || 1,
      sp = 4.2;
    D.p.x += (dx / q) * sp * dt;
    D.p.z += (dz / q) * sp * dt;
    for (const c of [campPos()]) {
      const k = dist2(D.p, c);
      if (k < SAFE + 9 && k > 0) {
        D.p.x = c[0] + ((D.p.x - c[0]) / k) * (SAFE + 9);
        D.p.z = c[1] + ((D.p.z - c[1]) / k) * (SAFE + 9);
        D.tgt.set(c[0] + ((D.p.x - c[0]) / k) * 70, 24, c[1] + ((D.p.z - c[1]) / k) * 70);
      }
    }
    const gy = H(D.p.x, D.p.z);
    D.p.y = gy + 22 + Math.sin(session.clockT * 1.3) * 0.4;
    pool.position.set(D.p.x, gy + 0.4, D.p.z);
    beam.material.opacity = 0.06 + nk * 0.13;
    pool.material.opacity = 0.1 + nk * 0.22;
    drone.rotation.y += dt * 0.3;
    const hd = Math.hypot(D.p.x - P.p.x, D.p.z - P.p.z),
      sees = hd < 5.4 && !P.under && !inSafe() && !roofed(P.p) && !session.fadeLock;
    D.det = clamp(D.det + (sees ? dt * 0.85 : -dt * 0.35));
    mx = Math.max(mx, D.det);
    if (D.det >= 1) {
      D.det = 0.6;
      alert(90);
      sfx('alert');
      say('The drone has found you. Get under something.', 3);
    }
    if (buzz)
      buzz.gain.setTargetAtTime(
        P.under ? 0 : 0.1 * Math.max(0, 1 - hd / 55) ** 2,
        AC.currentTime,
        0.2,
      );
  }
  P.det = mx;
}
