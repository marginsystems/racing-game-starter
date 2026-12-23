import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { BAKED, collectLit, lightMeshes, prepareLight, spreadLight, takesLight } from './baked.ts';
import { createMirageUniforms } from './finish.ts';

function scene(): THREE.Group {
  const group = new THREE.Group(), wall = takesLight(new THREE.Mesh(new THREE.PlaneGeometry(1, 1)));
  group.add(wall, new THREE.Mesh(new THREE.BoxGeometry()), takesLight(new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3)));
  return group;
}

function packed(slots: number, mark: number = BAKED.mark): ArrayBuffer {
  const buffer = new ArrayBuffer(BAKED.header + slots * BAKED.channels), view = new DataView(buffer);
  view.setUint32(0, mark);
  view.setUint32(4, slots);
  new Uint8Array(buffer, BAKED.header).forEach((_, i, bytes) => { bytes[i] = i % 251; });
  return buffer;
}

test('only marked meshes take light, one slot per point or per instance', () => {
  const lit = collectLit(scene());
  assert.deepEqual(lit.map(({ slots }) => slots), [4, 3]);
});

test('the file fills the meshes in order', () => {
  const lit = collectLit(scene());
  prepareLight(lit);
  assert.ok(spreadLight(lit, packed(7)));
  const [wall, house] = lit;
  assert.ok(wall && house);
  assert.equal(new Uint8Array(wall.mesh.geometry.getAttribute('aBakeDay').array.buffer)[0], 0);
  assert.equal(new Uint8Array(wall.mesh.geometry.getAttribute('aBakeNight').array.buffer)[0], 16);
  assert.equal(new Uint8Array(house.mesh.geometry.getAttribute('aBakeDay').array.buffer)[0], 32);
});

test('a file for another course is refused', () => {
  const lit = collectLit(scene());
  prepareLight(lit);
  assert.ok(!spreadLight(lit, packed(8)));
  assert.ok(!spreadLight(lit, packed(7, 1)));
});

test('the course is lit before its first frame, and keeps live light without the file', () => {
  const lit = createMirageUniforms(), live = createMirageUniforms();
  lightMeshes(scene(), lit, packed(7));
  lightMeshes(scene(), live, null);
  assert.equal(lit.uBaked.value, 1);
  assert.equal(live.uBaked.value, 0);
});

test('the light file of Mirage Coast is whole', () => {
  const file = gunzipSync(readFileSync(`public/${BAKED.file}`));
  assert.equal(file.readUInt32BE(0), BAKED.mark);
  assert.equal(file.byteLength, BAKED.header + file.readUInt32BE(4) * BAKED.channels);
});
