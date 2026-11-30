# What the Dust Keeps · ما يحفظه الغبار

A three.js open-world survival game drawn in a sepia pencil style. A child moves through a ruined Gaza Strip, built from its real outline, towns and roads. He scavenges for the camp, avoids patrols, crosses the strip through tunnels, queues at food distributions and makes it through seven days.

The child never fights. Being caught or collapsing fades out, and he wakes back at camp.

## Play

```bash
npm install
npm run dev      # dev server with hot reload
```

Then open the URL Vite prints (http://localhost:5173 by default). Fonts load from Google Fonts, so it needs an internet connection.

`npm run build` writes a static site to `dist/` that can be hosted anywhere, including a GitHub Pages subpath. `npm run preview` serves that build locally.

**Desktop:** W/S walk, A/D turn, mouse to look, Shift run, C crouch, Space jump, E interact, F lantern, G shout, 1/2/3 eat/drink/heal, M map.

**Phone and tablet:** touch controls turn on automatically: a left thumbstick to walk and turn, drag to look, and on-screen buttons. Add `?touch` to the URL to force them on.

## Tuning

Balance settings are plain objects in [`src/config/tuning.js`](src/config/tuning.js):

| Object | Controls                                                  |
| ------ | --------------------------------------------------------- |
| `UB`   | Underground: lantern drain, hunger, darkness, supplies    |
| `AS`   | Air strikes: frequency, warning time, damage radius       |
| `DC`   | Food distribution: hours, queue speed, stock, scramble    |
| `RC`   | Night looters: how strong shouting, light and the pot are |
| `KC`   | Donkey cart: how often, speed, hours                      |

Text and item tables live in `src/data/`: `text.js` (keepsakes, `SLOGANS` graffiti) and `items.js` (item kinds, food kinds, weapons).

## Project layout

```
index.html                markup only (HUD, menus, map)
src/main.js               startup: imports modules in order, wires input, starts the loop
src/loop.js               per-frame step(), render(), resolution watchdog
src/state/                game.js (save state G, player P, days, saving), session.js (mode, camera, timers)
src/systems/              gameplay: player, army, items, actions, distribution, cart,
                          looters, strikes, tunnel navigation, ambient world, camera
src/actors/               meshes for people, soldiers, crowd, cart, looters, items, strike effects
src/world/                terrain, colliders, ruins, camps, tunnel network
src/render/               renderer and lights, post-processing shader, textures, batching, sky
src/ui/                   HUD, map and minimap, on-screen messages
src/input/                keyboard and mouse, touch controls
src/audio/sfx.js          sound effects and ambience
src/core/                 math, seeded RNG, DOM helpers
src/config/tuning.js      balance settings
src/data/                 geo.json (map), text, item tables
src/debug.js              window.__g, a handle for poking at the game from the console
```

The world and its actors are generated from a seeded RNG while their modules load. `main.js` imports `render/`, `world/` and `actors/` first, in a fixed order, so the world comes out the same every time. Keep that order, and keep `actors/` free of imports from `systems/`, `state/` and `ui/`.

Modules in `systems/`, `state/`, `ui/` and `input/` import each other freely, so they must not run game code while loading. Put DOM and event wiring in an `init*()` function called from `main.js`. Shared values that several modules change belong in `state/session.js`.

`npm run format` runs Prettier.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the ODbL.
- Administrative boundaries from [geoBoundaries](https://www.geoboundaries.org/) (CC BY 4.0).
- Scale is 1 game metre to 32 real metres. Roads are simplified. Tunnels, camps, distribution centres and patrols are fictional.
- Rendering by [three.js](https://threejs.org/). Fonts are Gaegu and Aref Ruqaa from Google Fonts.
