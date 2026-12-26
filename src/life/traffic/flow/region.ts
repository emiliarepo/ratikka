import {asset} from '../../../core/city-url.js'
import type {FarIndex} from '../../../town/ground/far-ground.js'
import type {Ground} from '../../../town/ground/spatial.js'
import {Flow,type Body,type Door,type FlowCar,type Offer,type Reach} from './index.js'
import {flatWays} from './map.js'
import type {Net} from './net.js'
import {complete,type Work} from '../../../core/works.js'
import {drivenLanesSteps,loadRoads,surveyed,type RoadRequest} from './roads.js'
import {halves} from '../hitch.js'
import {createSite,reserveMotorway} from './site.js'

/** The tram streets, as far as cars cross over to them and back. */
export interface Streets extends Door {
  enter(key:number,car:Offer):boolean
  leaving():Omit<Offer,'i'>[]
  release(id:number):void
}
/** Hands cars over between the two layers, before either moves on. Each call that
    adds a car on one side is followed at once by the one that takes it off the other. */
export function exchange(flow:Flow,streets:Streets,offers:Offer[]=[]){
  if(flow.door!==streets){
    flow.door=streets
    flow.begin()
    return
  }
  for(const car of streets.leaving())if(flow.accept(car.key,car.id,car.type,car.s,car.v))streets.release(car.id)
  for(const car of flow.offers(offers))if(streets.enter(car.key,car))flow.take(car)
}
interface Planar {x:number;z:number}
interface Mover extends Planar {id?:number;kind?:string;type?:string;bend?:number;y:number;yaw:number;speed:number;aboard?:boolean}
interface Rail extends Planar {y:number;tx:number;tz:number;speed:number}
interface Frame {
  clock:number;night:number;detail:number;mobile:boolean
  eye:{x:number;y:number;z:number};forward:Planar
  actors:readonly Mover[];trams:readonly Rail[];people:readonly Mover[];walker?:{x:number;y:number;z:number}|null
}
interface City {
  ground:Ground;far:Parameters<typeof createSite>[1];bounds:readonly [number,number,number,number]
  routes:Readonly<Record<string,{points:readonly (readonly number[])[]}>>
  /** Where each tram line runs high above the ground, in fours of its points. */
  raised:FarIndex['raised']
}
type Loose=Body & {id:number}

/** What the road worker needs of one city. Phones and Light keep to the main roads. */
export const roadRequest=(...city:Parameters<typeof roadRequestSteps>):RoadRequest=>complete(roadRequestSteps(...city))
export function* roadRequestSteps(traffic:unknown,{bounds,routes,raised}:Pick<City,'bounds'|'routes'|'raised'>,streets:boolean):Work<RoadRequest>{
  const rails:number[]=[]
  // Trams on a viaduct leave the road below them free.
  for(const [key,{points}] of Object.entries(routes))if(/^\d/.test(key))for(let i=0;i<points.length;i+=4)
    if(!raised[key]?.some(([first,end])=>i/4>=first&&i/4<end))rails.push(points[i][0],points[i][2])
  yield
  const ways=flatWays(traffic,streets)
  yield
  const known=surveyed(ways?null:traffic)
  yield
  const lanes=yield* drivenLanesSteps(traffic,rails)
  return {url:asset('kartta.rc').href,ways,known,rails:new Float32Array(rails),lanes,bounds,streets}
}
export const regionRoads=(...city:Parameters<typeof roadRequest>)=>loadRoads(roadRequest(...city))
export {loadRoads}

const lengths:Readonly<Record<string,number>>={car:2.25,van:2.66,lorry:4.7,bus:6,cycle:.9}
/** Joins the flow layer to the street: what it sees, and how it is drawn. */
export class RegionTraffic {
  readonly flow:Flow
  boxes:Loose[]=[]                 // vehicles the interacting layer must stay behind
  near:FlowCar[]=[]                // vehicles close enough for the detailed bodies
  private seen:readonly FlowCar[]=[]
  rest:FlowCar[]=[]                // all others in view
  private bodies:Body[]=[]
  private pool:Body[]=[]
  private boxPool:Loose[]=[]
  private level=-1
  private offers:Offer[]=[]

