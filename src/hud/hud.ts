import type { TrackLayout } from '../../sim/track.ts';
import { PLAY } from '../game.ts';
import type { ChaseView } from '../camera/chase-camera.ts';
import { settledArea, type ScreenArea } from '../camera/menu-view.ts';
import { springEasing, springSeconds, UI_SPRINGS } from '../ui-spring.ts';
import { QUALITY_TIERS } from '../render/quality.ts';
import type { VenueId } from '../world/venue.ts';
import type { AudioSetting } from './audio-control.ts';
import { createCallouts, type DriftView, type ToastTone } from './callouts.ts';
import { courseShape, createCourseMap, type CourseShape } from './course-map.ts';
import { make } from './dom.ts';
import { createDriveKeys } from './drive-keys.ts';
import { createFrameRate } from './frame-rate.ts';
import { createLobby } from './lobby.ts';
import type { PaintOption } from './paint-picker.ts';
import { createPauseMenu, type PauseChoice } from './pause-menu.ts';
import type { QualityChoice } from './quality-control.ts';
import { clockText, createLapReadout, createScoreReadout, type LapView, type ScoreView } from './race-readout.ts';
import { createRadioToast } from './radio-toast.ts';
import { createSettingsPanel } from './settings-panel.ts';
import { createSpeedCluster, needsRepair, type ClusterView } from './speed-cluster.ts';
import type { TrackOption } from './track-picker.ts';

export type { ToastTone } from './callouts.ts';
export type { PauseChoice } from './pause-menu.ts';
export type GameMode = 'boot' | 'lobby' | 'countdown' | 'racing' | 'paused' | 'leaving';

export interface CourseOption extends TrackOption {
  readonly layout?: TrackLayout;
}

export interface HudSetup {
  readonly course: VenueId;
  readonly courses: readonly CourseOption[];
  readonly paints: readonly PaintOption[];
  readonly paint: string;
}

export interface HudView extends ClusterView, LapView, ScoreView, DriftView {
  readonly courseShare?: number;
}

export interface Hud {
  readonly title: HTMLElement;
  setMode(mode: GameMode): void;
  menuArea(): ScreenArea;
  setReady(): void;
  setLoading(loading: boolean): void;
  setCourse(id: VenueId): void;
  onStart(handler: () => void): void;
  onHover(handler: () => void): void;
  onPaint(handler: (id: string) => void): void;
  onTrack(handler: (id: string) => void): void;
  onPause(handler: (choice: Exclude<PauseChoice, 'settings'>) => void): void;
  readonly settingsOpen: boolean;
  closeSettings(): boolean;
  onRadioStation(handler: () => void): void;
  onRadioNext(handler: () => void): void;
  setRadio(station: string, track: string, hasNext: boolean, announce?: boolean): void;
  setCamera(view: ChaseView): void;
  onCamera(handler: (view: ChaseView) => void): void;
  setWeather(wet: boolean | null): void;
  onWeather(handler: (wet: boolean) => void): void;
  update(view: HudView, dt: number): void;
  countdown(text: string): void;
  toast(text: string, tone: ToastTone): void;
  driftBanked(): void;
  driftFailed(): void;
  readonly audio: AudioSetting;
  onAudio(handler: (setting: AudioSetting) => void): void;
  toggleMute(): AudioSetting;
  readonly quality: QualityChoice;
  onQuality(handler: (choice: QualityChoice) => void): void;
  setQuality(choice: QualityChoice): void;
  forceQuality(choice: QualityChoice): void;
  perf(fps: number, quality: string, width: number, height: number): void;
}

