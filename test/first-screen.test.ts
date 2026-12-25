import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import { test } from 'node:test';
import { LONG_NAME, PICTURE_COLOURS, PICTURE_PLACES, pictureColour, pictureFor, titleOf } from '../first-screen.mjs';
import { CAR_PAINTS, paintHex } from '../src/world/car-model.ts';

test('the picture shows the car in the nearest colour, in the place the game starts', () => {
  for (const [settings, picture] of [
    [{ paint: '#d8dde3' }, 'share/city-white.jpg'],
    [{ paint: '#ff0000', track: 'city', sky: 'night' }, 'share/city-red.jpg'],
    [{ paint: '#8b0000', sky: 'sunset' }, 'share/sunset-red.jpg'],
    [{ paint: '#00e5ff', track: 'mirage' }, 'share/mirage-teal.jpg'],
    [{ paint: '#00e5ff', track: 'mirage', sky: 'day-to-night' }, 'share/mirage-teal.jpg'],
    [{ paint: '#00e5ff', track: 'mirage', sky: 'day' }, 'share/mirage-teal.jpg'],
    [{ paint: '#00e5ff', track: 'mirage', sky: 'sunrise' }, 'share/mirage-sunrise-teal.jpg'],
    [{ paint: '#00e5ff', track: 'mirage', sky: 'sunset' }, 'share/mirage-sunset-teal.jpg'],
    [{ paint: '#00e5ff', track: 'mirage', sky: 'night' }, 'share/mirage-night-teal.jpg'],
    [{ paint: '#8b0000', sky: 'sunrise' }, 'share/sunset-red.jpg'],
    [{ paint: '#8b0000', sky: 'day-to-night' }, 'share/city-red.jpg'],
    [{ paint: '#0a1a80' }, 'share/city-blue.jpg'],
    [{ paint: '#39ff14' }, 'share/city-green.jpg'],
    [{ paint: '#FFD700' }, 'share/city-yellow.jpg'],
    [{ paint: '#000000' }, 'share/city-black.jpg'],
    [{ paint: '#c0c0c0' }, 'share/city-white.jpg'],
    [{ paint: '#5b2a86' }, 'share/city-purple.jpg'],
    [{ paint: '#ff69b4' }, 'share/city-pink.jpg'],
    [{ paint: '#ff8c00' }, 'share/city-orange.jpg'],
  ] as const) assert.equal(pictureFor(settings), picture, settings.paint);
});

test('a dry game has a picture of a dry road, and by day the coast is dry either way', () => {
  for (const [start, dry, wet] of [
    [{ track: 'city', sky: 'night' }, 'share/city-dry-red.jpg', 'share/city-red.jpg'],
    [{ track: 'city', sky: 'sunset' }, 'share/sunset-dry-red.jpg', 'share/sunset-red.jpg'],
    [{ track: 'mirage' }, 'share/mirage-red.jpg', 'share/mirage-red.jpg'],
    [{ track: 'mirage', sky: 'sunrise' }, 'share/mirage-sunrise-red.jpg', 'share/mirage-sunrise-red.jpg'],
    [{ track: 'mirage', sky: 'night' }, 'share/mirage-night-dry-red.jpg', 'share/mirage-night-red.jpg'],
  ] as const) {
    const settings = { paint: '#e8102a', ...start };
    assert.deepEqual([pictureFor({ ...settings, rain: false }), pictureFor({ ...settings, rain: true }), pictureFor(settings)], [dry, wet, wet]);
  }
});

test('a paint gets the picture a person would pick for it', () => {
  for (const [colour, paints] of Object.entries({
    rose: ['#ff2a6d', '#e91e63', '#ff4d8d', '#ffc0cb'],
    pink: ['#ff1493', '#ff69b4', '#ff00aa', '#ec4899', '#ff00ff'],
    red: ['#ff0000', '#e8102a', '#dc143c', '#d90429', '#8b0000', '#ff3b30'],
    orange: ['#ff4500', '#ff7f50', '#f97316', '#fb5200'],
    yellow: ['#ffd700', '#ffff00', '#ffbf00', '#ffa400'],
    green: ['#39ff14', '#00ff00', '#0b3d1e', '#adff2f', '#00ff7f'],
    teal: ['#00ffff', '#008080', '#40e0d0', '#0d737e'],
    blue: ['#0000ff', '#0a1a80', '#000080', '#1d3557', '#0052c0'],
    purple: ['#800080', '#4b0082', '#8a2be2', '#a855f7'],
    white: ['#ffffff', '#fffdd0', '#808080', '#7a8594', '#c8bea4'],
    black: ['#000000', '#111827', '#36454f', '#0b0d11'],
  })) for (const paint of paints) assert.equal(pictureColour(paint), colour, paint);
});

test('there is a small picture for every colour and place', async () => {
  const folder = new URL('../public/share/', import.meta.url);
  const wanted = PICTURE_PLACES.flatMap((place) => Object.keys(PICTURE_COLOURS).map((colour) => `${place}-${colour}.jpg`));
  assert.deepEqual((await readdir(folder)).sort(), wanted.sort());
  for (const name of wanted) assert.ok((await stat(new URL(name, folder))).size < 200_000, name);
});

test('every paint in the menu has a picture, liveries included', () => {
  for (const paint of CAR_PAINTS) assert.ok(pictureColour(paintHex(paint)) in PICTURE_COLOURS, paint.id);
  assert.equal(paintHex({ colour: 0x0b0d11 }), '#0b0d11');
});

test('the title is sized by its longest word, and a long name is set smaller', () => {
  assert.deepEqual(titleOf('Midnight Thunder Expressways'), { text: 'MIDNIGHT THUNDER EXPRESSWAYS', long: true, word: 11 });
  assert.deepEqual(titleOf('Rainline'), { text: 'RAINLINE', long: false, word: 8 });
  assert.equal(titleOf('x'.repeat(LONG_NAME)).long, false);
  assert.equal(titleOf('').word, 1);
});