  /** `seen` says that the player already looks at these roads, so that all cars have to drive in. */
  constructor(net:Net,city:Pick<City,'ground'|'far'>,seen=false){
    reserveMotorway(net,city.ground)
    this.flow=new Flow(net,createSite(city.ground,city.far))
    this.flow.seen=seen
  }
  private scale(detail:number,mobile:boolean){
    const level=detail+(mobile?4:0)
    if(level===this.level)return
    this.level=level
    const reach:Reach=[{fast:480,street:215},{fast:720,street:290},{fast:900,street:330}][detail],k=mobile?.75:1
    this.flow.reach={fast:reach.fast*k,street:reach.street*k}
    this.flow.strength=[.7,1,1.25][detail]*(mobile?.8:1)
    this.flow.begin()
  }
  holds(id:number){return this.flow.holds(id)}
  /** Opens the side roads into these streets, once for each new set of streets. */
  join(streets:Streets){if(this.flow.door!==streets)this.exchange(streets)}
  exchange(streets:Streets){exchange(this.flow,streets,this.offers)}
  private body(x:number,y:number,z:number,tx:number,tz:number,h:number,w:number,speed:number,id?:number){
    const n=this.bodies.length,b=this.pool[n]??={x,y,z,tx,tz,h,w,speed}
    b.id=id
    b.x=x;b.y=y;b.z=z;b.tx=tx;b.tz=tz;b.h=h;b.w=w;b.speed=speed
    this.bodies.push(b)
  }
  /** The player rides underground and comes up here soon. */
  approach(clock:number,{x,z}:Planar){this.flow.approach(clock,x,z,3)}
  advance({clock,detail,mobile,eye,forward,actors,trams,people,walker}:Frame){
    this.scale(detail,mobile)
    this.bodies.length=0
    for(const a of actors){
      if(a.type==='artic'){
        for(const b of halves(a))this.body(b.x,a.y,b.z,b.tx,b.tz,b.h,1.28,a.speed,a.id)
        continue
      }
      const h=lengths[a.type??'']??lengths[a.kind??'']??.4
      this.body(a.x,a.y,a.z,-Math.sin(a.yaw),-Math.cos(a.yaw),h,h>5?1.28:h>1?.95:.4,a.speed,a.id)
    }
    for(const t of trams)this.body(t.x,t.y,t.z,t.tx,t.tz,15,1.35,t.speed)
    for(const p of people)if(!p.aboard&&p.kind!=='cycle')this.body(p.x,p.y,p.z,-Math.sin(p.yaw),-Math.cos(p.yaw),.4,.4,p.speed)
    if(walker)this.body(walker.x,walker.y,walker.z,1,0,.5,.5,0)
    this.flow.advance(clock,eye.x,eye.z,this.bodies)
    this.seen=this.flow.visible(clock,eye.x,eye.z)
    this.boxes.length=this.near.length=this.rest.length=0
    for(const a of this.seen){
      if(a.d<340*340){
        const add=(x:number,z:number,tx:number,tz:number,h:number)=>{
          const n=this.boxes.length,b=this.boxPool[n]??={id:0,x:0,y:0,z:0,tx:0,tz:0,h:0,w:0,speed:0}
          b.id=a.id;b.x=x;b.y=a.y;b.z=z;b.tx=tx;b.tz=tz;b.h=h;b.w=h>4||a.type==='artic'?1.28:1;b.speed=a.speed
          this.boxes.push(b)
        }
        if(a.type==='artic')for(const b of halves(a))add(b.x,b.z,b.tx,b.tz,b.h)
        else add(a.x,a.z,-Math.sin(a.yaw),-Math.cos(a.yaw),lengths[a.type])
      }
      // Skip what lies behind the camera, as for everyone else on the street.
      if((a.x-eye.x)*forward.x+(a.z-eye.z)*forward.z<-.25*Math.sqrt(a.d)-12)continue
      if(a.d<110*110&&a.type!=='lorry'&&a.type!=='artic')this.near.push(a)
      else this.rest.push(a)
    }
  }
}
