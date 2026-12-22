import type * as THREE from 'three';
import type { Terrain } from '../../sim/body.ts';
import type { Fixtures } from '../../sim/coastline/fixtures.ts';
import type { Track } from '../../sim/track.ts';
import type { Sky } from '../render/sky.ts';
import type { RoadSurface } from './road-material.ts';

export interface VenueView {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly trackIndex: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly treeDetailMetres: number;
}

export interface Venue {
  readonly fixtures?: Fixtures;
  readonly track: Track;
  readonly sky: Sky;
  readonly road: RoadSurface;
  readonly group: THREE.Group;
  readonly overlays: THREE.Object3D[];
  readonly rainColour: readonly [number, number, number];
  readonly rainAmount: number;
  readonly rainDensity: number;
  readonly terrain: Terrain;
  update(view: VenueView): number;
  dispose?(): void;
}
