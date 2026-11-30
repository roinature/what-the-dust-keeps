import * as THREE from 'three';
import { R, rr } from '../core/rng.js';
import { scene, surface } from './renderer.js';
import { puff } from './textures.js';

const V3 = THREE.Vector3;

export const skyM = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    hz: { value: new THREE.Color() },
    tp: { value: new THREE.Color() },
    sd: { value: new V3() },
    t: { value: 0 },
  },
  vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec3 d;uniform vec3 hz,tp,sd;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hz,tp,smoothstep(0.,.65,y));vec2 q=v.xz/(y+.28);float a=n(q*vec2(1.2,3.)+t*.01)*.6+n(q*vec2(4.,9.)+t*.02)*.4;c*=1.+(a-.5)*.2*smoothstep(0.,.2,y);c*=1.-.04*smoothstep(.5,1.,sin((q.x*2.+q.y*5.)*9.+n(q*4.)*6.));c+=pow(max(dot(v,sd),0.),26.)*vec3(.35,.29,.2);gl_FragColor=vec4(c,1.);}`,
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), skyM);
sky.renderOrder = -1;
scene.add(sky);
export const smoke = [];
for (const [x, z] of [
  [245, -330],
  [330, -470],
  [30, -120],
  [-190, 60],
  [-300, 190],
  [-330, 400],
  [-60, 20],
])
  for (let k = 0; k < 16; k++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: puff,
        color: 0x6a5c52,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
        rotation: R() * 6,
      }),
    );
    s.userData = { x, z, o: k / 16, w: R() };
    surface.add(s);
    smoke.push(s);
  }
export const DN = 260,
  dustG = new THREE.BufferGeometry();
{
  const a = new Float32Array(DN * 3);
  for (let i = 0; i < DN * 3; i++) a[i] = rr(-14, 14);
  dustG.setAttribute('position', new THREE.BufferAttribute(a, 3));
}
const dust = new THREE.Points(
  dustG,
  new THREE.PointsMaterial({
    color: 0xfff6e6,
    map: puff,
    size: 0.11,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  }),
);
dust.frustumCulled = false;
scene.add(dust);
