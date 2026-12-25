import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CHASSIS, createChassis, strikeBody, type Chassis } from '../../sim/chassis.ts';
import { lampGlass, lampsWhole, roadGlow, stepLamp } from './headlamps.ts';

const crushed = (crush: Partial<Chassis['crush']>): Chassis => { const frame = createChassis('supercar'); Object.assign(frame.crush, crush); return frame; };

test('both headlamps work on a whole car, after a light knock and after any knock from behind', () => {
  for (const frame of [undefined, crushed({}), crushed({ nose: 0.3 }), crushed({ tail: 1 }), crushed({ left: 1, right: 1 })]) assert.deepEqual(lampsWhole(frame), [1, 1]);
});

test('a hard hit on one front corner puts out the lamp there and leaves the other', () => {
  assert.deepEqual(lampsWhole(crushed({ nose: 0.6, left: 0.5 })), [1, 0]);
  assert.deepEqual(lampsWhole(crushed({ nose: 0.6, right: 0.5 })), [0, 1]);
  const structure = createChassis('supercar'), corner = Math.SQRT1_2;
  for (let hit = 0; hit < 2; hit++) strikeBody({ yaw: 0, structure }, 18, corner, corner);
  assert.equal(structure.debris.nose, undefined);
  assert.deepEqual(lampsWhole(structure), [1, 0], JSON.stringify(structure.crush));
});

test('no lamp works once the front end has come off, and both are back after a repair', () => {
  assert.deepEqual(lampsWhole(crushed({ nose: CHASSIS.release - 0.01 })), [1, 1]);
  assert.deepEqual(lampsWhole(crushed({ nose: CHASSIS.release })), [0, 0]);
  const lost = crushed({});
  lost.debris.nose = { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, age: 99 };
  assert.deepEqual(lampsWhole(lost), [0, 0]);
  assert.deepEqual(lampsWhole(createChassis('supercar')), [1, 1]);
});

test('a lamp goes out in a moment, not in one frame, and ends fully dark', () => {
  const levels = [1];
  for (let frame = 0; frame < 60; frame++) levels.push(stepLamp(levels.at(-1) ?? 1, 0, 1 / 60));
  assert.ok((levels[1] ?? 0) > 0.6 && (levels[6] ?? 1) < 0.4);
  assert.equal(levels.at(-1), 0);
  assert.equal(stepLamp(1, 1, 1 / 60), 1);
});

test('the glow on the road goes dark on the side of the broken lamp only', () => {
  const glow = roadGlow(7.6, 24), at = glow.geometry.getAttribute('position'), colour = glow.geometry.getAttribute('color');
  const levels = (side: number): number[] => Array.from({ length: at.count }, (_, i) => i).filter((i) => Math.sign(Math.round(at.getX(i))) === side).map((i) => colour.getX(i));
  assert.deepEqual(new Set([-1, 0, 1].flatMap(levels)), new Set([1]));
  glow.setLamps(1, 0);
  assert.deepEqual([new Set(levels(-1)), new Set(levels(0)), new Set(levels(1))], [new Set([1]), new Set([0.5]), new Set([0])]);
  glow.setLamps(0, 0);
  assert.deepEqual(new Set([-1, 0, 1].flatMap(levels)), new Set([0]));
});

test('the glass of each lamp takes the level of its own side', () => {
  const level = { value: new THREE.Vector2(1, 0) }, dressing = lampGlass(level);
  assert.equal(dressing.uniforms['uCarLamps'], level);
  assert.match(dressing.surface, /totalEmissiveRadiance \*= mix\(uCarLamps\.x, uCarLamps\.y, step\(0\.0, vRest\.x\)\)/);
});
