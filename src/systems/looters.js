import { clamp, lerp } from '../core/math.js';
import { RC } from '../config/tuning.js';
import { soldiers } from '../actors/army.js';
import { looters } from '../actors/looters.js';
import { animate } from '../actors/people.js';
import { burst, ping, sfx } from '../audio/sfx.js';
import { TOUCH } from '../input/touch.js';
import { G, P, campPos, dist2, inSafe } from '../state/game.js';
import { session } from '../state/session.js';
import { say } from '../ui/messages.js';
import { folk } from '../world/camps.js';
import { floorAt } from '../world/colliders.js';
import { H } from '../world/terrain.js';
import { walkTo } from './distribution.js';

export let raid = null,
  raidCheck = 0,
  shoutCd = 0,
  bangCd = 0;
export const potN = () => G.pot.food + G.pot.water,
  isNight = () => G.time >= 21 || G.time < 4.5;
export function endRaid() {
  raid = null;
  for (const l of looters) {
    l.st = 'off';
    l.g.visible = false;
  }
}
export function startRaid() {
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
export function shout() {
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
export function bang() {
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
export function updRaid(dt) {
  shoutCd -= dt;
  bangCd -= dt;
  const [x, z] = campPos(),
    pd = dist2(P.p, [x, z]);
  if (!raid) {
    raidCheck -= dt;
    if (raidCheck < 0) {
      raidCheck = 6;
      if (isNight() && G.raid !== G.day && potN() > 0 && !P.under && pd < 45 && !session.fadeLock) {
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
      if (d < 1.3 && l.grab < 0 && !session.fadeLock) {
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
