import * as THREE from 'three';
const $ = (id) => document.getElementById(id),
  V3 = THREE.Vector3,
  clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
function rngOf(s) {
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rngOf(4107),
  rr = (a, b) => a + R() * (b - a),
  pick = (a) => a[(R() * a.length) | 0],
  chance = (p) => R() < p;
const hash = (x, y) => {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = ss(0, 1, x - i),
    v = ss(0, 1, y - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const fbm = (x, y) =>
  noise(x, y) * 0.6 + noise(x * 2.1 + 9, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 5) * 0.12;

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({
  canvas: $('c'),
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(58, 1, 0.15, 420);
scene.fog = new THREE.FogExp2(0xe6d8c6, 0.0085);
const surface = new THREE.Group(),
  under = new THREE.Group();
scene.add(surface, under);
const hemi = new THREE.HemisphereLight(0xfff3e2, 0x9c8570, 1.7),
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
const lantern = new THREE.PointLight(0xffd79a, 0, 17, 1.5),
  fireL = new THREE.PointLight(0xffa860, 0, 26, 1.5),
  bulbL = [0, 1].map(() => new THREE.PointLight(0xffdba0, 0, 15, 1.4));
scene.add(lantern, fireL, ...bulbL);

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
rt.depthTexture = new THREE.DepthTexture(4, 4);
rt.depthTexture.type = THREE.UnsignedIntType;
const post = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    tC: { value: rt.texture },
    tD: { value: rt.depthTexture },
    px: { value: new THREE.Vector2() },
    t: { value: 0 },
    night: { value: 0 },
    und: { value: 0 },
    fear: { value: 0 },
    nf: { value: new THREE.Vector2(0.15, 420) },
  },
  vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: `varying vec2 v;uniform sampler2D tC,tD;uniform vec2 px,nf;uniform float t,night,und,fear;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float w(vec2 u){float d=texture2D(tD,u).x;return (nf.y-d*(nf.y-nf.x))/(nf.x*nf.y);} // 1/z is linear across a plane
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 tone(vec2 u){vec3 c=texture2D(tC,u).rgb;return pow(clamp(c,0.,1.),vec3(1./2.2));}
void main(){vec2 fc=v/px;float bt=floor(t*5.);
 vec2 wob=(vec2(n(fc*.055+bt),n(fc*.055+40.-bt))-.5)*px*1.5;vec2 u=v+wob;
 float k=1.15;vec2 dx=vec2(px.x*k,0.),dy=vec2(0.,px.y*k);
 float c0=w(u),a=w(u+dx),b=w(u-dx),c=w(u+dy),d=w(u-dy);float m=max(c0,max(max(a,b),max(c,d)));
 float e=max(abs(a+b-2.*c0),abs(c+d-2.*c0))/max(m,.002);
 float z=1./max(m,.0025);e=smoothstep(.012,.09,e)*exp(-z*.011);
 vec3 col=tone(v);float lu=lum(col);
 float ce=abs(lum(tone(u+dx))-lum(tone(u-dx)))+abs(lum(tone(u+dy))-lum(tone(u-dy)));
 e=max(e,smoothstep(.13,.5,ce)*.5*exp(-z*.02));
 e*=.6+.5*n(fc*.18);
 // sepia, only blue keeps its colour
 float keep=smoothstep(.015,.16,col.b-col.r*.94);
 vec3 sep=mix(vec3(.20,.155,.125),vec3(.955,.895,.815),smoothstep(0.,1.02,lu));
 sep=mix(sep,col,.2);col=mix(sep,col*vec3(.95,1.,1.06),keep*.92);
 col=mix(col,col*vec3(.66,.72,.86),night*.75);
 // pencil hatching in the shade
 float hs=sin((fc.x+fc.y*.8+n(fc*.03)*12.)*.85)*.5+.5,h2=sin((fc.x*.9-fc.y+n(fc*.025)*12.)*.8)*.5+.5;
 float sh=1.-smoothstep(.24,.62,lu);col*=1.-.17*sh*smoothstep(.4,.9,hs*(.55+n(fc*.2)*.7));
 col*=1.-.14*(1.-smoothstep(.12,.4,lu))*smoothstep(.45,.9,h2);
 col=mix(col,mix(vec3(.21,.165,.14),vec3(.03),und*.6+night*.3),e*.8);
 float g=n(fc*.55)*.5+h(fc)*.5+n(fc*vec2(.02,.4))*.35;col*=.94+.09*g;
 col+=(n(v*vec2(5.,3.))-.5)*.035;
 float vg=length((v-.5)*vec2(1.05,1.));col=mix(col,mix(vec3(.93,.87,.79),vec3(.03,.025,.025),max(max(night,und),step(.01,fear))),smoothstep(.42,.86,vg)*(.55+fear*.4));
 gl_FragColor=vec4(col,1.);}`,
});
const postScene = new THREE.Scene(),
  postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
pq.frustumCulled = false;
postScene.add(pq);
let QS = 1;
function resize() {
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

/* ---------- textures / batching ---------- */
function tex(fn, s = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = s;
  fn(c.getContext('2d'), s);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const concrete = tex((g, s) => {
  g.fillStyle = '#e9e6e1';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 50; i++) {
    const x = R() * s,
      y = R() * s,
      r = rr(12, 46),
      q = g.createRadialGradient(x, y, 0, x, y, r),
      d = chance(0.6);
    q.addColorStop(0, d ? 'rgba(120,100,85,.16)' : 'rgba(255,255,255,.3)');
    q.addColorStop(1, 'rgba(160,140,120,0)');
    g.fillStyle = q;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 520; i++) {
    g.strokeStyle = `rgba(70,55,45,${rr(0.03, 0.15)})`;
    g.lineWidth = rr(0.5, 1.3);
    const x = R() * s,
      y = R() * s,
      l = rr(5, 24);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l * 0.7, y - l);
    g.stroke();
  }
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = 'rgba(60,45,38,.4)';
    g.lineWidth = 1;
    g.beginPath();
    let x = R() * s,
      y = R() * s;
    g.moveTo(x, y);
    for (let k = 0; k < 7; k++) g.lineTo((x += rr(-14, 14)), (y += rr(3, 14)));
    g.stroke();
  }
});
const dirt = tex((g, s) => {
  g.fillStyle = '#ece8e2';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    g.strokeStyle = `rgba(80,62,48,${rr(0.04, 0.2)})`;
    g.lineWidth = rr(0.5, 1.5);
    const x = R() * s,
      y = R() * s,
      l = rr(2, 15);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + l / 2, y - rr(0, 3), x + l, y + rr(-2, 2));
    g.stroke();
  }
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = 'rgba(70,55,45,.35)';
    g.beginPath();
    g.ellipse(R() * s, R() * s, rr(1, 4), rr(1, 2.5), 0, 0, 6.3);
    g.stroke();
  }
});
const puff = tex((g, s) => {
  for (let i = 0; i < 36; i++) {
    const a = R() * 6.3,
      d = R() * s * 0.24,
      x = s / 2 + Math.cos(a) * d,
      y = s / 2 + Math.sin(a) * d,
      r = rr(s * 0.08, s * 0.22),
      q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, 'rgba(255,255,255,.2)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, s, s);
  }
}, 128);
const stoneMat = new THREE.MeshLambertMaterial({ map: concrete, vertexColors: true }),
  groundMat = new THREE.MeshLambertMaterial({ map: dirt, vertexColors: true }),
  caveMat = new THREE.MeshLambertMaterial({
    map: dirt,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
const FACES = [
  [1, 3, 7, 5],
  [0, 4, 6, 2],
  [2, 6, 7, 3],
  [0, 1, 5, 4],
  [4, 5, 7, 6],
  [0, 2, 3, 1],
];
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _c = new THREE.Color(),
  _v = new V3(),
  _s = new V3(1, 1, 1);
class Batch {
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
const chunks = new Map(),
  B = (x, z) => {
    const k = Math.floor(x / 60) + ',' + Math.floor(z / 60);
    if (!chunks.has(k)) chunks.set(k, new Batch());
    return chunks.get(k);
  };

/* ---------- colliders ---------- */
const grid = new Map(),
  GC = 6,
  gk = (i, j) => (i + 500) * 1000 + j + 500;
function collide(x, y, z, sx, sy, sz, yaw = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    hx = sx / 2,
    hz = sz / 2,
    o = { x, z, hx, hz, c, s, y0: y - sy / 2, y1: y + sy / 2 };
  const ex = Math.abs(c) * hx + Math.abs(s) * hz + 0.6,
    ez = Math.abs(s) * hx + Math.abs(c) * hz + 0.6;
  for (let i = Math.floor((x - ex) / GC); i <= Math.floor((x + ex) / GC); i++)
    for (let j = Math.floor((z - ez) / GC); j <= Math.floor((z + ez) / GC); j++) {
      const k = gk(i, j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
}
const NONE = [],
  near = (x, z) => grid.get(gk(Math.floor(x / GC), Math.floor(z / GC))) || NONE;
const lx = (o, x, z) => (x - o.x) * o.c - (z - o.z) * o.s,
  lz = (o, x, z) => (x - o.x) * o.s + (z - o.z) * o.c;
function solid(x, y, z) {
  for (const o of near(x, z))
    if (y > o.y0 && y < o.y1 && Math.abs(lx(o, x, z)) < o.hx && Math.abs(lz(o, x, z)) < o.hz)
      return true;
  return false;
}
function roofed(p) {
  for (const o of near(p.x, p.z))
    if (
      o.y0 > p.y + 1 &&
      Math.abs(lx(o, p.x, p.z)) < o.hx + 0.1 &&
      Math.abs(lz(o, p.x, p.z)) < o.hz + 0.1
    )
      return true;
  return false;
}
function pushOut(p, r, step, h) {
  let hit = false;
  for (let it = 0; it < 2; it++)
    for (const o of near(p.x, p.z)) {
      if (o.y1 <= p.y + step || o.y0 >= p.y + h) continue;
      const a = lx(o, p.x, p.z),
        b = lz(o, p.x, p.z),
        ca = clamp(a, -o.hx, o.hx),
        cb = clamp(b, -o.hz, o.hz);
      let dx = a - ca,
        dz = b - cb;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      hit = true;
      let nx = a,
        nz = b;
      if (d > 1e-5) {
        nx = ca + (dx / d) * r;
        nz = cb + (dz / d) * r;
      } else {
        const px = o.hx - Math.abs(a),
          pz = o.hz - Math.abs(b);
        if (px < pz) nx = (a < 0 ? -1 : 1) * (o.hx + r);
        else nz = (b < 0 ? -1 : 1) * (o.hz + r);
      }
      p.x = o.x + nx * o.c + nz * o.s;
      p.z = o.z - nx * o.s + nz * o.c;
    }
  return hit;
}
function floorAt(p, step) {
  let y = H(p.x, p.z);
  for (const o of near(p.x, p.z))
    if (
      o.y1 <= p.y + step &&
      o.y1 > y &&
      Math.abs(lx(o, p.x, p.z)) < o.hx + 0.12 &&
      Math.abs(lz(o, p.x, p.z)) < o.hz + 0.12
    )
      y = o.y1;
  return y;
}
function sight(a, b) {
  const d = a.distanceTo(b),
    n = Math.ceil(d / 0.45);
  for (let k = 1; k < n; k++) {
    const t = k / n,
      x = lerp(a.x, b.x, t),
      y = lerp(a.y, b.y, t),
      z = lerp(a.z, b.z, t);
    if (solid(x, y, z) || H(x, z) > y) return false;
  }
  return true;
}

/* ---------- terrain ---------- */
/* real geography: 1 game metre = 32 real metres, north is -z. (c) OpenStreetMap contributors (ODbL); geoBoundaries (CC BY 4.0) */
const GEO = {
  coast: [
    [-509.1, 298.7],
    [-476.2, 268.8],
    [-337.8, 131.5],
    [-308.3, 94.1],
    [-269.0, 54.1],
    [-242.2, 32.7],
    [-176.0, -32.9],
    [-138.9, -73.6],
    [83.1, -338.7],
    [117.9, -388.1],
    [118.8, -391.1],
    [115.6, -395.5],
    [118.3, -397.0],
    [123.9, -394.6],
    [130.9, -400.5],
    [179.9, -462.5],
    [228.5, -530.7],
    [300.9, -641.3],
  ],
  outline: [
    [368.5, -314.1],
    [401.9, -320.9],
    [420.7, -334.9],
    [465.8, -354.7],
    [477.6, -368.7],
    [486.5, -371.2],
    [490.4, -375.7],
    [490.4, -388.0],
    [502.1, -399.0],
    [503.7, -407.5],
    [522.6, -425.4],
    [528.5, -453.3],
    [462.9, -511.2],
    [307.7, -638.0],
    [300.9, -641.3],
    [228.5, -530.7],
    [179.9, -462.5],
    [130.9, -400.5],
    [123.9, -394.6],
    [118.3, -397.0],
    [115.6, -395.5],
    [118.8, -391.1],
    [117.9, -388.1],
    [83.1, -338.7],
    [-138.9, -73.6],
    [-176.0, -32.9],
    [-242.2, 32.7],
    [-269.0, 54.1],
    [-308.3, 94.1],
    [-337.8, 131.5],
    [-476.2, 268.8],
    [-509.1, 298.7],
    [-459.2, 392.3],
    [-445.4, 395.9],
    [-368.5, 643.7],
    [-324.8, 627.0],
    [-287.0, 584.6],
    [-208.9, 544.8],
    [-168.9, 507.9],
    [-158.0, 493.6],
    [-139.2, 456.4],
    [-68.9, 416.2],
    [-62.3, 404.7],
    [-47.4, 361.0],
    [-65.4, 231.1],
    [-72.0, 163.6],
    [-66.0, 141.1],
    [-57.9, 142.3],
    [-52.5, 138.9],
    [-53.1, 130.9],
    [-46.9, 123.8],
    [-45.8, 108.8],
    [-29.6, 84.8],
    [-25.3, 76.0],
    [-27.1, 71.5],
    [9.5, 35.1],
    [17.0, 19.0],
    [25.6, 13.3],
    [36.4, -3.2],
    [45.3, -8.5],
    [50.7, -8.2],
    [57.7, -17.6],
    [65.5, -19.6],
    [70.8, -24.6],
    [71.6, -28.9],
    [97.2, -48.8],
    [101.8, -55.4],
    [109.5, -58.0],
    [125.8, -76.9],
    [140.8, -103.6],
    [153.7, -112.2],
    [167.8, -116.8],
    [189.3, -144.0],
    [224.0, -177.0],
    [233.4, -192.7],
    [248.1, -208.9],
    [253.3, -213.7],
    [262.6, -215.4],
    [277.4, -238.1],
    [287.0, -243.6],
    [308.2, -265.1],
    [360.4, -310.2],
  ],
  nodes: [
    [460.0, -495.5],
    [451.5, -489.0],
    [443.0, -482.0],
    [434.5, -475.5],
    [426.0, -468.5],
    [417.5, -462.0],
    [409.0, -455.0],
    [400.5, -448.5],
    [392.0, -441.5],
    [384.0, -435.0],
    [375.5, -428.0],
    [367.0, -421.0],
    [359.0, -414.0],
    [350.5, -407.0],
    [342.5, -400.0],
    [334.0, -393.0],
    [325.5, -386.0],
    [318.5, -380.0],
    [311.5, -374.5],
    [304.5, -366.5],
    [297.5, -358.5],
    [290.5, -351.0],
    [283.5, -343.0],
    [276.5, -335.5],
    [269.5, -327.5],
    [262.5, -319.5],
    [255.5, -312.0],
    [246.5, -303.0],
    [239.0, -295.0],
    [231.5, -287.5],
    [224.0, -279.5],
    [216.5, -272.0],
    [209.0, -264.0],
    [206.0, -261.0],
    [198.5, -253.5],
    [191.0, -246.0],
    [183.5, -238.0],
    [176.0, -230.5],
    [171.5, -225.5],
    [163.5, -217.0],
    [155.0, -208.5],
    [146.5, -201.0],
    [137.5, -193.0],
    [129.5, -186.0],
    [121.0, -179.0],
    [113.0, -172.0],
    [105.0, -164.5],
    [97.0, -157.5],
    [89.0, -150.5],
    [80.5, -143.5],
    [72.0, -137.0],
    [63.5, -130.5],
    [55.0, -124.0],
    [46.5, -117.0],
    [38.0, -110.5],
    [29.5, -104.0],
    [22.0, -95.5],
    [14.5, -87.5],
    [7.0, -79.0],
    [-0.5, -70.5],
    [-8.0, -62.5],
    [-15.5, -54.0],
    [-23.0, -45.5],
    [-30.0, -37.0],
    [-37.0, -28.0],
    [-44.5, -19.5],
    [-51.5, -10.5],
    [-58.5, -2.0],
    [-65.5, 7.0],
    [-69.0, 12.5],
    [-75.0, 21.0],
    [-81.0, 29.5],
    [-87.0, 38.0],
    [-93.0, 46.5],
    [-99.0, 55.0],
    [-105.5, 63.5],
    [-111.5, 72.5],
    [-117.5, 81.0],
    [-123.5, 89.5],
    [-129.5, 98.0],
    [-135.5, 107.0],
    [-142.0, 116.5],
    [-148.0, 126.0],
    [-154.5, 135.5],
    [-160.5, 144.5],
    [-166.5, 154.0],
    [-173.0, 163.5],
    [-179.0, 173.0],
    [-185.5, 182.5],
    [-191.0, 191.0],
    [-196.5, 199.5],
    [-202.5, 208.0],
    [-208.0, 216.5],
    [-214.0, 225.5],
    [-219.0, 234.0],
    [-224.5, 243.0],
    [-229.5, 252.0],
    [-235.0, 261.0],
    [-240.5, 270.5],
    [-246.0, 279.5],
    [-252.0, 289.0],
    [-257.5, 298.5],
    [-263.0, 307.5],
    [-268.5, 317.0],
    [-274.0, 326.5],
    [-279.5, 335.5],
    [-285.5, 344.5],
    [-292.0, 353.5],
    [-298.5, 362.5],
    [-305.0, 371.0],
    [-311.0, 380.0],
    [-317.5, 389.0],
    [-324.0, 397.5],
    [-330.5, 406.5],
    [-336.5, 415.5],
    [-343.0, 424.0],
    [-349.5, 433.0],
    [-356.0, 441.5],
    [-362.0, 450.5],
    [-482.5, 292.0],
    [-475.0, 284.5],
    [-467.0, 277.0],
    [-459.5, 269.0],
    [-451.5, 261.5],
    [-443.5, 254.0],
    [-436.0, 246.5],
    [-428.0, 238.5],
    [-420.5, 231.0],
    [-412.5, 223.5],
    [-405.0, 216.0],
    [-397.0, 208.0],
    [-389.5, 200.5],
    [-381.5, 193.0],
    [-374.0, 185.5],
    [-366.0, 177.5],
    [-358.5, 170.0],
    [-357.0, 168.5],
    [-349.5, 161.0],
    [-341.5, 153.5],
    [-334.0, 146.0],
    [-327.5, 137.5],
    [-320.5, 129.0],
    [-313.5, 121.0],
    [-307.0, 113.0],
    [-300.0, 105.0],
    [-293.5, 97.5],
    [-286.0, 90.0],
    [-278.0, 82.0],
    [-270.5, 74.0],
    [-262.5, 66.0],
    [-253.5, 58.5],
    [-245.0, 51.5],
    [-236.5, 44.0],
    [-228.0, 37.0],
    [-220.0, 29.0],
    [-212.0, 21.0],
    [-204.0, 13.0],
    [-196.0, 5.0],
    [-188.0, -3.0],
    [-180.0, -10.5],
    [-172.0, -18.5],
    [-164.0, -27.0],
    [-156.5, -35.0],
    [-149.0, -43.5],
    [-148.0, -44.5],
    [-140.5, -52.5],
    [-133.0, -61.0],
    [-126.0, -69.0],
    [-119.0, -77.0],
    [-112.0, -85.5],
    [-105.0, -94.0],
    [-98.0, -102.0],
    [-91.0, -110.5],
    [-84.0, -118.5],
    [-77.0, -127.0],
    [-70.0, -135.5],
    [-63.0, -143.5],
    [-56.0, -152.0],
    [-49.0, -160.5],
    [-42.5, -168.5],
    [-35.5, -177.0],
    [-28.0, -185.5],
    [-21.0, -194.0],
    [-13.5, -203.0],
    [-6.5, -211.5],
    [0.5, -220.0],
    [8.0, -228.5],
    [15.0, -237.0],
    [22.0, -245.5],
    [29.5, -254.5],
    [36.5, -263.0],
    [44.0, -271.5],
    [51.0, -280.0],
    [59.0, -289.5],
    [67.0, -299.0],
    [75.0, -308.5],
    [82.0, -317.5],
    [89.5, -326.0],
    [96.0, -335.0],
    [102.5, -344.5],
    [109.5, -354.0],
    [116.0, -363.0],
    [122.5, -372.5],
    [129.0, -382.0],
    [137.0, -390.0],
    [145.5, -397.5],
    [152.5, -407.0],
    [160.0, -416.5],
    [167.5, -426.0],
    [175.5, -436.0],
    [183.0, -445.5],
    [190.0, -454.5],
    [196.5, -463.5],
    [203.0, -472.5],
    [209.5, -482.0],
    [216.5, -491.0],
    [223.0, -500.5],
    [229.5, -509.5],
    [236.0, -519.0],
    [242.5, -528.0],
    [248.5, -537.5],
    [254.5, -547.0],
    [261.0, -556.5],
    [267.0, -566.0],
    [273.5, -575.5],
    [279.5, -585.0],
    [286.0, -594.5],
    [292.0, -604.0],
    [-370.0, 443.0],
    [-378.0, 435.0],
    [-386.0, 427.5],
    [-391.5, 418.0],
    [-396.5, 408.0],
    [-401.5, 398.5],
    [-406.5, 388.5],
    [-411.5, 378.5],
    [-416.5, 368.5],
    [-421.5, 359.0],
    [-426.5, 349.0],
    [-431.5, 339.0],
    [-436.5, 329.0],
    [-225.0, 224.5],
    [-236.0, 223.5],
    [-247.5, 222.5],
    [-258.5, 221.5],
    [-268.0, 216.0],
    [-278.0, 210.5],
    [-287.5, 205.0],
    [-297.0, 199.0],
    [-307.0, 193.5],
    [-316.5, 188.0],
    [-326.5, 183.0],
    [-337.0, 178.0],
    [-347.0, 173.5],
    [-74.0, 1.0],
    [-83.0, -4.5],
    [-92.0, -10.5],
    [-101.0, -16.0],
    [-110.0, -22.0],
    [-118.5, -27.5],
    [-128.0, -33.0],
    [-138.0, -39.0],
    [23.5, -113.0],
    [17.5, -122.0],
    [11.5, -131.5],
    [4.5, -139.5],
    [-3.5, -147.0],
    [-11.0, -155.0],
    [-19.0, -162.5],
    [-27.0, -170.0],
    [-206.0, 233.0],
    [-198.0, 241.0],
    [-190.0, 249.0],
    [-182.0, 257.0],
    [-174.0, 264.5],
    [-166.0, 272.5],
    [-158.5, 280.5],
    [-150.5, 288.5],
    [-142.5, 296.0],
    [-134.5, 304.0],
    [-127.0, 312.5],
    [-119.5, 320.5],
    [-111.5, 329.0],
    [-104.0, 337.0],
    [-96.5, 345.5],
    [-89.0, 353.5],
    [247.5, -318.5],
    [239.0, -325.5],
    [231.0, -332.0],
    [223.0, -339.0],
    [215.0, -346.0],
    [207.0, -352.5],
    [199.0, -359.0],
    [190.0, -365.0],
    [181.0, -371.5],
    [172.0, -378.0],
    [163.0, -384.0],
    [154.0, -391.0],
    [313.5, -385.5],
    [315.0, -396.5],
    [316.5, -408.0],
    [318.0, -419.0],
    [319.5, -430.5],
    [321.5, -441.5],
    [323.0, -452.5],
    [324.5, -465.5],
    [326.5, -478.5],
    [186.0, -149.0],
    [177.5, -156.0],
    [169.0, -163.0],
    [159.5, -169.0],
    [152.0, -176.5],
    [144.5, -185.0],
    [100.0, -232.5],
    [92.0, -241.0],
    [84.5, -249.0],
    [76.5, -257.5],
    [68.5, -265.5],
    [60.0, -273.0],
    [-138.5, 91.5],
    [-148.0, 85.0],
    [-156.5, 77.5],
    [-165.0, 69.5],
    [-175.0, 65.5],
    [-186.5, 66.0],
    [-198.0, 67.5],
    [-209.0, 69.0],
    [-220.5, 70.5],
    [-230.5, 69.0],
    [-238.0, 60.0],
    [332.5, -378.0],
    [339.5, -370.0],
    [337.5, -361.0],
    [331.0, -352.5],
    [325.0, -344.0],
    [317.0, -337.0],
    [308.5, -330.5],
    [301.0, -323.0],
    [295.5, -314.0],
    [290.0, -305.0],
    [283.5, -296.5],
    [276.5, -288.5],
    [269.0, -281.0],
    [261.5, -288.5],
    [254.0, -295.5],
    [-133.5, -23.5],
    [-139.5, -14.0],
    [-146.5, -5.5],
    [-154.5, 2.5],
    [-162.0, 10.5],
    [-154.0, 2.5],
    [-146.0, -5.0],
    [-139.0, -13.5],
    [-234.0, 190.5],
    [-242.5, 184.0],
    [-250.5, 177.0],
    [-258.5, 170.5],
    [-266.5, 163.5],
    [-275.0, 157.0],
    [-282.0, 149.5],
    [-289.5, 141.5],
    [-297.0, 134.5],
    [-305.5, 127.5],
    [-244.0, 255.5],
    [-253.0, 250.0],
    [-262.0, 252.0],
    [-270.5, 258.0],
    [-279.0, 264.0],
    [-279.0, 264.5],
    [-270.0, 259.0],
    [-261.5, 253.0],
    [-278.0, 98.0],
    [-269.5, 106.0],
    [-261.5, 114.0],
    [-252.5, 120.5],
    [-245.0, 129.0],
    [-237.5, 138.0],
    [-229.5, 146.0],
    [-221.0, 154.0],
    [-213.0, 162.0],
    [-204.5, 169.5],
    [-195.0, 176.0],
    [83.0, -301.5],
    [91.0, -294.5],
    [99.0, -287.5],
    [107.0, -280.5],
    [114.5, -273.0],
    [122.0, -265.0],
    [131.0, -259.5],
    [140.5, -254.5],
    [148.5, -248.0],
    [156.0, -240.5],
    [164.0, -233.0],
    [198.5, -268.5],
    [191.0, -276.0],
    [183.5, -283.0],
    [175.5, -289.5],
    [167.0, -296.0],
    [159.0, -302.5],
    [150.5, -308.5],
    [141.0, -312.5],
    [131.0, -315.0],
    [-0.5, 32.0],
    [-11.0, 31.0],
    [-21.5, 30.0],
    [-32.0, 29.0],
    [-42.5, 28.0],
    [-52.0, 24.5],
    [-60.5, 18.5],
    [313.0, -454.0],
    [302.5, -455.5],
    [296.5, -450.0],
    [291.5, -441.5],
    [286.5, -433.5],
    [282.5, -447.0],
    [273.0, -452.5],
    [265.5, -460.0],
    [259.0, -468.5],
    [254.5, -477.5],
    [257.5, -487.5],
    [263.5, -496.5],
    [216.0, -257.0],
    [223.5, -249.5],
    [231.0, -242.5],
    [238.5, -250.5],
    [248.0, -255.5],
    [255.5, -263.5],
    [262.0, -272.5],
    [184.0, -223.0],
    [192.0, -215.0],
    [201.5, -211.5],
    [210.5, -216.5],
    [218.0, -225.0],
    [224.5, -234.0],
    [227.0, -408.5],
    [219.0, -400.5],
    [211.0, -392.5],
    [203.5, -384.0],
    [197.0, -374.5],
    [191.5, -438.5],
    [200.0, -432.0],
    [200.5, -424.5],
    [192.5, -417.0],
    [185.0, -412.5],
    [176.5, -419.5],
    [235.0, -416.0],
    [243.0, -424.0],
    [251.0, -423.5],
    [261.0, -419.0],
    [271.0, -415.0],
    [278.0, -413.5],
    [282.5, -423.5],
  ],
  edges: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [8, 9],
    [9, 10],
    [10, 11],
    [11, 12],
    [12, 13],
    [13, 14],
    [14, 15],
    [15, 16],
    [16, 17],
    [16, 330],
    [17, 18],
    [18, 19],
    [18, 298],
    [19, 20],
    [20, 21],
    [21, 22],
    [22, 23],
    [23, 24],
    [24, 25],
    [25, 26],
    [26, 27],
    [26, 286],
    [27, 28],
    [27, 344],
    [28, 29],
    [29, 30],
    [30, 31],
    [31, 32],
    [32, 33],
    [32, 421],
    [33, 34],
    [33, 393],
    [34, 35],
    [35, 36],
    [36, 37],
    [37, 38],
    [37, 428],
    [38, 39],
    [38, 392],
    [39, 40],
    [40, 41],
    [41, 42],
    [42, 43],
    [42, 312],
    [43, 44],
    [44, 45],
    [45, 46],
    [46, 47],
    [47, 48],
    [48, 49],
    [49, 50],
    [50, 51],
    [51, 52],
    [52, 53],
    [53, 54],
    [54, 55],
    [55, 56],
    [55, 262],
    [56, 57],
    [57, 58],
    [58, 59],
    [59, 60],
    [60, 61],
    [61, 62],
    [62, 63],
    [63, 64],
    [64, 65],
    [65, 66],
    [66, 67],
    [67, 68],
    [68, 69],
    [68, 254],
    [69, 70],
    [69, 408],
    [70, 71],
    [71, 72],
    [72, 73],
    [73, 74],
    [74, 75],
    [75, 76],
    [76, 77],
    [77, 78],
    [78, 79],
    [79, 80],
    [79, 319],
    [80, 81],
    [81, 82],
    [82, 83],
    [83, 84],
    [84, 85],
    [85, 86],
    [86, 87],
    [87, 88],
    [88, 89],
    [88, 381],
    [89, 90],
    [90, 91],
    [91, 92],
    [92, 93],
    [93, 94],
    [93, 241],
    [93, 270],
    [94, 95],
    [95, 96],
    [96, 97],
    [97, 98],
    [97, 363],
    [98, 99],
    [99, 100],
    [100, 101],
    [101, 102],
    [102, 103],
    [103, 104],
    [104, 105],
    [105, 106],
    [106, 107],
    [107, 108],
    [108, 109],
    [109, 110],
    [110, 111],
    [111, 112],
    [112, 113],
    [113, 114],
    [114, 115],
    [115, 116],
    [116, 117],
    [117, 118],
    [118, 228],
    [119, 120],
    [120, 121],
    [121, 122],
    [122, 123],
    [123, 124],
    [124, 125],
    [125, 126],
    [126, 127],
    [127, 128],
    [128, 129],
    [129, 130],
    [130, 131],
    [131, 132],
    [132, 133],
    [133, 134],
    [134, 135],
    [135, 136],
    [136, 137],
    [136, 253],
    [137, 138],
    [138, 139],
    [139, 140],
    [140, 141],
    [141, 142],
    [142, 143],
    [142, 362],
    [143, 144],
    [144, 145],
    [145, 146],
    [146, 147],
    [146, 371],
    [147, 148],
    [148, 149],
    [149, 150],
    [150, 151],
    [151, 152],
    [151, 329],
    [152, 153],
    [153, 154],
    [154, 155],
    [155, 156],
    [156, 157],
    [157, 158],
    [158, 159],
    [159, 160],
    [160, 161],
    [161, 162],
    [162, 163],
    [163, 164],
    [164, 165],
    [164, 261],
    [165, 166],
    [166, 167],
    [167, 168],
    [168, 169],
    [169, 170],
    [170, 171],
    [171, 172],
    [172, 173],
    [173, 174],
    [174, 175],
    [175, 176],
    [176, 177],
    [177, 178],
    [178, 179],
    [179, 180],
    [180, 181],
    [180, 269],
    [181, 182],
    [182, 183],
    [183, 184],
    [184, 185],
    [185, 186],
    [186, 187],
    [187, 188],
    [188, 189],
    [189, 190],
    [190, 191],
    [191, 192],
    [192, 193],
    [192, 318],
    [193, 194],
    [194, 195],
    [195, 196],
    [195, 382],
    [196, 197],
    [197, 198],
    [198, 199],
    [199, 200],
    [200, 201],
    [201, 202],
    [202, 203],
    [203, 204],
    [204, 205],
    [205, 206],
    [205, 297],
    [206, 207],
    [207, 208],
    [208, 209],
    [208, 444],
    [209, 210],
    [210, 211],
    [210, 439],
    [211, 212],
    [212, 213],
    [213, 214],
    [214, 215],
    [215, 216],
    [216, 217],
    [217, 218],
    [218, 219],
    [219, 220],
    [220, 221],
    [221, 222],
    [222, 223],
    [223, 224],
    [224, 225],
    [225, 226],
    [226, 227],
    [228, 229],
    [229, 230],
    [230, 231],
    [231, 232],
    [232, 233],
    [233, 234],
    [234, 235],
    [235, 236],
    [236, 237],
    [237, 238],
    [238, 239],
    [239, 240],
    [241, 242],
    [242, 243],
    [243, 244],
    [244, 245],
    [245, 246],
    [246, 247],
    [247, 248],
    [248, 249],
    [249, 250],
    [250, 251],
    [251, 252],
    [252, 253],
    [254, 255],
    [255, 256],
    [256, 257],
    [257, 258],
    [258, 259],
    [259, 260],
    [260, 261],
    [260, 345],
    [262, 263],
    [263, 264],
    [264, 265],
    [265, 266],
    [266, 267],
    [267, 268],
    [268, 269],
    [270, 271],
    [271, 272],
    [272, 273],
    [273, 274],
    [274, 275],
    [275, 276],
    [276, 277],
    [277, 278],
    [278, 279],
    [279, 280],
    [280, 281],
    [281, 282],
    [282, 283],
    [283, 284],
    [284, 285],
    [286, 287],
    [287, 288],
    [288, 289],
    [289, 290],
    [290, 291],
    [291, 292],
    [292, 293],
    [293, 294],
    [293, 438],
    [294, 295],
    [295, 296],
    [296, 297],
    [298, 299],
    [299, 300],
    [300, 301],
    [301, 302],
    [302, 303],
    [303, 304],
    [304, 305],
    [304, 409],
    [305, 306],
    [307, 308],
    [308, 309],
    [309, 310],
    [310, 311],
    [311, 312],
    [313, 314],
    [314, 315],
    [315, 316],
    [316, 317],
    [317, 318],
    [319, 320],
    [320, 321],
    [321, 322],
    [322, 323],
    [323, 324],
    [324, 325],
    [325, 326],
    [326, 327],
    [327, 328],
    [328, 329],
    [330, 331],
    [331, 332],
    [332, 333],
    [333, 334],
    [334, 335],
    [335, 336],
    [336, 337],
    [337, 338],
    [338, 339],
    [339, 340],
    [340, 341],
    [341, 342],
    [342, 343],
    [342, 427],
    [343, 344],
    [345, 346],
    [345, 352],
    [346, 347],
    [347, 348],
    [348, 349],
    [349, 350],
    [350, 351],
    [351, 352],
    [353, 354],
    [354, 355],
    [355, 356],
    [356, 357],
    [357, 358],
    [358, 359],
    [359, 360],
    [360, 361],
    [361, 362],
    [363, 364],
    [364, 365],
    [364, 370],
    [365, 366],
    [366, 367],
    [367, 368],
    [368, 369],
    [369, 370],
    [371, 372],
    [372, 373],
    [373, 374],
    [374, 375],
    [375, 376],
    [376, 377],
    [377, 378],
    [378, 379],
    [379, 380],
    [380, 381],
    [382, 383],
    [383, 384],
    [384, 385],
    [385, 386],
    [386, 387],
    [387, 388],
    [388, 389],
    [389, 390],
    [390, 391],
    [391, 392],
    [393, 394],
    [394, 395],
    [395, 396],
    [396, 397],
    [397, 398],
    [398, 399],
    [399, 400],
    [400, 401],
    [402, 403],
    [403, 404],
    [404, 405],
    [405, 406],
    [406, 407],
    [407, 408],
    [409, 410],
    [410, 411],
    [411, 412],
    [412, 413],
    [412, 414],
    [413, 451],
    [414, 415],
    [415, 416],
    [416, 417],
    [417, 418],
    [418, 419],
    [419, 420],
    [421, 422],
    [422, 423],
    [423, 424],
    [423, 433],
    [424, 425],
    [425, 426],
    [426, 427],
    [428, 429],
    [429, 430],
    [430, 431],
    [431, 432],
    [432, 433],
    [434, 435],
    [434, 445],
    [435, 436],
    [436, 437],
    [437, 438],
    [439, 440],
    [440, 441],
    [441, 442],
    [442, 443],
    [443, 444],
    [445, 446],
    [446, 447],
    [447, 448],
    [448, 449],
    [449, 450],
    [450, 451],
  ],
  places: [
    ['Gaza City', 'غزة', 202, -357, 1.5],
    ['Jabalia', 'جباليا', 277, -410, 1.2],
    ['Beit Lahia', 'بيت لاهيا', 327, -485, 0.9],
    ['Beit Hanoun', 'بيت حانون', 433, -445, 0.9],
    ['Al-Shati', 'الشاطئ', 166, -419, 1],
    ['Nuseirat', 'النصيرات', 9, -136, 1.1],
    ['Bureij', 'البريج', 39, -111, 0.9],
    ['Az-Zawayda', 'الزوايدة', -73, -62, 0.6],
    ['Al-Maghazi', 'المغازي', -16, -41, 0.8],
    ['Deir al-Balah', 'دير البلح', -118, -29, 1.1],
    ['Al-Qarara', 'القرارة', -162, 110, 0.7],
    ['Khan Younis', 'خان يونس', -258, 221, 1.5],
    ['Bani Suheila', 'بني سهيلا', -193, 229, 0.8],
    ['Abasan', 'عبسان', -134, 305, 0.7],
    ["Khuza'a", 'خزاعة', -77, 360, 0.6],
    ['Al-Mawasi', 'المواصي', -383, 190, 0.15],
    ['Rafah', 'رفح', -387, 426, 1.4],
    ['Juhor ad-Dik', 'جحر الديك', 155, -165, 0.3],
    ['Wadi Gaza', 'وادي غزة', 15, -180, 0],
  ],
  camps: [
    [148, -357],
    [-100, -51],
    [-361, 216],
  ],
  ent: [
    [189, -329],
    [-146, -32],
    [-408, 233],
    [426, -496],
    [-196, 134],
    [-305, 330],
    [-397, 320],
    [57, -240],
    [-132, 264],
    [-337, 434],
    [-282, 240],
    [-26, -153],
    [109, -307],
    [-201, 40],
    [375, -389],
    [230, -468],
    [342, -462],
    [-68, 38],
    [55, -159],
    [-102, 359],
    [274, -309],
    [23, -38],
    [-217, 298],
    [140, -152],
    [296, -550],
    [-313, 143],
    [209, -248],
    [265, -390],
    [-106, 115],
    [-56, -57],
    [165, -406],
    [-419, 397],
    [-478, 306],
  ],
};
const CAMPS = GEO.camps,
  SAFE = 25,
  WX0 = -560,
  WZ0 = -690,
  WW = 1140,
  WH = 1380;
const lonOf = (x) => 34.39 + (x * 32) / 95000,
  latOf = (z) => 31.41 - (z * 32) / 110900;
const inPoly = (x, z) => {
  let c = false;
  const p = GEO.outline;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      c = !c;
  return c;
};
const segD = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
function field(segs, max, cs) {
  const w = Math.ceil(WW / cs) + 2,
    h = Math.ceil(WH / cs) + 2,
    f = new Float32Array(w * h).fill(max);
  for (const [a, b] of segs) {
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - max - WX0) / cs)),
      i1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + max - WX0) / cs)),
      j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - max - WZ0) / cs)),
      j1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + max - WZ0) / cs));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = segD(WX0 + i * cs, WZ0 + j * cs, a, b);
        if (d < f[j * w + i]) f[j * w + i] = d;
      }
  }
  return (x, z) => {
    const u = clamp((x - WX0) / cs, 0, w - 1.01),
      v = clamp((z - WZ0) / cs, 0, h - 1.01),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * w + i;
    return lerp(lerp(f[k], f[k + 1], a), lerp(f[k + w], f[k + w + 1], a), b);
  };
}
const ringSeg = GEO.outline.map((p, i) => [p, GEO.outline[(i + 1) % GEO.outline.length]]);
const coastKey = new Set(GEO.coast.map((p) => p.join())),
  fenceSeg = ringSeg.filter(([a, b]) => !(coastKey.has(a.join()) && coastKey.has(b.join())));
