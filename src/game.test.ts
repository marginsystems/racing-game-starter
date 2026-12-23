import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME, LIMITS, longestWord, readSettings, SKY_NAMES, storageKey } from './game.ts';
import { CAR_PAINTS, paintById } from './world/car-model.ts';

test('the game settings are complete', () => {
  assert.ok(GAME.name.trim().length > 0);
  assert.ok(GAME.tagline.trim().length > 0);
  assert.match(GAME.paint, /^#[0-9a-f]{6}$/i);
  assert.equal(typeof GAME.rain, 'boolean');
  assert.ok(SKY_NAMES.includes(GAME.sky));
  for (const setting of ['speed', 'nitro'] as const) assert.ok(GAME[setting] >= LIMITS[setting][0] && GAME[setting] <= LIMITS[setting][1]);
});

test('a short game.json gets the stock car on a wet night, and wild numbers are held to the limits', () => {
  const short = readSettings({ name: 'A', tagline: 'B', paint: '#112233' });
  assert.deepEqual([short.rain, short.sky, short.speed, short.nitro], [true, 'night', 1, 1]);
  const wild = readSettings({ name: 'A', tagline: 'B', paint: '#112233', sky: 'noon', speed: 50, nitro: 0 });
  assert.deepEqual([wild.sky, wild.speed, wild.nitro], ['night', LIMITS.speed[1], LIMITS.nitro[0]]);
});

test('the car starts in the game colour and no colour is offered twice', () => {
  assert.equal(paintById(null).swatch, GAME.paint);
  assert.equal(new Set(CAR_PAINTS.map((paint) => paint.colour)).size, CAR_PAINTS.length);
});

test('the title is sized by its longest word', () => {
  assert.equal(longestWord('Midnight Thunder Expressways'), 11);
  assert.equal(longestWord('Rainline'), 8);
  assert.equal(longestWord(''), 1);
});

test('saved choices use the game prefix', () => {
  assert.equal(storageKey('radio'), 'game.radio');
});
