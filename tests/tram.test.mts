import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferAttribute, Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, SRGBColorSpace, Vector3 } from 'three';
import { Route } from '../web/core/route.js';
import { createTrack, type TrackPaths } from '../web/town/track/index.js';
import { PANE, WINDSCREEN } from '../web/vehicles/saloon/glass.js';
import { centres, seats } from '../web/vehicles/saloon/layout.js';
import { createX34 } from '../web/vehicles/x34/index.js';
import { createTram } from '../web/vehicles/artic/index.js';
import { cameraInCar, loadOperatorMark, loadValmet, makeCar } from '../web/scene/fleet.js';

// Only stub the canvas drawing surface. Exercise the emitted kits, Three geometry and fleet loader.
const noop = () => {};
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement: () => ({
    getContext: () => new Proxy({ createLinearGradient: () => ({ addColorStop: noop }) }, {
      get: (target, key) => Reflect.get(target,key) ?? noop,
    }),
  }),
}});

test('both Artics leave room for boots above the raised footboard and the rubber mat', () => {
  for (const [car, floor] of [[createX34(), .36], [createTram(), .46]] as const) {
    const {group, length} = car.sections[0];
    group.updateWorldMatrix(true, true);
    for (const x of [-.11, .11]) {
      for (const [back, low, high] of [[1.02, .08, .12], [1.18, .004, .012]]) {
        const origin = group.localToWorld(new Vector3(x, 1.25, back - length / 2));
        const [hit] = new Raycaster(origin, new Vector3(0, -1, 0), 0, 1).intersectObject(group);
        const rise = 1.25 - hit.distance - floor;
        assert.ok(rise > low && rise < high, `at ${back} m from the nose, found ${rise} m above floor`);
      }
    }
    car.dispose();
  }
});

test('X54 saloon, door sides, cab displays and service atlas', () => {
  const car = createTram();
  const parent = new Group();
  parent.add(car.group);
  const named = (name:string) => car.group.getObjectsByProperty('name', name);
  const print=named('print')[0];
  assert.ok(print instanceof Mesh&&print.material instanceof MeshBasicMaterial&&print.material.map);
  const atlas=print.material.map;
  let disposed = 0;
  atlas.addEventListener('dispose', () => disposed++);
  try {
    assert.equal(car.livery, 'city');
    assert.equal(car.fleetNumber, 638);
    assert.deepEqual(car.seats.map(s => ({ ...s, z: centres[s.section] + s.z })), seats);
    assert.equal(atlas.colorSpace, SRGBColorSpace);
    const image:unknown=atlas.image;
    assert.ok(image&&typeof image==='object'&&'width' in image&&'height' in image);
    assert.deepEqual([image.width,image.height],[1024,512]);
    const version = atlas.version;
    const [front, back] = named('Wipers');
    assert.ok(front instanceof Mesh&&back instanceof Mesh);
    assert.equal(front.geometry, back.geometry);
    const blade = front.geometry.attributes.position;
    assert.ok(blade instanceof BufferAttribute);
    const parked = blade.array.slice();
    const right = named('right-leaf'), left = named('left-leaf');
    assert.equal(left.length, 8);
    assert.equal(right.length, 8);
    const state:Parameters<typeof car.update>[0] = { doors: 1, doorSide: 1, weather: 'rain', time: 0.4, line: '13', destination: 'Nihti' };
    car.update(state);
    assert.equal(atlas.version, version + 1);
    assert.notDeepEqual(blade.array, parked);
    assert.ok(right.every(o => Math.abs(o.position.x) === 0.111 && Math.abs(o.position.z) > 0.7));
    assert.ok(left.every(o => o.position.lengthSq() === 0));
    const moving = blade.version;
    car.update({ ...state, doorSide: -1, reverse: true });
    assert.equal(blade.version, moving);
    assert.equal(atlas.version, version + 1);
    const head=named('head')[0];
    assert.ok(head instanceof Mesh&&head.material instanceof MeshBasicMaterial);
    assert.equal(head.material.color.getHex(), 0xff2436);
    assert.ok(left.every(o => Math.abs(o.position.x) === 0.111));
    assert.ok(right.every(o => o.position.lengthSq() === 0));
    car.update();
    assert.deepEqual(blade.array, parked);
    assert.ok(left.every(o => o.position.lengthSq() === 0));
  } finally {
    car.dispose();
  }
  assert.equal(parent.children.length, 0);
  assert.equal(disposed, 1);
});

