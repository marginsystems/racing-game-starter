import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lightOn, SETTINGS, settingNotes, settingProblems, SKY_NAMES } from '../game-settings.mjs';
import settings from '../game.json' with { type: 'json' };

const game = { name: 'Neon Drift', tagline: 'One lap', paint: '#19c3d6' };

test('every sky holds on the coast road, and the city shows the nearest light it has', () => {
  assert.deepEqual(SKY_NAMES.map((sky) => lightOn('mirage', sky)), [...SKY_NAMES]);
  assert.deepEqual(SKY_NAMES.map((sky) => lightOn('city', sky)), ['sunset', 'sunset', 'sunset', 'night', 'night']);
});

test('without a sky the city is at night and the coast road goes from day to night', () => {
  for (const none of [undefined, 'noon']) assert.deepEqual([lightOn('city', none), lightOn('mirage', none)], ['night', 'day-to-night']);
});

test('a sky the city does not have is said in one plain line, whichever course opens first', () => {
  assert.deepEqual(settingNotes({ track: 'mirage', sky: 'sunrise' }), ['The city, which the player can pick in the menu, has no "sunrise": it is at sunset there, the nearest light it has. The coast road has it all the way round.']);
  assert.deepEqual(settingNotes({ sky: 'day' }), ['The city, where the game starts, has no "day": it is at sunset there, the nearest light it has. The coast road has it all the way round.']);
  assert.deepEqual(settingNotes({ track: 'city', sky: 'day-to-night' }), ['The city, where the game starts, has no "day-to-night": it is at night there, the nearest light it has. The coast road goes from day to night.']);
  for (const plain of [{}, { track: 'mirage' }, { sky: 'night' }, { track: 'mirage', sky: 'sunset' }]) assert.deepEqual(settingNotes(plain), []);
});

test('the sample game and a game with only its name and colour are fine', () => {
  assert.deepEqual(settingProblems(settings), []);
  assert.deepEqual(settingProblems(game), []);
  assert.deepEqual(settingProblems({ ...game, laps: 3 }), []);
  assert.deepEqual(settingProblems({ ...game, mode: 'drive', track: 'mirage', sky: 'sunrise' }), []);
});

test('a value a setting does not take is named together with the values it takes', () => {
  for (const [name, value, takes] of [
    ['sky', 'noon', '"sunrise", "day", "sunset", "night" or "day-to-night"'],
    ['track', 'moon', '"city" or "mirage"'],
    ['rain', 'yes', 'true or false'],
    ['mode', 'cruise', '"race" or "drive"'],
    ['speed', 9, 'a number from 0.6 to 1.5'],
    ['nitro', 'lots', 'a number from 0.5 to 8'],
    ['paint', 'red', 'a colour such as "#e8102a"'],
    ['name', '', 'some text'],
    ['tagline', null, 'some text'],
  ] as const) assert.deepEqual(settingProblems({ ...game, [name]: value }), [`game.json has ${JSON.stringify(value)} for "${name}". It takes ${takes}.`]);
  assert.deepEqual(settingProblems({ name: 'A', tagline: 'B' }), ['game.json has no "paint". It takes a colour such as "#e8102a".']);
  assert.equal(settingProblems({ ...game, sky: 'noon', speed: 0 }).length, 2);
});

test('every value a rule names is one it takes', () => {
  for (const { takes, fits } of Object.values(SETTINGS)) for (const [, word] of takes.matchAll(/"([^"]+)"/g)) assert.ok(fits(word), word);
});
