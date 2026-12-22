import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawsOnProcessor } from './graphics-card.ts';

test('tells a machine without a graphics card from one with a card', () => {
  assert.equal(drawsOnProcessor('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), true);
  assert.equal(drawsOnProcessor('llvmpipe (LLVM 17.0.6, 256 bits)'), true);
  assert.equal(drawsOnProcessor('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)'), true);
  assert.equal(drawsOnProcessor('ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)'), false);
  assert.equal(drawsOnProcessor('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)'), false);
  assert.equal(drawsOnProcessor('Adreno (TM) 740'), false);
  assert.equal(drawsOnProcessor(''), false);
});
