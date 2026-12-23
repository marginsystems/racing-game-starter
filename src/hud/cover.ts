import { pictureFor, picturePlace, type PictureSettings } from '../../first-screen.mjs';
import { storageKey } from '../game.ts';
import { springEasing, springSeconds, springValue, UI_SPRINGS } from '../ui-spring.ts';

export const PICTURE_STORAGE_KEY = storageKey('picture');

export interface Cover {
  show(settings: PictureSettings): void;
  lift(title: HTMLElement | null): void;
  stop(): void;
}

export interface CoverParts {
  readonly scene: HTMLElement;
  readonly picture: HTMLImageElement;
  readonly words: HTMLElement;
  readonly name: HTMLElement;
}

type Place = Pick<HTMLElement, 'offsetLeft' | 'offsetTop'>;

const GLIDE = { duration: springSeconds(UI_SPRINGS.smooth) * 1000, easing: springEasing(UI_SPRINGS.smooth), fill: 'forwards' } as const;

export function glideBetween([fromBox, from]: readonly [Place, Place], [toBox, to]: readonly [Place, Place]): string {
  return `translate(${toBox.offsetLeft + to.offsetLeft - fromBox.offsetLeft - from.offsetLeft}px, ${toBox.offsetTop + to.offsetTop - fromBox.offsetTop - from.offsetTop}px)`;
}

const PASS = { step: 1 / 120, nearly: 0.9 } as const;

export function passedAfter(row: Pick<HTMLElement, 'offsetTop'>, start: number, end: number, height: number): number {
  const share = Math.min((start + height - row.offsetTop) / Math.max(1, start - end), PASS.nearly);
  let seconds = 0;
  while (springValue(UI_SPRINGS.smooth, seconds) < share) seconds += PASS.step;
  return seconds * 1000;
}

export function createCover({ scene, picture, words, name }: CoverParts, calm: () => boolean): Cover {
  return {
    show(settings) {
      const next = pictureFor(settings);
      if (scene.dataset['place'] === undefined || picture.getAttribute('src') === next) return;
      scene.dataset['place'] = picturePlace(settings);
      picture.className = 'waiting';
      picture.setAttribute('src', next);
      const reveal = (): void => { if (picture.getAttribute('src') === next) picture.className = ''; };
      picture.decode().then(reveal, reveal);
    },
    lift(title) {
      const box = title?.parentElement;
      if (!title || !box || calm()) {
        words.classList.add('gone');
        window.setTimeout(() => words.remove(), GLIDE.duration);
        return;
      }
      words.classList.add('lifted');
      title.style.visibility = 'hidden';
      const start = words.offsetTop + name.offsetTop - box.offsetTop;
      for (const row of [...box.children].filter((child): child is HTMLElement => child !== title)) {
        const delay = passedAfter(row, start, title.offsetTop, name.offsetHeight);
        if (delay > 0) row.animate([{ opacity: 0 }, {}], { ...GLIDE, fill: 'backwards', delay });
      }
      const glide = name.animate([{ transform: 'none' }, { transform: glideBetween([words, name], [box, title]) }], GLIDE);
      glide.onfinish = () => {
        title.style.visibility = '';
        words.remove();
      };
    },
    stop() { words.classList.add('lifted'); },
  };
}
