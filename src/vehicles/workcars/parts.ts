import * as T from 'three'
import {batch,type Batch} from '../artic/geometry.js'
import {finishes,fleet} from '../artic/finishes.js'
import type {CarSection} from '../artic/index.js'
import type {Job} from '../../travel/workcars.js'
import type {Route} from '../../core/route.js'

export const yellow=0xefab12,black=0x181c1f,dark=0x343b40,steel=0x8b9599,amber=0xff9a1c,beaconRed=0xff6a10
type Triple=T.Vector3Tuple

/** What a work car is made of. The yard places it and moves its parts. */
export interface Body {
  group:T.Group
  sections:CarSection[]
  /** Bogies follow the rails, `at` metres ahead of the middle of the car. */
  trucks:{group:T.Group;section:number;at:number}[]
  brush?:T.Group
  collector:{z:number;raise(height:number):void}
  /** Follows the bend between two bodies. */
  bend?():void
  /** The driver changes ends. */
  turn?(flip:boolean):void
}

export function kit(number:number,low:boolean){
  const {materials:shared,map,daylight}=finishes('','',number,low,{mark:0xffffff})
  if(!low){
    // Only the fleet number is used, so a quarter of the atlas is enough.
    const small=document.createElement('canvas')
    small.width=512;small.height=256
    small.getContext('2d')?.drawImage(map.image,0,0,512,256)
    map.image=small
  }
  // The trams' paint also lights a saloon at night. Nobody sits in these.
  shared.paint.dispose()
  const paint=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,shininess:47,specular:0x25292e})
  const materials={...shared,paint,glass:low?paint:shared.glass,rubber:new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})}
  const beacon=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  return {
    low,materials,daylight,beacon,
    /** Beacons blink, so they keep a material of their own. */
    beacons(parent:T.Group,places:readonly Triple[]){
      const lit=batch(parent,{glow:beacon,glass:beacon})
      for(const [x,y,z] of places)lit.rod(beaconRed,[x,y,z],[x,y+.17,z],.075,'glow',low?6:12)
      lit.finish()
    },
    /** `head` lamps burn while the car runs nose first, `tail` lamps when it runs back. */
    lamps(flip:boolean){
      materials.head.color.setScalar(flip?.16:1)
      materials.tail.color.setScalar(flip?1:.16)
    },
    dispose(){
      map.dispose()
      for(const m of new Set<T.Material>([...Object.values(materials),beacon]))m.dispose()
    },
  }
}
export type Kit=ReturnType<typeof kit>

/** The fleet number, read from outside. side ±1 is a flank, 0 the front. */
export function numberPlate(b:Batch,x:number,y:number,z:number,side:number,height=.2){
  const w=height*.72,row=(v:number):Triple[]=>side?
    [[x,v,z+side*w],[x,v,z-side*w]]:[[x+w,v,z],[x-w,v,z]]
  b.strip(0xffffff,row(y-height/2),row(y+height/2),'print',fleet)
}

/** Someone in a vest at the controls. */
export function driver(b:Batch,x:number,y:number,z:number){
  b.box(0x26313c,x,y-.05,z+.05,.42,.3,.42)
  b.box(0xc9e52a,x,y+.36,z,.44,.54,.27)
  for(const s of [-1,1]){
    b.box(0xeef2ea,x+s*.12,y+.36,z,.05,.55,.28)
    b.rod(0xc9e52a,[x+s*.25,y+.52,z],[x+s*.2,y+.24,z-.36],.06)
  }
  b.rod(0xe0ac88,[x,y+.63,z],[x,y+.9,z-.01],.1,'paint',10)
  b.box(0x23282c,x,y+.92,z,.21,.08,.23)
}

/** A roller of bristles across the track. It turns about its own axis. */
export function roller(k:Kit,parent:T.Group,color:number,tip:number,length:number,radius:number){
  const spin=new T.Group(),b=batch(spin,k.materials),n=k.low?7:16
  b.rod(color,[-length/2,0,0],[length/2,0,0],radius*.86,'paint',k.low?8:16)
  // Tufts of uneven length keep the edge ragged and show that it turns.
  for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2,r=radius*(.93+.07*Math.sin(i*2.4))
    b.box(i%3?color:tip,0,Math.sin(a)*r*.74,Math.cos(a)*r*.74,length*.99,.03,r*.5,'paint',-a)
  }
  b.rod(dark,[-length/2-.07,0,0],[length/2+.07,0,0],.08)
  b.finish()
  spin.rotation.order='YXZ'
  parent.add(spin)
  return spin
}

const inverse=new T.Quaternion(),rail=new T.Quaternion(),euler=new T.Euler()
/** Turn a bogie to the rails below it, whatever its body does on a curve. */
export function align(truck:T.Group,section:T.Group,route:Route,s:number,flip:boolean){
  const p=route.pose(s)
  euler.set(Math.atan(p.grade)*(flip?-1:1),-p.bearing+(flip?Math.PI:0),0,'YXZ')
  truck.quaternion.copy(inverse.copy(section.quaternion).invert()).multiply(rail.setFromEuler(euler))
}

/** Black and yellow warning stripes on a flat quad, from its lower left corner. */
export function stripes(b:Batch,at:(u:number,v:number)=>Triple,count=4){
  for(let i=0;i<count;i++){
    const clip=(v:number)=>[Math.max(0,Math.min(1,(i-.55)/count*1.35+v*.42)),Math.max(0,Math.min(1,(i+.05)/count*1.35+v*.42))]
    const rows=[0,.25,.5,.75,1].map(v=>({v,u:clip(v)}))
    b.strip(black,rows.map(r=>at(r.u[0],r.v)),rows.map(r=>at(r.u[1],r.v)))
  }
}
export type Build=(k:Kit,number:number,job:Job)=>Body
