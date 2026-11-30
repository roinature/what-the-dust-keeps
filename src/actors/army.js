import * as THREE from 'three';
import { Batch, _e, _m, _q } from '../render/batch.js';
import { surface } from '../render/renderer.js';
import { isCamp } from '../world/ruins.js';
import { ROAD } from '../world/terrain.js';
import { part, person } from './people.js';

const V3 = THREE.Vector3;

export const soldiers = [];
export function node() {
  for (;;) {
    const i = (Math.random() * ROAD.length) | 0;
    if (!isCamp(ROAD[i].p.x, ROAD[i].p.z, 40)) return i;
  }
}
for (let i = 0; i < 30; i++) {
  const g = person({ top: 0x7f7868, pants: 0x6e6859, helmet: 1, rifle: 1, s: 1.18 });
  surface.add(g);
  soldiers.push({
    g,
    p: g.position,
    yaw: 0,
    st: 'patrol',
    tgt: null,
    from: null,
    det: 0,
    t: 0,
    stuck: 0,
    see: false,
    mate: i % 2 ? i - 1 : -1,
    tick: Math.random(),
  });
}
export const apc = new THREE.Group();
{
  const b = new Batch();
  b.box(0, 1.25, 0, 2.6, 1, 5.6, 0x827a69, { jit: 0.1 });
  b.box(0, 2, -0.4, 2.1, 0.6, 3.6, 0x8d8573, { jit: 0.12 });
  b.box(0, 2.55, -0.3, 1.1, 0.45, 1.3, 0x787060, { jit: 0.06 });
  b.rod(new V3(0, 2.55, 0.3), new V3(0, 2.7, 2.5), 0.07, 0x4c463c);
  for (const s of [-1.2, 1.2])
    for (const z of [-2, -0.7, 0.7, 2]) {
      _m.compose(new V3(s, 0.55, z), _q.setFromEuler(_e.set(0, 0, Math.PI / 2)), new V3(1, 1, 1));
      b.geo(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), _m, 0x453d35);
    }
  apc.add(b.mesh());
  surface.add(apc);
}
export const A = { p: apc.position, tgt: null, from: null, yaw: 0, det: 0, tick: 0 };
export const drone = new THREE.Group();
{
  part(new THREE.BoxGeometry(0.7, 0.2, 0.7), 0x4c443c, drone);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      part(
        new THREE.BoxGeometry(0.1, 0.06, 0.9),
        0x4c443c,
        drone,
        a * 0.35,
        0,
        b * 0.35,
      ).rotation.y = a * b * 0.785;
      part(
        new THREE.CylinderGeometry(0.38, 0.38, 0.02, 12),
        0x8c8176,
        drone,
        a * 0.62,
        0.1,
        b * 0.62,
      );
    }
}
export const beam = new THREE.Mesh(
  new THREE.ConeGeometry(5.5, 22, 24, 1, true).translate(0, -11, 0),
  new THREE.MeshBasicMaterial({
    color: 0xfff3cf,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  }),
);
drone.add(beam);
export const pool = new THREE.Mesh(
  new THREE.CircleGeometry(5.4, 28).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0xfff6da,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  }),
);
surface.add(drone, pool);
export const D = { p: drone.position, tgt: new V3(), det: 0 };
