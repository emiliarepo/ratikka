import * as T from 'three';
import {centres, doorCentres, sectionAt} from './interior.js';
import { batch, type Batch, type Rect, type Vertex } from './batch.js';
import { cab, join, lilac, pearl, rubber, slate, steel, violet } from './cab.js';
import { finish, GLASS, SALOON, LED, STRIP, badge, pane, sign, button, plate } from './finish.js';
import { bogie, roof } from './gear.js';

export const LENGTH = 75.2,
  WIDTH = 3.2,
  HEIGHT = 4.4,
  GAUGE = 1.524,
  FLOOR = 0.6,
  DOOR_WIDTH = 1.3,
  PANTOGRAPH_HEIGHT = 5.98;
export const DOORS = doorCentres;
const white = 0xffffff,
  sides = [-1, 1];
type Part = { geo: T.BufferGeometry; section?: number } & ({ s: number; dir: number } | { s?: undefined; dir?: undefined });
const cache = new Map<number, {parts: Part[]; refs: number}>();
interface TrainOptions {line?: string; destination?: string; number?: number; detail?: number}
interface TrainFrame {night?: number; leading?: boolean; doors?: number; side?: number}

function build(high: boolean) {
  const body = batch(),
    { box, quad } = body,
    leaves = [];
  function panel(buf: Batch, s: number) {
    return (x: number, z: number, y: number, w: number, h: number, ink: number, kind?: number, map?: Rect, r = 0) => {
      function band(a: number, b: number, wa: number, wb: number) {
        const u: Rect | undefined = map && [map[0], map[1] + map[3] * (1 - b / h), map[2], (map[3] * (b - a)) / h];
        buf.quad(
          [s * x, y + a, z + s * wa],
          [s * x, y + a, z - s * wa],
          [s * x, y + b, z - s * wb],
          [s * x, y + b, z + s * wb],
          ink,
          kind,
          u,
        );
      }
      const half = w / 2;
      if (!r || !high) return band(0, h, half, half);
      band(0, r * 0.3, half - r, half - 0.29 * r);
      band(r * 0.3, r, half - 0.29 * r, half);
      band(r, h - r, half, half);
      band(h - r, h - r * 0.3, half, half - 0.29 * r);
      band(h - r * 0.3, h, half - 0.29 * r, half - r);
    };
  }
  for (const s of sides) {
    cab(body, s, high);
    roof(body, s, high);
    bogie(body, 32.36 * s, true, high);
    bogie(body, 17.55 * s, false, high);
    for (const dir of sides) {
      const buf = batch(),
        face = panel(buf, s);
      for (const center of DOORS) {
        const z = center + dir * 0.335;
        const inner = panel(buf, -s);
        inner(-1.509, z, 0.64, 0.656, 2.27, 0xb7b9b8, STRIP);
        inner(-1.504, z, 1.36, 0.497, 1.4, rubber, 0, undefined, 0.112);
        inner(-1.501, z, 1.41, 0.417, 1.305, 0x263a42, GLASS, undefined, 0.075);
        inner(-1.498, z - dir * 0.31, 0.64, 0.034, 2.27, rubber);
        inner(-1.497, z - dir * 0.1, 1.16, 0.128, 0.128, white, STRIP, button);
        buf.box(1.547 * s, 1.81, z, 0.074, 2.4, 0.663, pearl);
        face(1.587, z, 1.36, 0.497, 1.4, rubber, 0, undefined, 0.112);
        face(1.59, z, 1.41, 0.417, 1.305, 0x263a42, GLASS, undefined, 0.075);
        face(1.593, z - dir * 0.324, 0.61, 0.022, 2.4, rubber);
        face(1.595, z - dir * 0.1, 1.16, 0.128, 0.128, white, STRIP, button);
        if (high) {
          face(1.591, z, 0.641, 0.65, 0.056, steel);
          face(1.593, z, 2.85, 0.19, 0.018, slate);
        }
      }
      leaves.push({ geo: buf.build(), s, dir });
    }
  }
  bogie(body, 0, false, high);
  for (const z of [-17.55, 0, 17.55]) {
    box(0, 2.3, z, 2.68, 3.2, 0.67, rubber);
    for (let i = -2; i <= 2; i++) box(0, 2.3, z + i * 0.119, 2.86, 3.28, 0.054, 0x41444a);
  }
  const edges = [-join, -17.55, 0, 17.55, join];
  for (let i = 0; i < 4; i++) {
    let a = edges[i] + (i ? 0.302 : 0),
      b = edges[i + 1] - (i === 3 ? 0 : 0.302),
      z = (a + b) / 2,
      l = b - a;
    box(0, 3.59, z, 2.61, 1.13, l, 0x4c5059);
    const skirtStart = a + (i === 0 ? 3.7 : 1.55);
    const skirtEnd = b - (i === 3 ? 3.7 : 1.55);
    box(0, 0.48, (skirtStart + skirtEnd) / 2, 2.94, 0.22, skirtEnd - skirtStart, slate);
    for (const [from, to] of [
      [a, skirtStart],
      [skirtEnd, b],
    ])
      box(0, 0.76, (from + to) / 2, 2.59, 0.18, to - from, rubber);
    for (let s of sides) {
      const face = panel(body, s);
      // Extruded shoulders at the eaves and continuous raised belt.
      const section = [
        [1.46, 0.39],
        [1.566, 0.69],
        [1.566, 1.03],
        [1.587, 1.19],
        [1.587, 3.85],
        [1.55, 4.04],
        [1.47, 4.19],
        [1.31, 4.27],
        [0, 4.27],
      ];
      for (let j = 1; j < section.length; j++) {
        const [x, y] = section[j - 1],
          [u, v] = section[j];
        if (j === 1) {
          quad(
            [s * x, y, skirtStart],
            [s * x, y, skirtEnd],
            [s * u, v, skirtEnd],
            [s * u, v, skirtStart],
            slate,
          );
          continue;
        }
        if (j <= 4) continue;
        quad([s * x, y, a], [s * x, y, b], [s * u, v, b], [s * u, v, a], j > 6 ? steel : pearl);
      }
      let start = a;
      for (let end of [...DOORS.filter((d) => d > a && d < b).map((d) => d - 0.713), b]) {
        let center = (start + end) / 2,
          w = end - start;
        face(1.587, center, 0.68, w, 3.17, pearl);
        face(1.59, center, 0.665, w, 0.363, slate);
        if (high)
          for (let k = 0; k < Math.floor(w / 1.5); k++) {
            const seam = start + 0.18 + 1.5 * k;
            face(1.592, seam, 0.68, 0.009, 0.334, 0x35414c);
            face(1.592, seam + 0.12, 0.93, 0.091, 0.022, steel);
          }
        face(1.593, center, 1.19, w, 0.019, steel);
        const tip = i === 0 && start === a ? -1 : i === 3 && end === b ? 1 : 0;
        face(1.592, center - tip * 0.36, 1.29, w - 0.72 * Math.abs(tip), 1.69, violet);
        face(1.594, center - tip * 0.97, 1.42, w - 1.94 * Math.abs(tip), 1.44, 0x464550);
        if (tip) {
          const arc = (j: number, d: number): Vertex => [
            s * 1.592,
            2.135 + d * 0.845 * Math.sin((j * Math.PI) / 24),
            tip * (join - 0.72 + 0.65 * Math.cos((j * Math.PI) / 24)),
          ];
          for (let j = 0; j < 12; j++) quad(arc(j, -1), arc(j, 1), arc(j + 1, 1), arc(j + 1, -1), violet);
          face(1.595, tip * 32.88, 1.55, 1.04, 0.305, white, 0, badge);
          face(1.595, tip * 32.89, 2.13, 0.77, 0.62, 0x77296b, 0, undefined, 0.112);
          face(1.597, tip * 32.89, 2.15, 0.735, 0.58, violet, 0, undefined, 0.1);
          face(1.599, tip * 32.89, 2.52, 0.46, 0.042, 0x712469);
        }
        const count = Math.round((w - Math.abs(tip) * 1.94) / 1.64),
          pitch = (w - Math.abs(tip) * 1.94) / count;
        for (let k = 0; k < count; k++) {
          const at = center - tip * 0.97 + (k + 0.5 - count / 2) * pitch;
          const raised = Math.abs(at) > 28 || (Math.abs(at) > 15.52 && Math.abs(at) < 19.48);
          const y = raised ? 1.86 : 1.5,
            h = raised ? 0.93 : 1.05;
          const board =
            (Math.abs(at) > 28 && Math.abs(at) < 30.31) || (Math.abs(at) > 6 && Math.abs(at) < 7.24);
          face(1.596, at, y, pitch - 0.23, h, rubber, 0, undefined, 0.073);
          face(1.599, at, y + 0.044, pitch - 0.315, h - 0.086, white, SALOON, pane, 0.039);
          if (board) face(1.603, at, 2.555, pitch - 0.26, 0.213, white, LED, sign);
          if (high) face(1.601, at, y + 0.055, pitch - 0.33, 0.013, steel);
        }
        start = end + 1.426;
      }
      face(1.591, z, 3.33, l, 0.123, violet);
      face(1.591, z, 3.453, l, 0.096, lilac);
      if (i === 0 || i === 3) {
        const at = i === 0 ? -26.8 : 26.8;
        for (const d of sides) {
          face(1.58, at + d * 1.26, 3.825, 2.46, 0.332, slate);
          face(1.584, at + d * 1.26, 3.85, 2.39, 0.271, rubber);
          if (high)
            for (let k = 0; k < 8; k++) face(1.586, at + d * 1.26, 3.862 + 0.033 * k, 2.37, 0.014, steel);
        }
      }
      face(1.591, z, 3.73, l, 0.018, steel);
      for (const d of [a + 0.014, b - 0.014]) face(1.597, d, 0.67, 0.024, 3.26, rubber);
    }
  }
  for (const z of DOORS) {
    // A continuous passage and bright vestibule revealed by either pair.
    box(0, FLOOR - 0.035, z, 3.19, 0.07, 1.45, steel);
    box(0, 3.43, z, 3.174, 0.84, 1.426, pearl);
    box(0, 2.966, z, 3.19, 0.115, 1.432, rubber);
    for (const d of sides) {
      box(0, 1.78, z + d * 0.693, 3.18, 2.37, 0.074, 0xabb2b2);
      box(0, 1.78, z + d * 0.647, 2.79, 2.37, 0.024, 0x8c939b, STRIP);
      box(d * 1.25, 1.73, z + d * 0.611, 0.041, 2.23, 0.043, 0xe3aa45, STRIP);
      box(-d * 1.25, 1.73, z + d * 0.611, 0.041, 2.23, 0.043, 0xe3aa45, STRIP);
      box(0, 1.31, z + d * 0.615, 2.62, 0.052, 0.022, 0x353b47);
      box(d * 1.502, 0.602, z, 0.158, 0.024, 1.32, 0xffca53);
      const face = panel(body, d);
      face(1.596, z + 1.12 * d, 0.74, 0.56, 0.264, white, 0, plate);
      for (const a of sides) face(1.597, z + a * 0.69, 0.61, 0.065, 2.41, rubber);
    }
    box(0, 2.89, z, 2.83, 0.042, 0.18, 0xffefd2, STRIP);
  }
  return [{ geo: body.build() }, ...leaves];
}

