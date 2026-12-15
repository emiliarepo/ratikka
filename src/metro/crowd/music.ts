import type { CrowdFrame } from './cast.js';

const phrases = {
  guitar: [50, 57, 62, 65, 64, 57, 60, 55, 53, 60, 65, 69, 67, 62, 57, 0],
  accordion: [67, 71, 74, 0, 72, 71, 67, 64, 66, 69, 72, 76, 74, 0, 69, 66],
};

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
    act: keyof typeof phrases,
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
    const beat = Math.floor(t / (act === 'guitar' ? 0.31 : 0.38));
    if (last === act + beat) return;
    last = act + beat;
    const note = phrases[act][beat % 16];
    if (!note) return;
    for (const interval of [0, act === 'guitar' ? 12 : -12]) {
      const voice = context.createOscillator(),
        gain = context.createGain();
      voice.type = act === 'guitar' ? 'sine' : 'triangle';
      voice.frequency.value = 440 * 2 ** ((note + interval - 69) / 12);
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
