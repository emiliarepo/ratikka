import { createSpeech } from '../speech.js';
import { createVoices, seeded, unit } from '../voices.js';
import { metroCues, type MetroSoundFrame } from './cues.js';
export type { MetroSoundFrame } from './cues.js';

export function createMetroSound(
  c: AudioContext,
  effects: AudioNode,
  speech: AudioNode,
  caption: (line: string | null) => void,
) {
  const cues = metroCues();
  const mix = c.createGain(), random = seeded(300);
  const voices = createVoices(c, random, { seconds: 5, slide: 0.035, attack: 0.006, bend: 0.75 });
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
  function room(tail: number, cutoff: number) {
    const impulse = c.createBuffer(2, Math.floor(c.sampleRate * tail), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = impulse.getChannelData(ch);
      for (let i = Math.floor(c.sampleRate * tail * 0.024); i < a.length; i++) {
        a[i] = (random() * 2 - 1) * Math.exp((-6 * i) / a.length);
      }
    }
    const send = c.createGain(),
      wall = c.createBiquadFilter(),
      echo = c.createConvolver();
    wall.frequency.value = cutoff;
    send.gain.value = 0;
    echo.buffer = impulse;
    car.output.connect(send).connect(wall).connect(echo).connect(mix);
    return send;
  }
  const tunnel = room(0.56, 680),
    hall = room(2.35, 3900);
  ground.output.connect(hall);
  const layer = (q = 0) => voices.layer(car.input, q);
  const hit = (hz: number, volume: number, duration: number, q = 0, delay = 0, end = hz) =>
    voices.hit(car.input, hz, volume, duration, delay, q, end);
  const hum = layer(),
    rotor = layer(),
    motor = layer(),
    gear = layer(),
    pulse = layer(),
    switching = layer(),
    fan = layer(0.83);
  const body = layer(0.72),
    rail = layer(0.9),
    flange = layer(34),
    air = layer(0.65);
  const slider = layer(2),
    servo = layer(),
    vent = voices.layer(mix, 0.7, -0.36),
    crowd = voices.layer(mix, 1.7, 0.45);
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
    const near = inside ? 1 : 1 / Math.hypot(1, f.distance / 8);
    glide(car.input.gain, near * (cab ? 0.72 : inside ? 0.91 : 1));
    glide(car.pan, inside ? 0 : f.pan);
    glide(car.cutoff, inside ? (cab ? 1950 : 3100) + doors * 2600 : 850 + near * 10500);
    glide(tunnel.gain, (1 - station) * 1.5, 0.18);
    glide(hall.gain, station * (inside ? 0.65 + doors * 0.8 : 1.55), 0.18);
    const outside = station * (inside ? (cab ? 0.08 : 0.18) + doors * 0.56 : 1);
    vent(145, 0.17 * outside);
    crowd(530, 0.057 * outside * (1 + 0.18 * Math.sin(t * 1.4) + 0.09 * Math.sin(t * 3.1)));
    fan(168, inside ? 0.096 : 0.055);
    hum(99.6 + 0.23 * Math.sin(t * 1.1), inside ? 0.004 : 0.002);
    const roll = Math.sqrt(unit(v / 18)),
      moving = unit(v / 0.8);
    const flutter = Math.sin(t * 3.8) * Math.sin(t * 6.1);
    const drive = moving * unit(Math.abs(acceleration) / 1.2) * (acceleration < 0 ? 0.65 : 1);
    const shift = unit((v - 4.2) / 2.8);
    motor(43 + 12 * v, 0.036 * drive + 0.005 * roll);
    rotor(43.7 + 12.15 * v, 0.011 * drive + 0.003 * roll);
    gear(91 + 34 * v, (0.013 * drive + 0.004 * roll) * (1 + 0.08 * flutter));
    pulse(322 + 49 * v, 0.018 * drive * (1 - shift));
    switching(648 + 15 * v + flutter * 2, 0.011 * drive * shift);
    body(83 + 3.1 * v, roll * (0.72 - 0.12 * station));
    rail(332 + 31 * v, roll * (0.115 + 0.02 * flutter));
    air(1290 + 36 * v, roll * (inside ? 0.021 : 0.062));
    flange(1170 + 36 * flutter, 0.12 * roll * unit(Math.abs(f.curvature ?? 0) * 240));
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
      hit(152, 0.68 * entry, 0.32, 0.82);
      hit(1200, 0.16 * entry, 0.14, 1.6, 0.045);
      hit(79, 0.034 * entry, 0.23, 0, 0.025, 54);
    }
    if (cue.start) {
      hit(390, 0.24, 0.14, 1.1);
      hit(228, 0.016, 0.69, 0, 0.065, 343);
      hit(1130, 0.077, 0.58, 0.8, 0.046, 620);
    }
    if (cue.joint) {
      hit(128, 0.45 * roll, 0.26, 0.7);
      hit(890, 0.094 * roll, 0.15, 1.5, 0.016);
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
