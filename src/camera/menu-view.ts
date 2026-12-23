export interface ScreenArea {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface MenuShot {
  readonly radius: number;
  readonly fov: number;
  readonly aside: number;
  readonly lift: number;
}

export function settledArea({ offsetLeft, offsetTop, offsetWidth, offsetHeight }: Pick<HTMLElement, 'offsetLeft' | 'offsetTop' | 'offsetWidth' | 'offsetHeight'>, width: number, height: number): ScreenArea {
  return { left: offsetLeft / width, right: (offsetLeft + offsetWidth) / width, top: offsetTop / height, bottom: (offsetTop + offsetHeight) / height };
}

export const WHOLE_SCREEN: ScreenArea = { left: 0, right: 1, top: 0, bottom: 1 };

export const MENU_VIEW = {
  car: { halfLength: 2.3, halfWidth: 1, height: 1.25 },
  eye: 1.55,
  margin: 0.9,
  fov: 40,
  radius: [7.4, 10.4],
  steps: 4,
  besideWorth: 1.25,
} as const;

const RADIANS = Math.PI / 180;
const LEVEL = Math.tan(MENU_VIEW.fov * RADIANS / 2);
const ENDS = [-1, 1] as const;

interface CarView {
  readonly wide: number;
  readonly tall: number;
  readonly middleX: number;
  readonly middleY: number;
}

export function carSeen(radius: number, turn: number): CarView {
  const { halfLength, halfWidth, height } = MENU_VIEW.car, sin = Math.sin(turn), cos = Math.cos(turn);
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
  for (const x of ENDS) for (const z of ENDS) for (const y of [0, height]) {
    const depth = radius - x * halfWidth * sin - z * halfLength * cos;
    const across = (x * halfWidth * cos - z * halfLength * sin) / depth, up = (y - MENU_VIEW.eye) / depth;
    left = Math.min(left, across);
    right = Math.max(right, across);
    low = Math.min(low, up);
    high = Math.max(high, up);
  }
  return { wide: right - left, tall: high - low, middleX: (left + right) / 2, middleY: (low + high) / 2 };
}

export function areasBesideMenu(menu: ScreenArea): readonly ScreenArea[] {
  return [{ ...WHOLE_SCREEN, left: menu.right }, { ...WHOLE_SCREEN, bottom: menu.top }].filter((area) => area.right > area.left && area.bottom > area.top);
}

function shotOf(area: ScreenArea, aspect: number, turn: number): MenuShot {
  const across = area.right - area.left, down = area.bottom - area.top, offX = (area.left + area.right - 1) * aspect, offY = 1 - area.top - area.bottom;
  const slopeAt = (view: CarView): number => {
    const least = Math.max(view.wide / (2 * aspect * across), view.tall / (2 * down));
    const shiftX = Math.abs(offX) * Math.max(LEVEL, least), shiftY = Math.abs(offY) * Math.max(LEVEL, least);
    return least * (1 + Math.max(shiftX * (shiftX + view.wide / 2), shiftY * (shiftY + view.tall / 2))) / MENU_VIEW.margin;
  };
  const [nearest, farthest] = MENU_VIEW.radius;
  let radius: number = nearest;
  for (let step = 0; step < MENU_VIEW.steps; step++) radius = Math.min(farthest, Math.max(nearest, radius * slopeAt(carSeen(radius, turn)) / LEVEL));
  const view = carSeen(radius, turn), slope = Math.max(LEVEL, slopeAt(view));
  return { radius, fov: 2 * Math.atan(slope) / RADIANS, aside: (offX * slope - view.middleX) * radius, lift: (view.middleY - offY * slope) * radius };
}

export function menuShot(menu: ScreenArea | null, aspect: number, turn: number): MenuShot {
  const size = (area: ScreenArea): number => {
    const { radius, fov } = shotOf(area, aspect, Math.PI / 2);
    return radius * Math.tan(fov * RADIANS / 2);
  };
  const [beside, above] = menu ? areasBesideMenu(menu) : [WHOLE_SCREEN];
  if (!beside) return shotOf(WHOLE_SCREEN, aspect, turn);
  return shotOf(above && size(above) * MENU_VIEW.besideWorth < size(beside) ? above : beside, aspect, turn);
}
