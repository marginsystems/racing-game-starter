import { pictureColour } from '../first-screen.mjs';
import { soundLocked } from './audio/silent.ts';
import * as THREE from 'three';
import { createCar, IDLE_INPUT, moveAlongTrack, repairCar, resetToTrack, type CarInput } from '../sim/car.ts';
import { createJumpMeter } from '../sim/mirage/jump-meter.ts';
import { createDriftScore, dropDrift, stepDriftScore } from '../sim/drift-score.ts';
import { clamp, lerp, smoothstep, wrapAngle } from '../sim/math.ts';
import { createRace, stepRace } from '../sim/race.ts';
import { wheelSurface } from '../sim/track-surface.ts';
import { buildTrack, locate, sampleAt } from '../sim/track.ts';
import { createCircuitDrive, type CircuitDrive } from '../sim/coastline/race.ts';

import { createAudio, MIX } from './audio/audio.ts';
import { createRadio, currentStation, currentTrack, nextStation, nextTrack, RADIO_STORAGE_KEY, stationDisplay } from './audio/radio.ts';
import { createSfxVariator, SFX_PACE } from './audio/sfx-variation.ts';
import { BACKFIRES, BOOST_ENDS, BOOST_STARTS, GEAR_SHIFTS, RADIO_STATICS, TURBO_BLOWOFFS, type ShotSound } from './audio/sounds.ts';
import { CAPTURE, createDriftLap, captureInput, captureModeOf, captureEndMetres, captureStartKmh, captureStartMetres, captureView, cruiseInput, STILL, stillAsked, stillDone } from './capture-mode.ts';
import { CHASE, ChaseCamera, chaseViewLabel, type ChaseView } from './camera/chase-camera.ts';
import { Debris } from './fx/debris.ts';
import { debrisGround } from './fx/debris-ground.ts';
import { burst, Particles } from './fx/particles.ts';
import { createStorm, stepRain, stepStorm, STORM } from './fx/storm.ts';
import { createPlayerExhaust, tyreSmokeDemand, VAPOUR, VAPOUR_TILE } from './fx/vehicle-vapour.ts';
import { finishBoot, sceneRevealer } from './hud/boot-flow.ts';
import { createCover, PICTURE_STORAGE_KEY } from './hud/cover.ts';
import { createHud, type GameMode } from './hud/hud.ts';
import { createQuickButtons } from './hud/quick-buttons.ts';
import { clockText } from './hud/race-readout.ts';
import { nextQualityChoice, qualityLabel, type QualityChoice } from './hud/quality-control.ts';
import { createTouchControls } from './hud/touch-controls.ts';
import { createControls } from './input.ts';
import { leaveOutDarkLights, QUICK_LOOK } from './render/quick-look.ts';
import { drawsOnProcessor, rendererName } from './render/graphics-card.ts';
import { createQualityGovernor, observeFrame, QUALITY_TIERS, setManualLevel, START_LEVEL, tierAt } from './render/quality.ts';
import { UNREFLECTED_LAYER } from './render/reflection.ts';
import { createStage } from './render/stage.ts';
import { installSpringVariables, springSeconds, UI_SPRINGS } from './ui-spring.ts';
import { lengthText, UNITS } from './units.ts';
import { createRidePose } from './ride-pose.ts';
import { createRunPause, PAUSED_SOUND } from './run-pause.ts';
import { createVenueChange } from './venue-change.ts';
import { openRaceScenes, type RaceScene, type RaceScenes } from './race-scene.ts';
import { element, readStorage, writeStorage } from './page.ts';
import { bodyContact, SCRAPE, WallScrape } from './fx/wall-scrape.ts';
import { CAR_LOOK, CAR_PAINTS, PAINT_STORAGE_KEY, paintById, paintHex } from './world/car-model.ts';
import { frontWrecked } from './world/crash-body.ts';
import { watchLoads } from './world/load-bytes.ts';
import { radialGlowTexture, smokeTexture } from './world/textures.ts';
import { between } from './world/random.ts';
import { chooseVenue, VENUE_STORAGE_KEY, venueAddress, venueById, VENUES, type VenueId, type VenueInfo } from './world/venue.ts';
import { treeDetailMetres } from './render/quality/tree-detail-metres.ts';
import { applyQualityTier } from './apply-quality.ts';
import { GAME, PLAY } from './game.ts';

