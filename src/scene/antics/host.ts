import type {Group,Object3D} from 'three'
import type {Pose} from '../../core/route.js'
import {cabEnd} from '../../vehicles/saloon/index.js'
import {m300Side} from '../../vehicles/m300/geometry.js'
import type {Stock} from '../../vehicles/stock.js'
import type {MetroStock} from '../../vehicles/metro-stock.js'
import type {Session} from '../../travel/session.js'
import type {Stage} from '../stage.js'
import type {Underground} from '../metro-world.js'

export interface App {
  readonly metro?:Underground
  readonly stage:Stage
  readonly game:Session
  readonly settings:{reduced:boolean;captions:boolean;season:string}
}

/** Where things fit on a vehicle. Heights are above the rails, and `d` is metres behind the nose. */
export interface Shape {
  /** Half the length of the whole vehicle. */
  half:number
  eye:readonly [x:number,y:number,d:number]
  /** The inside of the windscreen at the height of the eye. */
  screen:number
  /** Where the gull stands, ahead of any pantograph, and how large it is there. */
  gull:readonly [y:number,d:number,size:number]
  /** The front edge of the roof, which the neck goes round. */
  brow:readonly [y:number,d:number]
  /** The roof halfway along. */
  roof:number
  /** On the desk, beside the driver's view. */
  shelf:readonly [x:number,y:number,d:number]
  floor:number
  /** How far ahead somebody on the track has to be for the driver to see them over the desk. */
  lead:number
}
const metro={roof:3.7,shelf:[.6,2.02,.86],floor:1.1,lead:17} as const
const shapes:Record<Stock|MetroStock,Shape>={
  x54:{half:17,eye:[0,1.816,1.438],screen:.3,gull:[3.4,1.5,1],brow:[2.95,.62],roof:3.45,shelf:[.7,1.49,.5],floor:.38,lead:4.1},
  x34:{half:13.8,eye:[0,1.92,1.24],screen:.42,gull:[3.5,1.5,1],brow:[3.45,.46],roof:3.4,shelf:[.62,1.45,.5],floor:.38,lead:4.1},
  valmet:{half:13.26,eye:[0,2.066,1.356],screen:.21,gull:[3.42,1.4,1],brow:[3.2,.3],roof:3.54,shelf:[.58,1.75,.38],floor:.9,lead:4.1},
  sparakoff:{half:7,eye:[0,2,1.4],screen:.3,gull:[3.4,1.5,1],brow:[3.2,.4],roof:3.5,shelf:[.5,1.4,.8],floor:.9,lead:4.1},
  sm2:{half:26.625,eye:[0,2.48,2.555],screen:.8,gull:[3.92,1.1,1.12],brow:[3.5,.75],roof:3.92,shelf:[.95,2.17,1.45],floor:1.2,lead:7.5},
  sm4:{half:27.185,eye:[0,2.48,2.555],screen:.8,gull:[4.34,3.2,1.12],brow:[4,1.4],roof:4.34,shelf:[.95,2.17,1.45],floor:1.2,lead:7.5},
  sm5:{half:37.6,eye:[0,2.48,2.555],screen:.86,gull:[4.3,3.5,1.12],brow:[3.85,2],roof:4.39,shelf:[.95,2.17,1.45],floor:1.2,lead:7.5},
  sm7:{half:37.6,eye:[0,2.48,2.555],screen:.82,gull:[4.34,3.6,1.12],brow:[3.75,2.1],roof:4.34,shelf:[.95,2.17,1.45],floor:1.2,lead:7.5},
  M100:{half:44.2,eye:[-.54,2.52,1.4],screen:.42,gull:[3.68,1.75,.9],brow:[3.66,.55],...metro,shelf:[-.04,2.3,.7]},
  M200:{half:44.3,eye:[0,2.52,1.43],screen:.34,gull:[3.68,1.75,.9],brow:[3.66,.5],...metro,shelf:[.5,2.3,.7]},
  M300:{half:44.11,eye:[0,2.52,1.64],screen:.12,gull:[3.7,1.6,.9],brow:[3.66,.4],...metro},
}

type Rail=Pick<Pose,'x'|'y'|'z'|'tx'|'tz'>&{grade?:number}
interface Body {group:Object3D;length:number;/** Metres from the nose to its middle. */at:number}
type Mark={index:number;/** Metres from the nose to where it should stop. */ahead:number;side:1|-1}
/** The vehicle the player is in or has just left, whatever kind it is. */
export interface Host {
  /** The model. Another one means another vehicle. */
  readonly car:object
  readonly stock:Stock|MetroStock
  readonly shape:Shape
  readonly metro:boolean
  /** The leading car comes first. */
  readonly bodies:readonly Body[]
  /** Whether the bodies point against the way the vehicle goes. */
  readonly turned:boolean
  /** Whether the player is in it. */
  readonly aboard:boolean
  readonly driving:boolean
  readonly view:string
  readonly speed:number
  readonly doors:number
  readonly stopped:boolean
  /** The stop it stands at or goes to next. */
  readonly mark?:Mark
  /** The track at a distance ahead of the nose. */
  ahead(d:number,lateral?:number):Rail
  /** Free height above the rails there. */
  headroom():number
  /** The height of the platform there, or nothing where nobody can stand. */
  platform(d:number,lateral:number):{x:number;y:number;z:number}|undefined
}

