import * as T from 'three';
import type { createMetroTrain as Factory } from '../../web/vehicles/m300/index.js';
/** From qa/page/graphics.ts. */
interface Graphics {
  stand(width: number, height: number): Promise<object>;
  draw(display: object, scene: T.Scene, camera: T.Camera): void;
}
const path = '/vehicles/m300/index.js';
const { createMetroTrain }: { createMetroTrain: typeof Factory } = await import(path);
const { graphics } = window as unknown as { graphics: Graphics };
const renderer = await graphics.stand(1080, 640);
const camera = new T.PerspectiveCamera(61, 1080 / 640, 0.025, 220);
const train = createMetroTrain(),
  far = createMetroTrain({ detail: 'far' });
train.setDestination('M2', 'Mellunmäki', 'Mellungsbacka');
const scene = new T.Scene();
scene.add(train.group, far.group);
const hemi = new T.HemisphereLight(0xfffaff, 0x9398a1);
const sun = new T.DirectionalLight(0xfff3dd);
sun.position.set(6, 7, -4);
scene.add(hemi, sun);
const track = new T.Group();
scene.add(track);
function box(color: number, x: number, y: number, w: number, h: number) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, 220), new T.MeshLambertMaterial({ color }));
  mesh.position.set(x, y, 0);
  track.add(mesh);
  return mesh;
}
box(0x656669, 0, -0.25, 24, 0.25);
for (const side of [-1, 1]) {
  box(0xb3bac3, side * 0.762, -0.06, 0.08, 0.12);
  box(0x9a9993, side * 4.74, 0.44, 6, 1.3);
  box(0xfac25c, side * 2.08, 1.098, 0.16, 0.012);
  box(0x868988, side * 7.7, 3, 0.1, 7);
}
for (let s = -100; s < 100; s += 6) {
  const rib = box(0x67696b, -7.42, 3.38, 0.42, 4.59);
  rib.position.z = s;
  rib.scale.z = 0.002;
  const marker = box(0xbab9b5, 5, 1.093, 5, 0.004);
  marker.position.z = s;
  marker.scale.z = 0.0003;
}
const roof = box(0x242a34, 0, 6, 16, 0.22);
function renderM300(sceneName: string, name: string, hz: number, seconds: number) {
  const dark = sceneName === 'tunnel',
    grade = dark ? -0.025 : 0.025;
  track.rotation.x = Math.atan(grade);
  roof.visible = dark;
  hemi.intensity = dark ? 0.68 : 1.75;
  sun.intensity = dark ? 0.42 : 2.08;
  scene.background = new T.Color(dark ? 0x1d2027 : 0x9cd3f2);
  const route = { pose: (s: number) => ({ x: 0, y: s * grade, z: -s, tx: 0, tz: -1 }) };
  train.group.visible = name !== 'far';
  far.group.visible = !train.group.visible;
  const model = train.group.visible ? train : far;
  const side = name === 'left' ? 'left' : 'right';
  for (let i = 0; i <= hz * seconds; i++)
    model.update(route, (8 * i) / hz, name === 'left' || name === 'right' ? i / hz : 0, side);
  const eye = name === 'cab' ? model.cab() : model.seat();
  const front = model.cab(),
    door = model.door(11, side);
  if (name === 'cab' || name === 'seat' || name === 'aisle') {
    camera.position.set(name === 'aisle' ? 0 : eye.x, eye.y, eye.z);
    const dir = name === 'aisle' ? 1 : -1;
    camera.lookAt(
      name === 'seat' ? -0.94 : 0,
      eye.y - (name === 'cab' ? 0.63 : 0.26) - dir * grade * 4,
      eye.z + dir * 4,
    );
  } else if (name === 'front' || name === 'far') {
    const r = name === 'front' ? 1 : 3.6;
    camera.position.set(6.25, front.y + 0.71 * r, front.z - 5.8 * r);
    camera.lookAt(0, front.y - 0.47, front.z + 3 * r);
  } else {
    camera.position.set(side === 'left' ? -5 : 5, door.y + 1.54, door.z + 1.8);
    camera.lookAt(0, door.y + 1, door.z);
  }
  graphics.draw(renderer, scene, camera);
}
Object.assign(window, { renderM300 });
