import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Point} from '../../parts/platforms/frame.js'
import type {Layout} from './layout.js'

export function walk({local,length,half,base,ends,dx,dz}:Layout):MappedStationWalk{
  const endAt=(x:number)=>ends[x<length/2?0:1]
  function cabin(x:number,z:number){
    return endAt(x).cars.find(l=>Math.abs(x-l.x)<1.1&&Math.abs(z-l.z)<1.05)
  }
  function floor(from:Point,wx:number,wz:number){
    const [x,y,z]=local([wx,from[1],wz]),[oldX,,oldZ]=local(from)
    const e=endAt(x),u=(x-e.top)*e.sign,edge=(e.end-e.top)*e.sign
    const lift=cabin(x,z),old=cabin(oldX,oldZ)
    if(lift||old){
      const car=lift??old!
      const state=car.car.state()
      if(lift!==old&&((lift?oldX-x:x-oldX)*car.sign>=0||Math.abs(z-car.z)>.85||
        state.phase!=='ready'||Math.abs(y-state.y)>.1))return
      if(lift)return base+state.y
    }
    if(e.stairs&&Math.abs(z-e.stairs.z)<1.02){
      const {from,to,bottom}=e.stairs
      if(x>=from&&x<=to){
        const h=bottom+(e.rise-bottom)*(x-from)/(to-from)
        if(Math.abs(y-h)<.18)return base+h
        return
      }
      if(x>to&&x<e.end&&Math.abs(y-e.rise)<.18)return base+e.rise
    }
    if(e.streetLift&&z<e.north&&x<e.end){
      const {x:lx,bottom}=e.streetLift
      if(Math.abs(y-bottom)<.18&&x>lx+1.05&&x<lx+8&&z>e.north-7)return base+bottom
      if(Math.abs(y-e.rise)<.18&&x>lx+1.05&&x<lx+4.4&&z>e.north-2.7)return base+e.rise
      return
    }
    const lane=Math.abs(z-e.lane)
    if(u>=-e.run&&u<=0&&lane<1.46){
      const h=e.rise*(1+u/e.run)
      if(Math.abs(h-y)<.2)return base+h
      return
    }
    if(Math.abs(y-e.rise)<.18){
      if(u>=-e.run&&u<=edge&&z>=e.north&&z<=e.south)return base+e.rise
      for(const door of e.entries){
        const along=door.side?z-door.z:x-door.x,across=door.side?x-door.x:z-door.z
        if(!door.apron)continue
        const [depth,left,right]=door.apron
        if(along*door.out< -.15||along*door.out>depth||across<left||across>right)continue
        const before=((door.side?oldZ:oldX)-(door.side?door.z:door.x))*door.out
        if(before>=0||Math.abs(across)<1.45||e.stairs&&x>=e.stairs.to&&Math.abs(z-e.stairs.z)<1.02)return base+e.rise
      }
      return
    }
    // Trains stop beside the platform under the halls too, behind the lifts.
    if(Math.abs(y)>.18||u>2.6&&(x<.6||x>length-.6))return
    const width=x<0||x>length?3.5:half(x)-.45
    if(Math.abs(z)<width)return base
  }
  return {
    contains(at){
      const [x,y]=local(at),e=endAt(x)
      return Math.abs(y)>.05||x<1||x>length-1||(x-e.toe)*e.sign>-.5
    },
    blocksNativePlatformAt(at){
      const [x,,z]=local(at),e=endAt(x)
      return (x-e.toe)*e.sign>-.25&&(Math.abs(z-e.lane)<1.65||!!cabin(x,z))
    },
    contact:{
      floor,
      obstructed(from,to){
        const [x,,z]=local(to),[a,,b]=local(from),e=endAt(x)
        const u=(x-e.top)*e.sign
        if(Math.abs(from[1]-base-e.rise)<.18){
          for(const d of e.entries){
            if(d.side&&(x-e.end)*e.sign>0)continue
            const old=((d.side?b:a)-(d.side?d.z:d.x))*d.out
            const next=((d.side?z:x)-(d.side?d.z:d.x))*d.out
            const across=d.side?Math.max(Math.abs(x-d.x),Math.abs(a-d.x)):Math.max(Math.abs(z-d.z),Math.abs(b-d.z))
            if(old>0!==next>0&&across>1.23&&
              !(e.stairs&&x>=e.stairs.to&&z<e.north))return true
          }
        }
        if(u>=0||u<=-e.run)return false
        const barriers=[-1.46,0,1.46]
        return barriers.some(offset=>(z-e.lane-offset)*(b-e.lane-offset)<0&&Math.abs(a-x)<1)
      },
      ownsFloor(at){
        const [x,y]=local(at)
        return Math.abs(y)>.05||x<1||x>length-1
      },
      interaction(at,apply){
        const [x,y,z]=local(at),e=endAt(x),lift=cabin(x,z)
        const target=lift??e.cars.find(l=>Math.abs(l.z-z)<1&&Math.abs((l.x-x)*l.sign-1.6)<.75)
        if(!target)return
        const state=target.car.state(),level=y>e.rise/2?0:1
        if(state.phase!=='ready')return
        const to=lift?(level===0?1:0):level
        if(to===state.level)return
        return {label:lift?'Ride lift':'Call lift',
          handled:apply&&target.car.request(to)}
      },
      advanceSupport(at,dt){
        const [x,,z]=local(at)
        for(const e of ends)for(const l of e.cars)l.car.step(dt)
        const lift=cabin(x,z)
        if(lift)return base+lift.car.state().y
      },
      carry(at){
        const [x,,z]=local(at),e=endAt(x),u=(x-e.top)*e.sign
        if(e.stairsOnly||u< -e.run||u>=0||Math.abs(z-e.lane)>=1.46)return
        const speed=z<e.lane?.5:e.twin?-.5:0
        if(speed)return {x:dx*e.sign*speed,z:dz*e.sign*speed}
      },
    },
  }
}
