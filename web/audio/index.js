// All sources live in one gesture-created context. Simulation distance drives
// impacts, while the audio clock handles sub-frame attacks and ringing tails.
const unit = x => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => {
  const u = unit((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

export function createSoundscape() {
  let ctx, mix, closed = false, paused = false, silent = false;
  let previous, lastBell = -Infinity, nextBird = 9, joint = 17, axle = 0, stride = 0, side = 1;
  let seed = 612;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function build(c) {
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

    function source(q, frequency, start, sink) {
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
    const targets = new WeakMap();
    function glide(param, value, tau = .045) {
      if (targets.get(param) === value) return;
      targets.set(param, value);
      param.setTargetAtTime(value, c.currentTime, tau);
    }
    function layer(out, q = 0, pan = 0) {
      const gain = c.createGain();
      gain.gain.value = 0;
      if (pan) {
        const p = c.createStereoPanner();
        p.pan.value = pan;
        gain.connect(p).connect(out.input);
      } else gain.connect(out.input);
      const [, pitch] = source(q, 100, c.currentTime, gain);
      return (hz, level) => {
        glide(pitch, hz, .025);
        glide(gain.gain, level);
      };
    }
    function hit(out, hz, level, duration, delay = 0, q = 0, end = hz, attack = .004) {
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

    function frame({ time = 0, dt = 0, view = 'cab', speed = 0, traction = 0,
      brake = 0, curvature = 0, doors = 0, walking = 0, distance = 0,
      bridge = false, weather = 'clear', hour = 12, wind = 0, volume = 1,
      muted = false, watery = 0, city = 0 }) {
      silent = muted || volume <= 0;
      glide(master.gain, silent ? 0 : unit(volume), silent ? .006 : .035);
      const cab = view === 'cab', inside = cab || view === 'saloon';
      const d = inside ? 0 : Math.max(0, distance);
      const near = 1 / (1 + d / 8);
      const open = inside ? (cab ? .13 : .21) + doors * (cab ? .24 : .54) : 1;
      const outside = open * (weather === 'snow' ? .66 : 1);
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
      const delta = step ? doors - previous.doors : 0;
      const direction = Math.sign(delta);
      const travel = Math.sin(Math.PI * doors);
      slide(620 + travel * 355, direction ? .115 : 0);
      servo(184 + 113 * travel, direction ? .013 : 0);
      if (direction && direction !== previous.direction) {
        const opening = direction > 0;
        for (const delay of opening ? [0, .15] : [0, .23, .46]) {
          const note = opening ? (delay ? 988 : 740) : 1120;
          hit(entry, note, .046, .42, delay, 0, note, .012);
          hit(entry, note * 2, .009, .18, delay);
        }
      }
      if (direction && (doors === 0 || doors === 1)) {
        hit(entry, 155, .072, .22, 0, 0, 73);
        hit(entry, 950, .19, .13, .012, .75);
      }
      previous = { time, doors, direction };
      if (!step || silent) return;
      joint -= v * step;
      if (joint <= 0) {
        hit(car, 129, .064 * roll, .24, 0, 0, 78);
        hit(car, 1370, .23 * roll, .115, 0, 1.3);
        joint += axle++ % 2 ? 31 + random() * 48 : 1.85;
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
      hit(car, 2600, .13, .067, 0, 1);
      for (const [hz, level, tail] of [[712,.097,2.4],[716,.051,1.9],
        [1093,.061,1.52],[1851,.042,.85],[2834,.021,.51],[4176,.011,.23]]) {
        hit(car, hz, level, tail);
      }
    }
    return { frame, bell, quiet() { glide(master.gain, 0, .058); } };
  }

  let state = {};
  function context() {
    if (closed) return;
    return ctx ??= new AudioContext();
  }
  return {
    context,
    menu() {
      paused = false;
      previous = undefined;
      mix?.quiet();
      state = {muted:true};
      return ctx?.resume();
    },
    async start() {
      if (closed) return;
      context();
      if (!mix) {
        mix = build(ctx);
        mix.frame(state);
      }
      if (!paused) await ctx.resume();
      else await ctx.suspend();
    },
    update(frame) {
      state = frame;
      if (!paused) mix?.frame(frame);
    },
    bell() { mix?.bell(); },
    suspend() { paused = true; return ctx?.suspend(); },
    resume() {
      paused = false;
      previous = undefined;
      mix?.frame(state);
      return ctx?.resume();
    },
    dispose() {
      closed = true;
      mix = undefined;
      const old = ctx;
      ctx = undefined;
      return old?.close();
    },
  };
}
