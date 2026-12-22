# Racing game starter

A 3D night drift racing game for the browser, built with [Three.js](https://threejs.org) and TypeScript. It is a complete game: a circuit in a rainy city, car physics with drifting and nitro, drift scoring, lap times, a radio, damage, touch controls and automatic graphics quality.

It is cut down from [Rainline](https://rainline.openwebarcade.com/), our open source racing game. The car, buildings and textures are compressed, so a race loads about 12 MB instead of 40 MB.

[Breeze](https://getmergestorm.com) copies this project when someone asks it for a racing game. You can use it on its own too.

## Run it

```sh
npm ci
npm run dev
```

`npm test` runs the tests. `npm run build` checks the types and writes the site to `dist`. The site is static files, so any web host can serve it.

## Make it yours

`game.json` holds the name, the line under it, the car's first colour and whether it starts in the rain. The rest is ordinary source: [AGENTS.md](AGENTS.md) says where everything is.

## License

The code is [MIT](LICENSE). The models, textures, sounds, music and fonts keep their own licenses, listed in [ASSETS.md](ASSETS.md). Some of them ask for credit, so keep that file with the game.
