import { createSpeech } from '../speech.js';
import { createVoices, seeded, unit } from '../voices.js';
import { Axles } from '../axles.js';
import { chopped, natures, type Nature } from './trains.js';
import { metroCues, type MetroSoundFrame } from './cues.js';
export type { MetroSoundFrame } from './cues.js';

/** The carriage around a passenger, whose wheels are heard through its floor. */
const CARRIAGE_WHEELS = { bogies: [7.7, -7.7], axle: 1.05 };
/** Wheels wear waves into a rail that are so many metres long. */
const RIBS = .046;
/** Seconds that the seats, the panels and the wall outside answer for. */
const CARRIAGE = 1.1;
/** The wheels against everything else in the train. */
const WHEELS = .56;
const decibels = (x: number) => 10 ** (x / 20);

export function createMetroSound(
  c: AudioContext,
  effects: AudioNode,
  speech: AudioNode,
  caption: (line: string | null) => void,
  /** Noise with two sides, the lowest bass and long echoes. A phone does without. */
  wide = true,
) {
  const cues = metroCues();
  const mix = c.createGain(), random = seeded(300);
  const voices = createVoices(c, random, { seconds: 6, slide: 0.035, attack: 0.024, bend: 0.75, wide });
  const { glide } = voices, car = voices.bus(mix, 0, 350, -1), ground = voices.bus(effects);
  mix.gain.value = 0;
  mix.connect(effects);

  let disposed = false,
    speaking = false,
    quiet = true;
  function balance() {
    glide(mix.gain, quiet ? 0 : speaking ? 0.46 : 1.28, quiet ? 0.006 : speaking ? 0.018 : 0.16);
  }
  const voice = createSpeech(c, speech, (line) => {
    speaking = line !== null;
    balance();
    caption(line);
  });
  /** A room answers with a dense tail, whose top dies away three times as fast as its bottom. */
  function answer(tail: number) {
    const impulse = c.createBuffer(2, Math.floor(c.sampleRate * tail), c.sampleRate);
    const low = 1 - Math.exp((-2 * Math.PI * 900) / c.sampleRate), slow = Math.exp((-6 / c.sampleRate) / tail);
    for (let ch = 0; ch < 2; ch++) {
      const a = impulse.getChannelData(ch);
      let dull = 0, loud = 1, bright = 1;
      for (let i = Math.floor(c.sampleRate * .011); i < a.length; i++) {
        const x = random() * 2 - 1;
        dull += low * (x - dull);
        loud *= slow;
        bright *= slow * slow * slow;
        a[i] = 2.2 * dull * loud + .8 * (x - dull) * bright;
      }
    }
    return impulse;
  }
  function room(cutoff: number) {
    const send = c.createGain(),
      wall = c.createBiquadFilter(),
      echo = c.createConvolver();
    wall.frequency.value = cutoff;
    send.gain.value = 0;
    // The echo has two sides of its own, so one side is enough to wake it, at half the work.
    send.channelCount = 1;
    send.channelCountMode = 'explicit';
    car.output.connect(send).connect(wall).connect(echo).connect(mix);
    return { send, echo };
  }
  const near = room(1500), far = room(4600), halls = new Map<number, AudioBuffer>();
  near.echo.buffer = answer(wide ? CARRIAGE : .4);
  ground.output.connect(far.send);
  let hung = 0;
  /** The echo of a station is hung up while nothing sounds in it, or the change would click. */
  function hang(seconds: number, now: boolean) {
    const size = Math.round(Math.min(wide ? 9 : 2, seconds) * 4) / 4;
    if (size === hung || !now && hung) return;
    hung = size;
    let echo = halls.get(size);
    if (!echo) halls.set(size, echo = answer(size));
    far.echo.buffer = echo;
  }
  /** One filter alone leaves much of the hiss, so each band goes through a second one. */
  function under(hz: number) {
    const filter = c.createBiquadFilter();
    filter.frequency.value = hz;
    filter.connect(car.input);
    return filter;
  }
  const floor = under(210), sides = under(900), rails = under(3200);
  const layer = (q = 0) => voices.layer(car.input, q);
  const hit = (hz: number, volume: number, duration: number, q = 0, delay = 0, end = hz) =>
    voices.hit(car.input, hz, volume, duration, delay, q, end);
  // No loudspeaker of a phone goes so low.
  const deep = wide ? voices.layer(floor, 1.8) : () => {}, boom = voices.layer(floor, 1.05), wheels = voices.layer(sides, .72),
    roar = voices.layer(rails, .6), air = layer(.57), ribs = wide ? voices.layer(rails, 5) : () => {}, flange = layer(34);
  const motor = wide ? layer() : () => {}, whine = layer(), fan = layer(.8);
  const slider = layer(2), servo = layer(), vent = voices.layer(mix, .7, -.12), crowd = voices.layer(mix, 1.7, .14);
  const axles = new Axles();
  let dry = 0;
  /** Every axle that passed a weld or a joint since the last frame. */
  function knocks({ track, s, speed }: MetroSoundFrame, { knock, floor: hz }: Nature) {
    if (!track || s === undefined) return;
    for (const row of axles.step(CARRIAGE_WHEELS, s, speed, 1, track.bed)) for (let i = 0; i < row.length; i += 2) {
      const hard = WHEELS * knock * Math.min(2.2, row[i] / .09), delay = row[i + 1];
      if (hard < .07) continue;
      // The rail rings first, then the carriage answers, lower and a little later.
      hit(1750, .13 * hard, .6, 1.4, delay);
      hit(640, .46 * hard, 1.1, 1.1, delay + .009);
      if (wide) hit(hz, 1.9 * hard, 1.7, 1.5, delay + .024);
    }
  }
  function update(f: MetroSoundFrame) {
    if (disposed) return;
    const { speed: v, clock: t, station, doors, view, acceleration } = f;
    const cab = view === 'cab',
      inside = cab || view === 'saloon';
    if (!f.calls || view === 'platform' || !f.next) voice.silence();
    const cue = cues.update(f);
    // Keep consuming departure cues so unmuting never plays a missed call.
    if (f.muted) {
      if (!quiet) silence();
      return;
    }
    if (!cue && quiet) return;
    if (cue?.call) voice.sayStop(cue.call);
    quiet = false;
    balance();
    const nature = natures[f.stock], rail = f.track?.rail(f.s ?? 0, f.curvature);
    // Without a track the lamps of the station tell where it is.
    const room = f.track?.room(f.ear ?? f.s ?? 0) ?? { walls: 1 - station, hall: station, seconds: 2.4 };
    // A hall carries a train that is still far down the tunnel.
    const close = inside ? 1 : 1 / Math.hypot(1, f.distance / (8 + 13 * room.hall));
    dry = room.hall > .02 ? 0 : dry + f.dt;
    hang(room.seconds, dry > 3.5);
    glide(car.input.gain, close * (cab ? 0.72 : inside ? 0.91 : 1));
    glide(car.pan, inside ? 0 : f.pan);
    glide(car.cutoff, inside ? (cab ? 4200 : 8200) + doors * 2600 : 850 + close * 10500);
    glide(near.send.gain, inside ? .5 + .45 * room.walls : .3 * room.walls, 0.18);
    glide(far.send.gain, room.hall * (inside ? 0.45 + doors * 0.8 : 1.3), 0.18);
    // The shafts of a station breathe, and a train pushes the air of its tunnel ahead of it.
    const breath = .6 + .24 * Math.sin(t * .41) + .16 * Math.sin(t * .173 + 2);
    const push = inside ? 0 : unit(v / 16) ** 2 / (1 + (f.distance / 120) ** 2);
    const outside = room.hall * (inside ? (cab ? 0.08 : 0.18) + doors * 0.56 : 1);
    vent(145 + 60 * push, (0.36 * breath + .3 * push) * outside);
    crowd(530, 0.11 * outside * (.7 + 0.3 * Math.sin(t * .67 + 1) + 0.12 * Math.sin(t * 2.3)));
    const roll = WHEELS * Math.sqrt(unit(v / 18)), moving = unit(v / 0.8), full = v / 18;
    const rough = decibels(rail?.rough ?? 0), under = decibels(rail?.ground ?? 0), walls = .55 + .45 * room.walls;
    const flutter = Math.sin(t * 3.8) * Math.sin(t * 6.1);
    // Only the floor passes on all of the bass.
    const felt = inside ? 1 : .45;
    fan(nature.fan[0], nature.fan[1] * (inside ? 1 : .6));
    deep(nature.deep[0] * (.8 + .2 * full), nature.deep[1] * roll * under * felt);
    boom(nature.boom[0] * (.86 + .14 * full), nature.boom[1] * roll * felt * Math.sqrt(under * rough) * (.75 + .25 * walls));
    wheels(nature.wheels[0] * (.7 + .3 * full), nature.wheels[1] * roll * Math.sqrt(under * rough) * walls);
    roar(nature.roar[0] * (.7 + .3 * full), nature.roar[1] * roll * rough * walls);
    air(nature.air[0], nature.air[1] * WHEELS * full * Math.sqrt(rough) * (.4 + .6 * walls) * (inside ? 1 : 3) * (1 + .12 * flutter));
    // Waves in the rail sing at the pitch at which the wheels run over them.
    ribs(Math.max(40, v / RIBS), .24 * roll * (rail?.ribbed ?? 0) * walls);
    flange(1170 + 36 * flutter, 0.12 * roll * unit(Math.abs(f.curvature ?? 0) * 240));
    const drive = moving * unit(Math.abs(acceleration) / 1.2) * (acceleration < 0 ? 0.65 : 1);
    motor(43 + 12 * v, nature.motor * (drive + .14 * roll));
    whine(chopped(nature, v) + flutter * 2, nature.whine * drive);
    knocks(f, nature);
    if (!cue) return;
    const entry = cab ? 0.48 : 1;
    const slide = cue.slide ? entry * Math.sqrt(Math.sin(Math.PI * doors)) : 0;
    slider(780 + 360 * doors, 0.15 * slide);
    servo(258 + 64 * slide + cue.slide * 15, 0.02 * slide);
    if (cue.open) hit(1840, 0.12 * entry, 0.53, 1.3);
    if (cue.warn)
      for (const delay of [0, 0.37, 0.74]) {
        hit(938, 0.052 * entry, 0.42, 0, delay);
        hit(1876, 0.009 * entry, 0.26, 0, delay);
      }
    if (cue.close) {
      hit(152, 0.6 * entry, 1.3, 0.82);
      hit(1200, 0.13 * entry, 0.7, 1.6, 0.045);
      hit(79, 0.034 * entry, 0.23, 0, 0.025, 54);
    }
    if (cue.start) {
      hit(390, 0.2, 0.7, 1.1);
      hit(228, 0.016, 0.69, 0, 0.065, 343);
      hit(1130, 0.077, 0.58, 0.8, 0.046, 620);
    }
  }
  /** The player's own step. It sounds with no train near, and rings in the hall while one is. */
  function step(foot: -1 | 1, run: number) {
    if (!disposed) voices.step(ground, foot, run, 1250);
  }
  function silence() {
    quiet = true;
    voice.silence();
    balance();
    voices.hush();
  }
  function reset() {
    silence();
    cues.reset();
    hung = 0;
    slider(780, 0);
    servo(258, 0);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    voice.dispose();
    voices.dispose();
    mix.disconnect();
  }
  return { update, step, silence, reset, dispose };
}
