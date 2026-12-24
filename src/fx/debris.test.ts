import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CABIN } from '../camera/cabin-view.ts';
import { CHASE } from '../camera/chase-camera.ts';
import { CarDamage } from '../world/car-damage.ts';
import { between, seededRandom } from '../world/random.ts';
import { DEBRIS, Debris, shownSize, type CarPlace } from './debris.ts';
import type { DebrisKind } from './debris-shapes.ts';

interface Drawn {
  readonly kind: DebrisKind;
  readonly at: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly size: number;
}

const FAR_EYE = new THREE.Vector3(0, 2, -60);
const FRAME = 1 / 60;

const piles = (debris: Debris): THREE.InstancedMesh[] => debris.object.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);

function drawn(debris: Debris): Drawn[] {
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), scale = new THREE.Vector3();
  return piles(debris).flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => {
    const at = new THREE.Vector3();
    mesh.getMatrixAt(i, matrix);
    matrix.decompose(at, turn, scale);
    return { kind: mesh.name as DebrisKind, at, up: new THREE.Vector3(0, 1, 0).applyQuaternion(turn), size: scale.x };
  }));
}

function run(debris: Debris, seconds: number, eye = FAR_EYE, step = FRAME): void {
  for (let i = 0; i < Math.round(seconds / step); i++) debris.update(step);
  debris.draw(eye);
}

test('debris settles on the ground, expires old pieces while keeping newer ones, and clears cleanly', () => {
  const debris = new Debris(seededRandom(1));
  debris.spawn(0, 0.5, 0, 1, 0, 8, 4, new THREE.Color(0xff0000));
  assert.equal(debris.count, 4);
  run(debris, 6);
  assert.equal(drawn(debris).length, 4);
  for (const { at, kind } of drawn(debris)) assert.ok(at.y > 0 && at.y < 0.12, `${kind} lies at ${at.y}`);

  debris.spawn(2, 0.5, 0, 0, 1, 6, 3, new THREE.Color(0x0000ff));
  assert.equal(debris.count, 7);
  run(debris, 11);
  assert.equal(debris.count, 3);
  assert.equal(drawn(debris).length, 3);
  const kept = new THREE.Color();
  piles(debris).find(({ name }) => name === 'panel')?.getColorAt(0, kept);
  assert.ok(kept.b > 0.9 && kept.r < 0.1, `expected the blue panel, got ${kept.getHexString()}`);

  debris.clear();
  run(debris, DEBRIS.clearSeconds * 2);
  assert.equal(debris.count, 0);
  assert.equal(drawn(debris).length, 0);
});

test('the pieces have colours before the first hit, so the loading frame builds their shader', () => {
  const debris = new Debris();
  assert.deepEqual(piles(debris).map(({ name }) => name), ['panel', 'trim', 'glass']);
  for (const mesh of piles(debris)) {
    assert.ok(mesh.instanceColor, mesh.name);
    assert.equal(mesh.count, 0);
  }
  assert.equal(piles(debris).reduce((sum, { instanceMatrix }) => sum + instanceMatrix.count, 0), 140);
});

test('the oldest piece makes room when there are too many', () => {
  const debris = new Debris(seededRandom(2));
  for (let i = 0; i < 40; i++) debris.spawn(i, 0.5, 0, 1, 0, 8, DEBRIS.maxPerHit, new THREE.Color(0xff0000));
  debris.draw(FAR_EYE);
  assert.equal(debris.count, 140);
  assert.ok(Math.min(...drawn(debris).map(({ at }) => at.x)) > 20);
});

