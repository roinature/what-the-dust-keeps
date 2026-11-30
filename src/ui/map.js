import * as THREE from 'three';
import { $ } from '../core/dom.js';
import { AS, DC } from '../config/tuning.js';
import GEO from '../data/geo.json';
import { A, soldiers } from '../actors/army.js';
import { cart } from '../actors/cart.js';
import { looters } from '../actors/looters.js';
import { lock } from '../input/keyboard-mouse.js';
import { surface } from '../render/renderer.js';
import { G, P, campPos, dist2 } from '../state/game.js';
import { session } from '../state/session.js';
import { K } from '../systems/cart.js';
import { siteOpen, theSite } from '../systems/distribution.js';
import { items } from '../systems/items.js';
import { raid } from '../systems/looters.js';
import { eyeV, kv } from '../systems/player.js';
import { strike } from '../systems/strikes.js';
import { TS, drawRoute, explore, nearEntIx, routeTo } from '../systems/tunnel-nav.js';
import { sight } from '../world/colliders.js';
import { ENT, foot, signPts } from '../world/ruins.js';
import { CAMPS, CO, H, SAFE, inPoly, latOf, lonOf } from '../world/terrain.js';
import { CRAWL, EN, FLOOD, NB, SHEL, TC, ci, ck, wide } from '../world/tunnels.js';
import { say } from './messages.js';

/* one map sheet, drawn from the same GEO data and colliders that build the world */
const MS = 1.5,
  MW = Math.round(1100 * MS),
  MH = Math.round(1340 * MS),
  MX = (x) => (x + 540) * MS,
  MZ = (z) => (z + 670) * MS,
  sheet = document.createElement('canvas');
sheet.width = MW;
sheet.height = MH;
export function drawSheet() {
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
export function inkCell(i, j) {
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
export function drawUnder() {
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
    g.fillStyle = `rgba(192,57,31,${0.18 + 0.14 * Math.sin(session.clockT * 9)})`;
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
function drawMini() {
  const g = $('mini').getContext('2d'),
    S = 420,
    rad = P.under ? 52 : 88,
    z = S / (2 * rad * MS);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = P.under ? '#231b16' : '#d3c6b3';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.rotate(session.camYaw);
  g.scale(z, z);
  // camera cone, then the sheet turned so that ahead is always up
  g.translate(-MX(P.p.x), -MZ(P.p.z));
  g.drawImage(P.under ? sheetU : sheet, 0, 0);
  g.save();
  g.translate(MX(P.p.x), MZ(P.p.z));
  g.fillStyle = 'rgba(162,73,47,.16)';
  g.beginPath();
  g.moveTo(0, 0);
  const a = -session.camYaw - Math.PI / 2;
  g.arc(0, 0, 60 * MS, a - 0.5, a + 0.5);
  g.fill();
  g.restore();
  (P.under ? overlayU : overlay)(g, 1.6 / z, false, session.camYaw);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const cr = Math.cos(session.camYaw),
    sr = Math.sin(session.camYaw),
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
export const mapOpen = () => $('mapwrap').style.display === 'grid';
export function toggleMap() {
  const o = mapOpen();
  $('mapwrap').style.display = o ? 'none' : 'grid';
  if (o) lock();
  else {
    document.exitPointerLock?.();
    mapU = P.under;
    drawMap();
  }
}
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
export function mapTick(dt) {
  pin.visible = !!G.way;
  if (G.way) {
    pin.position.set(G.way[0], H(...G.way) + 33, G.way[1]);
    pin.material.opacity = 0.3 + Math.sin(session.clockT * 3) * 0.08;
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
    if (!session.msgT) say(`${b[0]}  ·  ${b[1]}`, 3.5);
  }
}
export function initMap() {
  $('layer').onclick = (e) => {
    e.stopPropagation();
    mapU = !mapU;
    drawMap();
  };
  $('mapwrap').addEventListener('click', (e) => {
    if (e.target !== $('map')) return;
    const b = $('map').getBoundingClientRect(),
      x = (((e.clientX - b.left) / b.width) * MW) / MS - 540,
      z = (((e.clientY - b.top) / b.height) * MH) / MS - 670;
    if (G.way && Math.hypot(G.way[0] - x, G.way[1] - z) < 22) G.way = null;
    else if (inPoly(x, z)) G.way = [x, z];
    drawMap();
  });
}
