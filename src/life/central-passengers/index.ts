import type {Position} from '../../vehicles/saloon/index.js'

interface Frame {clock?:number;time?:number;season?:string;hour?:number;walker?:Planar|null;trains?:readonly Running[];own?:Running|null}
interface Chunk {
  batch:ReturnType<typeof batches>
  block:Instance
  tick:number|null
  x:number
  z:number
  season?:string
}

import {Group,Matrix4,Vector3,MeshBasicMaterial,PlaneGeometry,InstancedMesh,DataTexture} from 'three'
import {batches,shape,transform,seed,type Instance} from '../people/kit.js'
import {pedestrians} from '../people/people.js'
import {createFlow,demand,loiterers,sample,world,type Loiterer,type Planar,type Running,type Stand,type Station,type StationData} from './flow.js'

// Keep the same clothes, proportions and animated joints beyond 24 metres.
// A single instanced low-poly batch replaces the finely modelled body parts.
function distant(block:Instance){
  const matrix=new Matrix4()
  return pedestrians((_count,build)=>{
    const g=shape(build)
    g.computeBoundingBox()
    const bounds=g.boundingBox
    if(!bounds)throw new Error('Missing traveller part bounds')
    const size=bounds.getSize(new Vector3()),p=bounds.getCenter(new Vector3())
    g.dispose()
    if(Math.min(size.x,size.y,size.z)<.06)return ()=>{}
    const place:Instance=(base,tint,x,y,z,rx,ry,rz,sx,sy,sz)=>{
      transform(base,x,y,z,rx,ry,rz,sx,sy,sz,matrix)
      block(matrix,tint,p.x,p.y,p.z,0,0,0,size.x,size.y,size.z)
    }
    return place
  })
}

function cases(pool:ReturnType<typeof batches>){
  return pool.part(32,({box,ball})=>{
    const ink=0x343338
    box(0xffffff,0,.32,0,.34,.52,.225)
    for(const s of [-1,1]){
      box(0xcccccc,s*.06,.707,.077,.014,.27,.014)
      box(ink,s*.135,.32,-.115,.018,.49,.01)
      for(const d of [-1,1])ball(ink,s*.125,.044,d*.074,.028,.044,.044)
    }
    box(ink,0,.85,.077,.16,.031,.03)
  })
}

function contacts(group:Group,count:number){
  const pixels=new Uint8Array(32*32*4)
  for(let i=0;i<1024;i++){
    const r=((i%32-15.5)**2+((i>>5)-15.5)**2)/256
    pixels[i*4+3]=85*Math.max(0,1-r)**2
  }
  const map=new DataTexture(pixels,32,32)
  map.needsUpdate=true
  const mesh=new InstancedMesh(new PlaneGeometry(.89,1.15).rotateX(-Math.PI/2),
    new MeshBasicMaterial({map,transparent:true,depthWrite:false}),count)
  mesh.frustumCulled=false
  group.add(mesh)
  return mesh
}

// Farther than this from the platforms nobody can be made out.
const REACH=210
const outside=({x,z}:Planar)=>Math.hypot(Math.max(0,-400-x,x+190),Math.max(0,-560-z,z+140))
const still=(p:Loiterer)=>({...world(p.u,p.v),y:4.1,yaw:p.yaw+.052,id:p.id,speed:0,pose:'wait' as const,distance:0})

export function createTravellers(terminus:Station,data:StationData|null|undefined,stands:readonly Stand[]=[],share=1){
  const group=new Group()
  group.name='Matkustajat'
  const flow=createFlow(terminus,data,stands,share),others=loiterers(terminus,data,stands),pool=batches(group)
  const near=pedestrians(pool.part),luggage=cases(pool)
  const colors=[0xba5336,0x366779,0x494257,0xc0995b,0x667759]
  const shadows=contacts(group,192)
  // Stagger four distant batches across frames. Cache the detail decision
  // with each batch so a boundary crossing cannot draw a traveller twice.
  const chunks=Array.from({length:4},():Chunk=>{
    const layer=new Group(),batch=batches(layer)
    group.add(layer)
    const block=batch.part(2048,({loft})=>loft(0xffffff,[[-.5,.44,.44],[.5,.47,.47]],6))
    layer.children[0].castShadow=false
    return {batch,block,tick:null,x:NaN,z:NaN}
  })
  let current:Chunk|undefined,away=true
  const far=distant((...args)=>current?.block(...args))
  for(const mesh of group.children)mesh.castShadow=false
  function update(ctx:Frame,eye:Position){
    group.visible=!!data?.pads?.length&&outside(eye)<REACH
    if(!group.visible){away=true;return}
    pool.reset()
    shadows.count=0
    const time=ctx.clock??ctx.time??0,hour=ctx.hour??12,level=demand(hour)*share,season=ctx.season??'summer'
    flow.update({clock:time,hour,eye,walker:ctx.walker,trains:ctx.trains,own:ctx.own})
    // As the hours pass, these come and go only where nobody is near enough to notice.
    for(const p of others)if(p.shown!==p.rank<level){
      const {x,z}=world(p.u,p.v)
      if(away||Math.hypot(x-eye.x,z-eye.z)>170)p.shown=!p.shown
    }
    away=false
    for(const [i,chunk] of chunks.entries()){
      current=chunk
      const tick=Math.floor((time*60+i)/4)
      const refresh=tick!==chunk.tick||Math.abs(eye.x-chunk.x)>2||Math.abs(eye.z-chunk.z)>2||chunk.season!==ctx.season
      if(refresh){
        chunk.batch.reset()
        Object.assign(chunk,{tick,x:eye.x,z:eye.z,season:ctx.season})
      }
      function draw(p:{id:number;bag:boolean;close?:boolean},a:ReturnType<typeof sample>){
        if(refresh)p.close=(eye.x-a.x)**2+(eye.z-a.z)**2<24**2
        if(!p.close){
          if(refresh)far(a,time,season,a.distance,null)
          return
        }
        near(a,time,season,a.distance,eye)
        const base=transform(null,a.x,a.y+.018,a.z,0,a.yaw)
        if(shadows.count<shadows.instanceMatrix.count)shadows.setMatrixAt(shadows.count++,base)
        if(p.bag){
          const x=a.x-.43*Math.cos(a.yaw),z=a.z+.43*Math.sin(a.yaw)
          if(ctx.walker&&(ctx.walker.x-x)**2+(ctx.walker.z-z)**2<.65)return
          const q=terminus.surface(x,z)
          if(!q||q.blocked||q.kind!=='platform'||terminus.blocks?.(x,z))return
          luggage(transform(null,x,a.y,z,0,a.yaw),colors[seed(a.id)%colors.length])
        }
      }
      // Somebody new counts as far away until the next refresh of the batch.
      for(const p of flow.people)if(p.id%4===i&&(refresh||p.close))draw(p,sample(p))
      for(const p of others)if(p.shown&&p.id%4===i&&(refresh||p.close))draw(p,still(p))
      if(refresh)chunk.batch.flush()
    }
    shadows.instanceMatrix.needsUpdate=true
    pool.flush()
  }
  function dispose(){
    shadows.material.map?.dispose()
    shadows.material.dispose()
    shadows.geometry.dispose()
    shadows.dispose()
    for(const chunk of chunks)chunk.batch.dispose()
    pool.dispose()
  }
  return {group,update,dispose,get people(){return flow.people}}
}
