import { soundLocked } from './audio/silent.ts';
import * as THREE from 'three';
import { BOOST_FULL, CAR, createCar, IDLE_INPUT, moveAlongTrack, repairCar, resetToTrack, type CarInput } from '../sim/car.ts';
import { createDriftScore, stepDriftScore } from '../sim/drift-score.ts';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../sim/math.ts';
import { createRace, formatLapTime, stepRace } from '../sim/race.ts';
import { locate, sampleAt } from '../sim/track.ts';
import { createCircuitDrive } from '../sim/coastline/race.ts';

import { createAudio, MIX } from './audio/audio.ts';
import { createRadio, currentStation, currentTrack, nextStation, nextTrack, RADIO_STORAGE_KEY, stationDisplay } from './audio/radio.ts';
import { createSfxVariator, SFX_PACE } from './audio/sfx-variation.ts';
import { BACKFIRES, BOOST_ENDS, BOOST_STARTS, GEAR_SHIFTS, RADIO_STATICS, TURBO_BLOWOFFS, type ShotSound } from './audio/sounds.ts';
import { CAPTURE, driftLapInput, captureInput, captureModeOf, captureStartMetres, cruiseInput, STILL, stillAsked, stillDone } from './capture-mode.ts';
import { ChaseCamera, chaseViewLabel } from './camera/chase-camera.ts';
import { Debris } from './fx/debris.ts';
import { burst, Particles } from './fx/particles.ts';
import { createStorm, stepStorm, STORM } from './fx/storm.ts';
import { createPlayerExhaust, tyreSmokeDemand, VAPOUR, VAPOUR_TILE } from './fx/vehicle-vapour.ts';
import { finishBoot, sceneRevealer } from './hud/boot-flow.ts';
import { createHud, type GameMode } from './hud/hud.ts';
import { nextQualityChoice, qualityLabel, type QualityChoice } from './hud/quality-control.ts';
import { createControls } from './input.ts';
import { createQualityGovernor, observeFrame, QUALITY_TIERS, setManualLevel, START_LEVEL, tierAt } from './render/quality.ts';
import { drawsOnProcessor, rendererName } from './render/graphics-card.ts';
import { UNREFLECTED_LAYER } from './render/reflection.ts';
import { createStage } from './render/stage.ts';
import './styles/hud.css';
import './styles/dashboard.css';
import { installSpringVariables } from './ui-spring.ts';
import { loadRaceScene, type RaceScene } from './race-scene.ts';
import { element, readStorage, writeStorage } from './page.ts';
import { bodyContact, SCRAPE, WallScrape } from './fx/wall-scrape.ts';
import { CAR_LOOK, CAR_PAINTS, PAINT_STORAGE_KEY, paintById } from './world/car-model.ts';
import { radialGlowTexture, smokeTexture } from './world/textures.ts';
import { between } from './world/random.ts';
import { treeDetailMetres } from './render/quality/tree-detail-metres.ts';
import { applyQualityTier } from './apply-quality.ts';
import { GAME } from './game.ts';

const STEP = 1 / 120;
const MAX_STEPS_PER_FRAME = 12;
const COUNTDOWN_SECONDS = 3;
const COUNTDOWN_LEAD_SECONDS = 0.35;
const METRES_PER_SECOND_TO_KMH = 3.6;
const CAMERA_WALL_MARGIN = 1;
const PERF_READOUT_SECONDS = 0.5;
const WRONG_WAY_DELAY_SECONDS = 1.2;
const FX = {
  flamesPerSecond: 65,
  flameStartSize: 0.28,
  flameEndSize: 0.06,
  flameLife: [0.07, 0.08],
  flameBlue: [0.35, 1.15, 2.8],
  flameAmber: [2.6, 1.0, 0.25],
  wreckSmokePerSecond: 22,
  wreckSmokeFromDamage: 0.45,
  wreckColour: [0.06, 0.06, 0.07],
  wreckAlpha: 0.4,
  impactSoundFrom: 1.5,
  heavyImpact: 12,
  mediumImpact: 5,
  debrisFromImpact: 7,
  debrisPerImpactSpeed: 0.8,
  debrisSpeedShare: 0.5,
  impactContactHeight: 0.5,
} as const;

