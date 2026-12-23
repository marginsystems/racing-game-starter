import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applySettings } from '../settings.mjs';

const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const settings = { name: 'Neon Drift', tagline: 'One city, one lap', paint: '#19c3d6', rain: true };
const read = (html: string) => JSON.parse(/id="game-settings">([^<]*)</.exec(html)![1]!) as typeof settings;

test('the page carries the name, the tagline and every setting', () => {
  const html = applySettings(page, settings);
  assert.match(html, /<title>Neon Drift<\/title>/);
  assert.match(html, /<meta name="description" content="One city, one lap" \/>/);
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
