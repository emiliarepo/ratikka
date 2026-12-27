import {inventoryRevision} from '../travel/city-bikes.js'
import {createRacks} from '../life/people/racks.js'
import * as T from 'three'
import {pavementBudget} from '../render/levels.js'
import {genericParts} from '../town/landmarks/replacements.js'
import {paint} from '../render/mesh.js'
import {frontage,pavementSites,footprintOf,type Piece,type Site} from '../town/buildings/shopfronts/pavement.js'
import {wares} from '../town/buildings/shopfronts/wares.js'
import type {Solid,Solids} from '../town/ground/solids.js'
import type {Tile} from '../town/ground/spatial.js'
import type {CityView} from './city.js'

/** One pool around the eye, shared by every tile and both sides of the street. */
export function pavement(city:CityView,stops:Parameters<typeof pavementSites>[2],solids?:Solids){
  const group=new T.Group(),material=paint(),batches=new Map<Piece,ReturnType<typeof wares>>()
  const racks=createRacks(group,material,city.ground)
  const wear=paint({transparent:true,opacity:.18,depthWrite:false})
  group.name='Jalkakäytävä'
  city.layers.objects.add(group)
  const cache=new WeakMap<Tile,Site[]>(),matrix=new T.Matrix4(),scale=new T.Vector3()
  const jobs=new WeakMap<Tile,ReturnType<typeof pavementSites>>()
  const last=new T.Vector3(),clip=new T.Frustum(),bounds=new T.Sphere()
  let stock=-1,pending=false,field=0,driving=false,compact=city.mobile
  let x=Infinity,z=Infinity,change=-1,winter=false
  return (camera:T.Camera,forward:T.Vector3,snow:boolean,cab:boolean)=>{
    const eye=camera.position,width=camera.projectionMatrix.elements[0]
    if(stock===inventoryRevision&&!pending&&driving===cab&&compact===city.mobile&&field===width&&last.dot(forward)>.999&&(eye.x-x)**2+(eye.z-z)**2<1&&change===city.changed&&winter===snow)return
    stock=inventoryRevision
    x=eye.x;z=eye.z;change=city.changed;winter=snow
    field=width;driving=cab;compact=city.mobile
    last.copy(forward)
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    pending=false
    // A tile can have hundreds of addresses. Prepare distant walls over
    // several frames. Finish the immediate walking area after a jump.
    const until=performance.now()+1
    const {count:limit,reach,cab:small}=compact?pavementBudget.compact:pavementBudget.full
    const focal=camera.projectionMatrix.elements[5]*.5
    const distance=(s:Site)=>(s.x-x)**2+(s.z-z)**2
    const visible:Site[]=[],bodies:Solid[]=[]
    for(const {tile,props,level,hidden} of city.active.values()){
      if(!props||level>1)continue
      const gap=Math.max(Math.abs(x-tile.x-96),Math.abs(z-tile.z-96))-96
      if(gap>reach)continue
      let items=cache.get(tile)
      if(!items){
        let job=jobs.get(tile)
        if(!job){
          // Use the same walls as the shop windows. Landmark shells
          // suppress the original display and its pavement goods together.
          const parts=genericParts(tile,city.replacements)
          job=pavementSites(tile,frontage(parts,city.buildings.fronts,hidden),stops,city.banks.clearOfTracks,city.buildings.entrances.get(tile))
          jobs.set(tile,job)
        }
        while(gap<18||performance.now()<until){
          const step=job.next()
          if(step.done){items=step.value;break}
        }
        if(!items){pending=true;continue}
        jobs.delete(tile)
        cache.set(tile,items)
      }
      for(const s of items)if(distance(s)<reach*reach&&!(snow&&s.kind==='table'))visible.push(s)
    }
    visible.sort((a,b)=>distance(a)-distance(b))
    const far=visible.length>limit?Math.sqrt(distance(visible[limit])):reach
    for(const mesh of batches.values())mesh.count=0
    for(const site of visible.slice(0,limit)){
      const {kind,tx,tz,x,y,z}=site
      const size=kind==='pot'?.72+site.seed%5*.07:1
      const d=Math.sqrt(distance(site))
      const low=kind==='scuff'||kind==='joint'||kind==='grate'||kind==='cover'
      // The pavement is nearly edge-on in the cab. The desk and sill
      // hide most of the closest ground, where a flat mark could read.
      const height=low?.2:kind==='rail'?1.44:kind==='grit'||kind==='crate'?.7:1
      const end=Math.min(far,low?26:reach,cab?height*focal/small:Infinity)
      const fade=size*(1-T.MathUtils.smoothstep(d,end*.78,end))
      if(fade<.01)continue
      // Looking away must not remove a solid. Allow for the next metre
      // of travel and the turn between two updates of the instance buffers.
      const body=footprintOf(site,fade)
      if(body)bodies.push(body)
      bounds.center.set(x,y+.5,z)
      bounds.radius=3+d*.055
      if(!clip.intersectsSphere(bounds))continue
      let mesh=batches.get(kind)
      if(!mesh){
        mesh=wares(kind,pavementBudget.full.count,kind==='scuff'||kind==='joint'?wear:material)
        batches.set(kind,mesh)
        group.add(mesh)
      }
      matrix.makeRotationY(-Math.atan2(tz,tx)).scale(scale.setScalar(fade)).setPosition(x,y,z)
      mesh.setMatrixAt(mesh.count++,matrix)
    }
    for(const mesh of batches.values()){
      mesh.visible=mesh.count>0
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()}
    }
    racks(eye,reach,bodies,compact)
    solids?.furnish(bodies)
  }
}
