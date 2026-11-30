import * as THREE from 'three';
import { clamp, lerp, ss, noise, fbm } from '../core/math.js';
// real geography: 1 game metre = 32 real metres, north is -z.
// (c) OpenStreetMap contributors (ODbL); geoBoundaries (CC BY 4.0)
import GEO from '../data/geo.json';
import { surface } from '../render/renderer.js';
import { groundMat } from '../render/textures.js';
import { _c } from '../render/batch.js';

const V3 = THREE.Vector3;

export const CAMPS = GEO.camps,
  SAFE = 25,
  WX0 = -560,
  WZ0 = -690,
  WW = 1140,
  WH = 1380;
export const lonOf = (x) => 34.39 + (x * 32) / 95000,
  latOf = (z) => 31.41 - (z * 32) / 110900;
export const inPoly = (x, z) => {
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
export const coastKey = new Set(GEO.coast.map((p) => p.join())),
  fenceSeg = ringSeg.filter(([a, b]) => !(coastKey.has(a.join()) && coastKey.has(b.join())));
export const RD = field(
    GEO.edges.map(([a, b]) => [GEO.nodes[a], GEO.nodes[b]]),
    34,
    2.5,
  ),
  BD = field(ringSeg, 40, 4),
  FD = field(fenceSeg, 40, 4);
/* signed distance past the waterline: the coast runs south-west to north-east */
export const CO = GEO.coast,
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
export const sea = (x, z) => {
  const u = clamp((z + 700) * 2, 0, 2799.9),
    i = u | 0;
  return lerp(seaTab[i], seaTab[i + 1], u - i) - x * 0.75;
};
export const dens = (x, z) => {
  let d = 0.1;
  for (const p of GEO.places)
    d += p[4] * Math.exp(-((x - p[2]) ** 2 + (z - p[3]) ** 2) / (p[4] > 1 ? 5200 : 2600));
  return Math.min(1, d);
};
export const ROAD = GEO.nodes.map(([x, z]) => ({ p: new V3(x, 0, z), n: [] }));
for (const [a, b] of GEO.edges) {
  ROAD[a].n.push(b);
  ROAD[b].n.push(a);
}
export const nearRoad = (x, z) => {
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
export function H(x, z) {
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
