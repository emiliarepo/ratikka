import { loosen, quiver } from '../shiver.js';
import {complete} from '../../core/works.js';
import * as T from 'three';
import { batch, type Rect } from './batch.js';
import { cab, pearl, rubber, slate, steel } from './cab.js';
import { finish, GLASS, SALOON, STRIP } from './finish.js';
import { bogie } from './gear.js';
import { halfOval, panel } from './panel.js';
import { sm2Type } from './sm2.js';
import { sm4Type } from './sm4.js';
import { sm5Type } from './sm5.js';
import { sm7Type } from './sm7.js';
import type { TrainInterior } from './interior.js';
import type { TrainStock } from '../train-type.js';
import type { TrainType } from './type.js';

export const WIDTH = 3.2,
  HEIGHT = 4.4,
  GAUGE = 1.524,
  FLOOR = 0.6,
  DOOR_WIDTH = 1.3,
  PANTOGRAPH_HEIGHT = 5.98;
/** Every commuter train type. A new one needs an interior, a type and a name here. */
export const trainTypes: Record<TrainStock, TrainType> = { sm2: sm2Type, sm4: sm4Type, sm5: sm5Type, sm7: sm7Type };
const white = 0xffffff,
  sides = [-1, 1];
type Part = { geo: T.BufferGeometry; section?: number } & ({ s: number; dir: number } | { s?: undefined; dir?: undefined });
const cache = new Map<string, {parts: Part[]; refs: number}>();
interface TrainOptions {stock?: TrainStock; line?: string; destination?: string; number?: number; detail?: number}
interface TrainFrame {night?: number; leading?: boolean; lamps?: 'both' | 'white' | 'red' | 'none'; doors?: number; side?: number}

function* build(type: TrainType, high: boolean, running:boolean) {
  const { room, leaf, print, gap, bogies } = type;
  const DOORS = room.doorCentres;
  const body = batch(),
    { box } = body,
    leaves = [];
  for (const s of sides) {
    cab(body, s, high, type);
    yield;
    type.roof(body, s, high);
    for (const z of bogies.motor) bogie(body, z * s, true, high);
    for (const z of bogies.trailing) bogie(body, z * s, false, high);
    for (const dir of sides) {
      const buf = batch(),
        face = panel(buf, s, high);
      for (const center of DOORS) {
        const z = center + dir * 0.335;
        const inner = panel(buf, -s, high);
        inner(-1.509, z, 0.64, 0.656, 2.27, leaf.inside, STRIP);
        // Half of an oval reaches from the edge where the leaves meet.
        const glass = (side: number, x: number, y: number, w: number, h: number, ink: number, kind?: number, map?: Rect, r?: number) => {
          const at = side === s ? face : inner,
            { slots } = leaf;
          // Two narrow windows with round ends. The rubber stands as far around them as around one large one.
          if (slots) for (const d of sides) at(x, z + (d * slots.apart) / 2, slots.y + y - 1.41, w, h - 1.305 + slots.h, ink, kind, map, w / 2);
          else if (leaf.oval) halfOval(buf, side, high)(x, center, dir, y, w, h, ink, kind, map);
          else at(x, z, y, w, h, ink, kind, map, r);
        };
        glass(-s, -1.504, 1.36, leaf.frame, 1.4, rubber, 0, undefined, 0.112);
        glass(-s, -1.501, 1.41, leaf.glass, 1.305, 0x263a42, GLASS, undefined, 0.075);
        inner(-1.498, z - dir * 0.31, 0.64, 0.034, 2.27, rubber);
        inner(-1.497, z - dir * 0.1, 1.16, 0.128, 0.128, white, STRIP, print.button);
        buf.box(1.5495 * s, 1.81, z, 0.069, 2.4, 0.663, leaf.ink);
        for (const { y, h, ink } of leaf.bands ?? []) face(1.5855, z, y, 0.663, h, ink);
        glass(s, 1.587, 1.36, leaf.frame, 1.4, rubber, 0, undefined, 0.112);
        glass(s, 1.59, 1.41, leaf.glass, 1.305, white, SALOON, leaf.pane, 0.075);
        face(1.593, z - dir * 0.324, 0.61, 0.022, 2.4, rubber);
        face(1.595, z - dir * 0.1, 1.16, 0.128, 0.128, white, STRIP, print.button);
        if (high) {
          face(1.591, z, 0.641, 0.65, 0.056, steel);
          face(1.593, z, 2.85, 0.19, 0.018, slate);
        }
      }
      yield;
      leaves.push({ geo: buf.build(!running), s, dir });
    }
  }
  for (const z of bogies.shared) bogie(body, z, false, high);
  for (const z of room.joints) {
    const { top = 3.94 } = gap,
      y = (top + 0.66) / 2,
      h = top - 0.66;
    box(0, y, z, 2.68, h - 0.08, gap.depth, rubber);
    for (let i = -2; i <= 2; i++) box(0, y, z + i * gap.fold, 2.86, h, 0.054, gap.ink);
  }
  const edges = [-type.nose.join, ...room.joints, type.nose.join];
  for (let i = 0; i < room.lengths.length; i++) {
    const a = edges[i] + (i ? gap.half : 0),
      b = edges[i + 1] - (i === room.joints.length ? 0 : gap.half);
    yield;
    type.body(body, { i, a, b, high });
  }
  for (const z of DOORS) {
    // A continuous passage and bright vestibule revealed by either pair.
    box(0, FLOOR - 0.035, z, 3.19, 0.07, 1.45, steel);
    if (type.lintel) box(0, 3.43, z, 3.174, type.lintel, 1.426, pearl);
    box(0, 2.966, z, 3.19, 0.115, 1.432, rubber);
    for (const d of sides) {
      box(0, 1.78, z + d * 0.693, 3.172, 2.37, 0.074, 0xabb2b2);
      box(0, 1.78, z + d * 0.647, 2.79, 2.37, 0.024, 0x8c939b, STRIP);
      box(d * 1.25, 1.73, z + d * 0.611, 0.041, 2.23, 0.043, 0xe3aa45, STRIP);
      box(-d * 1.25, 1.73, z + d * 0.611, 0.041, 2.23, 0.043, 0xe3aa45, STRIP);
      box(0, 1.31, z + d * 0.615, 2.62, 0.052, 0.022, 0x353b47);
      box(d * 1.502, 0.602, z, 0.158, 0.024, 1.32, 0xffca53);
      const face = panel(body, d, high);
      if (print.plate) face(1.596, z + 1.12 * d, 0.74, 0.56, 0.264, white, 0, print.plate);
      for (const a of sides) face(1.597, z + a * 0.69, 0.61, 0.065, 2.41, rubber);
    }
    box(0, 2.89, z, 2.83, 0.042, 0.18, 0xffefd2, STRIP);
  }
  yield;
  return [{ geo: body.build(!running) }, ...leaves];
}

