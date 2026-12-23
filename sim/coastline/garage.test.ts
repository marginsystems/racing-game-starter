import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCar, IDLE_INPUT, type CarInput } from '../car.ts';
import { buildTrack, MIDNIGHT_LOOP, type Track } from '../track.ts';
import { finishCarStep } from './drive.ts';
import { carSetup, STOCK_CAR, STOCK_POWER, type CarPower } from './garage.ts';
import { raceDrive } from './race.ts';

const DT = 1 / 120;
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
