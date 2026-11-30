import * as THREE from 'three';
import { R } from '../core/rng.js';
import { scene } from '../render/renderer.js';

export const mats = {},
  mat = (c) => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c }));
export function part(g, c, p, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(g, mat(c));
  m.position.set(x, y, z);
  m.castShadow = true;
  p.add(m);
  return m;
}
export const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 9),
  SPH = new THREE.SphereGeometry(1, 14, 11);
export function person(o) {
  const g = new THREE.Group(),
    body = new THREE.Group();
  g.add(body);
  const ch = o.child;
  const torso = part(cap(0.17, ch ? 0.27 : 0.36), o.top, body, 0, 0.82, 0);
  torso.scale.set(1.1, 1, 0.8);
  if (o.robe) {
    const r = part(new THREE.CylinderGeometry(0.2, 0.36, 0.85, 10), o.top, body, 0, 0.43, 0);
  }
  const head = new THREE.Group();
  head.position.y = ch ? 1.24 : 1.36;
  body.add(head);
  const hr = ch ? 0.185 : 0.155;
  part(SPH, 0xd2a98a, head).scale.set(hr, hr * 1.08, hr * 0.97);
  if (!o.helmet && !o.hijab) {
    const h = part(SPH, 0x3c2d25, head, 0, 0.05, -0.03);
    h.scale.set(hr * 1.08, hr * 0.95, hr * 1.04);
    for (let k = 0; k < 6; k++) {
      const t = part(
        SPH,
        0x3c2d25,
        head,
        (k - 2.5) * 0.055,
        hr * 0.95 - 0.02 * Math.abs(k - 2.5),
        0.06,
      );
      t.scale.set(0.05, 0.04, 0.07);
    }
  }
  if (o.hijab) {
    const h = part(SPH, o.hijab, head, 0, 0.01, -0.035);
    h.scale.set(hr * 1.2, hr * 1.25, hr * 1.15);
    part(cap(0.15, 0.12), o.hijab, body, 0, 1.12, -0.02);
  }
  if (o.helmet) {
    const h = part(SPH, 0x6d6657, head, 0, 0.06, 0);
    h.scale.set(0.2, 0.16, 0.21);
    part(new THREE.BoxGeometry(0.4, 0.4, 0.3), 0x6d6657, body, 0, 0.9, 0);
  }
  for (const s of [-1, 1])
    part(SPH, 0x2c211b, head, s * hr * 0.38, 0, hr * 0.9).scale.setScalar(0.022);
  const limb = (x, y, r, l, c, c2) => {
    const p = new THREE.Group();
    p.position.set(x, y, 0);
    body.add(p);
    part(cap(r, l), c, p, 0, -l / 2 - 0.02, 0);
    if (c2) part(SPH, c2, p, 0, -l - 0.07, 0.035).scale.set(r * 1.1, r * 0.8, r * 1.9);
    return p;
  };
  const L = [-1, 1].map((s) => limb(s * 0.1, 0.6, 0.075, 0.42, o.pants, 0x5b4a3e)),
    A = [-1, 1].map((s) => limb(s * 0.25, ch ? 1.0 : 1.08, 0.056, 0.36, o.top));
  A.forEach((a) => part(SPH, 0xd2a98a, a, 0, -0.42, 0).scale.setScalar(0.055));
  if (o.pack) {
    const b = part(new THREE.BoxGeometry(0.32, 0.38, 0.18), 0x4c86b6, body, 0, 0.9, -0.22);
    part(new THREE.BoxGeometry(0.24, 0.15, 0.08), 0x3f77a5, body, 0, 0.83, -0.34);
    for (const s of [-1, 1])
      part(new THREE.BoxGeometry(0.05, 0.36, 0.03), 0x3f77a5, body, s * 0.12, 0.93, 0.14);
  }
  if (o.rifle) {
    part(new THREE.BoxGeometry(0.06, 0.1, 0.85), 0x3f3830, body, 0.1, 0.86, 0.28).rotation.y = -0.5;
    A[0].rotation.x = A[1].rotation.x = -0.9;
  }
  g.scale.setScalar(o.s || 1);
  g.userData = { body, head, L, A, ph: R() * 6, rifle: o.rifle };
  return g;
}
export function animate(g, sp, dt, cr = 0) {
  const u = g.userData;
  u.ph += dt * (2 + sp * 2.1);
  const k = Math.min(1, sp / 3.4),
    w = Math.sin(u.ph) * k * 0.85;
  u.L[0].rotation.x = w - cr * 0.9;
  u.L[1].rotation.x = -w - cr * 0.9;
  if (!u.rifle) {
    u.A[0].rotation.x = -w * 0.8 - cr * 0.4;
    u.A[1].rotation.x = w * 0.8 - cr * 0.4;
  }
  u.body.position.y = Math.abs(Math.cos(u.ph)) * 0.05 * k - cr * 0.26 - 0.075;
  u.body.rotation.x = cr * 0.35 + k * 0.07;
  u.head.rotation.x = -cr * 0.3;
  if (k < 0.05) u.body.scale.y = 1 + Math.sin(u.ph) * 0.008;
}
export const kid = person({ child: 1, top: 0xe2d0b0, pants: 0x7d6e60, pack: 1, s: 0.86 });
scene.add(kid);
export const slung = part(
  new THREE.BoxGeometry(0.07, 0.95, 0.1),
  0x3f3830,
  kid.userData.body,
  0.02,
  0.95,
  -0.42,
);
slung.rotation.z = 0.6;
slung.visible = false;
