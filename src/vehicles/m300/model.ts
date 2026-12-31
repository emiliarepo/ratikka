import { loosen, quiver } from '../shiver.js';
import {screenCase} from '../metro-screens/index.js'
import {bicycle,printSide,signUV,type Materials} from './finishes.js'
import type {MetroStock,StockGeometry} from '../metro-stock.js';
import {m300CabLayout as cabLayout} from './cab-layout.js';
import {bogies,coupler} from './gear.js';
import {M300_LEAF_TRAVEL} from './geometry.js';
import * as T from 'three';
import type { Work } from '../../core/works.js';
import { batch, gasket, type Batch } from '../artic/geometry.js';
import { letIn, type Opening } from '../saloon/sunlight.js';
import { dayIn, follows } from '../saloon/daylit.js';
import { leftBehind } from '../saloon/leftbehind.js';
import { insides, lined } from '../saloon/railroom.js';
import { notices } from '../metro-screens/notices.js';
import { fits } from '../metro-classic/room.js';
import { inRoom } from '../saloon/railparts.js';
import * as furnished from './room.js';

const orange = 0xff4c15,
  edge = 0xc82f0c,
  rubber = 0x171b22,
  steel = 0x899397,
  pane = 0x28414d,
  white = 0xfaffff;
const sides = [-1, 1];

export function seatShell(strip:Batch['strip'],x:number,z:number,dir:number,w:number,split=false){
  const contour=[
    [-.245,.84],[-.273,1.00],[-.267,1.04],[-.228,1.055],[-.193,1.02],
    [-.176,.701],[-.144,.564],[-.078,.511],[.17,.515],[.224,.545],
    [.26,.518],[.258,.454],[.226,.415],[-.17,.415],[-.24,.47],[-.245,.84],
  ]
  const row=(r:number):T.Vector3Tuple[]=>contour.map(([a,b])=>[x+w*r,1.10+b,z+dir*a])
  for(const k of (split?[-.25,.25]:[0])){
    const h=split?.244:.5
    const l=row(k-h),r=row(k+h)
    strip(0xff4b19,l,r,'glow')
    for(const edge of [l,r]){
      const ix=[0,1,2,3,4,5,6,7,8,9,10]
      strip(0xe83e13,ix.map(i=>edge[i]),[15,0,0,0,0,0,14,13,12,11,11].map(i=>edge[i]),'glow')
    }
  }
}

