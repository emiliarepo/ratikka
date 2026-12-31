import {BufferAttribute,DataTexture,DoubleSide,MeshBasicMaterial,type Group,type Texture} from 'three'
import {texture,vec4} from 'three/tsl'
import {dress} from '../../render/dress.js'
import {tracedRooms} from '../../render/optics/rooms.js'
import {initialLevel} from '../../render/levels.js'
import {platformPaint} from '../../render/platform-light.js'
import {group} from '../../render/mesh.js'
import type {SkyUniforms} from '../../render/weather.js'
import {deckAt} from './access.js'
import {paintings,tunnelPaint} from './central-tunnel-finish.js'
import {tunnelFittings} from './central-tunnel-fittings.js'
import {lampImage,lightAt,stairLight,wetAt} from './central-tunnel-light.js'
import {squareAt,tunnelRamps} from './central-tunnel-ramps.js'
import {parkedBicycles} from './central-tunnel-garage.js'
import {Faces,newShell,tunnelShell} from './central-tunnel-shell.js'
import {DECK,EAST,FLOOR,WEST,flights,inCity,inYard,openingAt,shafts,tunnelFloor,underTracks,wells,wing,yardPose} from './central-tunnel-plan.js'
import type {Cut,Work} from './ground-cuts.js'
import {traceIn,tracesRooms} from './hall-rooms.js'
import {tunnelRooms} from './tunnel-rooms.js'
import {moving,type Walker} from './moving-stair.js'
import {StationBatch} from './station-batch.js'
import type {StationLift} from './station-lifts.js'

const c=Math.cos(.052),s=Math.sin(.052)
/** The openings in the platforms, for the yard that draws them. */
export const centralWells=wells
export const centralOpening=openingAt
export const centralBelow=underTracks

/** The mouths, and how far away somebody still looks into them. */
const mouths=[[EAST,-252,75],[WEST,-252,75]] as const
/** A phone keeps the light in the colours of the corners. Elsewhere the material reads it. */
const STILL=.42
/** The light on everything that stands in the tunnels, from the way each face looks. */
function* lit(m:StationBatch):Work<Float32Array>{
  const {p,c:ink}=m,given=new Float32Array(p.length)
  for(let i=0;i<p.length;i+=12){
    if(i%6000===0)yield
    const a=[p[i+3]-p[i],p[i+4]-p[i+1],p[i+5]-p[i+2]],b=[p[i+6]-p[i],p[i+7]-p[i+1],p[i+8]-p[i+2]]
    const x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0],l=Math.hypot(x,y,z)||1
    const nu=(x*c-z*s)/l,nv=(x*s+z*c)/l,nh=y/l
    for(let k=0;k<4;k++){
      const at=i+3*k,[u,v]=inYard(p[at],p[at+2]),h=p[at+1]
      let light:readonly [number,number,number]=lightAt(u,v,Math.min(h,2.7),nu,nv,nh)
      if(h>FLOOR+.02&&wells.some(w=>w.flight&&u>w.l-.25&&u<w.r+.25&&v>w.n-.25&&v<w.b+.25)){
        // The sky takes over from the lamps on the way up.
        const open=stairLight(h,nh),up=Math.max(0,Math.min(1,(h-FLOOR)/1.2))
        light=[light[0]*(1-up)+open[0]*up,light[1]*(1-up)+open[1]*up,light[2]*(1-up)]
      }
      given.set([light[0],light[1],nh>.5&&h<FLOOR+.03?wetAt(u,v):0],at)
      const [,,warm]=light,f=initialLevel.compact?light[0]+light[1]*STILL:1
      for(const [j,k] of [1+warm*.09,1,1-warm*.24].entries())ink[at+j]*=f*k
    }
  }
  return given
}
/** Dark towards the wall, and nothing at the other side. */
function shadeMap(){
  const n=32,pixels=new Uint8Array(n*4)
  for(let i=0;i<n;i++)pixels[i*4+3]=255*(1-(i+.5)/n)**2.2
  const map=new DataTexture(pixels,1,n)
  map.needsUpdate=true
  return map
}

