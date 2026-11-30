import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { kid } from '../actors/people.js';
import { camera } from '../render/renderer.js';
import { G, P } from '../state/game.js';
import { session } from '../state/session.js';
import { solid } from '../world/colliders.js';
import { CAMPS, H } from '../world/terrain.js';
import { TH, TY, isCrawl, open } from '../world/tunnels.js';

const V3 = THREE.Vector3;

const tmp = new V3();
export function updCam(dt) {
  if (session.mode !== 'play') {
    const a = session.clockT * 0.035 + 0.6,
      [x, z] = CAMPS[G ? G.camp : 0];
    P.p.set(x, 0, z);
    camera.position.set(x + Math.cos(a) * 31, H(x, z) + 6.5, z + Math.sin(a) * 31);
    camera.lookAt(x, 5.5, z);
    kid.position.set(x + 3.5, H(x + 3.5, z + 3.5), z + 3.5);
    return;
  }
  const hd = tmp.set(P.p.x, P.p.y + lerp(1.3, 0.85, P.crk), P.p.z),
    max = P.under ? 2.5 : 4.4,
    cp = Math.cos(session.camPitch),
    dx = Math.sin(session.camYaw) * cp,
    dy = Math.sin(session.camPitch),
    dz = Math.cos(session.camYaw) * cp;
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
    hd.x + dx * P.cd + (Math.random() - 0.5) * session.shake,
    hd.y + dy * P.cd + (Math.random() - 0.5) * session.shake,
    hd.z + dz * P.cd,
  );
  camera.lookAt(hd);
  kid.visible = P.cd > 0.75;
}
