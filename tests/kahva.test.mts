import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createValmet } from '../web/vehicles/valmet/index.js';
import type { CabSound } from '../web/vehicles/valmet/cab.js';
import { createDesk, type DeskCommand, type DeskSurfaceStage } from '../web/vehicles/desk/index.js';

const noop = () => {};
const ink = new Map<string,unknown>();
const context = new Proxy(
  {
    fillText(text:string) {
      ink.set(text, Reflect.get(this,'fillStyle'));
    },
  },
  { get: (obj:Record<PropertyKey,unknown>, key) => obj[key] ?? noop },
);
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>context})},configurable:true});

function fixture() {
  const sounds:Parameters<NonNullable<CabSound>>[] = [],
    actions:DeskCommand[] = [];
  const car = createValmet({ onCabSound: (...args) => sounds.push(args) });
  const camera = new T.PerspectiveCamera(66, 1.6, 0.07, 8000);
  car.group.position.set(182, 6, -430);
  car.sections[0].group.rotation.set(0.022, 0.48, 0, 'YXZ');
  car.group.updateMatrixWorld();
  car.cabView(camera);
  camera.updateMatrixWorld();
  const canvas = {
    title: '',
    style: {cursor:''},
    clientHeight: 900,
    removeAttribute: noop,
    setPointerCapture: noop,
    getBoundingClientRect: () => ({ width: 1440, height: 900, left: 30, top: 21 }),
  };
  const game:DeskSurfaceStage['game'] = { mode: 'drive', view: 'cab', paused:false, train: { direction: -1 } };
  const desk = createDesk(
    { game, camera, lens: {free:null}, display: { domElement: canvas }, fleet: { player: car } },
    (a) => actions.push(a),
  );
  const cabDesk=car.desk;
  assert.ok(cabDesk);
  const shape = car.group.getObjectByName('Cab interior');
  assert.ok(shape);
  const part = (key:typeof cabDesk.parts[number]['action']) => {
    assert.ok(cabDesk);
    const hit=cabDesk.parts.find(p=>p.action===key);
    assert.ok(hit);
    return hit;
  };
  const event = (key:Parameters<typeof part>[0], pointerId = 1) => {
    const { bounds } = part(key), v = bounds.getCenter(new T.Vector3());
    if (key === 'lever') v.y = bounds.max.y - 0.02;
    shape.localToWorld(v).project(camera);
    assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
    return {
      pointerId,
      pointerType: pointerId === 1 ? 'mouse' : 'touch',
      button: 0,
      buttons: 1,
      preventDefault: noop,
      timeStamp: 50,
      clientX: 30 + (v.x + 1) * 720,
      clientY: 21 + (1 - v.y) * 450,
    };
  }
  function sample() {
    const axes = { power: 0, brake: 0, emergency: false };
    desk.sample(axes);
    return axes;
  }
  return { game, car, desk, camera, part, event, sample, sounds, actions, cabDesk };
}

test('single cab on a turned and graded A section, held axes and release on pause', () => {
  const { game, car, desk, part, event, sample, actions, sounds } = fixture();
  for (const name of ['doors', 'bell', 'reverse', 'wiper'] as const) {
    const e = event(name, 2), rest = part(name).bounds.max.y;
    assert.equal(desk.down(e), true);
    sample();
    assert.equal(part(name).level, 1);
    if (name === 'doors' || name === 'bell') assert.ok(part(name).bounds.max.y < rest - 0.003);
    desk.up(e);
  }
  assert.deepEqual(actions, ['doors', 'bell', 'reverse', 'wiper']);
  assert.deepEqual(
    sounds.map((s) => s[1]),
    ['doors', 'bell', 'reverse', 'wiper'],
  );
  const e = event('lever');
  assert.ok(desk.down(e));
  desk.move({ ...e, clientY: e.clientY - 150 });
  assert.equal(sample().power, 1);
  assert.ok(sample().power === 1);
  car.update({ traction: 1 });
  assert.equal(part('lever').value, 1);
  const panic = event('emergency', 2);
  assert.ok(desk.down(panic));
  assert.equal(sample().emergency, true);
  car.update({ emergency: true });
  assert.equal(part('lever').value, -1);
  desk.up(panic);
  desk.move({ ...e, clientY: e.clientY + 150 });
  assert.equal(sample().brake, 1);
  game.paused = true;
  sample();
  game.paused = false;
  assert.equal(sample().brake, 0);
  car.update();
  assert.equal(part('lever').value, 0);
  car.dispose();
});

