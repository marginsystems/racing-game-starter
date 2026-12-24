import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { CABIN } from '../camera/cabin-view.ts';
import { CameraShutter, CAR_BOXES, SHUTTER } from './camera-shutter.ts';

type Point = readonly [number, number, number];

const partOfCar = (point: Point): boolean => Object.values(CAR_BOXES).some(({ centre, half }) => point.every((at, axis) => Math.abs(at - (centre[axis] ?? 0)) < (half[axis] ?? 0)));
const fromSeat = ([x, y, z]: Point): Point => [CABIN.seat[0] - x, CABIN.seat[1] + y, CABIN.seat[2] - z];
const corners = ([least, most]: readonly [Point, Point]): Point[] => [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => [corner & 1 ? most[0] : least[0], corner & 2 ? most[1] : least[1], corner & 4 ? most[2] : least[2]]);

function widestPoint(file: string): number {
  const data = readFileSync(new URL(`../../public/models/${file}`, import.meta.url));
  const model = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { accessors: { min?: number[]; max?: number[] }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[] };
  const middle = file === 'cockpit.glb' ? CABIN.seat[0] : 0;
  return Math.max(...model.meshes.flatMap(({ primitives }) => primitives.flatMap(({ attributes }) => {
    const { min, max } = model.accessors[attributes.POSITION] ?? {};
    return [Math.abs((min?.[0] ?? Number.NaN) - middle), Math.abs((max?.[0] ?? Number.NaN) - middle)];
  })));
}

test('integrated camera travel produces a larger trail for a near post and consistent exposure across frame rates', () => {
  const road = new THREE.Matrix4();
  function exposure(hz: number, depth: number): number {
    const camera = new THREE.PerspectiveCamera(60, 1.8, 0.3, 1600);
    const shutter = new CameraShutter(), point = new THREE.Vector3(0.9, 0, -depth);
    camera.updateMatrixWorld();
    assert.equal(shutter.update(camera, road, 1 / hz, 24, true), 0);
    camera.position.x = 24 / hz;
    camera.updateMatrixWorld();
    const scale = shutter.update(camera, road, 1 / hz, 24, true);
    const clip = point.clone().project(camera);
    assert.ok(clip.clone().applyMatrix4(shutter.vehicleFromClip).distanceTo(point) < 1e-8);
    return (clip.clone().applyMatrix4(shutter.previousClipFromClip).x - clip.x) * scale;
  }
  assert.ok(exposure(60, 5) > exposure(60, 50) * 9);
  assert.ok(Math.abs(exposure(30, 5) - exposure(120, 5)) < 1e-8);
});

test('the first frame, cuts, tier changes, pauses and parking clear the shutter history', () => {
  const camera = new THREE.PerspectiveCamera(), shutter = new CameraShutter(), model = new THREE.Matrix4();
  const step = (speed = 18, dt = 1 / 60, enabled = true): number => {
    camera.updateMatrixWorld();
    return shutter.update(camera, model, dt, speed, enabled);
  };
  assert.equal(step(), 0);
  assert.ok(step() > 0);
  camera.position.x += SHUTTER.cutTravel;
  assert.equal(step(), 0);
  camera.rotateY(Math.PI);
  assert.equal(step(), 0);
  assert.equal(step(0), 0);
  assert.equal(step(), 0);
  assert.equal(step(18, 1), 0);
  assert.equal(step(18, 1 / 60, false), 0);
  assert.equal(step(), 0);
  assert.ok(step() > 0);
  shutter.reset();
  assert.equal(step(), 0);
});

test('the car can still be found on screen on tiers without a shutter', () => {
  const camera = new THREE.PerspectiveCamera(60, 1.8, 0.3, 1600), shutter = new CameraShutter();
  const vehicle = new THREE.Matrix4().makeTranslation(3, 0, -8), roof = new THREE.Vector3(0.4, 1.1, -0.5);
  camera.updateMatrixWorld();
  assert.equal(shutter.update(camera, vehicle, 1 / 60, 40, false), 0);
  const clip = roof.clone().applyMatrix4(vehicle).project(camera);
  assert.ok(clip.applyMatrix4(shutter.vehicleFromClip).distanceTo(roof) < 1e-6);
});

test('the wing mirrors of both models belong to the car, so speed never smears them', () => {
  const cockpit: readonly (readonly [Point, Point])[] = [
    [[-0.989, -0.183, -0.948], [-0.811, -0.078, -0.844]], [[-0.825, -0.24, -0.893], [-0.644, -0.138, -0.844]],
    [[1.531, -0.183, -0.948], [1.709, -0.078, -0.844]], [[1.364, -0.24, -0.893], [1.545, -0.138, -0.844]],
  ];
  const outside: readonly (readonly [Point, Point])[] = [[[-1.204, 0.679, 0.563], [-0.905, 0.914, 0.842]], [[0.905, 0.679, 0.563], [1.204, 0.914, 0.842]]];
  for (const point of [...cockpit.flatMap(corners).map(fromSeat), ...outside.flatMap(corners)]) assert.ok(partOfCar(point), point.join(' '));
  for (const file of ['cockpit.glb', 'strada.glb']) assert.ok(widestPoint(file) < CAR_BOXES.mirrors.half[0], `${file} reaches ${widestPoint(file)}`);
});

test('what stands beside, below and above the mirrors is still scenery that rushes past', () => {
  for (const side of [-1.3, 1.3]) for (const point of [[side, 0.8, -0.6], [side, 0.8, 1.6], [side, 0.2, 0.8], [side, 1.4, 0.8]] as const) assert.ok(!partOfCar(point), point.join(' '));
});
