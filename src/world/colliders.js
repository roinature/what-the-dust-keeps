import { clamp, lerp } from '../core/math.js';
import { H } from './terrain.js';

const grid = new Map(),
  GC = 6,
  gk = (i, j) => (i + 500) * 1000 + j + 500;
export function collide(x, y, z, sx, sy, sz, yaw = 0) {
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
export const NONE = [],
  near = (x, z) => grid.get(gk(Math.floor(x / GC), Math.floor(z / GC))) || NONE;
export const lx = (o, x, z) => (x - o.x) * o.c - (z - o.z) * o.s,
  lz = (o, x, z) => (x - o.x) * o.s + (z - o.z) * o.c;
export function solid(x, y, z) {
  for (const o of near(x, z))
    if (y > o.y0 && y < o.y1 && Math.abs(lx(o, x, z)) < o.hx && Math.abs(lz(o, x, z)) < o.hz)
      return true;
  return false;
}
export function roofed(p) {
  for (const o of near(p.x, p.z))
    if (
      o.y0 > p.y + 1 &&
      Math.abs(lx(o, p.x, p.z)) < o.hx + 0.1 &&
      Math.abs(lz(o, p.x, p.z)) < o.hz + 0.1
    )
      return true;
  return false;
}
export function pushOut(p, r, step, h) {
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
export function floorAt(p, step) {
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
export function sight(a, b) {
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
