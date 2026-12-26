import {platformPaint} from '../../render/platform-light.js'
import {BufferAttribute,type Group} from 'three'
import {Batch,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {LIST,WIDTH} from './departures.js'
import {layFloor,slabs,stationPrint} from './slabs.js'
import type {Clock} from './stair-vault.js'
import {glowing,type StationBatch} from './station-batch.js'

type Place=(u:number,v:number,h:number)=>Point
export interface Mouth {u:number,tracks:string}
const FLOOR=18,CEILING=21.1,WEST=-43,EAST=82,SOUTH=-368.6,NORTH=-375,RAMP=1.65
/** The cycle path along the middle. */
const PATH=[-373.35,-370.25] as const,MIDDLE=(PATH[0]+PATH[1])/2
const concrete=0xa9a69d,rib=0x96938b,white=0xe9e8e2,red='#b3473c',blue=0x14357f
/** Metres between the bicycles on the path. */
const BIKES=21

const PRINT=1024,ROW=128,MAP=384,SHEET=ROW*3+MAP
/** The signs over the ramps, a map of the streets and the bicycle on the path. */
function prints(mouths:readonly Mouth[]){
  const canvas=document.createElement('canvas')
  canvas.width=PRINT;canvas.height=SHEET
  const c=canvas.getContext('2d')
  if(!c)throw Error('The Pasila underpass requires a 2D canvas context')
  c.fillStyle='#14357f';c.fillRect(0,0,PRINT,ROW*3)
  c.lineCap='round';c.lineJoin='round'
  for(const [i,{tracks}] of mouths.entries()){
    const x=i%2*PRINT/2,y=Math.floor(i/2)*ROW
    c.strokeStyle=c.fillStyle='#fff';c.lineWidth=10
    c.beginPath();c.moveTo(52,y+100);c.lineTo(52,y+30);c.moveTo(26,y+56);c.lineTo(52,y+30);c.lineTo(78,y+56)
    c.save();c.translate(x,0);c.stroke();c.restore()
    c.font='400 32px Arial';c.fillText('Raiteet',x+112,y+56);c.fillText('Spår',x+112,y+96)
    c.font='700 100px Arial';c.fillText(tracks,x+240,y+100,250)
  }
  const top=ROW*3
  // Streets on pale yellow ground, a park, the railway, and a red point for this place.
  c.fillStyle='#efe6b4';c.fillRect(0,top,PRINT/2,MAP)
  c.fillStyle='#b9d49a';c.fillRect(20,top+30,120,130);c.fillRect(340,top+240,150,110)
  c.strokeStyle='#fff';c.lineWidth=11
  for(let i=0;i<7;i++){
    c.beginPath();c.moveTo(0,top+30+i*57);c.lineTo(PRINT/2,top+8+i*57+(i%3-1)*26);c.stroke()
    c.beginPath();c.moveTo(20+i*78,top);c.lineTo(44+i*74+(i%2)*22,top+MAP);c.stroke()
  }
  c.strokeStyle='#6d6a70';c.lineWidth=15;c.beginPath();c.moveTo(270,top);c.lineTo(236,top+MAP);c.stroke()
  c.fillStyle='#c8342c';c.beginPath();c.arc(252,top+190,13,0,7);c.fill()
  // The bicycle lies across the way, as riders see it.
  // Leave the lane visible through the gaps between strokes. Keep a gutter at the map edge.
  c.clearRect(PRINT/2,top,PRINT/2,MAP)
  c.strokeStyle='#ecebe5';c.lineWidth=19
  for(const x of [630,906]){c.beginPath();c.arc(x,top+250,72,0,7);c.stroke()}
  c.beginPath();c.moveTo(630,top+250);c.lineTo(704,top+128);c.lineTo(846,top+128);c.lineTo(758,top+250);c.lineTo(704,top+128)
  c.moveTo(630,top+250);c.lineTo(758,top+250);c.moveTo(906,top+250);c.lineTo(832,top+80);c.lineTo(884,top+66)
  c.moveTo(704,top+128);c.lineTo(690,top+92);c.moveTo(662,top+90);c.lineTo(722,top+90);c.stroke()
  return stationPrint(canvas)
}

/** The way under the tracks at the north end of the platforms, from the photograph in docs/ring-stations.md. */
export function* pasilaUnderpass(mouths:readonly Mouth[],root:Group,m:StationBatch,frame:LinePose,point:Place){
  const box=(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>m.axis(frame,u,h,-v,w,t,d,colour)
  const paving=new Batch(),print=new Batch(),uv:number[]=[],screens:Clock[]=[],length=EAST-WEST,centre=(EAST+WEST)/2
  const flat=(batch:Batch,u0:number,u1:number,v0:number,v1:number,h:number,colour:Ink)=>
    batch.quad(point(u0,v1,h),point(u1,v1,h),point(u1,v0,h),point(u0,v0,h),colour)
  function picture(corners:readonly [Point,Point,Point,Point],[x,y,w,h]:readonly number[]){
    print.quad(...corners,0xffffff)
    const l=x/PRINT,r=(x+w)/PRINT,high=1-y/SHEET,low=1-(y+h)/SHEET
    uv.push(l,low,r,low,r,high,l,high)
  }
  // Slabs on both sides of a red path with white edges.
  box(centre,(SOUTH+NORTH)/2,FLOOR-.27,length,SOUTH-NORTH,.5,concrete)
  flat(paving,WEST,EAST,NORTH,PATH[0],FLOOR,0xffffff)
  flat(paving,WEST,EAST,PATH[1],SOUTH,FLOOR,0xffffff)
  flat(m,WEST,EAST,PATH[0],PATH[1],FLOOR,red)
  for(const v of PATH)flat(m,WEST,EAST,v-.06,v+.06,FLOOR+.008,white)
  for(let u=WEST+1.5;u<EAST-1;u+=3)flat(m,u,u+1,MIDDLE-.05,MIDDLE+.05,FLOOR+.008,white)
  yield
  for(let u=WEST+10;u<EAST-4;u+=BIKES)for(const way of [-1,1]){
    // Traffic keeps right, so whoever rides east has the southern half.
    const v=MIDDLE+way*.78,at=(a:number,b:number)=>point(u-way*b*.62,v+way*a*.62,FLOOR+.009)
    picture([at(1,-1),at(-1,-1),at(-1,1),at(1,1)],[PRINT/2+12,ROW*3+12,PRINT/2-24,MAP-24])
  }
  yield
  // Ribbed concrete, with smooth bays for the maps across from each ramp.
  box(centre,NORTH,(FLOOR+CEILING)/2,length,.16,CEILING-FLOOR+.4,concrete)
  box(centre,NORTH+.1,FLOOR+.12,length,.08,.24,0x6f6d67)
  const smooth=(u:number)=>mouths.some(q=>Math.abs(u-q.u)<4.1)
  for(let u=WEST+.3;u<EAST;u+=.42)if(!smooth(u))box(u,NORTH+.115,(FLOOR+.24+CEILING)/2,.2,.07,CEILING-FLOOR-.24,rib)
  yield
  for(let u=WEST+1.2;u<EAST;u+=2.5)box(u,(SOUTH+NORTH)/2,CEILING-.02,.34,SOUTH-NORTH,.2,rib)
  for(const v of [NORTH+.42,SOUTH-.42])for(let u=WEST+2.45;u<EAST-2;u+=5){
    m.glow.axis(frame,u,CEILING-.06,-v,1.7,.06,.11,glowing)
  }
  for(let u=WEST+4;u<EAST;u+=8)m.lamp(point(u,(SOUTH+NORTH)/2,CEILING-.4),9,40)
  yield
  for(const [i,{u}] of mouths.entries()){
    yield
    // Three maps in a blue case, and a screen with the next trains beside them.
    const face=NORTH+.16
    box(u-.9,face,FLOOR+1.62,4.3,.16,1.5,blue)
    for(let k=0;k<3;k++){
      const x=u-2.3+k*1.4,at=(a:number,b:number)=>point(x+a*.62,face+.09,FLOOR+1.62+b*.58)
      picture([at(-1,-1),at(1,-1),at(1,1),at(-1,1)],[0,ROW*3,PRINT/2,MAP])
    }
    m.glow.axis(frame,u-.9,FLOOR+2.4,-(face+.08),4.1,.03,.05,glowing)
    const size=1.5,h=FLOOR+1.75,w=u+2.45
    box(w,face,h,size+.08,.12,size*LIST/WIDTH+.08,0x14171a)
    screens.push({centre:point(w,face+.07,h),...sides(point,w,face,h),size})
    // The tracks above the way up to them.
    const at=(a:number,b:number)=>point(u-a*1.15,SOUTH-.2,FLOOR+2.72+b*.2875)
    box(u,SOUTH-.15,FLOOR+2.72,2.36,.08,.62,blue)
    picture([at(-1,-1),at(1,-1),at(1,1),at(-1,1)],[i%2*PRINT/2,Math.floor(i/2)*ROW,PRINT/2,ROW])
    for(const side of [-1,1])box(u+side*(RAMP+.09),SOUTH-.02,FLOOR+1.5,.18,.3,3,rib)
  }
  yield
  const map=prints(mouths),ink=platformPaint({map,alphaTest:.5}),stone=slabs('#6d6c69',(i,j)=>146+(i*7+j*5)%4*5,true,8),floor=platformPaint({map:stone})
  print.add(root,ink,'Alikulun opasteet')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  const mesh=paving.add(root,floor,'Alikulun kiveys')
  if(mesh)layFloor(mesh,frame.tx,frame.tz,4.8)
  return {screens,dispose(){for(const item of [map,ink,stone,floor])item.dispose()}}
}
/** The directions of a screen on the north wall. */
function sides(point:Place,u:number,v:number,h:number):Pick<Clock,'right'|'out'>{
  const a=point(u,v,h),b=point(u+1,v,h),c=point(u,v+1,h)
  return {right:[b[0]-a[0],b[2]-a[2]],out:[c[0]-a[0],c[2]-a[2]]}
}
