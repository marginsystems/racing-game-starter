import { strikeBody } from '../chassis.ts';
import { roadYaw } from './road-motion.ts';
import type { CarInput, CarState } from '../car.ts';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../math.ts';

export interface CarTune {
  readonly accelScale: number;
  readonly gripScale: number;
  readonly slideGripScale: number;
  readonly lateralLimitScale: number;
  readonly driftYawScale: number;
  readonly brakeScale: number;
  readonly boostScale: number;
  readonly boostDrainScale: number;
  readonly boostRechargeScale: number;
  readonly speedScale: number;
}

export interface CarHandling {
  readonly handbrakeDecel: number;
  readonly handbrakeGrip: number;
  readonly powerSlideGrip: number;
  readonly slideSpeedKeep: number;
  readonly driftYawRate: number;
  readonly driftLateralLimit: number;
  readonly carveYawRate: number;
  readonly handbrakeYawRate: number;
  readonly handbrakeYawLimit: number;
  readonly steerInRate: number;
  readonly steerHighSpeedRate: number;
  readonly steerOutRate: number;
  readonly yawResponse: number;
  readonly driftYawResponse: number;
  readonly handbrakeYawResponse: number;
  readonly maxYawRate: number;
  readonly driftEnterSlip: number;
  readonly gripLossRate: number;
  readonly gripRecoveryRate: number;
  readonly slideCatchRate: number;
  readonly selfAlign: number;
  readonly driftThrust: number;
  readonly loadShiftYawGain: number;
  readonly kickThrottle: number;
  readonly kickSteer: number;
  readonly kickSeconds: number;
}

export interface VehicleGrip {
  readonly slideCorneringScale: number;
  readonly tyreAcceleration: number;
  readonly wheelbase: number;
  readonly steerAngle: number;
  readonly rollingAcceleration: number;
  readonly dragFactor: number;
  readonly topSpeed: number;
  readonly boostTopSpeed: number;
}

export interface DriveOptions {
  readonly tune: CarTune;
  readonly handling: CarHandling;
  readonly vehicleGrip: VehicleGrip;
  readonly roughDrag: number;
}

export interface CarDrive {
  readonly boosting: boolean;
  readonly steerCurve: number;
  readonly traction: number;
}

export const COASTING: CarDrive = { boosting: false, steerCurve: 0, traction: 1 };

export const CAR = {
  engineAccel: 12,
  boostAccel: 11,
  boostTopSpeed: 68,
  reverseAccel: 8,
  reverseTopSpeed: 14,
  brakeDecel: 26,
  carveLateralLimit: 36,
  handbrakePull: 2.4,
  engineBrake: 1.6,
  offRoadGrip: 0.6,
  gripFull: 12.5,
  slideSteerRange: [0.15, 0.45],
  handbrakeCarveSteerRange: [0.15, 0.75],
  slidePedalRange: [0.2, 0.8],
  driftHoldAngle: [0.18, 0.4],
  driftHoldGain: 0.35,
  driftYawReserve: 0.3,
  driftExitSlip: 0.08,
  driftMinSpeed: 5,
  powerOverMaxSpeed: 6,
  powerOverKickSeconds: 0.22,
  kickMinSpeed: 18,
  kickMaxSpeed: 28,
  brakeFlickMinSpeed: 18,
  maxSteerAngle: 0.62,
  highSpeedWheelAngle: 0.3,
  wheelVisualRate: 24,
  wheelSpeedLow: 14,
  wheelSpeedHigh: 56,
  wheelSlideSlipLow: 0.12,
  wheelSlideSlipHigh: 0.55,
  wheelDriftSlipShare: 0.75,
  wheelDriftSteerShare: 0.55,
  gripBlendPower: 4,
  minKinematicYaw: 1e-4,
  slideRollSpeed: 4,
  steerSpeedLow: 14,
  steerSpeedHigh: 52,
  steerLinearShare: 0.92,
  sidewaysSpeedKeep: 0.65,
  gripSpeedKeep: 0.97,
  boostDrain: 0.34,
  boostMinToFire: 0.25,
  boostReleaseCooldown: 0.75,
  boostEmptyCooldown: 1.75,
  boostRechargeBase: 0.14,
  boostRechargeSpeedBonus: 0.26,
  boostRechargeMinSpeed: 14,
  boostRechargeSpeedRef: 42,
  boostRechargeRampSeconds: 1.1,
  boostRechargeRampMin: 0.4,
  boostRechargeRampMax: 1.35,
  boostDriftGain: 0.28,
  boostDriftCooldownTrim: 0.6,
  donutThrust: 0.22,
  donutYawRate: 3.1,
  gearTopSpeeds: [13, 22, 31, 40, 49, 72],
  gridMetresBeforeLine: 14,
  damageFreeImpact: 6,
  damagePerImpactSpeed: 0.0145,
  damagedPullLoss: 0.15,
  launchRevSpeed: 4,
  launchRevBoost: 0.48,
  nearZero: 1e-4,
  loadShiftDecel: 9,
  loadShiftGripLoss: 0.75,
  loadShiftSpeedRange: [12, 22],
  loadShiftSteerRange: [0.1, 0.7],
  boostScaleTopSpeed: 4.5,
  compressorBand: [0.31, 0.78],
  spoolRate: 3.6,
  ventRate: 8,
} as const;

