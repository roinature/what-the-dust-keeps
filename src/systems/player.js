import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { KC, UB } from '../config/tuning.js';
import { animate, kid, slung } from '../actors/people.js';
import { burst } from '../audio/sfx.js';
import { JOY } from '../input/touch.js';
import { G, P, collapse, inSafe, keys } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { floorAt, lx, lz, near, pushOut } from '../world/colliders.js';
import { FD, inPoly, sea } from '../world/terrain.js';
import { TY, isFlood } from '../world/tunnels.js';
import { seat } from './cart.js';
import { litBy, tunnelMove } from './tunnel-nav.js';

const V3 = THREE.Vector3;

export const eyeV = new V3(),
  kv = new V3();
let edgeT = 0;
function edge() {
  if (session.clockT > edgeT) {
    edgeT = session.clockT + 8;
    say(
      sea(P.p.x, P.p.z) > -6
        ? 'The sea. There is nowhere to go from here.'
        : 'The fence. Nobody passes.',
      3,
    );
  }
}
export function updPlayer(dt) {
  const jf = Math.abs(JOY.y) > 0.12 ? -JOY.y : 0,
    js = Math.abs(JOY.x) > 0.18 ? JOY.x * Math.min(1, Math.abs(JOY.x) * 1.3) : 0;
  const f = P.ride
      ? 0
      : clamp(
          jf + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0),
          -1,
          1,
        ),
    s = clamp(
      js + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
      -1,
      1,
    );
  const turn = s * (P.cr ? 1.7 : 2.3);
  P.turn = lerp(P.turn || 0, turn, 1 - Math.exp(-dt * 12));
  session.camYaw -= P.turn * dt;
  const mx = -Math.sin(session.camYaw) * f,
    mz = -Math.cos(session.camYaw) * f,
    l = Math.abs(f),
    blind = P.under && !P.lan && !litBy(),
    run = (keys.ShiftLeft || keys.ShiftRight) && !P.cr && f > 0 && !blind,
    weak = G.food <= 0 || G.water <= 0 ? 0.75 : 1,
    sp =
      l > 0.05
        ? Math.min(1, l * 1.25) *
          (P.cr ? 1.7 : run ? 5.6 : 3.2) *
          weak *
          (G.bag.arms.rifle ? 0.9 : 1) *
          (blind ? UB.dark : 1) *
          (f < 0 ? 0.65 : 1)
        : 0;
  P.blind = blind;
  P.sp = lerp(P.sp, sp, 1 - Math.exp(-dt * 10));
  if (l > 0.05) {
    P.mx = mx / l;
    P.mz = mz / l;
  }
  {
    let d = session.camYaw + Math.PI - P.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    P.yaw += d * (1 - Math.exp(-dt * 14));
  }
  const sub = Math.ceil(dt / 0.02) || 1,
    h = dt / sub;
  for (let k = 0; k < sub; k++) {
    const wet = P.under && isFlood(P.p.x, P.p.z) ? 0.55 : 1,
      dx = (P.mx || 0) * P.sp * h * wet,
      dz = (P.mz || 0) * P.sp * h * wet;
    if (P.ride) seat();
    else if (P.under) {
      tunnelMove(P.p, P.p.x + dx, P.p.z + dz, 0.4);
      P.p.y = TY + 0.02;
    } else {
      const can = (x, z) => inPoly(x, z) && FD(x, z) > 1.2 && sea(x, z) < -1;
      if (can(P.p.x + dx, P.p.z)) P.p.x += dx;
      else edge();
      if (can(P.p.x, P.p.z + dz)) P.p.z += dz;
      else edge();
      const ht = P.cr ? 0.85 : 1.25;
      pushOut(P.p, 0.3, 0.55, ht);
      P.v -= 15 * h;
      const oy = P.p.y;
      P.p.y += P.v * h;
      if (P.v > 0)
        for (const o of near(P.p.x, P.p.z))
          if (
            o.y0 >= oy + ht - 0.1 &&
            o.y0 < P.p.y + ht &&
            Math.abs(lx(o, P.p.x, P.p.z)) < o.hx &&
            Math.abs(lz(o, P.p.x, P.p.z)) < o.hz
          ) {
            P.v = 0;
            P.p.y = oy;
          }
      const fl = floorAt({ x: P.p.x, y: oy, z: P.p.z }, 0.55);
      if (P.p.y <= fl + (P.v <= 0 && P.ground ? 0.35 : 0)) {
        if (P.v < -11) G.hp -= (-P.v - 11) * 6;
        P.p.y = P.p.y < fl ? lerp(P.p.y, fl, 0.5) : fl;
        if (fl - P.p.y < 0.02) P.p.y = fl;
        P.v = 0;
        P.ground = true;
      } else P.ground = false;
    }
  }
  P.crk = lerp(P.crk, P.cr ? 1 : 0, 1 - Math.exp(-dt * 9));
  slung.visible = !!G.bag.arms.rifle;
  kid.position.copy(P.p);
  kid.rotation.y = P.yaw;
  animate(kid, Math.max(P.sp, P.ride ? 0 : Math.abs(P.turn) * 0.5), dt, P.crk);
  if (P.ride) kid.userData.L.forEach((l) => (l.rotation.x = -1.4));
  P.stepT -= dt * P.sp;
  if (P.stepT < 0 && P.ground && P.sp > 0.5) {
    P.stepT = 1.5;
    burst(
      P.under ? (isFlood(P.p.x, P.p.z) ? 2200 : 700) : 1300,
      P.cr ? 0.05 : run ? 0.28 : 0.14,
      0.12,
      'bandpass',
    );
  }
  const tr =
      (dt / 60) *
      (P.ride ? KC.hunger : P.under ? UB.hunger * (isFlood(P.p.x, P.p.z) ? UB.wade : 1) : 1),
    bat0 = G.bat;
  G.food = clamp(G.food - tr * (run && l ? 7.5 : 5), 0, 100);
  G.water = clamp(G.water - tr * (run && l ? 9 : 6), 0, 100);
  if (G.food <= 0 || G.water <= 0) G.hp -= dt * 0.9;
  else if (inSafe()) G.hp = clamp(G.hp + dt * 0.8, 0, 100);
  if (G.hp <= 0 && !session.fadeLock) collapse();
  if (P.lan) {
    G.bat -= dt * (P.under ? UB.lantern : 0.28);
    if (bat0 >= 20 && G.bat < 20) say('The lantern is fading. Find batteries, or a way out.', 4);
    if (G.bat <= 0) {
      G.bat = 0;
      P.lan = false;
      say('The lantern goes out.', 3);
    }
  }
}
