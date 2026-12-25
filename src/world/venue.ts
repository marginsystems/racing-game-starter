import type * as THREE from 'three';
import type { Fixtures } from '../../sim/coastline/fixtures.ts';
import { MIRAGE_COAST } from '../../sim/mirage/course.ts';
import { MIDNIGHT_LOOP, type Track, type TrackLayout } from '../../sim/track.ts';
import type { ChaseView } from '../camera/chase-camera.ts';
import type { TrackName } from '../../game-settings.mjs';
import { GAME, storageKey } from '../game.ts';
import type { Sky } from '../render/sky.ts';
import type { RoadSurface } from './road-material.ts';

export type VenueId = TrackName;

export interface VenueInfo {
  readonly id: VenueId;
  readonly name: string;
  readonly layout: TrackLayout;
  readonly view: ChaseView;
}

export const VENUES: readonly VenueInfo[] = [
  { id: 'city', name: 'Midnight Loop', layout: MIDNIGHT_LOOP, view: 'far' },
  { id: 'mirage', name: 'Mirage Coast', layout: MIRAGE_COAST, view: 'chase' },
];

export const VENUE_STORAGE_KEY = storageKey('track');
export const VENUE_QUERY = 'track';

export interface VenueView {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly trackIndex: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly treeDetailMetres: number;
  readonly rain: number;
  readonly dt: number;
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
  verge?(lateral: number): number;
  update(view: VenueView): number;
}

export const venueById = (id: string | null): VenueInfo | null => VENUES.find((venue) => venue.id === id) ?? null;

export function chooseVenue(search: string, stored: string | null, first: VenueId = GAME.track): VenueInfo {
  const found = venueById(new URLSearchParams(search).get(VENUE_QUERY)) ?? venueById(stored) ?? venueById(first);
  if (!found) throw new Error('no venues are defined');
  return found;
}

export function venueAddress(path: string, id: VenueId, search = ''): string {
  const params = new URLSearchParams(search);
  params.set(VENUE_QUERY, id);
  return `${path}?${params.toString()}`;
}
