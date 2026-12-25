import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CHASSIS, createChassis, strikeBodyAt } from '../../sim/chassis.ts';
import { CarDamage } from './car-damage.ts';
import { articulateBody, CRASH_FRAME, frontWrecked, isChassisArticulated, panelMotion, splitBody } from './crash-body.ts';

test('detached bodywork stays on the road and the windshield disappears on just the ejected car', () => {
  const body = new THREE.Matrix4().makeTranslation(1, 0, 10);
  const f = createChassis('supercar'), move = panelMotion();
  f.crush.tail = 1;
  f.debris.tail = { x: 1, y: 0.2, z: 7, vx: 0, vz: 1, age: 0, yaw: 0.2 };
  const atRelease = move(body, 'tail', f).clone();
  body.makeTranslation(4, 0, 12);
  assert.ok(move(body, 'tail', f).equals(atRelease));
  assert.ok(move(body, 'nose', f).equals(body));
  f.glass = true;
  assert.equal(move(body, 'windshield', f).determinant(), 0);
  assert.equal(move(body, 'windshield', createChassis('supercar')).determinant(), 1);
});

test('the split panels hold every face of the whole body and swapping the active car restores its own dents', () => {
  const g = new THREE.BoxGeometry(1.85, 0.72, 4.45, 10, 5, 24).translate(0, 0.48, 0);
  const { whole, pieces } = splitBody(g, false, 2.27);
  assert.ok(pieces.some((s) => s.tag === 'tail'));
  assert.equal(pieces.reduce((n, piece) => n + (piece.geometry.index?.count ?? 0), 0), whole.index?.count);
  const mesh = new THREE.Mesh(g);
  const visual = new CarDamage(mesh), front = createChassis('supercar'), rear = createChassis('supercar');
  const array = g.getAttribute('position').array;
  const clean = array.slice();
  strikeBodyAt(front, 0, 0.55, 2.27, 38);
  visual.bind(front);
  const bent = array.slice();
  assert.notDeepEqual(clean, bent);
  visual.bind(rear);
  assert.deepEqual(clean, array);
  visual.bind(front);
  assert.deepEqual(bent, array);
});

test('binding after a full history rollover replays the retained strikes exactly once', () => {
  const g = new THREE.BoxGeometry(1.85, 0.72, 4.45, 10, 5, 24).translate(0, 0.48, 0);
  const pristine = g.clone(), frame = createChassis('supercar');
  const current = new CarDamage(new THREE.Mesh(g));
  strikeBodyAt(frame, 0, 0.55, 2.27, 38);
  current.bind(frame);
  for (let i = 0; i < 20; i++) strikeBodyAt(frame, (i % 5 - 2) * 0.25, 0.65, -2.23, 18);
  current.bind(frame);
  new CarDamage(new THREE.Mesh(pristine)).bind(frame);
  assert.deepEqual(g.getAttribute('position').array, pristine.getAttribute('position').array);
  current.bind(frame);
  assert.deepEqual(g.getAttribute('position').array, pristine.getAttribute('position').array);
});

test('articulateBody renders the intact mesh while undamaged and switches to split panels on damage', () => {
  const body = new THREE.Group();
  const g = new THREE.BoxGeometry(1.85, 0.72, 4.45, 10, 5, 24).translate(0, 0.48, 0);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'Paint' }));
  body.add(mesh);
  const update = articulateBody(body);
  const intact = body.getObjectByName('IntactBody');
  const split = body.getObjectByName('SplitBody');
  assert.ok(intact && split);
  const frame = createChassis('supercar');
  assert.equal(isChassisArticulated(frame), false);
  update(frame);
  assert.equal(intact.visible, true);
  assert.equal(split.visible, false);
  frame.crush.nose = 0.6;
  assert.equal(isChassisArticulated(frame), true);
  update(frame);
  assert.equal(intact.visible, false);
  assert.equal(split.visible, true);
});

test('a trim piece that sits wholly inside one panel moves with that panel and returns when the car is whole', () => {
  const body = new THREE.Group();
  const bumper = new THREE.BoxGeometry(1.85, 0.72, 4.45, 10, 5, 24).translate(0, 0.48, 0);
  body.add(new THREE.Mesh(bumper, new THREE.MeshStandardMaterial({ name: 'Paint' })));
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.02).translate(0, 0.4, 2.2), new THREE.MeshStandardMaterial({ name: 'Plate' }));
  body.add(plate);
  const update = articulateBody(body), motion = panelMotion(), identity = new THREE.Matrix4();
  const frame = createChassis('supercar');
  update(frame);
  assert.ok(plate.matrix.equals(identity));
  frame.crush.nose = 0.6;
  update(frame);
  assert.ok(plate.visible);
  assert.ok(plate.matrix.equals(motion(identity, 'nose', frame)));
  assert.ok(!plate.matrix.equals(identity));
  update(createChassis('supercar'));
  assert.ok(plate.matrix.equals(identity));
});

