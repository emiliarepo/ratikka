import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createSoundscape } from '../web/audio/index.js';
import { createMetroSound } from '../web/audio/metro/index.js';
import { metroCues, type MetroSoundFrame } from '../web/audio/metro/cues.js';
import { MetroTrack, type Line } from '../web/travel/metro/track.js';
import { readMetro } from '../web/travel/metro/data.js';
import { metroService, week } from '../web/travel/metro/service.js';
import { geometry, geometryDir } from './fixtures/metro-geometry.mjs';

test('Metro entry and market frames can keep running after audio startup fails', async t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'AudioContext', descriptor);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });
  Reflect.deleteProperty(globalThis, 'AudioContext');
  const absent = createSoundscape();
  await assert.rejects(absent.start());
  assert.equal(absent.context(), undefined);

  let attempts = 0;
  class Unavailable {
    constructor() {
      attempts++;
      throw new Error('No audio device');
    }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Unavailable });
  const sound = createSoundscape();
  await assert.rejects(sound.start());
  for (let frame = 0; frame < 60; frame++) {
    sound.update({ view: 'walk', dt: 1 / 60 });
    assert.equal(sound.context(), undefined);
  }
  assert.equal(attempts, 1);
  assert.equal(sound.speaking(1), undefined);
  await assert.rejects(sound.start());
  assert.equal(attempts, 2);
  await sound.dispose();
});

test('steps in a station sound with no train near, one side after the other', () => {
  const param = () => ({ value: 0, peak: 0,
    setTargetAtTime(v: number) { this.value = v; },
    setValueAtTime() {},
    linearRampToValueAtTime(v: number) { this.peak = v; },
    exponentialRampToValueAtTime() {} });
  class Node {
    to: Node[] = [];
    gain = param(); pan = param(); frequency = param(); Q = param();
    buffer: unknown; loop = false; until = Infinity; onended: unknown;
    connect(node: Node) { this.to.push(node); return node; }
    disconnect() { this.to = []; }
    start() {}
    stop(at = 0) { this.until = at; }
  }
  const made: Node[] = [], node = () => { const n = new Node(); made.push(n); return n; };
  const context = { sampleRate: 100, currentTime: 0, createGain: node, createBiquadFilter: node, createStereoPanner: node,
    createConvolver: node, createOscillator: node, createBufferSource: node,
    createBuffer: (_: number, length: number) => ({ duration: 1, getChannelData: () => new Float32Array(length) }) };
  const effects = new Node(), speech = new Node();
  const sound = createMetroSound(context as unknown as AudioContext, effects as unknown as AudioNode, speech as unknown as AudioNode, () => {});
  sound.silence();
  const loud: number[] = [], sides: number[] = [];
  for (const [foot, run] of [[-1, 0], [1, 1]] as const) {
    const before = made.length;
    sound.step(foot, run);
    const hits = made.slice(before);
    loud.push(Math.max(...hits.map(n => n.gain.peak)));
    // The way out does not pass the mix that a silent hall turns down.
    const out = hits.find(n => n.gain.peak)!.to[0].to[0].to[0];
    assert.ok(out.to.includes(effects));
    sides.push(Math.sign(out.pan.value));
  }
  assert.deepEqual(sides, [-1, 1]);
  assert.ok(loud[0] > 0 && loud[1] > loud[0]);
  sound.dispose();
  const count = made.length;
  sound.step(1, 0);
  assert.equal(made.length, count);
});

const base: MetroSoundFrame = {
  stock: 'M300',
  view: 'saloon',
  clock: 0,
  dt: 1 / 60,
  speed: 5,
  doors: 0,
  station: 1,
  distance: 0,
  pan: 0,
  calls: true,
  acceleration: 0,
  next: '1000103',
};

test('the sound cue keeps the actual direction-specific platform code', () => {
  for (const code of ['H0010', 'H0011', 'H0018', 'H0019', 'H9976']) {
    const cues = metroCues();
    cues.update({ ...base, next: code });
    assert.equal(cues.update({ ...base, next: code, clock: 4 })?.call, code);
  }
});

