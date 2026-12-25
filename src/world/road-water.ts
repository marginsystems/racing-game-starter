import { clamp, lerp } from '../../sim/math.ts';

export const ROAD_WETNESS = { dry: 0.12, wet: 1 } as const;

const WATER = {
  fillSeconds: 7,
  drainSeconds: 92,
} as const;

export function standingWater(level: number, rainfall: number, seconds: number, most: number): number {
  const target = clamp(rainfall, 0, 1);
  const time = target > level ? WATER.fillSeconds : WATER.drainSeconds;
  return Math.min(Math.max(0, most), level + (target - level) * -Math.expm1(-Math.max(0, seconds) / time));
}

export const roadWetness = (rainfall: number): number => lerp(ROAD_WETNESS.dry, ROAD_WETNESS.wet, clamp(rainfall, 0, 1));
