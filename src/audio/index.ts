import type {Rave} from '../life/encounters/popups.js';
import type {WorkSound} from '../vehicles/workcars/index.js';
import type {PassingSound} from '../vehicles/long-distance/index.js';
import {createSpeech} from './speech.js';

export type TramVoice = 'sm5' | 'sm7' | 'x34' | 'x54' | 'valmet' | 'sparakoff';

export type Antic = 'ticket' | 'launch' | 'splash' | 'thump' | 'sweep' | 'sand' | 'radio' | 'engine' | 'warning' | 'loyly' | 'gull' | 'tap' | 'gulp';
export interface SoundFrame {
  stock?: TramVoice;
  view?: 'cab' | 'saloon' | 'walk' | 'exterior';
  weather?: 'clear' | 'clouds' | 'rain' | 'snow' | 'overcast' | 'mist';
  time?: number;
  dt?: number;
  speed?: number;
  traction?: number;
  brake?: number;
  curvature?: number;
  doors?: number;
  walking?: number;
  distance?: number;
  bridge?: boolean;
  hour?: number;
  wind?: number;
  volume?: number;
  muted?: boolean;
  watery?: number;
  city?: number;
  work?: WorkSound;
  passing?: PassingSound;
  rave?: {set: Rave['set']; distance: number; pan: number};
}

interface Motion {
  time: number;
  doors: number;
  direction: number;
  engaged: boolean;
}

