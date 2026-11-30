import * as THREE from 'three';
import { R, rr } from '../core/rng.js';
import { stoneMat } from './textures.js';

const V3 = THREE.Vector3;

const FACES = [
  [1, 3, 7, 5],
  [0, 4, 6, 2],
  [2, 6, 7, 3],
  [0, 1, 5, 4],
  [4, 5, 7, 6],
  [0, 2, 3, 1],
];
export const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _c = new THREE.Color(),
  _v = new V3(),
  _s = new V3(1, 1, 1);
export class Batch {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.i = [];
  }
  box(x, y, z, sx, sy, sz, col = 0xc9bba8, o = {}) {
    _e.set(o.rx || 0, o.yaw || 0, o.rz || 0, 'YXZ');
    _m.compose(new V3(x, y, z), _q.setFromEuler(_e), _s);
    const j = o.jit || 0,
      C = [];
    for (let k = 0; k < 8; k++)
      C.push(
        new V3(
          (k & 1 ? 0.5 : -0.5) * sx + (R() - 0.5) * j,
          (k & 2 ? 0.5 : -0.5) * sy + (R() - 0.5) * j,
          (k & 4 ? 0.5 : -0.5) * sz + (R() - 0.5) * j,
        ).applyMatrix4(_m),
      );
    _c.set(col);
    const sh = rr(0.93, 1.05);
    const dim = [
        [sz, sy],
        [sz, sy],
        [sx, sz],
        [sx, sz],
        [sx, sy],
        [sx, sy],
      ],
      off = R();
    FACES.forEach((f, fi) => {
      const b = this.p.length / 3,
        [A, B, D, E] = f.map((k) => C[k]),
        N = new V3().subVectors(B, A).cross(new V3().subVectors(D, A)).normalize();
      f.forEach((k, q) => {
        const P = C[k];
        this.p.push(P.x, P.y, P.z);
        this.n.push(N.x, N.y, N.z);
        const ao = (k & 2 ? 1 : 0.84) * sh;
        this.c.push(_c.r * ao, _c.g * ao, _c.b * ao);
        const bits =
          fi < 2
            ? [(k >> 2) & 1, (k >> 1) & 1]
            : fi < 4
              ? [k & 1, (k >> 2) & 1]
              : [k & 1, (k >> 1) & 1];
        this.u.push((bits[0] * dim[fi][0]) / 3 + off, (bits[1] * dim[fi][1]) / 3 + off);
      });
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
  }
  geo(g, mat, col) {
    const b = this.p.length / 3,
      nm = new THREE.Matrix3().getNormalMatrix(mat),
      P = g.attributes.position,
      N = g.attributes.normal,
      U = g.attributes.uv;
    _c.set(col);
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(mat);
      this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
      this.n.push(_v.x, _v.y, _v.z);
      this.u.push(U.getX(k), U.getY(k));
      this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (const k of g.index.array) this.i.push(b + k);
    else for (let k = 0; k < P.count; k++) this.i.push(b + k);
  }
  rod(a, b, r = 0.025, col = 0x6b5548) {
    const d = new V3().subVectors(b, a),
      l = d.length();
    if (l < 0.01) return;
    _m.compose(
      a.clone().addScaledVector(d, 0.5),
      new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()),
      new V3(r, l, r),
    );
    this.geo(ROD, _m, col);
  }
  mesh(mat = stoneMat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
const ROD = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
export const chunks = new Map(),
  B = (x, z) => {
    const k = Math.floor(x / 60) + ',' + Math.floor(z / 60);
    if (!chunks.has(k)) chunks.set(k, new Batch());
    return chunks.get(k);
  };
