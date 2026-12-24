import {BufferAttribute,Group,Mesh,MeshPhongMaterial} from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createTrain } from '../web/vehicles/commuter/index.js';

function printSheet() {
  const commands:unknown[][] = [];
  const ctx = new Proxy({}, {
    set(_, key, value) { commands.push([key, value]); return true; },
    get(_, key) {
      return (...args:unknown[]) => {
        commands.push([key, ...args]);
        if (key === 'createLinearGradient')
          return { addColorStop: (...stops:unknown[]) => commands.push(['stop', ...stops]) };
      };
    },
  });
  return { commands, document: { createElement: () => ({ getContext: () => ctx }) } };
}

function signature(group:Group,commands:unknown[][]) {
  const h = createHash('sha256');
  h.update(JSON.stringify(commands));
  for (const child of group.children) {
    assert.ok(child instanceof Mesh);
    const { geometry, material, receiveShadow } = child;
    assert.ok(material instanceof MeshPhongMaterial&&material.map);
    h.update(JSON.stringify([material.type, material.shininess, material.side,
      material.map.colorSpace, material.map.anisotropy, receiveShadow]));
    for (const attr of [...Object.values(geometry.attributes), geometry.index]) {
      assert.ok(attr instanceof BufferAttribute);
      const {array}=attr;
      h.update(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
    }
  }
  return h.digest('hex');
}

test('Sm5 preserves print sheet, geometry, door motion and stock lifetime', () => {
  const fixture = printSheet();
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:fixture.document});
  const trains:ReturnType<typeof createTrain>[] = [];
  try {
    for (const detail of [0, 1]) {
      fixture.commands.length = 0;
      const train = createTrain({ line: 'P', destination: 'Helsinki', number: 31, detail });
      trains.push(train);
      const shell = train.group.children[0];
      assert.ok(shell instanceof Mesh&&shell.material instanceof MeshPhongMaterial);
      assert.equal(signature(train.group, fixture.commands), ['3d7c2be2db15d014a77b35d4ce1c14e13ab0c4ce7a564a3c8ee07beacbbf7baf', 'fd24d356daa856a23e2c0681939be8b7009d75aeea70ec8c00dac289327e386a'][detail]);
      train.update({ night: 1.5, leading: false, doors: 1, side: -1 });
      assert.deepEqual(Reflect.get(shell.material,'state').value.toArray(), [1, -1]);
      const position = train.group.children.slice(1).map(door => door.position.toArray());
      assert.deepEqual(position, [[-.109,0,-.681],[-.109,0,.681],[0,0,-0],[0,0,0]]);
      train.update({ side: 1, doors: .5 });
      assert.deepEqual(train.group.children.slice(1).map(door => Math.sign(door.position.x)), [-0,-0,1,1]);
      const twin = createTrain({ detail });
      trains.push(twin);
      const twinShell=twin.group.children[0];
      assert.ok(twinShell instanceof Mesh);
      assert.equal(twinShell.geometry, shell.geometry);
      let releases = 0;
      shell.geometry.addEventListener('dispose', () => releases++);
      train.dispose();
      train.dispose();
      assert.equal(releases, 0);
      twin.dispose();
      assert.equal(releases, 1);
    }
  } finally {
    for (const train of trains) train.dispose();
    if(original)Object.defineProperty(globalThis,'document',original);
    else Reflect.deleteProperty(globalThis,'document');
  }
});
