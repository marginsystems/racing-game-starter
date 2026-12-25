import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCar, type CarState } from './car.ts';
import { CHASSIS, createChassis, stepChassis, strikeBody, type Chassis, type DebrisPart } from './chassis.ts';
import { VEHICLES } from './coastline/spec.ts';
import { buildTrack, MIDNIGHT_LOOP } from './track.ts';

const DT = 1 / 120;
const track = buildTrack(MIDNIGHT_LOOP);
const HEAD_ON = [[24, 0, 1], [24, 0.2, 1], [24, -0.2, 1]] as const;
const ALL_ROUND = [[20, 1, 0.1], [18, 0.2, -0.98], [17, -0.95, -0.1], [17, -0.2, 0.98], [16, 0.6, -0.8], [16, -0.5, 0.85]] as const;
const FROM_BEHIND = [[24, 0, -1], [24, 0.3, -1], [24, -0.3, -1]] as const;
const FLAT: Readonly<Record<DebrisPart, readonly [across: number, along: number]>> = { nose: [1.05, 0.35], tail: [1.05, 0.35], left: [0.28, 0.37], right: [0.28, 0.37], hood: [0.82, 0.45] };

function wreck(hits: readonly (readonly [number, number, number])[], speed: number, yaw: number): { readonly car: CarState; readonly frame: Chassis } {
  const car = createCar(track), frame = createChassis('supercar');
  Object.assign(car, { x: 0, z: 0, yaw, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, speed, forwardSpeed: speed, structure: frame });
  const s = Math.sin(yaw), c = Math.cos(yaw);
  for (const [strength, x, z] of hits) strikeBody(car, strength, x * c + z * s, z * c - x * s);
  return { car, frame };
}

function drive(car: CarState, frame: Chassis, seconds: number, each: () => void = () => undefined): void {
  for (let i = 0; i < seconds / DT; i++) {
    stepChassis(frame, Math.max(6, car.speed), DT, car, 0);
    car.x += car.vx * DT;
    car.z += car.vz * DT;
    each();
  }
}

function buried(car: CarState, frame: Chassis): string[] {
  const { halfWidth, halfLength } = VEHICLES.supercar, s = Math.sin(car.yaw), c = Math.cos(car.yaw);
  return Object.entries(frame.debris).flatMap(([part, piece]) => {
    const [across, along] = FLAT[part as DebrisPart], ps = Math.sin(piece.yaw), pc = Math.cos(piece.yaw);
    for (let u = -1; u <= 1; u += 0.1) for (let v = -1; v <= 1; v += 0.1) {
      const dx = piece.x + u * across * pc + v * along * ps - car.x, dz = piece.z + v * along * pc - u * across * ps - car.z;
      if (Math.abs(dx * c - dz * s) < halfWidth - 0.05 && Math.abs(dz * c + dx * s) < halfLength - 0.05) return [part];
    }
    return [];
  });
}

test('no part that came off comes to lie in the car, whatever the hit, the speed and the way it faces', () => {
  for (const [name, hits] of Object.entries({ HEAD_ON, ALL_ROUND, FROM_BEHIND })) for (const speed of [0, 6, 30]) for (const yaw of [0, 0.8, -2.4]) {
    const { car, frame } = wreck(hits, speed, yaw);
    drive(car, frame, 3);
    assert.ok(Object.keys(frame.debris).length > 0, name);
    assert.deepEqual(buried(car, frame), [], `${name} at ${speed} m/s facing ${yaw}`);
  }
});

test('a part slides out of the car and never jumps', () => {
  for (const speed of [0, 6, 30]) {
    const { car, frame } = wreck(ALL_ROUND, speed, 0.8), last = new Map<string, readonly [number, number]>();
    drive(car, frame, 3, () => {
      for (const [part, piece] of Object.entries(frame.debris)) {
        const before = last.get(part), closing = Math.hypot(piece.vx, piece.vz) * 2 + car.speed + CHASSIS.clearSpeed;
        if (before) assert.ok(Math.hypot(piece.x - before[0], piece.z - before[1]) <= closing * DT + 1e-9, `${part} at ${speed} m/s`);
        last.set(part, [piece.x, piece.z]);
      }
    });
  }
});

test('loose parts never push the car', () => {
  const near = wreck(ALL_ROUND, 12, 0.8), far = wreck(ALL_ROUND, 12, 0.8);
  drive(near.car, near.frame, 2);
  drive(far.car, far.frame, 2, () => { for (const piece of Object.values(far.frame.debris)) piece.x += 500; });
  for (const key of ['x', 'z', 'vx', 'vz', 'yaw', 'yawRate', 'damage'] as const) assert.equal(near.car[key], far.car[key], key);
  assert.deepEqual(near.frame.crush, far.frame.crush);
});

test('a loose part falls to the road under it, not to the height of the start line', () => {
  const { car, frame } = wreck(HEAD_ON, 6, 0);
  for (let i = 0; i < 4 / DT; i++) stepChassis(frame, 6, DT, car, 0, true, 20, ({ x }) => 20 + x * 0.05);
  const { hood } = frame.debris;
  assert.ok(hood);
  assert.ok(Math.abs(hood.y - CHASSIS.debrisGroundClear - 20 - hood.x * 0.05) < 0.02);
});