function* saloon(kit: Batch, doors: number[], start: number, end: number): Work {
  const { box, rod, strip } = kit;
  const mid = (start + end) / 2,
    len = end - start;
  box(0x625e58, 0, 1.08, mid, 3.06, 0.04, len - 0.01, 'glow');
  box(0xe4e1d8, 0, 3.29, mid, 3.05, 0.05, len - 0.01, 'glow');
  box(0xaca298, 0, 3.258, mid, 1.16, 0.014, len, 'glow');
  for (const side of sides) {
    yield;
    const screen = side === 1 ? end - 0.22 : start + 0.22;
    box(0xe4e1d8, 0, 3.144, screen, 1.38, 0.24, 0.072, 'glow');
    box(rubber, 0, 3.148, screen, 0.716, 0.141, 0.088, 'glow');
    strip(
      white,
      [
        [side * 0.338, 3.092, screen - side * 0.046],
        [-side * 0.338, 3.092, screen - side * 0.046],
      ],
      [
        [side * 0.338, 3.204, screen - side * 0.046],
        [-side * 0.338, 3.204, screen - side * 0.046],
      ],
      'print',
      [0, 128 / 512, 1, 255 / 512],
    );
    const x = side * 1.01;
    box(0xb7b3a9, x, 3.25, mid, 0.39, 0.09, len, 'glow');
    strip(0xe4e1d8, [[side * 1.46, 2.865, start], [side * 1.46, 2.865, end]],
      [[side * 1.18, 3.249, start], [side * 1.18, 3.249, end]], 'glow');
    box(0x8e8477, side * 0.592, 3.241, mid, 0.036, 0.044, len, 'glow');
    box(0xfffef2, x, 3.2, mid, 0.245, 0.02, len, 'glow');
    rod(0x899ba4, [side * 0.52, 3, start], [side * 0.52, 3, end], 0.024, 'glow');
    for (const z of doors) {
      for (const dir of sides) {
        const p = z + dir * 0.87;
        box(0xe4e1d8, side*1.415, 2.118, p, .153, 2.011, .208, 'glow');
        box(0x837f79, side*1.415, 1.178, p, .159, .143, .223, 'glow');
        rod(steel,[side*1.235,1.729,p],[side*1.235,2.553,p],.019,'glow');
        for(const k of sides){
          const y=2.141+k*.412;
          rod(steel,[side*1.235,y,p],[side*1.349,y+k*.062,p],.019,'glow');
        }
        rod(0x384843,[side*1.36,2.084,p],[side*1.326,2.084,p],.049,'glow',12);
        rod(0x54917f,[side*1.326,2.084,p],[side*1.323,2.084,p],.033,'glow',12);
      }
      strip(white, [[side * 1.406, 2.935, z - side * 0.81], [side * 1.406, 2.935, z + side * 0.81]],
        [[side * 1.244, 3.157, z - side * 0.81], [side * 1.244, 3.157, z + side * 0.81]], 'print', [0, 0, 1, 127 / 512]);
      box(0xf1c752, side * 1.43, 1.103, z, 0.09, 0.006, 1.3, 'glow');
      screenCase(kit, 'M300', side, z);
    }
    for (const z of [doors[1] - 3.5, doors[1] + 3.5]) {
      for (const dir of sides) for (const offset of [0.42, 1.25, 2.08]) {
        const seat=z+dir*offset;
        box(0x585e60,side*1.336,1.313,seat,.229,.421,.419,'glow');
        box(0x44484c,x,1.47,seat,.847,.081,.401,'glow');
        seatShell(strip,x,seat,-dir,.902);
        if(dir<0&&offset<2)continue;
        const p=seat+dir*.29;
        rod(steel,[side*.52,1.87,p],[side*.52,3.239,p],.019,'glow');
        rod(steel,[side*.52,1.87,p],[side*.59,1.827,seat+dir*.226],.019,'glow');
        rod(0x686b6a,[side*.52,2.966,p],[side*.52,3.029,p],.029,'glow');
      }
    }
    for (const dir of sides) {
      const wall = dir === 1 ? end : start;
      const gap = Math.abs(wall - (dir === 1 ? doors[0] : doors[2]));
      if (gap < 2.5) continue;
      const z = wall - dir * 0.36;
      box(0xe5e2d9, side * 1.086, 2.067, z, 0.776, 1.93, 0.68, 'glow');
      box(0x565554, side * 1.086, 1.155, z, 0.786, 0.109, 0.693, 'glow');
      box(0x827e79, side * 1.11, 2.31, wall - dir * 0.71, 0.636, 1.294, 0.022, 'glow');
      box(0xe4e1d7, side * 1.11, 2.31, wall - dir * 0.727, 0.623, 1.284, 0.017, 'glow');
      rod(steel, [side * 0.814, 1.796, wall - dir * 0.83], [side * 0.814, 2.531, wall - dir * 0.83], 0.021, 'glow');
      for (const k of sides) {
        const h = 2.164 + k * 0.367;
        rod(steel, [side * 0.814, h, wall - dir * 0.83], [side * 0.814, h + k * 0.06, wall - dir * 0.71], 0.021, 'glow');
      }
      if (gap < 3 && side !== dir) continue;
      const span = gap - 1.73, centre = wall - dir * (0.756 + span / 2);
      box(0x4d4b49, side * 1.305, 1.3, centre, 0.28, 0.4, span, 'glow');
      box(0xf44b1e, side * 1.237, 1.549, centre, 0.452, 0.076, span, 'glow');
      box(0xf44b1e, side * 1.423, 1.866, centre, 0.08, 0.581, span, 'glow');
      rod(0xe7451a, [side * 1.012, 1.549, centre - span / 2 + 0.004], [side * 1.012, 1.549, centre + span / 2 - 0.004], 0.038, 'glow');
    }
  }
}
function cab(kit: Batch, d: number, near: boolean) {
  const {box,rod,strip,grid}=kit;
  // The inset screen leans inwards above the lamp apron.
  const profile = [
    [0.78, 10.75, 1.29],
    [1.03, 10.98, 1.34],
    [1.39, 11, 1.37],
    [1.93, 10.98, 1.38],
    [3.23, 10.78, 1.33],
    [3.45, 10.7, 1.29],
    [3.61, 10.55, 1.21],
    [3.7, 10.28, 1.12],
  ];
  for (const side of sides) {
    grid(orange, 7, profile.length, (i, j) => {
      const [y, z, w] = profile[j],
        angle = (i * Math.PI) / 12;
      return [
        side * (w + (Math.min(1.59, w + 0.214) - w) * Math.sin(angle)),
        y,
        d * (10.08 + (z - 10.08) * Math.cos(angle)),
      ];
    });
  }
  const row=(i:number):T.Vector3Tuple[]=>{
    const [y,z,w]=profile[i];
    const bow=[.25,.04,-.04,-.16,.045,.067,.024,0][i];
    return Array.from({length:13},(_,k)=>{
      const t=k/6-1;
      return [t*w,y+bow*(1-t*t),d*z];
    });
  };
  for (let i = 1; i < profile.length; i++) {
    strip(i===4?pane:i===3||i===5?0x10151c:orange,row(i-1),row(i),i===4?'glass':'paint');
  }
  strip(
    orange,
    [
      [-1.12, 3.7, d * 10.08],
      [1.12, 3.7, d * 10.08],
    ],
    [
      [-1.12, 3.7, d * 10.28],
      [1.12, 3.7, d * 10.28],
    ],
  );
  box(rubber, 0, 1.12, d * 10.44, 2.8, 0.12, 1.04);
  coupler(kit, d*11, d, near);
  for (const side of sides) {
    box(rubber, side * 1.18, 0.92, d * 10.71, 0.49, 0.21, 0.46);
    if(near) for(let j=0;j<4;j++)box(0x353b42,side*1.18,.843+j*.056,d*10.938,.482,.037,.091);
    for (const x of [0.89, 1.16]) {
      rod(rubber, [side * x, 1.57, d * 10.94], [side * x, 1.57, d * 10.997], 0.115, 'paint', 16);
      const lit = d < 0 ? x === 0.89 : x === 1.16;
      const color = d < 0 ? white : 0xff2311;
      rod(lit ? color : 0x522124, [side * x, 1.57, d * 10.997], [side * x, 1.57, d * 11], 0.074, 'glow', 16);
    }
    box(rubber,side*1.325,2.574,d*10.863,.089,1.45,.055,'paint',-d*.149);
    if(near){
      const arc=(f:number):T.Vector3Tuple=>[side*(1.205+.114*Math.cos(f)),2.032-.164*Math.sin(f),d*(10.976+.015*Math.sin(f))];
      strip(rubber,[arc(0),arc(.53),arc(1.05),arc(Math.PI/2)],
        [[side*1.347,2.032,d*10.975],[side*1.347,1.917,d*10.989],[side*1.336,1.86,d*10.992],[side*1.205,1.844,d*10.99]]);
    }
  }
  const destination=(y:number,z:number,bow:number):T.Vector3Tuple[]=>Array.from({length:7},(_,k)=>{
    const x=1.24-k*.2;
    return [-d*x,y+bow*(1-(x/1.30)**2),d*z];
  });
  strip(white,destination(3.24,10.795,.045),destination(3.438,10.721,.067),'print',[0,315/512,1,1]);
  const badge=(x:number,w:number,uv:[number,number,number,number])=>{
    const row=(y:number,z:number):T.Vector3Tuple[]=>sides.map(n=>[d*(x+n*w/2),y,d*z]);
    strip(white,row(1.158,10.994),row(1.329,11),'print',uv);
  };
  strip(white,[[-d*.104,1.658,d*10.998],[d*.104,1.658,d*10.998]],
    [[-d*.104,1.758,d*10.998],[d*.104,1.758,d*10.998]],'print',[241/768,.50,316/768,312/512]);
  badge(1.04,.535,signUV(d<0?3:0));
  badge(-.825,.436,[0,.50,167/768,312/512]);
  badge(-1.175,.17,[180/768,.50,236/768,312/512]);
  if (!near) return;

  box(0x525965, 0, 1.089, d * 9.39, 3, 0.03, 2.55, 'glow');
  rod(rubber,[-d*.96,1.91,d*10.981],[d*.31,1.838,d*10.98],.017);
  rod(rubber,[d*.31,1.838,d*10.98],[d*.863,1.79,d*10.98],.012);
}
function* slidingDoors(body: T.Group, materials: Materials, near: boolean, doors: number[], lights: Opening[]) {
  const moving = new T.Group();
  body.add(moving);
  const { box, rod, strip, finishing } = batch(moving, materials);
  const inner = near && follows() ? batch(moving, insides(furnished.fit, notices(), materials.print)) : undefined;
  for (const side of sides)
    for (const centre of doors)
      for (const dir of sides) {
        const z = centre + dir * 0.326,
          x = side * 1.564;
        box(rubber,x,1.221,z,.068,.242,.648);
        box(orange,x,1.411,z,.06,.138,.648);
        box(orange,x,3.004,z,.06,.251,.648);
        for(const s of sides)box(orange,x,2.18,z+s*.257,.06,1.40,.134);
        for(const s of sides)box(rubber,x,2.18,z+s*.184,.068,1.41,.029);
        for(const y of [1.487,1.855,2.862])box(rubber,x,y,z,.068,.036,.365);
        strip(pane,[[x,1.502,z-.17],[x,1.502,z+.17]],[[x,2.847,z-.17],[x,2.847,z+.17]],'glass');
        gasket(strip,side,1.564,z,.34,1.502,2.847,.034,!near);
        lights.push({side,left:z-.155,right:z+.155,base:1.505,top:2.844});
        box(0x42474c,side*1.599,1.225,z,.006,.173,.573);
        box(steel,side*1.599,1.117,z,.008,.024,.607);
        if (inner) furnished.leaf(inner, side, centre, dir);
        else if (near) {
          const inside = side*1.526;
          for(const [y,h] of [[1.292,.371],[3.004,.243]])box(0xe5e2d9,inside,y,z,.005,h,.618,'glow');
          for(const k of sides)box(0xe5e2d9,inside,2.18,z+k*.252,.005,1.4,.124,'glow');
          box(0xe5e2d9,inside,1.855,z,.006,.044,.38,'glow');
        }
        box(rubber,x,2.116,centre+dir*.012,.068,2.03,.02);
        for(const [r,color] of [[.056,0xffd24f],[.037,0x0b6554]]){
          rod(color,[x,2.15,centre+dir*.079],[side*(r>.04?1.602:1.606),2.15,centre+dir*.079],r,'paint',near?12:8);
        }
      }
  yield* finishing();
  if (inner) yield* inner.finishing();
  yield;
  return doorMotion(moving, doors);
}

