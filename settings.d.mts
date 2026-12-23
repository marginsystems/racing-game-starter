export interface PageSettings {
  readonly name: string;
  readonly tagline: string;
  readonly [setting: string]: unknown;
}

export function applySettings(page: string, settings: PageSettings): string;
