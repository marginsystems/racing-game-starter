import * as THREE from 'three';
import { between, seededRandom } from '../world/random.ts';

export const DEBRIS_KINDS = ['panel', 'trim', 'glass'] as const;
export type DebrisKind = (typeof DEBRIS_KINDS)[number];

const PART = {
  panel: { columns: 6, rows: 4, thick: 0.014, inside: 0.14, width: 0.62, foldAt: 0.6, fold: 0.5, bow: 0.3, dent: 0.016, torn: [0.015, 0.1], seed: 11 },
  trim: { columns: 8, rows: 1, thick: 0.018, width: 0.1, taper: 0.45, bend: 0.42, twist: 0.5 },
  glass: { thick: 0.13, rim: [[-0.5, -0.12], [-0.14, -0.4], [0.36, -0.3], [0.48, 0.14], [0.08, 0.42], [-0.34, 0.3]] },
} as const;

type Point = readonly [number, number, number];

class Shell {
  private readonly positions: number[] = [];
  private readonly shades: number[] = [];

  face(shade: number, ...corners: readonly Point[]): void {
    corners.slice(1, -1).forEach((corner, i) => {
      for (const point of [corners[0], corner, corners[i + 2]]) if (point) {
        this.positions.push(...point);
        this.shades.push(shade, shade, shade);
      }
    });
  }

  finish(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.shades, 3));
    geometry.computeBoundingBox();
    const middle = geometry.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3();
    geometry.translate(-middle.x, -middle.y, -middle.z);
    geometry.computeBoundingSphere();
    const reach = geometry.boundingSphere ? geometry.boundingSphere.center.length() + geometry.boundingSphere.radius : 0.5;
    geometry.scale(0.5 / reach, 0.5 / reach, 0.5 / reach);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    return geometry;
  }
}

function sheet(columns: number, rows: number, thick: number, inside: number, at: (across: number, along: number) => Point): THREE.BufferGeometry {
  const shell = new Shell();
  const over = Array.from({ length: columns + 1 }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => at(i / columns, j / rows)));
  const top = (i: number, j: number): Point => over[i]?.[j] ?? [0, 0, 0];
  const under = (i: number, j: number): Point => { const [x, y, z] = top(i, j); return [x, y - thick, z]; };
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    shell.face(1, top(i, j), top(i, j + 1), top(i + 1, j + 1), top(i + 1, j));
    shell.face(inside, under(i, j), under(i + 1, j), under(i + 1, j + 1), under(i, j + 1));
  }
  for (let i = 0; i < columns; i++) {
    shell.face(inside, top(i, 0), top(i + 1, 0), under(i + 1, 0), under(i, 0));
    shell.face(inside, top(i + 1, rows), top(i, rows), under(i, rows), under(i + 1, rows));
  }
  for (let j = 0; j < rows; j++) {
    shell.face(inside, top(0, j + 1), top(0, j), under(0, j), under(0, j + 1));
    shell.face(inside, top(columns, j), top(columns, j + 1), under(columns, j + 1), under(columns, j));
  }
  return shell.finish();
}

function panel(): THREE.BufferGeometry {
  const { columns, rows, thick, inside, width, foldAt, fold, bow, dent, torn, seed } = PART.panel, random = seededRandom(seed);
  const tear = (share: number): number => (share === 0 ? between(random, ...torn) : share === 1 ? -between(random, ...torn) : 0);
  return sheet(columns, rows, thick, inside, (across, along) => [
    across - 0.5 + tear(across),
    Math.max(0, across - foldAt) * fold - (along - 0.5) ** 2 * bow + between(random, -dent, dent),
    (along - 0.5) * width + tear(along),
  ]);
}

function trim(): THREE.BufferGeometry {
  const { columns, rows, thick, width, taper, bend, twist } = PART.trim;
  return sheet(columns, rows, thick, 1, (across, along) => [across - 0.5, (across - 0.5) ** 2 * bend + (along - 0.5) * width * twist * across, (along - 0.5) * width * (1 - across * taper)]);
}

function glass(): THREE.BufferGeometry {
  const shell = new Shell(), { thick, rim } = PART.glass;
  const top = rim.map(([x, z]): Point => [x, thick / 2, z]), under = rim.map(([x, z]): Point => [x, -thick / 2, z]);
  shell.face(1, ...[...top].reverse());
  shell.face(1, ...under);
  top.forEach((corner, i) => {
    const next = (i + 1) % top.length, onward = top[next], below = under[next], beneath = under[i];
    if (onward && below && beneath) shell.face(1, corner, onward, below, beneath);
  });
  return shell.finish();
}

const MAKERS: Readonly<Record<DebrisKind, () => THREE.BufferGeometry>> = { panel, trim, glass };

export const debrisGeometry = (kind: DebrisKind): THREE.BufferGeometry => MAKERS[kind]();
