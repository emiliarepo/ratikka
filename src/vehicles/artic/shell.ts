import * as THREE from 'three';
import type { Work } from '../../core/works.js';
import { bring, type Model, type Shape } from '../../render/models.js';
import { BLACK, METAL } from '../saloon/glass.js';
import { coatedSteps, type Coats, type Placed } from '../modelled.js';
import { join, settling } from './shut.js';
import { lampPlaces } from './cab.js';
import { finishesByFleet, type Livery } from './livery.js';
import type { Materials } from './finishes.js';
import type { DoorMotion } from './body.js';
import { markedShape, marksOn } from '../marks.js';

/** Which body of the tram: a cab end with white or red lamps, a car on one bogie, or the one between them. */
export type Body = 'head' | 'tail' | 'flank' | 'core';

/** Stand in for the finishes of a tram in the shapes that all trams of a fleet share. */
const stand = () => new THREE.MeshBasicMaterial();
const plain = { paint: stand(), glass: stand(), glow: stand(), head: stand(), tail: stand(), print: stand() };
function coats(body: Body, livery: Livery): Coats {
  const { lower, belt, ends, dots } = finishesByFleet[livery],
    two = belt !== lower;
  // The mark of the operator goes on what is painted, and only on the ends.
  const painted = body === 'head' || body === 'tail' ? 1 : 0,
    lit = body === 'tail' ? 'tail' : 'head';
  return {
    white: { finish: 'paint', color: ends, surface: painted },
    lower: { finish: 'paint', color: lower, surface: painted, deep: 1.5 },
    belt: { finish: 'paint', color: belt, deep: 1.5 },
    black: { finish: 'paint', color: 0x101923, surface: BLACK, deep: 1.5 },
    // The same black where hands, bags and shoes have scratched it.
    // Brighter than this and the paint would take a scratch for lacquer, which shines.
    [MARKS]: { finish: 'paint', color: 0x101923, worn: 0x747b7e, surface: BLACK },
    glass: { finish: 'glass', color: 0x1b3746 },
    screen: { finish: 'glass', color: 0x304656 },
    // Rubber turns grey in the sun and stays black deep in a joint.
    rubber: { finish: 'paint', color: 0x3a3f41, worn: 0x5b6061, deep: 2.4 },
    // Lighter than the seals, so that the light shows how round it is.
    edge: { finish: 'paint', color: 0x555b5d, deep: 2 },
    dark: { finish: 'paint', color: 0x141c24, deep: 1.6 },
    plastic: { finish: 'paint', color: 0x1a232c },
    lens: { finish: 'paint', color: 0x101923, surface: BLACK },
    dome: { finish: 'paint', color: 0x667587, worn: 0x8a97a4 },
    grey: { finish: 'paint', color: 0x7f8d9a, worn: 0x9aa6b0 },
    // The bumper is dull plastic under a shoulder of silver lacquer.
    guard: { finish: 'paint', color: 0x4b535b, worn: 0x68717a },
    shoulder: { finish: 'paint', color: 0xb3bdc4 },
    fin: { finish: 'paint', color: 0xc6cfd3, deep: 2.2 },
    metal: { finish: 'paint', color: 0x4b5661 },
    deck: { finish: 'paint', color: 0x7b8893 },
    case: { finish: 'paint', color: 0xaab6bc },
    steel: { finish: 'paint', color: 0xb9c7ce, surface: METAL },
    // The bowl around the light shines with it.
    mirror: { finish: lit, color: 0x3c3c3b, shaded: true },
    reflector: { finish: 'paint', color: 0xf07a22 },
    amber: { finish: 'glow', color: 0xfc8a26 },
    green: { finish: 'glow', color: 0x70ed9d },
    light: { finish: lit, color: 0xffffff },
    dot1: { finish: 'paint', color: lower },
    dot2: { finish: 'paint', color: two ? lower : dots },
    dot3: { finish: 'paint', color: two ? lower : ends },
    dot4: { finish: 'paint', color: two ? dots : ends },
  };
}

const at = (x: number, y: number, z: number, across = 1, along = 1) => new THREE.Matrix4().makeScale(across, 1, along).setPosition(x, y, z);
const sides = [1, -1];
/** The cameras of the driver, as the height and the metres from the tip and from the middle. */
const eyes = [[2.72, 1.72, 1.207], [2.56, 2.95, 1.212]];

