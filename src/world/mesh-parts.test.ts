import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { partsOf } from './mesh-parts.ts';

test('faces that meet at a corner are one part, also where the model stores that corner twice', () => {
  const lamp = new THREE.BoxGeometry(0.2, 0.1, 0.3).translate(0.7, 0.6, 1.9), sill = new THREE.BoxGeometry(0.1, 0.2, 2).translate(0.9, 0.3, 0);
  const parts = partsOf(mergeGeometries([lamp, sill]));
  assert.equal(parts.length, 2);
  const [first, second] = parts;
  assert.ok(first && second);
  assert.equal(first.corners.length + second.corners.length, 48);
  assert.ok(first.centre.distanceTo(new THREE.Vector3(0.7, 0.6, 1.9)) < 1e-6 && first.size.distanceTo(new THREE.Vector3(0.2, 0.1, 0.3)) < 1e-6);
  assert.ok(second.centre.distanceTo(new THREE.Vector3(0.9, 0.3, 0)) < 1e-6);
});

test('a mesh without an index is read triangle by triangle', () => {
  const pair = mergeGeometries([new THREE.PlaneGeometry(1, 1), new THREE.PlaneGeometry(1, 1).translate(0, 0, 1)]).toNonIndexed();
  assert.deepEqual(partsOf(pair).map(({ corners }) => corners.length), [6, 6]);
});
