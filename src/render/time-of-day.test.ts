import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lightOn, SKY_NAMES } from '../../game-settings.mjs';
import { TIMES_OF_DAY } from './time-of-day.ts';

test('every light the city can have is built, and nothing else', () => {
  assert.deepEqual(Object.keys(TIMES_OF_DAY).sort(), [...new Set([undefined, ...SKY_NAMES].map((sky) => lightOn('city', sky)))].sort());
  for (const time of Object.values(TIMES_OF_DAY)) {
    assert.ok(time.sun.direction[1] > 0, 'the sun or the moon stands above the horizon');
    assert.ok(time.exposure > 0 && time.fog.density > 0 && time.fill.intensity > 0);
  }
});

test('the sunset is brighter than the night, warmer at the horizon and needs no photographs', () => {
  const { night, sunset } = TIMES_OF_DAY;
  assert.ok(sunset.daylight > night.daylight && sunset.fill.intensity > night.fill.intensity);
  assert.ok(sunset.glow[0] > sunset.glow[2] * 4);
  assert.equal(sunset.nightPhotos, false);
});
