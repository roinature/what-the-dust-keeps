import { AS, DC, KC, RC, UB } from './config/tuning.js';
import GEO from './data/geo.json';
import { ARMS } from './data/items.js';
import { SLOGANS } from './data/text.js';
import { A, D, soldiers } from './actors/army.js';
import { cart } from './actors/cart.js';
import { crowd, parcels } from './actors/crowd.js';
import { looters } from './actors/looters.js';
import { render, step } from './loop.js';
import { renderer } from './render/renderer.js';
import { G, P, advance, begin, keys } from './state/game.js';
import { session } from './state/session.js';
import { nearest, talk, tunnel } from './systems/actions.js';
import { K, callCart, endCart, hopOff } from './systems/cart.js';
import { dist, planDist } from './systems/distribution.js';
import { armsN, items } from './systems/items.js';
import { bang, raid, shout, startRaid } from './systems/looters.js';
import { callStrike, strike, strikeSpot } from './systems/strikes.js';
import { TS, nearEntIx, routeTo } from './systems/tunnel-nav.js';
import { toggleMap } from './ui/map.js';
import { solid } from './world/colliders.js';
import { ENT, SITES, foot, graffiti, gwalls, isCamp } from './world/ruins.js';
import { H, RD, ROAD, inPoly, sea } from './world/terrain.js';
import { CRAWL, EN, FLOOD, SHEL, bulbs, cells, ci, ck } from './world/tunnels.js';

export function exposeDebug() {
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
      return session.camYaw;
    },
    get mode() {
      return session.mode;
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
      session.camYaw = v[0];
      session.camPitch = v[1];
    },
  };
}
