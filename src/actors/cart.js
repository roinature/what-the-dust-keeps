import * as THREE from 'three';
import { surface } from '../render/renderer.js';
import { SPH, cap, mat, part, person } from './people.js';

export const cart = new THREE.Group(),
  wheels = [],
  dlegs = [];
cart.visible = false;
surface.add(cart);
{
  const W = (w, h, d, x, y, z, c) => part(new THREE.BoxGeometry(w, h, d), c, cart, x, y, z);
  W(1.7, 0.12, 2.5, 0, 0.82, -1.1, 0x8c745c);
  for (const x of [-0.82, 0.82]) W(0.07, 0.32, 2.5, x, 1.02, -1.1, 0x7a6450);
  W(1.6, 0.3, 0.07, 0, 1.02, 0.12, 0x7a6450);
  W(1.5, 0.1, 0.4, 0, 1.12, -0.2, 0x6f5b49);
  W(0.7, 0.45, 0.6, 0.4, 1.1, -1.9, 0xb9a48c);
  W(0.5, 0.35, 0.5, -0.45, 1.05, -2, 0x8fa3b0);
  for (const x of [-0.95, 0.95]) {
    const g = new THREE.Group();
    g.position.set(x, 0.58, -1.1);
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 6, 18), mat(0x4b4039));
    t.rotation.y = Math.PI / 2;
    t.castShadow = true;
    g.add(t);
    for (let k = 0; k < 4; k++) {
      const sp = part(new THREE.BoxGeometry(0.05, 1, 0.05), 0x5f5044, g);
      sp.rotation.x = (k * Math.PI) / 4;
    }
    cart.add(g);
    wheels.push(g);
  }
  for (const x of [-0.75, 0.75]) W(0.07, 0.07, 2.6, x * 0.8, 0.85, 1.35, 0x7a6450);
  for (const dx of [-0.42, 0.42]) {
    const d = new THREE.Group();
    d.position.set(dx, 0, 1.9);
    cart.add(d);
    const c = dx < 0 ? 0x8d8378 : 0x9c8c7a,
      b = part(cap(0.25, 0.72), c, d, 0, 0.93, 0);
    b.rotation.x = Math.PI / 2;
    const n = part(cap(0.12, 0.4), c, d, 0, 1.22, 0.6);
    n.rotation.x = 0.75;
    const h = part(cap(0.11, 0.26), c, d, 0, 1.42, 0.95);
    h.rotation.x = 1.9;
    part(SPH, 0xd8cdbd, d, 0, 1.36, 1.14).scale.setScalar(0.095);
    for (const e of [-1, 1]) {
      const q = part(cap(0.04, 0.22), c, d, e * 0.08, 1.68, 0.82);
      q.rotation.z = -e * 0.25;
      part(SPH, 0x2c211b, d, e * 0.1, 1.48, 0.95).scale.setScalar(0.022);
    }
    part(new THREE.BoxGeometry(0.03, 0.14, 0.5), 0x4b4039, d, 0, 1.36, 0.55).rotation.x = 0.75;
    part(cap(0.03, 0.4), 0x5f5044, d, 0, 0.8, -0.6).rotation.x = 0.25;
    part(new THREE.BoxGeometry(0.56, 0.1, 0.12), 0x4c86b6, d, 0, 1.1, 0.32);
    for (const [a, z] of [
      [-0.14, 0.36],
      [0.14, 0.36],
      [-0.14, -0.36],
      [0.14, -0.36],
    ]) {
      const p = new THREE.Group();
      p.position.set(a, 0.75, z);
      part(cap(0.06, 0.52), c, p, 0, -0.36, 0);
      d.add(p);
      dlegs.push(p);
    }
  }
}
const driver = person({ top: 0x857668, pants: 0x524840, hijab: 0xd9cdbb });
driver.position.set(-0.3, 0.55, -0.25);
cart.add(driver);
driver.userData.L.forEach((l) => (l.rotation.x = -1.45));
driver.userData.A.forEach((a) => (a.rotation.x = -0.8));
