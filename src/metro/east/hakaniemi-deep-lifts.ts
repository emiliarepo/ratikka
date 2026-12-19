import {Group,Plane,Vector3} from 'three'
import {joinStationContact} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import {createLiftCar} from '../access/lift-car.js'
import {hakaniemiNorthHallLevel,hakaniemiNorthPlatform} from './hakaniemi-north-fit.js'

type XY=readonly [number,number]
export const hakaniemiDeepLevels=[hakaniemiNorthHallLevel,hakaniemiNorthPlatform] as const
const y=hakaniemiNorthPlatform, half=.81,depth=.98,clear=.541
// OSM 192045177: north at K1, south on platform level. They are two different
// through-cars, not stops on the short B street lift or on the −2 stair bank.
export const hakaniemiDeepCars=[
  {id:'n14384364966',x:222.5427,z:-1279.0367,top:'w1580250904',bottom:'w1580250903'},
  {id:'n3044136850',x:224.3685,z:-1279.1022,top:'w1212157939',bottom:'w300327913'},
] as const
export const hakaniemiDeepSlots=hakaniemiDeepCars.map(({x,z}):readonly XY[]=>[
  [x-half-.025,z-depth-.024],[x+half+.025,z-depth-.024],
  [x+half+.025,z+depth+.024],[x-half-.025,z+depth+.024],
])
const [west,east]=hakaniemiDeepCars
const jamb=.80
export const hakaniemiDeepCut=[west.x-jamb,east.x+jamb,east.z+.76,west.z+1.23,y+.004,y+2.35] as const
export function hakaniemiDeepOpening(){
  const [x,u,z,v,y,h]=hakaniemiDeepCut
  return [new Plane(new Vector3(-1,0,0),x),new Plane(new Vector3(1,0,0),-u),
    new Plane(new Vector3(0,0,-1),z),new Plane(new Vector3(0,0,1),-v),
    new Plane(new Vector3(0,-1,0),y),new Plane(new Vector3(0,1,0),-h)]
}
export function hakaniemiDeepFloor(x:number,z:number){
  const wall=west.z+depth+(x-west.x)*(east.z-west.z)/(east.x-west.x)
  const centre=224.797+.04169*(z+1269.416)
  const join=-1268.52-.03669*(x-224.797)
  const door=hakaniemiDeepCars.some(car=>Math.abs(x-car.x)<clear)
  const margin=door?0:Math.abs(x-centre)>3.54?.491:.312
  return Math.abs(x-centre)<4.53&&z>=wall+margin&&z<join
}
export function createHakaniemiDeepBank(){
  const group=new Group(),landing=new Group(),batch=new Batch(p=>p)
  group.name='Hakaniemi • north platform lifts'
  group.add(landing)
  batch.box((west.x+east.x)/2,y,(west.z+east.z)/2+depth,.166,2.38,.085,0x899192)
  for(const {x,z} of hakaniemiDeepCars){
    for(let i=0;i<4;i++)batch.box(x,y+.002,z+1.62+.044*i,1.29,.004,.021,0x635e5b)
  }
  const disposeLanding=batch.finish(landing),probe=eastMeshProbe(landing)
  const cars=hakaniemiDeepCars.map((c,i)=>createLiftCar({cx:c.x,cz:c.z,width:half,depth,door:clear,levels:hakaniemiDeepLevels,
    upperSide:-1,travel:16.65,name:'Hakaniemi north lower bank '+c.id,cab:'Metro platform lift '+String(i+1),
    hint:'Hakaniemi north · platform lift '+String(i+1),destinations:['To north ticket hall','To Metro platform'],atBottom:i===1}))
  for(const car of cars)group.add(car.group)
  const lower=(at:Point)=>Math.abs(at[1]-y)<.16&&hakaniemiDeepFloor(at[0],at[2])
  const landingContact:StationContact={
    floor(from,x,z){return lower([x,from[1],z])?y:undefined},
    obstructed:(from,to)=>probe.body(from,to),
    ownsFloor:lower,
  }
  const contact=joinStationContact(joinStationContact(cars[0].contact,cars[1].contact),landingContact)
  return {group,contact,contains:(at:Point)=>lower(at)||cars.some(c=>c.contains(at)),
    update:()=>cars.forEach(c=>c.update()),liftStates:()=>cars.map(c=>c.state()),
    dispose(){for(const c of cars)c.dispose();disposeLanding();landing.removeFromParent()}}
}