test('no replay after a pause, muted leg, platform visit or brief encounter', () => {
  const cues = metroCues();
  cues.update(base);
  assert.equal(cues.update({ ...base, clock: 3.9 })?.call, undefined);
  assert.equal(cues.update({ ...base, clock: 4 })?.call, base.next);
  assert.equal(cues.update({ ...base, clock: 4 }), undefined);
  assert.equal(cues.update({ ...base, clock: 9 })?.call, undefined);
  for (const settings of [{ calls: false }, { view: 'platform' }, { muted: true }] as const) {
    cues.reset();
    cues.update({ ...base, ...settings });
    assert.equal(cues.update({ ...base, ...settings, clock: 5 })?.call, undefined);
    assert.equal(cues.update({ ...base, clock: 6 })?.call, undefined);
  }
  cues.reset();
  cues.update(base);
  cues.update({ ...base, next: undefined, clock: 2 });
  assert.equal(cues.update({ ...base, clock: 5 })?.call, undefined);
  assert.equal(cues.update({ ...base, clock: 9 })?.call, base.next);
});

const path = process.env.METRO_FILE ?? 'web/city/metro.rc';
test(
  'each scheduled leg calls once and each dwell has one warning before the latch',
  { skip: !geometryDir && !existsSync(path) },
  () => {
    const data = geometryDir ? geometry([]).data : readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()));
    for (const route of metroService(data).routes)
      for (const hz of [15, 60]) {
        const cues = metroCues(),
          run = route.runs[0],
          events: string[] = [];
        for (let i = 0; i <= (run.calls.at(-1)!.depart - run.calls[0].arrive) * hz; i++) {
          const clock = week + run.calls[0].arrive + i / hz;
          const { speed, doors, next, stop } = route.sample(run, clock, week);
          const event = cues.update({
            ...base,
            clock,
            dt: 1 / hz,
            speed,
            doors,
            next: stop === undefined ? route.stops[next].code : undefined,
          });
          if (event?.warn) {
            assert.equal(doors, 1);
            events.push('warn');
          }
          if (event?.close) events.push('close');
          if (event?.start) events.push('start');
          if (event?.call) events.push(event.call);
        }
        const expected = ['warn', 'close'];
        for (const stop of route.stops.slice(1)) expected.push('start', stop.code, 'warn', 'close');
        assert.deepEqual(events, expected);
      }
  },
);

test('boarding with doors open still gives a single warning during closure', () => {
  const cues = metroCues();
  const frame = { ...base, speed: 0, next: undefined, doors: 1 };
  cues.update(frame);
  assert.ok(cues.update({ ...frame, clock: 0.1, doors: 0.95 })?.warn);
  assert.equal(cues.update({ ...frame, clock: 0.2, doors: 0.88 })?.warn, false);
});

test('a driver can hold the doors open beyond the scheduled departure', () => {
  const cues = metroCues();
  const frame = { ...base, speed: 0, next: undefined, manualDoors: true };
  for (let i = 0; i < 20 * 60; i++) {
    const clock = i / 60;
    assert.equal(cues.update({ ...frame, clock, doors: Math.min(1, clock / 1.35) })?.warn, false);
  }
  assert.ok(cues.update({ ...frame, clock: 20, doors: 0.98 })?.warn);
});

test('the track of the Metro has places that sound different, and the same ones on every ride', () => {
  // Two stops in the rock, a narrow and a wide one, and then one in the open.
  const line: Line = { id: 0, bore: [0, 3000], surface: [3000, 5000], stops: [
    { station: 'narrow', code: '', stopId: '', side: 'left', s: 700 },
    { station: 'wide', code: '', stopId: '', side: 'left', s: 1900 },
    { station: 'open', code: '', stopId: '', side: 'left', s: 4000 }] };
  const platform = (width: number): [number, number, number][] => [[0, 0, 0], [100, 0, 0], [100, 0, width], [0, 0, width]];
  const stations = [{ id: 'narrow', platform: platform(10) }, { id: 'wide', platform: platform(34) }, { id: 'open', platform: platform(34) }];
  const track = new MetroTrack(line, stations), again = new MetroTrack(line, stations);
  assert.ok(track.room(1900).seconds > track.room(700).seconds + 1);
  assert.ok(track.room(4000).seconds < track.room(700).seconds);
  assert.equal(track.room(1900).walls, 0);
  assert.equal(track.room(3500).walls, 0);
  assert.ok(track.room(4000).hall < track.room(1900).hall);
  const rough: number[] = [];
  for (let s = 0; s < 5000; s += 20) {
    assert.deepEqual(track.rail(s), again.rail(s));
    rough.push(track.rail(s).rough);
  }
  // Real trains move by 2 to 4 dB while they simply drive on.
  assert.ok(Math.max(...rough) - Math.min(...rough) > 5);
  assert.ok(track.rail(1200, .004).rough > track.rail(1200).rough + 1);
});
