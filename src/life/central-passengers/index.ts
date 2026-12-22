import type {Position} from '../../vehicles/saloon/index.js'

interface Frame {clock?:number;time?:number;season?:string;hour?:number;walker?:Planar|null}
interface Chunk {
  batch:ReturnType<typeof batches>
  block:Instance
  tick:number|null
  x:number
  z:number
  season?:string
  level:number
  actors:Traveller[]
}

import {Group,Matrix4,Vector3,MeshBasicMaterial,PlaneGeometry,InstancedMesh,DataTexture} from 'three'
import {batches,shape,transform,seed,type Instance} from '../people/kit.js'
import {pedestrians} from '../people/people.js'
import {demand,giveWay,plan,sample,type Planar,type Station,type StationData,type Traveller} from './flow.js'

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

export function createTravellers(terminus:Station,data:StationData|null|undefined){
  const group=new Group()
  group.name='Matkustajat'
  const people=plan(terminus,data),pool=batches(group)
  const near=pedestrians(pool.part),luggage=cases(pool)
  const colors=[0xba5336,0x366779,0x494257,0xc0995b,0x667759]
  const shadows=contacts(group,people.length)
  // Stagger four distant batches across frames. Cache the detail decision
  // with each batch so a boundary crossing cannot draw a traveller twice.
  const chunks=Array.from({length:4},(_,i):Chunk=>{
    const layer=new Group(),batch=batches(layer)
    group.add(layer)
    const block=batch.part(2048,({loft})=>loft(0xffffff,[[-.5,.44,.44],[.5,.47,.47]],6))
    layer.children[0].castShadow=false
    return {batch,block,tick:null,x:NaN,z:NaN,level:NaN,actors:people.filter((_,j)=>j%4===i)}
  })
  let current:Chunk|undefined
  const far=distant((...args)=>current?.block(...args))
  for(const mesh of group.children)mesh.castShadow=false
  function update(ctx:Frame,eye:Position){
    group.visible=people.length>0&&eye.x> -470&&eye.x< -85&&eye.z> -580&&eye.z< -54
    if(!group.visible)return
    pool.reset()
    shadows.count=0
    const time=ctx.clock??ctx.time??0,level=demand(ctx.hour??12)
    for(const [i,chunk] of chunks.entries()){
      current=chunk
      const tick=Math.floor((time*60+i)/4)
      const refresh=tick!==chunk.tick||Math.abs(eye.x-chunk.x)>2||Math.abs(eye.z-chunk.z)>2||
        chunk.season!==ctx.season||Math.abs(level-chunk.level)>.01
      if(refresh){
        chunk.batch.reset()
        Object.assign(chunk,{tick,x:eye.x,z:eye.z,season:ctx.season,level})
      }
      for(const p of chunk.actors){
        if(!refresh&&!p.close)continue
        if(p.rank>level){p.close=false;continue}
        const a=sample(p,time)
        const d=(eye.x-a.x)**2+(eye.z-a.z)**2
        if(refresh)p.close=d<24**2
        if(!p.close){
          if(d<96**2)far(a,time,ctx.season??'summer',a.distance,null)
          continue
        }
        if(!giveWay(a,ctx.walker,terminus))continue
        near(a,time,ctx.season??'summer',a.distance,eye)
        const base=transform(null,a.x,a.y+.018,a.z,0,a.yaw)
        shadows.setMatrixAt(shadows.count++,base)
        if(p.bag){
          const x=a.x-.43*Math.cos(a.yaw),z=a.z+.43*Math.sin(a.yaw)
          if(ctx.walker&&(ctx.walker.x-x)**2+(ctx.walker.z-z)**2<.65)continue
          const q=terminus.surface(x,z)
          if(!q||q.blocked||q.kind!=='platform'||terminus.blocks?.(x,z))continue
          luggage(transform(null,x,a.y,z,0,a.yaw),colors[seed(a.id)%colors.length])
        }
      }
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
  return {group,update,dispose}
}