const RD = field(
    GEO.edges.map(([a, b]) => [GEO.nodes[a], GEO.nodes[b]]),
    34,
    2.5,
  ),
  BD = field(ringSeg, 40, 4),
  FD = field(fenceSeg, 40, 4);
/* signed distance past the waterline: the coast runs south-west to north-east */
const CO = GEO.coast,
  seaF = (x, z) => {
    let i = 0;
    while (i < CO.length - 2 && CO[i + 1][1] > z) i++;
    const a = CO[i],
      b = CO[i + 1],
      k = b[1] === a[1] ? 0 : (z - a[1]) / (b[1] - a[1]);
    return (a[0] + (b[0] - a[0]) * k - x) * 0.75;
  };
const seaTab = new Float32Array(2801);
for (let i = 0; i <= 2800; i++) seaTab[i] = seaF(0, -700 + i * 0.5);
const sea = (x, z) => {
  const u = clamp((z + 700) * 2, 0, 2799.9),
    i = u | 0;
  return lerp(seaTab[i], seaTab[i + 1], u - i) - x * 0.75;
};
const dens = (x, z) => {
  let d = 0.1;
  for (const p of GEO.places)
    d += p[4] * Math.exp(-((x - p[2]) ** 2 + (z - p[3]) ** 2) / (p[4] > 1 ? 5200 : 2600));
  return Math.min(1, d);
};
const ROAD = GEO.nodes.map(([x, z]) => ({ p: new V3(x, 0, z), n: [] }));
for (const [a, b] of GEO.edges) {
  ROAD[a].n.push(b);
  ROAD[b].n.push(a);
}
const nearRoad = (x, z) => {
  let b = 0,
    d = 1e9;
  ROAD.forEach((q, i) => {
    const e = Math.hypot(q.p.x - x, q.p.z - z);
    if (e < d) {
      d = e;
      b = i;
    }
  });
  return b;
};
function rawH(x, z) {
  let h =
    (fbm(x * 0.022 + 31, z * 0.022 + 17) - 0.5) * 3.4 * (0.12 + 0.88 * ss(4, 15, RD(x, z))) +
    (noise(x * 0.5, z * 0.5) - 0.5) * 0.14;
  for (const [a, b] of CAMPS) h *= 0.1 + 0.9 * ss(26, 36, Math.hypot(x - a, z - b));
  return lerp(h, -3.4, ss(-9, 22, sea(x, z)));
}
/* heights are read off the very triangles that get drawn, so nothing floats or sinks */
const HN = 285,
  HM = 345,
  HT = new Float32Array((HN + 1) * (HM + 1));
for (let j = 0; j <= HM; j++)
  for (let i = 0; i <= HN; i++)
    HT[j * (HN + 1) + i] = rawH(WX0 + (i * WW) / HN, WZ0 + (j * WH) / HM);
function H(x, z) {
  const u = clamp(((x - WX0) * HN) / WW, 0, HN - 0.001),
    v = clamp(((z - WZ0) * HM) / WH, 0, HM - 0.001),
    i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * (HN + 1) + i,
    A = HT[k],
    Bq = HT[k + HN + 1],
    C = HT[k + HN + 2],
    Dq = HT[k + 1];
  return a + b < 1 ? A + (Dq - A) * a + (Bq - A) * b : C + (Bq - C) * (1 - a) + (Dq - C) * (1 - b);
}
{
  const g = new THREE.PlaneGeometry(WW, WH, HN, HM)
      .rotateX(-Math.PI / 2)
      .translate(WX0 + WW / 2, 0, WZ0 + WH / 2),
    p = g.attributes.position,
    cs = [],
    c1 = new THREE.Color(0xa08e7c),
    c2 = new THREE.Color(0x9c9083),
    c3 = new THREE.Color(0xeadbc0);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(i, H(x, z));
    const r = 1 - ss(3.2, 5.6, RD(x, z) + noise(x * 0.3, z * 0.3) * 2 - 1),
      n = fbm(x * 0.09, z * 0.09);
    _c.set(0xd8c8b1)
      .lerp(c1, n * 0.55)
      .lerp(c2, r * 0.75 * (0.5 + noise(x * 0.2, z * 0.2) * 0.5))
      .lerp(c3, ss(-13, -5, sea(x, z)));
    cs.push(_c.r, _c.g, _c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
  const u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 228, u.getY(i) * 276);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, groundMat);
  m.receiveShadow = true;
  surface.add(m);
  const w = new THREE.Mesh(
    new THREE.PlaneGeometry(2200, 2600).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x7f9db0 }),
  );
  w.position.y = -1.6;
  surface.add(w);
}

/* ---------- ruins ---------- */
const TONES = [0xcdbfad, 0xc4b5a2, 0xd6c9b6, 0xb9aa98, 0xcfc0aa],
  PAINT = [0xc9a493, 0xa9b0a0, 0xd3bb8c, 0xb7a6a0];
const spots = [],
  foot = [],
  gwalls = [];
function chunk(x, y, z, s, col = pick(TONES), solidIt = false) {
  const yaw = R() * 6.3,
    sx = s * rr(0.7, 1.5),
    sy = s * rr(0.35, 0.8),
    sz = s * rr(0.6, 1.1);
  B(x, z).box(x, y + sy * 0.25, z, sx, sy, sz, col, {
    yaw,
    rx: rr(-0.4, 0.4),
    rz: rr(-0.4, 0.4),
    jit: s * 0.35,
  });
  if (solidIt && s > 0.7) collide(x, y + sy * 0.25, z, sx * 0.8, sy, sz * 0.8, yaw);
}
function rebar(x, y, z, n = 3) {
  for (let k = 0; k < n; k++) {
    let a = new V3(x + rr(-0.2, 0.2), y, z + rr(-0.2, 0.2)),
      d = new V3(rr(-0.5, 0.5), 1, rr(-0.5, 0.5));
    for (let i = 0; i < 4; i++) {
      const b = a.clone().addScaledVector(d, rr(0.2, 0.5));
      B(x, z).rod(a, b);
      a = b;
      d.x += rr(-0.6, 0.6);
      d.z += rr(-0.6, 0.6);
      d.y -= rr(0, 0.75);
    }
  }
}
function heap(x, z, r, n) {
  if (!inPoly(x, z)) return;
  for (let k = 0; k < n; k++) {
    const a = R() * 6.3,
      d = Math.sqrt(R()) * r,
      px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    if (RD(px, pz) < 4.5) continue;
    chunk(px, H(px, pz) + (1 - d / r) * r * 0.22 * R(), pz, rr(0.25, 1.35), undefined, true);
  }
  if (chance(0.6)) rebar(x, H(x, z) + r * 0.1, z, 4);
}
function building(x, z, face = 0) {
  const nx = 2 + ((R() * 2) | 0),
    nz = 2 + ((R() * 2) | 0),
    bay = 4.3,
    fh = 3.1,
    floors = 1 + ((R() * R() * 5) | 0),
    yaw = face + rr(-0.07, 0.07),
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    tone = pick(TONES),
    paint = pick(PAINT),
    W = nx * bay,
    D = nz * bay;
  const at = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  let base = -9;
  for (const [a, b] of [
    [0, 0],
    [-W / 2, -D / 2],
    [W / 2, -D / 2],
    [-W / 2, D / 2],
    [W / 2, D / 2],
  ]) {
    const [p, q] = at(a, b);
    base = Math.max(base, H(p, q));
  }
  base += 0.08;
  const put = (a, y, b, sx, sy, sz, col = tone, o = {}) => {
    const [p, q] = at(a, b);
    B(x, z).box(p, y, q, sx, sy, sz, col, {
      yaw: yaw + (o.yaw || 0),
      rx: o.rx,
      rz: o.rz,
      jit: o.jit ?? 0.07,
    });
    if (!o.ghost) collide(p, y, q, sx, sy, sz, yaw + (o.yaw || 0));
  };
  put(0, base - 1.5, 0, W + 0.4, 3, D + 0.4, tone, { jit: 0 });
  foot.push([x, z, W, D, yaw]);
  const decay = rr(0.12, 0.4),
    lost = [(R() * nx) | 0, (R() * nz) | 0],
    alive = {};
  for (let f = 0; f < floors; f++) {
    const y = base + f * fh;
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const ok = f === 0 || (alive[[f - 1, i, j]] && !chance(decay * 0.7)),
          last = f === floors - 1;
        if (!ok) {
          if (chance(0.5) && alive[[f - 1, i, j]]) {
            const [p, q] = at(-W / 2 + i * bay, -D / 2 + j * bay);
            rebar(p, y + 0.1, q, 3);
          }
          continue;
        }
        const h = last && chance(0.35) ? rr(0.8, 2.4) : fh;
        alive[[f, i, j]] = h === fh;
        put(-W / 2 + i * bay, y + h / 2, -D / 2 + j * bay, 0.42, h, 0.42, tone, {
          jit: 0.06,
        });
        if (h < fh || last) {
          const [p, q] = at(-W / 2 + i * bay, -D / 2 + j * bay);
          rebar(p, y + h, q, 2);
        }
      }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = -W / 2 + (i + 0.5) * bay,
          b = -D / 2 + (j + 0.5) * bay,
          n = [
            [i, j],
            [i + 1, j],
            [i, j + 1],
            [i + 1, j + 1],
          ].filter((q) => alive[[f, ...q]]).length,
          hole = i === lost[0] && j === lost[1];
        if (n >= 3 && !hole && !chance(decay * 0.6))
          put(a, y + fh - 0.12, b, bay + 0.1, 0.26, bay + 0.1, tone, { jit: 0.1 });
        else if (n > 0 && (f === 0 || n > 1) && chance(0.55))
          put(a + rr(-0.5, 0.5), y + fh * 0.45, b, bay * 0.95, 0.24, bay * 0.9, tone, {
            rx: rr(-0.75, 0.75),
            rz: rr(0.35, 0.75) * (chance(0.5) ? 1 : -1),
            ghost: true,
            jit: 0.35,
          });
        if (f === 0) {
          if (chance(0.45)) {
            const [p, q] = at(a + rr(-1, 1), b + rr(-1, 1));
            chunk(p, base, q, rr(0.3, 0.8));
          }
          if (!hole) spots.push([...at(a + rr(-1.2, 1.2), b + rr(-1.2, 1.2)), base]);
        }
      }
    const mark = (a, b, along, y0, w, h) => {
      const [p, q] = at(along ? a : a + Math.sign(a) * 0.15, along ? b + Math.sign(b) * 0.15 : b);
      gwalls.push({
        x: p,
        y: y0,
        z: q,
        r: yaw + (along ? (b > 0 ? 0 : Math.PI) : ((a > 0 ? 1 : -1) * Math.PI) / 2),
        w,
        h,
        f,
      });
    };
    const wall = (a, b, along) => {
      const t = R(),
        L = bay - 0.4,
        T = 0.2,
        col = chance(0.35) ? paint : tone,
        seg = (o, yy, l, h, j = 0.06) =>
          along
            ? put(a + o, yy, b, l, h, T, col, { jit: j })
            : put(a, yy, b + o, T, h, l, col, { jit: j });
      if (t < 0.24 + decay * 0.4) return;
      if (t < 0.52) {
        mark(a, b, along, y + 0.47, 3.3, 0.74);
        seg(0, y + 0.45, L, 0.9);
        seg(0, y + 2.65, L, 0.7);
        seg(-L / 2 + 0.6, y + 1.6, 1.2, 1.4);
        seg(L / 2 - 0.6, y + 1.6, 1.2, 1.4);
        return;
      }
      if (t < 0.8) {
        const n = 4;
        let h = rr(0.5, 2.9);
        for (let k = 0; k < n; k++) {
          h = clamp(h + rr(-0.9, 0.9), 0.3, 2.95);
          seg(-L / 2 + ((k + 0.5) * L) / n, y + h / 2, L / n + 0.02, h, 0.16);
        }
        return;
      }
      if (f === 0) {
        seg(-L / 2 + 0.65, y + 1.45, 1.3, 2.9);
        seg(L / 2 - 0.65, y + 1.45, 1.3, 2.9);
        seg(0, y + 2.6, 1.3, 0.6);
        if (chance(0.45)) {
          const o = 0.45;
          put(
            along ? a - o : a + 0.35,
            y + 1.1,
            along ? b + 0.35 : b - o,
            along ? 0.07 : 0.9,
            2.15,
            along ? 0.9 : 0.07,
            0x4f86b3,
            { yaw: rr(-0.35, 0.35), jit: 0.02, ghost: true },
          );
        }
      } else {
        mark(a, b, along, y + 1.45, 3.4, 1.3);
        seg(0, y + 1.45, L, 2.9);
      }
    };
    for (let i = 0; i < nx; i++)
      for (const b of [-D / 2, D / 2])
        if (f === 0 || (alive[[f - 1, i, b < 0 ? 0 : nz]] && alive[[f - 1, i + 1, b < 0 ? 0 : nz]]))
          wall(-W / 2 + (i + 0.5) * bay, b, true);
    for (let j = 0; j < nz; j++)
      for (const a of [-W / 2, W / 2])
        if (f === 0 || (alive[[f - 1, a < 0 ? 0 : nx, j]] && alive[[f - 1, a < 0 ? 0 : nx, j + 1]]))
          wall(a, -D / 2 + (j + 0.5) * bay, false);
  }
  for (let k = 0; k < 2 + floors; k++) {
    const sd = R() * 6.3,
      [p, q] = at(Math.cos(sd) * (W / 2 + 1.6), Math.sin(sd) * (D / 2 + 1.6));
    heap(p, q, rr(1.4, 3), 6 + ((R() * 7) | 0));
  }
}
function car(x, z, yaw) {
  const y = H(x, z),
    b = B(x, z),
    col = pick([0x8a7a6d, 0x9b8b7c, 0x75675c]),
    o = { yaw, jit: 0.14, rz: rr(-0.08, 0.08) };
  b.box(x, y + 0.55, z, 4, 0.6, 1.7, col, o);
  b.box(x, y + 1.1, z, 2, 0.6, 1.5, col, { ...o, jit: 0.35 });
  for (const a of [-1.3, 1.3])
    for (const q of [-0.8, 0.8])
      b.box(
        x + Math.cos(yaw) * a + Math.sin(yaw) * q,
        y + 0.25,
        z - Math.sin(yaw) * a + Math.cos(yaw) * q,
        0.6,
        0.5,
        0.2,
        0x4b4039,
        { yaw, jit: 0.06 },
      );
  collide(x, y + 0.7, z, 4, 1.4, 1.7, yaw);
}
function olive(x, z) {
  const y = H(x, z),
    b = B(x, z);
  let a = new V3(x, y - 0.2, z);
  const tip = new V3(x + rr(-0.4, 0.4), y + 1.7, z + rr(-0.4, 0.4));
  b.rod(a, tip, 0.17, 0x6f5d4e);
  for (let k = 0; k < 7; k++) {
    const e = tip.clone().add(new V3(rr(-1.3, 1.3), rr(0.4, 1.5), rr(-1.3, 1.3)));
    b.rod(tip, e, 0.05, 0x6f5d4e);
    if (chance(0.6)) {
      _m.compose(
        e,
        _q.setFromEuler(_e.set(R(), R() * 6, R())),
        new V3(rr(0.5, 0.9), rr(0.35, 0.6), rr(0.5, 0.9)),
      );
      b.geo(LEAF, _m, 0x96917a);
    }
  }
  collide(x, y + 1, z, 0.4, 2.2, 0.4);
}
const LEAF = new THREE.IcosahedronGeometry(1, 0);
/* tunnel entrances sit on lots; one is a short walk from every camp */
const ENT = GEO.ent;
/* distribution centers: two by the road within reach of each camp */
const SITES = [];
CAMPS.forEach((c, ci0) => {
  for (let k = 0; k < 2; k++) {
    let best = null,
      bs = -1e9;
    ROAD.forEach((n, i) => {
      const m = ROAD[n.n[0]],
        tx = m.p.x - n.p.x,
        tz = m.p.z - n.p.z,
        l = Math.hypot(tx, tz) || 1;
      for (const q of [-1, 1]) {
        const x = n.p.x - (tz / l) * 11 * q,
          z = n.p.z + (tx / l) * 11 * q,
          d = Math.hypot(x - c[0], z - c[1]);
        if (
          d < 75 ||
          d > 190 ||
          !inPoly(x, z) ||
          BD(x, z) < 26 ||
          RD(x, z) < 8 ||
          CAMPS.some((o) => Math.hypot(x - o[0], z - o[1]) < 70) ||
          ENT.some((e) => Math.hypot(x - e[0], z - e[1]) < 20) ||
          SITES.some((o) => Math.hypot(x - o.x, z - o.z) < 90)
        )
          continue;
        const sc = -Math.abs(d - 115) + hash(i, q + k) * 35 + dens(x, z) * 25;
        if (sc > bs) {
          bs = sc;
          best = {
            x,
            z,
            dx: tx / l,
            dz: tz / l,
            ox: (-tz / l) * q,
            oz: (tx / l) * q,
            camp: ci0,
          };
        }
      }
    });
    if (best) {
      let b,
        bd = 1e9;
      for (const p of GEO.places) {
        const d = Math.hypot(p[2] - best.x, p[3] - best.z);
        if (d < bd) {
          bd = d;
          b = p;
        }
      }
      best.name = b[0];
      SITES.push(best);
    }
  }
});
const isCamp = (x, z, r = 33) =>
    CAMPS.some((c) => Math.hypot(x - c[0], z - c[1]) < r) ||
    SITES.some((c) => Math.hypot(x - c.x, z - c.z) < r * 0.62),
  nearEnt = (x, z, r) => ENT.some((e) => Math.hypot(x - e[0], z - e[1]) < r);
