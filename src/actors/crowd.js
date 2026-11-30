import * as THREE from 'three';
import { pick, rr } from '../core/rng.js';
import { surface } from '../render/renderer.js';
import { ringG, ringM } from './items.js';
import { part, person } from './people.js';

const V3 = THREE.Vector3;

export const crowd = [];
for (let i = 0; i < 14; i++) {
  const ad = i >= 11,
    p = person(
      ad
        ? {
            top: pick([0x857668, 0x6f635a, 0x9c8b78]),
            pants: 0x55493f,
            robe: i === 11,
            hijab: i === 11 ? 0xcdbfae : 0,
          }
        : {
            child: 1,
            s: rr(0.62, 0.92),
            top: pick([0xc2a27e, 0xa58f80, 0xb7a6a0, 0xd3bb8c, 0x9aa08f]),
            pants: 0x6e6054,
          },
    );
  p.visible = false;
  surface.add(p);
  crowd.push({
    g: p,
    p: p.position,
    yaw: 0,
    sp: 0,
    kid: !ad,
    top: rr(3.5, 5.1),
    st: 'idle',
    tgt: new V3(),
  });
}
export const parcels = Array.from({ length: 8 }, () => {
  const g = new THREE.Group();
  part(new THREE.BoxGeometry(0.55, 0.4, 0.45), 0xc9a878, g, 0, 0.22, 0);
  part(new THREE.BoxGeometry(0.57, 0.08, 0.47), 0x4c86b6, g, 0, 0.25, 0);
  const q = new THREE.Mesh(ringG, ringM);
  q.scale.setScalar(1.8);
  q.position.y = 0.07;
  g.add(q);
  g.visible = false;
  surface.add(g);
  return { g, p: g.position, on: false };
});
export const slotRing = new THREE.Mesh(
  ringG,
  new THREE.MeshBasicMaterial({ color: 0x2f78c0, side: THREE.DoubleSide, depthWrite: false }),
);
slotRing.scale.setScalar(1.9);
slotRing.visible = false;
surface.add(slotRing);
