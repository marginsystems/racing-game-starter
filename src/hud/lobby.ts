import { titleOf } from '../../first-screen.mjs';
import { GAME, PLAY, type Play } from '../game.ts';
import type { CourseShape } from './course-map.ts';
import { drawControls, lobbyHints } from './controls-list.ts';
import { make, makeButton } from './dom.ts';
import { createPaintPicker, type PaintOption, type PaintPicker } from './paint-picker.ts';
import { createSwapText } from './swap-text.ts';
import { createTrackPicker, type TrackOption, type TrackPicker } from './track-picker.ts';

export interface LobbyOptions {
  readonly tracks: readonly TrackOption[];
  readonly current: string;
  readonly paints: readonly PaintOption[];
  readonly paint: string;
  readonly courseOf: (id: string) => CourseShape | null;
  readonly play?: Play;
}

export interface Lobby {
  readonly element: HTMLElement;
  readonly title: HTMLElement;
  readonly picker: TrackPicker;
  readonly paints: PaintPicker;
  setBusy(busy: boolean): void;
  setReady(ready: boolean): void;
  focusSettings(): void;
  onStart(handler: () => void): void;
  onHover(handler: () => void): void;
  onSettings(handler: () => void): void;
}

function gameTitle(): HTMLElement {
  const { text, long, word } = titleOf(GAME.name), title = make('h1', 'title', text);
  if (long) title.dataset['long'] = 'on';
  title.style.setProperty('--word', String(word));
  return title;
}

export function createLobby({ tracks, current, paints: colours, paint, courseOf, play = PLAY }: LobbyOptions): Lobby {
  const element = make('section', 'menu lobby'), title = gameTitle();
  const picker = createTrackPicker(tracks, current, courseOf), paints = createPaintPicker(colours, paint);
  picker.element.hidden = tracks.length < 2;
  const startHandlers: (() => void)[] = [], settingsHandlers: (() => void)[] = [];
  const startWord = play.scored ? 'Race' : 'Drive', startLabel = createSwapText('start-label', startWord);
  const start = makeButton({ className: 'primary start', label: startWord, text: startLabel.element }, () => { for (const handler of startHandlers) handler(); });
  start.disabled = true;
  const settings = makeButton({ className: 'secondary', label: 'Settings', icon: 'settings', text: 'Settings' }, () => { for (const handler of settingsHandlers) handler(); });
  const actions = make('div', 'menu-actions');
  actions.append(start, settings);
  element.append(title, make('p', 'tagline', GAME.tagline), picker.element, paints.element, actions, drawControls('keys', lobbyHints(play)));
  return {
    element, title, picker, paints,
    setBusy(busy) { paints.element.inert = picker.element.inert = busy; },
    setReady(ready) {
      start.disabled = !ready;
      startLabel.set(ready ? startWord : 'Loading');
      start.setAttribute('aria-label', ready ? startWord : 'Loading');
    },
    focusSettings() { settings.focus(); },
    onStart(handler) { startHandlers.push(handler); },
    onHover(handler) { start.addEventListener('pointerenter', handler); },
    onSettings(handler) { settingsHandlers.push(handler); },
  };
}
