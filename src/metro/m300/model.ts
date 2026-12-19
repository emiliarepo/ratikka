import type {MetroStock,StockGeometry} from '../stock.js';
import {m300CabLayout as cabLayout} from './cab-layout.js';
import {bogies,coupler} from './gear.js';
import {M300_LEAF_TRAVEL} from './geometry.js';
import * as T from 'three';
import { batch, type Batch } from '../../tram/geometry.js';

const orange = 0xff4c15,
  edge = 0xc82f0c,
  rubber = 0x171b22,
  steel = 0x899397,
  pane = 0x28414d,
  white = 0xfaffff;
const sides = [-1, 1];
export function signUV(i:number):[number,number,number,number]{
  return [(320+i*112)/768,.50,(432+i*112)/768,312/512]
}

export function finishes(near: boolean,stock:MetroStock = 'M300') {
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas');
  if (canvas) {
    canvas.width = 768;
    canvas.height = 512;
  }
  const map = canvas ? new T.CanvasTexture(canvas) : new T.Texture();
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const attrs = { side: T.DoubleSide, vertexColors: true };
  const paint = new T.MeshPhongMaterial({ ...attrs, shininess: 42, specular: 0x303338 });
  const glass = near
    ? new T.MeshPhongMaterial({
        ...attrs,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        shininess: 95,
        specular: 0x9daeae,
      })
    : paint;
  glass.forceSinglePass = true;
  if (near) glass.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 paneView;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec3 eye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      bool outside = abs(position.x) > 1.49 && eye.x * sign(position.x) > 1.6
        || abs(position.z) > 10.25 && eye.z * sign(position.z) > 10.78;
      paneView = outside ? eye - position : vec3(0.);
      `,
    );
    shader.fragmentShader = 'varying vec3 paneView;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if (dot(paneView,paneView) > .001) {
        float rise = normalize(paneView).y;
        float grazing = 1. - abs(dot(normal,normalize(vViewPosition)));
        outgoingLight *= .5 + smoothstep(-.06,.02,-rise);
        outgoingLight += vec3(.022, .032, .046) * (1.-smoothstep(.0,.038,abs(rise+.061)));
        diffuseColor.a = .67 + .28 * grazing;
      }
      #include <opaque_fragment>
      `,
    );
  };
  const glow = new T.MeshBasicMaterial(attrs);
  const lining = 'varying vec3 liningPoint; varying float mirroredStrip; varying vec3 reflected;\n';
  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = lining + shader.vertexShader.replace(
      '#include <color_vertex>',
      `
   #include <color_vertex>
   liningPoint = position;
   vec3 localEye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
   reflected = reflect(normalize(position-localEye), normal);
   float path = 2.09 / max(.3, localEye.y - 1.1);
   mirroredStrip = position.x + (position.x - localEye.x) * path;
   float ambient = .81 + .13 * normal.y + .08 * normal.x;
   float pool = .92 + .08 * cos(position.z * 1.8);
   vColor.rgb *= position.y > 3.15 || position.y < 1.65 && abs(position.z) > 10.67
    ? 1. : ambient * pool * (.76 + .24 * smoothstep(1.1, 2.45, position.y));
  `,
    );
    shader.fragmentShader = lining + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float x = abs(liningPoint.x), y = liningPoint.y;
      float lamp = .94 + .06 * cos(liningPoint.z * 1.9);
      if (abs(y - 1.10) < .002) {
        float openFloor = 1. - smoothstep(.26, .8, x);
        float highlight = 1. - smoothstep(.01, .59, abs(abs(mirroredStrip)-1.01));
        outgoingLight *= .33 + .51 * openFloor;
        outgoingLight += vec3(.092, .083, .066) * openFloor * highlight * lamp;
      } else if (abs(y - 3.251) < .002 && x < .58) {
        outgoingLight *= .48 + .26 * x;
        outgoingLight += vec3(.36, .34, .3) * lamp * (1. - smoothstep(0., .076, abs(x - .46)));
      } else if (y > 1.15 && y < 3.175 && abs(liningPoint.z) < 10.67) {
        outgoingLight *= lamp * (.7 + .30 * smoothstep(1.15, 2.25, y));
        float seat = smoothstep(.34,.52,outgoingLight.r - outgoingLight.g);
        float steel = smoothstep(.18,.36,outgoingLight.g) * step(outgoingLight.r,outgoingLight.b);
        float stripX = liningPoint.x + reflected.x * (3.19-y) / max(.035,reflected.y);
        float light = 1. - smoothstep(.02,.23,abs(abs(stripX)-1.01));
        float edge = 1. - smoothstep(.015,.22,abs(reflected.z-.54));
        outgoingLight += (lamp * light * .33 + edge * .19) * (seat + steel);
        outgoingLight *= 1. - steel * .37 * smoothstep(.25,.68,abs(reflected.x));
      }
      #include <opaque_fragment>
      `,
    );
  };
  const materials = { paint, glass, glow, print: new T.MeshBasicMaterial({ ...attrs, map, alphaTest: .39 }) };
  function setDestination(line: string, fi: string, sv: string) {
    const c = canvas?.getContext('2d');
    if (!c) return;
    c.fillStyle = stock==='M100'?'#0c1722':'#11191e';
    c.fillRect(0,0,768,256);
    c.textBaseline='middle';
    c.fillStyle='#f8fdff';
    c.shadowColor=stock==='M100'?'#9cbcff':'#d0e7ff';
    c.shadowBlur=stock==='M300'?3:18;
    c.font='bold 157px Arial';
    c.fillText(line,12,100,154);
    c.font='bold 96px Arial';
    c.fillText(fi.toUpperCase(),182,54,566);
    c.fillText(sv.toUpperCase(),182,145,566);
    c.shadowBlur=0;
    c.fillStyle='rgba(16, 32, 54, .65)';
    const grid=stock==='M100'?8:6;
    for(let i=grid;i<768;i+=grid)c.fillRect(i,0,1.3,200);
    for(let i=grid;i<200;i+=grid)c.fillRect(0,i,768,1.3);
    c.clearRect(0,200,768,56);
    c.fillStyle='white';
    c.strokeStyle='white';
    c.lineWidth=2;
    c.beginPath();
    c.arc(35,228,17,0,Math.PI*2);
    c.stroke();
    for(let k=0;k<8;k++){
      c.beginPath();
      c.arc(35+21*Math.cos(k*Math.PI/4),228+21*Math.sin(k*Math.PI/4),4,0,Math.PI*2);
      c.stroke();
    }
    c.fillRect(77,205,2,47);
    c.font='bold 25px Arial';
    c.fillText('HSL',99,217);
    c.fillText('HRT',99,240);
    c.font = 'bold 49px Arial';
    c.textAlign='center';
    for (let i=0;i<4;i++){
      const label=stock==='M300'?'309-'+'ABCD'[i]:String((stock === 'M100' ? 147 : 205)+i);
      c.fillText(label,376+112*i,230,102);
    }
    c.textAlign='left';
    c.fillStyle='#094198';
    c.fillRect(182,202,52,52);
    c.fillStyle='#ffcb31';
    c.fillRect(197,218,22,4);
    for(const x of [198,206,214])c.fillRect(x,213,3,7);
    c.fillStyle='#fafafa';
    c.fillRect(193,232,30,5);
    for(let i=0;i<5;i++){
      c.beginPath();
      c.arc(188+10*i,242,5,0,Math.PI*2);
      c.fill();
    }
    c.fillRect(183,242,50,12);
    c.fillStyle = '#10100d';
    c.fillRect(0, 256, 768, 128);
    c.fillStyle = '#ffb51f';
    c.font = 'bold 84px monospace';
    c.textAlign = 'center';
    c.fillText(fi === 'Ei liikenteessä' ? fi.toUpperCase() : line + ' ' + fi.toUpperCase(), 384, 325, 719);
    c.textAlign = 'left';
    c.fillStyle = '#f2f2eb';
    c.fillRect(0, 384, 768, 128);
    c.fillStyle = '#12569a';
    c.fillRect(0, 384, 768, 24);
    c.fillRect(0, 404, 112, 108);
    c.fillRect(656, 404, 112, 108);
    c.fillStyle = '#fff';
    c.font = 'bold 35px Arial';
    c.fillText('112', 24, 462);
    c.fillText('HSL', 674, 462);
    c.fillStyle = '#1f4a71';
    c.font = 'bold 22px Arial';
    c.fillText('Hätätilanteessa', 137, 439);
    c.fillText('I en nödsituation', 393, 439);
    c.font = '18px Arial';
    c.fillText('Ota yhteys kuljettajaan', 137, 477);
    c.fillText('Kontakta föraren', 393, 477);
    if (stock!=='M300') {
      c.fillStyle='#114979';
      c.fillRect(0,384,112,128);
      c.fillStyle='#ecf7ff';
      c.fillRect(0,414,96,98);
      c.fillStyle='white';
      c.font='bold 15px Arial';
      c.fillText('HSL   HRT',8,400);
      c.fillStyle='#f14b11';
      c.fillRect(23,420,48,38);
      c.fillStyle='white';
      c.textAlign='center';
      c.font='bold 31px Arial';
      c.fillText(line,47,442,44);
      c.fillStyle='#14364b';
      c.font='bold 14px Arial';
      c.fillText(fi,47,477,88);
      c.font='13px Arial';
      c.fillText(sv,47,496,88);
      c.textAlign='left';
    }
    map.needsUpdate = true;
  }
  return { materials, map, setDestination };
}
export type Materials = ReturnType<typeof finishes>['materials'];

function saloon({ box, rod, strip }: Batch, doors: number[], start: number, end: number) {
  const mid = (start + end) / 2,
    len = end - start;
  box(0x625e58, 0, 1.08, mid, 3.06, 0.04, len, 'glow');
  box(0xe4e1d8, 0, 3.29, mid, 3.05, 0.05, len, 'glow');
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
    rod(0x899ba4, [side * 0.54, 3, start], [side * 0.54, 3, end], 0.024, 'glow');
    for (const z of doors) {
      for (const dir of sides) {
        const p = z + dir * 0.87;
        rod(0xabbac1, [side * 0.54, 1.1, p], [side * 0.54, 3.3, p], 0.026, 'glow');
        rod(0xe4eaec, [side * 0.54, 2.4, p], [side * 1.48, 2.4, p], 0.02, 'glow');
        box(0x99a9b0, x, 1.51, p, 0.91, 0.8, 0.046, 'glow');
        box(0xbfdde3, x, 2.15, p, 0.88, 0.48, 0.012, 'glass');
      }
      strip(white, [[side * 1.406, 2.935, z - side * 0.81], [side * 1.406, 2.935, z + side * 0.81]],
        [[side * 1.244, 3.157, z - side * 0.81], [side * 1.244, 3.157, z + side * 0.81]], 'print', [0, 0, 1, 127 / 512]);
      box(0xf1c752, side * 1.43, 1.103, z, 0.09, 0.006, 1.3, 'glow');
    }
    function row(seat: number, dir: number) {
      for (const split of sides) {
        const u = x + split * 0.225;
        box(0xff4416, u, 1.535, seat, 0.436, 0.115, 0.45, 'glow');
        rod(0xe24618, [u - 0.217, 1.536, seat - dir * 0.225], [u + 0.217, 1.536, seat - dir * 0.225], 0.057, 'glow');
        box(0xff461a, u, 1.82, seat + dir * 0.226, 0.436, 0.63, 0.091, 'glow', -dir * 0.12);
        box(0xf0390f, u, 1.79, seat + dir * 0.277, 0.381, 0.46, 0.015, 'glow', -dir * 0.12);
      }
      rod(0xff6a38, [x - 0.425, 2.13, seat + dir * 0.265], [x + 0.425, 2.13, seat + dir * 0.265], 0.045, 'glow');
    }
    for (const z of [doors[1] - 3.5, doors[1] + 3.5]) {
      box(0x56606a, x, 1.305, z, 0.73, 0.39, 4.59, 'glow');
      for (const dir of sides) for (const offset of [0.42, 1.25, 2.08]) row(z + dir * offset, dir);
    }
    for (const dir of sides) {
      const wall = dir === 1 ? end : start;
      const gap = Math.abs(wall - (dir === 1 ? doors[0] : doors[2]));
      if (gap < 2.5) continue;
      const z = wall - dir * 0.36;
      box(0xe5e2d9, side * 1.086, 2.067, z, 0.776, 1.93, 0.68, 'glow');
      box(0x565554, side * 1.086, 1.155, z, 0.795, 0.109, 0.693, 'glow');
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
      rod(0xe7451a, [side * 1.012, 1.549, centre - span / 2], [side * 1.012, 1.549, centre + span / 2], 0.038, 'glow');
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
    [1.79, 10.98, 1.38],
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
  for (let i = 1; i < profile.length; i++) {
    const row = ([y, z, w]: number[]): T.Vector3Tuple[] => [
      [-w, y, d * z],
      [w, y, d * z],
    ];
    strip(
      i === 4 ? pane : i === 3 || i === 5 ? 0x10151c : orange,
      row(profile[i - 1]),
      row(profile[i]),
      i === 4 ? 'glass' : 'paint',
    );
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
    if(near) for(let j=0;j<4;j++)box(0x353b42,side*1.18,.843+j*.056,d*10.938,.489,.037,.091);
    for (const x of [0.89, 1.16]) {
      rod(rubber, [side * x, 1.57, d * 10.94], [side * x, 1.57, d * 10.997], 0.115, 'paint', 16);
      const lit = d < 0 ? x === 0.89 : x === 1.16;
      const color = d < 0 ? white : 0xff2311;
      rod(lit ? color : 0x522124, [side * x, 1.57, d * 10.997], [side * x, 1.57, d * 11], 0.074, 'glow', 16);
    }
    box(rubber, side * 1.325, 2.51, d * 10.86, 0.084, 1.52, 0.045, 'paint', -d * 0.137);
  }
  strip(
    white,
    [
      [-d * 1.24, 3.24, d * 10.789],
      [-d * 0.04, 3.24, d * 10.789],
    ],
    [
      [-d * 1.24, 3.438, d * 10.717],
      [-d * 0.04, 3.438, d * 10.717],
    ],
    'print',
    [0, 315 / 512, 1, 1],
  );
  const badge=(x:number,w:number,uv:[number,number,number,number])=>{
    const row=(y:number,z:number):T.Vector3Tuple[]=>sides.map(n=>[d*(x+n*w/2),y,d*z]);
    strip(white,row(1.158,10.994),row(1.329,11),'print',uv);
  };
  badge(1.04,.535,signUV(d<0?3:0));
  badge(-.825,.436,[0,.50,167/768,312/512]);
  badge(-1.175,.17,[180/768,.50,236/768,312/512]);
  if (!near) return;

  box(0x525965, 0, 1.085, d * 9.39, 3, 0.03, 2.55, 'glow');
  const cowl=0xe0e1dc,rail=0xafb6b5,deck=0x2d3033,hood=0x202327,trim=0x828684;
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
    box(0x141c21,s*1.099,2.554,d*10.478,.132,.299,.022,'glow');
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
      rod(rail,[-d*x,y,d*z],[-d*x,y,d*(z-.009)],.005,'glow',8);
    }
  }
  const yellow=0xe6b829,red=0xbe2921;
  for(const [i,tint] of [red,yellow,yellow,red,yellow,yellow,hood,yellow,hood].entries()){
    const x=-d*(.231+i%3*.083),y=2.21-Math.floor(i/3)*.07,z=10.371+(y-2.138)*.331;
    rod(rail,[x,y,d*z],[x,y,d*(z-.018)],.023,'glow',16);
    rod(tint,[x,y,d*(z-.018)],[x,y,d*(z-.023)],.018,'glow',16);
    box(0xa6a59b,x,y-.029,d*(z-.019),.04,.002,.003,'glow');
  }
  for(const [i,tint] of [0xe8ecdb,0x68b145,red,yellow].entries())
    box(tint,-d*(.53+i*.041),2.197,d*10.38,.025,.02,.012,'glow');
  for(const [x,tint] of [[.537,hood],[.663,red]]){
    rod(rail,[-d*x,2.11,d*10.36],[-d*x,2.11,d*10.349],.033,'glow',16);
    rod(tint,[-d*x,2.11,d*10.349],[-d*x,2.11,d*10.309],.025,'glow',16);
  }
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
    rod(rail,[x,2.028,z],[x,2.033,z],.024,'glow',14);
    rod(tint<0?hood:tint,[x,2.033,z],[x,2.039,z],.018,'glow',14);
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
  box(0x1d2125,0,1.55,d*9.23,.54,.15,.55,'glow');
  box(0x252930,0,1.91,d*8.95,.55,.88,.16,'glow');
  rod(rubber, [-1.11, 1.81, d * 10.958], [0.22, 1.86, d * 10.952], 0.018);
  rod(rubber, [0.22, 1.86, d * 10.952], [1.03, 1.75, d * 10.961], 0.012);
}
function slidingDoors(body: T.Group, materials: Materials, near: boolean, doors: number[]) {
  const moving = new T.Group();
  body.add(moving);
  const { box, strip, finish } = batch(moving, materials);
  for (const side of sides)
    for (const centre of doors)
      for (const dir of sides) {
        const z = centre + dir * 0.326,
          x = side * 1.564;
        box(orange, x, 1.416, z, 0.069, 0.632, 0.648);
        box(orange, x, 3.019, z, 0.069, 0.222, 0.648);
        for (const s of sides) box(rubber, x, 2.32, z + s * 0.294, 0.068, 1.178, 0.061);
        for (const y of [1.759, 2.88]) box(rubber, x, y, z, 0.067, 0.058, 0.536);
        strip(
          pane,
          [
            [x, 1.78, z - 0.27],
            [x, 1.78, z + 0.27],
          ],
          [
            [x, 2.86, z - 0.27],
            [x, 2.86, z + 0.27],
          ],
          'glass',
        );
        if (near) {
          const inside = side * 1.526;
          box(0xe5e2d9, inside, 1.416, z, 0.005, 0.626, 0.619, 'glow');
          box(0xe5e2d9, inside, 3.019, z, 0.005, 0.219, 0.619, 'glow');
          for (const k of sides) box(0xe5e2d9, inside, 2.32, z + k * 0.293, 0.005, 1.18, 0.044, 'glow');
          box(rubber, x, 2.116, centre + dir * 0.012, 0.071, 2.03, 0.02);
          box(0xe4e7e4, x, 1.35, z, 0.072, 0.054, 0.612);
        }
      }
  finish();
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

export function buildCar(materials: Materials, near: boolean, cabEnd: number, doors: number[]) {
  const body = new T.Group(),
    kit = batch(body, materials);
  const { box, rod, strip, grid } = kit;
  const start = cabEnd === -1 ? -10.08 : cabEnd ? -10.6 : -10.655,
    end = cabEnd === 1 ? 10.08 : cabEnd ? 10.6 : 10.655;
  const mid = (start + end) / 2,
    len = end - start;
  box(0x282e35, 0, 0.828, mid, 3.065, 0.436, len);
  box(edge, 0, 1.055, mid, 3.16, 0.087, len);
  box(orange, 0, 3.46, mid, 3.11, 0.29, len);
  box(0xde4518, 0, 3.641, mid, 2.69, 0.105, len);
  if (near) for (let k = -6; k <= 6; k++) box(0xb73919, k * 0.191, 3.692, mid, 0.016, 0.016, len);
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
      box(0xacb7bd, side * 1.46, 3.204, mid, 0.072, 0.167, len, 'glow');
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
      const panes = width > 4 ? 2 : 1,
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
        if (near) {
          box(0xe0e2e2, side * 1.47, 1.445, c, 0.032, 0.679, step, 'glow');
          box(0xc9d1d6, side * 1.47, 3.083, c, 0.032, 0.409, step, 'glow');
          for(const dir of sides)box(0xe0e2e2,side*1.47,2.32,c+dir*(step/2-.078),.032,1.149,.156,'glow');
          box(0x919ca0, side * 1.431, 1.786, c, 0.111, 0.049, step, 'glow');
        }
      }
      left = right + 1.31;
    }
    for (const z of doors) {
      box(steel, side * 1.47, 1.078, z, 0.26, 0.044, 1.31);
      if (near) {
        for (const dir of sides) {
          box(0xc9d1d2, side * 1.47, 2.365, z + dir * 0.732, 0.044, 1.51, 0.128, 'glow');
          box(0x81949d, side * 1.439, 2.178, z + dir * 0.732, 0.034, 0.15, 0.082, 'glow');
        }
        for (const dir of sides) box(rubber, side * 1.532, 2.114, z + dir * 0.667, 0.117, 2.028, 0.034);
        box(0xafc0cb, side * 1.43, 3.114, z, 0.112, 0.14, 1.36, 'glow');
      }
      box(rubber, side * 1.58, 3.215, z, 0.026, 0.13, 0.206);
      box(0xf7f0c5, side * 1.594, 3.215, z, 0.012, 0.075, 0.136, 'glow');
    }
    if (near) {
      const x = side * 1.595,
        z = doors[1] - 2.45;
      strip(
        white,
        [
          [x, 2.905, z + side * 0.88],
          [x, 2.905, z - side * 0.88],
        ],
        [
          [x, 3.21, z + side * 0.88],
          [x, 3.21, z - side * 0.88],
        ],
        'print',
        [0, 315 / 512, 1, 1],
      );
    }
    if (side !== cabEnd) {
      const z = side === -1 ? start : end;
      for (const a of sides) box(0xb5babe, a * 1.12, 2.197, z, 0.863, 2.194, 0.058);
      box(0x888d90, 0, 3.28, z, 1.4, 0.225, 0.058);
    }
  }
  if (near) saloon(kit, doors, cabEnd === -1 ? -8.14 : start, cabEnd === 1 ? 8.14 : end);
  if (cabEnd) cab(kit, cabEnd, near);
  const partition=near&&cabEnd?cabPartition(body,materials,cabEnd):undefined;
  kit.finish();
  return { body, partition, open: slidingDoors(body, materials, near, doors) };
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
  box(0x635f59, 0, 1.063, 0, 1.49, 0.072, 0.98, 'glow');
  if (near) for (let i = -7; i <= 7; i++) box(steel, i * 0.088, 1.1, 0, 0.016, 0.005, 0.752, 'glow');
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

// The seated camera rides in the leading car. Only its fixed batches need these variants.
export function saloonLighting(body: T.Group, materials: Materials) {
  const lining = materials.glow.clone();
  const panes = materials.glass.clone();
  const tunnel = new T.Vector2();
  lining.onBeforeCompile = (shader, renderer) => {
    materials.glow.onBeforeCompile(shader, renderer);
    shader.uniforms.tunnel = { value: tunnel };
    shader.vertexShader = 'uniform vec2 tunnel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      // Bore fixtures alternate sides every 18 m. Fade well before the next bay.
      float s = tunnel.x - position.z;
      float lamp = floor(s / 18. + .5);
      float side = 1. - 2. * mod(lamp, 2.);
      float spill = 1. - smoothstep(0., 6., abs(s - lamp * 18.));
      spill *= smoothstep(-1.6, 1.6, side * position.x);
      if (position.y > 1.3 && position.y < 3.15 && position.z > -8.1 && position.z < 10.6)
        vColor.rgb += tunnel.y * spill * (vColor.rgb + .13) * vec3(.38, .24, .12);
      `,
    );
  };
  panes.onBeforeCompile = (shader) => {
    shader.uniforms.tunnel = { value: tunnel };
    shader.vertexShader = 'varying vec2 reflection;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      // Inverse rigid transform of the eye into car space.
      vec3 eye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
      // Project the mirrored ceiling strips (|x| = 1.01, y = 3.19) onto the pane.
      float gap = abs(position.x - eye.x);
      vec2 height = (3.19 - eye.y) * gap / (gap + vec2(.521, 2.541));
      reflection = abs(position.x) > 1.52 && position.z > -8.1 ? position.y - eye.y - height : vec2(1.);
      `,
    );
    shader.fragmentShader = 'uniform vec2 tunnel; varying vec2 reflection;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec2 strip = 1. - smoothstep(vec2(.025, .004), vec2(.085, .018), abs(reflection));
      outgoingLight += tunnel.y * dot(strip, vec2(.14, .10)) * vec3(.9, .97, 1.);
      #include <opaque_fragment>
      `,
    );
  };
  const fixed = body.children.filter((child): child is T.Mesh => child instanceof T.Mesh);
  return {
    update(s: number, darkness: number) {
      const changed = Boolean(tunnel.y) !== Boolean(darkness);
      tunnel.set(s, darkness);
      if (!changed) return;
      for (const mesh of fixed) {
        if (mesh.material === materials.glow || mesh.material === lining)
          mesh.material = darkness ? lining : materials.glow;
        if (mesh.material === materials.glass || mesh.material === panes)
          mesh.material = darkness ? panes : materials.glass;
      }
    },
    dispose() {
      lining.dispose();
      panes.dispose();
    },
  };
}
