import * as T from 'three'
import type {Vector3Tuple as Point} from 'three'
import type {Batch} from '../artic/geometry.js'
import type {MetroStock} from '../metro-stock.js'
import { initialLevel } from '../../render/levels.js';
import {coat,farShape,glassShape,liningColour,litLining,paneColour,stationLit,tunnel} from './shades.js'
import {roomOf,type Behind} from '../saloon/glass.js'
import {follows} from '../saloon/daylit.js'
import {STRIP} from './room.js'
import {dress,painted} from '../../render/dress.js'

const sides=[-1,1],white=0xfaffff

export function printSide({strip}:Batch,side:number,y:number,z:number,w:number,h:number,uv:[number,number,number,number],distance=1.6){
  const row=(dy:number):Point[]=>sides.map(dir=>[side*distance,y+dy,z-side*dir*w/2])
  strip(white,row(-h/2),row(h/2),'print',uv)
}

/** A sticker lets no light through, so its back is dark for someone behind the window. */
const stickerBack=0x101214
export function bicycle(kit:Batch,side:number,z:number){
  const dot=(u:number,v:number)=>{
    const row=(s:number,x=1.6):Point[]=>Array.from({length:5},(_,k)=>{
      const t=k*Math.PI/4
      return [side*x,1.715+v+s*.018*Math.sin(t),z+u+.018*Math.cos(t)]
    })
    kit.strip(white,row(-1),row(1))
    if(v>.15)kit.strip(stickerBack,row(-1,1.594),row(1,1.594))
  }
  for(const a of [-.40,.40]){
    for(let n=0;n<18;n++)dot(a+.25*Math.cos(n*Math.PI/9),.25*Math.sin(n*Math.PI/9))
  }
  for(let n=0;n<7;n++){
    const f=n/7
    dot(-.40+.40*f,0)
    dot(.4-.19*f,.52*f)
    dot(-.4+.59*f,.31*f)
    dot(-.21*f,.56*f)
    dot(.22-.42*f,.31)
  }
  for(let n=0;n<4;n++){dot(-.31+.062*n,.54);dot(.15+.06*n,.52)}
}

export function signUV(i:number):[number,number,number,number]{
  return [(320+i*112)/768,.50,(432+i*112)/768,312/512]
}

/** The older cars have a cover for each lamp, and the first of them cooler light. */
const behind = (stock: MetroStock): Behind => ({
  seat: 0xff4b19, wall: 0xe4e1d8, heights: [0, 0, 0, 0],
  fittings: { glass: 1.53, ceiling: 3.2, driver: 99, strip: follows() && stock === 'M300' ? [...STRIP, 99] : [1.01, stock === 'M200' ? 0.135 : 0.115, stock === 'M300' ? 99 : 1.46],
    rail: [stock === 'M300' ? 0.52 : 0.541, stock === 'M300' ? 3 : 3.077, 1.62], light: stock === 'M100' ? 0xf8fdff : 0xfef5dc },
});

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
  const paint = new T.MeshStandardMaterial({ ...attrs, roughness: 0.35 });
  /** How much the lamps of a platform light the train, from 0 to 1, and how much its roof keeps the sky away. The walls beside it have a fixed brightness. */
  const lamps = { value: 0, roof: 0 };
  paint.userData.stationLamps = lamps;
  // The door seals share a plane with the paint. Keep only the upper panel at each overlap.
  paint.userData.panels = true;
  dress(paint, initialLevel.passes === 3 ? { colorNode: coat } : {}, near ? stationLit : farShape);
  const glass = near
    ? new T.MeshStandardMaterial({
        ...attrs,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        roughness: 0.16,
      })
    : paint;
  glass.forceSinglePass = true;
  if (near) {
    glass.userData.stationLamps = lamps;
    Object.assign(glass, { room: roomOf(behind(stock)) });
    dress(glass, { colorNode: paneColour }, glassShape);
  }
  const glow = dress(new T.MeshBasicMaterial(attrs), { colorNode: liningColour });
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
    c.font='bold 171px Arial';
    c.fillText(line,11,101,149);
    c.font='bold 102px Arial';
    for(const [i,name] of [fi,sv].entries()){
      const width=Math.min(570,name.length*47);
      c.fillText(name.toUpperCase(),180,54+91*i,width);
    }
    c.shadowBlur=0;
    c.fillStyle='rgba(16, 32, 54, .72)';
    const grid=stock==='M100'?9:6;
    const gap=stock==='M100'?2.4:1.55;
    for(let i=grid;i<768;i+=grid)c.fillRect(i,0,gap,200);
    for(let i=grid;i<200;i+=grid)c.fillRect(0,i,768,gap);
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
    c.fillStyle='#a5a9aa';
    c.font='italic bold 34px Arial';
    c.fillText('CAF',244,229,66);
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
    map.needsUpdate = true;
  }
  return { materials, map, setDestination, lamps };
}
export type Materials = ReturnType<typeof finishes>['materials'];

// The seated camera rides in the leading car. Only its fixed batches need these variants.
export function saloonLighting(body: T.Group, materials: Materials) {
  const lining = dress(materials.glow.clone(), { colorNode: litLining });
  let dark = false;
  const fixed = body.children.filter((child): child is T.Mesh => child instanceof T.Mesh);
  // Never in the scene. The graphics card keeps a shader for as long as a shape needs it.
  const shades = new T.Group();
  for (const mesh of fixed) {
    if (mesh.material !== materials.glow) continue;
    const shade = new T.Mesh(mesh.geometry, lining);
    shade.receiveShadow = mesh.receiveShadow;
    shade.matrixWorld.copy(mesh.matrixWorld);
    shades.add(shade);
  }
  return {
    /** Stand-ins for what changes in the dark, so that its shaders can be ready before. */
    shades,
    update(s: number, darkness: number) {
      // All trains share these numbers, and only the one with the eye in it needs them.
      if (darkness) tunnel.value.set(s, darkness);
      if (dark === Boolean(darkness)) return;
      dark = Boolean(darkness);
      for (const mesh of fixed) {
        if (mesh.material === materials.glow || mesh.material === lining)
          mesh.material = darkness ? lining : materials.glow;
      }
    },
    dispose() {
      lining.dispose();
    },
  };
}