test('changing light repaints the dials once, then a moving needle reuses the scale', () => {
  const { car } = fixture();
  const print = car.group.getObjectByName('print');
  assert.ok(print instanceof T.Mesh && print.material.map instanceof T.CanvasTexture);
  const map = print.material.map;
  car.update({ night: 0 });
  const day = map.version;
  const light = car.group.getObjectByName('Valmet dial light');
  assert.ok(light && !light.visible);
  ink.clear();
  car.update({ night: 1 });
  assert.equal(map.version, day + 1);
  assert.ok(ink.has('km/h') && light.visible);
  car.update({ night: 1 });
  assert.equal(map.version, day + 1);
  ink.clear();
  car.update({ night: 1, speed: 8 });
  assert.equal(map.version, day + 2);
  assert.ok(!ink.has('km/h'));
  car.dispose();
});

test('effective effort, displayed side, interlock, reverse, sound edges and cached instruments', () => {
  const { car, part, sounds, camera } = fixture();
  const print=car.group.getObjectByName('print');
  assert.ok(print instanceof T.Mesh);
  const material:unknown=print.material;
  assert.ok(material instanceof T.MeshBasicMaterial || material instanceof T.MeshLambertMaterial);
  const map=material.map;
  assert.ok(map);
  const before = camera.position.clone();
  const state:Parameters<typeof car.update>[0] = {
    traction: 0.5,
    direction: -1,
    speed: -3,
    nextStop: 'Hakaniemi',
    clock: 18840,
    doors: 1,
    doorSide: -1,
  };
  car.update(state);
  assert.equal(part('lever').value, 0.5);
  assert.ok(ink.has('Hakaniemi') && ink.has('05:14') && ink.has('PER'));
  assert.ok(part('reverse').value < 0);
  car.cabView(camera);
  assert.ok(before.equals(camera.position));
  const version = map.version;
  car.update(state);
  assert.equal(map.version, version);
  assert.deepEqual(sounds, [['detent', 3]]);
  car.update({ ...state, doorSide: 1 });
  assert.equal(part('lever').value, 0);
  assert.equal(ink.get('OVET'), '#151d16');
  car.update({ traction: 1, interlock: 0.3 });
  assert.equal(part('lever').value, 0);
  car.update({ traction: 1, brake: 0.6 });
  assert.equal(part('lever').value, -0.6);
  car.update({ emergency: true });
  assert.equal(part('lever').value, -1);
  car.update();
  assert.equal(part('lever').value, 0);
  car.dispose();
  const low = createValmet({ detail: 'low' });
  assert.equal(low.desk, undefined);
  low.dispose();
});

test('15 and 60 Hz manual, automatic and parking strokes agree', () => {
  function run(hz:number) {
    const { car, part } = fixture();
    const arm = car.group.getObjectByName('Valmet wiper arm');
    assert.ok(arm);
    const trace:number[][] = [];
    for (let i = 0; i <= hz * 5; i++) {
      const time = i / hz;
      // The wipers follow the rain until the player switches them off, and later on.
      const wipers = time < 1 ? undefined : time >= 2 && time < 3;
      car.update({ time, wipers, weather: time < 2 ? 'rain' : 'clear', traction: time / 5 });
      if (i % (hz / 15) === 0) trace.push([arm.rotation.z, part('lever').value]);
    }
    car.dispose();
    return trace;
  }
  const trace = run(15);
  assert.deepEqual(trace, run(60));
  assert.ok(trace[10][0] > 0);
  assert.equal(trace[0][0], trace[28][0]);
  assert.ok(trace[40][0] > 0);
  assert.equal(trace[0][0], trace[trace.length-1][0]);
});