// Split complete faces at the Jacobs bogies. Static station sets retain the
// original five batches. Running sets share one set of local section meshes.
function split(part: Part): Part[] {
  const {geo}=part, position=geo.getAttribute('position'), index=geo.getIndex()!;
  const groups=centres.map(()=>[] as number[]);
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    const first=a-a%4;
    const z=(position.getZ(first)+position.getZ(first+1)+position.getZ(first+2)+position.getZ(first+3))/4;
    groups[sectionAt(z)].push(a,b,c);
  }
  return groups.map((indices,section)=>{
    const mesh=new T.BufferGeometry();
    const vertices=[...new Set(indices)];
    const ids=new Map(vertices.map((v,i)=>[v,i]));
    for(const [name,attr] of Object.entries(geo.attributes)){
      const data=new Float32Array(vertices.length*attr.itemSize);
      vertices.forEach((v,i)=>{
        for(let j=0;j<attr.itemSize;j++)data[i*attr.itemSize+j]=attr.array[v*attr.itemSize+j];
      });
      mesh.setAttribute(name,new T.BufferAttribute(data,attr.itemSize));
    }
    mesh.setIndex(indices.map(v=>ids.get(v)!));
    mesh.translate(0,0,-centres[section]);
    return {...part,geo:mesh,section};
  });
}

