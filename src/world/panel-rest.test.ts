import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { PanelRest, restingRise } from './panel-rest.ts';

function plate(): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(1.7, 0.04, 0.9, 24, 1, 12).translate(0, 0.8, 1.77), position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + 0.12 * Math.sin(position.getX(i) * 3) * Math.cos(position.getZ(i) * 4));
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
}

function floorOf(mesh: THREE.Mesh, pose: THREE.Matrix4): number {
  const position = mesh.geometry.getAttribute('position'), corner = new THREE.Vector3();
  return Math.min(...Array.from({ length: position.count }, (_, i) => corner.fromBufferAttribute(position, i).applyMatrix4(pose).y));
}

test('the lowest point of a bent panel is found within a centimetre in any position', () => {
  const mesh = plate(), rest = new PanelRest([mesh]), pose = new THREE.Matrix4();
  for (let pitch = -3; pitch <= 3; pitch += 0.5) for (let roll = -3; roll <= 3; roll += 0.5) {
    pose.makeRotationFromEuler(new THREE.Euler(pitch, pitch * roll, roll, 'YXZ')).setPosition(4, pitch, -2);
    const found = rest.lowest(pose), actual = floorOf(mesh, pose);
    assert.ok(found >= actual - 1e-5 && found - actual < 0.01, `${pitch}, ${roll}: ${found}, not ${actual}`);
  }
});

test('a panel that turns slowly is followed, and one that lies still is not searched again', () => {
  const mesh = plate(), rest = new PanelRest([mesh]), pose = new THREE.Matrix4();
  for (let turn = 0; turn < 3; turn += 0.003) {
    pose.makeRotationZ(turn);
    assert.ok(Math.abs(rest.lowest(pose) - floorOf(mesh, pose)) < 0.01, `turned by ${turn}`);
  }
  const resting = rest.lowest(pose), position = mesh.geometry.getAttribute('position');
  position.setY(7, -9);
  assert.equal(rest.lowest(pose), resting);
});

test('a new dent is measured again', () => {
  const mesh = plate(), rest = new PanelRest([mesh]), pose = new THREE.Matrix4(), before = rest.lowest(pose), position = mesh.geometry.getAttribute('position');
  position.setY(7, -1);
  position.needsUpdate = true;
  assert.ok(before > 0);
  assert.ok(Math.abs(rest.lowest(pose) + 1) < 1e-6);
});

test('only the corners a panel uses count when panels share one list of corners', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 1, 1, 0, 0, 1, 1, 0, -5, 0]), 3));
  geometry.setIndex([0, 1, 2]);
  assert.equal(new PanelRest([new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())]).lowest(new THREE.Matrix4()), 1);
});

test('a part on the road touches it, a part in the air keeps its height, and nothing jumps between', () => {
  const clear = 0.16;
  for (const reach of [-0.9, -0.3, -0.16, -0.05]) {
    const bottom = (height: number): number => height + clear + reach + restingRise(height, clear, reach);
    assert.ok(Math.abs(bottom(0)) < 1e-9);
    assert.ok(Math.abs(bottom(2) - Math.max(0, 2 + clear + reach)) < 1e-9);
    for (let height = 0; height < 2; height += 0.01) {
      assert.ok(bottom(height) >= -1e-9);
      assert.ok(Math.abs(bottom(height + 0.01) - bottom(height)) < 0.021);
    }
  }
});