export function doorMotion(moving:T.Group, doors:number[], travel=M300_LEAF_TRAVEL, throwX=.077) {
  // Two relative morphs move the paired leaves, including their glass, in one draw per finish.
  const meshes: T.Mesh[] = [];
  loosen(moving, 'door');
  for (const m of moving.children) {
    if (!(m instanceof T.Mesh)) continue;
    const g: T.BufferGeometry = m.geometry,
      p = g.getAttribute('position');
    g.morphTargetsRelative = true;
    g.morphAttributes.position = sides.map((side) => {
      const delta = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
      for (let i = 0; i < p.count; i++) {
        if (Math.sign(p.getX(i)) !== side) continue;
        const z = p.getZ(i),
          centre = doors.find((c) => Math.abs(c - z) < 0.7)!;
        delta.setXYZ(i, side * throwX, 0, Math.sign(z - centre) * travel);
      }
      return delta;
    });
    m.updateMorphTargets();
    meshes.push(m);
  }
  return (left: number, right: number) => {
    moving.position.x = quiver(moving);
    for (const mesh of meshes) {
      const weights = mesh.morphTargetInfluences!;
      weights[0] = left;
      weights[1] = right;
    }
  };
}

export function* buildCar(materials: Materials, near: boolean, i: number, doors: number[]) {
  const cabEnd = i===0 ? 1 : i===3 ? -1 : 0;
  const body = new T.Group(),
    kit = batch(body, materials),
    lights: Opening[] = [];
  const { box, strip, grid } = kit;
  /** On Ultra the room is made on its own, with its own light. */
  const furnish = near && follows(), plain = near && !furnish;
  const start = cabEnd === -1 ? -10.08 : cabEnd ? -10.6 : -10.655,
    end = cabEnd === 1 ? 10.08 : cabEnd ? 10.6 : 10.655;
  const mid = (start + end) / 2,
    len = end - start;
  box(0x282e35, 0, 0.828, mid, 3.065, 0.436, len);
  for(const s of sides)box(0x25272e,s*1.559,1.022,mid,.059,.145,len);
  box(edge, 0, 1.055, mid, 3.16, 0.087, len);
  box(orange, 0, 3.46, mid, 3.11, 0.29, len);
  box(0xde4518, 0, 3.641, mid, 2.69, 0.105, len);
  if (near) for (let k = -6; k <= 6; k++) box(0xb73919, k * 0.191, 3.696, mid, 0.016, 0.016, len);
  bogies(kit,7.85,1,near);
  for (const side of sides) {
    yield;
    grid(orange, 7, 2, (i, j) => {
      const a = (i * Math.PI) / 12;
      return [side * (1.334 + 0.254 * Math.cos(a)), 3.401 + 0.299 * Math.sin(a), j ? end : start];
    });
    if (near)
      for (const centre of [-6, 0, 6]) {
        box(edge, side * 1.278, 3.657, centre, 0.213, 0.047, 2.59);
        for (let j = 0; j < 14; j++) box(0x633526, side * 1.278, 3.685, centre - 1.17 + j * 0.18, 0.161, 0.014, 0.091);
      }
    box(orange, side * 1.54, 3.264, mid, 0.094, 0.28, len);
    if (plain) {
      box(0xacb7bd, side * 1.46, 3.204, mid, 0.072, 0.167, len - 0.01, 'glow');
      for (let z = -7; z <= 7; z += 2) box(0x929ca2, side * 0.54, 3.145, z, 0.032, 0.268, 0.07, 'glow');
    }
    let left = start;
    for (const right of [
      ...doors
        .slice()
        .reverse()
        .map((z) => z - 0.655),
      end,
    ]) {
      const width = right - left,
        z = (left + right) / 2,
        x = side * 1.531;
      box(orange, x, 1.42, z, 0.108, 0.65, width);
      box(orange, x, 3.016, z, 0.108, 0.24, width);
      box(0x22232a, side*1.587, 1.22, z, .01, .247, width);
      const cabWindow=cabEnd===-1&&left===start||cabEnd===1&&right===end;
      const panes = width > 4 || cabWindow ? 2 : 1,
        step = width / panes;
      for (let j = 0; j < panes; j++) {
        const c = left + step * (j + 0.5);
        for (const dir of sides) {
          box(orange, x, 2.318, c + dir * (step / 2 - 0.078), 0.108, 1.16, 0.156);
          box(rubber, x, 2.318, c + dir * (step / 2 - 0.185), 0.113, 1.16, 0.06);
        }
        for (const y of [1.795, 2.85]) box(rubber, x, y, c, 0.111, 0.11, step - 0.41);
        strip(
          pane,
          [
            [x, 1.845, c - step / 2 + 0.207],
            [x, 1.845, c + step / 2 - 0.207],
          ],
          [
            [x, 2.8, c - step / 2 + 0.207],
            [x, 2.8, c + step / 2 - 0.207],
          ],
          'glass',
        );
        gasket(strip,side,1.531,c,step-.418,1.845,2.8,.061,!near);
        lights.push({side,left:c-step/2+.215,right:c+step/2-.215,base:1.85,top:2.795});
        box(0x902d15,side*1.588,1.695,c,.009,.071,step-.32);
        box(orange,side*1.59,1.731,c,.010,.038,step-.3);
        if (near) {
          const lined = plain || cabWindow;
          if(lined) box(0xe0e2e2, side * 1.4655, 1.445, c, 0.023, 0.679, step, 'glow');
          if(!cabWindow){
            box(0x4c4845,side*1.57,3.076,c,.024,.218,1.27);
            for(let k=-13;k<=13;k++)box(0xb72d13,side*1.5845,3.076,c+k*.047,.009,.222,.036);
          }
          if(!lined) continue;
          box(0xc9d1d6, side * 1.4655, 3.083, c, 0.023, 0.409, step, 'glow');
          for(const dir of sides)box(0xe0e2e2,side*1.4655,2.322,c+dir*(step/2-.078),.023,1.113,.156,'glow');
          box(0x919ca0, side * 1.431, 1.786, c, 0.111, 0.049, step + 0.018, 'glow');
        }
      }
      left = right + 1.31;
    }
    for (const z of doors) {
      box(steel, side * 1.47, 1.078, z, 0.26, 0.044, 1.31);
      if (near) {
        if (plain) for (const dir of sides) {
          box(0xc9d1d2, side * 1.468, 2.365, z + dir * 0.732, 0.04, 1.51, 0.128, 'glow');
          box(0x81949d, side * 1.439, 2.178, z + dir * 0.732, 0.034, 0.15, 0.082, 'glow');
        }
        // The channel is fixed. The doors slide out under it.
        box(edge,side*1.588,3.147,z,.018,.024,2.62);
        box(rubber,side*1.595,3.13,z,.009,.010,2.62);
        for (const dir of sides) box(rubber, side * 1.532, 2.114, z + dir * 0.667, 0.117, 2.028, 0.034);
        if (plain) box(0xafc0cb, side * 1.43, 3.114, z, 0.112, 0.14, 1.36, 'glow');
      }
      box(rubber, side * 1.58, 3.215, z, 0.026, 0.13, 0.206);
      box(0xf7f0c5, side * 1.594, 3.215, z, 0.012, 0.075, 0.136, 'glow');
    }
    const outer=i<2?1:-1;
    printSide(kit,side,3.083,outer*9.235,.776,.249,signUV(i));
    if (near) {
      printSide(kit,side,3.054,doors[1]-2.45,1.76,.302,[0,315/512,1,1]);
      if(cabEnd)printSide(kit,side,1.554,outer*9.245,.597,.197,[0,.50,167/768,312/512]);
      bicycle(kit,side,-outer*9.06);
    }
    if (side !== cabEnd) {
      const z = side === -1 ? start : end;
      for (const a of sides) box(0xb5babe, a * 1.12, 2.197, z, 0.863, 2.194, 0.058);
      box(0x888d90, 0, 3.28, z, 1.4, 0.225, 0.058);
    }
  }
  yield;
  const from = cabEnd === -1 ? -8.14 : start, to = cabEnd === 1 ? 8.14 : end;
  if (plain) yield* saloon(kit, doors, from, to);
  yield;
  if (cabEnd) cab(kit, cabEnd, near);
  if (near && cabEnd) yield;
  const partition=near&&cabEnd?cabPartition(body,materials,cabEnd):undefined;
  yield* kit.finishing();
  const open = yield* slidingDoors(body, materials, near, doors, lights);
  if (near) {
    yield;
    letIn(body, 1.531, lights);
  }
  if (furnish) {
    const inner = new T.Group(), own = batch(inner, insides(furnished.fit, notices(), materials.print));
    inner.name = 'Room';
    const { hall, look } = yield* furnished.room(own, i, doors, from, to, cabEnd, lights.filter(o => o.left > from - 0.1 && o.right < to + 0.1));
    yield* own.finishing();
    leftBehind(inner, { paint: lined(furnished.fit) }, { from: from + 1, to: to - 1, aside: 0.4, floor: furnished.FLOOR }, 300 + i)('');
    body.add(inner);
    yield* dayIn(body, hall, look);
  }
  return { body, shell: body, partition, open };
}