const HUD = {
  textSeconds: 1 / 30,
  swipeMs: 420,
  swipe: [{ opacity: 0, transform: 'translateX(-10%)' }, { opacity: 0.52, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(10%)' }],
  banked: [{ transform: 'scale(1.3)', color: 'var(--accent)' }, { transform: 'scale(1)' }],
  failed: [{ transform: 'translateX(-10px)' }, { transform: 'translateX(0)' }],
} as const;

export function pauseDetail(course: string, view: LapView | null): string {
  return view ? `${course}  ·  Lap ${Math.max(1, view.lap)}  ·  ${clockText(view.lapSeconds)}` : course;
}

function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function corner(name: string, ...children: HTMLElement[]): HTMLElement {
  const element = make('div', `corner ${name}`);
  element.append(...children);
  return element;
}

export function createHud(root: HTMLElement, { course: first, courses: options, paints, paint }: HudSetup): Hud {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  root.className = 'hud';
  Object.assign(root.dataset, { mode: 'boot', loading: 'on', course: first });
  const courses = new Map<string, CourseShape>();
  for (const { id, layout } of options) if (layout) courses.set(id, courseShape(layout));
  const courseOf = (id: string): CourseShape | null => courses.get(id) ?? null;
  const nameOf = (id: string): string => options.find((option) => option.id === id)?.name ?? '';

  const lobby = createLobby({ tracks: options, current: first, paints, paint, courseOf });
  const pause = createPauseMenu();
  const settings = createSettingsPanel({ storage: localStorageOrNull(), tiers: QUALITY_TIERS.map((tier) => tier.name) });
  const cluster = createSpeedCluster(touch), map = createCourseMap(), lap = createLapReadout(), score = createScoreReadout();
  const callouts = createCallouts(touch), radio = createRadioToast(), frameRate = createFrameRate(settings.frameRate);
  const swipe = make('div', 'venue-swipe'), driveKeys = touch ? null : createDriveKeys();
  map.setCourse(courseOf(first));
  settings.onFrameRate((on) => frameRate.show(on));
  root.append(
    make('div', 'shade'), make('div', 'corner-shade'), swipe,
    corner('top-left', ...(PLAY.scored ? [lap.element] : []), frameRate.element), corner('top-right', ...(PLAY.scored ? [score.element] : [])), corner('bottom-left', radio.element, map.element), corner('bottom-right', cluster.damage, cluster.element),
    callouts.element, ...(driveKeys ? [driveKeys.element] : []), callouts.countdownElement, lobby.element, pause.element, settings.element, make('div', 'curtain'),
  );

  let mode: GameMode = 'boot', course: string = first;
  let readyShown = false, settingsOpen = false, byKeyboard = false, backToButton = false, textDue = 0;
  let last: HudView | null = null;

  const inMenu = (): boolean => mode === 'boot' || mode === 'lobby';
  const arrange = (): void => {
    lobby.element.inert = !inMenu() || settingsOpen;
    pause.element.inert = mode !== 'paused' || settingsOpen;
    settings.element.inert = !settingsOpen;
    if (settingsOpen) root.dataset['panel'] = 'settings';
    else delete root.dataset['panel'];
  };
  const openSettings = (open: boolean): void => {
    settingsOpen = open;
    arrange();
    if (open) {
      backToButton = byKeyboard;
      settings.focus();
    } else if (mode === 'paused') pause.focus(backToButton ? 'settings' : 'resume');
    else if (inMenu() && backToButton) lobby.focusSettings();
  };
  lobby.onSettings(() => openSettings(true));
  pause.onPick((choice) => { if (choice === 'settings') openSettings(true); });
  settings.onClose(() => openSettings(false));
  window.addEventListener('keydown', () => { byKeyboard = true; }, true);
  window.addEventListener('pointerdown', () => { byKeyboard = false; }, true);
  arrange();

  const pulse = (element: HTMLElement, frames: readonly Keyframe[]): void => {
    element.animate([...frames], { duration: springSeconds(UI_SPRINGS.bouncy) * 1000, easing: springEasing(UI_SPRINGS.bouncy) });
  };

  return {
    title: lobby.title,
    menuArea() {
      return settledArea(lobby.element, window.innerWidth, window.innerHeight);
    },
    setMode(next) {
      const before = mode;
      mode = next;
      settingsOpen = settingsOpen && (inMenu() || mode === 'paused');
      root.dataset['mode'] = next;
      arrange();
      if (next === 'paused') {
        callouts.clear();
        pause.describe(pauseDetail(nameOf(course), PLAY.scored ? last : null));
        pause.focus('resume');
      }
      if (before !== 'paused' && (next === 'countdown' || (next === 'racing' && before !== 'countdown'))) radio.show();
    },
    setReady() {
      readyShown = true;
      delete root.dataset['loading'];
      lobby.setReady(true);
    },
    setLoading(loading) {
      if (loading) root.dataset['loading'] = 'world';
      else delete root.dataset['loading'];
      lobby.setBusy(loading);
      lobby.setReady(!loading);
    },
    setCourse(id) {
      course = id;
      root.dataset['course'] = course;
      lobby.picker.setCurrent(course);
      map.setCourse(courseOf(course));
      if (readyShown) swipe.animate([...HUD.swipe], { duration: HUD.swipeMs, easing: springEasing(UI_SPRINGS.smooth) });
    },
    onStart: lobby.onStart,
    onHover: lobby.onHover,
    onPaint: lobby.paints.onPick,
    onTrack: lobby.picker.onChange,
    onPause(handler) { pause.onPick((choice) => { if (choice !== 'settings') handler(choice); }); },
    get settingsOpen() { return settingsOpen; },
    closeSettings() {
      if (!settingsOpen) return false;
      openSettings(false);
      return true;
    },
    onRadioStation: settings.onStation,
    onRadioNext: settings.onNextSong,
    setRadio(station, track, hasNext, announce = false) {
      settings.setSong(station, track, hasNext);
      radio.setSong(station, track);
      if (announce) radio.show();
    },
    setCamera: settings.showCamera,
    onCamera: settings.onCamera,
    setWeather: settings.showWeather,
    onWeather: settings.onWeather,
    update(view, dt) {
      last = view;
      cluster.sweep(view, dt);
      map.update(view.courseShare ?? 0, dt, view.lap > 0);
      score.roll(view, dt);
      driveKeys?.step(view, dt);
      textDue -= dt;
      if (textDue > 0) return;
      textDue = HUD.textSeconds;
      cluster.write(view);
      root.classList.toggle('hurt', needsRepair(view.damage));
      lap.write(view);
      score.write(view);
      callouts.write(view, mode === 'racing');
    },
    countdown: callouts.countdown,
    toast: callouts.toast,
    driftBanked() { pulse(score.total, HUD.banked); },
    driftFailed() { pulse(score.element, HUD.failed); },
    get audio() { return settings.audio.setting; },
    onAudio: settings.audio.onChange,
    toggleMute: settings.audio.toggleMute,
    get quality() { return settings.quality.choice; },
    onQuality: settings.quality.onChange,
    setQuality: settings.quality.set,
    forceQuality: settings.quality.force,
    perf: frameRate.write,
  };
}
