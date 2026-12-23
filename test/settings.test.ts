import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, link, mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { applySettings, PICTURE_COLOURS, PICTURE_PLACES, pictureFor } from '../settings.mjs';

const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const settings = { name: 'Neon Drift', tagline: 'One city, one lap', paint: '#19c3d6', rain: true };
const read = (html: string) => JSON.parse(/id="game-settings">([^<]*)</.exec(html)![1]!) as typeof settings;

test('the page carries the name, the tagline and every setting', () => {
  const html = applySettings(page, settings);
  assert.match(html, /<title>Neon Drift<\/title>/);
  assert.match(html, /<meta name="description" content="One city, one lap" \/>/);
  assert.match(html, /<meta property="og:title" content="Neon Drift" \/>/);
  assert.match(html, /<meta property="og:description" content="One city, one lap" \/>/);
  assert.deepEqual(read(html), settings);
});

test('a page that already has settings takes new ones, and the same ones change nothing', () => {
  const first = applySettings(page, settings);
  assert.equal(applySettings(first, settings), first);
  const second = applySettings(first, { ...settings, name: 'Harbour Run', rain: false });
  assert.match(second, /<title>Harbour Run<\/title>/);
  assert.equal(second.includes('Neon Drift'), false);
  assert.deepEqual(read(second), { ...settings, name: 'Harbour Run', rain: false });
});

test('a name with markup, quotes or dollar signs stays text', () => {
  const name = `</script><b>"Tom & Jerry's" $& $1</b>`;
  const html = applySettings(applySettings(page, { ...settings, name, tagline: name }), { ...settings, name, tagline: name });
  assert.equal(html.includes('<b>'), false);
  assert.equal(html.split('</script>').length, page.split('</script>').length);
  assert.equal(read(html).name, name);
});

test('a page without a place for the settings is refused', () => {
  assert.throws(() => applySettings('<title>x</title>', settings), /no place for the game settings/);
});

test('a shared link shows the car in the nearest colour, in the place the game starts', () => {
  for (const [settings, picture] of [
    [{ paint: '#d8dde3' }, 'share/city-white.jpg'],
    [{ paint: '#ff0000', track: 'city', sky: 'night' }, 'share/city-red.jpg'],
    [{ paint: '#8b0000', sky: 'sunset' }, 'share/sunset-red.jpg'],
    [{ paint: '#00e5ff', track: 'mirage', sky: 'sunset' }, 'share/mirage-teal.jpg'],
    [{ paint: '#0a1a80' }, 'share/city-blue.jpg'],
    [{ paint: '#39ff14' }, 'share/city-green.jpg'],
    [{ paint: '#FFD700' }, 'share/city-yellow.jpg'],
    [{ paint: '#000000' }, 'share/city-black.jpg'],
    [{ paint: '#c0c0c0' }, 'share/city-white.jpg'],
    [{ paint: '#5b2a86' }, 'share/city-purple.jpg'],
    [{ paint: '#ff69b4' }, 'share/city-pink.jpg'],
    [{ paint: '#ff8c00' }, 'share/city-orange.jpg'],
  ] as const) assert.equal(pictureFor(settings), picture, settings.paint);
  assert.match(applySettings(page, { ...settings, track: 'mirage' }), /<meta property="og:image" content="share\/mirage-teal\.jpg" \/>/);
});

test('there is a small picture for every colour and place', async () => {
  const folder = new URL('../public/share/', import.meta.url);
  const wanted = PICTURE_PLACES.flatMap((place) => Object.keys(PICTURE_COLOURS).map((colour) => `${place}-${colour}.jpg`));
  assert.deepEqual((await readdir(folder)).sort(), wanted.sort());
  for (const name of wanted) assert.ok((await stat(new URL(name, folder))).size < 200_000, name);
});

async function packedGame(work: (game: { folder: string; run: () => Promise<unknown>; edit: (file: string) => Promise<void>; renewed: () => Promise<boolean[]> }) => Promise<void>) {
  const folder = await mkdtemp(join(tmpdir(), 'packed-game-'));
  const packed = new Date('2026-01-01T00:00:00Z');
  try {
    for (const name of ['src', 'public', 'dist', 'dist/assets', 'node_modules']) await mkdir(join(folder, name));
    await copyFile(new URL('../settings.mjs', import.meta.url), join(folder, 'settings.mjs'));
    await writeFile(join(folder, 'package.json'), '{}');
    await writeFile(join(folder, 'src/main.ts'), 'export {};');
    await writeFile(join(folder, 'public/car.glb'), 'car');
    await writeFile(join(folder, 'dist/index.html'), page);
    await writeFile(join(folder, 'dist/assets/main.js'), 'main');
    await link(join(folder, 'public/car.glb'), join(folder, 'dist/car.glb'));
    for (const name of ['src/main.ts', 'public/car.glb', 'dist/index.html', 'dist/assets/main.js', 'dist/assets', 'package.json', 'settings.mjs', 'src', 'public', 'dist']) await utimes(join(folder, name), packed, packed);
    await writeFile(join(folder, 'node_modules/.package-lock.json'), '{}');
    await writeFile(join(folder, 'game.json'), JSON.stringify(settings));
    await work({
      folder,
      run: () => promisify(execFile)(process.execPath, [join(folder, 'settings.mjs')]),
      edit: (file) => writeFile(join(folder, file), 'changed'),
      renewed: async () => {
        const changed = (await stat(join(folder, 'game.json'))).mtimeMs;
        return Promise.all(['index.html', 'assets/main.js', 'car.glb'].map(async (name) => (await stat(join(folder, 'dist', name))).mtimeMs > changed));
      },
    });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

test('new settings alone leave the whole build newer than they are, also the second time', async () => {
  await packedGame(async ({ folder, run, renewed }) => {
    for (const name of ['Neon Drift', 'Harbour Run']) {
      await writeFile(join(folder, 'game.json'), JSON.stringify({ ...settings, name }));
      await run();
      assert.deepEqual(await renewed(), [true, true, true], name);
      const { mtimeMs, ctimeMs } = await stat(join(folder, 'dist/index.html'));
      assert.ok(mtimeMs < ctimeMs, 'the build is dated before the look at the sources, so a file saved meanwhile is newer');
      assert.equal(read(await readFile(join(folder, 'dist/index.html'), 'utf8')).name, name);
    }
  });
});

test('a source changed since the build keeps the build old, and the page still takes the settings', async () => {
  for (const file of ['src/main.ts', 'src/new.ts', 'package.json']) {
    await packedGame(async ({ folder, run, edit, renewed }) => {
      await edit(file);
      await run();
      assert.deepEqual(await renewed(), [true, false, false], file);
      assert.equal(read(await readFile(join(folder, 'dist/index.html'), 'utf8')).name, settings.name);
    });
  }
});
