import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROAD_WETNESS, roadWetness, standingWater } from './road-water.ts';

test('gutter water fills during a shower and takes longer to drain', () => {
  assert.equal(standingWater(0, 0, 600, 1), 0);
  const filled = standingWater(0, 1, 20, 1);
  assert.ok(filled > 0.9 && filled < 1);
  assert.ok(standingWater(filled, 0, 5, 1) > 0.85);
  assert.ok(standingWater(filled, 0, 600, 1) < 0.005);
  assert.equal(standingWater(filled, 0, 0, 1), filled);
  for (const rain of [0, 0.35, 1]) {
    let stepped = filled;
    for (let frame = 0; frame < 600; frame++) stepped = standingWater(stepped, rain, 1 / 60, 1);
    assert.ok(Math.abs(stepped - standingWater(filled, rain, 10, 1)) < 1e-12);
  }
});

test('turning the rain off takes the puddles away with the last drops', () => {
  const filled = standingWater(0, 1, 20, 1);
  assert.equal(standingWater(filled, 1, 0, 0.5), 0.5);
  assert.equal(standingWater(filled, 0, 1 / 60, 0), 0);
  assert.equal(standingWater(0.2, 0, 0, 0.5), 0.2);
});

test('the city road is wet in the rain, dry without it and between the two while the rain changes', () => {
  assert.equal(roadWetness(0), ROAD_WETNESS.dry);
  assert.equal(roadWetness(1), ROAD_WETNESS.wet);
  assert.equal(roadWetness(0.5), (ROAD_WETNESS.dry + ROAD_WETNESS.wet) / 2);
  assert.ok(ROAD_WETNESS.dry < 0.2);
});
