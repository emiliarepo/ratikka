import * as T from 'three';
import { batch, type Batch } from '../artic/geometry.js';
import { seal, steel } from './panels.js';

import type { Train } from '../../travel/session.js';

type Key = 'doors'|'bell'|'reverse'|'wiper'|'emergency';
type Action = Key|'lever';
type Sound = (...event:['press',Action]|['detent',number])=>void;
interface Control {
  action:Action
  mesh:T.Mesh<T.BufferGeometry,T.Material>
  position:T.Vector3
  color:T.BufferAttribute
  base:Float32Array
  level:number
  value:number
}
type State = Partial<Train> & {weather?:string,wipers?:boolean,reverse?:boolean};
const keys:[Key,string,number][] = [
  ['doors', 'OVET', 0x69c58c],
  ['bell', 'KELLO', 0xf6da85],
  ['reverse', 'SUUNTA', 0xd9d8bd],
  ['wiper', 'PYYHIN', 0x93bed5],
  ['emergency', 'HÄTÄ', 0xe8301f],
];
const slope = -0.78;
const normal = new T.Vector3(0, -Math.sin(slope), Math.cos(slope));
const unit = (value?:number) => typeof value==='number' && Number.isFinite(value) ? T.MathUtils.clamp(value,0,1) : 0;