const face = (x, z) => {
  const e = 2.5;
  return Math.atan2(RD(x + e, z) - RD(x - e, z), RD(x, z + e) - RD(x, z - e));
};
for (const [x, z] of ENT) {
  heap(x + 4.8, z + 4.4, 2.5, 14);
  heap(x - 5, z - 4, 2.2, 10);
}
for (let gx = -510; gx < 530; gx += 18.5)
  for (let gz = -640; gz < 645; gz += 18.5) {
    const x = gx + rr(-0.8, 0.8),
      z = gz + rr(-0.8, 0.8);
    if (!inPoly(x, z) || BD(x, z) < 12 || RD(x, z) < 11.5 || isCamp(x, z, 37) || nearEnt(x, z, 15))
      continue;
    const t = R(),
      d = dens(x, z);
    if (t < d * 0.9) building(x, z, face(x, z));
    else if (t < d * 0.97 + 0.04) heap(x, z, rr(4, 7), 26 + ((R() * 24) | 0));
    else if (t < 0.6) for (let k = 0; k < 4; k++) olive(x + rr(-9, 9), z + rr(-9, 9));
  }
for (let i = 0; i < 110; i++) {
  const n = pick(ROAD),
    m = ROAD[pick(n.n)],
    dx = m.p.x - n.p.x,
    dz = m.p.z - n.p.z,
    l = Math.hypot(dx, dz) || 1,
    s = chance(0.5) ? 3.5 : -3.5,
    x = n.p.x - (dz / l) * s,
    z = n.p.z + (dx / l) * s;
  if (!isCamp(x, z, 34) && RD(x, z) > 2.6 && dens(x, z) > rr(0, 0.7))
    car(x, z, Math.atan2(-dz, dx) + rr(-0.4, 0.4));
}
for (let i = 0; i < 9000; i++) {
  const x = rr(-510, 528),
    z = rr(-641, 643);
  if (inPoly(x, z) && !isCamp(x, z, 27) && dens(x, z) > R() * 0.9 && !nearEnt(x, z, 2.5))
    chunk(x, H(x, z), z, rr(0.12, 0.5), undefined, RD(x, z) > 3);
}
for (let i = 0; i < 150; i++) {
  const n = pick(ROAD).p,
    a = R() * 6.3,
    x = n.x + Math.cos(a) * 7.5,
    z = n.z + Math.sin(a) * 7.5;
  if (RD(x, z) > 5.5 && !isCamp(x, z, 34) && !nearEnt(x, z, 5) && dens(x, z) > 0.3)
    heap(x, z, rr(1.5, 3), 9);
}
for (let i = 0; i < 70; i++) {
  const n = pick(ROAD).p,
    x = n.x + rr(-6, 6),
    z = n.z + rr(-6, 6);
  if (RD(x, z) < 4 || isCamp(x, z, 34)) continue;
  const y = H(x, z),
    l = rr(-0.2, 0.2),
    top = new V3(x + l * 7, y + 6.5, z + rr(-1, 1));
  B(x, z).rod(new V3(x, y - 0.3, z), top, 0.11, 0x7a6a5c);
  B(x, z).rod(
    new V3(top.x - 0.8, top.y - 0.4, top.z),
    new V3(top.x + 0.8, top.y - 0.4, top.z),
    0.05,
    0x7a6a5c,
  );
  let a = top;
  for (let k = 0; k < 5; k++) {
    const b = new V3(a.x + rr(0.5, 1.3), a.y - rr(0.5, 1.6), a.z + rr(-0.3, 0.3));
    B(x, z).rod(a, b, 0.02, 0x4a3f38);
    a = b;
  }
  collide(x, y + 3, z, 0.25, 6, 0.25);
}
/* border fence along the land boundary */
for (const [a, b] of fenceSeg) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(1, Math.round(l / 5));
  for (let k = 0; k < n; k++) {
    const P1 = [0, 1].map((q) => {
        const t = (k + q) / n,
          x = lerp(a[0], b[0], t),
          z = lerp(a[1], b[1], t);
        return new V3(x, H(x, z), z);
      }),
      [p, q] = P1,
      up = (h) => [p.clone().setY(p.y + h), q.clone().setY(q.y + h)];
    B(p.x, p.z).rod(p, p.clone().setY(p.y + 4.2), 0.09, 0x6b5f55);
    for (const h of [0.6, 1.5, 2.4, 3.3, 4.1]) B(p.x, p.z).rod(...up(h), 0.025, 0x6b5f55);
  }
}
/* road signs carrying the real town names */
const signPts = [];
for (const [en, ar, px, pz] of GEO.places) {
  const n = ROAD[nearRoad(px, pz)],
    m = ROAD[n.n[0]],
    dx = m.p.x - n.p.x,
    dz = m.p.z - n.p.z,
    l = Math.hypot(dx, dz) || 1;
  let x = n.p.x - (dz / l) * 5,
    z = n.p.z + (dx / l) * 5;
  if (Math.hypot(n.p.x - px, n.p.z - pz) > 70 || isCamp(x, z, 30)) continue;
  const y = H(x, z),
    yaw = Math.atan2(dx, dz);
  for (const o of [-1.1, 1.1])
    B(x, z).rod(
      new V3(x + Math.cos(yaw) * o, y - 0.2, z - Math.sin(yaw) * o),
      new V3(x + Math.cos(yaw) * o, y + 3.5, z - Math.sin(yaw) * o),
      0.06,
      0x6b5f55,
    );
  const t = document.createElement('canvas');
  t.width = 512;
  t.height = 240;
  const g = t.getContext('2d');
  g.fillStyle = '#3f77a5';
  g.fillRect(0, 0, 512, 240);
  g.strokeStyle = '#efe6d8';
  g.lineWidth = 8;
  g.strokeRect(12, 12, 488, 216);
  g.fillStyle = '#f3ebde';
  g.textAlign = 'center';
  g.font = 'bold 86px "Aref Ruqaa",serif';
  g.fillText(ar, 256, 112);
  g.font = 'bold 52px Gaegu,cursive';
  g.fillText(en, 256, 194);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = 'rgba(90,70,55,.45)';
    g.beginPath();
    g.ellipse(R() * 512, R() * 240, rr(2, 14), rr(2, 9), R(), 0, 7);
    g.fill();
  }
  const tx = new THREE.CanvasTexture(t);
  tx.colorSpace = THREE.SRGBColorSpace;
  const mt = new THREE.MeshLambertMaterial({ map: tx });
  for (const b of [0, Math.PI]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.3), mt);
    m.position.set(x + Math.sin(yaw + b) * 0.04, y + 2.85, z + Math.cos(yaw + b) * 0.04);
    m.rotation.y = yaw + b;
    m.castShadow = true;
    surface.add(m);
  }
  signPts.push([x, z]);
}
for (const q of SITES) {
  const { x, z, dx, dz, ox, oz } = q,
    b = B(x, z),
    yaw = Math.atan2(-dz, dx),
    at = (a, c) => [x + dx * a + ox * c, z + dz * a + oz * c],
    bx = (a, c, y, w, h, d, col, o = {}) => {
      const [p, r2] = at(a, c);
      b.box(p, H(p, r2) + y, r2, w, h, d, col, { yaw, jit: 0.05, ...o });
      if (!o.ghost) collide(p, H(p, r2) + y, r2, w, h, d, yaw);
    };
  bx(-2, 5, 1.9, 6, 2.2, 2.4, 0xd9cfbe);
  bx(2.2, 5, 1.3, 2, 1.9, 2.3, 0x9aa7ad);
  bx(2.6, 5, 1.75, 1.3, 0.7, 2.36, 0x4e5a63, { ghost: 1 });
  for (const a of [-4, -0.5, 2.4])
    for (const c of [3.9, 6.1]) bx(a, c, 0.45, 0.9, 0.9, 0.3, 0x453d35, { ghost: 1 });
  bx(0, 1, 0.5, 4, 1, 0.8, 0xa58c70);
  for (const a of [-1.5, -0.5, 0.6, 1.5]) bx(a, 2.2, 0.4, 0.8, 0.8, 0.8, 0xb99f7e);
  bx(-0.5, 2.2, 1.15, 0.8, 0.7, 0.8, 0xc9b08e);
  for (const [a, c] of [
    [-2.3, 0.2],
    [2.3, 0.2],
    [-2.3, 3],
    [2.3, 3],
  ]) {
    const [p, r2] = at(a, c);
    b.rod(new V3(p, H(p, r2) - 0.1, r2), new V3(p, H(p, r2) + 2.7, r2), 0.06, 0x6b5f55);
  }
  bx(0, 1.6, 2.75, 5.2, 0.08, 3.6, 0x5d8db5, { ghost: 1, jit: 0.22 });
  for (let k = 0; k < 6; k++)
    for (const c of [-1.1, 0.75]) {
      const [p, r2] = at(3 + k * 2.6, c),
        [p2, r3] = at(5.2 + k * 2.6, c);
      const y = H(p, r2);
      b.rod(new V3(p, y - 0.1, r2), new V3(p, y + 0.9, r2), 0.04, 0x6b5f55);
      if (k < 5) b.rod(new V3(p, y + 0.8, r2), new V3(p2, H(p2, r3) + 0.8, r3), 0.025, 0x6b5f55);
    }
}
/* graffiti: edit SLOGANS to change what is written */
const SLOGANS = ['Free Palestine', 'IDF was here', 'Allahu Akbar', 'Paul is dead'],
  graffiti = [];
{
  const q = rngOf(77),
    cols = ['#2b2320', '#2f6fae', '#7a2f22'],
    mk = (t, k, ratio) => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = Math.round(1024 / ratio);
      const g = c.getContext('2d');
      let f = c.height * 0.62;
      const font = () => (g.font = `bold ${f}px Gaegu,"Comic Sans MS",cursive`);
      font();
      while (g.measureText(t).width > 900) {
        f -= 4;
        font();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.translate(512, c.height * 0.47);
      g.rotate((k - 1) * 0.025);
      g.fillStyle = g.strokeStyle = cols[k];
      g.lineJoin = 'round';
      g.globalAlpha = 0.22;
      g.lineWidth = f * 0.2;
      g.strokeText(t, 0, 0);
      g.globalAlpha = 0.92;
      g.lineWidth = f * 0.06;
      g.strokeText(t, 0, 0);
      g.fillText(t, 0, 0);
      const w = g.measureText(t).width;
      for (let i = 0; i < 9; i++) {
        const x = (q() - 0.5) * w;
        g.globalAlpha = 0.7;
        g.fillRect(x, f * 0.2, 2 + q() * 3, f * (0.12 + q() * 0.4));
      }
      for (let i = 0; i < 60; i++) {
        g.globalAlpha = 0.25;
        g.beginPath();
        g.arc((q() - 0.5) * w * 1.1, (q() - 0.5) * f * 1.3, q() * 4, 0, 7);
        g.fill();
      }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 26; i++) {
        g.globalAlpha = 0.4 + q() * 0.5;
        g.beginPath();
        g.ellipse((q() - 0.5) * w, (q() - 0.5) * f, 2 + q() * 13, 1 + q() * 6, q() * 3, 0, 7);
        g.fill();
      }
      const x = new THREE.CanvasTexture(c);
      x.colorSpace = THREE.SRGBColorSpace;
      x.anisotropy = 8;
      return new THREE.MeshLambertMaterial({
        map: x,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
    };
  const place = () => {
    for (const m of graffiti) {
      surface.remove(m);
    }
    graffiti.length = 0;
    const ms = [[], []];
    SLOGANS.forEach((t) => {
      for (let k = 0; k < 3; k++) {
        ms[0].push(mk(t, k, 4.46));
        ms[1].push(mk(t, k, 2.6));
      }
    });
    const pool = gwalls
        .map((w) => [q() + w.f * 0.12, w])
        .sort((a, b) => a[0] - b[0])
        .map((a) => a[1]),
      used = [];
    let n = 0;
    for (const w of pool) {
      if (n >= 96) break;
      if (w.f > 1 || used.some((u) => Math.hypot(u.x - w.x, u.z - w.z) < 13)) continue;
      const nx = Math.sin(w.r),
        nz = Math.cos(w.r);
      if ([0.5, 1.2, 2.2].some((d) => solid(w.x + nx * d, w.y + 0.2, w.z + nz * d))) continue;
      used.push(w);
      const big = w.h > 1,
        m = new THREE.Mesh(
          new THREE.PlaneGeometry(w.w, w.h),
          ms[big ? 1 : 0][(n % SLOGANS.length) * 3 + ((q() * 3) | 0)],
        );
      m.position.set(w.x, w.y, w.z);
      m.rotation.y = w.r;
      m.receiveShadow = true;
      m.userData.s = n % SLOGANS.length;
      surface.add(m);
      graffiti.push(m);
      n++;
    }
  };
  place();
  document.fonts
    ?.load('bold 40px Gaegu')
    .then(() => {
      place();
    })
    .catch(() => {});
}
/* tunnel mouths */
for (const [x, z] of ENT) {
  const y = H(x, z),
    b = B(x, z);
  for (const [a, c, w, d] of [
    [-1, 0, 0.3, 2.2],
    [1, 0, 0.3, 2.2],
    [0, -1, 2.2, 0.3],
  ]) {
    b.box(x + a, y + 0.25, z + c, w, 0.9, d, 0xb5a592, { jit: 0.16 });
    collide(x + a, y + 0.25, z + c, w, 0.9, d);
  }
  b.box(x, y + 0.06, z, 1.8, 0.1, 1.8, 0x1e1815);
  b.box(x, y + 1, z - 1.15, 2.1, 0.1, 1.9, 0x8c7a69, { rx: 1.1, jit: 0.1 });
  for (const a of [-0.3, 0.3])
    b.rod(new V3(x + a, y - 0.1, z + 0.4), new V3(x + a, y + 1.1, z - 0.3), 0.04, 0x5a4a3f);
  for (let k = 0; k < 3; k++)
    b.rod(
      new V3(x - 0.3, y + 0.3 + k * 0.3, z + 0.2 - k * 0.17),
      new V3(x + 0.3, y + 0.3 + k * 0.3, z + 0.2 - k * 0.17),
      0.03,
      0x5a4a3f,
    );
}

/* ---------- people ---------- */
const mats = {},
  mat = (c) => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c }));
function part(g, c, p, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(g, mat(c));
  m.position.set(x, y, z);
  m.castShadow = true;
  p.add(m);
  return m;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 9),
  SPH = new THREE.SphereGeometry(1, 14, 11);
function person(o) {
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
function animate(g, sp, dt, cr = 0) {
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
const kid = person({ child: 1, top: 0xe2d0b0, pants: 0x7d6e60, pack: 1, s: 0.86 });
scene.add(kid);
const slung = part(
  new THREE.BoxGeometry(0.07, 0.95, 0.1),
  0x3f3830,
  kid.userData.body,
  0.02,
  0.95,
  -0.42,
);
slung.rotation.z = 0.6;
slung.visible = false;

/* ---------- camps ---------- */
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
const campG = new THREE.Group();
surface.add(campG);
const folk = [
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
const pot = part(new THREE.CylinderGeometry(0.45, 0.36, 0.5, 14), 0x5f554c, campG, 0, 0.5, 0),
  flame = part(new THREE.ConeGeometry(0.28, 0.6, 6), 0xf0b070, campG, 0, 0.2, 0);
flame.material = new THREE.MeshBasicMaterial({ color: 0xf2b878 });
const kite = new THREE.Group();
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
const strG = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(new Float32Array(60), 3),
  ),
  str = new THREE.Line(strG, new THREE.LineBasicMaterial({ color: 0x5a4d42 }));
str.frustumCulled = false;
campG.add(str);

/* ---------- tunnels ---------- */
/* underground balance: lantern drain per second, hunger/thirst multipliers, speed in the dark, supplies below */
const UB = {
  lantern: 0.5,
  hunger: 1.6,
  wade: 1.35,
  dark: 0.55,
  loot: 15,
  battery: 30,
  sleep: 1.35,
  dead: 0.55,
};
const TY = -40,
  TC = 3,
  TH = 2.5,
  cells = new Set(),
  ck = (i, j) => i + ',' + j,
  ci = (v) => Math.floor(v / TC);
const carve = (i, j) => cells.add(ck(i, j)),
  open = (x, z) => cells.has(ck(ci(x), ci(z)));
function link(a, b) {
  let i = ci(a[0]),
    j = ci(a[1]);
  const I = ci(b[0]),
    J = ci(b[1]);
  while (i !== I || j !== J) {
    carve(i, j);
    const di = I - i,
      dj = J - j;
    if (dj === 0 || (di !== 0 && hash(Math.floor(i / 6), Math.floor(j / 6)) < 0.5))
      i += Math.sign(di);
    else j += Math.sign(dj);
  }
  carve(I, J);
}
for (const e of ENT)
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) carve(ci(e[0]) + i, ci(e[1]) + j);
{
  const inT = [0],
    out = ENT.map((_, i) => i).slice(1);
  while (out.length) {
    let best = [1e9];
    for (const a of inT)
      for (const b of out) {
        const d = Math.hypot(ENT[a][0] - ENT[b][0], ENT[a][1] - ENT[b][1]);
        if (d < best[0]) best = [d, a, b];
      }
    link(ENT[best[1]], ENT[best[2]]);
    inT.push(best[2]);
    out.splice(out.indexOf(best[2]), 1);
  }
  for (let i = 0; i < ENT.length; i += 3) {
    let b = -1,
      bd = 1e9;
    for (let k = 0; k < ENT.length; k++) {
      const d = Math.hypot(ENT[k][0] - ENT[i][0], ENT[k][1] - ENT[i][1]);
      if (d > 95 && d < bd) {
        bd = d;
        b = k;
      }
    }
    if (b >= 0) link(ENT[i], ENT[b]);
  }
}
/* exits take the name of the town above them */
const NB = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
  entCell = ENT.map((e) => [ci(e[0]), ci(e[1])]),
  EN = [];
{
  const used = {};
  for (const e of ENT) {
    let b,
      bd = 1e9;
    for (const p of GEO.places) {
      const d = Math.hypot(p[2] - e[0], p[3] - e[1]);
      if (d < bd) {
        bd = d;
        b = p;
      }
    }
    const a = Math.atan2(e[0] - b[2], b[3] - e[1]),
      q = Math.round(a / (Math.PI / 4) + 8) % 8;
    let n =
      bd < 30
        ? b[0]
        : b[0] +
          ' ' +
          ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][q];
    const ar =
      bd < 30
        ? b[1]
        : b[1] +
          ' ' +
          ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'][q];
    used[n] = (used[n] || 0) + 1;
    if (used[n] > 1) n += ' ' + used[n];
    EN.push([n, ar]);
  }
}
const entDist = (x, z) => Math.min(...ENT.map((e) => Math.hypot(e[0] - x, e[1] - z)));
const SHEL = [];
{
  const all = [...cells]
    .map((k) => k.split(',').map(Number))
    .sort((a, b) => hash(...a) - hash(...b));
  for (const [i, j] of all) {
    const x = (i + 0.5) * TC,
      z = (j + 0.5) * TC;
    if (entDist(x, z) > 24 && SHEL.every((q) => Math.hypot(q[0] - x, q[1] - z) > 150))
      SHEL.push([x, z]);
  }
  for (const [x, z] of SHEL)
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) carve(ci(x) + a, ci(z) + b);
}
const has = (i, j) => cells.has(ck(i, j)),
  wide = (i, j) => {
    for (const a of [-1, 0])
      for (const b of [-1, 0])
        if (
          has(i + a, j + b) &&
          has(i + a + 1, j + b) &&
          has(i + a, j + b + 1) &&
          has(i + a + 1, j + b + 1)
        )
          return true;
    return false;
  };
const FLOOD = new Set(),
  CRAWL = new Map(),
  crawls = [];
for (const k of cells) {
  const [i, j] = k.split(',').map(Number),
    x = (i + 0.5) * TC,
    z = (j + 0.5) * TC;
  if (entDist(x, z) < 12 || wide(i, j)) continue;
  if (noise(i * 0.1 + 70, j * 0.1) > 0.7) FLOOD.add(k);
  const ns = has(i, j - 1) && has(i, j + 1) && !has(i - 1, j) && !has(i + 1, j),
    ew = has(i - 1, j) && has(i + 1, j) && !has(i, j - 1) && !has(i, j + 1);
  if (
    (ns || ew) &&
    !FLOOD.has(k) &&
    hash(i * 5 + 1, j * 9 + 2) < 0.07 &&
    crawls.every((c) => Math.hypot(c[0] - x, c[1] - z) > 36)
  ) {
    CRAWL.set(k, ns);
    crawls.push([x, z, ns]);
  }
}
const isCrawl = (x, z) => CRAWL.has(ck(ci(x), ci(z))),
  isFlood = (x, z) => FLOOD.has(ck(ci(x), ci(z)));
