import {stockGeometry,type MetroStock} from '../metro-stock.js';
import * as T from 'three';
import { batch } from '../artic/geometry.js';

const cabPanels={
  M100:{distance:.654,routeX:-.634,speedX:-.188,auxX:.115},
  M200:{distance:.654,routeX:-.598,speedX:-.157,auxX:.175},
  M300:{distance:1.015,routeX:-.567,speedX:-.124,auxX:.175},
} as const;
/** The picture from the driver's seat, in degrees. `panel` is half the width of the instruments at one metre. */
export const cabSight=(stock:MetroStock='M300')=>stock==='M300'?{panel:1024*.00146*.53,least:0,most:114}:
  {panel:.65/cabPanels[stock].distance,least:65,most:130};

export interface DeskState {
  speed: number;
  limit: number;
  distance: number;
  doors: number;
  power: number;
  brake: number;
  clock: number;
  stop: string;
  ready: boolean;
}

export function buildDesk(body: T.Group, materials: Parameters<typeof batch>[1],stock:MetroStock='M300') {
  const classic=stock!=='M300', valmet=stock==='M100', {cabX,cabZ}=stockGeometry(stock).cab;
  const lever = new T.Group();
  lever.name = stock+' controller';
  lever.position.set(cabX+(classic?.516:.255), 2.032, classic?cabZ-.575:-10.045);
  body.add(lever);
  const kit = batch(lever, materials);
  kit.rod(0x90999f, [0,0,0], [0,.084,0], .014,'glow',12);
  kit.rod(0x242729, [0,.06,0], [0,.126,0], .015,'glow',12);
  if(classic){
    kit.rod(0x17181c, [-.068,.133,0],[.072,.133,0],.032,'glow',16);
    kit.rod(valmet?0xc2bbb2:0x9ebdce,[-.063,.133,0],[-.045,.133,0],.033,'glow',16);
    kit.box(0x656969,0,.165,0,.085,.007,.024,'glow');
  }else{
    for(let i=0;i<8;i++){
      const radius=.044*Math.sin(Math.PI*(i+.5)/8);
      kit.rod(i===6?0x494d51:0x171819,[0,.104+.009*i,0],[0,.113+.009*i,0],radius,'glow',20);
    }
    kit.rod(0x9b9fa0,[.01,.172,.003],[.01,.177,.003],.007,'glow',10);
  }
  kit.finish();

  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas');
  if (canvas) {
    canvas.width = 1024;
    canvas.height = 512;
  }
  const map = canvas ? new T.CanvasTexture(canvas) : new T.Texture();
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const material = new T.MeshBasicMaterial({ map, toneMapped: false });
  const ctx = canvas?.getContext('2d');
  const white = valmet?'#ffda82':'#edfaff',
    cyan = valmet?'#b8e3bd':classic?'#80d6fc':'#c3dce2',
    amber = '#f0a626',
    bg = '#0c131a';
  function rect(x: number, y: number, w: number, h: number, color: string) {
    if (!ctx) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function label(value: string, x: number, y: number, size: number, width: number, color = white) {
    if (!ctx) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px Arial';
    ctx.fillText(value, x, y, width);
  }
  rect(0, 0, 1024, 512, bg);

  function dial(x:number,y:number,r:number,max:number,needle?:number){
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=valmet?'#26251e':'#101418';
    ctx.fill();
    ctx.lineWidth=3;
    ctx.strokeStyle='#6d7476';
    ctx.stroke();
    function line(angle:number,a:number,b:number,w:number,color:string){
      if(!ctx)return;
      ctx.beginPath();
      ctx.moveTo(x+a*Math.cos(angle),y+a*Math.sin(angle));
      ctx.lineTo(x+b*Math.cos(angle),y+b*Math.sin(angle));
      ctx.lineWidth=w;
      ctx.strokeStyle=color;
      ctx.stroke();
    }
    for(let i=0;i<=40;i++){
      const angle=Math.PI*(.73+i*1.54/40);
      line(angle,r*(i%4?.87:.78),r*.95,i%4?1:2.5,i>32?'#e26f54':white);
      if(i%8===0)label(String(max*i/40),x+r*.65*Math.cos(angle),y+r*.65*Math.sin(angle),13,28,white);
    }
    if(needle!==undefined)line(needle,0,r*.75,3,'#f19550');
  }
  const screen=valmet?'#141c16':classic?'#0c2232':'#141b22';
  rect(0,0,1024,206,'#14171a');
  if(valmet){
    dial(65,91,58,10);
    dial(191,91,58,10,5.5);
    label('bar',65,167,17,100);
    label('bar',191,167,17,100);
  }else if(classic){
    rect(7,6,242,194,screen);
    label('750 V',72,37,29,100,cyan);
    label(stock,185,37,23,106,white);
    for(let i=0;i<4;i++){
      rect(19+i*55,77,50,42,'#798f9d');
      for(const j of [0,1,2])rect(24+i*55+14*j,85,11,26,'#182633');
      rect(19+i*55,134,50,8,'#3b535a');
    }
    label('JARRUT',128,173,20,180,cyan);
  }
  const dialX=356, dialY=102;
  dial(dialX,dialY,97,100);
  if(ctx){
    ctx.beginPath();
    ctx.arc(473,44,33,0,2*Math.PI);
    ctx.lineWidth=6;
    ctx.strokeStyle='#ec4c40';
    ctx.stroke();
    ctx.fillStyle='#fffcf2';
    ctx.fill();
  }
  label('km/h',dialX,140,16,80,cyan);
  label(stock,469,178,15,66,'#cad2d4');
  rect(516,4,312,198,screen);
  rect(522,58,300,2,'#48606c');
  for(let i=0;i<4;i++){
    rect(528+29*i,84,26,27,'#91bac6');
    rect(532+29*i,89,18,11,screen);
    rect(532+29*i,116,17,4,'#67ac8e');
  }
  label('m',794,101,28,28,cyan);
  label(':',730,168,34,14,white);
  rect(2,340,36,26,amber);
  const tags=valmet?['AJOVALOT','OVET','SEIS','JARRU','RADIO']:classic?
    ['VETO','OVET','VALOT','JARRU','KUULUTUS']:['HÄTÄSEIS','OVET','VALOT','KULKU','VIRTA'];
  const labels=[...tags,stock==='M100'?'150':stock==='M200'?'208':'309-D'];
  for(const [i,name] of labels.entries()){
    rect(834,3+i*34,190,32,'#202327');
    label(name,929,20+i*34,21,184,'#d0d5d9');
  }
  for (let i = 0; i < 10; i++) {
    label(String(i), 32 + i * 64, 267, 100, 60);
  }
  rect(672, 328, 352, 72, white);
  for (let i = 0; i < 10; i++) label(String(i), 688 + i * 32, 361, 48, 30, bg);
  for (const [i, name] of ['OVET AUKI', 'SEIS', 'VALMIS', 'AJOSSA'].entries()) {
    rect(i * 256, 408, 252, 88, ['#ffbd5b', '#ff7164', '#78e5b4', '#91ced6'][i]);
    label(name, i * 256 + 126, 456, 43, 216, bg);
  }


  const positions: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const {distance:depth,routeX,speedX,auxX}=cabPanels[stock];
  const y0=classic?2.135:2.138,z0=cabZ-depth;
  const scaleY=.00108;
  function bay(x:number){
    if(x>=512)return {origin:routeX,offset:512,scale:.39/320};
    if(x>=256)return {origin:speedX,offset:256,scale:.276/256};
    return {origin:auxX,offset:0,scale:.302/256};
  }
  function quad(x: number, y: number, w: number, h: number, tw = w, th = h) {
    const n = positions.length / 3;
    const {origin,offset:base,scale:scaleX}=bay(x);
    for (const [u, v] of [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ]) {
      const dy = (103 - y - h * v) * scaleY;
      positions.push(
        cabX+origin+(x+w*u-base)*scaleX,
        y0 + dy * Math.cos(0.32),
        z0 + (y ? .003 : 0) - dy * Math.sin(0.32),
      );
      uv.push(0, 0);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    let offset: number | null = 0;
    return (tx: number, ty: number, shift: number | null = 0) => {
      if (offset !== shift) {
        offset = shift;
        for (let j = n; j < n + 4; j++) position.setX(j, shift === null ? positions[n * 3] : positions[j * 3] + shift * scaleX);
        position.needsUpdate = true;
      }
      const i = n * 2;
      uv[i] = uv[i + 6] = tx / 1024;
      uv[i + 2] = uv[i + 4] = (tx + tw) / 1024;
      uv[i + 1] = uv[i + 3] = 1 - (ty + th) / 512;
      uv[i + 5] = uv[i + 7] = 1 - ty / 512;
    };
  }
  quad(512,0,320,206)(512,0);
  quad(256,0,256,206)(256,0);
  if(classic)quad(0,0,256,206)(0,0);
  const tagsX=valmet?[.459,.555,.651]:classic?[-.66,.541,.636]:[.228,.31,.397,.536,.659];
  for(const [k,x] of [...tagsX,classic?-.015:-.668].entries()){
    const i=k===tagsX.length?5:k;
    const n=positions.length/3;
    const y=i===5?(classic?2.254:2.202):classic?2.224:2.166;
    const width=i===5?.091:.069;
    const distance=z0+.015-(y-y0)*Math.tan(.32);
    for(const [u,v] of [[0,1],[1,1],[1,0],[0,0]]){
      positions.push(cabX+x+(u-.5)*width,y+(.5-v)*.013,distance+(v-.5)*.004);
      uv.push((836+186*u)/1024,1-(4+i*34+30*v)/512)
    }
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  const speedTip=positions.length/3;
  quad(300,32,12,10,18,16)(10,344);
  const brakeIndicator=positions.length/3;
  if(valmet)quad(65,91,4,43,18,16)(10,344);
  if(stock==='M200')for(let i=0;i<4;i++)quad(19+i*55,134,50,8,18,16)(10,344);

  function digits(x: number, y: number, count: number, w: number, h: number, dark = false, centered = false) {
    const slots = Array.from({ length: count }, (_, i) => quad(x + i * w, y, w, h, dark ? 30 : 62, dark ? 68 : 104));
    return (value: number, pad = false) => {
      let n = Math.round(T.MathUtils.clamp(value, 0, 10 ** count - 1));
      const shift = centered ? -((count - String(n).length) * w) / 2 : 0;
      for (let i = count - 1; i >= 0; i--) {
        const digit = n || pad || i === count - 1 ? n % 10 : 10;
        slots[i](dark ? 673 + 32 * digit : 1 + 64 * digit, dark ? 330 : 214, digit === 10 ? null : shift);
        n = Math.floor(n / 10);
      }
    };
  }
  const speed = digits(dialX-52.5, 65, 3, 35, 66, false, true),
    limit = digits(443, 23, 3, 20, 42, true, true);
  const distance = digits(665, 72, 4, 27, 56),
    hours = digits(674, 148, 2, 24, 42),
    minutes = digits(740, 148, 2, 24, 42);
  const status = quad(524, 148, 134, 42, 252, 88);

  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  const position = new T.Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', position);
  const coords = new T.Float32BufferAttribute(uv, 2);
  geometry.setAttribute('uv', coords);
  const panel = new T.Mesh(geometry, material);
  panel.name = stock+' instruments';
  body.add(panel);

  function needle(tip:number,x:number,y:number,inner:number,outer:number,amount:number){
    const phi=Math.PI*(.73+1.54*T.MathUtils.clamp(amount,0,1));
    const {origin,offset,scale}=bay(x);
    for(let k=0;k<4;k++){
      const radius=k<2?inner:outer,edge=k===1||k===2?2:-2;
      const dx=x-offset+radius*Math.cos(phi)-edge*Math.sin(phi);
      const dy=(103-y-radius*Math.sin(phi)-edge*Math.cos(phi))*scaleY;
      position.setXYZ(tip+k,cabX+origin+dx*scale,y0+dy*Math.cos(.32),z0+.004-dy*Math.sin(.32));
    }
    position.needsUpdate=true;
  }
  function brakeGauge(brake:number){
    if(valmet)needle(brakeIndicator,65,91,0,46,brake*.4);
    else {
      for(let i=0;i<4;i++){
        const first=brakeIndicator+i*4;
        const x=positions[3*first]+brake*50*bay(0).scale;
        position.setX(first+1,x);
        position.setX(first+2,x);
      }
      position.needsUpdate=true;
    }
  }
  let stop: string | undefined,
    lastBrake = -1,
    lastSpeed = -1,
    lastLimit = -1,
    lastDistance = -1,
    lastMinute = -1,
    lastMode = -1;
  function update(s: DeskState) {
    lever.rotation.x = 0.49 * (s.brake - s.power);
    if(classic&&lastBrake!==s.brake){
      brakeGauge(s.brake);
      lastBrake=s.brake;
    }
    if (stop !== s.stop) {
      stop = s.stop;
      rect(520,6,304,50,screen);
      label(stop,672,33,31,294,cyan);
      map.needsUpdate = true;
    }
    const v = Math.round(Math.abs(s.speed) * 3.6),
      cap = Math.round(s.limit * 3.6),
      metres = Math.round(s.distance);
    const minute = Math.floor(s.clock / 60) % 1440,
      mode = s.doors > 0 ? 0 : !s.ready ? 1 : v > 0 ? 3 : 2;
    if (v === lastSpeed && cap === lastLimit && metres === lastDistance && minute === lastMinute && mode === lastMode)
      return;
    lastSpeed = v;
    lastLimit = cap;
    lastDistance = metres;
    lastMinute = minute;
    lastMode = mode;
    speed(v);
    needle(speedTip,dialX,dialY,71,94,v/100);
    limit(cap);
    distance(metres);
    hours(Math.floor(minute / 60), true);
    minutes(minute % 60, true);
    status(mode * 256, 408);
    coords.set(uv);
    coords.needsUpdate = true;
  }
  return {
    update,
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
