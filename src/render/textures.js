import * as THREE from 'three';
import { R, rr, chance } from '../core/rng.js';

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
export const puff = tex((g, s) => {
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
export const stoneMat = new THREE.MeshLambertMaterial({ map: concrete, vertexColors: true }),
  groundMat = new THREE.MeshLambertMaterial({ map: dirt, vertexColors: true }),
  caveMat = new THREE.MeshLambertMaterial({
    map: dirt,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
