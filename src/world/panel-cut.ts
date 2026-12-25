import * as THREE from 'three';
import { lerp } from '../../sim/math.ts';
import { partsOf } from './mesh-parts.ts';

export interface Cut {
  readonly axis: 0 | 1 | 2;
  readonly at: number;
  readonly side: 1 | -1;
}

export interface CutSection<Tag> {
  readonly tag: Tag;
  readonly cuts: readonly Cut[];
}

export interface CutMesh<Tag> {
  readonly whole: THREE.BufferGeometry;
  readonly pieces: readonly { readonly tag: Tag; readonly geometry: THREE.BufferGeometry }[];
}

const PANEL_CUT = { near: 1e-5, smallPart: 0.6 } as const;

class CutCorners {
  readonly added: (readonly [from: number, to: number, share: number])[] = [];
  private readonly places: number[];
  private readonly made = new Map<string, number>();

  constructor(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
    this.places = Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3));
  }

  past(corner: number, { axis, at, side }: Cut): number {
    return ((this.places[corner * 3 + axis] ?? 0) - at) * side;
  }

  halves(shape: readonly number[], cut: Cut): readonly [inside: readonly number[], outside: readonly number[]] {
    const depths = shape.map((corner) => this.past(corner, cut));
    if (depths.every((depth) => depth > -PANEL_CUT.near)) return [shape, []];
    if (depths.every((depth) => depth < PANEL_CUT.near)) return [[], shape];
    const inside: number[] = [], outside: number[] = [];
    shape.forEach((corner, k) => {
      const next = (k + 1) % shape.length, here = depths[k] ?? 0, there = depths[next] ?? 0;
      if (here > -PANEL_CUT.near) inside.push(corner);
      if (here < PANEL_CUT.near) outside.push(corner);
      if (Math.min(here, there) > -PANEL_CUT.near || Math.max(here, there) < PANEL_CUT.near) return;
      const crossing = this.between(corner, shape[next] ?? corner, cut);
      inside.push(crossing);
      outside.push(crossing);
    });
    return [inside, outside];
  }

  private between(a: number, b: number, cut: Cut): number {
    const from = Math.min(a, b), to = Math.max(a, b), key = `${from}/${to}/${cut.axis}/${cut.at}`, known = this.made.get(key);
    if (known !== undefined) return known;
    const start = this.past(from, cut), share = start / (start - this.past(to, cut)), corner = this.places.length / 3;
    for (let axis = 0; axis < 3; axis++) this.places.push(lerp(this.places[from * 3 + axis] ?? 0, this.places[to * 3 + axis] ?? 0, share));
    this.added.push([from, to, share]);
    this.made.set(key, corner);
    return corner;
  }
}

function longer(source: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, { added }: CutCorners): THREE.BufferAttribute {
  const Numbers = source.array.constructor as new (length: number) => THREE.TypedArray;
  const result = new THREE.BufferAttribute(new Numbers((source.count + added.length) * source.itemSize), source.itemSize, source.normalized);
  for (let i = 0; i < source.count; i++) for (let k = 0; k < source.itemSize; k++) result.setComponent(i, k, source.getComponent(i, k));
  added.forEach(([from, to, share], i) => {
    for (let k = 0; k < source.itemSize; k++) result.setComponent(source.count + i, k, lerp(result.getComponent(from, k), result.getComponent(to, k), share));
  });
  return result;
}

function smallParts<Tag>(geometry: THREE.BufferGeometry, sections: readonly CutSection<Tag>[], rest: Tag): ReadonlyMap<number, Tag> {
  const tags = new Map<number, Tag>();
  for (const { corners, centre, size } of partsOf(geometry)) {
    if (Math.max(size.y, size.z) > PANEL_CUT.smallPart) continue;
    const tag = sections.find(({ cuts }) => cuts.every(({ axis, at, side }) => (centre.getComponent(axis) - at) * side > 0))?.tag ?? rest;
    for (const corner of corners) tags.set(corner, tag);
  }
  return tags;
}

function sectionsNear<Tag>(geometry: THREE.BufferGeometry, sections: readonly CutSection<Tag>[]): readonly CutSection<Tag>[] {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3();
  return sections.filter(({ cuts }) => cuts.every(({ axis, at, side }) => ((side > 0 ? box.max : box.min).getComponent(axis) - at) * side > 0));
}

export function cutMesh<Tag>(source: THREE.BufferGeometry, allSections: readonly CutSection<Tag>[], rest: Tag): CutMesh<Tag> {
  const sections = sectionsNear(source, allSections);
  if (!sections.length) return { whole: source, pieces: [{ tag: rest, geometry: source }] };
  const position = source.getAttribute('position'), index = source.index;
  const corners = new CutCorners(position), small = smallParts(source, sections, rest), groups = new Map<Tag, number[]>();
  const keep = (tag: Tag, shape: readonly number[]): void => {
    const faces = groups.get(tag) ?? [], [first = 0] = shape;
    for (let k = 2; k < shape.length; k++) faces.push(first, shape[k - 1] ?? 0, shape[k] ?? 0);
    groups.set(tag, faces);
  };
  for (let f = 0; f < (index?.count ?? position.count); f += 3) {
    const face = [0, 1, 2].map((k) => index?.getX(f + k) ?? f + k), known = small.get(face[0] ?? 0);
    if (known !== undefined) {
      keep(known, face);
      continue;
    }
    let open: (readonly number[])[] = [face];
    for (const { tag, cuts } of sections) open = open.flatMap((shape) => {
      if (cuts.some((cut) => shape.every((corner) => corners.past(corner, cut) < PANEL_CUT.near))) return [shape];
      const outside: (readonly number[])[] = [];
      const inside = cuts.reduce<readonly number[]>((left, cut) => {
        const [within, beyond] = corners.halves(left, cut);
        if (beyond.length) outside.push(beyond);
        return within;
      }, shape);
      if (inside.length) keep(tag, inside);
      return outside;
    });
    for (const shape of open) keep(rest, shape);
  }
  const [only] = groups.keys();
  if (groups.size === 1 && only !== undefined) return { whole: source, pieces: [{ tag: only, geometry: source }] };
  const attributes = Object.entries(source.attributes).map(([name, attribute]) => [name, longer(attribute, corners)] as const);
  const build = (faces: number[]): THREE.BufferGeometry => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of attributes) geometry.setAttribute(name, attribute);
    geometry.setIndex(faces);
    return geometry;
  };
  return { whole: build([...groups.values()].flat()), pieces: Array.from(groups, ([tag, faces]) => ({ tag, geometry: build(faces) })) };
}
