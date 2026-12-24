import * as THREE from 'three';
import { damp, lerp, smoothstep } from '../../sim/math.ts';
import { DAMAGE } from '../world/car-damage.ts';
import { between, type Random } from '../world/random.ts';
import { OPEN_GROUND, type Ground, type GroundAt } from './debris-ground.ts';
import { DEBRIS_KINDS, debrisGeometry, type DebrisKind } from './debris-shapes.ts';

export const DEBRIS = {
  capacity: { panel: 40, trim: 40, glass: 60 },
  order: ['panel', 'glass', 'trim', 'panel', 'glass', 'glass', 'trim'],
  size: { panel: [0.22, 0.55], trim: [0.25, 0.6], glass: [0.025, 0.07] },
  narrow: [0.65, 1],
  finish: { panel: { roughness: 0.34, metalness: 0.3 }, trim: { roughness: 0.62, metalness: 0.1 }, glass: { roughness: 0.08, metalness: 0 } },
  trimColours: [0x0b0b0e, 0x2a2d33],
  glassColour: 0xa9bcbc,
  gravity: 18,
  bounce: 0.35,
  scrub: 0.68,
  restSpeed: 0.4,
  restTilt: 0.02,
  tipRate: 6,
  settledSpin: 0.86,
  clearSeconds: 0.45,
  maxAgeSeconds: 16,
  fadeSeconds: 0.8,
  maxPerHit: 14,
  backward: [0.15, 1.1],
  pace: [0.2, 0.85],
  lift: 1.5,
  liftShare: 0.45,
  spin: 9,
  startRise: 0.4,
  startSpread: 0.35,
  wall: { bounce: 0.25, reach: 0.3, slack: 0.05 },
  body: { halfWidth: DAMAGE.halfWidth, halfLength: DAMAGE.halfLength, clearance: 0.16 },
  widestShare: 0.07,
  widestFrom: 0.3,
} as const;

const PLAIN_COLOUR = new THREE.Color(0xffffff);

export interface CarPlace {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

interface Piece {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; rz: number;
  wx: number; wy: number; wz: number;
  readonly size: number;
  readonly narrow: number;
  readonly colour: THREE.Color;
  readonly groundAt: GroundAt;
  ground: Ground;
  age: number;
  above: number;
  landed: boolean;
  resting: boolean;
}

export function shownSize(size: number, above: number, distance: number): number {
  return lerp(size, Math.min(size, DEBRIS.widestShare * distance), smoothstep(0, DEBRIS.widestFrom, above));
}

const flat = (angle: number): number => Math.round(angle / Math.PI) * Math.PI;
const tiltOf = ({ rx, rz }: Piece): number => Math.min(1, Math.abs(Math.sin(rx)) + Math.abs(Math.sin(rz)));

const pastWall = ({ ground, size }: Piece): number => ground.pastWall + size * DEBRIS.wall.reach;

function push(piece: Piece, nx: number, nz: number, depth: number, bounce: number): void {
  piece.x += nx * depth;
  piece.z += nz * depth;
  const inward = Math.min(0, piece.vx * nx + piece.vz * nz) * (1 + bounce);
  piece.vx -= nx * inward;
  piece.vz -= nz * inward;
  piece.ground = piece.groundAt(piece.x, piece.z);
}

function meetWall(piece: Piece): void {
  piece.ground = piece.groundAt(piece.x, piece.z);
  const past = pastWall(piece);
  if (past > 0) push(piece, -piece.ground.outX, -piece.ground.outZ, past, DEBRIS.wall.bounce);
}

function keepOffCar(piece: Piece, car: CarPlace): void {
  const { halfWidth, halfLength, clearance } = DEBRIS.body;
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw), dx = piece.x - car.x, dz = piece.z - car.z;
  const side = dx * cos - dz * sin, along = dx * sin + dz * cos;
  if (Math.abs(side) >= halfWidth || Math.abs(along) >= halfLength) return;
  if (piece.above < clearance) {
    piece.vy = Math.min(0, piece.vy);
    return;
  }
  const { outX, outZ } = piece.ground, room = Math.max(0, DEBRIS.wall.slack - pastWall(piece));
  const [way] = [[cos, -sin, halfWidth - side], [-cos, sin, halfWidth + side], [sin, cos, halfLength - along], [-sin, -cos, halfLength + along]]
    .map(([nx = 0, nz = 0, depth = 0]) => ({ nx, nz, depth, blocked: (nx * outX + nz * outZ) * depth > room }))
    .sort((one, other) => Number(one.blocked) - Number(other.blocked) || one.depth - other.depth);
  if (way) push(piece, way.nx, way.nz, way.depth, 0);
}

