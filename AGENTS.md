# Racing game

A 3D drift racing game on Three.js and TypeScript, built with Vite. It has two courses, Midnight Loop (a city at night) and Mirage Coast (a coast road by day, dusk and night). It runs in the browser; `serve.mjs` only hands out the built files. Change it in place: do not rewrite it in another engine or start again from an empty page.

## Commands

- `npm run settings`: writes `game.json` into the built page, `dist/index.html`. Under a second, and needs no packages. A value that a setting does not take stops it: the line names the setting and the values it takes, and the page stays as it was. When the city cannot show the chosen light, it prints one line that says what the player gets instead: pass that on. The packed game comes built. In a fresh clone there is no `dist` yet: run `npm run build` once first.
- `npm run build`: checks the types, then writes the site to `dist`. About 10 seconds. If `node_modules` is missing, run `npm ci` first.
- `npm test`: every test, about a minute on a small machine. Run it after changing code in `sim/` or `src/`.
- A change to `game.json` alone needs no new build and no tests once there is a `dist`: run `npm run settings`. In Mergestorm, then publish it.
- `npm run dev` or `npm start`: serves the game. `npm start` serves `dist`, so build first.
- A new package goes under `devDependencies` when Vite bundles it, like `three`, and under `dependencies` only when the server itself (`serve.mjs`) needs it.

## The changes people ask for most

`game.json` is written into the built page, so run `npm run settings` after a change.

| Asked for | Change |
| --- | --- |
| Another name or line under it | `name`, `tagline`. The name is also the page title, a sign and the banner over the road in the city, and the lettering on the back of the four liveries. A car in a plain paint does not carry it. Every car has STRADA in raised letters between the rear lamps: that is part of the model. |
| Another car colour | `paint`, a hex colour such as `"#e8102a"` |
| Dry road | `"rain": false` |
| Another place | `"track": "mirage"`, a coast road by the sea. `"city"` is a city. Both stay in the menu; this is the one that opens first. |
| A calm drive, no race | `"mode": "drive"`. No countdown, lap clock, score, drift points or damage number, no nitro, and a slower, softer car: 83 mph instead of 139. The button in the menu says Drive. `speed` and `nitro` go first when they are there, so leave them out for the calm car. `"race"` is the game without the setting. |
| A faster or slower car | `speed`, from 0.6 to 1.5. 1 is stock, 1.3 is 30% more top speed and power. The speed dial grows with it. |
| More or less nitro | `nitro`, from 0.5 to 8. A full tank lasts that many times as long. It also pushes harder and fills faster: twice as much at 4. |
| Another time of day | `sky`: `"sunrise"`, `"day"`, `"sunset"`, `"night"` or `"day-to-night"`. It holds on both courses, for the whole lap. |

What each `sky` shows:

| `sky` | Coast road | City |
| --- | --- | --- |
| `"sunrise"` | low sun, pale and cool | sunset, the nearest light the city has |
| `"day"` | afternoon sun | sunset, the nearest light the city has |
| `"sunset"` | low sun, warm | sunset |
| `"night"` | night, with the lit city along the road | night |
| `"day-to-night"` | day, dusk in the tunnel, night in the city and on the bridge, then day again | night |
| left out | day to night, as above | night |

The city's light is baked at night, so it has no day. On the coast it rains only at night: by day the road there is dry whatever `rain` says. Leave `sky` out when nobody asked for a time of day: with `"night"` the coast is dark for the whole lap.

"Make it faster, more nitro, sunset instead of night" is `"speed": 1.3, "nitro": 4, "sky": "sunset"`, and `"rain": false` if the road should be dry. "A calm drive by the sea at sunrise, no rain, no traffic, red car" is `"mode": "drive", "track": "mirage", "sky": "sunrise", "rain": false, "paint": "#e8102a"`. There is never any traffic: no other car is on either course.