const bulbs = [],
  uSpots = [];
{
  const tb = new Map(),
    TB = (x, z) => {
      const k = Math.floor(x / 60) + ',' + Math.floor(z / 60);
      if (!tb.has(k)) tb.set(k, [new Batch(), new Batch()]);
      return tb.get(k);
    };
  const jit = (x, y, z) =>
    new V3(
      x + (noise(x * 1.7 + y, z * 1.7) - 0.5) * 0.5,
      y + (noise(x * 1.1, z * 1.1 + y * 2) - 0.5) * 0.35 * (y > TY + 0.1 ? 1 : 0.3),
      z + (noise(x * 1.7 + 50, z * 1.7 + y) - 0.5) * 0.5,
    );
  const quad = (b, o, ux, uy, col) => {
    const N = 3;
    for (let a = 0; a < N; a++)
      for (let c = 0; c < N; c++) {
        const P = [
            [a, c],
            [a + 1, c],
            [a + 1, c + 1],
            [a, c + 1],
          ].map(([p, q]) =>
            jit(
              o.x + (ux.x * p) / N + (uy.x * q) / N,
              o.y + (ux.y * p) / N + (uy.y * q) / N,
              o.z + (ux.z * p) / N + (uy.z * q) / N,
            ),
          ),
          n = new V3().subVectors(P[1], P[0]).cross(new V3().subVectors(P[2], P[0])).normalize(),
          k = b.p.length / 3;
        _c.set(col);
        P.forEach((p, i) => {
          b.p.push(p.x, p.y, p.z);
          b.n.push(n.x, n.y, n.z);
          b.u.push((p.x + p.y) * 0.3, (p.z + p.y) * 0.3);
          b.c.push(_c.r, _c.g, _c.b);
        });
        b.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
  };
  let cnt = 0;
  for (const key of cells) {
    const [i, j] = key.split(',').map(Number),
      x = i * TC,
      z = j * TC,
      [b, w] = TB(x, z),
      X = new V3(TC, 0, 0),
      Z = new V3(0, 0, TC),
      Y = new V3(0, TH, 0);
    const lined = noise(i * 0.06 + 11, j * 0.06 + 40) > 0.52,
      wc = lined ? 0xd2c9bc : 0xb39c84,
      wc2 = lined ? 0xc6bcae : 0xa9937c;
    quad(b, new V3(x, TY, z), Z, X, lined ? 0xb9aea0 : 0xb59f88);
    quad(b, new V3(x, TY + TH, z), X, Z, lined ? 0xb5ab9e : 0x9a866f);
    if (!cells.has(ck(i - 1, j))) quad(b, new V3(x, TY, z), Y, Z, wc);
    if (!cells.has(ck(i + 1, j))) quad(b, new V3(x + TC, TY, z), Z, Y, wc);
    if (!cells.has(ck(i, j - 1))) quad(b, new V3(x, TY, z), X, Y, wc2);
    if (!cells.has(ck(i, j + 1))) quad(b, new V3(x, TY, z + TC), Y, X, wc2);
    const ns = cells.has(ck(i, j - 1)) && cells.has(ck(i, j + 1)) && !cells.has(ck(i - 1, j)),
      ew = cells.has(ck(i - 1, j)) && cells.has(ck(i + 1, j)) && !cells.has(ck(i, j - 1));
    if ((ns || ew) && cnt++ % 3 === 0) {
      const cx = x + 1.5,
        cz = z + 1.5;
      for (const s of [-1.22, 1.22])
        w.box(ns ? cx + s : cx, TY + 1.15, ns ? cz : cz + s, 0.18, 2.3, 0.18, 0x7a6450, {
          jit: 0.05,
        });
      w.box(cx, TY + 2.2, cz, ns ? 2.8 : 0.2, 0.18, ns ? 0.2 : 2.8, 0x7a6450, { jit: 0.05 });
      if (cnt % 9 === 1) {
        const b = new V3(cx, TY + 1.95, cz);
        b.dead = hash(i * 2, j * 5) < UB.dead;
        bulbs.push(b);
      }
    }
    if (hash(i * 3, j * 7) < 0.1)
      uSpots.push([x + 1.5 + rr(-0.6, 0.6), z + 1.5 + rr(-0.6, 0.6), TY]);
  }
  for (const e of ENT) {
    const [, w] = TB(...e);
    for (const s of [-0.3, 0.3])
      w.rod(new V3(e[0] + s, TY, e[1]), new V3(e[0] + s, TY + 3, e[1]), 0.04, 0x8a7260);
    for (let k = 1; k < 8; k++)
      w.rod(
        new V3(e[0] - 0.3, TY + k * 0.34, e[1]),
        new V3(e[0] + 0.3, TY + k * 0.34, e[1]),
        0.03,
        0x8a7260,
      );
    bulbs.push(new V3(e[0], TY + 2.1, e[1] + 0.8));
  }
  for (const [x, z, ns] of crawls) {
    const [, w] = TB(x, z);
    for (let k = 0; k < 9; k++) {
      const a = rr(-1.3, 1.3),
        b = rr(-1.2, 1.2);
      w.box(
        x + (ns ? a : b),
        TY + rr(1.35, 2.3),
        z + (ns ? b : a),
        rr(0.8, 1.5),
        rr(0.6, 0.9),
        rr(0.8, 1.5),
        pick(TONES),
        { yaw: R() * 6, rx: rr(-0.3, 0.3), jit: 0.35 },
      );
    }
    for (const q of [-1.25, 1.25])
      for (let k = 0; k < 3; k++)
        w.box(
          x + (ns ? q : rr(-1.2, 1.2)),
          TY + rr(0.2, 0.7),
          z + (ns ? rr(-1.2, 1.2) : q),
          0.6,
          0.8,
          0.7,
          pick(TONES),
          { yaw: R() * 6, jit: 0.3 },
        );
  }
  const water = new Batch();
  for (const k of FLOOD) {
    const [i, j] = k.split(',').map(Number);
    water.box((i + 0.5) * TC, TY + 0.2, (j + 0.5) * TC, TC, 0.06, TC, 0x7fa6bd);
  }
  {
    const m = water.mesh(
      new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.78 }),
    );
    m.castShadow = false;
    under.add(m);
  }
  SHEL.forEach(([x, z], n) => {
    const [, w] = TB(x, z);
    for (const [a, b] of [
      [-5.4, -5],
      [-5.4, 0],
      [5.4, -5],
      [5.4, 4.8],
    ]) {
      w.box(x + a, TY + 0.2, z + b, 1.5, 0.24, 2.1, pick([0xb9a48c, 0x8fa3b0, 0xc9b9a3]), {
        jit: 0.1,
      });
      w.box(x + a, TY + 0.38, z + b - 0.75, 0.9, 0.16, 0.45, 0xe5dccd, { jit: 0.06 });
    }
    for (const [a, b, h] of [
      [4.9, 0, 0.8],
      [5.4, 0.9, 0.8],
      [5.1, 0.4, 1.6],
      [-5.4, 4.8, 0.8],
    ])
      w.box(x + a, TY + h - 0.4, z + b, 0.85, 0.78, 0.85, 0x8c745c, {
        yaw: R() * 0.5,
        jit: 0.05,
      });
    w.box(x, TY + 0.35, z + 1.5, 1.2, 0.1, 0.8, 0x8c745c);
    w.box(x, TY + 0.18, z + 1.5, 0.9, 0.3, 0.5, 0x6f5b49);
    w.box(x - 0.3, TY + 0.47, z + 1.5, 0.16, 0.16, 0.16, 0x4c86b6);
    bulbs.push(new V3(x, TY + 1.95, z));
    const p = person(
      n % 2
        ? { robe: 1, top: 0x76685e, pants: 0x55493f, hijab: 0xc9bba9 }
        : { top: 0x8f8172, pants: 0x5d5249 },
    );
    p.position.set(x + 1.1, TY, z + 1.8);
    p.rotation.y = -2.4;
    under.add(p);
    if (n % 3 === 0) {
      const c = person({ child: 1, s: 0.66, top: 0xb9a188, pants: 0x6e6054 });
      c.position.set(x - 1.3, TY, z + 2);
      c.rotation.y = 2.6;
      under.add(c);
    }
  });
  /* a painted board over every passage, naming the next exit that way */
  {
    const sm = {},
      board = (e) => {
        if (sm[e]) return sm[e];
        const t = document.createElement('canvas');
        t.width = 512;
        t.height = 150;
        const g = t.getContext('2d');
        g.fillStyle = '#cdbfa9';
        g.fillRect(0, 0, 512, 150);
        g.strokeStyle = '#4a3d33';
        g.lineWidth = 7;
        g.strokeRect(6, 6, 500, 138);
        g.fillStyle = '#33291f';
        g.textAlign = 'center';
        g.font = 'bold 46px "Aref Ruqaa",serif';
        g.fillText(EN[e][1], 256, 60);
        g.font = 'bold 44px Gaegu,cursive';
        g.fillText('↑ ' + EN[e][0], 256, 122);
        const tx = new THREE.CanvasTexture(t);
        tx.colorSpace = THREE.SRGBColorSpace;
        return (sm[e] = new THREE.MeshBasicMaterial({
          map: tx,
          fog: false,
          color: 0xd8cfc2,
        }));
      },
      bg = new THREE.PlaneGeometry(1.9, 0.56),
      entAt = new Map(entCell.map((c, e) => [ck(...c), e]));
    for (const k of cells) {
      const [i, j] = k.split(',').map(Number),
        nb = NB.filter(([a, b]) => has(i + a, j + b)),
        w0 = wide(i, j);
      if (!w0 && nb.length < 3) continue;
      for (const [a, b] of nb) {
        if (wide(i + a, j + b)) continue;
        const seen = new Set([k]);
        let fr = [[i + a, j + b]],
          found = -1;
        seen.add(ck(i + a, j + b));
        while (fr.length && found < 0) {
          const nx = [];
          for (const [p, q] of fr) {
            const e = entAt.get(ck(p, q));
            if (e !== undefined && Math.max(Math.abs(p - i), Math.abs(q - j)) > 2) {
              found = e;
              break;
            }
            for (const [c, d] of NB) {
              const key = ck(p + c, q + d);
              if (cells.has(key) && !seen.has(key)) {
                seen.add(key);
                nx.push([p + c, q + d]);
              }
            }
          }
          fr = nx;
        }
        if (found < 0) continue;
        const m = new THREE.Mesh(bg, board(found));
        m.position.set((i + 0.5 + a * 0.47) * TC, TY + 1.98, (j + 0.5 + b * 0.47) * TC);
        m.rotation.y = Math.atan2(-a, -b);
        under.add(m);
      }
    }
  }
  for (const [b, w] of tb.values()) {
    const m = b.mesh(caveMat);
    m.castShadow = false;
    under.add(m);
    if (w.p.length) under.add(w.mesh());
  }
  const im = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff0c8 }),
    bulbs.length,
  );
  bulbs.forEach((p, i) => {
    im.setMatrixAt(i, _m.makeTranslation(p.x, p.y, p.z));
    im.setColorAt(i, _c.set(p.dead ? 0x2a231d : 0xffffff));
  });
  im.frustumCulled = false;
  under.add(im);
}
const corners = (x, z, r, f) =>
  f(x - r, z - r) || f(x + r, z - r) || f(x - r, z + r) || f(x + r, z + r);
const litBy = () => bulbs.some((q) => !q.dead && Math.hypot(q.x - P.p.x, q.z - P.p.z) < 7);
function tunnelMove(p, nx, nz, r) {
  const ok = (x, z) => {
    if (corners(x, z, r, (a, b) => !open(a, b))) return false;
    if (!P.cr && corners(x, z, r, isCrawl)) {
      if (!msgT) say('The roof has come down here. Crouch to crawl through.', 2.5);
      return false;
    }
    return true;
  };
  if (ok(nx, p.z)) p.x = nx;
  if (ok(p.x, nz)) p.z = nz;
}
/* routes: distance to a chosen exit, flooded outward from it */
let route = null;
function routeTo(e) {
  if (route && route.e === e) return route;
  const d = new Map([[ck(...entCell[e]), 0]]);
  let fr = [entCell[e]],
    n = 0;
  while (fr.length) {
    n++;
    const nx = [];
    for (const [i, j] of fr)
      for (const [a, b] of NB) {
        const k = ck(i + a, j + b);
        if (cells.has(k) && !d.has(k)) {
          d.set(k, n);
          nx.push([i + a, j + b]);
        }
      }
    fr = nx;
  }
  return (route = { e, d });
}
const nearEntIx = (x, z) => {
  let b = 0,
    bd = 1e9;
  ENT.forEach((e, i) => {
    const d = Math.hypot(e[0] - x, e[1] - z);
    if (d < bd) {
      bd = d;
      b = i;
    }
  });
  return b;
};
const chalkG = new THREE.BufferGeometry();
chalkG.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(
    [
      -0.12, 0, -0.5, 0.12, 0, -0.5, 0.12, 0, 0.1, -0.12, 0, 0.1, -0.36, 0, 0.1, 0.36, 0, 0.1, 0, 0,
      0.55,
    ],
    3,
  ),
);
chalkG.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5]);
chalkG.computeVertexNormals();
const chalk = Array.from({ length: 14 }, () => {
  const m = new THREE.Mesh(
    chalkG,
    new THREE.MeshBasicMaterial({
      color: 0x5fa3dc,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
      depthWrite: false,
    }),
  );
  m.visible = false;
  under.add(m);
  return m;
});
let routeLeft = 0;
function drawRoute() {
  for (const c of chalk) c.visible = false;
  routeLeft = 0;
  if (!P.under || !G.way) return;
  const e = nearEntIx(...G.way),
    { d } = routeTo(e);
  let i = ci(P.p.x),
    j = ci(P.p.z),
    n = d.get(ck(i, j));
  if (n === undefined) return;
  routeLeft = n * TC;
  for (let k = 0; k < chalk.length && n > 0; k++) {
    const s = NB.find(([a, b]) => d.get(ck(i + a, j + b)) === n - 1);
    if (!s) break;
    const m = chalk[k];
    m.visible = k > 0;
    m.scale.setScalar(0.75);
    m.position.set(
      (i + 0.5 + s[0] * 0.5) * TC,
      TY + (isFlood((i + 0.5) * TC, (j + 0.5) * TC) ? 0.3 : 0.13),
      (j + 0.5 + s[1] * 0.5) * TC,
    );
    m.rotation.y = Math.atan2(s[0], s[1]);
    i += s[0];
    j += s[1];
    n--;
  }
}
/* explored passages */
const TS = new Set();
function reveal(k, first) {
  if (TS.has(k)) return;
  TS.add(k);
  if (first) G.tun.push(k);
}
function explore() {
  const s = ck(ci(P.p.x), ci(P.p.z));
  if (!cells.has(s)) return;
  let fr = [[ci(P.p.x), ci(P.p.z)]],
    seen = new Set([s]);
  for (let n = 0; n < 6; n++) {
    const nx = [];
    for (const [i, j] of fr) {
      const k = ck(i, j);
      if (!TS.has(k)) {
        reveal(k, true);
        inkCell(i, j);
      }
      for (const [a, b] of NB) {
        const q = ck(i + a, j + b);
        if (cells.has(q) && !seen.has(q)) {
          seen.add(q);
          nx.push([i + a, j + b]);
        }
      }
    }
    fr = nx;
  }
}

/* ---------- sky, smoke, dust ---------- */
const skyM = new THREE.ShaderMaterial({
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
const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), skyM);
sky.renderOrder = -1;
scene.add(sky);
const smoke = [];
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
const DN = 260,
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

