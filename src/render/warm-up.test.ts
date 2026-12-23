import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { showEverything } from './warm-up.ts';

const instances = (room: number, count: number, visible: boolean): THREE.InstancedMesh => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), room);
  mesh.count = count;
  mesh.visible = visible;
  return mesh;
};

test('the loading frame draws what is behind the camera, hidden or without copies yet, and puts it all back', () => {
  const scene = new THREE.Scene(), course = new THREE.Group(), night = new THREE.Group(), tower = new THREE.Mesh(), far = instances(4, 0, false), near = instances(4, 3, true), none = instances(0, 0, true), always = new THREE.Mesh();
  always.frustumCulled = night.visible = false;
  night.add(tower);
  course.add(night, far, near, none, always);
  scene.add(course);
  const restore = showEverything(scene);
  assert.ok(night.visible && !tower.frustumCulled && !far.frustumCulled);
  assert.deepEqual([far.count, far.visible, near.count, none.count], [1, true, 3, 0]);
  restore();
  assert.ok(!night.visible && tower.frustumCulled && far.frustumCulled && !always.frustumCulled);
  assert.deepEqual([far.count, far.visible, near.count, near.visible], [0, false, 3, true]);
});

test('the course that is not shown and lights that are off stay off', () => {
  const scene = new THREE.Scene(), other = new THREE.Group(), course = new THREE.Group(), lamp = new THREE.Group();
  other.visible = lamp.visible = false;
  lamp.add(new THREE.PointLight(), new THREE.Mesh());
  course.add(lamp);
  scene.add(other, course);
  showEverything(scene);
  assert.deepEqual([other.visible, lamp.visible], [false, false]);
});
