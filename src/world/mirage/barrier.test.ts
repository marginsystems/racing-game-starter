import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { MIRAGE_COAST } from '../../../sim/mirage/course.ts';
import { buildTrack } from '../../../sim/track.ts';
import { BARRIER, beamProfile, buildBarrier, wallProfile } from './barrier.ts';
import { createMirageUniforms } from './finish.ts';

const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true });
const drawnOn = { createElement: () => ({ getContext: () => pen }), createElementNS: () => ({ addEventListener: () => {}, removeEventListener: () => {} }) };

test('the sea wall has a plinth, a waist and a coping that overhangs', () => {
  const { lateral, thick, height, coping, out, lip } = BARRIER.wall, points = wallProfile(), widthAt = (low: number, high: number): number => {
    const across = points.filter(({ y }) => y >= low && y <= high).map((point) => point.lateral);
    return Math.max(...across) - Math.min(...across);
  };
  assert.ok(Math.abs(widthAt(-1, 0) - (thick + out * 2)) < 1e-9);
  assert.ok(widthAt(height + 0.001, height + 0.01) >= thick + lip * 2 - 1e-9);
  assert.ok(Math.max(...points.map(({ y }) => y)) >= height + coping);
  assert.ok(points.every((point) => Math.abs(point.lateral - lateral) < thick));
});

test('the crash rail is a wave, not a plank', () => {
  const { lateral, half, middle } = BARRIER.rail, points = beamProfile(), bends = points.slice(1, -1).filter((point, i) => {
    const before = points[i]?.lateral ?? 0, after = points[i + 2]?.lateral ?? 0;
    return (point.lateral - before) * (after - point.lateral) < 0;
  });
  assert.ok(bends.length >= 3, String(bends.length));
  assert.ok(Math.abs((points[0]?.y ?? 0) - (middle - half)) < 1e-9);
  assert.ok(points.every((point) => Math.abs(point.lateral - lateral) < 0.3));
});

test('under a light that stays, a part of the barrier reads the cut only where it has one', () => {
  Object.defineProperty(globalThis, 'document', { value: drawnOn, configurable: true });
  const read = (stays: boolean): { readonly reads: boolean; readonly has: boolean; readonly leaves: boolean }[] => {
    const parts: { readonly reads: boolean; readonly has: boolean; readonly leaves: boolean }[] = [];
    buildBarrier(buildTrack(MIRAGE_COAST), createMirageUniforms(), stays).traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      Reflect.apply(part.material.onBeforeCompile, part.material, [shader, null]);
      parts.push({ reads: shader.vertexShader.includes('aCut'), has: part.geometry instanceof THREE.BufferGeometry && part.geometry.hasAttribute('aCut'), leaves: shader.fragmentShader.includes('shard.x > 0.5) discard') });
    });
    return parts;
  };
  const held = read(true), lap = read(false);
  Reflect.deleteProperty(globalThis, 'document');
  assert.equal(held.filter(({ reads }) => reads).length, 3);
  assert.ok(held.every(({ reads, has }) => reads === has));
  assert.ok(held.every(({ leaves }) => !leaves));
  assert.ok(lap.every(({ reads, has }) => !reads && !has));
  assert.equal(lap.filter(({ leaves }) => leaves).length, held.length - 1);
});
