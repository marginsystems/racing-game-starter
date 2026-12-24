import { muteLabel, silenced, type AudioSetting } from './audio-control.ts';
import { make, makeButton } from './dom.ts';
import type { TouchTarget } from './touch-controls.ts';

export interface SoundSwitch {
  readonly audio: AudioSetting;
  onAudio(handler: (setting: AudioSetting) => void): void;
  toggleMute(): AudioSetting;
}

export function createQuickButtons(keys: Pick<TouchTarget, 'tap'>, sound: SoundSwitch, locked: boolean): HTMLElement {
  const element = make('div', 'quick');
  const pause = makeButton({ className: 'icon-button quick-pause', label: 'Pause', icon: 'pause' }, () => keys.tap('Escape'));
  const mute = makeButton({ className: 'icon-button mute quick-mute', label: 'Mute', icon: 'speaker' }, () => { sound.toggleMute(); });
  const show = (setting: AudioSetting): void => {
    mute.classList.toggle('muted', silenced(setting));
    mute.setAttribute('aria-label', muteLabel(setting, locked));
  };
  mute.disabled = locked;
  sound.onAudio(show);
  show(sound.audio);
  element.append(pause, mute);
  return element;
}
