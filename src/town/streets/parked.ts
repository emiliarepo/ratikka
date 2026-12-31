import * as T from 'three'
import {footprint,type Batch} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {modelled} from '../../render/models.js'

import {coachGlass,coachwork,coachworks,parkedLook,sculptOf,shapeOf,sizesOf} from '../../vehicles/cars/coachwork.js'
import {lightCar} from '../../vehicles/cars/hull.js'
import {register} from '../../vehicles/cars/plates.js'
import {blanket,blanketSnow} from '../../vehicles/cars/blanket.js'
import {paintwork,roofSnow,windscreen} from '../../vehicles/cars/paintwork.js'
import {cleared} from '../../render/winter-day.js'
import {enamel,pane,snowCap} from '../../vehicles/cars/enamel.js'
import {FINEST,LINGER,sculpted,sculptsComing} from '../../vehicles/cars/sculpted.js'
import {localSurface,type Tile} from '../ground/spatial.js'

// Cars that stand at the kerb all day. The yaw of the city data points along the street.
const kit:{round:T.BufferGeometry[];light:T.BufferGeometry[];panes:T.BufferGeometry[];snow:T.BufferGeometry[]}={round:[],light:[],panes:[],snow:[]}
let windows:ReturnType<typeof windscreen>|undefined,snow:ReturnType<typeof blanketSnow>|undefined
const hash=(id:string|number)=>{
  let h=0
  for(const c of String(id))h=(Math.imul(h,31)+c.charCodeAt(0))>>>0
  h=Math.imul(h^h>>>15,0x45d9f3b)>>>0
  h=Math.imul(h^h>>>16,0x45d9f3b)>>>0
  return (h^h>>>16)>>>0
}

/** A car has its round body up to this many metres away, and keeps it a little longer, so that none changes to and fro.
 * On a phone it is as near as for those that drive. */
const closeTo=()=>initialLevel.compact?35:initialLevel.deep?110:60,KEEP=1.1
/** Metres the viewer moves before the cars are sorted again. */
const STEP=4

/** Cars that a mesh has room for. Three writes this number into the shader, so all have the same. */
const PLACES=16

/** What a car is drawn as: a light shape, the pressed body, or one of the two sculpted ones. */
const LIGHT=0,ROUND=1,STREET=2,FINE=3
interface Car {at:T.Matrix4;color:T.Color;x:number;z:number;now:number}
interface Sculpture {bodies:readonly [street:T.InstancedMesh,fine:T.InstancedMesh];panes:readonly [T.InstancedMesh,T.InstancedMesh];snow:T.InstancedMesh}

