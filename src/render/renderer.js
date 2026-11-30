import * as THREE from 'three';
import { $ } from '../core/dom.js';
import { rt, post } from './postfx.js';

export const renderer = new THREE.WebGLRenderer({
  canvas: $('c'),
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(58, 1, 0.15, 420);
scene.fog = new THREE.FogExp2(0xe6d8c6, 0.0085);
export const surface = new THREE.Group(),
  under = new THREE.Group();
scene.add(surface, under);
export const hemi = new THREE.HemisphereLight(0xfff3e2, 0x9c8570, 1.7),
  sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(matchMedia('(pointer:coarse)').matches ? 1024 : 2048);
Object.assign(sun.shadow.camera, {
  left: -48,
  right: 48,
  top: 48,
  bottom: -48,
  near: 1,
  far: 200,
});
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun, sun.target);
export const lantern = new THREE.PointLight(0xffd79a, 0, 17, 1.5),
  fireL = new THREE.PointLight(0xffa860, 0, 26, 1.5),
  bulbL = [0, 1].map(() => new THREE.PointLight(0xffdba0, 0, 15, 1.4));
scene.add(lantern, fireL, ...bulbL);

/** render-scale multiplier, lowered by the frame-time governor in main.js */
export let QS = 1;
export const setQS = (v) => (QS = v);
export function resize() {
  const w = innerWidth || 800,
    h = innerHeight || 600,
    p = Math.min(devicePixelRatio, 1.5) * QS;
  renderer.setPixelRatio(p);
  renderer.setSize(w, h, false);
  rt.setSize((w * p) | 0, (h * p) | 0);
  post.uniforms.px.value.set(1 / (w * p), 1 / (h * p)).multiplyScalar(Math.max(1, p * 0.85));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
