export const NATIVE_HEIGHT_PIXELS = 2000;

export function metresPerPixel(distanceMetres: number, verticalFovDegrees: number, heightPixels: number): number {
  return (2 * distanceMetres * Math.tan((verticalFovDegrees * Math.PI) / 360)) / heightPixels;
}

export function pixelsAcross(widthMetres: number, distanceMetres: number, verticalFovDegrees: number, heightPixels: number): number {
  return widthMetres / metresPerPixel(distanceMetres, verticalFovDegrees, heightPixels);
}
