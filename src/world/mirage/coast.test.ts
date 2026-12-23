import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { MIRAGE_COAST, roadLift, STATION } from '../../../sim/mirage/course.ts';
import { mod } from '../../../sim/math.ts';
import { buildTrack, frameAlong } from '../../../sim/track.ts';
import { BANK, bankProfile, COAST, headwall, terraceEnd } from './coast.ts';
import { LAND } from './ground-plan.ts';
import { terraceEdge } from './vineyard.ts';
import { ROCK_WALL, wallTop } from './wall.ts';

const track = buildTrack(MIRAGE_COAST);

test('both tunnel ends show their outer face, whichever way they look', () => {
  for (const [station, facing] of [[STATION.tunnelFrom, 1], [STATION.tunnelTo, -1]] as const) {
    const wall = headwall(track, station, facing), position = wall.getAttribute('position'), normal = wall.getAttribute('normal');
    const triangle = new THREE.Triangle(), face = new THREE.Vector3(), said = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 3) {
      triangle.setFromAttributeAndIndices(position, i, i + 1, i + 2);
      if (triangle.getArea() < 1e-6) continue;
      assert.ok(triangle.getNormal(face).dot(said.fromBufferAttribute(normal, i)) > 0.9, `${station} triangle ${i / 3}`);
    }
  }
});

test('the bank meets the land behind it all round the lap, also past the start line', () => {
  for (const [from, to] of BANK.spans) {
    for (let station = from; station <= to; station += 1) assert.ok(Math.abs((bankProfile(station).at(-1)?.y ?? NaN) - (wallTop(mod(station, track.length)) - ROCK_WALL.lip)) < 0.02, `${station} m`);
  }
});

test('from the road nothing shows behind the plaster wall or under the terraces, at either end', () => {
  const spot = (station: number, lateral: number, y: number): THREE.Vector3 => {
    const at = frameAlong(track, station, { x: 0, z: 0, tx: 0, tz: 1, nx: 1, nz: 0 });
    return new THREE.Vector3(at.x + at.nx * lateral, y + roadLift(station), at.z + at.nz * lateral);
  };
  for (const [end, inward] of [[LAND.terracesFrom - 1, 1], [LAND.terracesTo + 1, -1]] as const) {
    const cap = new THREE.Mesh(terraceEnd(track, end, inward), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    cap.updateMatrixWorld();
    const behindWall = [0.06, 0.3, 0.7, 1.7].flatMap((back) => [0.1, 2, LAND.terraceTop - 0.2].map((y) => [COAST.wall.lateral + back, y] as const));
    const underTerraces = [1, 4, 8, 15].map((step) => terraceEdge(end, step)).map(({ lateral, y }) => [lateral, y - 0.4] as const);
    for (const [lateral, y] of [...behindWall, ...underTerraces]) {
      for (const away of [15, 30, 60]) for (const eye of [1.2, 3]) {
        const from = spot(end - inward * away, 0, eye), aim = spot(end, lateral, y).sub(from).normalize();
        assert.ok(new THREE.Raycaster(from, aim).intersectObject(cap).length > 0, `${end} m, from ${away} m away, ${lateral.toFixed(2)} m out, ${y.toFixed(1)} m up`);
      }
    }
  }
});
