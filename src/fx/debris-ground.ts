import { railOffset } from '../../sim/relief.ts';
import { surfaceHeight } from '../../sim/track-surface.ts';
import { locate, sampleAt, type Track } from '../../sim/track.ts';

export interface Ground {
  readonly height: number;
  readonly pastWall: number;
  readonly outX: number;
  readonly outZ: number;
}

export type GroundAt = (x: number, z: number) => Ground;

export const OPEN_GROUND: Ground = { height: 0, pastWall: Number.NEGATIVE_INFINITY, outX: 0, outZ: 0 };

export function debrisGround(track: Track, index: number, verge = (lateral: number): number => surfaceHeight(track, lateral)): GroundAt {
  const { relief } = track;
  let near = index;
  return (x, z) => {
    const at = locate(track, x, z, near), side = Math.sign(at.lateral) || 1, { nx, nz } = sampleAt(track, at.index);
    near = at.index;
    const wall = relief ? railOffset(track, relief, at.progress) : track.wallOffset, flat = verge(at.lateral);
    return { height: relief?.height(at.progress, at.lateral, flat) ?? flat, pastWall: Math.abs(at.lateral) - wall, outX: nx * side, outZ: nz * side };
  };
}