/** The parked cars of a tile, with one mesh for each body, or nothing where nobody parks. */
export function parkedCars(tile:Tile,shade?:Batch){
  // By sculpted body, of which two share the sizes of one shape.
  const rows=new Map<number,Car[]>()
  for(const [type,cx,y,cz,yaw,,id] of tile.props){
    if(type!=='parked_car'||tile.emptyBays?.has(id))continue
    const h=hash(id),look=parkedLook(cx,cz,h),shape=sculptOf(look.shape,h),{w,l,axles}=coachworks[shapeOf(shape)]
    // Fit the turned body inside the surveyed 4.86 × 1.90 m bay.
    // Only the distance along its centreline varies, never the offset towards the tracks.
    const halfWidth=w+.045 // arch flare and handles
    const spare=2.43-l-.035 // number plates
    const turn=((h>>>16)/65535*2-1)*Math.min(.035,(.95-halfWidth)/2.43,spare/halfWidth)
    const slide=(((h>>>8)&255)/255*2-1)*Math.min(.36,spare-halfWidth*Math.abs(turn))
    const x=cx+Math.cos(yaw)*slide,z=cz+Math.sin(yaw)*slide
    const tx=Math.cos(yaw+turn),tz=Math.sin(yaw+turn)
    // Fit the body to both wheel tracks. A wall beside the bay is no slope.
    const half=w-.11,[front,rear]=axles
    const contact=(side:number,axle:number)=>localSurface(tile,x-tx*axle-tz*side,z-tz*axle+tx*side).y
    const a=contact(-half,front),b=contact(half,front),c=contact(-half,rear),d=contact(half,rear)
    const level=Math.max(Math.abs(a-y),Math.abs(b-y),Math.abs(c-y),Math.abs(d-y))>.45
    // Old springs and full boots: no two stand quite level.
    const grade=(level?0:(a+b-c-d)/(2*(rear-front)))+(((h>>>5)&31)/31-.5)*.005
    const roll=(level?0:Math.atan2(b+d-a-c,4*half))+(((h>>>11)&31)/31-.5)*.009
    const at=new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.atan(grade),Math.atan2(-tx,-tz),roll,'YXZ'))
      .setPosition(x,level?y:(a+b)/2+grade*front,z)
    // On Ultra optics/bodies.ts knows what a car hides from the road.
    if(shade&&initialLevel.passes!==3){
      footprint(shade,at,w+.59,l+.66,.74)
      const wheel=new T.Matrix4()
      for(const axle of axles)for(const side of [-1,1]){
        wheel.makeTranslation(side*half,0,axle).premultiply(at)
        footprint(shade,wheel,.35,.47,.77)
      }
    }
    const row=rows.get(shape),car={at,color:register(new T.Color(look.paint),h,modelled()?sizesOf(shape).axles:axles),x,z,now:LIGHT}
    if(row)row.push(car)
    else rows.set(shape,[car])
  }
  if(!rows.size)return null
  const group=new T.Group(),paint=paintwork(true),ink=new T.Color()
  group.name='parked cars'
  const kinds=[...rows].flatMap(([own,all])=>Array.from({length:Math.ceil(all.length/PLACES)},(_,i)=>{
    const cars=all.slice(i*PLACES,(i+1)*PLACES),shape=shapeOf(own)
    const crowd=(geometry:T.BufferGeometry,name:string,material:T.Material=paint)=>{
      const mesh=new T.InstancedMesh(geometry,material,PLACES)
      mesh.name=name
      mesh.count=cars.length
      cars.forEach(({at,color},i)=>{mesh.setMatrixAt(i,at);mesh.setColorAt(i,color)})
      // It holds every car, whichever of them the mesh draws.
      mesh.computeBoundingSphere()
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
      return mesh
    }
    const round=crowd(kit.round[shape]??=coachwork(coachworks[shape]),'parked cars')
    // The glass follows the same instances and the same distance cut as its body.
    const panes=new T.InstancedMesh(kit.panes[shape]??=coachGlass(coachworks[shape]),windows??=windscreen(initialLevel.compact?.3:.1),PLACES)
    panes.name='parked windows'
    panes.instanceMatrix=round.instanceMatrix
    panes.boundingSphere=round.boundingSphere
    for(let i=0;i<cars.length;i++)panes.setColorAt(i,ink.set(0x20303a))
    round.add(panes)
    let best:Sculpture|undefined
    /** The sculpted bodies, once their file is here. */
    function sculpture(){
      const made=best?undefined:sculpted(own)
      if(!made)return best
      const thin=(geometry:T.BufferGeometry,name:string,material:T.Material)=>{
        const mesh=crowd(geometry,name,material)
        mesh.castShadow=false
        return mesh
      }
      best={bodies:[crowd(made.parked[1],'parked '+own+' street',enamel('parked')),crowd(made.parked[0],'parked '+own+' near',enamel('parked'))],
        panes:[thin(made.glass[1],'parked '+own+' street glass',pane(true)),thin(made.glass[0],'parked '+own+' near glass',pane(true))],snow:thin(made.snow,'parked '+own+' snow',snowCap())}
      for(const mesh of [...best.bodies,...best.panes,best.snow])mesh.visible=false
      return best
    }
    return {shape,cars,round,panes,snow:undefined as T.InstancedMesh|undefined,sculpture,get best(){return best},
      light:crowd(kit.light[shape]??=lightCar(coachworks[shape],true,undefined,false),'parked cars far')}
  }))
  const fill=(mesh:T.InstancedMesh,cars:readonly Car[])=>{
    cars.forEach(({at,color},i)=>{mesh.setMatrixAt(i,at);mesh.setColorAt(i,color)})
    mesh.count=cars.length
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  /** The snow of winter follows the bodies nearby. Far ones are only white on top. */
  function snowed(){
    const lies=cleared&&roofSnow.value>0
    for(const kind of kinds){
      const {round,shape}=kind
      if(lies&&!kind.snow){
        const mesh=kind.snow=new T.InstancedMesh(kit.snow[shape]??=blanket(coachworks[shape]),snow??=blanketSnow(),PLACES)
        mesh.name='snow on parked cars'
        mesh.instanceMatrix=round.instanceMatrix
        mesh.instanceColor=round.instanceColor
        mesh.boundingSphere=round.boundingSphere
        mesh.receiveShadow=true
        round.add(mesh)
      }
      if(kind.snow){
        kind.snow.visible=lies
        kind.snow.count=round.count
      }
    }
  }
  let from:{x:number;z:number}|undefined,waiting=false
  /** Give the cars near a viewer their round bodies. They stay as they are until `able` says that the others can be drawn. */
  function approach(x:number,z:number,able:(parts:readonly T.Mesh[])=>boolean=()=>true){
    const close=closeTo()
    for(const {best} of kinds)if(best)best.snow.visible=roofSnow.value>.5&&best.snow.count>0
    snowed()
    if(from&&!waiting&&Math.hypot(x-from.x,z-from.z)<STEP)return
    const first=!from
    from={x,z}
    waiting=false
    for(const {cars,round,panes,light,snow,sculpture} of kinds){
      const far=cars.map(car=>Math.hypot(car.x-x,car.z-z)),best=far.some(d=>d<close)?sculpture():undefined
      waiting||=!best&&sculptsComing()
      const next=cars.map((car,i)=>{
        if(far[i]>=close*(car.now?KEEP:1))return LIGHT
        return best?far[i]<FINEST*(car.now===FINE?LINGER:1)?FINE:STREET:ROUND
      })
      if(!first&&cars.every((car,i)=>car.now===next[i]))continue
      const parts=(kind:number):T.InstancedMesh[]=>kind===LIGHT?[light]:kind===ROUND?snow?.visible?[round,panes,snow]:[round,panes]:best?[best.bodies[kind-STREET],best.panes[kind-STREET],best.snow]:[]
      // Until a body can be drawn, its cars stay as they are.
      const wanted=[...new Set(next.filter((kind,i)=>kind!==cars[i].now))]
      if(!wanted.every(kind=>able(parts(kind)))){waiting=true;continue}
      cars.forEach((car,i)=>{car.now=next[i]})
      fill(round,cars.filter(c=>c.now===ROUND))
      panes.count=round.count
      if(snow)snow.count=round.count
      fill(light,cars.filter(c=>c.now===LIGHT))
      if(!best)continue
      for(const [k,kind] of [STREET,FINE].entries())for(const mesh of [best.bodies[k],best.panes[k]])fill(mesh,cars.filter(c=>c.now===kind))
      fill(best.snow,cars.filter(c=>c.now>=STREET))
      best.snow.visible&&=roofSnow.value>.5
    }
  }
  approach(Infinity,Infinity)
  from=undefined
  return Object.assign(group,{approach,standing:[...rows].flatMap(([shape,cars])=>cars.map(({at})=>({at,half:[sizesOf(shape).w,sizesOf(shape).l] as const}))),dispose(){for(const {round,panes,light,snow,best} of kinds)for(const mesh of [round,panes,light,...snow?[snow]:[],...best?[...best.bodies,...best.panes,best.snow]:[]])mesh.dispose()}})
}
