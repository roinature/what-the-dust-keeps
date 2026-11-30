import * as THREE from 'three';
import { clamp, lerp, hash } from '../core/math.js';
import { rngOf, R, rr, pick, chance } from '../core/rng.js';
import { SLOGANS } from '../data/text.js';
// real geography: 1 game metre = 32 real metres, north is -z.
// (c) OpenStreetMap contributors (ODbL); geoBoundaries (CC BY 4.0)
import GEO from '../data/geo.json';
import { surface } from '../render/renderer.js';
import { _m, _q, _e, B } from '../render/batch.js';
import { collide, solid } from './colliders.js';
import { CAMPS, inPoly, fenceSeg, RD, BD, dens, ROAD, nearRoad, H } from './terrain.js';

const V3 = THREE.Vector3;

export const TONES = [0xcdbfad, 0xc4b5a2, 0xd6c9b6, 0xb9aa98, 0xcfc0aa],
  PAINT = [0xc9a493, 0xa9b0a0, 0xd3bb8c, 0xb7a6a0];
export const spots = [],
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
export const ENT = GEO.ent;
/* distribution centers: two by the road within reach of each camp */
export const SITES = [];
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
export const isCamp = (x, z, r = 33) =>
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
export const signPts = [];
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
export const graffiti = [];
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