/** The public ways beneath the tracks: the station underpass, the tunnel for bicycles beside it, their stairs, lifts and ramps. */
export function* centralPassage(root:Group,m:StationBatch,night?:SkyUniforms['night']){
  const deep=group('Asematunnelit'),shell=newShell(),kit=new StationBatch(),made:{dispose():void}[]=[]
  yield
  root.add(deep)
  deep.visible=false
  traceIn(deep,tunnelRooms(),made)
  yield* tunnelShell(shell)
  const fittings=yield* tunnelFittings(shell,kit)
  const out={lane:new Faces(),stone:new Faces()},open=yield* tunnelRamps(m,out)
  const wing=beltOf(root)
  const maps:Partial<Record<keyof typeof paintings,Texture>>={}
  for(const kind of ['tiles','pavers','slats','stone','lane'] as const)made.push(maps[kind]=yield* paintings[kind]())
  yield
  const glints=initialLevel.compact?undefined:yield* lampImage([c,s])
  if(glints)made.push(glints.map)
  yield
  const triangles=[...Object.values(shell),out.lane,out.stone].reduce((n,f)=>n+f.triangles,kit.i.length/3)
  shell.tiles.add(deep,tunnelPaint(maps.tiles??null,night,glints,1.15,1.2),'Alikulun kaakelit')
  yield
  shell.pavers.add(deep,tunnelPaint(maps.pavers??null,night,glints,.3,2,true),'Alikulun lattia')
  yield
  shell.slats.add(deep,tunnelPaint(maps.slats??null,night),'Tunneleiden katto')
  yield
  shell.stone.add(deep,tunnelPaint(maps.stone??null,night,glints,.22,2.4),'Kaisantunnelin seinät')
  yield
  shell.lane.add(deep,tunnelPaint(maps.lane??null,night,glints,.25,2.2,true),'Kaisantunnelin lattia')
  yield
  shell.plain.add(deep,tunnelPaint(null,undefined),'Tunneleiden valot')
  yield
  const dust=shadeMap()
  made.push(dust)
  const corners=new MeshBasicMaterial({map:dust,color:0,transparent:true,opacity:.42,depthWrite:false})
  // Traced light finds the dark of a corner by itself.
  if(tracesRooms)dress(corners,{colorNode:vec4(0,0,0,texture(dust).a.mul(tracedRooms.oneMinus()))})
  shell.shade.add(deep,corners,'Tunneleiden varjot')
  const pane=new MeshBasicMaterial({color:0xb9c8cb,transparent:true,opacity:.09,depthWrite:false,side:DoubleSide})
  shell.glass.add(deep,pane,'Pyörätallin lasit')
  yield
  const cycles=yield* parkedBicycles(fittings.parked,deep,night)
  if(cycles)made.push(cycles)
  yield
  const given=yield* lit(kit),paint=tunnelPaint(null,night,glints,.35,1.5),mesh=yield* kit.adding(deep,paint,'Tunneleiden kalusteet')
  made.push(paint)
  if(mesh&&!initialLevel.compact)mesh.geometry.setAttribute('given',new BufferAttribute(given,3))
  // Outside, the sun and the lamps of the street take over.
  out.lane.add(root,platformPaint({map:maps.lane}),'Kaisantunnelin luiskat')
  out.stone.add(root,platformPaint({map:maps.stone}),'Kaisantunnelin luiskien seinät')
  made.push({dispose:fittings.boards.add(deep)})
  yield
  const lifts=shafts.map(({at:[u,v],tracks,name,levels:[top,bottom]=[DECK,FLOOR]}):StationLift=>{
    const [x,,z]=inCity(u,v,0)
    return {center:[x,z],id:'Helsinki '+(tracks??name[0]),levels:[top,bottom],direction:[s,c],destinations:[tracks??name[0],'Asematunneli']}
  })
  function surface(x:number,z:number,y:number){
    if(!Number.isFinite(y)||x< -400||x> -130||z< -390||z> -250)return null
    const step=wing.surface(x,z,y)
    if(step)return step
    const hit=deckAt([...fittings.walks,open.steps],x,z,y)
    if(hit)return hit
    const [u,v]=inYard(x,z),here=tunnelFloor(u,v)
    if(here&&Math.abs(y-here.y)<=.62)return {x,z,y:here.y,kind:'passage',id:here.room.id,blocked:false,object:yardPose}
    const paved=squareAt(u,v)
    return paved!==undefined&&Math.abs(y-paved)<=.62?{x,z,y:paved,kind:'passage',id:'square',blocked:false,object:yardPose}:null
  }
  return {surface,lifts,solid:kit.solid,screens:fittings.screens,clocks:fittings.clocks,signs:fittings.boards.placed,triangles,
    cuts:[...wells.map(({l,r,n,b}):Cut=>({p:yardPose,s:[-b,-n],r:[l,r]})),...open.cuts],
    *hangPosters():Work<()=>void>{
      const steps=fittings.papers.finishing(deep)
      for(;;){
        const step=steps.next()
        if(step.done)return step.value
        yield
      }
    },
    /** From the street and the platforms only what can be seen through a mouth or down a stair is drawn. */
    show({x,y=0,z}:{x:number,y?:number,z:number}){
      const [u,v]=inYard(x,z)
      deep.visible=underTracks(x,z,y)||mouths.some(([a,b,reach])=>Math.hypot(u-a,v-b)<reach)||
        wells.some(w=>w.flight&&Math.hypot(Math.max(w.l-u,0,u-w.r),Math.max(w.n-v,0,v-w.b))<30)
    },
    advance(w:Walker,dt:number){wing.ride(w,dt)},
    update(clock:number){wing.bank.update(clock)},
    dispose(){wing.bank.dispose();for(const item of made)item.dispose()}}
}
/** The moving stair up into the west wing. */
function beltOf(root:Group){
  const flight=flights.find(f=>f.to==='hall')
  if(!flight)throw Error('No way into the west wing')
  return moving({id:flight.id,up:true},inCity(wing.belt,flight.foot[1],FLOOR),inCity(wing.belt,flight.head[1],DECK),root)
}
export type CentralPassage=ReturnType<typeof centralPassage> extends Generator<unknown,infer T>?T:never
