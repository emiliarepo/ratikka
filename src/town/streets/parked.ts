import * as T from 'three'
import type {Batch} from '../../render/mesh.js'

import {bodyOf,coachwork,coachworks} from '../../vehicles/cars/coachwork.js'
import {lightCar} from '../../vehicles/cars/hull.js'
import {paintwork} from '../../vehicles/cars/paintwork.js'
import {localSurface,type Tile} from '../ground/spatial.js'

/** One patch per object, in the same frame as the post or the parked car. */
export function footprint(batch:Batch,at:T.Matrix4,w:number,l:number,centre:number){
  const first=batch.p.length/3
  for(const [r,g] of [[0,0],[0,1],[1,1],[1,0]]){
    const p=new T.Vector3((2*r-1)*w,.028,(2*g-1)*l).applyMatrix4(at)
    batch.vertex([p.x,p.y,p.z],{r,g,b:centre})
  }
  batch.i.push(first,first+1,first+2,first,first+2,first+3)
}

// Cars that stand at the kerb all day. The yaw of the city data points along the street.
const paints=[0x283544,0xe3e4df,0x454954,0xb02a23,0x0f3a68,0x9ca3a8,0x23252c,0xf0f0ec,0x35564c,0x686f76,0xb7babe,0x7a1f2b,0x1f6a8c,0xc98f2e,0x303437,0x51606e]

const kit:{round:(T.BufferGeometry|undefined)[];light:(T.BufferGeometry|undefined)[]}={round:[],light:[]}
const hash=(id:string|number)=>{
  let h=0
  for(const c of String(id))h=(Math.imul(h,31)+c.charCodeAt(0))>>>0
  h=Math.imul(h^h>>>15,0x45d9f3b)>>>0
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
  for(const [type,x,y,z,yaw,,id] of tile.props){
    if(type!=='parked_car')continue
    const h=hash(id),shape=bodyOf(h),tx=Math.cos(yaw),tz=Math.sin(yaw)
    const ends=[1,-1].map(d=>localSurface(tile,x+tx*d*AXLE,z+tz*d*AXLE).y)
    // A wall or a kerb beside the car is no slope.
    const level=ends.some(e=>Math.abs(e-y)>.45),pitch=level?0:Math.atan2(ends[0]-ends[1],2*AXLE)
    const at=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,Math.atan2(-tx,-tz),0,'YXZ'))
      .setPosition(x,level?y:(ends[0]+ends[1])/2,z)
    if(shade)footprint(shade,at,coachworks[shape].w+.55,coachworks[shape].l+.47,.85)
    const row=rows.get(shape),car={at,color:paints[(h>>>8)%paints.length],x,z,near:false}
    if(row)row.push(car)
    else rows.set(shape,[car])
  }
  if(!rows.size)return null
  const group=new T.Group(),paint=paintwork(),ink=new T.Color()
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
    return {cars,round:crowd(kit.round[shape]??=coachwork(coachworks[shape]),'parked cars'),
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
    for(const {cars,round,light} of kinds){
      let changed=first
      for(const car of cars){
        const near=Math.hypot(car.x-x,car.z-z)<(car.near?KEEP:CLOSE)
        if(near!==car.near){car.near=near;changed=true}
      }
      if(!changed)continue
      fill(round,cars.filter(c=>c.near))
      fill(light,cars.filter(c=>!c.near))
    }
  }
  approach(Infinity,Infinity)
  from=undefined
  return Object.assign(group,{approach,dispose(){for(const {round,light} of kinds){round.dispose();light.dispose()}}})
}