export function controller(b:Batch, board:Batch, group:T.Group, materials:Record<string,T.Material>, sound?:Sound) {
  const parts:Control[] = [];
  function moving(action:Action, position:T.Vector3, draw:(shape:Batch)=>void) {
    const mount = new T.Group();
    const shape = batch(mount, materials);
    shape.surface(3);
    draw(shape);
    shape.finish();
    const mesh = mount.children[0];
    if (!(mesh instanceof T.Mesh) || !(mesh.geometry instanceof T.BufferGeometry) ||
        !(mesh.material instanceof T.Material) || !mesh.geometry.index)
      throw Error('Missing indexed control mesh');
    group.add(mesh);
    mesh.name = 'Valmet ' + action;
    mesh.position.copy(position);
    const color:unknown = mesh.geometry.attributes.color;
    if (!(color instanceof T.BufferAttribute) || !(color.array instanceof Float32Array))
      throw Error('Missing control colour buffer');
    const part:Control = { action, mesh, position, color, base: color.array.slice(), level: 0, value: 0 };
    parts.push(part);
    return part;
  }
  // Inclined enamel switch bank with flanged sockets and an isolated red mushroom.
  const axis = new T.Vector3(1, 0, 0);
  const at = (x:number, y:number, d:number) =>
    new T.Vector3(x, y, d).applyAxisAngle(axis, slope).add(new T.Vector3(-0.007, 1.707, -4.58));
  const rim = (w:number, h:number, depth:number) =>
    [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,y]) => at(.536+x*w/2, y*h/2, depth).toArray());
  const back = rim(.45, .205, -.1085), front = rim(.45, .205, 0), inset = rim(.44, .192, 0);
  b.strip(seal, back, front);
  b.strip(seal, front, inset);
  b.strip(seal, [back[1],back[0]], [back[2],back[3]]);
  b.strip(0x475951, [inset[0],inset[1]], [inset[3],inset[2]]);
  board.strip(
    0xffffff,
    [at(0.321, 0.039, 0.002).toArray(), at(0.751, 0.039, 0.002).toArray()],
    [at(0.321, 0.087, 0.002).toArray(), at(0.751, 0.087, 0.002).toArray()],
    'print',
    [0, 0, 1, 0.2],
  );
  for (const [i, [action, , color]] of keys.entries()) {
    const x = 0.364 + i * 0.086;
    const point = (d:number) => at(x, -0.018, d).toArray();
    b.rod(steel, point(0), point(0.005), 0.041, 'paint', 24);
    b.rod(seal, point(0.005), point(0.014), 0.038, 'paint', 24);
    const part = moving(action, at(x, -0.018, 0.014), (shape) => {
      shape.rod(color, [0, 0, -0.01], [0, 0, 0.014], 0.032, 'paint', 24);
      shape.rod(color, [0, 0, 0.014], [0, 0, 0.018], 0.029, 'paint', 24);
      if (action === 'emergency') shape.rod(color, [0, 0, 0.016], [0, 0, 0.033], 0.039, 'paint', 24);
      if (action === 'reverse' || action === 'wiper') shape.box(seal, 0, 0, 0.021, 0.009, 0.046, 0.006);
    });
    part.mesh.rotation.x = slope;
  }
  // Rubber gaiter, quadrant slot and ribbed transverse Bakelite grip.
  const pivot = new T.Vector3(-0.457, 1.629, -4.306);
  b.box(0x35443e, -0.486, 1.531, -4.28, 0.265, 0.198, 0.388);
  b.box(steel, pivot.x, 1.632, pivot.z, 0.126, 0.009, 0.226);
  b.box(seal, pivot.x, 1.641, pivot.z, 0.083, 0.012, 0.213);
  // Etched detents lie flush on the steel quadrant alongside the slot.
  for (let i = -4; i <= 4; i++)
    b.box(seal, pivot.x - .052, 1.636, pivot.z + i * .023, i % 2 ? .008 : .016, .001, .002);
  for (let i = 0; i < 4; i++)
    b.rod(
      seal,
      [pivot.x, 1.646 + i * 0.01, pivot.z],
      [pivot.x, 1.655 + i * 0.01, pivot.z],
      0.05 - i * 0.006,
      'paint',
      16,
    );
  const lever = moving('lever', pivot, (shape) => {
    shape.rod(steel, [0, 0, 0], [0, 0.168, 0], 0.016, 'paint', 16);
    shape.rod(0x201c19, [-0.09, 0.168, 0], [0.09, 0.168, 0], 0.036, 'paint', 24);
    for (const s of [-1, 1]) {
      shape.rod(steel, [s * 0.082, 0.168, 0], [s * 0.088, 0.168, 0], 0.037, 'paint', 24);
      for (let i = 1; i <= 7; i++)
        shape.rod(0x443832, [s * i * 0.01, 0.168, 0], [s * (i * 0.01 + 0.004), 0.168, 0], 0.037, 'paint', 16);
    }
  });
  const caster = new T.Raycaster();
  const targets = parts.map((p) => p.mesh);
  function pick(ray:T.Ray) {
    caster.ray.copy(ray);
    const hit = caster.intersectObjects(targets, false)[0];
    if (!hit) return null;
    // The section shell contains the instrument hood and front platform rails.
    // Test only on a candidate hit, and never pick a control through either.
    const shell = group.children.find((child) => child.name === 'paint' && !child.userData.door);
    if (shell) {
      caster.far = hit.distance;
      const hidden = caster.intersectObject(shell, false).length > 0;
      caster.far = Infinity;
      if (hidden) return null;
    }
    return parts.find((p) => p.mesh === hit.object);
  }
  function requireKey(action:Key){
    const part = parts.find(p => p.action===action);
    if (!part) throw Error('Missing cab control '+action);
    return part.mesh;
  }
  const selector = requireKey('reverse');
  const wiper = requireKey('wiper');
  let mode:'auto'|'off'|'on' = 'auto',
    notch = 0;
  function press(part:Control) {
    if (part.action === 'wiper') mode = mode === 'auto' ? 'off' : mode === 'off' ? 'on' : 'auto';
    sound?.('press', part.action);
  }
  function update(part:Control, level:number, value:number) {
    if (part.level !== level) {
      const color = part.color;
      for (let i = 0; i < color.array.length; i++) color.array[i] = part.base[i] * (1 + 0.65 * level);
      color.needsUpdate = true;
      part.level = level;
    }
    if (part.value === value) return;
    part.value = value;
    if (part === lever) part.mesh.rotation.x = -value * 0.49;
    else part.mesh.position.copy(part.position).addScaledVector(normal, -value * 0.009);
    part.mesh.updateWorldMatrix(true, false);
  }
  function read(state:State) {
    const reverse = state.reverse;
    const locked = !!state.open || (state.doors??0) > 0 || (state.interlock??0) > 0;
    const brake = state.emergency ? 1 : unit(state.brake);
    const effort = brake ? -brake : locked ? 0 : unit(state.traction);
    update(lever, lever.level, effort);
    const next = Math.round(effort * 6);
    if (next !== notch) sound?.('detent', next);
    notch = next;
    selector.rotation.z = reverse ? -0.58 : 0.58;
    wiper.rotation.z = { auto: 0, off: 0.7, on: -0.7 }[mode];
    const wiping =
      state.wipers ?? (mode === 'auto' ? ['rain', 'snow'].includes(state.weather??'') : mode === 'on');
    return { reverse, locked, effort, wiping, mode };
  }
  return { parts, pick, press, update, read };
}
export function legends(c:CanvasRenderingContext2D, label:(name:string,x:number,y:number,px:number,color:string,max:number)=>void) {
  c.fillStyle = '#19241f';
  c.fillRect(0, 320, 1024, 80);
  keys.forEach(([, name], i) => label(name, (i + 0.5) * 204.8, 360, 40, '#eee4c6', 186));
}
