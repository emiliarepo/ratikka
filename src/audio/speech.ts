interface StopClip { id: string; codes: string[]; fi: string; sv: string }
interface VoiceClip { id: string; role: string; subtitle: string; cue: number }
interface Index { version: number; stops: StopClip[]; voices: VoiceClip[] }
interface Listener { distance: number; inside: boolean; pan: number }

const root = new URL('./speech/', import.meta.url);
// The packaged audio paths are immutable. Change this when the index or stop
// takes change, so a warm client can't pair an old index with new recordings.
const stopRevision = 'clear-v1';
function speechUrl(path: string, versioned = true) {
  const url = new URL(path, root);
  if (versioned) url.searchParams.set('v', stopRevision);
  return url;
}

// Only call a passenger stop after leaving the previous berth. At the end
// of the route a physical loop or crossover can follow the last public call.
export function stopCalls() {
  let route = '', called = -1;
  return {
    next(key: string, stops: readonly {code?: string; s: number}[], count: number,
      index: number, position: number, speed: number, direction: number) {
      if (key !== route) { route = key; called = -1; }
      if (direction < 0 || speed < .25 || index <= 0 || index >= count || index <= called) return;
      const target = stops[index], prior = stops[index - 1];
      if (!target?.code || !prior || target.s - position < 12 ||
        position - prior.s < Math.min(16, (target.s - prior.s) * .25)) return;
      called = index;
      return target.code;
    },
    reset() { route = ''; called = -1; }
  };
}

async function readIndex(): Promise<Index | undefined> {
  const response = await fetch(speechUrl('index.json'), {signal: AbortSignal.timeout(4000)});
  if (!response.ok) return;
  const data: Index = await response.json();
  if (data.version === 1 && Array.isArray(data.stops) && Array.isArray(data.voices)) return data;
}

function position(context: AudioContext, bus: AudioNode, listener: Listener) {
  const gain = context.createGain(), filter = context.createBiquadFilter(), stereo = context.createStereoPanner();
  gain.connect(filter).connect(stereo).connect(bus);
  filter.Q.value = -.5;
  function update({distance, inside, pan}: Listener, initial = false) {
    const level = (inside ? .46 : 1) / Math.hypot(1, distance / 4) * Math.min(1, (18 - distance) / 6);
    function move(param: AudioParam, value: number) {
      if (initial) param.value = value;
      else param.setTargetAtTime(value, context.currentTime, .045);
    }
    move(gain.gain, level);
    move(filter.frequency, inside ? 2500 : 12000);
    move(stereo.pan, Math.max(-1, Math.min(1, pan)));
  }
  update(listener, true);
  return {gain, update, disconnect() { gain.disconnect(); filter.disconnect(); stereo.disconnect(); }};
}

export function createSpeech(context: AudioContext, bus: AudioNode, onCaption: (line: string | null) => void) {
  let index: Promise<Index | undefined> | undefined;
  let disposed = false, visiting: string | undefined;
  let listener: Listener = {distance: 0, inside: false, pan: 0};
  let spatial: ReturnType<typeof position> | undefined;
  let current: {stop: boolean; controller: AbortController} | undefined;

  function silence() {
    const previous = current;
    current = undefined;
    previous?.controller.abort();
  }

  function play(key: string, stop: boolean) {
    silence();
    if (disposed || context.state !== 'running') return;
    const controller = new AbortController();
    const {signal} = controller;
    current = {stop, controller};
    const requested = performance.now();
    const budget = stop ? 2000 : 900;
    const timeout = setTimeout(() => controller.abort(), budget);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let source: AudioBufferSourceNode | undefined;
    let started = false;
    signal.onabort = () => {
      clearTimeout(timeout);
      clearTimeout(timer);
      if (current?.controller === controller) current = undefined;
      if (source) {
        source.onended = null;
        if (started) source.stop();
        source.disconnect();
        spatial?.disconnect();
        spatial = undefined;
        if (started) onCaption(null);
      }
    };

    async function load() {
      const data = await (index ??= readIndex().catch(() => undefined));
      if (signal.aborted) return;
      const clip = stop ? data?.stops.find(row => row.codes.includes(key))
        : data?.voices.find(row => row.role === key);
      if (!clip || !/^[\w-]+$/.test(clip.id)) return controller.abort();
      const caption = 'fi' in clip ? clip.fi + ' / ' + clip.sv : clip.subtitle;
      const cue = 'cue' in clip ? clip.cue * 1000 : 0;
      const url = speechUrl((stop ? 'stops/' : 'voices/') + clip.id + '.mp3', stop);
      const response = await fetch(url, {signal});
      if (!response.ok) return controller.abort();
      const bytes = await response.arrayBuffer();
      if (signal.aborted) return;
      const buffer = await context.decodeAudioData(bytes);
      if (signal.aborted) return;
      function start() {
        if (signal.aborted) return;
        if (context.state !== 'running' || performance.now() - requested >= budget) return controller.abort();
        clearTimeout(timeout);
        source = context.createBufferSource();
        source.buffer = buffer;
        if (!stop) spatial = position(context, bus, listener);
        source.connect(spatial?.gain ?? bus);
        source.onended = () => controller.abort();
        source.start();
        started = true;
        onCaption(caption);
      }
      const delay = requested + cue - performance.now();
      if (delay > 0) timer = setTimeout(() => {
        try { start(); } catch { controller.abort(); }
      }, delay);
      else start();
    }
    void load().catch(() => controller.abort());
  }

  function cancelVisit() {
    visiting = undefined;
    if (!current?.stop) silence();
  }
  function reset() { silence(); visiting = undefined; }
  return {
    sayStop(code: string) { play(code, true); },
    visit(role: string, distance: number, inside: boolean, pan: number, visible = true) {
      if (disposed) return;
      if (role !== visiting) cancelVisit();
      if (!Number.isFinite(distance) || distance < 0 || distance >= 18 || !Number.isFinite(pan)) return cancelVisit();
      listener = {distance, inside, pan};
      if (visiting) spatial?.update(listener);
      else if (role && visible && distance <= 12 && !current?.stop && context.state === 'running') {
        visiting = role;
        play(role, false);
      }
    },
    cancelVisit, silence, reset,
    dispose() { disposed = true; reset(); },
  };
}
