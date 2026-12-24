import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const [, , address, pictures, look, menuLimit] = process.argv;
const tour = process.env.TOUR === "1";
const desktop = { name: "desktop", viewport: { width: 1440, height: 900 } };
const onlyInTheRainLook = ["side-panel", "phone-sideways", "phone-notch-sideways"];
const screens = menuLimit ? [desktop] : [
  desktop,
  { name: "side-panel", viewport: { width: 330, height: 760 } },
  { name: "chat-panel", viewport: { width: 737, height: 746 } },
  { name: "phone", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "small-phone", viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
  { name: "phone-sideways", viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  { name: "phone-notch", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, notch: { top: 47, bottom: 34, left: 0, right: 0 } },
  { name: "phone-notch-sideways", viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, notch: { top: 0, bottom: 21, left: 47, right: 47 } },
].filter(({ name }) => process.env.TOUR !== "0" || !onlyInTheRainLook.includes(name));
const noNotch = { top: 0, bottom: 0, left: 0, right: 0 };
const scenes = menuLimit ? { menu: "?mute=1" } : { loading: "?mute=1", menu: "?mute=1", race: "?mute=1&track=city&capture=drift&still=1" };
const tourScenes = { cockpit: "?mute=1&track=city&capture=drift&still=1&view=cockpit", mirage: "?mute=1&track=mirage&capture=drift&still=1" };
const tourScreens = ["desktop", "phone", "phone-notch"];
const glyphs = { above: 0.15, below: 0.12 };
const problems = [];

function coverEdges({ top, bottom, left, right }) {
  const covers = [
    ["the bottom edge", `left:0;right:0;bottom:0;height:${Math.max(32, bottom)}px`],
    ["the notch", `left:0;right:0;top:0;height:${top}px`],
    ["the notch", `top:0;bottom:0;left:0;width:${left}px`],
    ["the notch", `top:0;bottom:0;right:0;width:${right}px`],
  ];
  for (const [name, place] of covers) document.body.insertAdjacentHTML("beforeend", `<div data-cover="${name}" style="position:fixed;${place};z-index:99;background:#18181b"></div>`);
}

function everythingHasArrived() {
  return document.getAnimations().every((motion) => motion.playState === "finished" || motion.effect.getComputedTiming().endTime === Infinity);
}

function layoutProblems({ above, below }) {
  const seen = { opacityProperty: true, visibilityProperty: true };
  const shown = [...document.querySelectorAll("#hud *")].filter((part) => part.checkVisibility(seen));
  const found = [];
  const pieces = [];
  if (document.documentElement.scrollWidth > window.innerWidth) found.push("the page scrolls sideways");
  for (const part of shown) {
    const words = [...part.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim() !== "");
    if (words.length === 0 && part.tagName !== "BUTTON") continue;
    const box = part.getBoundingClientRect();
    const label = `${part.className || part.tagName} "${part.textContent.trim().slice(0, 30)}"`;
    const range = document.createRange();
    range.selectNodeContents(part);
    const spare = getComputedStyle(part).textOverflow === "ellipsis" ? 0.05 : 1;
    for (const line of words.length > 0 ? range.getClientRects() : []) {
      if (line.right > box.right + spare || line.left < box.left - spare) found.push(`${label} is cut off`);
      if (line.right > window.innerWidth || line.left < 0) found.push(`${label} runs off the page`);
      pieces.push({ part, label, box: { left: line.left, right: line.right, top: line.top + line.height * above, bottom: line.bottom - line.height * below } });
    }
    if (part.tagName === "BUTTON") pieces.push({ part, label, box, whole: true });
  }
  for (const part of document.querySelectorAll("#hud > *")) {
    const style = getComputedStyle(part);
    if (part.checkVisibility(seen) && style.position !== "static" && style.backgroundColor !== "rgba(0, 0, 0, 0)" && part.getBoundingClientRect().width < window.innerWidth) pieces.push({ part, label: part.className, box: part.getBoundingClientRect() });
  }
  for (const cover of document.querySelectorAll("[data-cover]")) pieces.push({ part: cover, label: cover.dataset.cover, box: cover.getBoundingClientRect() });
  const within = (inner, outer) => inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom;
  const writtenOn = (button, words) => button.whole && button.part.parentElement.contains(words.part) && getComputedStyle(words.part).pointerEvents === "none" && within(words.box, button.box);
  pieces.forEach((a, i) => pieces.slice(i + 1).forEach((b) => {
    if (a.part.contains(b.part) || b.part.contains(a.part) || (a.part.dataset.cover && b.part.dataset.cover) || writtenOn(a, b) || writtenOn(b, a)) return;
    const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
    const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (across > 2 && down > 4) found.push(`${a.label} and ${b.label} overlap`);
  }));
  for (const drawing of shown.filter((part) => part.matches(".course-outline"))) {
    const name = pieces.find(({ part, whole }) => !whole && part.closest(".track-option") && part.closest(".track-card") === drawing.closest(".track-card"));
    if (name && drawing.getBoundingClientRect().top < name.box.bottom) found.push(`the course drawing reaches into ${name.label}`);
  }
  return [...new Set(found)];
}

function controlProblems([touch, race]) {
  const shown = (selector) => [...document.querySelectorAll(selector)].some((part) => part.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const wanted = { ".quick-mute": !touch, ".quick-pause": !touch && race, ".lobby .keys": !touch && !race, ".touch-button": touch && race };
  return Object.entries(wanted).flatMap(([selector, there]) => (shown(selector) === there ? [] : [`${selector} is ${there ? "missing" : "shown"}`]));
}

for (const { name, notch = noNotch, ...screen } of screens) {
  for (const [scene, query] of Object.entries({ ...scenes, ...(tour && tourScreens.includes(name) ? tourScenes : {}) })) {
    const browser = await chromium.launch();
    const page = await browser.newPage(screen);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send("Emulation.setSafeAreaInsetsOverride", { insets: notch });
    const found = [];
    page.on("console", (message) => { if (message.type() === "error") found.push(message.text()); });
    page.on("pageerror", (error) => found.push(String(error)));
    page.on("response", (response) => {
      const page = response.request().resourceType() === "document", html = (response.headers()["content-type"] ?? "").includes("text/html");
      if (response.status() >= 400) found.push(`${response.status()} ${response.url()}`);
      else if (html && !page) found.push(`missing file ${response.url()}`);
    });
    const loading = scene === "loading";
    if (loading) await page.route(/\.js$/, () => undefined);
    const started = Date.now();
    await page.goto(address + query, { waitUntil: loading ? "commit" : "load" });
    if (loading) await page.waitForFunction(() => document.fonts.size > 0 && document.fonts.status === "loaded" && document.querySelector("#cover img:not(.waiting)")?.naturalWidth > 0, null, { timeout: 60_000 });
    await page.evaluate(coverEdges, notch);
    if (loading) await page.waitForTimeout(1_000);
    else {
      await page.waitForSelector('body[data-still="done"]', { timeout: 240_000 });
      await page.waitForFunction(everythingHasArrived, null, { timeout: 60_000 });
    }
    const picture = await page.screenshot({ timeout: 240_000 });
    const seconds = (Date.now() - started) / 1000;
    writeFileSync(`${pictures}/${look}-${name}-${scene}.png`, picture);
    found.push(...await page.evaluate(layoutProblems, glyphs));
    if (!loading) found.push(...await page.evaluate(controlProblems, [screen.hasTouch === true, scene !== "menu"]));
    if (loading && !(await page.evaluate(() => document.querySelector(".cover-words")?.checkVisibility({ opacityProperty: true })))) found.push("the first screen has no name");
    if (menuLimit && seconds > Number(menuLimit)) found.push(`took ${seconds.toFixed(1)}s, more than ${menuLimit}s`);
    console.log(`${look} ${name} ${scene} ${seconds.toFixed(1)}s: ${found.join("; ") || "nothing wrong"}`);
    problems.push(...found);
    await browser.close();
  }
}

process.exit(problems.length > 0 ? 1 : 0);
