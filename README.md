# Racing game starter

A 3D drift racing game for the browser, built with [Three.js](https://threejs.org) and TypeScript. It is a complete game: two courses (Midnight Loop, a rainy city at night, and Mirage Coast, a road by the sea with a tunnel and a jump on a suspension bridge), car physics with drifting and nitro, drift scoring, lap times, four cameras with a full cockpit, four liveries, a radio, damage, touch controls and automatic graphics quality.

It is cut down from [Rainline](https://github.com/marginsystems/rainline), our open source racing game. The car, buildings and textures are compressed, so the first race loads about 13 MB. Mirage Coast loads about 14 MB more, and only when someone picks it.

[Breeze](https://getmergestorm.com) copies this project when someone asks it for a racing game. You can use it on its own too.

## Run it

```sh
npm ci
npm run dev
```

`npm test` runs the tests. `npm run build` checks the types and writes the site to `dist`, and `npm start` serves it. The site is static files, so any web host can serve it.

## Make it yours

`game.json` holds the name, the line under it, the car's first colour, whether it starts in the rain, the time of day, the car's speed and the strength of the nitro. After a change to it, `npm run settings` writes it into the built page, with no new build. In a fresh clone, run `npm run build` once first. The rest is ordinary source: [AGENTS.md](AGENTS.md) says where everything is.

## License

The code is [MIT](LICENSE). The models, textures, sounds, music and fonts keep their own licenses, listed in [ASSETS.md](ASSETS.md). Some of them ask for credit, so keep that file with the game.
