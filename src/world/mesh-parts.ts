import * as THREE from 'three';

const GRID = { perMetre: 20_000, offset: 3, span: 2 ** 17 } as const;

export interface MeshPart {
  readonly corners: readonly number[];
  readonly centre: THREE.Vector3;
  readonly size: THREE.Vector3;
}

export function partsOf(geometry: THREE.BufferGeometry): MeshPart[] {
  const position = geometry.getAttribute('position'), index = geometry.index;
  const places = new Map<number, number>(), leads: number[] = [];
  const leadOf = (place: number): number => {
    let at = place;
    for (let next = leads[at] ?? at; next !== at; next = leads[at] ?? at) {
      leads[at] = leads[next] ?? next;
      at = next;
    }
    return at;
  };
  const step = (metres: number): number => Math.round((metres + GRID.offset) * GRID.perMetre);
  const placeOf = Array.from({ length: position.count }, (_, i) => {
    const key = step(position.getX(i)) + GRID.span * (step(position.getY(i)) + GRID.span * step(position.getZ(i)));
    const known = places.get(key);
    if (known !== undefined) return known;
    places.set(key, leads.length);
    return leads.push(leads.length) - 1;
  });
  const place = (corner: number): number => placeOf[index?.getX(corner) ?? corner] ?? 0;
  for (let f = 0; f < (index?.count ?? position.count); f += 3) {
    const lead = leadOf(place(f));
    leads[leadOf(place(f + 1))] = lead;
    leads[leadOf(place(f + 2))] = lead;
  }
  const parts = new Map<number, { corners: number[]; box: THREE.Box3 }>(), point = new THREE.Vector3();
  placeOf.forEach((at, i) => {
    const lead = leadOf(at), part = parts.get(lead) ?? { corners: [], box: new THREE.Box3() };
    parts.set(lead, part);
    part.corners.push(i);
    part.box.expandByPoint(point.fromBufferAttribute(position, i));
  });
  return Array.from(parts.values(), ({ corners, box }) => ({ corners, centre: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) }));
}
