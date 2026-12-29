import type {Session} from '../web/travel/session.js'
import type {Ground} from '../web/town/ground/spatial.js'
import type {Routes} from '../web/core/route.js'
import type {FlowCar} from '../web/life/traffic/flow/index.js'
import type {Streets} from '../web/life/traffic/flow/streets.js'
import type {Signals} from '../web/town/streets/signals/roadside.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {trackFinder} from '../web/town/streets/signals/tracks.js'
import {Lights,type Look} from '../web/life/traffic/lights.js'
import {readRC} from './ajot.mjs'

const REACH=330,TILE=192
/** Nobody obeys a lamp, so a lamp that lags lets cars pass on red. Counts the colours on which they cross a stop line. */
export function watchLamps(city:string,ground:Ground,routes:Routes){
  const lights=new Lights(),find=trackFinder(routes,TILE),tiles=new Map<string,readonly Signals[]>(),before=new Map<string,number>()
  const passes:Partial<Record<Look,number>>={}
  const signals=(key:string)=>{
    let own=tiles.get(key)
    if(!own){
      const [x,z]=key.split('_').map(n=>Number(n)*TILE)
      tiles.set(key,own=hydrate(readRC(city,'tiles/'+key),false,find(x,z)).roadside?.signals??[])
    }
    return own
  }
  return {passes,look(game:Session,streets:Streets,cars:readonly FlowCar[]){
    const {x,z}=game.pose
    if(lights.due(game.clock)){
      lights.place([...ground.tiles.keys()].flatMap(signals).filter(s=>Math.hypot(s.x-x,s.z-z)<REACH))
      lights.update(game.clock,cars,[],game.traffic.filter(t=>/^\d/.test(t.key)&&!routes[t.key].beyond(t.s,x,z,REACH)).map(t=>(
        {half:streets.half(t),speed:t.speed,doors:t.doors??0,room:streets.room(t),along:d=>routes[t.key].pose(t.s+d)})))
    }
    for(const {signals:{id},drives} of lights.rows)for(const [i,{at,look}] of drives.entries())for(const c of cars){
      const dx=-Math.sin(c.yaw),dz=-Math.cos(c.yaw),left=(at.x-c.x)*at.dx+(at.z-c.z)*at.dz
      if(Math.abs(left)>6||Math.abs(at.y-c.y)>3||dx*at.dx+dz*at.dz<.75||Math.abs((at.z-c.z)*at.dx-(at.x-c.x)*at.dz)>at.half+.7)continue
      const key=id+i+'/'+c.id
      if((before.get(key)??-1)>0&&left<=0&&c.speed>1)passes[look]=(passes[look]??0)+1
      before.set(key,left)
    }
  }}
}
