import type {Session} from '../web/travel/session.js'
import {readRC} from './ajot.mjs'
import {openFarView} from './far-land.mjs'
import {cellKey,hydrate,type Ground} from '../web/town/ground/spatial.js'
import type {Routes} from '../web/core/route.js'
import type {TrafficData} from '../web/life/traffic/index.js'
import {createStreets,covers,type Streets} from '../web/life/traffic/flow/streets.js'
import {flatWays,packedWays} from '../web/life/traffic/flow/map.js'
import {build} from '../web/life/traffic/flow/net.js'

export async function openRegion(dir:string,traffic:TrafficData,ground:Ground,routes:Routes){
  const {land,bounds}=await openFarView(dir)
  const net=build(packedWays(flatWays(traffic,true)!),bounds,true,ground.levels.platforms)
  return ()=>createStreets({...net,open:net.open.slice()},traffic,routes,ground,land)
}
/** Loads the ground on which the layer places its cars. */
export function loadTiles(dir:string,ground:Ground,x:number,z:number,reach=400){
  for(let u=x-reach;u<=x+reach;u+=100)for(let v=z-reach;v<=z+reach;v+=100){
    const key=cellKey(u,v)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  }
}

// Keep a copy across frames. The renderer reuses its rows as the view moves.
export function roadSample(a:ReturnType<Streets['visible']>[number]){
  const boxes=a.kind==='cycle'?[{x:a.x,y:a.y,z:a.z,h:.9,w:.4,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw)}]:covers(a)
  return {id:a.id,x:a.x,z:a.z,d:a.d,speed:a.speed,boxes}
}

/** Report once per continuous stop, following the actual queue through other trams and bikes. */
export function reportDelays(game:Session,traffic:Streets){
  traffic.flow.delays=new Map()
  const stops=new Map<string,{since:number;reported:boolean}>()
  function explain(uid:string){
    const bikes=new Map(traffic.cycles?.inspect(game.pose,2000).map(a=>[a.id,a]))
    const seen=new Set<string|number>(),parts:string[]=[]
    let id:number|string|undefined=uid
    while(id!==undefined){
      if(seen.has(id)){parts.push('circle back to '+id);break}
      seen.add(id)
      if(typeof id==='string'){
        const tram=game.traffic.find(t=>t.uid===id)
        if(!tram){parts.push(id+' outside active traffic');break}
        const by=traffic.blocker(tram)
        const why=by!==undefined?'traffic':tram.uid===game.controlled?game.waiting:'no road blocker'
        parts.push(tram.key+' '+id+' at '+tram.s.toFixed(1)+' m '+why)
        id=by
      }else{
        const bike=bikes.get(id)
        if(bike){
          parts.push('cycle '+id+' '+(bike.reason??'moving'))
          const by=bike.blockerTramUid??bike.blockedBy
          id=typeof by==='number'&&by>=2**31?Math.floor(by/2):by
        }else{
          const driver=traffic.flow.delay(id)
          parts.push('driver '+id+' '+(driver?.why??'outside active traffic'))
          id=driver?.by
        }
      }
    }
    return parts.join(' < ')
  }
  return ()=>{
    const held=new Set<string>()
    for(const t of game.traffic){
      if(t.speed>=.05||t.doors||t.parked)continue
      const p=game.routes[t.key].pose(t.s)
      if(Math.hypot(p.x-game.pose.x,p.z-game.pose.z)>330)continue
      if(traffic.blocker(t)===undefined&&(t.uid!==game.controlled||game.train.stop!==undefined))continue
      held.add(t.uid)
      const stop=stops.get(t.uid)??{since:game.clock,reported:false}
      stops.set(t.uid,stop)
      if(!stop.reported&&game.clock-stop.since>60){
        stop.reported=true
        console.log('  DELAY at',Math.round(p.x),Math.round(p.z),'from clock',Math.round(stop.since),explain(t.uid))
      }
    }
    for(const id of stops.keys())if(!held.has(id))stops.delete(id)
  }
}
