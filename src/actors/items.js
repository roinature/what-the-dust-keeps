import * as THREE from 'three';
import { part } from './people.js';

export const iG = {
  food: () => {
    const g = new THREE.Group();
    const b = part(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 16), 0xa87b52, g, 0, 0.13, 0);
    const l = part(new THREE.CylinderGeometry(0.135, 0.135, 0.04, 16), 0x8a6b4f, g, 0, 0.26, 0);
    const t = part(new THREE.BoxGeometry(0.055, 0.012, 0.055), 0x7a5a3f, g, 0, 0.27, 0.075);
    return g;
  },
  bread: () => {
    const g = new THREE.Group();
    const b = part(new THREE.SphereGeometry(0.18, 12, 8), 0xc99a63, g);
    b.scale.set(1.3, 0.55, 1);
    const t = part(new THREE.SphereGeometry(0.17, 12, 8), 0x8a6b4f, g, 0, 0.07, 0);
    t.scale.set(1.28, 0.52, 0.98);
    return g;
  },
  water: () => {
    const g = new THREE.Group();
    const b = part(new THREE.CylinderGeometry(0.08, 0.1, 0.36, 12), 0x6f9dc0, g, 0, 0.18, 0);
    const c = part(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 12), 0x3a3a3a, g, 0, 0.36, 0);
    return g;
  },
  med: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.3, 0.18, 0.22), 0xf2ece2, g);
    const s = part(new THREE.BoxGeometry(0.06, 0.12, 0.06), 0xe64a4a, g, 0.1, 0.06, 0.05);
    return g;
  },
  bat: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.16, 0.2, 0.1), 0x5d544b, g);
    const s = part(new THREE.BoxGeometry(0.04, 0.1, 0.04), 0x3a3a3a, g, 0.05, 0.06, 0);
    return g;
  },
  keep: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.3, 0.08, 0.22), 0x4c86b6, g);
    const s = part(new THREE.BoxGeometry(0.06, 0.02, 0.16), 0x2f78c0, g);
    return g;
  },
  pistol: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.3, 0.13, 0.07), 0x3f3830, g);
    const h = part(new THREE.BoxGeometry(0.1, 0.15, 0.06), 0x2a2520, g, 0.12, -0.03, 0.03);
    return g;
  },
  rifle: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.95, 0.12, 0.08), 0x3f3830, g);
    const s = part(new THREE.BoxGeometry(0.16, 0.18, 0.07), 0x2a2520, g, 0.4, 0, 0.03);
    return g;
  },
  grenade: () => {
    const g = new THREE.Group();
    const b = part(new THREE.SphereGeometry(0.11, 10, 8), 0x55573f, g);
    b.scale.set(1, 1.25, 1);
    const p = part(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8), 0x3a3a3a, g, 0, 0.17, 0);
    return g;
  },
  apple: () => {
    const g = new THREE.Group();
    const b = part(new THREE.SphereGeometry(0.15, 10, 8), 0xb03a2e, g);
    b.scale.set(1, 0.9, 1);
    const s = part(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), 0x4a6741, g, 0, 0.21, 0);
    s.rotation.x = 0.35;
    const l = part(new THREE.IcosahedronGeometry(0.06, 0), 0x5a8a4a, g, 0.035, 0.24, 0.04);
    return g;
  },
  dates: () => {
    const g = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05,
        r = 0.075;
      part(
        new THREE.SphereGeometry(0.052, 7, 5),
        0x5d3a1a,
        g,
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.02,
      );
    }
    return g;
  },
  cheese: () => {
    const g = new THREE.Group();
    part(new THREE.CylinderGeometry(0.16, 0.16, 0.11, 8), 0xe7c86a, g);
    part(new THREE.SphereGeometry(0.042, 6, 5), 0xd4b483, g, 0.055, 0.02, 0.055);
    part(new THREE.SphereGeometry(0.035, 6, 5), 0xd4b483, g, -0.04, -0.01, 0.04);
    return g;
  },
  chocolate: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.22, 0.035, 0.14), 0x4b2e1e, g, 0, 0.02, 0);
    part(new THREE.BoxGeometry(0.24, 0.045, 0.16), 0xf3e5d8, g, 0, 0.04, 0.008);
    return g;
  },
  knife: () => {
    const g = new THREE.Group();
    part(new THREE.BoxGeometry(0.025, 0.22, 0.05), 0x9aa5b1, g, 0, 0.11, 0);
    part(new THREE.BoxGeometry(0.09, 0.14, 0.07), 0x3e2f23, g);
    return g;
  },
  crowbar: () => {
    const g = new THREE.Group();
    const b = part(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), 0x8a7a5c, g, 0, 0.275, 0);
    b.rotation.x = Math.PI / 2;
    part(new THREE.BoxGeometry(0.1, 0.04, 0.12), 0x7a6a4c, g, -0.22, 0.275, 0.06);
    return g;
  },
};
export const ringG = new THREE.RingGeometry(0.3, 0.34, 22).rotateX(-Math.PI / 2),
  ringM = new THREE.MeshBasicMaterial({
    color: 0x4c86b6,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
