import type {InclineCar} from '../../parts/access/inclined-lift.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {Point} from '../../parts/platforms/frame.js'
import {dist,dot,inPassage,mix,normal,passageCarry,passageFloor,point,sub,type Passage,type Plan} from '../../parts/access/passage.js'
import type {SornainenNorthApron} from './north-apron.js'
import {streetLiftOffset,streetLiftDoor,type kurviLifts,type kurviPassages} from './kurvi.js'

export function kurviWalk(strips:readonly Passage[],apron:SornainenNorthApron,cars:ReturnType<typeof kurviLifts>,inclines:InclineCar[],
                           entries:ReturnType<typeof kurviPassages>['entrances'],blocked:(p:Plan)=>boolean){
  const streets=strips.filter(s=>s.kind==='street'),toe=apron.stations[0]
  const nearToe=(at:Point)=>Math.abs(at[1]-apron.floorY)<.19&&dist([at[0],at[2]],toe)<4.69
  const carAt=(p:Point)=>cars.find(c=>c.contains(c.local(p)))
  const slopeAt=(at:Point)=>inclines.some(c=>c.contains(at,.006))
  function raw(p:Plan,y:number){
    for(const s of strips){
      if(Math.abs(y-s.y)>Math.abs(s.rise)+.20||!inPassage(s,p))continue
      const h=passageFloor(s,p)
      if(h!==undefined&&Math.abs(h-y)<.2)return {h,s}
    }
  }
  function apronEdge(p:Plan,y:number){
    return streets.some(s=>{
      if(Math.abs(y-s.y)>.2)return false
      const q=sub(p,s.start),u=dot(q,s.axis)
      return u>=-.52&&u<=.01&&Math.abs(dot(q,normal(s.axis)))<=s.laneWidth/2
    })
  }
  const [b]=entries,doorB=b.at(0),acrossB=normal(b.axis)
  function supported(p:Plan,y:number){
    if(Math.abs(y-b.y)<.2){
      const offset=sub(p,doorB),v=Math.abs(dot(offset,acrossB))
      if(v<=b.door.threshold.halfWidth&&Math.abs(dot(offset,b.axis))<.43&&
         Math.abs(v-streetLiftOffset)>streetLiftDoor-.215)return false
    }
    if(blocked(p))return false
    for(const [a,b] of [[.28,0],[-.28,0],[0,.28],[0,-.28]]){
      const q:Plan=[p[0]+a,p[1]+b]
      if(strips.some(s=>Math.abs(y-s.y)<Math.abs(s.rise)+.42&&inPassage(s,q))||
         Math.abs(y-apron.floorY)<.42&&apron.supports(...q)||apronEdge(q,y))continue
      if(inclines.some(c=>c.contains(point(q,y),.04)||c.contact.floor(point(q,y),...q)!==undefined))continue
      if(!cars.some(c=>{
        const [v,,u]=c.local(point(q,y))
        return Math.abs(v)<.95&&Math.abs(u)<1.02&&Math.sign(y-16)===Math.sign(u)
      }))return false
    }
    return true
  }
  function owns(at:Point){
    const p:Plan=[at[0],at[2]]
    return !!raw(p,at[1])&&supported(p,at[1])
  }
  function floor(from:Point,x:number,z:number){
    if(![...from,x,z].every(Number.isFinite)||Math.hypot(x-from[0],z-from[2])>.23)return
    const p:Plan=[x,z],at:Point=[x,from[1],z]
    const car=carAt(at)
    if(car)return car.state().y
    for(const c of inclines){
      const h=c.contact.floor(from,x,z)
      if(h!==undefined)return h
    }
    const hit=raw(p,from[1])
    if(hit&&supported(p,hit.h)&&(owns(from)||carAt(from)||slopeAt(from)||apron.contains(from)&&nearToe(from)||
       hit.s.kind==='street'&&apronEdge([from[0],from[2]],from[1])))return hit.h
    if(nearToe(from)&&(owns(from)||slopeAt(from))&&apron.canStand(x,z))return apron.floorY
    return apron.contact.floor(from,x,z)
  }
  const contact:StationContact={
    floor,
    obstructed(a,b){
      const h=floor(a,b[0],b[2])
      if(h===undefined||Math.abs(h-b[1])>.19)return true
      for(const car of cars)if(car.contact.obstructed(car.local(a),car.local(b)))return true
      if(inclines.some(c=>c.contact.obstructed(a,b)))return true
      if(slopeAt(a)||slopeAt(b))return false
      if(apron.contains(b)&&!nearToe(a))return apron.contact.obstructed(a,b)
      const mid=mix([a[0],a[2]],[b[0],b[2]],.5)
      return !carAt(a)&&!carAt(b)&&!apron.contains(b)&&!supported(mid,h)
    },
    carry(at){
      const p:Plan=[at[0],at[2]],hit=raw(p,at[1])
      if(hit)return passageCarry(hit.s,p)
    },
    advanceSupport(at,dt){
      let y:number|undefined
      for(const car of cars)y=car.contact.advanceSupport!(car.local(at),dt)??y
      return y
    },
    advanceCarrier(at,dt){
      let step:Point|undefined
      for(const car of inclines)step=car.contact.advanceCarrier!(at,dt)??step
      return step
    },
    interaction(at,apply){
      for(const car of inclines){
        const action=car.contact.interaction!(at,apply)
        if(action)return action
      }
      for(const car of cars){
        const action=car.contact.interaction!(car.local(at),apply)
        if(action)return action
      }
    },
    ownsFloor:at=>owns(at)||apron.contains(at)||!!carAt(at)||slopeAt(at),
    canSave:at=>!carAt(at)&&inclines.every(c=>c.contact.canSave!(at)),
  }
  const glazed=[streets[0],entries[1].street]
  function streetMove(from:Point,x:number,z:number){
    for(const s of glazed){
      if(Math.abs(from[1]-s.y)>.6)continue
      const v=sub([x,z],mix(s.poly[2],s.poly[3],.5)),u=dot(v,s.axis)
      if(u>-.855&&u<0&&Math.abs(Math.abs(dot(v,normal(s.axis)))-s.laneWidth/2)<.33)return false
    }
    for(const {at,axis,y,door} of entries.slice(2)){
      if(Math.abs(from[1]-y)>.6)continue
      const v=sub([x,z],at(0)),u=dot(v,axis)
      if(u>-.29&&u<8.49&&Math.abs(dot(v,normal(axis)))<door.threshold.halfWidth+.48)return false
    }
  }
  return {contact,streetMove}
}
