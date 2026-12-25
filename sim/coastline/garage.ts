import type { CarHandling, CarTune, VehicleGrip } from './drive.ts';

export interface CarPower {
  readonly speed: number;
  readonly nitro: number;
}

export interface CarSetup {
  readonly tune: CarTune;
  readonly handling: CarHandling;
  readonly road: VehicleGrip;
  readonly grass: VehicleGrip;
}

export const STOCK_POWER: CarPower = { speed: 1, nitro: 1 };

export const STOCK_CAR: CarSetup = {
  tune: {
    accelScale: 1.24,
    gripScale: 1.24,
    slideGripScale: 0.76,
    lateralLimitScale: 1.16,
    driftYawScale: 1.12,
    brakeScale: 1.08,
    boostScale: 1.18,
    boostDrainScale: 1,
    boostRechargeScale: 1,
    speedScale: 1,
  },
  handling: {
    handbrakeDecel: 18,
    handbrakeGrip: 1.35,
    powerSlideGrip: 2.9,
    slideSpeedKeep: 0.88,
    driftYawRate: 2.75,
    driftLateralLimit: 66,
    carveYawRate: 0.2,
    handbrakeYawRate: 3.6,
    handbrakeYawLimit: 88,
    steerInRate: 15,
    steerHighSpeedRate: 12,
    steerOutRate: 18,
    yawResponse: 18.5,
    driftYawResponse: 12,
    handbrakeYawResponse: 12.5,
    maxYawRate: 3.25,
    driftEnterSlip: 0.36,
    gripLossRate: 18,
    gripRecoveryRate: 1.25,
    slideCatchRate: 3.8,
    selfAlign: 0.22,
    driftThrust: 0.56,
    loadShiftYawGain: 0.72,
    kickThrottle: 0.92,
    kickSteer: 0.92,
    kickSeconds: 1.45,
  },
  road: {
    slideCorneringScale: 2.4,
    tyreAcceleration: 11.9682,
    rollingAcceleration: 0.11772,
    dragFactor: 0.00026976534296028885,
    wheelbase: 2.65,
    steerAngle: 0.63,
    topSpeed: 62,
    boostTopSpeed: 78,
  },
  grass: {
    slideCorneringScale: 2.4,
    tyreAcceleration: 8.258057999999998,
    rollingAcceleration: 0.282528,
    dragFactor: 0.00026976534296028885,
    wheelbase: 2.65,
    steerAngle: 0.63,
    topSpeed: 62,
    boostTopSpeed: 78,
  },
};

const faster = (grip: VehicleGrip, speed: number): VehicleGrip => ({
  ...grip,
  tyreAcceleration: grip.tyreAcceleration * speed,
  topSpeed: grip.topSpeed * speed,
  boostTopSpeed: grip.boostTopSpeed * speed,
});

export function carSetup({ speed, nitro }: CarPower): CarSetup {
  const { tune, handling, road, grass } = STOCK_CAR;
  const push = Math.sqrt(nitro);
  return {
    handling,
    road: faster(road, speed),
    grass: faster(grass, speed),
    tune: {
      ...tune,
      accelScale: tune.accelScale * speed,
      speedScale: speed,
      boostScale: tune.boostScale * push,
      boostDrainScale: nitro > 0 ? tune.boostDrainScale / nitro : tune.boostDrainScale,
      boostRechargeScale: tune.boostRechargeScale * push,
    },
  };
}
