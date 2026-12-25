import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { leaveOutDarkLights, QUICK_LOOK, quickAsked } from './quick-look.ts';

test('only quick=1 takes the short way, so a player never does', () => {
  assert.equal(QUICK_LOOK, false);
  assert.ok(quickAsked('?mute=1&quick=1'));
  for (const search of ['', '?quick=0', '?quick', '?still=1']) assert.equal(quickAsked(search), false, search);
});

test('a lamp that is dark is left out, one that shines and every other part stays', () => {
  const scene = new THREE.Scene(), dark = new THREE.PointLight(0xffffff, 0), lit = new THREE.SpotLight(0xffffff, 2), box = new THREE.Mesh();
  scene.add(dark, lit, box);
  leaveOutDarkLights(scene);
  assert.deepEqual([dark.visible, lit.visible, box.visible], [false, true, true]);
});

test('a lamp that comes on is back, one that the game itself hides stays hidden', () => {
  const scene = new THREE.Scene(), brake = new THREE.PointLight(0xffffff, 0), hidden = new THREE.PointLight(0xffffff, 0);
  hidden.visible = false;
  scene.add(brake, hidden);
  leaveOutDarkLights(scene);
  brake.intensity = hidden.intensity = 2;
  leaveOutDarkLights(scene);
  assert.deepEqual([brake.visible, hidden.visible], [true, false]);
});
