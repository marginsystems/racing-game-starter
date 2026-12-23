import { createChassis, type Chassis } from './chassis.ts';
import { CAR } from './coastline/drive.ts';
import { mod } from './math.ts';
import { locate, sampleAt, type Track } from './track.ts';

export interface CarInput {
  readonly throttle: number;
  readonly brake: number;
  readonly steer: number;
  readonly handbrake: boolean;
  readonly boost: boolean;
}

export const IDLE_INPUT: CarInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };

export interface CarState {
  structure?: Chassis;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  yawRate: number;
  steer: number;
  wheelAngle: number;
  kick: number;
  powerOverHold: number;
  grip: number;
  drifting: boolean;
  slip: number;
  speed: number;
  forwardSpeed: number;
  boost: number;
  boosting: boolean;
  boostCooldown: number;
  boostRechargeTime: number;
  gear: number;
  turbo: number;
  rpm: number;
  wheelSpin: number;
  trackIndex: number;
  lateral: number;
  progress: number;
  distance: number;
  onRoad: boolean;
  wallContact: boolean;
  wallNx: number;
  wallNz: number;
  impact: number;
  impactNx: number;
  impactNz: number;
  damage: number;
  longAccel: number;
  latAccel: number;
}

function placeOnTrack(car: CarState, track: Track, index: number): void {
  const sample = sampleAt(track, index);
  car.x = sample.x;
  car.z = sample.z;
  car.yaw = Math.atan2(sample.tx, sample.tz);
  car.vx = 0;
  car.vz = 0;
  car.yawRate = 0;
  car.steer = 0;
  car.wheelAngle = 0;
  car.kick = 0;
  car.powerOverHold = 0;
  car.turbo = 0;
  car.grip = CAR.gripFull;
  car.drifting = false;
  car.slip = 0;
  car.speed = 0;
  car.forwardSpeed = 0;
  car.boosting = false;
  car.boostCooldown = 0;
  car.boostRechargeTime = 0;
  car.trackIndex = index;
  car.lateral = 0;
  car.progress = sample.s;
  car.impact = 0;
  car.wallContact = false;
  car.wallNx = 0;
  car.wallNz = 0;
  car.onRoad = true;
  car.longAccel = 0;
  car.latAccel = 0;
}

export function createCar(track: Track): CarState {
  const car: CarState = {
    x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0, steer: 0, wheelAngle: 0, kick: 0, powerOverHold: 0, grip: CAR.gripFull, drifting: false, slip: 0, speed: 0, forwardSpeed: 0,
    boost: 0.5, boosting: false, boostCooldown: 0, boostRechargeTime: 0, gear: 0, turbo: 0, rpm: 0.2, wheelSpin: 0, trackIndex: 0, lateral: 0, progress: 0, distance: 0,
    onRoad: true, wallContact: false, wallNx: 0, wallNz: 0, impact: 0, impactNx: 0, impactNz: 0, damage: 0, longAccel: 0, latAccel: 0,
  };
  const gridSamples = Math.round(CAR.gridMetresBeforeLine / track.spacing);
  placeOnTrack(car, track, track.samples.length - gridSamples);
  car.distance = -gridSamples * track.spacing;
  return car;
}

export function moveAlongTrack(car: CarState, track: Track, metres: number): void {
  placeOnTrack(car, track, mod(Math.round(metres / track.spacing), track.samples.length));
  car.distance = car.progress - track.length;
}

export function resetToTrack(car: CarState, track: Track): void {
  const { boostCooldown, boostRechargeTime } = car;
  placeOnTrack(car, track, car.trackIndex);
  Object.assign(car, { boostCooldown, boostRechargeTime });
}

export function repairCar(car: CarState): void {
  car.damage = 0;
  if (car.structure) car.structure = createChassis('supercar');
}

export function followTrack(car: CarState, track: Track, hint: number | null): void {
  const location = locate(track, car.x, car.z, hint);
  let advanced = location.progress - car.progress;
  if (advanced > track.length / 2) advanced -= track.length;
  if (advanced < -track.length / 2) advanced += track.length;
  car.distance += advanced;
  car.trackIndex = location.index;
  car.lateral = location.lateral;
  car.progress = location.progress;
}
