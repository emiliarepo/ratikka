import * as T from 'three'
import {coachwork,coachworks} from '../../life/traffic/flow/coachwork.js'
import {paintwork} from '../../life/traffic/flow/paintwork.js'
import {localSurface,type Tile} from '../ground/spatial.js'

// Cars that stand at the kerb all day. The yaw of the city data points along the street.
const paints=[0x283544,0xe3e4df,0x454954,0xb02a23,0x0f3a68,0x9ca3a8,0x23252c,0xf0f0ec,0x35564c,0x686f76,0xb7babe,0x7a1f2b,0x1f6a8c,0xc98f2e,0x303437,0x51606e]
// Hatchbacks and estates are common, and a sports car is not.
const common=[0,3,1,2,0,3,1,2,3,4,0,1]

const kit:{shapes:(T.BufferGeometry|undefined)[];paint?:T.Material}={shapes:[]}
const hash=(id:string|number)=>{
  let h=0
  for(const c of String(id))h=(Math.imul(h,31)+c.charCodeAt(0))>>>0
  h=Math.imul(h^h>>>15,0x45d9f3b)>>>0
  return (h^h>>>16)>>>0
}

/** Metres from the middle of a car to where the slope under it is read. */
const AXLE=1.4

/** The parked cars of a tile, with one mesh for each body, or nothing where nobody parks. */
export function parkedCars(tile:Tile){
  const rows=new Map<number,{at:T.Matrix4;color:number}[]>()
  for(const [type,x,y,z,yaw,,id] of tile.props){
    if(type!=='parked_car')continue
    const h=hash(id),shape=common[h%common.length],tx=Math.cos(yaw),tz=Math.sin(yaw)
    const ends=[1,-1].map(d=>localSurface(tile,x+tx*d*AXLE,z+tz*d*AXLE).y)
    // A wall or a kerb beside the car is no slope.
    const level=ends.some(e=>Math.abs(e-y)>.45),pitch=level?0:Math.atan2(ends[0]-ends[1],2*AXLE)
    const at=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,Math.atan2(-tx,-tz),0,'YXZ'))
      .setPosition(x,level?y:(ends[0]+ends[1])/2,z)
    const row=rows.get(shape)
    if(row)row.push({at,color:paints[(h>>>8)%paints.length]})
    else rows.set(shape,[{at,color:paints[(h>>>8)%paints.length]}])
  }
  if(!rows.size)return null
  const group=new T.Group(),paint=kit.paint??=paintwork(T.FrontSide),ink=new T.Color()
  group.name='parked cars'
  const meshes=[...rows].map(([shape,cars])=>{
    const mesh=new T.InstancedMesh(kit.shapes[shape]??=coachwork(coachworks[shape]),paint,cars.length)
    mesh.name='parked cars'
    cars.forEach(({at,color},i)=>{mesh.setMatrixAt(i,at);mesh.setColorAt(i,ink.set(color))})
    mesh.computeBoundingSphere()
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  })
  group.userData.dispose=()=>{for(const mesh of meshes)mesh.dispose()}
  return group
}
