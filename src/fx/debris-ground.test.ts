import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { deckHeight, MIRAGE_COAST, roadLift } from '../../sim/mirage/course.ts';
import { railOffset } from '../../sim/relief.ts';
import { KERB } from '../../sim/track-surface.ts';
import { buildTrack, MIDNIGHT_LOOP, pointOnTrack } from '../../sim/track.ts';
import { VERGE, vergeHeight } from '../world/mirage/ground-plan.ts';
import { seededRandom } from '../world/random.ts';
import { debrisGround } from './debris-ground.ts';
import { DEBRIS, Debris } from './debris.ts';

const track = buildTrack(MIRAGE_COAST), city = buildTrack(MIDNIGHT_LOOP), indexAt = (station: number): number => track.samples.findIndex((sample) => sample.s >= station);

test('debris rests on the deck it lies on and on the climbing road', () => {
  const bridge = indexAt(1560), climb = indexAt(2375), on = pointOnTrack(track, bridge, 3), up = pointOnTrack(track, climb, -4);
  assert.ok(Math.abs(debrisGround(track, bridge)(on.x, on.z).height - deckHeight(track.samples[bridge]?.s ?? 0)) < 0.05);
  assert.ok(Math.abs(debrisGround(track, climb)(up.x, up.z).height - roadLift(track.samples[climb]?.s ?? 0)) < 0.05);
  assert.equal(debrisGround(city, 0)(0, 0).height, 0);
});

test('thin parts lie on the raised kerb and grass, not under them', () => {
  const kerb = pointOnTrack(city, 400, city.halfWidth + city.kerbWidth), grass = pointOnTrack(city, 400, city.halfWidth + city.kerbWidth + 1), inCity = debrisGround(city, 400);
  assert.ok(Math.abs(inCity(kerb.x, kerb.z).height - KERB.rise) < 0.005);
  assert.ok(inCity(grass.x, grass.z).height > KERB.rise / 2);
  const slope = indexAt(2700), lateral = VERGE.from + 1.6, bank = pointOnTrack(track, slope, lateral), road = pointOnTrack(track, slope, 0), onCoast = debrisGround(track, slope, (away) => vergeHeight(Math.abs(away)));
  assert.ok(Math.abs(onCoast(bank.x, bank.z).height - onCoast(road.x, road.z).height - (vergeHeight(lateral) - VERGE.lift)) < 0.02);
});

test('the ground knows how far a place is past the wall, and which way is out', () => {
  for (const lateral of [-19, -17, -3, 4, 17, 18.5]) {
    const at = pointOnTrack(city, 400, lateral), sample = city.samples[400], { pastWall, outX, outZ } = debrisGround(city, 400)(at.x, at.z);
    assert.ok(sample);
    assert.ok(Math.abs(pastWall - (Math.abs(lateral) - city.wallOffset)) < 0.05, `${lateral}: ${pastWall}`);
    assert.ok(outX * sample.nx * Math.sign(lateral) + outZ * sample.nz * Math.sign(lateral) > 0.99);
  }
});

test('a crash leaves every part on the road side of the rock, the parapet, the rail of the bridge and the wall in the city', () => {
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3(), random = seededRandom(6);
  for (const course of [track, city]) for (let station = 20; station < course.length - 20; station += 65) for (const side of [-1, 1]) {
    const index = course.samples.findIndex((sample) => sample.s >= station), sample = course.samples[index], groundAt = debrisGround(course, index);
    assert.ok(sample);
    const wall = course.relief ? railOffset(course, course.relief, sample.s) : course.wallOffset, hit = pointOnTrack(course, index, side * wall), debris = new Debris(random);
    debris.spawn(hit.x, groundAt(hit.x, hit.z).height + 0.5, hit.z, -sample.nx * side, -sample.nz * side, 14, DEBRIS.maxPerHit, new THREE.Color(0xffffff), groundAt);
    for (let i = 0; i < 240; i++) {
      debris.update(1 / 60);
      debris.draw(new THREE.Vector3(hit.x, 2, hit.z));
      for (const mesh of debris.object.children) if (mesh instanceof THREE.InstancedMesh) for (let slot = 0; slot < mesh.count; slot++) {
        mesh.getMatrixAt(slot, matrix);
        const { height, pastWall } = groundAt(at.setFromMatrixPosition(matrix).x, at.z);
        assert.ok(pastWall < 0.01, `${mesh.name} is ${pastWall.toFixed(2)} m past the edge at ${station} m, frame ${i}`);
        assert.ok(at.y > height - 0.05, `${mesh.name} is under the ground at ${station} m, frame ${i}`);
      }
    }
  }
});