for (const detail of ['high', 'low'] as const) {
  test('Jokeri X54 indexed geometry and material batches at ' + detail + ' detail', () => {
    const car = createTram({ line: '15', detail });
    try {
      assert.equal(car.livery, 'jokeri');
      assert.equal(car.fleetNumber, 611);
      const surfaces = new Set();
      const controls = new Set<number>();
      const tint = new Color();
      let draws = 0, triangles = 0;
      car.group.traverse(o => {
        if (!(o instanceof Mesh) || !o.layers.mask) return;
        const { index, drawRange, attributes: { position, color, surfaceId, uv } } = o.geometry;
        draws++;
        assert.ok(index);
        triangles += Math.min(index.count, drawRange.count) / 3;
        assert.ok(position.array.every(Number.isFinite));
        if (o.name === 'print') assert.equal(uv.count, position.count);
        if (o.name !== 'paint') return;
        assert.equal(color.count, position.count);
        assert.equal(surfaceId.count, position.count);
        assert.ok(surfaceId.array instanceof Uint8Array);
        for (const id of surfaceId.array) surfaces.add(id);
        for (let i = 0; i < color.count; i++) {
          const hex = tint.fromBufferAttribute(color, i).getHex();
          if (hex !== 0xffbc22 && hex !== 0xad2417) continue;
          assert.equal(surfaceId.getX(i), 3, 'Stop controls are moulded plastic, not brushed steel');
          controls.add(hex);
        }
      });
      const high = detail === 'high';
      assert.deepEqual([draws, triangles, car.seats.length], high ? [85, 102048, 68] : [14, 16492, 0]);
      // Saloon and cab panes share the paint draw, with different views through the glass.
      assert.deepEqual(surfaces, new Set(high ? [0, 1, 2, 3, 4, 5] : [0, 1, PANE, WINDSCREEN]));
      if (high) assert.deepEqual(controls, new Set([0xffbc22, 0xad2417]));
      assert.equal(!!car.group.getObjectByName('glass'), high);
      assert.equal(!!car.group.getObjectByName('glow'), high);
    } finally {
      car.dispose();
    }
  });
}

test('fleet places both kits together on a grade and keeps the single cab fixed when reversing', async () => {
  const route = new Route('13-0', {
    line: '13', destination: 'Pasila', first: 0, last: 100, length: 100,
    points: [[0, 0, 0], [0, 1, -50], [0, 2, -100]], speed: [30, 30, 30],
    stops: [{ s: 0, side: 1, name: 'Nihti' }, { s: 100, side: 1, name: 'Pasila' }],
  });
  await loadValmet();
  const x54 = makeCar(route, 'high', 638, 'x54');
  const valmet = makeCar(route, 'high', 109, 'valmet');
  try {
    const eye = new PerspectiveCamera(), look = { yaw: 0, pitch: 0 };
    for (const car of [x54, valmet]) {
      const poses = car.pose(50, {s:50,speed:5,doors:0,doorSide:1,direction:1,traction:0,brake:0}, {
        time: 1, clock: 32400, weather: 'clear', night: 0, contactHeight: () => 5.85,
      });
      assert.equal(poses.length, car === x54 ? 5 : 3);
      cameraInCar(eye, car, 'cab', look);
      if (car === x54) {
        const card = car.group.getObjectByName('Shift card');
        assert.ok(card instanceof Mesh);
        card.updateWorldMatrix(true, false);
        const shown = () => {
          eye.updateProjectionMatrix();
          eye.updateMatrixWorld();
          Reflect.apply(card.onBeforeRender, card, [null, null, eye]);
          return card.geometry.drawRange.count > 0;
        };
        eye.fov = 66;
        eye.aspect = 1.6;
        assert.equal(shown(), false);
        eye.lookAt(card.localToWorld(card.geometry.boundingBox.getCenter(new Vector3())));
        assert.equal(shown(), true);
        cameraInCar(eye, car, 'cab', look);
      }
      const front = eye.position.clone();
      assert.ok(front.distanceTo(car.sections[0].group.localToWorld(car.driverEye.position.clone())) < 1e-8);
      cameraInCar(eye, car, 'cab', look, true);
      if (car === x54) assert.ok(eye.position.distanceTo(front) > 25);
      else assert.ok(eye.position.distanceTo(front) < 1e-8);
      const i = car.seats.length - 1, seat = car.seats[i];
      cameraInCar(eye, car, 'saloon', look, false, i);
      const local = car.sections[seat.section].group.worldToLocal(eye.position.clone());
      let expected:Vector3;
      if(car===x54)expected=new Vector3(seat.x,1.56,seat.z-.07*seat.facing);
      else{
        assert.ok('eyeY' in seat&&seat.yaw!==undefined);
        expected=new Vector3(seat.x-.055*Math.sin(seat.yaw),seat.eyeY,seat.z-.055*Math.cos(seat.yaw));
      }
      assert.ok(local.distanceTo(expected) < 1e-8, car.livery);
    }
  } finally {
    x54.dispose();
    valmet.dispose();
  }
});

