/** A run of numbers from 0 to 1 that is the same every time. */
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const unit = (x: number) => Math.max(0, Math.min(1, x));

/** Moves parameters towards a goal. The same goal twice asks for nothing, so it can be told in every frame. */
export function glider(c: BaseAudioContext) {
  const targets = new WeakMap<AudioParam, number>();
  return (param: AudioParam, value: number, tau = .045) => {
    if (targets.get(param) === value) return;
    targets.set(param, value);
    param.setTargetAtTime(value, c.currentTime, tau);
  };
}

interface Tuning {
  /** Length of the noise loop. */
  seconds: number;
  /** How slowly a running voice changes pitch, and the pitch it wakes up with. */
  slide: number;
  rest?: number;
  /** Rise of a single hit in seconds, and the share of it spent on the way to its last pitch. */
  attack: number;
  bend: number;
  /** Noise that is not the same on both sides, so that it stands around the ear and not in the middle of the head. */
  wide?: boolean;
}

/** Oscillators and filtered noise, which the sounds of the Metro and of a day from above are made of. */
export function createVoices(c: AudioContext, random: () => number, { seconds, slide, rest, attack, bend, wide }: Tuning) {
  const noise = c.createBuffer(wide ? 2 : 1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  for (let side = 0; side < (wide ? 2 : 1); side++) {
    const data = noise.getChannelData(side);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
  }

  const glide = glider(c);
  function bus(target: AudioNode, pan = 0, cutoff = 9000, q = -.5) {
    const input = c.createGain(), filter = c.createBiquadFilter(), output = c.createStereoPanner();
    filter.frequency.value = cutoff;
    filter.Q.value = q;
    output.pan.value = pan;
    input.connect(filter).connect(output).connect(target);
    return { input, output, cutoff: filter.frequency, pan: output.pan };
  }

  const sources = new Set<AudioScheduledSourceNode>(), hits = new Set<AudioScheduledSourceNode>();
  /** A tone, or a band of noise when q is set. Silent until its level is raised. */
  function source(sink: AudioNode, q: number, at: number, hz?: number) {
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(sink);
    let src: AudioScheduledSourceNode, pitch: AudioParam;
    if (q) {
      const band = c.createBiquadFilter(), loop = c.createBufferSource();
      band.type = 'bandpass';
      band.Q.value = q;
      loop.buffer = noise;
      loop.loop = true;
      loop.connect(band).connect(gain);
      loop.start(at, random() * noise.duration);
      src = loop;
      pitch = band.frequency;
    } else {
      const osc = c.createOscillator();
      osc.connect(gain);
      osc.start(at);
      src = osc;
      pitch = osc.frequency;
    }
    if (hz !== undefined) pitch.value = hz;
    sources.add(src);
    src.onended = () => {
      sources.delete(src);
      hits.delete(src);
      src.disconnect();
      gain.disconnect();
    };
    return { src, pitch, level: gain.gain };
  }
  /** A voice that runs all the time. Call it with a pitch and a level. */
  function layer(out: AudioNode, q = 0, pan = 0) {
    let sink = out;
    if (pan) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      p.connect(out);
      sink = p;
    }
    const { pitch, level } = source(sink, q, c.currentTime, rest);
    return (hz: number, volume: number) => {
      glide(pitch, hz, slide);
      glide(level, volume);
    };
  }
  /** One short sound. */
  function hit(out: AudioNode, hz: number, volume: number, duration: number, delay = 0, q = 0, end = hz) {
    const t = c.currentTime + delay, { src, pitch, level } = source(out, q, t, hz);
    pitch.setValueAtTime(hz, t);
    pitch.exponentialRampToValueAtTime(end, t + duration * bend);
    level.setValueAtTime(0, t);
    level.linearRampToValueAtTime(volume, t + attack);
    level.exponentialRampToValueAtTime(.00001, t + duration);
    hits.add(src);
    src.stop(t + duration);
  }
  /** One footstep: a dull heel and the sole on a floor that rings at `sole` Hz. No two are alike: weight, pitch and the way from heel to toe change with each. */
  function step(out: ReturnType<typeof bus>, foot: -1 | 1, run: number, sole: number) {
    const force = (1 + .35 * run) * (.68 + .56 * random()), ring = sole * (.88 + .24 * random()) * (1 + .035 * foot), roll = (.024 + .022 * random()) * (1 - .4 * run);
    glide(out.pan, foot * .21);
    hit(out.input, 119 + random() * 19, .046 * force, .16, 0, 0, 69);
    hit(out.input, ring, .15 * force, .19 + .09 * random(), roll, .8);
    // Now and then the sole drags a little as it leaves.
    if (random() < .16) hit(out.input, ring * 1.9, .045 * force, .12, roll + .13, .7, ring * 2.6);
  }
  /** Cut off every hit that still sounds. */
  function hush() {
    for (const src of hits) src.stop();
    hits.clear();
  }
  function dispose() {
    for (const src of sources) src.stop();
    sources.clear();
  }
  return { glide, bus, layer, hit, step, hush, dispose };
}