- Other sky colours in the city: `src/render/time-of-day.ts`. Each entry of `TIMES_OF_DAY` holds the sun, the sky from top to horizon, the glow, the clouds, the fog and the picture's colours.
- Other sky colours on the coast: `DAY` and `NIGHT` in `src/world/mirage/sky.ts`, and `LOW_SUN` in `src/world/mirage/low-sun.ts` for sunrise and sunset. Keep the direction of each sun: the shadows are baked for it. `TURN` in `sim/mirage/world.ts` says where the lap from day to night changes.
- A new word for `sky`, or a new setting: `game-settings.mjs`. It holds the names, the limits and which light each course shows.
- How the car drives beyond speed and nitro (grip, drift, braking, steering): `STOCK_CAR` in `sim/coastline/garage.ts`.
- A paint: add a line to `STOCK_PAINTS` in `src/world/car-model.ts`. It appears in the lobby by itself.
- A livery: add its name to `LIVERY_IDS` and an entry to `LIVERIES` in `src/world/car-livery.ts` (copy one, change its `inks`), then a line with `livery` to `STOCK_PAINTS`. The words and signs on the cars are drawn in `src/world/car-marks.ts`.
- A course: `VENUES` in `src/world/venue.ts` lists the courses for the lobby. The centre line is a list of `straight(metres)` and `bend(radius, degrees)`: `MIDNIGHT_SECTIONS` in `sim/track.ts` and `SECTIONS` in `sim/mirage/course.ts`. The scenery is built in `src/world/city-venue.ts` and `src/world/mirage/venue.ts`. For one course only, take the other line out of `VENUES`: the picker goes away by itself. Read "Things that are easy to break" before you move a road.

## Where things are

- `sim/`: the rules and the physics, with no graphics.
  - `coastline/garage.ts`: the car's numbers. `coastline/drive.ts`: how they turn into motion, with the gears and the nitro (`CAR`).
  - `track.ts`: Midnight Loop, and what every course is made of. `mirage/`: Mirage Coast, its hills, its jump and its day.
  - `race.ts`: laps and lap times. `drift-score.ts`: drift points and combos (`DRIFT_SCORE`).
- `src/main.ts`: starts the game and runs each frame. `src/race-scene.ts` loads the courses, the car and the cockpit.
- `src/input.ts`: keyboard and gamepad. `src/hud/touch-controls.ts`: the phone buttons. `src/hud/quick-buttons.ts`: mute and pause at the top right of a race with a keyboard. A phone has no mute button there or in the menu: it is under Pause, Settings in a race and under Settings in the menu. The keys shown in the menu and at the start of a race are in `src/hud/controls-list.ts`.
- `src/hud/hud.ts`: everything on screen. `lobby.ts` is the menu, `speed-cluster.ts` the dial, `race-readout.ts` the times, `settings-panel.ts` the settings. The styles are in `src/styles/`: `tokens.css` (colours and sizes), `menu.css`, `hud.css` and `drive.css`, `touch.css`. Keep everything at the bottom above `--floor`: a Mergestorm preview puts a 32 pixel bar over the bottom of the page. On phones, place everything at the top from `--ceiling`, which stays below the notch.
- `src/world/car-model.ts`: the car, its paints and lights. `src/world/cockpit.ts`: the dials and mirrors inside. `src/world/skyline.ts`, `scenery.ts`, `trees.ts`: the city.
- `src/camera/chase-camera.ts`: the cameras. `menu-view.ts` keeps the car clear of the menu on every screen, and `cabin-view.ts` is the driver's seat. `src/fx/`: rain, smoke, skid marks, sparks. `src/audio/`: sounds and the radio.
- `src/render/`: the renderer, the sky, lighting and quality levels.
- `public/`: models, textures, sounds. Every file has a row in `ASSETS.md` with its author and license. Add a row when you add a file, and keep the credits: some licenses require them.

## How to check a change

- A setting in `game.json`: run `npm run settings` and publish it. No test needs a change: `src/game.test.ts` only checks that every value is there and can be used.
- The first screen, while the game loads, is a picture with the name on it. It is in `index.html` and `src/styles/cover.css`, and `src/hud/cover.ts` fades it into the menu. A shared link shows the same picture. The pictures are in `public/share/`, one for each car colour, place and light, and where it can rain one with a wet and one with a dry road; `first-screen.mjs` holds the rule and `npm run settings` applies it. After a change to how the game looks, put your own 1200 × 630 picture in `public/`, name it in the `og:image` tag and in `<div id="cover" hidden><img src="..." alt="" /></div>` of `index.html`, and drop the lines for `og:image` and `cover` from `PLACES` in `settings.mjs`.
- Code: `npm run typecheck`, then the test file beside the file you changed, for example `node --test src/hud/lobby.test.ts`. `npm test` runs everything.
- The stock car's own numbers (`STOCK_CAR` in `sim/coastline/garage.ts`, `CAR` in `sim/coastline/drive.ts`) are pinned by the recorded drives in `sim/coastline/race.test.ts`. If you change that car on purpose, expect those to fail. Most are stored as a checksum: a failing test prints the new value as `actual`, so copy it over the old one.

