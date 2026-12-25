import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITS, MODE_POWER } from '../../game-settings.mjs';
import { seededRandom } from '../../src/world/random.ts';
import { createCar, IDLE_INPUT, type CarInput } from '../car.ts';
import { createKeyboardDriver } from '../circuit-driver.ts';
import { MIRAGE_COAST } from '../mirage/course.ts';
import { buildTrack, MIDNIGHT_LOOP, type Track } from '../track.ts';
import { finishCarStep } from './drive.ts';
import { carSetup, STOCK_CAR, STOCK_POWER, type CarPower } from './garage.ts';
import { createCircuitDrive, raceDrive } from './race.ts';

const DT = 1 / 120;
const LAP_LIMIT_SECONDS = 150;
const open: Track = buildTrack(MIDNIGHT_LOOP);

function sprint(power: CarPower, seconds: number, boost: boolean): { top: number; boosted: number; gears: number } {
  const car = createCar(open), setup = carSetup(power), input: CarInput = { ...IDLE_INPUT, throttle: 1, boost };
  let top = 0, boosted = 0, gears = 0;
  car.boost = 1;
  for (let i = 0; i < seconds / DT; i++) {
    finishCarStep(car, input, false, raceDrive(car, input, DT, 0, false, setup), DT, true, setup.tune);
    top = Math.max(top, car.speed);
    gears = Math.max(gears, car.gear);
    if (car.boosting) boosted += DT;
  }
  return { top, boosted, gears };
}

test('the settings of one leave the car as it is', () => {
  assert.deepEqual(carSetup(STOCK_POWER), STOCK_CAR);
});

test('the speed setting raises the top speed by its share and the gears stretch with it', () => {
  const stock = sprint(STOCK_POWER, 40, false), fast = sprint({ speed: 1.3, nitro: 1 }, 40, false);
  assert.ok(Math.abs(fast.top / stock.top - 1.3) < 0.03, `${stock.top} to ${fast.top}`);
  assert.equal(fast.gears, stock.gears);
});

test('the nitro setting makes the boost push harder and last longer', () => {
  const stock = sprint(STOCK_POWER, 4, true), more = sprint({ speed: 1, nitro: 2 }, 4, true);
  assert.ok(more.top > stock.top + 4, `${stock.top} to ${more.top}`);
  assert.ok(more.boosted > stock.boosted + 0.5, `${stock.boosted} to ${more.boosted}`);
});

test('a car without nitro does not fire it, however full the tank', () => {
  const held = sprint({ speed: 1, nitro: 0 }, 6, true), left = sprint({ speed: 1, nitro: 0 }, 6, false);
  assert.equal(held.boosted, 0);
  assert.equal(held.top, left.top);
});

test('a calm drive tops out near 134 km/h and pulls away more softly than a race', () => {
  const calm = sprint(MODE_POWER.drive, 40, true), topKmh = calm.top * 3.6;
  assert.ok(topKmh > 125 && topKmh < 145, `${topKmh}`);
  assert.ok(sprint(MODE_POWER.drive, 3, true).top < sprint(MODE_POWER.race, 3, false).top * 0.7);
});

function brakingMetres(power: CarPower): number {
  const setup = carSetup(power), car = createCar(open), top = setup.road.topSpeed, input: CarInput = { ...IDLE_INPUT, brake: 1 };
  car.vx = Math.sin(car.yaw) * top;
  car.vz = Math.cos(car.yaw) * top;
  car.speed = car.forwardSpeed = top;
  let metres = 0;
  while (car.speed > 20) {
    finishCarStep(car, input, false, raceDrive(car, input, DT, 0, false, setup), DT, true, setup.tune);
    metres += car.speed * DT;
  }
  return metres;
}

test('a faster car has the grip to slow down for the same bend', () => {
  const stock = brakingMetres(STOCK_POWER), fast = brakingMetres({ speed: 1.5, nitro: 1 });
  assert.ok(fast < stock * 1.8, `${stock} to ${fast}`);
});

for (const [name, layout] of [['Midnight Loop', MIDNIGHT_LOOP], ['Mirage Coast', MIRAGE_COAST]] as const) {
  test(`the slowest and the fastest car the settings allow both get around ${name}`, async () => {
    const course = buildTrack(layout), seconds: number[] = [];
    for (const speed of [LIMITS.speed[0], 1, LIMITS.speed[1]]) {
      const drive = await createCircuitDrive(course, { speed, nitro: 1 }), car = createCar(course);
      const read = createKeyboardDriver(course, { reactionSeconds: 0.15, pace: 0.62, drifts: false, tapSeconds: 0, tapPastMetres: 0, random: seededRandom(1) });
      let time = 0;
      drive.reset(car);
      while (time < LAP_LIMIT_SECONDS && car.distance < course.length) {
        drive.step(car, read(car, DT), course, DT, 0);
        time += DT;
      }
      drive.dispose();
      assert.ok(car.distance >= course.length, `speed ${speed}: ${Math.round(car.distance)} of ${Math.round(course.length)} metres in ${LAP_LIMIT_SECONDS} seconds`);
      seconds.push(time);
    }
    assert.ok(seconds[0]! > seconds[1]!, seconds.join(', '));
  });
}
