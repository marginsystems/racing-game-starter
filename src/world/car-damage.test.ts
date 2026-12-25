import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createChassis, strikeBody } from '../../sim/chassis.ts';
import { CarDamage, DAMAGE } from './car-damage.ts';

function body(): { group: THREE.Group; positions: THREE.BufferAttribute; rest: Float32Array } {
  const geometry = new THREE.BoxGeometry(DAMAGE.halfWidth * 2, 1, DAMAGE.halfLength * 2, 8, 4, 16);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  const positions = geometry.getAttribute('position');
  if (!(positions instanceof THREE.BufferAttribute)) throw new Error('box has no positions');
  return { group, positions, rest: Float32Array.from(positions.array) };
}

const furthest = (positions: THREE.BufferAttribute, rest: Float32Array): number => {
  let far = 0;
  for (let i = 0; i < rest.length; i++) far = Math.max(far, Math.abs((positions.array[i] ?? 0) - (rest[i] ?? 0)));
  return far;
};

test('the contact point sits on the edge of the car in the hit direction', () => {
  assert.deepEqual(CarDamage.contact(1, 0), { x: DAMAGE.halfWidth, z: 0 });
  const nose = CarDamage.contact(0, 1);
  assert.ok(Math.abs(nose.z - DAMAGE.halfLength) < 1e-9 && Math.abs(nose.x) < 1e-3);
});

test('a hit dents the panels near the contact and leaves the far side alone', () => {
  const { group, positions, rest } = body();
  const damage = new CarDamage(group);
  damage.hit(1, 0, 12);
  let near = 0, far = 0;
  for (let i = 0; i < positions.count; i++) {
    const moved = Math.abs((positions.array[i * 3] ?? 0) - (rest[i * 3] ?? 0));
    if ((rest[i * 3] ?? 0) > 0.5) near = Math.max(near, moved);
    if ((rest[i * 3] ?? 0) < -0.5) far = Math.max(far, moved);
  }
  assert.ok(near > 0.03, `near side moved ${near}`);
  assert.equal(far, 0);
});

test('repeated hits never dent deeper than the limit, and a repair springs the body back', () => {
  const { group, positions, rest } = body();
  const damage = new CarDamage(group);
  for (let i = 0; i < 20; i++) damage.hit(0, 1, 30);
  assert.ok(furthest(positions, rest) <= DAMAGE.maxDent + 1e-6);
  damage.repair();
  damage.update(1 / 60);
  assert.ok(furthest(positions, rest) > 0);
  for (let i = 0; i < 120; i++) damage.update(1 / 60);
  assert.equal(furthest(positions, rest), 0);
});

interface Plate {
  readonly mesh: THREE.Mesh;
  readonly position: THREE.BufferAttribute;
  readonly normal: THREE.BufferAttribute;
}

function plate(name: string, x: number, [length, height]: readonly [number, number], [columns, rows]: readonly [number, number], shared = true): Plate {
  const grid = new THREE.PlaneGeometry(length, height, columns, rows).rotateY(Math.PI / 2).translate(x, 0.55, 0), geometry = shared ? grid : grid.toNonIndexed();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ name, side: THREE.DoubleSide }));
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  if (!(position instanceof THREE.BufferAttribute) || !(normal instanceof THREE.BufferAttribute)) throw new Error('a plate has no corners');
  return { mesh, position, normal };
}

const HITS = [[1, 0, 20], [0.95, 0.3, 14], [0.9, -0.4, 20], [1, 0.1, 30], [0.8, 0.6, 20], [1, 0, 30]] as const;

