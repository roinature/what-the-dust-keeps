import { clamp, hash, lerp } from '../core/math.js';
import { DC } from '../config/tuning.js';
import { crowd, parcels, slotRing } from '../actors/crowd.js';
import { animate } from '../actors/people.js';
import { burst, ping, sfx } from '../audio/sfx.js';
import { TOUCH } from '../input/touch.js';
import { G, P } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { floorAt, pushOut, solid } from '../world/colliders.js';
import { SITES } from '../world/ruins.js';
import { H, inPoly } from '../world/terrain.js';
import { rr2 } from './strikes.js';

export let dist = null;
export const siteOpen = () => G.dist && !G.dist.done && G.time >= DC.open && G.time < DC.close;
export const theSite = () => SITES[G.dist.site];
const slotAt = (q, i) => {
  const a = 2.6 + i * 1.15;
  return [q.x + q.dx * a - q.ox * 0.15, q.z + q.dz * a - q.oz * 0.15];
};
export function planDist() {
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
export function endCrowd() {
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
export const blend = () =>
  dist &&
  dist.phase !== 'done' &&
  !P.under &&
  Math.hypot(P.p.x - dist.q.x, P.p.z - dist.q.z) < 24 &&
  P.sp < 4.4;
export function walkTo(c, x, z, sp, dt) {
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
export function holdPlace() {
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
export function distPrompt(t) {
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
export function updDist(dt) {
  if (!G.dist) return;
  const q = theSite(),
    d = Math.hypot(P.p.x - q.x, P.p.z - q.z);
  if (!dist) {
    if (siteOpen() && !P.under && d < 46) startDist();
    return;
  }
  if (session.fadeLock && d > 60) {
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
