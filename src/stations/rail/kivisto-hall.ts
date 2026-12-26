import type {Group} from 'three'
import {paint,xyz,type Batch} from '../../render/mesh.js'
import type {number} from '../../render/gpu/nodes.js'
import {eveningLight} from '../../render/room-light.js'
import {DAY} from './kivisto-lobby.js'
import {DOOR,HALF,kivistoEntries,type KivistoEntry} from './kivisto-plan.js'
import type {KivistoPrint} from './kivisto-print.js'
import {CAST,PIERCED,Sheets,toned} from './lentoasema-finish.js'
import type {RingKit} from './ring-kit.js'
import {slabs} from './slabs.js'
import type {StationBatch} from './station-batch.js'

// OSM ways 320317131, 320317134 and 452947236 give the outlines. The architect's photographs
// give the coloured blades of pierced metal, the glass behind them, the concrete base and the doors in the long sides.
// The height is judged from the photographs.
const ROOF=7.2,TOP=8.4,HEAD=3,FLOOR=3.6
/** Metres between two blades. Close together, they hide the glass from the side and leave narrow gaps from the front. */
const PITCH=.3
const frame=0x33393d,steel=0xb3b7b7,lamp=0xfff4da
const looks=[
  {low:0xc9481f,high:0x7a2320},
  {low:0x6fae7a,high:0x84b68c},
  {low:0xb8582a,high:0x5a3228}
] as const
const exits=['west','middle','east'] as const