test('public null decal and missing asset are optional, malformed records fail before Path2D', async t => {
  let payload:unknown = null;
  let ok = true;
  t.mock.method(globalThis, 'fetch', async (url:URL) => {
    assert.ok(url instanceof URL);
    assert.equal(url.href, new URL('../web/city/vehicle-mark.json', import.meta.url).href);
    return Response.json(payload,{status:ok?200:404});
  });
  assert.equal(await loadOperatorMark(), false);
  ok = false;
  assert.equal(await loadOperatorMark(), false);
  ok = true;
  for (payload of [
    false, {}, { width: 0, height: 0, path: 'M0 0' },
    { width: 268.34, height: 100, path: 3 }, { width: 1, height: 1, path: 'M0 0' },
  ]) await assert.rejects(loadOperatorMark(), /Invalid vehicle decal/);

  const expected={width:268.34,height:100,path:'M0 0L1 1'};
  payload=expected;
  const path=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class {
    constructor(value:unknown){assert.equal(value,expected.path);}
  }});
  try {
    assert.equal(await loadOperatorMark(), true);
  } finally {
    if(path)Object.defineProperty(globalThis,'Path2D',path);
    else Reflect.deleteProperty(globalThis,'Path2D');
  }
});

test('returning to a streamed stop refreshes live departures even at the same clock time', () => {
  const key = '12-0';
  const stop = {code:'H0342', s:20, side:1} as const;
  const route = new Route(key, {
    length:40, first:0, last:40, speed:Array<number>(41).fill(25), stops:[stop],
    points:Array.from({length:41}, (_,x) => [x,0,0]),
  });
  const paths:TrackPaths = {platforms:[{
    ...stop, name:'Rautatientori', track:key, start:0, end:40, width:2.45,
    points:Array.from({length:41}, (_,x) => [x,0,0,1,0]),
  }]};
  const calls:string[] = [];
  const track = createTrack({[key]:route}, paths, {nextAt(code) { calls.push(code); return []; }});
  const camera = new PerspectiveCamera();
  track.prepare(camera.position,0)
  assert.equal(track.furniture.some(row=>row.fixture),false)
  track.prepare(camera.position,Infinity)
  assert.ok(track.furniture[0].fixture)
  assert.equal(track.furniture[0].fixture.group.visible,false)
  assert.deepEqual(calls,[])
  for (const z of [0,0,400,0]) {
    camera.position.set(20,0,z);
    track.update(camera, {night:0, weather:'clear', season:'summer', time:46800});
  }
  assert.deepEqual(calls, ['H0342','H0342']);
  track.furniture[0].fixture?.dispose();
});