export function createTrain({ line = 'I', destination = 'Lentoasema', number = 36, detail = 1 }: TrainOptions = {}, sections?: readonly T.Group[]) {
  const high = !!detail;
  const key=Number(high)+(sections?2:0);
  let stock = cache.get(key);
  if (!stock) {
    const parts=build(high);
    stock = {parts: sections?parts.flatMap(split):parts, refs: 0};
    cache.set(key, stock);
  }
  const retained = stock;
  stock.refs++;
  const { material, state } = finish(line, destination, number);
  const group = new T.Group();
  group.name = 'Sm5 ' + number + ' · ' + line + ' ' + destination;
  const leaves: {mesh: T.Mesh; s: number; dir: number}[] = [];
  const shells:T.Mesh[]=[];
  if(sections)group.add(...sections);
  for (const { geo, s, dir, section } of stock.parts) {
    const mesh = new T.Mesh(geo, material);
    mesh.receiveShadow = true;
    (sections&&section!==undefined?sections[section]:group).add(mesh);
    if(!s)shells.push(mesh);
    if (s && dir !== undefined) leaves.push({ mesh, s, dir });
  }
  let disposed = false;
  return {
    group, shells,
    update({ night = 0, leading = true, doors = 0, side = 1 }: TrainFrame = {}) {
      state.value.set(T.MathUtils.clamp(night, 0, 1), leading ? 1 : -1);
      for (const { mesh, s, dir } of leaves) {
        const t = s === side ? T.MathUtils.clamp(doors, 0, 1) : 0;
        mesh.position.set(s * 0.109 * Math.min(1, t * 8), 0, dir * 0.681 * Math.max(0, (t - 0.125) / 0.875));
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
