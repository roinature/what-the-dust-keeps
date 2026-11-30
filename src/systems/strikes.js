import * as THREE from 'three';
import { AS } from '../config/tuning.js';
import { soldiers } from '../actors/army.js';
import { BP, DB, blastL, craterM, jet } from '../actors/strike-fx.js';
import { AC, burst, master, ping } from '../audio/sfx.js';
import { _c } from '../render/batch.js';
import { surface } from '../render/renderer.js';
import { G, P, inSafe, nightK } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { sight } from '../world/colliders.js';
import { isCamp, nearEnt } from '../world/ruins.js';
import { BD, H, ROAD, SAFE, inPoly, nearRoad } from '../world/terrain.js';
import { items } from './items.js';
import { eyeV, kv } from './player.js';

export let strike = null,
  strikeT = 60,
  blasts = [],
  craters = [];
export function strikeSpot(near) {
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * 6.283,
      d = near ? rr2(12, 26) : rr2(34, 100),
      x = P.p.x + Math.cos(a) * d,
      z = P.p.z + Math.sin(a) * d;
    if (inPoly(x, z) && BD(x, z) > 8 && !isCamp(x, z, SAFE + AS.reach + 4) && !nearEnt(x, z, 7))
      return [x, z];
  }
  return null;
}
export const rr2 = (a, b) => a + Math.random() * (b - a);
export function callStrike(x, z) {
  strike = { x, z, t: AS.warn, dir: Math.random() * 6.283 };
  const first = !G.struck;
  G.struck = true;
  if (!P.under)
    say(
      first
        ? 'IAF jets overhead. Get to cover, get underground, and stay away from the red circle on the map.'
        : 'Jets overhead. Take cover.',
      first ? 6 : 3.5,
    );
  jetSound();
}
function jetSound() {
  if (!AC) return;
  const s = AC.createBufferSource();
  s.buffer = AC.nb;
  s.loop = true;
  const f = AC.createBiquadFilter(),
    g = AC.createGain(),
    t = AC.currentTime,
    v = P.under ? 0.12 : 0.55;
  f.type = 'bandpass';
  f.frequency.setValueAtTime(250, t);
  f.frequency.exponentialRampToValueAtTime(1500, t + AS.warn - 0.6);
  f.frequency.exponentialRampToValueAtTime(180, t + AS.warn + 3);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(v, t + AS.warn - 0.5);
  g.gain.exponentialRampToValueAtTime(0.001, t + AS.warn + 3);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + AS.warn + 3.2);
}
function addCrater(x, z) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(6.5, 24).rotateX(-Math.PI / 2), craterM),
    pa = m.geometry.attributes.position;
  for (let i = 0; i < pa.count; i++) pa.setY(i, H(x + pa.getX(i), z + pa.getZ(i)) + 0.1);
  surface.add(m);
  craters.push(m);
  if (craters.length > 12) {
    const o = craters.shift();
    surface.remove(o);
    o.geometry.dispose();
  }
}
export function clearStrikes() {
  for (const m of craters) {
    surface.remove(m);
    m.geometry.dispose();
  }
  craters = [];
  blasts = [];
  strike = null;
  jet.visible = false;
  for (const s of BP) s.visible = false;
  for (const m of DB) m.visible = false;
  blastL.intensity = 0;
  strikeT = rr2(...AS.gap);
  for (const [x, z] of G.strikes) addCrater(x, z);
}
function explode(x, z) {
  const gy = H(x, z),
    d = Math.hypot(P.p.x - x, P.p.z - z);
  blasts = [{ x, z, y: gy, t: 0 }];
  addCrater(x, z);
  G.strikes.push([Math.round(x), Math.round(z)]);
  if (G.strikes.length > 12) G.strikes.shift();
  for (const m of DB) {
    const a = Math.random() * 6.283,
      v = rr2(3, 11);
    m.visible = true;
    m.scale.setScalar(rr2(0.4, 1.7));
    m.position.set(x, gy + 0.6, z);
    m.userData.v.set(Math.cos(a) * v, rr2(7, 18), Math.sin(a) * v);
  }
  const go = () => {
    burst(P.under ? 55 : 95, 1, 3.4);
    if (!P.under && d < 70) burst(900, 0.35 * (1 - d / 70), 0.5, 'bandpass');
  };
  if (d > 8) setTimeout(go, d * 6);
  else go();
  session.shake = Math.max(session.shake, (P.under ? 0.3 : 0.5) * Math.max(0.12, 1 - d / 85));
  for (const i of [...items])
    if (!i.u && i.kind !== 'keep' && Math.hypot(i.g.position.x - x, i.g.position.z - z) < 5) {
      i.g.parent.remove(i.g);
      items.splice(items.indexOf(i), 1);
    }
  for (const q of soldiers)
    if (Math.hypot(q.p.x - x, q.p.z - z) < 45 && q.st !== 'chase') {
      q.st = 'look';
      q.tgt = ROAD[nearRoad(q.p.x, q.p.z)].p.clone();
      q.t = 8;
    }
  if (session.fadeLock || inSafe()) return;
  if (P.under) {
    if (d < 16) {
      G.hp -= 10 * (1 - d / 16) + 3;
      if (P.lan) {
        P.lan = false;
        say('The blast above puts out your lantern. Relight it with F.', 4);
      }
    } else if (d < 60) say('A strike above. Dust pours from the ceiling.', 3);
    return;
  }
  if (d < AS.reach) {
    let k = 1 - Math.max(0, d - AS.lethal) / (AS.reach - AS.lethal);
    eyeV.set(x, gy + 1.6, z);
    kv.set(P.p.x, P.p.y + 0.7, P.p.z);
    const cover = !sight(eyeV, kv);
    k *= cover ? 0.35 : 1;
    k *= P.cr ? 0.65 : 1;
    G.hp -= 85 * k;
    say(
      cover ? 'The wall takes most of it. Your ears ring.' : 'The ground hits you. Your ears ring.',
      3.5,
    );
    ping(3100, 0.06, 2.6);
  }
}
export function updStrike(dt) {
  if (!session.fadeLock && !strike) {
    strikeT -= dt * (1 + (1 / AS.night - 1) * nightK());
    if (strikeT < 0) {
      strikeT = rr2(...AS.gap);
      const s = strikeSpot(Math.random() < 0.25 && !inSafe());
      if (s) callStrike(...s);
    }
  }
  if (strike) {
    strike.t -= dt;
    const q = strike.t * 55;
    jet.visible = strike.t < 3 && strike.t > -2.5;
    jet.position.set(
      strike.x - Math.sin(strike.dir) * q,
      H(strike.x, strike.z) + 62,
      strike.z - Math.cos(strike.dir) * q,
    );
    jet.rotation.y = strike.dir;
    if (strike.t <= 0 && !strike.hit) {
      strike.hit = true;
      explode(strike.x, strike.z);
    }
    if (strike.t < -2.5) {
      strike = null;
      jet.visible = false;
    }
  }
  const b = blasts[0];
  if (b) {
    b.t += dt;
    blastL.position.set(b.x, b.y + 5, b.z);
    blastL.intensity = P.under ? 0 : 900 * Math.exp(-b.t * 6);
    BP.forEach((s, i) => {
      const u = i / BP.length,
        ring = i < 12,
        a = i * 2.4,
        k = Math.min(1, b.t / 9);
      s.visible = k < 1;
      if (ring) {
        const q = 3 + 17 * (1 - Math.exp(-b.t * 1.6));
        s.position.set(b.x + Math.cos(a) * q, b.y + 1 + k * 2, b.z + Math.sin(a) * q);
        s.scale.setScalar(5 + k * 13);
      } else {
        const hgt = 1 + (u - 0.4) * 44 * (1 - Math.exp(-b.t * 1.3)) * (0.35 + 0.65 * u);
        s.position.set(
          b.x + Math.cos(a) * (1.5 + u * 4) + k * 6,
          b.y + hgt,
          b.z + Math.sin(a) * (1.5 + u * 4),
        );
        s.scale.setScalar(8 + u * 7 + k * 13);
      }
      s.material.color.set(0x7a6a5c).lerp(_c.set(0xfff0d8), Math.exp(-b.t * 5));
      s.material.opacity = 1 - k * k;
    });
    if (b.t > 9) blasts = [];
  }
  for (const m of DB)
    if (m.visible) {
      const v = m.userData.v;
      v.y -= 16 * dt;
      m.position.addScaledVector(v, dt);
      m.rotation.x += dt * 6;
      m.rotation.z += dt * 4;
      if (m.position.y < H(m.position.x, m.position.z) - 0.3 && v.y < 0) m.visible = false;
    }
}