/** Put a thing into the car that is `d` metres behind the nose. In its own frame it stands on the rails,
 * -Z is the way the vehicle goes and +X is right. */
export function mount(thing:Object3D,host:Host,d:number){
  const body=host.bodies.reduce((a,b)=>Math.abs(b.at-d)<Math.abs(a.at-d)?b:a)
  if(thing.parent!==body.group)body.group.add(thing)
  thing.position.set(0,0,(d-body.at)*(host.turned?-1:1))
  thing.rotation.set(0,host.turned?Math.PI:0,0)
}

function surfaceHost({stage,game:g}:App):Host|undefined{
  const {fleet}=stage,left=g.walking?fleet.visible.find(v=>g.ownsParkedCar(v.entry)):undefined
  if(g.walking&&!left)return
  const car=left?.train??fleet.player,train=left?.entry??g.car,route=car.route
  const shape=shapes[car.stock],turned=cabEnd(train)===1,way='direction' in train&&train.direction===-1?-1:1
  // Lengths of the shape are rounded. The model knows its own.
  const half=car.sections.reduce((n,s)=>n+s.length,0)/2
  let at=0
  const bodies=(turned?[...car.sections].reverse():car.sections).map(({group,length})=>{
    at+=length
    return {group:group as Group,length,at:at-length/2}
  })
  const ahead=(d:number,lateral=0)=>route.pose(train.s+way*(half+d),lateral*way)
  // A tram with its doors shut already counts as on its way to the next stop. Here the stop is where it stands.
  const here=g.stop,index=left?-1:here<0?g.next:here,stop=route.stops[index]
  return {
    car,stock:car.stock,shape:{...shape,half},metro:false,bodies,turned,aboard:!left,driving:!left&&g.mode==='drive',
    view:left?'walk':g.view,speed:Math.abs(train.speed),doors:train.doors,stopped:Math.abs(train.speed)<.03,
    mark:stop&&!stop.edge&&!stop.closed?{index,ahead:way*(stop.s-(train.at??train.s)),side:stop.side*way as 1|-1}:undefined,
    ahead,
    headroom(){
      const at=ahead(-shape.gull[1])
      return stage.track.clearances.height(at)-.12
    },
    platform(d,lateral){
      const p=ahead(d,lateral),s=stage.city.ground.surface(p.x,p.z,p.y+.3)
      return s.kind!=='platform'||s.blocked||Math.abs(s.y-p.y)>1.3?undefined:{x:p.x,y:s.y,z:p.z}
    },
  }
}

function metroHost(world:Underground,stage:Stage):Host|undefined{
  const j=world.journey,f=j.train,car=world.car
  if(j.walking||!f||!car)return
  const {model}=car,stock=model.geometry.stock,shape=shapes[stock],{centres}=model.geometry
  const track=f.path??j.route,index=f.stop??f.next,stop=j.turning?undefined:j.route.stops[index]
  // The leading car is the last one, and the links between the cars follow.
  const bodies=centres.map((centre,i)=>({group:model.group.children[i],length:22,at:shape.half-centre})).reverse()
  const ahead=(d:number,lateral=0)=>{
    const p=track.pose(f.s+shape.half+d)
    return {...p,x:p.x-p.tz*lateral,z:p.z+p.tx*lateral}
  }
  return {
    car:model,stock,shape,metro:true,bodies,turned:false,aboard:true,driving:j.mode==='drive',view:world.view,
    speed:Math.abs(f.speed),doors:f.doors,stopped:Math.abs(f.speed)<.03,
    mark:stop?{index,ahead:stop.s-f.s,side:m300Side(stop.side) as 1|-1}:undefined,ahead,
    headroom(){
      // Tunnels and station roofs leave no room to stand up.
      const {x,y,z}=ahead(-shape.gull[1]),at=stage.camera.position.clone().set(x,y,z)
      return stage.city.buried(at)||j.route.stops.some(s=>Math.abs(s.s-f.s)<95)?4.5:6
    },
    platform(d,lateral){
      const p=ahead(d,lateral),y=j.route.stations[index]?.platform[0][1]
      return y!==undefined&&j.nativePlatformFoot(j.direction,index,[p.x,y,p.z])?{x:p.x,y,z:p.z}:undefined
    },
  }
}
export const findHost=(app:App)=>app.metro?metroHost(app.metro,app.stage):surfaceHost(app)

/** Whether another vehicle is in the way at a point ahead of the nose. */
export function blocked(app:App,host:Host,d:number,lateral:number){
  const j=app.metro?.journey
  if(j){
    const nose=(j.train?.s??0)+host.shape.half
    return j.frames(j.direction).some(f=>f.s-host.shape.half<nose+d+1&&f.s+host.shape.half>nose+d-1&&f.run!==j.train?.run)
  }
  const {fleet,life}=app.stage,p=host.ahead(d,lateral)
  return fleet.visible.some(v=>v.train!==host.car&&v.train.sections.some(({group,length})=>{
    const dx=p.x-group.position.x,dz=p.z-group.position.z,c=Math.cos(group.rotation.y),s=Math.sin(group.rotation.y)
    return Math.abs(dx*c-dz*s)<1.7&&Math.abs(dx*s+dz*c)<length/2+.6
  }))||life.cars.some(car=>Math.hypot(car.x-p.x,car.z-p.z)<2.6)
}
