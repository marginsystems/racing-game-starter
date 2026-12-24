import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { DEBRIS_KINDS, debrisGeometry } from './debris-shapes.ts';

function corners(geometry: THREE.BufferGeometry): THREE.Vector3[] {
  const position = geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
}

function volume(geometry: THREE.BufferGeometry): number {
  const points = corners(geometry), middle = new THREE.Vector3();
  let sum = 0;
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = [points[i], points[i + 1], points[i + 2]];
    if (a && b && c) sum += a.dot(middle.crossVectors(b, c)) / 6;
  }
  return sum;
}

test('every part is a closed thin piece, never a box', () => {
  for (const kind of DEBRIS_KINDS) {
    const geometry = debrisGeometry(kind), size = geometry.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3(), solid = volume(geometry);
    assert.ok(solid > 0, `${kind} is inside out or open`);
    const thickness = solid / (size.x * size.z);
    assert.ok(thickness < 0.13, `${kind} is ${thickness.toFixed(3)} thick for a length of 1`);
    if (kind !== 'glass') assert.ok(solid < 0.2 * size.x * size.y * size.z, `${kind} fills its box`);
  }
});

test('no part reaches further than half its length from its middle, however it turns', () => {
  for (const kind of DEBRIS_KINDS) for (const point of corners(debrisGeometry(kind))) assert.ok(point.length() <= 0.5 + 1e-6, kind);
});

test('a panel has paint on its outside and is dark inside and along its edge', () => {
  const geometry = debrisGeometry('panel'), colour = geometry.getAttribute('color'), normal = geometry.getAttribute('normal');
  let painted = 0;
  for (let i = 0; i < colour.count; i++) {
    if (colour.getX(i) === 1) {
      painted++;
      assert.ok(normal.getY(i) > 0.5);
    } else assert.ok(colour.getX(i) < 0.2 && normal.getY(i) < 0.5);
  }
  assert.ok(painted > 0 && painted < colour.count / 2);
});
