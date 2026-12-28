import * as T from 'three'
import {footprint,type Batch} from '../../render/mesh.js'

import {bodyOf,carColours,coachGlass,coachwork,coachworks} from '../../vehicles/cars/coachwork.js'
import {lightCar} from '../../vehicles/cars/hull.js'
import {paintwork,windscreen} from '../../vehicles/cars/paintwork.js'
import {localSurface,type Tile} from '../ground/spatial.js'

// Cars that stand at the kerb all day. The yaw of the city data points along the street.
const kit:{round:T.BufferGeometry[];light:T.BufferGeometry[];panes:T.BufferGeometry[]}={round:[],light:[],panes:[]}
let windows:ReturnType<typeof windscreen>|undefined
const hash=(id:string|number)=>{
  let h=0
  for(const c of String(id))h=(Math.imul(h,31)+c.charCodeAt(0))>>>0
  h=Math.imul(h^h>>>15,0x45d9f3b)>>>0
  h=Math.imul(h^h>>>16,0x45d9f3b)>>>0
  return (h^h>>>16)>>>0
}

/** Metres from the middle of a car to where the slope under it is read. */
const AXLE=1.4
/** A car has its round body up to this many metres away, and keeps it a little longer, so that none changes to and fro. */
const CLOSE=60,KEEP=66
/** Metres the viewer moves before the cars are sorted again. */
const STEP=4

interface Car {at:T.Matrix4;color:number;x:number;z:number;near:boolean}

/** The parked cars of a tile, with one mesh for each body, or nothing where nobody parks. */
export function parkedCars(tile:Tile,shade?:Batch){
  const rows=new Map<number,Car[]>()
  for(const [type,cx,y,cz,yaw,,id] of tile.props){
    if(type!=='parked_car')continue
    const h=hash(id),shape=bodyOf(h),{w,l,axles}=coachworks[shape]
    // Fit the turned body inside the surveyed 4.86 × 1.90 m bay.
    // Only the distance along its centreline varies, never the offset towards the tracks.
    const halfWidth=w+.045 // arch flare and handles
    const spare=2.43-l-.035 // number plates
    const turn=((h>>>16)/65535*2-1)*Math.min(.035,(.95-halfWidth)/2.43,spare/halfWidth)
    const slide=(((h>>>8)&255)/255*2-1)*Math.min(.36,spare-halfWidth*Math.abs(turn))
    const x=cx+Math.cos(yaw)*slide,z=cz+Math.sin(yaw)*slide
    const tx=Math.cos(yaw+turn),tz=Math.sin(yaw+turn)
    const ends=[1,-1].map(d=>localSurface(tile,x+tx*d*AXLE,z+tz*d*AXLE).y)
    // A wall or a kerb beside the car is no slope.
    const level=ends.some(e=>Math.abs(e-y)>.45),pitch=level?0:Math.atan2(ends[0]-ends[1],2*AXLE)
    const at=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,Math.atan2(-tx,-tz),0,'YXZ'))
      .setPosition(x,level?y:(ends[0]+ends[1])/2,z)
    if(shade){
      footprint(shade,at,w+1.04,l+.94,1)
      const wheel=new T.Matrix4()
      for(const axle of axles)for(const side of [-1,1]){
        wheel.makeTranslation(side*(w-.08),0,axle).premultiply(at)
        footprint(shade,wheel,.53,.64,.85)
      }
    }
    const row=rows.get(shape),car={at,color:carColours[(h>>>4)%carColours.length],x,z,near:false}
    if(row)row.push(car)
    else rows.set(shape,[car])
  }
  if(!rows.size)return null
  const group=new T.Group(),paint=paintwork(true),ink=new T.Color()
  group.name='parked cars'
  const kinds=[...rows].map(([shape,cars])=>{
    const crowd=(geometry:T.BufferGeometry,name:string)=>{
      const mesh=new T.InstancedMesh(geometry,paint,cars.length)
      mesh.name=name
      cars.forEach(({at,color},i)=>{mesh.setMatrixAt(i,at);mesh.setColorAt(i,ink.set(color))})
      // It holds every car, whichever of them the mesh draws.
      mesh.computeBoundingSphere()
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
      return mesh
    }
    const round=crowd(kit.round[shape]??=coachwork(coachworks[shape]),'parked cars')
    // The glass follows the same instances and the same distance cut as its body.
    const panes=new T.InstancedMesh(kit.panes[shape]??=coachGlass(coachworks[shape]),windows??=windscreen(true),cars.length)
    panes.name='parked windows'
    panes.instanceMatrix=round.instanceMatrix
    panes.boundingSphere=round.boundingSphere
    for(let i=0;i<cars.length;i++)panes.setColorAt(i,ink.set(0x20303a))
    round.add(panes)
    return {cars,round,panes,
      light:crowd(kit.light[shape]??=lightCar(coachworks[shape],true),'parked cars far')}
  })
  const fill=(mesh:T.InstancedMesh,cars:readonly Car[])=>{
    cars.forEach(({at,color},i)=>{mesh.setMatrixAt(i,at);mesh.setColorAt(i,ink.set(color))})
    mesh.count=cars.length
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  let from:{x:number;z:number}|undefined
  /** Give the cars near a viewer their round bodies. */
  function approach(x:number,z:number){
    if(from&&Math.hypot(x-from.x,z-from.z)<STEP)return
    const first=!from
    from={x,z}
    for(const {cars,round,panes,light} of kinds){
      let changed=first
      for(const car of cars){
        const near=Math.hypot(car.x-x,car.z-z)<(car.near?KEEP:CLOSE)
        if(near!==car.near){car.near=near;changed=true}
      }
      if(!changed)continue
      const close=cars.filter(c=>c.near)
      fill(round,close)
      panes.count=round.count
      fill(light,cars.filter(c=>!c.near))
    }
  }
  approach(Infinity,Infinity)
  from=undefined
  return Object.assign(group,{approach,dispose(){for(const {round,panes,light} of kinds){round.dispose();panes.dispose();light.dispose()}}})
}
