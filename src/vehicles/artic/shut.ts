import * as T from 'three';
import { loosen, quiver } from '../shiver.js';

/** Updates before the doors are first drawn as one with the body, so that the first stop prepares nothing new. */
const SETTLE = 60;

type Shape = T.Mesh<T.BufferGeometry, T.Material>;
const isShape = (o: T.Object3D): o is Shape =>
  o instanceof T.Mesh && o.geometry instanceof T.BufferGeometry && !!o.geometry.index && o.material instanceof T.Material;

/** Put the shapes into one set of buffers, one after the other. Each keeps its own part of them. */
function share(shapes: Shape[]) {
  const whole = new T.BufferGeometry(),
    starts: number[] = [];
  const names = Object.keys(shapes[0].geometry.attributes);
  const vertices = shapes.reduce((n, { geometry: g }) => n + g.attributes.position.count, 0);
  for (const name of names) {
    const { array, itemSize, normalized } = shapes[0].geometry.attributes[name];
    const ArrayType = array instanceof Uint8Array ? Uint8Array : Float32Array;
    const all = new ArrayType(vertices * itemSize);
    let at = 0;
    for (const { geometry } of shapes) {
      const own = geometry.attributes[name];
      if (!own) throw Error('A door lacks ' + name);
      all.set(own.array, at);
      at += own.array.length;
    }
    whole.setAttribute(name, new T.BufferAttribute(all, itemSize, normalized));
  }
  const order: number[] = [];
  let first = 0;
  for (const { geometry: g } of shapes) {
    starts.push(order.length);
    for (const i of g.index!.array) order.push(first + i);
    first += g.attributes.position.count;
  }
  whole.setIndex(order);
  const box = (whole.boundingBox = new T.Box3());
  for (const [j, shape] of shapes.entries()) {
    const old = shape.geometry,
      part = new T.BufferGeometry();
    for (const name of names) part.setAttribute(name, whole.attributes[name]);
    part.setIndex(whole.index);
    part.setDrawRange(starts[j], old.index!.count);
    // Three would measure all of the buffer.
    old.computeBoundingSphere();
    old.computeBoundingBox();
    part.boundingSphere = old.boundingSphere;
    part.boundingBox = old.boundingBox;
    box.union(old.boundingBox!);
    shape.geometry = part;
    old.dispose();
  }
  whole.computeBoundingSphere();
  return { whole, doors: starts[1] };
}

/** Draw the shut doors of a body together with it. The leaves stand in groups
 * beside the shapes of `body`, and are shut when their groups are at its origin.
 * The body and leaves stay as they are for open doors and for shadows, in the
 * same buffers. Call the result after the doors have moved. */
export function joinShut(body: T.Object3D, leaves: T.Object3D[]) {
  join(body, leaves);
  return settling(body, leaves, loosen(body, 'door'));
}

/** The first half of `joinShut`, which a copy of the body then has as well. */
export function join(body: T.Object3D, leaves: T.Object3D[]) {
  for (const base of body.children.filter(isShape)) {
    const same = leaves.flatMap(leaf => leaf.children.filter(isShape).filter(o => o.material === base.material));
    if (!same.length) continue;
    const shapes = [base, ...same];
    const { whole: geometry, doors } = share(shapes),
      whole = new T.Mesh(geometry, base.material);
    whole.name = base.name;
    whole.renderOrder = base.renderOrder;
    whole.castShadow = base.castShadow;
    whole.receiveShadow = base.receiveShadow;
    whole.userData.joined = true;
    for (const o of shapes) o.userData.part = true;
    body.add(whole);
    // All leaves lie one after the other in the buffers, so while they tremble one more draw has all of them.
    const all = new T.BufferGeometry();
    for (const name in geometry.attributes) all.setAttribute(name, geometry.attributes[name]);
    all.setIndex(geometry.index);
    all.setDrawRange(doors, geometry.index!.count - doors);
    all.boundingBox = geometry.boundingBox;
    all.boundingSphere = geometry.boundingSphere;
    const loose = new T.Mesh(all, base.material);
    loose.name = base.name;
    loose.renderOrder = base.renderOrder;
    loose.castShadow = base.castShadow;
    loose.receiveShadow = base.receiveShadow;
    loose.userData.leaves = true;
    body.add(loose);
  }
}

/** Says after each move of the doors which of the shapes are drawn: the joined ones or their parts, or none if the whole body is not `shown`.
 * Shut leaves go in and out as `play` does. */
export function settling(body: T.Object3D, leaves: T.Object3D[], play?: T.Object3D) {
  const shapes = [body, ...leaves].flatMap(o => o.children.filter(isShape));
  const wholes = shapes.filter(o => o.userData.joined),
    loose = shapes.filter(o => o.userData.leaves),
    own = body.children.filter(isShape).filter(o => o.userData.part),
    parts = shapes.filter(o => o.userData.part),
    rest = shapes.filter(o => !o.userData.joined && !o.userData.part && !o.userData.leaves);
  const show = (shapes: Shape[], on: boolean) => {
    for (const o of shapes) o.layers.mask = on ? 1 : 0;
  };
  let calls = 0,
    was = true;
  function settle(shown = true) {
    const shut = ++calls > SETTLE && leaves.every(o => !o.position.x && !o.position.y && !o.position.z);
    const off = shut && play ? quiver(play) : 0;
    show(wholes, shut && !off && shown);
    show(parts, !shut && shown);
    show(loose, !!off && shown);
    if (off) {
      show(own, shown);
      for (const o of loose) o.position.x = off;
      // Leaves that are never joined, as on the street side, go along by themselves. Whoever calls has just put them in their place.
      if (!wholes.length) for (const leaf of leaves) leaf.position.x += off;
    }
    if (shown !== was) show(rest, shown);
    was = shown;
  }
  settle();
  return settle;
}