/* ---------- items ---------- */
const KEEP = [
  ['house key', 'You still carry the key. The lock is somewhere under the dust.'],
  ['photograph', 'Everyone is squinting into the sun. Everyone is there.'],
  ['school notebook', 'Half a page of sums, and a drawing of a fish.'],
  ['wooden bird', 'Grandfather carved it. One wing is chipped.'],
  ['spool of kite string', 'Enough string to reach the clouds, your sister said.'],
];
const ITEM = {
  food: ['can of beans', 0xa87b52],
  bread: ['bread', 0xc99a63],
  water: ['water', 0x6f9dc0],
  med: ['bandages', 0xf2ece2],
  bat: ['batteries', 0x5d544b],
  keep: ['', 0x4c86b6],
  pistol: ['pistol', 0x3f3830],
  rifle: ['rifle', 0x3f3830],
  grenade: ['grenade', 0x55573f],
  apple: ['apple', 0xb03a2e],
  dates: ['dates', 0x5d3a1a],
  cheese: ['cheese', 0xe7c86a],
  chocolate: ['chocolate', 0x4b2e1e],
  knife: ['knife', 0x9aa5b1],
  crowbar: ['crowbar', 0x8a7a5c],
};
const iG = {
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
const ringG = new THREE.RingGeometry(0.3, 0.34, 22).rotateX(-Math.PI / 2),
  ringM = new THREE.MeshBasicMaterial({
    color: 0x4c86b6,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
/* weapons can be found and carried, never fired: they are a burden to trade away or have buried */
const FOOD_KINDS = new Set(['food', 'bread', 'apple', 'dates', 'cheese', 'chocolate']);
const ARMS = {
    pistol: { rations: 2, seen: 1.12 },
    rifle: { rations: 4, seen: 1.3 },
    grenade: { rations: 1, seen: 1.08 },
    knife: { rations: 1, seen: 1.05 },
    crowbar: { rations: 2, seen: 1.1 },
  },
  ARM_KINDS = [
    'pistol',
    'rifle',
    'grenade',
    'knife',
    'crowbar',
    'pistol',
    'grenade',
    'knife',
    'crowbar',
    'rifle',
    'pistol',
    'grenade',
  ];
const armsN = () => Object.values(G.bag.arms).reduce((a, b) => a + b, 0),
  armsSeen = () =>
    Object.entries(G.bag.arms).reduce((v, [k, n]) => (n ? Math.max(v, ARMS[k].seen) : v), 1);
function bury() {
  const n = armsN();
  G.bag.arms = {};
  G.hope = clamp(G.hope + 5 * n, 0, 100);
  sfx('use');
  say('The old man takes them without a word. By morning they are under two metres of sand.', 6);
}
function trade() {
  let f = 0,
    w = 0;
  for (const [k, n] of Object.entries(G.bag.arms))
    for (let i = 0; i < n * ARMS[k].rations; i++) f <= w ? f++ : w++;
  const n = armsN();
  G.bag.arms = {};
  G.bag.food += f;
  G.bag.water += w;
  G.hope = clamp(G.hope - 4 * n, 1, 100);
  sfx('use');
  say(`${f} food, ${w} water. No questions asked. The others look away.`, 5);
}
let items = [];
function addItem(kind, x, y, z, u, ki = -1) {
  const g = new THREE.Group(),
    vis = iG[kind]();
  g.add(vis);
  const r = new THREE.Mesh(ringG, ringM);
  r.position.y = 0.06;
  g.add(r);
  g.position.set(x, y, z);
  (u ? under : surface).add(g);
  items.push({ kind, g, u, ki, r, y: y, ph: R() * 6 });
}
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const roll = () => {
  const t = Math.random();
  return t < 0.25
    ? 'food'
    : t < 0.42
      ? 'bread'
      : t < 0.6
        ? 'water'
        : t < 0.72
          ? 'apple'
          : t < 0.8
            ? 'dates'
            : t < 0.86
              ? 'cheese'
              : t < 0.92
                ? 'chocolate'
                : t < 0.96
                  ? 'bat'
                  : 'med';
};
function scatter(n) {
  const free = shuffle(
    spots.filter(
      (s) =>
        !items.some((i) => Math.hypot(i.g.position.x - s[0], i.g.position.z - s[1]) < 3) &&
        !solid(s[0], s[2] + 0.3, s[1]),
    ),
  );
  for (const s of free.slice(0, n)) addItem(roll(), s[0], s[2], s[1], false);
}
function setupItems(found) {
  for (const i of items) i.g.parent.remove(i.g);
  items = [];
  const ks = [
    [230, -400],
    [420, -440],
    [20, -120],
    [-250, 210],
    [-380, 430],
  ];
  KEEP.forEach((_, k) => {
    if (found.includes(k)) return;
    let b = spots[0],
      bd = 1e9;
    for (const s of spots) {
      const d = Math.hypot(s[0] - ks[k][0], s[1] - ks[k][1]);
      if (d < bd && !solid(s[0], s[2] + 0.3, s[1])) {
        bd = d;
        b = s;
      }
    }
    addItem('keep', b[0], b[2], b[1], false, k);
  });
  ARM_KINDS.forEach((k, i) => {
    if (G.armsTaken.includes(i)) return;
    const c = uSpots.filter((q) => entDist(q[0], q[1]) > 14 && !isCrawl(q[0], q[1])),
      q = c[Math.floor(((i + 0.5) / ARM_KINDS.length) * c.length)];
    if (q) addItem(k, q[0] + 0.5, TY + 0.03, q[1] + 0.4, true, i);
  });
  scatter(150);
  for (const s of shuffle([...uSpots]).slice(0, UB.loot))
    addItem(Math.random() < 0.35 ? 'bat' : roll(), s[0], TY + 0.03, s[1], true);
}

/* ---------- army ---------- */
const soldiers = [];
function node() {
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
const apc = new THREE.Group();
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
const A = { p: apc.position, tgt: null, from: null, yaw: 0, det: 0, tick: 0 };
const drone = new THREE.Group();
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
const beam = new THREE.Mesh(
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
const pool = new THREE.Mesh(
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
const D = { p: drone.position, tgt: new V3(), det: 0 };
function resetArmy() {
  for (const s of soldiers) {
    const ni =
        s.mate >= 0
          ? soldiers[s.mate].node
          : (() => {
              let q,
                k = 0;
              do q = node();
              while (
                ++k < 40 &&
                (ROAD[q].p.distanceTo(P.p) < 75 ||
                  soldiers.some((o) => o !== s && o.mate < 0 && o.p.distanceTo(ROAD[q].p) < 55))
              );
              return q;
            })(),
      n = ROAD[ni].p;
    s.p.set(n.x + (s.mate >= 0 ? 1.4 : 0), 0, n.z + (s.mate >= 0 ? 1.2 : 0));
    s.p.y = H(s.p.x, s.p.z);
    s.st = 'patrol';
    s.tgt = null;
    s.from = null;
    s.det = 0;
    s.stuck = 0;
    s.node = ni;
  }
  {
    let q,
      k = 0;
    do q = node();
    while (++k < 60 && (ROAD[q].p.distanceTo(P.p) < 90 || ROAD[q].p.distanceTo(P.p) > 260));
    A.node = q;
    A.p.copy(ROAD[q].p);
  }
  A.tgt = null;
  A.from = -1;
  A.det = 0;
  D.p.set(P.p.x + 70, 24, P.p.z + 20);
  D.tgt.copy(D.p);
  D.det = 0;
}
function nextNode(i, from) {
  const o = ROAD[i].n.filter((k) => !isCamp(ROAD[k].p.x, ROAD[k].p.z, SAFE + 3)),
    f = o.filter((k) => k !== from),
    l = f.length ? f : o.length ? o : ROAD[i].n;
  return l[(Math.random() * l.length) | 0];
}

/* ---------- state ---------- */
let G = null,
  mode = 'menu',
  last = 0,
  clockT = 0,
  fadeLock = false,
  msgT = 0,
  camYaw = 2.4,
  camPitch = 0.22,
  shake = 0,
  boomT = 20;
const P = {
  p: new V3(CAMPS[0][0], 0, CAMPS[0][1]),
  v: 0,
  yaw: 0,
  sp: 0,
  cr: false,
  crk: 0,
  under: false,
  ground: true,
  lan: false,
  det: 0,
  stepT: 0,
};
const keys = {},
  campPos = () => CAMPS[G.camp];
const dist2 = (p, c) => Math.hypot(p.x - c[0], p.z - c[1]);
function inSafe() {
  if (P.under) return false;
  return dist2(P.p, campPos()) < SAFE || (G.old >= 0 && dist2(P.p, CAMPS[G.old]) < SAFE);
}
const nightK = () => {
  const t = G ? G.time : 15;
  return t >= 6 ? ss(18.2, 20.3, t) : 1 - ss(4.8, 6, t);
};
function say(t, s = 4.5) {
  $('msg').textContent = t;
  $('msg').style.opacity = 1;
  msgT = s;
}
function fade(text, fn, hold = 900) {
  if (fadeLock) return;
  fadeLock = true;
  $('fade').textContent = text;
  $('fade').style.opacity = 1;
  setTimeout(() => {
    fn();
    setTimeout(() => {
      $('fade').style.opacity = 0;
      fadeLock = false;
    }, hold);
  }, 650);
}
function placeCamp() {
  const [x, z] = campPos();
  campG.position.set(x, H(x, z), z);
}
const sinceOct7 = () => {
  const d = new Date();
  return Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2023, 9, 7)) / 864e5,
  );
};
function newGame(s) {
  G = Object.assign(
    { tun: [], talk: [], hints: [], strikes: [], since: sinceOct7(), armsTaken: [] },
    s || {
      day: 1,
      time: 7,
      food: 80,
      water: 75,
      hp: 100,
      hope: 60,
      bat: 60,
      bag: { food: 1, water: 1, med: 0, keep: [] },
      pot: { food: 0, water: 0 },
      camp: 0,
      old: -1,
      known: [],
      seen: [],
      way: null,
    },
  );
  G.bag.arms ||= {};
  TS.clear();
  for (const k of G.tun) reveal(k);
  P.under = false;
  clearStrikes();
  endRaid();
  P.ride = false;
  endCart();
  cartT = 25;
  if (!G.dist || G.dist.day !== G.day) planDist();
  else endCrowd();
  drawUnder();
  P.lan = false;
  P.cr = false;
  P.det = 0;
  toCamp();
  placeCamp();
  setupItems(G.bag.keep);
  resetArmy();
  lastHud = '';
}
function toCamp() {
  P.ride = false;
  const [x, z] = campPos();
  P.under = false;
  P.p.set(x + 3.5, 0, z + 3.5);
  P.p.y = H(P.p.x, P.p.z);
  P.v = 0;
  P.yaw = Math.PI * 1.25;
  camYaw = P.yaw + Math.PI;
}
function save() {
  try {
    localStorage.setItem('dustkeeps2', JSON.stringify(G));
  } catch {}
}
function stored() {
  try {
    return JSON.parse(localStorage.getItem('dustkeeps2'));
  } catch {
    return null;
  }
}
function finish(win) {
  $('mapwrap').style.display = 'none';
  mode = 'end';
  document.exitPointerLock?.();
  document.body.classList.remove('playing');
  try {
    localStorage.removeItem('dustkeeps2');
  } catch {}
  $('menu').hidden = false;
  $('hud').hidden = true;
  document.body.classList.remove('dark');
  $('cont').hidden = true;
  $('start').textContent = 'Begin again';
  const k = G.bag.keep.length;
  $('menuText').textContent = win
    ? `Seven mornings. The road north is open for a few hours, and the camp begins to walk. You carry the youngest one's bag.${k ? ' In your own: ' + G.bag.keep.map((i) => KEEP[i][0]).join(', ') + '.' : ''}`
    : 'The pot stayed empty too long. One by one, families left to look for somewhere else. The kite is still flying.';
  $('menuSub').textContent = win
    ? k === 5
      ? 'Everything the dust kept, you brought back.'
      : `${k} of 5 keepsakes found.`
    : 'Share food and water at the pot each day to keep hope.';
}
let lootAway = 0;
function newDay() {
  if (
    G.raid !== G.day &&
    potN() > 0 &&
    (P.under || dist2(P.p, campPos()) > 60) &&
    Math.random() < RC.away
  ) {
    if (G.pot.food > 0) {
      G.pot.food--;
      lootAway = 1;
    } else {
      G.pot.water--;
      lootAway = 1;
    }
  } else if (raid && !raid.done)
    for (const l of looters)
      if (l.st === 'sneak' || l.st === 'steal') {
        if (G.pot.food > 0) G.pot.food--;
        else if (G.pot.water > 0) G.pot.water--;
      }
  const ok = G.pot.food >= 2 && G.pot.water >= 2;
  G.hope = clamp(G.hope + (ok ? 14 : -26), 0, 100);
  G.pot = { food: 0, water: 0 };
  const looted = lootAway;
  lootAway = 0;
  endRaid();
  const uneasy = armsN() > 0;
  if (uneasy) G.hope = clamp(G.hope - 6, 0, 100);
  G.day++;
  G.old = -1;
  if (G.hope <= 0) return finish(false);
  if (G.day > 7) return finish(true);
  let m = ok
    ? 'Everyone ate last night. Someone was singing.'
    : 'The pot was empty last night. Nobody complained, which was worse.';
  if (looted) m += ' Looters came to the pot while you were away.';
  if (uneasy) m += ' They know what is in your bag. Mothers keep their children away.';
  if (G.day === 3 || G.day === 5) {
    G.old = G.camp;
    G.camp++;
    placeCamp();
    m = 'Leaflets fell in the night: the safe zone has moved. Reach the blue kite before noon.';
  }
  planDist();
  if (G.dist)
    m += ` Food will be handed out near ${theSite().name}, ${DC.open}:00 to ${DC.close}:00.`;
  scatter(Math.max(0, 125 - items.filter((i) => !i.u).length));
  save();
  say(m, 9);
}
function caught() {
  if (fadeLock) return;
  sfx('caught');
  fade(
    'Hands on your collar. Shouting you do not understand. Hours later they let you go, with your bag almost empty.',
    () => {
      for (const k of ['food', 'water', 'med']) G.bag[k] = Math.floor(G.bag[k] / 2);
      G.hope = clamp(G.hope - 8, 5, 100);
      const armed = armsN() > 0;
      G.bag.arms = {};
      G.hp = Math.max(armed ? 15 : 25, G.hp - (armed ? 30 : 15));
      advance(armed ? 7 : 3);
      if (mode !== 'play') return;
      toCamp();
      resetArmy();
      P.det = 0;
    },
    3200,
  );
}
function collapse() {
  fade(
    'Your legs stop. A stranger carries you back to the kite.',
    () => {
      Object.assign(G.bag, { food: 0, water: 0, med: 0, arms: {} });
      G.hp = 45;
      G.food = Math.max(G.food, 35);
      G.water = Math.max(G.water, 35);
      G.hope = clamp(G.hope - 12, 5, 100);
      advance(4);
      if (mode !== 'play') return;
      toCamp();
      resetArmy();
    },
    2800,
  );
}
function advance(h) {
  const t0 = G.time;
  G.time += h;
  const crossed = (t0 < 6 && G.time >= 6) || G.time >= 30;
  if (G.time >= 24) G.time -= 24;
  if (crossed) newDay();
}
function sleep() {
  if (raid && !raid.done) return say('Not while they are in the camp.', 3);
  if (G.time > 6 && G.time < 17 && !P.under)
    return say('It is too bright to sleep. There is still time to search.');
  fade(
    !P.under && G.raid !== G.day && potN() > 0 && Math.random() < RC.wake
      ? 'A sound by the pot wakes you.'
      : P.under
        ? 'You sleep underground, where it is quiet.'
        : 'You sleep close to the others.',
    () => {
      if ($('fade').textContent.startsWith('A sound')) {
        const h = (26 - G.time + 24) % 24;
        if (G.time >= 17 || G.time < 2) {
          G.food = Math.max(8, G.food - h * 1.4);
          G.water = Math.max(8, G.water - h * 1.6);
          G.time = 2;
        }
        startRaid();
        return;
      }
      const left = (30 - G.time) % 24 || 24;
      const sk = P.under ? UB.sleep : 1;
      G.food = Math.max(8, G.food - left * 1.4 * sk);
      G.water = Math.max(8, G.water - left * 1.6 * sk);
      G.hp = clamp(G.hp + 35, 0, 100);
      G.time = 6;
      newDay();
    },
    1500,
  );
}
function use(k) {
  const b = G.bag;
  if (!b[k])
    return say({ food: 'No food left.', water: 'No water left.', med: 'No bandages left.' }[k], 2);
  b[k]--;
  if (k === 'food') G.food = clamp(G.food + 34, 0, 100);
  if (k === 'water') G.water = clamp(G.water + 36, 0, 100);
  if (k === 'med') G.hp = clamp(G.hp + 45, 0, 100);
  sfx('use');
}
function hunters(d) {
  return soldiers.some((s) => s.st === 'chase' && s.p.distanceTo(P.p) < d);
}
function nearest() {
  if (P.ride) return { label: 'Hop off', act: hopOff };
  if (dist?.shove > 0) return { label: 'Hold your place!', act: holdPlace };
  let best = null,
    bd = 1e9;
  const t = (x, y, z, r, label, act) => {
    const d = Math.hypot(P.p.x - x, P.p.z - z);
    if (d < r && Math.abs(P.p.y - y) < 1.6 && d < bd) {
      bd = d;
      best = { label, act };
    }
  };
  for (const i of items)
    if (i.u === P.under)
      t(
        i.g.position.x,
        i.g.position.y,
        i.g.position.z,
        1.9,
        'Take ' + (i.kind === 'keep' ? KEEP[i.ki][0] : ITEM[i.kind][0]),
        () => take(i),
      );
  if (raid && !raid.done && !P.under) {
    const [a, b] = campPos();
    t(
      a,
      H(a, b),
      b,
      2.7,
      bangCd > 0 ? 'Bang the pot (catch your breath)' : 'Bang the pot to wake the camp',
      bang,
    );
  }
  if (K && !P.under && !hunters(14))
    t(
      cart.position.x,
      cart.position.y,
      cart.position.z,
      4.6,
      `Hop on the cart to ${GEO.places[K.to][0]}`,
      hopOn,
    );
  distPrompt(t);
  ENT.forEach((e, k) => {
    if (dist2(P.p, e) < 2.4)
      t(
        e[0],
        P.under ? TY : H(...e),
        e[1],
        2.4,
        P.under
          ? `Climb out: ${EN[k][0]}${soldiers.some((s) => dist2(s.p, e) < 28) ? ' (boots above)' : ' (quiet above)'}`
          : `Climb down: ${EN[k][0]}`,
        () => tunnel(k),
      );
  });
  if (P.under)
    SHEL.forEach((q, n) => {
      t(q[0] + 1.1, TY, q[1] + 1.8, 2, 'Talk', () => talk(n));
      for (const [a, b] of [
        [-5.4, -5],
        [-5.4, 0],
        [5.4, -5],
        [5.4, 4.8],
      ])
        t(q[0] + a, TY, q[1] + b, 2, 'Rest until morning', sleep);
    });
  if (!P.under) {
    const [x, z] = campPos(),
      y = H(x, z);
    t(
      x,
      y,
      z,
      2.6,
      G.bag.food + G.bag.water
        ? `Share with the camp (pot: ${G.pot.food}/2 food, ${G.pot.water}/2 water)`
        : `The pot needs ${Math.max(0, 2 - G.pot.food)} food and ${Math.max(0, 2 - G.pot.water)} water`,
      share,
    );
    if (armsN()) {
      t(
        x - 4,
        y,
        z + 5.3,
        2.1,
        `Hand over ${armsN() === 1 ? 'the weapon' : 'the weapons'} to be buried (+hope)`,
        bury,
      );
      t(
        x + 2,
        y,
        z + 1.2,
        1.9,
        `Trade ${armsN() === 1 ? 'the weapon' : 'the weapons'} for rations (-hope)`,
        trade,
      );
    }
    t(x - 4.2, y, z + 3, 2.2, 'Drink from the tank', () => {
      if (G.tapDay === G.day) return say('The tank is dry until tomorrow.', 3);
      G.tapDay = G.day;
      G.water = clamp(G.water + 45, 0, 100);
      sfx('use');
    });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + 0.2,
        d = i % 2 ? 17 : 12.5;
      t(x + Math.cos(a) * d, y, z + Math.sin(a) * d, 2.8, 'Sleep until morning', sleep);
    }
  }
  return best;
}
function talk(n) {
  if (G.talk.includes(n))
    return say(
      [
        'Walk along the wall. It keeps you straight in the dark.',
        'Listen at the ladder before you climb.',
        'When the ground shakes, stand under the beams.',
      ][n % 3],
      4,
    );
  G.talk.push(n);
  const i = items.find((q) => q.kind === 'keep' && !G.hints.includes(q.ki));
  if (i) {
    G.hints.push(i.ki);
    let b,
      bd = 1e9;
    for (const p of GEO.places) {
      const d = Math.hypot(p[2] - i.g.position.x, p[3] - i.g.position.z);
      if (d < bd) {
        bd = d;
        b = p;
      }
    }
    say(`“I saw a ${KEEP[i.ki][0]} in the ruins by ${b[0]}. I will mark it on your map.”`, 7);
  } else {
    G.bag.food++;
    G.bag.water++;
    say('“Take this. You have far to go.”', 4);
  }
  sfx('take');
}
function share() {
  const b = G.bag;
  let n = 0;
  for (const k of ['food', 'water']) {
    while (b[k] > 0 && G.pot[k] < 2) {
      b[k]--;
      G.pot[k]++;
      n++;
    }
  }
  if (!n)
    return say(
      G.pot.food >= 2 && G.pot.water >= 2
        ? 'The pot is full enough for tonight.'
        : 'You have nothing the pot still needs.',
      3,
    );
  sfx('use');
  if (G.pot.food >= 2 && G.pot.water >= 2) say('Enough for everyone tonight.');
  else say('Thank you, little one.', 3);
}
function take(i) {
  i.g.parent.remove(i.g);
  items.splice(items.indexOf(i), 1);
  sfx('take');
  if (i.kind === 'keep') {
    G.bag.keep.push(i.ki);
    G.hope = clamp(G.hope + 12, 0, 100);
    say(KEEP[i.ki][1], 7);
  } else if (ARMS[i.kind]) {
    G.bag.arms[i.kind] = (G.bag.arms[i.kind] || 0) + 1;
    G.armsTaken.push(i.ki);
    say(`A ${i.kind}. Heavier than it looks. Soldiers will notice it, and so will the camp.`, 6);
  } else if (i.kind === 'bat') {
    G.bat = clamp(G.bat + UB.battery, 0, 100);
    say('The lantern is brighter.', 2);
  } else G.bag[FOOD_KINDS.has(i.kind) ? 'food' : i.kind]++;
}
function tunnel(k) {
  if (!P.under && hunters(9)) return say('Too close. They would see where you went.', 3);
  const down = !P.under;
  fade(
    down ? `Down into the dark, under ${EN[k][0]}` : EN[k][0],
    () => {
      P.under = down;
      P.p.set(ENT[k][0], down ? TY : H(...ENT[k]) + 0.2, ENT[k][1] + (down ? 0.9 : 1.9));
      P.v = 0;
      if (down) {
        P.lan = G.bat > 0;
        P.det = 0;
        for (const s of soldiers) {
          s.det = 0;
          if (s.st !== 'patrol') {
            s.st = 'search';
            s.t = 6;
          }
        }
      }
      if (!G.known.includes(k)) G.known.push(k);
      if (down) explore();
    },
    700,
  );
}

/* ---------- food distribution ---------- */
const DC = {
  open: 8,
  close: 15,
  step: 4.2,
  ahead: 7,
  stock: 10,
  breakUp: 0.4,
  waves: 2,
  perWave: 7,
};
let dist = null;
const crowd = [];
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
const parcels = Array.from({ length: 8 }, () => {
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
const slotRing = new THREE.Mesh(
  ringG,
  new THREE.MeshBasicMaterial({ color: 0x2f78c0, side: THREE.DoubleSide, depthWrite: false }),
);
slotRing.scale.setScalar(1.9);
slotRing.visible = false;
surface.add(slotRing);
const siteOpen = () => G.dist && !G.dist.done && G.time >= DC.open && G.time < DC.close;
const theSite = () => SITES[G.dist.site];
const slotAt = (q, i) => {
  const a = 2.6 + i * 1.15;
  return [q.x + q.dx * a - q.ox * 0.15, q.z + q.dz * a - q.oz * 0.15];
};
function planDist() {
  const o = SITES.map((q, i) => i).filter((i) => SITES[i].camp === G.camp);
  G.dist = o.length
    ? {
        day: G.day,
        site: o[G.day % o.length],
        type: G.day % 2 ? 'line' : 'rush',
        done: false,
        got: 0,
      }
    : null;
  endCrowd();
}
function endCrowd() {
  dist = null;
  for (const c of crowd) {
    c.g.visible = false;
    c.st = 'idle';
  }
  for (const p of parcels) {
    p.on = false;
    p.g.visible = false;
  }
  slotRing.visible = false;
}
function startDist() {
  const q = theSite();
  dist = {
    q,
    phase: G.dist.type === 'line' ? 'line' : 'gather',
    t: 0,
    queue: [],
    me: -1,
    stock: DC.stock,
    wave: 0,
    shove: 0,
    shoveT: 7,
    off: 0,
    count: 4,
    broke: Math.random() < DC.breakUp ? 3 + ((Math.random() * 3) | 0) : -1,
    served: 0,
    small: null,
  };
  crowd.forEach((c, i) => {
    c.g.visible = true;
    c.st = 'wait';
    c.has = false;
    if (dist.phase === 'line' && i < DC.ahead) {
      const [x, z] = slotAt(q, i);
      c.p.set(x, 0, z);
      dist.queue.push(c);
      c.st = 'queue';
    } else {
      const a = i * 2.4,
        d = 8 + (i % 4) * 1.6;
      c.p.set(
        q.x + q.dx * (8 + Math.cos(a) * 5) - q.ox * (5 + Math.abs(Math.sin(a)) * 4),
        0,
        q.z + q.dz * (8 + Math.cos(a) * 5) - q.oz * (5 + Math.abs(Math.sin(a)) * 4),
      );
    }
    c.p.y = H(c.p.x, c.p.z);
  });
  say(
    dist.phase === 'line'
      ? 'A line has formed. Join it and keep your place.'
      : 'No line today. They will throw the parcels down. Be quick.',
    5,
  );
}
const blend = () =>
  dist &&
  dist.phase !== 'done' &&
  !P.under &&
  Math.hypot(P.p.x - dist.q.x, P.p.z - dist.q.z) < 24 &&
  P.sp < 4.4;
function walkTo(c, x, z, sp, dt) {
  const dx = x - c.p.x,
    dz = z - c.p.z,
    d = Math.hypot(dx, dz);
  if (d < 0.12) {
    c.sp = lerp(c.sp, 0, dt * 9);
    return d;
  }
  let a = Math.atan2(dx, dz) - c.yaw;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  c.yaw += clamp(a, -dt * 9, dt * 9);
  const v = Math.min(sp, d / dt);
  c.p.x += (dx / d) * v * dt;
  c.p.z += (dz / d) * v * dt;
  pushOut(c.p, 0.25, 0.55, 1.1);
  c.sp = sp;
  return d;
}
function joinLine() {
  dist.me = dist.queue.length;
  dist.queue.push('me');
  dist.off = 0;
  say('Stay on the blue ring as the line moves.', 3.5);
}
function holdPlace() {
  dist.shove = 0;
  sfx('use');
  say('You hold your place.', 2);
}
function grant(f, w) {
  G.bag.food += f;
  G.bag.water += w;
  G.dist.got += f + w;
  sfx('take');
}
function breakLine() {
  say('The line breaks. Everyone runs. Get there first!', 4);
  sfx('alert');
  dist.phase = 'gather';
  dist.count = 1.6;
  dist.queue = [];
  dist.me = -1;
  dist.shove = 0;
  dist.wave = DC.waves - 1;
  for (const c of crowd) if (c.st === 'queue') c.st = 'wait';
}
function dropWave() {
  dist.phase = 'rush';
  dist.wave++;
  dist.t = 0;
  const q = dist.q,
    lim = Math.min(DC.perWave, Math.max(2, crowd.filter((c) => c.kid && !c.has).length - 1));
  let n = 0;
  for (const p of parcels) {
    if (n >= lim) break;
    for (let k = 0; k < 25; k++) {
      const a = rr2(-9, 15),
        b = rr2(2.5, 10),
        x = q.x + q.dx * a - q.ox * b,
        z = q.z + q.dz * a - q.oz * b;
      if (!solid(x, H(x, z) + 0.3, z) && inPoly(x, z)) {
        p.on = true;
        p.g.visible = true;
        p.p.set(x, H(x, z), z);
        p.food = n % 2 === 0;
        n++;
        break;
      }
    }
  }
  for (const c of crowd)
    if (c.kid && !c.has) {
      c.st = 'race';
      c.go = rr2(0.15, 1.1);
      c.tgtP = null;
    }
  burst(400, 0.3, 0.4);
}
function finishDist() {
  if (dist.phase === 'done') return;
  dist.phase = 'done';
  dist.t = 0;
  G.dist.done = true;
  slotRing.visible = false;
  const left = crowd.filter((c) => c.kid && !c.has && c.g.visible);
  if (left.length) {
    left.sort((a, b) => a.g.scale.x - b.g.scale.x);
    dist.small = left[0];
    left[0].st = 'small';
  }
  for (const c of crowd) if (c.st !== 'small') c.st = 'leave';
  say(
    G.dist.got
      ? `You got away with ${G.dist.got} ${G.dist.got === 1 ? 'ration' : 'rations'}.`
      : 'All gone. Tomorrow, come earlier.',
    4,
  );
}
function giveSmall() {
  const k = G.bag.food > 0 ? 'food' : 'water';
  G.bag[k]--;
  G.hope = clamp(G.hope + 7, 0, 100);
  dist.small.st = 'leave';
  dist.small.has = true;
  dist.small = null;
  say('The little one looks at it for a long time before running off.', 5);
  sfx('use');
}
function distPrompt(t) {
  if (!dist || P.under) return null;
  if (dist.shove > 0) return { label: 'Hold your place!', act: holdPlace };
  if (dist.phase === 'line' && dist.me < 0 && dist.queue.length < 13) {
    const [x, z] = slotAt(dist.q, dist.queue.length);
    t(
      x,
      H(x, z),
      z,
      3.2,
      `Join the line (${dist.queue.length} ahead, ${dist.stock} parcels left)`,
      joinLine,
    );
  }
  if (dist.small && G.bag.food + G.bag.water > 0)
    t(dist.small.p.x, dist.small.p.y, dist.small.p.z, 2, 'Share with the little one', giveSmall);
  return null;
}
function updDist(dt) {
  if (!G.dist) return;
  const q = theSite(),
    d = Math.hypot(P.p.x - q.x, P.p.z - q.z);
  if (!dist) {
    if (siteOpen() && !P.under && d < 46) startDist();
    return;
  }
  if (fadeLock && d > 60) {
    G.dist.done = true;
    return endCrowd();
  }
  if (dist.phase !== 'done' && G.time >= DC.close && G.time < DC.close + 1) finishDist();
  if (dist.phase === 'line') {
    dist.t += dt;
    if (dist.t > DC.step) {
      dist.t = 0;
      const f = dist.queue[0];
      if (f === 'me') {
        if (Math.hypot(P.p.x - slotAt(q, 0)[0], P.p.z - slotAt(q, 0)[1]) < 2.4) {
          grant(1, 1);
          if (dist.stock > 4) grant(1, 0);
          dist.queue.shift();
          dist.me = -1;
          dist.stock--;
          say('A parcel, pressed into your hands.', 3);
          return finishDist();
        }
      } else if (f) {
        f.has = true;
        f.st = 'leave';
        dist.queue.shift();
        dist.stock--;
        dist.served++;
        if (dist.me > 0) dist.me--;
      }
      const fr = crowd.find((c) => c.st === 'wait' && c.kid);
      if (fr && dist.queue.length < 10) {
        fr.st = 'queue';
        dist.queue.push(fr);
      }
      if (dist.served === dist.broke) return breakLine();
      if (dist.stock <= 0 || (!dist.queue.length && !crowd.some((c) => c.st === 'wait')))
        return finishDist();
    }
    if (dist.me >= 0) {
      const [x, z] = slotAt(q, dist.me);
      slotRing.visible = true;
      slotRing.position.set(x, H(x, z) + 0.09, z);
      dist.off = Math.hypot(P.p.x - x, P.p.z - z) > 2.1 ? dist.off + dt : 0;
      if (dist.off > 3.2) {
        dist.queue.splice(dist.me, 1);
        dist.me = -1;
        say('You lost your place.', 3);
        slotRing.visible = false;
        dist.shove = 0;
      } else {
        if (dist.shove > 0) {
          dist.shove -= dt;
          if (dist.shove <= 0 && dist.me + 1 < dist.queue.length) {
            const b = dist.queue[dist.me + 1];
            dist.queue[dist.me + 1] = 'me';
            dist.queue[dist.me] = b;
            dist.me++;
            say('Someone slips in front of you.', 2.5);
          }
        } else {
          dist.shoveT -= dt;
          if (dist.shoveT < 0) {
            dist.shoveT = rr2(5, 9);
            if (dist.me > 0 && dist.me + 1 < dist.queue.length) {
              dist.shove = 1.9;
              say(
                TOUCH
                  ? 'A bigger kid leans in. Tap to hold your place!'
                  : 'A bigger kid leans in. Press E to hold your place!',
                1.9,
              );
              ping(240, 0.12, 0.25);
            }
          }
        }
      }
    } else slotRing.visible = false;
    dist.queue.forEach((c, i) => {
      if (c === 'me') return;
      const [x, z] = slotAt(q, i);
      if (walkTo(c, x, z, 1.8, dt) < 0.15) c.yaw = Math.atan2(-q.dx, -q.dz);
    });
  }
  if (dist.phase === 'gather') {
    const o = dist.count;
    dist.count -= dt;
    if (Math.ceil(o) !== Math.ceil(dist.count) && dist.count > 0) {
      say(dist.count > 2.9 ? 'They are opening the truck…' : dist.count > 1 ? 'Ready…' : 'Now!', 1);
      ping(330, 0.1, 0.2);
    }
    if (dist.count <= 0) dropWave();
  }
  if (dist.phase === 'rush') {
    dist.t += dt;
    if (dist.t > 22) for (const p of parcels) p.on = p.g.visible = false;
    for (const p of parcels)
      if (p.on && Math.hypot(P.p.x - p.p.x, P.p.z - p.p.z) < 0.95 && !P.under) {
        p.on = p.g.visible = false;
        grant(p.food ? 1 : 0, p.food ? 0 : 1);
        say(p.food ? 'Food!' : 'Water!', 1.2);
      }
    for (const c of crowd)
      if (c.st === 'race') {
        c.go -= dt;
        if (c.go > 0) {
          c.sp = 0;
          continue;
        }
        if (!c.tgtP || !c.tgtP.on) {
          let b = null,
            bd = 1e9;
          for (const p of parcels)
            if (p.on) {
              const e =
                Math.hypot(p.p.x - c.p.x, p.p.z - c.p.z) *
                (0.8 + hash(crowd.indexOf(c), parcels.indexOf(p) + dist.wave * 9) * 0.5);
              if (e < bd) {
                bd = e;
                b = p;
              }
            }
          c.tgtP = b;
          c.go = b ? rr2(0, 0.3) : 0;
        }
        if (c.tgtP) {
          if (walkTo(c, c.tgtP.p.x, c.tgtP.p.z, c.top, dt) < 0.75 && c.tgtP.on) {
            c.tgtP.on = c.tgtP.g.visible = false;
            c.has = true;
            c.st = 'leave';
          }
        } else c.sp = 0;
      }
    if (!parcels.some((p) => p.on)) {
      if (dist.wave < DC.waves && crowd.some((c) => c.kid && !c.has)) {
        dist.phase = 'gather';
        dist.count = 3.4;
        for (const c of crowd) if (c.st === 'race') c.st = 'wait';
        say('One more load!', 2);
      } else finishDist();
    }
  }
  for (const c of crowd) {
    if (!c.g.visible) continue;
    if (c.st === 'leave') {
      walkTo(
        c,
        c.p.x + q.dx * 20 * (crowd.indexOf(c) % 2 ? 1 : -1) - q.ox * 9,
        c.p.z + q.dz * 20 * (crowd.indexOf(c) % 2 ? 1 : -1) - q.oz * 9,
        c.has ? 3.4 : 1.6,
        dt,
      );
      if (Math.hypot(c.p.x - q.x, c.p.z - q.z) > 55 || !inPoly(c.p.x, c.p.z)) c.g.visible = false;
    } else if (c.st === 'wait' || c.st === 'small') {
      c.sp = lerp(c.sp, 0, dt * 9);
      c.yaw =
        c.st === 'small'
          ? Math.atan2(P.p.x - c.p.x, P.p.z - c.p.z)
          : Math.atan2(q.x - c.p.x, q.z - c.p.z);
    }
    if (c.st !== 'leave')
      for (const o of crowd)
        if (o !== c && o.g.visible && o.st !== 'leave') {
          const ex = c.p.x - o.p.x,
            ez = c.p.z - o.p.z,
            e = Math.hypot(ex, ez);
          if (e < 0.55 && e > 0.01) {
            c.p.x += (ex / e) * (0.55 - e) * 0.5;
            c.p.z += (ez / e) * (0.55 - e) * 0.5;
          }
        }
    if (!P.under) {
      const ex = P.p.x - c.p.x,
        ez = P.p.z - c.p.z,
        e = Math.hypot(ex, ez);
      if (e < 0.6 && e > 0.01) {
        const k = (0.6 - e) * (c.st === 'race' ? 0.75 : 0.4);
        P.p.x += (ex / e) * k;
        P.p.z += (ez / e) * k;
        c.p.x -= (ex / e) * k * 0.4;
        c.p.z -= (ez / e) * k * 0.4;
      }
    }
    c.p.y = lerp(c.p.y, floorAt(c.p, 0.6), 1 - Math.exp(-dt * 12));
    c.g.rotation.y = c.yaw;
    animate(c.g, c.sp, dt);
    if ((c.st === 'race' && c.sp > 2) || c.has) {
      c.g.userData.A.forEach((a) => (a.rotation.x = c.has ? -1.2 : a.rotation.x));
    }
  }
  if (dist.phase === 'done') {
    dist.t += dt;
    if (d > 75 || dist.t > 60) endCrowd();
  } else if (d > 110) {
    G.dist.done = true;
    endCrowd();
    say('By now the food will be gone.', 3);
  }
}

/* ---------- donkey cart ---------- */
const KC = { gap: [70, 140], speed: 5.2, from: 6, to: 20, wait: 14, hunger: 0.5, seen: 0.5 };
const cart = new THREE.Group(),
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
let K = null,
  cartT = 30,
  clop = 0;
const PLN = GEO.places.map((p) => nearRoad(p[2], p[3]));
function roadPath(a, b) {
  const pv = new Map([[a, -1]]),
    q = [a];
  for (let k = 0; k < q.length; k++) {
    const n = q[k];
    if (n === b) break;
    for (const m of ROAD[n].n)
      if (!pv.has(m)) {
        pv.set(m, n);
        q.push(m);
      }
  }
  if (!pv.has(b)) return null;
  const o = [];
  for (let n = b; n !== -1; n = pv.get(n)) o.unshift(n);
  return o;
}
const pathLen = (p) => {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += ROAD[p[i]].p.distanceTo(ROAD[p[i - 1]].p);
  return l;
};
function pickTown(from, avoid) {
  const o = [];
  GEO.places.forEach((p, i) => {
    if (i === avoid || Math.hypot(ROAD[PLN[i]].p.x - p[2], ROAD[PLN[i]].p.z - p[3]) > 75) return;
    const q = roadPath(from, PLN[i]);
    if (q) {
      const l = pathLen(q);
      if (l > 95) o.push([l, i, q]);
    }
  });
  o.sort((a, b) => a[0] - b[0]);
  return o.length ? o[(Math.random() * Math.min(3, o.length)) | 0] : null;
}
function endCart() {
  if (P.ride) hopOff();
  K = null;
  cart.visible = false;
  cartT = rr2(...KC.gap);
}
function callCart() {
  const at = nearRoad(P.p.x, P.p.z);
  let here = -1,
    bd = 70;
  GEO.places.forEach((p, i) => {
    const d = Math.hypot(p[2] - P.p.x, p[3] - P.p.z);
    if (d < bd) {
      bd = d;
      here = i;
    }
  });
  const t = pickTown(at, here);
  if (!t) return false;
  let start = at,
    best = 0;
  for (const ahead of [false, true]) {
    if (best >= 55) break;
    best = 0;
    const pv = new Map([[at, [-1, 0]]]),
      q = [at];
    for (let k = 0; k < q.length; k++) {
      const n = q[k],
        dn = pv.get(n)[1];
      if (dn > best && dn < 150 && ROAD[n].p.distanceTo(ROAD[at].p) > 45) {
        best = dn;
        start = n;
      }
      for (const m of ROAD[n].n)
        if (!pv.has(m) && (ahead || !t[2].slice(1).includes(m))) {
          pv.set(m, [n, dn + ROAD[m].p.distanceTo(ROAD[n].p)]);
          q.push(m);
        }
    }
  }
  if (best < 55) return false;
  const pre = roadPath(start, at) || [at],
    path = pre.concat(t[2].slice(1));
  K = { path, i: 1, to: t[1], wait: 0, held: 0, st: 'go', sp: 0, yaw: 0 };
  const a = ROAD[path[0]].p,
    b = ROAD[path[1]].p;
  cart.position.set(a.x, H(a.x, a.z), a.z);
  K.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  cart.visible = true;
  return true;
}
function hopOn() {
  P.ride = true;
  P.cr = false;
  K.st = 'go';
  K.held = KC.wait;
  sfx('use');
  say(`“Up you get. I am going to ${GEO.places[K.to][0]}.”`, 4);
}
function hopOff() {
  P.ride = false;
  const s = Math.sin(K ? K.yaw : 0),
    c = Math.cos(K ? K.yaw : 1);
  for (const q of [-1, 1]) {
    const x = P.p.x + c * 1.9 * q,
      z = P.p.z - s * 1.9 * q;
    if (inPoly(x, z) && !solid(x, H(x, z) + 0.7, z)) {
      P.p.x = x;
      P.p.z = z;
      break;
    }
  }
  P.p.y = H(P.p.x, P.p.z);
  P.v = 0;
  P.sp = 0;
}
function seat() {
  const s = Math.sin(K.yaw),
    c = Math.cos(K.yaw);
  P.p.set(cart.position.x - s * 1.25, cart.position.y + 0.42, cart.position.z - c * 1.25);
  P.ground = true;
  P.v = 0;
}
function updCart(dt) {
  if (!K) {
    cartT -= dt;
    if (cartT < 0) {
      cartT = 20;
      if (!P.under && !fadeLock && G.time > KC.from && G.time < KC.to && callCart())
        cartT = rr2(...KC.gap);
    }
    return;
  }
  const cp = cart.position,
    d = Math.hypot(cp.x - P.p.x, cp.z - P.p.z);
  let want = K.st === 'go' ? KC.speed : 0;
  if (!P.ride && K.st === 'go' && d < 5.2 && !P.under && K.held < KC.wait) {
    want = 0;
    if (K.held === 0) say('A donkey cart slows down beside you.', 3);
    K.held += dt;
  }
  if (strike && !strike.hit && Math.hypot(strike.x - cp.x, strike.z - cp.z) < AS.reach + 14)
    want = 0;
  if (Math.hypot(A.p.x - cp.x, A.p.z - cp.z) < 9 && (K.block = (K.block || 0) + dt) < 5) want = 0;
  K.sp = lerp(K.sp, want, 1 - Math.exp(-dt * 2.2));
  if (K.st === 'go') {
    const t = ROAD[K.path[K.i]].p,
      dx = t.x - cp.x,
      dz = t.z - cp.z,
      q = Math.hypot(dx, dz);
    let a = Math.atan2(dx, dz) - K.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    K.yaw += a * (1 - Math.exp(-dt * 3));
    const v = Math.min(q, K.sp * dt);
    if (q > 0.01) {
      cp.x += (dx / q) * v;
      cp.z += (dz / q) * v;
    }
    if (q < 0.4 && ++K.i >= K.path.length) {
      K.st = 'stop';
      K.wait = 9;
      if (P.ride) {
        say(`${GEO.places[K.to][0]}. “This is as far as I go for now.”`, 5);
        hopOff();
      }
    }
  } else {
    K.wait -= dt;
    if (K.wait < 0) {
      const t = pickTown(K.path.at(-1), K.to);
      if (t) {
        K.path = t[2];
        K.i = 1;
        K.to = t[1];
        K.st = 'go';
        K.held = 0;
        K.block = 0;
      } else return endCart();
    }
  }
  const fx = Math.sin(K.yaw),
    fz = Math.cos(K.yaw);
  cp.y = lerp(cp.y, H(cp.x, cp.z), 1 - Math.exp(-dt * 9));
  cart.rotation.set(
    -Math.atan2(H(cp.x + fx, cp.z + fz) - H(cp.x - fx, cp.z - fz), 2),
    K.yaw,
    0,
    'YXZ',
  );
  for (const w of wheels) w.rotation.x += (K.sp * dt) / 0.55;
  K.ph = (K.ph || 0) + K.sp * dt * 2.3;
  dlegs.forEach(
    (l, i) =>
      (l.rotation.x =
        Math.sin(K.ph + (i % 4 === 0 || i % 4 === 3 ? 0 : Math.PI) + (i > 3 ? 0.8 : 0)) *
        0.55 *
        Math.min(1, K.sp / 2)),
  );
  clop -= dt * K.sp;
  if (clop < 0 && K.sp > 0.6) {
    clop = 1.1;
    if (d < 35 && !P.under) burst(1700, 0.2 * (1 - d / 35), 0.06, 'bandpass');
  }
  if (P.ride) seat();
  else {
    const mx = P.p.x - cp.x,
      mz = P.p.z - cp.z,
      al = mx * fx + mz * fz,
      ac = mx * fz - mz * fx;
    if (!P.under && Math.abs(al) < 2.9 && Math.abs(ac) < 1.25) {
      const k = (1.25 - Math.abs(ac)) * Math.sign(ac || 1);
      P.p.x += fz * k;
      P.p.z -= fx * k;
    }
    if (d > 190) endCart();
  }
}

/* ---------- looters ---------- */
const RC = {
  chance: 0.5,
  wake: 0.45,
  shout: 0.22,
  shoutR: 13,
  shoutCd: 2.5,
  bang: 0.34,
  bangR: 18,
  bangCd: 5.5,
  nervous: 0.015,
  calm: 0.03,
  light: 0.14,
  lightR: 11,
  steal: 5,
  away: 0.35,
};
let raid = null,
  raidCheck = 0,
  shoutCd = 0,
  bangCd = 0;
const looters = [0, 1, 2].map(() => {
  const g = person({ top: 0x4b443d, pants: 0x3d3731, hijab: 0x3a342f, s: 1.06 });
  g.visible = false;
  surface.add(g);
  return { g, p: g.position, yaw: 0, sp: 0, st: 'off', nerve: 1, t: 0, grab: 0 };
});
const potN = () => G.pot.food + G.pot.water,
  isNight = () => G.time >= 21 || G.time < 4.5;
function endRaid() {
  raid = null;
  for (const l of looters) {
    l.st = 'off';
    l.g.visible = false;
  }
}
function startRaid() {
  G.raid = G.day;
  const [x, z] = campPos(),
    n = G.day > 3 ? 3 : 2,
    a0 = Math.random() * 6.283;
  raid = { n, stole: 0, fled: 0 };
  looters.forEach((l, i) => {
    if (i >= n) return;
    const a = a0 + i * 1.5 + Math.random() * 0.5;
    l.p.set(x + Math.cos(a) * 29, 0, z + Math.sin(a) * 29);
    l.p.y = H(l.p.x, l.p.z);
    l.st = 'sneak';
    l.nerve = 1;
    l.t = 0;
    l.grab = 0;
    l.sp = 0;
    l.side = 0;
    l.last = undefined;
    l.g.visible = true;
  });
  say(
    `Someone is creeping toward the pot. ${TOUCH ? 'Shout, shine the lamp at them, or bang the pot.' : 'Shout with G, shine your lantern with F, or bang the pot.'}`,
    6,
  );
  sfx('alert');
}
function spook(l, k) {
  if (l.st !== 'sneak' && l.st !== 'steal') return;
  l.nerve -= k;
  if (l.nerve <= 0) {
    l.st = 'flee';
    l.t = 0;
    raid.fled++;
  }
}
function shout() {
  if (shoutCd > 0 || P.under) return;
  shoutCd = RC.shoutCd;
  ping(620, 0.16, 0.3);
  ping(780, 0.13, 0.35, 0.12);
  if (!raid) {
    say('“Hey!”', 1.2);
    if (!inSafe())
      for (const s of soldiers)
        if (s.st === 'patrol' && s.p.distanceTo(P.p) < 30) {
          s.st = 'look';
          s.tgt = P.p.clone();
          s.t = 10;
        }
    return;
  }
  say('“Get away from there!”', 1.6);
  for (const l of looters) if (l.p.distanceTo(P.p) < RC.shoutR) spook(l, RC.shout);
}
function bang() {
  if (bangCd > 0) return;
  bangCd = RC.bangCd;
  for (const d of [0, 0.16, 0.32]) {
    burst(2600, 0.3, 0.18);
    ping(310, 0.2, 0.5, d);
    ping(823, 0.09, 0.4, d);
  }
  say('The whole camp stirs.', 1.8);
  raid.awake = true;
  for (const l of looters) if (l.p.distanceTo(P.p) < RC.bangR) spook(l, RC.bang);
}
function updRaid(dt) {
  shoutCd -= dt;
  bangCd -= dt;
  const [x, z] = campPos(),
    pd = dist2(P.p, [x, z]);
  if (!raid) {
    raidCheck -= dt;
    if (raidCheck < 0) {
      raidCheck = 6;
      if (isNight() && G.raid !== G.day && potN() > 0 && !P.under && pd < 45 && !fadeLock) {
        if (G.raidRoll !== G.day) {
          G.raidRoll = G.day;
          if (Math.random() < RC.chance) raidCheck = 6 + Math.random() * 50;
          else G.raid = G.day;
        } else startRaid();
      }
    }
    return;
  }
  let active = 0;
  for (const l of looters) {
    if (l.st === 'off') continue;
    l.grab -= dt;
    const d = l.p.distanceTo(P.p);
    if (l.st === 'sneak' || l.st === 'steal') {
      active++;
      if (P.lan && !P.under && d < RC.lightR) {
        let a = Math.atan2(l.p.x - P.p.x, l.p.z - P.p.z) - P.yaw;
        a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
        if (a < 0.6) spook(l, RC.light * dt);
      }
      if (raid.awake) spook(l, RC.nervous * dt);
      l.nerve = Math.min(1, l.nerve + RC.calm * dt);
      if (d < 1.3 && l.grab < 0 && !fadeLock) {
        l.grab = 4;
        const ex = (P.p.x - l.p.x) / (d || 1),
          ez = (P.p.z - l.p.z) / (d || 1);
        P.p.x += ex * 1.2;
        P.p.z += ez * 1.2;
        const k = G.bag.food ? 'food' : G.bag.water ? 'water' : '';
        if (k) G.bag[k]--;
        G.hp = Math.max(10, G.hp - 5);
        say(
          k
            ? `He shoves you aside and grabs your ${k}. Keep your distance.`
            : 'He shoves you aside. Keep your distance.',
          3,
        );
      }
    }
    if (l.st === 'sneak') {
      const q = looters.indexOf(l) * 2.1;
      const gx = x + Math.cos(q) * 1.3,
        gz = z + Math.sin(q) * 1.3,
        left = Math.hypot(gx - l.p.x, gz - l.p.z);
      l.t += dt;
      l.ck = (l.ck || 0) - dt;
      if (l.ck < 0) {
        l.ck = 1.2;
        if (l.last !== undefined && l.last - left < 0.5 && !l.side) {
          l.side = 1.6;
          l.sd = (l.tries = (l.tries || 0) + 1) % 4 < 2 ? 1 : -1;
        }
        l.last = left;
      }
      if (l.t > 45) {
        l.st = 'flee';
        l.t = 0;
      }
      if (l.side > 0) {
        l.side -= dt;
        if (l.side <= 0) l.side = 0;
        const a = Math.atan2(gx - l.p.x, gz - l.p.z) + l.sd * 1.45;
        walkTo(l, l.p.x + Math.sin(a) * 3, l.p.z + Math.cos(a) * 3, 1.8, dt);
      } else if (walkTo(l, gx, gz, 1.6, dt) < 0.5) {
        l.st = 'steal';
        l.t = 0;
      }
    } else if (l.st === 'steal') {
      l.sp = 0;
      l.yaw = Math.atan2(x - l.p.x, z - l.p.z);
      l.t += dt;
      if (l.t > RC.steal) {
        if (G.pot.food > 0) G.pot.food--;
        else if (G.pot.water > 0) G.pot.water--;
        raid.stole++;
        l.st = 'flee';
        l.t = 0;
        say('They took from the pot.', 2.5);
      }
    } else if (l.st === 'flee') {
      l.t += dt;
      const a = Math.atan2(l.p.x - x, l.p.z - z);
      walkTo(l, l.p.x + Math.sin(a) * 9, l.p.z + Math.cos(a) * 9, 5.2, dt);
      if (l.t > 9 || dist2(l.p, [x, z]) > 48) {
        l.st = 'off';
        l.g.visible = false;
      }
    }
    l.p.y = lerp(l.p.y, floorAt(l.p, 0.6), 1 - Math.exp(-dt * 12));
    l.g.rotation.y = l.yaw;
    animate(l.g, l.sp, dt, l.st === 'sneak' ? 0.45 : l.st === 'steal' ? 0.7 : 0);
  }
  if (raid.awake)
    folk.forEach((p, i) => {
      p.rotation.y +=
        dt * (i % 2 ? 0.8 : -0.8) * Math.max(0, 1 - (raid.wt = (raid.wt || 0) + dt / 6) * 0.4);
    });
  if (!active && !raid.done) {
    raid.done = true;
    if (!raid.stole) {
      G.hope = clamp(G.hope + 6, 0, 100);
      say('They are gone. The pot is safe. (+6 hope)', 4);
    } else {
      G.hope = clamp(G.hope - 3 * raid.stole, 1, 100);
      say(`${raid.stole} ${raid.stole > 1 ? 'rations' : 'ration'} gone from the pot.`, 4);
    }
  }
  if (looters.every((l) => l.st === 'off')) endRaid();
}

/* ---------- air strikes ---------- */
const AS = { gap: [75, 150], night: 0.75, warn: 7, lethal: 9, reach: 24 };
let strike = null,
  strikeT = 60,
  jet = null,
  blasts = [],
  craters = [];
const blastL = new THREE.PointLight(0xffd9a0, 0, 90, 1.3);
scene.add(blastL);
{
  jet = new THREE.Group();
  const c = part(new THREE.ConeGeometry(0.9, 9, 6).rotateX(Math.PI / 2), 0x4a443d, jet),
    w = part(new THREE.BoxGeometry(7, 0.15, 2.2), 0x4a443d, jet, 0, 0, -1.2);
  part(new THREE.BoxGeometry(0.15, 1.6, 1.4), 0x4a443d, jet, 0, 0.8, -3.6);
  jet.visible = false;
  surface.add(jet);
}
const BP = Array.from({ length: 30 }, () => {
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
const DB = Array.from({ length: 26 }, () => {
  const m = part(new THREE.DodecahedronGeometry(0.3, 0), 0x8c7d6c, surface);
  m.visible = false;
  m.userData.v = new V3();
  return m;
});
const craterM = new THREE.MeshBasicMaterial({
  map: puff,
  color: 0x2e2620,
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -3,
});
function strikeSpot(near) {
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * 6.283,
      d = near ? rr2(12, 26) : rr2(34, 100),
      x = P.p.x + Math.cos(a) * d,
      z = P.p.z + Math.sin(a) * d;
    if (inPoly(x, z) && BD(x, z) > 8 && !isCamp(x, z, SAFE + AS.reach + 4) && !nearEnt(x, z, 7))
      return [x, z];
  }
  return null;
}
const rr2 = (a, b) => a + Math.random() * (b - a);
function callStrike(x, z) {
  strike = { x, z, t: AS.warn, dir: Math.random() * 6.283 };
  const first = !G.struck;
  G.struck = true;
  if (!P.under)
    say(
      first
        ? 'IAF jets overhead. Get to cover, get underground, and stay away from the red circle on the map.'
        : 'Jets overhead. Take cover.',
      first ? 6 : 3.5,
    );
  jetSound();
}
function jetSound() {
  if (!AC) return;
  const s = AC.createBufferSource();
  s.buffer = AC.nb;
  s.loop = true;
  const f = AC.createBiquadFilter(),
    g = AC.createGain(),
    t = AC.currentTime,
    v = P.under ? 0.12 : 0.55;
  f.type = 'bandpass';
  f.frequency.setValueAtTime(250, t);
  f.frequency.exponentialRampToValueAtTime(1500, t + AS.warn - 0.6);
  f.frequency.exponentialRampToValueAtTime(180, t + AS.warn + 3);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(v, t + AS.warn - 0.5);
  g.gain.exponentialRampToValueAtTime(0.001, t + AS.warn + 3);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + AS.warn + 3.2);
}
function addCrater(x, z) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(6.5, 24).rotateX(-Math.PI / 2), craterM),
    pa = m.geometry.attributes.position;
  for (let i = 0; i < pa.count; i++) pa.setY(i, H(x + pa.getX(i), z + pa.getZ(i)) + 0.1);
  surface.add(m);
  craters.push(m);
  if (craters.length > 12) {
    const o = craters.shift();
    surface.remove(o);
    o.geometry.dispose();
  }
}
function clearStrikes() {
  for (const m of craters) {
    surface.remove(m);
    m.geometry.dispose();
  }
  craters = [];
  blasts = [];
  strike = null;
  jet.visible = false;
  for (const s of BP) s.visible = false;
  for (const m of DB) m.visible = false;
  blastL.intensity = 0;
  strikeT = rr2(...AS.gap);
  for (const [x, z] of G.strikes) addCrater(x, z);
}
function explode(x, z) {
  const gy = H(x, z),
    d = Math.hypot(P.p.x - x, P.p.z - z);
  blasts = [{ x, z, y: gy, t: 0 }];
  addCrater(x, z);
  G.strikes.push([Math.round(x), Math.round(z)]);
  if (G.strikes.length > 12) G.strikes.shift();
  for (const m of DB) {
    const a = Math.random() * 6.283,
      v = rr2(3, 11);
    m.visible = true;
    m.scale.setScalar(rr2(0.4, 1.7));
    m.position.set(x, gy + 0.6, z);
    m.userData.v.set(Math.cos(a) * v, rr2(7, 18), Math.sin(a) * v);
  }
  const go = () => {
    burst(P.under ? 55 : 95, 1, 3.4);
    if (!P.under && d < 70) burst(900, 0.35 * (1 - d / 70), 0.5, 'bandpass');
  };
  if (d > 8) setTimeout(go, d * 6);
  else go();
  shake = Math.max(shake, (P.under ? 0.3 : 0.5) * Math.max(0.12, 1 - d / 85));
  for (const i of [...items])
    if (!i.u && i.kind !== 'keep' && Math.hypot(i.g.position.x - x, i.g.position.z - z) < 5) {
      i.g.parent.remove(i.g);
      items.splice(items.indexOf(i), 1);
    }
  for (const q of soldiers)
    if (Math.hypot(q.p.x - x, q.p.z - z) < 45 && q.st !== 'chase') {
      q.st = 'look';
      q.tgt = ROAD[nearRoad(q.p.x, q.p.z)].p.clone();
      q.t = 8;
    }
  if (fadeLock || inSafe()) return;
  if (P.under) {
    if (d < 16) {
      G.hp -= 10 * (1 - d / 16) + 3;
      if (P.lan) {
        P.lan = false;
        say('The blast above puts out your lantern. Relight it with F.', 4);
      }
    } else if (d < 60) say('A strike above. Dust pours from the ceiling.', 3);
    return;
  }
  if (d < AS.reach) {
    let k = 1 - Math.max(0, d - AS.lethal) / (AS.reach - AS.lethal);
    eyeV.set(x, gy + 1.6, z);
    kv.set(P.p.x, P.p.y + 0.7, P.p.z);
    const cover = !sight(eyeV, kv);
    k *= cover ? 0.35 : 1;
    k *= P.cr ? 0.65 : 1;
    G.hp -= 85 * k;
    say(
      cover ? 'The wall takes most of it. Your ears ring.' : 'The ground hits you. Your ears ring.',
      3.5,
    );
    ping(3100, 0.06, 2.6);
  }
}
function updStrike(dt) {
  if (!fadeLock && !strike) {
    strikeT -= dt * (1 + (1 / AS.night - 1) * nightK());
    if (strikeT < 0) {
      strikeT = rr2(...AS.gap);
      const s = strikeSpot(Math.random() < 0.25 && !inSafe());
      if (s) callStrike(...s);
    }
  }
  if (strike) {
    strike.t -= dt;
    const q = strike.t * 55;
    jet.visible = strike.t < 3 && strike.t > -2.5;
    jet.position.set(
      strike.x - Math.sin(strike.dir) * q,
      H(strike.x, strike.z) + 62,
      strike.z - Math.cos(strike.dir) * q,
    );
    jet.rotation.y = strike.dir;
    if (strike.t <= 0 && !strike.hit) {
      strike.hit = true;
      explode(strike.x, strike.z);
    }
    if (strike.t < -2.5) {
      strike = null;
      jet.visible = false;
    }
  }
  const b = blasts[0];
  if (b) {
    b.t += dt;
    blastL.position.set(b.x, b.y + 5, b.z);
    blastL.intensity = P.under ? 0 : 900 * Math.exp(-b.t * 6);
    BP.forEach((s, i) => {
      const u = i / BP.length,
        ring = i < 12,
        a = i * 2.4,
        k = Math.min(1, b.t / 9);
      s.visible = k < 1;
      if (ring) {
        const q = 3 + 17 * (1 - Math.exp(-b.t * 1.6));
        s.position.set(b.x + Math.cos(a) * q, b.y + 1 + k * 2, b.z + Math.sin(a) * q);
        s.scale.setScalar(5 + k * 13);
      } else {
        const hgt = 1 + (u - 0.4) * 44 * (1 - Math.exp(-b.t * 1.3)) * (0.35 + 0.65 * u);
        s.position.set(
          b.x + Math.cos(a) * (1.5 + u * 4) + k * 6,
          b.y + hgt,
          b.z + Math.sin(a) * (1.5 + u * 4),
        );
        s.scale.setScalar(8 + u * 7 + k * 13);
      }
      s.material.color.set(0x7a6a5c).lerp(_c.set(0xfff0d8), Math.exp(-b.t * 5));
      s.material.opacity = 1 - k * k;
    });
    if (b.t > 9) blasts = [];
  }
  for (const m of DB)
    if (m.visible) {
      const v = m.userData.v;
      v.y -= 16 * dt;
      m.position.addScaledVector(v, dt);
      m.rotation.x += dt * 6;
      m.rotation.z += dt * 4;
      if (m.position.y < H(m.position.x, m.position.z) - 0.3 && v.y < 0) m.visible = false;
    }
}

/* ---------- audio ---------- */
let AC, wind, buzz, droneO, master;
function audio() {
  if (AC) {
    AC.resume();
    return;
  }
  try {
    AC = new AudioContext();
  } catch {
    return;
  }
  master = AC.createGain();
  master.gain.value = 0.7;
  master.connect(AC.destination);
  const nb = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate),
    d = nb.getChannelData(0);
  let l = 0;
  for (let i = 0; i < d.length; i++) {
    l = l * 0.97 + (Math.random() * 2 - 1) * 0.03;
    d[i] = l * 6;
  }
  AC.nb = nb;
  const s = AC.createBufferSource();
  s.buffer = nb;
  s.loop = true;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 420;
  wind = AC.createGain();
  wind.gain.value = 0.12;
  s.connect(f).connect(wind).connect(master);
  s.start();
  droneO = AC.createOscillator();
  droneO.type = 'sawtooth';
  droneO.frequency.value = 118;
  const df = AC.createBiquadFilter();
  df.type = 'lowpass';
  df.frequency.value = 620;
  buzz = AC.createGain();
  buzz.gain.value = 0;
  droneO.connect(df).connect(buzz).connect(master);
  droneO.start();
}
function burst(fr, g, len, type = 'lowpass') {
  if (!AC) return;
  const s = AC.createBufferSource();
  s.buffer = AC.nb;
  s.loop = true;
  const f = AC.createBiquadFilter();
  f.type = type;
  f.frequency.value = fr;
  const a = AC.createGain(),
    t = AC.currentTime;
  a.gain.setValueAtTime(g, t);
  a.gain.exponentialRampToValueAtTime(0.0005, t + len);
  s.connect(f).connect(a).connect(master);
  s.start(t, Math.random() * 2);
  s.stop(t + len);
}
function ping(f, g, len, del = 0) {
  if (!AC) return;
  const o = AC.createOscillator(),
    a = AC.createGain(),
    t = AC.currentTime + del;
  o.frequency.value = f;
  o.type = 'triangle';
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + 0.02);
  a.gain.exponentialRampToValueAtTime(0.0005, t + len);
  o.connect(a).connect(master);
  o.start(t);
  o.stop(t + len);
}
function sfx(k) {
  if (k === 'take') {
    ping(440, 0.12, 0.4);
    ping(587, 0.1, 0.5, 0.09);
  }
  if (k === 'use') ping(330, 0.12, 0.35);
  if (k === 'alert') {
    ping(196, 0.2, 0.6);
    ping(185, 0.2, 0.7, 0.06);
  }
  if (k === 'caught') burst(180, 1, 1.2);
}

