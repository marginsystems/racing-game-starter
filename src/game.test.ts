import assert from 'node:assert/strict';
import { test } from 'node:test';
import settings from '../game.json' with { type: 'json' };
import { LIMITS } from '../game-settings.mjs';
import { GAME, playOf, readSettings, settingsInPage, storageKey } from './game.ts';
import { CAR_PAINTS, paintById } from './world/car-model.ts';

test('game.json is complete, and the game takes every value in it as written', () => {
  assert.ok(settings.name.trim().length > 0);
  assert.ok(settings.tagline.trim().length > 0);
  assert.match(settings.paint, /^#[0-9a-f]{6}$/i);
  assert.deepEqual(readSettings(settings), { ...readSettings({ name: '', tagline: '', paint: '' }), ...settings });
});

test('the settings come from the page, and a page without them is the sample game', () => {
  const page = (textContent: string | null) => ({ getElementById: (id: string) => (id === 'game-settings' && textContent !== null ? ({ textContent }) as HTMLElement : null) });
  const written = settingsInPage(page('{"name":"Neon Drift","tagline":"One lap","paint":"#19c3d6","rain":false}'));
  assert.deepEqual(readSettings(written), readSettings({ name: 'Neon Drift', tagline: 'One lap', paint: '#19c3d6', rain: false }));
  for (const none of [undefined, page(null), page(''), page('{}')]) assert.deepEqual(readSettings(settingsInPage(none)), GAME);
});

test('a short game.json gets the stock car on a wet night, and wild numbers are held to the limits', () => {
  const short = readSettings({ name: 'A', tagline: 'B', paint: '#112233' });
  assert.deepEqual([short.rain, short.track, short.sky, short.speed, short.nitro], [true, 'city', undefined, 1, 1]);
  const wild = readSettings({ name: 'A', tagline: 'B', paint: '#112233', track: 'moon', sky: 'noon', speed: 50, nitro: 0 });
  assert.deepEqual([wild.track, wild.sky, wild.speed, wild.nitro], ['city', undefined, LIMITS.speed[1], LIMITS.nitro[0]]);
  const words = readSettings(JSON.parse('{"name":"A","tagline":"B","paint":"#112233","speed":"fast","nitro":null}'));
  assert.deepEqual([words.speed, words.nitro], [1, 1]);
  assert.equal(readSettings({ name: 'A', tagline: 'B', paint: '#112233', track: 'mirage' }).track, 'mirage');
});

test('a calm drive is slower and has no nitro unless game.json asks for them, and a race stays the stock one', () => {
  const read = (more: object) => { const { mode, speed, nitro } = readSettings({ name: 'A', tagline: 'B', paint: '#112233', ...more }); return [mode, speed, nitro]; };
  assert.deepEqual(read({}), ['race', 1, 1]);
  assert.deepEqual(read({ mode: 'race' }), ['race', 1, 1]);
  assert.deepEqual(read({ mode: 'cruise' }), ['race', 1, 1]);
  assert.deepEqual(read({ mode: 'drive' }), ['drive', 0.6, 0]);
  assert.deepEqual(read({ mode: 'drive', speed: 0.9, nitro: 2 }), ['drive', 0.9, 2]);
  assert.deepEqual([playOf({ mode: 'race', nitro: 1 }), playOf({ mode: 'drive', nitro: 0 }), playOf({ mode: 'drive', nitro: 2 })], [{ scored: true, nitro: true }, { scored: false, nitro: false }, { scored: false, nitro: true }]);
});

test('the car starts in the game colour and no colour is offered twice', () => {
  assert.equal(paintById(null).swatch, GAME.paint);
  assert.equal(new Set(CAR_PAINTS.map((paint) => paint.colour)).size, CAR_PAINTS.length);
});

test('saved choices use the game prefix', () => {
  assert.equal(storageKey('radio'), 'game.radio');
});
