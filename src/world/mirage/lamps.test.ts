import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATION } from '../../../sim/mirage/course.ts';
import { coastTime } from '../../../sim/mirage/world.ts';
import { lampNear } from './lamps.ts';

test('two lamps hand over without a step in brightness', () => {
  const total = (station: number): number => lampNear(station, 0).power + lampNear(station, 1).power;
  for (let station = 420; station < STATION.spanTo + 130; station += 0.5) assert.ok(Math.abs(total(station + 0.5) - total(station)) < 9, `${station}`);
});

test('a lamp is dark before it takes over the next place', () => {
  for (let station = 860; station < 1200; station += 0.25) {
    const now = lampNear(station, 0), next = lampNear(station + 0.25, 0);
    if (now.station !== next.station) assert.ok(now.power < 2, `${station} ${now.power}`);
  }
});

test('daylight needs no lamps', () => {
  assert.equal(lampNear(150, 0).power, 0);
  assert.equal(lampNear(STATION.spanTo + 360, 0).power, 0);
});

test('the bridge lamps light the car through the whole jump', () => {
  for (let station = STATION.rampTo; station < STATION.spanFrom + 20; station += 1) assert.ok(lampNear(station, 0).power + lampNear(station, 1).power > 20, `${station}`);
});

test('a held daylight needs no lamps outside the tunnel, and a held night has them along the city and the bridge', () => {
  for (const light of ['sunrise', 'day', 'sunset'] as const) for (const station of [150, 700, 1000, 1300, 1500, 2300]) assert.equal(lampNear(station, 0, coastTime(light)).power, 0, `${light} at ${station}`);
  const power = (station: number): number => lampNear(station, 0, coastTime('night')).power + lampNear(station, 1, coastTime('night')).power;
  for (const station of [700, 1000, 1290, 1500, 1640]) assert.ok(power(station) > 20, String(station));
});