/* ---------- input ---------- */
const canvas = $('c');
let dragging = false;
addEventListener('keydown', (e) => {
  if (mode !== 'play') return;
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = 1;
  if (fadeLock) return;
  press(e.code);
});
function press(code) {
  const e = { code };
  if (e.code === 'KeyE') {
    const n = nearest();
    if (n) n.act();
  }
  if (e.code === 'KeyC' && !P.ride) {
    if (P.cr && P.under && corners(P.p.x, P.p.z, 0.42, isCrawl)) say('No room to stand.', 2);
    else P.cr = !P.cr;
  }
  if (e.code === 'KeyG') shout();
  if (e.code === 'KeyF') {
    if (G.bat <= 0) say('The lantern is dead. Find batteries.', 3);
    else P.lan = !P.lan;
  }
  if (e.code === 'Digit1') use('food');
  if (e.code === 'Digit2') use('water');
  if (e.code === 'Digit3') use('med');
  if (e.code === 'KeyM' || e.code === 'Tab') {
    toggleMap();
  }
  if (e.code === 'Space' && P.ground && !P.under && !P.ride) {
    P.v = 5.4;
    P.ground = false;
  }
}
addEventListener('keyup', (e) => (keys[e.code] = 0));
addEventListener('blur', () => {
  for (const k in keys) keys[k] = 0;
  JOY.x = JOY.y = 0;
});
function lock() {
  try {
    const r = canvas.requestPointerLock?.();
    r?.catch?.(() => {});
  } catch {}
}
canvas.addEventListener('mousedown', () => {
  if (mode === 'play' && !TOUCH) {
    dragging = true;
    if (!mapOpen()) lock();
  }
});
addEventListener('mouseup', () => (dragging = false));
addEventListener('mousemove', (e) => {
  if (mode !== 'play' || !(document.pointerLockElement || dragging)) return;
  camYaw -= e.movementX * 0.0026;
  camPitch = clamp(camPitch + e.movementY * 0.0022, -0.45, 1.15);
});
/* ---------- touch controls ---------- */
const TOUCH =
  matchMedia('(pointer:coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer:fine)').matches) ||
  /[?&]touch\b/.test(location.search);
