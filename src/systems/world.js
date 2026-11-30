import * as THREE from 'three';
import { lerp, ss } from '../core/math.js';
import { burst, ping, wind } from '../audio/sfx.js';
import { post } from '../render/postfx.js';
import {
  bulbL,
  camera,
  fireL,
  hemi,
  lantern,
  renderer,
  scene,
  sun,
  surface,
  under,
} from '../render/renderer.js';
import { DN, dustG, sky, skyM, smoke } from '../render/sky.js';
import { G, P, nightK } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { campG, flame, folk, kite, strG } from '../world/camps.js';
import { H } from '../world/terrain.js';
import { bulbs } from '../world/tunnels.js';
import { items } from './items.js';

const V3 = THREE.Vector3;

export function updWorld(dt) {
  const nk = nightK(),
    u = P.under && session.mode === 'play';
  surface.visible = !u;
  under.visible = u;
  sky.visible = !u;
  const t = G ? G.time : 15.5,
    ang = ((t - 6) / 13) * Math.PI,
    day = t > 6 && t < 19,
    sa = day ? ang : (((t + 24 - 19) % 24) / 11) * Math.PI,
    el = Math.max(0.5, Math.sin(sa));
  sun.position.copy(P.p).add(new V3(Math.cos(sa) * 60, el * 70, 28));
  sun.target.position.copy(P.p);
  const gold = day ? 1 - ss(0.15, 0.6, Math.sin(ang)) : 0;
  sun.color.set(0xfff0d8).lerp(new THREE.Color(0xf0b987), gold).lerp(new THREE.Color(0xaebfd6), nk);
  sun.intensity = u ? 0 : lerp(2.9, 1.1, nk);
  sun.castShadow = !u;
  hemi.intensity = u ? 0.22 : lerp(2.35, 1.15, nk);
  const fc = new THREE.Color(0xdfceb9)
    .lerp(new THREE.Color(0xd9b593), gold * 0.6)
    .lerp(new THREE.Color(0x55555e), nk);
  if (u) fc.set(0x120d0a);
  scene.fog.color.copy(fc);
  scene.fog.density = u ? 0.07 : lerp(0.0075, 0.013, nk);
  renderer.setClearColor(fc);
  skyM.uniforms.hz.value.copy(fc);
  skyM.uniforms.tp.value.set(0xc9b8a5).lerp(new THREE.Color(0x24262e), nk);
  skyM.uniforms.sd.value.copy(sun.position).sub(P.p).normalize();
  skyM.uniforms.t.value = session.clockT;
  post.uniforms.t.value = session.clockT;
  post.uniforms.night.value = u ? 0 : nk;
  post.uniforms.und.value = u ? 1 : 0;
  post.uniforms.fear.value =
    session.mode === 'play' ? Math.max(P.det * 0.85, G.hp < 30 ? 0.4 : 0) : 0;
  lantern.position.set(P.p.x + Math.sin(P.yaw) * 0.6, P.p.y + 1.1, P.p.z + Math.cos(P.yaw) * 0.6);
  lantern.intensity =
    session.mode === 'play' && P.lan
      ? (14 + Math.sin(session.clockT * 17) * 0.7) * (u ? 1 : nk)
      : 0;
  if (u) {
    const b = bulbs
      .filter((q) => !q.dead)
      .sort((a, c) => a.distanceToSquared(P.p) - c.distanceToSquared(P.p));
    bulbL.forEach((l, i) => {
      l.position.copy(b[i]);
      l.intensity =
        7 +
        Math.sin(session.clockT * (9 + i * 4)) * 0.5 -
        (Math.sin(session.clockT * 3.1 + i) > 0.96 ? 4 : 0);
    });
  } else bulbL.forEach((l) => (l.intensity = 0));
  fireL.position.copy(campG.position);
  fireL.position.y += 1.2;
  fireL.intensity = u ? 0 : nk * (70 + Math.sin(session.clockT * 11) * 2);
  flame.scale.set(
    1 + Math.sin(session.clockT * 9) * 0.15,
    1 + Math.sin(session.clockT * 12) * 0.3,
    1,
  );
  const kx = Math.sin(session.clockT * 0.5) * 3,
    ky = 27 + Math.sin(session.clockT * 0.8) * 1.3;
  kite.position.set(kx + 7, ky, 5);
  kite.rotation.set(
    0.3,
    Math.sin(session.clockT * 0.35) * 0.5 +
      Math.atan2(camera.position.x - campG.position.x, camera.position.z - campG.position.z),
    0.35 + Math.sin(session.clockT * 1.1) * 0.14,
  );
  for (const m of kite.children)
    if (m.userData.k >= 0) {
      m.position.x = Math.sin(session.clockT * 3 - m.userData.k * 0.8) * 0.14 * (m.userData.k + 1);
      m.rotation.z = Math.sin(session.clockT * 4 + m.userData.k);
    }
  const sp = strG.attributes.position;
  for (let i = 0; i < 20; i++) {
    const k = i / 19;
    sp.setXYZ(i, (kx + 7) * k, 1.3 + (ky - 1.3) * (k * 0.5 + k * k * 0.5), 5 * k);
  }
  sp.needsUpdate = true;
  for (const p of folk) {
    p.userData.ph += dt * 1.5;
    p.userData.body.scale.y = 1 + Math.sin(p.userData.ph) * 0.01;
    p.userData.head.rotation.y = Math.sin(p.userData.ph * 0.3) * 0.4;
  }
  for (const s of smoke) {
    const d = s.userData,
      k = (d.o + session.clockT * 0.014) % 1;
    s.position.set(
      d.x + k * k * 34 + Math.sin(d.w * 9 + k * 7) * 2,
      H(d.x, d.z) + k * 55,
      d.z + Math.sin(d.w * 20) * 2 * k,
    );
    s.scale.setScalar(5 + k * 20);
    s.material.opacity = 0.5 * ss(0, 0.1, k) * (1 - ss(0.5, 1, k));
    s.material.color.set(0x6a5c52).lerp(fc, nk * 0.6);
  }
  const dp = dustG.attributes.position;
  for (let i = 0; i < DN; i++) {
    let x = dp.getX(i) + dt * (u ? 0.05 : 0.9) + Math.sin(session.clockT + i) * dt * 0.2,
      y = dp.getY(i) - dt * (u ? 0.25 : 0.07),
      z = dp.getZ(i) + dt * 0.25;
    x = ((((x - camera.position.x + 14) % 28) + 28) % 28) - 14 + camera.position.x;
    y = ((((y - camera.position.y + 14) % 28) + 28) % 28) - 14 + camera.position.y;
    z = ((((z - camera.position.z + 14) % 28) + 28) % 28) - 14 + camera.position.z;
    dp.setXYZ(i, x, y, z);
  }
  dp.needsUpdate = true;
  for (const i of items) {
    const d = i.g.position.distanceTo(P.p);
    i.r.visible = d < 16;
    i.g.visible = d < 70;
    if (d < 16) {
      i.r.scale.setScalar(1 + Math.sin(session.clockT * 3) * 0.12);
      i.g.position.y = i.y + Math.sin(session.clockT * 2 + i.ph) * 0.04;
      i.g.rotation.y += dt * (i.kind === 'keep' ? 1 : 0.5);
    }
  }
  if (wind) wind.gain.value = u ? 0.02 : 0.12 + Math.sin(session.clockT * 0.3) * 0.04;
  if (u && Math.random() < dt * 0.35) ping(900 + Math.random() * 700, 0.035, 0.18);
  session.boomT -= dt;
  if (session.boomT < 0 && session.mode === 'play') {
    session.boomT = 25 + Math.random() * 45;
    burst(70, u ? 0.5 : 0.8, 2.8);
    session.shake = u ? 0.1 : 0.05;
    if (u) say('The ground shakes. Dust falls from the ceiling.', 3);
  }
  session.shake *= Math.exp(-dt * 1.6);
}
