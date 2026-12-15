import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { metroCues, stationCodes, type MetroSoundFrame } from '../web/metro/sound/cues.js';
import { readMetro } from '../web/metro/data.js';
import { metroService, week } from '../web/metro/service.js';

const base: MetroSoundFrame = {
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

test('match the Finnish station name even when the code comes from a tram', () => {
  const stops = [
    { fi: 'Aalto-yliopisto (M)', sv: 'Aalto-univ. (M)', codes: ['E0772'] },
    { fi: 'Ruoholahti', sv: 'Gräsviken', codes: ['H0014','H0015'] },
    { fi: 'Hakaniemi', sv: 'Hagnäs', codes: ['H0251','H0022','H0023'] },
    { fi: 'Kamppi', sv: 'Kampen', codes: ['H0017'] },
    { fi: 'Rautatientori', sv: 'Järnvägstorget', codes: ['H0342'] },
    { fi: 'Helsingin yliopisto', sv: 'H:fors universitet', codes: ['H0021'] },
  ];
  assert.deepEqual(
    [...stationCodes({ stops })],
    [
      ['1000101', 'H0014'],
      ['1000102', 'H0017'],
      ['1000103', 'H0342'],
      ['1000104', 'H0021'],
      ['1000105', 'H0251'],
    ],
  );
  assert.equal(stationCodes({ stops: stops.slice(0, 1) }).size, 0);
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
  { skip: !existsSync(path) },
  () => {
    const data = readMetro(JSON.parse(gunzipSync(readFileSync(path)).toString()));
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
            next: stop === undefined ? route.stops[next].station : undefined,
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
        for (const stop of route.stops.slice(1)) expected.push('start', stop.station, 'warn', 'close');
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
