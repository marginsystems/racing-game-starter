import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCar, moveAlongTrack, repairCar, resetToTrack } from './car.ts';
import { createChassis } from './chassis.ts';
import { CAR } from './coastline/drive.ts';
import { buildTrack, MIDNIGHT_LOOP, sampleAt } from './track.ts';

const track = buildTrack(MIDNIGHT_LOOP);

test('a new car stands on the grid, just before the line, with half a tank of nitro', () => {
  const car = createCar(track);
  assert.ok(Math.abs(car.distance + CAR.gridMetresBeforeLine) <= track.spacing);
  assert.equal(car.lateral, 0);
  assert.equal(car.speed, 0);
  assert.equal(car.boost, 0.5);
});

test('resetting puts the car back on the centre line at rest', () => {
  const car = createCar(track), sample = sampleAt(track, 400);
  Object.assign(car, { x: sample.x + 9, z: sample.z, trackIndex: 400, speed: 30, vx: 30, lateral: 9 });
  resetToTrack(car, track);
  assert.deepEqual([car.x, car.z, car.speed, car.vx, car.lateral], [sample.x, sample.z, 0, 0, 0]);
});

test('moving along the track counts the distance to the line', () => {
  const car = createCar(track);
  moveAlongTrack(car, track, 250);
  assert.ok(Math.abs(car.progress - 250) <= track.spacing);
  assert.equal(car.distance, car.progress - track.length);
});

test('a repair clears the damage and straightens the body', () => {
  const car = createCar(track), bent = createChassis('supercar');
  Object.assign(car, { damage: 0.6, structure: bent });
  repairCar(car);
  assert.equal(car.damage, 0);
  assert.notEqual(car.structure, bent);
});
