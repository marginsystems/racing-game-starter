import type { Track } from '../sim/track.ts';
import type { Controls } from './input.ts';
import type { Particles } from './fx/particles.ts';
import { createRain } from './fx/rain.ts';
import { SkidMarks } from './fx/skid-marks.ts';
import { createTouchControls } from './hud/touch-controls.ts';
import { UNREFLECTED_LAYER } from './render/reflection.ts';
import type { Sky } from './render/sky.ts';
import type { Stage } from './render/stage.ts';
import { VehicleProbe } from './render/vehicle-probe.ts';
import { loadCar, type CarVisual } from './world/car-model.ts';
import { buildCityVenue } from './world/city-venue.ts';
import { prepareSurfaceScans } from './world/surfaces.ts';
import type { Venue } from './world/venue.ts';

export interface RaceScene {
  readonly venue: Venue;
  readonly track: Track;
  readonly sky: Sky;
  readonly carVisual: CarVisual;
  readonly rearWheels: readonly CarVisual['wheels'][number][];
  readonly rain: ReturnType<typeof createRain>;
  readonly skids: SkidMarks;
  readonly vehicleProbe: VehicleProbe;
}

export interface RaceSceneOptions {
  readonly stage: Stage;
  readonly hudRoot: HTMLElement;
  readonly controls: Controls;
  readonly smoke: Particles;
  readonly sparks: Particles;
  readonly paint: string;
}

export async function loadRaceScene({ stage, hudRoot, controls, smoke, sparks, paint }: RaceSceneOptions): Promise<RaceScene> {
  const [carVisual] = await Promise.all([loadCar(paint), prepareSurfaceScans(stage.renderer)]);
  stage.scene.add(carVisual.root);
  const venue = buildCityVenue(stage);
  const rain = createRain(venue.rainColour, venue.rainDensity);
  rain.object.layers.set(UNREFLECTED_LAYER);
  const skids = new SkidMarks(4);
  skids.object.layers.set(UNREFLECTED_LAYER);
  stage.scene.add(venue.group, rain.object, skids.object);
  const vehicleProbe = new VehicleProbe(stage.renderer, stage.scene, venue.group, venue.sky.dome);
  for (const overlay of [...venue.overlays, ...carVisual.overlays, skids.object, smoke.object, sparks.object]) stage.hideFromAo(overlay);
  hudRoot.append(createTouchControls(controls));
  return {
    venue,
    track: venue.track,
    sky: venue.sky,
    carVisual,
    rearWheels: carVisual.wheels.filter((wheel) => wheel.rear),
    rain,
    skids,
    vehicleProbe,
  };
}