// Opaque M300 cab/saloon leaf seen at both ends of unit 311. Its
// pane was a legacy visual placeholder. Use the same near lining materials
// as the retained seats, shell and cab instead of a QA mesh/material path.
export function cabPartition(body: T.Group, materials: Materials, cabEnd: number, l:StockGeometry['cab']=cabLayout, stock:MetroStock='M300') {
  const partition = new T.Group(), hinge = new T.Group();
  partition.name=stock+' cab partition';
  hinge.name=stock+' saloon-swing cab leaf';
  if(cabEnd>0)partition.rotation.y=Math.PI;
  body.add(partition);partition.add(hinge);
  hinge.position.set(l.left,0,l.partitionZ);
  const furnish=follows(),fit=stock==='M300'?furnished.fit:fits[stock];
  const kits=[partition,hinge].map(o=>batch(o,furnish?insides(fit,notices(),materials.print):materials));
  const [skin,moving]=furnish?kits.map(k=>{k.surface(5);return inRoom(k);}):kits;
  const wall=(a:number,b:number,y0:number,y1:number)=>skin.box(0xb3babf,
    (a+b)/2,(y0+y1)/2,l.partitionZ,b-a,y1-y0,l.bulkDepth*2,'glow');
  wall(-1.525,l.left,l.floor,l.roof);wall(l.right,1.525,l.floor,l.roof);wall(l.left,l.right,l.header,l.roof);
  const w=l.right-l.left;
  moving.box(0xc5c2b9,w/2,(l.floor+l.header)/2,0,w,l.header-l.floor,l.hingeDepth*2,'glow');
  for(const z of [-l.hingeDepth-.001,l.hingeDepth+.001]){
    const dir=Math.sign(z);
    moving.rod(0x727573,[w*.48,l.floor+1.54,z],[w*.48,l.floor+1.54,z+dir*.003],.011,'glow',10);
    moving.box(0xd1cec6,w-.094,l.floor+.93,z+dir*.010,.044,.073,.021,'glow');
    moving.rod(0x8c8980,[w-l.handleInset,l.floor+.95,z+dir*.021],[w-l.handleInset,l.floor+.95,z+dir*.047],.011,'glow',10);
  }
  skin.finish();moving.finish();
  return {group:partition,leaf:hinge,setAngle(angle:number){
    if(!Number.isFinite(angle)||angle<0||angle>l.fullOpen)return false;
    hinge.rotation.y=-angle;partition.updateMatrixWorld(true);return true;
  }};
}

