# Racing game

A 3D night drift racing game on Three.js and TypeScript, built with Vite. It runs in the browser with no server code. Change it in place: do not rewrite it in another engine or start again from an empty page.

## Commands

- `npm run build`: checks the types, then writes the site to `dist`. About 10 seconds.
- `npm test`: every test, about a minute on a small machine. Run it after changing code in `sim/` or `src/`.
- A change to `game.json` alone (name, tagline, paint, rain) needs neither. In Mergestorm, publish it: publishing runs the build.
- `npm run dev` or `npm start`: serves the game. `npm start` serves `dist`, so build first.

## Where things are

- `game.json`: the name, the tagline, the car's first colour (`paint`, a hex colour) and `rain`. Built into the page, so build again after a change.
- `sim/`: the rules and the physics, with no graphics.
  - `coastline/garage.ts`: how the race car drives: power, grip, drift, braking, top speed. Change these numbers first.
  - `car.ts`: the shared car numbers (`CAR`), such as nitro and gears.
  - `track.ts`: the circuit. `switchbackPoints` is the centre line; `DUSK_CIRCUIT` has the widths.
  - `race.ts`: laps and lap times. `drift-score.ts`: drift points and combos (`DRIFT_SCORE`).
- `src/main.ts`: starts the game and runs each frame. `src/race-scene.ts` loads the world and the car.
- `src/input.ts`: keyboard and gamepad. `src/hud/touch-controls.ts`: the phone buttons.
- `src/hud/hud.ts` and `src/styles/hud.css`: the menu, the panels and the messages on screen. Keep everything at the bottom above `--floor`: a Mergestorm preview puts a 32 pixel bar over the bottom of the page. On phones, place everything at the top from `--ceiling`, which stays below the notch.
- `src/world/car-model.ts`: the car model, its paints (`STOCK_PAINTS`) and lights. `src/world/skyline.ts`, `scenery.ts`, `trees.ts`: the city.
- `src/camera/chase-camera.ts`: the cameras. `src/fx/`: rain, smoke, skid marks, sparks. `src/audio/`: sounds and the radio.
- `src/render/`: the renderer, lighting and quality levels.
- `public/`: models, textures, sounds. Every file has a row in `ASSETS.md` with its author and license. Add a row when you add a file, and keep the credits: some licenses require them.

## Things that are easy to break

- The city's light is baked for this circuit at night, in `public/circuit/`. If the centre line changes, the road falls back to even light and the walls keep a plain night tone, and the checks in `src/world/circuit-light.test.ts` no longer match: change those checks with the track. Keep a new circuit inside the area in `VOLUME` (`src/world/circuit-light.ts`). The drift arrows in `src/world/track-mesh.ts` and the drift demo in `src/capture-mode.ts` use the distances in `SWITCHBACK`.
- The scene is made for night. There is no day sky or day lighting in the project. For daytime, add a sky picture and new lights, and say that it is a bigger change.
- Distances are in metres and speeds in metres per second. The physics runs on a fixed step, separate from drawing.
- Saved choices use the key prefix in `src/game.ts`.
- Use no real car brand, logo, livery or track name. The car is called the Strada.
- A new car model needs the same part names as `public/models/strada.glb`: `WheelFL`, `WheelFR`, `WheelRL`, `WheelRR`, each with a `_Spin` child. `src/world/car-model.test.ts` checks them.

## Look at your change

Open the game with `?mute=1` so it stays silent.

A machine without a graphics card draws on the processor, and one frame takes 10 seconds or more. The game notices this by itself: it starts at the lowest graphics level, draws the menu once and rests until a click, a key or a new window size. When `body[data-still="done"]` appears, take the picture. Allow two minutes for each page, and open one page at a time.

- `?mute=1&still=1` draws the menu once on any machine.
- `?mute=1&capture=drift` starts in a race and drives itself. Add `&still=1` for one picture of the race.

Before this project was packed, the menu and a race were pictured at 1440 and 390 pixels wide, on a small phone and a phone held sideways, in rain and dry, with short and long names: no errors, nothing cut off, nothing overlapping. Look again only after a change to the page or the scene, not after a new name, tagline, paint or rain.

Keep pictures and test scripts out of the project, or in `.scratch`, which git ignores. A picture without a graphics card is dark and rough compared with what players see. Judge the layout and the colours in it, not the smoothness.

## Bigger 3D work

For new models, lighting, water, skies or characters, read the matching guide in https://github.com/marginsystems/threejs-game-rendering (`skills/threejs-game-rendering/SKILL.md` first).
