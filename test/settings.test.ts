import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, link, mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { PICTURE_COLOURS, pictureFor } from '../first-screen.mjs';
import { SKY_NAMES } from '../game-settings.mjs';
import { applySettings } from '../settings.mjs';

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

test('a shared link and the first screen show the same picture, for every colour and place', () => {
  for (const paint of Object.values(PICTURE_COLOURS)) {
    for (const start of [{ track: 'city' }, { track: 'mirage' }, ...SKY_NAMES.flatMap((sky) => [{ track: 'city', sky }, { track: 'mirage', sky }])].flatMap((place) => [{ ...place, rain: true }, { ...place, rain: false }])) {
      const html = applySettings(page, { ...settings, paint, ...start }), picture = pictureFor({ paint, ...start });
      assert.equal(/<meta property="og:image" content="([^"]*)"/.exec(html)?.[1], picture);
      assert.equal(/<div id="cover"[^>]* hidden><img src="([^"]*)"/.exec(html)?.[1], picture);
    }
  }
});

test('the first screen carries the name as the menu writes it', () => {
  assert.match(applySettings(page, settings), /<h1 class="title" style="--word: 5">NEON DRIFT<\/h1>/);
  assert.match(applySettings(page, { ...settings, name: 'Tom & Jerry <Night>' }), /<h1 class="title" data-long="on" style="--word: 7">TOM &amp; JERRY &lt;NIGHT&gt;<\/h1>/);
});

async function packedGame(work: (game: { folder: string; run: () => Promise<{ stdout: string; stderr: string }>; edit: (file: string) => Promise<void>; renewed: () => Promise<boolean[]> }) => Promise<void>) {
  const folder = await mkdtemp(join(tmpdir(), 'packed-game-'));
  const packed = new Date('2026-01-01T00:00:00Z');
  try {
    for (const name of ['src', 'public', 'dist', 'dist/assets', 'node_modules']) await mkdir(join(folder, name));
    for (const name of ['settings.mjs', 'first-screen.mjs', 'game-settings.mjs']) await copyFile(new URL(`../${name}`, import.meta.url), join(folder, name));
    await writeFile(join(folder, 'package.json'), '{}');
    await writeFile(join(folder, 'src/main.ts'), 'export {};');
    await writeFile(join(folder, 'public/car.glb'), 'car');
    await writeFile(join(folder, 'dist/index.html'), page);
    await writeFile(join(folder, 'dist/assets/main.js'), 'main');
    await link(join(folder, 'public/car.glb'), join(folder, 'dist/car.glb'));
    for (const name of ['src/main.ts', 'public/car.glb', 'dist/index.html', 'dist/assets/main.js', 'dist/assets', 'package.json', 'settings.mjs', 'first-screen.mjs', 'game-settings.mjs', 'src', 'public', 'dist']) await utimes(join(folder, name), packed, packed);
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

test('a sky the city does not have is told in the last line, and the other skies need no word', async () => {
  await packedGame(async ({ folder, run }) => {
    for (const [sky, said] of [['sunrise', /^dist\/index\.html is now "Neon Drift"\nThe city, which the player can pick in the menu, has no "sunrise": it is at sunset there, [^\n]*\n$/], ['sunset', /^dist\/index\.html is now "Neon Drift"\n$/]] as const) {
      await writeFile(join(folder, 'game.json'), JSON.stringify({ ...settings, track: 'mirage', sky }));
      assert.match((await run()).stdout, said);
    }
  });
});

test('a value no setting takes stops the script with a plain line, and the page stays as it was', async () => {
  await packedGame(async ({ folder, run, renewed }) => {
    await writeFile(join(folder, 'game.json'), JSON.stringify({ ...settings, sky: 'noon', speed: 3 }));
    await assert.rejects(run(), { code: 1, stdout: '', stderr: 'game.json has "noon" for "sky". It takes "sunrise", "day", "sunset", "night" or "day-to-night".\ngame.json has 3 for "speed". It takes a number from 0.6 to 1.5.\nNothing was changed.\n' });
    assert.equal(await readFile(join(folder, 'dist/index.html'), 'utf8'), page);
    assert.deepEqual(await renewed(), [false, false, false]);
  });
  assert.throws(() => applySettings(page, { ...settings, sky: 'noon' }), /"noon" for "sky"/);
});
