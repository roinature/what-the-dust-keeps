import { $ } from './core/dom.js';
import { postCam, postScene, rt } from './render/postfx.js';
import { QS, camera, renderer, resize, scene, setQS } from './render/renderer.js';
import { sky } from './render/sky.js';
import { G, advance } from './state/game.js';
import { session } from './state/session.js';
import { updArmy } from './systems/army.js';
import { updCam } from './systems/camera.js';
import { updCart } from './systems/cart.js';
import { updDist } from './systems/distribution.js';
import { updRaid } from './systems/looters.js';
import { updPlayer } from './systems/player.js';
import { updStrike } from './systems/strikes.js';
import { updWorld } from './systems/world.js';
import { hud } from './ui/hud.js';
import { mapTick } from './ui/map.js';
import { say } from './ui/messages.js';

export function step(dt) {
  session.clockT += dt;
  if (session.mode === 'play') {
    if (!session.fadeLock) {
      updPlayer(dt);
      advance(dt / 30);
      if (G.old >= 0 && G.time >= 12 && G.time < 13) {
        G.old = -1;
        say('The old camp is no longer safe.');
      }
    }
    if (session.mode === 'play') {
      updStrike(dt);
      updDist(dt);
      updRaid(dt);
      updCart(dt);
      updArmy(dt);
      hud();
      mapTick(dt);
    }
    if (session.msgT > 0) {
      session.msgT -= dt;
      if (session.msgT <= 0) {
        session.msgT = 0;
        $('msg').style.opacity = 0;
      }
    }
  }
  updWorld(dt);
  updCam(dt);
  sky.position.copy(camera.position);
}
export function render() {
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
  if (document.hidden || session.mode !== 'play') return;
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
export function loop(now) {
  const raw = now - session.last || 16,
    dt = Math.min(0.05, raw / 1000);
  session.last = now;
  step(dt);
  render();
  quality(raw);
  requestAnimationFrame(loop);
}
