import type {orientedLift} from '../access/lift-car.js'
import type {StationContact} from '../access/walk-surface.js'
import type {Point} from '../stations/frame.js'

export interface HallFloor {y:number;plan:[number,number][];open:number[]}

export function insideFloor({plan,open}:HallFloor,u:number,v:number){
  let inside=false
  for(let i=0;i<plan.length;i++){
    const [a,b]=plan[i],[c,d]=plan[(i+1)%plan.length]
    if((b>v)!==(d>v)&&u<a+(v-b)*(c-a)/(d-b))inside=!inside
    if(open.includes(i))continue
    const t=Math.max(0,Math.min(1,((u-a)*(c-a)+(v-b)*(d-b))/((c-a)**2+(d-b)**2)))
    if(Math.hypot(u-a-t*(c-a),v-b-t*(d-b))<.24)return false
  }
  return inside
}

export function hallContact(lifts:ReturnType<typeof orientedLift>[],contains:(p:Point)=>boolean,
  hint:string,surface:StationContact['floor'],carry:StationContact['carry']):StationContact{
  return {
    ownsFloor:contains,canSave:()=>false,carry,
    floor(from,x,z){
      for(const lift of lifts){
        const h=lift.contact.floor(from,x,z)
        if(h!==undefined)return h
      }
      return surface(from,x,z)
    },
    obstructed:(p,q)=>lifts.some(l=>l.contact.obstructed(p,q)),
    advanceSupport(p,dt){
      let height
      for(const lift of lifts)height=lift.contact.advanceSupport!(p,dt)??height
      return height
    },
    interaction(p,apply){
      for(const lift of lifts){
        const cue=lift.contact.interaction!(p,apply)
        if(cue)return cue
      }
      if(contains(p))return {hint}
    },
  }
}