## Things that are easy to break

- The city's light is baked for Midnight Loop at night, in `public/circuit/`. If the centre line changes, the road falls back to even light and the walls keep a plain night tone, and the checks in `src/world/circuit-light.test.ts` no longer match: change those checks with the track. Keep a new circuit inside the area in `VOLUME` (`src/world/circuit-light.ts`).
- Mirage Coast's light is baked in `public/mirage/light.bin` for its buildings and road as they are. If they change, the file no longer fits, the console says so, and the course keeps its live lights without the baked ones. Its tunnel, ramp and jump use the distances in `STATION` (`sim/mirage/course.ts`): change them together with `SECTIONS`.
- Mirage Coast's land, rocks, plants, houses and poles are placed for its road, in `public/mirage/coast/land.bin` and `dress.bin`. There is no tool here to place them again: if you move that road, they stay where they are, and `test/mirage-assets.test.ts` fails when one ends up on it.
- The `.bin` files in `public/` are packed with gzip, because many hosts do not compress them on the way. `loadBytes` (`src/world/load-bytes.ts`) unpacks them. Pack a new one under its own name (`gzip -9 -c light.bin > packed && mv packed light.bin`), or a test fails.
- Only Mirage Coast's own code and files may load `public/mirage/`, so the first race stays quick to load.
- Distances are in metres and speeds in metres per second. The physics runs on a fixed step, separate from drawing.
- Saved choices use the key prefix in `src/game.ts`.
- Use no real car brand, logo, livery or track name. The car is called the Strada.
- A new car model needs the same part names as `public/models/strada.glb`: `WheelFL`, `WheelFR`, `WheelRL`, `WheelRR`, each with a `_Spin` child. `src/world/car-model.test.ts` checks them.

## Look at your change

A change to `game.json` alone needs no look: every value is checked and tested, and `npm run settings` says when a place does not have it.

After a change to the page or the scene, run `npm run build && npm run look`. It takes one small picture, 640 × 360, of the start of a race with the present settings and writes it to `.scratch/look.png`. It uses the browser that is already on the machine and stays silent. When the page reports an error, it prints it. With 4 processors and no graphics card it takes 20 to 40 seconds on the coast road and 10 to 25 in the city, depending on the machine.

For anything else open the game yourself, always with `?mute=1`. `&track=city` or `&track=mirage` picks the course, and V changes the camera in a race. A machine without a graphics card draws on the processor, and a large picture takes minutes: 1440 × 810 took more than five. The game notices such a machine by itself: it starts at the lowest graphics level, draws the menu once and rests until a click, a key or a new window size. When `body[data-still="done"]` appears, take the picture. Open one page at a time.

- `?mute=1&still=1` draws the menu once on any machine.
- `?mute=1&capture=drift` starts in a race and drives itself. Add `&still=1` for one picture of the race, `&track=mirage` for the other course and `&view=cockpit` for the driver's seat.

Before this project was packed, the menu and a race were pictured at 1440 and 390 pixels wide, in a chat's side panel, on a small phone and a phone held sideways, in rain and dry, at night and at sunset, with short and long names, and Mirage Coast and the cockpit on a desktop and a phone: no errors, nothing cut off, nothing overlapping.

Keep pictures and test scripts out of the project, or in `.scratch`, which git ignores. A picture without a graphics card is dark and rough compared with what players see. Judge the layout and the colours in it, not the smoothness.

## Bigger 3D work

For new models, lighting, water, skies or characters, read the matching guide in https://github.com/marginsystems/threejs-game-rendering (`skills/threejs-game-rendering/SKILL.md` first).
