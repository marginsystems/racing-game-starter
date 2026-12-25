import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { captureModeOf, captureStartKmh, captureStartMetres, stillAsked } from '../src/capture-mode.ts';
import { quickAsked } from '../src/render/quick-look.ts';
import { findBrowser, look, lookAddress, NO_BUILD, NO_PAGE, pageOf } from '../look.mjs';

const SHELL = 'chrome-headless-shell-linux64/chrome-headless-shell', FULL = 'chrome-linux64/chrome';
const machine = (files: readonly string[], env: Record<string, string> = {}) => ({
  env, home: '/home/me', exists: (file: string) => files.includes(file),
  list: (folder: string) => [...new Set(files.filter((file) => file.startsWith(`${folder}/`)).map((file) => file.slice(folder.length + 1).split('/')[0] ?? ''))],
});

test('the look opens a silent race on the course of the settings and takes the short way to one picture', () => {
  const { origin, pathname, search, searchParams } = new URL(lookAddress('http://127.0.0.1:4173/'));
  assert.equal(origin + pathname, 'http://127.0.0.1:4173/');
  assert.equal(searchParams.get('mute'), '1');
  assert.equal(searchParams.has('track'), false);
  assert.equal(captureModeOf(search), 'cruise');
  assert.ok(stillAsked(search) && quickAsked(search));
  assert.ok(captureStartMetres(search) > 0 && captureStartKmh(search) > 0);
});

test('the browser that a machine keeps for tests is found, the newest small one first', () => {
  const small = `/cache/pw/chromium_headless_shell-1228/${SHELL}`, older = `/cache/pw/chromium_headless_shell-999/${SHELL}`, full = `/cache/pw/chromium-1228/${FULL}`, env = { PLAYWRIGHT_BROWSERS_PATH: '/cache/pw' };
  assert.equal(findBrowser(machine([older, full, small], env)), small);
  assert.equal(findBrowser(machine([full], env)), full);
  assert.equal(findBrowser(machine([`/opt/ms-playwright/chromium-1228/${FULL}`])), `/opt/ms-playwright/chromium-1228/${FULL}`);
  assert.equal(findBrowser(machine([`/home/me/.cache/ms-playwright/chromium-1228/${FULL}`])), `/home/me/.cache/ms-playwright/chromium-1228/${FULL}`);
});

test('a named browser goes first, an installed one comes last, and none is said plainly', () => {
  const kept = `/opt/ms-playwright/chromium-1/${FULL}`, installed = '/usr/bin/chromium', PATH = '/bin:/usr/bin';
  assert.equal(findBrowser(machine([kept, installed, '/my/chrome'], { PATH, CHROME_PATH: '/my/chrome' })), '/my/chrome');
  assert.equal(findBrowser(machine([kept, installed], { PATH, CHROME_PATH: '/gone' })), kept);
  assert.equal(findBrowser(machine([installed], { PATH })), installed);
  assert.equal(findBrowser(machine([], { PATH })), null);
});

test('without a built game the look says what to run', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'no-build-'));
  await assert.rejects(look(folder), { message: NO_BUILD });
  await rm(folder, { recursive: true });
});

test('a setting that does not exist is named and no picture is taken', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'wrong-setting-')), said: string[] = [];
  await mkdir(join(folder, 'dist'));
  await writeFile(join(folder, 'dist', 'index.html'), '<title>Old</title>');
  await writeFile(join(folder, 'game.json'), JSON.stringify({ name: 'Quiet Coast', tagline: '', paint: '#e8102a', sky: 'dusk' }));
  t.mock.method(console, 'error', (line: string) => said.push(line));
  assert.equal(await look(folder), null);
  assert.match(said.join('\n'), /"dusk" for "sky"/);
  assert.equal(await readFile(join(folder, 'dist', 'index.html'), 'utf8'), '<title>Old</title>');
  await rm(folder, { recursive: true });
});

test('a browser that has no page yet is asked again, and one that never has one is said plainly', async () => {
  let asked = 0, from = 3;
  const browser = createServer((_, answer) => void answer.end(JSON.stringify(++asked < from ? [{ type: 'worker' }] : [{ type: 'worker' }, { type: 'page', webSocketDebuggerUrl: 'ws://page' }])));
  await new Promise<void>((listening) => browser.listen(0, '127.0.0.1', listening));
  const address = `127.0.0.1:${(browser.address() as AddressInfo).port}`;
  assert.equal(await pageOf(address), 'ws://page');
  assert.equal(asked, 3);
  from = Infinity;
  await assert.rejects(pageOf(address, 2), { message: NO_PAGE });
  browser.closeAllConnections();
  await new Promise((closed) => browser.close(closed));
});