class Pile {
  readonly mesh: THREE.InstancedMesh;
  pieces: Piece[] = [];
  repaint = false;
  private readonly rise: number;
  private readonly capacity: number;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scale = new THREE.Vector3();

  constructor(kind: DebrisKind) {
    this.capacity = DEBRIS.capacity[kind];
    const geometry = debrisGeometry(kind);
    this.rise = geometry.boundingBox?.max.y ?? 0;
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ ...DEBRIS.finish[kind], vertexColors: true }), this.capacity);
    this.mesh.name = kind;
    this.mesh.setColorAt(0, PLAIN_COLOUR);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  add(piece: Piece): void {
    if (this.pieces.length >= this.capacity) this.pieces.shift();
    this.pieces.push(piece);
    this.repaint = true;
  }

  step(dt: number, car: CarPlace | null): void {
    for (const piece of this.pieces) {
      piece.age += dt;
      if (!piece.resting) this.move(piece, dt, car);
    }
    const kept = this.pieces.filter(({ age }) => age < DEBRIS.maxAgeSeconds);
    if (kept.length === this.pieces.length) return;
    this.pieces = kept;
    this.repaint = true;
  }

  private move(piece: Piece, dt: number, car: CarPlace | null): void {
    piece.vy -= DEBRIS.gravity * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.z += piece.vz * dt;
    piece.ry += piece.wy * dt;
    piece.rx = piece.landed ? damp(piece.rx, flat(piece.rx), DEBRIS.tipRate, dt) : piece.rx + piece.wx * dt;
    piece.rz = piece.landed ? damp(piece.rz, flat(piece.rz), DEBRIS.tipRate, dt) : piece.rz + piece.wz * dt;
    meetWall(piece);
    if (car) keepOffCar(piece, car);
    const tilt = tiltOf(piece), ground = piece.ground.height + piece.size * lerp(this.rise, 0.5, tilt);
    if (piece.y < ground) {
      piece.y = ground;
      piece.vy = -piece.vy * DEBRIS.bounce;
      piece.vx *= DEBRIS.scrub;
      piece.vz *= DEBRIS.scrub;
      piece.wy *= DEBRIS.settledSpin;
      piece.landed = true;
      piece.resting = tilt < DEBRIS.restTilt && Math.hypot(piece.vx, piece.vy, piece.vz) < DEBRIS.restSpeed;
    }
    piece.above = piece.y - ground;
  }

  draw(eye: THREE.Vector3, share: number): void {
    this.mesh.count = this.pieces.length;
    this.pieces.forEach((piece, slot) => {
      const fade = Math.min(1, (DEBRIS.maxAgeSeconds - piece.age) / DEBRIS.fadeSeconds);
      const size = shownSize(piece.size, piece.above, this.position.set(piece.x, piece.y, piece.z).distanceTo(eye)) * share * fade;
      this.rotation.setFromEuler(this.euler.set(piece.rx, piece.ry, piece.rz));
      this.mesh.setMatrixAt(slot, this.matrix.compose(this.position, this.rotation, this.scale.set(size, size, size * piece.narrow)));
      if (this.repaint) this.mesh.setColorAt(slot, piece.colour);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.repaint && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.repaint = false;
  }
}

export class Debris {
  readonly object = new THREE.Group();
  private readonly piles: Readonly<Record<DebrisKind, Pile>> = { panel: new Pile('panel'), trim: new Pile('trim'), glass: new Pile('glass') };
  private readonly trimColours = DEBRIS.trimColours.map((colour) => new THREE.Color(colour));
  private readonly glassColour = new THREE.Color(DEBRIS.glassColour);
  private readonly random: Random;
  private share = 1;
  private clearing = false;
  private stirred = false;

  constructor(random: Random = Math.random) {
    this.random = random;
    this.object.name = 'debris';
    this.object.add(...this.all().map(({ mesh }) => mesh));
  }

  private all(): Pile[] {
    return DEBRIS_KINDS.map((kind) => this.piles[kind]);
  }

  get count(): number {
    return this.all().reduce((sum, { pieces }) => sum + pieces.length, 0);
  }

  spawn(x: number, y: number, z: number, awayX: number, awayZ: number, speed: number, count: number, paint: THREE.Color, groundAt: GroundAt = () => OPEN_GROUND): void {
    if (this.clearing) this.finishClear();
    const { random } = this, turn = (): number => (random() - 0.5) * 2 * DEBRIS.spin;
    for (let i = 0; i < Math.min(count, DEBRIS.maxPerHit); i++) {
      const kind = DEBRIS.order[i % DEBRIS.order.length] ?? 'glass', way = i % 2 === 0 ? 1 : -1;
      const back = between(random, ...DEBRIS.backward), pace = speed * between(random, ...DEBRIS.pace), start = random() * DEBRIS.startSpread * way;
      const alongX = awayZ * way * Math.cos(back) + awayX * Math.sin(back), alongZ = -awayX * way * Math.cos(back) + awayZ * Math.sin(back);
      const fromX = x + awayZ * start, fromY = y + random() * DEBRIS.startRise, fromZ = z - awayX * start;
      const [smallest, largest] = DEBRIS.size[kind];
      const colour = kind === 'panel' ? paint : kind === 'glass' ? this.glassColour : this.trimColours[Math.floor(random() * this.trimColours.length)] ?? PLAIN_COLOUR;
      const ground = groundAt(fromX, fromZ);
      this.piles[kind].add({
        x: fromX, y: fromY, z: fromZ,
        vx: alongX * pace, vy: DEBRIS.lift + random() * speed * DEBRIS.liftShare, vz: alongZ * pace,
        rx: random() * 6, ry: random() * 6, rz: random() * 6,
        wx: turn(), wy: turn(), wz: turn(),
        size: between(random, smallest, largest), narrow: between(random, ...DEBRIS.narrow),
        colour: colour.clone(), groundAt, ground,
        age: 0, above: fromY - ground.height, landed: false, resting: false,
      });
    }
    this.stirred = true;
  }

  clear(): void {
    if (this.count > 0) this.clearing = true;
  }

  update(dt: number, car: CarPlace | null = null): void {
    if (this.count === 0) return;
    if (this.clearing) {
      this.share = Math.max(0, this.share - dt / DEBRIS.clearSeconds);
      if (this.share === 0) {
        this.finishClear();
        return;
      }
    }
    for (const pile of this.all()) {
      pile.step(dt, car);
      if (this.clearing || pile.repaint || pile.pieces.some(({ resting, age }) => !resting || age > DEBRIS.maxAgeSeconds - DEBRIS.fadeSeconds)) this.stirred = true;
    }
  }

  draw(eye: THREE.Vector3): void {
    if (!this.stirred) return;
    for (const pile of this.all()) pile.draw(eye, this.share);
    this.stirred = this.all().some(({ pieces }) => pieces.some(({ resting }) => !resting));
  }

  private finishClear(): void {
    for (const pile of this.all()) pile.pieces = [];
    this.share = 1;
    this.clearing = false;
    this.stirred = true;
  }
}