// All sources live in one gesture-created context. Simulation distance drives
// impacts, while the audio clock handles sub-frame attacks and ringing tails.
const unit = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (x: number, a: number, b: number) => {
  const u = unit((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

export function createSoundscape(onCaption: (line: string | null) => void = () => {}) {
  let ctx: AudioContext | undefined, mix: ReturnType<typeof build> | undefined;
  let closed = false, unavailable = false, paused = false, silent = false;
  let stock: TramVoice = 'x54', pauseId = 0;
  let previous: Motion | undefined;
  let lastBell = -Infinity, nextBird = 9, joint = 17, axle = 0, stride = 0, side = 1;
  let seed = 612;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function build(c: AudioContext) {
    const master = c.createGain();
    master.gain.value = 0;
    // A soft knee catches overlapping transients before the destination.
    const guard = c.createDynamicsCompressor();
    guard.threshold.value = -10;
    guard.knee.value = 6;
    guard.ratio.value = 10;
    guard.attack.value = .002;
    guard.release.value = .16;
    master.connect(guard).connect(c.destination);
    const voice = c.createGain();
    voice.gain.value = 0;
    voice.connect(guard);
    const speech = createSpeech(c, voice, onCaption);

    function bus(pan = 0, target = master) {
      const input = c.createGain(), filter = c.createBiquadFilter(), p = c.createStereoPanner();
      filter.frequency.value = 9000;
      filter.Q.value = -.5;
      p.pan.value = pan;
      input.connect(filter).connect(p).connect(target);
      return { input, cutoff: filter.frequency, pan: p.pan };
    }
    const car = bus(), street = bus(), entry = bus(.36), ground = bus();
    const birds = bus(), curve = bus(0, car.input);
    const noise = c.createBuffer(1, Math.ceil(c.sampleRate * 4.7), c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;

    function source(q: number, frequency: number, start: number, sink: AudioNode): [AudioScheduledSourceNode, AudioParam] {
      if (!q) {
        const osc = c.createOscillator();
        osc.frequency.value = frequency;
        osc.connect(sink);
        osc.start(start);
        return [osc, osc.frequency];
      }
      const src = c.createBufferSource(), band = c.createBiquadFilter();
      src.buffer = noise;
      src.loop = true;
      band.type = 'bandpass';
      band.Q.value = q;
      band.frequency.value = frequency;
      src.connect(band).connect(sink);
      src.start(start, random() * noise.duration);
      return [src, band.frequency];
    }

    // Avoid re-queuing identical automation every frame.
    const targets = new WeakMap<AudioParam, number>();
    function glide(param: AudioParam, value: number, tau = .045) {
      if (targets.get(param) === value) return;
      targets.set(param, value);
      param.setTargetAtTime(value, c.currentTime, tau);
    }
    function layer(out: ReturnType<typeof bus>, q = 0, pan = 0) {
      const gain = c.createGain();
      gain.gain.value = 0;
      if (pan) {
        const p = c.createStereoPanner();
        p.pan.value = pan;
        gain.connect(p).connect(out.input);
      } else gain.connect(out.input);
      const [, pitch] = source(q, 100, c.currentTime, gain);
      return (hz: number, level: number) => {
        glide(pitch, hz, .025);
        glide(gain.gain, level);
      };
    }
    function hit(out: ReturnType<typeof bus>, hz: number, level: number, duration: number, delay = 0, q = 0, end = hz, attack = .004) {
      if (silent || paused || level < .0001) return;
      const t = c.currentTime + delay, gain = c.createGain();
      gain.connect(out.input);
      const [src, pitch] = source(q, hz, t, gain);
      pitch.setValueAtTime(hz, t);
      if (out === birds) {
        pitch.exponentialRampToValueAtTime(hz * 1.21, t + attack);
        pitch.exponentialRampToValueAtTime(hz * 1.17, t + attack + .055);
      }
      pitch.exponentialRampToValueAtTime(end, t + duration * .7);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + attack);
      gain.gain.exponentialRampToValueAtTime(.00001, t + duration);
      src.stop(t + duration);
      src.onended = () => { src.disconnect(); gain.disconnect(); };
    }
    const fan = layer(car, .75), floor = layer(car, 1.7), rail = layer(car, .65);
    const gear = layer(car), motor = layer(car), low = layer(car), high = layer(car);
    const flange = layer(curve, 24), ring = layer(curve), slide = layer(entry, 1), servo = layer(entry);
    const windL = layer(street, .7, -.74), windR = layer(street, .7, .74);
    const rainL = layer(street, .55, -.62), rainR = layer(street, .55, .62);
    const wash = layer(street, .9, -.4), traffic = layer(street, .9, .45);

    let garden: ReturnType<typeof bus> | undefined;
    let active: {set:Rave['set']; request:AbortController; source?:AudioBufferSourceNode} | undefined;
    function leaveStage() {
      if (!active) return;
      active.request.abort();
      active.source?.stop(c.currentTime + .18);
      active = undefined;
      if (garden) glide(garden.input.gain, 0, .025);
    }
    async function playSet(set:Rave['set'], target:GainNode) {
      const request = new AbortController();
      active = {set, request};
      try {
        const response = await fetch(new URL('./raves/' + set + '.mp3', import.meta.url), {signal:request.signal});
        if (!response.ok) throw Error('Rave audio ' + response.status);
        const buffer = await c.decodeAudioData(await response.arrayBuffer());
        if (request.signal.aborted) return;
        const source = c.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(target);
        source.onended = () => source.disconnect();
        active.source = source;
        source.start();
      } catch (error) {
        // Keep a failed booking silent until the next visit instead of fetching every frame.
        if (!request.signal.aborted) console.warn('Cannot play ' + set, error);
      }
    }
    function music(cue?: SoundFrame['rave'], outside = 1) {
      if (!cue || cue.distance >= 145) return leaveStage();
      if (!garden) {
        garden = bus(cue.pan);
        garden.input.gain.value = 0;
      }
      const {distance, pan, set} = cue;
      if (active?.set !== set) {
        leaveStage();
        void playSet(set, garden.input);
      }
      const near = (1 - ramp(distance, 85, 145)) / (1 + (distance / 38) ** 2);
      glide(garden.input.gain, 1.25 * near * outside, .07);
      glide(garden.cutoff, 480 + 15500 * Math.sqrt(near) * outside);
      glide(garden.pan, pan);
    }

    // A maintenance car gets its own voices, made when the first one comes near.
    let crew: {out: ReturnType<typeof bus>; voices: ReturnType<typeof layer>[]} | undefined;
    function worksite(cue: WorkSound | undefined, time: number, outside: number) {
      if (!cue) {
        if (crew) glide(crew.out.input.gain, 0, .2);
        return;
      }
      if (!crew) {
        const out = bus(cue.pan);
        out.input.gain.value = 0;
        crew = { out, voices: [layer(out), layer(out), layer(out, .8), layer(out, 1.1), layer(out, 7)] };
      }
      const { out, voices: [motor, gear, roll, tool, edge] } = crew;
      const { stock: car, working, speed, distance, pan } = cue;
      const near = 1 / (1 + (distance / 11) ** 1.35), on = working ? 1 : 0, v = unit(speed / 12);
      glide(out.input.gain, near * outside * (car === 'sf50' ? .65 : 1), .07);
      glide(out.cutoff, 700 + 11000 * near * outside);
      glide(out.pan, pan * .85);
      const wobble = Math.sin(time * 9.1) * Math.sin(time * 5.3);
      roll(140 + 30 * speed, .3 * Math.sqrt(v));
      if (car === 'harja') {
        // Old tram motors growl, and the bristles thrash slowly.
        motor(52 + 7 * speed, .05 * v + .018);
        gear(118 + 31 * speed, .03 * v);
        tool(1250 + 260 * wobble, .75 * on);
        edge(410, .22 * on * (1 + .5 * wobble));
      } else if (car === 'sf50' && cue.job === 'grind') {
        motor(98, .035);
        gear(196 + 9 * speed, .016);
        tool(3100 + 420 * wobble, .55 * on);
        edge(1880 + 90 * wobble, .9 * on * (1 + .35 * wobble));
      } else if (car === 'sf50') {
        motor(98, .035);
        gear(147 + 6 * speed, .024 * on);
        tool(1900 + 300 * wobble, .95 * on);
        edge(620, .2 * on);
      } else {
        motor(42 + 13 * speed, .035 * v + .008);
        gear(61 + 40 * speed, .013 * v);
        tool(5200, .2 * on);
        edge(300, .18);
      }
    }

    // A long-distance train is a wall of air, the roar of its wheels and a high edge of steel.
    let express: {out: ReturnType<typeof bus>; voices: ReturnType<typeof layer>[]} | undefined;
    function passage(cue: PassingSound | undefined, time: number, outside: number) {
      if (!cue) {
        if (express) glide(express.out.input.gain, 0, .3);
        return;
      }
      if (!express) {
        const out = bus(cue.pan);
        out.input.gain.value = 0;
        express = { out, voices: [layer(out, .6), layer(out, 1.4), layer(out, 2.2), layer(out)] };
      }
      const { out, voices: [air, wheels, edge, hum] } = express;
      const { speed, distance, pan } = cue, v = unit(speed / 45), near = 1 / (1 + (distance / 14) ** 1.5);
      const beat = 1 + .22 * Math.sin(time * (3 + speed * .24));
      glide(out.input.gain, .8 * near * outside, .06);
      glide(out.cutoff, 500 + 11000 * near * outside);
      glide(out.pan, pan * .85);
      air(120 + 260 * v, .75 * v * v * beat);
      wheels(230 + 620 * v, .55 * Math.pow(v, 1.3) * beat);
      edge(2100 + 1500 * v, .16 * v * v);
      // A standing train still runs its fans.
      hum(98, .012);
    }

    function frame({ time = 0, dt = 0, view = 'cab', speed = 0, traction = 0,
      brake = 0, curvature = 0, doors = 0, walking = 0, distance = 0,
      bridge = false, weather = 'clear', hour = 12, wind = 0, volume = 1,
      rave, work, passing, muted = false, watery = 0, city = 0, stock: requested = 'x54' }: SoundFrame) {
      const valmet = requested === 'valmet', pub = requested === 'sparakoff';
      const short = requested === 'x34';
      const next = requested;
      if (next !== stock) {
        stock = next;
        // A different door position is not a door event. Let audible tails decay.
        previous = undefined;
        joint = 17;
        axle = 0;
      }
      silent = muted || volume <= 0;
      glide(master.gain, silent ? 0 : unit(volume), silent ? .006 : .035);
      const cab = view === 'cab', inside = cab || view === 'saloon';
      const d = inside ? 0 : Math.max(0, distance);
      const near = 1 / (1 + d / 8);
      const open = inside ? (cab ? .13 : .21) + doors * (cab ? .24 : .54) : 1;
      const outside = open * (weather === 'snow' ? .66 : 1);
      music(silent ? undefined : rave, outside);
      worksite(silent ? undefined : work, time, outside);
      passage(silent ? undefined : passing, time, outside);
      const cutoff = inside ? 650 + open * 7200 : 14000;
      glide(car.input.gain, inside ? (cab ? .72 : .91) : near);
      glide(car.cutoff, inside ? (cab ? 2400 : 3200) : 850 + near * 11500);
      glide(entry.input.gain, inside ? (cab ? .49 : 1) : near);
      glide(entry.cutoff, inside ? (cab ? 2000 : 6500) : 950 + near * 9600);
      for (const bus of [street, birds]) {
        glide(bus.input.gain, outside);
        glide(bus.cutoff, cutoff);
      }
      const v = Math.abs(speed), roll = Math.sqrt(unit(v / 21));
      const moving = ramp(v, 0, .85), load = Math.max(Math.abs(traction), brake * .82);
      const power = load * moving, bend = ramp(Math.abs(curvature), .003, .036);
      const flutter = Math.sin(time * 4.3) * Math.sin(time * 2.8);
      // Reuse the four phase-continuous partials, even during vehicle changes.
      // All frequencies and levels follow the audio clock between frames.
      if (short) {
        fan(183, inside ? .093 : .039);
        floor(78 + v * 4.1, roll * (bridge ? .57 : .39));
        rail(345 + 39 * v, roll * (.087 + .014 * flutter + .034 * bend));
        const mesh = 68 + 32 * v, shift = ramp(v, 4, 10);
        motor(42 + 13 * v, .016 * power + .003 * roll);
        gear(mesh, (.005 * roll + .009 * power) * (1 + .06 * flutter));
        low(2 * mesh, .012 * power * (1 - shift));
        high(912 + 18 * v + (brake > .03 ? 66 : 0), .007 * power * shift);
      } else if (valmet) {
        fan(236, inside ? .13 : .055);
        floor(88 + v * 3.4, roll * (bridge ? .68 : .49));
        rail(395 + v * 32, roll * (.115 + .02 * flutter + .04 * bend));
        const effort = unit(power), buzz = effort * (1 - .6 * ramp(v, 8, 17));
        // A fixed pulse train above the accelerating motor, softer on braking.
        const pulse = 302 + 1.2 * flutter;
        motor(34 + v * 15, .023 * effort + .004 * roll);
        gear(61 + v * 43, (.008 * roll + .012 * effort) * (1 + .11 * flutter));
        low(pulse, buzz * (brake > .03 ? .009 : .018));
        high(2 * pulse, buzz * (.006 + .004 * ramp(v, 1, 7)));
      } else if (pub) {
        fan(127, inside ? .081 : .036);
        floor(101 + v * 2.2, roll * (bridge ? .72 : .57));
        rail(290 + v * 25, roll * (.14 + .027 * flutter + .046 * bend));
        // Two slightly mismatched meshes beat against one another even coasting.
        const mesh = 44 + 24 * v, effort = unit(power);
        const drive = .014 * roll + .014 * effort;
        motor(mesh * .5, .012 * roll + .021 * effort);
        gear(mesh, drive);
        low(mesh * 1.013, .56 * drive);
        high(mesh * 2, (.004 * roll + .007 * effort) * (1 + .22 * flutter));
      } else {
        fan(185, inside ? .104 : .044);
        floor(77 + v * 3, roll * (bridge ? .69 : .48));
        rail(375 + v * 36, roll * (.115 + .016 * flutter + .035 * bend));
        // Crossfade between two switching bands. Gear mesh and electrical
        // fundamental keep their phase across the change and under regeneration.
        const regen = brake > .03 || traction * speed < 0;
        const swap = ramp(v, 4.1, 6.4);
        motor(38 + v * 12.6, power * .028);
        gear(89 + v * 36, (.004 * roll + .011 * power) * (1 + .07 * flutter));
        low(395 + 74 * v + (regen ? -35 : 0), power * (1 - swap) * .014);
        high(755 + v * 26 + (regen ? 43 : 0), power * swap * .008);
      }
      const rub = bend * moving * (.65 + .35 * flutter) * (weather === 'rain' ? .56 : 1);
      glide(curve.pan, -.37 * Math.sign(curvature), .18);
      flange(2010 + 65 * flutter, rub * .19);
      ring(1255 + 9 * flutter + 2 * v, rub * .01);

      const day = ramp(hour, 5, 9) * (1 - ramp(hour, 19, 24));
      const gust = .65 + .21 * Math.sin(time * .43) + .14 * Math.sin(time * .79);
      const air = .036 + wind * gust * .19 + (inside ? roll * .15 : 0);
      windL(255 + 125 * gust, air);
      windR(425 - 110 * gust, air * .84);
      const wet = weather === 'rain' ? .049 : 0;
      rainL(3600, wet * (.89 + .11 * gust));
      rainR(2630, wet);
      wash(760 + 240 * gust, watery * (.05 + .043 * Math.sin(time * 1.17)));
      const pass = Math.pow(.5 + .5 * Math.sin(.37 * time + Math.sin(.16 * time)), 4);
      traffic(205 + pass * 220, city * (.06 + .11 * day) * (.6 + pass));
      const step = previous && time >= previous.time && dt > 0 && dt < .5 ? dt : 0;
      const delta = step && previous ? doors - previous.doors : 0;
      const direction = Math.sign(delta);
      const travel = Math.sin(Math.PI * doors);
      if (pub || valmet) {
        slide((pub ? 925 : 1460) + travel * 470, direction ? .128 : 0);
        servo((pub ? 82 : 132) + travel * 46, direction ? .008 : 0);
        if (direction && direction !== previous?.direction) {
          hit(entry, pub ? 1780 : 2320, .14, .43, 0, .92, 750, .018);
          hit(entry, pub ? 208 : 270, .041, .17, .032, 0, 115);
          if (valmet && direction < 0) {
            for (const delay of [0, .19]) hit(entry, 842, .028, .31, delay, 0, 842, .013);
          }
        }
        // Hysteresis keeps controller chatter out of small pedal adjustments.
        if (pub && step && unit(traction * Math.sign(speed || 1)) > .18 && !previous?.engaged) {
          hit(car, 215, .035, .15, 0, 0, 112);
          hit(car, 1090, .092, .12, .024, 1.2);
        }
      } else {
        slide(620 + travel * 355, direction ? .115 : 0);
        servo(184 + 113 * travel, direction ? .013 : 0);
        if (direction && direction !== previous?.direction) {
          const opening = direction > 0;
          for (const delay of opening ? [0, .15] : [0, .23, .46]) {
            const note = opening ? (delay ? 988 : 740) : 1120;
            hit(entry, note, .046, .42, delay, 0, note, .012);
            hit(entry, note * 2, .009, .18, delay);
          }
        }
      }
      if (direction && (doors === 0 || doors === 1)) {
        hit(entry, 155, .072, .22, 0, 0, 73);
        hit(entry, 950, .19, .13, .012, .75);
      }
      const engaged = traction * Math.sign(speed || 1) > (previous?.engaged ? .06 : .18);
      previous = { time, doors, direction, engaged };
      if (!step || silent) return;
      joint -= v * step;
      if (joint <= 0) {
        hit(car, 129, .064 * roll, .24, 0, 0, 78);
        hit(car, 1370, .23 * roll, .115, 0, 1.3);
        joint += axle++ % 2 ? 31 + random() * 48 : short ? 1.7 : 1.85;
      }
      if (view === 'walk' && walking > .1) {
        stride += walking * step;
        if (stride >= .74) {
          stride %= .74;
          glide(ground.pan, (side *= -1) * .21);
          hit(ground, 119 + random() * 19, .046, .16, 0, 0, 69);
          hit(ground, weather === 'snow' ? 2200 : 940, .15, .24, .029, .8);
        }
      } else stride = 0;
      if (wet && random() < step * 6) {
        hit(street, 1800 + random() * 3500, .018 + random() * .028, .077, 0, 3.2);
      }
      nextBird -= step;
      if (nextBird <= 0 && watery * day > .32) {
        nextBird = 23 + random() * 41;
        glide(birds.pan, random() * 1.6 - .8);
        const f = 810 + random() * 180;
        for (const delay of [0, .39]) {
          hit(birds, f, watery * .019, .62, delay, 0, f * .68, .085);
          hit(birds, f * 2.02, watery * .006, .47, delay, 0, f * 1.48, .07);
        }
      }
    }
    function bell() {
      if (c.currentTime - lastBell < .28 || silent || paused) return;
      lastBell = c.currentTime;
      if (stock === 'sparakoff') {
        hit(car, 1640, .12, .085, 0, 1.3);
        for (const [hz, level, tail] of [[538,.088,2.1],[542,.048,1.8],
          [876,.054,1.4],[1415,.04,.96],[2254,.024,.52]]) hit(car, hz, level, tail);
        return;
      }
      hit(car, 2600, .13, .067, 0, 1);
      for (const [hz, level, tail] of [[712,.097,2.4],[716,.051,1.9],
        [1093,.061,1.52],[1851,.042,.85],[2834,.021,.51],[4176,.011,.23]]) {
        hit(car, hz, level, tail);
      }
    }
    /** Single effects outside the running soundscape. Seconds stretches the whistle over a flight. */
    function antic(kind: Antic, seconds = 1) {
      if (kind === 'ticket') {
        for (const [i, hz] of [988, 1319].entries()) hit(ground, hz, .07, .2, i * .1);
      } else if (kind === 'warning') {
        for (const [i, hz] of [784, 659, 523].entries()) hit(ground, hz, .1, .7, i * .28, 0, hz, .015);
      } else if (kind === 'launch') {
        hit(ground, 95, .3, .5, 0, 0, 340);
        hit(ground, 190, .12, .6, 0, 0, 720);
        hit(ground, 1450, .045, seconds, .15, 0, 420, .3);
        hit(ground, 900, .2, .8, 0, .7, 300, .05);
      } else if (kind === 'splash') {
        hit(ground, 1300, .9, 1.1, 0, .5, 320, .01);
        hit(ground, 2600, .4, .7, .08, .6, 900, .03);
        for (let i = 0; i < 5; i++) hit(ground, 500 + random() * 500, .05, .12, .4 + i * .13, 0, 1100);
      } else if (kind === 'thump') {
        hit(ground, 90, .3, .3, 0, 0, 42);
        hit(ground, 1100, .5, .4, 0, .5, 420);
      } else if (kind === 'sand') {
        hit(car, 4200, .5, seconds, 0, .6, 3300, .06);
        hit(car, 1900, .16, seconds * .8, .05, .8, 1500, .1);
      } else if (kind === 'radio') {
        for (const [i, hz] of [1180, 1180, 880].entries()) hit(car, hz, .05, .12, i * .15);
        hit(car, 1500, .22, 1.1, .5, 1.6, 1900, .05);
      } else if (kind === 'engine') {
        for (let i = 0; i < 5; i++) hit(street, 105, .22, .13, i * .14, 0, 82);
        hit(street, 58, .3, 2.6, .75, 0, 128, .12);
        hit(street, 420, .2, 2.2, .75, .7, 640, .2);
      } else if (kind === 'loyly') {
        // Water on hot stones: a crack, a wide hiss that falls as it boils away, and spitting drops.
        hit(car, 5200, .55, .3, 0, .4, 7200, .004);
        hit(car, 6400, .5, seconds, .03, .35, 3400, .05);
        hit(car, 2500, .26, seconds * .8, .05, .5, 1200, .07);
        for (let i = 0; i < 14; i++) hit(car, 3000 + random() * 3800, .1 + random() * .14, .05, .1 + random() * seconds * .8, 2.4);
      } else if (kind === 'gull') {
        // The long call: one long note, then a shorter laugh that slows down.
        for (const [at, long, top] of [[0,.62,1130],[.68,.3,1390],[1.02,.27,1370],[1.33,.27,1330],[1.66,.3,1260],[2.02,.34,1160]]) {
          hit(ground, top * .8, .12, long, at, 0, top, .05);
          hit(ground, top * 1.6, .05, long * .9, at, 0, top * 2, .05);
          hit(ground, top * 2.4, .16, long * .7, at, 3.2, top * 2.9, .04);
        }
      } else if (kind === 'tap') {
        for (const at of [0, .21, .34]) {
          hit(ground, 1900, .13, .05, at, 0, 1500);
          hit(ground, 3700, .3, .035, at, 1.4);
        }
      } else if (kind === 'gulp') {
        hit(ground, 240, .24, .2, 0, 0, 105, .02);
        hit(ground, 160, .2, .24, .24, 0, 330, .03);
      } else {
        for (let i = 0; i < seconds * 5; i++) hit(ground, 2300 + random() * 500, .3, .17, i * .2, .8, 1500, .05);
        hit(ground, 210, .12, seconds, 0, 2.5, 90, .1);
      }
    }
    return {
      frame, bell, speech, leaveStage, antic,
      speaking(volume: number) {
        glide(voice.gain, unit(volume), .025);
        return speech;
      },
      quiet(tau = .058) {
        speech.silence();
        music();
        glide(master.gain, 0, tau);
      }
    };
  }

  let state: SoundFrame = {};
  function context() {
    if (closed || unavailable) return;
    try {
      return ctx ??= new AudioContext();
    } catch {
      unavailable = true;
    }
  }
  return {
    context,
    speaking(volume: number) {
      if (!mix || paused || ctx?.state !== 'running' || !(volume > 0)) {
        mix?.speech.silence();
        return;
      }
      return mix.speaking(volume);
    },
    resetSpeech() { mix?.speech.reset(); },
    menu() {
      paused = false;
      previous = undefined;
      mix?.quiet();
      state = {muted:true};
      return ctx?.resume();
    },
    async start() {
      if (closed) return;
      unavailable = false;
      const audio = context();
      if (!audio) throw new Error('Audio unavailable');
      if (!mix) {
        mix = build(audio);
        mix.frame(state);
      }
      if (!paused) await audio.resume();
      else await audio.suspend();
    },
    update(frame: SoundFrame) {
      state = frame;
      if (!paused) mix?.frame(frame);
    },
    bell() { mix?.bell(); },
    antic(kind: Antic, seconds?: number) { mix?.antic(kind, seconds); },
    async suspend() {
      paused = true;
      const id = ++pauseId;
      if (mix && ctx?.state === 'running') {
        mix.quiet(.005);
        await new Promise<void>(resolve => setTimeout(resolve, 45));
      }
      if (paused && id === pauseId && !closed) await ctx?.suspend();
    },
    resume() {
      paused = false;
      previous = undefined;
      mix?.frame(state);
      return ctx?.resume();
    },
    dispose() {
      closed = true;
      mix?.leaveStage();
      mix?.speech.dispose();
      mix = undefined;
      const old = ctx;
      ctx = undefined;
      return old?.close();
    },
  };
}