export function buildGangway(materials: Materials, near: boolean) {
  const group = new T.Group(),
    { box, finish } = batch(group, materials);
  if (near && follows()) {
    const own = batch(group, insides(furnished.fit, notices(), materials.print));
    furnished.gangway(own);
    own.finish();
    for (const side of sides) box(0x474e54, side * 0.93, 2.121, 0, 0.06, 2.121, 0.98);
    box(0x494e54, 0, 3.25, 0, 2.03, 0.06, 0.98);
    finish();
    return group;
  }
  box(0x635f59, 0, 1.06, 0, 1.49, 0.072, 0.97, 'glow');
  if (near) for (let i = -7; i <= 7; i++) box(steel, i * 0.088, 1.0985, 0, 0.016, 0.008, 0.752, 'glow');
  box(0x494e54, 0, 3.19, 0, 2.03, 0.162, 0.98);
  for (const side of sides) {
    box(0x474e54, side * 0.84, 2.121, 0, 0.24, 2.121, 0.98);
    if (near)
      for (let k = -4; k <= 4; k++) {
        box(0x272c32, side * 0.987, 2.121, k * 0.092, 0.171, 2.125, 0.046);
        box(0xbfb5ac, side * 0.717, 2.121, k * 0.092, 0.036, 2.068, 0.079, 'glow');
      }
  }
  finish();
  return group;
}
