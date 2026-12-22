// The open doors of long-distance trains. HSL tickets are not valid there, so nobody gets in.
import type {Pedestrian,Session} from '../../travel/session.js'
import {behind,ahead,farSections,HALF_WIDTH,vehiclesOf,type FarRun} from '../../vehicles/long-distance/spec.js'
import type {Route} from '../../core/route.js'
import type {Exit} from './show.js'
import {platformSlide} from './vehicle.js'

interface FarTrain {key:string;s:number;uid:string;stock?:string;doors?:number;doorSide?:1|-1;run:FarRun}
interface Game {
  readonly walker:Pedestrian|null
  readonly routes:Readonly<Record<string,Route>>
  readonly traffic:readonly FarTrain[]
}
export interface FarDoor {uid:string;route:Route;side:number;x:number;z:number}

/** Metres between the walker and the middle of a doorway. */
const REACH=1.5

/** The open door of a long-distance train right in front of the walker. */
export function farDoor({walker,routes,traffic}:Game):FarDoor|null{
  if(!walker)return null
  for(const {key,s,uid,stock,doors=0,doorSide=1,run} of traffic){
    if(stock!=='kauko'||doors<.94)continue
    const route=routes[key],p=route.pose(s)
    if(Math.abs(p.y-walker.y)>3||Math.hypot(p.x-walker.x,p.z-walker.z)>Math.max(ahead(route,run),behind(route,run))+20)continue
    const vehicles=vehiclesOf(run.trip?.cars)
    for(const [i,car] of farSections(route,s,run).entries())for(const along of vehicles[i].doors){
      const fx=-Math.sin(car.yaw),fz=-Math.cos(car.yaw),out=doorSide*HALF_WIDTH
      const x=car.x+fx*along-fz*out,z=car.z+fz*along+fx*out
      if(Math.hypot(x-walker.x,z-walker.z)<REACH)return {uid,route,side:doorSide,x,z}
    }
  }
  return null
}

/** Along the platform from the door, on the stone of a curling sheet. */
export function shownOut(door:FarDoor,game:Pick<Session,'walker'>,ground:{surface(x:number,z:number,y:number):{kind?:string;blocked?:boolean;y:number}}):Exit|null{
  const foot=game.walker
  if(!foot)return null
  const {route}=door,near=route.nearest(foot.x,foot.z),out=Math.sign(near.lateral)
  const exit=platformSlide(foot,route.pose(near.s),(d,inset)=>{
    const q=route.pose(near.s+d,near.lateral+out*inset),s=ground.surface(q.x,q.z,foot.y)
    return s.kind==='platform'&&!s.blocked&&Math.abs(s.y-foot.y)<.25?{x:q.x,y:s.y,z:q.z,bearing:foot.bearing,pitch:-.05}:null
  })
  return exit.kind==='slide'&&exit.length>1?exit:null
}
