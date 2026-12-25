import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nightShare, TURN } from '../../../sim/mirage/world.ts';
import { coastRoad } from './road-weather.ts';

const LAP = Array.from({ length: 260 }, (_, i) => nightShare(i * 10));

test('with rain the coast road is as wet as the night is deep', () => {
  for (const night of LAP) assert.deepEqual(coastRoad(night, 1), { wetness: night, mirrored: night > 0, glow: 0 });
  assert.equal(coastRoad(nightShare(TURN.nightTo + 10), 1).wetness, 1);
});

test('without rain the coast road stays dry all lap long, draws no mirror and glows with the night', () => {
  for (const night of LAP) assert.deepEqual(coastRoad(night, 0), { wetness: 0, mirrored: false, glow: night });
});

test('while the rain changes the coast road at night is between dry and wet', () => {
  assert.deepEqual(coastRoad(1, 0.5), { wetness: 0.5, mirrored: true, glow: 0.5 });
  assert.deepEqual(coastRoad(0.5, 0.5), { wetness: 0.25, mirrored: true, glow: 0.25 });
  assert.deepEqual(coastRoad(0, 0.5), { wetness: 0, mirrored: false, glow: 0 });
});
