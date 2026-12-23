import { make, moveIndex } from './dom.ts';
import { createSwapText } from './swap-text.ts';

export interface PaintOption {
  readonly id: string;
  readonly name: string;
  readonly swatch: string;
}

export interface PaintPicker {
  readonly element: HTMLElement;
  onPick(handler: (id: string) => void): void;
}

export function createPaintPicker(options: readonly PaintOption[], current: string): PaintPicker {
  const element = make('div', 'paints'), head = make('div', 'field-head'), name = createSwapText('field-value');
  const tray = make('div', 'paint-tray');
  head.append(make('span', 'field-label', 'Paint'), name.element);
  tray.setAttribute('role', 'radiogroup');
  tray.setAttribute('aria-label', 'Paint');
  element.append(head, tray);
  const handlers: ((id: string) => void)[] = [];

  const mark = (id: string): void => {
    const at = Math.max(0, options.findIndex((paint) => paint.id === id));
    name.set(options[at]?.name ?? '');
    buttons.forEach((button, i) => {
      button.setAttribute('aria-checked', String(i === at));
      button.tabIndex = i === at ? 0 : -1;
    });
  };
  const pick = (index: number): void => {
    const paint = options[index];
    if (!paint || buttons[index]?.getAttribute('aria-checked') === 'true') return;
    mark(paint.id);
    for (const handler of handlers) handler(paint.id);
  };
  const swatch = (paint: PaintOption, index: number): HTMLButtonElement => {
    const button = make('button', 'paint-swatch'), chip = make('i', 'paint-chip');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', paint.name);
    chip.style.setProperty('background', paint.swatch);
    button.append(chip);
    button.addEventListener('click', () => pick(index));
    button.addEventListener('pointerenter', () => name.set(paint.name));
    button.addEventListener('pointerleave', () => name.set(options[buttons.findIndex((other) => other.getAttribute('aria-checked') === 'true')]?.name ?? ''));
    button.addEventListener('keydown', (event) => {
      const next = moveIndex(event.key, index, options.length);
      if (next === null) return;
      event.preventDefault();
      event.stopPropagation();
      buttons[next]?.focus();
      pick(next);
    });
    return button;
  };

  const buttons = options.map(swatch);
  tray.append(...buttons);
  mark(current);

  return {
    element,
    onPick(handler) { handlers.push(handler); },
  };
}
