import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cutMesh, type CutSection } from './panel-cut.ts';

const NOSE: readonly CutSection<'nose' | 'rest'>[] = [{ tag: 'nose', cuts: [{ axis: 2, at: 1, side: 1 }, { axis: 1, at: 0.63, side: -1 }] }];

function trianglesOf(geometry: THREE.BufferGeometry): THREE.Triangle[] {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry, position = flat.getAttribute('position');
  return Array.from({ length: position.count / 3 }, (_, i) => new THREE.Triangle().setFromAttributeAndIndices(position, i * 3, i * 3 + 1, i * 3 + 2));
}

const areaOf = (geometry: THREE.BufferGeometry): number => trianglesOf(geometry).reduce((sum, triangle) => sum + triangle.getArea(), 0);
const skin = (): THREE.BufferGeometry => new THREE.SphereGeometry(1, 23, 17).scale(0.9, 0.7, 2.1).translate(0, 0.5, 0);

test('a skin is cut exactly along the edge of the panel and loses nothing', () => {
  const source = skin(), { whole, pieces } = cutMesh(source, NOSE, 'rest');
  const nose = pieces.find(({ tag }) => tag === 'nose')?.geometry, rest = pieces.find(({ tag }) => tag === 'rest')?.geometry;
  assert.ok(nose && rest);
  assert.ok(Math.abs(areaOf(nose) + areaOf(rest) - areaOf(source)) < 1e-4);
  assert.ok(Math.abs(areaOf(whole) - areaOf(source)) < 1e-4);
  for (const { a, b, c } of trianglesOf(nose)) for (const point of [a, b, c]) assert.ok(point.z > 1 - 1e-4 && point.y < 0.63 + 1e-4);
  for (const triangle of trianglesOf(rest)) {
    const middle = triangle.getMidpoint(new THREE.Vector3());
    assert.ok(middle.z < 1 || middle.y > 0.63);
  }
});

test('the pieces and the whole mesh share their corners, so one dent reaches them all', () => {
  const { whole, pieces } = cutMesh(skin(), NOSE, 'rest');
  assert.equal(pieces.length, 2);
  for (const { geometry } of pieces) for (const name of ['position', 'normal', 'uv']) assert.equal(geometry.getAttribute(name), whole.getAttribute(name));
});

test('a new corner takes its share of everything the mesh stores, packed or not', () => {
  const source = new THREE.PlaneGeometry(1, 3, 1, 1).rotateX(Math.PI / 2);
  const packed = new THREE.InterleavedBuffer(new Uint8Array([0, 9, 9, 9, 0, 9, 9, 9, 255, 9, 9, 9, 255, 9, 9, 9]), 4);
  source.setAttribute('_ao', new THREE.InterleavedBufferAttribute(packed, 1, 0, true));
  const { whole } = cutMesh(source, NOSE, 'rest'), position = whole.getAttribute('position'), shade = whole.getAttribute('_ao'), uv = whole.getAttribute('uv');
  assert.ok(position.count > 4);
  const [low, high] = [0, 2].map((i) => position.getZ(i));
  for (let i = 0; i < position.count; i++) {
    const share = (position.getZ(i) - (low ?? 0)) / ((high ?? 0) - (low ?? 0));
    assert.ok(Math.abs(shade.getX(i) - share) < 0.003, `${i}: ${shade.getX(i)} for ${share}`);
    assert.ok(Math.abs(1 - uv.getY(i) - share) < 1e-5);
  }
});

test('a small part goes to one side as a whole, by its centre', () => {
  const lamp = (z: number): THREE.BufferGeometry => new THREE.BoxGeometry(0.3, 0.1, 0.4).translate(0, 0.5, z);
  const { pieces } = cutMesh(mergeGeometries([lamp(1.05), lamp(0.95)]), NOSE, 'rest');
  assert.deepEqual(pieces.map(({ tag, geometry }) => [tag, geometry.index?.count]), [['nose', 36], ['rest', 36]]);
});

test('a mesh that no panel reaches is left as it is', () => {
  const engine = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, -1), cut = cutMesh(engine, NOSE, 'rest');
  assert.equal(cut.whole, engine);
  assert.deepEqual(cut.pieces, [{ tag: 'rest', geometry: engine }]);
});
