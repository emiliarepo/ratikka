import {BEGIN,works,type Steps} from '../../../core/works.js'
import {AmbientLight,Color,HalfFloatType,LinearMipmapLinearFilter,Mesh,MeshBasicMaterial,Plane,
  PerspectiveCamera,Quaternion,Scene,Vector3,RenderTarget,type Object3D,type Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,abs,cameraPosition,float,fract,fwidth,length,mix,uv,positionWorld,select,smoothstep,step,texture,vec2,vec3,vec4} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import type {Display} from '../../../render/gpu/display.js'
import {matrix,number,steady} from '../../../render/gpu/nodes.js'
import {pictureNode} from '../../../render/gpu/passes.js'
import {dress,painted} from '../../../render/dress.js'
import {drawReflection,reflectFloor} from '../../../render/rainlight/reflection.js'
import {mirroring} from './gleam.js'
import {tiltNear} from '../../../render/weather.js'
import type {StationHall} from '../../room.js'
import {pavingOf,stationFrame,type Station} from './frame.js'
import {exactCompiledIsland,type createStations} from './index.js'
import {tapiolaId} from '../../metro/tapiola/layout.js'
import {updateVisibleOnly} from '../../../render/gpu/still.js'

type Paint=Node<'vec3'>

/** Where to look for the lamps above and below the mirrored point: the way from it, from -1 to 1. The first three also show the room. */
const looks=initialLevel.passes===3?[0,.3,-.3,.44,-.44,.56,-.56,.67,-.67,.78,-.78,.89,-.89,1,-1]:[0,.35,-.35,.75,-.75]
/** Polished stone: the room above it, sharper from close by and stronger along the floor. Stone is never quite flat. It draws
 * every lamp out into a long streak towards the eye, which stays narrow where the eye looks along the floor. */
function mirror(image:TextureNode){
  const clip=matrix(),gloss=number(),height=number()
  const polish=(base:Paint,map:Texture,tiles:readonly [number,number])=>Fn(()=>{
    const projected=clip.mul(vec4(positionWorld,1)),on=projected.xy.div(projected.w.max(.01)).mul(.5).add(.5)
    const edge=on.min(on.oneMinus())
    const valid=smoothstep(0,.062,edge.x.min(edge.y)).mul(step(.02,projected.w))
    const grazing=positionWorld.sub(cameraPosition).normalize().y.abs().oneMinus().pow2()
    const grain=(texture(map) as Node<'vec4'>).g
    const run=length(positionWorld.sub(cameraPosition))
    const distance=smoothstep(1,17,run)
    const finish=pavingOf.get(map)
    const tile=uv().mul(vec2(...(finish?.tiles??tiles)))
    const row=finish?.stagger?vec2(tile.x.add(tile.y.floor().mul(.5)),tile.y):tile
    const joint=abs(fract(row).sub(.5))
    const seams=smoothstep(.466,.499,joint.x.max(joint.y)).mul(smoothstep(.08,.38,fwidth(tile).length()).oneMinus())
    const wear=fract(tile.x.mul(.071).add(.27)).sub(.5).abs()
    const polish=smoothstep(.06,.32,wear).mul(.29).add(.71).mul(seams.oneMinus())
    const rough=1-(finish?.polish??.86)
    const blur=distance.mul(1.34).add(.78+rough*3).add(grain.oneMinus().mul(.8))
    const at=on.add(vec2(.001,.006).mul(grain.sub(.68))),low=positionWorld.sub(cameraPosition).normalize().y.abs().toVar()
    const seen=vec3(0).toVar(),lamps=vec3(0).toVar(),sum=looks.reduce((all,k)=>all+Math.exp(-2.4*Math.abs(k)),0)
    for(const [i,k] of looks.entries()){
      const p=at.add(vec2(0,k*Math.abs(k)*.2)),level=i<3?blur:low.mul(3).add(1.8+Math.abs(k)*(looks.length>5?1.1:2.2))
      const met=(image.sample(vec2(p.x,p.y.oneMinus())).level(level) as unknown as Node<'vec4'>).rgb.toVar()
      if(i<3)seen.addAssign(met.min(1).mul(i?.25:.5))
      lamps.addAssign(met.sub(1).max(0).mul(Math.exp(-2.4*Math.abs(k))/sum))
    }
    const bright=smoothstep(.62,1,seen.r.min(seen.g.min(seen.b))).mul(.74).add(1)
    const strength=gloss.mul(grazing.mul(.43).add(.19)).mul(valid).mul(grain.mul(.47).add(.62)).mul(polish).mul(1-rough).mul(distance.mul(.56).oneMinus())
    const off=gloss.lessThanEqual(0).or(positionWorld.y.sub(height).abs().greaterThan(.018))
    // Even a black ceiling is darker than lit stone. Leaving bare stone at
    // the joint would trace a white line across that dark reflection.
    const grout=select(off,float(0),seams.mul(initialLevel.passes===3?.26:.62))
    const streak=lamps.mul(low.oneMinus().pow(5).mul(.9).add(.05)).mul(gloss).mul(valid).mul(polish).mul(grain.mul(.5).add(.6)).mul(finish?.polish??.86).mul(.34)
    return mix(base.mul(grout.oneMinus()),seen.mul(bright),select(off,float(0),strength)).add(select(off,vec3(0),streak.div(streak.mul(.55).add(1))))
  })() as Paint
  return {clip,gloss,height,polish}
}

