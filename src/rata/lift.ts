import {finite,numbers,record} from '../core/rc.js'
import {orientedLift} from '../metro/access/lift-car.js'
import type {Point} from '../view/mesh.js'

type Pair=[number,number]
type Position={x:number,y:number,z:number}
export type Lift={id:string,center:Pair,direction:Pair,levels:Pair,width:number,depth:number,door:number}

export function liftData(v:unknown):v is Lift{
  return record(v)&&typeof v.id==='string'&&numbers(v.center)&&v.center.length===2&&
    numbers(v.direction)&&v.direction.length===2&&Math.abs(Math.hypot(...v.direction)-1)<.001&&
    numbers(v.levels)&&v.levels.length===2&&v.levels[0]>v.levels[1]&&
    finite(v.width)&&finite(v.door)&&finite(v.depth)&&v.width>v.door&&v.door>.5&&v.depth>1
}

export function railLift({id,center,direction,levels,width,depth,door}:Lift){
  const car=orientedLift({cx:0,cz:0,width:width/2,depth:depth/2,door:door/2,levels,
    upperSide:1,travel:5,glazed:true,name:id,cab:'Hissi',hint:'Oulunkylä · Åggelby',
    destinations:['Tracks 3–4','Underpass · Tram 15']},center,direction)
  const c=car.contact
  const at=({x,y,z}:Position):Point=>[x,y,z]
  const near=(x:number,z:number)=>Math.abs(x-center[0])<3&&Math.abs(z-center[1])<3
  return {
    group:car.group,dispose:car.dispose,
    lift(p:Position,apply=false){return near(p.x,p.z)?c.interaction?.(at(p),apply):undefined},
    canSave(p:Position){return !near(p.x,p.z)||c.canSave?.(at(p))!==false},
    advanceStreetLifts(p:Position,dt:number){
      const y=c.advanceSupport?.(at(p),dt)
      if(y!==undefined)p.y=y
    },
    contact(from:Point,x:number,z:number){
      if(!near(x,z))return
      const y=c.floor(from,x,z)
      if(c.obstructed(from,[x,y??from[1],z]))return false
      return y
    },
    surface(x:number,z:number,y:number){
      if(!near(x,z))return
      const h=c.floor([x,y,z],x,z)
      if(h!==undefined)return {x,y:h,z,id,blocked:false,kind:'lift',object:c}
    }
  }
}
