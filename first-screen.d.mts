export interface PictureSettings {
  readonly paint: string;
  readonly track?: string;
  readonly sky?: string | undefined;
  readonly rain?: boolean;
}

export interface TitleLook {
  readonly text: string;
  readonly long: boolean;
  readonly word: number;
}

export const PICTURE_COLOURS: Readonly<Record<string, string>>;
export const PICTURE_PLACES: readonly string[];
export const LONG_NAME: number;
export function pictureColour(paint: string): string;
export function picturePlace(settings: Omit<PictureSettings, 'paint'>): string;
export function pictureFor(settings: PictureSettings): string;
export function titleOf(name: string): TitleLook;
