import {BufferAttribute,Group,Mesh,MeshPhongMaterial,Vector2} from 'three';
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

interface FixtureShader {
  uniforms:{trainState?:{value:Vector2}};
  vertexShader:string;
  fragmentShader:string;
}
function signature(group:Group,commands:unknown[][],shader:FixtureShader) {
  const h = createHash('sha256');
  h.update(JSON.stringify([commands, shader.vertexShader, shader.fragmentShader]));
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

test('Sm5 preserves print sheet, shader, geometry, door motion and stock lifetime', () => {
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
      const shader:FixtureShader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <opaque_fragment>' };
      // This shader-only callback is independent of the WebGL renderer.
      Reflect.apply(shell.material.onBeforeCompile,shell.material,[shader]);
      assert.equal(signature(train.group, fixture.commands, shader), ['12aae7213c504698ec330852c8cb58fa1c0f8294f2609d295f40ae98aeb9df1b', '6d3bfe5a21023fd42e3f8e3ebdb0ab6de9b7122791283129f6566322ed68c28b'][detail]);
      train.update({ night: 1.5, leading: false, doors: 1, side: -1 });
      assert.ok(shader.uniforms.trainState);
      assert.deepEqual(shader.uniforms.trainState.value.toArray(), [1, -1]);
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
