import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME, longestWord, storageKey } from './game.ts';
import { CAR_PAINTS, paintById } from './world/car-model.ts';

test('the game settings are complete', () => {
  assert.ok(GAME.name.trim().length > 0);
  assert.ok(GAME.tagline.trim().length > 0);
  assert.match(GAME.paint, /^#[0-9a-f]{6}$/i);
  assert.equal(typeof GAME.rain, 'boolean');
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
