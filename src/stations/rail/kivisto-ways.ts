import type {Group} from 'three'
import {xyz,type Point} from '../../render/mesh.js'
import {ringEscalators} from './moving-stair.js'
import {accessDeck,deckAt,type Walk} from './access.js'
import type {Cut} from './ground-cuts.js'
import {hallStops,kivistoEntries} from './kivisto-plan.js'
import type {StationBatch} from './station-batch.js'
import type {StationLift} from './station-lifts.js'

/** The stairs, escalators and lifts between the platform of Kivistö and its three glass halls. */
export function* kivistoWays(m:StationBatch,root:Group){
  const walks:Walk[]=[],lifts:StationLift[]=[],cuts:Cut[]=[]
  const belts=ringEscalators(root,walks,60)
  for(const p of kivistoEntries){
    yield
    const {run,street,exit,door,lift,ends}=p,rise=street-p.y,id='Kivistö '+exit
    const at=(r:number,s:number,h=0)=>xyz(p,r,h,s)
    const link=(a:Point,b:Point,width:number,steps=0)=>walks.push(accessDeck({id,points:[a,b],width,steps,covered:false},m))
    link(at(0,0),at(0,run,rise),1.5,Math.ceil(rise/.16))
    link(at(0,run,rise),at(0,lift-1.3,rise),6.3)
    link(at(0,lift+1.3,rise),at(0,ends[1]-.1,rise),6.3)
    // Outside the doors the paving slopes until it meets the street.
    const reach=8.5,low=rise-.13
    walks.push(accessDeck({id,points:[at(-reach,door,low),at(-5.5,door,rise),at(5.5,door,rise),at(reach,door,low)],width:4,steps:0,covered:false},m))
    cuts.push({p,s:[...ends],r:[-3.2,3.2]})
    for(const side of [-1,1]){
      yield
      belts.add(id,p,side*1.52,0,run,rise,side===1?1:-1)
      // In the street a lift opens towards the stairs, and below towards the open platform.
      const [x,,z]=at(side*1.28,lift)
      lifts.push({id:id+' '+side,center:[x,z],direction:[-p.tx,-p.tz],levels:[street,p.y],destinations:[exit,'1 · 2']})
    }
  }
  return {lifts,cuts,
    surface(x:number,z:number,y:number){
      const wall=kivistoEntries.some(p=>hallStops(p,x,z,y))
      const hit=deckAt(walks,x,z,y)
      if(hit)return wall?{...hit,blocked:true}:hit
      if(wall)return {x,z,y,blocked:true,kind:'passage',id:'Kivistö'}
    },
    advance:belts.advance,dispose:belts.dispose
  }
}
