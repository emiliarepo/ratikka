import { Group } from 'three';
import { createPeople } from '../people/crowd.js';
import { batches } from '../people/kit.js';
import { roomLight } from '../../stations/rail/hall-light.js';

type People = ReturnType<typeof createPeople>;
/** Where the parts of the Metro send their people. */
export type Bodies = Pick<People, 'draw'>;

/** Everybody in the Metro: on the platforms, at the doors and in the trains.
 * The lamps underground never change, and neither does the light on people. */
export function metroPeople() {
  const group = new Group(), pool = batches(group);
  group.name = 'Metro people';
  const people = createPeople(group, pool.part);
  const everywhere = 1e5;
  roomLight(people.material, everywhere, 0.7, 3, 0.32);
  for (const material of [pool.materials.cloth, pool.materials.paint]) roomLight(material, everywhere, 0.7, 3, 0.32);
  return {
    group,
    draw: people.draw,
    begin() {
      pool.reset();
      people.begin();
    },
    finish() {
      people.finish();
      pool.flush();
    },
    dispose() {
      group.removeFromParent();
      people.dispose();
      pool.dispose();
    },
  };
}
