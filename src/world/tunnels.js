import * as THREE from 'three';
import { hash, noise } from '../core/math.js';
import { R, rr, pick } from '../core/rng.js';
import { UB } from '../config/tuning.js';
// real geography: 1 game metre = 32 real metres, north is -z.
// (c) OpenStreetMap contributors (ODbL); geoBoundaries (CC BY 4.0)
import GEO from '../data/geo.json';
import { under } from '../render/renderer.js';
import { caveMat } from '../render/textures.js';
import { _m, _c, Batch } from '../render/batch.js';
import { TONES, ENT } from './ruins.js';
import { person } from '../actors/people.js';

const V3 = THREE.Vector3;

export const TY = -40,
  TC = 3,
  TH = 2.5,
  cells = new Set(),
  ck = (i, j) => i + ',' + j,
  ci = (v) => Math.floor(v / TC);
export const carve = (i, j) => cells.add(ck(i, j)),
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
export const NB = [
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
export const entDist = (x, z) => Math.min(...ENT.map((e) => Math.hypot(e[0] - x, e[1] - z)));
export const SHEL = [];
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
export const has = (i, j) => cells.has(ck(i, j)),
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
export const FLOOD = new Set(),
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
export const isCrawl = (x, z) => CRAWL.has(ck(ci(x), ci(z))),
  isFlood = (x, z) => FLOOD.has(ck(ci(x), ci(z)));
export const bulbs = [],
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
