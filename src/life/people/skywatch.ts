import type {Midnight,Party} from '../../core/midnight.js'
import {angle,clamp,smooth} from '../../core/route.js'
import type {StreetPerson} from './index.js'
import {seed} from './kit.js'

type Burst=NonNullable<Midnight['burst']>
type Clear=(p:Burst,target:Burst)=>boolean
export interface Glance {target:Burst;from:number;until:number;again:number;side:number}

/** Each burst gets one chance to catch somebody's eye. Let them finish that
 * look and go about their business for a while before they take another. */
export function createSkywatch(clear?:Clear){
  const glances=new Map<number,Glance>()
  let last=NaN,burst:Midnight['burst'],since=0,busy=0
  function begin(sky:Midnight|undefined,clock:number){
    if(!burst&&!sky?.burst&&!glances.size)return false
    if(clock<last||clock-last>1){
      glances.clear()
      burst=undefined
    }
    last=clock
    busy=sky?.busy??0
    if(!burst||burst!==sky?.burst){
      burst=sky?.burst
      since=clock
      for(const [id,g] of glances){
        if(clock>=g.again||!burst&&(clock<g.from||clock>=g.until))glances.delete(id)
        else if(!burst)g.until=Math.min(g.until,clock+.8)
      }
    }
    return !!burst||glances.size>0
  }
  function watch(id:number,p:{x:number;y:number;z:number},yaw:number,side=0){
    const held=glances.get(id)
    if(held)return last>=held.from&&last<held.until?held:undefined
    if(!burst||last-since>1||burst.y<=p.y+2)return
    const lot=seed(id+Math.round(burst.x*73+burst.z*97))
    if(lot%100>=busy*(side?52:65))return
    const turn=angle(yaw,Math.atan2(p.x-burst.x,p.z-burst.z))
    // A small pivot on the pavement, or a view through one's own window.
    if(side?(-turn*side<.46||-turn*side>1.92):Math.abs(turn)>1.85)return
    if(!side&&clear&&!clear(p,burst))return
    const from=last+.15+(lot>>>8)%70/100,until=from+2.6+(lot>>>16)%23/10
    glances.set(id,{target:burst,from,until,again:until+3+(lot>>>24)%6,side:turn>0?-1:1})
  }
  function windowLook(p:StreetPerson):StreetPerson['heed']{
    if(!p.windowSide||p.pose!=='sit'||p.driving||p.drowsy||p.reads||p.look||p.heed)return
    const g=watch(p.id,p,p.yaw,p.windowSide)
    if(!g)return
    const x=p.x-g.target.x,z=p.z-g.target.z
    const turn=-p.windowSide*angle(p.yaw,Math.atan2(x,z))
    const share=smooth((last-g.from)/.62)*smooth((g.until-last)/.8)*smooth(turn/.45)*smooth((2.35-turn)/.45)
    const yaw=-p.windowSide*clamp(turn,0,1.14)
    const eyes=yaw*.4*smooth((last-g.from)/.17)*(1-smooth((last-g.from)/.62))
    return [yaw,clamp(Math.atan2(g.target.y-p.y-1.2,Math.hypot(x,z)),0,.4),share,eyes]
  }
  return {begin,watch,windowLook}
}

/** A group chooses its view from where it stands. The first person turns
 * towards a new light while the others are still watching the last one. */
export interface Gathering {
  check:number
  changed:number
  leave?:number
  departed?:boolean
  current?:Glance
  previous?:Glance
}

export function gather(group:Gathering,party:Party,id:number,p:Burst,yaw:number,clock:number,clear:Clear){
  const held=group.current
  if(held&&(clock>=held.until||clock>=(group.leave??Infinity))){
    // Once on their way they leave the square before they stop again.
    group.current=group.previous=undefined
    group.leave=undefined
    group.departed=true
    group.check=clock+90
    return
  }
  if(clock<group.check)return
  group.departed=false
  group.check=clock+1.6
  const lot=seed(id+193)
  if(lot%100>=party.crowd(p.x,p.z)*82){
    group.current=group.previous=undefined
    group.leave=undefined
    return
  }
  const target=party.brightest(p.x,p.z)
  // One burst behind a roof need not send anybody home. Keep the
  // last clear view until several consecutive looks have failed.
  if(!target||target.y<=p.y+2||!clear(p,target)){
    if(held)group.leave??=clock+6.2
    return
  }
  group.leave=undefined
  if(held?.target===target)return
  const turn=angle(yaw,Math.atan2(p.x-target.x,p.z-target.z))
  const from=held?.from??clock+.18+(lot>>>8)%58/100
  const until=held?.until??from+60+(lot>>>16)%61
  group.changed=clock
  group.previous=held
  group.current={target,from,until,again:until+90,side:turn>0?-1:1}
}

export function watchingTogether(group:Gathering,clock:number,delay=0){
  const g=clock<group.changed+.16+delay?group.previous:group.current
  return g&&clock>=g.from+delay&&clock<g.until?g:undefined
}
