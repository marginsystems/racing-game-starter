import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bodyworkSwitch } from './bodywork.ts';

test('from the driver\'s seat the bodywork is gone but the headlights still light the road', () => {
  const car = new THREE.Group(), door = new THREE.Mesh(), beam = new THREE.Mesh(), lamp = new THREE.SpotLight(), eye = new THREE.PerspectiveCamera();
  door.layers.enable(3);
  car.add(door, beam, lamp);
  const show = bodyworkSwitch(car, [beam]), mask = door.layers.mask;
  show(false);
  show(false);
  assert.equal(door.layers.test(eye.layers), false);
  assert.ok(beam.layers.test(eye.layers) && lamp.visible && car.visible);
  show(true);
  assert.equal(door.layers.mask, mask);
});
