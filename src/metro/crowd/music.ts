import type { CrowdFrame } from './cast.js';

const phrases = {
  guitar: [50, 57, 62, 65, 64, 57, 60, 55, 53, 60, 65, 69, 67, 62, 57, 0],
  violin: [62, 69, 71, 74, 73, 69, 64, 0, 62, 66, 69, 71, 69, 66, 64, 0],
  refrain: [74, 73, 71, 69, 66, 69, 71, 0, 76, 74, 73, 71, 69, 64, 62, 0],
  accordion: [67, 71, 74, 0, 72, 71, 67, 64, 66, 69, 72, 76, 74, 0, 69, 66],
};

const voices = [
  [64, 67, 69, 67, 64, 62, 60, 0, 62, 66, 69, 67, 64, 62, 67, 0],
  [59, 59, 60, 59, 55, 55, 52, 0, 57, 57, 62, 59, 55, 54, 59, 0],
  [52, 52, 53, 52, 48, 47, 48, 0, 50, 50, 54, 55, 52, 50, 43, 0],
];

function hum(ctx: AudioContext, output: GainNode, beat: number) {
  voices.forEach((part, i) => {
    const n = part[beat % part.length];
    if (!n) return;
    const voice = ctx.createOscillator(), throat = ctx.createBiquadFilter(), level = ctx.createGain();
    const t = ctx.currentTime + 0.024 * i;
    voice.type = 'triangle';
    voice.frequency.value = 440 * 2 ** ((n - 69) / 12);
    voice.detune.setValueAtTime(-17 + i * 7, t);
    voice.detune.linearRampToValueAtTime(2 * i, t + 0.16);
    for (let k = 1; k < 7; k++) voice.detune.linearRampToValueAtTime(6 * Math.sin(k * 2.64 + i), t + 0.16 + k * 0.077);
    throat.type = 'peaking';
    throat.frequency.value = 778 - i * 82;
    throat.Q.value = 3.2;
    throat.gain.value = 8;
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(0.06, t + 0.142);
    level.gain.linearRampToValueAtTime(0.043, t + 0.46);
    level.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
    voice.connect(throat).connect(level).connect(output);
    voice.start(t);
    voice.stop(t + 0.84);
  });
}

export interface Solo {
  act: keyof typeof phrases | 'choir';
  t: number;
  volume: number;
}

export function music() {
  let output: GainNode | undefined,
    bus: AudioNode | undefined,
    last = '';
  function silence() {
    output?.disconnect();
    output = undefined;
    bus = undefined;
    last = '';
  }
  function play(
    { context, bus: target }: NonNullable<CrowdFrame['audio']>,
    act: Solo['act'],
    t: number,
    volume: number,
  ) {
    if (bus !== target || !output) {
      silence();
      output = context.createGain();
      output.gain.value = 0;
      output.connect(target);
      bus = target;
    }
    const now = context.currentTime;
    output.gain.setTargetAtTime(volume, now, 0.04);
    const bow = act === 'violin' || act === 'refrain';
    const beat = Math.floor(t / (bow ? 0.32 : act === 'guitar' ? 0.31 : act === 'choir' ? 0.6 : 0.38));
    if (last === act + beat) return;
    last = act + beat;
    if (act === 'choir') return hum(context, output, beat);
    const note = phrases[act][beat % 16];
    if (!note) return;
    for (const interval of [0, bow ? 7 : act === 'guitar' ? 12 : -12]) {
      const voice = context.createOscillator(),
        gain = context.createGain();
      voice.type = act === 'guitar' || (bow && interval !== 0) ? 'sine' : 'triangle';
      voice.frequency.value = 440 * 2 ** ((note + interval - 69) / 12);
      if (bow) {
        voice.detune.setValueAtTime(-7, now);
        voice.detune.linearRampToValueAtTime(3, now + 0.12);
        voice.detune.linearRampToValueAtTime(-2, now + 0.28);
      }
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(interval === 0 ? 0.104 : 0.038, now + (act === 'guitar' ? 0.012 : 0.067));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
      voice.connect(gain).connect(output);
      voice.start(now);
      voice.stop(now + 0.7);
    }
  }
  return { play, silence };
}
