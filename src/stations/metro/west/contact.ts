import type {orientedLift} from '../../parts/access/lift-car.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {HallFloor} from '../../parts/hall/deck.js'
import type {Point} from '../../parts/platforms/frame.js'

export type {HallFloor} from '../../parts/hall/deck.js'

function trace({plan,open}:HallFloor,u:number,v:number){
  let inside=false,touching=false
  for(let i=0;i<plan.length;i++){
    const [a,b]=plan[i],[c,d]=plan[(i+1)%plan.length]
    if((b>v)!==(d>v)&&u<a+(v-b)*(c-a)/(d-b))inside=!inside
    if(open.includes(i))continue
    const t=Math.max(0,Math.min(1,((u-a)*(c-a)+(v-b)*(d-b))/((c-a)**2+(d-b)**2)))
    if(Math.hypot(u-a-t*(c-a),v-b-t*(d-b))<.24)touching=true
  }
  return {inside,touching}
}

export function insideFloor(floor:HallFloor,u:number,v:number){
  const {inside,touching}=trace(floor,u,v)
  return inside&&!touching
}

/** Keep a body off a solid that stands free on a floor. Its open edges can be reached. */
export function clearOfIsland(island:HallFloor,u:number,v:number){
  const {inside,touching}=trace(island,u,v)
  return !inside&&!touching
}

export function hallContact(lifts:ReturnType<typeof orientedLift>[],contains:(p:Point)=>boolean,
  surface:StationContact['floor'],carry:StationContact['carry']):StationContact{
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
    },
  }
}
