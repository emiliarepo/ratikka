// Loaded only once a work car is near.
import * as T from 'three'
import type {Job} from '../../travel/workcars.js'
import type {WorkStock} from '../stock.js'
import type {Route} from '../../core/route.js'
import {sectionPoint} from '../valmet/spec.js'
import {workSections} from './spec.js'
import {flash} from './index.js'
import {align,kit,type Build} from './parts.js'
import {ananas} from './ananas.js'
import {harja} from './harja.js'
import {sf50} from './sf50.js'

const builds:Record<WorkStock,Build>={sf50,harja,ananas}
export interface Moment {
  clock:number
  night:number
  working:boolean
  contactHeight?(p:{x:number;y:number;z:number}):number
}

export function createWorkCar(stock:WorkStock,number:number,job:Job,low:boolean){
  const k=kit(number,low),body=builds[stock](k,number,job)
  const casters:T.Mesh[]=[]
  body.group.traverse(o=>{if(o instanceof T.Mesh&&o.castShadow)casters.push(o)})
  let shadow=true
  return {
    group:body.group,low,
    pose(route:Route,s:number,flip:boolean,m:Moment){
      const parts=workSections(route,s,stock,flip)
      for(const [i,p] of parts.entries()){
        const g=body.sections[i].group
        g.position.set(p.x,p.y,p.z)
        g.rotation.set(p.pitch,p.yaw,0,'YXZ')
      }
      for(const t of body.trucks)align(t.group,body.sections[t.section].group,route,s+(flip?-t.at:t.at),flip)
      body.bend?.()
      body.turn?.(flip)
      const {z,raise}=body.collector
      raise(m.contactHeight?.(sectionPoint(parts[0],0,z))??5.5)
      if(body.brush&&m.working)body.brush.rotation.x=m.clock*17%(Math.PI*2)
      k.lamps(flip)
      k.daylight.value=1-.91*m.night
      k.beacon.color.setScalar(.3+.9*flash(m.clock))
      body.group.updateMatrixWorld()
    },
    shadows(on:boolean){
      if(on===shadow)return
      shadow=on
      for(const mesh of casters)mesh.castShadow=on
    },
    dispose(){
      body.group.removeFromParent()
      body.group.traverse(o=>{if(o instanceof T.Mesh)(o.geometry as T.BufferGeometry).dispose()})
      k.dispose()
    },
  }
}
export type WorkCar=ReturnType<typeof createWorkCar>
