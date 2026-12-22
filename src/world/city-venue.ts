import * as THREE from 'three';
import { FLAT_TERRAIN } from '../../sim/body.ts';
import { buildTrack, DUSK_CIRCUIT } from '../../sim/track.ts';
import { createNightSky } from '../render/night-sky.ts';
import type { Stage } from '../render/stage.ts';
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

export function buildCityVenue(stage: Stage): Venue {
  const track = buildTrack(DUSK_CIRCUIT);
  const sky = createNightSky(stage.scene, stage.renderer);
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
  group.add(life.group, meshes.group, scenery.group, forest.group, buildSkyline({ ...skyline, streetBlocks: buildings.upper }, undefined, atlas), fronts.group, field.grid);
  return {
    dispose() {
      life.dispose();
      field.dispose();
      atlas.dispose();
      meshes.road.material.lightMap?.dispose();
    },
    track,
    sky,
    road: meshes.road,
    group,
    fixtures: scenery.fixtures,
    overlays: [...meshes.overlays, ...scenery.overlays, ...forest.foliage, ...fronts.overlays],
    rainColour: CITY.rainColour,
    rainAmount: CITY.rainAmount,
    rainDensity: CITY.rainDensity,
    terrain: FLAT_TERRAIN,
    update(view) {
      life.update(performance.now()/1000);
      scenery.update(view.x, view.z);
      forest.update(view.x, view.z, view.treeDetailMetres);
      return 0;
    },
  };
}
