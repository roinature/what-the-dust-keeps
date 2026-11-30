// Module order matters: the world and its actors are generated from a seeded RNG while
// these modules load, so they are imported first, in a fixed order.
import './render/renderer.js';
import './render/textures.js';
import './render/batch.js';
import './world/colliders.js';
import './world/terrain.js';
import './world/ruins.js';
import './actors/people.js';
import './world/camps.js';
import './world/tunnels.js';
import './render/sky.js';
import './actors/items.js';
import './actors/army.js';
import './actors/crowd.js';
import './actors/cart.js';
import './actors/looters.js';
import './actors/strike-fx.js';

import { $ } from './core/dom.js';
import { exposeDebug } from './debug.js';
import { initInput } from './input/keyboard-mouse.js';
import { initTouch } from './input/touch.js';
import { loop } from './loop.js';
import { begin, stored } from './state/game.js';
import { drawSheet, initMap } from './ui/map.js';
import { initShare } from './ui/share.js';

initInput();
initTouch();
initShare();
$('start').onclick = () => begin();
$('cont').onclick = () => begin(stored());
$('cont').hidden = !stored();
initMap();
drawSheet();
document.fonts?.ready.then(drawSheet);
exposeDebug();
requestAnimationFrame(loop);
