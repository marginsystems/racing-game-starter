import * as THREE from 'three';
import { buildTrack, MIDNIGHT_LOOP } from '../../sim/track.ts';
import { lightOn } from '../../game-settings.mjs';
import { GAME } from '../game.ts';
import { createCitySky } from '../render/city-sky.ts';
import type { Stage } from '../render/stage.ts';
import { TIMES_OF_DAY } from '../render/time-of-day.ts';
import { buildCircuitBuildings, planCircuitBuildings } from './circuit-buildings.ts';
import { circuitLife } from './circuit-life.ts';
import { circuitVolume, facadeLight } from './circuit-light.ts';
import { buildScenery } from './scenery.ts';
import { buildSkyline, planSkyline, streetBuildingOccupies } from './skyline.ts';
import { buildTrackMeshes } from './track-mesh.ts';
import { circuitTreeSpots, forestOf } from './trees.ts';
import type { Venue } from './venue.ts';

export const CITY = {
  rainColour: [0.5, 0.58, 0.75],
  rainAmount: 0.55,
  rainDensity: 0.4,
} as const;

export function buildCityVenue(stage: Stage, shown: boolean): Venue {
  const track = buildTrack(MIDNIGHT_LOOP);
  const time = TIMES_OF_DAY[lightOn('city', GAME.sky)];
  const sky = createCitySky(stage.scene, stage.renderer, time, shown);
  const meshes = buildTrackMeshes(track, stage.reflection);
  const scenery = buildScenery(track);
  const skyline = planSkyline(track);
  const field = circuitVolume();
  const buildings = planCircuitBuildings(skyline.streetBlocks);
  const atlas = facadeLight(skyline.boxes.length + buildings.upper.length);
  const life = circuitLife(track, buildings);
  const fronts = buildCircuitBuildings(buildings);

  const forest = forestOf(circuitTreeSpots(track).filter((spot) => !streetBuildingOccupies(skyline.streetBlocks, spot.x, spot.z)), 7);
  const group = new THREE.Group();
  group.add(life.group, meshes.group, scenery.group, forest.group, buildSkyline({ ...skyline, streetBlocks: buildings.upper }, atlas, time.daylight), fronts.group, field.grid);
  return {
    track,
    sky,
    road: meshes.road,
    group,
    fixtures: scenery.fixtures,
    overlays: [...meshes.overlays, ...scenery.overlays, ...forest.foliage, ...fronts.overlays],
    rainColour: CITY.rainColour,
    rainAmount: CITY.rainAmount,
    rainDensity: CITY.rainDensity,
    update(view) {
      life.update(performance.now()/1000);
      scenery.update(view.x, view.z);
      forest.update(view.x, view.z, view.treeDetailMetres);
      return 0;
    },
  };
}
