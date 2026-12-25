import * as THREE from 'three';
import { damp } from '../../sim/math.ts';
import { CHASSIS, type Chassis } from '../../sim/chassis.ts';
import type { Dressing } from './car-coat.ts';

export const HEADLAMPS = { breaksAt: CHASSIS.release, cornerShare: 0.6, fadeRate: 14, settled: 0.01 } as const;

export type LampPair = readonly [right: number, left: number];

const WHOLE: LampPair = [1, 1], GONE: LampPair = [0, 0];

export function lampsWhole(frame: Chassis | undefined): LampPair {
  if (!frame) return WHOLE;
  if (frame.debris.nose) return GONE;
  const { nose, right, left } = frame.crush, whole = (side: number): number => (nose > 0 && nose + side * HEADLAMPS.cornerShare >= HEADLAMPS.breaksAt ? 0 : 1);
  return [whole(right), whole(left)];
}

export function stepLamp(level: number, working: number, dt: number): number {
  const next = damp(level, working, HEADLAMPS.fadeRate, dt);
  return Math.abs(next - working) < HEADLAMPS.settled ? working : next;
}

export const lampGlass = (level: THREE.IUniform<THREE.Vector2>): Dressing => ({
  key: 'lamp-glass',
  declare: 'uniform vec2 uCarLamps;',
  uniforms: { uCarLamps: level },
  spill: false,
  surface: 'totalEmissiveRadiance *= mix(uCarLamps.x, uCarLamps.y, step(0.0, vRest.x));',
});

export interface RoadGlow {
  readonly geometry: THREE.BufferGeometry;
  setLamps(right: number, left: number): void;
}

export function roadGlow(width: number, length: number): RoadGlow {
  const geometry = new THREE.PlaneGeometry(width, length, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI), at = geometry.getAttribute('position');
  const colour = new THREE.BufferAttribute(new Float32Array(at.count * 3).fill(1), 3);
  geometry.setAttribute('color', colour);
  return {
    geometry,
    setLamps(right, left) {
      for (let i = 0; i < at.count; i++) {
        const share = THREE.MathUtils.clamp(0.5 + (2.2 * at.getX(i)) / width, 0, 1), level = right + (left - right) * share;
        colour.setXYZ(i, level, level, level);
      }
      colour.needsUpdate = true;
    },
  };
}