// Split complete faces between the cars. Static station sets retain the
// original five batches. Running sets share one set of local section meshes.
function split(part: Part, { centres, sectionAt }: TrainInterior): Part[] {
  const {geo}=part, position=geo.getAttribute('position'), index=geo.getIndex()!;
  // Each batch face owns four consecutive vertices, even a triangle
  // (whose fourth corner is unused). Keep first-use order without hashing.
  const groups=centres.map(()=>({indices:[] as number[],vertices:[] as number[]}));
  for(let i=0;i<index.count;){
    const first=index.getX(i);
    const z=(position.getZ(first)+position.getZ(first+1)+position.getZ(first+2)+position.getZ(first+3))/4;
    const {indices,vertices}=groups[sectionAt(z)],base=vertices.length;
    vertices.push(first,first+1,first+2);
    indices.push(base,base+1,base+2);
    i+=3;
    if(i<index.count&&index.getX(i)===first){
      vertices.push(first+3);
      indices.push(base,base+2,base+3);
      i+=3;
    }
  }
  return groups.map(({indices,vertices},section)=>{
    const mesh=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(geo.attributes)){
      const {itemSize,array}=attr,data=new Float32Array(vertices.length*itemSize);
      let at=0;
      for(const v of vertices)for(let j=v*itemSize,end=j+itemSize;j<end;j++)data[at++]=array[j];
      mesh.setAttribute(name,new T.BufferAttribute(data,itemSize));
    }
    mesh.setIndex(indices);
    mesh.translate(0,0,-centres[section]);
    return {...part,geo:mesh,section};
  });
}

export function createTrain(options?:TrainOptions,sections?:readonly T.Group[]) {
  return complete(trainSteps(options,sections));
}
export function* trainSteps({ stock: model = 'sm5', line = 'I', destination = 'Lentoasema', number = 36, detail = 1 }: TrainOptions = {}, sections?: readonly T.Group[]) {
  const high = !!detail;
  const type=trainTypes[model];
  const key=model+(Number(high)+(sections?2:0));
  let stock = cache.get(key);
  if (!stock) {
    const parts:Part[]=[];
    for(const part of yield* build(type,high,!!sections)){
      yield;
      if(sections)parts.push(...split(part,type.room));
      else parts.push(part);
    }
    // A second service can finish the same stock between steps.
    stock=cache.get(key)??{parts,refs:0};
    cache.set(key,stock);
  }
  const retained = stock;
  stock.refs++;
  const { material, state, repaint } = finish(type.print, line, destination, number);
  const group = new T.Group();
  group.name = type.name + ' ' + number + ' · ' + line + ' ' + destination;
  const leaves: {mesh: T.Mesh; s: number; dir: number}[] = [];
  const shells:T.Mesh[]=[];
  if(sections)group.add(...sections);
  for (const { geo, s, dir, section } of stock.parts) {
    const mesh = new T.Mesh(geo, material);
    mesh.receiveShadow = true;
    (sections&&section!==undefined?sections[section]:group).add(mesh);
    if(!s)shells.push(mesh);
    if (s && dir !== undefined) leaves.push({ mesh: loosen(mesh, 'door'), s, dir });
  }
  let disposed = false;
  return {
    group, shells, repaint,
    update({ night = 0, leading = true, lamps = 'both', doors = 0, side = 1 }: TrainFrame = {}) {
      state.value.set(T.MathUtils.clamp(night, 0, 1), {both: 1, white: 2, red: 3, none: 0}[lamps] * (leading ? 1 : -1));
      for (const { mesh, s, dir } of leaves) {
        const t = s === side ? T.MathUtils.clamp(doors, 0, 1) : 0;
        mesh.position.set(s * 0.109 * Math.min(1, t * 8) + quiver(mesh), 0, dir * 0.681 * Math.max(0, (t - 0.125) / 0.875));
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      material.map?.dispose();
      material.dispose();
      if (--retained.refs === 0) {
        for (const { geo } of retained.parts) geo.dispose();
        cache.delete(key);
      }
    },
  };
}
