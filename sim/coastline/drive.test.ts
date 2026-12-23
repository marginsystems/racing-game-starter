import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCar } from '../car.ts';
import { buildTrack, MIDNIGHT_LOOP } from '../track.ts';
import { CAR, gearFor, strikeCar } from './drive.ts';

test('gears shift up with speed and hold through small dips', () => {
  assert.equal(gearFor(0, 0), 0);
  assert.equal(gearFor(30, 0), 2);
  assert.equal(gearFor(24, 2), 2);
  assert.equal(gearFor(18, 2), 1);
});

test('a light brush does no damage and only the hardest hit of a step counts', () => {
  const car = createCar(buildTrack(MIDNIGHT_LOOP));
  strikeCar(car, CAR.damageFreeImpact, 1, 0);
  assert.equal(car.damage, 0);
  strikeCar(car, 20, 1, 0);
  const damage = car.damage;
  assert.ok(damage > 0);
  strikeCar(car, 12, 0, 1);
  assert.equal(car.damage, damage);
  assert.equal(car.impactNx, 1);
});
