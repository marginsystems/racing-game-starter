import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CITY_SKY, photoShare } from './city-sky.ts';

test('the photographed sky fades in after it is first shown', () => {
  assert.equal(photoShare(12, 11), 0);
  assert.equal(photoShare(12, 12), 0);
  const early = photoShare(12, 12.15), late = photoShare(12, 12.4);
  assert.ok(early > 0 && late > early && late < 1);
  assert.equal(photoShare(12, 12 + CITY_SKY.photoFadeSeconds), 1);
});
