import type {Group} from 'three'
import {xyz,type Point} from '../../render/mesh.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../parts/escalator/index.js'
import {accessDeck} from './access.js'
import type {Cut} from './ground-cuts.js'
import {across,along,hallStops,kivistoEntries} from './kivisto-plan.js'
import type {StationBatch} from './station-batch.js'
import type {StationLift} from './station-lifts.js'

type Walker={x:number,y:number,z:number}
/** The stairs, escalators and lifts between the platform of Kivistö and its three glass halls. */
export function* kivistoWays(m:StationBatch,root:Group){
  const walks:ReturnType<typeof accessDeck>[]=[],lifts:StationLift[]=[],cuts:Cut[]=[]
  const banks:ReturnType<typeof createEscalator>[]=[],rides:((w:Walker,dt:number)=>void)[]=[]
  for(const [index,p] of kivistoEntries.entries()){
    yield
    const {run,street,exit,door,lift,ends}=p,rise=street-p.y,id='Kivistö '+exit
    const at=(r:number,s:number,h=0)=>xyz(p,r,h,s)
    const link=(a:Point,b:Point,width:number,steps=0)=>walks.push(accessDeck({id,points:[a,b],width,steps,covered:false},m))
    link(at(0,0),at(0,run,rise),1.5,Math.ceil(rise/.16))
    link(at(0,run,rise),at(0,lift-1.3,rise),6.3)
    link(at(0,lift+1.3,rise),at(0,ends[1]-.1,rise),6.3)
    // Outside the doors the paving slopes until it meets the street. At Keimolantie it also bridges a gap in the ground.
    const [reach,low]=index===2?[16,rise-.1]:[8.5,rise-.13]
    walks.push(accessDeck({id,points:[at(-reach,door,low),at(-5.5,door,rise),at(5.5,door,rise),at(reach,door,low)],width:4,steps:0,covered:false},m))
    cuts.push({p,s:[...ends],r:[-3.2,3.2]})
    for(const side of [-1,1]){
      yield
      const r=side*1.52,bank=createEscalator({run,rise,width:1.42,quality:'light',lanes:1,singleDirection:side===1?1:-1})
      bank.group.position.set(...at(r,0))
      bank.group.rotation.y=Math.atan2(-p.tz,p.tx)
      banks.push(bank)
      root.add(bank.group)
      const speed=escalatorSpeed(run,rise)*side
      const lane=(x:number,z:number,y:number)=>{
        const s=along(p,x,z)
        if(s<0||s>run||Math.abs(across(p,x,z)-r)>.71)return
        if(Math.abs(y-p.y-escalatorHeight(s,run,rise))<.62)return s
      }
      walks.push((x,z,y)=>{
        const s=lane(x,z,y)
        return s===undefined?null:{x,z,y:p.y+escalatorHeight(s,run,rise),blocked:false,kind:'steps',id,object:p}
      })
      rides.push((w,dt)=>{
        const s=lane(w.x,w.z,w.y)
        if(s===undefined)return
        const ds=dt*speed
        w.x+=p.tx*ds
        w.z+=p.tz*ds
        w.y=p.y+escalatorHeight(Math.min(run,Math.max(0,s+ds)),run,rise)
      })
      // In the street a lift opens towards the stairs, and below towards the open platform.
      const [x,,z]=at(side*1.28,lift)
      lifts.push({id:id+' '+side,center:[x,z],direction:[-p.tx,-p.tz],levels:[street,p.y],destinations:[exit,'1 · 2']})
    }
  }
  return {lifts,cuts,
    surface(x:number,z:number,y:number){
      const wall=kivistoEntries.some(p=>hallStops(p,x,z,y))
      for(const walk of walks){
        const hit=walk(x,z,y)
        if(hit)return wall?{...hit,blocked:true}:hit
      }
      if(wall)return {x,z,y,blocked:true,kind:'passage',id:'Kivistö'}
    },
    advance(w:Walker,dt:number,clock:number){
      for(const bank of banks)if(Math.abs(w.z-bank.group.position.z)<60)bank.update(clock)
      for(const ride of rides)ride(w,dt)
    },
    dispose(){for(const bank of banks)bank.dispose()}
  }
}
