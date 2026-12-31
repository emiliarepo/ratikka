import { platformPeople } from '../../stations/parts/platforms/illumination.js';
import { Group, type Object3D, type Vector3 } from 'three';
import { createPeople } from '../people/crowd.js';
import { batches } from '../people/kit.js';
import { roomLight } from '../../render/room-light.js';

type People = ReturnType<typeof createPeople>;
/** Where the parts of the Metro send their people. */
export type Bodies = Pick<People, 'draw'>;

/** Everybody on the platforms, at the doors and in the trains. */
export function metroPeople(stations?: readonly Object3D[]) {
  const field = stations ? platformPeople() : undefined;
  const group = new Group(), pool = batches(group);
  group.name = 'Metro people';
  const people = createPeople(group, pool.part);
  const everywhere = 1e5;
  roomLight(people.material, everywhere, 0.7, 3, 0.32, field?.light);
  for (const material of [pool.materials.cloth, pool.materials.paint]) roomLight(material, everywhere, 0.7, 3, 0.32, field?.light);
  return {
    group,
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
      people.dispose();
      pool.dispose();
    },
  };
}
