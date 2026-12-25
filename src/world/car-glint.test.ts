import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bentGlintCeiling, GLINT, glintCeilingOf, glintShader, softenGlints } from './car-glint.ts';

test('the paint shader softens both the paint and its lacquer', () => {
  const source = glintShader(THREE.ShaderLib.physical.fragmentShader);
  assert.ok(source.includes('reflectedLight.directSpecular /='));
  assert.ok(source.includes('clearcoatSpecularDirect /='));
  assert.throws(() => glintShader('void main(){}'));
});

test('a softened material keeps its earlier shader changes', () => {
  const material = new THREE.MeshStandardMaterial();
  let earlier = 0;
  material.onBeforeCompile = () => { earlier++; };
  softenGlints([material]);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  Reflect.apply(material.onBeforeCompile, material, [shader, null]);
  assert.equal(earlier, 1);
  assert.ok('uGlintCeiling' in shader.uniforms);
  assert.ok(material.customProgramCacheKey().endsWith('|glint'));
});

test('a ceiling of zero or less never reaches the shader', () => {
  assert.equal(glintCeilingOf(null), GLINT.open);
  assert.equal(glintCeilingOf(0.85), 0.85);
  for (const bad of [0, -1]) assert.equal(glintCeilingOf(bad), GLINT.least);
});

test('the more the paint is bent, the less the sun flares on it, and a lower ceiling of the sky stays', () => {
  const close = (actual: number, wanted: number) => assert.ok(Math.abs(actual / wanted - 1) < 1e-9, `${actual} is not ${wanted}`);
  close(bentGlintCeiling(null, 0), GLINT.open);
  close(bentGlintCeiling(null, 0.5), GLINT.bent * 2);
  close(bentGlintCeiling(null, 1), GLINT.bent);
  for (const bent of [0, 0.5, 1]) close(bentGlintCeiling(0.34, bent), 0.34);
});
