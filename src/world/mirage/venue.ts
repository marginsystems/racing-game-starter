import * as THREE from 'three';
import { createChange } from '../../../sim/mirage/change.ts';
import { deckHeight, MIRAGE_COAST, STATION } from '../../../sim/mirage/course.ts';
import { TURN, WAVES, type CoastTime } from '../../../sim/mirage/world.ts';
import { lerp, mod } from '../../../sim/math.ts';
import { buildTrack, sampleAt } from '../../../sim/track.ts';
import type { Stage } from '../../render/stage.ts';
import type { Venue } from '../venue.ts';
import { mirageAssets } from './assets.ts';
import { lightMeshes } from './baked.ts';
import { buildBridge } from './bridge.ts';
import { buildCoast } from './coast.ts';
import { createMirageUniforms } from './finish.ts';
import { lowSunOf } from './low-sun.ts';
import { buildGlimmer } from './glimmer.ts';
import { buildGround } from './ground.ts';
import { buildHarbour } from './harbour.ts';
import { vergeHeight } from './ground-plan.ts';
import { createCarLamps } from './lamps.ts';
import { buildNight } from './night.ts';
import { lightScenery } from './probes.ts';
import { coastRoad } from './road-weather.ts';
import { createMirageSky } from './sky.ts';
import { buildTunnel } from './tunnel.ts';
import { buildWater } from './water.ts';

export const MIRAGE = {
  rainColour: [0.62, 0.65, 0.7],
  rainAmount: 0.5,
  rainDensity: 0.4,
  detail: [0.3, 1],
  fullDetail: 112,
  cityFrom: WAVES.swap.trigger - 2,
  cityUntil: STATION.shoreFrom + 40,
} as const;

export function buildMirageVenue(stage: Stage, shown: boolean, time: CoastTime): Venue {
  const track = buildTrack(MIRAGE_COAST);
  const shared = createMirageUniforms();
  const low = lowSunOf(time.light), sky = createMirageSky(stage.scene, stage.renderer, shared, shown, low);
  const ground = buildGround(track, stage.reflection, shared, time.waves.plates);
  const tunnel = buildTunnel(track, shared, time.waves.tunnel);
  const assets = mirageAssets(), coast = buildCoast(track, shared, assets, !time.changes);
  const harbour = buildHarbour(track, shared);
  const city = buildNight(track, shared, time.waves), bridge = buildBridge(track, shared), lamps = createCarLamps(track, time);
  const water = buildWater(track, stage.waterReflection, shared.uTime, low.water);
  const ahead = new THREE.Vector3(), size = new THREE.Vector2(), glimmer = buildGlimmer(track, () => stage.renderer.getDrawingBufferSize(size).y, !time.changes);
  const group = new THREE.Group();
  group.add(ground.group, tunnel.group, coast.group, city.group, bridge.group, lamps.group, harbour.group, water.mesh, glimmer.points);
  lightMeshes(group, shared, assets.light);
  lightScenery(shared, assets.probes);
  if (!time.city) group.remove(city.group);
  const change = createChange();
  let night = 0;

  return {
    track, sky, group,
    road: ground.road,
    overlays: [water.mesh, glimmer.points, ...ground.overlays, ...ground.glowing, ...tunnel.glowing, ...coast.unshaded, harbour.group, ...city.glowing, ...bridge.glowing],
    rainColour: MIRAGE.rainColour,
    get rainAmount() { return MIRAGE.rainAmount * night; },
    rainDensity: MIRAGE.rainDensity,
    verge: (lateral) => vergeHeight(Math.abs(lateral)),
    update(view) {
      const sample = sampleAt(track, view.trackIndex);
      const station = mod(sample.s + (view.x - sample.x) * sample.tx + (view.z - sample.z) * sample.tz, track.length);
      const shown = time.changes ? change.step(station, view.dt) : station, moment = time.at(station, shown);
      night = moment.night;
      shared.uTime.value = performance.now() / 1000;
      shared.uTall.value = view.viewportHeight;
      sky.setMoment(moment);
      water.update(moment.night, moment.dusk, sky.sunWay);
      const weather = coastRoad(night, view.rain);
      stage.reflection.enabled = weather.mirrored;
      stage.reflection.height = deckHeight(station);
      ground.update(shown, weather);
      tunnel.update(station, shown);
      stage.camera.getWorldDirection(ahead);
      coast.update(station, !time.changes || night < 1 || station < TURN.nightTo, { x: view.x, z: view.z, yaw: Math.atan2(ahead.x, ahead.z), detail: lerp(...MIRAGE.detail, Math.min(1, view.treeDetailMetres / MIRAGE.fullDetail)) });
      if (time.city) city.update(shown, !time.changes || (shown > MIRAGE.cityFrom && shown < MIRAGE.cityUntil));
      bridge.update(moment.night);
      lamps.update(station, shown);
      glimmer.update(night);
      harbour.update(station);
      return moment.shelter;
    },
  };
}