export const BOOST_FULL = 1;
const DOWNSHIFT_MARGIN = 3;

export function gearFor(forwardSpeed: number, current: number): number {
  const tops = CAR.gearTopSpeeds;
  const speed = Math.abs(forwardSpeed);
  let gear = clamp(current, 0, tops.length - 1);
  while (gear < tops.length - 1 && speed > (tops[gear] ?? 0)) gear++;
  while (gear > 0 && speed < (tops[gear - 1] ?? 0) - DOWNSHIFT_MARGIN) gear--;
  return gear;
}

function rpmFor(forwardSpeed: number, gear: number): number {
  const tops = CAR.gearTopSpeeds;
  const low = gear === 0 ? 0 : (tops[gear - 1] ?? 0) * 0.55;
  const high = tops[gear] ?? CAR.boostTopSpeed;
  return clamp(0.28 + 0.72 * (Math.abs(forwardSpeed) - low) / (high - low), 0.2, 1);
}

function driveAcceleration(input: CarInput, forwardSpeed: number, boosting: boolean, thrust: number, { tune, handling, vehicleGrip }: DriveOptions, dt: number): number {
  let next = forwardSpeed;
  if (input.throttle > 0) {
    if (next < -0.5) next = Math.min(0, next + CAR.brakeDecel * tune.brakeScale * input.throttle * dt);
    else {
      const top = boosting ? vehicleGrip.boostTopSpeed + CAR.boostScaleTopSpeed * Math.max(0, tune.boostScale - 1) : vehicleGrip.topSpeed;
      const pull = CAR.engineAccel * tune.accelScale + (boosting ? CAR.boostAccel * tune.boostScale : 0);
      next += input.throttle * pull * thrust * Math.max(0, 1 - (Math.max(next, 0) / top) ** 2) * dt;
    }
  }
  if (input.brake > 0) {
    if (next > 0.5) next = Math.max(0, next - CAR.brakeDecel * tune.brakeScale * input.brake * dt);
    else next -= input.brake * CAR.reverseAccel * Math.max(0, 1 - (Math.abs(Math.min(next, 0)) / CAR.reverseTopSpeed) ** 2) * dt;
  }
  if (input.throttle === 0 && input.brake === 0) next -= Math.sign(next) * Math.min(CAR.engineBrake * dt, Math.abs(next));
  if (input.handbrake) next -= Math.sign(next) * Math.min(handling.handbrakeDecel * dt, Math.abs(next));
  return next;
}

export function strikeCar(car: CarState, impact: number, nx: number, nz: number, bias = 0): void {
  if (impact <= car.impact) return;
  strikeBody(car, impact, nx, nz, bias);
  car.impact = impact;
  car.impactNx = nx;
  car.impactNz = nz;
  car.damage = Math.min(1, car.damage + Math.max(0, impact - CAR.damageFreeImpact) * CAR.damagePerImpactSpeed);
}

