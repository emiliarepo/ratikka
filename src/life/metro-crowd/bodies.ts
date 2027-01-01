import { Group, type Material, type Object3D, type Vector3 } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { positionGeometry, positionWorld, varying, vec3 } from 'three/tsl';
import { paintsShade } from '../../render/gpu/marks.js';
import { initialLevel } from '../../render/levels.js';
import { platformPeople } from '../../stations/parts/platforms/illumination.js';
import { createPeople } from '../people/crowd.js';
import { batches } from '../people/kit.js';
import { roomLight } from '../../render/room-light.js';

type People = ReturnType<typeof createPeople>;
/** Where the parts of the Metro send their people. */
export type Bodies = Pick<People, 'draw'> & {
  /** The dark under a person below the lamps of a hall. Its mesh is a flat piece of `SHADES` metres each way that never turns. */
  readonly shade?: Material;
};

/** Everybody on the platforms, at the doors and in the trains. */
export function metroPeople(stations?: readonly Object3D[]) {
  const field = stations ? platformPeople() : undefined;
  const group = new Group(), pool = batches(group);
  group.name = 'Metro people';
  const people = createPeople(group, pool.part);
  const everywhere = 1e5;
  roomLight(people.material, everywhere, 0.7, 3, 0.32, field?.light);
  for (const material of [pool.materials.cloth, pool.materials.paint]) roomLight(material, everywhere, 0.7, 3, 0.32, field?.light);
  const shade = field && initialLevel.passes === 3 ? paintsShade(new MeshBasicNodeMaterial({ color: 0x08090c, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })) : undefined;
  if (field && shade) {
    const feet = positionGeometry.xz;
    shade.opacityNode = field.shades(feet, varying(positionWorld.sub(vec3(feet.x, 0, feet.y))));
  }
  return {
    group,
    shade,
    draw: people.draw,
    begin() {
      pool.reset();
      people.begin();
    },
    /** The people around `eye` take the light of the place where they stand. */
    finish(eye?: Vector3) {
      if (stations) field?.update(stations, eye);
      people.finish();
      pool.flush();
    },
    dispose() {
      group.removeFromParent();
      field?.dispose();
      shade?.dispose();
      people.dispose();
      pool.dispose();
    },
  };
}