/** What stands still on a body, for one level of detail. The lamps of a near end are apart. */
function standing(body: Body, tip: number, level: number): Placed[] {
  const list = (part: string, where: THREE.Matrix4[], own = level) => where.map(at => ({ part, level: own, at }));
  const bogie = (z: number) => list('bogie', sides.map(s => at(0, 0, z, s)));
  if (body === 'flank') return [...list('flank', sides.map(s => at(0, 0, 0, s))), ...bogie(0)];
  // The doors of the two sides are not opposite each other.
  if (body === 'core') return list('core', sides.map(s => at(0, 0, 0, s, s)));
  return [
    ...list('nose', [at(0, 0, tip)]),
    ...list('cheek', sides.map(s => at(0, 0, tip, s))),
    ...list('eye', sides.flatMap(s => eyes.map(([y, z, x]) => at(s * x, y, tip + z, s)))),
    ...bogie(tip + 4.681),
    ...(level ? list('headlamp', lampPlaces(tip, RECESS), level + 1) : []),
  ];
}
/** The lamps lie this far out of the skin of the front. */
const RECESS = 0.004;

type Leaf = Pick<DoorMotion, 's' | 't' | 'z' | 'single'>;
/** The button is at the edge that opens. */
const leafAt = ({ s, t, z, single }: Leaf) => at(0, 0, z, s, single ? 1 : -t);

/** The name of the scratched black of the doors, both as a part and as a material. */
const MARKS = 'marks';
const scratched = new WeakMap<Model, Model>();
/** The model with scratches on its door leaves: around the button, along the edge that opens, and where shoes and prams hit the foot. */
function withMarks(model: Model): Model {
  let whole = scratched.get(model);
  if (whole) return whole;
  const parts = new Map<string, readonly Shape[]>(model.parts);
  for (const [seed, kind] of (['single', 'double'] as const).entries()) {
    const { position } = model.parts.get(kind)![0];
    let edge = 0;
    for (let i = 2; i < position.length; i += 3) edge = Math.max(edge, position[i]);
    // The rubber stands out over the end of the leaf. The panes leave narrow frames of black.
    const w = edge - 0.004, shut: [number, number] = [w - 0.056, w - 0.016], hinge: [number, number] = [-w + 0.016, -w + 0.056];
    const marks = marksOn([
      { z: [w - 0.24, w - 0.03], y: [1.106, 1.194], count: 6, long: 0.22, half: 0.034, strong: 0.4, lean: 0.1 },
      { z: [w - 0.29, w - 0.02], y: [1.106, 1.194], count: 10, long: 0.12, half: 0.0045, strong: 0.65, lean: 0.25 },
      { z: shut, y: [0.75, 1.65], count: 5, long: 0.7, half: 0.017, strong: 0.35, up: true, lean: 0.02 },
      { z: shut, y: [0.7, 1.75], count: 14, long: 0.2, half: 0.004, strong: 0.85, up: true, lean: 0.12 },
      { z: hinge, y: [0.6, 1.5], count: 6, long: 0.16, half: 0.004, strong: 0.6, up: true, lean: 0.12 },
      { z: [-w + 0.02, w - 0.02], y: [0.385, 0.545], count: 9, long: 0.4, half: 0.04, strong: 0.5, lean: 0.08 },
      { z: [-w + 0.02, w - 0.02], y: [0.385, 0.545], count: 20, long: 0.18, half: 0.0055, strong: 1, lean: 0.25 },
    ], seed + 1);
    // The side draws in under the floor.
    const shape = markedShape(marks, y => 1.2148 - 0.07 * (Math.max(0, 0.56 - y) / 0.396) ** 1.4, model.materials.length);
    parts.set(MARKS + kind, [shape, shape]);
    // Where the lips of two leaves meet, nothing lights the gap.
    if (kind === 'double') {
      const gap = markedShape([{ from: [edge - 0.001, 0.37], to: [edge - 0.001, 2.42], half: 0.0035, strong: 0 }], () => 1.2156, model.materials.indexOf('rubber'));
      gap.open.fill(0);
      parts.set('gap', [gap, gap]);
    }
  }
  scratched.set(model, whole = { materials: [...model.materials, MARKS], parts });
  return whole;
}

