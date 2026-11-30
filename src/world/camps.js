import * as THREE from 'three';
import { R, pick } from '../core/rng.js';
import { surface } from '../render/renderer.js';
import { _m, _q, _e, chunks, B } from '../render/batch.js';
import { collide } from './colliders.js';
import { CAMPS, SAFE, H } from './terrain.js';
import { part, person } from '../actors/people.js';

const V3 = THREE.Vector3;

function tent(x, z, yaw, col) {
  const y = H(x, z),
    g = new THREE.CylinderGeometry(1.9, 1.9, 4.2, 3, 1).rotateX(Math.PI / 2).rotateZ(0);
  g.rotateY(Math.PI / 2);
  _m.compose(new V3(x, y + 0.75, z), _q.setFromEuler(_e.set(0, yaw, 0)), new V3(1, 1, 1));
  const b = B(x, z);
  for (const s of [-1, 1]) {
    const o = s * 0.85;
    b.box(x + Math.sin(yaw) * o, y + 0.95, z + Math.cos(yaw) * o, 4.2, 0.07, 2.75, col, {
      yaw,
      rx: s * 0.87,
      jit: 0.16,
    });
  }
  const back = new V3(-2 * Math.cos(yaw), 0, 2 * Math.sin(yaw));
  b.box(x + back.x, y + 0.6, z + back.z, 0.06, 1.2, 1.9, col, { yaw, jit: 0.1 });
  b.rod(
    new V3(x - back.x * 1.05, y, z - back.z * 1.05),
    new V3(x - back.x * 1.05, y + 2.1, z - back.z * 1.05),
    0.05,
    0x6b5a4c,
  );
  b.box(x, y + 0.05, z, 3.4, 0.08, 1.5, 0x9a7a68, { yaw });
  for (const s of [-1, 1]) {
    const o = s * 1.25;
    collide(x + Math.sin(yaw) * o, y + 0.6, z + Math.cos(yaw) * o, 4.2, 1.2, 0.6, yaw);
  }
  collide(x + back.x, y + 0.6, z + back.z, 0.2, 1.2, 1.9, yaw);
}
for (const [cx, cz] of CAMPS) {
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + 0.2,
      d = i % 2 ? 17 : 12.5;
    tent(
      cx + Math.cos(a) * d,
      cz + Math.sin(a) * d,
      -a + Math.PI,
      pick([0xe2d7c5, 0xd8cbb7, 0xcabba5, 0xe8dfd0]),
    );
  }
  const y = H(cx, cz),
    b = B(cx, cz);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * 6.28;
    b.box(cx + Math.cos(a) * 0.9, y + 0.12, cz + Math.sin(a) * 0.9, 0.4, 0.35, 0.35, 0x8f8274, {
      yaw: R() * 6,
      jit: 0.15,
    });
  }
  b.box(cx - 5, y + 1.2, cz + 3, 1.5, 2.4, 1.5, 0xc9c2b4, { jit: 0.05 });
  collide(cx - 5, y + 1.2, cz + 3, 1.5, 2.4, 1.5);
  b.rod(new V3(cx - 4.2, y + 0.8, cz + 3), new V3(cx - 3.9, y + 0.6, cz + 3), 0.06, 0x5a4d42);
  const p1 = new V3(cx + 4, y, cz - 6),
    p2 = new V3(cx - 4, y, cz - 7);
  for (const p of [p1, p2]) b.rod(p, p.clone().setY(y + 2.4), 0.06, 0x6b5a4c);
  b.rod(p1.clone().setY(y + 2.3), p2.clone().setY(y + 2.3), 0.015, 0x4a3f38);
  for (let k = 1; k < 7; k++) {
    const q = p1.clone().lerp(p2, k / 7);
    b.box(q.x, y + 1.95, q.z, 0.6, 0.75, 0.03, pick([0xbfae9c, 0xd9cdbb, 0xa8968a, 0x7b9bb5]), {
      yaw: 0.12,
      jit: 0.1,
    });
  }
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * 6.283,
      x = cx + Math.cos(a) * SAFE,
      z = cz + Math.sin(a) * SAFE,
      yy = H(x, z);
    b.rod(new V3(x, yy - 0.2, z), new V3(x, yy + 1.3, z), 0.04, 0x7a6a5c);
    b.box(x, yy + 1.1, z + 0.2, 0.04, 0.3, 0.4, 0xe9e2d6, { yaw: a, jit: 0.06 });
  }
}
for (const b of chunks.values()) {
  surface.add(b.mesh());
}
export const campG = new THREE.Group();
surface.add(campG);
export const folk = [
  [2, 1.2, { robe: 1, top: 0x7d6c62, pants: 0x55493f, hijab: 0xcdbfae }],
  [-1.7, 1.6, { top: 0x9c8b78, pants: 0x5d5249 }],
  [0.3, -2.4, { child: 1, s: 0.75, top: 0xc2a27e, pants: 0x6e6054 }],
  [-2.4, -1, { robe: 1, top: 0x64574f, pants: 0x4f443c, hijab: 0x8a7a6e }],
  [1.9, -1.5, { child: 1, s: 0.62, top: 0xa58f80, pants: 0x6e6054 }],
  [-4, 5.3, { top: 0x857668, pants: 0x524840 }],
].map(([x, z, o]) => {
  const p = person(o);
  p.position.set(x, 0, z);
  p.rotation.y = Math.atan2(-x, -z);
  campG.add(p);
  return p;
});
export const pot = part(
    new THREE.CylinderGeometry(0.45, 0.36, 0.5, 14),
    0x5f554c,
    campG,
    0,
    0.5,
    0,
  ),
  flame = part(new THREE.ConeGeometry(0.28, 0.6, 6), 0xf0b070, campG, 0, 0.2, 0);
flame.material = new THREE.MeshBasicMaterial({ color: 0xf2b878 });
export const kite = new THREE.Group();
{
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 2.6, 0, 1.8, 0.5, 0, 0, -2.8, 0, -1.8, 0.5, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  kite.add(
    new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ color: 0x2f78c0, side: THREE.DoubleSide, fog: false }),
    ),
  );
  for (let k = 0; k < 6; k++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.6, 0.3),
      new THREE.MeshBasicMaterial({ color: 0x3f86c8, side: THREE.DoubleSide, fog: false }),
    );
    m.position.set(0, -3.4 - k * 0.8, 0);
    m.userData.k = k;
    kite.add(m);
  }
}
campG.add(kite);
export const strG = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(new Float32Array(60), 3),
  ),
  str = new THREE.Line(strG, new THREE.LineBasicMaterial({ color: 0x5a4d42 }));
str.frustumCulled = false;
campG.add(str);