test('a dark layer just under the paint never comes through it, however often the door is hit', () => {
  const paint = plate('Paint', 0.9, [2.4, 0.6], [17, 4]), seal = plate('PanelGap', 0.896, [2.3, 0.5], [60, 13]);
  const damage = new CarDamage(paint.mesh, seal.mesh), ray = new THREE.Raycaster(), from = new THREE.Vector3(3, 0, 0), inward = new THREE.Vector3(-1, 0, 0);
  for (const [x, z, speed] of HITS) {
    damage.hit(x, z, speed);
    paint.mesh.geometry.computeBoundingSphere();
    let seen = 0;
    for (let i = 0; i < seal.position.count; i++) {
      from.set(3, seal.position.getY(i), seal.position.getZ(i));
      ray.set(from, inward);
      const [skin] = ray.intersectObject(paint.mesh);
      if (!skin) continue;
      seen++;
      assert.ok(skin.point.x > seal.position.getX(i), `${seal.position.getX(i) - skin.point.x} m in front of the paint`);
    }
    assert.ok(seen > seal.position.count * 0.8);
  }
});

test('no corner of any layer moves further than the limit', () => {
  const layers = ['Paint', 'PanelGap', 'CrashFrame', 'Glass'].map((name) => plate(name, 0.9, [2.4, 0.6], [20, 5]));
  const rest = layers.map(({ position }) => position.clone()), damage = new CarDamage(...layers.map(({ mesh }) => mesh));
  for (const [x, z, speed] of [...HITS, ...HITS]) {
    damage.hit(x, z, speed);
    layers.slice(0, 3).forEach(({ position }, k) => {
      for (let i = 0; i < position.count; i++) {
        const from = new THREE.Vector3().fromBufferAttribute(rest[k] ?? position, i);
        assert.ok(from.distanceTo(new THREE.Vector3().fromBufferAttribute(position, i)) <= DAMAGE.maxDent + 1e-6);
      }
    });
  }
});

test('triangles that store their own corners stay smooth after a hit, and the shading follows the dent', () => {
  const { mesh, position, normal } = plate('Paint', 0.9, [2.4, 0.6], [48, 12], false), damage = new CarDamage(mesh);
  damage.hit(1, 0, 30);
  const corners = new Map<string, THREE.Vector3>(), facet = new THREE.Vector3(), triangle = new THREE.Triangle();
  let steepest = 1;
  for (let i = 0; i < position.count; i++) {
    const place = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(5)).join('/'), here = new THREE.Vector3().fromBufferAttribute(normal, i);
    assert.ok(Math.abs(here.length() - 1) < 1e-5);
    assert.ok((corners.get(place) ?? here).distanceTo(here) < 1e-5, 'two triangles shade one corner differently');
    corners.set(place, here);
    steepest = Math.min(steepest, here.x);
    if (i % 3 === 0) triangle.setFromAttributeAndIndices(position, i, i + 1, i + 2).getNormal(facet);
    assert.ok(facet.dot(here) > 0.95);
  }
  assert.ok(corners.size < position.count / 4);
  assert.ok(steepest < 0.98);
});

test('a side window gives a little, then breaks, and only a repair puts it back', () => {
  const window = plate('Glass', 0.85, [1, 0.35], [8, 3]), windscreen = plate('Glass', 0.3, [1, 0.35], [8, 3]);
  const span = ({ mesh }: Plate): number => new THREE.Box3().setFromObject(mesh, true).getSize(new THREE.Vector3()).length();
  const damage = new CarDamage(window.mesh, windscreen.mesh), whole = span(window), rest = window.position.clone();
  damage.hit(1, 0, 3);
  assert.ok(Math.abs(span(window) - whole) < 0.1);
  damage.hit(1, 0, 20);
  assert.equal(span(window), 0);
  assert.ok(span(windscreen) > 0.9);
  damage.hit(1, 0.2, 20);
  assert.equal(span(window), 0);
  damage.repair();
  for (let i = 0; i < 240; i++) damage.update(1 / 60);
  assert.deepEqual(window.position.array, rest.array);
});