export function driveCar(car: CarState, input: CarInput, offRoad: boolean, dt: number, options: DriveOptions): CarDrive {
  const { tune, handling, vehicleGrip: vehicle } = options;
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  const lx = fz, lz = -fx;
  let forward = car.vx * fx + car.vz * fz;
  let lateral = car.vx * lx + car.vz * lz;
  const speed = Math.hypot(forward, lateral);

  const steerIn = lerp(handling.steerInRate, handling.steerHighSpeedRate, smoothstep(CAR.steerSpeedLow, CAR.steerSpeedHigh, speed));
  car.steer = damp(car.steer, input.steer, Math.abs(input.steer) > Math.abs(car.steer) ? steerIn : handling.steerOutRate, dt);
  const steerCurve = Math.sign(car.steer) * (CAR.steerLinearShare * Math.abs(car.steer) + (1 - CAR.steerLinearShare) * car.steer * car.steer);

  const slip = speed > 2 ? Math.atan2(lateral, Math.abs(forward)) : 0;
  const pushingLow = input.throttle > 0.8 && Math.abs(car.steer) > 0.85 && speed > 1.5 && speed < CAR.powerOverMaxSpeed;
  const pushingHigh = input.throttle > handling.kickThrottle && Math.abs(car.steer) > handling.kickSteer && speed > CAR.kickMinSpeed && speed < CAR.kickMaxSpeed;
  car.kick = pushingHigh ? car.kick + dt : 0;
  car.powerOverHold = pushingLow ? car.powerOverHold + dt : 0;
  const powerOver = pushingLow && car.powerOverHold > CAR.powerOverKickSeconds;
  const brakeFlick = input.brake > 0.5 && Math.abs(car.steer) > 0.6 && speed > CAR.brakeFlickMinSpeed;
  const provoked = powerOver || brakeFlick || (pushingHigh && car.kick > handling.kickSeconds) || (input.handbrake && speed > CAR.driftMinSpeed);
  if (!car.drifting) car.drifting = provoked || (speed > CAR.driftMinSpeed && Math.abs(slip) > handling.driftEnterSlip);
  else if (speed < 1.2 || (!provoked && Math.abs(slip) < CAR.driftExitSlip)) car.drifting = false;

  const steeringIntoSlide = Math.abs(slip) < CAR.driftExitSlip ? Math.abs(car.steer) : -Math.sign(slip) * car.steer;
  const slidePedal = Math.max(input.throttle, brakeFlick ? input.brake : 0);
  const sustaining = smoothstep(...CAR.slideSteerRange, steeringIntoSlide) * smoothstep(...CAR.slidePedalRange, slidePedal);
  const fullGrip = CAR.gripFull * tune.gripScale;
  const loadShift = clamp(-car.longAccel / CAR.loadShiftDecel, 0, 1) * smoothstep(...CAR.loadShiftSpeedRange, speed) * (offRoad ? 0 : 1);
  const tuckIn = car.drifting ? 0 : loadShift * smoothstep(...CAR.loadShiftSteerRange, Math.abs(car.steer));
  let gripTarget = fullGrip * (1 - CAR.loadShiftGripLoss * tuckIn);
  if (input.handbrake && speed > 3) gripTarget = handling.handbrakeGrip;
  else if (car.drifting) gripTarget = lerp(fullGrip, handling.powerSlideGrip * tune.slideGripScale, sustaining);
  const recoveryRate = lerp(handling.slideCatchRate, handling.gripRecoveryRate, sustaining);
  car.grip = damp(car.grip, gripTarget, gripTarget < car.grip ? handling.gripLossRate : recoveryRate, dt);
  const gripSpan = Math.max(0.5, fullGrip - handling.handbrakeGrip);
  const traction = clamp((car.grip - handling.handbrakeGrip) / gripSpan, 0, 1);

  const canIgnite = car.boostCooldown <= 0 && car.boost >= CAR.boostMinToFire;
  const canContinue = car.boosting && car.boost > CAR.nearZero;
  const boosting = tune.boostScale > 0 && input.boost && input.throttle > 0.1 && (canContinue || canIgnite);
  const slideThrust = car.drifting ? handling.driftThrust : 1;
  const thrust = (powerOver ? CAR.donutThrust : slideThrust) * (1 - CAR.damagedPullLoss * car.damage);
  const wantedSpeed = driveAcceleration(input, forward, boosting, thrust, options, dt);
  const damping = 1 - Math.exp(-car.grip * (offRoad ? CAR.offRoadGrip : 1) * dt);
  const lateralAssist = car.drifting ? vehicle.slideCorneringScale : 1;
  const requested = Math.hypot(wantedSpeed - forward, lateral * damping / lateralAssist);
  const tyreScale = boosting ? tune.boostScale : input.brake > 0 && forward > 0.5 ? tune.brakeScale : 1;
  const available = Math.min(1, vehicle.tyreAcceleration * tyreScale * dt / Math.max(requested, CAR.nearZero));
  const driven = lerp(forward, wantedSpeed, available);
  car.longAccel = damp(car.longAccel, (driven - forward) / dt, 8, dt);
  forward = driven;
  const beforeGrip = Math.hypot(forward, lateral);
  lateral *= 1 - damping * available;
  const afterGrip = Math.hypot(forward, lateral);
  if (afterGrip > CAR.nearZero) {
    const keep = lerp(handling.slideSpeedKeep, CAR.gripSpeedKeep, traction) * (CAR.sidewaysSpeedKeep + (1 - CAR.sidewaysSpeedKeep) * Math.abs(Math.cos(slip)));
    const scale = (afterGrip + (beforeGrip - afterGrip) * keep) / afterGrip;
    forward *= scale;
    lateral *= scale;
  }
  const slipNow = Math.atan2(lateral, Math.abs(forward));
  const carving = car.drifting && forward > 0 && speed > CAR.driftMinSpeed && Math.abs(slipNow) > CAR.driftExitSlip;
  const carveShare = input.handbrake ? smoothstep(...CAR.handbrakeCarveSteerRange, steeringIntoSlide) : sustaining;
  if (carving && input.handbrake) {
    const travel = Math.hypot(forward, lateral);
    const pull = Math.min(CAR.handbrakePull * Math.abs(slipNow), CAR.carveLateralLimit / Math.max(speed, 1)) * dt;
    const pulled = slipNow - Math.sign(slipNow) * Math.min(Math.abs(slipNow), pull);
    forward = travel * Math.cos(pulled);
    lateral = travel * Math.sin(pulled);
  }
  const carveTurn = carving ? -Math.sign(slipNow) * Math.min(handling.carveYawRate, CAR.carveLateralLimit / Math.max(speed, 1)) * carveShare * dt : 0;
  const dragScale = Math.exp(-(vehicle.dragFactor * speed + (offRoad ? options.roughDrag : 0)) * dt);
  forward -= Math.sign(forward) * Math.min(Math.abs(forward), vehicle.rollingAcceleration * dt);
  forward *= dragScale;
  lateral *= dragScale;

  const bodyVx = fx * forward + lx * lateral;
  const bodyVz = fz * forward + lz * lateral;
  const carveCos = Math.cos(carveTurn), carveSin = Math.sin(carveTurn);
  car.vx = bodyVx * carveCos + bodyVz * carveSin;
  car.vz = bodyVz * carveCos - bodyVx * carveSin;

  const direction = forward < -0.5 ? -1 : 1;
  const kinematicYaw = roadYaw(speed, vehicle.steerAngle, vehicle.wheelbase);
  const lateralYaw = (vehicle.tyreAcceleration * tune.lateralLimitScale) / Math.max(speed, 1);
  const blendPow = CAR.gripBlendPower;
  const smoothGripYaw = kinematicYaw > CAR.minKinematicYaw ? 1 / Math.pow(Math.pow(1 / kinematicYaw, blendPow) + Math.pow(1 / lateralYaw, blendPow), 1 / blendPow) : 0;
  const gripYaw = Math.min(handling.maxYawRate * tune.lateralLimitScale, smoothGripYaw) * (1 + handling.loadShiftYawGain * tuckIn);
  const driftYaw = Math.min(handling.driftYawRate, handling.driftLateralLimit / Math.max(speed, 1));
  const slideRolling = clamp(speed / CAR.slideRollSpeed, 0, 1);
  const handbrakeYaw = Math.min(handling.handbrakeYawRate, handling.handbrakeYawLimit / Math.max(speed, 1));
  const pivoting = input.handbrake && car.drifting && !powerOver;
  const slideYaw = (powerOver ? CAR.donutYawRate : pivoting ? Math.max(driftYaw, handbrakeYaw) : driftYaw) * tune.driftYawScale * slideRolling;
  const supportedYaw = lateralYaw * lateralAssist + CAR.driftYawReserve;
  const slideYawBound = car.drifting ? (pivoting ? slideYaw : Math.min(slideYaw, supportedYaw)) : Math.min(slideYaw, gripYaw);
  let yawTarget = steerCurve * lerp(slideYawBound, gripYaw, traction) * direction;
  if (forward > 0 && !powerOver) yawTarget += slip * handling.selfAlign * (1 - traction);
  if (car.drifting && forward > 0 && !powerOver && !input.handbrake && Math.abs(slip) > CAR.driftExitSlip) {
    const holdAngle = lerp(...CAR.driftHoldAngle, clamp((steeringIntoSlide - CAR.slideSteerRange[0]) / (1 - CAR.slideSteerRange[0]), 0, 1));
    yawTarget += -Math.sign(slip) * (holdAngle - Math.abs(slip)) * CAR.driftHoldGain * sustaining;
  }
  if (!car.drifting) yawTarget = clamp(yawTarget, -gripYaw, gripYaw);
  car.yawRate = damp(car.yawRate, yawTarget, lerp(pivoting ? handling.handbrakeYawResponse : handling.driftYawResponse, handling.yawResponse, traction), dt);
  car.yaw = wrapAngle(car.yaw + car.yawRate * dt + carveTurn);

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  return { boosting, steerCurve, traction };
}

