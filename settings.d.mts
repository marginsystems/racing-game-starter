export interface PageSettings {
  readonly name: string;
  readonly tagline: string;
  readonly paint: string;
  readonly track?: string;
  readonly sky?: string;
  readonly [setting: string]: unknown;
}

export function applySettings(page: string, settings: PageSettings): string;
export function writeSettings(project: string): Promise<boolean>;
