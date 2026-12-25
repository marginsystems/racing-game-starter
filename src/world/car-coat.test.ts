import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BARE, coat, coatFragment, coatLights, coatVertex, createCoatUniforms, restBody } from './car-coat.ts';
import { createPaintShop } from './car-paint.ts';

const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;

test('the coat finds every place it needs in the current physical shader', () => {
  assert.match(coatVertex(vertexShader), /vRest = aRest;/);
  const source = coatFragment(fragmentShader, { ...BARE, surface: 'float probe = 1.0;' });
  assert.match(source, /float probe = 1\.0;/);
  assert.match(source, /lampSpill\(vRest, normalize\(vRestNormal\)\)/);
  assert.match(coatLights(THREE.ShaderChunk.lights_fragment_maps), /clearcoatRadiance = clearcoatRadiance \* bodySheen/);
});

test('a shader without those places is refused instead of drawn wrong', () => {
  assert.throws(() => coatVertex('void main() {}'), /the car shader has no/);
  assert.throws(() => coatLights('void main() {}'), /the car shader has no/);
});

test('a lamp takes no spill from itself', () => {
  assert.doesNotMatch(coatFragment(fragmentShader, { ...BARE, spill: false }), /diffuseColor\.rgb \* lampSpill/);
});

test('coating a material keeps an earlier shader change and its cache key', () => {
  const material = new THREE.MeshPhysicalMaterial();
  let earlier = 0;
  material.onBeforeCompile = () => { earlier++; };
  material.customProgramCacheKey = () => 'earlier';
  const shared = createCoatUniforms();
  coat(material, shared, BARE);
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  Reflect.apply(material.onBeforeCompile, material, [shader, null]);
  assert.equal(earlier, 1);
  assert.equal(material.customProgramCacheKey(), 'earlier|coat-bare');
  assert.ok('uCarNight' in shader.uniforms);
});

test('the art stays where it was printed when a panel is dented', () => {
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshPhysicalMaterial(), root = new THREE.Group();
  root.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry.clone(), material));
  assert.deepEqual(restBody(root), [material]);
  const before = geometry.getAttribute('aRest').getX(0);
  geometry.getAttribute('position').setX(0, 9);
  assert.equal(geometry.getAttribute('aRest').getX(0), before);
  assert.equal(geometry.getAttribute('_ao').getX(0), 1);
});

test('on a bent car the back of a painted face is dark and has no lacquer, and only where it is asked for', () => {
  const painted = coatFragment(fragmentShader, { ...BARE, back: true }), plain = coatFragment(fragmentShader, BARE);
  assert.match(painted, /if \(faceDirection < 0\.0\) \{\s*diffuseColor\.rgb = mix\(diffuseColor\.rgb, vec3\(0\.03\), uCarBent\);/);
  assert.match(painted, /if \(faceDirection < 0\.0\) material\.clearcoat \*= 1\.0 - uCarBent;/);
  assert.ok(painted.indexOf('#include <normal_fragment_begin>') < painted.indexOf('faceDirection < 0.0'));
  assert.doesNotMatch(plain, /faceDirection/);
  assert.equal(createCoatUniforms().uCarBent.value, 0);
  assert.equal(createPaintShop(null).dressing.back, true);
});
