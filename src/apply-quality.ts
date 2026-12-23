import type { QualityTier } from './render/quality.ts';
import { shadowMapSize } from './render/quality/shadow-map-size.ts';
import { vehicleReflectionInterval } from './render/quality/vehicle-reflection-interval.ts';
import type { Stage } from './render/stage.ts';
import type { RaceScene } from './race-scene.ts';

export function applyQualityTier(stage: Stage, active: RaceScene, tier: QualityTier): void {
  stage.applyTier(tier);
  active.sky.setShadowMapSize(shadowMapSize(tier));
  active.vehicleProbe.setInterval(vehicleReflectionInterval(tier));
}
