import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createValmet } from '../web/valmet/index.js';
import { createDesk } from '../web/desk/index.js';

const noop = () => {};
const ink = new Map();
const context = new Proxy(
  {
    fillText(text) {
      ink.set(text, this.fillStyle);
    },
  },
  { get: (obj, key) => obj[key] ?? noop },
);
globalThis.document = { createElement: () => ({ getContext: () => context }) };

function fixture() {
  const sounds = [],
    actions = [];
  const car = createValmet({ onCabSound: (...args) => sounds.push(args) });
  const camera = new T.PerspectiveCamera(66, 1.6, 0.07, 8000);
  car.group.position.set(182, 6, -430);
  car.sections[0].group.rotation.set(0.022, 0.48, 0, 'YXZ');
  car.group.updateMatrixWorld();
  car.cabView(camera);
  camera.updateMatrixWorld();
  const canvas = {
    style: {},
    clientHeight: 900,
    removeAttribute: noop,
    setPointerCapture: noop,
    getBoundingClientRect: () => ({ width: 1440, height: 900, left: 30, top: 21 }),
  };
  const game = { mode: 'drive', view: 'cab', train: { direction: -1 } };
  const desk = createDesk(
    { game, camera, lens: {}, display: { domElement: canvas }, fleet: { player: car } },
    (a) => actions.push(a),
  );
  const part = (key) => car.desk.parts.find((p) => p.action === key);
  function event(key, pointerId = 1) {
    const v = key === 'lever' ? new T.Vector3(0, 0.168, 0) : new T.Vector3(0, 0, 0.018);
    part(key).mesh.localToWorld(v).project(camera);
    assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
    return {
      pointerId,
      pointerType: pointerId === 1 ? 'mouse' : 'touch',
      button: 0,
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
  return { game, car, desk, camera, part, event, sample, sounds, actions };
}

test('single cab on a turned and graded A section, held axes and release on pause', () => {
  const { game, car, desk, part, event, sample, actions, sounds } = fixture();
  for (const name of ['doors', 'bell', 'reverse', 'wiper']) {
    const e = event(name, 2);
    assert.equal(desk.down(e), true);
    sample();
    assert.ok(part(name).mesh.position.distanceTo(part(name).position) > 0.008);
    desk.up(e);
  }
  assert.deepEqual(actions, ['doors', 'bell', 'reverse']);
  assert.deepEqual(
    sounds.map((s) => s[1]),
    ['doors', 'bell', 'reverse', 'wiper'],
  );
  const e = event('lever');
  assert.ok(desk.down(e));
  desk.move({ ...e, clientY: e.clientY - 150 });
  assert.equal(sample().power, 1);
  assert.ok(part('lever').mesh.rotation.x < 0);
  const panic = event('emergency', 2);
  assert.ok(desk.down(panic));
  assert.equal(sample().emergency, true);
  assert.ok(part('lever').mesh.rotation.x > 0);
  desk.up(panic);
  desk.move({ ...e, clientY: e.clientY + 150 });
  assert.equal(sample().brake, 1);
  game.paused = true;
  sample();
  game.paused = false;
  assert.equal(sample().brake, 0);
  assert.equal(part('lever').value, 0);
  car.dispose();
});

test('effective effort, displayed side, interlock, reverse, sound edges and cached instruments', () => {
  const { car, part, sounds, camera } = fixture();
  const map = car.group.getObjectByName('print').material.map;
  const before = camera.position.clone();
  const state = {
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
  assert.ok(part('reverse').mesh.rotation.z < 0);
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
  function run(hz) {
    const { car, part } = fixture();
    const arm = car.group.getObjectByName('Valmet wiper arm');
    const trace = [];
    for (let i = 0; i <= hz * 5; i++) {
      const time = i / hz;
      if ([1, 2, 3].includes(time)) car.desk.press(part('wiper'));
      car.update({ time, weather: time < 2 ? 'rain' : 'clear', traction: time / 5 });
      if (i % (hz / 15) === 0) trace.push([arm.rotation.z, part('lever').mesh.rotation.x]);
    }
    car.dispose();
    return trace;
  }
  const trace = run(15);
  assert.deepEqual(trace, run(60));
  assert.ok(trace[10][0] > 0);
  assert.equal(trace[0][0], trace[28][0]);
  assert.ok(trace[40][0] > 0);
  assert.equal(trace[0][0], trace.at(-1)[0]);
});
