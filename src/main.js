import * as THREE from 'three';
import { $ } from './core/dom.js';
import { clamp, lerp, ss, hash } from './core/math.js';
import { R, rr, pick } from './core/rng.js';
import { UB, DC, RC, KC, AS } from './config/tuning.js';
import { KEEP, SLOGANS } from './data/text.js';
import { ITEM, FOOD_KINDS, ARMS, ARM_KINDS } from './data/items.js';
// real geography: 1 game metre = 32 real metres, north is -z.
// (c) OpenStreetMap contributors (ODbL); geoBoundaries (CC BY 4.0)
import GEO from './data/geo.json';
import {
  renderer,
  scene,
  camera,
  surface,
  under,
  hemi,
  sun,
  lantern,
  fireL,
  bulbL,
  QS,
  setQS,
  resize,
} from './render/renderer.js';
import { rt, post, postScene, postCam } from './render/postfx.js';
import { puff } from './render/textures.js';
import { _m, _q, _e, _c, Batch } from './render/batch.js';
import { near, lx, lz, solid, roofed, pushOut, floorAt, sight } from './world/colliders.js';
import {
  CAMPS,
  SAFE,
  lonOf,
  latOf,
  inPoly,
  RD,
  BD,
  FD,
  CO,
  sea,
  ROAD,
  nearRoad,
  H,
} from './world/terrain.js';
import {
  spots,
  foot,
  gwalls,
  ENT,
  SITES,
  isCamp,
  nearEnt,
  signPts,
  graffiti,
} from './world/ruins.js';
import { mat, part, cap, SPH, person, animate, kid, slung } from './actors/people.js';
import { campG, folk, flame, kite, strG } from './world/camps.js';
import {
  TY,
  TC,
  TH,
  cells,
  ck,
  ci,
  open,
  NB,
  entCell,
  EN,
  entDist,
  SHEL,
  wide,
  FLOOD,
  CRAWL,
  isCrawl,
  isFlood,
  bulbs,
  uSpots,
} from './world/tunnels.js';
import { skyM, sky, smoke, DN, dustG } from './render/sky.js';

const V3 = THREE.Vector3;

/* ---------- tunnel navigation ---------- */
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

/* ---------- items ---------- */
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
    setQS(nq);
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
