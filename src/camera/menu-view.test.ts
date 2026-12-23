import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCar } from '../../sim/car.ts';
import { buildTrack, MIDNIGHT_LOOP } from '../../sim/track.ts';
import { ChaseCamera } from './chase-camera.ts';
import { MENU_VIEW, settledArea, type ScreenArea } from './menu-view.ts';

const CAR = { length: 2.27, width: 0.95, height: 1.2 } as const;
const SCREENS: readonly (readonly [string, number, number, ScreenArea, 'beside' | 'above'])[] = [
  ['desktop', 1440, 900, { left: 0.034, right: 0.282, top: 0.517, bottom: 0.946 }, 'beside'],
  ['chat panel', 737, 746, { left: 0.04, right: 0.54, top: 0.42, bottom: 0.94 }, 'above'],
  ['phone', 390, 844, { left: 0.05, right: 0.95, top: 0.55, bottom: 0.95 }, 'above'],
  ['phone on its side', 844, 390, { left: 0.04, right: 0.47, top: 0.05, bottom: 0.9 }, 'beside'],
];

for (const [name, width, height, menu, place] of SCREENS) {
  test(`the whole car stays ${place} the menu and inside the picture on a ${name}`, () => {
    const car = createCar(buildTrack(MIDNIGHT_LOOP)), rig = new ChaseCamera(), camera = new THREE.PerspectiveCamera(MENU_VIEW.fov, width / height, 0.3, 1600);
    rig.menu = menu;
    const seen = new THREE.Vector3(), covered = { left: Infinity, bottom: -Infinity };
    for (let second = 0; second < 30; second++) {
      rig.update(camera, car, 0, 0, 0, 1);
      camera.updateMatrixWorld();
      for (const x of [-CAR.width, CAR.width]) for (const y of [0, CAR.height]) for (const z of [-CAR.length, CAR.length]) {
        seen.set(x, y, z).project(camera);
        assert.ok(Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1, `cut off after ${second} s at ${seen.x.toFixed(2)}, ${seen.y.toFixed(2)}`);
        covered.left = Math.min(covered.left, (seen.x + 1) / 2);
        covered.bottom = Math.max(covered.bottom, (1 - seen.y) / 2);
      }
    }
    assert.ok(place === 'beside' ? covered.left > menu.right : covered.bottom < menu.top + 0.05, `the car starts at ${covered.left.toFixed(2)} and ends at ${covered.bottom.toFixed(2)}`);
  });
}

test('the menu area is where the menu comes to rest, also while it still slides in', () => {
  const sliding = { offsetLeft: 40, offsetTop: 400, offsetWidth: 360, offsetHeight: 300, getBoundingClientRect: () => ({ left: 40, top: 418, right: 400, bottom: 718 }) };
  assert.deepEqual(settledArea(sliding, 1000, 800), { left: 0.04, right: 0.4, top: 0.5, bottom: 0.875 });
});
