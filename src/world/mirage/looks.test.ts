import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATION } from '../../../sim/mirage/course.ts';
import { coastTime, worldAt } from '../../../sim/mirage/world.ts';
import { LOOKS, lookAt } from './looks.ts';
import { LOW_SUN, lowSunOf } from './low-sun.ts';

test('every world has its own look', () => {
  assert.deepEqual(lookAt(worldAt(60)), LOOKS.riviera);
  assert.deepEqual(lookAt(worldAt(1100)), LOOKS.downtown);
  assert.deepEqual(lookAt(worldAt(STATION.tunnelFrom + 40)), LOOKS.amber);
});

test('the look never jumps between two metres', () => {
  for (let station = 1; station < 2500; station++) {
    const before = lookAt(worldAt(station - 1)), after = lookAt(worldAt(station));
    assert.ok(Math.abs(after.saturation - before.saturation) < 0.03, `saturation jumps at ${station}`);
    assert.ok(Math.abs(after.shadows[2] - before.shadows[2]) < 0.03, `shadows jump at ${station}`);
    assert.ok(Math.abs(after.contrast - before.contrast) < 0.03, `contrast jumps at ${station}`);
  }
});

test('sunrise and sunset stand in the same place, and sunrise is the paler and cooler of the two', () => {
  const { sunrise, sunset } = LOW_SUN;
  assert.deepEqual(sunrise.act.sun, sunset.act.sun);
  for (const [red, , blue] of [sunrise.act.fog, sunrise.photo.tint, sunrise.haze.near, sunrise.road, sunrise.water.sun].map((tint, i) => tint.map((part, k) => part / ([sunset.act.fog, sunset.photo.tint, sunset.haze.near, sunset.road, sunset.water.sun][i]?.[k] ?? 1)))) assert.ok((blue ?? 0) > (red ?? 1));
  assert.ok(sunrise.look.saturation < sunset.look.saturation && sunrise.windows < sunset.windows);
  assert.deepEqual([lowSunOf('sunrise'), lowSunOf('sunset'), lowSunOf('day-to-night')], [sunrise, sunset, sunset]);
});

test('outside the tunnel a held light keeps one look for the whole lap', () => {
  for (const [light, look] of [['day', LOOKS.riviera], ['sunrise', LOW_SUN.sunrise.look], ['sunset', LOW_SUN.sunset.look], ['night', LOOKS.downtown]] as const) {
    const time = coastTime(light);
    for (const station of [0, 300, 700, 1100, 1560, 2300]) assert.deepEqual(lookAt(time.at(station), lowSunOf(light).look), look, `${light} at ${station}`);
    assert.deepEqual(lookAt(time.at(STATION.tunnelFrom + 120), lowSunOf(light).look), LOOKS.amber, light);
  }
});