export function finishCarStep(car: CarState, input: CarInput, offRoad: boolean, drive: CarDrive, dt: number, grounded: boolean, tune: CarTune): void {
  const { boosting, steerCurve, traction } = drive;

  car.speed = Math.hypot(car.vx, car.vz);
  car.forwardSpeed = car.vx * Math.sin(car.yaw) + car.vz * Math.cos(car.yaw);
  car.slip = car.speed > 2 ? Math.atan2(car.vx * Math.cos(car.yaw) - car.vz * Math.sin(car.yaw), Math.abs(car.forwardSpeed)) : 0;
  car.onRoad = !offRoad;
  car.latAccel = damp(car.latAccel, car.yawRate * car.speed, 8, dt);

  const wasBoosting = car.boosting;
  car.boosting = boosting;
  if (boosting) {
    car.boostRechargeTime = 0;
    car.boost = Math.max(0, car.boost - CAR.boostDrain * tune.boostDrainScale * dt);
    if (car.boost <= CAR.nearZero) {
      car.boost = 0;
      car.boosting = false;
      car.boostCooldown = CAR.boostEmptyCooldown;
    }
  } else {
    if (wasBoosting) {
      car.boostRechargeTime = 0;
      car.boostCooldown = car.boost <= CAR.nearZero ? CAR.boostEmptyCooldown : CAR.boostReleaseCooldown;
    }
    const earning = car.drifting && grounded && car.speed > CAR.driftMinSpeed ? CAR.boostDriftGain * clamp(Math.abs(car.slip) / 0.6, 0, 1) : 0;
    if (car.boostCooldown > 0) {
      const trim = earning > 0 ? 1 + CAR.boostDriftCooldownTrim : 1;
      car.boostCooldown = Math.max(0, car.boostCooldown - dt * trim);
      if (earning > 0) car.boost = Math.min(BOOST_FULL, car.boost + earning * dt);
    } else {
      car.boostRechargeTime = Math.min(CAR.boostRechargeRampSeconds, car.boostRechargeTime + dt);
      const ramp = lerp(CAR.boostRechargeRampMin, CAR.boostRechargeRampMax, car.boostRechargeTime / CAR.boostRechargeRampSeconds);
      const speedShare = smoothstep(CAR.boostRechargeMinSpeed, CAR.boostRechargeSpeedRef, car.speed);
      const recharge = (CAR.boostRechargeBase + CAR.boostRechargeSpeedBonus * speedShare) * ramp * tune.boostRechargeScale;
      car.boost = Math.min(BOOST_FULL, car.boost + (recharge + earning) * dt);
    }
  }

  car.gear = gearFor(car.forwardSpeed / tune.speedScale, car.gear);
  const spinning = car.drifting && input.throttle > 0.2;
  let rpmTarget = rpmFor(car.forwardSpeed / tune.speedScale, car.gear);
  if (spinning) rpmTarget = Math.max(rpmTarget, 0.72 + 0.2 * input.throttle);
  if (input.throttle > 0) rpmTarget = Math.max(rpmTarget, input.throttle * CAR.launchRevBoost * smoothstep(0, CAR.launchRevSpeed, car.speed));
  car.rpm = damp(car.rpm, rpmTarget, 9, dt);
  car.wheelSpin = damp(car.wheelSpin, spinning ? 1 : 0, 6, dt);

  const movingSpeed = Math.abs(car.forwardSpeed);
  const visualLock = lerp(CAR.maxSteerAngle, CAR.highSpeedWheelAngle, smoothstep(CAR.wheelSpeedLow, CAR.wheelSpeedHigh, movingSpeed));
  const steerWheel = steerCurve * visualLock;
  const slideBias = smoothstep(CAR.wheelSlideSlipLow, CAR.wheelSlideSlipHigh, Math.abs(car.slip)) * (1 - traction);
  const driftWheel = clamp(car.slip * CAR.wheelDriftSlipShare + steerCurve * CAR.maxSteerAngle * CAR.wheelDriftSteerShare, -CAR.maxSteerAngle, CAR.maxSteerAngle);
  const wheelTarget = lerp(steerWheel, driftWheel, slideBias);
  car.wheelAngle = damp(car.wheelAngle, wheelTarget, CAR.wheelVisualRate, dt);
}
