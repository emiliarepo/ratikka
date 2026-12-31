import { createMetroSound, type MetroSoundFrame } from '../../src/audio/metro/index.js';
import { metroService } from '../../src/travel/metro/service.js';
import { MetroTrack } from '../../src/travel/metro/track.js';
import { readMetro } from '../../src/travel/metro/data.js';
import { createSoundscape } from '../../src/audio/index.js';

export async function speechCheck(next: string) {
  const c = new AudioContext(),
    effects = c.createGain(),
    speech = c.createGain(),
    captions: (string | null)[] = [];
  const meter = c.createAnalyser();
  speech.connect(meter);
  const sound = createMetroSound(c, effects, speech, (line) => captions.push(line));
  const frame: MetroSoundFrame = {
    stock: 'M300',
    view: 'cab',
    speed: 6,
    clock: 12,
    dt: 1 / 15,
    doors: 0,
    distance: 0,
    station: 0,
    pan: 0,
    calls: true,
    next,
    acceleration: 0,
  };
  await c.resume();
  sound.update(frame);
  await new Promise((resolve) => setTimeout(resolve, 500));
  sound.update({ ...frame, clock: 16 });
  for (let i = 0; i < 50 && !captions.length; i++) await new Promise((resolve) => setTimeout(resolve, 50));
  const samples = new Float32Array(meter.fftSize);
  let peak = 0;
  for (let i = 0; i < 30; i++) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    meter.getFloatTimeDomainData(samples);
    for (const x of samples) peak = Math.max(peak, Math.abs(x));
  }
  if (!(peak > 0.01 && peak < 1)) throw Error('Missing or clipped speech: ' + peak);
  sound.silence();
  sound.update({ ...frame, clock: 16 });
  sound.update({ ...frame, clock: 17 });
  await new Promise((resolve) => setTimeout(resolve, 250));
  sound.reset();
  sound.dispose();
  sound.dispose();
  sound.update(frame);
  if (c.state !== 'running') throw Error('Host lost its audio context');
  await c.close();
  return captions;
}

export async function render(pack: unknown, mode: 'metro' | 'tram' | 'platform' | 'cab', hz: number) {
  const route = metroService(readMetro(pack)).routes[0],
    run = route.runs[0];
  // Compare the same departure and arrival even when the line grows at either end.
  const from = route.stops.findIndex((s) => s.station === '1000102');
  if (from < 0 || route.stops[from + 1]?.station !== '1000103') throw Error('Missing Kamppi to Rautatientori leg');
  const track = new MetroTrack(route.direction, route.stations),
    rate = 48000,
    start = run.calls[from].depart - 4,
    duration = run.calls[from + 1].depart - start + 4;
  const c = new OfflineAudioContext(2, rate * duration, rate);
  const effects = c.createGain();
  effects.connect(c.destination);
  const ctx = new Proxy(c, {
    get(t, k) {
      if (k === 'resume' || k === 'close') return async () => {};
      const v = Reflect.get(t, k);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  const original = window.AudioContext;
  window.AudioContext = new Proxy(original, { construct: () => ctx });
  const tram = mode === 'tram' ? createSoundscape() : undefined;
  await tram?.start();
  window.AudioContext = original;
  const metro = tram
    ? undefined
    : createMetroSound(ctx as unknown as AudioContext, effects, c.createGain(), () => {});
  let pending = c.suspend(0.001),
    speed = 0;
  const rendered = c.startRendering();
  for (let i = 0; i < duration * hz; i++) {
    await pending;
    const t = i / hz,
      clock = start + t,
      p = route.sample(run, clock, 0);
    const acceleration = (p.speed - speed) * hz;
    speed = p.speed;
    const a = route.pose(p.s - 5),
      b = route.pose(p.s + 5);
    const curvature = Math.hypot(a.tx - b.tx, a.tz - b.tz) / 10;
    const offset = p.s - route.stops[from + 1].s;
    const distance = Math.max(0, Math.abs(offset) - 44);
    const station =
      1 - Math.min(1, Math.max(0, (Math.min(Math.abs(offset), p.s - route.stops[from].s) - 48) / 75));
    const view = mode === 'platform' || mode === 'cab' ? mode : 'saloon';
    effects.gain.value = t >= duration - 4 && t < duration - 3 ? 0 : 1;
    if (t >= duration - 1) metro?.dispose();
    else if (t >= duration - 2) metro?.silence();
    else {
      metro?.update({
        clock,
        dt: 1 / hz,
        stock: 'M300',
        track,
        s: p.s,
        ear: view === 'platform' ? route.stops[from + 1].s : p.s,
        view,
        speed,
        acceleration,
        curvature,
        doors: p.doors,
        station: view === 'platform' ? 1 : station,
        distance,
        pan: Math.tanh(offset / 40),
        calls: false,
      });
    }
    tram?.update({
      time: clock,
      dt: 1 / hz,
      stock: 'x54',
      speed,
      traction: Math.max(0, acceleration / 1.2),
      brake: Math.max(0, -acceleration / 1.2),
      curvature,
      doors: p.doors,
      view: 'saloon',
    });
    if (i + 1 < duration * hz) pending = c.suspend((i + 1) / hz);
    await c.resume();
  }
  const audio = await rendered;
  await tram?.dispose();
  let peak = 0;
  const rms = [],
    channels = [audio.getChannelData(0), audio.getChannelData(1)];
  for (let i = 0; i < duration; i++) {
    let sum = 0;
    for (const channel of channels)
      for (const x of channel.subarray(i * rate, (i + 1) * rate)) {
        peak = Math.max(peak, Math.abs(x));
        sum += x * x;
      }
    rms.push(Math.round(10 * Math.log10(sum / (2 * rate) + 1e-14)));
  }
  const clips = [];
  for (const [begin, end] of hz === 60 && mode !== 'tram'
    ? [
        [0, 14],
        [28, 32],
        [duration - 22, duration - 4],
      ]
    : []) {
    const pcm = new Int16Array((end - begin) * rate * 2);
    for (let i = 0; i < pcm.length; i++) pcm[i] = channels[i % 2][begin * rate + (i >> 1)] * 32767;
    const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 24000)
      clips.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24000))));
  }
  return { peak, rms, clips, rate };
}
