import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const [, , project, folder, only = "", ...moments] = process.argv;
const { applySettings } = await import(new URL(`file://${project}/settings.mjs`));
const { PICTURE_COLOURS, PICTURE_PLACES } = await import(new URL(`file://${project}/first-screen.mjs`));
const { gameServer } = await import(new URL(`file://${project}/serve.mjs`));
const sample = JSON.parse(readFileSync(`${project}/game.json`, "utf8"));
const night = { track: "city", sky: "night" }, evening = { track: "city", sky: "sunset" }, wet = { rain: true }, dry = { rain: false };
const coast = (sky) => ({ track: "mirage", sky });
const start = { city: { ...night, ...wet }, "city-dry": { ...night, ...dry }, sunset: { ...evening, ...wet }, "sunset-dry": { ...evening, ...dry }, mirage: { track: "mirage", sky: "day" }, "mirage-sunrise": coast("sunrise"), "mirage-sunset": coast("sunset"), "mirage-night": { ...coast("night"), ...wet }, "mirage-night-dry": { ...coast("night"), ...dry } };
const lap = "capture=drift", placed = (metres) => ({ reads: "lap seconds", from: 0.4, drive: `capture=cruise&at=${metres}&kmh=150` });
const driftPoints = { reads: "drift points", from: 120, drive: lap }, lapSeconds = { reads: "lap seconds", from: 4, drive: lap };
const moment = { city: driftPoints, "city-dry": driftPoints, sunset: driftPoints, "sunset-dry": driftPoints, mirage: lapSeconds, "mirage-sunrise": placed(24), "mirage-sunset": placed(60), "mirage-night": placed(930), "mirage-night-dry": placed(930) };

const holdFrames = () => {
  const draw = window.requestAnimationFrame.bind(window), held = [];
  const read = {
    "drift points": () => Number(document.querySelector(".drift.on .drift-points")?.textContent.replaceAll(",", "") ?? 0),
    "lap seconds": () => (document.querySelector(".readout.lap .readout-value")?.textContent ?? "0").split(":").reduce((all, part) => all * 60 + Number(part), 0),
  };
  let wanted = null;
  window.holdAt = (reads, from) => { wanted = { reads, from }; delete document.body.dataset.held; for (const next of held.splice(0)) window.requestAnimationFrame(next); };
  window.requestAnimationFrame = (next) => {
    if (wanted && document.body.dataset.held) return held.push(next);
    return draw((now) => {
      next(now);
      if (wanted && read[wanted.reads]() >= wanted.from) document.body.dataset.held = "yes";
    });
  };
};

mkdirSync(folder, { recursive: true });
const server = await gameServer(`${project}/dist`);
await new Promise((listening) => server.listen(0, "127.0.0.1", listening));
const address = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: (process.env.CHROME_ARGS ?? "").split(" ").filter(Boolean) });
for (const place of PICTURE_PLACES) {
  for (const [colour, paint] of Object.entries(PICTURE_COLOURS)) {
    const name = `${place}-${colour}`;
    if (!name.includes(only)) continue;
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.addInitScript(holdFrames);
    await page.route((url) => url.pathname === "/", async (route) => {
      const answer = await route.fetch();
      await route.fulfill({ response: answer, body: applySettings(await answer.text(), { ...sample, ...start[place], paint }) });
    });
    await page.goto(`${address}?mute=1&track=${start[place].track}&${moment[place].drive}`);
    await page.waitForSelector('body[data-scene="shown"]', { timeout: 60_000 });
    await page.addStyleTag({ content: "#hud { opacity: 0 !important; }" });
    for (const from of moments.length ? moments.map(Number) : [moment[place].from]) {
      await page.evaluate(([reads, at]) => window.holdAt(reads, at), [moment[place].reads, from]);
      await page.waitForSelector("body[data-held]", { timeout: 90_000 });
      writeFileSync(`${folder}/${name}${moments.length ? `-${from}` : ""}.jpg`, await page.screenshot({ type: "jpeg", quality: place.startsWith("mirage-") ? 80 : 84 }));
    }
    console.log(name);
    await page.close();
  }
}
await browser.close();
server.closeAllConnections();
server.close();