const JOY = { x: 0, y: 0 };
if (TOUCH) {
  document.body.classList.add('touch');
  $('mapHelp').textContent = 'Tap to set a marker, tap it again to clear.';
  $('touch').hidden = false;
  document.querySelector('.keys').innerHTML =
    '<span style="grid-column:1/-1">Left stick: walk and turn. Drag anywhere else to look around. Tap the blue button for actions, and the bag items to eat, drink or heal.</span>';
  const st = $('stick'),
    kn = $('knob');
  let sid = null;
  const mv = (e) => {
    const b = st.getBoundingClientRect(),
      R = b.width / 2,
      dx = e.clientX - b.left - R,
      dy = e.clientY - b.top - R,
      l = Math.hypot(dx, dy),
      k = Math.min(1, l / (R * 0.8)) / (l || 1);
    JOY.x = dx * k;
    JOY.y = dy * k;
    const c = Math.min(l, R * 0.8) / (l || 1);
    kn.style.transform = `translate(${dx * c}px,${dy * c}px)`;
  };
  st.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sid = e.pointerId;
    try {
      st.setPointerCapture(sid);
    } catch {}
    mv(e);
  });
  st.addEventListener('pointermove', (e) => {
    if (e.pointerId === sid) mv(e);
  });
  const up = (e) => {
    if (e.pointerId !== sid) return;
    sid = null;
    JOY.x = JOY.y = 0;
    kn.style.transform = '';
  };
  st.addEventListener('pointerup', up);
  st.addEventListener('pointercancel', up);
  const looks = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    looks.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener('pointermove', (e) => {
    const l = looks.get(e.pointerId);
    if (!l || mode !== 'play') return;
    camYaw -= (e.clientX - l[0]) * 0.0065;
    camPitch = clamp(camPitch + (e.clientY - l[1]) * 0.005, -0.45, 1.15);
    l[0] = e.clientX;
    l[1] = e.clientY;
  });
  const lu = (e) => looks.delete(e.pointerId);
  canvas.addEventListener('pointerup', lu);
  canvas.addEventListener('pointercancel', lu);
  for (const b of document.querySelectorAll('.tb'))
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (mode !== 'play' || (fadeLock && b.dataset.k !== 'KeyM')) return;
      const k = b.dataset.k;
      if (k === 'Run') {
        keys.ShiftLeft = !keys.ShiftLeft;
        b.classList.toggle('on', !!keys.ShiftLeft);
      } else press(k);
      if (navigator.vibrate && navigator.userActivation?.hasBeenActive)
        try {
          navigator.vibrate(12);
        } catch {}
    });
  $('prompt').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (mode === 'play' && !fadeLock) press('KeyE');
  });
  $('bag').addEventListener('pointerdown', (e) => {
    const t = e.target.closest('[data-u]');
    if (t && mode === 'play' && !fadeLock) {
      e.preventDefault();
      press(t.dataset.u);
    }
  });
  $('mapClose').onclick = (e) => {
    e.stopPropagation();
    toggleMap();
  };
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
}
function syncTouch() {
  if (!TOUCH) return;
  $('tbCrouch').classList.toggle('on', !!P.cr);
  $('tbLamp').classList.toggle('on', !!P.lan);
  $('tbRun').classList.toggle('on', !!keys.ShiftLeft);
}
function begin(s) {
  audio();
  if (TOUCH) {
    document.body.classList.add('playing');
    try {
      document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    } catch {}
  }
  newGame(s);
  mode = 'play';
  $('menu').hidden = true;
  $('hud').hidden = false;
  lock();
  say(
    s ? 'Another day.' : 'The pot is empty. Bring back two food and two water before you sleep.',
    7,
  );
}
$('start').onclick = () => begin();
$('cont').onclick = () => begin(stored());
$('cont').hidden = !stored();

/* ---------- update ---------- */
const eyeV = new V3(),
  kv = new V3();
