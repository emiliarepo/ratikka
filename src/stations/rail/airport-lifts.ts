import type {Group} from 'three'
import {inclinedLift} from '../parts/access/inclined-lift.js'
import {orientedLift} from '../parts/access/lift-car.js'
import type {StationContact} from '../parts/access/walk-surface.js'
import {xyz,type Point} from '../../render/mesh.js'
import {end,entrances,type Run} from './airport-plan.js'

type Walker={x:number,y:number,z:number}
const at=({x,y,z}:Walker):Point=>[x,y,z]

export function* airportLifts(root:Group,terminal:boolean){
  const cars:{group:Group,contact:StationContact,dispose:()=>void}[]=[]
  function shaft(name:string,[x,y,z]:Point,top:number,axis:Run,sign:number,upper:string,lower:string){
    cars.push(orientedLift({name,cx:0,cz:0,width:1,depth:1.24,door:.69,upperSide:1,
      levels:[top,y],destinations:[upper,lower],glazed:true,cab:'Hissi',travel:(top-y)/1.5,room:.3},
      [x,z],[sign*axis.tx,sign*axis.tz]))
  }
  for(const {name,platform:p,flights,station} of entrances){
    if((station==='Lentoasema')!==terminal)continue
    yield
    shaft(name+' · Raiteet',xyz(p,name==='Aviabulevardi'||name==='Tietotie'?-2.4:2.4,0,p.length+5.8),p.y+p.rise,p,-1,name+' · Halli','Raiteet 1–2')
    const first=flights[0],last=flights.at(-1)!
    if(station==='Aviapolis'){
      for(const r of [3.7,5.83]){
        yield
        cars.push(inclinedLift({name:name+' '+r,head:end(first,r,-.97),toe:xyz(first,r,0,.97),
          glazedSide:1,glazedDoors:true,upper:name,lower:'Halli'}).create())
      }
    }else{
      yield
      const center=name==='Tietotie'?xyz(first,0,0,-6.8):xyz(first,1,0,-5.4)
      shaft(name,center,last.y+last.rise,first,-1,name,'Halli')
    }
  }
  for(const {group} of cars)root.add(group)
  return {
    contact(from:Point,x:number,z:number){
      for(const {contact:c} of cars){
        const y=c.floor(from,x,z)
        if(c.obstructed(from,[x,y??from[1],z]))return false
        if(y!==undefined)return y
      }
    },
    lift(p:Walker,apply=false){
      for(const {contact:c} of cars){
        const cue=c.interaction?.(at(p),apply)
        if(cue)return cue
      }
    },
    canSave(p:Walker){return cars.every(({contact:c})=>c.canSave?.(at(p))!==false)},
    advance(p:Walker,dt:number){
      for(const {contact:c,group} of cars){
        const y=c.advanceSupport?.(at(p),dt),move=c.advanceCarrier?.(at(p),dt)
        if(y!==undefined)p.y=y
        if(move){p.x+=move[0];p.y+=move[1];p.z+=move[2]}
        // CityView freezes static rail meshes after construction.
        if(!group.matrixAutoUpdate)group.traverse(o=>{o.matrixAutoUpdate=true})
      }
    },
    dispose(){for(const car of cars)car.dispose()}
  }
}
