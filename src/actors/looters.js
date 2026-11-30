import { surface } from '../render/renderer.js';
import { person } from './people.js';

export const looters = [0, 1, 2].map(() => {
  const g = person({ top: 0x4b443d, pants: 0x3d3731, hijab: 0x3a342f, s: 1.06 });
  g.visible = false;
  surface.add(g);
  return { g, p: g.position, yaw: 0, sp: 0, st: 'off', nerve: 1, t: 0, grab: 0 };
});