test('front nose damage hinges the hood upward to expose the engine bay and detaches it on release', () => {
  const g = new THREE.BoxGeometry(1.85, 0.72, 4.45, 10, 5, 24).translate(0, 0.48, 0);
  assert.ok(splitBody(g, false, 2.27).pieces.some((s) => s.tag === 'hood'));
  const move = panelMotion();
  const body = new THREE.Matrix4();
  const f = createChassis('supercar');
  assert.ok(move(body, 'hood', f).equals(body));
  f.crush.nose = 0.55;
  assert.ok(!move(body, 'hood', f).equals(body));
  f.debris.nose = { x: 0, y: 0.2, z: 3, vx: 0, vz: 2, age: 0, yaw: 0 };
  assert.equal(move(body, 'hood', f).determinant(), 0);
  f.debris.hood = { x: 2, y: 2.1, z: 6, vx: 1, vy: 3, vz: -2, pitch: -0.9, yaw: 0.4, roll: 0.3, vPitch: -5, vYaw: 1.8, vRoll: 2, groundY: 0, age: 0.1 };
  const flying = move(body, 'hood', f).clone();
  assert.ok(Math.abs(flying.determinant() - 1) < 1e-4);
  const movedBody = new THREE.Matrix4().makeTranslation(15, 0, 25);
  assert.ok(move(movedBody, 'hood', f).equals(flying));
});

test('the front counts as wrecked once the bonnet lifts or comes off, not after a knock from behind', () => {
  const car = createChassis('supercar');
  assert.equal(frontWrecked(undefined) || frontWrecked(car), false);
  car.crush.tail = 1;
  assert.equal(frontWrecked(car), false);
  car.crush.nose = 0.3;
  assert.equal(frontWrecked(car), true);
});

const BUMPER = { edge: 1.95, columns: 12, reach: 0.08 } as const;

function cornersOf(mesh: THREE.Mesh): THREE.Vector3[] {
  const position = mesh.geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
}

test('the crash frame keeps behind both bumpers from the first knock until they come off', () => {
  for (const [end, way] of [['nose', 1], ['tail', -1]] as const) for (let crush = 0.02; crush < CHASSIS.release; crush += 0.02) {
    const body = new THREE.Group(), box = new THREE.BoxGeometry(1.7, 0.2, 0.02, BUMPER.columns, 1, 1).translate(0, 0.35, way * BUMPER.edge);
    const bumper = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ name: 'Bumper' }));
    body.add(bumper);
    const update = articulateBody(body), damage = new CarDamage(body), car = createChassis('supercar');
    for (let hits = 0; hits < 6; hits++) damage.hit(0, way, 20);
    car.crush[end] = crush;
    update(car);
    body.updateMatrixWorld(true);
    const skin = cornersOf(bumper), frame: THREE.Vector3[] = [];
    body.traverseVisible((child) => { if (child instanceof THREE.Mesh && child.material.name === CRASH_FRAME) frame.push(...cornersOf(child)); });
    assert.ok(frame.length > 0);
    for (const bar of frame) {
      const near = skin.filter(({ x }) => Math.abs(x - bar.x) <= BUMPER.reach).map(({ z }) => z * way);
      assert.ok(near.length > 0 && bar.z * way < Math.min(...near), `${end} at ${crush.toFixed(2)}, ${bar.x.toFixed(2)} m from the middle: frame ${bar.z}, bumper ${near}`);
    }
  }
});

test('the crash frame shows only on a crushed car', () => {
  const body = new THREE.Group(), update = articulateBody(body), car = createChassis('supercar');
  const shown = (): number => {
    let count = 0;
    body.traverseVisible((child) => { if (child instanceof THREE.Mesh) count++; });
    return count;
  };
  update(car);
  assert.equal(shown(), 0);
  car.crush.left = 0.1;
  update(car);
  assert.equal(shown(), 3);
  update(createChassis('supercar'));
  assert.equal(shown(), 0);
});

test('a headlamp leaves with the front end in one piece and the vents leave with the bonnet', () => {
  const lamp = new THREE.BoxGeometry(0.36, 0.2, 0.38).translate(0.7, 0.57, 1.95), vent = new THREE.BoxGeometry(0.05, 0.05, 0.55).translate(0.36, 0.7, 1.65);
  assert.deepEqual(splitBody(lamp, false, 2.27).pieces.map(({ tag }) => tag), ['nose']);
  assert.deepEqual(splitBody(vent, false, 2.27).pieces.map(({ tag }) => tag), ['hood']);
});

test('a part with two materials, which the loader wraps in a group, comes off with its panel', () => {
  const body = new THREE.Group(), pair = new THREE.Group();
  const paint = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.1).translate(0, 0.4, 2), new THREE.MeshStandardMaterial({ name: 'Paint' }));
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.02).translate(0, 0.45, 2.06), new THREE.MeshStandardMaterial({ name: 'Accent' }));
  body.add(pair.add(paint, badge));
  const update = articulateBody(body), car = createChassis('supercar');
  car.crush.nose = CHASSIS.release;
  car.debris.nose = { x: 9, y: 1, z: 0, vx: 0, vz: 0, yaw: 0, age: 0 };
  update(car);
  body.updateMatrixWorld(true);
  for (const part of [paint, badge]) assert.ok(new THREE.Box3().setFromObject(part, true).min.x > 5);
});