let lastHud = '';
let edgeT = 0;
function edge() {
  if (clockT > edgeT) {
    edgeT = clockT + 8;
    say(
      sea(P.p.x, P.p.z) > -6
        ? 'The sea. There is nowhere to go from here.'
        : 'The fence. Nobody passes.',
      3,
    );
  }
}
function updPlayer(dt) {
  const jf = Math.abs(JOY.y) > 0.12 ? -JOY.y : 0,
    js = Math.abs(JOY.x) > 0.18 ? JOY.x * Math.min(1, Math.abs(JOY.x) * 1.3) : 0;
  const f = P.ride
      ? 0
      : clamp(
          jf + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0),
          -1,
          1,
        ),
    s = clamp(
      js + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
      -1,
      1,
    );
  const turn = s * (P.cr ? 1.7 : 2.3);
  P.turn = lerp(P.turn || 0, turn, 1 - Math.exp(-dt * 12));
  camYaw -= P.turn * dt;
  const mx = -Math.sin(camYaw) * f,
    mz = -Math.cos(camYaw) * f,
    l = Math.abs(f),
    blind = P.under && !P.lan && !litBy(),
    run = (keys.ShiftLeft || keys.ShiftRight) && !P.cr && f > 0 && !blind,
    weak = G.food <= 0 || G.water <= 0 ? 0.75 : 1,
    sp =
      l > 0.05
        ? Math.min(1, l * 1.25) *
          (P.cr ? 1.7 : run ? 5.6 : 3.2) *
          weak *
          (G.bag.arms.rifle ? 0.9 : 1) *
          (blind ? UB.dark : 1) *
          (f < 0 ? 0.65 : 1)
        : 0;
  P.blind = blind;
  P.sp = lerp(P.sp, sp, 1 - Math.exp(-dt * 10));
  if (l > 0.05) {
    P.mx = mx / l;
    P.mz = mz / l;
  }
  {
    let d = camYaw + Math.PI - P.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    P.yaw += d * (1 - Math.exp(-dt * 14));
  }
  const sub = Math.ceil(dt / 0.02) || 1,
    h = dt / sub;
  for (let k = 0; k < sub; k++) {
    const wet = P.under && isFlood(P.p.x, P.p.z) ? 0.55 : 1,
      dx = (P.mx || 0) * P.sp * h * wet,
      dz = (P.mz || 0) * P.sp * h * wet;
    if (P.ride) seat();
    else if (P.under) {
      tunnelMove(P.p, P.p.x + dx, P.p.z + dz, 0.4);
      P.p.y = TY + 0.02;
    } else {
      const can = (x, z) => inPoly(x, z) && FD(x, z) > 1.2 && sea(x, z) < -1;
      if (can(P.p.x + dx, P.p.z)) P.p.x += dx;
      else edge();
      if (can(P.p.x, P.p.z + dz)) P.p.z += dz;
      else edge();
      const ht = P.cr ? 0.85 : 1.25;
      pushOut(P.p, 0.3, 0.55, ht);
      P.v -= 15 * h;
      const oy = P.p.y;
      P.p.y += P.v * h;
      if (P.v > 0)
        for (const o of near(P.p.x, P.p.z))
          if (
            o.y0 >= oy + ht - 0.1 &&
            o.y0 < P.p.y + ht &&
            Math.abs(lx(o, P.p.x, P.p.z)) < o.hx &&
            Math.abs(lz(o, P.p.x, P.p.z)) < o.hz
          ) {
            P.v = 0;
            P.p.y = oy;
          }
      const fl = floorAt({ x: P.p.x, y: oy, z: P.p.z }, 0.55);
      if (P.p.y <= fl + (P.v <= 0 && P.ground ? 0.35 : 0)) {
        if (P.v < -11) G.hp -= (-P.v - 11) * 6;
        P.p.y = P.p.y < fl ? lerp(P.p.y, fl, 0.5) : fl;
        if (fl - P.p.y < 0.02) P.p.y = fl;
        P.v = 0;
        P.ground = true;
      } else P.ground = false;
    }
  }
  P.crk = lerp(P.crk, P.cr ? 1 : 0, 1 - Math.exp(-dt * 9));
  slung.visible = !!G.bag.arms.rifle;
  kid.position.copy(P.p);
  kid.rotation.y = P.yaw;
  animate(kid, Math.max(P.sp, P.ride ? 0 : Math.abs(P.turn) * 0.5), dt, P.crk);
  if (P.ride) kid.userData.L.forEach((l) => (l.rotation.x = -1.4));
  P.stepT -= dt * P.sp;
  if (P.stepT < 0 && P.ground && P.sp > 0.5) {
    P.stepT = 1.5;
    burst(
      P.under ? (isFlood(P.p.x, P.p.z) ? 2200 : 700) : 1300,
      P.cr ? 0.05 : run ? 0.28 : 0.14,
      0.12,
      'bandpass',
    );
  }
  const tr =
      (dt / 60) *
      (P.ride ? KC.hunger : P.under ? UB.hunger * (isFlood(P.p.x, P.p.z) ? UB.wade : 1) : 1),
    bat0 = G.bat;
  G.food = clamp(G.food - tr * (run && l ? 7.5 : 5), 0, 100);
  G.water = clamp(G.water - tr * (run && l ? 9 : 6), 0, 100);
  if (G.food <= 0 || G.water <= 0) G.hp -= dt * 0.9;
  else if (inSafe()) G.hp = clamp(G.hp + dt * 0.8, 0, 100);
  if (G.hp <= 0 && !fadeLock) collapse();
  if (P.lan) {
    G.bat -= dt * (P.under ? UB.lantern : 0.28);
    if (bat0 >= 20 && G.bat < 20) say('The lantern is fading. Find batteries, or a way out.', 4);
    if (G.bat <= 0) {
      G.bat = 0;
      P.lan = false;
      say('The lantern goes out.', 3);
    }
  }
}
function visRange(base) {
  const nk = nightK();
  return (
    base *
    (P.ride ? KC.seen : 1) *
    armsSeen() *
    lerp(1, 0.62, nk) *
    (P.cr ? 0.55 : 1) *
    (P.lan && !P.under ? 1 + nk * 0.7 : 1)
  );
}
function canSee(from, yaw, range, half, eh) {
  if (P.under || inSafe() || blend()) return 0;
  const dx = P.p.x - from.x,
    dz = P.p.z - from.z,
    d = Math.hypot(dx, dz);
  if (d > range) return 0;
  let a = Math.atan2(dx, dz) - yaw;
  a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  if (a > half && d > 2.2) return 0;
  eyeV.set(from.x, from.y + eh, from.z);
  kv.set(P.p.x, P.p.y + (P.cr ? 0.55 : 1), P.p.z);
  return sight(eyeV, kv) ? 1.25 - d / range : 0;
}
function alert(r) {
  for (const s of soldiers)
    if (s.p.distanceTo(P.p) < r && s.st === 'patrol') {
      s.st = 'look';
      s.tgt = P.p.clone();
      s.t = 14;
    }
}
function steer(s, t, sp, dt) {
  const dx = t.x - s.p.x,
    dz = t.z - s.p.z,
    d = Math.hypot(dx, dz);
  if (d < 0.05) return d;
  let w = Math.atan2(dx, dz) + (s.side || 0);
  let a = w - s.yaw;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  s.yaw += clamp(a, -dt * 4.5, dt * 4.5);
  const ox = s.p.x,
    oz = s.p.z;
  s.p.x += Math.sin(s.yaw) * sp * dt;
  s.p.z += Math.cos(s.yaw) * sp * dt;
  pushOut(s.p, 0.35, 0.8, 1.6);
  for (const c of [campPos(), G.old >= 0 ? CAMPS[G.old] : null])
    if (c) {
      const q = dist2(s.p, c);
      if (q < SAFE + 3) {
        s.p.x = c[0] + ((s.p.x - c[0]) / q) * (SAFE + 3);
        s.p.z = c[1] + ((s.p.z - c[1]) / q) * (SAFE + 3);
      }
    }
  const mv = Math.hypot(s.p.x - ox, s.p.z - oz);
  if (mv < sp * dt * 0.35) {
    s.stuck += dt;
    if (s.stuck > 0.5 && !s.side) s.side = (Math.random() < 0.5 ? -1 : 1) * 1.3;
  } else {
    s.stuck = Math.max(0, s.stuck - dt * 0.6);
    if (s.stuck < 0.1) s.side = 0;
  }
  s.p.y = lerp(s.p.y, floorAt(s.p, 0.8), 1 - Math.exp(-dt * 12));
  return d;
}
function updArmy(dt) {
  let mx = 0;
  for (const s of soldiers) {
    const d = Math.hypot(s.p.x - P.p.x, s.p.z - P.p.z);
    let sp = 0;
    s.tick -= dt;
    if (s.tick < 0) {
      s.tick = 0.14;
      s.see = d < 45 ? canSee(s.p, s.yaw, visRange(s.st === 'chase' ? 34 : 26), 0.95, 1.6) : 0;
      if (!s.see && s.st === 'patrol' && !P.under && !inSafe() && d < 13 && P.sp > 4.4) {
        s.st = 'look';
        s.tgt = P.p.clone();
        s.t = 7;
      }
    }
    if (fadeLock) s.see = 0;
    s.det = clamp(s.det + (s.see ? dt * s.see * 1.25 : -dt * 0.3));
    if (d < 60) mx = Math.max(mx, s.det);
    if (s.see && s.det >= 1 && s.st !== 'chase') {
      s.st = 'chase';
      sfx('alert');
      say('They have seen you. Run!', 2.5);
      for (const o of soldiers)
        if (o !== s && o.p.distanceTo(s.p) < 22 && o.st !== 'chase') {
          o.st = 'look';
          o.tgt = P.p.clone();
          o.t = 10;
        }
    } else if (s.see && s.det > 0.45 && s.st === 'patrol') {
      s.st = 'look';
      s.tgt = P.p.clone();
      s.t = 6;
    }
    if (s.st === 'chase') {
      if (s.see) {
        s.tgt = P.p.clone();
        s.t = 5;
      }
      s.t -= dt;
      sp = 4.8;
      const q = steer(s, s.tgt, sp, dt);
      if (q < 0.8) sp = 0;
      if (d < 1.35 && s.see && !P.under && !inSafe()) caught();
      if (s.t < 0 || P.under || inSafe()) {
        s.st = 'search';
        s.t = 6;
        s.det = 0.4;
      }
    } else if (s.st === 'look') {
      sp = 2.6;
      s.t -= dt;
      if ((s.tgt && steer(s, s.tgt, sp, dt) < 1.2) || s.t < 0 || s.stuck > 3) {
        s.st = 'search';
        s.t = 5;
      }
    } else if (s.st === 'search') {
      s.t -= dt;
      s.yaw += Math.sin(clockT * 1.4 + s.mate) * dt * 1.3;
      if (s.t < 0) {
        s.st = 'patrol';
        s.stuck = 0;
        s.node = nearRoad(s.p.x, s.p.z);
        s.from = -1;
        s.tgt = ROAD[s.node].p.clone();
      }
    } else {
      if (!s.tgt || (s.mate < 0 && Math.hypot(s.tgt.x - s.p.x, s.tgt.z - s.p.z) < 2)) {
        if (s.mate >= 0) {
          const m = soldiers[s.mate];
          s.tgt = m.p.clone();
        } else {
          const n = nextNode(s.node, s.from);
          s.from = s.node;
          s.node = n;
          s.tgt = ROAD[n].p.clone();
        }
      }
      if (s.mate >= 0) {
        const m = soldiers[s.mate];
        s.tgt.set(
          m.p.x - Math.cos(m.yaw) * 1.6 - Math.sin(m.yaw) * 1.5,
          0,
          m.p.z + Math.sin(m.yaw) * 1.6 - Math.cos(m.yaw) * 1.5,
        );
        const q = Math.hypot(s.tgt.x - s.p.x, s.tgt.z - s.p.z);
        if (q > 0.8) {
          sp = q > 4 ? 2.6 : 1.5;
          steer(s, s.tgt, sp, dt);
        } else s.yaw = lerp(s.yaw, m.yaw, dt * 2);
      } else {
        sp = 1.45;
        steer(s, s.tgt, sp, dt);
      }
      if (s.stuck > 5) {
        s.stuck = 0;
        s.side = 0;
        if (d > 55 && !s.see) {
          const n = s.mate >= 0 ? soldiers[s.mate].p : ROAD[s.node].p;
          s.p.set(n.x, H(n.x, n.z), n.z);
        } else if (s.mate < 0) {
          s.node = nearRoad(s.p.x, s.p.z);
          s.from = -1;
          s.tgt = ROAD[s.node].p.clone();
        }
      }
    }
    s.g.rotation.y = s.yaw;
    s.g.visible = d < 150;
    if (s.g.visible) animate(s.g, sp, dt);
  }
  // armoured vehicle keeps to the roads
  if (!A.tgt || Math.hypot(A.tgt.x - A.p.x, A.tgt.z - A.p.z) < 1.5) {
    const n = nextNode(A.node, A.from);
    A.from = A.node;
    A.node = n;
    A.tgt = ROAD[n].p;
  }
  {
    const dx = A.tgt.x - A.p.x,
      dz = A.tgt.z - A.p.z,
      q = Math.hypot(dx, dz) || 1;
    let a = Math.atan2(dx, dz) - A.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    A.yaw += clamp(a, -dt * 1.3, dt * 1.3);
    const d = A.p.distanceTo(P.p),
      halt = (d < 10 && !P.under) || A.det > 0.5;
    if (Math.abs(a) < 0.4 && !halt) {
      A.p.x += (dx / q) * 4.2 * dt;
      A.p.z += (dz / q) * 4.2 * dt;
    }
    A.p.y = H(A.p.x, A.p.z);
    apc.rotation.y = A.yaw;
    A.tick -= dt;
    if (A.tick < 0) {
      A.tick = 0.2;
      A.see = canSee(A.p, A.yaw, visRange(32), 0.6, 2.4);
    }
    A.det = clamp(A.det + (A.see && !fadeLock ? dt * A.see : -dt * 0.3));
    mx = Math.max(mx, A.det);
    if (A.det >= 1) {
      alert(75);
      A.det = 0.8;
      if (!msgT) say('The vehicle has spotted you. Soldiers are coming.', 2.5);
    }
    if (!P.under && d < 4 && !fadeLock) {
      const px = (P.p.x - A.p.x) / d,
        pz = (P.p.z - A.p.z) / d;
      const X = A.p.x + px * 4,
        Z = A.p.z + pz * 4;
      if (inPoly(X, Z)) {
        P.p.x = X;
        P.p.z = Z;
      }
    }
  }
  // drone
  const nk = nightK();
  if (Math.hypot(D.tgt.x - D.p.x, D.tgt.z - D.p.z) < 3) {
    const a = Math.random() * 6.3,
      r = 20 + Math.random() * 70;
    D.tgt.set(P.p.x + Math.cos(a) * r, 24, P.p.z + Math.sin(a) * r);
  }
  {
    const dx = D.tgt.x - D.p.x,
      dz = D.tgt.z - D.p.z,
      q = Math.hypot(dx, dz) || 1,
      sp = 4.2;
    D.p.x += (dx / q) * sp * dt;
    D.p.z += (dz / q) * sp * dt;
    for (const c of [campPos()]) {
      const k = dist2(D.p, c);
      if (k < SAFE + 9 && k > 0) {
        D.p.x = c[0] + ((D.p.x - c[0]) / k) * (SAFE + 9);
        D.p.z = c[1] + ((D.p.z - c[1]) / k) * (SAFE + 9);
        D.tgt.set(c[0] + ((D.p.x - c[0]) / k) * 70, 24, c[1] + ((D.p.z - c[1]) / k) * 70);
      }
    }
    const gy = H(D.p.x, D.p.z);
    D.p.y = gy + 22 + Math.sin(clockT * 1.3) * 0.4;
    pool.position.set(D.p.x, gy + 0.4, D.p.z);
    beam.material.opacity = 0.06 + nk * 0.13;
    pool.material.opacity = 0.1 + nk * 0.22;
    drone.rotation.y += dt * 0.3;
    const hd = Math.hypot(D.p.x - P.p.x, D.p.z - P.p.z),
      sees = hd < 5.4 && !P.under && !inSafe() && !roofed(P.p) && !fadeLock;
    D.det = clamp(D.det + (sees ? dt * 0.85 : -dt * 0.35));
    mx = Math.max(mx, D.det);
    if (D.det >= 1) {
      D.det = 0.6;
      alert(90);
      sfx('alert');
      say('The drone has found you. Get under something.', 3);
    }
    if (buzz)
      buzz.gain.setTargetAtTime(
        P.under ? 0 : 0.1 * Math.max(0, 1 - hd / 55) ** 2,
        AC.currentTime,
        0.2,
      );
  }
  P.det = mx;
}
function updWorld(dt) {
  const nk = nightK(),
    u = P.under && mode === 'play';
  surface.visible = !u;
  under.visible = u;
  sky.visible = !u;
  const t = G ? G.time : 15.5,
    ang = ((t - 6) / 13) * Math.PI,
    day = t > 6 && t < 19,
    sa = day ? ang : (((t + 24 - 19) % 24) / 11) * Math.PI,
    el = Math.max(0.5, Math.sin(sa));
  sun.position.copy(P.p).add(new V3(Math.cos(sa) * 60, el * 70, 28));
  sun.target.position.copy(P.p);
  const gold = day ? 1 - ss(0.15, 0.6, Math.sin(ang)) : 0;
  sun.color.set(0xfff0d8).lerp(new THREE.Color(0xf0b987), gold).lerp(new THREE.Color(0xaebfd6), nk);
  sun.intensity = u ? 0 : lerp(2.9, 1.1, nk);
  sun.castShadow = !u;
  hemi.intensity = u ? 0.22 : lerp(2.35, 1.15, nk);
  const fc = new THREE.Color(0xdfceb9)
    .lerp(new THREE.Color(0xd9b593), gold * 0.6)
    .lerp(new THREE.Color(0x55555e), nk);
  if (u) fc.set(0x120d0a);
  scene.fog.color.copy(fc);
  scene.fog.density = u ? 0.07 : lerp(0.0075, 0.013, nk);
  renderer.setClearColor(fc);
  skyM.uniforms.hz.value.copy(fc);
  skyM.uniforms.tp.value.set(0xc9b8a5).lerp(new THREE.Color(0x24262e), nk);
  skyM.uniforms.sd.value.copy(sun.position).sub(P.p).normalize();
  skyM.uniforms.t.value = clockT;
  post.uniforms.t.value = clockT;
  post.uniforms.night.value = u ? 0 : nk;
  post.uniforms.und.value = u ? 1 : 0;
  post.uniforms.fear.value = mode === 'play' ? Math.max(P.det * 0.85, G.hp < 30 ? 0.4 : 0) : 0;
  lantern.position.set(P.p.x + Math.sin(P.yaw) * 0.6, P.p.y + 1.1, P.p.z + Math.cos(P.yaw) * 0.6);
  lantern.intensity =
    mode === 'play' && P.lan ? (14 + Math.sin(clockT * 17) * 0.7) * (u ? 1 : nk) : 0;
  if (u) {
    const b = bulbs
      .filter((q) => !q.dead)
      .sort((a, c) => a.distanceToSquared(P.p) - c.distanceToSquared(P.p));
    bulbL.forEach((l, i) => {
      l.position.copy(b[i]);
      l.intensity =
        7 + Math.sin(clockT * (9 + i * 4)) * 0.5 - (Math.sin(clockT * 3.1 + i) > 0.96 ? 4 : 0);
    });
  } else bulbL.forEach((l) => (l.intensity = 0));
  fireL.position.copy(campG.position);
  fireL.position.y += 1.2;
  fireL.intensity = u ? 0 : nk * (70 + Math.sin(clockT * 11) * 2);
  flame.scale.set(1 + Math.sin(clockT * 9) * 0.15, 1 + Math.sin(clockT * 12) * 0.3, 1);
  const kx = Math.sin(clockT * 0.5) * 3,
    ky = 27 + Math.sin(clockT * 0.8) * 1.3;
  kite.position.set(kx + 7, ky, 5);
  kite.rotation.set(
    0.3,
    Math.sin(clockT * 0.35) * 0.5 +
      Math.atan2(camera.position.x - campG.position.x, camera.position.z - campG.position.z),
    0.35 + Math.sin(clockT * 1.1) * 0.14,
  );
  for (const m of kite.children)
    if (m.userData.k >= 0) {
      m.position.x = Math.sin(clockT * 3 - m.userData.k * 0.8) * 0.14 * (m.userData.k + 1);
      m.rotation.z = Math.sin(clockT * 4 + m.userData.k);
    }
  const sp = strG.attributes.position;
  for (let i = 0; i < 20; i++) {
    const k = i / 19;
    sp.setXYZ(i, (kx + 7) * k, 1.3 + (ky - 1.3) * (k * 0.5 + k * k * 0.5), 5 * k);
  }
  sp.needsUpdate = true;
  for (const p of folk) {
    p.userData.ph += dt * 1.5;
    p.userData.body.scale.y = 1 + Math.sin(p.userData.ph) * 0.01;
    p.userData.head.rotation.y = Math.sin(p.userData.ph * 0.3) * 0.4;
  }
  for (const s of smoke) {
    const d = s.userData,
      k = (d.o + clockT * 0.014) % 1;
    s.position.set(
      d.x + k * k * 34 + Math.sin(d.w * 9 + k * 7) * 2,
      H(d.x, d.z) + k * 55,
      d.z + Math.sin(d.w * 20) * 2 * k,
    );
    s.scale.setScalar(5 + k * 20);
    s.material.opacity = 0.5 * ss(0, 0.1, k) * (1 - ss(0.5, 1, k));
    s.material.color.set(0x6a5c52).lerp(fc, nk * 0.6);
  }
  const dp = dustG.attributes.position;
  for (let i = 0; i < DN; i++) {
    let x = dp.getX(i) + dt * (u ? 0.05 : 0.9) + Math.sin(clockT + i) * dt * 0.2,
      y = dp.getY(i) - dt * (u ? 0.25 : 0.07),
      z = dp.getZ(i) + dt * 0.25;
    x = ((((x - camera.position.x + 14) % 28) + 28) % 28) - 14 + camera.position.x;
    y = ((((y - camera.position.y + 14) % 28) + 28) % 28) - 14 + camera.position.y;
    z = ((((z - camera.position.z + 14) % 28) + 28) % 28) - 14 + camera.position.z;
    dp.setXYZ(i, x, y, z);
  }
  dp.needsUpdate = true;
  for (const i of items) {
    const d = i.g.position.distanceTo(P.p);
    i.r.visible = d < 16;
    i.g.visible = d < 70;
    if (d < 16) {
      i.r.scale.setScalar(1 + Math.sin(clockT * 3) * 0.12);
      i.g.position.y = i.y + Math.sin(clockT * 2 + i.ph) * 0.04;
      i.g.rotation.y += dt * (i.kind === 'keep' ? 1 : 0.5);
    }
  }
  if (wind) wind.gain.value = u ? 0.02 : 0.12 + Math.sin(clockT * 0.3) * 0.04;
  if (u && Math.random() < dt * 0.35) ping(900 + Math.random() * 700, 0.035, 0.18);
  boomT -= dt;
  if (boomT < 0 && mode === 'play') {
    boomT = 25 + Math.random() * 45;
    burst(70, u ? 0.5 : 0.8, 2.8);
    shake = u ? 0.1 : 0.05;
    if (u) say('The ground shakes. Dust falls from the ceiling.', 3);
  }
  shake *= Math.exp(-dt * 1.6);
}
const tmp = new V3();
function updCam(dt) {
  if (mode !== 'play') {
    const a = clockT * 0.035 + 0.6,
      [x, z] = CAMPS[G ? G.camp : 0];
    P.p.set(x, 0, z);
    camera.position.set(x + Math.cos(a) * 31, H(x, z) + 6.5, z + Math.sin(a) * 31);
    camera.lookAt(x, 5.5, z);
    kid.position.set(x + 3.5, H(x + 3.5, z + 3.5), z + 3.5);
    return;
  }
  const hd = tmp.set(P.p.x, P.p.y + lerp(1.3, 0.85, P.crk), P.p.z),
    max = P.under ? 2.5 : 4.4,
    cp = Math.cos(camPitch),
    dx = Math.sin(camYaw) * cp,
    dy = Math.sin(camPitch),
    dz = Math.cos(camYaw) * cp;
  let d = max;
  for (let k = 0.3; k <= max; k += 0.12) {
    const x = hd.x + dx * k,
      y = hd.y + dy * k,
      z = hd.z + dz * k;
    if (
      P.under
        ? !open(x + dx * 0.3, z + dz * 0.3) ||
          y > TY + TH - 0.3 ||
          y < TY + 0.25 ||
          (y > TY + 0.95 && isCrawl(x, z))
        : solid(x, y, z) || y < H(x, z) + 0.22
    ) {
      d = Math.max(0.35, k - 0.25);
      break;
    }
  }
  P.cd = P.cd === undefined || d < P.cd ? d : lerp(P.cd, d, 1 - Math.exp(-dt * 4));
  camera.position.set(
    hd.x + dx * P.cd + (Math.random() - 0.5) * shake,
    hd.y + dy * P.cd + (Math.random() - 0.5) * shake,
    hd.z + dz * P.cd,
  );
  camera.lookAt(hd);
  kid.visible = P.cd > 0.75;
}
function hud() {
  const b = G.bag,
    n = fadeLock ? null : nearest();
  $('prompt').innerHTML = n ? `<kbd>E</kbd> ${n.label}` : '';
  syncTouch();
  const e = $('eye');
  e.style.opacity = P.det > 0.03 ? 1 : 0;
  e.firstElementChild.textContent = soldiers.some((s) => s.st === 'chase')
    ? 'They see you'
    : 'Being noticed';
  e.querySelector('b').style.width = P.det * 100 + '%';
  document.body.classList.toggle('dark', P.under || nightK() > 0.55);
  const hh = Math.floor(G.time),
    mm = Math.floor((G.time % 1) * 6) * 10,
    c = campPos(),
    d = Math.round(dist2(P.p, c)),
    rel = Math.atan2(c[0] - P.p.x, c[1] - P.p.z) - camYaw - Math.PI,
    arrow = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][
      ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8
    ];
  const bar = (l, v) =>
    `<div class="bar ${v < 25 ? 'low' : ''}"><span>${l}</span><i><b style="width:${v | 0}%"></b></i></div>`;
  const goal =
    G.old >= 0 && !inSafeNew()
      ? 'The safe zone has moved. Reach the blue kite before noon.'
      : G.pot.food < 2 || G.pot.water < 2
        ? `For the camp tonight: ${G.pot.food}/2 food, ${G.pot.water}/2 water`
        : 'The camp will eat tonight. Search on, or sleep after dusk.';
  const dl =
    !G.dist || G.dist.done || G.time >= DC.close
      ? ''
      : `<br>Food handout near ${theSite().name}: ${G.time < DC.open ? 'opens ' + DC.open + ':00' : 'open until ' + DC.close + ':00'}`;
  const h = [
      `<b>${goal}</b>${dl}<br>Keepsakes ${b.keep.length}/5`,
      `${(G.since + G.day - 1).toLocaleString('en')} days since Al-Aqsa Flood (Oct 7, 2023)<br>` +
        (P.ride
          ? `Riding to ${GEO.places[K.to][0]}`
          : raid && !raid.done
            ? TOUCH
              ? 'Looters in the camp! Shout, Lamp, or bang the pot'
              : 'Looters in the camp! G shout · F lantern · E at the pot to bang it'
            : inSafe()
              ? 'Safe zone'
              : P.under
                ? (routeLeft
                    ? `Follow the blue chalk: ${routeLeft} m to ${EN[nearEntIx(...G.way)][0]}`
                    : 'Underground, unseen. Set a marker on the map for a route') +
                  (isFlood(P.p.x, P.p.z)
                    ? ' · wading'
                    : P.blind
                      ? ' · feeling along the wall'
                      : P.cr
                        ? ' · crouched'
                        : '')
                : `${arrow} kite, ${d} m${roofed(P.p) ? ' · under cover' : ''}${P.cr ? ' · crouched' : ''}`),
      `Day ${G.day} of 7<br>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      bar('Health', G.hp) +
        bar('Food', G.food) +
        bar('Water', G.water) +
        bar('Hope', G.hope) +
        bar('Lantern', G.bat),
      TOUCH
        ? `<span class="it" data-u="Digit1">Eat · ${b.food}</span><span class="it" data-u="Digit2">Drink · ${b.water}</span><span class="it" data-u="Digit3">Heal · ${b.med}</span>${
            armsN()
              ? '<br>carrying ' +
                Object.entries(b.arms)
                  .filter((e) => e[1])
                  .map(([k, n]) => k + (n > 1 ? ' ×' + n : ''))
                  .join(', ')
              : ''
          }`
        : `<kbd>1</kbd> food ${b.food}<br><kbd>2</kbd> water ${b.water}<br><kbd>3</kbd> bandages ${b.med}${
            armsN()
              ? '<br>carrying ' +
                Object.entries(b.arms)
                  .filter((e) => e[1])
                  .map(([k, n]) => k + (n > 1 ? ' ×' + n : ''))
                  .join(', ')
              : ''
          }`,
    ],
    key = h.join();
  if (key !== lastHud) {
    lastHud = key;
    ['goal', 'top', 'day', 'stats', 'bag'].forEach((id, i) => ($(id).innerHTML = h[i]));
  }
}
const inSafeNew = () => !P.under && dist2(P.p, campPos()) < SAFE;
/* one map sheet, drawn from the same GEO data and colliders that build the world */
const MS = 1.5,
  MW = Math.round(1100 * MS),
  MH = Math.round(1340 * MS),
  MX = (x) => (x + 540) * MS,
  MZ = (z) => (z + 670) * MS,
  sheet = document.createElement('canvas');
sheet.width = MW;
sheet.height = MH;
function drawSheet() {
  const g = sheet.getContext('2d');
  g.fillStyle = '#d3c6b3';
  g.fillRect(0, 0, MW, MH);
  const path = (p) => {
    g.beginPath();
    p.forEach(([x, z], i) => (i ? g.lineTo(MX(x), MZ(z)) : g.moveTo(MX(x), MZ(z))));
  };
  path(CO);
  g.lineTo(MX(CO.at(-1)[0]), -20);
  g.lineTo(-20, -20);
  g.lineTo(-20, MZ(CO[0][1]) + 40);
  g.fillStyle = '#b4c8d3';
  g.fill();
  path(GEO.outline);
  g.closePath();
  g.fillStyle = '#eee4d4';
  g.fill();
  g.strokeStyle = '#6b5a4c';
  g.lineWidth = 4;
  g.setLineDash([14, 7]);
  g.stroke();
  g.setLineDash([]);
  path(CO);
  g.strokeStyle = '#7f9db0';
  g.lineWidth = 5;
  g.stroke();
  for (const [w, c] of [
    [13, '#b7a58f'],
    [8, '#faf4e8'],
  ]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    for (const [a, b] of GEO.edges) {
      const p = GEO.nodes[a],
        q = GEO.nodes[b];
      g.moveTo(MX(p[0]), MZ(p[1]));
      g.lineTo(MX(q[0]), MZ(q[1]));
    }
    g.stroke();
  }
  g.fillStyle = '#c9b8a2';
  g.strokeStyle = '#7d6b5b';
  g.lineWidth = 1.5;
  for (const [x, z, w, d, a] of foot) {
    g.save();
    g.translate(MX(x), MZ(z));
    g.rotate(-a);
    g.fillRect((-w * MS) / 2, (-d * MS) / 2, w * MS, d * MS);
    g.strokeRect((-w * MS) / 2, (-d * MS) / 2, w * MS, d * MS);
    g.restore();
  }
  g.fillStyle = '#3f77a5';
  for (const [x, z] of signPts) g.fillRect(MX(x) - 3, MZ(z) - 3, 6, 6);
}
const sheetU = document.createElement('canvas');
sheetU.width = MW;
sheetU.height = MH;
function inkCell(i, j) {
  const g = sheetU.getContext('2d'),
    k = ck(i, j);
  g.fillStyle = FLOOD.has(k)
    ? '#7fa6bd'
    : CRAWL.has(k)
      ? '#a2805f'
      : wide(i, j)
        ? '#f3e6cf'
        : '#d9c6a8';
  g.fillRect(MX(i * TC) - 0.3, MZ(j * TC) - 0.3, TC * MS + 0.6, TC * MS + 0.6);
}
function drawUnder() {
  const g = sheetU.getContext('2d');
  g.fillStyle = '#231b16';
  g.fillRect(0, 0, MW, MH);
  g.beginPath();
  GEO.outline.forEach(([x, z], i) => (i ? g.lineTo(MX(x), MZ(z)) : g.moveTo(MX(x), MZ(z))));
  g.closePath();
  g.fillStyle = '#33281f';
  g.fill();
  g.strokeStyle = '#6b5a4c';
  g.lineWidth = 3;
  g.setLineDash([14, 7]);
  g.stroke();
  g.setLineDash([]);
  for (const k of TS) inkCell(...k.split(',').map(Number));
}
function overlayU(g, k, names) {
  if (G.way) {
    const { d } = routeTo(nearEntIx(...G.way));
    if (P.under) {
      let i = ci(P.p.x),
        j = ci(P.p.z),
        n = d.get(ck(i, j));
      if (n !== undefined) {
        g.strokeStyle = '#5fa3dc';
        g.lineWidth = 2.6 * k;
        g.setLineDash([5 * k, 4 * k]);
        g.beginPath();
        g.moveTo(MX(P.p.x), MZ(P.p.z));
        while (n > 0) {
          const s = NB.find(([a, b]) => d.get(ck(i + a, j + b)) === n - 1);
          if (!s) break;
          i += s[0];
          j += s[1];
          n--;
          g.lineTo(MX((i + 0.5) * TC), MZ((j + 0.5) * TC));
        }
        g.stroke();
        g.setLineDash([]);
      }
    }
  }
  SHEL.forEach(([x, z]) => {
    if (!TS.has(ck(ci(x), ci(z)))) return;
    g.fillStyle = '#e0a050';
    g.fillRect(MX(x) - 5 * k, MZ(z) - 5 * k, 10 * k, 10 * k);
  });
  ENT.forEach((e, i) => {
    const kn = G.known.includes(i);
    g.beginPath();
    g.arc(MX(e[0]), MZ(e[1]), 6 * k, 0, 7);
    g.fillStyle = kn ? '#f3e6cf' : '#33281f';
    g.strokeStyle = '#f3e6cf';
    g.lineWidth = 2 * k;
    g.fill();
    g.stroke();
    if (names && kn) {
      g.font = `bold ${12 * k}px Gaegu,cursive`;
      g.textAlign = 'center';
      g.lineWidth = 4 * k;
      g.strokeStyle = '#231b16';
      g.strokeText(EN[i][0], MX(e[0]), MZ(e[1]) - 9 * k);
      g.fillStyle = '#f3e6cf';
      g.fillText(EN[i][0], MX(e[0]), MZ(e[1]) - 9 * k);
    }
  });
  const c = campPos();
  g.strokeStyle = '#5fa3dc';
  g.lineWidth = 2.5 * k;
  g.beginPath();
  g.arc(MX(c[0]), MZ(c[1]), SAFE * MS, 0, 7);
  g.stroke();
  marks(g, k);
}
function marks(g, k) {
  if (G.dist && !G.dist.done && G.time < DC.close) {
    const q = theSite(),
      x = MX(q.x),
      z = MZ(q.z),
      w = 8 * k;
    g.fillStyle = siteOpen() ? '#d08a35' : '#b7a58f';
    g.strokeStyle = '#4a3d33';
    g.lineWidth = 1.8 * k;
    g.fillRect(x - w, z - w * 0.8, w * 2, w * 1.6);
    g.strokeRect(x - w, z - w * 0.8, w * 2, w * 1.6);
    g.beginPath();
    g.moveTo(x - w, z);
    g.lineTo(x + w, z);
    g.moveTo(x, z - w * 0.8);
    g.lineTo(x, z + w * 0.8);
    g.stroke();
  }
  for (const [x, z] of G.strikes) {
    g.strokeStyle = '#6b3a2a';
    g.lineWidth = 1.6 * k;
    g.beginPath();
    for (let n = 0; n < 8; n++) {
      const a = n * 0.785;
      g.moveTo(MX(x) + Math.cos(a) * 3 * k, MZ(z) + Math.sin(a) * 3 * k);
      g.lineTo(MX(x) + Math.cos(a) * 7 * k, MZ(z) + Math.sin(a) * 7 * k);
    }
    g.stroke();
  }
  if (strike && !strike.hit) {
    g.strokeStyle = '#c0391f';
    g.fillStyle = `rgba(192,57,31,${0.18 + 0.14 * Math.sin(clockT * 9)})`;
    g.lineWidth = 3 * k;
    g.beginPath();
    g.arc(MX(strike.x), MZ(strike.z), AS.reach * MS, 0, 7);
    g.fill();
    g.stroke();
  }
  if (G.way) {
    g.strokeStyle = '#3f8ccc';
    g.lineWidth = 4 * k;
    const x = MX(G.way[0]),
      z = MZ(G.way[1]),
      q = 8 * k;
    g.beginPath();
    g.moveTo(x - q, z - q);
    g.lineTo(x + q, z + q);
    g.moveTo(x + q, z - q);
    g.lineTo(x - q, z + q);
    g.stroke();
  }
  for (const i of items)
    if (i.kind === 'keep' && G.hints.includes(i.ki)) {
      g.fillStyle = '#d8962e';
      g.strokeStyle = '#4a3d33';
      g.lineWidth = 1.5 * k;
      g.beginPath();
      for (let n = 0; n < 10; n++) {
        const a = (n * Math.PI) / 5 - Math.PI / 2,
          q = (n % 2 ? 4 : 9) * k;
        g.lineTo(MX(i.g.position.x) + Math.cos(a) * q, MZ(i.g.position.z) + Math.sin(a) * q);
      }
      g.closePath();
      g.fill();
      g.stroke();
    }
  g.save();
  g.translate(MX(P.p.x), MZ(P.p.z));
  g.rotate(Math.PI - P.yaw);
  g.scale(k, k);
  g.fillStyle = '#c25a3a';
  g.strokeStyle = '#fff6e8';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(0, -13);
  g.lineTo(9, 10);
  g.lineTo(0, 5);
  g.lineTo(-9, 10);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}
function overlay(g, k, names, rot = 0) {
  // k: keeps symbols the same size on screen
  const c = campPos();
  if (G.seen.length) {
    g.fillStyle = 'rgba(162,73,47,.4)';
    for (const [x, z] of G.seen) {
      g.beginPath();
      g.arc(MX(x), MZ(z), 2.2 * k, 0, 7);
      g.fill();
    }
  }
  for (let i = 0; i < ENT.length; i++) {
    const e = ENT[i],
      kn = G.known.includes(i);
    if (!kn && Math.hypot(e[0] - P.p.x, e[1] - P.p.z) > 150 && !names) continue;
    g.beginPath();
    g.arc(MX(e[0]), MZ(e[1]), 6 * k, 0, 7);
    g.fillStyle = kn ? '#2c211b' : '#eee4d4';
    g.strokeStyle = '#2c211b';
    g.lineWidth = 2 * k;
    g.fill();
    g.stroke();
  }
  g.strokeStyle = g.fillStyle = '#2f78c0';
  g.lineWidth = 2.5 * k;
  g.beginPath();
  g.arc(MX(c[0]), MZ(c[1]), SAFE * MS, 0, 7);
  g.stroke();
  if (G.old >= 0) {
    const o = CAMPS[G.old];
    g.setLineDash([6, 6]);
    g.beginPath();
    g.arc(MX(o[0]), MZ(o[1]), SAFE * MS, 0, 7);
    g.stroke();
    g.setLineDash([]);
  }
  const s = k;
  g.save();
  g.translate(MX(c[0]), MZ(c[1]));
  g.rotate(-rot);
  g.beginPath();
  g.moveTo(0, -13 * s);
  g.lineTo(9 * s, -3 * s);
  g.lineTo(0, 14 * s);
  g.lineTo(-9 * s, -3 * s);
  g.fill();
  g.restore();
  const dot = (p, r) => {
    g.fillStyle = '#a2492f';
    g.beginPath();
    g.arc(MX(p.x), MZ(p.z), r * k, 0, 7);
    g.fill();
  };
  for (const q of soldiers) if (q.spot > 0) dot(q.p, 5);
  if (raid) for (const l of looters) if (l.st !== 'off') dot(l.p, 4);
  if (K && (P.ride || Math.hypot(cart.position.x - P.p.x, cart.position.z - P.p.z) < 130)) {
    g.fillStyle = '#7a5a38';
    g.strokeStyle = '#fff6e8';
    g.lineWidth = 1.5 * k;
    g.beginPath();
    g.arc(MX(cart.position.x), MZ(cart.position.z), 5.5 * k, 0, 7);
    g.fill();
    g.stroke();
  }
  if (A.spot > 0) {
    g.fillStyle = '#a2492f';
    g.fillRect(MX(A.p.x) - 7 * k, MZ(A.p.z) - 7 * k, 14 * k, 14 * k);
  }
  if (names)
    for (const [en, ar, x, z, w] of GEO.places) {
      g.textAlign = 'center';
      g.lineWidth = 5 * k;
      g.strokeStyle = '#eee4d4';
      g.fillStyle = '#4a3d33';
      const f = (w > 1 ? 20 : 13) * k;
      g.font = `bold ${f}px Gaegu,cursive`;
      g.strokeText(en, MX(x), MZ(z));
      g.fillText(en, MX(x), MZ(z));
      if (w < 0.9 || en === 'Bureij') continue;
      g.font = `${f * 0.75}px "Aref Ruqaa",serif`;
      g.strokeText(ar, MX(x), MZ(z) + f * 0.95);
      g.fillText(ar, MX(x), MZ(z) + f * 0.95);
    }
  marks(g, k);
}
function drawMap() {
  const c = $('map');
  if (c.width !== MW) {
    c.width = MW;
    c.height = MH;
  }
  const g = c.getContext('2d');
  g.drawImage(mapU ? sheetU : sheet, 0, 0);
  (mapU ? overlayU : overlay)(g, 2, true);
  $('layer').textContent = mapU ? 'Show surface' : 'Show tunnels';
}
let mapU = false;
$('layer').onclick = (e) => {
  e.stopPropagation();
  mapU = !mapU;
  drawMap();
};
function drawMini() {
  const g = $('mini').getContext('2d'),
    S = 420,
    rad = P.under ? 52 : 88,
    z = S / (2 * rad * MS);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = P.under ? '#231b16' : '#d3c6b3';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.rotate(camYaw);
  g.scale(z, z);
  // camera cone, then the sheet turned so that ahead is always up
  g.translate(-MX(P.p.x), -MZ(P.p.z));
  g.drawImage(P.under ? sheetU : sheet, 0, 0);
  g.save();
  g.translate(MX(P.p.x), MZ(P.p.z));
  g.fillStyle = 'rgba(162,73,47,.16)';
  g.beginPath();
  g.moveTo(0, 0);
  const a = -camYaw - Math.PI / 2;
  g.arc(0, 0, 60 * MS, a - 0.5, a + 0.5);
  g.fill();
  g.restore();
  (P.under ? overlayU : overlay)(g, 1.6 / z, false, camYaw);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const cr = Math.cos(camYaw),
    sr = Math.sin(camYaw),
    rim = (x, z, col) => {
      const ax = x - P.p.x,
        az = z - P.p.z,
        dx = ax * cr - az * sr,
        dz = ax * sr + az * cr,
        d = Math.hypot(dx, dz);
      if (d < rad - 4) return;
      g.fillStyle = col;
      g.beginPath();
      g.arc(S / 2 + (dx / d) * 192, S / 2 + (dz / d) * 192, 11, 0, 7);
      g.fill();
    };
  const c = campPos();
  rim(c[0], c[1], '#2f78c0');
  if (G.way) rim(G.way[0], G.way[1], '#7fb2dc');
  if (G.dist && !G.dist.done && G.time < DC.close) rim(theSite().x, theSite().z, '#d08a35');
  if (strike && !strike.hit) rim(strike.x, strike.z, '#c0391f');
  g.fillStyle = P.under ? '#f3e6cf' : '#4a3d33';
  g.font = 'bold 32px Gaegu,cursive';
  g.textAlign = 'center';
  g.fillText('N', S / 2 + sr * 186, S / 2 - cr * 186 + 10);
}
const mapOpen = () => $('mapwrap').style.display === 'grid';
function toggleMap() {
  const o = mapOpen();
  $('mapwrap').style.display = o ? 'none' : 'grid';
  if (o) lock();
  else {
    document.exitPointerLock?.();
    mapU = P.under;
    drawMap();
  }
}
$('mapwrap').addEventListener('click', (e) => {
  if (e.target !== $('map')) return;
  const b = $('map').getBoundingClientRect(),
    x = (((e.clientX - b.left) / b.width) * MW) / MS - 540,
    z = (((e.clientY - b.top) / b.height) * MH) / MS - 670;
  if (G.way && Math.hypot(G.way[0] - x, G.way[1] - z) < 22) G.way = null;
  else if (inPoly(x, z)) G.way = [x, z];
  drawMap();
});
const pin = new THREE.Mesh(
  new THREE.CylinderGeometry(0.5, 0.5, 70, 10, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0x2f78c0,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  }),
);
pin.visible = false;
surface.add(pin);
let miniT = 0,
  trailT = 0,
  curPlace = '';
function mapTick(dt) {
  pin.visible = !!G.way;
  if (G.way) {
    pin.position.set(G.way[0], H(...G.way) + 33, G.way[1]);
    pin.material.opacity = 0.3 + Math.sin(clockT * 3) * 0.08;
    if (!P.under && dist2(P.p, G.way) < 4) {
      G.way = null;
      say('You reached your marker.', 3);
    }
  }
  miniT -= dt;
  trailT -= dt;
  if (miniT > 0) return;
  miniT = 0.033;
  // whatever he can see in the world appears on the map for a few seconds
  const vis = (q) => {
    q.spot = Math.max(0, (q.spot || 0) - 0.033);
    if (P.under) return;
    const d = q.p.distanceTo(P.p);
    if (d < 75 && (q.st === 'chase' || Math.random() < 0.12)) {
      eyeV.set(P.p.x, P.p.y + 1.1, P.p.z);
      kv.set(q.p.x, q.p.y + 1.5, q.p.z);
      if (q.st === 'chase' || sight(eyeV, kv)) q.spot = 3;
    }
  };
  soldiers.forEach(vis);
  vis(A);
  ENT.forEach((e, i) => {
    if (!P.under && !G.known.includes(i) && dist2(P.p, e) < 14) G.known.push(i);
  });
  if (P.under) explore();
  drawRoute();
  if (trailT < 0 && !P.under) {
    trailT = 1.5;
    const l = G.seen.at(-1);
    if (!l || Math.hypot(l[0] - P.p.x, l[1] - P.p.z) > 7) {
      G.seen.push([Math.round(P.p.x), Math.round(P.p.z)]);
      if (G.seen.length > 500) G.seen.shift();
    }
  }
  drawMini();
  if (mapOpen()) drawMap();
  let b = null,
    bd = 1e9;
  for (const p of GEO.places) {
    const d = Math.hypot(p[2] - P.p.x, p[3] - P.p.z);
    if (d < bd) {
      bd = d;
      b = p;
    }
  }
  const la = latOf(P.p.z).toFixed(4),
    lo = lonOf(P.p.x).toFixed(4);
  $('place').innerHTML =
    `<span lang="ar">${b[1]}</span><br>${bd < 75 ? b[0] : 'near ' + b[0]}<br><small>${la}° N, ${lo}° E</small>`;
  if (bd < 60 && b[0] !== curPlace) {
    curPlace = b[0];
    if (!msgT) say(`${b[0]}  ·  ${b[1]}`, 3.5);
  }
}
function step(dt) {
  clockT += dt;
  if (mode === 'play') {
    if (!fadeLock) {
      updPlayer(dt);
      advance(dt / 30);
      if (G.old >= 0 && G.time >= 12 && G.time < 13) {
        G.old = -1;
        say('The old camp is no longer safe.');
      }
    }
    if (mode === 'play') {
      updStrike(dt);
      updDist(dt);
      updRaid(dt);
      updCart(dt);
      updArmy(dt);
      hud();
      mapTick(dt);
    }
    if (msgT > 0) {
      msgT -= dt;
      if (msgT <= 0) {
        msgT = 0;
        $('msg').style.opacity = 0;
      }
    }
  }
  updWorld(dt);
  updCam(dt);
  sky.position.copy(camera.position);
}
function render() {
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}
/* frame-time watchdog: lowers render resolution on slow devices, raises it again when there is headroom */
let qT = 0,
  qN = 0,
  qA = 0;
function quality(ms) {
  if (document.hidden || mode !== 'play') return;
  qA += ms;
  qN++;
  qT += ms;
  if (qT < 2500) return;
  const avg = qA / qN;
  qT = qA = qN = 0;
  const nq = avg > 38 ? Math.max(0.5, QS - 0.15) : avg < 20 && QS < 1 ? Math.min(1, QS + 0.1) : QS;
  if (nq !== QS) {
    QS = nq;
    resize();
  }
}
function loop(now) {
  const raw = now - last || 16,
    dt = Math.min(0.05, raw / 1000);
  last = now;
  step(dt);
  render();
  quality(raw);
  requestAnimationFrame(loop);
}
drawSheet();
document.fonts?.ready.then(drawSheet);
window.__g = {
  graffiti,
  gwalls,
  SLOGANS,
  KC,
  cart,
  callCart,
  endCart,
  hopOff,
  get K() {
    return K;
  },
  RC,
  looters,
  startRaid,
  shout,
  bang,
  get raid() {
    return raid;
  },
  ARMS,
  armsN,
  DC,
  SITES,
  crowd,
  parcels,
  get dist() {
    return dist;
  },
  planDist,
  UB,
  AS,
  bulbs,
  callStrike,
  strikeSpot,
  get strike() {
    return strike;
  },
  isCamp,
  EN,
  SHEL,
  FLOOD,
  CRAWL,
  TS,
  routeTo,
  nearEntIx,
  ck,
  ci,
  talk,
  GEO,
  ROAD,
  H,
  RD,
  sea,
  inPoly,
  toggleMap,
  get foot() {
    return foot;
  },
  P,
  soldiers,
  A,
  D,
  ENT,
  keys,
  get items() {
    return items;
  },
  get G() {
    return G;
  },
  get yaw() {
    return camYaw;
  },
  get mode() {
    return mode;
  },
  step,
  render,
  begin,
  nearest,
  tunnel,
  advance,
  cells,
  solid,
  info: renderer.info,
  set cam(v) {
    camYaw = v[0];
    camPitch = v[1];
  },
};
requestAnimationFrame(loop);
