import {contains,type Ground} from '../../town/ground/spatial.js'
import {roof} from '../../town/buildings/roofs.js'
import {interior,isScenery} from '../../vehicles/stock.js'
import {box,type Box} from '../../town/buildings/roofs.js'
import type {Clearance} from '../../scene/clearance.js'
import {Points,type RouteData,type Routes} from '../../core/route.js'
import type {Session} from '../../travel/session.js'
import type {DutyTable} from '../../travel/duties.js'
import type {Footing,Place,Scenery} from './shots.js'

const CELL=8,SIZE=192
const id=(i:number,k:number)=>i+65536*k
/** All tracks of the city, in squares, for the question how near the next one is. */
export function tracks(routes:Iterable<Pick<RouteData,'points'>>){
  const cells=new Map<number,number[]>(),seen=new Set<string>()
  for(const points of [...routes].map(r=>Points.of(r.points)))for(let n=0;n<points.length;n+=2){
    const [x,y,z]=points.at(n),key=Math.round(x)+' '+Math.round(y/3)+' '+Math.round(z)
    // Lines that share a track have the same points.
    if(seen.has(key))continue
    seen.add(key)
    const at=id(Math.floor(x/CELL),Math.floor(z/CELL)),list=cells.get(at)
    if(list)list.push(x,y,z)
    else cells.set(at,[x,y,z])
  }
  return (p:Place,most:number)=>{
    let near=most
    for(let i=Math.floor((p.x-most)/CELL);i<=Math.floor((p.x+most)/CELL);i++)
      for(let k=Math.floor((p.z-most)/CELL);k<=Math.floor((p.z+most)/CELL);k++){
        const list=cells.get(id(i,k))
        if(list)for(let n=0;n<list.length;n+=3)if(p.y>list[n+1]-2&&p.y<list[n+1]+7)
          near=Math.min(near,Math.hypot(list[n]-p.x,list[n+2]-p.z))
      }
    return near
  }
}

const busy=new Set(['asphalt','roadsetts','concrete roadway','crossing','tracks','track'])
export type RideGround=Pick<Ground,'surface'|'tiles'>
/** What the shots need to know, read from the streets that are in memory. */
export function createScenery(game:Session,table:DutyTable,ground:RideGround,clearance:Clearance,rail:ReturnType<typeof tracks>):Scenery&{
  /** The same, with the other trams of this moment in the way. */
  now():Scenery}{
  const half=()=>Math.max(...interior(game.stock).seats.map(({z})=>Math.abs(z)))+2
  function footing({x,y,z}:Place):Footing{
    const top=ground.surface(x,z),covered=!top.missing&&top.y>y+1,at=covered?ground.surface(x,z,y):top
    return {y:at.y,missing:!!at.missing,water:at.kind==='water',traffic:busy.has(at.kind),blocked:at.blocked,covered}
  }
  /** Parked cars, which only matter to a low view. */
  function parked(a:Place,b:Place,room:number){
    const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz
    let count=0
    const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z)
    for(let i=Math.floor(x0/SIZE);i<=Math.floor(x1/SIZE);i++)for(let k=Math.floor(z0/SIZE);k<=Math.floor(z1/SIZE);k++)
      for(const [kind,x,y,z] of ground.tiles.get(i+'_'+k)?.props??[]){
        if(kind!=='parked_car'||x<x0-3||x>x1+3||z<z0-3||z>z1+3)continue
        const t=l?Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/l)):0
        if(a.y+(b.y-a.y)*t<y+1.5&&Math.hypot(a.x+dx*t-x,a.z+dz*t-z)<1.4+room)count++
      }
    return count
  }
  /** The other trams now, or where the timetable puts them later. */
  function trams(time=game.clock):Box[]{
    const {x,y,z}=game.pose,out:Box[]=[],wait=time-game.clock
    for(const t of game.traffic){
      if(t.uid===game.controlled||isScenery(t.stock))continue
      const here=game.routes[t.key].pose(t.s)
      if(Math.hypot(here.x-x,here.z-z)>140+30*wait||Math.abs(here.y-y)>25)continue
      const s=wait>.25&&!t.parked?table.charts[t.key].sample(t.run,time-t.offset).s:t.s,p=wait>.25?game.routes[t.key].pose(s):here
      for(const {y,ring} of interior(t.stock).outline(game.routes[t.key],{...t,s},p,60))out.push(box(ring,[],y+3.7))
    }
    return out
  }
  const base:Scenery={
    at:(s,lateral=0)=>game.route.pose(s,lateral),
    along(time){
      const {ride,controlled,route}=game
      if(!ride||controlled===null)return game.train.s
      // A vehicle that is late stays about as late.
      const held=game.separation.held.get(controlled),late=held?game.clock-ride.offset-held.local:0
      return Math.min(route.last,table.charts[ride.key].sample(ride.run,time-ride.offset-late).s)
    },
    get half(){return half()},
    get aspect(){return innerWidth/innerHeight},
    get stops(){return game.route.stops.map(({s})=>s)},
    bridge(s){
      const b=game.route.bridgeAt(s)
      if(!b||b.b-b.a<60)return
      return 'kind' in b&&b.kind==='cable'?'stayed':'open'
    },
    footing,
    reach:(a,b)=>clearance.reach(a,b),
    crossed:(a,b,room)=>clearance.crossed(a,b,room)+parked(a,b,room),
    rail,
    roof:(x,z)=>roof(ground.tiles,x,z),
  }
  const among=(bodies:readonly Box[])=>Object.assign(Object.create(base) as Scenery,{
    reach:(a:Place,b:Place)=>bodies.some(({outer,top})=>a.y<top&&contains(a.x,a.z,outer))?0:clearance.reach(a,b,bodies),
  })
  // Many shots ask about the same half seconds.
  const times=new Map<number,Scenery>()
  return Object.assign(base,{
    now:()=>among(trams()),
    later(time:number){
      const at=Math.round(time*2)/2
      let set=times.get(at)
      if(!set){
        if(times.size>120)times.clear()
        times.set(at,set=among(trams(at)))
      }
      return set
    },
  })
}
