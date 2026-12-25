import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gameServer } from './serve.mjs';
import { writeSettings } from './settings.mjs';

export const LOOK = { width: 640, height: 360, seconds: 170, file: '.scratch/look.png' };
export const NO_BUILD = 'There is no built game to look at. Run npm run build first.';
export const NO_BROWSER = 'No browser found. Name one in CHROME_PATH, or open the game yourself with npm run start.';

export const NO_PAGE = 'The browser opened no page.';

const IS_READY = `document.body?.dataset.still === 'done' && document.body.dataset.scene === 'shown'
  && document.getAnimations().every((change) => change.playState !== 'running' || change.effect.getComputedTiming().endTime === Infinity)`;
const KEPT = [
  'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell', 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-mac/headless_shell',
  'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
];
const INSTALLED = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];
const ON_A_MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export const lookAddress = (base) => new URL('?mute=1&capture=cruise&at=60&kmh=30&still=1&quick=1', base).href;

const names = (folder) => { try { return readdirSync(folder); } catch { return []; } };
const release = (name) => Number(name.split('-').at(-1)) || 0;

export function findBrowser({ env = process.env, home = homedir(), exists = existsSync, list = names } = {}) {
  const stores = [env.PLAYWRIGHT_BROWSERS_PATH, '/opt/ms-playwright', join(home, '.cache/ms-playwright'), join(home, 'Library/Caches/ms-playwright')].filter(Boolean);
  const inStores = ['chromium_headless_shell-', 'chromium-'].flatMap((kind) => stores.flatMap((store) => list(store).filter((name) => name.startsWith(kind)).sort((a, b) => release(b) - release(a)).flatMap((name) => KEPT.map((file) => join(store, name, file)))));
  const onPath = (env.PATH ?? '').split(delimiter).filter(Boolean).flatMap((folder) => INSTALLED.map((name) => join(folder, name)));
  return [env.CHROME_PATH, ...inStores, ...onPath, ON_A_MAC].find((file) => file && exists(file)) ?? null;
}

async function openBrowser(file, folder) {
  const { width, height } = LOOK;
  const browser = spawn(file, [
    '--headless', '--remote-debugging-port=0', `--user-data-dir=${folder}`, `--window-size=${width},${height}`, '--mute-audio', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((resolve, reject) => {
    let said = '';
    browser.once('error', reject);
    browser.once('exit', () => reject(new Error(`The browser did not start: ${said.trim().split('\n').at(-1)}`)));
    browser.stderr.on('data', (part) => {
      said += part;
      const found = /DevTools listening on ws:\/\/([^/\s]+)/.exec(said);
      if (found) resolve(found[1]);
    });
  });
  return { browser, address };
}

export async function pageOf(address, tries = 50) {
  for (let left = tries; left > 0; left -= 1) {
    const pages = await (await fetch(`http://${address}/json/list`)).json(), page = pages.find(({ type }) => type === 'page');
    if (page) return page.webSocketDebuggerUrl;
    await pause(100);
  }
  throw new Error(NO_PAGE);
}

async function openPage(address) {
  const socket = new WebSocket(await pageOf(address)), waiting = new Map(), problems = [];
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('The browser does not answer.')); });
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data);
    if (id) {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error) reject(new Error(error.message)); else resolve(result);
    } else if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(params.args.map((arg) => arg.description ?? arg.value).join(' '));
    else if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(`${params.entry.text} ${params.entry.url ?? ''}`.trim());
  };
  socket.onclose = () => { for (const { reject } of waiting.values()) reject(new Error('The browser closed.')); };
  let last = 0;
  const ask = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++last, { resolve, reject });
    socket.send(JSON.stringify({ id: last, method, params }));
  });
  return { ask, problems, close: () => socket.close() };
}

async function pictureOf(page, address) {
  await Promise.all([page.ask('Runtime.enable'), page.ask('Log.enable'), page.ask('Page.enable'), page.ask('Emulation.setDeviceMetricsOverride', { width: LOOK.width, height: LOOK.height, deviceScaleFactor: 1, mobile: false })]);
  await page.ask('Page.navigate', { url: address });
  const isReady = async () => (await page.ask('Runtime.evaluate', { expression: IS_READY, returnByValue: true })).result.value === true;
  while (!await isReady()) {
    if (page.problems.length > 0) return null;
    await pause(200);
  }
  return Buffer.from((await page.ask('Page.captureScreenshot', { format: 'png' })).data, 'base64');
}

export async function look(project) {
  const dist = join(project, 'dist'), from = Date.now();
  if (!existsSync(join(dist, 'index.html'))) throw new Error(NO_BUILD);
  if (!await writeSettings(project)) return null;
  const file = findBrowser();
  if (!file) throw new Error(NO_BROWSER);
  const server = await gameServer(dist), folder = await mkdtemp(join(tmpdir(), 'look-'));
  await new Promise((listening) => server.listen(0, '127.0.0.1', listening));
  let browser = null;
  try {
    const opened = await openBrowser(file, folder);
    browser = opened.browser;
    const page = await openPage(opened.address), out = join(project, LOOK.file), late = new AbortController();
    const picture = await Promise.race([
      pictureOf(page, lookAddress(`http://127.0.0.1:${server.address().port}/`)),
      pause(LOOK.seconds * 1000, null, { signal: late.signal }).then(() => { throw new Error(`The game had no picture after ${LOOK.seconds} seconds.`); }),
    ]).finally(() => late.abort());
    if (picture) {
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, picture);
    }
    page.close();
    return { file: picture ? LOOK.file : null, seconds: Math.round((Date.now() - from) / 1000), problems: page.problems };
  } finally {
    if (browser && browser.exitCode === null) await new Promise((closed) => { browser.once('exit', closed); browser.kill('SIGKILL'); });
    server.closeAllConnections();
    server.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const looked = await look(fileURLToPath(new URL('.', import.meta.url)));
    for (const problem of looked?.problems ?? []) console.error(`The page reports: ${problem}`);
    if (looked?.file) console.log(`${looked.file} shows the start of a race, ${LOOK.width} x ${LOOK.height}, after ${looked.seconds} seconds.`);
    process.exitCode = looked?.problems.length === 0 ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
