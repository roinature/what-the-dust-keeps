import * as THREE from 'three';
import { scene, surface } from '../render/renderer.js';
import { puff } from '../render/textures.js';
import { part } from './people.js';

const V3 = THREE.Vector3;

export const blastL = new THREE.PointLight(0xffd9a0, 0, 90, 1.3);
scene.add(blastL);
export const jet = new THREE.Group();
{
  const c = part(new THREE.ConeGeometry(0.9, 9, 6).rotateX(Math.PI / 2), 0x4a443d, jet),
    w = part(new THREE.BoxGeometry(7, 0.15, 2.2), 0x4a443d, jet, 0, 0, -1.2);
  part(new THREE.BoxGeometry(0.15, 1.6, 1.4), 0x4a443d, jet, 0, 0.8, -3.6);
  jet.visible = false;
  surface.add(jet);
}
export const BP = Array.from({ length: 30 }, () => {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: puff,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      rotation: Math.random() * 6,
    }),
  );
  s.visible = false;
  surface.add(s);
  return s;
});
export const DB = Array.from({ length: 26 }, () => {
  const m = part(new THREE.DodecahedronGeometry(0.3, 0), 0x8c7d6c, surface);
  m.visible = false;
  m.userData.v = new V3();
  return m;
});
export const craterM = new THREE.MeshBasicMaterial({
  map: puff,
  color: 0x2e2620,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -3,
});