async function boot(): Promise<void> {
  installSpringVariables(document.documentElement.style);
  let selectedPaint = paintById(readStorage(PAINT_STORAGE_KEY)).id;
  const capture = captureModeOf(window.location.search);
  const hudRoot = element('#hud', HTMLDivElement);
  const hud = createHud(hudRoot, { paints: CAR_PAINTS, currentPaint: selectedPaint });
  const stage = createStage(element('#game', HTMLCanvasElement));
  const controls = createControls(window);
  const audio = createAudio();
  const anyOf = <T>(list: readonly T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
  const smoke = new Particles({ capacity: 900, map: smokeTexture(), atlasColumns: VAPOUR.tileColumns, additive: false, gravity: -0.9, drag: 1.2 });
  const playerExhaust = createPlayerExhaust((puff) => smoke.spawn(puff));
  const sparks = new Particles({ capacity: 500, map: radialGlowTexture(), additive: true, gravity: 9, drag: 0.6 });
  const debris = new Debris();
  smoke.object.layers.set(UNREFLECTED_LAYER);
  sparks.object.layers.set(UNREFLECTED_LAYER);
  sparks.object.layers.enable(0);
  stage.scene.add(debris.object, smoke.object, sparks.object);

  const camera = new ChaseCamera();
  const still = stillAsked(window.location.search);
  const onProcessor = drawsOnProcessor(rendererName(stage.renderer.getContext()));
  const drawsOnce = capture === null && (still || onProcessor);
  const governor = createQualityGovernor(onProcessor ? QUALITY_TIERS.length - 1 : START_LEVEL);
  const point = new THREE.Vector3();
  let mode: GameMode = 'boot';
  let drift = createDriftScore();

  const revealScene = sceneRevealer(document.body, (show) => void requestAnimationFrame(show));
  hud.showMenu();

  let active: RaceScene;
  try {
    active = await loadRaceScene({ stage, hudRoot, controls, smoke, sparks, paint: selectedPaint });
  } catch (error) {
    console.error(error);
    hud.toast('Could not load the models. Reload to try again.', 'bad');
    return;
  }

  camera.confine = (position) => {
    const location = locate(active.track, position.x, position.z, car.trackIndex);
    const over = Math.abs(location.lateral) - (active.track.wallOffset - CAMERA_WALL_MARGIN);
    if (over <= 0) return 0;
    const sample = sampleAt(active.track, location.index), side = Math.sign(location.lateral);
    position.x -= sample.nx * side * over;
    position.z -= sample.nz * side * over;
    return over;
  };

  function applyQuality(): void {
    applyQualityTier(stage, active, tierAt(governor.level));
  }
  const chooseQuality = (choice: QualityChoice): void => { setManualLevel(governor, choice === 'auto' ? null : choice); applyQuality(); };
  const forcedQuality = still || onProcessor ? QUALITY_TIERS.length - 1 : null;
  if (forcedQuality !== null) hud.forceQuality(forcedQuality);
  chooseQuality(forcedQuality ?? hud.quality);
  hud.onQuality(chooseQuality);

  audio.setVolume(hud.audio.volume, hud.audio.muted);
  hud.onAudio((setting) => audio.setVolume(setting.volume, setting.muted));
  const radio = createRadio(readStorage(RADIO_STORAGE_KEY));
  function syncRadio(announce = false): void {
    const station = currentStation(radio), trackNow = currentTrack(radio);
    hud.setRadio(stationDisplay(station), trackNow?.title ?? '', station.tracks.length > 1);
    audio.setRadioTrack(trackNow, () => {
      nextTrack(radio);
      syncRadio(true);
    });
    if (announce) hud.toast(trackNow ? `${station.dial} FM  ${trackNow.title}` : station.name, 'good');
  }
  syncRadio();
  const tuneRadio = (): void => { nextStation(radio); writeStorage(RADIO_STORAGE_KEY, currentStation(radio).id); playVaried('radio-static', RADIO_STATICS, SFX_PACE.radioStaticCooldown, 0.45); syncRadio(true); };
  const skipRadio = (): void => { if (!nextTrack(radio)) return; playVaried('radio-static', RADIO_STATICS, SFX_PACE.radioStaticCooldown, 0.35); syncRadio(true); };
  hud.onRadioStation(tuneRadio);
  hud.onRadioNext(skipRadio);

  const drive = await createCircuitDrive(active.track);
  let car = createCar(active.track);
  let race = createRace();
  let previous = { x: car.x, z: car.z, yaw: car.yaw };
  let accumulator = 0;
  let countdown = 0;
  let countdownShown = 0;
  let seconds = 0;
  let rainTarget = GAME.rain ? 1 : 0;
  let rainStrength = rainTarget;
  const storm = createStorm();
  let lastThrottle = 0;
  let throttleHeld = 0;
  let boostHeld = 0;
  let wasBoosting = false;
  let wasOnRoad = true;
  const sfx = createSfxVariator();
  const playVaried = (group: string, pool: readonly ShotSound[], cooldown: number, baseVolume: number): boolean => {
    const shot = sfx.pick(group, pool, seconds, cooldown, baseVolume);
    if (!shot) return false;
    audio.play(shot.sound, shot.volume, shot.rate);
    return true;
  };
  const wallScrape = new WallScrape();
  let smokeDebt = 0;
  let sprayDebt = 0;
  let flameDebt = 0;
  let wreckDebt = 0;
  let nextSmokeWheel = 0;
  let nextSprayWheel = 0;
  let wrongWaySeconds = 0;
  let perfDue = 0;

  function mend(): void {
    repairCar(car);
    drive.reset(car);
    active.carVisual.damage.repair();
    active.carVisual.resetRide?.();
    debris.clear();
  }

  function resetRace(): void {
    car = createCar(active.track);
    active.venue.fixtures?.reset();
    race = createRace();
    drift = createDriftScore();
    previous = { x: car.x, z: car.z, yaw: car.yaw };
    accumulator = 0;
    playerExhaust.clear();
    smokeDebt = sprayDebt = flameDebt = wreckDebt = 0;
    mend();
    camera.setMode('orbit', car);
    for (let i = 0; i < active.carVisual.wheels.length; i++) active.skids.lift(i);
  }

  function enterLobby(): void {
    mode = 'lobby';
    resetRace();
    hud.setMode('lobby');
  }

  function startCountdown(): void {
    camera.setMode('chase', car);
    stage.resetShutter();
    mode = 'countdown';
    countdown = COUNTDOWN_SECONDS + COUNTDOWN_LEAD_SECONDS;
    countdownShown = COUNTDOWN_SECONDS + 1;
    hud.setMode('countdown');
  }

  const advance = (): void => {
    if (mode === 'boot' || mode === 'lobby') { audio.unlock(); audio.play('ui-click', MIX.uiClick); startCountdown(); }
  };

  hud.onStart(advance);
  hud.onPaint((id) => {
    selectedPaint = id;
    active.carVisual.setPaint?.(id);
    writeStorage(PAINT_STORAGE_KEY, id);
    audio.play('ui-hover', MIX.uiHover);
  });
  hud.onHover(() => audio.play('ui-hover', MIX.uiHover));
  resetRace();
  finishBoot(window, hud, audio, enterLobby, capture !== null);
  if (capture) {
    mode = 'racing';
    hud.setMode('racing');
    const startMetres = capture === 'drift' ? 0 : captureStartMetres(window.location.search);
    if (startMetres > 0) { moveAlongTrack(car, active.track, startMetres); drive.reset(car); previous = { x: car.x, z: car.z, yaw: car.yaw }; }
    camera.setMode('chase', car);
  }

  function crash(): void {
    const impact = car.impact;
    const loudness = MIX.impact * clamp(impact / 16, 0.3, 1);
    audio.play(impact > FX.heavyImpact ? 'impact-heavy' : impact > FX.mediumImpact ? 'impact' : 'impact-light', loudness, 0.9 + Math.random() * 0.2);
    camera.shake(clamp(impact / 16, 0.15, 1));
    const wallLanding = car.wallContact && car.impactNx === 0 && car.impactNz === 0;
    const nx = wallLanding ? car.wallNx : car.impactNx;
    const nz = wallLanding ? car.wallNz : car.impactNz;
    const { x, z } = bodyContact(car, nx, nz);
    point.set(x, FX.impactContactHeight, z);
    burst(sparks, point.x, point.y, point.z, Math.round(clamp(impact * 2, 6, 40)), 4 + impact * 0.4, [3.2, 1.6, 0.4]);
    if (impact <= CAR.damageFreeImpact) return;
    if (impact < FX.debrisFromImpact) return;
    debris.spawn(point.x, point.y, point.z, -nx, -nz, impact * FX.debrisSpeedShare, Math.round(impact * FX.debrisPerImpactSpeed), active.carVisual.debrisColours);
  }

  function simulate(input: CarInput): void {
    previous = { x: car.x, z: car.z, yaw: car.yaw };
    const gearBefore = car.gear;
    drive.step(car, input, active.track, STEP, rainStrength, active.venue.fixtures);

    if (wallScrape.step(car, STEP, FX.impactSoundFrom)) {
      const contact = bodyContact(car, car.wallNx, car.wallNz);
      burst(sparks, contact.x, FX.impactContactHeight, contact.z, SCRAPE.count, SCRAPE.scatter, SCRAPE.colour);
    }
    if (car.impact > FX.impactSoundFrom) crash();
    if (car.gear > gearBefore) {
      playVaried('gear', GEAR_SHIFTS, SFX_PACE.gearShiftCooldown, 0.36);
      playerExhaust.shift();
    }
    if (car.boosting && !wasBoosting) {
      playVaried('boost-start', BOOST_STARTS, SFX_PACE.boostStartCooldown, 0.65);
      boostHeld = 0;
    }
    if (car.boosting) boostHeld += STEP;
    if (!car.boosting && wasBoosting && boostHeld >= SFX_PACE.boostEndMinHold) playVaried('boost-end', BOOST_ENDS, SFX_PACE.boostEndCooldown, 0.42);
    wasBoosting = car.boosting;
    if (input.throttle > 0.7) throttleHeld += STEP;
    if (lastThrottle > 0.7 && input.throttle < 0.2 && throttleHeld >= SFX_PACE.blowoffMinHold && car.rpm > 0.65 && car.speed > 20) {
      playVaried('blowoff', TURBO_BLOWOFFS, SFX_PACE.blowoffCooldown, 0.38);
      if (Math.random() < SFX_PACE.backfireChance) playVaried('backfire', BACKFIRES, SFX_PACE.backfireCooldown, 0.42);
    }
    if (input.throttle <= 0.7) throttleHeld = 0;
    lastThrottle = input.throttle;
    if (car.onRoad && !wasOnRoad && car.speed > 10) audio.play('splash', 0.5);
    wasOnRoad = car.onRoad;

    const grounded = drive.ride.grounded;
    const driftEvent = stepDriftScore(drift, { slip: car.slip, speed: car.speed, onRoad: car.onRoad, grounded, impact: car.impact }, STEP);
    if (driftEvent?.kind === 'start') playVaried('chirp', ['tyre-chirp'], SFX_PACE.chirpCooldown, 0.42);
    if (driftEvent?.kind === 'combo') audio.play('combo-up', 0.6, 0.9 + driftEvent.multiplier * 0.1);
    if (driftEvent?.kind === 'bank' && driftEvent.points > 0) {
      audio.play('score-bank', 0.7);
      hud.driftBanked();
      hud.toast(`${driftEvent.best ? 'Best drift  +' : '+'}${driftEvent.points.toLocaleString('en-US')}`, driftEvent.best ? 'best' : 'good');
    }
    if (driftEvent?.kind === 'fail' && driftEvent.lost > 0) {
      audio.play('drift-fail', 0.7);
      hud.driftFailed();
      hud.toast('Drift lost', 'bad');
    }

    const raceEvent = stepRace(race, car.distance, active.track.length, STEP);
    if (raceEvent?.kind === 'lap') {
      const repaired = car.damage > 0 || debris.count > 0;
      mend();
      audio.play(raceEvent.best ? 'best-lap' : 'lap-complete', 0.8);
      hud.toast(`${raceEvent.best ? 'Best lap' : 'Lap'}  ${formatLapTime(raceEvent.seconds)}${repaired ? '  ·  repaired' : ''}`, raceEvent.best ? 'best' : 'good');
    }
  }

  function rearWheelPoint(index: number, back: number, height: number): boolean {
    if (active.rearWheels.length === 0) return false;
    const wheel = active.rearWheels[index % active.rearWheels.length];
    if (!wheel) return false;
    active.carVisual.localToWorld(wheel.x, height, wheel.z - back, point);
    return true;
  }

  function emit(dt: number, input: CarInput, rain: number, wetness: number): void {
    const sliding = car.drifting && car.speed > 4 ? clamp((Math.abs(car.slip) - 0.1) * 2.2, 0, 1) : 0;
    const spinning = car.wheelSpin > 0.4 ? 0.6 : 0;
    const tyreDemand = tyreSmokeDemand(car, input.handbrake, wetness);
    const dirtRate = car.onRoad ? 0 : clamp(car.speed / 20, 0, 1) * VAPOUR.dustRate;
    const smokeRate = tyreDemand * VAPOUR.tyreRate + dirtRate;
    smokeDebt += smokeRate * dt;
    sprayDebt += (car.onRoad ? smoothstep(...VAPOUR.spraySpeed, car.speed) * VAPOUR.sprayRate * rain : 0) * dt;
    active.carVisual.wheels.forEach((wheel, i) => {
      active.carVisual.localToWorld(wheel.x, 0.05, wheel.z, point);
      if (mode === 'racing' && wheel.rear && car.onRoad) active.venue.road.wake.contact(point.x, point.z, car.speed);
      const marking = car.onRoad && car.speed > 3 && (sliding > 0.15 || (wheel.rear && (input.handbrake || spinning > 0)));
      if (marking && mode === 'racing') active.skids.mark(i, point.x, point.z, wheel.rear ? Math.max(sliding, 0.5) : sliding * 0.8);
      else active.skids.lift(i);
    });
    while (smokeDebt >= 1) {
      smokeDebt -= 1;
      if (!rearWheelPoint(nextSmokeWheel++, ...VAPOUR.tyreContact)) break;
      const rubber = car.onRoad;
      const trailing = Math.min(dt, smokeDebt / Math.max(1, smokeRate));
      smoke.spawn({
        x: point.x - car.vx * trailing, y: point.y, z: point.z - car.vz * trailing,
        vx: car.vx * VAPOUR.tyreCarry + between(Math.random, -VAPOUR.tyreJitter, VAPOUR.tyreJitter),
        vy: between(Math.random, ...VAPOUR.tyreRise),
        vz: car.vz * VAPOUR.tyreCarry + between(Math.random, -VAPOUR.tyreJitter, VAPOUR.tyreJitter),
        life: between(Math.random, ...VAPOUR.tyreLife) * (rubber ? 1 : VAPOUR.dustLifeShare),
        startSize: between(Math.random, ...VAPOUR.tyreStartSize),
        endSize: between(Math.random, ...VAPOUR.tyreEndSize) * (rubber ? 1 : VAPOUR.dustSizeShare),
        colour: rubber ? VAPOUR.smokeColour : VAPOUR.dustColour,
        alpha: rubber ? VAPOUR.smokeAlpha * lerp(1, VAPOUR.wetOpacityShare, wetness) : VAPOUR.dustAlpha,
        tile: rubber ? VAPOUR_TILE.rubber : VAPOUR_TILE.dust,
      });
    }
    while (sprayDebt >= 1) {
      sprayDebt -= 1;
      if (!rearWheelPoint(nextSprayWheel++, ...VAPOUR.sprayContact)) break;
      smoke.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: car.vx * VAPOUR.sprayCarry + between(Math.random, -VAPOUR.sprayJitter, VAPOUR.sprayJitter),
        vy: between(Math.random, ...VAPOUR.sprayRise),
        vz: car.vz * VAPOUR.sprayCarry + between(Math.random, -VAPOUR.sprayJitter, VAPOUR.sprayJitter),
        life: between(Math.random, ...VAPOUR.sprayLife), startSize: VAPOUR.sprayStartSize, endSize: VAPOUR.sprayEndSize,
        colour: VAPOUR.sprayColour, alpha: VAPOUR.sprayAlpha, tile: VAPOUR_TILE.spray,
      });
    }
    wreckDebt += (car.damage > FX.wreckSmokeFromDamage ? car.damage * FX.wreckSmokePerSecond : 0) * dt;
    while (wreckDebt >= 1) {
      wreckDebt -= 1;
      active.carVisual.localToWorld(CAR_LOOK.hood[0] + (Math.random() - 0.5) * 0.8, CAR_LOOK.hood[1], CAR_LOOK.hood[2], point);
      smoke.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: car.vx * 0.4 + (Math.random() - 0.5), vy: 1.4 + Math.random() * 1.4, vz: car.vz * 0.4 + (Math.random() - 0.5),
        life: 1 + Math.random() * 0.8, startSize: 0.7, endSize: 3.2, colour: FX.wreckColour, alpha: FX.wreckAlpha, tile: VAPOUR_TILE.dust,
      });
    }
    playerExhaust.emit(car, active.carVisual, input.throttle, rain, dt);
    flameDebt += (car.boosting ? FX.flamesPerSecond : 0) * dt;
    while (flameDebt >= 1) {
      flameDebt -= 1;
      const exhaust = active.carVisual.exhausts[Math.floor(Math.random() * active.carVisual.exhausts.length)];
      if (!exhaust) break;
      active.carVisual.localToWorld(exhaust.x, exhaust.y, exhaust.z, point);
      const back = 6 + Math.random() * 5;
      sparks.spawn({
        x: point.x, y: point.y, z: point.z,
        vx: car.vx - Math.sin(car.yaw) * back, vy: (Math.random() - 0.3) * 0.8, vz: car.vz - Math.cos(car.yaw) * back,
        life: FX.flameLife[0] + Math.random() * FX.flameLife[1], startSize: FX.flameStartSize, endSize: FX.flameEndSize, colour: Math.random() < 0.5 ? FX.flameBlue : FX.flameAmber, alpha: 1,
      });
    }
  }

  function cycleQuality(): void {
    const next = nextQualityChoice(hud.quality, QUALITY_TIERS.length);
    hud.setQuality(next);
    hud.toast(`Graphics  ${qualityLabel(next, QUALITY_TIERS.map((tier) => tier.name))}`, 'good');
  }

  let lastFrame = performance.now();
  const firstFrame = lastFrame;
  let framesDrawn = 0;
  let resting = false;

  const restAtMenu = (): void => {
    resting = true;
    let since: number | null = null;
    const settle = (now: number): void => {
      if (!resting) return;
      since ??= now;
      if (now - since < STILL.seconds * 1000) requestAnimationFrame(settle);
      else document.body.dataset['still'] = 'done';
    };
    requestAnimationFrame(settle);
  };
  const wake = (): void => {
    if (!resting) return;
    resting = false;
    delete document.body.dataset['still'];
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  };
  if (drawsOnce) for (const type of ['click', 'keydown', 'resize'] as const) window.addEventListener(type, wake);

  function frame(now: number): void {
    const frameMs = now - lastFrame;
    lastFrame = now;
    const dt = Math.min(frameMs / 1000, 0.1);
    seconds += dt;
    const parked = capture === 'wreck' && seconds > CAPTURE.wreckParkSeconds;
    if (parked) camera.setMode('orbit', car);
    let input: CarInput;
    if (capture === 'drift') input = driftLapInput(car.distance, car.speed, active.track.length);
    else if (parked) input = { ...IDLE_INPUT, brake: car.forwardSpeed > 0.5 ? 1 : 0 };
    else if (capture === 'cruise') {
      const tangent = sampleAt(active.track, car.trackIndex);
      input = cruiseInput(car.lateral, wrapAngle(car.yaw - Math.atan2(tangent.tx, tangent.tz)));
    } else input = capture ? captureInput(seconds) : controls.read();
    if (controls.consume('Enter')) advance();
    const escape = controls.consume('Escape'), menu = controls.consume('KeyP');
    if ((escape || menu) && (mode === 'racing' || mode === 'countdown')) {
      audio.play('ui-click', MIX.uiClick);
      enterLobby();
    }
    if (controls.consume('KeyM') && !soundLocked(window.location.search)) hud.toast(hud.toggleMute().muted ? 'Muted' : 'Sound on', 'good');
    if (controls.consume('KeyH')) audio.play('horn', 0.7);
    if (controls.consume('KeyG')) cycleQuality();
    if (controls.consume('KeyV') && mode === 'racing') { const next = camera.cycleView(); stage.resetShutter(); hud.toast(`Camera  ${chaseViewLabel(next)}`, 'good'); }
    const tuneKey = controls.consume('KeyQ'), skipKey = controls.consume('KeyE');
    if (mode === 'racing' || mode === 'countdown') { if (tuneKey) tuneRadio(); if (skipKey) skipRadio(); }
    if (controls.consume('KeyT')) {
      rainTarget = rainTarget === 1 ? 0 : 1;
      hud.toast(rainTarget === 1 ? 'Rain' : 'Clearing up', 'good');
    }
    if (controls.consume('KeyR') && mode === 'racing') {
      resetToTrack(car, active.track);
      drive.reset(car);
      active.carVisual.resetRide?.();
      camera.snapAfterRespawn(car);
      stage.resetShutter();
      wrongWaySeconds = 0;
      previous = { x: car.x, z: car.z, yaw: car.yaw };
    }

    if (mode === 'countdown') {
      countdown -= dt;
      const shown = Math.ceil(countdown);
      if (shown < countdownShown) {
        countdownShown = shown;
        if (shown > 0) {
          hud.countdown(String(shown));
          audio.play('countdown-beep', MIX.countdownBeep);
        } else {
          hud.countdown('GO');
          audio.play('countdown-go', MIX.countdownGo);
          mode = 'racing';
          hud.setMode('racing');
        }
      }
    }

    let driving = mode === 'racing' ? input : IDLE_INPUT;
    if (mode === 'racing') {
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
        if (capture === 'drift') driving = driftLapInput(car.distance, car.speed, active.track.length);
        simulate(driving);
        accumulator -= STEP;
        steps++;
      }
      if (steps === MAX_STEPS_PER_FRAME) accumulator = 0;
    }
    const alpha = mode === 'racing' ? accumulator / STEP : 1;
    const x = lerp(previous.x, car.x, alpha), z = lerp(previous.z, car.z, alpha);
    const yaw = previous.yaw + wrapAngle(car.yaw - previous.yaw) * alpha;

    active.carVisual.place(x, z, yaw);
    const beside = sampleAt(active.track, car.trackIndex);
    const towardWall = Math.sin(yaw) * beside.nx + Math.cos(yaw) * beside.nz;
    const wallAhead = Math.abs(towardWall) < 0.05 ? Number.POSITIVE_INFINITY : Math.max(0, (active.track.wallOffset - Math.sign(towardWall) * car.lateral) / Math.abs(towardWall));
    active.carVisual.update(car, driving, wallAhead, dt, drive.sampleRide(car.trackIndex, x, z, yaw));
    active.carVisual.damage.update(dt);
    active.carVisual.root.updateMatrixWorld(true);
    rainStrength = damp(rainStrength, rainTarget, 0.6, dt);
    const weather = stepStorm(storm, rainStrength, dt);
    const liveRain = clamp(rainStrength * weather.rainScale * active.venue.rainAmount, 0, 1.15);
    active.venue.road.updateRain(liveRain, dt);
    if (weather.thunder) audio.play(Math.random() < 0.5 ? 'thunder-1' : 'thunder-2', 0.38 + Math.random() * 0.3);

    active.sky.follow(x, z);
    const drawn = stage.drawnSize();
    const shelter = active.venue.update({
      x, z, yaw, trackIndex: car.trackIndex, viewportWidth: drawn.width, viewportHeight: drawn.height,
      treeDetailMetres: treeDetailMetres(tierAt(governor.level)),
    });
    const exposedRain = clamp(liveRain, 0, 1) * (1 - shelter);
    const roadMoisture = clamp(liveRain, 0, 1);
    emit(dt, driving, exposedRain, roadMoisture);
    sparks.update(dt);
    debris.update(dt);
    active.carVisual.setEnvironmentLight?.(stage.scene.environmentIntensity);
    stage.setCoastalSun(active.sky.coastalSun);
    stage.setDaylight(active.sky.daylight ?? 0);
    stage.setExposure(active.sky.exposure + weather.flash * STORM.exposureBoost * (1 - shelter), active.sky.bloomFollowsExposure ?? false);
    stage.setLensDrops(exposedRain);
    const looking = controls.look();
    if (mode === 'racing') camera.turn(looking.pixelsX, looking.pixelsY);
    camera.lookBack(mode === 'racing' && (looking.back || looking.backKey));
    camera.update(stage.camera, car, x, z, yaw, dt, active.carVisual.root.position.y);
    stage.camera.updateMatrixWorld();
    stage.setExhaustHeat(active.carVisual.root.matrixWorld, active.carVisual.exhausts, drawn.height, car.speed, car.boosting ? 1 : driving.throttle, exposedRain, dt);
    active.sky.update(stage.camera, seconds);
    active.carVisual.setReflectionProbe?.(active.vehicleProbe.update(x, z, seconds, stage.reflection.strength));
    active.rain.update(stage.camera, seconds, liveRain * (1 - shelter));
    const rush = smoothstep(38, CAR.boostTopSpeed, car.speed);
    const lensSpeed = mode === 'racing' && !parked ? car.forwardSpeed : 0;
    stage.setLens(rush, car.boosting, lensSpeed, active.carVisual.root.matrixWorld, dt);

    const headingAlong = Math.sin(car.yaw) * beside.tx + Math.cos(car.yaw) * beside.tz;
    wrongWaySeconds = mode === 'racing' && car.forwardSpeed > 4 && headingAlong < -0.45 ? wrongWaySeconds + dt : 0;

    smoke.update(dt);
    hud.update({
      speedKmh: car.speed * METRES_PER_SECOND_TO_KMH,
      gear: car.gear,
      reversing: car.forwardSpeed < -0.5,
      rpm: car.rpm,
      boost: car.boost,
      boosting: car.boosting,
      boostCooldown: car.boostCooldown,
      damage: car.damage,
      lap: race.lap,
      lapSeconds: race.lapSeconds,
      lastLap: race.lastLap,
      bestLap: race.bestLap,
      driftPoints: drift.current,
      driftMultiplier: drift.multiplier,
      driftActive: drift.active,
      total: drift.total,
      bestDrift: drift.best,
      wrongWay: wrongWaySeconds > WRONG_WAY_DELAY_SECONDS,
    }, dt);

    audio.frame({
      racing: mode === 'racing',
      rpm: car.rpm,
      throttle: driving.throttle,
      speed: car.speed,
      slip: car.slip,
      drifting: car.drifting,
      handbrake: driving.handbrake,
      onRoad: car.onRoad,
      wallContact: car.wallContact && car.speed > 3,
      boosting: car.boosting,
      rain: liveRain * (1 - shelter),
      shelter,
    });

    if (observeFrame(governor, frameMs)) applyQuality();
    perfDue -= dt;
    if (perfDue <= 0) {
      perfDue = PERF_READOUT_SECONDS;
      hud.perf(governor.fps, `${governor.auto ? 'Auto ' : ''}${tierAt(governor.level).name}`, drawn.width, drawn.height);
    }
    stage.render(dt);
    revealScene();
    framesDrawn += 1;
    if (drawsOnce && camera.settled && (mode === 'boot' || mode === 'lobby')) {
      restAtMenu();
      return;
    }
    if (still && capture && stillDone(framesDrawn, (now - firstFrame) / 1000)) {
      document.body.dataset['still'] = 'done';
      return;
    }
    requestAnimationFrame(frame);
  }

  await stage.compile(stage.scene).catch((error: unknown) => console.error(error));
  if (!drawsOnce && !onProcessor) stage.primeNextFrame();
  requestAnimationFrame(frame);
}

void boot();