/** The three glass halls over the stairs. What glows goes to `fittings`. */
export function* kivistoHalls(root:Group,fittings:StationBatch,glass:Batch,kit:RingKit<KivistoPrint>,night?:ReturnType<typeof number>){
  const own=<T extends {dispose():void}>(o:T)=>{mine.push(o);return o},mine:{dispose():void}[]=[]
  // Lamps inside keep these surfaces bright after dark.
  const evening=(map?:Parameters<typeof paint>[0])=>own(eveningLight(paint(map),night))
  const stones=own(slabs('#a9a69f',(i,j)=>196+(i*7+j*3)%5*5,true,12))
  const m=new Sheets(),blades=new Sheets(...PIERCED),concrete=new Sheets(...CAST),floor=new Sheets(FLOOR,FLOOR)
  for(const [index,p] of kivistoEntries.entries()){
    yield
    yield* hall(p,index)
  }
  const plain=evening()
  const mesh=yield* m.meshing(plain,'Kivistön hallit')
  if(mesh)root.add(mesh)
  yield* blades.hang(root,evening({map:kit.holes}),'Kivistön säleet')
  yield* concrete.hang(root,evening({map:kit.concrete}),'Kivistön hallien betoni')
  yield* floor.hang(root,evening({map:stones}),'Kivistön hallien lattiat')
  return ()=>{for(const o of mine)o.dispose()}

  function* hall(p:KivistoEntry,index:number):Generator<undefined,void,void>{
    const {low,high}=looks[index],{run,door,ends:[from,to]}=p,base=p.street-p.y
    const middle=(from+to)/2,length=to-from
    const at=(r:number,s:number,h=0)=>xyz(p,r,base+h,s)
    const inDoor=(s:number)=>Math.abs(s-door)<DOOR
    function blade(r:number,s:number,dr:number,ds:number,foot:number){
      const l=Math.hypot(dr,ds),mid=4.3
      for(const [a,b,ink] of [[foot,mid,low],[mid,TOP,high]] as const)
        blades.sheet([at(r,s,a),at(r+dr,s+ds,a),at(r+dr,s+ds,b),at(r,s,b)],[[0,a],[l,a],[l,b],[0,b]],toned(ink,1.9))
    }
    const block=(r:number,a:number,b:number,l:number,h:number,w:number)=>{
      const [i,o]=[r-w/2,r+w/2]
      for(let s=a;s<b-.01;s+=2.4){
        const e=Math.min(b,s+2.4)
        for(const u of [i,o])concrete.sheet([at(u,s,l),at(u,e,l),at(u,e,h),at(u,s,h)],[[s,l+2.4],[e,l+2.4],[e,h+2.4],[s,h+2.4]],0xf0eee7)
        concrete.sheet([at(i,s,h),at(i,e,h),at(o,e,h),at(o,s,h)],[[s,.2],[e,.2],[e,.2+w],[s,.2+w]],0xf6f4ee)
      }
    }
    for(const side of [-1,1]){
      for(let s=from+PITCH;s<to-.1;s+=PITCH)blade(side*(HALF+.06),s,side*.2,.17,inDoor(s)?HEAD+.2:.12)
      yield
      for(const [a,b] of [[from,door-DOOR],[door+DOOR,to]] as const){
        // Beside the stairs the base is a parapet. Past them it only carries the glass.
        const split=Math.min(b,run+.4)
        if(split>a)block(side*(HALF-.3),a,split,-.02,.9,.56)
        if(b>split)block(side*(HALF-.08),Math.max(a,split),b,-.02,.45,.2)
        glass.quad(at(side*HALF,a,.3),at(side*HALF,b,.3),at(side*HALF,b,ROOF),at(side*HALF,a,ROOF),0x9fc0c2)
      }
      // The concrete goes on down to the platform.
      for(let s=0;s<run+.4;s+=2.4){
        const e=Math.min(run+.4,s+2.4),h=DAY-base
        concrete.sheet([at(side*2.7,s,h),at(side*2.7,e,h),at(side*2.7,e,.0),at(side*2.7,s,.0)],[[s,DAY],[e,DAY],[e,base],[s,base]],0xf1f0ea,[1.1,1.1,1.1,1.1])
      }
      glass.quad(at(side*HALF,door-DOOR,HEAD),at(side*HALF,door+DOOR,HEAD),at(side*HALF,door+DOOR,ROOF),at(side*HALF,door-DOOR,ROOF),0x9fc0c2)
      // Deep posts of pale steel stand close together inside the glass.
      const bays=Math.round(length/2.1)
      for(let i=0;i<=bays;i++){
        const s=from+length*i/bays,foot=inDoor(s)?HEAD:.4
        m.axis(p,side*(HALF-.16),base+(foot+ROOF)/2,s,.26,ROOF-foot,.09,steel)
      }
      for(const e of [-1,1])m.axis(p,side*(HALF-.02),base+HEAD/2,door+e*DOOR,.18,HEAD,.12,steel)
      for(const h of [HEAD,5.2,ROOF,TOP-.35])m.beam(at(side*HALF,from,h),at(side*HALF,to,h),.1,.1,frame)
      // A pale canopy with the station's name over each door.
      m.axis(p,side*(HALF+.95),base+HEAD+.12,door,1.9,.16,2*DOOR+1.1,0xdfe2e1)
      fittings.axis(p,side*(HALF+.95),base+HEAD+.02,door,.16,.05,2*DOOR-.4,lamp)
      const [x,,z]=at(side*(HALF+1.8),door),out={x,y:p.y,z,tx:-p.tz*side,tz:p.tx*side}
      kit.sign(fittings,out,0,0,base+HEAD-.24,1.6,.44,'name','name')
    }
    yield
    for(const [s,out] of [[from,-1],[to,1]]){
      for(let r=-HALF+PITCH/2;r<HALF;r+=PITCH)blade(r,s+out*.06,.17,out*.2,.12)
      m.axis(p,0,base+.3,s-out*.1,2*HALF,.64,.2,0xa5a29b)
      glass.quad(at(-HALF,s,.6),at(HALF,s,.6),at(HALF,s,ROOF),at(-HALF,s,ROOF),0x9fc0c2)
      for(const h of [HEAD,5.2,ROOF,TOP-.35])m.beam(at(-HALF,s,h),at(HALF,s,h),.12,.12,frame)
      for(const r of [-HALF/3,HALF/3])m.axis(p,r,base+ROOF/2,s,.1,ROOF,.1,steel)
      for(const r of [-HALF,HALF])m.axis(p,r,base+TOP/2,s,.24,TOP,.24,steel)
    }
    // The roof, with a pierced grille in pale bars and small round lamps in it.
    m.axis(p,0,base+ROOF+.1,middle,2*HALF,.2,length,frame)
    blades.sheet([at(-HALF+.3,from,ROOF-.16),at(HALF-.3,from,ROOF-.16),at(HALF-.3,to,ROOF-.16),at(-HALF+.3,to,ROOF-.16)],
      [[0,0],[2*HALF-.6,0],[2*HALF-.6,length],[0,length]],toned(0x8d9396,1.3))
    for(let s=from+.7;s<to;s+=1.4)m.axis(p,0,base+ROOF-.2,s,2*HALF-.3,.05,.05,0xc3c6c6)
    for(const r of [-1.5,0,1.5])m.axis(p,r,base+ROOF-.22,middle,.04,.05,length-.4,0xc3c6c6)
    for(let s=from+1.4;s<to-.5;s+=2.8)for(const r of [-2.1,.75])fittings.glow.post(at(r,s,ROOF-.29),.1,.07,lamp,.1,8)
    for(let s=from+4;s<to;s+=8)fittings.lamp(at(0,s,ROOF-.5),11,60)
    // One wide round lamp hangs where the stairs come up.
    fittings.glow.post(at(0,run-1.5,ROOF-1.5),.95,.1,0xfffaf0,.95,28)
    m.post(at(0,run-1.5,ROOF-1.4),.97,.09,0xe8e9e6,.97,28)
    m.beam(at(0,run-1.5,ROOF-1.35),at(0,run-1.5,ROOF),.04,.04,0x8f9495)
    kit.sign(fittings,p,run+1.2,0,base+3.6,2.9,.5,exits[index],'trains')
    for(const r of [-1.1,1.1])m.beam(at(r,run+1.2,3.85),at(r,run+1.2,ROOF),.03,.03,0x8f9495)

    // Concrete closes the opening behind the foot of the stairs, and a floor covers the ground there.
    m.axis(p,0,(base+6.7)/2,-.12,2*HALF,base+.9-5.8,.24,0xa5a29b)
    m.axis(p,0,base-.06,(from-.24)/2,2*HALF-.1,.12,-from-.24,0xb4afa4)
    const paved=(a:number,b:number)=>floor.sheet([at(-HALF+.1,a,.012),at(HALF-.1,a,.012),at(HALF-.1,b,.012),at(-HALF+.1,b,.012)],[[0,a],[6.4,a],[6.4,b],[0,b]])
    paved(from,-.24);paved(run+.4,p.lift-1.3);paved(p.lift+1.3,to-.1)
    // Dark mats lie before the escalators.
    for(const side of [-1,1])m.axis(p,side*1.6,base+.016,run+1,1.7,.02,1.1,0x46494b)
    // A ticket machine and a poster stand before the lifts, clear of the doors.
    const s=p.lift-1.9
    if(s-door>DOOR+.4){
      fittings.solid.axis(p,2.72,base+.98,s,.6,1.96,.86,0x0b5aa8)
      kit.print.sheet([at(2.41,s+.42,.05),at(2.41,s-.42,.05),at(2.41,s-.42,1.93),at(2.41,s+.42,1.93)],kit.printed('tickets'),toned(0xffffff,1.1))
      fittings.solid.axis(p,-2.86,base+1.1,s,.2,2.2,1.4,0x3a3f42)
      kit.posters.frame(at(-2.75,s-.6,.24),at(-2.75,s+.6,.24),1.8)
    }
  }
}
