import { lightOn } from '../game-settings.mjs';
import { coastTime } from '../sim/mirage/world.ts';
import type { Track } from '../sim/track.ts';
import type { Particles } from './fx/particles.ts';
import { createRain } from './fx/rain.ts';
import { SkidMarks } from './fx/skid-marks.ts';
import { GAME } from './game.ts';
import { UNREFLECTED_LAYER } from './render/reflection.ts';
import type { Sky } from './render/sky.ts';
import type { Stage } from './render/stage.ts';
import { VehicleProbe } from './render/vehicle-probe.ts';
import { loadCar, type CarVisual } from './world/car-model.ts';
import { buildCityVenue } from './world/city-venue.ts';
import { loadCockpit, type Cockpit } from './world/cockpit.ts';
import { prepareSurfaceScans } from './world/surfaces.ts';
import type { Venue, VenueId, VenueInfo } from './world/venue.ts';

export interface RaceScene {
  readonly info: VenueInfo;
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
  readonly smoke: Particles;
  readonly sparks: Particles;
  readonly flames: Particles;
  readonly paint: string;
}

export interface RaceScenes {
  readonly active: RaceScene;
  readonly cockpit: Cockpit | null;
  open(info: VenueInfo): Promise<void>;
  loadCockpit(paint: () => string): Promise<void>;
}

const BUILDERS: Readonly<Record<VenueId, () => Promise<(stage: Stage, shown: boolean) => Venue>>> = {
  city: async () => buildCityVenue,
  mirage: async () => {
    const { prepareMirage } = await import('./world/mirage/assets.ts'), loading = prepareMirage(), { buildMirageVenue } = await import('./world/mirage/venue.ts');
    await loading;
    return (stage, shown) => buildMirageVenue(stage, shown, coastTime(lightOn('mirage', GAME.sky)));
  },
};

export async function paintedWhenLoaded<T extends { setPaint(id: string): void }>(loading: Promise<T>, paint: () => string): Promise<T> {
  const loaded = await loading;
  loaded.setPaint(paint());
  return loaded;
}

export async function openRaceScenes(first: VenueInfo, { stage, smoke, sparks, flames, paint }: RaceSceneOptions): Promise<RaceScenes> {
  const built = new Map<VenueId, RaceScene>();
  const skids = new SkidMarks(4);
  skids.object.layers.set(UNREFLECTED_LAYER);
  const [carVisual] = await Promise.all([loadCar(paint), prepareSurfaceScans(stage.renderer)]);
  stage.scene.add(carVisual.root, skids.object);

  const build = async (info: VenueInfo, shown: boolean): Promise<RaceScene> => {
    const kept = built.get(info.id);
    if (kept) return kept;
    const venue = (await BUILDERS[info.id]())(stage, shown);
    const rain = createRain(venue.rainColour, venue.rainDensity);
    rain.object.layers.set(UNREFLECTED_LAYER);
    venue.group.visible = rain.object.visible = shown;
    stage.scene.add(venue.group, rain.object);
    const scene: RaceScene = {
      info, venue, carVisual, rain, skids,
      track: venue.track,
      sky: venue.sky,
      rearWheels: carVisual.wheels.filter((wheel) => wheel.rear),
      vehicleProbe: new VehicleProbe(stage.renderer, stage.scene, venue.group, venue.sky.dome),
    };
    built.set(info.id, scene);
    return scene;
  };

  const show = (scene: RaceScene, shown: boolean): void => {
    scene.venue.group.visible = scene.rain.object.visible = shown;
    scene.sky.setActive(shown);
  };
  const mount = (scene: RaceScene): RaceScene => {
    show(scene, true);
    stage.clearAoHidden();
    for (const overlay of [...scene.venue.overlays, ...carVisual.overlays, skids.object, smoke.object, sparks.object, flames.object]) stage.hideFromAo(overlay);
    scene.vehicleProbe.invalidate();
    return scene;
  };

  let active = mount(await build(first, true));
  let cockpit: Cockpit | null = null;
  let cockpitLoading: Promise<void> | null = null;

  return {
    get active() { return active; },
    get cockpit() { return cockpit; },
    async open(info) {
      const next = await build(info, false);
      if (next === active) return;
      show(active, false);
      stage.reflection.height = 0;
      for (const effect of [skids, smoke, sparks, flames]) effect.clear();
      active = mount(next);
    },
    loadCockpit(paintNow) {
      cockpitLoading ??= paintedWhenLoaded(loadCockpit(stage.rearView.target.texture), paintNow).then((loaded) => {
        carVisual.root.add(loaded.root);
        cockpit = loaded;
      }).catch((error: unknown) => {
        console.error(error);
        cockpitLoading = null;
      });
      return cockpitLoading;
    },
  };
}