test('no piece enters the car or the wall it hit, and none in the air is drawn big in front of the driver or on the bonnet', () => {
  const random = seededRandom(3), local = new THREE.Vector3();
  for (let hit = 0; hit < 200; hit++) {
    const debris = new Debris(random), impact = between(random, 7, 30);
    const direction = hit % 2 === 0 ? between(random, -0.5, 0.5) : Math.PI / 2 * (random() < 0.5 ? 1 : -1) + between(random, -0.5, 0.5);
    const outX = Math.sin(direction), outZ = Math.cos(direction), contact = CarDamage.contact(outX, outZ), speed = -Math.sign(outZ) * between(random, 0, 6);
    const pastWall = (x: number, z: number): number => (x - contact.x) * outX + (z - contact.z) * outZ;
    const car = { x: 0, z: 0, yaw: 0 }, eyes = [new THREE.Vector3(...CABIN.eye), new THREE.Vector3(0, CHASE.hoodHeight, CHASE.hoodForward)];
    debris.spawn(contact.x, 0.5, contact.z, -Math.sin(direction), -Math.cos(direction), impact * 0.5, Math.round(impact * 0.8), new THREE.Color(0xff0000), (x, z) => ({ height: 0, pastWall: pastWall(x, z), outX, outZ }));
    for (let frame = 0; frame < 150; frame++) {
      car.z += speed * FRAME;
      const place: CarPlace = { ...car };
      debris.update(FRAME, place);
      for (const seat of eyes) {
        const eye = local.set(seat.x, seat.y, seat.z + car.z);
        debris.draw(eye);
        for (const { kind, at, size } of drawn(debris)) {
          assert.ok(pastWall(at.x, at.z) < DEBRIS.wall.slack + 0.01, `${kind} went ${pastWall(at.x, at.z).toFixed(2)} m into the wall at ${at.y.toFixed(2)} m`);
          const inside = Math.abs(at.x) < DEBRIS.body.halfWidth - 1e-3 && Math.abs(at.z - car.z) < DEBRIS.body.halfLength - 1e-3;
          assert.ok(!inside || at.y < DEBRIS.body.clearance + 0.5 * DEBRIS.size[kind][1], `${kind} in the car at ${at.toArray().map((n) => n.toFixed(2)).join(' ')}`);
          if (at.y > DEBRIS.widestFrom + 0.5 * DEBRIS.size[kind][1]) assert.ok(size <= DEBRIS.widestShare * at.distanceTo(eye) + 1e-6, `${kind} is ${size.toFixed(2)} at ${at.distanceTo(eye).toFixed(2)}`);
        }
      }
    }
  }
});

test('a piece is small in the air close to the camera, full size further off and on the ground, and changes gradually', () => {
  assert.equal(shownSize(0.4, 1, 2), 0.14);
  assert.equal(shownSize(0.4, DEBRIS.widestFrom, 2), 0.14);
  assert.equal(shownSize(0.4, 1, 6), 0.4);
  assert.equal(shownSize(0.4, 0, 1), 0.4);
  assert.equal(shownSize(0.05, 1, 2), 0.05);
  assert.equal(shownSize(DEBRIS.size.trim[1], 1, 9), DEBRIS.size.trim[1]);
  for (let above = 0; above < 0.4; above += 0.01) assert.ok(Math.abs(shownSize(0.4, above, 2) - shownSize(0.4, above + 0.01, 2)) < 0.015);
});

test('a piece tips over onto its flat side while it slides to a stop, without a jump', () => {
  const debris = new Debris(seededRandom(4));
  debris.spawn(0, 0.5, 0, 1, 0, 8, DEBRIS.maxPerHit, new THREE.Color(0xff0000));
  debris.draw(FAR_EYE);
  let before = drawn(debris);
  const lastTurn = before.map(() => 180);
  for (let frame = 0; frame < 240; frame++) {
    debris.update(FRAME);
    debris.draw(FAR_EYE);
    const now = drawn(debris);
    now.forEach(({ up, kind }, i) => {
      const turned = THREE.MathUtils.radToDeg(up.angleTo(before[i]?.up ?? up));
      assert.ok(turned < 18, `${kind} turned ${turned.toFixed(1)} degrees in frame ${frame}`);
      if (turned > 0) lastTurn[i] = turned;
    });
    before = now;
  }
  before.forEach(({ up, kind }, i) => {
    assert.ok(Math.abs(up.y) > 0.999, `${kind} stands at ${up.y}`);
    assert.ok((lastTurn[i] ?? 180) < 1, `${kind} turned ${lastTurn[i]?.toFixed(1)} degrees in the frame in which it came to rest`);
  });
});
