// Compile alongside the source contracts. Run with the same canvas sink as valmet.test.mjs.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, PerspectiveCamera } from 'three';
import { createValmet, valmetSpec, type Valmet } from '../../src/vehicles/valmet/index.js';
import type { Vehicle } from '../../src/vehicles/artic/index.js';
import { seats } from '../../src/vehicles/valmet/interior.js';

function doorBuffers(car: Valmet) {
  return car.sections.flatMap(({ group }) => group.children.filter(child => child.userData.door === true).map(child => {
    if (!(child instanceof Mesh) || !(child.geometry instanceof BufferGeometry))
      throw Error('Door must be a mesh');
    const geometry: BufferGeometry = child.geometry;
    const { position, normal, surfaceId } = geometry.attributes;
    if (!geometry.index || !(position instanceof BufferAttribute) || !(normal instanceof BufferAttribute))
      throw Error('Expected indexed door with separate position and normal buffers');
    if (position.usage !== DynamicDrawUsage || normal.usage !== DynamicDrawUsage)
      throw Error('Moving door attributes must use dynamic uploads');
    if (child.name === 'paint' && (!(surfaceId?.array instanceof Uint8Array) || surfaceId.count !== position.count))
      throw Error('Paint needs one surface byte per vertex');
    return { position, closed: position.array.slice(), version: position.version };
  }));
}

export function checkValmet(detail: 'high' | 'low') {
  const detents: number[] = [];
  const car = createValmet({
    detail, number: 109, line: '13', destination: 'Pasila',
    onCabSound(kind, value) {
      if (kind === 'detent') detents.push(value);
    },
  });
  const vehicle: Vehicle = car;
  try {
    car.cabView(new PerspectiveCamera());
    const buffers = doorBuffers(car);
    if (detail === 'low') {
      if (car.desk || buffers.length || car.seats.length) throw Error('Traffic car retained interior detail');
      car.update({ doors: 1, speed: 5, wipers: true });
      return;
    }
    if (!car.desk || buffers.length !== 2 * car.sections.length) throw Error('Missing cab or moving leaves');
    if (car.seats.length !== valmetSpec.seats || car.seats.some((s, i) =>
      s.z !== seats[i].localZ || s.section !== seats[i].section || s.fold !== seats[i].fold))
      throw Error('Seat identities disagree with the walking layout');
    car.update({ doors: 1, doorSide: -1 });
    if (buffers.some(b => b.position.version !== b.version)) throw Error('Left request rewrote the right doors');
    car.update({ doors: 0.6, doorSide: 1 });
    car.update({ doors: 0.6, doorSide: 1 });
    for (const { position, closed, version } of buffers) {
      if (position.version !== version + 1 || !position.array.some((x, i) => x !== closed[i]))
        throw Error('Expected one upload per changed opening');
    }
    car.update({ doors: 0, traction: 0.5 });
    if (!detents.includes(3)) throw Error('Missing traction detent');
    if (buffers.some(b => b.position.array.some((x, i) => x !== b.closed[i])))
      throw Error('Door failed to return to the original vertices');
  } finally {
    vehicle.dispose();
  }
}
