import * as T from 'three';
import { createStations, type Station } from '../src/metro/stations/index.js';
import { stationFrame } from '../src/metro/stations/frame.js';
import { createBores } from '../src/metro/bore/index.js';
import { alignment, type Direction } from '../src/metro/bore/alignment.js';
import { createM300 } from '../src/metro/m300/index.js';
import { createCrowd } from '../src/metro/crowd/index.js';
import { cast, pose } from '../src/metro/crowd/cast.js';

export function setup(directions: Direction[], stations: Station[], quality: 'light' | 'high') {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 16 / 9, 0.025, 8000);
  const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: true });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.setSize(960, 540);
  renderer.setClearColor(0x030407);
  document.body.replaceChildren(renderer.domElement);
  const interiors = createStations(stations, quality),
    bores = createBores(directions, stations, quality);
  const hemi = new T.HemisphereLight(0xfffaff, 0x9398a1, 1.75),
    sun = new T.DirectionalLight(0xfff3dd, 2.08);
  sun.position.set(6, 7, -4);
  const train = createM300(),
    crowd = createCrowd(stations, interiors.obstacles, quality, 15);
  scene.add(interiors.group, bores.group, train.group, hemi, sun, crowd.group);
  for (const station of stations) {
    for (const platform of cast(station, interiors.obstacles, quality === 'high', 15)) {
      for (let tick = 0; tick < 360; tick++) {
        const points: number[][] = [];
        for (const person of platform.people) {
          const { x } = pose(person, tick / 4, platform.side, 0);
          const [a, , b] = platform.at(x, person.inset);
          if (points.some(([u, v]) => Math.hypot(a - u, b - v) < 0.55)) throw new Error('Overlapping commuters');
          points.push([a, b]);
          for (const obstacle of interiors.obstacles) {
            if (Math.hypot(a - obstacle.x, b - obstacle.z) < obstacle.radius + 0.55)
              throw new Error('Commuter in furniture at ' + station.fi);
          }
        }
      }
    }
  }
  return (id: 0 | 1, index: number, view: string, hz: number) => {
    const direction = directions[id],
      track = alignment(direction, stations),
      stop = direction.stops[index];
    const station = stations.find((s) => s.id === stop.station)!;
    const { length, half, world } = stationFrame(station),
      side = id === 0 ? 1 : -1;
    const platform = cast(station, interiors.obstacles, quality === 'high', 15)[id];
    const event = platform.people.find((p) => p.role.kind === 'scene');
    const route = {
      pose(s: number) {
        const p = track.pose(s),
          a = track.pose(s - 1),
          b = track.pose(s + 1),
          len = Math.hypot(b.x - a.x, b.z - a.z);
        return { ...p, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len };
      },
    };
    train.setDestination('M1', id ? 'Kivenlahti' : 'Vuosaari', id ? 'Stensvik' : 'Nordsjö');
    const frames: string[] = [];
    for (let i = 0; i <= hz; i++) {
      const dt = i / hz - 1,
        clock = 32400 + 97 - (event?.phase ?? 0) + dt;
      const seconds = (view === 'waiting' ? 42 : view === 'departed' ? -10 : 8) - dt;
      const doors = view === 'scene' || view === 'doors' ? 1 : 0;
      train.update(route, stop.s + (view === 'waiting' ? -130 : seconds < 0 ? 45 + dt * 6 : 0), doors, 'left');
      const x = length / 2;
      const point = (u: number, y: number, d: number) => world([u, y, side * (half(u) - d)]);
      if (view === 'scene') {
        camera.position.set(...point(x + side * 1.35, 1.55, 2.23));
        camera.lookAt(...point(x, 1, 5.52));
      } else if (view === 'doors') {
        const door = train.door(5, 'left');
        camera.position.set(door.x - door.tz * 0.6, door.y + 1.55, door.z + door.tx * 0.6);
        camera.lookAt(...point(x, 1.25, 4));
      } else {
        camera.position.set(...point(x - side * 9, 1.6, 1.5));
        camera.lookAt(...point(x, 1.35, 3.8));
      }
      interiors.update(camera.position);
      bores.update(camera.position);
      crowd.update({
        clock,
        eye: camera.position,
        inside: view === 'doors',
        stops: [{ station: station.id, direction: id, seconds, doors }],
      });
      if (i === 0 || i === hz) {
        renderer.render(scene, camera);
        frames.push(renderer.domElement.toDataURL());
      }
    }
    return frames;
  };
}

export async function checkSound(stations: Station[]) {
  const context = new AudioContext(),
    bus = context.createAnalyser(),
    mute = context.createGain();
  mute.gain.value = 0;
  bus.connect(mute).connect(context.destination);
  const crowd = createCrowd(stations, [], 'high', 15);
  const samples = new Float32Array(1024);
  bus.fftSize = samples.length;
  async function peak() {
    await new Promise((resolve) => setTimeout(resolve, 115));
    bus.getFloatTimeDomainData(samples);
    return Math.max(...samples.map(Math.abs));
  }
  const results: number[] = [];
  try {
    await context.resume();
    for (const platform of cast(stations[2], [], true, 15)) {
      const solo = platform.people.find((p) => p.role.kind === 'scene' && !p.role.guest)!;
      const [x, y, z] = platform.at(solo.x, solo.inset);
      const input = { clock: 32410 - solo.phase, eye: { x, y: y + 1.6, z }, inside: false, stops: [] };
      crowd.update({ ...input, audio: { context, bus } });
      results.push(await peak());
      crowd.update(input);
      if ((await peak()) !== 0) throw new Error('Busker still audible without a bus');
      crowd.update({ ...input, eye: { x: x + 35, y, z }, audio: { context, bus } });
      if ((await peak()) !== 0) throw new Error('Busker audible across the hall');
    }
    if (!results.every((value) => value > 0.001)) throw new Error('Silent instrument: ' + results);
    return results;
  } finally {
    crowd.dispose();
    await context.close();
  }
}