const STEP = 1 / 120;
const MAX_STEPS_PER_FRAME = 12;
const COUNTDOWN_SECONDS = 3;
const COUNTDOWN_LEAD_SECONDS = 0.35;
const SCENE_FADE_MS = springSeconds(UI_SPRINGS.smooth) * 1000;
const METRES_PER_SECOND_TO_KMH = 3.6;
const CAMERA_WALL_MARGIN = 1;
const PERF_READOUT_SECONDS = 0.5;
const WRONG_WAY_DELAY_SECONDS = 1.2;
const ROAD = { rainGripLoss: 0 } as const;
const FX = {
  flamesPerSecond: 65,
  sparkStreakSeconds: 0.02,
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
  rushSpeed: [38, 68],
  debrisPerImpactSpeed: 0.8,
  debrisSpeedShare: 0.5,
  impactContactHeight: 0.5,
  skidMaxHeight: 0.8,
} as const;

async function boot(): Promise<void> {
  installSpringVariables(document.documentElement.style);
  const first = chooseVenue(window.location.search, readStorage(VENUE_STORAGE_KEY));
  let selectedPaint = paintById(readStorage(PAINT_STORAGE_KEY)).id;
  const capture = captureModeOf(window.location.search);
  const hudRoot = element('#hud', HTMLDivElement);
  const hud = createHud(hudRoot, { course: first.id, courses: VENUES, paints: CAR_PAINTS, paint: selectedPaint });
  const stage = createStage(element('#game', HTMLCanvasElement));
  const controls = createControls(window);
  hudRoot.append(createTouchControls(controls), createQuickButtons(controls, hud, soundLocked(window.location.search)));
  const audio = createAudio();
  const smoke = new Particles({ capacity: 900, map: smokeTexture(), atlasColumns: VAPOUR.tileColumns, additive: false, gravity: -0.9, drag: 1.2 });
  const playerExhaust = createPlayerExhaust((puff) => smoke.spawn(puff));
  const sparks = new Particles({ capacity: 500, map: radialGlowTexture(), additive: true, gravity: 9, drag: 0.6, streakSeconds: FX.sparkStreakSeconds });
  const flames = new Particles({ capacity: 160, map: radialGlowTexture(), additive: true, gravity: 9, drag: 0.6 });
  const debris = new Debris();
  smoke.object.layers.set(UNREFLECTED_LAYER);
  for (const { object } of [sparks, flames]) {
    object.layers.set(UNREFLECTED_LAYER);
    object.layers.enable(0);
  }
  stage.scene.add(debris.object, smoke.object, sparks.object, flames.object);

  const camera = new ChaseCamera();
  const still = stillAsked(window.location.search), loads = watchLoads();
  const onProcessor = drawsOnProcessor(rendererName(stage.renderer.getContext()));
  const drawsOnce = capture === null && (still || onProcessor);
  const governor = createQualityGovernor(onProcessor ? QUALITY_TIERS.length - 1 : START_LEVEL);
  const point = new THREE.Vector3();
  let mode: GameMode = 'boot';
  let drift = createDriftScore();
  const drives = new Map<VenueId, CircuitDrive>();

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cover = createCover({
    scene: element('#cover', HTMLDivElement), picture: element('#cover img', HTMLImageElement),
    words: element('.cover-words', HTMLDivElement), name: element('.cover-words .title', HTMLHeadingElement),
  }, () => calm.matches);
  const revealScene = sceneRevealer(document.body, (show) => void requestAnimationFrame(show), () => {
    hud.setReady();
    cover.lift(mode === 'boot' || mode === 'lobby' ? hud.title : null);
  });
  const keepPicture = (): void => { writeStorage(PICTURE_STORAGE_KEY, selectedPaint === paintById(null).id ? '' : pictureColour(paintHex(paintById(selectedPaint)))); };
  keepPicture();
  const frameMenu = (): void => { camera.menu = hud.menuArea(); };
  frameMenu();
  window.addEventListener('resize', frameMenu);
  void document.fonts.ready.then(frameMenu);

  let scenes: RaceScenes;
  try {
    scenes = await openRaceScenes(first, { stage, smoke, sparks, flames, paint: selectedPaint });
  } catch (error) {
    console.error(error);
    cover.stop();
    hud.toast('Could not load the models. Reload to try again.', 'bad');
    return;
  }
  let active: RaceScene = scenes.active;

  const driveFor = async (info: VenueInfo): Promise<CircuitDrive> => {
    const kept = drives.get(info.id) ?? await createCircuitDrive(buildTrack(info.layout), GAME);
    drives.set(info.id, kept);
    return kept;
  };
  const settleCamera = (): void => {
    camera.floats = active.track.relief !== undefined;
    camera.startView(stage.camera.aspect < 1 ? 'far' : active.info.view);
    hud.setCamera(camera.currentView);
  };
  settleCamera();
  const seatCamera = (): void => { camera.cabin = scenes.cockpit ? active.carVisual.root : null; };
  const pickCamera = async (view: ChaseView): Promise<void> => {
    if (view === 'cockpit') await scenes.loadCockpit(() => selectedPaint);
    seatCamera();
    hud.setCamera(camera.chooseView(view));
    stage.resetShutter();
  };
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
  const compileProbe = (): void => { if (!onProcessor) void active.vehicleProbe.compile().catch((error: unknown) => console.error(error)); };
  const chooseQuality = (choice: QualityChoice): void => { setManualLevel(governor, choice === 'auto' ? null : choice); applyQuality(); };
  const forcedQuality = still || onProcessor ? QUALITY_TIERS.length - 1 : null;
  if (forcedQuality !== null) hud.forceQuality(forcedQuality);
  chooseQuality(forcedQuality ?? hud.quality);
  hud.onQuality(chooseQuality);
  compileProbe();

  audio.setVolume(hud.audio.volume, hud.audio.muted);
  hud.onAudio((setting) => audio.setVolume(setting.volume, setting.muted));
  const radio = createRadio(readStorage(RADIO_STORAGE_KEY));
  function syncRadio(announce = false): void {
    const station = currentStation(radio), trackNow = currentTrack(radio);
    hud.setRadio(stationDisplay(station), trackNow?.title ?? '', station.tracks.length > 1, announce);
    audio.setRadioTrack(trackNow, () => {
      nextTrack(radio);
      syncRadio(true);
    });
  }
  syncRadio();
  const tuneRadio = (): void => { nextStation(radio); writeStorage(RADIO_STORAGE_KEY, currentStation(radio).id); playVaried('radio-static', RADIO_STATICS, SFX_PACE.radioStaticCooldown, 0.45); syncRadio(true); };
  const skipRadio = (): void => { if (!nextTrack(radio)) return; playVaried('radio-static', RADIO_STATICS, SFX_PACE.radioStaticCooldown, 0.35); syncRadio(true); };
  hud.onRadioStation(tuneRadio);
  hud.onRadioNext(skipRadio);

  let drive = await driveFor(active.info);
  let car = createCar(active.track);
  let race = createRace();
  let previous = { x: car.x, z: car.z, yaw: car.yaw };
  const ridePose = createRidePose();
  const jumpMeter = createJumpMeter();
  const groundHeight = (): number => (active.track.relief ? ridePose.height : 0);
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
  let drawnAt = { x: car.x, z: car.z, yaw: car.yaw };

  function mend(): boolean {
    const broken = car.damage > 0 || debris.count > 0;
    repairCar(car);
    drive.reset(car);
    active.carVisual.damage.repair();
    active.carVisual.resetRide();
    debris.clear();
    return broken;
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

  function startRun(): void {
    camera.setMode('chase', car);
    stage.resetShutter();
    void scenes.loadCockpit(() => selectedPaint);
    if (!PLAY.scored) { startDriving(); return; }
    mode = 'countdown';
    countdown = COUNTDOWN_SECONDS + COUNTDOWN_LEAD_SECONDS;
    countdownShown = COUNTDOWN_SECONDS + 1;
    hud.setMode('countdown');
  }

  function startDriving(): void {
    mode = 'racing';
    hud.setMode('racing');
  }

  const advance = (): void => {
    if (venueChange.busy) return;
    if (mode === 'boot' || mode === 'lobby') { audio.unlock(); audio.play('ui-click', MIX.uiClick); startRun(); }
  };

  hud.onStart(advance);
  const pause = createRunPause(hud, controls, {
    mode: () => mode,
    click: () => audio.play('ui-click', MIX.uiClick),
    fade: () => new Promise((resolve) => window.setTimeout(resolve, SCENE_FADE_MS)),
    leave(restart) {
      enterLobby();
      if (restart) startRun();
      camera.snapAfterRespawn(car);
    },
  });
  hud.onCamera((view) => void pickCamera(view).then(pause.settleCamera));
  const setRain = (wet: boolean): void => { rainTarget = wet ? 1 : 0; hud.setWeather(wet); };
  setRain(GAME.rain);
  hud.onWeather(setRain);
  hud.onPaint((id) => {
    selectedPaint = id;
    active.carVisual.setPaint(id);
    scenes.cockpit?.setPaint(id);
    writeStorage(PAINT_STORAGE_KEY, id);
    keepPicture();
    audio.play('ui-hover', MIX.uiHover);
  });
  hud.onHover(() => audio.play('ui-hover', MIX.uiHover));
  const venueChange = createVenueChange({
    current: () => active.info.id,
    async begin(id) {
      hud.setLoading(true);
      cover.show({ paint: paintHex(paintById(selectedPaint)), track: id, sky: GAME.sky, rain: rainTarget === 1 });
      delete document.body.dataset['scene'];
      await new Promise((resolve) => window.setTimeout(resolve, SCENE_FADE_MS));
    },
    async load(id) {
      const info = venueById(id) ?? active.info;
      const next = await driveFor(info);
      await scenes.open(info);
      active = scenes.active;
      drive = next;
      hud.setCourse(info.id);
      writeStorage(VENUE_STORAGE_KEY, info.id);
      window.history.replaceState(null, '', venueAddress(window.location.pathname, info.id, window.location.search));
      settleCamera();
      applyQuality();
      compileProbe();
      resetRace();
    },
    async warm() {
      await stage.compile(active.venue.group);
      if (!onProcessor) stage.primeNextFrame();
    },
    end(landed) {
      hud.setLoading(false);
      document.body.dataset['scene'] = 'shown';
      if (!landed) hud.toast('Could not load the track. Try again.', 'bad');
    },
  });
  hud.onTrack((id) => {
    const match = venueById(id);
    if (!match || (mode !== 'boot' && mode !== 'lobby')) return;
    audio.play('ui-hover', MIX.uiHover);
    void venueChange.to(match.id);
  });
  resetRace();
  finishBoot(window, audio, enterLobby, capture !== null);
  if (capture) {
    startDriving();
    const startMetres = capture === 'drift' ? 0 : captureStartMetres(window.location.search);
    const startKmh = captureStartKmh(window.location.search);
    if (startMetres > 0 || startKmh > 0) { moveAlongTrack(car, active.track, startMetres); launchAt(startKmh); drive.reset(car); previous = { x: car.x, z: car.z, yaw: car.yaw }; }
    ridePose.reset(drive.ride);
    camera.setMode('chase', car);
    const view = captureView(window.location.search);
    if (view) await pickCamera(view);
    if (still) camera.arrive();
  }
  const endMetres = capture === 'cruise' ? captureEndMetres(window.location.search) : null, captureFrom = car.distance;
  const driftLap = capture === 'drift' ? createDriftLap(active.track) : null;
  let scripted: CarInput = IDLE_INPUT;

  function launchAt(kmh: number): void {
    const speed = kmh / METRES_PER_SECOND_TO_KMH;
    car.vx = Math.sin(car.yaw) * speed;
    car.vz = Math.cos(car.yaw) * speed;
    car.speed = car.forwardSpeed = speed;
  }

  function backOnTrack(): void {
    active.carVisual.resetRide();
    ridePose.reset(drive.ride);
    camera.snapAfterRespawn(car);
    stage.resetShutter();
    wrongWaySeconds = 0;
    previous = { x: car.x, z: car.z, yaw: car.yaw };
  }

  function loseDrift(repaired: boolean): void {
    audio.play('drift-fail', 0.7);
    hud.driftFailed();
    hud.toast(`Drift lost${repaired ? '  ·  repaired' : ''}`, 'bad');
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
    point.set(x, groundHeight() + FX.impactContactHeight, z);
    burst(sparks, point.x, point.y, point.z, Math.round(clamp(impact * 2, 6, 40)), 4 + impact * 0.4, [3.2, 1.6, 0.4]);
    if (impact < FX.debrisFromImpact) return;
    debris.spawn(point.x, point.y, point.z, -nx, -nz, impact * FX.debrisSpeedShare, Math.round(impact * FX.debrisPerImpactSpeed), active.carVisual.debrisPaint, debrisGround(active.track, car.trackIndex, active.venue.verge));
  }

  function simulate(input: CarInput): void {
    previous = { x: car.x, z: car.z, yaw: car.yaw };
    const gearBefore = car.gear;
    ridePose.settle(drive.ride);
    drive.step(car, input, active.track, STEP, rainStrength * ROAD.rainGripLoss, active.venue.fixtures);
    if (drive.ride.rescued) backOnTrack();
    const jumped = jumpMeter(drive.ride.flight !== null, drive.ride.rescued, car.distance);
    if (jumped !== null && PLAY.scored) hud.toast(`Jump  ${lengthText(UNITS.current, jumped)}`, 'best');

    if (wallScrape.step(car, STEP, FX.impactSoundFrom)) {
      const contact = bodyContact(car, car.wallNx, car.wallNz);
      burst(sparks, contact.x, groundHeight() + FX.impactContactHeight, contact.z, SCRAPE.count, SCRAPE.scatter, SCRAPE.colour);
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

    const driftEvent = stepDriftScore(drift, { slip: car.slip, speed: car.speed, onRoad: car.onRoad, grounded: drive.ride.grounded, impact: car.impact }, STEP);
    if (driftEvent?.kind === 'start') playVaried('chirp', ['tyre-chirp'], SFX_PACE.chirpCooldown, 0.42);
    const raceEvent = stepRace(race, car.distance, active.track.length, STEP);
    if (PLAY.scored) score(driftEvent, raceEvent);
  }

  function score(driftEvent: ReturnType<typeof stepDriftScore>, raceEvent: ReturnType<typeof stepRace>): void {
    if (driftEvent?.kind === 'combo') audio.play('combo-up', 0.6, 0.9 + driftEvent.multiplier * 0.1);
    if (driftEvent?.kind === 'bank' && driftEvent.points > 0) {
      audio.play('score-bank', 0.7);
      hud.driftBanked();
      hud.toast(`${driftEvent.best ? 'Best drift  +' : '+'}${driftEvent.points.toLocaleString('en-US')}`, driftEvent.best ? 'best' : 'good');
    }
    if (driftEvent?.kind === 'fail' && driftEvent.lost > 0) loseDrift(false);

    if (raceEvent?.kind === 'lap') {
      const repaired = mend();
      audio.play(raceEvent.best ? 'best-lap' : 'lap-complete', 0.8);
      hud.toast(`${raceEvent.best ? 'Best lap' : 'Lap'}  ${clockText(raceEvent.seconds)}${repaired ? '  ·  repaired' : ''}`, raceEvent.best ? 'best' : 'good');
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
      if (mode === 'racing' && active.venue.rainAmount > 0 && wheel.rear && car.onRoad) active.venue.road.wake.contact(point.x, point.z, car.speed);
      const { relief } = active.track, marking = car.onRoad && (!relief || (drive.ride.grounded && ridePose.height < relief.base(car.progress) + FX.skidMaxHeight)) && car.speed > 3 && (sliding > 0.15 || (wheel.rear && (input.handbrake || spinning > 0)));
      if (marking && mode === 'racing') active.skids.mark(i, point.x, point.z, wheel.rear ? Math.max(sliding, 0.5) : sliding * 0.8, relief ? wheelSurface(active.track, car.trackIndex, point.x, point.z) : 0);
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
      flames.spawn({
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

  function settingKeys(): void {
    if (controls.consume('KeyM') && !soundLocked(window.location.search)) hud.toast(hud.toggleMute().muted ? 'Muted' : 'Sound on', 'good');
    if (controls.consume('KeyG')) cycleQuality();
  }

  function aim(cameraDt: number, dt: number): void {
    seatCamera();
    if (cameraDt > 0) camera.update(stage.camera, car, drawnAt.x, drawnAt.z, drawnAt.yaw, cameraDt, active.carVisual.root.position.y, active.track.relief ? ridePose.grade : 0);
    scenes.cockpit?.update({ steer: car.steer, rpm: car.rpm, speedKmh: car.speed * METRES_PER_SECOND_TO_KMH, boost: PLAY.nitro ? car.boost : 0 }, dt);
    const seen = scenes.cockpit?.frame(stage.camera.position, active.carVisual.root, camera.boarding);
    const wreckInView = frontWrecked(car.structure) && active.carVisual.localToWorld(0, CHASE.hoodHeight, CHASE.hoodForward, point).distanceTo(stage.camera.position) < CHASE.hoodClearMetres;
    active.carVisual.showBody((seen?.body ?? true) && !wreckInView);
    stage.rearView.follow(scenes.cockpit?.root.visible ? active.carVisual.root : null);
    stage.camera.updateMatrixWorld();
    debris.draw(stage.camera.position);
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
    if (QUICK_LOOK && loads.busy) { requestAnimationFrame(frame); return; }
    const dt = Math.min(frameMs / 1000, 0.1);
    if (pause.held) {
      aim(pause.step(dt), dt);
      settingKeys();
      controls.discard();
      audio.frame(PAUSED_SOUND);
      stage.render(0);
      requestAnimationFrame(frame);
      return;
    }
    seconds += dt;
    const parked = capture === 'wreck' && seconds > CAPTURE.wreckParkSeconds;
    if (parked) camera.setMode('orbit', car);
    let input: CarInput;
    if (capture === 'drift') input = scripted;
    else if (parked) input = { ...IDLE_INPUT, brake: car.forwardSpeed > 0.5 ? 1 : 0 };
    else if (capture === 'cruise') {
      const tangent = sampleAt(active.track, car.trackIndex);
      input = cruiseInput(car.lateral, wrapAngle(car.yaw - Math.atan2(tangent.tx, tangent.tz)));
    } else input = capture ? captureInput(seconds) : controls.read();
    if (controls.consume('Enter') && !hud.settingsOpen) advance();
    const escape = controls.consume('Escape'), menu = controls.consume('KeyP');
    if ((escape || menu) && !hud.closeSettings()) pause.pause();
    settingKeys();
    if (controls.consume('KeyH')) audio.play('horn', 0.7);
    if (controls.consume('KeyV') && mode === 'racing') { const next = camera.cycleView(); hud.setCamera(next); stage.resetShutter(); hud.toast(`Camera  ${chaseViewLabel(next)}`, 'good'); }
    const tuneKey = controls.consume('KeyQ'), skipKey = controls.consume('KeyE');
    if (mode === 'racing' || mode === 'countdown') { if (tuneKey) tuneRadio(); if (skipKey) skipRadio(); }
    if (controls.consume('KeyT')) {
      setRain(rainTarget === 0);
      hud.toast(rainTarget === 1 ? 'Rain on' : 'Rain off', 'good');
    }
    if (controls.consume('KeyR') && mode === 'racing') {
      resetToTrack(car, active.track);
      const repaired = mend();
      backOnTrack();
      if (dropDrift(drift) > 0 && PLAY.scored) loseDrift(repaired);
      else if (repaired) hud.toast('Repaired', 'good');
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
          startDriving();
        }
      }
    }

    let driving = mode === 'racing' ? input : IDLE_INPUT;
    if (mode === 'racing') {
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
        if (endMetres !== null && car.distance - captureFrom >= endMetres) { accumulator = 0; break; }
        if (driftLap) driving = scripted = driftLap(car, STEP);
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
    if (active.track.relief) ridePose.pose(active.carVisual.root, active.track, car.trackIndex, drive.ride, car.speed, alpha, dt);
    const beside = sampleAt(active.track, car.trackIndex);
    const towardWall = Math.sin(yaw) * beside.nx + Math.cos(yaw) * beside.nz;
    const wallAhead = Math.abs(towardWall) < 0.05 ? Number.POSITIVE_INFINITY : Math.max(0, (active.track.wallOffset - Math.sign(towardWall) * car.lateral) / Math.abs(towardWall));
    active.carVisual.update(car, driving, wallAhead, dt, active.track.relief ? ridePose.sample(active.track, car.trackIndex, active.carVisual.root, active.carVisual.wheels, drive.ride) : drive.sampleRide(car.trackIndex, x, z, yaw));
    active.carVisual.damage.update(dt);
    active.carVisual.root.updateMatrixWorld(true);
    rainStrength = stepRain(rainStrength, rainTarget, dt);
    const weather = stepStorm(storm, rainStrength, dt);
    const liveRain = clamp(rainStrength * weather.rainScale * active.venue.rainAmount, 0, 1.15);
    active.venue.road.updateRain(liveRain, dt, rainStrength);
    if (weather.thunder) audio.play(Math.random() < 0.5 ? 'thunder-1' : 'thunder-2', 0.38 + Math.random() * 0.3);

    active.sky.follow(x, z, groundHeight());
    const drawn = stage.drawnSize();
    const shelter = active.venue.update({
      x, z, yaw, trackIndex: car.trackIndex, viewportWidth: drawn.width, viewportHeight: drawn.height,
      treeDetailMetres: treeDetailMetres(tierAt(governor.level)),
      rain: rainStrength, dt,
    });
    const exposedRain = clamp(liveRain, 0, 1) * (1 - shelter);
    const roadMoisture = clamp(liveRain, 0, 1);
    emit(dt, driving, exposedRain, roadMoisture);
    sparks.ground = groundHeight();
    sparks.update(dt);
    flames.update(dt);
    debris.update(dt, { x, z, yaw });
    active.carVisual.setEnvironmentLight(stage.scene.environmentIntensity);
    const daylight = active.sky.lampDay;
    active.carVisual.setDaylight(daylight);
    active.carVisual.setGlintCeiling(active.sky.glintCeiling ?? null);
    stage.setLook(active.sky.look);
    stage.setExposure(active.sky.exposure + weather.flash * STORM.exposureBoost * (1 - shelter));
    stage.setBloomCeiling(active.sky.bloomCeiling ?? null);
    stage.setLensDrops(exposedRain);
    const looking = controls.look();
    if (mode === 'racing') camera.turn(looking.pixelsX, looking.pixelsY);
    camera.lookBack(mode === 'racing' && (looking.back || looking.backKey));
    scenes.cockpit?.setNight(1 - daylight);
    drawnAt = { x, z, yaw };
    aim(dt, dt);
    stage.setExhaustHeat(active.carVisual.root.matrixWorld, active.carVisual.exhausts, drawn.height, car.speed, car.boosting ? 1 : driving.throttle, exposedRain, dt);
    active.sky.update(stage.camera, seconds);
    active.carVisual.setReflectionProbe(active.vehicleProbe.update(x, z, seconds, stage.reflection.strength));
    active.rain.update(stage.camera, seconds, liveRain * (1 - shelter));
    const rush = smoothstep(...FX.rushSpeed, car.speed);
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
      driftActive: PLAY.scored && drift.active,
      total: drift.total,
      bestDrift: drift.best,
      wrongWay: PLAY.scored && wrongWaySeconds > WRONG_WAY_DELAY_SECONDS,
      courseShare: beside.s / active.track.length,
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
    if (QUICK_LOOK) leaveOutDarkLights(stage.scene);
    stage.render(dt);
    revealScene();
    framesDrawn += 1;
    if (drawsOnce && camera.settled && !venueChange.busy && (mode === 'boot' || mode === 'lobby')) {
      restAtMenu();
      return;
    }
    if (still && capture && camera.settled && !loads.busy && (QUICK_LOOK || stillDone(framesDrawn, (now - firstFrame) / 1000))) {
      document.body.dataset['still'] = 'done';
      return;
    }
    requestAnimationFrame(frame);
  }

  if (!QUICK_LOOK) await stage.compile(stage.scene).catch((error: unknown) => console.error(error));
  if (!drawsOnce && !onProcessor) stage.primeNextFrame();
  requestAnimationFrame(frame);
}

void boot();
