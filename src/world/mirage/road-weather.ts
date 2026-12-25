import { lerp } from '../../../sim/math.ts';

export const COAST_WETNESS = { dry: 0, wet: 1 } as const;

export interface RoadWeather {
  readonly wetness: number;
  readonly mirrored: boolean;
  readonly glow: number;
}

export function coastRoad(night: number, rain: number): RoadWeather {
  const wetness = lerp(COAST_WETNESS.dry, COAST_WETNESS.wet, night * rain);
  return { wetness, mirrored: wetness > COAST_WETNESS.dry, glow: Math.max(0, night - wetness) };
}