/** Shapes that all trams of a fleet share, by body and level. */
const known = new Map<string, THREE.Group>();
function* shapeOf(model: Model, body: Body, livery: Livery, level: number, tip: number, leaves: readonly Leaf[]): Work<THREE.Group | undefined> {
  const key = [body, livery, level].join(),
    own = known.get(key);
  if (own) return own;
  const colours = coats(body, livery),
    made = yield* coatedSteps(model, level < 0 ? lampPlaces(tip, RECESS).map(at => ({ part: 'headlamp', level: level + 2, at })) : standing(body, tip, level), colours, plain);
  if (!made) return;
  const doors: THREE.Group[] = [];
  if (level >= 0) for (const leaf of leaves) {
    const kind = leaf.single ? 'single' : 'double';
    const door = yield* coatedSteps(model, [kind, ...(level < 2 ? [MARKS + kind, ...(leaf.single ? [] : ['gap'])] : [])].map(part => ({ part, level, at: leafAt(leaf) })), colours, plain);
    if (!door) return;
    doors.push(door);
  }
  if (doors.length) made.add(...doors);
  join(made, doors);
  made.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.userData.shared = true; });
  known.set(key, made);
  return made;
}

/** Metres from the skin of a body within which it has round edges, and all but its outlines. */
const NEAR = 4, STREET = 25;
/** A lamp is taller than 60 points within so many metres. */
const LAMP = 2.2;
/** A level holds on for so much longer than it takes to get there. */
const HOLD = 1.12;

/** The outside of one body of the tram, in place of the shapes in the code that hang in `now`. */
export function shell(root: THREE.Group, now: THREE.Group, body: Body, livery: Livery, length: number, doors: readonly DoorMotion[], finishes: Materials) {
  const tip = -length / 2,
    leaves = now.children.filter(o => o instanceof THREE.Group);
  interface Shown { group: THREE.Group; doors: THREE.Object3D[]; settle: ReturnType<typeof settling> }
  let levels: Shown[] | undefined,
    lamps: THREE.Object3D[] = [],
    level = -1,
    near = 1;
  const settleNow = settling(now, leaves, root);
  function* build(bare: Model): Work<THREE.Group | undefined> {
    const model = withMarks(bare),
      whole = new THREE.Group(),
      shapes: THREE.Group[] = [];
    for (const step of body === 'head' || body === 'tail' ? [0, 1, 2, -2, -1] : [0, 1, 2]) {
      const shape = yield* shapeOf(model, body, livery, step, tip, doors);
      if (!shape) return;
      const copy = shape.clone();
      copy.traverse(o => {
        if (o instanceof THREE.Mesh) o.material = finishes[o.name as keyof Materials];
        o.matrixAutoUpdate = true;
      });
      // The windscreen of the model shows the same driver.
      copy.userData = root.userData;
      copy.visible = false;
      whole.add(copy);
      shapes.push(copy);
    }
    levels = shapes.slice(0, 3).map(group => {
      const doors = group.children.filter(o => o instanceof THREE.Group);
      return { group, doors, settle: settling(group, doors) };
    });
    lamps = shapes.slice(3);
    return whole;
  }
  let ready = false;
  const eye = new THREE.Vector3();
  const choose = (next: number) => {
    level = next;
    levels?.forEach(({ group }, i) => { group.visible = i === next; });
    settle();
  };
  /** Follow the doors. */
  function settle() {
    // The leaves in the code throw the shadow, also while nobody sees them.
    leaves.forEach((leaf, i) => leaf.position.copy(doors[i].g.position));
    settleNow(level < 0);
    const own = levels?.[level];
    if (!own) return;
    own.doors.forEach((door, i) => door.position.copy(doors[i].g.position));
    own.settle();
  }
  const leave = bring(root, 'artic', build, () => { ready = true; });
  return {
    settle,
    leave,
    /** Show as much of it as somebody sees who stands here. Without an eye they sit inside, where the shapes in the code are made for them. */
    look(from?: THREE.Vector3) {
      if (!ready) return;
      if (!from) {
        if (level >= 0) choose(-1);
        for (const lamp of lamps) lamp.visible = false;
        return;
      }
      root.worldToLocal(eye.copy(from));
      const away = Math.hypot(Math.max(0, Math.abs(eye.x) - 1.2), Math.max(0, Math.abs(eye.z) - length / 2), Math.max(0, eye.y - 3.4));
      const within = (metres: number, held: boolean) => away < metres * (held ? HOLD : 1);
      const next = within(NEAR, level === 0) ? 0 : within(STREET, level >= 0 && level < 2) ? 1 : 2;
      if (next !== level) choose(next);
      if (lamps.length) {
        const close = Math.hypot(eye.x, eye.y - 0.85, eye.z - tip);
        near = close < LAMP * (near === 0 ? HOLD : 1) ? 0 : 1;
        lamps.forEach((lamp, i) => { lamp.visible = level === 0 && i === near; });
      }
    },
  };
}
export type Shell = ReturnType<typeof shell>;
