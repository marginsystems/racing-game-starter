import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCar, IDLE_INPUT, moveAlongTrack, repairCar, resetToTrack } from './car.ts';
import { createChassis } from './chassis.ts';
import { CAR } from './coastline/drive.ts';
import { createCircuitDrive } from './coastline/race.ts';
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

test('a reset keeps the distance and the nitro as they were', () => {
  const car = createCar(track), kept = { distance: 812, boost: 0.31, boostCooldown: 0.4, boostRechargeTime: 1.7 };
  Object.assign(car, { ...kept, trackIndex: 400, speed: 60, damage: 0.9 });
  resetToTrack(car, track);
  const { distance, boost, boostCooldown, boostRechargeTime } = car;
  assert.deepEqual({ distance, boost, boostCooldown, boostRechargeTime }, kept);
});

test('in the ten seconds after a stop for a repair, a wrecked car that drives on gets further', async () => {
  const open = { ...track, halfWidth: 1000, wallOffset: 1100 };
  const metres = async (speed: number, damage: number): Promise<number> => {
    const car = createCar(open), physics = await createCircuitDrive(open);
    try {
      Object.assign(car, { x: 0, z: 0, yaw: 0, vz: speed, damage });
      physics.reset(car);
      for (let i = 0; i < 1200; i++) physics.step(car, { ...IDLE_INPUT, throttle: 1 }, open, 1 / 120, 1);
      return Math.hypot(car.x, car.z);
    } finally {
      physics.dispose();
    }
  };
  const [wrecked, repaired] = [await metres(60, 1), await metres(0, 0)];
  assert.ok(wrecked > repaired + 100, `${wrecked.toFixed(0)} m against ${repaired.toFixed(0)} m`);
});
