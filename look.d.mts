export interface LookPlaces {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly home?: string;
  readonly exists?: (file: string) => boolean;
  readonly list?: (folder: string) => readonly string[];
}

export interface Looked {
  readonly file: string | null;
  readonly seconds: number;
  readonly problems: readonly string[];
}

export const LOOK: { readonly width: number; readonly height: number; readonly seconds: number; readonly file: string };
export const NO_BUILD: string;
export const NO_BROWSER: string;
export const NO_PAGE: string;
export function lookAddress(base: string): string;
export function findBrowser(places?: LookPlaces): string | null;
export function pageOf(address: string, tries?: number): Promise<string>;
export function look(project: string): Promise<Looked | null>;
