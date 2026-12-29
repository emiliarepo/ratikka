import { footwell, panels } from '../desk/footwell.js';
import {screenCase} from '../metro-screens/index.js'
import {bicycle,printSide,signUV,type Materials} from './finishes.js'
import type {MetroStock,StockGeometry} from '../metro-stock.js';
import {m300CabLayout as cabLayout} from './cab-layout.js';
import {bogies,coupler} from './gear.js';
import {M300_LEAF_TRAVEL} from './geometry.js';
import * as T from 'three';
import { batch, gasket, type Batch } from '../artic/geometry.js';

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

function saloon(kit: Batch, doors: number[], start: number, end: number) {
  const { box, rod, strip } = kit;
  const mid = (start + end) / 2,
    len = end - start;
  box(0x625e58, 0, 1.08, mid, 3.06, 0.04, len - 0.01, 'glow');
  box(0xe4e1d8, 0, 3.29, mid, 3.05, 0.05, len - 0.01, 'glow');
  box(0xaca298, 0, 3.258, mid, 1.16, 0.014, len, 'glow');
  for (const side of sides) {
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
export function cabLining({box,rod}:Batch,d:number,back:number,front:number,sill:number,trim:number){
  const centre=d*(back+front)/2,length=front-back;
  box(trim,0,3.347,centre-d*.315,2.966,.094,length-.63,'glow');
  box(trim,0,3.347,d*(front-.315),2.566,.094,.63,'glow');
  box(trim,0,(3.344+sill)/2,d*front,2.566,3.344-sill,.074,'glow');
  box(0x282d31,0,sill+.017,d*(front-.044),2.55,.042,.038,'glow');
  for(const s of sides){
    box(0x66696b,s*.828,3.293,centre,.023,.014,length,'glow');
    box(0x969899,s*1.14,3.286,centre,.256,.028,.737,'glow');
    box(0xecefe8,s*1.14,3.272,centre,.202,.014,.683,'glow');
    if(sill>3.18)continue;
    const x=s*.651,y=sill+.125,z=d*(front-.044);
    box(0x474d51,x,y,z,1.238,.154,.016,'glow');
    for(let i=-2;i<=2;i++)box(0x1d2123,x,y+.024*i,z-d*.009,1.173,.013,.012,'glow');
    for(const k of sides)rod(steel,[x+k*.6,y,z],[x+k*.6,y,z-d*.014],.009,'glow');
  }
}

// The runners sit outside the mat. A dark floor strip under each flange
// keeps its polished edge visible even in a tunnel.
export function seatTrim(strip:Batch['strip'],x:number,z:number,dir:number){
  for(const s of sides){
    const edge=(u:number,y:number):T.Vector3Tuple[]=>[.56,-.49].map(d=>[x+s*u,y,z+dir*d])
    const band=(ink:number,u:number,v:number,h:number,k=h)=>strip(ink,edge(u,h),edge(v,k),'glow')
    band(0x14191c,.276,.374,1.106)
    band(0x32383d,.293,.308,1.107,1.13)
    band(0x7f888c,.308,.32,1.13)
    band(0x171b1f,.32,.341,1.129)
    band(0x677076,.341,.353,1.13)
    band(0x252a30,.353,.36,1.13,1.107)
    // The cushion is just under the eye in portrait. Round the front piping
    // over the seat pan and inset the seam between the pad and side bolster.
    const pad=(u:number,h:number):T.Vector3Tuple[]=>[
      [x+s*u,1.593,z+dir*.276],[x+s*u,h-.006,z+dir*.261],[x+s*u,h,z+dir*.236],[x+s*u,h,z-dir*.205],
    ]
    if(s===-dir)strip(0x283344,pad(-.178,1.622),pad(.178,1.622),'glow')
    strip(0x111921,pad(.178,1.622),pad(.186,1.618),'glow')
    strip(0x647075,pad(.186,1.618),pad(.189,1.624),'glow')
    strip(0x354153,pad(.189,1.624),pad(.241,1.625),'glow')
    strip(0x202935,pad(.241,1.625),pad(.27,1.61),'glow')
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
  const cowl=0x9ca5a6,rail=0xafb6b5,deck=0x2d3033,hood=0x202327,trim=0x828684;
  cabLining(kit,d,8.15,10.643,3.221,0xb5b7b7);
  footwell(panels(strip,'glow'),0,1.104,d*10.023,.652,.66,-d);
  box(cowl,0,1.881,d*10.216,2.24,.249,.855,'glow');
  box(deck,0,2.007,d*10.074,1.62,.028,.496,'glow');
  box(hood,0,2.138,d*10.428,1.56,.258,.09,'glow',d*.32);
  box(cowl,0,2.279,d*10.467,1.72,.035,.157,'glow');
  box(0x9ea5a7,0,2.263,d*10.391,1.658,.014,.024,'glow');
  box(0x272929,0,2.326,d*10.583,.346,.108,.032,'glow');
  box(0x36393b,0,2.326,d*10.563,.286,.076,.011,'glow');
  box(0x141619,0,2.322,d*10.554,.255,.055,.008,'glow');
  for(const s of sides){
    const edge=(x:number):T.Vector3Tuple[]=>[[s*x,2.029,d*9.826],[s*x,2.086,d*9.853],
      [s*x,2.202,d*10.069],[s*x,2.262,d*10.266],[s*x,2.293,d*10.441]];
    strip(cowl,edge(.795),edge(1.104),'glow');
    strip(0xb9bdbb,edge(.795),edge(.795).map(([x,,z]):T.Vector3Tuple=>[x,1.99,z]),'glow');
    strip(cowl,edge(1.104),edge(1.104).map(([x,,z]):T.Vector3Tuple=>[x,1.99,z]),'glow');
    box(cowl,s*.949,2.013,d*9.821,.315,.036,.014,'glow');
    box(rubber,s*1.546,2.36,d*9.845,.086,1.25,.056);
    box(orange,s*1.55,2.37,d*9.99,.1,.436,.228);
    box(0xc9cbc8,s*1.192,2.543,d*10.526,.09,1.028,.116,'glow');
    box(0x313739,s*1.099,2.554,d*10.522,.154,.329,.074,'glow');
    box(0x141c21,s*1.099,2.554,d*10.474,.132,.299,.022,'glow');
    box(0x455356,s*1.099,2.57,d*10.463,.111,.212,.013,'glow');
    for(let j=0;j<4;j++)box(j?trim:0x4abc73,s*(1.056+j*.026),2.441,d*10.463,.014,.009,.012,'glow');
    rod(rail,[s*1.1,2.314,d*10.52],[s*1.1,2.473,d*10.52],.016,'glow');
  }
  box(0x343a3c,d*.668,2.119,d*10.367,.121,.083,.012,'glow',d*.32);
  for(let n=0;n<6;n++)box(0x14191c,d*.668,2.094+n*.011,d*(10.342+n*.0036),.089,.005,.009,'glow');
  for(const x of [-.74,-.594,-.15,.173,.466,.72]){
    box(0x101214,-d*x,2.138,d*10.378,.01,.238,.012,'glow',d*.32);
    for(const y of [2.035,2.236]){
      const z=10.372+(y-2.138)*.331;
      rod(rail,[-d*x,y,d*z],[-d*x,y,d*(z-.009)],.005,'glow',7);
    }
  }
  const yellow=0xe6b829,red=0xbe2921;
  for(const [i,tint] of [red,yellow,yellow,red,yellow,yellow,hood,yellow,hood].entries()){
    const x=-d*(.231+i%3*.083),y=2.21-Math.floor(i/3)*.07,z=10.371+(y-2.138)*.331;
    rod(rail,[x,y,d*z],[x,y,d*(z-.018)],.023,'glow',14);
    rod(tint,[x,y,d*(z-.018)],[x,y,d*(z-.023)],.018,'glow',14);
    box(0xa6a59b,x,y-.029,d*(z-.019),.04,.002,.003,'glow');
  }
  for(const [i,tint] of [0xe8ecdb,0x68b145,red,yellow].entries())
    box(tint,-d*(.53+i*.041),2.197,d*10.38,.025,.02,.012,'glow');
  for(const [x,tint] of [[.537,hood],[.663,red]]){
    rod(rail,[-d*x,2.11,d*10.36],[-d*x,2.11,d*10.349],.033,'glow',16);
    rod(tint,[-d*x,2.11,d*10.349],[-d*x,2.11,d*10.309],.025,'glow',16);
  }
  seatTrim(strip,0,d*9.23,d);
  box(0x1e2022,d*.277,2.023,d*10.063,.767,.008,.345,'glow');
  for(const x of [.641,.476,.152,-.089])box(trim,d*x,2.029,d*10.06,.002,.002,.305,'glow');
  for(const z of [9.908,10.212])box(trim,d*.277,2.029,d*z,.73,.002,.002,'glow');
  const panel=[
    [0x22a266,yellow,yellow,0,yellow,yellow,yellow,0],
    [0,yellow,yellow,yellow,hood,yellow,0,0],
    [red,-1,0,red,-1,hood,0,0x2894d8],
  ];
  for(const [row,colors] of panel.entries())for(const [col,tint] of colors.entries()){
    if(!tint)continue;
    const x=d*(.604-col*.092),z=d*(10.155-row*.096);
    rod(rail,[x,2.028,z],[x,2.033,z],.024,'glow',12);
    rod(tint<0?hood:tint,[x,2.033,z],[x,2.039,z],.018,'glow',12);
    if(tint<0)rod(0x101214,[x,2.036,z],[x,2.087,z+d*.004],.007,'glow',10);
    box(trim,x,2.029,z+d*.032,.038,.002,.002,'glow');
  }
  box(hood,-d*.255,2.035,d*10.045,.17,.029,.251,'glow');
  box(0x101418,-d*.255,2.051,d*10.045,.037,.005,.173,'glow');
  rod(rail,[-d*.392,2.023,d*10],[-d*.392,2.04,d*10],.015,'glow',12);
  for(const x of [.482,.712]){
    rod(rail,[-d*x,2.033,d*9.93],[-d*x,2.033,d*10.126],.009,'glow');
    for(const z of [9.93,10.126])rod(rail,[-d*x,2.023,d*z],[-d*x,2.034,d*z],.01,'glow');
  }
  box(rubber,-d*.598,2.057,d*10.066,.045,.072,.062,'glow');
  box(0x11151c,-d*.598,2.101,d*10.066,.073,.018,.062,'glow');
  rod(0xe4aa37,[d*.61,1.956,d*9.769],[-d*.12,1.956,d*9.769],.017,'glow',12);
  for(const x of [.61,-.12])rod(0xe4aa37,[d*x,1.956,d*9.769],[d*x,1.981,d*9.81],.017,'glow');
  box(0x1d2125,0,1.54,d*9.23,.54,.13,.55,'glow');
  box(0x252930,0,1.91,d*8.95,.55,.88,.16,'glow');
  rod(rubber,[-d*.96,1.91,d*10.981],[d*.31,1.838,d*10.98],.017);
  rod(rubber,[d*.31,1.838,d*10.98],[d*.863,1.79,d*10.98],.012);
}
function* slidingDoors(body: T.Group, materials: Materials, near: boolean, doors: number[]) {
  const moving = new T.Group();
  body.add(moving);
  const { box, rod, strip, finishing } = batch(moving, materials);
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
        box(0x42474c,side*1.599,1.225,z,.006,.173,.573);
        box(steel,side*1.599,1.117,z,.008,.024,.607);
        if (near) {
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
  return doorMotion(moving, doors);
}

export function doorMotion(moving:T.Group, doors:number[], travel=M300_LEAF_TRAVEL, throwX=.077) {
  // Two relative morphs move the paired leaves, including their glass, in one draw per finish.
  const meshes: T.Mesh[] = [];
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
    kit = batch(body, materials);
  const { box, strip, grid } = kit;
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
    if (near) {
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
        box(0x902d15,side*1.588,1.695,c,.009,.071,step-.32);
        box(orange,side*1.59,1.731,c,.010,.038,step-.3);
        if (near) {
          box(0xe0e2e2, side * 1.4655, 1.445, c, 0.023, 0.679, step, 'glow');
          if(!cabWindow){
            box(0x4c4845,side*1.57,3.076,c,.024,.218,1.27);
            for(let k=-13;k<=13;k++)box(0xb72d13,side*1.5845,3.076,c+k*.047,.009,.222,.036);
          }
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
        for (const dir of sides) {
          box(0xc9d1d2, side * 1.468, 2.365, z + dir * 0.732, 0.04, 1.51, 0.128, 'glow');
          box(0x81949d, side * 1.439, 2.178, z + dir * 0.732, 0.034, 0.15, 0.082, 'glow');
        }
        // The channel is fixed. The doors slide out under it.
        box(edge,side*1.588,3.147,z,.018,.024,2.62);
        box(rubber,side*1.595,3.13,z,.009,.010,2.62);
        for (const dir of sides) box(rubber, side * 1.532, 2.114, z + dir * 0.667, 0.117, 2.028, 0.034);
        box(0xafc0cb, side * 1.43, 3.114, z, 0.112, 0.14, 1.36, 'glow');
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
  if (near) saloon(kit, doors, cabEnd === -1 ? -8.14 : start, cabEnd === 1 ? 8.14 : end);
  yield;
  if (cabEnd) cab(kit, cabEnd, near);
  const partition=near&&cabEnd?cabPartition(body,materials,cabEnd):undefined;
  yield* kit.finishing();
  return { body, partition, open: yield* slidingDoors(body, materials, near, doors) };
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
  const skin=batch(partition,materials),moving=batch(hinge,materials);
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