export function platformReflections(camera:PerspectiveCamera,stations:readonly Station[],models:ReturnType<typeof createStations>,halls:readonly (Pick<StationHall,'group'|'mirror'>&{/** Its group fills when the player comes near. */deferred?:boolean})[]=[]){
  const target=new RenderTarget(1,1,{type:HalfFloatType,generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
  const {clip,gloss,height,polish}=mirror(pictureNode(target.texture))
  const eye=new PerspectiveCamera(),pass=new Scene(),ambient=new AmbientLight(0xfff7f1,3.3)
  pass.matrixAutoUpdate=false
  updateVisibleOnly(pass)
  pass.background=new Color(0x413b39)
  // Shaders depend on the lights of their scene, so its light stays there between two pictures.
  pass.children=[ambient]
  const cut=new Plane()
  const unbind:(()=>void)[]=[]
  const platforms=stations.flatMap(station=>{
    const room=station.id===tapiolaId?models.tapiola?.group:exactCompiledIsland(models,station)
      ??models.group.children.find(o=>o.userData.stationId===station.id)
    if(!room)return []
    const {centre,length,half}=stationFrame(station)
    const [x,y,z]=centre
    return [{room,x,y,z,radius:length/2+half(0)+4,tiles:[8,8] as const,deferred:models.deferred.has(station.id)}]
  })
  const concourses=halls.flatMap(({group,mirror,deferred=false})=>{
    if(!group||!mirror)return []
    const [x,y,z]=mirror.centre
    return [{room:group,x,y,z,radius:mirror.radius,tiles:mirror.tiles,deferred}]
  })
  const floors=[...platforms,...concourses].map(({room,x,y,z,radius,tiles,deferred})=>{
    const stone=new Set<Object3D>()
    const floor={room,stone,x,y,z,radius}
    // Deferred rooms attach their finished group before shader preparation.
    // The host survives an eviction. Its meshes and their bindings do not.
    const attach=()=>room.traverse(o=>{
      if(!(o instanceof Mesh&&o.material instanceof MeshBasicMaterial&&o.material.userData.platformFloor&&o.material.map)||stone.has(o))return
      stone.add(o)
      const {material:m}=o
      if(m.map)steady(dress(m,{colorNode:polish(m.colorNode as Paint|undefined??painted,m.map,tiles)}))
    })
    attach()
    if(deferred){
      const detach=()=>{
        stone.clear()
        ready.delete(floor)
        shown.delete(floor)
        if(last===floor)last=undefined
        if(job&&preparing===floor){works.cancel(job);job=undefined;preparing=undefined}
      }
      room.addEventListener('childadded',attach)
      room.addEventListener('childremoved',detach)
      unbind.push(()=>{
        room.removeEventListener('childadded',attach)
        room.removeEventListener('childremoved',detach)
      })
    }
    return floor
  })
  const position=new Vector3(),rotation=new Quaternion()
  let last:typeof floors[number]|undefined,preparing:typeof last,age=0
  // The room without its lights needs shaders of its own. Build them on the way there. A floor that has shone once keeps
  // shining: one that a player saw below the loading cover used to turn matt again until the last of them was there.
  const ready=new Set<typeof floors[number]>(),shown=new Set<typeof floors[number]>()
  let job:ReturnType<typeof works.add>|undefined
  function* build(display:Display,floor:typeof floors[number],actors:()=>Object3D[]):Steps{
    const shapes:Object3D[]=[]
    for(const root of [floor.room,...actors()])root.traverse(o=>{if(o instanceof Mesh&&!floor.stone.has(o))shapes.push(o)})
    display.adopt(eye)
    for(let i=0;i<shapes.length;i+=8){
      const order=display.ahead(pass,eye,shapes.slice(i,i+8),target)
      while(!order.done)yield 'wait'
    }
    ready.add(floor)
    job=undefined
  }
  /** `now` when nobody sees this frame, or none came before it. */
  function update(display:Display,quality:number,actors:()=>Object3D[],now=false){
    const {x,y,z}=camera.position
    const away=(f:typeof floors[number])=>Math.hypot(x-f.x,z-f.z)
    const here=quality>0?floors.find(f=>f.stone.size&&f.room.visible&&y>f.y+.05&&y-f.y<6&&away(f)<f.radius):undefined
    if(quality>0&&!now){
      // The floor below the player comes before one further on, whichever was asked for first.
      if(job&&here&&here!==preparing&&!ready.has(here)){works.cancel(job);job=undefined}
      if(!job){
        let next=here&&!ready.has(here)?here:undefined
        if(!next)for(const f of floors)if(f.stone.size&&!ready.has(f)&&Math.abs(y-f.y)<20&&away(f)<BEGIN&&(!next||away(f)<away(next)))next=f
        const wanted=next
        if(wanted)job=works.add(()=>build(display,wanted,actors))
        preparing=wanted
      }
      if(job&&preparing)job.left=works.secondsTo(away(preparing))
    }
    if(!here||!now&&!ready.has(here)&&!shown.has(here)){last=undefined;gloss.value=0;return}
    const high=quality>1
    gloss.value=1-Math.max(0,y-here.y-3)/3
    if(here===last&&++age<(high?3:5)&&position.distanceToSquared(camera.position)<.49&&Math.abs(rotation.dot(camera.quaternion))>.997)return
    position.copy(camera.position)
    rotation.copy(camera.quaternion)
    last=here;age=0
    reflectFloor(camera,eye,here.y)
    display.adopt(eye)
    eye.updateMatrixWorld()
    clip.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    height.value=here.y
    // The floor and all below it stay out of the picture.
    cut.normal.set(0,1,0)
    cut.constant=-here.y-.023
    tiltNear(eye,cut.applyMatrix4(eye.matrixWorldInverse))
    const [w,h]=initialLevel.passes===3?[960,540]:high?[640,360]:[256,144]
    if(target.width!==w){
      target.setSize(w,h)
      display.rebind()
    }
    const stones=[...here.stone].filter(o=>o.visible)
    for(const o of stones)o.visible=false
    pass.children=[ambient,here.room,...actors()]
    mirroring.value=1
    // What still lacks a shader stays out of the picture for a moment. Only the loading cover hides a wait for it.
    const {patient}=display
    display.patient=shown.has(here)&&!ready.has(here)&&!works.settling
    try{
      drawReflection(display,pass,eye,target)
      shown.add(here)
    }finally{
      display.patient=patient
      mirroring.value=0
      pass.children=[ambient]
      for(const o of stones)o.visible=true
    }
  }
  return {update,dispose(){
    if(job)works.cancel(job)
    for(const release of unbind)release()
    target.dispose()
  }}
}
