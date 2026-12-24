import { make } from './dom.ts';

export interface ControlLine {
  readonly keys: readonly string[];
  readonly action: string;
}

const line = (action: string, ...keys: readonly string[]): ControlLine => ({ keys, action });

export const RACE_HINTS: readonly ControlLine[] = [line('Drive', 'WASD'), line('Drift', 'Space'), line('Nitro', 'Shift')];

export const LOBBY_HINTS: readonly ControlLine[] = [...RACE_HINTS, line('Mute', 'M'), line('Camera', 'V'), line('Pause', 'Esc')];

const DRIVING: readonly ControlLine[] = [
  line('Throttle', 'W', '↑'), line('Brake, reverse', 'S', '↓'), line('Steer', 'A', 'D', '←', '→'), line('Handbrake', 'Space'), line('Nitro', 'Shift'),
  line('Reset and repair', 'R'), line('Horn', 'H'), line('Pause', 'Esc', 'P'),
];
const VIEWING: readonly ControlLine[] = [line('Camera', 'V'), line('Look around', 'Mouse'), line('Look back', 'C', 'Right click'), line('Rain on or off', 'T'), line('Graphics', 'G'), line('Radio on or off', 'Q'), line('Next song', 'E'), line('Mute', 'M')];

export const CONTROL_LINES: readonly ControlLine[] = [...DRIVING, ...VIEWING];

export function drawControls(className: string, lines: readonly ControlLine[]): HTMLUListElement {
  const list = make('ul', className);
  list.append(...lines.map(({ keys, action }) => {
    const item = make('li', ''), chips = make('span', 'key-chips');
    chips.append(...keys.map((key) => make('kbd', 'key-chip', key)));
    item.append(chips, make('span', '', action));
    return item;
  }));
  return list;
}
