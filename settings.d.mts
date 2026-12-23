export interface PageSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly track?: string;
  readonly sky?: string;
  readonly [setting: string]: unknown;
}

export const PICTURE_COLOURS: Readonly<Record<string, string>>;
export const PICTURE_PLACES: readonly string[];
export function pictureColour(paint: string): string;
export function pictureFor(settings: Pick<PageSettings, 'paint' | 'track' | 'sky'>): string;
export function applySettings(page: string, settings: PageSettings): string;