test('a repair and a new car both bring back the shading of the model itself', () => {
  const { mesh, normal } = plate('Paint', 0.9, [2.4, 0.6], [20, 5], false);
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0.8, 0.6, 0);
  const authored = normal.array.slice(), damage = new CarDamage(mesh), wreck = createChassis('supercar');
  damage.hit(1, 0, 30);
  assert.notDeepEqual(normal.array, authored);
  damage.repair();
  for (let i = 0; i < 240; i++) damage.update(1 / 60);
  assert.deepEqual(normal.array, authored);
  strikeBody({ yaw: 0, structure: wreck }, 20, 1, 0);
  damage.bind(wreck);
  assert.notDeepEqual(normal.array, authored);
  damage.bind(createChassis('supercar'));
  assert.deepEqual(normal.array, authored);
});

test('a hit in the middle of a repair keeps the dents that are left, and the next repair still ends at the model', () => {
  const near = plate('Paint', 0.9, [2.4, 0.6], [20, 5]), far = plate('Paint', -0.9, [2.4, 0.6], [20, 5]), rest = [near.position.clone(), far.position.clone()];
  const damage = new CarDamage(near.mesh, far.mesh);
  for (let hits = 0; hits < 8; hits++) damage.hit(1, 0, 30);
  damage.repair();
  for (let i = 0; i < 8; i++) damage.update(1 / 60);
  const [healing, shading] = [near.position.clone(), near.normal.clone()];
  damage.hit(-1, 0, 20);
  let deepest = 0;
  for (let i = 0; i < healing.count; i++) {
    const before = new THREE.Vector3().fromBufferAttribute(healing, i), after = new THREE.Vector3().fromBufferAttribute(near.position, i);
    assert.ok(before.distanceTo(after) < 1e-5, `corner ${i} jumped ${before.distanceTo(after)} m`);
    assert.ok(new THREE.Vector3().fromBufferAttribute(shading, i).angleTo(new THREE.Vector3().fromBufferAttribute(near.normal, i)) < 0.2);
    deepest = Math.max(deepest, after.distanceTo(new THREE.Vector3().fromBufferAttribute(rest[0] ?? healing, i)));
  }
  assert.ok(deepest > 0.05);
  damage.update(1);
  assert.ok(Math.abs(near.position.getX(60) - healing.getX(60)) < 1e-5);
  damage.repair();
  for (let i = 0; i < 240; i++) damage.update(1 / 60);
  assert.deepEqual([near.position.array, far.position.array], rest.map(({ array }) => array));
});

test('a bullet that touches nothing lets the repair go on to the end', () => {
  const { mesh, position } = plate('Paint', 0.9, [0.4, 0.6], [4, 5]), rest = position.clone(), damage = new CarDamage(mesh);
  for (let hits = 0; hits < 4; hits++) damage.hit(1, 0, 30);
  damage.repair();
  damage.update(1 / 60);
  assert.notDeepEqual(position.array, rest.array);
  assert.equal(damage.bulletHit(0, -2.2, 20), false);
  for (let i = 0; i < 240; i++) damage.update(1 / 60);
  assert.deepEqual(position.array, rest.array);
});

test('the car knows how far it is bent, also while a repair runs and after one that a hit stopped', () => {
  const { mesh } = plate('Paint', 0.9, [2.4, 0.6], [20, 5]), damage = new CarDamage(mesh);
  assert.equal(damage.bent, 0);
  damage.hit(1, 0, 3);
  const tapped = damage.bent;
  assert.ok(tapped > 0 && tapped < 0.5, `${tapped}`);
  for (let hits = 0; hits < 8; hits++) damage.hit(1, 0, 30);
  assert.equal(damage.bent, 1);
  damage.repair();
  let before = damage.bent;
  for (let i = 0; i < 20; i++) {
    damage.update(1 / 60);
    assert.ok(damage.bent <= before && before - damage.bent < 0.15);
    before = damage.bent;
  }
  assert.ok(before > 0 && before < 1);
  damage.hit(1, 0, 0);
  assert.ok(damage.bent >= before && damage.bent < before + 0.4);
  damage.repair();
  for (let i = 0; i < 240; i++) damage.update(1 / 60);
  assert.equal(damage.bent, 0);
});
